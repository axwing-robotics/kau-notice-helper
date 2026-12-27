"""Local, read-only body text extraction for PDF, HWP 5 and HWPX (POSIX).

extract(path) -> [{"page": 1 or None, "lines": [str, ...]}, ...]. Only PDF has
physical page numbers. Empty pages are skipped, without renumbering later pages.
No OCR, document viewer, embedded program, attachment, external link or script
is opened. This is untrusted document text, NOT safe-to-publish text; apply the
caller's privacy and excerpt policy before indexing or sharing results.

Call from the single-threaded collector, not from a web request. Each call uses
one short-lived fork of the same Python interpreter. Dependencies are pinned in
requirements-attachments.txt. Failures expose only short, path-free reasons.
"""
from __future__ import annotations

import io
import json
import logging
import os
import re
import signal
import stat
import struct
import sys
import unicodedata
import warnings
import zipfile
import zlib

_MIB = 1 << 20
MAX_BYTES = 16 * _MIB
_MAX_BODY = 24 * _MIB
_MAX_PART = 12 * _MIB
_MAX_PAGES = 120
_MAX_LINES = 24000
_MAX_CHARS = 320000
_MAX_WIRE = 2 * _MIB
_TIMEOUT = 12
_MAX_DEPTH = 64
_MAX_RECORDS = 180000
_BAD = 'invalid document'
_BIG = 'document limit exceeded'
_LOCKED = 'protected document'
_UNSUPPORTED = 'unsupported document'
_FAILURE = 'extraction failed'
_TIMEOUT_MSG = 'extraction timed out or exceeded memory limit'
_ERRORS = {_BAD, _BIG, _LOCKED, _UNSUPPORTED, _FAILURE, _TIMEOUT_MSG}


class AttachmentError(ValueError):
    """A rejected, too large, locked or unreadable attachment."""


def _require(ok, reason=_BAD):
    if not ok:
        raise AttachmentError(reason)


def _read_file(path):
    # A regular local file only: don't wait on a FIFO or follow a final symlink.
    fd = os.open(path, os.O_RDONLY | os.O_NONBLOCK | os.O_NOFOLLOW)
    with os.fdopen(fd, 'rb') as f:
        info = os.fstat(f.fileno())
        _require(stat.S_ISREG(info.st_mode) and info.st_size > 0)
        _require(info.st_size <= MAX_BYTES, _BIG)
        data = f.read(MAX_BYTES + 1)
        _require(len(data) == info.st_size)
        return data


def _audit(event, args):
    # No network/child programs, including optional external PDF filter helpers.
    if event.startswith(('socket.', 'subprocess.', 'os.exec', 'os.fork',
                         'os.spawn', 'os.posix_spawn', 'os.system', 'os.startfile')):
        raise AttachmentError(_UNSUPPORTED)


def _limits():
    import resource
    signal.signal(signal.SIGALRM, signal.SIG_DFL)
    signal.pthread_sigmask(signal.SIG_UNBLOCK, {signal.SIGALRM})
    signal.alarm(_TIMEOUT)
    for name, cap in [('RLIMIT_CPU', 10), ('RLIMIT_CORE', 0), ('RLIMIT_FSIZE', 0),
                      ('RLIMIT_AS', 320 * _MIB if sys.platform == 'linux' else None)]:
        if cap is not None and hasattr(resource, name):
            key = getattr(resource, name)
            soft, hard = resource.getrlimit(key)
            n = min(v for v in (cap, soft, hard) if v != resource.RLIM_INFINITY)
            resource.setrlimit(key, (n, n))
    sys.dont_write_bytecode = True
    logging.disable(logging.CRITICAL)
    warnings.simplefilter('ignore')
    sys.addaudithook(_audit)


def _child(writer, path):
    try:
        _limits()
        records = _extract(_read_file(path))
        data = json.dumps(records, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        _require(len(data) <= _MAX_WIRE, _BIG)
    except AttachmentError as exc:
        data = (str(exc) if str(exc) in _ERRORS else _FAILURE).encode('ascii')
    except MemoryError:
        data = _BIG.encode('ascii')
    except Exception:
        data = _FAILURE.encode('ascii')
    buf = memoryview(data)
    while buf:
        buf = buf[os.write(writer, buf):]


def extract(path: str | os.PathLike) -> list[dict]:
    """Return ordered text by page/section, or [] for an image-only document."""
    if not hasattr(os, 'fork'):
        raise AttachmentError(_UNSUPPORTED)
    try:
        reader, writer = os.pipe()
        try:
            pid = os.fork()
        except BaseException:
            os.close(reader)
            os.close(writer)
            raise
        if pid == 0:
            try:
                os.close(reader)
                _child(writer, path)
            finally:
                os._exit(0)
        os.close(writer)
        wire = bytearray()
        try:
            with os.fdopen(reader, 'rb') as pipe:
                while chunk := pipe.read(65536):
                    wire.extend(chunk)
                    _require(len(wire) <= _MAX_WIRE, _BIG)
        finally:
            _, status = os.waitpid(pid, 0)
        _require(status == 0 and wire, _TIMEOUT_MSG)
        if wire[:1] != b'[':
            reason = wire.decode('ascii')
            raise AttachmentError(reason if reason in _ERRORS else _FAILURE)
        return json.loads(wire)
    except AttachmentError:
        raise
    except Exception:
        raise AttachmentError(_FAILURE) from None


_CONTROLS = re.compile(r'[\x00-\x08\x0b-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]')


def _clean(text):
    return ' '.join(_CONTROLS.sub('', unicodedata.normalize('NFC', text)).split())


def _extract(data):
    if data.startswith(b'%PDF-'):
        source = _pdf(data)
    elif data.startswith(b'PK\x03\x04'):
        source = _hwpx(data)
    elif data.startswith(b'\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1'):
        source = _hwp(data)
    else:
        raise AttachmentError(_UNSUPPORTED)
    result = []
    chars = count = 0
    for page, paragraphs in source:
        lines = []
        for text in paragraphs:
            for part in text.splitlines():
                line = _clean(part)
                if not line:
                    continue
                chars += len(line)
                count += 1
                _require(chars <= _MAX_CHARS and count <= _MAX_LINES and len(line) <= 16384, _BIG)
                lines.append(line)
        if lines:
            result.append({'page': page, 'lines': lines})
    return result


def _pdf(data):
    from pypdf import PdfReader, overwrite_configuration

    # Changes only affect this disposable child. Never invoke jbig2dec.
    overwrite_configuration(
        disable_legacy_handling=True,
        jbig2dec_binary=None,
        maximum_declared_stream_length=_MAX_PART,
        array_based_stream_maximum_output_length=_MAX_PART,
        lzw_maximum_output_length=_MAX_PART,
        run_length_maximum_output_length=_MAX_PART,
        zlib_maximum_output_length=_MAX_PART,
        ascii85_maximum_output_length=_MAX_PART,
        brotli_maximum_output_length=_MAX_PART,
        image_maximum_buffer_size=_MAX_PART,
        stream_decoding_work_maximum_length=_MAX_BODY,
        page_tree_maximum_entries=500,
        page_tree_maximum_page_entries=500,
        page_tree_maximum_depth=32,
        xform_maximum_invocations_per_extraction=1024,
    )
    reader = PdfReader(io.BytesIO(data), strict=True, xref_stream_maximum_entries=100000,
                       xref_rebuild_maximum_entries=100000)
    _require(not reader.is_encrypted, _LOCKED)
    _require(len(reader.pages) <= _MAX_PAGES, _BIG)
    for i, page in enumerate(reader.pages, 1):
        # Group text runs by their visual baseline, including table cells.
        try:
            text = page.extract_text(extraction_mode='layout', layout_mode_space_vertically=False)
        except AttachmentError:
            raise
        except (ValueError, ZeroDivisionError, IndexError):
            text = ''
        if not text.strip():
            text = page.extract_text()
        _require(len(text) <= _MAX_PART, _BIG)
        yield i, text.splitlines()


def _sections(entries):
    _require(bool(entries), _UNSUPPORTED)
    _require(len(entries) <= _MAX_PAGES, _BIG)
    ordered = sorted(entries)
    _require([i for i, _ in ordered] == list(range(len(ordered))))
    return [name for _, name in ordered]


def _cell_row(cells):
    # Keep adjacent headings in document order; do not flatten a whole table.
    values = [' '.join(p.split()) for p in cells if p.strip()]
    return ' | '.join(values)


def _tag(element):
    return element.tag.rsplit('}', 1)[-1]


def _xml_lines(node):
    """Only displayed body text. Exclude field codes, scripts and metadata."""
    for element in node:
        name = _tag(element)
        if name == 'p':
            chunks = []
            for run in element:
                if _tag(run) != 'run':
                    continue
                for item in run:
                    label = _tag(item)
                    if label == 't':
                        chunks.append(item.text or '')
                        for mark in item:
                            chunks.append('\n' if _tag(mark) == 'lineBreak' else ' ')
                            chunks.append(mark.tail or '')
                    elif label in {'tbl', 'rect', 'ellipse', 'container', 'drawText'}:
                        if chunks:
                            yield ''.join(chunks)
                            chunks.clear()
                        yield from _xml_lines(item)
            if chunks:
                yield ''.join(chunks)
        elif name == 'tr':
            cells = [' '.join(_xml_lines(tc)) for tc in element if _tag(tc) == 'tc']
            yield _cell_row(cells)
        elif name in {'subList', 'drawText', 'rect', 'ellipse', 'container', 'tbl'}:
            yield from _xml_lines(element)


def _xml(content):
    from defusedxml.ElementTree import fromstring
    root = fromstring(content, forbid_dtd=True, forbid_entities=True, forbid_external=True)
    stack = [(root, 0)]
    n = 0
    while stack:
        item, depth = stack.pop()
        n += 1
        _require(depth <= _MAX_DEPTH and n <= _MAX_RECORDS, _BIG)
        stack.extend((child, depth + 1) for child in item)
    return root


def _hwpx(data):
    with zipfile.ZipFile(io.BytesIO(data), 'r') as z:
        members = z.infolist()
        _require(len(members) <= 2048, _BIG)
        _require(len({m.filename.casefold() for m in members}) == len(members))
        entries = []
        total = 0
        for part in members:
            name = part.filename
            _require(not (part.flag_bits & 1), _LOCKED)
            _require(part.compress_type in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED))
            _require(not name.startswith('/') and '\\' not in name and '..' not in name.split('/'))
            _require(part.file_size <= MAX_BYTES and part.file_size <= max(1, part.compress_size) * 300, _BIG)
            total += part.file_size
            _require(total <= _MAX_BODY * 2, _BIG)
            match = re.fullmatch(r'Contents/section([0-9]{1,3})\.xml', name)
            if match:
                entries.append((int(match[1]), name))
        sections = _sections(entries)
        if 'mimetype' in z.namelist():
            _require(z.getinfo('mimetype').file_size <= 128)
            _require(z.read('mimetype').strip() == b'application/hwp+zip', _UNSUPPORTED)
        if 'META-INF/manifest.xml' in z.namelist():
            _require(z.getinfo('META-INF/manifest.xml').file_size <= _MIB, _BIG)
            manifest = _xml(z.read('META-INF/manifest.xml'))
            _require(not any('encrypt' in _tag(e).lower() for e in manifest.iter()), _LOCKED)
        amount = 0
        for name in sections:
            size = z.getinfo(name).file_size
            amount += size
            _require(size <= _MAX_PART and amount <= _MAX_BODY, _BIG)
            root = _xml(z.read(name))
            _require(_tag(root) == 'sec')
            yield None, _xml_lines(root)


# HWP 5 PARA_TEXT: inline and extended controls occupy eight UTF-16 units.
# Decode after stripping controls, not before: control arguments are binary.
_LONG_CONTROLS = frozenset((*range(1, 10), 11, 12, *range(14, 24)))


def _paragraph(buf):
    _require(len(buf) % 2 == 0)
    out = bytearray()
    pos = 0
    while pos < len(buf):
        c, = struct.unpack_from('<H', buf, pos)
        if c < 32:
            if c in (10, 13):
                out.extend(b'\n\x00')
            elif c in (9, 30, 31):
                out.extend(b' \x00')
            elif c == 24:
                out.extend(b'-\x00')
            pos += 16 if c in _LONG_CONTROLS else 2
            _require(pos <= len(buf))
        else:
            out.extend(buf[pos:pos + 2])
            pos += 2
    return out.decode('utf-16le', errors='replace').strip()


def _hwp_records(body):
    pos = count = 0
    while pos < len(body):
        _require(pos + 4 <= len(body))
        header, = struct.unpack_from('<I', body, pos)
        tag, level, size = header & 1023, (header >> 10) & 1023, header >> 20
        pos += 4
        if size == 4095:
            _require(pos + 4 <= len(body))
            size, = struct.unpack_from('<I', body, pos)
            pos += 4
        count += 1
        _require(level <= _MAX_DEPTH and count <= _MAX_RECORDS, _BIG)
        _require(pos + size <= len(body))
        yield tag, level, body[pos:pos + size]
        pos += size


def _hwp_lines(body):
    # TABLE follows CTRL_HEADER. LIST_HEADER below TABLE identifies each cell.
    # Keep a stack so a nested table is not merged into the next outer row.
    stack, lines = [], []

    def emit(text):
        if text:
            if stack and stack[-1]['cell'] is not None:
                stack[-1]['cell'].append(text)
            else:
                lines.append(text)

    def finish():
        table = stack.pop()
        for row in sorted(table['rows']):
            cells = table['rows'][row]
            emit(_cell_row(' '.join(cells[k]) for k in sorted(cells)))

    for tag, level, rec in _hwp_records(body):
        while stack and level <= stack[-1]['level']:
            finish()
        if tag == 71 and rec[:4] == b' lbt':
            stack.append({'level': level, 'ready': False, 'rows': {}, 'cell': None})
        elif tag == 77 and stack and level == stack[-1]['level'] + 1:
            stack[-1]['ready'] = True
        elif (tag == 72 and stack and stack[-1]['ready'] and
              level == stack[-1]['level'] + 1 and len(rec) >= 16):
            col, row = struct.unpack_from('<HH', rec, 8)
            cells = stack[-1]['rows'].setdefault(row, {})
            stack[-1]['cell'] = cells.setdefault(col, [])
        elif tag == 67:
            emit(_paragraph(rec))
    while stack:
        finish()
    return lines


def _inflate(packed):
    size = min(_MAX_PART, max(len(packed), 1) * 300)
    stream = zlib.decompressobj(-zlib.MAX_WBITS)
    body = stream.decompress(packed, size + 1)
    _require(len(body) <= size and not stream.unconsumed_tail, _BIG)
    _require(stream.eof)
    # Hancom may append a gzip-style CRC and uncompressed length, without a header.
    if stream.unused_data:
        _require(len(stream.unused_data) == 8)
        crc, length = struct.unpack('<II', stream.unused_data)
        _require(length == len(body) and crc == zlib.crc32(body))
    return body


def _hwp(data):
    from olefile import DEFECT_INCORRECT, OleFileIO
    with OleFileIO(io.BytesIO(data), raise_defects=DEFECT_INCORRECT) as ole:
        _require(ole.exists('FileHeader') and ole.get_size('FileHeader') == 256)
        header = ole.openstream('FileHeader').read()
        _require(header[:17] == b'HWP Document File' and header[35] == 5, _UNSUPPORTED)
        flags, = struct.unpack_from('<I', header, 36)
        # Password, distribution-only, DRM, certificate encryption, certificate DRM.
        _require(not flags & (2 | 4 | 16 | 256 | 1024), _LOCKED)
        streams = ole.listdir()
        _require(len(streams) <= 4096, _BIG)
        entries = []
        for parts in streams:
            name = '/'.join(parts)
            m = re.fullmatch(r'BodyText/Section([0-9]{1,3})', name)
            if m:
                entries.append((int(m[1]), name))
        total = 0
        for name in _sections(entries):
            _require(0 < ole.get_size(name) <= _MAX_PART, _BIG)
            packed = ole.openstream(name).read()
            body = _inflate(packed) if flags & 1 else packed
            total += len(body)
            _require(total <= _MAX_BODY, _BIG)
            yield None, _hwp_lines(body)

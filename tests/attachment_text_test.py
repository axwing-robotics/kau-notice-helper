"""Offline tests using only synthetic, in-memory documents.

    python3 -m pip install -r requirements-attachments.txt
    python3 tests/attachment_text_test.py
"""
import io
import os
from pathlib import Path
import random
import struct
import sys
import tempfile
import time
import unittest
from unittest.mock import patch
import zipfile
import zlib

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'engine'))
import attachment_text as at  # noqa: E402


def _pdf(encrypt=False):
    from pypdf import PdfWriter
    from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject
    doc = PdfWriter()
    doc.add_blank_page(width=500, height=500)
    page = doc.add_blank_page(width=500, height=500)
    face = DictionaryObject({NameObject('/Type'): NameObject('/Font'),
                             NameObject('/Subtype'): NameObject('/Type1'),
                             NameObject('/BaseFont'): NameObject('/Helvetica')})
    page[NameObject('/Resources')] = DictionaryObject({
        NameObject('/Font'): DictionaryObject({NameObject('/F1'): face})})
    stream = DecodedStreamObject()
    stream.set_data(b'BT /F1 12 Tf 20 450 Td (Schedule) Tj ET\n'
                    b'BT /F1 12 Tf 20 390 Td (Day 4) Tj ET\n'
                    b'BT /F1 12 Tf 155 390 Td (Group discussion) Tj ET')
    page[NameObject('/Contents')] = doc._add_object(stream)
    doc.add_metadata({'/Subject': 'not visible body text'})
    if encrypt:
        doc.encrypt('fictional', algorithm='RC4-128')
    out = io.BytesIO()
    doc.write(out)
    return out.getvalue()


def _hwpx(sections, extra=None):
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_DEFLATED) as z:
        z.writestr('mimetype', 'application/hwp+zip')
        for n, section in reversed(list(enumerate(sections))):
            z.writestr(f'Contents/section{n}.xml', section)
        for name, value in (extra or {}).items():
            z.writestr(name, value)
    return out.getvalue()


def _rec(tag, level, buf, extended=False):
    size = 4095 if extended else len(buf)
    h = struct.pack('<I', tag | (level << 10) | (size << 20))
    return h + (struct.pack('<I', len(buf)) if extended else b'') + buf


def _hwp_text():
    def paragraph(text, level=3):
        return _rec(67, level, (text + '\r').encode('utf-16le'))

    def cell(column, row, text):
        raw = struct.pack('<IIHHHH', 1, 0, column, row, 1, 1)
        return _rec(72, 2, raw) + paragraph(text)

    return b''.join([
        _rec(66, 0, b'\0' * 22),
        _rec(67, 1, b'\x02\x00' + b'\x00' * 12 + b'\x02\x00' + '행사 일정\r'.encode('utf-16le'), True),
        _rec(71, 1, b' lbt'), _rec(77, 2, b'\0' * 28),
        cell(0, 0, '회차'), cell(1, 0, '내용'),
        cell(0, 1, '첫 회'), cell(1, 1, '안내'),
        paragraph('문의는 별도 안내', 1),
    ])


def _hwp(body, flags=1, packed=None):
    # Minimal CFB v3: FAT, directory, miniFAT and one mini-stream container.
    # This builder writes only artificial formatting and text, no school files.
    free, end, fat = 0xffffffff, 0xfffffffe, 0xfffffffd
    h = bytearray(512)
    h[:8] = b'\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1'
    struct.pack_into('<5H', h, 24, 0x3e, 3, 0xfffe, 9, 6)
    struct.pack_into('<9I', h, 40, 0, 1, 1, 0, 4096, 2, 1, end, 0)
    struct.pack_into('<109I', h, 76, 0, *([free] * 108))

    def entry(name, kind, first=end, size=0, child=free, right=free):
        b = bytearray(128)
        label = (name + '\0').encode('utf-16le')
        b[:len(label)] = label
        struct.pack_into('<HBBIII', b, 64, len(label), kind, 1, free, right, child)
        struct.pack_into('<IQ', b, 116, first, size)
        return b

    head = bytearray(256)
    head[:17] = b'HWP Document File'
    head[35] = 5
    struct.pack_into('<I', head, 36, flags)
    if packed is None:
        packed = body
        if flags & 1:
            p = zlib.compressobj(wbits=-15)
            packed = p.compress(body) + p.flush() + struct.pack('<II', zlib.crc32(body), len(body))
    assert 0 < len(packed) <= 256
    entries = b''.join([entry('Root Entry', 5, 3, 512, child=1),
                        entry('BodyText', 1, child=3, right=2),
                        entry('FileHeader', 2, 0, 256),
                        entry('Section0', 2, 4, len(packed))])
    mini = [1, 2, 3, end] + list(range(5, 4 + (len(packed) + 63) // 64)) + [end]
    return (bytes(h) + struct.pack('<128I', fat, end, end, end, *([free] * 124)) +
            entries + struct.pack('<128I', *mini, *([free] * (128 - len(mini)))) +
            bytes(head) + packed.ljust(256, b'\0'))


@unittest.skipUnless(hasattr(os, 'fork'), 'POSIX collector only')
class TestAttachments(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.f = Path(tmp.name) / 'untrusted.bin'

    def read(self, data):
        self.f.write_bytes(data)
        return at.extract(self.f)

    def rejected(self, data):
        with self.assertRaises(at.AttachmentError) as err:
            self.read(data)
        self.assertNotIn(str(self.f), str(err.exception))
        self.assertIn(str(err.exception), at._ERRORS)

    def test_pdf_preserves_real_page_and_row(self):
        self.assertEqual(self.read(_pdf()), [{'page': 2, 'lines': ['Schedule', 'Day 4 Group discussion']}])

    def test_pdf_context_enforces_limits_and_disables_helpers(self):
        import pypdf
        original = pypdf.PdfReader
        old = pypdf.get_configuration()
        data = _pdf()

        def checked(*args, **kwargs):
            cfg = pypdf.get_configuration()
            self.assertEqual(cfg.zlib_maximum_output_length, at._MAX_PART)
            self.assertLessEqual(cfg.stream_decoding_work_maximum_length, at._MAX_BODY)
            self.assertIsNone(cfg.jbig2dec_binary)
            return original(*args, **kwargs)

        with patch.object(pypdf, 'PdfReader', checked):
            self.assertEqual(self.read(data)[0]['page'], 2)
        self.assertEqual(old, pypdf.get_configuration())

    def test_pdf_protected_or_invalid(self):
        self.rejected(_pdf(True))
        self.rejected(b'%PDF-1.7\nnot a document')

    def test_legacy_compound_table(self):
        self.assertEqual(self.read(_hwp(_hwp_text())), [{'page': None, 'lines': [
            '행사 일정', '회차 | 내용', '첫 회 | 안내', '문의는 별도 안내']}])

    def test_legacy_uncompressed_text_and_controls(self):
        text = ('발표'.encode('utf-16le') + b'\x09\x00' + b'\0' * 14 +
                '자료\n제출\r'.encode('utf-16le'))
        raw = _rec(67, 1, text)
        self.assertEqual(self.read(_hwp(raw, flags=0)), [{'page': None, 'lines': ['발표 자료', '제출']}])

    def test_legacy_corruption_and_protection(self):
        self.rejected(_hwp(_hwp_text(), flags=3))
        self.rejected(_hwp(_hwp_text(), flags=5))
        self.rejected(_hwp(_hwp_text()[:-1]))
        self.rejected(_hwp(b'', packed=b'nonsense'))
        self.rejected(_hwp(b'Z' * 65536))
        self.rejected(_hwp(_rec(67, 1, b'\x03\0')))

    def test_hwpx_sections_cells_and_runs(self):
        sec = ('<sec><p><run><t>활동</t><t> 안내</t><ctrl><t>hidden</t></ctrl></run></p>'
               '<p><run><tbl><tr><tc><subList><p><run><t>문항</t></run></p></subList></tc>'
               '<tc><subList><p><run><t>분량</t></run></p></subList></tc></tr>'
               '<tr><tc><subList><p><run><t>구상</t></run></p></subList></tc>'
               '<tc><subList><p><run><t>한 쪽 이내</t></run></p></subList></tc></tr>'
               '</tbl></run></p></sec>')
        other = '<s:sec xmlns:s="test"><p><run><t>신청<tab/>방법<lineBreak/>온라인</t></run></p></s:sec>'
        data = _hwpx([sec, other], {'Scripts/sourceScripts': 'ignored', 'Preview/PrvText.txt': 'ignored'})
        self.assertEqual(self.read(data), [{'page': None, 'lines': ['활동 안내', '문항 | 분량', '구상 | 한 쪽 이내']},
                                          {'page': None, 'lines': ['신청 방법', '온라인']}])

    def test_hwpx_empty_or_rejected(self):
        self.assertEqual(self.read(_hwpx(['<sec/>'])), [])
        self.rejected(_hwpx(['<sec/>'], {'META-INF/manifest.xml': '<manifest><encryption-data/></manifest>'}))
        self.rejected(_hwpx(['<sec/>'], {'../bad': 'ignored'}))
        self.rejected(_hwpx(['<!DOCTYPE sec [<!ENTITY label "x">]><sec/>']))
        self.rejected(_hwpx(['<sec>' * 80 + '</sec>' * 80]))
        self.rejected(_hwpx(['<sec>' + 'A' * 200000 + '</sec>']))
        self.rejected(_hwpx([]))

    def test_large_result_and_output_limit(self):
        # A result larger than the pipe buffer must arrive without truncation.
        src = random.Random(19)
        lines = [''.join(src.choices('나무새집그림지도책상학교', k=250)) for _ in range(1000)]
        text = ''.join('<p><run><t>' + x + '</t></run></p>' for x in lines)
        self.assertEqual(self.read(_hwpx(['<sec>' + text + '</sec>']))[0]['lines'], lines)
        self.rejected(_hwpx(['<sec>' + text * 2 + '</sec>']))
        self.rejected(_hwpx(['<sec/>'] * (at._MAX_PAGES + 1)))

    def test_file_limits_no_path_leak(self):
        self.rejected(b'')
        self.rejected(b'unknown')
        with self.f.open('wb') as out:
            out.truncate(at.MAX_BYTES + 1)
        with self.assertRaisesRegex(at.AttachmentError, 'limit'):
            at.extract(self.f)
        link = self.f.with_suffix('.link')
        link.symlink_to(self.f)
        with self.assertRaises(at.AttachmentError):
            at.extract(link)
        with self.assertRaises(at.AttachmentError) as exc:
            at.extract(self.f.with_suffix('.missing'))
        self.assertNotIn(self.f.stem, str(exc.exception))

    def test_deadline_and_child_cleanup(self):
        with patch.object(at, '_TIMEOUT', 1), patch.object(at, '_extract', lambda _: time.sleep(3)):
            with self.assertRaisesRegex(at.AttachmentError, 'timed out'):
                self.read(b'ignored')
        self.assertEqual(self.read(_hwpx(['<sec/>'])), [])

    def test_no_external_programs(self):
        # Simulate a helper trying to start, without running any external program.
        with patch.object(at, '_extract', lambda _: sys.audit('subprocess.Popen', 'not run')):
            with self.assertRaisesRegex(at.AttachmentError, 'unsupported'):
                self.read(b'ignored')


if __name__ == '__main__':
    unittest.main(verbosity=2)

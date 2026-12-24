# -*- coding: utf-8 -*-
"""공지 본문에 주소 없이 통째로 박혀 있는 그림(data:image/...;base64)을 꺼낸다. 학사공지에 이런 글이 많다(신청 안내를 그림 한 장으로 붙인 글).

학교 게시판은 글을 저장할 때 'exec'라는 네 글자를 'e x e c'로 띄어 써서 그림 자료가 깨져 있는 글이 있다. 대소문자도 사라져 있으므로
열여섯 가지를 넣어 보고 PNG 조각 검사값(CRC)이 맞는 것을 고른다. 그림을 만드는 것이 아니라 원래 글자를 되찾는 것이다.

  python3 engine/embedded_images.py <원본.html.gz> <꺼낼 폴더>     한 글의 그림을 파일로 꺼내 본다
"""
import base64, binascii, gzip, hashlib, itertools, re, struct, sys
from pathlib import Path

IMG = re.compile(r"""<img[^>]+?src\s*=\s*(["'])\s*data:image/([a-z0-9+.-]+)\s*;\s*base64\s*,(.*?)\1""", re.I | re.S)
SPACED = re.compile(r"e\s+x\s+e\s+c", re.I)
EXT = {"jpeg": "jpg", "pjpeg": "jpg", "x-png": "png", "svg+xml": "svg"}
B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
MIN_W, MIN_H = 200, 60       # 이보다 작은 그림은 글머리표나 선이다
MIN_CODE = 1500              # 그림 자료 글자 수가 이보다 짧으면 글이 들어 있을 수 없다


def body_part(html):
    """상세 쪽에서 공지 본문이 시작되는 곳부터. 본문 자리가 없으면 빈 글"""
    i = html.find("view_conts")
    return html[i:] if i >= 0 else ""


def codes(html):
    """본문에 박힌 그림의 (종류, base64 글자) 목록. 아주 작은 그림은 뺀다"""
    return [(m.group(2).lower(), m.group(3)) for m in IMG.finditer(body_part(html)) if len(m.group(3)) >= MIN_CODE]


def signature(html):
    """박힌 그림이 바뀌었는지 견주는 지문. 그림이 없으면 빈 글"""
    found = codes(html)
    if not found:
        return ""
    h = hashlib.sha256()
    for _, code in found:
        h.update(re.sub(r"\s+", "", code).encode("ascii", "ignore"))
        h.update(b"|")
    return "%d:%s" % (len(found), h.hexdigest()[:24])


def bad_chunk(b):
    """PNG 조각 가운데 검사값이 틀린 첫 조각의 자리(시작, 끝). 모두 맞으면 None"""
    i = 8
    while i + 8 <= len(b):
        n, kind = struct.unpack(">I4s", b[i:i + 8])
        j = i + 8 + n
        if j + 4 > len(b) or not kind.isalpha():
            return (i, len(b))
        if binascii.crc32(b[i + 4:j]) & 0xFFFFFFFF != struct.unpack(">I", b[j:j + 4])[0]:
            return (i, j + 4)
        if kind == b"IEND":
            return None
        i = j + 4
    return (i, len(b))


def b64(text):
    try:
        return base64.b64decode(text + "=" * (-len(text) % 4))
    except Exception:
        return b""


def find_lost_letter(text, at):
    """'exec' 자리에서 글자 하나가 통째로 빠진 그림: 빠진 글자와 대소문자를 함께 찾는다. 작은 그림에만 쓴다"""
    head, tail = text[:at], text[at + 4:]
    for case in itertools.product((0, 1), repeat=4):
        word = "".join(c.upper() if up else c for c, up in zip("exec", case))
        for k in range(5):
            for ch in B64:
                b = b64(head + word[:k] + ch + word[k:] + tail)
                if b[:8] == b"\x89PNG\r\n\x1a\n" and bad_chunk(b) is None:
                    return b
    return b""


def decode(code):
    """base64 글자를 그림 자료로 바꾼다. 반환: (자료, 온전한지)"""
    spots, out, last = [], [], 0
    for m in SPACED.finditer(code):       # 'e x e c'의 자리를 공백을 뺀 글자 기준으로 적어 둔다
        out.append(re.sub(r"\s+", "", code[last:m.start()]))
        spots.append(sum(len(x) for x in out))
        out.append("exec")
        last = m.end()
    out.append(re.sub(r"\s+", "", code[last:]))
    text = "".join(out)
    b = b64(text)
    if b[:8] != b"\x89PNG\r\n\x1a\n":
        return b, bool(b) and not spots
    if bad_chunk(b) is None:
        return b, True
    if len(spots) == 1 and len(text) % 4 == 3 and len(text) < 60000:
        found = find_lost_letter(text, spots[0])
        if found:
            return found, True
    chars = list(text)
    for k, at in enumerate(spots):
        for case in itertools.product((0, 1), repeat=4):
            for x in range(4):
                chars[at + x] = "exec"[x].upper() if case[x] else "exec"[x]
            t = b64("".join(chars))
            bad = bad_chunk(t)
            if bad is None or (k + 1 < len(spots) and bad[0] > spots[k] * 3 // 4):   # 이 자리가 든 조각까지 맞았다
                break
    b = b64("".join(chars))
    return b, bad_chunk(b) is None


def size_of(b):
    if b[:8] == b"\x89PNG\r\n\x1a\n":
        return struct.unpack(">II", b[16:24])
    if b[:3] == b"GIF":
        return struct.unpack("<HH", b[6:10])
    if b[:2] == b"\xff\xd8":
        i = 2
        while i < len(b) - 9:
            if b[i] != 0xFF:
                i += 1
                continue
            if b[i + 1] in (0xC0, 0xC1, 0xC2):
                h, w = struct.unpack(">HH", b[i + 5:i + 9])
                return w, h
            i += 2 + struct.unpack(">H", b[i + 2:i + 4])[0]
    return 0, 0


def extract(html):
    """공지 원본 HTML에서 글이 들어 있을 만한 크기의 박힌 그림을 차례로 꺼낸다. 반환: [{ext, data, w, h, whole}]"""
    out = []
    for kind, code in codes(html):
        data, whole = decode(code)
        w, h = size_of(data)
        if not data or w < MIN_W or h < MIN_H:
            continue
        out.append({"ext": EXT.get(kind, kind), "data": data, "w": w, "h": h, "whole": whole})
    return out


def read_raw(path):
    p = Path(path)
    b = gzip.decompress(p.read_bytes()) if p.suffix == ".gz" else p.read_bytes()
    return b.decode("utf-8", "replace")


if __name__ == "__main__":
    src, dst = Path(sys.argv[1]), Path(sys.argv[2])
    dst.mkdir(parents=True, exist_ok=True)
    for k, x in enumerate(extract(read_raw(src))):
        f = dst / ("%s_%d.%s" % (src.name.split(".")[0], k, x["ext"]))
        f.write_bytes(x["data"])
        print(f.name, "%dx%d" % (x["w"], x["h"]), "온전" if x["whole"] else "일부 깨짐")

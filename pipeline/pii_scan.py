#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""공개 데이터와 말뭉치에 개인정보 형태가 남았는지 훑는다. 사용: python3 pipeline/pii_scan.py <corpus.json 또는 공개 data 폴더>
검사: 학번(9자리), 주민번호 형태, 휴대전화, 학교 밖 개인 메일, '이름 | 학과' 줄 3개 이상인 본문.
숫자만 센다. 걸린 값 자체는 출력하지 않는다(보고서에 개인정보가 새지 않게)."""
import json, re, sys, os
from pathlib import Path

SID = re.compile(r"(?<!\d)(?:19|20)\d{7}(?!\d)")
RRN = re.compile(r"(?<!\d)\d{6}\s*-\s*[1-4]\d{6}(?!\d)")
MOB = re.compile(r"(?<![0-9A-Za-z])01[016789][-\s.)]?\d{3,4}[-\s.]?\d{4}(?![0-9A-Za-z])")  # 영문·숫자에 붙은 숫자열(첨부 주소의 해시)은 제외
MAIL = re.compile(r"[A-Za-z0-9._%+-]+@(?:gmail|naver|daum|hanmail|kakao|nate|hotmail|outlook|yahoo|icloud)\.[a-z.]+", re.I)
SIDM = re.compile(r"(?<!\d)(?:19|20)\d{2}\*{2,5}\d{2,4}(?!\d)")  # 학교가 가려서 올린 학번
NAMEM = re.compile(r"(?<![가-힣])[가-힣]\*[가-힣]{1,2}(?![가-힣])")  # 학교가 가려서 올린 이름
NAMEROW = re.compile(r"(?m)^[가-힣]{2,4}\s*\|\s*[^|\n]{2,30}(?:학과|학부|전공)\s*(?:\||$)")


URL = re.compile(r"https?://\S+")


def strings_of(o):
    if isinstance(o, str):
        yield o
    elif isinstance(o, dict):
        for v in o.values():
            yield from strings_of(v)
    elif isinstance(o, list):
        for v in o:
            yield from strings_of(v)


def scan_text(t):
    t = URL.sub(" ", t)  # 첨부 주소의 해시 숫자열이 전화번호 형태로 오탐되는 것을 막는다
    return {"sid": len(SID.findall(t)), "rrn": len(RRN.findall(t)), "mob": len(MOB.findall(t)), "mail": len(MAIL.findall(t)), "namerow": len(NAMEROW.findall(t)), "sid_masked": len(SIDM.findall(t)), "name_masked": len(NAMEM.findall(t))}


def texts_of(path):
    p = Path(path)
    if p.is_file():
        d = json.loads(p.read_text(encoding="utf-8"))
        for doc in d.get("docs", []):
            yield doc.get("id"), (doc.get("title") or "") + "\n" + (doc.get("body") or "")
        return
    for f in sorted(p.rglob("*.json")):
        try:
            d = json.loads(f.read_text(encoding="utf-8"))
        except Exception:
            continue
        yield str(f.relative_to(p)), "\n".join(strings_of(d))


def main():
    tot = {"sid": 0, "rrn": 0, "mob": 0, "mail": 0, "namerow": 0, "sid_masked": 0, "name_masked": 0}
    hit_docs = {k: 0 for k in tot}
    n = 0
    for name, t in texts_of(sys.argv[1]):
        n += 1
        r = scan_text(t)
        for k, v in r.items():
            tot[k] += v
            if v:
                hit_docs[k] += 1
    print(json.dumps({"대상": sys.argv[1], "검사한 단위": n, "형태별 개수": tot, "걸린 단위 수": hit_docs}, ensure_ascii=False))

    if '--strict' in sys.argv[2:]:
        # 학교가 이미 가린 이름 표기만 허용. JSON 파싱 오류나 비어 있는 자료도 공개하지 않는다.
        if not n or any(tot[k] for k in tot if k != 'name_masked'):
            raise SystemExit(1)
        if Path(sys.argv[1]).is_dir() and n != sum(1 for _ in Path(sys.argv[1]).rglob('*.json')):
            raise SystemExit(1)

if __name__ == "__main__":
    main()

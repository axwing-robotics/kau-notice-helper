# -*- coding: utf-8 -*-
"""공지 말뭉치 만들기.
입력: (1) 12/08 제목 목록 7,827건 (2) 수집기 events.jsonl(본문, 첨부, 고정공지 포함) (3) 학생 표현 색인 (4) 메뉴, 부서 연락처
출력: prototype/data/corpus.json  — 브라우저 엔진과 서버 평가 스크립트가 같이 읽는다.

원칙
- 본문이 있는 글만 날짜(periods)를 갖는다. 본문 없는 글은 날짜를 짐작하지 않는다.
- 같은 글이 목록과 수집본에 모두 있으면 수집본(본문 있음)이 이긴다.
- 날짜 추출은 engine/period_extract.py를 쓴다(공지 전용 규칙). 질문 문장이나 정답은 코드에 넣지 않는다.
- 본문 속 이메일·전화는 부서 연락처라서 남기고, 학번·주민번호 형태는 마스킹한다.
"""
import json, re, sys, gzip, datetime as dt, hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
S = ROOT.parents[1]
sys.path.insert(0, str(ROOT / "engine"))
import period_extract as pe
import ocr_images as oi  # 이미지 OCR 결과 읽기(ocr/ocr_results.json이 없으면 아무 일도 하지 않는다)

TITLES = S / "tmp/search/kau_notices.json"
MENUS = S / "tmp/search/menus.json"
DEPTC = S / "tmp/search/dept_contacts.json"
ALIAS = S / "tmp/search/alias_map.json"
ALIAS_S = S / "tmp/search/alias_series.json"
SERIES = S / "tmp/search/series_recent.json"
EVENTS = ROOT / "data_v2/events.jsonl"
OUT = ROOT / "prototype/data"

BOARD = {"kau_notice": ("일반공지", "s1101", "notice.php"), "kau_acdnoti": ("학사공지", "s1201", "acdnoti.php")}
BODY_MAX = 3200


def mask_pii(t):
    t = re.sub(r"\b\d{6}\s*-\s*[1-4]\d{6}\b", "[주민번호]", t)
    t = re.sub(r"(?<!\d)(19|20)\d{7}(?!\d)", "[학번]", t)  # 9자리 숫자(학번 형태). 날짜(8자리)는 건드리지 않음
    return t


def clean_body(t):
    t = pe.norm(t)
    t = re.sub(r"\n{3,}", "\n\n", t)
    return mask_pii(t).strip()


def load_events():
    last = {}
    if not EVENTS.exists():
        return last
    for ln in EVENTS.read_text(encoding="utf-8").splitlines():
        ln = ln.strip()
        if not ln.endswith("}"):
            continue
        try:
            e = json.loads(ln)
        except Exception:
            continue
        if e.get("board") not in BOARD:
            continue
        last[e["doc_id"]] = e
    return last


def main():
    titles = json.loads(TITLES.read_text(encoding="utf-8"))
    menus = json.loads(MENUS.read_text(encoding="utf-8")) if MENUS.exists() else []
    contacts = json.loads(DEPTC.read_text(encoding="utf-8")) if DEPTC.exists() else []
    alias = json.loads(ALIAS.read_text(encoding="utf-8")) if ALIAS.exists() else {}
    events = load_events()
    IR = ROOT / "data/image_reads.json"
    img_reads = json.loads(IR.read_text(encoding="utf-8")) if IR.exists() else {}
    ocr_res = oi.load_results()  # {doc_id: {images:[{text,conf}], text}}. 파일이 없으면 {}

    docs = {}
    for n in titles:
        key = "%s:%s" % (n["code"], n["seq"])
        docs[key] = {"id": "n%d" % n["seq"], "board": n["board"], "code": n["code"], "seq": n["seq"], "title": n["title"],
                     "dept": n.get("dept", ""), "date": n["date"], "url": n["url"], "hb": False}
    new_ids = []
    for did, e in events.items():
        name, code, php = BOARD[e["board"]]
        seq = int(e["seq"])
        key = "%s:%s" % (code, seq)
        base = dt.date.fromisoformat(e["posted_at"][:10])
        body = clean_body(e.get("body_text") or "")
        ir = img_reads.get(did)
        used_ir = False
        if ir and len(body) < 400:  # 본문이 이미지뿐인 글: 이미지 속 글자를 읽어 옮긴 텍스트(AI 판독, 사람 검수 전)를 본문 뒤에 붙인다
            body = (body + "\n" + clean_body(ir["text"])).strip()
            used_ir = True
        oc_txt, oc_conf = ("", 0.0) if (used_ir or len(body) >= 400) else oi.ocr_text(ocr_res.get(did))  # 이미지 OCR 글자(자동 인식, 사람 검수 전)
        r0 = pe.extract(body, base, e["title"]) if oc_txt else None  # OCR 글자를 넣기 전 결과: 어떤 구간이 OCR에서 새로 생겼는지 가리는 데 쓴다
        if oc_txt:
            body = (body + "\n" + clean_body(oc_txt)).strip()
        r = pe.extract(body, base, e["title"])
        if oc_txt:
            oi.tag_ocr_periods(r, r0)  # OCR에서 새로 생긴 구간에 periods[].src='ocr'
        atts = [{"n": a.get("name", "")[:80], "x": (a.get("ext") or "").lower(), "u": a.get("url", "")} for a in (e.get("attachments") or [])]
        imgs = [u for u in (e.get("images") or []) if str(u).startswith("http")]
        d = docs.get(key)
        if d is None:
            d = {"id": "n%d" % seq, "board": name, "code": code, "seq": seq, "url": e["url"]}
            docs[key] = d
            new_ids.append(d["id"])
        if oc_txt:
            d.update({"ocrtxt": len(oc_txt), "ocrc": oc_conf})
        d.update({"title": e["title"].replace("&#039;", "'"), "dept": e.get("dept") or d.get("dept", ""), "date": e["posted_at"][:10],
                  "hb": True, "pin": str(e.get("pinned")) == "True", "body": body[:BODY_MAX], "bl": len(body),
                  "per": r["periods"], "roll": r["rolling"], "amend": r["amend"],
                  "att": atts, "img": len(imgs), "ocr": bool(e.get("needs_ocr")), "ir": used_ir, "hash": e.get("content_hash", ""),
                  "upd": e.get("updated_note"), "ts": e.get("ts")})
    out_docs = sorted(docs.values(), key=lambda d: (d["date"], d["seq"]), reverse=True)
    # 학생 표현: 12/08 목록 기준(n{seq}). 새 글에는 없음
    OUT.mkdir(parents=True, exist_ok=True)
    meta = {"built": dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).isoformat(timespec="seconds"),
            "titles_src": "2026-12-08 목록 7,827건", "events": len(events), "docs": len(out_docs),
            "with_body": sum(1 for d in out_docs if d["hb"]), "new_after_list": new_ids,
            "last_crawl": max((e.get("ts") or "" for e in events.values()), default="")}
    (OUT / "corpus.json").write_text(json.dumps({"meta": meta, "docs": out_docs}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    chg = []
    for e in events.values():
        chg.append({"ts": e.get("ts"), "title": e["title"], "board": BOARD[e["board"]][0], "date": e["posted_at"][:10],
                    "op": "update" if int(e.get("version") or 1) > 1 else "new", "id": "n" + str(e["seq"])})
    # 과거 글을 뒤늦게 채워 넣은 수집(백필)은 '새 글'이 아니다: 게시일이 최근 30일 안이거나 내용이 고쳐진 글만 보여 준다
    cut = (dt.date.today() - dt.timedelta(days=30)).isoformat()
    chg = [c for c in chg if c["op"] == "update" or c["date"] >= cut]
    chg.sort(key=lambda c: c["ts"] or "", reverse=True)
    (OUT / "changes.json").write_text(json.dumps(chg[:40], ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (OUT / "alias.json").write_text(json.dumps(alias, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (OUT / "menus.json").write_text(json.dumps(menus, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (OUT / "contacts.json").write_text(json.dumps(contacts, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(json.dumps(meta, ensure_ascii=False))
    for f in ("corpus.json", "alias.json", "menus.json", "contacts.json"):
        print(f, (OUT / f).stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()

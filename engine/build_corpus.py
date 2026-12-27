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
import json, os, re, sys, gzip, datetime as dt, hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
S = ROOT.parents[1]
sys.path.insert(0, str(ROOT / "engine"))
import period_extract as pe
import ocr_images as oi  # 이미지 OCR 결과 읽기(ocr/ocr_results.json이 없으면 아무 일도 하지 않는다)

SEARCH = Path(os.environ.get("KAU_SEARCH_DIR") or S / "tmp/search")
TITLES = SEARCH / "kau_notices.json"
MENUS = SEARCH / "menus.json"
DEPTC = SEARCH / "dept_contacts.json"
ALIAS = SEARCH / "alias_map.json"
ALIAS_S = SEARCH / "alias_series.json"
SERIES = SEARCH / "series_recent.json"
EVENTS = ROOT / "data_v2/events.jsonl"
CALENDAR = ROOT / "data_v2/calendar.json"  # 학사일정 표(engine/school_calendar.py가 하루 한 번 읽어 둔다). 없으면 학사일정 답 없이 만든다
OUT = Path(os.environ.get("KAU_CORPUS_OUT") or ROOT / "prototype/data")  # 시험 빌드는 KAU_CORPUS_OUT 으로 다른 폴더에 쓴다

BOARD = {"kau_notice": ("일반공지", "s1101", "notice.php"), "kau_acdnoti": ("학사공지", "s1201", "acdnoti.php"),
         "kau_scholnoti": ("장학/대출공지", "s1301", "scholnoti.php"), "kau_event": ("행사공지", "s1401", "event.php")}
# 본문 백필(2026-12-16, collector/backfill): 옛 글을 뒤늦게 채운 수집분은 events_backfill.jsonl 에 따로 쌓는다.
# 검증(개인정보 스캔, 전체 시험, 구/신 측정)을 마친 게시판만 말뭉치에 올린다. 환경변수 KAU_BACKFILL_BOARDS(쉼표 구분)로 덮어쓸 수 있다.
EVENTS_BF = Path(os.environ.get("KAU_EVENTS_BF") or ROOT / "data_v2/events_backfill.jsonl")
BACKFILL_BOARDS_DEFAULT = "kau_notice,kau_acdnoti,kau_scholnoti,kau_event"  # 검증을 마친 게시판(2026-12-16: 일반·학사·장학/대출·행사 4곳 모두. 개인정보 점검, 전체 시험, 블라인드·변형·개발·홀드아웃 측정을 통과)
BODY_MAX = 8000   # 본문을 자르는 길이. 가장 긴 공지(수강신청 안내)가 6,500자쯤이라 그보다 넉넉히 둔다. 3,200자였을 때는 긴 안내문의 뒤쪽 절반이 빠졌다


def mask_pii(t):
    t = re.sub(r"\b\d{6}\s*-\s*[1-4]\d{6}\b", "[주민번호]", t)
    t = re.sub(r"(?<!\d)(19|20)\d{7}(?!\d)", "[학번]", t)  # 9자리 숫자(학번 형태). 날짜(8자리)는 건드리지 않음
    return t


ZW_RE = re.compile("[\u200b\u200c\u200d\u2060\ufeff]")


def clean_title(t):
    """제목 앞뒤에 붙은 보이지 않는 글자(BOM, 제로폭 공백)와 HTML 따옴표 코드를 정리한다."""
    return ZW_RE.sub("", (t or "").replace("&#039;", "'")).strip()


SID_RE = re.compile(r"(?<!\d)(?:19|20)\d{7}(?!\d)")
NAME_ROW_RE = re.compile(r"(?m)^[가-힣]{2,4}\s*\|\s*[^|\n]{2,30}(?:학과|학부|전공)\s*(?:\||$)")


SID_MASKED_RE = re.compile(r"(?<!\d)(?:19|20)\d{2}\*{2,5}\d{2,4}(?!\d)")  # 학교가 가려서 올린 학번(2020***083)
NAME_MASKED_RE = re.compile(r"(?<![가-힣])[가-힣]\*[가-힣]{1,2}(?![가-힣])")  # 학교가 가려서 올린 이름(이*희)


def personal_list_like(raw_body):
    """학번 형태(가려진 것 포함)가 3개 이상이거나 가려진 이름이 5개 이상이거나 '이름 | 학과' 줄이 3줄 이상이면 개인 명단 본문으로 보고 말뭉치에 넣지 않는다."""
    b = raw_body or ""
    return (len(SID_RE.findall(b)) + len(SID_MASKED_RE.findall(b)) >= 3 or len(NAME_MASKED_RE.findall(b)) >= 5
            or len(NAME_ROW_RE.findall(b)) >= 3)


def clean_body(t):
    t = pe.norm(t)
    t = re.sub(r"\n{3,}", "\n\n", t)
    return mask_pii(t).strip()


def same_pictures(rec, e):
    """읽어 둔 글(rec)이 지금 공지에 실린 그림에서 나온 것인지. 학교가 그림을 바꾸거나 빼면 옛 글을 쓰지 않는다. 견줄 것이 없으면 그대로 쓴다."""
    if rec.get("sig") and e.get("embedded") is not None:
        return rec["sig"] == e["embedded"]
    linked = {hashlib.md5(u.encode()).hexdigest()[:10] for u in (e.get("images") or []) if str(u).startswith("http")}
    read = {Path(f).stem for f in (rec.get("files") or [i.get("file") for i in rec.get("images") or []]) if f}
    return not linked or not read or bool(linked & read)


def put_picture_text(e, text):
    """그림에서 읽은 글을 그림이 있던 자리에 넣는다. 반환: (본문, 넣은 글이 시작되는 줄, 끝난 다음 줄)
    수집기가 자리(pictures_at: 그림 앞에 있는 글의 줄 수)를 적어 두지 않은 글은 본문 뒤에 붙인다."""
    lines = (e.get("body_text") or "").split("\n") if e.get("body_text") else []
    at = e.get("pictures_at") or {}
    spots = (at.get("embedded") or []) + (at.get("linked") or [])
    k = min(min(spots), len(lines)) if spots else len(lines)
    if k == 0 and len("".join(lines)) >= 60:   # 맨 위에 얹은 포스터: 사람이 친 본문을 먼저 두고 포스터 글을 뒤에 붙인다
        k = len(lines)
    head, mid, tail = clean_body("\n".join(lines[:k])), clean_body(text), clean_body("\n".join(lines[k:]))
    first = mid.split("\n", 1)
    same = lambda x: re.sub(r"[^가-힣A-Za-z0-9]", "", re.sub(r"^\s*(?:\d{1,2}|[가-하])\s*[.)]", "", x))
    if head and len(first) == 2 and same(first[0]) and same(first[0]) == same(head.rsplit("\n", 1)[-1]):  # 바로 앞줄에 같은 제목이 있으면 한 번만 둔다
        mid = first[1]
    a = head.count("\n") + 1 if head else 0
    return "\n".join(x for x in (head, mid, tail) if x).strip(), a, a + mid.count("\n") + 1


def _read_events(path, boards, last):
    if not path.exists():
        return
    for ln in path.read_text(encoding="utf-8").splitlines():
        ln = ln.strip()
        if not ln.endswith("}"):
            continue
        try:
            e = json.loads(ln)
        except Exception:
            continue
        if e.get("board") not in boards:
            continue
        old = last.get(e["doc_id"])
        if old is not None and (old.get("ts") or "") > (e.get("ts") or ""):
            continue  # 더 늦게 읽은 판이 이미 있다(정기 갱신과 백필이 같은 글을 읽었을 때는 늦게 읽은 쪽이 이긴다)
        last[e["doc_id"]] = e


def load_events():
    last = {}
    _read_events(EVENTS, set(BOARD), last)
    bf = os.environ.get("KAU_BACKFILL_BOARDS", BACKFILL_BOARDS_DEFAULT)
    boards = {b.strip() for b in bf.split(",") if b.strip() in BOARD}
    if boards:
        _read_events(EVENTS_BF, boards, last)  # 같은 글이 두 파일에 있으면 ts(읽은 시각)가 더 늦은 쪽이 이긴다
    return last


def main():
    titles = json.loads(TITLES.read_text(encoding="utf-8")) if TITLES.exists() else []
    menus = json.loads(MENUS.read_text(encoding="utf-8")) if MENUS.exists() else []
    if CALENDAR.exists():
        cal = json.loads(CALENDAR.read_text(encoding="utf-8"))
        for m in menus:  # 학사일정 메뉴 항목에 날짜표를 딸려 보낸다. 화면과 질문 API가 같은 표를 읽는다
            if m.get("url") == cal.get("url") and cal.get("rows"):
                m["cal"] = {"read": cal.get("read", ""), "rows": cal["rows"]}
    contacts = json.loads(DEPTC.read_text(encoding="utf-8")) if DEPTC.exists() else []
    alias = json.loads(ALIAS.read_text(encoding="utf-8")) if ALIAS.exists() else {}
    events = load_events()
    IR = ROOT / "data/image_reads.json"
    img_reads = json.loads(IR.read_text(encoding="utf-8")) if IR.exists() else {}
    ocr_res = oi.load_results()  # {doc_id: {images:[{text,conf}], text}}. 파일이 없으면 {}

    docs = {}
    for n in titles:
        key = "%s:%s" % (n["code"], n["seq"])
        docs[key] = {"id": "n%d" % n["seq"], "board": n["board"], "code": n["code"], "seq": n["seq"], "title": clean_title(n["title"]),
                     "dept": n.get("dept", ""), "date": n["date"], "url": n["url"], "hb": False}
    new_ids = []
    personal_excluded = []
    removed = []
    for did, e in events.items():
        name, code, php = BOARD[e["board"]]
        seq = int(e["seq"])
        key = "%s:%s" % (code, seq)
        if e.get("removed"):  # 학교가 게시판에서 내린 공지(상세 쪽이 '삭제된 게시물입니다'라고 답한 글): 제목도 남기지 않는다
            docs.pop(key, None)
            removed.append(did)
            continue
        # 본문을 싣지 않는 글 두 가지: 수집기가 제목만 남긴 글(title_only, 명단류 제목이라 상세를 요청하지 않음)과
        # 읽고 보니 개인 명단인 글. 제목 목록에 없던 새 글이면 제목 항목만 만든다(제목·부서·날짜는 게시판 목록에 그대로 보이는 값).
        title_only = bool(e.get("title_only"))
        if title_only or personal_list_like(e.get("body_text")):
            if not title_only:
                personal_excluded.append(did)
            if key not in docs and e.get("posted_at"):
                docs[key] = {"id": "n%d" % seq, "board": name, "code": code, "seq": seq, "title": clean_title(e["title"]),
                             "dept": e.get("dept") or "", "date": e["posted_at"][:10], "url": e["url"], "hb": False}
                new_ids.append("n%d" % seq)
            continue
        base = dt.date.fromisoformat(e["posted_at"][:10])
        body = clean_body(e.get("body_text") or "")
        ir = img_reads.get(did)
        used_ir = False
        # 그림 속 글자를 읽어 옮긴 글(AI 판독, 사람 검수 전)을 그림이 있던 자리에 넣는다. 본문에 통째로 박힌 그림(embed)은 본문이 길어도 넣는다
        seen = bool(ir and (ir.get("embed") or len(body) < 400) and same_pictures(ir, e))   # 그림을 보았는지. 본문에 없는 새 내용이 없던 그림은 text 가 빈 글이다
        if seen and ir["text"]:
            body, _, _ = put_picture_text(e, ir["text"])
            used_ir = True
        oc_txt, oc_conf = ("", 0.0)
        oc = ocr_res.get(did)
        if oc and not seen and len(body) < 400 and same_pictures(oc, e):  # 이미지 OCR 글자(자동 인식, 사람 검수 전)
            oc_txt, oc_conf = oi.ocr_text(oc)
            if personal_list_like(oc_txt):  # 명단을 찍은 그림
                oc_txt, oc_conf = ("", 0.0)
        r0 = pe.extract(body, base, e["title"]) if oc_txt else None  # OCR 글자를 넣기 전 결과: 어떤 구간이 OCR에서 새로 생겼는지 가리는 데 쓴다
        ocr_at = None
        if oc_txt:
            body, *ocr_at = put_picture_text(e, oc_txt)  # 기계가 읽은 글의 시작 줄과 끝 줄. 글자 정리(clean_corpus.js)가 그 사이만 잘못 읽힌 글로 다룬다
        r = pe.extract(body, base, e["title"])
        if oc_txt:
            oi.tag_ocr_periods(r, r0)  # OCR에서 새로 생긴 구간에 periods[].src='ocr'
        atts = [{"n": a.get("name", "")[:80], "x": (a.get("ext") or "").lower(), "u": a.get("url", "")} for a in (e.get("attachments") or [])]
        imgs = [u for u in (e.get("images") or []) if str(u).startswith("http") and "mode=read" not in u]  # 주소가 빈 그림은 공지 주소로 적혀 있다
        # 본문에 통째로 박힌 그림은 주소가 없다. 수집기가 적어 둔 그림 지문("개수:값")에서 개수를 더한다
        n_img = len(imgs) + int((e.get("embedded") or ("1" if ir and ir.get("embed") else "0")).split(":")[0])
        d = docs.get(key)
        if d is None:
            d = {"id": "n%d" % seq, "board": name, "code": code, "seq": seq, "url": e["url"]}
            docs[key] = d
            new_ids.append(d["id"])
        if oc_txt:
            d.update({"ocrtxt": len(oc_txt), "ocrc": oc_conf, "ocrat": ocr_at})
        d.update({"title": clean_title(e["title"]), "dept": e.get("dept") or d.get("dept", ""), "date": e["posted_at"][:10],
                  "hb": True, "pin": str(e.get("pinned")) == "True", "body": body[:BODY_MAX], "bl": len(body),
                  "per": r["periods"], "roll": r["rolling"], "amend": r["amend"],
                  "att": atts, "img": n_img, "ocr": bool(e.get("needs_ocr") or oc_txt), "ir": used_ir, "hash": e.get("content_hash", ""),
                  "upd": e.get("updated_note"), "ts": e.get("ts")})
    out_docs = sorted(docs.values(), key=lambda d: (d["date"], d["seq"]), reverse=True)
    # 학생 표현: 12/08 목록 기준(n{seq}). 새 글에는 없음
    OUT.mkdir(parents=True, exist_ok=True)
    meta = {"built": dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).isoformat(timespec="seconds"),
            "titles_src": "2026-12-08 목록 7,827건", "events": len(events), "docs": len(out_docs),
            "with_body": sum(1 for d in out_docs if d["hb"]), "new_after_list": new_ids,
            "last_crawl": max((e.get("ts") or "" for e in events.values()), default=""),
            "personal_excluded": len(personal_excluded), "removed": len(removed)}
    (OUT / "corpus.json").write_text(json.dumps({"meta": meta, "docs": out_docs}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    chg = []
    hidden = set(personal_excluded) | set(removed)
    for did_, e in events.items():
        if did_ in hidden:
            continue
        # changed_at: 글이 실제로 올라오거나 고쳐진 때. 같은 글을 다시 읽어 항목만 보탠 기록(ts만 늦음)이 '수정'으로 보이지 않게 한다
        chg.append({"ts": e.get("changed_at") or e.get("ts"), "title": clean_title(e["title"]), "board": BOARD[e["board"]][0], "date": e["posted_at"][:10],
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

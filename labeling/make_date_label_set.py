"""날짜 추출 정답표 라벨 세트 만들기.
- 입력: ../data/events.jsonl (수집기 결과, 같은 doc_id는 마지막 줄만 사용)
- 규칙 기반 추출기나 AI의 결과는 쓰지 않는다. 아래 정규식은 표본을 고르게 뽑기 위한 힌트일 뿐이고, 라벨러 화면에는 나오지 않는다.
- 출력: date_label_tool.html (본문까지 포함한 단일 파일), date_label_items.json (배정표)
사용: python3 make_date_label_set.py --n 300 --seed 20261214
"""
import argparse, json, random, re, html
from pathlib import Path

HERE = Path(__file__).resolve().parent
ap = argparse.ArgumentParser()
ap.add_argument("--events", default=str(HERE.parent / "data" / "events.jsonl"))
ap.add_argument("--n", type=int, default=300)
ap.add_argument("--per-stratum", type=int, default=35)
ap.add_argument("--double", type=float, default=0.2)
ap.add_argument("--seed", type=int, default=20261214)
a = ap.parse_args()

docs = {}
for line in open(a.events, encoding="utf-8"):
    try: e = json.loads(line)
    except ValueError: continue  # 수집 중인 마지막 줄이 덜 써진 경우
    docs[e["doc_id"]] = e
items = list(docs.values())

DATE = re.compile(r"(\d{4}\s*[.\-/년]\s*\d{1,2}\s*[.\-/월]\s*\d{1,2})|(\d{1,2}\s*[./월]\s*\d{1,2}\s*일?)")
def hints(e):
    t = (e.get("title") or ""); b = (e.get("body_text") or ""); both = t + "\n" + b
    h = set()
    nd = len(DATE.findall(both))
    if nd == 0: h.add("날짜 없음")
    if re.search(r"(연장|정정|변경|재공고|재안내|Updated|수정|취소|연기)", t): h.add("연장·정정")
    if len(b) < 120 and [u for u in (e.get("images") or []) if u.startswith("http")]: h.add("포스터뿐")
    if re.search(r"(1\s*차|2\s*차|\d\s*회차|\d\s*기)", both): h.add("다회차")
    if re.search(r"(마감|까지)", both) and nd <= 2: h.add("마감만")
    if nd >= 2 and re.search(r"[~∼\-–]", both): h.add("범위")
    if re.search(r"(상시|수시|연중)", both): h.add("상시")
    return h or {"기타"}

rng = random.Random(a.seed)
rng.shuffle(items)
bucket = {}
for e in items:
    for h in hints(e): bucket.setdefault(h, []).append(e)
chosen, seen = [], set()
for h, lst in sorted(bucket.items(), key=lambda kv: len(kv[1])):
    k = 0
    for e in lst:
        if k >= a.per_stratum: break
        if e["doc_id"] in seen: continue
        chosen.append(e); seen.add(e["doc_id"]); k += 1
for e in items:
    if len(chosen) >= a.n: break
    if e["doc_id"] not in seen: chosen.append(e); seen.add(e["doc_id"])
chosen = chosen[: a.n]
rng.shuffle(chosen)

n_double = int(round(len(chosen) * a.double))
dbl = set(rng.sample(range(len(chosen)), n_double))
out, rest = [], [i for i in range(len(chosen)) if i not in dbl]
half = {i: ("A" if k % 2 == 0 else "B") for k, i in enumerate(rest)}
for i, e in enumerate(chosen):
    assign = "AB" if i in dbl else half[i]
    out.append({
        "id": e["doc_id"], "no": i + 1, "assign": assign, "url": e["url"], "title": e["title"],
        "posted_at": e.get("posted_at"), "dept": e.get("dept"), "body": e.get("body_text") or "",
        "images": [u for u in (e.get("images") or []) if u.startswith("http")][:8], "attachments": [x.get("name") for x in (e.get("attachments") or [])],
    })
meta = {"seed": a.seed, "n": len(out), "double": len(dbl),
        "strata_available": {h: len(l) for h, l in bucket.items()},
        "strata_in_sample": {h: sum(1 for e in chosen if h in hints(e)) for h in bucket}}
(HERE / "date_label_items.json").write_text(json.dumps({"meta": meta, "items": [{k: v for k, v in x.items() if k not in ("body",)} for x in out]}, ensure_ascii=False, indent=1), encoding="utf-8")
tpl = (HERE / "date_label_tool.template.html").read_text(encoding="utf-8")
payload = json.dumps(out, ensure_ascii=False).replace("</", "<\\/")
(HERE / "date_label_tool.html").write_text(tpl.replace("/*__ITEMS__*/[]", payload), encoding="utf-8")
print(json.dumps(meta, ensure_ascii=False, indent=1))

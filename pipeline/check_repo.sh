#!/usr/bin/env bash
# 공개 저장소(repo_out/ 또는 지정 폴더)에 공지 본문 전체·원본 수집 자료가 들어갔는지 검사한다.
# 사용: bash pipeline/check_repo.sh [폴더] [--max-ko 700]
#   1) 파일 크기 상위 목록
#   2) 금지 파일: raw_html, events.jsonl, *.sqlite/*.db, 수집기 원본 폴더(data_v2), 본문 전체가 든 말뭉치(corpus.json의 body 필드), 평가용 비공개 자료
#   3) 한글 본문이 긴 JSON 탐지: 문자열 값 하나의 한글 글자 수가 한도(기본 700자)를 넘으면 본문 재배포로 보고 실패
#   4) 내 컴퓨터 경로(/Users/...)나 개인 연락처가 파일에 남았는지
# 하나라도 걸리면 종료 코드 1.
set -uo pipefail
DIR="${1:-$(cd "$(dirname "$0")/.." && pwd)/repo_out}"
MAXKO=700
if [ "${2:-}" = "--max-ko" ]; then MAXKO="${3:-700}"; fi
[ -d "$DIR" ] || { echo "폴더가 없습니다: $DIR"; exit 2; }
python3 - "$DIR" "$MAXKO" <<'PY'
import json, os, re, sys
root, maxko = sys.argv[1], int(sys.argv[2])
HAN = re.compile(r"[가-힣]")
files = []
for dp, dn, fn in os.walk(root):
    if ".git" in dp.split(os.sep):
        continue
    for f in fn:
        p = os.path.join(dp, f)
        files.append((os.path.getsize(p), p))
files.sort(reverse=True)
total = sum(s for s, _ in files)
print("== 1. 파일 크기 상위 15 (전체 %d개, %.2f MB)" % (len(files), total / 1e6))
for s, p in files[:15]:
    print("  %9d  %s" % (s, os.path.relpath(p, root)))
bad = []
print("== 2. 금지 파일")
FORBID = [(r"(?:^|/)(?:attachments|image_reads|ocr_results)\.json$", "비공개 색인"), (r"(?i:\.(?:hwp|hwpx|pdf|pfx|pem|key|pyc))$", "첨부 원본 또는 로컬 파일"), (r"(^|/)(?:\.env[^/]*|\.checks/|__pycache__/)", "로컬 환경 파일"), (r"(^|/)raw_html(/|$)", "수집 원본 HTML"), (r"events\.jsonl$", "수집 이벤트(본문 포함)"), (r"\.(sqlite|sqlite3|db)$", "수집 DB"),
          (r"(^|/)data_v2(/|$)", "수집기 산출 폴더"), (r"(^|/)(shard_.*items|date_label_items)\.json$", "본문이 든 라벨링 자료"), (r"date_label_tool\.html$", "본문이 내장된 라벨링 도구"),
          (r"(^|/)eval_data(/|$)", "비공개 평가 자료"), (r"\.jsonl$", "jsonl(본문 가능성)")]
for s, p in files:
    rel = os.path.relpath(p, root)
    for pat, why in FORBID:
        if re.search(pat, rel):
            bad.append("금지 파일: %s (%s)" % (rel, why))
    if os.path.basename(p) == "corpus.json":
        try:
            d = json.load(open(p, encoding="utf-8"))
            nb = sum(1 for x in d.get("docs", []) if x.get("body"))
            if nb:
                bad.append("본문 전체 말뭉치: %s (body 필드 %d건)" % (rel, nb))
        except Exception as e:
            bad.append("corpus.json 읽기 실패: %s" % rel)
print("  걸린 것 %d건" % len(bad))
print("== 3. 한글이 긴 문자열(한도 %d자) 탐지" % maxko)
longs = []
per_file_ko = []
def walk(o, rel):
    if isinstance(o, str):
        n = len(HAN.findall(o))
        if n > maxko:
            longs.append((n, rel, o[:40].replace("\n", " ")))
        return n
    t = 0
    if isinstance(o, dict):
        for v in o.values():
            t += walk(v, rel)
    elif isinstance(o, list):
        for v in o:
            t += walk(v, rel)
    return t
for s, p in files:
    if p.endswith(".json"):
        rel = os.path.relpath(p, root)
        try:
            d = json.load(open(p, encoding="utf-8"))
        except Exception:
            continue
        k = walk(d, rel)
        per_file_ko.append((k, rel))
per_file_ko.sort(reverse=True)
print("  JSON별 한글 글자 수 상위 6:")
for k, rel in per_file_ko[:6]:
    print("   %9d  %s" % (k, rel))
bk = sum(k for k, rel in per_file_ko if rel.replace(os.sep, "/").startswith("data/bodies/"))
print("  data/bodies/ 한글 글자 수 합계: %d" % bk)
longs.sort(reverse=True)
for n, rel, head in longs[:10]:
    bad.append("한글 %d자짜리 문자열: %s '%s...'" % (n, rel, head))
print("  걸린 것 %d건" % len(longs))
print("== 4. 개인 경로·연락처")
DUMMY_PHONES = {"01012345678", "01000000000", "01011112222"}
leak = 0
TXT = (".md", ".js", ".py", ".sh", ".json", ".html", ".txt", ".yml", ".yaml")
for s, p in files:
    if not p.endswith(TXT) or s > 6_000_000:
        continue
    rel = os.path.relpath(p, root)
    if rel == "pipeline/check_repo.sh":
        continue
    try:
        t = open(p, encoding="utf-8", errors="ignore").read()
    except Exception:
        continue
    if "/Users/" in t and not rel.endswith("check_repo.sh"):
        bad.append("내 컴퓨터 경로가 남음: %s" % rel); leak += 1
    for m in re.finditer(r"(?<![0-9A-Za-z])01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}(?![0-9A-Za-z])", t):  # 영문·숫자에 붙은 숫자열(첨부 주소의 해시 문자열)은 전화번호가 아니다. 한글에 붙은 번호는 그대로 잡는다
        if re.sub(r"\D", "", m.group(0)) in DUMMY_PHONES:  # 시험용 가짜 번호
            continue
        bad.append("휴대전화 번호 형태: %s (%s)" % (rel, m.group(0))); leak += 1; break
print("  걸린 것 %d건" % leak)
print("== 결과")
if bad:
    for b in bad[:40]:
        print("  [실패]", b)
    print("실패 %d건" % len(bad))
    sys.exit(1)
print("통과: 본문 전체·수집 원본이 들어 있지 않습니다. (크기 %.2f MB)" % (total / 1e6))
PY

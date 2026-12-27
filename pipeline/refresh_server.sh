#!/usr/bin/env bash
# 서버용 자동 갱신 한 번(systemd 타이머가 30분마다 부른다).
#   1) 증분 수집(요청 2초 간격, 목록 앞쪽 3쪽, 상세 최대 40건. 일반·학사, 그리고 장학/대출·행사)  2) 말뭉치 다시 만들기  3) 시험 통과해야 다음 단계
#   4) 공개용(slim) 데이터 만들기  5) 공개 저장소의 data/ 만 바꿔 푸시(바뀐 게 없으면 아무것도 안 함)
# 실패하면 공개 데이터는 그대로 두고 /var/lib/kau-refresh/public/status.json 에 이유를 남긴다.
# 멈추기: sudo touch /var/lib/kau-refresh/DISABLED   (지우면 재개)
set -uo pipefail
BASE="${KAU_BASE:-/opt/kau-refresh}"
APP="$BASE/S/artifacts/app"
REPO="$BASE/repo"
STATE="${KAU_STATE:-/var/lib/kau-refresh}"
BRANCH="${KAU_BRANCH:-main}"   # 시험할 때만 바꾼다
export PYTHONPATH="$BASE/lib" PATH="$BASE/node/bin:$PATH" TZ=Asia/Seoul LC_ALL=C.UTF-8
export GIT_SSH_COMMAND="ssh -i $BASE/.ssh/deploy_key -o IdentitiesOnly=yes -o UserKnownHostsFile=$BASE/.ssh/known_hosts -o StrictHostKeyChecking=yes"
mkdir -p "$STATE/logs" "$STATE/public" "$STATE/backup"
LOG="$STATE/logs/run_$(date +%Y%m%d_%H%M%S).log"
exec > >(tee -a "$LOG") 2>&1
echo "[시작] $(date -Iseconds)"

finish() {  # finish <결과> <설명> [종료코드]
  local res="$1" det="${2:-}" code="${3:-0}"
  python3 - "$STATE/public/status.json" "$res" "$det" <<'PY'
import json, sys, datetime
p, res, det = sys.argv[1:4]
now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).isoformat(timespec="seconds")
try: old = json.load(open(p, encoding="utf-8"))
except Exception: old = {}
old.update({"last_run": now, "result": res, "detail": det})
if res in ("ok", "nochange"): old["last_ok"] = now
if res == "ok": old["last_publish"] = now
json.dump(old, open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
PY
  chmod 644 "$STATE/public/status.json" 2>/dev/null
  echo "[끝] $res $det"
  ls -1t "$STATE/logs"/run_*.log 2>/dev/null | tail -n +61 | xargs -r rm -f
  exit "$code"
}

[ -e "$STATE/DISABLED" ] && finish disabled "DISABLED 파일이 있어 멈춤" 0
exec 9>"$STATE/lock"; flock -n 9 || { echo "이미 실행 중"; exit 0; }

# 하루 한 번 상태 백업(수집 DB·이벤트, 최근 3개 보관)
BK="$STATE/backup/state_$(date +%Y%m%d).tar.gz"
[ -e "$BK" ] || { tar -C "$APP" -czf "$BK" data_v2/kau.sqlite data_v2/events.jsonl $( [ -e "$APP/data_v2/events_backfill.jsonl" ] && echo data_v2/events_backfill.jsonl ) && ls -1t "$STATE"/backup/state_*.tar.gz | tail -n +4 | xargs -r rm -f; }

cd "$APP" || finish setup_fail "앱 폴더 없음" 1
echo "[1/5] 증분 수집"
if [ "${KAU_SKIP_CRAWL:-0}" = "1" ]; then
  echo "(KAU_SKIP_CRAWL=1: 학교 서버에 요청하지 않고 저장된 상태로만 다시 만듦)"
else
python3 collector/kau_incremental_crawler.py --db data_v2/kau.sqlite --out data_v2/events.jsonl --raw-dir data_v2/raw_html \
  --boards kau_notice,kau_acdnoti --max-pages 3 --limit-details 40 --delay 2.0 || finish crawl_fail "수집 실패(학교 서버 응답 또는 해석 오류)" 1
# 프로세스가 바뀌면 요청 시계도 초기화된다. 게시판 묶음 경계에서도 최소 2초를 보장한다.
sleep 2.1 || finish crawl_fail "대기 중단: 다음 게시판 요청 취소" 1
# 장학/대출·행사(2026-12-16 추가): 본문 백필로 옛 글은 이미 읽었으니 새 글만 따라간다. 제목에 명단류 낱말이 있는 글은 요청하지 않는다.
python3 collector/kau_incremental_crawler.py --db data_v2/kau.sqlite --out data_v2/events.jsonl --raw-dir data_v2/raw_html \
  --boards kau_scholnoti,kau_event --max-pages 3 --limit-details 40 --delay 2.0 --skip-personal-titles || finish crawl_fail "수집 실패(장학/대출·행사: 학교 서버 응답 또는 해석 오류)" 1
fi

echo "[2/5] 말뭉치 다시 만들기"
python3 engine/build_corpus.py || finish build_fail "말뭉치 만들기 실패" 1

echo "[3/5] 시험"
KAU_DATA="$APP/prototype/data" node "$REPO/tests/run_tests.js" > "$STATE/last_test.json" 2> "$STATE/last_test.err"
FAIL="$(python3 -c "import json;print(json.load(open('$STATE/last_test.json'))['total']['fail'])" 2>/dev/null || echo x)"
PASS="$(python3 -c "import json;print(json.load(open('$STATE/last_test.json'))['total']['pass'])" 2>/dev/null || echo x)"
echo "시험 통과 $PASS 실패 $FAIL"
[ "$FAIL" = "0" ] || finish test_fail "시험 실패 $FAIL건: 공개 데이터는 그대로 둠" 1

echo "[4/5] 공개용(slim) 데이터"
rm -rf "$APP/dist_slim"
python3 "$REPO/pipeline/build_public.py" --src "$REPO" --corpus "$APP/prototype/data/corpus.json" --out "$APP/dist_slim" > "$STATE/last_build_public.log" 2>&1 || { tail -5 "$STATE/last_build_public.log"; finish slim_fail "공개용 빌드 실패" 1; }

python3 pipeline/pii_scan.py "$APP/dist_slim/data" --strict > "$STATE/last_pii.json" || finish pii_fail "공개 전 개인정보 점검 실패: 기존 배포 유지" 1

echo "[5/5] 저장소 data/ 갱신"
cd "$REPO" || finish setup_fail "저장소 폴더 없음" 1
git fetch -q origin "$BRANCH" && git reset -q --hard "origin/$BRANCH" || finish git_fail "저장소 가져오기 실패" 1
CH="$(python3 - "$APP/dist_slim/data" "$REPO/data" <<'PY'
import json, os, shutil, sys
src, dst = sys.argv[1:3]
def norm(p):
    if os.path.basename(p) == "corpus_index.json":
        d = json.load(open(p, encoding="utf-8")); d.get("meta", {}).pop("built", None); return json.dumps(d, sort_keys=True, ensure_ascii=False).encode()
    return open(p, "rb").read()
n = 0
want = set()
for dp, dn, fn in os.walk(src):
    for f in fn:
        s = os.path.join(dp, f); rel = os.path.relpath(s, src); want.add(rel); d = os.path.join(dst, rel)
        if os.path.exists(d):
            try:
                if norm(s) == norm(d): continue
            except Exception: pass
        os.makedirs(os.path.dirname(d), exist_ok=True); shutil.copyfile(s, d); n += 1
for dp, dn, fn in os.walk(dst):
    for f in fn:
        d = os.path.join(dp, f); rel = os.path.relpath(d, dst)
        if rel not in want: os.remove(d); n += 1
print(n)
PY
)"
git add -A data
if git diff --cached --quiet; then finish nochange "바뀐 공개 데이터 없음(시험 $PASS 통과)" 0; fi
bash "$APP/pipeline/check_repo.sh" "$REPO" > "$STATE/last_check_repo.log" 2>&1 || { tail -8 "$STATE/last_check_repo.log"; git reset -q --hard "origin/$BRANCH"; finish leak_check_fail "공개 점검 실패: 푸시하지 않음" 1; }
LAST="$(python3 -c "import json;print(json.load(open('$REPO/data/corpus_index.json'))['meta'].get('last_crawl',''))" 2>/dev/null)"
git -c user.name="Xwing Team" -c user.email="axwing-robotics@users.noreply.github.com" commit -q -m "데이터 자동 갱신 ($(date '+%Y-%m-%d %H:%M') KST, 파일 ${CH}개, 마지막 수집 ${LAST})" || finish git_fail "커밋 실패" 1
git push -q origin "HEAD:$BRANCH" || finish push_fail "푸시 실패(다음 실행에서 다시 시도)" 1
finish ok "파일 ${CH}개 갱신, 시험 $PASS 통과, 커밋 $(git rev-parse --short HEAD)" 0

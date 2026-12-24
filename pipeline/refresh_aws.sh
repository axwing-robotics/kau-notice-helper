#!/usr/bin/env bash
# AWS 서버용 자동 갱신 한 번(systemd 타이머가 07:24부터 23:54까지 30분마다 부른다).
#   1) 증분 수집(요청 2초 간격, 한 번에 하나. 일반·학사, 그리고 장학/대출·행사)
#   2) 새 글이나 바뀐 글이 있을 때만 말뭉치 다시 만들기(본문 전체 자료). 이어서 깨진 글자와 붙은 띄어쓰기를 바로잡고 개인 학번을 뺀다
#   3) 시험과 질문 API 꼴 확인을 통과해야 다음 단계
#   4) 질문 API가 읽는 자료 폴더를 새것으로 바꿈(폴더째 한 번에)  5) 화면용 공개 데이터(본문에서 짧게 옮긴 글만)를 만들어 바꿈  6) API 데우기
# 화면 파일은 공개 저장소 main 사본을 내려받아 보여 주고, 화면이 읽는 data/ 만 이 서버가 만든 것을 준다. 공개 저장소에는 아무것도 올리지 않는다.
# 실패하면 서비스 중인 자료는 그대로 두고 status.json 에 이유를 남긴다. 5)만 실패하면 화면은 앞 데이터를 그대로 보여 준다.
# 멈추기: sudo touch /var/lib/kau-refresh/DISABLED   (지우면 재개)
set -uo pipefail
BASE="${KAU_BASE:-/opt/kau-refresh}"
APP="$BASE/S/artifacts/app"
STATE="${KAU_STATE:-/var/lib/kau-refresh}"
CODE="${KAU_CODE:-/opt/kau/app}"          # 질문 API와 시험 코드(저장소 사본)
SERVE="$STATE/serve"                       # 질문 API가 읽는 곳: $SERVE/data -> rel_날짜_시각
API="${KAU_API:-http://127.0.0.1:8795}"
export PYTHONPATH="$BASE/lib" PATH="/opt/node/bin:$PATH" TZ=Asia/Seoul LC_ALL=C.UTF-8
mkdir -p "$STATE/logs" "$STATE/public" "$STATE/backup" "$STATE/build" "$SERVE" "$STATE/pubdata"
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
  ls -1t "$STATE/logs"/run_*.log 2>/dev/null | tail -n +121 | xargs -r rm -f
  exit "$code"
}

[ -e "$STATE/DISABLED" ] && finish disabled "DISABLED 파일이 있어 멈춤" 0
exec 9>"$STATE/lock"; flock -n 9 || { echo "이미 실행 중"; exit 0; }

DV="$APP/data_v2"   # 수집 DB와 이벤트(서버에서는 $STATE/data_v2 를 가리키는 링크)
EV="$DV/events.jsonl"

# 하루 한 번 상태 백업(수집 DB·이벤트, 최근 3개 보관)
BK="$STATE/backup/state_$(date +%Y%m%d).tar.gz"
[ -e "$BK" ] || { tar -C "$DV" -czf "$BK" kau.sqlite events.jsonl $( [ -e "$DV/events_backfill.jsonl" ] && echo events_backfill.jsonl ) && ls -1t "$STATE"/backup/state_*.tar.gz | tail -n +4 | xargs -r rm -f; }

# 화면 사본: 공개 저장소 main 을 그대로 따라간다. 실패해도 갱신은 계속한다.
SITE="$STATE/site"
if [ -d "$SITE/.git" ]; then
  ( cd "$SITE" && timeout 90 git fetch -q --depth 1 origin main && git reset -q --hard FETCH_HEAD && echo "화면 사본 $(git rev-parse --short HEAD)" ) || echo "(화면 사본 갱신 실패: 다음 실행에서 다시 시도)"
fi

cd "$APP" || finish setup_fail "앱 폴더 없음" 1
echo "[1/6] 증분 수집"
if [ "${KAU_SKIP_CRAWL:-0}" = "1" ]; then
  echo "(KAU_SKIP_CRAWL=1: 학교 서버에 요청하지 않고 저장된 상태로만 다시 만듦)"
else
python3 collector/kau_incremental_crawler.py --db "$DV/kau.sqlite" --out "$EV" --raw-dir "$DV/raw_html" \
  --boards kau_notice,kau_acdnoti --max-pages 3 --limit-details 40 --delay 2.0 || finish crawl_fail "수집 실패(학교 서버 응답 또는 해석 오류)" 1
# 프로세스가 바뀌면 요청 시계도 초기화된다. 게시판 묶음 경계에서도 최소 2초를 보장한다.
sleep 2.1 || finish crawl_fail "대기 중단: 다음 게시판 요청 취소" 1
# 장학/대출·행사: 제목이 명단류인 글은 상세를 요청하지 않고 제목만 남긴다.
python3 collector/kau_incremental_crawler.py --db "$DV/kau.sqlite" --out "$EV" --raw-dir "$DV/raw_html" \
  --boards kau_scholnoti,kau_event --max-pages 3 --limit-details 40 --delay 2.0 --skip-personal-titles || finish crawl_fail "수집 실패(장학/대출·행사: 학교 서버 응답 또는 해석 오류)" 1
fi

# 새 글도 바뀐 글도 없고 코드도 그대로면 다시 만들지 않는다(서버 CPU를 아낀다). 날짜가 바뀌면 하루 한 번은 다시 만든다.
SIG="$( { date +%Y%m%d; cat engine/*.py "$CODE"/pipeline/clean_corpus.js "$CODE"/pipeline/clean/*.js "$CODE"/pipeline/build_public.py "$CODE"/js/*.js "$CODE"/chat/kau-bridge.js "$CODE"/mcp/*.js 2>/dev/null; stat -c '%s' "$EV" "$DV/events_backfill.jsonl" ocr/ocr_results.json data/image_reads.json 2>/dev/null; } | sha256sum | cut -c1-24)"
if [ "${KAU_FORCE_BUILD:-0}" != "1" ] && [ -e "$SERVE/data/corpus.json" ] && [ "$(cat "$STATE/last_build.sig" 2>/dev/null)" = "$SIG" ]; then
  finish nochange "새 글 없음: 서비스 중인 자료 그대로" 0
fi

echo "[2/6] 말뭉치 다시 만들기"
NEW="$STATE/build/new"
rm -rf "$NEW"; mkdir -p "$NEW"
KAU_CORPUS_OUT="$NEW" python3 engine/build_corpus.py > "$STATE/last_build.log" 2>&1 || { tail -5 "$STATE/last_build.log"; finish build_fail "말뭉치 만들기 실패" 1; }
head -c 300 "$STATE/last_build.log"; echo
# 질문 API와 화면이 같은 글을 읽도록 말뭉치 단계에서 한 번만 정리한다. 실패하면 정리 안 된 자료를 내보내지 않고 앞 자료를 그대로 둔다
node "$CODE/pipeline/clean_corpus.js" "$NEW" > "$STATE/last_clean.log" 2>&1 || { tail -3 "$STATE/last_clean.log"; finish build_fail "글자 정리 실패" 1; }
tail -c 300 "$STATE/last_clean.log"
NDOC="$(python3 -c "import json;print(json.load(open('$NEW/corpus.json'))['meta']['docs'])" 2>/dev/null || echo 0)"
ODOC="$(python3 -c "import json;print(json.load(open('$SERVE/data/corpus.json'))['meta']['docs'])" 2>/dev/null || echo 0)"
echo "공지 수: 새것 $NDOC, 서비스 중 $ODOC"
[ "$NDOC" -ge 7000 ] && [ "$NDOC" -ge $((ODOC - 30)) ] || finish build_fail "공지 수가 줄었음(새것 $NDOC, 서비스 중 $ODOC): 자료를 바꾸지 않음" 1

echo "[3/6] 시험"
KAU_DATA="$NEW" node "$CODE/tests/run_tests.js" > "$STATE/last_test.json" 2> "$STATE/last_test.err"
FAIL="$(python3 -c "import json;print(json.load(open('$STATE/last_test.json'))['total']['fail'])" 2>/dev/null || echo x)"
PASS="$(python3 -c "import json;print(json.load(open('$STATE/last_test.json'))['total']['pass'])" 2>/dev/null || echo x)"
echo "시험 통과 $PASS 실패 $FAIL"
[ "$FAIL" = "0" ] || finish test_fail "시험 실패 $FAIL건: 서비스 중인 자료는 그대로 둠" 1
KAU_DATA="$NEW" KAU_CODE_DIR="$CODE" KAU_ASOF_SNAPSHOT=0 node "$CODE/pipeline/smoke_api.js" > "$STATE/last_smoke.json" 2> "$STATE/last_smoke.err" \
  || { tail -3 "$STATE/last_smoke.err"; finish smoke_fail "질문 API 꼴 확인 실패: 서비스 중인 자료는 그대로 둠" 1; }

echo "[4/6] 자료 교체"
REL="rel_$(date +%Y%m%d_%H%M%S)"
mkdir "$SERVE/$REL" && cp "$NEW"/*.json "$SERVE/$REL/" && chmod -R a+rX "$SERVE/$REL" || finish publish_fail "자료 폴더 만들기 실패" 1
ln -sfn "$REL" "$SERVE/data.next" && mv -T "$SERVE/data.next" "$SERVE/data" || finish publish_fail "자료 폴더 바꾸기 실패" 1
ls -1dt "$SERVE"/rel_* 2>/dev/null | tail -n +4 | xargs -r rm -rf
echo "$SIG" > "$STATE/last_build.sig"

echo "[5/6] 질문 API 데우기"
bash "$CODE/worker/deploy/aws/warm.sh" "$API" || echo "(데우기 실패: 다음 질문 때 새 자료를 읽음)"

echo "[6/6] 화면용 공개 데이터"
# 화면(브라우저)이 읽는 data/ 를 방금 만든 말뭉치에서 다시 만든다. 본문 전체는 넣지 않고 짧게 옮긴 글만 넣는다(pipeline/build_public.py).
# 개인정보 점검까지 통과해야 바꾼다. 실패하면 앞 데이터를 그대로 둔다.
PUB="$STATE/pubdata"; SLIM="$STATE/build/slim"; PUBNOTE=""
rm -rf "$SLIM"
# 근거 줄 고르기는 공지마다 따로 정해지므로, 지난번과 내용이 같은 공지는 캐시에서 가져온다(바뀐 공지만 다시 계산해 서버 CPU를 아낀다).
if KAU_ORACLE_CACHE="$STATE/build/oracle_cache.json" python3 "$CODE/pipeline/build_public.py" --src "$CODE" --corpus "$NEW/corpus.json" --out "$SLIM" > "$STATE/last_build_public.log" 2>&1 \
   && python3 "$CODE/pipeline/pii_scan.py" "$SLIM/data" --strict > "$STATE/last_pii.json" 2>&1 \
   && [ -s "$SLIM/data/corpus_index.json" ]; then
  PREL="pub_$(date +%Y%m%d_%H%M%S)"
  # 첫 화면이 받는 큰 목록을 미리 압축해 둔다. 실패해도 Caddy가 그때그때 압축하므로 자료 교체는 그대로 한다.
  node "$CODE/pipeline/precompress.js" "$SLIM/data" || { echo "(미리 압축 실패: 압축본 없이 올림)"; find "$SLIM/data" -name '*.br' -delete; }
  if mkdir "$PUB/$PREL" && cp -R "$SLIM/data/." "$PUB/$PREL/" && chmod -R a+rX "$PUB/$PREL" && ln -sfn "$PREL" "$PUB/data.next" && mv -T "$PUB/data.next" "$PUB/data"; then
    ls -1dt "$PUB"/pub_* 2>/dev/null | tail -n +4 | xargs -r rm -rf
    echo "화면용 공개 데이터 교체: $PREL"
  else
    PUBNOTE=", 화면용 데이터 교체 실패"
  fi
else
  tail -3 "$STATE/last_build_public.log" 2>/dev/null
  PUBNOTE=", 화면용 데이터 만들기 실패(앞 데이터 유지)"
fi
rm -rf "$SLIM"
LAST="$(python3 -c "import json;print(json.load(open('$SERVE/data/corpus.json'))['meta'].get('last_crawl',''))" 2>/dev/null)"
finish ok "공지 $NDOC건, 시험 $PASS 통과, 마지막 수집 ${LAST}${PUBNOTE}" 0

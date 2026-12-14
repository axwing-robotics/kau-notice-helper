#!/usr/bin/env bash
# 증분 갱신 한 번: 새 글·수정된 글만 받아서 말뭉치를 다시 만들고, 시험을 통과하면 배포 폴더를 바꾼다.
# 사용: bash pipeline/refresh.sh            (기본: 일반·학사공지 목록 앞쪽 3쪽만 확인, 이미 아는 글이 나오면 멈춤)
# 학교 서버 부담을 줄이려고 요청 간격 2초 이상, 식별 가능한 UA, 공개 페이지만 쓴다.
set -euo pipefail
cd "$(dirname "$0")/.."
PY="${PYTHON:-python3}"
LOG="data_v2/refresh_$(date +%Y%m%d_%H%M%S).log"
mkdir -p data_v2 reports
echo "[1/4] 증분 수집 $(date -Iseconds)" | tee -a "$LOG"
$PY -I collector/kau_incremental_crawler.py --db data_v2/kau.sqlite --out data_v2/events.jsonl --raw-dir data_v2/raw_html \
    --boards kau_notice,kau_acdnoti --max-pages 3 --limit-details 40 --delay 2.0 2>&1 | tee -a "$LOG"
echo "[2/4] 본문이 비어 있는 최근 신청형 글의 첨부 읽기" | tee -a "$LOG"
$PY -I collector/fetch_assets.py --days 45 --limit 12 2>&1 | tee -a "$LOG" || echo "첨부 읽기 실패(건너뜀)" | tee -a "$LOG"
echo "[3/4] 말뭉치 다시 만들기" | tee -a "$LOG"
$PY -I engine/build_corpus.py 2>&1 | tee -a "$LOG"
echo "[4/4] 시험(통과해야 배포)" | tee -a "$LOG"
node prototype/tests/run_tests.js > reports/prototype_test_report.json
node -e "const r=require('./reports/prototype_test_report.json'); console.log('시험', r.total); process.exit(r.total.fail?1:0)" 2>&1 | tee -a "$LOG"
echo "완료 $(date -Iseconds)" | tee -a "$LOG"

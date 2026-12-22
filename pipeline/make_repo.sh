#!/usr/bin/env bash
# 공개 저장소 구조를 repo_out/ 에 만든다. 저장소 루트가 곧 GitHub Pages 루트다(Settings > Pages > Deploy from a branch > main / root).
# 사용: bash pipeline/make_repo.sh [slim|full] [출력 폴더]
#   기본은 slim(공지 본문 전체를 싣지 않는 빌드). full을 고르면 본문이 든 corpus.json이 올라가므로 check_repo.sh가 실패한다.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MODE="${1:-slim}"
OUT="${2:-$ROOT/repo_out}"
DIST="$ROOT/dist_$MODE"
SITE_BASE="${SITE_BASE:-}"   # 예: /kau-notice-helper/  (404.html 홈 링크. 비워 두면 주소에서 계산)

echo "[1/7] 공개용 빌드: $MODE"
python3 "$ROOT/pipeline/build_public.py" --mode "$MODE" ${SITE_BASE:+--site-base "$SITE_BASE"}

if [ "$MODE" = slim ]; then python3 "$ROOT/pipeline/pii_scan.py" "$DIST/data" --strict; fi

echo "[2/7] 저장소 폴더 만들기: $OUT"
rm -rf "$OUT"; mkdir -p "$OUT"
cp -R "$DIST"/. "$OUT"/                     # 사이트 파일 + data/ + .nojekyll + 404.html + robots.txt + DATA_NOTICE.md + notice.html

echo "[3/7] 코드: engine, pipeline, tests, labeling, reports, worker"
mkdir -p "$OUT/engine" "$OUT/pipeline" "$OUT/tests" "$OUT/labeling" "$OUT/reports"
cp "$ROOT"/engine/*.py "$OUT/engine/"
for f in build_public.py pii_scan.py evidence_oracle.js value_lines.js make_repo.sh check_repo.sh measure_transfer.py analyze_corpus_fields.js refresh.sh refresh_server.sh demo_incremental.py; do
  [ -f "$ROOT/pipeline/$f" ] && cp "$ROOT/pipeline/$f" "$OUT/pipeline/"
done
cp "$ROOT"/prototype/tests/*.js "$OUT/tests/"
# 시험 스크립트의 내 컴퓨터 기본 경로를 저장소 안 상대 경로로 바꾼다(평가 자료는 공개하지 않으므로 없으면 안내만 하고 멈춘다)
sed -i.bak -E "s#process\.env\.KAU_SEARCH_DIR *\|\| *'[^']*'#process.env.KAU_SEARCH_DIR || require('path').join(__dirname, '..', 'eval_data') + '/'#" "$OUT"/tests/*.js
rm -f "$OUT"/tests/*.bak
# 저장소 밖(../dist_slim)을 가리키는 후보 경로는 사본에서 뺀다(저장소 루트의 data/가 slim 데이터다)
sed -i.bak -E "s#path\.join\(P, '\.\.', 'dist_slim', 'data'\), ##" "$OUT"/tests/lazy_loader_test.js
rm -f "$OUT"/tests/*.bak
# 라벨링: 스크립트, 도구 템플릿, AI 라벨 결과 요약만(본문이 든 shard·items 파일과 내장형 도구 html은 제외)
cp "$ROOT/labeling/make_date_label_set.py" "$ROOT/labeling/compare_ai_labels.js" "$ROOT/labeling/date_label_tool.template.html" "$OUT/labeling/"
if [ -d "$ROOT/labeling/ai_labels_20261215" ]; then
  mkdir -p "$OUT/labeling/ai_labels_20261215"
  for f in README.md label_guide.md compare_result.json compare_result_v1.json compare_result_v2.json adjudicated.json adjudicated_v1.json adjudicated_v2.json out_A_1.json out_A_2.json out_A_3.json out_A_4.json out_A_5.json out_B_1.json out_B_2.json out_B_3.json out_B_4.json out_B_5.json out_A_v1.json out_B_v1.json out_GEM_v2.json out_GPT_v2.json valid_ids.json; do
    [ -f "$ROOT/labeling/ai_labels_20261215/$f" ] && cp "$ROOT/labeling/ai_labels_20261215/$f" "$OUT/labeling/ai_labels_20261215/"
  done
fi
cp "$ROOT"/reports/*.md "$ROOT"/reports/prototype_test_report.json "$ROOT"/reports/label_set_meta.json "$OUT/reports/" 2>/dev/null || true
for f in "$ROOT"/reports/*.json; do case "$(basename "$f")" in date_sample_*) ;; *) cp "$f" "$OUT/reports/" ;; esac; done
[ -d "$ROOT/worker" ] && cp -R "$ROOT/worker" "$OUT/worker" || true

echo "[4/7] README.md, LICENSE, .gitignore"
BUILT="$(python3 -c "import json;print(json.load(open('$OUT/data/corpus_index.json'))['meta']['built'])" 2>/dev/null || python3 -c "import json;print(json.load(open('$OUT/data/corpus.json'))['meta']['built'])")"
BODY_SUMMARY="$(python3 - "$OUT/data/corpus_index.json" <<'PYEOF'
import json,sys
from collections import Counter
d=json.load(open(sys.argv[1],encoding="utf-8"))
names=[b["name"] for b in d["boards"]]; b=d["cols"]["b"]
c=Counter(names[b[h["i"]]] for h in d["hb"])
order=[x for x in ("일반공지","학사공지","장학/대출공지","행사공지") if x in c]
print(", ".join("%s %s건" % (x, format(c[x], ",")) for x in order))
PYEOF
)"
cat > "$OUT/README.md" <<EOF
# KAU 공지 도우미

한국항공대학교 일반공지·학사공지(대회 예선 범위)와 장학/대출공지·행사공지를 읽고, 질문한 순간의 날짜로 "지금 신청할 수 있는지"를 계산해 원문 링크와 함께 답하는 웹 채팅입니다. 서버 없이 정적 파일(HTML, CSS, JS, JSON)만으로 동작합니다.

- 팀: 엑스윙
- 대표: 유진수
- 데이터 생성 시각: $BUILT (한국 시간 기준 빌드 정보. 화면 위쪽에 마지막 수집 시각이 표시됩니다)

## 이 저장소에 있는 것

| 위치 | 내용 |
|---|---|
| \`index.html\`, \`admin.html\`, \`css/\`, \`js/\`, \`assets/\`, \`config.js\` | 사이트(저장소 루트가 GitHub Pages 루트) |
| \`data/\` | 공개용 데이터. 공지 본문 전체는 없고, 제목·게시일·부서·원문 링크·신청 구간·짧은 발췌·검색용 낱말만 있습니다 |
| \`js/data_loader.js\` | 데이터 불러오기. 첫 화면에는 \`corpus_index.json\`만 받고, 답 카드를 그릴 때 필요한 \`bodies/<구간>.json\`만 나중에 받습니다 |
| \`engine/\` | 공지에서 신청 구간을 읽는 코드(\`period_extract.py\`)와 말뭉치 만들기(\`build_corpus.py\`) |
| \`pipeline/\` | 공개용 빌드(\`build_public.py\`), 저장소 조립(\`make_repo.sh\`), 점검(\`check_repo.sh\`), 갱신(\`refresh.sh\`, 서버 자동 갱신 \`refresh_server.sh\`) |
| \`tests/\` | 시험 스크립트 |
| \`labeling/\`, \`reports/\` | 날짜 정답 라벨링 도구와 AI 라벨 결과 요약, 시험·정확도 보고서 |
| \`DATA_NOTICE.md\`, \`notice.html\` | 데이터 출처와 이용 안내 |

## 로컬에서 열어 보기

\`\`\`
python3 -m http.server 8800
# 브라우저에서 http://127.0.0.1:8800/index.html
\`\`\`

기준일을 고정하려면 주소 끝에 \`?asof=2026-12-14&hm=23:30\`을 붙입니다(시험용 표시가 뜹니다).

## 시험

\`\`\`
node tests/run_tests.js | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).total))"   # 날짜 경계, 기준일 쓸어보기, 근거, 함정 질문, 보안
node tests/llm_gate_test.js                  # 언어모델 문장 검증기(모의 모델)
node tests/llm_e2e_test.js                   # 화면 흐름과 모의 프록시 연결
python3 worker/kau_llm_proxy_test.py         # 프록시(가짜 상류 서버)
node tests/roundtrip_slim.js data corpus.json  # 공개 데이터가 원본 말뭉치와 어긋나지 않는지(원본 corpus.json이 있을 때)
\`\`\`

\`tests/blind_eval*.js\`는 질문 세트와 판정표(\`eval_data/\`, 비공개)가 있어야 돌아갑니다. 없으면 안내만 하고 멈춥니다.
시험 스크립트는 \`KAU_DATA=<폴더>\` 환경변수로 다른 데이터 폴더(예: \`dist_full/data\`)를 가리킬 수 있습니다.

## 다시 빌드하기(원본 말뭉치가 있는 환경)

\`\`\`
python3 pipeline/build_public.py --mode slim      # dist_slim/ (공개 권장)
python3 pipeline/build_public.py --mode full      # dist_full/ (본문 포함, 공개 저장소에는 올리지 않는 것을 권장)
bash pipeline/make_repo.sh slim && bash pipeline/check_repo.sh   # 저장소 폴더 조립과 본문 유출 검사
\`\`\`

## 데이터 출처와 저작권

- 공지의 출처는 한국항공대학교 홈페이지(https://kau.ac.kr)이며 저작권은 학교와 각 작성 부서에 있습니다. 이 저장소의 코드는 MIT 라이선스이고, 데이터는 그 라이선스에 포함되지 않습니다(\`LICENSE\` 참고).
- 모든 답 카드에 원문 링크가 붙습니다. 자세한 내용은 [DATA_NOTICE.md](DATA_NOTICE.md)를 보세요.
- 삭제·정정 요청은 이 저장소의 Issues에 남겨 주세요.

## 영어 검색과 회차 구분

- 질문에 쓴 연도·학기·회차와 공지 제목을 대조합니다. 일부 조건만 확인한 경우에는 가장 가까운 글로 안내합니다.
- 영어 질문은 내장 한영 용어집으로 검색합니다. 첫 결과의 상태·기간과 원문 링크를 영어로 안내하며 공지 원문은 한국어입니다. 영어로 인식한 질문은 외부 언어모델로 보내지 않습니다.
- 포스터·첨부 이미지에서 읽은 날짜는 자동 판독 자료입니다. 학교 원문에서 마감 시각을 다시 확인하세요.

## 한계

- 신청기간과 신청 상태는 공지 글에서 프로그램이 읽은 값이라 틀릴 수 있습니다. 중요한 일정은 원문에서 확인해야 합니다.
- 본문을 읽은 공지는 ${BODY_SUMMARY}입니다. 나머지는 제목만 색인했고, 신청 상태를 계산하지 않습니다. 장학/대출공지·행사공지는 대회 예선 범위 밖이라 시험을 덜 했습니다.
- 공개 데이터는 발췌만 담고 있어서, 질문이 본문 깊숙한 내용을 묻는 경우 근거 줄이 원문과 다를 수 있습니다. 그때는 원문 링크를 열어 확인해야 합니다.
- 언어모델(Kimi K3.1 Pro)은 서버 프록시(\`worker/\`)를 거쳐 답 문장 다듬기에만 쓰고(검색어 바꾸기는 실측이 기존 목록보다 낮아 기본 꺼짐), 사실(날짜·상태·링크)은 코드가 공지에서 읽은 값만 화면에 나갑니다. 모델 문장이 근거와 다르면 버리고 코드 문장을 씁니다. 서버가 하루·누적 비용 상한을 지키며, 상한에 닿거나 서버가 꺼지면 코드 문장으로 동작합니다. 질문 세트와 채점은 AI가 만들었으며 학생이 직접 쓴 질문과 사람이 붙인 정답표는 아직 없습니다.
- 자동 갱신은 GitHub Actions가 아니라 별도 서버(systemd 타이머, \`pipeline/refresh_server.sh\`)가 30분마다 합니다. 학교에는 전화로 문의해 구두로 허용받았고 서면 회신은 없습니다. 서버가 멈추면 마지막 확인 시각이 화면에 오래된 채로 보입니다.
EOF
cat > "$OUT/LICENSE" <<'EOF'
MIT License

Copyright (c) 2026 팀 엑스윙

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

----------------------------------------------------------------------------
데이터 안내 (Data notice)

위 MIT 라이선스는 이 저장소의 소스 코드에만 적용됩니다.
data/ 폴더와 화면에 나오는 공지의 제목·본문 발췌·첨부 파일 이름·링크 등 공지 내용은
한국항공대학교(https://kau.ac.kr)와 각 작성 부서의 저작물이며 이 라이선스에 포함되지 않습니다.
출처 표기와 원문 링크를 유지해야 하고, 삭제·정정 요청은 저장소 Issues로 받습니다. 자세한 내용은 DATA_NOTICE.md를 보세요.
EOF
cat > "$OUT/.gitignore" <<'EOF'
# 수집 원본과 본문 전체는 저장소에 올리지 않는다
data_v2/
raw_html/
*.sqlite
*.sqlite3
*.db
events.jsonl
*.jsonl
eval_data/
# 빌드 산출물과 임시 파일
dist_full/
dist_slim/
repo_out/
__pycache__/
*.pyc
node_modules/
.DS_Store
*.bak
*.log
EOF

echo "[5/7] 저장소 점검(check_repo.sh)"
bash "$OUT/pipeline/check_repo.sh" "$OUT" || { echo "점검 실패: 위 [실패] 항목을 확인하세요"; exit 1; }

echo "[6/7] 크기"
du -sh "$OUT"
echo "[7/7] 끝: $OUT"

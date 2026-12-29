# KAU 공지 도우미

한국항공대학교 일반공지·학사공지(대회 예선 범위)와 장학/대출공지·행사공지를 읽고, 질문한 순간의 날짜로 "지금 신청할 수 있는지"를 계산해 원문 링크와 함께 답하는 웹 채팅입니다. 대화 화면은 질문 API를 우선 사용하고 서버에 닿지 않으면 기기에서 공지 발췌를 검색합니다.

한국항공대 학생 팀 엑스윙이 만든 시제품입니다. 학교 공식 서비스가 아닙니다.

- 팀: 엑스윙
- 대표: 유진수
- 마지막으로 공지를 확인한 시각: 화면의 ‘이용 안내’에 나옵니다

## 주소

| 쓰임 | 주소 |
|---|---|
| 대화 화면 | https://kau.13-209-92-75.sslip.io/ |
| 질문 API | `POST https://kau.13-209-92-75.sslip.io/api/chat` |
| AI 비서 연결(MCP) | https://kau.13-209-92-75.sslip.io/mcp |
| 같은 화면의 예비 주소 | https://axwing-robotics.github.io/kau-notice-helper/ |

질문 API는 `{"question": "..."}`를 받아 `{"answer", "sources", "gen_time"}`을 돌려줍니다. `sources`는 근거 공지의 원문 주소 목록이고 `gen_time`은 밀리초입니다. 자세한 형식은 `mcp/README.md`, 서버 구성은 `worker/README_AWS.md`에 있습니다.

```
curl -s https://kau.13-209-92-75.sslip.io/api/chat -H 'Content-Type: application/json' -d '{"question": "국가장학금 신청 기간 알려줘"}'
```

화면 주소를 열면 대화 화면인 `chat/`으로 이동합니다. 주소 뒤에 붙인 `?`값과 `#`값도 함께 넘어갑니다. 스크립트를 끈 브라우저에서는 값 없이 `chat/`으로만 이동합니다. 옛 주소 `mahachat/`로 들어와도 `chat/`으로 이동합니다.

## 제출 폴더 검사

압축을 푼 뒤 README가 있는 폴더에서 `node scripts/verify_source.js`를 실행하세요. Git과 인터넷 연결 없이 수집기·화면·서버·문서·시험 파일의 변경과 누락, 공개 자료의 조각 수와 공지 번호, 360자 발췌 한도를 검사합니다. 발췌 글자 수는 원문 대조 시험과 같이 줄 사이의 개행을 한 번 세며, 원문에서 떨어진 줄을 구분하는 추가 빈 줄은 세지 않습니다. 이 한도는 본문 발췌 필드 `x`에 적용합니다. 날짜와 연결된 일정 근거 `pt`, 제목, 첨부명은 별도입니다. 자료 자체는 계속 갱신되므로 고정 파일의 검증 목록과 분리했습니다. 목록은 전자서명이 아닙니다. 압축을 새로 만들 때는 검토를 마친 파일을 Git에 추가한 다음 관리자가 `node scripts/verify_source.js --write`로 목록을 갱신하고 `node scripts/verify_source.js --tracked`로 대조합니다.

## 로컬에서 바로 실행

Node.js 18 이상만 있으면 된다. 저장소 루트에서 다음 명령으로 웹과 질문 API, MCP를 함께 실행한다. npm 설치와 유료 키가 필요 없다.

```sh
node scripts/serve_local.js
```

- 대화: http://127.0.0.1:8795/chat/
- 홈페이지에 띄운 모습: http://127.0.0.1:8795/widget/
- 질문: `POST http://127.0.0.1:8795/api/chat`
- 도구: `POST http://127.0.0.1:8795/mcp`
- 종료: 터미널에서 Ctrl+C

기준일을 고정하려면 화면 주소에 `?asof=2026-12-14&hm=12:00`을 붙인다. API에는 `as_of`와 `time`을 같은 값으로 보낸다. `screen: 1`은 동일한 답과 표시용 근거 정보를 추가한다. 화면은 읽기 쉽도록 문장 일부를 제목과 표로 나누거나 접는다. 접속 장애가 나면 브라우저가 발췌로 답한다. 이때 비공개 자료가 필요한 답은 다를 수 있다.

```sh
curl -s http://127.0.0.1:8795/api/chat -H 'Content-Type: application/json' -d '{"question":"복학 신청 기간은 언제야?","screen":1}'
```

## 수집부터 다시 만들기

Python 3.10 이상, Node.js 18 이상을 사용한다. 별도 가상환경을 권장한다. 학교 요청이 없는 합성 게시판에서 수집, 변경 감지, 자료 생성, 개인정보 검사, 실제 HTTP 질문을 한 번에 시험한다. 실수집은 `--live`를 명시할 때만 작동한다. [실행·재현](docs/reproduce.md)에서 운영용 자료와 재현용 샘플의 차이를 확인할 수 있다.

```sh
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install -r requirements-collector.txt -r requirements-attachments.txt
python3 scripts/rebuild_local.py
python3 collector/crawler_test.py
python3 tests/attachment_text_test.py
node tests/attachment_lookup_test.js
node tests/attachment_integration_test.js
node tests/local_server_test.js
node tests/select_intent_test.js
node tests/handoff_test.js
node tests/widget_test.js
node tests/home_full_test.js
node tests/find_panel_test.js
node tests/tab_state_test.js
node tests/notice_date_test.js
node tests/context_route_test.js
```

- **서버와 공개본**: 운영 서버에는 학교 공지 본문과 일부 첨부의 비공개 색인이 있다. 이 저장소에는 공지별 360자 이내의 발췌와 제목, 날짜, 첨부 주소가 있다. 개인정보와 저작권 때문에 원본 DB, 본문 전체, 첨부파일, 과거 OCR 원자료는 동봉하지 않는다. 같은 코드를 실행해도 기본 공개 자료만으로는 모든 운영 답변이 재현되지 않는다.
- **첫 화면**: 묻는 칸, 곧 마감되는 공지 세 건, 자주 쓰는 기능 다섯 개만 둡니다. 답변은 결론 한 줄을 먼저 보여 주고, 근거 공지를 누르면 답에 쓴 문장을 칠해서 보여 줍니다.
- **아직 안 올라온 공지**: '1학기 기숙사 신청 언제야?'처럼 앞으로의 일을 물었는데 새 공지가 아직 없으면 그렇다고 먼저 말하고, 지난번 공지의 날짜는 지난 공지라고 밝혀 보여 줍니다. 다음 차례는 지난번 공지의 학년도와 학기에서 계산합니다.
- **이어 묻기**: 답을 본 뒤 '서류는 뭐야?', '메일로 내도 돼?'처럼 공지 이름 없이 물으면 방금 본 공지의 본문에서 물은 것만 골라 답합니다. 공지에 없는 것은 없다고 말하고 문의처를 알려 줍니다. 다른 공지 이름을 대거나 '이거 말고 다른 장학금 있어?'라고 물으면 새로 찾습니다. '저 편입생인데 신청할 수 있어?'처럼 처지를 말하면 그 공지에 적힌 대상과 안 되는 대상부터 보여 줍니다. 학과를 붙여 물으면 그 학과에 알린 글을 먼저 찾고, 없으면 학교 전체 공지로 답하면서 그렇다고 밝힙니다. 인사말과 이 도우미가 무엇인지 묻는 말에만 정해 둔 짧은 문장으로 답하고, 공지에 관한 답은 모두 공지 본문에서 읽습니다.
- **화면 크기**: 휴대폰에서는 화면을 가득 채우고, 태블릿에서는 가운데 한 줄로 모읍니다. PC에서는 왼쪽에서 묻고 찾고, 오른쪽에 공지와 근거를 펼칩니다.
- **찾기**: 기본은 최신순입니다. 필터 단추 하나에서 신청 상태, 공지 종류, 게시 연도를 고르고, 적용한 조건은 하나씩 해제합니다. 적용하기 전에 몇 건이 나오는지 단추에 표시합니다. 마감 임박순은 남은 신청 기한을 한국 시각으로 비교하며, 지난 공지나 마감이 없는 공지는 뒤에 둡니다.
- **첨부 검색**: [PDF·HWP·HWPX 색인 재현](docs/attachments.md). 공지 ID 1~5개를 지정해 `scripts/index_public.py`로 학교 공개 첨부를 별도 경로에 색인한다. `KAU_ATTACHMENTS`로 연결한다. 파일을 웹 공개 디렉터리에 넣지 않는다.
- **AI 비서에게 맡기기**: 공지에서 준비 서류, 일정 계획, 문의 초안 가운데 하나를 고르고 요청문을 복사해 챗GPT 같은 AI에 붙여넣습니다. 긴 요청문은 접어 두고, 펴면 복사할 글을 그대로 볼 수 있습니다. 다른 서비스로 자동으로 보내거나 계정에 접속하지 않습니다. MCP를 지원하는 비서에는 `/mcp`를 연결해 공지를 직접 조회하게 할 수 있고, 도구는 읽기 전용입니다. [비서 연결 안내](agent/)
- **두 공지 비교**: 빈 칸 두 개로 시작합니다. 이름으로 찾거나 저장한 공지에서 고르면 기간, 대상, 방법, 서류, 문의처를 나란히 보여 줍니다.
- **홈페이지에 띄우는 창**: 오른쪽 아래 단추를 누르면 작은 창이 뜨고, 전체 화면으로 키울 수 있습니다. 창을 연 채 다른 페이지로 넘어가도 나누던 대화가 이어지고, 공지 글을 읽는 중이면 그 공지부터 묻습니다. 학교 게시판을 본뜬 [시연 페이지](https://kau.13-209-92-75.sslip.io/widget/)에서 써 볼 수 있습니다. 같은 출처 안에서만 작동하며 학교 홈페이지에는 설치하지 않았습니다. [설치와 해제](widget/README.md)
- **배포**: [서버 및 운영 입력](worker/README_AWS.md). `pipeline/refresh.sh`는 소규모 재현용, `pipeline/refresh_aws.sh`는 운영 갱신용이다. `refresh_server.sh`는 이전 환경의 관리용이며 로컬 실행 대상이 아니다.

## 이 저장소에 있는 것

| 위치 | 내용 |
|---|---|
| `index.html`, `js/go_chat.js` | 첫 주소로 들어오면 `chat/`으로 넘기는 쪽지. 저장소 맨 위가 GitHub Pages 맨 위입니다 |
| `chat/` | 대화 화면. 찾기, 일정, 저장, 맞춤 상담, 두 공지 비교가 들어 있습니다. `store.js`가 자료를 읽고, `worker-modules.js`가 검색 파일을 병렬로 준비합니다. 지원하지 않는 환경은 기존 작업자로 다시 시도합니다. `worker.js`와 `kau-bridge.js`가 검색 코드를 화면 뒤에서 돌리고, `notice-text.js`와 `answer.js`가 공지 글을 항목으로 나눠 보여 줍니다 |
| `agent/` | 개인 AI에 연결하는 방법을 안내하는 화면 |
| `mcp/` | AI 비서 연결 서버 코드. 질문 API `/api/chat`도 이 서버가 받습니다. 형식은 `mcp/README.md`에 있습니다 |
| `mahachat/` | 옛 주소 호환. 넘김 쪽지와 서버가 읽는 사본만 있습니다 |
| `js/`, `assets/` | 검색과 날짜 계산 코드, 아이콘. `js/agent.js`가 공지를 고르고 `js/reader.js`가 고른 공지의 본문에서 물은 항목을 읽어 답 글을 만듭니다. `js/school_calendar.js`는 개강, 종강, 방학처럼 날짜만 묻는 질문에 학교 학사일정으로 답합니다 |
| `data/` | 공개용 데이터. 공지 본문 전체는 없고, 제목·게시일·부서·원문 링크·신청 기간·본문에서 짧게 옮긴 글·검색용 낱말만 있습니다 |
| `js/data_loader.js` | 데이터 불러오기. 처음에는 `corpus_index.json`만 받고, 답을 보여 줄 때 필요한 `bodies/` 파일만 나중에 받습니다 |
| `collector/`, `scripts/` | 학교 게시판 증분 수집기, 독립 실행과 재현 도구 |
| `widget/` | 홈페이지에 띄우는 창의 로더(`loader.js`, `loader.css`)와, 학교 게시판을 본뜬 시연 페이지(`index.html`, `demo.js`, `demo.css`) |
| `engine/` | 공지에서 신청 기간을 읽는 코드(`period_extract.py`), 말뭉치 만들기(`build_corpus.py`), 그림으로만 올라온 공지의 글자 읽기(`embedded_images.py`, `read_pictures.py`, `ocr_images.py`), 학교 학사일정 읽기(`school_calendar.py`) |
| `pipeline/` | 글자 정리(`clean_corpus.js`), 공개용 데이터 만들기(`build_public.py`), 공개 전 점검(`check_repo.sh`, `pii_scan.py`), 자동 갱신(`refresh_aws.sh`) |
| `worker/` | 서버 배포 설정과 안내(`README_AWS.md`, `deploy/aws/`), 언어모델 프록시 서버 코드 |
| `tests/` | 시험 스크립트 |
| `labeling/`, `reports/` | 날짜 정답 라벨링 도구와 AI 라벨 결과 요약, 시험·정확도 보고서 |
| `DATA_NOTICE.md`, `notice.html` | 데이터 출처와 이용 안내 |
| `llms.txt` | AI 에이전트가 읽는 사이트 안내 |

## 시험

```
node tests/run_tests.js | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).total))"   # 날짜 경계, 기준일 쓸어보기, 근거, 함정 질문, 보안
node tests/llm_gate_test.js                  # 언어모델 문장 검증기(모의 모델)
node tests/chat_screen_test.js               # 대화 화면을 브라우저 없이 통째로 돌려 보기
python3 worker/kau_llm_proxy_test.py         # 프록시(가짜 상류 서버)
node tests/mcp_test.js                       # AI 비서 연결 서버
node tests/ask_api_test.js                   # 질문 API
node tests/question_shape_test.js            # 질문 꼴 다듬기와 공지 읽기 규칙. 자료 파일 없이 돈다
node tests/school_calendar_test.js           # 학사일정으로 답하기. 자료 파일 없이 돈다
node tests/about_notice_test.js              # 보던 공지에 이어 묻기, 없는 항목, 다른 공지로 넘어가기, 인사말. 지어낸 공지로 답 엔진과 화면을 함께 돌린다
node tests/open_count_test.js                # 지금 신청할 수 있는 공지를 첫 화면, 찾기, 답이 같은 수로 세는지. 날짜와 게시판을 바꿔 가며 견준다
node tests/short_topic_test.js              # 짧은 질문에 낱말만 비슷한 다른 공지로 답하지 않는지, 맞는 공지가 있는 질문은 막지 않는지. 지어낸 공지로 돌린다
node tests/unit_name_test.js               # 학과를 붙여 물은 질문이 학교 전체 공지를 찾는지, 학교에 없는 학과를 가려 말하는지, 처지를 말하면 적힌 대상부터 보이는지. 지어낸 공지로 돌린다
node tests/date_regression.js                # 공지에서 읽은 신청기간을 정답표와 견주기
node tests/contest_answer_test.js            # 대회 공지의 상금, 단계별 일정, 남은 일정. 지어낸 공지로 답 엔진 전체를 돌린다
node tests/not_yet_test.js                   # 새 공지가 아직 없을 때 그 말을 먼저 하는지, 새 공지가 있거나 지난 일을 물으면 붙이지 않는지. 지어낸 공지로 답 엔진과 화면을 함께 돌린다
node tests/compare_pick_test.js              # 두 공지 비교를 빈 칸에서 시작해 찾은 공지와 저장한 공지로 채우기
node tests/handoff_test.js                   # AI에 붙여넣을 요청문. 개인정보와 개발 용어가 없는지, 복사가 막혔을 때 직접 고를 수 있는지
node tests/round_menu_test.js                # 아직 안 올라온 회차, 오래된 공지 알림, 홈페이지 메뉴 안내, 식당 운영. 지어낸 공지로 답 엔진 전체를 돌린다
node tests/word_end_test.js                  # 낱말 끝의 조사 떼기와 본문에 적힌 학기 읽기. 자료 파일 없이 돈다
node tests/table_text_test.js                # 되풀이된 표 머리글 줄 빼기. 자료 파일 없이 돈다
python3 tests/table_lines_test.py            # 표를 줄로 옮기기(beautifulsoup4 필요)
python3 tests/excerpt_test.py                # 공개용 발췌 고르기
python3 tests/moved_date_test.py             # 화살표로 고친 날짜 읽기
node tests/roundtrip_slim.js data corpus.json  # 공개 데이터가 원본 말뭉치와 어긋나지 않는지(원본 corpus.json이 있을 때)
```

`tests/blind_eval*.js`, `tests/perturb_eval.js`, `tests/fuse_exp.js`, `tests/query_assist_*.js`는 비공개 질문 세트와 판정표가 필요한 선택 시험입니다. 별도 입력 폴더는 `KAU_SEARCH_DIR`로 지정합니다. 입력이 없으면 빠진 파일명과 종료 코드 2를 반환하며 통과로 세지 않습니다. 제출 폴더 검사와 기본 시험에는 이 자료가 필요하지 않습니다.
시험 스크립트는 `KAU_DATA=<폴더>` 환경변수로 다른 데이터 폴더를 가리킬 수 있습니다.

## 공개 데이터 다시 만들기

원본 말뭉치가 있는 환경에서만 됩니다. 원본에는 공지 본문 전체가 들어 있어 이 저장소에 없습니다.

```
node pipeline/clean_corpus.js <말뭉치 폴더>                                       # 깨진 글자, 띄어쓰기, 학번 정리
python3 pipeline/build_public.py --corpus <말뭉치 폴더>/corpus.json --out <출력 폴더>   # <출력 폴더>/data
python3 pipeline/pii_scan.py <출력 폴더>/data --strict                             # 개인정보 점검
bash pipeline/check_repo.sh .                                                   # 저장소에 올리기 전 본문 유출 검사
```

## 데이터 출처와 저작권

- 공지의 출처는 한국항공대학교 홈페이지(https://kau.ac.kr)이며 저작권은 학교와 각 작성 부서에 있습니다. 이 저장소의 코드는 MIT 라이선스이고, 데이터는 그 라이선스에 포함되지 않습니다(`LICENSE` 참고).
- 근거를 찾은 답에 학교 원문 링크가 붙습니다. 자세한 내용은 [DATA_NOTICE.md](DATA_NOTICE.md)를 보세요.
- 삭제·정정 요청은 이 저장소의 Issues에 남겨 주세요.

## 영어 검색과 회차 구분

- 질문에 쓴 연도·학기·회차와 공지 제목을 대조합니다. 일부 조건만 확인한 경우에는 가장 가까운 글로 안내합니다.
- 영어 질문은 내장 한영 용어집으로 검색합니다. 첫 결과의 상태·기간과 원문 링크를 영어로 안내하며 공지 원문은 한국어입니다.

## 그림 공지, 고쳐진 공지, 학사일정

- 그림으로만 올라온 최근 2년 공지는 AI가 그림을 직접 보고 글로 옮긴 뒤 날짜, 요일, 번호를 다시 맞춰 봤습니다. 사람이 하나씩 검수한 것은 아닙니다. 새로 올라오는 그림 공지는 서버가 글자를 자동으로 읽고, 그 글은 공지가 뜬 다음 갱신 때 들어갑니다. 두 경우 모두 화면과 답에 그림에서 옮긴 글이라고 표시합니다. 그림 파일은 남기지 않습니다.
- ‘신청 중’은 세 가지를 지켜 셉니다. 여는 시각이 적힌 공지는 그 시각부터 신청 중입니다. 마감일 없이 상시로 받는 공지는 올라온 지 1년까지만 신청 중이고, 같은 일을 다시 알린 새 글이 있으면 옛 글은 빼고 셉니다. 여러 게시판에 함께 올라온 글은 한 건입니다. 첫 화면, 공지 찾기, 질문의 답이 같은 수를 말합니다.
- 본문의 표는 칸 이름과 값을 짝지어 줄글로 옮깁니다. 학교가 줄을 그어 지운 옛 날짜와 화살표로 고친 옛 날짜는 읽지 않습니다.
- 학교가 공지를 내리면 다음 갱신 때 답에서도 뺍니다. 제목과 게시일을 그대로 두고 본문만 고친 공지는 최근 글을 돌아가며 다시 읽어 알아챕니다.
- 공지의 해가 잘못 적혔고 요일로 바로잡을 수 있으면 바로잡은 날짜로 상태를 계산하고, 공지에 적힌 해와 다르다는 말을 답에 붙입니다. 원문 글자는 고치지 않습니다.
- 개강, 종강, 방학, 수강신청, 등록처럼 해마다 있는 날짜는 학교 홈페이지 학사일정을 하루에 한 번 읽어 답합니다. 같은 일의 안내 공지가 올라와 있으면 공지가 먼저입니다. 표에 없는 날짜는 없다고 답합니다.

## 한계

- 신청기간과 신청 상태는 공지 글에서 프로그램이 읽은 값이라 틀릴 수 있습니다. 중요한 일정은 원문에서 확인해야 합니다.
- 2026년 12월 27일 자료에서 본문을 읽은 공지는 일반 3,969건, 학사 2,415건, 장학·대출 962건, 행사 314건입니다. 나머지는 제목만 실었고, 신청 상태를 계산하지 않습니다. 장학/대출공지·행사공지는 대회 예선 범위 밖이라 시험을 덜 했습니다.
- 공개 데이터에는 본문에서 짧게 옮긴 글만 있습니다. 신청 기간, 신청 방법, 제출 서류, 문의처 줄과 최대 학점, 팀 인원, 수강료처럼 값이 적힌 줄을 먼저 담습니다. 운영 화면과 심사용 API는 같은 본문 서버를 씁니다. 기기 안에서 검색할 때는 발췌 밖의 정보를 찾지 못할 수 있습니다.
- 대화 화면과 질문 API는 언어모델을 부르지 않고, 코드가 공지에서 읽은 값으로 답합니다. `js/llm_adapter.js`와 `worker/`의 프록시는 본선에서 답 문장을 다듬을 때 쓰려고 만들어 둔 연결 코드이고 지금은 연결하지 않았습니다. 질문 세트와 채점은 AI가 만들었으며 학생이 직접 쓴 질문과 사람이 붙인 정답표는 아직 없습니다.
- 자동 갱신은 GitHub Actions가 아니라 서버의 systemd 타이머가 30분마다 합니다. 서버 한 대가 `pipeline/refresh_aws.sh`로 질문 API가 읽는 자료와 화면이 읽는 자료를 함께 바꿉니다. 저장소의 `data/`는 그 서버에 닿지 못할 때 쓰는 사본이라 조금 늦을 수 있습니다. 학교에는 전화로 문의해 구두로 허용받았고 서면 회신은 없습니다. 서버가 멈추면 ‘이용 안내’의 확인 시각이 오래된 채로 보입니다.

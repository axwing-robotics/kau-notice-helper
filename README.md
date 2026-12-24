# KAU 공지 도우미

한국항공대학교 일반공지·학사공지(대회 예선 범위)와 장학/대출공지·행사공지를 읽고, 질문한 순간의 날짜로 "지금 신청할 수 있는지"를 계산해 원문 링크와 함께 답하는 웹 채팅입니다. 대화 화면은 서버 없이 정적 파일(HTML, CSS, JS, JSON)만으로 동작하고, 질문 API와 AI 비서 연결은 서버 한 대에서 돕니다.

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

## 이 저장소에 있는 것

| 위치 | 내용 |
|---|---|
| `index.html`, `js/go_chat.js` | 첫 주소로 들어오면 `chat/`으로 넘기는 쪽지. 저장소 맨 위가 GitHub Pages 맨 위입니다 |
| `chat/` | 대화 화면. 게시판, 찾기, 일정, 저장, 맞춤 상담, 두 공지 비교가 들어 있습니다. `store.js`가 자료를 읽고, `worker.js`와 `kau-bridge.js`가 검색 코드를 화면 뒤에서 돌리고, `notice-text.js`와 `answer.js`가 공지 글을 항목으로 나눠 보여 줍니다 |
| `agent/` | 개인 AI에 연결하는 방법을 안내하는 화면 |
| `mcp/` | AI 비서 연결 서버 코드. 질문 API `/api/chat`도 이 서버가 받습니다. 형식은 `mcp/README.md`에 있습니다 |
| `mahachat/` | 옛 주소 호환. 넘김 쪽지와 서버가 읽는 사본만 있습니다 |
| `js/`, `assets/` | 검색과 날짜 계산 코드, 아이콘. `js/agent.js`가 공지를 고르고 `js/reader.js`가 고른 공지의 본문에서 물은 항목을 읽어 답 글을 만듭니다. `js/school_calendar.js`는 개강, 종강, 방학처럼 날짜만 묻는 질문에 학교 학사일정으로 답합니다 |
| `data/` | 공개용 데이터. 공지 본문 전체는 없고, 제목·게시일·부서·원문 링크·신청 기간·본문에서 짧게 옮긴 글·검색용 낱말만 있습니다 |
| `js/data_loader.js` | 데이터 불러오기. 처음에는 `corpus_index.json`만 받고, 답을 보여 줄 때 필요한 `bodies/` 파일만 나중에 받습니다 |
| `engine/` | 공지에서 신청 기간을 읽는 코드(`period_extract.py`), 말뭉치 만들기(`build_corpus.py`), 그림으로만 올라온 공지의 글자 읽기(`embedded_images.py`, `read_pictures.py`, `ocr_images.py`), 학교 학사일정 읽기(`school_calendar.py`) |
| `pipeline/` | 글자 정리(`clean_corpus.js`), 공개용 데이터 만들기(`build_public.py`), 공개 전 점검(`check_repo.sh`, `pii_scan.py`), 자동 갱신(`refresh_aws.sh`) |
| `worker/` | 서버 배포 설정과 안내(`README_AWS.md`, `deploy/aws/`), 언어모델 프록시 서버 코드 |
| `tests/` | 시험 스크립트 |
| `labeling/`, `reports/` | 날짜 정답 라벨링 도구와 AI 라벨 결과 요약, 시험·정확도 보고서 |
| `DATA_NOTICE.md`, `notice.html` | 데이터 출처와 이용 안내 |
| `llms.txt` | AI 에이전트가 읽는 사이트 안내 |

## 로컬에서 열어 보기

```
python3 -m http.server 8800
# 브라우저에서 http://127.0.0.1:8800/chat/
```

`http://127.0.0.1:8800/`으로 열어도 `/chat/`으로 이동합니다.

기준일을 고정하려면 주소 끝에 `?asof=2026-12-14&hm=23:30`을 붙입니다. `?q=`로 질문을 함께 넘길 수 있습니다.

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
node tests/contest_answer_test.js            # 대회 공지의 상금, 단계별 일정, 남은 일정. 지어낸 공지로 답 엔진 전체를 돌린다
node tests/round_menu_test.js                # 아직 안 올라온 회차, 오래된 공지 알림, 홈페이지 메뉴 안내, 식당 운영. 지어낸 공지로 답 엔진 전체를 돌린다
node tests/word_end_test.js                  # 낱말 끝의 조사 떼기와 본문에 적힌 학기 읽기. 자료 파일 없이 돈다
node tests/table_text_test.js                # 되풀이된 표 머리글 줄 빼기. 자료 파일 없이 돈다
python3 tests/table_lines_test.py            # 표를 줄로 옮기기(beautifulsoup4 필요)
python3 tests/excerpt_test.py                # 공개용 발췌 고르기
python3 tests/moved_date_test.py             # 화살표로 고친 날짜 읽기
node tests/roundtrip_slim.js data corpus.json  # 공개 데이터가 원본 말뭉치와 어긋나지 않는지(원본 corpus.json이 있을 때)
```

`tests/blind_eval*.js`는 질문 세트와 판정표(`eval_data/`, 비공개)가 있어야 돌아갑니다. 없으면 안내만 하고 멈춥니다.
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
- 모든 답에 원문 링크가 붙습니다. 자세한 내용은 [DATA_NOTICE.md](DATA_NOTICE.md)를 보세요.
- 삭제·정정 요청은 이 저장소의 Issues에 남겨 주세요.

## 영어 검색과 회차 구분

- 질문에 쓴 연도·학기·회차와 공지 제목을 대조합니다. 일부 조건만 확인한 경우에는 가장 가까운 글로 안내합니다.
- 영어 질문은 내장 한영 용어집으로 검색합니다. 첫 결과의 상태·기간과 원문 링크를 영어로 안내하며 공지 원문은 한국어입니다.

## 그림 공지, 고쳐진 공지, 학사일정

- 그림으로만 올라온 최근 2년 공지는 AI가 그림을 직접 보고 글로 옮긴 뒤 날짜, 요일, 번호를 다시 맞춰 봤습니다. 사람이 하나씩 검수한 것은 아닙니다. 새로 올라오는 그림 공지는 서버가 글자를 자동으로 읽고, 그 글은 공지가 뜬 다음 갱신 때 들어갑니다. 두 경우 모두 화면과 답에 그림에서 옮긴 글이라고 표시합니다. 그림 파일은 남기지 않습니다.
- 본문의 표는 칸 이름과 값을 짝지어 줄글로 옮깁니다. 학교가 줄을 그어 지운 옛 날짜와 화살표로 고친 옛 날짜는 읽지 않습니다.
- 학교가 공지를 내리면 다음 갱신 때 답에서도 뺍니다. 제목과 게시일을 그대로 두고 본문만 고친 공지는 최근 글을 돌아가며 다시 읽어 알아챕니다.
- 공지의 해가 잘못 적혔고 요일로 바로잡을 수 있으면 바로잡은 날짜로 상태를 계산하고, 공지에 적힌 해와 다르다는 말을 답에 붙입니다. 원문 글자는 고치지 않습니다.
- 개강, 종강, 방학, 수강신청, 등록처럼 해마다 있는 날짜는 학교 홈페이지 학사일정을 하루에 한 번 읽어 답합니다. 같은 일의 안내 공지가 올라와 있으면 공지가 먼저입니다. 표에 없는 날짜는 없다고 답합니다.

## 한계

- 신청기간과 신청 상태는 공지 글에서 프로그램이 읽은 값이라 틀릴 수 있습니다. 중요한 일정은 원문에서 확인해야 합니다.
- 본문을 읽은 공지는 2026-12-24 수집 기준으로 일반공지 3,826건, 학사공지 2,297건, 장학/대출공지 914건, 행사공지 297건입니다. 나머지는 제목만 실었고, 신청 상태를 계산하지 않습니다. 장학/대출공지·행사공지는 대회 예선 범위 밖이라 시험을 덜 했습니다.
- 공개 데이터에는 본문에서 짧게 옮긴 글만 있습니다. 신청 기간, 신청 방법, 제출 서류, 문의처 줄과 최대 학점, 팀 인원, 수강료처럼 값이 적힌 줄을 먼저 담습니다. 그 밖에 본문 깊숙한 내용을 물으면 대화 화면은 그 내용을 못 찾았다고 알리고 원문 링크를 줍니다. 질문 API 서버는 서버 안에만 둔 본문 전체 자료를 읽어서 같은 질문에 더 자세히 답합니다. 본문 전체 자료는 공개하지 않습니다.
- 대화 화면과 질문 API는 언어모델을 부르지 않고, 코드가 공지에서 읽은 값으로 답합니다. `js/llm_adapter.js`와 `worker/`의 프록시는 본선에서 답 문장을 다듬을 때 쓰려고 만들어 둔 연결 코드이고 지금은 연결하지 않았습니다. 질문 세트와 채점은 AI가 만들었으며 학생이 직접 쓴 질문과 사람이 붙인 정답표는 아직 없습니다.
- 자동 갱신은 GitHub Actions가 아니라 서버의 systemd 타이머가 30분마다 합니다. 서버 한 대가 `pipeline/refresh_aws.sh`로 질문 API가 읽는 자료와 화면이 읽는 자료를 함께 바꿉니다. 저장소의 `data/`는 그 서버에 닿지 못할 때 쓰는 사본이라 조금 늦을 수 있습니다. 학교에는 전화로 문의해 구두로 허용받았고 서면 회신은 없습니다. 서버가 멈추면 ‘이용 안내’의 확인 시각이 오래된 채로 보입니다.

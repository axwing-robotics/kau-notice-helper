# KAU 공지 도우미

한국항공대학교 일반공지·학사공지(대회 예선 범위)와 장학/대출공지·행사공지를 읽고, 질문한 순간의 날짜로 "지금 신청할 수 있는지"를 계산해 원문 링크와 함께 답하는 웹 채팅입니다. 대화 화면은 서버 없이 정적 파일(HTML, CSS, JS, JSON)만으로 동작하고, 질문 API와 AI 비서 연결은 서버 한 대에서 돕니다.

한국항공대 학생 팀 엑스윙이 만든 시제품입니다. 학교 공식 서비스가 아닙니다.

- 팀: 엑스윙
- 대표: 유진수
- 마지막 수집 날짜: 화면 위쪽에 표시됩니다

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
| `chat/` | 대화 화면. `kau-bridge.js`가 화면과 검색 코드를 이어 줍니다 |
| `classic.html`, `css/`, `js/app.js` | 예전 화면. 첫 화면에서 연결하지 않습니다 |
| `agent/` | 개인 AI에 연결하는 방법을 안내하는 화면 |
| `mcp/` | AI 비서 연결 서버 코드. 질문 API `/api/chat`도 이 서버가 받습니다. 형식은 `mcp/README.md`에 있습니다 |
| `mahachat/` | 옛 주소 호환. 넘김 쪽지와 서버가 읽는 사본만 있습니다 |
| `admin.html` | 운영자 화면. 예전 화면에서 이 기기에 쌓인 질문 기록을 보여 줍니다 |
| `js/`, `assets/`, `config.js` | 검색과 날짜 계산 코드, 아이콘, 설정. `js/agent.js`가 공지를 고르고 `js/reader.js`가 고른 공지의 본문에서 물은 항목을 읽어 답 글을 만듭니다 |
| `data/` | 공개용 데이터. 공지 본문 전체는 없고, 제목·게시일·부서·원문 링크·신청 기간·본문에서 짧게 옮긴 글·검색용 낱말만 있습니다 |
| `js/data_loader.js` | 데이터 불러오기. 처음에는 `corpus_index.json`만 받고, 답을 보여 줄 때 필요한 `bodies/` 파일만 나중에 받습니다 |
| `engine/` | 공지에서 신청 기간을 읽는 코드(`period_extract.py`)와 말뭉치 만들기(`build_corpus.py`) |
| `pipeline/` | 공개용 빌드(`build_public.py`), 저장소 조립(`make_repo.sh`), 점검(`check_repo.sh`), 갱신(`refresh.sh`, 공개 데이터 자동 갱신 `refresh_server.sh`, 질문 API 서버 자동 갱신 `refresh_aws.sh`) |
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

`http://127.0.0.1:8800/`으로 열어도 `/chat/`으로 이동합니다. 예전 화면은 `http://127.0.0.1:8800/classic.html`입니다.

기준일을 고정하려면 주소 끝에 `?asof=2026-12-14&hm=23:30`을 붙입니다.

## 시험

```
node tests/run_tests.js | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).total))"   # 날짜 경계, 기준일 쓸어보기, 근거, 함정 질문, 보안
node tests/llm_gate_test.js                  # 언어모델 문장 검증기(모의 모델)
node tests/llm_e2e_test.js                   # 화면 흐름과 모의 프록시 연결
python3 worker/kau_llm_proxy_test.py         # 프록시(가짜 상류 서버)
node tests/mcp_test.js                       # AI 비서 연결 서버
node tests/ask_api_test.js                   # 질문 API
node tests/question_shape_test.js            # 질문 꼴 다듬기와 공지 읽기 규칙. 자료 파일 없이 돈다
node tests/roundtrip_slim.js data corpus.json  # 공개 데이터가 원본 말뭉치와 어긋나지 않는지(원본 corpus.json이 있을 때)
```

`tests/blind_eval*.js`는 질문 세트와 판정표(`eval_data/`, 비공개)가 있어야 돌아갑니다. 없으면 안내만 하고 멈춥니다.
시험 스크립트는 `KAU_DATA=<폴더>` 환경변수로 다른 데이터 폴더(예: `dist_full/data`)를 가리킬 수 있습니다.

## 다시 빌드하기(원본 말뭉치가 있는 환경)

```
python3 pipeline/build_public.py --mode slim      # dist_slim/ (공개 권장)
python3 pipeline/build_public.py --mode full      # dist_full/ (본문 포함, 공개 저장소에는 올리지 않는 것을 권장)
bash pipeline/make_repo.sh slim && bash pipeline/check_repo.sh   # 저장소 폴더 조립과 본문 유출 검사
```

## 데이터 출처와 저작권

- 공지의 출처는 한국항공대학교 홈페이지(https://kau.ac.kr)이며 저작권은 학교와 각 작성 부서에 있습니다. 이 저장소의 코드는 MIT 라이선스이고, 데이터는 그 라이선스에 포함되지 않습니다(`LICENSE` 참고).
- 모든 답 카드에 원문 링크가 붙습니다. 자세한 내용은 [DATA_NOTICE.md](DATA_NOTICE.md)를 보세요.
- 삭제·정정 요청은 이 저장소의 Issues에 남겨 주세요.

## 영어 검색과 회차 구분

- 질문에 쓴 연도·학기·회차와 공지 제목을 대조합니다. 일부 조건만 확인한 경우에는 가장 가까운 글로 안내합니다.
- 영어 질문은 내장 한영 용어집으로 검색합니다. 첫 결과의 상태·기간과 원문 링크를 영어로 안내하며 공지 원문은 한국어입니다. 영어로 인식한 질문은 외부 언어모델로 보내지 않습니다.
- 포스터·첨부 이미지의 날짜는 자동으로 읽은 값이라 틀릴 수 있습니다. 학교 원문에서 마감 시각을 다시 확인하세요.

## 한계

- 신청기간과 신청 상태는 공지 글에서 프로그램이 읽은 값이라 틀릴 수 있습니다. 중요한 일정은 원문에서 확인해야 합니다.
- 본문을 읽은 공지는 2026-12-22 수집 기준으로 일반공지 3,969건, 학사공지 2,414건, 장학/대출공지 962건, 행사공지 313건입니다. 나머지는 제목만 실었고, 신청 상태를 계산하지 않습니다. 장학/대출공지·행사공지는 대회 예선 범위 밖이라 시험을 덜 했습니다.
- 공개 데이터에는 본문에서 짧게 옮긴 글만 있습니다. 신청기간 줄과 값이 적힌 짧은 줄을 먼저 담습니다. 최대 학점, 팀 인원, 수강료 같은 줄입니다. 그 밖에 본문 깊숙한 내용을 물으면 대화 화면은 그 내용을 못 찾았다고 알리고 원문 링크를 줍니다. 질문 API 서버는 서버 안에만 둔 본문 전체 자료를 읽어서 같은 질문에 더 자세히 답합니다. 본문 전체 자료는 공개하지 않습니다.
- 언어모델(Kimi K3.1 Pro)은 예전 화면(`classic.html`)의 AI 문장 기능에서만 씁니다. 대화 화면(`chat/`)은 언어모델을 부르지 않고, 코드가 공지에서 읽은 값으로 답합니다. 예전 화면에서도 서버 프록시(`worker/`)를 거쳐 답 문장 다듬기에만 쓰고(검색어 바꾸기는 실측이 기존 목록보다 낮아 기본 꺼짐), 사실(날짜·상태·링크)은 코드가 공지에서 읽은 값만 화면에 나갑니다. 모델 문장이 근거와 다르면 버리고 코드 문장을 씁니다. 서버가 하루·누적 비용 상한을 지키며, 상한에 닿거나 서버가 꺼지면 코드 문장으로 동작합니다. 질문 세트와 채점은 AI가 만들었으며 학생이 직접 쓴 질문과 사람이 붙인 정답표는 아직 없습니다.
- 자동 갱신은 GitHub Actions가 아니라 서버의 systemd 타이머가 30분마다 합니다. 이 저장소의 공개 데이터는 `pipeline/refresh_server.sh`가 올리고, 질문 API 서버는 `pipeline/refresh_aws.sh`로 자기 자료를 따로 갱신합니다. 학교에는 전화로 문의해 구두로 허용받았고 서면 회신은 없습니다. 서버가 멈추면 화면 위쪽의 마지막 수집 날짜가 오래된 채로 보입니다.

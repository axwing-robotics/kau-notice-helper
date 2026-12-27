# 공지 수집부터 질문 API까지 로컬에서 재현하기

저장소에는 수집기와 변환 코드, 질문 엔진, 공개용 발췌 자료가 있다. 서버용 본문 자료와 과거 수집 기록은 들어 있지 않다. **코드 경로를 확인하려면 1번과 2번만 실행한다.** 실제 공지를 적게 읽어 비공개 자료를 새로 만들려면 3번으로 넘어간다. 학교 계정이나 API 키는 필요 없다.

## 1. 준비

저장소 최상위 폴더에서 실행한다. 아래 명령은 macOS와 Linux의 셸 기준이다. Python 3.10 이상과 표준 모듈 `sqlite3`, Node.js 18 이상이 필요하다. Node.js는 기본 모듈만 써서 `npm install`이 필요 없다.

```sh
python3 --version
node --version
python3 -m venv "$HOME/.venv-kau-replay"
. "$HOME/.venv-kau-replay/bin/activate"
python3 -m pip install -r requirements-collector.txt
```

Python 패키지는 HTTP 통신용 `httpx`, HTML 분석용 `beautifulsoup4`와 `lxml`이다. 처음 설치할 때만 패키지 저장소에 연결한다. 인터넷이 없는 환경에서는 같은 운영체제와 Python 버전에서 미리 내려받은 패키지로 `python3 -m pip install --no-index --find-links /path/to/wheels -r requirements-collector.txt`를 실행한다.

## 2. 학교에 접속하지 않고 확인

```sh
python3 scripts/rebuild_local.py
python3 collector/crawler_test.py
python3 tests/rebuild_live_mock_test.py
```

첫 명령은 아래 과정을 한 번에 실행한다. `data/`가 비어 있어도 된다. 외부 웹 서버 대신 코드 안의 가상 게시판을 쓰며 질문 API만 이 컴퓨터의 `127.0.0.1` 임의 포트에서 잠시 연다.

1. 일반·학사 형식의 가상 게시판에서 합성 글을 하나씩 읽는다. 같은 목록을 다시 읽어 상세 재요청이 0건인지 확인한다.
2. `engine/build_corpus.py`가 수집 기록으로 본문 자료를 만든다. `pipeline/clean_corpus.js`로 글자를 정리한다.
3. `pipeline/build_public.py`로 발췌를 만들고 원본의 주요 항목과 대조한다. `pipeline/pii_scan.py --strict`로 본문 자료와 발췌 자료를 각각 검사한다.
4. `tests/replay_api_test.cjs`가 두 자료를 각각 읽어 질문 2건의 마감 시각, 근거 주소, 응답 필드와 `screen: 1` 요청의 답이 맞는지 확인한다. 시험이 끝나면 서버를 닫고 임시 자료를 지운다.

성공하면 `학교 요청 0건`, `private HTTP 질문 2건`, `excerpt/data HTTP 질문 2건`, `오프라인 재현 완료`가 표시된다. 두 번째 명령은 운영 수집기의 변경·삭제·중복 처리 등을 시험한다. 세 번째 명령은 실제 수집 옵션의 HTTP 응답과 시계를 모의로 바꾸고 DNS와 외부 연결을 막은 채 요청 간격, 주소, 건수, 명단 제외, 실패 시 정리를 확인한다.

합성 자료로 직접 API를 써 보려면 다음과 같이 새 폴더를 지정한 뒤 4번으로 넘어간다.

```sh
OUT="$HOME/kau-replay-sample"
python3 scripts/rebuild_local.py --work-dir "$OUT"
```

## 3. 선택 사항: 공개 글을 소량 읽어 본문 자료 만들기

**이 명령만 학교 게시판에 요청을 보낸다.** 학교의 이용 조건과 수집 허용 여부를 먼저 확인한다. 공유 폴더나 동기화 폴더가 아닌 이 컴퓨터의 비공개 위치를 고른다. `OUT`은 아직 없는 새 폴더여야 한다. 상위 폴더는 있어야 한다.

```sh
OUT="$HOME/kau-replay-local"
python3 scripts/rebuild_local.py --live --work-dir "$OUT" --board kau_notice --pages 1 --details 2
```

- 위 명령은 일반공지 목록 1쪽과 상세 최대 2건만 읽는다. 학사공지는 `--board kau_acdnoti`로 고른다. `--board both`가 기본이며 두 게시판을 차례로 읽는다.
- 게시판별 목록은 1~3쪽, 상세는 1~5건이다. 기본값은 각각 1쪽과 2건이다. 두 게시판에서 최대로 읽어도 목록과 상세 합계 16회다. 이전 수집 결과를 가져오거나 빈칸을 채우려고 범위를 자동으로 늘리지 않는다.
- 동시에 한 요청만 보내며 매 요청 전 최소 2.1초 쉰다. 앞 응답이 끝나야 다음 대기가 시작된다. `kau.ac.kr`의 일반·학사 게시판 두 경로만 허용한다. 리디렉션을 따라가지 않고 오류를 자동 재시도하지 않는다.
- 명단형 제목이 목록에 있으면 상세를 요청하지 않는다. 상세에서만 명단형 제목이 확인돼도 해당 글은 저장하지 않는다. 그림이나 첨부파일을 내려받지 않는다.
- 요청 거부, 유효한 상세 없음, 읽을 본문 없음, 변환 오류나 개인정보 형태 검사 실패 시 새 결과 폴더를 만들지 않는다. 접속을 반복하거나 검사를 끄지 말고 2번으로 실행 환경부터 확인한다.

단독 실행용 `collector/kau_incremental_crawler.py`는 운영 호환을 위해 원래 옵션과 기본값을 유지한다. 직접 실행 시 기본 간격은 1.5초다. 직접 운용해야 한다면 최소 `--delay 2.1`을 명시한다. `--dry-run`도 오프라인 시험이 아니다. 위의 요청 제한과 리디렉션 차단은 `scripts/rebuild_local.py`에 있으므로 재현에는 이 실행기를 쓴다.

## 4. 로컬 질문 API 실행

2번 또는 3번에서 `OUT`을 지정한 터미널에서 실행한다. 자료를 쓰기 전에 수집이 성공했는지 확인한다.

```sh
test -s "$OUT/private/corpus.json" && \
  KAU_DATA="$OUT/private" KAU_CODE_DIR="$PWD" KAU_MCP_HOST=127.0.0.1 node mcp/server.js --http 8795
```

다른 터미널에서 상태와 응답을 확인한다. 아래 질문과 기준 시각은 **합성 자료용**이다. 실제 자료에는 방금 수집한 글의 제목을 사용하고 `as_of`와 `time`은 뺀다.

```sh
curl -fsS http://127.0.0.1:8795/mcp/health
curl -fsS http://127.0.0.1:8795/api/chat \
  -H 'Content-Type: application/json' \
  -d '{"question":"별자리 관찰교실 신청 기간 알려줘","as_of":"2026-03-05","time":"12:00"}'
```

상태의 `notices`는 합성 자료에서 2다. 질문 응답에는 `answer`, `sources`, `gen_time`이 들어간다. 합성 예시의 마감 시각은 `17:00`이고 출처는 `sample.invalid`다. 실제 학교 글이 아니다. 서버 종료는 `Ctrl+C`다. 발췌로 비교하려면 서버를 닫은 뒤 `KAU_DATA="$OUT/excerpt/data"`로 바꿔 실행한다. `KAU_DATA`를 빼면 저장소의 `data/`를 읽는다. 자료의 시점과 본문 범위가 다르면 답도 달라질 수 있다. 합성 예시에서도 마감 시각과 출처는 같지만 발췌에 빠진 소개 문장은 본문 답에만 나온다. 화면과 API의 문구를 그대로 맞추려면 같은 `KAU_DATA`를 읽는 질문 서버에 `screen: 1`을 보낸다.

## 5. 초기 파일과 환경 변수

기존 엔진은 코드 위치를 기준으로 입력을 찾는다. 실행기의 `prepare()`가 아래 구조를 새 임시 폴더에 만들고 Python 엔진만 복사한다. 기존 개발 폴더, 수집 DB, 서버 설정과 저장소의 `data/`를 가져오지 않는다.

```text
stage/
  artifacts/app/
    engine/                 Python 엔진 사본
    data_v2/                빈 상태로 시작, 수집기가 실행 중 임시 DB와 이벤트 생성
  tmp/search/
    kau_notices.json        []  과거 제목 없음
    menus.json              []  메뉴 없음
    dept_contacts.json      []  부서 연락처 없음
    alias_map.json          {}  학생 표현 색인 없음
```

- `KAU_CORPUS_OUT`: 엔진이 새 본문 자료를 쓰는 폴더. 실행기가 임시 `private/`를 지정한다.
- `KAU_DATA`: 질문 서버가 읽는 폴더. 파일 이름이 아니라 `corpus.json` 또는 `corpus_index.json`이 든 폴더다.
- `KAU_CODE_DIR`: `js/`와 `chat/`가 있는 저장소 루트다. `KAU_MCP_HOST`는 HTTP 수신 주소다. 로컬 시험은 `127.0.0.1`만 쓴다.
- 운영용 `KAU_EVENTS_BF`, `KAU_BACKFILL_BOARDS`는 과거 수집분, `KAU_OCR_LIVE`는 그림 판독 결과를 가리킨다. 실행기는 외부 `KAU_` 설정을 하위 빌드에 넘기지 않는다. 별도 설정 파일이나 기존 기록이 필요 없다.

`--work-dir`을 지정한 경우에만 성공 후 `private/`와 `excerpt/data/`가 남는다. 본문 자료에는 `corpus.json`, `changes.json`, `alias.json`, `menus.json`, `contacts.json`이 있다. 발췌 자료에는 `corpus_index.json`, `bodies/`와 보조 파일이 있다. 임시 DB와 이벤트는 결과에 넣지 않는다.

## 6. 보관 원칙과 운영 서버와의 차이

- 결과 폴더 전체는 로컬 검증 전용이다. 저장소, 제출 압축파일, 정적 웹 서버와 공유 드라이브에 넣지 않는다. 발췌를 360자 이내로 만들고 메일을 가려도 자동 검사로 모든 민감 정보를 찾을 수는 없다. 확인이 끝나면 결과를 삭제한다.
- 운영은 [자동 갱신](../pipeline/refresh_aws.sh)과 [타이머](../worker/deploy/aws/kau-refresh.timer)로 07:24부터 23:54까지 30분마다 네 게시판을 갱신한다. 이 실행기는 두 게시판의 작은 범위만 한 번 처리한다. 고정 공지가 많으면 최근 글이 포함되지 않을 수 있다.
- 이 경로에는 과거 본문, 학사일정 표, 메뉴·부서 목록, 별도 표현 색인, 그림 판독과 첨부 본문 추출이 없다. `engine/read_pictures.py`를 사용하는 별도 운영 환경에는 RapidOCR, ONNX Runtime, NumPy, Pillow와 인식 모델이 필요하다. 재현 경로는 이 도구를 호출하지 않는다.
- 동일한 처리 단계를 확인하는 시험이지 운영 자료나 과거 시점의 모든 답을 복원하는 시험은 아니다. 기존 공개 자료를 대상으로 한 회귀 시험은 `KAU_DATA`를 지정하지 않은 별도 셸에서 `node tests/run_tests.js`, `node tests/mcp_test.js`, `node tests/ask_api_test.js` 순으로 실행한다.
- 제출할 소스 폴더에서 `bash pipeline/check_repo.sh "$PWD"`로 원본 파일과 개인정보 흔적을 검사한다. 자동 검사와 별개로 신규 파일 목록을 직접 검토한다.

# 첨부를 근거로 답하기

웹, 질문 API, MCP의 공지 검색은 서버에서 같은 `withEvidence` 함수를 쓴다. 본문에서 이미 확인한 값은 유지하되, 첨부를 명시하면 첨부에서 우선 확인한다. 날짜와 분반, 양식 안의 절 제목, 수치의 단위를 함께 대조한다. 다른 반이나 과거 공지의 값을 대신 쓰지 않는다. `sources`에는 학교의 공지 주소가 들어간다. `screen: 1` 응답과 MCP에는 검증된 첨부 주소, 파일명, 짧은 근거 문장이 있다. PDF에만 실제 쪽 번호를 표시한다. HWP와 HWPX의 문서 구조로는 인쇄한 쪽 번호를 확정할 수 없다.

## 공개 자료에서 일부 첨부 다시 읽기

공개 저장소와 소스 묶음에는 첨부 원본, 비공개 색인, 운영 서버 접속 정보가 없다. 기본 웹과 API는 `data/`에 포함된 제목, 기간과 본문 발췌로 실행된다. **첨부 검색을 재현하려면** 아래처럼 따로 색인을 만든다. Python 3.10 이상, Linux 또는 macOS, Node.js 18 이상이 필요하다. 다음 명령은 저장소 루트에서 실행한다.

```sh
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install -r requirements-attachments.txt
python3 tests/attachment_text_test.py
node tests/attachment_lookup_test.js
node tests/attachment_integration_test.js
```

세 시험은 합성 자료만 사용한다. 실자료를 확인할 때는 공지 원문 주소의 `seq` 숫자 앞에 `n`을 붙여 ID를 만든다. 아래에서 `IDS`는 공백으로 구분한 ID 1~5개다. `--fetch`를 지정할 때만 학교에 접속한다. 같은 기기에서 수집기와 함께 실행하지 않는다. 여러 기기에서 나란히 수집하지 않는다.

```sh
WORK=$(mktemp -d)
printf '일반·학사 공지 ID 입력: '; read -r IDS
python3 scripts/index_public.py --work-dir "$WORK" --ids $IDS --fetch
KAU_ATTACHMENTS="$WORK/attachments.json" node scripts/serve_local.js
```

`http://127.0.0.1:8795/chat/`와 같은 주소의 `/api/chat`에서 질문한다. `--fetch`를 빼면 지정한 작업 폴더 안에 이미 받은 자료만 다시 읽는다. 한 번에 최대 10개 파일을 요청하고 각 요청은 앞 요청 종료 후 2초 이상 간격을 둔다. `WORK`는 웹 서버 루트 밖의 개인 전용 경로여야 하며 사용이 끝나면 비공개 캐시를 삭제한다. 새 ID 목록으로 같은 폴더에서 다시 만들면 이전 색인이 교체된다.

## 운영과 보안

- `pipeline/index_attachments.py`는 일반·학사공지의 학교 공개 첨부 경로만 받는다. 다른 호스트, 리디렉션, 질의 문자열, 명단류 파일명과 개인정보 형태의 줄을 걸러 낸다. 단순 규칙이라 식별정보를 모두 걸러 낸다고 보장하지 않는다.
- `engine/attachment_text.py`는 확장자 외에 실제 형식도 확인한다. 별도 프로세스에서 시간, 크기, 압축, 쪽수에 한도를 둔다. 다운로드 상한 14 MiB, 색인 상한 파일당 앞 100쪽·8만 자다. 매크로나 문서에 들어 있는 링크를 실행하지 않는다.
- 그림만 있는 스캔 PDF, 암호·손상 파일, 형식 미지원 문서, 일부 표·다단 편집은 누락될 수 있다. 글이 없을 때 다른 공지로 때우지 않고 원문을 확인한다. 첨부 답변은 질의에 맞는 항목만 다루며 원문 전체 검색·반출 서비스가 아니다.
- `pipeline/refresh_aws.sh`는 자료를 재생성할 때 새 첨부를 최대 5개씩 추가한다. 이전 색인은 현재 공지 ID, 제목, 게시일, 첨부명과 URL이 맞는 경우에만 재사용한다. 같은 주소에 덮어쓴 파일은 자동으로 바뀐 것을 놓칠 수 있다. 관리자가 해당 캐시를 지우고 원본을 재검증해야 한다.
- `KAU_DATA`에는 비공개 `corpus.json` 또는 공개 `corpus_index.json`이 든 폴더를 지정한다. 운영에서는 비공개 말뭉치 옆에 `attachments.json`을 두고 웹 공개 폴더와 분리한다. 인덱스가 없거나 손상돼도 기본 검색은 계속된다. 이용자가 질문으로 파일이나 인터넷 주소를 서버에 읽히게 할 수 없다.

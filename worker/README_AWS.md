# AWS 서버 배포본

질문 API, MCP, 화면, 자동 갱신을 EC2 서버 한 대에서 돌린다. 설정 파일은 `worker/deploy/aws/`에 있다.

## 주소

| 쓰임 | 주소 |
|---|---|
| 화면 | `https://kau.13-209-92-75.sslip.io/` |
| 질문 API | `https://kau.13-209-92-75.sslip.io/api/chat` |
| MCP | `https://kau.13-209-92-75.sslip.io/mcp` |
| 상태 | `/mcp/health`, `/refresh-status` |

질문 API 쓰는 법

```
curl 'https://kau.13-209-92-75.sslip.io/api/chat' --json '{"question":"국가장학금 신청 기간 알려줘"}'
```

돌려주는 값은 `answer`, `sources`, `gen_time` 세 가지다. `gen_time`은 답을 만드는 데 걸린 밀리초다.

## 구성

- 서버: EC2 t3.micro, 서울 리전, Ubuntu 24.04, 디스크 20GB, 고정 IP, 스왑 2GB
- Caddy: 인증서를 자동으로 받고 갱신한다. 질문 API와 MCP 경로는 `127.0.0.1:8795`로 넘기고 나머지는 화면 파일을 준다. 화면이 읽는 `data/`는 이 서버가 만든 공개용 데이터를 준다
- `kau-mcp.service`: `node mcp/server.js --http 8795`. 언어모델을 부르지 않는다. 본문 전체 자료를 읽는다
- `kau-refresh.timer`: 07:24부터 23:54까지 30분마다 `kau-refresh.service`를 부른다
- 방화벽: 80과 443만 모두에게 열고, SSH는 관리자 주소 하나에만 연다

## 자동 갱신 순서

`pipeline/refresh_aws.sh`가 한 번에 하는 일이다.

1. 화면 사본을 공개 저장소 main과 맞춘다
2. 학교 게시판 네 곳의 목록 앞쪽을 읽고 새 글과 바뀐 글의 본문만 받는다. 요청은 한 번에 하나, 2초 간격이다
3. 새 글이 없고 코드도 그대로면 여기서 끝낸다. 날짜가 바뀐 뒤 첫 실행은 다시 만든다
4. 말뭉치를 새 폴더에 만들고 깨진 글자, 띄어쓰기, 본문에 남은 학번을 정리한다. 그림으로만 올라온 공지는 옮겨 둔 글을 붙인다
5. 시험과 질문 API 꼴 확인을 통과해야 다음으로 간다. 실패하면 서비스 중인 자료를 그대로 둔다
6. 질문 API가 읽는 폴더를 새것으로 한 번에 바꾸고, 질문 몇 개를 미리 던져 데운다
7. 화면이 읽는 공개용 데이터를 같은 말뭉치에서 다시 만든다. 본문 전체는 넣지 않고 짧게 옮긴 글만 넣으며, 개인정보 점검을 통과해야 바꾼다. 이 단계만 실패하면 화면은 앞 데이터를 그대로 보여 준다

제목이 명단류인 장학과 행사 공지는 상세 페이지를 요청하지 않고 제목만 남긴다. 읽고 보니 개인 명단인 글도 본문을 싣지 않는다.

공개 저장소에는 아무것도 올리지 않는다. 본문 전체 자료는 서버 안에만 두고 바깥에는 주지 않는다. 화면 파일(HTML, JS)은 저장소 main 사본이고, 화면의 `data/`만 이 서버가 만든 것이라 GitHub Pages 사본보다 새 글이 먼저 보일 수 있다.

## 폴더

| 경로 | 내용 |
|---|---|
| `/opt/kau/app` | 저장소 사본. 질문 API 코드와 시험 |
| `/opt/kau-refresh` | 수집기, 말뭉치 코드, 파이썬 라이브러리 |
| `/var/lib/kau-refresh/data_v2` | 수집 DB와 이벤트 기록 |
| `/var/lib/kau-refresh/serve/data` | 질문 API가 읽는 자료. `rel_날짜_시각` 폴더를 가리키는 링크 |
| `/var/lib/kau-refresh/site` | 화면 사본 |
| `/var/lib/kau-refresh/pubdata/data` | 화면이 읽는 공개용 데이터. `pub_날짜_시각` 폴더를 가리키는 링크 |
| `/var/lib/kau-refresh/public/status.json` | 마지막 갱신 결과 |
| `/var/lib/kau-refresh/logs` | 갱신 기록 |

## 멈추기와 되돌리기

- 갱신 멈추기: `sudo touch /var/lib/kau-refresh/DISABLED`. 지우면 다시 돈다
- 자료 되돌리기: `serve/` 아래에 최근 폴더 세 개가 남아 있다. `data` 링크를 앞 폴더로 돌리면 다음 질문부터 그 자료를 읽는다
- 질문 API 다시 띄우기: `sudo systemctl restart kau-mcp`. 다시 뜨는 몇 초 동안 들어온 요청은 Caddy가 기다렸다가 넘긴다

## 코드 올리기

저장소 사본을 `/opt/kau/app`에 올리고 `engine/`, `pipeline/`은 `/opt/kau-refresh/S/artifacts/app/` 아래에도 올린 뒤 질문 API를 다시 띄운다. 다음 갱신 때 새 코드로 시험을 돌리고 자료를 다시 만든다.

## 속도와 비용

- t3.micro는 쉬는 동안 CPU 크레딧을 모았다가 쓴다. 질문 하나는 데운 뒤 0.2초에서 0.5초가 걸린다. 크레딧을 다 쓰면 느려지므로 서버 안에서 무거운 일을 돌리지 않는다
- 서버 자체 시험 실행은 자료가 바뀔 때만 한다

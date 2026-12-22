# KAU 공지 도우미 MCP 서버

개인 AI 에이전트(Claude, Gemini CLI, Antigravity, Cursor, ChatGPT 개발자 모드 등)가 한국항공대 공지를 직접 조회하도록 [Model Context Protocol](https://modelcontextprotocol.io) 도구를 제공합니다. KAU 공지 도우미 화면과 같은 엔진(`js/agent.js`), 같은 검색 다리(`chat/kau-bridge.js`), 같은 공개 데이터(`data/`)를 씁니다.

한국항공대 학생 팀 엑스윙이 만든 시제품이며 학교 공식 서비스가 아닙니다.

- 의존성 0개(Node 18 이상), 언어모델 호출 없음(호출 비용 0원), 읽기 전용, 로그인 없음
- 질문 내용은 저장하지 않습니다
- 특정 질문·공지 번호·날짜로 분기하는 코드가 없습니다(`tests/mcp_test.js`가 검사)

## 연결

원격(권장): `https://kau.211-233-211-203.sslip.io/mcp` (Streamable HTTP, 무상태 POST)

```bash
claude mcp add --transport http kau-notice https://kau.211-233-211-203.sslip.io/mcp
```

```json
{ "mcpServers": { "kau-notice": { "httpUrl": "https://kau.211-233-211-203.sslip.io/mcp" } } }
```
(Gemini CLI `~/.gemini/settings.json`. Cursor·Antigravity는 `httpUrl` 대신 `url`)

로컬(stdio):

```json
{ "mcpServers": { "kau-notice": { "command": "node", "args": ["<저장소 경로>/mcp/server.js"] } } }
```

클라이언트별 안내와 프롬프트 생성기: https://axwing-robotics.github.io/kau-notice-helper/agent/

## 제공 기능

| 종류 | 이름 | 설명 |
|---|---|---|
| 도구 | `search_notices` | 자연어 질문 검색. 신청 가능 여부(status), 기간(period), 원문 링크, 근거 발췌 |
| 도구 | `list_deadlines` | N일 안에 마감되는 신청 공지(게시판 선택, 곧 시작 포함 가능) |
| 도구 | `get_notice` | 공지 번호로 상세와 짧은 발췌 |
| 도구 | `find_contact` | 부서·업무로 공식 연락처 |
| 리소스 | `kau://guide`, `kau://briefing/this-week` | 사용 안내, 이번 주 마감 브리핑 |
| 프롬프트 | `kau_assistant`, `deadline_briefing` | 공지 비서 역할, 마감 브리핑 요청 |

모든 도구는 `as_of`(YYYY-MM-DD), `time`(HH:MM)으로 기준 시각을 바꿀 수 있습니다(생략하면 지금, 한국 시간).

## 질문 API

질문 하나를 보내면 답 글, 출처 주소, 걸린 시간을 JSON으로 돌려줍니다. MCP 서버와 같은 프로세스가 받습니다.

- 주소: `POST /ask`. `/api/ask`와 `/mcp/ask`도 같은 일을 합니다
- 입력: `{"question": "국가장학금 신청 기간 알려줘"}`. `GET /ask?question=...`, 폼 본문, 글자 그대로의 본문도 받습니다
- 출력: `{"answer": "...", "source": "https://kau.ac.kr/...", "gen_time": 0.05}`
  - `answer`: 대화 화면이 보여 주는 답 글과 같은 글
  - `source`: 답이 근거로 삼은 공지 원문 주소 하나. 공지를 찾지 못했다고 답할 때는 빈 글
  - `gen_time`: 답을 만드는 데 걸린 시간. 단위는 초
- `detail=1`을 붙이면 주소 목록 `sources`, 답의 종류 `kind`, 기준 시각 `as_of`도 함께 줍니다
- 언어모델을 부르지 않습니다. 질문 내용은 저장하지 않습니다
- IP마다 1분에 300번까지 받습니다. `KAU_ASK_RATE_PER_MIN`으로 바꿉니다

```bash
node mcp/server.js --http 8795
curl -s -X POST http://127.0.0.1:8795/ask -H 'Content-Type: application/json' -d '{"question": "국가장학금 신청 기간 알려줘"}'
```

## 실행·시험

```bash
node mcp/server.js                 # stdio
node mcp/server.js --http 8795     # HTTP, POST /mcp, GET /mcp/health, POST /ask
KAU_DATA=/path/to/data node mcp/server.js --http 8795   # 다른 데이터 폴더
node tests/mcp_test.js             # 프로토콜·근거·주입 방어·하드코딩·HTTP 시험
node tests/ask_api_test.js         # 질문 API: 응답 모양, 화면 답과 같은지, 출처, 입력 형식, 오류, 동시 요청
```

서버 배포 예시: `worker/deploy/kau-mcp.service`, `worker/deploy/Caddyfile.mcp.snippet`

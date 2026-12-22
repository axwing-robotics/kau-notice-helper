# KAU 공지 도우미 언어모델 프록시 (Cloudflare Worker)

프로토타입은 GitHub Pages 같은 정적 사이트라서 API 키를 브라우저에 둘 수 없다. 그래서 중간에 작은 프록시를 둔다.

```
브라우저 (정적 사이트, 키 없음)
  prototype/js/llm_adapter.js  makeClient  : 질문의 학번·전화·메일 등을 가리고, 7초 제한, 화면당 30회·1.5초 간격으로 호출
        |  POST JSON { system, user, mode }          (HTTPS, 쿠키 없음)
        v
Cloudflare Worker (worker/llm_proxy.js)  : Origin 허용 목록, 크기·모드 검사, IP별 분당 제한, 8초 제한
        |  (a) env.AI.run(model, {messages})         키 불필요(Workers AI)
        |  (b) Gemini REST, 키는 Worker 비밀값(x-goog-api-key 헤더)
        v
언어모델  ->  { text } (400자 이하)  ->  브라우저가 코드로 검증(verify) 후 통과한 문장만 화면에 표시
```

언어모델이 틀려도 사실이 틀리지 않게 하는 장치는 브라우저 쪽 코드 검증기(`verify`)와 검색어 검증(`parseTerms`)이다. 프록시는 전달·제한만 한다.

## 파일

| 파일 | 내용 |
|---|---|
| `llm_proxy.js` | Worker 본체(ES module, 외부 패키지 없음). POST만 허용 |
| `wrangler.toml.example` | 배포 설정 예시(복사해서 `wrangler.toml`로) |
| `proxy_test.js` | 프록시 핸들러 시험(외부 호출 없음, 가짜 모델): `node proxy_test.js` |
| `mock_server.js` | 로컬 모의 서버(포트 8787, Node http만). 프록시와 같은 요청·응답 규격으로 정해 둔 답을 돌려준다 |
| `package.json` | `"type": "module"`만 있다(의존 패키지 없음) |

## 로컬에서 먼저 확인하기

```
cd worker
node proxy_test.js                 # 프록시 핸들러 시험 (모두 통과해야 함)
node mock_server.js                # http://127.0.0.1:8787/  모의 서버(키·외부 호출 없음)

# 다른 터미널에서
cd ../prototype && python3 -m http.server 8772
# 브라우저: http://127.0.0.1:8772/classic.html?llm=http://127.0.0.1:8787/
#   시나리오: ...?llm=http://127.0.0.1:8787/?scenario=fabricated   (normal, fabricated, inject, slow, error500, badjson, toolong, empty)
```

`?llm=` 주소는 내 컴퓨터(127.0.0.1, localhost) 주소만 받는다. 남이 만든 링크로 질문이 외부 주소로 새는 것을 막기 위해서다.

## 배포 단계 (처음 한 번)

필요한 것: Cloudflare 계정(무료 플랜 가능), Node.js. 실제 키와 토큰은 채팅이나 파일에 적지 않는다.

1. `cd worker && npx wrangler login` (브라우저가 열리고 Cloudflare 계정으로 로그인)
2. `cp wrangler.toml.example wrangler.toml` 후 열어서 고친다.
   - `name`: Worker 이름(주소의 일부가 된다)
   - `ALLOWED_ORIGINS`: 공개할 사이트의 Origin. GitHub Pages면 `https://<아이디>.github.io` (프로젝트 사이트여도 경로 없이 Origin만)
3. 모델 선택
   - Workers AI(키 불필요): `LLM_PROVIDER = "workers-ai"`, `[ai] binding = "AI"`. `WORKERS_AI_MODEL`은 Cloudflare 모델 카탈로그에서 한국어가 되는 모델의 현재 이름으로 확인한다.
   - Gemini: `LLM_PROVIDER = "gemini"`, `GEMINI_MODEL`을 현재 모델 이름으로 지정하고 `npx wrangler secret put GEMINI_API_KEY`(프롬프트에 키 붙여넣기. 파일·터미널 기록에 남기지 않는다).
4. `npx wrangler deploy` -> 출력에 나오는 `https://<name>.<서브도메인>.workers.dev` 가 프록시 주소.
5. 프로토타입의 `prototype/config.js`에서 `window.KAU_LLM_ENDPOINT = 'https://<name>.<서브도메인>.workers.dev/'` 로 채우고 사이트를 다시 올린다. 비워 두면 언어모델은 꺼지고 코드 문장만 쓴다.
6. 확인: 공개 사이트에서 "AI 문장 켜짐" 스위치가 보이는지, 질문하면 "AI가 다듬은 문장"이 붙는지. 로컬 시험이 끝났으면 `ALLOW_LOCAL_ORIGINS = "0"`으로 바꿔 다시 `wrangler deploy`.

문제가 생기면: 브라우저 콘솔의 `[KAU LLM]` 줄에 코드 문장으로 돌아간 이유가 남는다(`http-403`은 Origin 불허, `http-429`는 속도 제한, `timeout`은 시간 초과, `검증 실패`는 모델 문장이 코드 검증을 통과하지 못한 것).

## 비용과 한도

- Workers 무료 플랜에도 하루 요청 수 한도가 있다(배포 시점의 공식 가격 페이지로 확인).
- Workers AI: 무료로 하루 10,000 Neurons(UTC 00:00, 한국 시간 09:00에 초기화), 넘으면 Workers Paid 플랜에서 1,000 Neurons당 $0.011. 호출 한 번의 Neurons는 모델마다 달라서 카탈로그의 단가로 계산하고, 대시보드의 Workers AI 사용량으로 확인한다.
- Gemini API: 무료 구간이 있지만 한도는 프로젝트별로 AI Studio에서 확인한다. 무료 구간의 입력은 Google 제품 개선에 쓰일 수 있다는 조건이 있으니, 이 프록시가 보내는 것(가린 질문, 공개 공지 발췌)만 해당한다는 점을 알고 선택한다.
- 이 프록시의 자체 제한: IP당 분당 12회(`RATE_LIMIT_PER_MIN`), 요청 본문 9,000자, user 6,000자, system 1,500자, 답 400자, 모델 호출 8초. 브라우저 쪽에서도 화면당 30회, 호출 간격 1.5초로 막는다.
- 예선 심사처럼 짧게 쓰는 경우: 질문 한 번에 모델 호출은 많아야 한 번이다(답 문장 다듬기 또는 검색어 바꾸기). 한도를 넘으면 모델이 거절하고, 사이트는 코드 문장으로 돌아가므로 서비스가 멈추지는 않는다.
- 더 막고 싶으면 Cloudflare 대시보드의 Rate limiting 규칙(IP·경로별)을 앞에 둔다. 코드의 제한은 한 Worker 인스턴스의 메모리 기준이라 여러 인스턴스에 걸쳐서는 느슨하다(`RATE_KV`를 연결하면 더 정확).

## 키가 유출되지 않는 이유

- 키(`GEMINI_API_KEY`)는 Worker의 비밀값으로만 저장된다. 저장소, 정적 사이트 파일, 브라우저로 나가는 응답 어디에도 없다. 코드에는 키 값이 없고 환경변수 이름만 있다.
- Gemini 호출에서 키는 URL이 아니라 `x-goog-api-key` 헤더에 담겨 Worker에서 Google로만 나간다. 오류 응답은 `{ "error": "upstream" }` 같은 일반 코드만 돌려주고, 모델의 오류 본문이나 키는 돌려주지 않는다(`proxy_test.js`가 확인).
- Workers AI 바인딩은 키 자체가 없다(계정에 묶인 바인딩).
- 키는 이 프로젝트와 따로 만든 것을 쓰고, 예산 상한이 있는 키를 권장한다. 다른 프로젝트의 키나 토큰을 재사용하지 않는다.

## 이 프록시가 막지 못하는 것

- Origin 검사는 브라우저의 CORS를 위한 것이다. 브라우저가 아닌 프로그램은 Origin을 흉내 낼 수 있으므로 Origin은 인증이 아니다. 실제 방어는 크기 제한, IP별 속도 제한, 짧은 답 길이, 그리고 모델 사용 한도(무료 구간 또는 예산 상한)다.
- 클라이언트가 보내는 `system` 앞에 서버가 고정 규칙을 붙이고 답을 400자로 자르지만, 프록시를 일반 챗봇처럼 쓰려는 사람을 완전히 막지는 못한다. 남용이 보이면 `ALLOWED_ORIGINS` 제한, Cloudflare Rate limiting, 키 폐기로 대응한다.

## 개인정보

프록시와 모델로 가는 것은 (1) 학번·전화·메일·주민번호 형태·이름+호칭을 가린 질문, (2) 코드가 고른 공개 공지 발췌(제목, 신청기간, 상태, 본문 몇 줄, 링크)뿐이다. 프록시는 질문 내용과 IP를 로그에 남기지 않는다(오류 때 공급자·모드·오류 종류만). 모델 공급자 쪽 보관·학습 정책은 공급자의 약관을 따른다.

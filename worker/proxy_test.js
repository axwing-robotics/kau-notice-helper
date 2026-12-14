// 프록시 핸들러 시험. 외부 호출 없이 Request/Response로 직접 부른다. 모델은 가짜 바인딩(env.AI)과 가짜 fetch(Gemini)다.
//   node proxy_test.js
import proxy from './llm_proxy.js';

let pass = 0, total = 0; const bad = [];
const rec = (name, ok, info) => { total++; if (ok) pass++; else bad.push(name); console.log((ok ? 'OK   ' : 'FAIL ') + name + (info ? ' -> ' + info : '')); };

const ORIGIN = 'https://kauuser.github.io';
const baseEnv = (extra) => Object.assign({ ALLOWED_ORIGINS: ORIGIN + ',https://other.example.org/', RATE_LIMIT_PER_MIN: '5' }, extra || {});
let aiCalls = [];
const fakeAI = (fn) => ({ run: async (model, input) => { aiCalls.push({ model, input }); return fn ? fn(model, input) : { response: '신청은 12월 18일까지 받아요.' }; } });
let ipN = 0; const newIp = () => '203.0.113.' + (++ipN);
const body = (o) => JSON.stringify(Object.assign({ system: '너는 도우미다.', user: '질문: 휴학 언제?', mode: 'rewrite' }, o || {}));
const req = (o) => { o = o || {}; const h = new Headers({ 'content-type': 'application/json', 'cf-connecting-ip': o.ip || newIp() }); if (o.origin !== null) h.set('origin', o.origin || ORIGIN); if (o.headers) for (const [k, v] of Object.entries(o.headers)) h.set(k, v); return new Request('https://proxy.test/', { method: o.method || 'POST', headers: h, body: (o.method === 'GET' || o.method === 'OPTIONS') ? undefined : (o.body !== undefined ? o.body : body()) }); };
const call = async (r, env) => { const res = await proxy.fetch(r, env, {}); let j = null; const t = await res.text(); try { j = JSON.parse(t); } catch (e) { /* 본문 없음 */ } return { res, j, t }; };

// 로그 수집(내용이 새지 않는지 보기 위해)
const logs = []; for (const k of ['log', 'warn', 'error', 'info', 'debug']) { const o = console[k].bind(console); console[k] = (...a) => { const s = a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); if (!/^(OK |FAIL |\n통과|통과)/.test(s)) logs.push(s); o(...a); }; }

(async () => {
  // ── CORS
  let r = await call(req({ method: 'OPTIONS' }), baseEnv({ AI: fakeAI() }));
  rec('프리플라이트(허용 Origin) 204 + CORS 헤더', r.res.status === 204 && r.res.headers.get('access-control-allow-origin') === ORIGIN && /POST/.test(r.res.headers.get('access-control-allow-methods')) && /content-type/i.test(r.res.headers.get('access-control-allow-headers')) && r.res.headers.get('vary') === 'Origin');
  r = await call(req({ method: 'OPTIONS', origin: 'https://evil.example.com' }), baseEnv({ AI: fakeAI() }));
  rec('프리플라이트(허용 안 된 Origin) 403, CORS 헤더 없음', r.res.status === 403 && !r.res.headers.get('access-control-allow-origin'));
  r = await call(req(), baseEnv({ AI: fakeAI() }));
  rec('정상 POST 200 {text} + Allow-Origin이 요청 Origin과 같다', r.res.status === 200 && typeof r.j.text === 'string' && r.res.headers.get('access-control-allow-origin') === ORIGIN && Object.keys(r.j).join() === 'text', JSON.stringify(r.j));
  r = await call(req({ origin: 'https://other.example.org' }), baseEnv({ AI: fakeAI() }));
  rec('허용 목록의 두 번째 Origin(끝 슬래시 있는 설정)도 허용', r.res.status === 200);
  r = await call(req({ origin: 'https://evil.example.com' }), baseEnv({ AI: fakeAI() }));
  rec('허용 안 된 Origin POST 403, 모델 호출 없음', r.res.status === 403 && !r.res.headers.get('access-control-allow-origin'));
  aiCalls = []; r = await call(req({ origin: null }), baseEnv({ AI: fakeAI() }));
  rec('Origin 헤더 없는 POST(브라우저가 아님) 403', r.res.status === 403 && aiCalls.length === 0);
  r = await call(req({ origin: 'https://kauuser.github.io.evil.com' }), baseEnv({ AI: fakeAI() }));
  rec('허용 Origin을 앞부분으로 흉내 낸 주소 403', r.res.status === 403);
  r = await call(req({ origin: 'http://127.0.0.1:8772' }), baseEnv({ AI: fakeAI() }));
  rec('로컬 개발 Origin http://127.0.0.1:8772 허용', r.res.status === 200 && r.res.headers.get('access-control-allow-origin') === 'http://127.0.0.1:8772');
  r = await call(req({ origin: 'http://localhost:3000' }), baseEnv({ AI: fakeAI() }));
  rec('로컬 개발 Origin http://localhost:3000 허용', r.res.status === 200);
  r = await call(req({ origin: 'http://127.0.0.1.evil.com' }), baseEnv({ AI: fakeAI() }));
  rec('127.0.0.1을 앞부분으로 흉내 낸 주소 403', r.res.status === 403);
  r = await call(req({ origin: 'https://127.0.0.1:8772' }), baseEnv({ AI: fakeAI() }));
  rec('로컬 Origin도 http가 아니면(https) 403', r.res.status === 403);
  r = await call(req({ origin: 'http://127.0.0.1:8772' }), baseEnv({ AI: fakeAI(), ALLOW_LOCAL_ORIGINS: '0' }));
  rec('ALLOW_LOCAL_ORIGINS=0 이면 로컬 Origin 403', r.res.status === 403);
  r = await call(req({ origin: 'https://anything.example' }), baseEnv({ AI: fakeAI(), ALLOWED_ORIGINS: '*' }));
  rec('ALLOWED_ORIGINS에 *를 넣어도 전체 허용으로 읽지 않는다', r.res.status === 403);

  // ── 메서드·형식
  for (const m of ['GET', 'PUT', 'DELETE']) { r = await call(req({ method: m }), baseEnv({ AI: fakeAI() })); rec(m + ' 요청 405 (POST만 허용)', r.res.status === 405 && /POST/.test(r.res.headers.get('allow'))); }
  r = await call(req({ body: 'not json' }), baseEnv({ AI: fakeAI() })); rec('JSON이 아닌 본문 400', r.res.status === 400 && r.j.error === 'bad_request');
  r = await call(req({ body: '[1,2]' }), baseEnv({ AI: fakeAI() })); rec('JSON 배열 본문 400', r.res.status === 400);
  r = await call(req({ headers: { 'content-type': 'application/x-www-form-urlencoded' } }), baseEnv({ AI: fakeAI() })); rec('지원하지 않는 content-type 415', r.res.status === 415);
  r = await call(req({ body: body({ mode: 'chat' }) }), baseEnv({ AI: fakeAI() })); rec('잘못된 mode(chat) 400', r.res.status === 400 && r.j.error === 'bad_mode');
  r = await call(req({ body: body({ mode: undefined }) }), baseEnv({ AI: fakeAI() })); rec('mode 없음 400', r.res.status === 400 && r.j.error === 'bad_mode');
  r = await call(req({ body: body({ mode: 'expand' }) }), baseEnv({ AI: fakeAI() })); rec('mode expand 허용', r.res.status === 200);
  r = await call(req({ body: body({ user: undefined }) }), baseEnv({ AI: fakeAI() })); rec('user 없음 400', r.res.status === 400);
  r = await call(req({ body: body({ system: 123 }) }), baseEnv({ AI: fakeAI() })); rec('system이 문자열이 아님 400', r.res.status === 400);
  r = await call(req({ body: body({ user: '   ' }) }), baseEnv({ AI: fakeAI() })); rec('user가 공백뿐 400', r.res.status === 400);

  // ── 크기 제한
  r = await call(req({ body: body({ user: 'a'.repeat(6000) }) }), baseEnv({ AI: fakeAI() })); rec('user 6,000자는 통과', r.res.status === 200);
  r = await call(req({ body: body({ user: 'a'.repeat(6001) }) }), baseEnv({ AI: fakeAI() })); rec('user 6,001자 413', r.res.status === 413 && r.j.error === 'too_large');
  r = await call(req({ body: body({ system: 'a'.repeat(1500) }) }), baseEnv({ AI: fakeAI() })); rec('system 1,500자는 통과', r.res.status === 200);
  r = await call(req({ body: body({ system: 'a'.repeat(1501) }) }), baseEnv({ AI: fakeAI() })); rec('system 1,501자 413', r.res.status === 413);
  aiCalls = []; r = await call(req({ body: 'x'.repeat(50000), headers: { 'content-length': '50000' } }), baseEnv({ AI: fakeAI() })); rec('본문이 아주 크면(Content-Length 50,000) 읽기 전에 413, 모델 호출 없음', r.res.status === 413 && aiCalls.length === 0);

  // ── 응답 길이·형식
  r = await call(req(), baseEnv({ AI: fakeAI(() => ({ response: '가'.repeat(1000) })) })); rec('모델 응답 1,000자는 400자로 자른다', r.res.status === 200 && r.j.text.length === 400);
  r = await call(req(), baseEnv({ AI: fakeAI(() => ({ response: '   ' })) })); rec('빈 응답은 502 empty', r.res.status === 502 && r.j.error === 'empty');
  r = await call(req(), baseEnv({ AI: fakeAI(() => ({ choices: [{ message: { content: '신청은 곧 시작돼요.' } }] })) })); rec('OpenAI 형식 응답(choices)도 읽는다', r.res.status === 200 && r.j.text === '신청은 곧 시작돼요.');
  r = await call(req(), baseEnv({ AI: fakeAI(() => '문자열 응답이에요.') })); rec('문자열 응답도 읽는다', r.res.status === 200 && r.j.text === '문자열 응답이에요.');

  // ── 모델에 보내는 내용
  aiCalls = []; r = await call(req({ body: body({ system: 'SYS_X', user: 'USER_X', mode: 'expand' }) }), baseEnv({ AI: fakeAI(), WORKERS_AI_MODEL: '@cf/test/model' }));
  const m0 = aiCalls[0];
  rec('Workers AI: 모델 이름은 환경변수, messages에 서버 고정 규칙 + system, user가 들어간다', m0 && m0.model === '@cf/test/model' && m0.input.messages[0].role === 'system' && /서버 고정 규칙/.test(m0.input.messages[0].content) && /SYS_X/.test(m0.input.messages[0].content) && m0.input.messages[1].content === 'USER_X' && m0.input.max_tokens <= 300);

  // ── 속도 제한
  const ip = newIp(); const env = baseEnv({ AI: fakeAI() }); const codes = [];
  for (let i = 0; i < 7; i++) { r = await call(req({ ip }), env); codes.push(r.res.status); }
  rec('같은 IP는 분당 5회까지(6번째부터 429): ' + codes.join(','), codes.slice(0, 5).every(c => c === 200) && codes[5] === 429 && codes[6] === 429);
  rec('429 응답에 Retry-After와 CORS 헤더', r.res.headers.get('retry-after') > 0 && r.res.headers.get('access-control-allow-origin') === ORIGIN && r.j.error === 'rate_limited');
  r = await call(req({ ip: newIp() }), env); rec('다른 IP는 영향 없음', r.res.status === 200);
  const realNow = Date.now; Date.now = () => realNow() + 61000;
  r = await call(req({ ip }), env); Date.now = realNow; rec('1분이 지나면 다시 허용', r.res.status === 200);
  // 선택 KV 제한
  const kvStore = new Map(); const kv = { get: async k => kvStore.get(k) ?? null, put: async (k, v) => { kvStore.set(k, v); } };
  const kip = newIp(); const kenv = baseEnv({ AI: fakeAI(), RATE_KV: kv, RATE_LIMIT_PER_MIN: '3' }); const kc = [];
  for (let i = 0; i < 4; i++) { r = await call(req({ ip: kip }), kenv); kc.push(r.res.status); }
  rec('RATE_KV가 있으면 KV에도 센다(분당 3회): ' + kc.join(','), kc.slice(0, 3).every(c => c === 200) && kc[3] === 429 && kvStore.size >= 1);

  // ── 공급자 선택, 오류, 시간 초과
  r = await call(req(), baseEnv({})); rec('모델 설정이 없으면 503 unavailable', r.res.status === 503 && r.j.error === 'unavailable');
  r = await call(req(), baseEnv({ LLM_PROVIDER: 'gemini', AI: fakeAI() })); rec('LLM_PROVIDER=gemini인데 키가 없으면 503', r.res.status === 503);
  aiCalls = []; r = await call(req(), baseEnv({ AI: fakeAI(() => { throw new Error('SECRET_INTERNAL_DETAIL model exploded'); }) }));
  rec('모델 오류는 일반 문구 502, 내부 메시지를 돌려주지 않는다', r.res.status === 502 && r.j.error === 'upstream' && !/SECRET_INTERNAL_DETAIL/.test(r.t));
  const hang = { run: () => new Promise(() => {}) }; const t0 = Date.now();
  r = await call(req(), baseEnv({ AI: hang, UPSTREAM_TIMEOUT_MS: '120' })); rec('모델이 멈추면 제한 시간 뒤 504 timeout (' + (Date.now() - t0) + 'ms)', r.res.status === 504 && r.j.error === 'timeout' && Date.now() - t0 < 2000);

  // ── Gemini (가짜 fetch)
  const realFetch = globalThis.fetch; let seen = null;
  globalThis.fetch = async (url, init) => { seen = { url: String(url), init }; return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '지금 신청할 수 있어요.' }] } }] }), { status: 200, headers: { 'content-type': 'application/json' } }); };
  const KEY = 'AIza-FAKE-KEY-0123456789';
  r = await call(req(), baseEnv({ GEMINI_API_KEY: KEY, GEMINI_MODEL: 'gemini-test-model' }));
  const sent = seen && JSON.parse(seen.init.body);
  rec('Gemini: 주소는 generativelanguage.googleapis.com, 모델 이름은 환경변수, 키는 헤더(x-goog-api-key)에만', r.res.status === 200 && r.j.text === '지금 신청할 수 있어요.' && /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-test-model:generateContent$/.test(seen.url) && seen.init.headers['x-goog-api-key'] === KEY && !seen.url.includes(KEY) && !seen.init.body.includes(KEY));
  rec('Gemini: systemInstruction에 서버 고정 규칙, contents에 user, maxOutputTokens 제한', sent && /서버 고정 규칙/.test(sent.systemInstruction.parts[0].text) && sent.contents[0].parts[0].text === '질문: 휴학 언제?' && sent.generationConfig.maxOutputTokens <= 300);
  rec('Gemini: 응답과 헤더 어디에도 키가 없다', !r.t.includes(KEY) && ![...r.res.headers.values()].some(v => v.includes(KEY)));
  r = await call(req(), baseEnv({ GEMINI_API_KEY: KEY, GEMINI_MODEL: 'bad model/../x' })); rec('Gemini: 이상한 모델 이름은 호출하지 않고 502', r.res.status === 502);
  globalThis.fetch = async () => new Response('{"error":{"message":"API key not valid: ' + KEY + '"}}', { status: 403 });
  r = await call(req(), baseEnv({ GEMINI_API_KEY: KEY })); rec('Gemini 오류(403)의 내용·키를 돌려주지 않는다', r.res.status === 502 && !r.t.includes(KEY) && !/not valid/.test(r.t));
  globalThis.fetch = () => new Promise(() => {});
  const t1 = Date.now(); r = await call(req(), baseEnv({ GEMINI_API_KEY: KEY, UPSTREAM_TIMEOUT_MS: '100' })); rec('Gemini 시간 초과 504', r.res.status === 504 && Date.now() - t1 < 2000);
  globalThis.fetch = realFetch;
  r = await call(req(), baseEnv({ GEMINI_API_KEY: KEY, AI: fakeAI(), LLM_PROVIDER: 'workers-ai' })); rec('LLM_PROVIDER로 공급자를 고른다(둘 다 있어도 workers-ai)', r.res.status === 200 && r.j.text.includes('12월 18일'));

  // ── 로그에 질문이 남지 않는다
  const SECRET_Q = '내학번은20201234이고QQQ비밀질문';
  await call(req({ body: body({ user: '질문: ' + SECRET_Q }) }), baseEnv({ AI: fakeAI(() => { throw new Error('boom ' + SECRET_Q); }) }));
  await call(req({ body: body({ user: '질문: ' + SECRET_Q }) }), baseEnv({ AI: fakeAI() }));
  await call(req({ body: body({ user: '질문: ' + SECRET_Q, mode: 'bad' }) }), baseEnv({ AI: fakeAI() }));
  rec('성공·오류·거부 어느 경우에도 로그에 질문 내용이 없다 (로그 ' + logs.length + '줄)', !logs.some(l => l.includes('QQQ') || l.includes('20201234')) && !logs.some(l => /203\.0\.113\./.test(l)));

  console.log('\n통과', pass, '/', total, bad.length ? '\n실패 목록: ' + bad.join(' | ') : '');
  process.exitCode = pass === total ? 0 : 1;
})();

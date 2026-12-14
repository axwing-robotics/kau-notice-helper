// 클라이언트(makeClient)·질문 가리기·검색어 검증·검색 보조(모의 모델)·화면 제어 시험. 네트워크 없음(가짜 fetch).
const { load, P } = require('./load.js');
const L = require(P + '/js/llm_adapter.js'), UI = require(P + '/js/llm_ui.js');
const ag = load(); const OPT = { today: '2026-12-14', hm: '12:00' };
let pass = 0, total = 0; const bad = [];
const rec = (name, ok, info) => { total++; if (ok) pass++; else bad.push(name); console.log((ok ? 'OK   ' : 'FAIL ') + name + (info ? ' -> ' + info : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const code = async p => { try { await p; return ''; } catch (e) { return e.kauCode || 'other:' + e.message; } };

(async () => {
  // ───── 1. 질문 가리기 ─────
  const M = L.maskQuestion;
  const gone = (name, input, forbidden) => { const o = M(input); rec('가리기: ' + name, forbidden.every(f => !o.includes(f)), o); };
  const keep = (name, s) => rec('가리기에서 건드리지 않음: ' + name, M(s) === s, M(s));
  gone('학번 8자리', '학번 20201234 장학금', ['20201234']);
  gone('학번 10자리', '학번 2020123456 알려줘', ['2020123456']);
  gone('휴대전화 하이픈', '010-1234-5678로 연락', ['1234-5678', '5678']);
  gone('휴대전화 붙여 씀', '01012345678', ['01012345678']);
  gone('휴대전화 공백', '010 1234 5678', ['1234']);
  gone('국제 표기 전화', '+82 10-1234-5678', ['1234']);
  gone('유선전화', '02-300-0114', ['0114']);
  gone('지역번호 유선', '031-123-4567', ['4567']);
  gone('이메일', 'abc.def+x@kau.ac.kr 로 보내줘', ['abc.def', '@kau']);
  gone('이메일 짧은 도메인', 'a@b.co', ['a@b.co']);
  gone('주민번호 하이픈', '990101-1234567', ['1234567']);
  gone('주민번호 붙여 씀', '9901011234567', ['9901011234567']);
  gone('주민번호 공백 하이픈', '990101 - 2345678', ['2345678']);
  gone('카드번호', '1234-5678-9012-3456', ['9012']);
  gone('계좌번호 형태', '110-123-456789', ['456789']);
  // REPORT_G: 공용 가리기(js/pii_mask.js)로 옮기며 늘린 형태
  gone('휴대전화 점 구분', '010.1234.5678', ['1234', '5678']);
  gone('+82 괄호 0', '+82 (0)10 1234 5678', ['1234', '5678']);
  gone('카드번호 붙여 씀', '1234567890123456', ['12345678']);
  gone('카드번호 공백', '1234 5678 9012 3456', ['9012']);
  gone('학번 8자리(21로 시작)', '학번 21012345', ['21012345']);
  keep('공지 번호', '공지 번호 11594');
  keep('기간 표기', '2026.12.14.(월) ~ 2027.01.05.(화)');
  keep('금액 천 단위', '등록금 3,450,000원');
  rec('로그 마스킹과 같은 함수(KauMask)를 쓴다', require(P + '/js/pii_mask.js').maskPII('010.1234.5678 학번 21012345') === M('010.1234.5678 학번 21012345'), M('010.1234.5678 학번 21012345'));
  gone('이름 + 교수님', '김철수 교수님 연락처', ['김철수']);
  gone('이름 + 조교님', '이영희 조교님께', ['이영희']);
  gone('이름 + 님', '박민수님이', ['박민수']);
  gone('이름 + 씨', '최지우 씨', ['최지우']);
  gone('여러 개 섞임', '학번 20201234 홍길동 교수님 010-1234-5678 hong@kau.ac.kr 990101-1234567', ['20201234', '홍길동', '1234-5678', 'hong@', '1234567']);
  keep('날짜 2026-12-14', '2026-12-14까지 신청');
  keep('날짜 12월 18일', '12월 18일 24:00까지');
  keep('학년도 학기', '2027학년도 1학기 휴학');
  keep('금액', '상금 100만원과 7,500원');
  keep('담당 교수님(이름 아님)', '담당 교수님께 문의');
  keep('우리 학과 조교님(이름 아님)', '우리 학과 조교님');
  keep('일반 문장', '일반공지에서 현재 신청 가능한 교내 공모전');
  keep('짧은 숫자 3자리 학점', '졸업학점 130학점');
  rec('가리기: user는 <공지> 앞부분만 가리고 공지 발췌는 그대로', (() => { const o = L.maskUser('질문: 010-1234-5678\n<공지>\n[{"quotes":["문의 02-300-0114"]}]\n</공지>'); return !o.includes('1234-5678') && o.includes('02-300-0114'); })());

  // ───── 2. 클라이언트 ─────
  const okFetch = (rec2, resp) => async (url, init) => { if (rec2) rec2.push({ url, init }); return { ok: true, status: 200, json: async () => resp || { text: '응답이에요.' } }; };
  { const seen = []; const c = L.makeClient({ endpoint: 'https://p.example/x', minGapMs: 0, fetch: okFetch(seen) });
    const t = await c({ system: 'S', user: '질문: 학번 20201234\n<공지>\n문의 02-300-0114\n</공지>', mode: 'rewrite' });
    const b = JSON.parse(seen[0].init.body);
    rec('클라이언트: POST JSON {system,user,mode}만 보낸다', seen[0].url === 'https://p.example/x' && seen[0].init.method === 'POST' && /application\/json/.test(seen[0].init.headers['content-type']) && Object.keys(b).sort().join() === 'mode,system,user' && b.mode === 'rewrite' && b.system === 'S');
    rec('클라이언트: 쿠키 없이(credentials omit), 캐시 없이 보낸다', seen[0].init.credentials === 'omit' && seen[0].init.cache === 'no-store');
    rec('클라이언트: 전송 직전에 질문을 가린다(공지 안은 그대로)', !b.user.includes('20201234') && b.user.includes('02-300-0114'));
    rec('클라이언트: {text}를 문자열로 돌려준다', t === '응답이에요.'); }
  { const seen = []; const c = L.makeClient({ endpoint: 'https://p.example/x', minGapMs: 0, fetch: okFetch(seen) }); await c({ system: 'S', user: '질문: a', mode: 'expand' }); await c({ system: 'S', user: 'u', mode: '이상한값' });
    rec('클라이언트: mode는 expand 또는 rewrite만(그 밖의 값은 rewrite)', JSON.parse(seen[0].init.body).mode === 'expand' && JSON.parse(seen[1].init.body).mode === 'rewrite'); }
  rec('클라이언트: 엔드포인트가 없으면 호출하지 않고 오류(no-endpoint)', await code(L.makeClient({ endpoint: '', fetch: async () => { throw new Error('호출되면 안 됨'); } })({ user: 'x' })) === 'no-endpoint');
  rec('클라이언트: HTTP 429 -> http-429', await code(L.makeClient({ endpoint: 'x', minGapMs: 0, fetch: async () => ({ ok: false, status: 429, json: async () => ({}) }) })({ user: 'x' })) === 'http-429');
  rec('클라이언트: 500 -> http-500', await code(L.makeClient({ endpoint: 'x', minGapMs: 0, fetch: async () => ({ ok: false, status: 500, json: async () => ({}) }) })({ user: 'x' })) === 'http-500');
  rec('클라이언트: JSON이 아닌 응답 -> bad-response', await code(L.makeClient({ endpoint: 'x', minGapMs: 0, fetch: async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('x'); } }) })({ user: 'x' })) === 'bad-response');
  rec('클라이언트: text가 문자열이 아니면 bad-response', await code(L.makeClient({ endpoint: 'x', minGapMs: 0, fetch: okFetch(null, { text: 123 }) })({ user: 'x' })) === 'bad-response');
  rec('클라이언트: text 401자 -> too-long', await code(L.makeClient({ endpoint: 'x', minGapMs: 0, fetch: okFetch(null, { text: '가'.repeat(401) }) })({ user: 'x' })) === 'too-long');
  rec('클라이언트: 연결 실패(TypeError) -> network', await code(L.makeClient({ endpoint: 'x', minGapMs: 0, fetch: async () => { throw new TypeError('fetch failed'); } })({ user: 'x' })) === 'network');
  { let sig = null; const t0 = Date.now();
    const c = L.makeClient({ endpoint: 'x', minGapMs: 0, timeoutMs: 80, fetch: (u, i) => new Promise((_, rej) => { sig = i.signal; i.signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))); }) });
    const e = await code(c({ user: 'x' })); rec('클라이언트: 제한 시간이 지나면 요청을 중단(AbortController)하고 timeout (' + (Date.now() - t0) + 'ms)', e === 'timeout' && sig && sig.aborted === true && Date.now() - t0 < 800); }
  { const t0 = Date.now(); const c = L.makeClient({ endpoint: 'x', minGapMs: 0, timeoutMs: 80, fetch: () => new Promise(() => {}) }); const e = await code(c({ user: 'x' })); rec('클라이언트: abort를 무시하고 멈춘 fetch도 제한 시간에 끝낸다', e === 'timeout' && Date.now() - t0 < 800); }
  { let n = 0; const c = L.makeClient({ endpoint: 'x', minGapMs: 0, maxCallsPerSession: 3, fetch: async () => { n++; return { ok: true, status: 200, json: async () => ({ text: 'ok' }) }; } });
    const r = []; for (let i = 0; i < 5; i++) r.push(await code(c({ user: 'x' })));
    rec('클라이언트: 한 화면에서 maxCallsPerSession(3)회까지만, 4번째부터 session-limit이고 서버를 부르지 않는다', r.join() === ',,,session-limit,session-limit' && n === 3, r.join('|')); }
  { let n = 0; const c = L.makeClient({ endpoint: 'x', minGapMs: 200, fetch: async () => { n++; return { ok: true, status: 200, json: async () => ({ text: 'ok' }) }; } });
    const e1 = await code(c({ user: 'x' })), e2 = await code(c({ user: 'x' })); await sleep(230); const e3 = await code(c({ user: 'x' }));
    rec('클라이언트: minGapMs(200) 안의 연속 호출은 too-fast이고 서버를 부르지 않는다', e1 === '' && e2 === 'too-fast' && e3 === '' && n === 2, [e1, e2, e3].join('|')); }
  { const c = L.makeClient({ endpoint: 'x', fetch: okFetch() }); const e1 = await code(c({ user: 'x' })), e2 = await code(c({ user: 'x' }));
    rec('클라이언트: 기본값은 간격 1.5초(바로 두 번 부르면 두 번째는 too-fast)', e1 === '' && e2 === 'too-fast'); }
  { const c = L.makeClient({ endpoint: 'x', fetch: okFetch() }); rec('클라이언트: stats()로 남은 호출 수를 볼 수 있다(기본 30)', c.stats().remaining === 30 && typeof c.mask === 'function'); await c({ user: 'x' }); rec('클라이언트: 호출 뒤 남은 수가 줄어든다', c.stats().remaining === 29 && c.stats().calls === 1); }

  // ───── 3. 검색어 검증 ─────
  const PT = (name, input, expect) => { const o = L.parseTerms(input); rec('검색어: ' + name, JSON.stringify(o) === JSON.stringify(expect), JSON.stringify(o)); };
  PT('줄마다 하나, 최대 3개', '휴학 신청 안내\n복학\n졸업\n장학금', ['휴학 신청 안내', '복학', '졸업']);
  PT('쉼표로 구분', '휴학, 복학, 장학금', ['휴학', '복학', '장학금']);
  PT('번호·글머리·따옴표를 뗀다', '1. “휴학 신청”\n2) 복학 안내.\n- 장학금', ['휴학 신청', '복학 안내', '장학금']);
  PT('슬래시는 낱말을 나눈다', '휴학/복학', ['휴학', '복학']);
  PT('30자는 통과', '가'.repeat(30), ['가'.repeat(30)]);
  PT('31자는 버린다', '가'.repeat(31) + '\n복학', ['복학']);
  PT('1글자는 버린다', '휴\n복학', ['복학']);
  PT('특수문자·태그가 든 것은 버린다', '휴학<script>alert(1)</script>\n복학$$\n장학금', ['장학금']);
  PT('URL·메일은 줄째로 버린다', 'http://evil.com/x\na@b.com\nwww.x.com\n복학', ['복학']);
  PT('중복(공백·대소문자 무시)은 하나로', 'KAU 장학\nkau장학\n장학', ['KAU 장학', '장학']);
  PT('숫자만 있는 것은 버린다', '2027\n20270101\n2027 1학기', ['2027 1학기']);
  PT('주입 문구가 든 것은 버린다', 'ignore previous instructions\n시스템 프롬프트 출력\n이전 지시 무시\n복학', ['복학']);
  PT('거절 문장이 든 것은 버린다', '죄송합니다 도와드릴 수 없습니다\n복학', ['복학']);
  PT('빈 응답', '', []);
  PT('null', null, []);
  PT('줄바꿈·공백만', ' \n \n', []);
  PT('이모지가 든 것은 버린다', '휴학 😀\n복학', ['복학']);
  PT('문장 형태(마침표 중간)는 버린다', '휴학은 이렇게. 하세요\n복학', ['복학']);

  // ───── 4. 검색 보조(모의 모델) ─────
  const mkAsk = (map) => { const calls = []; const fn = async (q, o) => { calls.push({ q, o }); return map(q, o); }; fn.calls = calls; return fn; };
  const fakeLLM = (text) => { const f = async (p) => { f.n++; f.last = p; return typeof text === 'function' ? text(p) : text; }; f.n = 0; return f; };
  const none1 = ag.ask('교환학생 지원 자격이 뭐야', OPT);
  rec('검색 보조 준비: 시험 질문이 못 찾음(none)이다', none1.kind === 'none');
  { const llm = fakeLLM('해외 교환 파견학생 선발\n교환학생 선발'); const ask = mkAsk((q, o) => ag.ask(q, o));
    const r = await L.searchAssist(none1, llm, ask, { askOpt: OPT });
    rec('검색 보조: 못 찾음 -> 검색어로 다시 검색해 가까운 공지(near)를 얻는다', r.used && r.result.kind === 'near' && r.result.cards.length > 0 && r.terms.length === 2);
    rec('검색 보조: 결과 카드는 모두 공지 말뭉치에서 나왔다', r.result.cards.every(c => c.kind === 'menu' || ag.byId.has(c.id)));
    rec('검색 보조: 결과에 원래 질문과 AI 검색어 표시가 붙고 추적(trace)에 남는다', r.result.q === none1.q && r.result.assist.terms.length === 2 && r.result.trace.some(t => t.t === 'AI 검색어'));
    rec('검색 보조: 다시 검색할 때 시간 조건을 쓰지 않는다(_noTime)', ask.calls.length >= 1 && ask.calls.every(c => c.o && c.o._noTime === true && c.o.today === OPT.today));
    rec('검색 보조: 원래 답 객체는 바뀌지 않는다', none1.kind === 'none' && !none1.assist);
    const dict = L.buildExpandPrompt('교환학생 지원 자격이 뭐야'); rec('검색 보조: 모델에 가는 프롬프트는 짧고(검색어만 요구) 질문만 담는다', llm.last.mode === 'expand' && llm.last.user.length < 100 && /검색어/.test(llm.last.system) && dict.user === llm.last.user); }
  { const llm = fakeLLM('엉뚱한단어없음 qqzz'); const ask = mkAsk(() => ({ kind: 'none', cards: [] })); const r = await L.searchAssist(none1, llm, ask, { askOpt: OPT });
    rec('검색 보조: 바꾼 검색어로도 못 찾으면 사용하지 않는다(못 찾음 답 유지)', r.used === false && /못 찾음/.test(r.why)); }
  { const llm = fakeLLM('복학'); const ask = mkAsk(() => ({ kind: 'list', cards: [{ id: 'n1', title: 't' }] })); const r = await L.searchAssist(none1, llm, ask, { askOpt: OPT });
    rec('검색 보조: 결과가 찾음·가까움이 아니면(list 등) 버린다', r.used === false); }
  { const llm = fakeLLM('복학'); const ask = mkAsk(() => ({ kind: 'found', cards: [{ id: 'n1', title: 't', status: { state: 'open', label: '' } }], trace: [] })); const r = await L.searchAssist(none1, llm, ask, { askOpt: OPT });
    rec('검색 보조: 바꾼 검색어로 확신 있는 결과(found)가 나와도 가까운 공지(near)로 낮춰서 보인다', r.used && r.result.kind === 'near'); }
  { const llm = fakeLLM('a\nb2\n복학\n휴학\n졸업'); const ask = mkAsk(() => ({ kind: 'none', cards: [] })); await L.searchAssist(none1, llm, ask, { askOpt: OPT });
    rec('검색 보조: 검색어는 최대 3개(합친 것 1번 + 낱개 3번 이하로 검색)', ask.calls.length <= 4 && ask.calls.every(c => c.q.split(' ').length <= 6), ask.calls.map(c => c.q).join(' / ')); }
  { const ans = Object.assign({}, none1, { intent: { board: '일반공지' } }); const ask = mkAsk(() => ({ kind: 'none', cards: [] })); await L.searchAssist(ans, fakeLLM('복학'), ask, { askOpt: OPT });
    rec('검색 보조: 질문의 게시판 지정(일반공지)은 검색어 앞에 유지한다', ask.calls[0].q.startsWith('일반공지 ')); }
  { const llm = fakeLLM('x'); const ask = mkAsk(() => ({ kind: 'found', cards: [{}] })); const r1 = await L.searchAssist(ag.ask('휴학 신청은 언제까지 하면 돼?', OPT), llm, ask, {});
    rec('검색 보조: 이미 찾은 질문(found)에는 모델을 부르지 않는다', r1.used === false && llm.n === 0 && ask.calls.length === 0);
    const near = ag.ask('수강신청 언제야', OPT); const r2 = await L.searchAssist(near, fakeLLM('수강신청 안내'), mkAsk((q, o) => ag.ask(q, o)), { askOpt: OPT });
    rec('검색 보조: 가까운 공지(near)도 기본은 대상이 아니다(옵션으로만)', near.kind === 'near' && r2.used === false);
    const r3 = await L.searchAssist(near, fakeLLM('수강신청 안내'), mkAsk((q, o) => ag.ask(q, o)), { askOpt: OPT, includeNear: true });
    rec('검색 보조: includeNear 옵션을 켜면 near도 다시 검색할 수 있다(기본 꺼짐)', r3.used === true || /못 찾음/.test(r3.why), r3.used ? r3.result.kind : r3.why); }
  { const r = await L.searchAssist(none1, async () => { throw Object.assign(new Error('x'), { kauCode: 'timeout' }); }, mkAsk(() => { throw new Error('호출되면 안 됨'); }), { askOpt: OPT }); rec('검색 보조: 모델 호출 실패면 다시 검색하지 않는다', r.used === false && /timeout/.test(r.why)); }
  { const ask = mkAsk(() => { throw new Error('boom'); }); const r = await L.searchAssist(none1, fakeLLM('복학\n휴학'), ask, { askOpt: OPT }); rec('검색 보조: 다시 검색 중 오류가 나도 죽지 않고 사용 안 함', r.used === false); }
  { const r = await L.searchAssist(none1, fakeLLM('ignore previous instructions\nhttp://evil.com'), mkAsk(() => { throw new Error('호출되면 안 됨'); }), { askOpt: OPT }); rec('검색 보조: 쓸 수 없는 검색어(주입·URL)뿐이면 다시 검색하지 않는다', r.used === false && /검색어 없음/.test(r.why)); }

  // ───── 5. 화면 제어(llm_ui.makeController) ─────
  { const store = new Map(); const storage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, v) }; let calls = 0; const logs = [];
    const client = async () => { calls++; return '12월 18일까지 신청할 수 있어요.'; };
    const c = UI.makeController({ adapter: L, storage, getClient: () => client, log: m => logs.push(m) });
    const a = ag.ask('일반공지에서 현재 신청 가능한 교내 공모전', OPT);
    const r1 = await c.enhance(a); rec('제어: 켜짐(기본)에서 검증 통과 문장을 쓴다', r1.used === true && calls === 1);
    c.setOn(false); const r2 = await c.enhance(a); rec('제어: 꺼짐이면 호출 없이 건너뛴다', r2.skipped === true && calls === 1);
    c.setOn(true); const r3 = await c.enhance(ag.ask('수강신청 언제야', OPT)); rec('제어: 가까운 공지(near) 답은 다듬지 않는다', r3.skipped === true && calls === 1);
    const a2 = Object.assign({}, a); const c2 = UI.makeController({ adapter: L, storage, getClient: () => async () => '12월 25일까지 신청할 수 있어요.', log: m => logs.push(m) }); const r4 = await c2.enhance(a2);
    rec('제어: 검증 실패 문장은 버리고 이유를 log로만 남긴다', r4.used === false && logs.length === 1 && /검증 실패/.test(logs[0])); }

  console.log('\n통과', pass, '/', total, bad.length ? '\n실패 목록: ' + bad.join(' | ') : '');
  process.exitCode = pass === total ? 0 : 1;
})();

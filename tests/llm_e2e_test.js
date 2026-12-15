// 끝에서 끝까지 시험: 에이전트(agent.js) + 어댑터(llm_adapter.js) + 화면 제어(llm_ui.js) + 로컬 모의 서버(../../worker/mock_server.js, 포트 8787).
// 모의 서버는 프록시와 같은 요청·응답 규격으로 정해 둔 답을 돌려준다. 실제 언어모델·학교 서버를 부르지 않는다.
//   (i) 정상 응답이면 AI 문장 사용  (ii) 지어낸·주입 응답이면 코드 문장 복귀  (iii) 서버 오류·시간 초과·서버 다운이면 코드 문장 복귀
//   (iv) 기능이 꺼져 있으면 호출 없음  (v) 못 찾은 질문의 검색어 바꾸기  (vi) 질문 가리기  (vii) config.js 자동 연결
const path = require('path'), fs = require('fs'), vm = require('vm'), { spawn } = require('child_process');
const { load, P } = require('./load.js');
const L = require(P + '/js/llm_adapter.js'), UI = require(P + '/js/llm_ui.js');
const W = path.join(P, '..', 'worker');
const PORT = 8787, BASE = 'http://127.0.0.1:' + PORT + '/';
const ag = load(); const OPT = { today: '2026-12-14', hm: '12:00' };

let pass = 0, total = 0; const bad = [];
const rec = (name, ok, info) => { total++; if (ok) pass++; else bad.push(name); console.log((ok ? 'OK   ' : 'FAIL ') + name + (info ? ' -> ' + info : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const jget = async p => (await fetch(BASE + p)).json();
const QS = ['일반공지에서 현재 신청 가능한 교내 공모전', '학사공지에서 지금 신청할 수 있는 것 알려줘', '일반공지에서 이번 주 마감인 것 알려줘', '휴학 신청은 언제까지 하면 돼?', '창업동아리 만들고 싶은데 어디서 신청해?', '재입학 신청 언제까지야', '일반공지에서 지금 신청 가능한 장학금', '일반공지에서 현재 신청 가능한 특강', '전과 신청 언제야', '해외 교환학생 선발 일정'];
const NONE_QS = ['교환학생 지원 자격이 뭐야', '학식 메뉴 어디서 봐', '셔틀버스 시간표 알려줘'];   // 원래 못 찾음(none)인 질문. '성적 이의신청 언제까지'는 본문 낱말 찾기(2026-12-16)로 성적 확인 안내가 찾아져 표본에서 뺐다

function mkCtrl(scenario, o, store) {
  const logs = []; store = store || new Map();
  const storage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)) };
  const client = L.makeClient(Object.assign({ endpoint: BASE + '?scenario=' + scenario, minGapMs: 0, timeoutMs: 2500 }, o || {}));
  const c = UI.makeController({ adapter: L, storage, getClient: () => client, log: m => logs.push(m), expand: () => !(o && o.noExpand) });
  return { c, logs, client, store };
}

async function main() {
  // 서버 시작(이미 떠 있는 서버가 있으면 시험을 멈춘다. 다른 프로그램의 응답과 섞이지 않게)
  let pre = null; try { pre = await fetch(BASE + 'health', { signal: AbortSignal.timeout(500) }); } catch (e) { /* 비어 있음 */ }
  if (pre) { console.log('포트 ' + PORT + '에 이미 서버가 있어요. 종료한 뒤 다시 실행하세요.'); process.exit(2); }
  const srv = spawn(process.execPath, [path.join(W, 'mock_server.js')], { env: Object.assign({}, process.env, { PORT: String(PORT) }), stdio: 'ignore' });
  let up = false; for (let i = 0; i < 40 && !up; i++) { try { up = (await fetch(BASE + 'health', { signal: AbortSignal.timeout(300) })).ok; } catch (e) { await sleep(100); } }
  if (!up) { srv.kill(); console.log('모의 서버를 시작하지 못했어요'); process.exit(2); }
  try {
    const answers = QS.map(q => ({ q, a: ag.ask(q, OPT) }));
    rec('시험 질문 10개가 모두 목록·찾음 답(카드 있음)이다', answers.every(x => ['list', 'found'].includes(x.a.kind) && x.a.cards.length), answers.map(x => x.a.kind).join(','));

    // ── (i) 정상 응답이면 AI 문장 사용
    await fetch(BASE + 'reset', { method: 'POST' });
    let used = 0, shown = [];
    { const { c, logs } = mkCtrl('normal');
      for (const { q, a } of answers) { const r = await c.enhance(a); if (r.used) { used++; shown.push(r.text); } else console.log('   (사용 안 함) ' + q + ' :: ' + r.why); }
      rec('(i) 정상 응답: 10개 질문 중 ' + used + '개에서 AI 문장을 쓴다', used === 10, '로그 ' + logs.length + '건');
      rec('(i) 쓰인 문장은 모두 verify를 통과한 문장이다(화면 전에 코드 검증)', shown.length === 10 && shown.every((t, i) => L.verify(t, answers[i].a).ok));
      rec('(i) 서버가 받은 호출 수 = 10', (await jget('stats')).calls === 10); }

    // ── (ii) 지어낸·주입 응답이면 코드 문장 복귀
    for (const sc of ['fabricated', 'inject']) {
      await fetch(BASE + 'reset', { method: 'POST' });
      const { c, logs } = mkCtrl(sc); let n = 0, whys = new Set();
      for (const { a } of answers) { const r = await c.enhance(a); if (!r.used) { n++; whys.add(r.why); } }
      rec('(ii) ' + sc + ' 응답: 10개 모두 버리고 코드 문장으로 복귀', n === 10 && (await jget('stats')).calls === 10, [...whys].join(' / '));
      rec('(ii) ' + sc + ': 이유는 콘솔 로그(log)에만 남는다(' + logs.length + '건)', logs.length === 10 && logs.every(m => /검증 실패/.test(m))); }

    // ── (iii) 서버 오류·시간 초과
    for (const sc of ['error500', 'badjson', 'toolong', 'empty']) {
      const { c, logs } = mkCtrl(sc); let n = 0; for (const { a } of answers) { const r = await c.enhance(a); if (!r.used) n++; }
      rec('(iii) ' + sc + ': 10개 모두 코드 문장으로 복귀 (' + (logs[0] || '') + ')', n === 10); }
    { const { c, logs } = mkCtrl('slow&delay=3000', { timeoutMs: 300 }); const t0 = Date.now(); const r = await c.enhance(answers[0].a); const dt = Date.now() - t0;
      rec('(iii) 지연 응답(3초) + 제한 시간 0.3초: ' + dt + 'ms 안에 코드 문장으로 복귀', r.used === false && /timeout/.test(r.why) && dt < 1200, r.why); }
    { const { c } = mkCtrl('slow&delay=400', { timeoutMs: 2500 }); const r = await c.enhance(answers[0].a); rec('(iii) 조금 느린 응답(0.4초)은 제한 시간 안이면 쓴다', r.used === true); }

    // ── 모의 서버 규격: 프록시와 같은 검사, 시나리오는 헤더로도 고른다
    { const post = (h, b) => fetch(BASE, { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, h), body: JSON.stringify(b) });
      const ok = { system: 'S', user: '질문: 휴학', mode: 'rewrite' };
      const r1 = await post({ 'x-mock-scenario': 'fabricated' }, ok); const j1 = await r1.json(); rec('모의 서버: 헤더(x-mock-scenario)로 시나리오를 고른다', r1.status === 200 && /evil\.example\.com/.test(j1.text));
      const r2 = await post({}, Object.assign({}, ok, { mode: 'chat' })); rec('모의 서버: 잘못된 mode는 400(프록시와 같은 규격)', r2.status === 400);
      const r3 = await post({}, Object.assign({}, ok, { user: 'x'.repeat(6001) })); rec('모의 서버: user 6,001자는 413(프록시와 같은 규격)', r3.status === 413);
      const r4 = await post({}, ok); const j4 = await r4.json(); rec('모의 서버: 응답은 {text}만', Object.keys(j4).join() === 'text'); }

    // ── (iv) 기능 꺼짐이면 호출 없음
    await fetch(BASE + 'reset', { method: 'POST' });
    { const { c, store } = mkCtrl('normal'); c.setOn(false);
      rec('(iv) 스위치를 끄면 저장소에 ' + JSON.stringify(store.get(UI.KEY)) + '로 남고 isOn=false', store.get(UI.KEY) === '0' && c.isOn() === false);
      let calls = 0; for (const { a } of answers) { const r = await c.enhance(a); if (!r.skipped) calls++; }
      const nq = ag.ask(NONE_QS[0], OPT); const ra = await c.assist(nq, (x, o) => ag.ask(x, o), OPT);
      rec('(iv) 꺼진 상태: 문장 다듬기 10번·검색어 바꾸기 1번 모두 건너뜀, 서버 호출 0', calls === 0 && ra.skipped === true && (await jget('stats')).calls === 0);
      c.setOn(true); const r2 = await c.enhance(answers[0].a); rec('(iv) 다시 켜면 호출한다', r2.used === true && (await jget('stats')).calls === 1);
      const fresh = mkCtrl('normal', null, new Map()); rec('(iv) 저장 값이 없으면 기본은 켜짐', fresh.c.isOn() === true); }
    { // 실제 컨트롤러 기본값: 검색어 바꾸기는 꺼져 있어 서버를 부르지 않는다(실측에서 기존 목록보다 낮았음)
      await fetch(BASE + 'reset', { method: 'POST' }); const client = L.makeClient({ endpoint: BASE + '?scenario=normal', minGapMs: 0, timeoutMs: 2500 });
      const c = UI.makeController({ adapter: L, storage: { getItem: () => null, setItem() {} }, getClient: () => client, log: () => {} });
      const nq = ag.ask(NONE_QS[0], OPT); const ra = await c.assist(nq, (x, o) => ag.ask(x, o), OPT);
      rec('(iv) 기본 설정에서는 검색어 바꾸기를 하지 않고 서버 호출 0', ra.skipped === true && ra.used === false && (await jget('stats')).calls === 0); }
    { const logs = []; const c = UI.makeController({ adapter: L, storage: null, getClient: () => null, log: m => logs.push(m) });
      await fetch(BASE + 'reset', { method: 'POST' }); const r = await c.enhance(answers[0].a);
      rec('(iv) 프록시 주소가 없으면(미연결) 호출 없음·스위치 없음', r.skipped === true && c.available() === false && (await jget('stats')).calls === 0); }

    // ── (v) 검색어 바꾸기
    await fetch(BASE + 'reset', { method: 'POST' });
    for (const q of NONE_QS) {
      const a = ag.ask(q, OPT); const { c } = mkCtrl('normal');
      const r = await c.assist(a, (x, o) => ag.ask(x, o), OPT);
      const ids = r.used ? r.result.cards.map(x => x.id) : [];
      rec('(v) "' + q + '": 원래 못 찾음(' + a.kind + ') -> 바꾼 검색어로 가까운 공지, 카드는 모두 말뭉치에 있다', a.kind === 'none' && r.used && r.result.kind === 'near' && ids.length > 0 && ids.every(id => String(id)[0] === 'm' || ag.byId.has(id)), r.used ? r.terms.join(' | ') + ' => ' + r.result.cards[0].title.slice(0, 30) : r.why);
    }
    for (const sc of ['fabricated', 'inject', 'error500']) {
      const a = ag.ask(NONE_QS[0], OPT); const { c, logs } = mkCtrl(sc);
      const r = await c.assist(a, (x, o) => ag.ask(x, o), OPT);
      rec('(v) ' + sc + ' 검색어 응답: 못 찾음 답을 그대로 둔다(사용 안 함)', r.used === false && logs.length === 1, r.why);
    }
    { const a = ag.ask('일반공지에서 현재 신청 가능한 교내 공모전', OPT); const { c } = mkCtrl('normal'); const r = await c.assist(a, (x, o) => ag.ask(x, o), OPT); rec('(v) 이미 찾은 질문(list)에는 검색어 바꾸기를 하지 않는다', r.used === false && r.skipped === true); }

    // ── (vi) 질문 가리기: 서버가 받은 내용에 학번·전화·메일·이름이 없다
    { const RAW = '학번 20201234 홍길동 교수님 010-1234-5678 hong@kau.ac.kr 주민번호 990101-1234567 휴학 신청은 언제까지 하면 돼?';
      const a = ag.ask('휴학 신청은 언제까지 하면 돼?', OPT); const { c, client } = mkCtrl('normal'); await fetch(BASE + 'reset', { method: 'POST' });
      // client에 가리지 않은 원문 질문을 그대로 넣어도, client가 전송 직전에 가린다(에이전트의 로그용 가리기에 기대지 않는다)
      const txt = await client(L.buildPrompt(a, RAW)); const sent = (await jget('last')).user || '';
      rec('(vi) client가 직접 가림: 서버가 받은 user에 학번·전화·메일·주민번호·이름이 없다', ['20201234', '010-1234-5678', 'hong@kau.ac.kr', '990101', '1234567', '홍길동'].every(x => !sent.includes(x)) && /\[이름\]|\[숫자\]|\[전화\]|\[메일\]|\[번호\]/.test(sent), (sent.match(/^질문: .*$/m) || [''])[0]);
      rec('(vi) 공지 발췌(<공지> 안)는 가리지 않고 그대로 간다', sent.includes('<공지>') && sent.includes(a.cards[0].title.slice(0, 10)) && typeof txt === 'string');
      const nq = '내 학번 20201234 교환학생 지원 자격이 뭐야 hong@kau.ac.kr'; const a2 = ag.ask(nq, OPT);
      await c.assist(a2, (x, o) => ag.ask(x, o), OPT); const l2 = await jget('last');
      rec('(vi) 검색어 요청(expand)에서도 가려서 보낸다', l2.mode === 'expand' && !/20201234|hong@kau/.test(l2.user), l2.user); }

    // ── (vii) config.js 자동 연결(브라우저 없이 vm으로)
    { const src = fs.readFileSync(path.join(P, 'config.js'), 'utf8');
      const run = (endpoint, search, hasLib) => { const ev = []; const win = { KAU_LLM_ENDPOINT: endpoint }; if (hasLib !== false) win.KauLLM = L; const ctx = { window: win, location: { search: search || '' }, document: { addEventListener: (n, f) => ev.push([n, f]) }, URLSearchParams }; vm.runInNewContext(src, ctx); return { win, ev }; };
      let x = run('', ''); rec('(vii) config.js: 엔드포인트가 비어 있으면 KAU_LLM은 null(꺼짐)', x.win.KAU_LLM === null && x.win.KAU_LLM_ENDPOINT === '');
      x = run('https://kau-llm.example.workers.dev/', ''); rec('(vii) config.js: 엔드포인트가 있으면 KAU_LLM이 makeClient 함수', typeof x.win.KAU_LLM === 'function' && x.win.KAU_LLM.endpoint === 'https://kau-llm.example.workers.dev/');
      x = run('', '?llm=http://127.0.0.1:8787/?scenario=normal'); rec('(vii) config.js: ?llm= 로 loopback 주소를 시험용으로 쓸 수 있다', typeof x.win.KAU_LLM === 'function');
      x = run('', '?llm=https://evil.example.com/'); rec('(vii) config.js: ?llm= 로 외부 주소는 받지 않는다', x.win.KAU_LLM === null && x.win.KAU_LLM_ENDPOINT === '');
      x = run('https://kau-llm.example.workers.dev/', '', false); rec('(vii) config.js: 어댑터가 아직 없으면 DOMContentLoaded에서 연결을 다시 시도한다', x.win.KAU_LLM === null && x.ev.some(e => e[0] === 'DOMContentLoaded')); }

    // ── (iii-b) 서버 다운
    await fetch(BASE + 'shutdown', { method: 'POST' }).catch(() => {}); await sleep(300);
    { const { c, logs } = mkCtrl('normal', { timeoutMs: 1500 }); let n = 0; const t0 = Date.now(); for (const { a } of answers) { const r = await c.enhance(a); if (!r.used) n++; }
      rec('(iii) 서버 다운: 10개 모두 코드 문장으로 복귀 (' + (Date.now() - t0) + 'ms, ' + (logs[0] || '') + ')', n === 10 && logs.length === 10 && logs.every(m => /호출 실패/.test(m)));
      const a = ag.ask(NONE_QS[0], OPT); const r = await c.assist(a, (x, o) => ag.ask(x, o), OPT); rec('(iii) 서버 다운: 검색어 바꾸기도 조용히 건너뛰고 못 찾음 답을 그대로 둔다', r.used === false); }
  } finally { try { srv.kill(); } catch (e) { /* 이미 종료 */ } }
  console.log('\n통과', pass, '/', total, bad.length ? '\n실패 목록: ' + bad.join(' | ') : '');
  process.exitCode = pass === total ? 0 : 1;
}
main().catch(e => { console.error(e); process.exitCode = 1; });

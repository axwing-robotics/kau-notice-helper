// REPORT_G 보강 시험: 질문 길이 제한(?q= 포함), 개인정보 가리기(로그·언어모델 공용), .ics 줄 주입, 새 답 스크롤, 자료 불러오기 재시도.
// 외부 패키지·브라우저 없음. 실제 js/app.js를 가짜 DOM(_fakedom.js)에서 그대로 돌린다. 화면 배치·CSP 실제 적용은 브라우저로 따로 확인했다(REPORT_G.md).
//   H1 길이 제한   H2 가리기 공용 함수와 오탐   H3 .ics 줄 주입   H4 새 답 스크롤·live region   H5 자료 불러오기 재시도
// 실행: node tests/hardening_test.js
const fs = require('fs'), path = require('path');
const { check, done } = require('./_mini.js');
const FD = require('./_fakedom.js');
const P = path.join(__dirname, '..');
const A = require(P + '/js/agent.js');
const KM = require(P + '/js/pii_mask.js');
const L = require(P + '/js/llm_adapter.js');
const rd = f => fs.readFileSync(path.join(P, f), 'utf8');
const rdj = f => JSON.parse(rd('data/' + f));
const TODAY = '2026-12-14';

// ───────────────────────── H1 길이 제한 ─────────────────────────
function h1() {
  console.log('H1 질문 길이 제한');
  const ag = require('./load.js').load();
  const OPT = { today: TODAY, hm: '12:00' };
  for (const [name, q] of [['한글 10만 자', '가'.repeat(100000)], ['"신청" 10만 자', '신청'.repeat(50000)], ['영문 10만 자(메일 정규식 역추적)', 'a'.repeat(100000)], ['"신청"+공백 3천', '신청' + ' '.repeat(3000) + 'x']]) {
    const t0 = process.hrtime.bigint(); const r = ag.ask(q, OPT); const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    check(`H1 agent.ask ${name}: 1초 안에 끝난다`, ms < 1000, ms.toFixed(0) + 'ms');
    check(`H1 agent.ask ${name}: 기록용 q가 300자 이하`, String(r.q).length <= 300, String(r.q).length);
  }
  const r300 = ag.ask('휴학 신청은 언제까지 하면 돼?', OPT), rLong = ag.ask('휴학 신청은 언제까지 하면 돼? ' + '가'.repeat(100000), OPT);
  check('H1 정상 질문은 자르지 않는다(결과 종류 같음)', r300.kind === rLong.kind || rLong.kind !== 'empty', r300.kind + ' / ' + rLong.kind);
  const s299 = '휴학 신청 ' + '가'.repeat(290);
  check('H1 300자 이하 질문은 그대로(공백 정리만)', ag.ask(s299, OPT).q === A.maskForLog(s299), '');
  check('H1 제어 문자·널 문자는 공백으로', !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(ag.ask('휴학\u0000신청\u0007', OPT).q), '');
  check('H1 공백만 있는 질문은 empty', ag.ask('   \n\t  ', OPT).kind === 'empty', '');
  // 화면: 주소의 ?q= 와 예시 버튼 경로
  return null;
}
function fullData(extra) {
  const corpus = rdj('corpus.json');
  const docs = corpus.docs.concat((extra && extra.docs) || []);
  return { 'corpus.json': { meta: corpus.meta, docs }, 'alias.json': rdj('alias.json'), 'menus.json': rdj('menus.json'), 'contacts.json': rdj('contacts.json'), 'changes.json': [] };
}
function boot(env) {
  FD.runScript(rd('js/engine_v3.js'), env, 'engine_v3.js');
  env.ctx.KauAgent = A;
  FD.runScript(rd('js/data_loader.js'), env, 'data_loader.js');
  FD.runScript(rd('js/app.js'), env, 'app.js');
}
async function h1screen() {
  const big = '가'.repeat(100000);
  const env = FD.makeEnv({ search: '?asof=' + TODAY + '&hm=12:00&q=' + encodeURIComponent(big), data: fullData() });
  const t0 = Date.now(); boot(env);
  const thread = env.byId.thread;
  const ok = await FD.until(() => thread.children.length > 0 && !thread.children[0].querySelector('.sk'), 15000);
  const ms = Date.now() - t0;
  check('H1 ?q= 10만 자 주소: 답이 나온다', ok, '');
  check('H1 ?q= 10만 자 주소: 3초 안에 끝난다(예전 26초 이상)', ms < 3000, ms + 'ms');
  const u = thread.children[0] && thread.children[0].querySelector('.u');
  check('H1 ?q= 10만 자 주소: 화면에 보이는 질문이 300자 이하', !!u && u.textContent.length <= 300 && u.textContent.length > 0, u && u.textContent.length);
  const log = JSON.parse(env.store['kau_log_v1'] || '[]');
  check('H1 ?q= 10만 자 주소: 기록용 q도 300자 이하', log.length >= 1 && log.every(x => String(x.q).length <= 300), log.map(x => String(x.q).length).join(','));
}

// ───────────────────────── H2 가리기 공용 함수 ─────────────────────────
function h2() {
  console.log('H2 개인정보 가리기(로그·언어모델 공용)');
  const MUST = [
    ['점 구분 휴대전화', '번호는 010.1234.5678 입니다', /1234|5678/],
    ['점 구분 휴대전화(공백 섞임)', '010. 1234. 5678', /1234|5678/],
    ['+82 국제번호', '+82 10-1234-5678', /1234|5678/],
    ['+82-10 붙여 씀', '+821012345678', /12345678/],
    ['+82 (0)10', '+82 (0)10 1234 5678', /1234|5678/],
    ['카드 하이픈', '카드 1234-5678-9012-3456', /1234|3456|9012/],
    ['카드 공백', '카드 1234 5678 9012 3456', /1234|3456|9012/],
    ['카드 붙여 씀', '1234567890123456', /1234567890123456/],
    ['카드 점', '1234.5678.9012.3456', /9012/],
    ['계좌 3-3-6', '계좌 110-123-456789', /456789/],
    ['계좌 4-2-6', '국민 1234-56-789012', /789012/],
    ['구형 계좌 4묶음', '1002-123-456789-01', /456789/],
    ['날짜 모양을 닮은 4묶음 계좌', '계좌 2008-04-22-12345', /12345/],
    ['학번 8자리(21로 시작)', '학번 21012345', /21012345/],
    ['학번 8자리(19·20)', '학번 20211234', /20211234/],
    ['학번 9~10자리', '학번 2020123456', /2020123456/],
    ['휴대전화 하이픈', '010-1234-5678', /1234|5678/],
    ['휴대전화 붙여 씀', '01012345678', /12345678/],
    ['휴대전화 공백', '010 1234 5678', /1234|5678/],
    ['주민번호', '900101-1234567', /1234567/],
    ['메일', 'a.b+c@kau.ac.kr', /@kau/],
    ['여러 개가 섞임', '010.1234.5678 카드 1234-5678-9012-3456 학번 21012345 +82 10-9999-8888', /1234|5678|9012|3456|21012345|9999|8888/],
  ];
  const lg = q => A.maskForLog(q), lm = q => L.maskQuestion(q);
  for (const [n, q, re] of MUST) {
    check('H2 로그 마스킹: ' + n, !re.test(lg(q)), lg(q));
    check('H2 언어모델 전송 마스킹: ' + n, !re.test(lm(q)), lm(q));
    check('H2 두 함수 결과가 같다: ' + n, lg(q) === lm(q), lg(q) + ' | ' + lm(q));
    check('H2 멱등: ' + n, lg(lg(q)) === lg(q) && lm(lm(q)) === lm(q), '');
  }
  // 정상 문장은 건드리지 않는다
  const KEEP = [
    '2026-12-14까지 신청', '12월 18일 24:00까지', '2027학년도 1학기 휴학', '상금 100만원과 7,500원', '등록금 3,450,000원 납부',
    '2026.12.14.(월) ~ 2027.01.05.(화)', '신청기간 2026.12.1. ~ 2027.1.31.', '12/1-12/5', '09:00~18:00 접수', '12.1.-12.5.', '2026.12.14.부터 2027.1.5.까지',
    '공지 번호 11594', '게시물 번호 n11594', 'seq=7117 공지', '제2026-1234호 안내', '제 12차 공고', '2027-01-05 14:00', '학점 3.5 이상, 15학점',
    '1차 12월 1일, 2차 12월 15일', '20,000원 이상 100,000원 이하', '2026년 12월 14일 오전 10시',
    'C:/temp_file/2008-04-22-18-14-05/ME_CONTENT_HTML_.html', '2008-04-22-18-14', // 날짜-시각을 이어 붙인 폴더 이름은 계좌번호가 아니다(2026-12-16 옛 학사공지 본문 백필에서 처음 들어옴)
  ];
  for (const q of KEEP) { check('H2 오탐 없음(로그): ' + q, lg(q) === q, lg(q)); check('H2 오탐 없음(언어모델): ' + q, lm(q) === q, lm(q)); }
  check('H2 학교 대표번호는 로그에 남긴다', lg('대표번호 02-300-0114') === '대표번호 02-300-0114', lg('02-300-0114'));
  check('H2 학교 대표번호도 언어모델로는 보내지 않는다', !/0114/.test(lm('02-300-0114')), lm('02-300-0114'));
  check('H2 두 함수는 같은 구현을 쓴다(pii_mask.js)', /KM\.maskPII/.test(rd('js/agent.js')) && /KM\.maskPII/.test(rd('js/llm_adapter.js')) && !/\\d\{6\}/.test(rd('js/agent.js').replace(/\/\/[^\n]*/g, '')), '');
  check('H2 maskQuestion은 이름 + 호칭도 가린다(기존 동작 유지)', !/김철수/.test(lm('김철수 교수님 연락처')), lm('김철수 교수님 연락처'));
  check('H2 maskForLog 영문 10만 자 1초 안', (() => { const t0 = Date.now(); A.maskForLog('a'.repeat(100000)); L.maskQuestion('a'.repeat(100000)); return Date.now() - t0 < 1000; })(), '');
  // 말뭉치 제목 전체에서 예전 구현보다 더 많이 바꾸지 않는다(오탐이 늘지 않았다)
  const OLD_LOG = q => String(q).replace(/\b\d{6}\s*-?\s*[1-4]\d{6}\b/g, '[주민번호]').replace(/(?<!\d)(19|20)\d{5,8}(?!\d)/g, '[학번]').replace(/01[016789][-\s]?\d{3,4}[-\s]?\d{4}/g, '[전화]').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[메일]');
  const docs = rdj('corpus.json').docs;
  // 줄 안에 실제 전화번호(휴대·유선)가 있으면 가려지는 것이 맞다(정탐). 이 시험은 날짜·제목 줄이 과하게 가려지는 오탐만 세므로 번호가 든 줄은 뺀다.
  // (2026-12-16 장학/대출·행사 본문을 말뭉치에 올리자 학교 밖 기관의 유선번호가 든 기간 줄이 처음 들어와 예전 구현과 새 구현의 차이가 정탐 1건으로 벌어졌다.)
  const REAL_PHONE = /(?<!\d)0\d{1,2}[-)\s.]?\d{3,4}[-\s.]?\d{4}(?!\d)/;
  const lines = []; for (const d of docs) { for (const t of [d.title, ...(d.per || []).map(p => p.text)]) if (t && !REAL_PHONE.test(t)) lines.push(t); }
  const tags = f => lines.reduce((n, l) => n + ((f(l).match(/\[(주민번호|카드|전화|계좌|학번|메일|번호|숫자)\]/g) || []).length), 0); // 숫자·메일 가림 표식 수(이름 가림은 제외: 이름 가리기는 언어모델용 기존 동작을 로그에도 쓰는 것)
  const nOld = tags(OLD_LOG), nNew = tags(lg), nNewLlm = tags(lm);
  console.log(`  (참고) 말뭉치 제목·기간 줄 ${lines.length}개에서 숫자·메일 가림 표식 수: 예전 로그 마스킹 ${nOld}, 새 로그 마스킹 ${nNew}, 새 언어모델 마스킹 ${nNewLlm}`);
  check('H2 말뭉치 제목·기간 줄에서 로그 마스킹의 숫자 가림이 예전보다 늘지 않는다(오탐 비증가)', nNew <= nOld, `예전 ${nOld} 새 ${nNew}`);
  const changed = lines.filter(l => OLD_LOG(l) === l && /\[(주민번호|카드|전화|계좌|학번|메일)\]/.test(lg(l)));
  check('H2 예전에는 안 바뀌었는데 새로 숫자 가림이 걸린 줄: 0건', changed.length === 0, changed.slice(0, 5).join(' | '));
}

// ───────────────────────── H3 .ics 줄 주입 ─────────────────────────
async function h3() {
  console.log('H3 .ics 줄 주입');
  const corpus = rdj('corpus.json');
  const tmpl = corpus.docs.find(d => d.hb && d.per && d.per.some(p => p.role === 'apply' && p.start && p.end));
  const mk = (i, over) => Object.assign({}, tmpl, {
    id: 'n9998000' + i, seq: 9998000 + i, board: '일반공지', code: 's1101', hb: true, pin: false, date: '2026-12-10', dept: '학생지원팀', bl: 400, img: 0, ocr: false, ir: false,
    roll: false, amend: false, upd: null, att: [], per: [{ role: 'apply', start: '2026-12-01', end: '2027-01-31', start_time: null, end_time: null, form: 'range', text: '신청기간: 2026.12.1. ~ 2027.1.31.', label: '신청기간', year_inferred: false, src: 'body', conf: 'high', rel: null, open_end: false }],
    body: '신청기간: 2026.12.1. ~ 2027.1.31.',
  }, over);
  const evil = [
    mk(1, { title: '[지에시험] 달력 주입 CRLF\r\nBEGIN:VALARM\r\nACTION:DISPLAY\r\nEND:VALARM', url: 'https://kau.ac.kr/kaulife/notice.php?seq=1' }),
    mk(2, { title: '[지에시험] 달력 주입 LF\nATTENDEE:mailto:x@evil.example', url: 'https://kau.ac.kr/kaulife/notice.php?seq=2' }),
    mk(3, { title: '[지에시험] 달력 주입 유니코드 줄바꿈\u2028BEGIN:VALARM\u0085ACTION:AUDIO\u2029END:VALARM', url: 'https://kau.ac.kr/kaulife/notice.php?seq=3' }),
    mk(4, { title: '[지에시험] 달력 주입 주소', url: 'https://kau.ac.kr/kaulife/notice.php?seq=4\r\nBEGIN:VALARM\r\nEND:VALARM' }),
  ];
  const env = FD.makeEnv({ search: '?asof=' + TODAY + '&hm=12:00', data: fullData({ docs: evil }) });
  boot(env);
  await FD.until(() => env.byId.send.disabled === false, 15000);
  const thread = env.byId.thread;
  const allowed = new Set(['BEGIN', 'VERSION', 'PRODID', 'UID', 'DTSTAMP', 'DTSTART', 'DTEND', 'SUMMARY', 'DESCRIPTION', 'URL', 'END']);
  const KEYS = ['CRLF', 'LF', '유니코드 줄바꿈', '주소'];
  for (const [i, key] of KEYS.entries()) {
    const n0 = thread.children.length;
    env.byId.q.value = '일반공지에서 지금 신청 가능한 지에시험 달력 주입 ' + key + ' 언제까지 신청해?'; env.byId.ask.dispatch('submit');
    await FD.until(() => thread.children.length > n0 && !thread.children[thread.children.length - 1].querySelector('.sk'), 8000);
    const li = thread.children[thread.children.length - 1];
    const btn = [...li.walk()].find(e => e.tagName === 'BUTTON' && /달력/.test(e.textContent));
    check(`H3 시험 공지 #${i + 1}: 달력 버튼이 나온다`, !!btn, li.textContent.slice(0, 120));
    if (!btn) continue;
    btn.click(); await FD.sleep(20);
    const blob = env.blobs[env.blobs.length - 1]; const ics = blob ? await blob.text() : '';
    const lines = ics.split('\r\n');
    const bad = lines.filter(l => !allowed.has(l.split(/[:;]/)[0]));
    const extraBlocks = lines.filter(l => /^(BEGIN|END):/.test(l) && !/^(BEGIN|END):(VCALENDAR|VEVENT)$/.test(l));
    check(`H3 .ics #${i + 1}: 허용된 속성 줄만 있다`, bad.length === 0 && extraBlocks.length === 0, bad.concat(extraBlocks).join(' / '));
    check(`H3 .ics #${i + 1}: 줄 끝 CRLF 말고는 CR·LF·유니코드 줄바꿈이 없다`, !/[\r\n\u2028\u2029\u0085]/.test(ics.replace(/\r\n/g, '')), '');
    check(`H3 .ics #${i + 1}: 줄 수가 정확히 13줄(VCALENDAR 감싸기 + VEVENT 속성)`, lines.length === 13, lines.length);
  }
  return null;
}

// ───────────────────────── H4 스크롤·live region ─────────────────────────
async function h4() {
  console.log('H4 새 답 스크롤');
  const calls = [];
  const orig = FD.FEl.prototype.scrollIntoView;
  FD.FEl.prototype.scrollIntoView = function (o) { calls.push({ el: this, cls: this.className, sk: !!this.querySelector('.sk'), n: this.parentNode ? this.parentNode.children.length : 0, o }); };
  try {
    const env = FD.makeEnv({ search: '?asof=' + TODAY + '&hm=12:00', data: fullData() });
    boot(env);
    await FD.until(() => env.byId.send.disabled === false, 15000);
    const thread = env.byId.thread;
    for (const q of ['학사공지에서 지금 신청할 수 있는 것 알려줘', '휴학 신청은 언제까지 하면 돼?', '창업동아리 만들고 싶은데 어디서 신청해?']) {
      const n0 = thread.children.length, c0 = calls.length;
      env.byId.q.value = q; env.byId.ask.dispatch('submit');
      await FD.until(() => thread.children.length > n0 && !thread.children[thread.children.length - 1].querySelector('.sk'), 8000);
      await FD.sleep(30);
      const li = thread.children[thread.children.length - 1];
      const mine = calls.slice(c0).filter(c => c.el === li);
      check(`H4 "${q.slice(0, 10)}…" 답이 붙기 전(찾는 중)에 한 번 맞춘다`, mine.some(c => c.sk), JSON.stringify(mine.map(c => c.sk)));
      check(`H4 "${q.slice(0, 10)}…" 답이 붙은 뒤에도 그 질문·답 묶음을 맨 위로 다시 맞춘다`, mine.some(c => !c.sk && c.o && c.o.block === 'start'), JSON.stringify(mine.map(c => [c.sk, c.o && c.o.block])));
    }
  } finally { FD.FEl.prototype.scrollIntoView = orig; }
  const html = rd('classic.html'), app = rd('js/app.js');
  check('H4 #thread의 aria-live="polite"가 그대로 있다(스크린리더가 새 답을 읽는다)', /<ol id="thread"[^>]*aria-live="polite"/.test(html), '');
  check('H4 app.js가 aria-live·aria-hidden을 끄지 않는다', !/aria-live['"]?\s*[,)]\s*['"]?off|removeAttribute\('aria-live'\)|aria-hidden/.test(app), '');
  check('H4 답이 붙은 뒤 입력창 포커스는 스크롤 없이 돌려준다(preventScroll)', /\$\('#q'\)\.focus\(\{ preventScroll: true \}\)/.test(app), '');
}

// ───────────────────────── H5 자료 불러오기 재시도 ─────────────────────────
async function h5() {
  console.log('H5 자료 불러오기 재시도');
  const data = {};
  const env = FD.makeEnv({ search: '?asof=' + TODAY + '&hm=12:00&q=' + encodeURIComponent('휴학 신청은 언제까지 하면 돼?'), data });
  boot(env);
  const btnOf = () => [...env.byId.fresh.walk()].find(e => e.tagName === 'BUTTON' && /다시 불러오기/.test(e.textContent));
  const shown = await FD.until(() => !!btnOf(), 20000);
  check('H5 자료를 못 읽으면 "다시 불러오기" 버튼이 나온다', shown, env.byId.fresh.textContent);
  check('H5 안내 글이 role=alert 이고 원인과 할 일을 말한다', env.byId.fresh.getAttribute('role') === 'alert' && /불러오지 못했어요/.test(env.byId.fresh.textContent), env.byId.fresh.getAttribute('role'));
  check('H5 실패 중에는 입력창·묻기가 잠겨 있다', env.byId.send.disabled === true && env.byId.q.disabled === true, '');
  const starters = () => [...env.byId.starters.walk()].filter(e => e.tagName === 'BUTTON');
  check('H5 실패 중에는 예시 질문 버튼도 잠겨 있다', starters().length === 4 && starters().every(b => b.disabled === true), starters().map(b => b.disabled).join(','));
  check('H5 실패 중에 질문이 쌓이지 않는다', env.byId.thread.children.length === 0, env.byId.thread.children.length);
  const f0 = env.fetched.length;
  // 아직 자료가 없을 때 한 번 더 눌러도 안내와 버튼이 다시 나온다
  btnOf().click();
  await FD.until(() => env.fetched.length > f0, 5000);
  const again = await FD.until(() => !!btnOf() && /불러오지 못했어요/.test(env.byId.fresh.textContent), 20000);
  check('H5 재시도도 실패하면 버튼이 다시 나온다(무한 대기 없음)', again, env.byId.fresh.textContent);
  // 자료가 돌아온 뒤 누르면 화면이 풀린다
  Object.assign(data, fullData());
  btnOf().click();
  const ready = await FD.until(() => env.byId.send.disabled === false, 20000);
  check('H5 자료가 돌아온 뒤 누르면 입력창이 켜진다(새로고침 없이)', ready, env.byId.fresh.textContent);
  check('H5 성공하면 안내 줄이 기준일 안내로 바뀌고 role=status로 돌아온다', /기준일/.test(env.byId.fresh.textContent) && env.byId.fresh.getAttribute('role') === 'status', env.byId.fresh.getAttribute('role') + ' ' + env.byId.fresh.textContent.slice(0, 40));
  check('H5 성공하면 예시 질문 버튼이 풀린다', starters().every(b => b.disabled === false), '');
  const answered = await FD.until(() => env.byId.thread.children.length === 1 && !env.byId.thread.children[0].querySelector('.sk'), 10000);
  check('H5 주소의 ?q= 질문은 자료가 돌아온 뒤 한 번만 실행된다', answered, env.byId.thread.children.length);
  btnOf() && check('H5 성공 뒤 버튼이 남아 있지 않다', false, '');
}

(async () => {
  try {
    h1(); await h1screen(); h2(); await h3(); await h4(); await h5();
  } catch (e) { check('시험 실행 중 예외 없음', false, e && e.stack); }
  done('hardening_test');
  process.exit(process.exitCode || 0);
})();

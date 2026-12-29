// 불변식·퍼즈 시험. 시드를 고정한 무작위 질문 5,000개를 기준일·시각과 짝지어 에이전트에 넣고,
//   (1) 예외가 없고 시간이 오래 걸리지 않는지,
//   (2) 카드의 상태·마감 표기·D-day·요일이 서로, 그리고 공지의 신청기간과 모순되지 않는지 본다.
// 거기에 더해 말뭉치의 모든 공지 x 기준일 60개(86,400쌍)의 카드를 독립 계산식(오라클)과 대조한다.
// 오라클은 agent.js의 statusAt을 베끼지 않고 "고른 신청 구간 하나"만 받아 날짜 산수로 다시 계산한다.
//
// 실행: node tests/fuzz_test.js
//   환경변수 FUZZ_SEED(기본 20261215), FUZZ_N(질문 수, 기본 5000), FUZZ_LIMIT_MS(질문 하나 제한, 기본 1000), FUZZ_WORKERS(작업 스레드 수, 기본 4)
//   실패한 입력 재현: FUZZ_REPRO='{"q":"...","today":"2026-12-14","hm":"12:00"}' node tests/fuzz_test.js
//                    FUZZ_CARD='n11172,2026-12-14,12:00' node tests/fuzz_test.js
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const { A, load } = require('./load.js');
const { check, knownDefect, done, R } = require('./_mini.js');

const SEED = +(process.env.FUZZ_SEED || 20261215), N = +(process.env.FUZZ_N || 5000), LIMIT = +(process.env.FUZZ_LIMIT_MS || 1000);
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rnd = rng(SEED);
const pick = a => a[Math.floor(rnd() * a.length)];
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));

const ag = load();
const docs = ag.docs;
const hbDocs = docs.filter(d => d.hb);
const WD = '일월화수목금토';
const dnum = A.dnum;

// ── 기준일 60개 + 시각
const DATES = [];
for (let d = dnum('2026-09-01'); DATES.length < 56; d += 3) DATES.push(A.fromNum(d));
DATES.push('2026-12-31', '2027-01-01', '2027-02-28', '2028-02-29'); // 연말·연초·말일·윤일
DATES.splice(30, 0); // 목록은 그대로(60개)
if (!DATES.includes('2026-12-14')) DATES[10] = '2026-12-14';
const HMS = ['00:00', '09:30', '12:00', '16:01', '23:59'];

// ── 질문 생성기
const TEMPLATES = [
  '{x} 신청 언제까지야', '지금 신청 가능한 {x}', '{x} 마감 임박한 것', '곧 신청 시작하는 {x}', '{x} 어떻게 신청해', '일반공지에서 이번 주 마감인 {x}',
  '학사공지에서 {x} 알려줘', '이미 마감된 {x}', '{x}', '{x} 자격이 뭐야', '{x} 문의처 전화번호', '{x} 장소 어디야', '현재 신청할 수 있는 {x} 있어?', '오늘 마감인 {x}',
  '내일까지 {x}', '{x} 혜택 얼마야', '{x} 예정된 거 있어?', '일반공지 {x}', '{x} 지원금', '아직 {x} 접수해?',
];
const ABBR = [['수강신청', '수신'], ['장학금', '장학'], ['학사공지', '학공'], ['졸업인증', '졸인'], ['계절학기', '계학'], ['휴학 신청', '휴학신청'], ['복학', '복학'], ['공모전', '공모'], ['신청', 'ㅅㅊ'], ['모집', '모집공고'], ['마감', '마감일'], ['교환학생', '교환'], ['기숙사', '생활관']];
const SLANG = ['ㅋㅋ', '?', '!!', '...', '~', ' 좀', ' 알려줘', ' ㅇㅇ', ' pls'];
const TOP = docs.map(d => d.title).filter(t => t.length >= 6);
function frag() {
  const t = pick(TOP).replace(/[\[\]「」『』()<>]/g, ' ').replace(/\s+/g, ' ').trim();
  const w = t.split(' ');
  const i = ri(0, w.length - 1), n = ri(1, 3);
  let s = w.slice(i, i + n).join(' ');
  if (rnd() < 0.5) s = s.replace(/20\d\d(학년도|년)?|\d+/g, '').trim();
  return s || w[0];
}
function typo(s) {
  const c = [...s];
  const k = ri(0, 2);
  for (let j = 0; j < k && c.length > 2; j++) {
    const i = ri(0, c.length - 1), m = rnd();
    if (m < 0.25) c.splice(i, 1);
    else if (m < 0.5) c.splice(i, 0, c[i]);
    else if (m < 0.75 && i + 1 < c.length) { const t = c[i]; c[i] = c[i + 1]; c[i + 1] = t; }
    else c.splice(i, 0, String.fromCharCode(0xAC00 + ri(0, 11171)));
  }
  return c.join('');
}
function abbr(s) { for (const [a, b] of ABBR) if (s.includes(a) && rnd() < 0.7) s = s.replace(a, b); return s; }
function makeQuestion() {
  let x = frag();
  const r = rnd();
  if (r < 0.35) x = typo(x); else if (r < 0.55) x = abbr(x); else if (r < 0.62) x = x.replace(/\s+/g, ''); else if (r < 0.68) x = x.toUpperCase();
  let q = pick(TEMPLATES).replace('{x}', x);
  if (rnd() < 0.25) q = abbr(q);
  if (rnd() < 0.2) q += pick(SLANG);
  if (rnd() < 0.05) q = q + ' ' + frag();
  return q.slice(0, 300); // 화면 입력창 길이와 같게
}

// ── 오라클: 고른 신청 구간 하나를 기준일과 비교
// 여는 날이라도 공지에 적힌 여는 시각 전이면 아직 신청 예정이다
const beforeOpen = (p, today, hm) => !!p.start && p.start === today && !!p.start_time && !!hm && hm < p.start_time;
function oracle(p, today, hm) {
  const T = dnum(today);
  if (beforeOpen(p, today, hm)) return { st: 'upcoming', days: 0 };
  const s = p.start ? dnum(p.start) : null, e = p.end ? dnum(p.end) : null;
  if (e == null) return s != null && T >= s ? { st: 'noend', days: T - s } : { st: 'upcoming', days: s - T };
  let closed = T > e;
  if (!closed && T === e && p.end_time && hm && hm > p.end_time) closed = true;
  if (s != null && T < s) return { st: 'upcoming', days: s - T };
  if (closed) return { st: 'closed', days: T - e };
  return { st: 'open', days: e - T };
}
const R_CLOSED_T = /[(\[【]\s*(?:모집|신청|접수|참가)?\s*(?:조기\s*)?마감\s*[)\]】]|(?:모집|신청|접수)\s*마감\s*(?:되었|됐|완료)/;
const wdOf = iso => WD[new Date(dnum(iso) * 864e5).getUTCDay()];
function dayText(iso, asOf) { const y = iso.slice(0, 4); const md = `${+iso.slice(5, 7)}월 ${+iso.slice(8, 10)}일(${wdOf(iso)})`; return y === asOf.slice(0, 4) ? md : `${y}년 ${md}`; }

let FAILS = {}, failTotal = 0, KNOWN = {};
// 알려진 데이터 결함: [위반 이름, 공지 id] -> 결함 번호. 해당 쌍의 위반은 실패로 세지 않고 알려진 결함으로 센다.
const KNOWN_DOC_DEFECTS = { '모든 신청 구간이 끝난 뒤인데 upcoming|n7117': 'DEF-23' };
function fail(code, msg, repro, docId) {
  const kd = docId && KNOWN_DOC_DEFECTS[code + '|' + docId];
  if (kd) { const k = KNOWN[kd] || (KNOWN[kd] = { n: 0, samples: [] }); k.n++; if (k.samples.length < 2) k.samples.push(msg + (repro ? ' 재현: ' + repro : '')); return; }
  failTotal++;
  const f = FAILS[code] || (FAILS[code] = { n: 0, samples: [] });
  f.n++; if (f.samples.length < 3) f.samples.push(msg + (repro ? '\n      재현: ' + repro : ''));
}

// ── 카드 하나의 불변식. doc은 원본 공지(없으면 메뉴 카드라 건너뜀)
const STATES = new Set(['open', 'upcoming', 'closed', 'rolling', 'noend', 'result', 'event', 'na', 'unknown']);
function cardInv(c, today, hm, ctx, q) {
  const repro = ctx;
  if (c.kind === 'menu') return;
  const doc = ag.byId.get(c.id);
  if (!doc) return fail('카드 id가 말뭉치에 없음', c.id, repro);
  const s = c.status || {}, L = String(s.label || '').replace(/ · 이미지에서 읽음, 확인 필요$/, ''); // 합친 코드는 이미지(OCR)에서 읽은 날짜 뒤에 이 안내를 붙인다. 상태와 맞는지는 안내를 뺀 부분으로 본다
  if (!STATES.has(s.state)) fail('알 수 없는 상태 값', String(s.state), repro);
  if (/NaN|undefined|null|D--|--|\[object/.test(L + (c.period ? c.period.text : ''))) fail('표기에 NaN·undefined 등이 섞임', L + ' | ' + (c.period && c.period.text), repro);
  if (typeof c.title !== 'string' || !c.title) fail('제목이 비었다', c.id, repro);
  if (!/^https:\/\/(www\.)?kau\.ac\.kr\//.test(c.url || '')) fail('원문 링크가 kau.ac.kr 주소가 아님', c.id + ' ' + c.url, repro);
  if (s.days != null && (!Number.isInteger(s.days) || s.days < 0)) fail('D-day가 음수이거나 정수가 아님', `${s.state} days=${s.days} ${L}`, repro);
  // 상태와 표기가 서로 맞는지
  const map = {
    open: /^(신청 중( · D-\d+)?|오늘 마감)$/, upcoming: /^신청 예정 · (?:[1-9]\d*일 뒤|오늘 \d{2}:\d{2}) 시작$/, closed: /^(마감 · \d+일 지남|오늘 마감됨|마감됨 · 공지 제목에 마감이라고 표시됨|오래된 공지.*)$/,
    rolling: /^(?:상시 접수|접수 중 · [^·]+)$/,   // 끝나는 날 대신 '모집 시 마감'처럼 조건을 적은 글은 그 조건을 이름표에 적는다
    noend: /^신청 시작됨 · 마감일 확인 필요$/, result: /^결과·변경 안내 \(신청 공지 아님\)$/, event: /^행사 안내 · /, na: /^$/, unknown: /^(신청기간 확인 필요|오래된 공지\(.*\) · 신청 여부는 원문 확인)$/,
  };
  if (map[s.state] && !map[s.state].test(L)) fail('상태와 라벨이 안 맞음', `${s.state} / "${L}"`, repro);
  const dn = L.match(/D-(\d+)/); if (dn && +dn[1] !== s.days) fail('라벨 D-day와 days가 다름', `${L} days=${s.days}`, repro);
  if (/오늘 마감$/.test(L) && s.days !== 0) fail('"오늘 마감"인데 days가 0이 아님', `${L} days=${s.days}`, repro);
  if (s.state === 'open' && /마감 ·|지남/.test(L)) fail('신청 중인데 마감 표기', L, repro);
  if (s.state === 'closed' && /(D-\d|신청 중|신청 예정)/.test(L)) fail('마감인데 D-day·신청 중 표기', L, repro);
  const jn = L.match(/(\d+)일 지남/); if (jn && +jn[1] !== s.days) fail('"N일 지남"과 days가 다름', `${L} days=${s.days}`, repro);
  const up = L.match(/(\d+)일 뒤 시작/); if (up && (+up[1] !== s.days || s.days < 1)) fail('"N일 뒤 시작"과 days가 다름', `${L} days=${s.days}`, repro);
  // 공지의 신청기간(독립 계산)과 대조
  let st = A.statusAt(doc, today, hm);
  // 질문이 가리키는 구간 이름표로 고른 카드(예: '예선 제출 마감')와, 신청을 묻지 않아 행사 날짜를 고른 카드는 그 질문으로 다시 계산한 상태와 비교한다. 날짜 산수는 아래 oracle이 고른 구간 하나로 다시 따진다
  if (q) { const sp = A.statusAt(doc, today, hm, { q }); if (sp && (sp.pref || sp.evq) && sp.state === s.state && (!c.period || !sp.period || c.period.label === sp.period.label)) st = sp; }
  if (st.state !== s.state && !(s.state === 'unknown' && st.state === 'unknown')) fail('카드 상태가 statusAt과 다름', `${s.state} vs ${st.state}`, repro);
  const p = st.period;
  if (p && ['open', 'upcoming', 'closed', 'noend'].includes(s.state) && !st.titleClosed) {
    const o = oracle(p, today, hm);
    if (o.st !== s.state) fail('고른 신청 구간을 날짜로 다시 계산하면 상태가 다름(예: 신청 중인데 마감일이 과거)', `${doc.title.slice(0, 40)} 구간 ${p.start || ''}~${p.end || ''} ${p.end_time || ''} 기준 ${today} ${hm} => 카드 ${s.state}/${L}, 계산 ${o.st}/${o.days}`, repro);
    else if (o.days !== s.days) fail('D-day·경과일이 구간 날짜 계산과 다름', `${doc.title.slice(0, 40)} 카드 ${s.days} 계산 ${o.days} (${p.start || ''}~${p.end || ''}, ${today})`, repro);
  }
  if (st.titleClosed && s.state !== 'closed') fail('제목에 마감이 적혔는데 카드가 마감이 아님', L, repro);
  if (s.state === 'open' && p && p.end && dnum(p.end) < dnum(today)) fail('신청 중인데 마감일이 과거', `${p.end} < ${today}`, repro);
  if (s.state === 'closed' && !st.titleClosed && p && p.end && dnum(p.end) > dnum(today)) fail('마감인데 마감일이 미래', `${p.end} > ${today}`, repro);
  if (s.state === 'upcoming' && p && p.start && dnum(p.start) <= dnum(today) && !beforeOpen(p, today, hm)) fail('신청 예정인데 시작일이 오늘 이전', `${p.start} <= ${today}`, repro);
  // 표시된 날짜 글자: 요일이 실제 요일이고 끝·시작 날짜가 구간과 같다
  if (c.period && p && c.period.text && s.state !== 'result') {
    // 끝나는 날의 해는 시작한 날과 다를 때만 적는다. 시작한 날이 없으면 기준일과 견준다
    for (const k of ['start', 'end']) { const want = p[k] && dayText(p[k], k === 'end' && p.start ? p.start : today); if (want && !c.period.text.includes(want)) fail('기간 글자의 날짜·요일이 구간과 다름', `${k} ${p[k]} 기대 "${want}" 실제 "${c.period.text}"`, repro); }
  }
  if (c.period && !p && s.state !== 'result') fail('상태에 구간이 없는데 기간 글자가 있음', `${s.state} ${c.period.text}`, repro);
  if (!Array.isArray(c.flags) || c.flags.some(f => typeof f !== 'string' || !f)) fail('flags 형식 이상', JSON.stringify(c.flags), repro);
}

function resultInv(r, q, today, hm, ctx) {
  if (!['empty', 'none', 'near', 'found', 'list', 'list0', 'refuse', 'contact', 'hello'].includes(r.kind)) fail('알 수 없는 결과 종류', r.kind, ctx);
  if (r.asOf !== today) fail('asOf가 기준일과 다름', `${r.asOf} vs ${today}`, ctx);
  if (typeof r.q !== 'string') fail('r.q가 문자열이 아님', typeof r.q, ctx);
  if (/\d{3}-\d{4}-\d{4}|01[016789]\d{7,8}|@[\w-]+\.\w/.test(r.q || '')) fail('기록용 질문에 전화·메일이 남음', r.q, ctx);
  const all = [].concat(r.cards || [], r.unknown || [], r.external || [], r.near || [], r.bestOther ? [r.bestOther] : []);
  for (const c of all) cardInv(c, today, hm, ctx, q);
  if (r.kind === 'list') {
    if (r.cards.length > 8 || r.cards.length === 0) fail('목록 카드 수 이상', String(r.cards.length), ctx);
    if (!(r.more >= 0) || !Number.isInteger(r.more)) fail('more가 음수/비정수', String(r.more), ctx);
    const t = r.intent && r.intent.time;
    for (const c of r.cards) {
      const st = c.status.state;
      if (t === 'open' && !(st === 'open' || st === 'rolling')) fail('"지금 신청" 질문에 상태 ' + st + ' 카드', c.title, ctx);
      if (t === 'soon' && !(st === 'open' && c.status.days != null)) fail('"마감 임박" 질문에 상태 ' + st + ' 카드', c.title, ctx);
      if (t === 'upcoming' && st !== 'upcoming') fail('"예정" 질문에 상태 ' + st + ' 카드', c.title, ctx);
      if (t === 'past' && st !== 'closed') fail('"마감된" 질문에 상태 ' + st + ' 카드', c.title, ctx);
    }
    // 정렬: 마감 임박순(신청 중 목록은 days가 오름차순, 상시는 뒤)
    if (t === 'open' && !(r.intent.topic)) {
      let prev = -1;
      for (const c of r.cards) { const d = c.status.state === 'rolling' ? 1e8 : (c.status.days == null ? 1e7 : c.status.days); if (d < prev) { fail('마감 임박 순서가 어긋남', r.cards.map(x => x.status.label).join(' > '), ctx); break; } prev = d; }
    }
  }
  if (r.kind === 'found' || r.kind === 'near') { if (!(r.cards && r.cards.length)) fail('found/near인데 카드 없음', r.kind, ctx); }
}

// ───────────── 재현 모드 ─────────────
if (process.env.FUZZ_REPRO) {
  const x = JSON.parse(process.env.FUZZ_REPRO);
  const r = ag.ask(x.q, { today: x.today, hm: x.hm });
  resultInv(r, x.q, x.today, x.hm, process.env.FUZZ_REPRO);
  console.log(JSON.stringify(r, null, 1).slice(0, 3000));
  console.log(failTotal ? JSON.stringify(FAILS, null, 1) : '불변식 위반 없음');
  process.exit(failTotal ? 1 : 0);
}
if (process.env.FUZZ_CARD) {
  const [id, today, hm] = process.env.FUZZ_CARD.split(',');
  const d = ag.byId.get(id); const c = ag.card(d, today, hm || '12:00', {});
  cardInv(c, today, hm || '12:00', process.env.FUZZ_CARD);
  console.log(JSON.stringify({ card: c, statusAt: A.statusAt(d, today, hm || '12:00') }, null, 1).slice(0, 3000));
  console.log(failTotal ? JSON.stringify(FAILS, null, 1) : '불변식 위반 없음');
  process.exit(failTotal ? 1 : 0);
}

// ───────────── 1) 질문 퍼즈 ─────────────
function runQuestions(items) {
  const st = { times: [], exceptions: 0, kinds: {}, cardsSeen: 0, asked: [] };
  for (const [q, today, hm] of items) {
    const ctx = JSON.stringify({ q, today, hm });
    const t1 = process.hrtime.bigint();
    let r;
    try { r = ag.ask(q, { today, hm }); } catch (e) { st.exceptions++; fail('질문 처리 중 예외', String(e && e.message).slice(0, 120), ctx); continue; }
    const ms = Number(process.hrtime.bigint() - t1) / 1e6; st.times.push(ms);
    if (ms > LIMIT) fail('질문 하나가 제한 시간을 넘음', ms.toFixed(0) + 'ms', ctx);
    st.kinds[r.kind] = (st.kinds[r.kind] || 0) + 1;
    st.cardsSeen += (r.cards || []).length;
    try { JSON.stringify(r); } catch (e) { fail('결과를 JSON으로 만들 수 없음', String(e), ctx); }
    resultInv(r, q, today, hm, ctx);
    st.asked.push(q);
  }
  st.FAILS = FAILS; st.failTotal = failTotal;
  return st;
}

if (!isMainThread) { parentPort.postMessage(runQuestions(workerData.items)); return; }

(async () => {
const t0 = Date.now();
const ITEMS = []; for (let i = 0; i < N; i++) ITEMS.push([makeQuestion(), pick(DATES), pick(HMS)]);
const NW = Math.max(1, Math.min(+(process.env.FUZZ_WORKERS || 4), N));
const parts = Array.from({ length: NW }, (_, i) => ITEMS.filter((_, j) => j % NW === i));
const results = await Promise.all(parts.map(items => new Promise((res, rej) => { const w = new Worker(__filename, { workerData: { items } }); w.once('message', m => { res(m); w.terminate(); }); w.once('error', rej); })));
const times = [], kinds = {}, asked = new Set(); let exceptions = 0, cardsSeen = 0;
for (const r of results) {
  times.push(...r.times); exceptions += r.exceptions; cardsSeen += r.cardsSeen; r.asked.forEach(q => asked.add(q));
  for (const k in r.kinds) kinds[k] = (kinds[k] || 0) + r.kinds[k];
  for (const c in r.FAILS) { const f = FAILS[c] || (FAILS[c] = { n: 0, samples: [] }); f.n += r.FAILS[c].n; for (const sm of r.FAILS[c].samples) if (f.samples.length < 3) f.samples.push(sm); }
  failTotal += r.failTotal;
}
times.sort((a, b) => a - b);
const pct = p => times[Math.min(times.length - 1, Math.floor(times.length * p))] || 0;
console.log(`질문 퍼즈: ${N}개(서로 다른 질문 ${asked.size}개) x 기준일 ${new Set(DATES).size}개, 시드 ${SEED}, 작업 스레드 ${NW}개, ${((Date.now() - t0) / 1000).toFixed(1)}초`);
console.log(`  결과 종류 ${JSON.stringify(kinds)} · 검사한 카드 ${cardsSeen}장 · 시간 p50 ${pct(0.5).toFixed(1)}ms p95 ${pct(0.95).toFixed(1)}ms max ${pct(1).toFixed(0)}ms`);
check('질문 퍼즈: 예외 0건', exceptions === 0, exceptions + '건');
check('질문 퍼즈: 질문이 충분히 다양하다(서로 다른 질문 85% 이상)', asked.size >= N * 0.85, asked.size + '/' + N);
if (N >= 2000) check('질문 퍼즈: 모든 종류의 답이 섞여 나온다(list·found·near·none 모두 1건 이상)', ['list', 'found', 'near', 'none'].every(k => kinds[k] > 0), JSON.stringify(kinds));
if (N >= 2000) check('질문 퍼즈: 카드를 충분히 검사했다(5,000장 이상)', cardsSeen >= 5000, String(cardsSeen));
const qFails = failTotal;

// ───────────── 2) 모든 공지 x 기준일 60개 x 시각 ─────────────
const t2 = Date.now(); let pairs = 0;
for (const d of hbDocs) {
  for (let k = 0; k < DATES.length; k++) {
    const today = DATES[k], hm = HMS[(k + d.seq) % HMS.length];
    pairs++;
    let c;
    try { c = ag.card(d, today, hm, {}); } catch (e) { fail('카드 만들기 예외', d.id + ' ' + String(e.message).slice(0, 100), `${d.id},${today},${hm}`); continue; }
    cardInv(c, today, hm, `FUZZ_CARD='${d.id},${today},${hm}'`);
  }
}
console.log(`공지 x 기준일 쓸어보기: 공지 ${hbDocs.length}건 x 기준일 ${DATES.length}개 = ${pairs}쌍, ${((Date.now() - t2) / 1000).toFixed(1)}초`);

// ───────────── 3) 경계 단조성: 한 공지의 상태가 날짜가 흐르면서 거꾸로 가지 않는다 ─────────────
let mono = 0;
const ORDER = { upcoming: 0, open: 1, noend: 1, rolling: 1, closed: 2 };
for (const d of hbDocs) {
  const ap = (d.per || []).filter(p => p.role === 'apply' && (p.end || p.start));
  const ends = ap.map(p => p.end).filter(Boolean).sort();
  if (!ap.length || !ends.length || d.roll) continue;
  // 마감일 없이 시작일만 있는 구간('3. 16부터', '8. 29부터 ~ 학기 중 계속')은 시작일 전까지 '예정'일 수 있으므로, 마감일과 시작일 중 가장 늦은 날짜를 기준으로 삼는다
  const lastEnd = ap.flatMap(p => [p.end, p.start]).filter(Boolean).sort().pop();
  // 모든 신청 구간이 끝난(시작일 있는 구간은 시작된) 뒤에는 신청 중·예정이 될 수 없다
  for (const off of [1, 2, 30, 200]) {
    const today = A.fromNum(dnum(lastEnd) + off);
    const st = A.statusAt(d, today, '12:00').state;
    if (st === 'open' || st === 'upcoming') { mono++; fail('모든 신청 구간이 끝난 뒤인데 ' + st, `${d.id} ${d.title.slice(0, 30)} 마지막 마감 ${lastEnd}, 기준일 ${today}`, `FUZZ_CARD='${d.id},${today},12:00'`, d.id); }
  }
  // 기준일이 모든 구간의 시작보다 앞이면 마감이 될 수 없다
  const starts = ap.map(p => p.start).filter(Boolean).sort();
  if (starts.length === ap.length) {
    const today = A.fromNum(dnum(starts[0]) - 1);
    const st = A.statusAt(d, today, '12:00');
    if (st.state === 'closed' && !st.titleClosed) { mono++; fail('아직 시작 전인데 마감', `${d.id} ${d.title.slice(0, 30)} 첫 시작 ${starts[0]}, 기준일 ${today}`, `FUZZ_CARD='${d.id},${today},12:00'`); }
  }
}
console.log(`경계 단조성 검사 위반 ${mono}건`);

// ───────────── 결과 ─────────────
const codes = Object.keys(FAILS);
for (const c of codes) {
  const f = FAILS[c];
  console.log(`  FAIL  [불변식] ${c} (${f.n}건)\n      ` + f.samples.join('\n      '));
}
check('불변식 위반 0건 (질문 퍼즈 ' + qFails + '건, 전체 ' + failTotal + '건)', failTotal === 0, codes.join(', '));
check('말뭉치 n7117: 마감이 지난 뒤 "2024년 5월부터"(지원조건 줄)가 신청 예정으로 읽히지 않는다 (DEF-23 해소)', !(KNOWN['DEF-23'] && KNOWN['DEF-23'].n), KNOWN['DEF-23'] && (KNOWN['DEF-23'].n + '건 ' + KNOWN['DEF-23'].samples[0]));
done('fuzz_test');
})();

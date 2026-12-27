// 표현 변형 견고성 시험(결과를 보고 규칙을 고치지 않고 점수만 보고한다).
// 블라인드 180문항을 오타·붙여쓰기·말투·군더더기로 바꿔서, 에이전트가 같은 정답을 1위로 내는 비율을 잰다.
//   KAU_SEARCH_DIR=<평가 자료 폴더> node tests/perturb_eval.js     (평가 자료는 공개 저장소에 없음)
const fs = require('fs'); const { A, load, P } = require('./load.js'); const KS = require(P + '/js/engine_v3.js');
const S = require('path').resolve(process.env.KAU_SEARCH_DIR || require('path').join(__dirname, '..', 'eval_data')) + require('path').sep;
const requiredInputs = ['allq.json', 'kau_notices.json', 'menus.json', 'judge_all.json'];
const missingInputs = requiredInputs.filter(file => !fs.existsSync(S + file));
if (missingInputs.length) {
  console.error('선택 시험 건너뜀: 비공개 평가 자료가 필요합니다. KAU_SEARCH_DIR: ' + missingInputs.join(', '));
  process.exit(2);
}
const N = JSON.parse(fs.readFileSync(S + 'kau_notices.json', 'utf8')), M = JSON.parse(fs.readFileSync(S + 'menus.json', 'utf8'));
const Q = JSON.parse(fs.readFileSync(S + 'allq.json', 'utf8')).filter(x => /^blind[ABC]$/.test(x.set)); const J = JSON.parse(fs.readFileSync(S + 'judge_all.json', 'utf8'));
const idx = new Map(); N.forEach((n, i) => idx.set('n' + n.seq, i)); M.forEach((m, i) => idx.set('m' + m.url, N.length + i));
const ag = load(); const dm = new Map(ag.docs.map(d => [d.id, d]));
const serG = g => { const m = new Map(); for (const [k, v] of Object.entries(g)) { const n = N[+k]; if (n) { const key = KS.seriesKey(n.title); if (key.length >= 6) m.set(key, Math.max(m.get(key) || 0, v)); } } return m; };
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rnd = rng(20261215), ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const HAN = s => /[가-힣]/.test(s);
const MODS = {
  '오타(1~2글자)': q => { const c = [...q]; const k = ri(1, 2); for (let j = 0; j < k && c.length > 3; j++) { const i = ri(0, c.length - 1); if (!HAN(c[i])) continue; const m = rnd(); if (m < .34) c.splice(i, 1); else if (m < .67) c.splice(i, 0, c[i]); else if (i + 1 < c.length) { const t = c[i]; c[i] = c[i + 1]; c[i + 1] = t; } } return c.join(''); },
  '띄어쓰기 일부 누락': q => q.replace(/ /g, m => rnd() < 0.35 ? '' : m),
  '전부 붙여쓰기(극단)': q => q.replace(/\s+/g, ''),
  '말투(반말·ㅋㅋ)': q => q.replace(/[?？]$/, '') + [' 알려줘ㅋㅋ', ' 좀 알려줘', ' 뭐임?', ' 알려주라~'][ri(0, 3)],
  '군더더기 앞뒤': q => ['혹시 ', '저기 ', '급한데 ', '질문있는데 '][ri(0, 3)] + q + [' 부탁해요', ' 감사합니다', ' 알려주세요'][ri(0, 2)],
};
function run(q) {
  const r = ag.ask(q.q2, { today: '2026-12-08', hm: '12:00' });
  const cards = (r.cards || []).concat(r.near || []); const ids = cards.map(c => c.kind === 'menu' ? 'm' + c.url : c.id);
  const g = J[q.qid] || {}; const sm = serG(g);
  const gl = id => { if (idx.has(id)) return g[idx.get(id)] || 0; const d = dm.get(id); if (!d) return 0; const key = KS.seriesKey(d.title); return key.length >= 6 ? (sm.get(key) || 0) : 0; };
  return { ok1: !!(ids.length && gl(ids[0]) === 2), ok3: ids.slice(0, 3).some(i => gl(i) === 2) };
}
const base = Q.map(x => ({ ...x, q2: x.q, ...run({ ...x, q2: x.q }) }));
const b1 = base.filter(x => x.ok1).length, b3 = base.filter(x => x.ok3).length;
console.log('원래 질문 ' + Q.length + '개: @1 ' + (100 * b1 / Q.length).toFixed(1) + '% @3 ' + (100 * b3 / Q.length).toFixed(1) + '%');
let sum1 = 0, sum3 = 0, keep1 = 0, keepN = 0;
for (const [name, f] of Object.entries(MODS)) {
  let a1 = 0, a3 = 0, k1 = 0, kn = 0, ch = 0;
  for (const x of base) { const q2 = f(x.q); if (q2 !== x.q) ch++; const r = run({ ...x, q2 }); if (r.ok1) a1++; if (r.ok3) a3++; if (x.ok1) { kn++; if (r.ok1) k1++; } }
  console.log(name.padEnd(12), '바뀐 질문', ch, '| @1', (100 * a1 / Q.length).toFixed(1) + '%', '@3', (100 * a3 / Q.length).toFixed(1) + '%', '| 원래 1위 정답이던 ' + kn + '개 중 유지 ' + k1 + ' (' + (100 * k1 / kn).toFixed(0) + '%)');
  sum1 += a1; sum3 += a3; keep1 += k1; keepN += kn;
}
const T = Q.length * Object.keys(MODS).length;
console.log('변형 전체(' + T + '건): @1 ' + (100 * sum1 / T).toFixed(1) + '% @3 ' + (100 * sum3 / T).toFixed(1) + '% | 원래 1위 정답 유지 ' + (100 * keep1 / keepN).toFixed(1) + '%');

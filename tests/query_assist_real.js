// 검색 보조(질문 -> 검색어) 장치 점검: 블라인드 180문항 중 에이전트가 '못 찾음'으로 답한 질문에, 모델 대신 '결정론적 모의 재작성기'를 끼워 본다.
//
// 이 시험은 '실제 언어모델이 얼마나 도움이 될지'를 재는 것이 아니다. 재작성기는 alias 사전(학생 표현 -> 공지 제목 낱말 동시 출현)에서 기계적으로 만든 것이라
// 실제 모델과 성격이 다르고, 모델 효과는 아직 측정 전이다. 여기서 보는 것은 (1) 장치가 끝까지 도는지, (2) 결과가 항상 말뭉치에서 나오는지,
// (3) 못 찾음이 '엉뚱한 가까운 공지'로 바뀌는 위험(오답으로 바뀐 건수)이 어느 정도 있는지다. 질문을 보고 재작성 규칙을 고치지 않았다(규칙은 코드 맨 위 한 번만 정함).
//   node tests/query_assist_sim.js
const fs = require('fs'), path = require('path');
const { load, P } = require('./load.js'); const L = require(P + '/js/llm_adapter.js'); const KS = require(P + '/js/engine_v3.js');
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
const alias = JSON.parse(fs.readFileSync(P + '/data/alias.json', 'utf8'));
const serG = g => { const m = new Map(); for (const [k, v] of Object.entries(g)) { const n = N[+k]; if (n) { const key = KS.seriesKey(n.title); if (key.length >= 6) m.set(key, Math.max(m.get(key) || 0, v)); } } return m; };
const goodAt = (x, ids) => { const g = J[x.qid] || {}; const sm = serG(g); const gl = id => { if (idx.has(id)) return g[idx.get(id)] || 0; const d = dm.get(id); if (!d) return 0; const key = KS.seriesKey(d.title); return key.length >= 6 ? (sm.get(key) || 0) : 0; }; return ids.length && gl(ids[0]) === 2; };

// ── 모의 재작성기: alias 낱말 -> 같은 공지 제목의 낱말(동시 출현 횟수). 규칙은 여기서 한 번만 정한다.
const hw = s => (String(s).match(/[가-힣]{2,}/g) || []);
const PART = /(은|는|이|가|을|를|의|에|에서|으로|로|도|만|과|와|랑|이랑|까지|부터|에게|한테)$/;
const STOP = new Set(['알려줘', '알려주세요', '어떻게', '어디서', '어디', '언제', '뭐야', '뭐예요', '있어요', '있나요', '해야', '하려면', '싶어', '싶은데', '궁금', '할수', '되나요', '인가요', '이야', '인데', '혹시', '신청', '방법', '기간', '안내', '공지']);
const co = new Map();
for (const d of ag.docs) { const a = alias['n' + d.seq]; if (!a) continue; const tw = new Set(hw(d.title)), aw = new Set(hw(a)); for (const w of aw) { if (tw.has(w)) continue; let m = co.get(w); if (!m) co.set(w, m = new Map()); for (const t of tw) m.set(t, (m.get(t) || 0) + 1); } }
function rewriter(q) {
  const toks = hw(q).map(t => PART.test(t) && t.length > 2 ? t.replace(PART, '') : t).filter(t => !STOP.has(t) && t.length >= 2);
  const out = [];
  for (const t of toks) { const m = co.get(t); if (!m) continue; const top = [...m.entries()].sort((a, b) => b[1] - a[1])[0]; if (top && top[1] >= 2 && !out.includes(top[0])) out.push(top[0]); }
  for (const t of toks) if (out.length < 2 && !out.includes(t)) out.push(t);
  return out.slice(0, 3).join('\n');
}
// 실제 프록시 호출판: 질문(이미 가려진 값)만 보낸다. 서버 한도(분당 8회)에 맞춰 8초 간격.
const ENDPOINT = process.env.KAU_LLM_ENDPOINT, ORIGIN = 'https://axwing-robotics.github.io'; let last = 0; const log = [];
const llm = async p => { const w = last + 8200 - Date.now(); if (w > 0) await new Promise(r => setTimeout(r, w)); last = Date.now();
  const r = await fetch(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN }, body: JSON.stringify({ mode: 'expand', system: '', user: p.user }) });
  if (!r.ok) throw Object.assign(new Error('http ' + r.status), { kauCode: 'http' }); const j = await r.json(); log.push({ q: (p.user.match(/^질문:\s*(.*)$/m) || [, ''])[1], text: j.text }); return j.text; };

(async () => {
  const OPT = { today: '2026-12-08', hm: '12:00' };
  const R = { n: 0, none: 0, before_ok1: 0, assisted: 0, assisted_ok1: 0, assisted_wrong1: 0, unchanged: 0, noTerms: 0, notInCorpus: 0 };
  for (const x of Q) {
    const r = ag.ask(x.q, OPT); R.n++;
    if (r.kind !== 'none') continue;
    R.none++;
    const beforeIds = (r.near || []).map(c => c.kind === 'menu' ? 'm' + c.url : c.id); if (goodAt(x, beforeIds)) R.before_ok1++;
    const o = await L.searchAssist(r, llm, (q, op) => ag.ask(q, op), { askOpt: OPT });
    if (!o.used) { R[/검색어 없음/.test(o.why) ? 'noTerms' : 'unchanged']++; continue; }
    R.assisted++;
    const ids = o.result.cards.map(c => c.kind === 'menu' ? 'm' + c.url : c.id);
    if (!ids.every(id => id[0] === 'm' || dm.has(id))) R.notInCorpus++;
    if (goodAt(x, ids)) R.assisted_ok1++; else R.assisted_wrong1++;
  }
  console.log('블라인드 ' + R.n + '문항 중 못 찾음 ' + R.none + '건 (이 중 기존 화면의 "제목이 비슷한 공지" 1위가 정답이었던 것 ' + R.before_ok1 + '건)');
  console.log('모의 재작성기를 끼운 뒤: 검색어를 만들어 다시 찾은 것 ' + R.assisted + '건 (1위가 정답 ' + R.assisted_ok1 + ', 1위가 정답 아님 ' + R.assisted_wrong1 + '), 다시 찾아도 못 찾음 ' + R.unchanged + '건, 검색어를 못 만든 것 ' + R.noTerms + '건');
  console.log('결과 카드가 말뭉치 밖에서 나온 건수: ' + R.notInCorpus + ' (0이어야 함)');
  console.log('주의: 이 숫자는 실제 언어모델의 효과 추정이 아니다. 모의 재작성기는 alias 사전에서 기계적으로 만든 것이고 모델 효과는 측정 전이다.');
  require('fs').writeFileSync(process.env.OUT_LOG || '/tmp/real_assist_log.json', JSON.stringify(log, null, 1)); process.exitCode = R.notInCorpus === 0 ? 0 : 1;
})();

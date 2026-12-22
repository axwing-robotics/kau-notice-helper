// 근거 줄 후보 뽑기(공개용 빌드 보조). agent.js의 실제 근거 고르기 코드를 그대로 불러 쓴다.
// 공지마다 '질문이 어떤 것을 물을 때(날짜·대상·방법·장소·문의·혜택) 어떤 줄이 근거로 나가는지'를 여러 조합으로 돌려 보고,
// 줄마다 몇 번 뽑혔는지 센다. 발췌(slim)는 이 줄들을 우선으로 남긴다. agent.js의 규칙이 바뀌어도 다시 빌드하면 따라간다.
// 사용: node evidence_oracle.js <prototype 폴더> <corpus.json> [캐시 파일] > candidates.json
// 캐시 파일(또는 환경변수 KAU_ORACLE_CACHE)을 주면 지난번과 내용이 같은 공지는 다시 계산하지 않는다. 한 공지의 결과는 다른 공지와 무관하게 정해지므로
// 바뀐 공지만 따로 돌려도 전체를 돌린 것과 같다. 코드(js/*.js, 이 파일)가 바뀌면 캐시를 버리고 전부 다시 계산한다.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const proto = path.resolve(process.argv[2] || path.join(__dirname, '..', 'prototype'));
const corpusPath = path.resolve(process.argv[3] || path.join(proto, 'data', 'corpus.json'));
const A = require(path.join(proto, 'js', 'agent.js'));
const corpus = JSON.parse(fs.readFileSync(corpusPath, 'utf8'));
const sha = s => crypto.createHash('sha1').update(s).digest('hex');
const cachePath = process.argv[4] || process.env.KAU_ORACLE_CACHE || '';
const SIG = sha(['agent.js', 'engine_v3.js', 'pii_mask.js', 'query_tools.js', 'english.js'].map(f => { try { return fs.readFileSync(path.join(proto, 'js', f), 'utf8'); } catch (e) { return ''; } }).join('\n') + fs.readFileSync(__filename, 'utf8'));
let cached = null;
if (cachePath) { try { const c = JSON.parse(fs.readFileSync(cachePath, 'utf8')); if (c && c.sig === SIG && c.docs && typeof c.docs === 'object') cached = c.docs; } catch (e) { /* 캐시 없음 */ } }
const hashOf = new Map(), keep = new Map(), todo = [];
for (const d of corpus.docs) {
  if (!d.hb || !d.body) continue;
  const h = cachePath ? sha(JSON.stringify(d)) : '';
  hashOf.set(d.id, h);
  const c = cached && cached[d.id];
  if (c && c.h === h && c.v) keep.set(d.id, c.v); else todo.push(d);
}
const ag = A.makeAgent({ corpus: keep.size ? Object.assign({}, corpus, { docs: todo }) : corpus, alias: {}, menus: [], contacts: [], now: '2026-12-14' });
const FACETS = ['when', 'who', 'how', 'where', 'contact', 'benefit'];
const combos = [];
(function rec(start, cur) { if (cur.length) combos.push(cur.slice()); if (cur.length === 3) return; for (let i = start; i < FACETS.length; i++) { cur.push(FACETS[i]); rec(i + 1, cur); cur.pop(); } })(0, []);
const W = { 1: 3, 2: 2, 3: 1 };
const titleKw = t => [...new Set((String(t).replace(/\[[^\]]*\]/g, ' ').match(/[가-힣A-Za-z]{2,}/g) || []))].slice(0, 6);
const out = {};
for (const d of corpus.docs) {
  if (!d.hb || !d.body) continue;
  if (keep.has(d.id)) { out[d.id] = keep.get(d.id); continue; }
  const score = new Map(), single = {}, titled = {};
  const tk = titleKw(d.title);
  for (const kws of [[], tk]) {
    for (const f of combos) {
      const ev = (ag.card(d, '2026-12-14', '12:00', { facets: f, kws }).evidence || []).map(e => e.text);
      for (const t of ev) score.set(t, (score.get(t) || 0) + W[f.length]);
      if (f.length === 1) (kws.length ? titled : single)[f[0]] = ev;
    }
  }
  // 카드가 '날짜는 이 줄에서 읽었어요'로 보여 주는 구간 줄: 기준일을 여러 날로 바꿔 가며 statusAt이 고르는 구간을 센다
  const pc = new Map();
  const base = A.dnum(d.date);
  const days = [0, 3, 7, 14, 30, 60, 120, 240].map(x => A.fromNum(base + x)).concat(['2026-03-10', '2026-05-20', '2026-10-15', '2026-12-14', '2027-01-05']);
  for (const day of days) { const st = A.statusAt(d, day, '12:00'); if (st && st.period && st.period.text) pc.set(st.period.text, (pc.get(st.period.text) || 0) + 1); }
  // all: 여러 조합에서 뽑힌 횟수(가중) 순, single/titled: 질문 종류 하나만 물을 때(제목 낱말 없음/있음) 뽑히는 줄
  out[d.id] = { periods: [...pc.entries()].sort((a, b) => b[1] - a[1]).map(e => e[0]), all: [...score.entries()].map(([t, w]) => ({ t, w })).sort((a, b) => b.w - a.w), single, titled };
}
if (cachePath) {
  try {
    const docs = {}; for (const id of Object.keys(out)) docs[id] = { h: hashOf.get(id), v: out[id] };
    fs.writeFileSync(cachePath + '.tmp', JSON.stringify({ sig: SIG, docs })); fs.renameSync(cachePath + '.tmp', cachePath);
  } catch (e) { /* 캐시를 못 써도 결과는 그대로 낸다 */ }
  process.stderr.write('[oracle] 다시 계산 ' + todo.length + '건, 그대로 씀 ' + keep.size + '건\n');
}
process.stdout.write(JSON.stringify(out));

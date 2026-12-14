// 근거 줄 후보 뽑기(공개용 빌드 보조). agent.js의 실제 근거 고르기 코드를 그대로 불러 쓴다.
// 공지마다 '질문이 어떤 것을 물을 때(날짜·대상·방법·장소·문의·혜택) 어떤 줄이 근거로 나가는지'를 여러 조합으로 돌려 보고,
// 줄마다 몇 번 뽑혔는지 센다. 발췌(slim)는 이 줄들을 우선으로 남긴다. agent.js의 규칙이 바뀌어도 다시 빌드하면 따라간다.
// 사용: node evidence_oracle.js <prototype 폴더> <corpus.json> > candidates.json
'use strict';
const fs = require('fs'), path = require('path');
const proto = path.resolve(process.argv[2] || path.join(__dirname, '..', 'prototype'));
const corpusPath = path.resolve(process.argv[3] || path.join(proto, 'data', 'corpus.json'));
const A = require(path.join(proto, 'js', 'agent.js'));
const corpus = JSON.parse(fs.readFileSync(corpusPath, 'utf8'));
const ag = A.makeAgent({ corpus, alias: {}, menus: [], contacts: [], now: '2026-12-14' });
const FACETS = ['when', 'who', 'how', 'where', 'contact', 'benefit'];
const combos = [];
(function rec(start, cur) { if (cur.length) combos.push(cur.slice()); if (cur.length === 3) return; for (let i = start; i < FACETS.length; i++) { cur.push(FACETS[i]); rec(i + 1, cur); cur.pop(); } })(0, []);
const W = { 1: 3, 2: 2, 3: 1 };
const titleKw = t => [...new Set((String(t).replace(/\[[^\]]*\]/g, ' ').match(/[가-힣A-Za-z]{2,}/g) || []))].slice(0, 6);
const out = {};
for (const d of corpus.docs) {
  if (!d.hb || !d.body) continue;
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
process.stdout.write(JSON.stringify(out));

// AI 2종 독립 라벨(A, B)을 모아 서로 맞는지 보고, 합의된 정답과 프로토타입이 카드에 보여 주는 신청기간을 대조한다.
// 사용: node labeling/compare_ai_labels.js <라벨 폴더> [판정 보정 JSON(adjudicated.json)]
const fs = require('fs');
const path = require('path');
const { load } = require('../tests/load.js');
const ag = load();
const TODAY = '2026-12-14';
const DIR = process.argv[2];
const ADJ = process.argv[3] && fs.existsSync(process.argv[3]) ? JSON.parse(fs.readFileSync(process.argv[3], 'utf8')) : {};
const rd = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const TAGS = process.env.TAGS ? process.env.TAGS.split(',') : ['1', '2', '3', '4', '5']; // 예: TAGS=v1 (새 표본)
const OUTNAME = process.env.TAGS ? 'compare_result_' + process.env.TAGS.replace(/,/g, '_') + '.json' : 'compare_result.json';
const A = [], B = [];
for (const k of TAGS) {
  for (const [arr, p] of [[A, 'out_A_'], [B, 'out_B_']]) { const f = path.join(DIR, p + k + '.json'); if (fs.existsSync(f)) arr.push(...rd(p + k + '.json')); }
}
const auto = !process.env.TAGS && fs.existsSync(path.join(DIR, 'auto_unreadable.json')) ? rd('auto_unreadable.json') : [];
const mapA = new Map(A.map(x => [x.id, x])), mapB = new Map(B.map(x => [x.id, x]));
const grp = c => ['range', 'deadline_only', 'start_only'].includes(c) ? 'periods' : c;
const ends = x => [...new Set((x.apply_periods || []).map(p => p.end || ('S' + p.start)))].sort().join(',');
const starts = x => [...new Set((x.apply_periods || []).map(p => (p.start || '') + '>' + (p.end || '')))].sort().join(',');
const idOf = id => 'n' + id.split(':')[1];

const items = [];
const shards = TAGS.map(k => rd('shard_' + k + '.json')).flat();
let both = 0, agree = 0, agreeStrict = 0; const dis = [];
for (const it of shards) {
  const a = mapA.get(it.id), b = mapB.get(it.id);
  if (!a || !b) { items.push({ id: it.id, title: it.title, gold: null, note: 'missing label' }); continue; }
  both++;
  const ga = grp(a.category), gb = grp(b.category);
  const same = ga === gb && (ga !== 'periods' || ends(a) === ends(b));
  if (same) { agree++; if (ga !== 'periods' || starts(a) === starts(b)) agreeStrict++; }
  const adj = ADJ[it.id];
  let gold = null, src = null;
  if (adj) { gold = adj; src = 'adjudicated'; }
  else if (same) { gold = a; src = 'agree'; }
  else { dis.push({ id: it.id, title: it.title, posted_at: it.posted_at, A: { c: a.category, p: a.apply_periods, n: a.note }, B: { c: b.category, p: b.apply_periods, n: b.note } }); }
  items.push({ id: it.id, title: it.title, gold, src, a: a.category, b: b.category });
}
for (const it of auto) items.push({ id: it.id, title: it.title, gold: { category: 'unreadable', apply_periods: [] }, src: 'auto' });

// 프로토타입 출력과 대조
const res = { correct: 0, partial: 0, wrong: 0, miss: 0, fp: 0, none_ok: 0, unread_ok: 0, unread_shown: 0, rolling_ok: 0, rolling_bad: 0 };
const bad = [];
let nGold = 0;
for (const x of items) {
  if (!x.gold) continue;
  const d = ag.byId.get(idOf(x.id)); if (!d) { x.sys = 'no-doc'; continue; }
  const st = ag.statusAt(d, TODAY, '12:00');
  const shown = ['open', 'upcoming', 'closed', 'noend'].includes(st.state) && st.period ? st.period : null;
  x.sys = st.state; x.sysPeriod = shown && { start: shown.start, end: shown.end, st: shown.start_time, et: shown.end_time };
  const g = x.gold, gg = g.category === 'either' ? 'either' : grp(g.category);
  const inImage = d.ocr || d.ir; // 라벨러는 본문 텍스트만 봤으므로, 공지 그림에서 읽어 옮긴 글(ocr, ir)의 날짜는 판정에서 뺀다
  let r;
  if (gg === 'periods') {
    nGold++;
    if (!shown) { r = 'miss'; }
    else {
      const gp = g.apply_periods || [];
      const cand = gp.filter(p => p.end && p.end === shown.end);
      if (!cand.length && gp.some(p => !p.end && p.start && p.start === shown.start)) r = 'correct'; // 정답이 '시작일만 있는 글'이면 시작일이 맞으면 맞다
      else if (!cand.length) r = 'wrong';
      else if (cand.some(p => (p.start || null) === (shown.start || null))) r = 'correct';
      else if (!shown.start) r = 'partial';
      else r = 'wrong';
    }
  } else if (gg === 'rolling') {
    if (st.state === 'rolling') r = 'rolling_ok'; else if (shown) r = 'rolling_bad'; else r = 'miss';
  } else if (gg === 'none') r = shown ? (inImage ? 'excluded_image' : 'fp') : 'none_ok';
  else if (gg === 'either') r = 'excluded_ambiguous';
  else r = shown ? (inImage ? 'excluded_image' : 'unread_shown') : 'unread_ok';
  x.r = r; res[r] = (res[r] || 0) + 1;
  if (['wrong', 'fp', 'partial', 'rolling_bad', 'unread_shown'].includes(r)) bad.push({ id: x.id, title: x.title.slice(0, 50), r, gold: (g.apply_periods || []).map(p => `${p.start || ''}~${p.end || ''} ${p.end_time || ''}`).join(' | ') || g.category, sys: x.sysPeriod ? `${x.sysPeriod.start || ''}~${x.sysPeriod.end || ''} ${x.sysPeriod.et || ''}` : '-', state: x.sys, src: x.src });
}
const out = { labeled: both, agree, agreeStrict, disagree: dis.length, adjudicated: Object.keys(ADJ).length, nGold, res, bad, dis };
fs.writeFileSync(path.join(DIR, OUTNAME), JSON.stringify(out, null, 1));
console.log('A-B 라벨된 항목', both, '끝날짜 일치', agree, '(시작일까지 일치', agreeStrict + ')', '불일치', dis.length);
console.log('프로토타입 대조', JSON.stringify(res), '정답이 신청구간인 항목', nGold);
console.log('문제 목록', bad.length);

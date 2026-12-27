// full 데이터와 slim 데이터가 같은 답을 내는지 정답표 없이 견주는 시험(동등성 시험).
//  A. 근거 줄: 공지 제목 + 질문 종류(언제/대상/방법/장소/문의/혜택)로 묻고, 1위 카드의 근거 줄이 full과 같은가
//  B. 날짜+주제 목록: '동계 지금 신청 가능한 공지' 같은 질문의 카드 목록(번호와 순서)이 full과 같은가(주제어 본문 검색, 교내 판정 포함)
//  C. 블라인드 질문 180개(있을 때): 카드 1위·3위 안 목록이 full과 같은가
// 사용: node parity_slim.js <full 데이터 폴더> <slim 데이터 폴더> [--json 결과파일]
'use strict';
const fs = require('fs'), path = require('path');
const P = path.join(__dirname, '..');
const A = require(P + '/js/agent.js'), KD = require(P + '/js/data_loader.js');
const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const jsonOut = (() => { const i = process.argv.indexOf('--json'); return i > 0 ? process.argv[i + 1] : ''; })();
const PARTS=(()=>{const i=process.argv.indexOf('--parts');return i>0?process.argv[i+1].split(','):['A1','A2','B','C'];})();
const [fullDir, slimDir] = [path.resolve(args[0] || P + '/data'), path.resolve(args[1] || '')];
const LAZY = process.argv.includes('--lazy'); // slim을 '질문마다 첫 질문 상태(버킷 없음)'에서 지연 로딩으로 답하게 한다
const mk = dir => { const d = KD.loadDirSync(dir); return A.makeAgent({ corpus: d.corpus, alias: d.alias, menus: d.menus, contacts: d.contacts, now: '2026-12-14' }); };
const MOBILE = /(?<!\d)01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}(?!\d)/g, EMAIL = /[\w.+-]+@([\w-]+\.)+[A-Za-z]{2,}/g;
const mask = t => t.replace(MOBILE, '[전화]').replace(EMAIL, m => (/@([\w-]+\.)*kau\.ac\.kr$/i.test(m) && process.env.KAU_MASK_ALL_MAIL !== '1') ? m : '[메일]');
const ns = t => mask(t).replace(/\s+/g, '');

const full = mk(fullDir);
let slim, slimStore = null;
if (LAZY) {
  const d = KD.loadDirSync(slimDir, { bodies: false }); slimStore = d._store;
  slim = A.makeAgent({ corpus: d.corpus, alias: d.alias, menus: d.menus, contacts: d.contacts, now: '2026-12-14' });
  KD.attachLazy(slim, slimStore, async f => JSON.parse(fs.readFileSync(path.join(slimDir, f.split('?')[0]), 'utf8')), '근거 문장을 불러오지 못했어요.');
} else slim = mk(slimDir);
// 질문 하나를 slim으로: 지연 로딩이면 첫 질문 상태에서 시작해 필요한 버킷만 받고 답한다
const slimAsk = async (q, o) => { if (!LAZY) return slim.ask(q, o); KD.resetBuckets(slimStore); const r = await slim.askLazy(q, o); r._loaded = slimStore.loaded.size; return r; };
const C = JSON.parse(fs.readFileSync(fullDir + '/corpus.json', 'utf8'));
const hb = C.docs.filter(d => d.hb && d.body && d.body.length >= 100);
const R = {};
(async () => {

// ── A. 근거 줄
const evCmp = (ea, eb, T, s) => {
  if (!ea.length) { if (eb.length) T.slimExtra++; return; }
  T.fullHasEv++; if (s) s.hasEv++;
  const sb = new Set(eb), hit = ea.filter(x => sb.has(x)).length;
  if (ea.length === eb.length && hit === ea.length) { T.evExact++; if (s) s.exact++; }
  T.evRecall += hit / ea.length; if (s) s.recall += hit / ea.length;
  if (!eb.length) { T.evLost++; if (s) s.lost++; }
  if (hit > 0) { T.evAny++; if (s) s.any++; }
};
const fin = (T, by) => ({ cases: T.n, full_has_evidence: T.fullHasEv, evidence_exact: +(T.evExact / T.fullHasEv).toFixed(4), evidence_line_recall: +(T.evRecall / T.fullHasEv).toFixed(4),
  evidence_any_line: +(T.evAny / T.fullHasEv).toFixed(4), evidence_lost: +(T.evLost / T.fullHasEv).toFixed(4), slim_has_extra_evidence: T.slimExtra,
  by_facet: by ? Object.fromEntries(Object.entries(by).map(([k, s]) => [k, { n: s.n, exact: +(s.exact / Math.max(1, s.hasEv)).toFixed(3), recall: +(s.recall / Math.max(1, s.hasEv)).toFixed(3), lost: +(s.lost / Math.max(1, s.hasEv)).toFixed(3) }])) : undefined });
const FACETS = ['when', 'who', 'how', 'where', 'contact', 'benefit'];
if (PARTS.includes('A1')) {
  // A1. 카드를 직접 불러 근거 줄만 견준다: 본문을 읽은 모든 공지 × (질문 종류 6가지 + 두 가지 섞기 3가지) × (주제어 없음 / 제목 낱말)
  if (LAZY) for (const k of Object.keys(slimStore.buckets)) KD.applyBucket(slimStore, k, JSON.parse(fs.readFileSync(path.join(slimDir, 'bodies', k + '.json'), 'utf8'))); // 카드 단위 시험은 버킷을 모두 받은 상태에서
  const slimBy = new Map(slim.docs.map(d => [d.id, d]));
  const T = { n: 0, fullHasEv: 0, evExact: 0, evRecall: 0, evLost: 0, evAny: 0, slimExtra: 0 }; const by = {};
  const combos = FACETS.map(f => [f]).concat([['when', 'how'], ['who', 'contact'], ['when', 'where']]);
  for (const d of hb) {
    const sd = slimBy.get(d.id); const kt = [...new Set((d.title.replace(/\[[^\]]*\]/g, ' ').match(/[가-힣A-Za-z]{2,}/g) || []))].slice(0, 3);
    for (const f of combos) for (const kws of [[], kt]) {
      const ea = (full.card(d, '2026-12-14', '12:00', { facets: f, kws }).evidence || []).map(e => ns(e.text));
      const eb = (slim.card(sd, '2026-12-14', '12:00', { facets: f, kws }).evidence || []).map(e => ns(e.text));
      T.n++; const key = f.length === 1 ? f[0] : 'mix'; const s = by[key] || (by[key] = { n: 0, hasEv: 0, exact: 0, recall: 0, lost: 0, any: 0 }); s.n++;
      evCmp(ea, eb, T, s);
    }
  }
  R.evidenceCard = fin(T, by);
  if (LAZY) KD.resetBuckets(slimStore);
}
if (PARTS.includes('A2')) {
  // A2. 처음부터 끝까지(질문 -> 순위 -> 카드): 공지 제목 + 질문 종류로 묻는다(느려서 표본만)
  const FW = { when: '언제까지 신청해?', who: '신청 대상이 누구야?', how: '신청 방법 알려줘', where: '장소가 어디야', contact: '문의처 연락처 알려줘', benefit: '혜택이나 지원금이 뭐야' };
  const step = Math.max(1, Math.floor(hb.length / 40)); const sample = hb.filter((_, i) => i % step === 0).slice(0, 40);
  const T = { n: 0, fullHasEv: 0, evExact: 0, evRecall: 0, evLost: 0, evAny: 0, slimExtra: 0, top1: 0 };
  for (const d of sample) for (const [f, w] of Object.entries(FW)) {
    const q = d.title.replace(/^\s*\[[^\]]*\]\s*/, '').replace(/\([^)]*\)\s*$/, '').slice(0, 40) + ' ' + w;
    const a = full.ask(q, { today: '2026-12-14', hm: '12:00' }), b = await slimAsk(q, { today: '2026-12-14', hm: '12:00' });
    const ca = (a.cards || [])[0], cb = (b.cards || [])[0]; T.n++;
    if ((ca && cb && ca.id === cb.id) || (!ca && !cb)) T.top1++; // 둘 다 카드가 없는 답(부서 연락처 등)도 같은 답으로 센다
    evCmp(((ca && ca.evidence) || []).map(e => ns(e.text)), ((cb && cb.evidence) || []).map(e => ns(e.text)), T, null);
  }
  R.evidenceEndToEnd = Object.assign(fin(T), { top1_same: +(T.top1 / T.n).toFixed(4) });
}

// ── B. 날짜 + 주제 목록
if (PARTS.includes('B')) {
  const cnt = new Map();
  for (const d of C.docs.filter(d => d.hb)) for (const t of new Set((d.title.replace(/\[[^\]]*\]/g, ' ').match(/[가-힣]{2,6}/g) || []))) cnt.set(t, (cnt.get(t) || 0) + 1);
  const stop = new Set(['안내', '공지', '신청', '모집', '접수', '기간', '대상', '관련', '변경', '실시', '진행', '연장', '공고', '결과', '학년도', '학기']);
  const topics = [...cnt.entries()].filter(([t, n]) => n >= 4 && !stop.has(t)).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 80).map(e => e[0]);
  const tm = ['{t} 지금 신청 가능한 공지', '{t} 관련 이번 주 마감인 것', '학사공지에서 {t} 신청할 수 있는 것', '교내 {t} 지금 신청 가능한 거'];
  const dates = ['2026-12-14', '2026-10-15', '2026-05-20', '2026-03-10'];
  const T = { n: 0, same: 0, top1: 0, ov: 0, kind: 0 }; const ex = [];
  for (const t of topics) for (const tp of tm) for (const td of dates) {
    const q = tp.replace('{t}', t);
    const a = full.ask(q, { today: td, hm: '12:00' }), b = await slimAsk(q, { today: td, hm: '12:00' });
    const ia = (a.cards || []).map(c => c.id), ib = (b.cards || []).map(c => c.id); T.n++;
    if (ia.join() === ib.join()) T.same++; else if (ex.length < 6) ex.push({ q, td, full: ia.join(','), slim: ib.join(',') });
    if (ia[0] === ib[0]) T.top1++; if (a.kind === b.kind) T.kind++;
    const s = new Set(ia); T.ov += ia.length ? ib.filter(x => s.has(x)).length / Math.max(ia.length, ib.length) : (ib.length ? 0 : 1);
  }
  R.timeTopic = { queries: T.n, list_identical: +(T.same / T.n).toFixed(4), top1_same: +(T.top1 / T.n).toFixed(4), kind_same: +(T.kind / T.n).toFixed(4), overlap: +(T.ov / T.n).toFixed(4), examples: ex };
}

// ── C. 블라인드 질문 180개
if (PARTS.includes('C')) {
  const S = require('path').resolve(process.env.KAU_SEARCH_DIR || require('path').join(__dirname, '..', 'eval_data')) + require('path').sep;
  if (fs.existsSync(S + 'allq.json')) {
    const Q = JSON.parse(fs.readFileSync(S + 'allq.json', 'utf8')).filter(x => /^blind[ABC]$/.test(x.set));
    const T = { n: 0, top1: 0, top3: 0, kind: 0, evSame: 0 };
    for (const x of Q) {
      const a = full.ask(x.q, { today: '2026-12-08', hm: '12:00' }), b = await slimAsk(x.q, { today: '2026-12-08', hm: '12:00' });
      const f = r => (r.cards || []).concat(r.near || []).map(c => c.kind === 'menu' ? 'm' + c.url : c.id);
      const ia = f(a), ib = f(b); T.n++;
      if (ia[0] === ib[0]) T.top1++; if (ia.slice(0, 3).join() === ib.slice(0, 3).join()) T.top3++; if (a.kind === b.kind) T.kind++;
      const ea = JSON.stringify(((a.cards || [])[0] || {}).evidence || []).replace(/\s+/g, ''), eb = JSON.stringify(((b.cards || [])[0] || {}).evidence || []).replace(/\s+/g, '');
      if (mask(ea) === mask(eb)) T.evSame++;
    }
    R.blind180 = { queries: T.n, top1_same: +(T.top1 / T.n).toFixed(4), top3_list_same: +(T.top3 / T.n).toFixed(4), kind_same: +(T.kind / T.n).toFixed(4), top_evidence_same: +(T.evSame / T.n).toFixed(4) };
  }
}
R.mode = LAZY ? 'lazy(질문마다 첫 질문 상태)' : 'eager(버킷 전부 받은 상태)';
console.log(JSON.stringify(R, null, 1));
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(R, null, 1));
})();

// 지연 로딩 시험(slim 데이터 전용): 첫 질문 상태에서 시작해 필요한 버킷만 받고, 버킷을 못 받아도 카드가 나오는지 확인한다.
// 사용: KAU_DATA=<slim data 폴더> node tests/lazy_loader_test.js   (기본값: ../../dist_slim/data 가 있으면 그것)
'use strict';
const fs = require('fs'), path = require('path');
const P = path.join(__dirname, '..');
const A = require(P + '/js/agent.js'), KD = require(P + '/js/data_loader.js');
const cand = [process.env.KAU_DATA, path.join(P, 'data')].filter(Boolean).map(x => path.resolve(x));
const dir = cand.find(d => fs.existsSync(path.join(d, 'corpus_index.json')));
if (!dir) { console.log('slim 데이터(corpus_index.json)가 없어 건너뜀'); process.exit(0); }
let pass = 0, fail = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else { fail++; if (fails.length < 15) fails.push(m); } };
const rd = f => JSON.parse(fs.readFileSync(path.join(dir, f.split('?')[0]), 'utf8'));
const NOTE = '근거 문장을 불러오지 못해서 보여 드리지 못했어요. 원문 링크에서 확인해 주세요.';
function mkLazy(getImpl) {
  const d = KD.loadDirSync(dir, { bodies: false }), st = d._store;
  const ag = A.makeAgent({ corpus: d.corpus, alias: d.alias, menus: d.menus, contacts: d.contacts, now: '2026-12-14' });
  KD.attachLazy(ag, st, getImpl, NOTE);
  return { ag, st };
}
const evTexts = r => (r.cards || []).map(c => (c.evidence || []).map(e => e.text).join('|'));
const QS = ['휴학 신청은 언제까지 하면 돼?', '학사공지에서 지금 신청할 수 있는 것 알려줘', '창업동아리 신청 대상이 누구야', '졸업인증 제출 방법 알려줘', '교내 공모전 지금 신청 가능한 거', '기숙사 입사 신청 문의처'];
const OPT = { today: '2026-12-14', hm: '12:00' };

(async () => {
  // 1) 지연 로딩 결과 = 버킷을 모두 받은 결과(카드 순서·근거·첨부·구간 원문 줄)
  const eagerD = KD.loadDirSync(dir); const eager = A.makeAgent({ corpus: eagerD.corpus, alias: eagerD.alias, menus: eagerD.menus, contacts: eagerD.contacts, now: '2026-12-14' });
  const L = mkLazy(async f => rd(f));
  for (const q of QS) {
    const a = eager.ask(q, OPT), b = await L.ag.askLazy(q, OPT);
    ok(a.kind === b.kind, `종류 다름: ${q} ${a.kind} / ${b.kind}`);
    ok(JSON.stringify((a.cards || []).map(c => c.id)) === JSON.stringify((b.cards || []).map(c => c.id)), `카드 순서 다름: ${q}`);
    ok(JSON.stringify(evTexts(a)) === JSON.stringify(evTexts(b)), `근거 줄 다름: ${q}`);
    ok(JSON.stringify((a.cards || []).map(c => c.attachments)) === JSON.stringify((b.cards || []).map(c => c.attachments)), `첨부 다름: ${q}`);
    ok(JSON.stringify((a.cards || []).map(c => c.period && c.period.src)) === JSON.stringify((b.cards || []).map(c => c.period && c.period.src)), `기간 원문 줄 다름: ${q}`);
    ok(!(b.cards || []).some(c => c.degraded), `정상 로딩인데 degraded 표시: ${q}`);
  }
  // 2) 필요한 버킷만 받는다: 첫 질문 뒤 받은 버킷 수는 전체보다 훨씬 적다
  const total = Object.keys(L.st.buckets).length;
  const L2 = mkLazy(async f => rd(f)); await L2.ag.askLazy('휴학 신청은 언제까지 하면 돼?', OPT);
  ok(L2.st.loaded.size >= 1 && L2.st.loaded.size <= 4 && L2.st.loaded.size < total / 3, `첫 질문 뒤 버킷 ${L2.st.loaded.size}/${total}`);
  // 3) 전부 실패: 오류 없이 카드가 나오고 근거는 비어 있으며 안내 문구가 붙는다
  const L3 = mkLazy(async f => { throw new Error('네트워크 끊김'); });
  for (const q of QS) {
    let r, err = null; try { r = await L3.ag.askLazy(q, OPT); } catch (e) { err = e; }
    ok(!err, `버킷 실패 때 예외: ${q} ${err && err.message}`);
    if (!r) continue;
    const e = eager.ask(q, OPT);
    ok(JSON.stringify((r.cards || []).map(c => c.id)) === JSON.stringify((e.cards || []).map(c => c.id)) || r.kind === e.kind, `버킷 실패인데 카드가 크게 달라짐: ${q}`);
    for (const c of r.cards || []) {
      const dd = L3.ag.byId.get(c.id);
      if (dd && dd.hb) { ok(c.evidence.length === 0, `실패했는데 근거가 있음: ${c.id}`); ok(c.flags.includes(NOTE), `안내 문구 없음: ${c.id}`); ok(!!c.title && !!c.url && !!c.status && (!!c.status.label || c.status.state === 'na'), `카드 기본 정보 누락: ${c.id}`); }
    }
  }
  // 4) 일부 버킷만 실패: 받은 쪽은 정상, 못 받은 쪽만 근거 없음
  const keys = Object.keys(L.st.buckets); const badKey = (() => { const q = QS[1]; const r = eager.ask(q, OPT); return L.st.bucketOf.get(r.cards[0].id); })();
  const L4 = mkLazy(async f => { if (f.includes('/' + badKey + '.json')) throw new Error('실패'); return rd(f); });
  const r4 = await L4.ag.askLazy(QS[1], OPT);
  ok((r4.cards || []).some(c => c.degraded) && (r4.cards || []).some(c => !c.degraded || (L4.st.bucketOf.get(c.id) === badKey)), '일부 실패 처리');
  ok((r4.cards || []).every(c => L4.st.bucketOf.get(c.id) !== badKey || (c.evidence.length === 0 && c.degraded)), '실패한 버킷의 카드는 근거가 비어야 함');
  // 5) 같은 버킷을 다시 요청하지 않는다(받은 것은 재사용), 실패는 두 번까지만 다시 시도한다
  let calls = 0; const L5 = mkLazy(async f => { calls++; return rd(f); });
  await L5.ag.askLazy(QS[0], OPT); const c1 = calls; await L5.ag.askLazy(QS[0], OPT); ok(calls === c1, `같은 질문에 버킷을 다시 받음 ${c1} -> ${calls}`);
  let bad = 0; const L6 = mkLazy(async f => { if (f.startsWith('bodies/')) { bad++; throw new Error('x'); } return rd(f); });
  for (let i = 0; i < 6; i++) await L6.ag.askLazy(QS[0], OPT);
  ok(bad <= 4 * Math.max(1, L6.st.bucketOf.size ? 4 : 1), `실패한 버킷을 계속 다시 시도함 ${bad}`);
  // 6) U+FEFF(검색용 키워드 줄 표시)가 근거에 나가지 않는다: 모든 공지 x 질문 종류
  const FACETS = ['when', 'who', 'how', 'where', 'contact', 'benefit']; let leak = 0, nEv = 0;
  for (const d of eagerD.corpus.docs) if (d.hb) for (const f of FACETS) {
    const c = eager.card(d, '2026-12-14', '12:00', { facets: [f], kws: ['신청', '안내'] });
    for (const e of c.evidence) { nEv++; if (e.text.indexOf(KD.FEFF) >= 0) leak++; } // 표 형식 공지의 '|' 줄은 정상 근거라 FEFF만 본다
  }
  ok(leak === 0, `키워드 줄이 근거로 나감 ${leak}건`); ok(nEv > 1000, `근거 표본이 너무 적음 ${nEv}`);
  console.log(JSON.stringify({ dir: path.relative(process.cwd(), dir), buckets_total: total, loaded_after_first_question: L2.st.loaded.size, evidence_samples: nEv, pass, fail, fails }, null, 1));
  process.exitCode = fail ? 1 : 0;
})();

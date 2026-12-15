// 질문이 가리키는 구간 이름표 시험: "예선 제출 마감 언제야"처럼 질문에 글의 구간 이름표가 들어 있고 날짜를 묻는 말투이면
// 기본 신청 구간 대신 그 이름표의 구간을 보여 주는지, 이름표 말이 없으면 기존 결과와 같은지 본다.
// 1) 말뭉치의 여러 구간 글 전체에서 구간마다 고유한 이름표 낱말로 물었을 때 그 구간이 나오는지(데이터 기반)
// 2) 이름표 말이 없는 질문, 날짜를 묻지 않는 질문은 기존 카드와 같은지
// 3) 같은 점수의 신청 구간이 여럿일 때(예선 제출·본선 제출) 지금 가장 가까운 구간, 이름표가 없는 질문은 기본 구간
// 실행: node tests/period_pref_test.js
const { check, done } = require('./_mini.js');
const { load, A } = require('./load.js');
const ag = load();
const DAYS = [['2026-12-14', '14:00'], ['2027-01-20', '10:00']];

const GENERIC = new Set(['신청', '접수', '모집', '지원', '응모', '참가', '기간', '기한', '일정', '마감', '마감일', '시작', '종료', '안내', '일시', '날짜', '공지', '공고', '알려줘', '알려', '언제', '언제야', '언제까지', '뭐야', '어떻게', '방법', '현재', '지금', '오늘', '내일', '가능', '가능한', '까지', '부터', '이내', '이후', '이전', '관련', '대한', '대해', '위한', '있는', '없는', '하는', '되는']);   // 구간을 가리키는 낱말이 못 되는 흔한 낱말(구현 LBL_GENERIC과 같은 목록: '관련일정' 이름표의 '관련'처럼 어느 구간에나 붙는 말은 뜻을 가르지 못한다)
const PART = /(?:은|는|이|가|을|를|의|에서|에|도|만|으로|로|까지|부터|야|이야|인가요|인지|요)$/;
const toks = l => String(l || '').replace(/[^가-힣a-zA-Z0-9\s]/g, ' ').split(/\s+/).map(w => w.replace(/(기간|기한|일정|마감일?|일시)$/, '')).filter(w => w.length >= 2 && !GENERIC.has(w));
const poolOf = d => (d.per || []).filter(p => (p.role === 'apply' || p.role === 'event') && p.lc && p.label && p.conf === 'high' && p.form !== 'month' && (p.start || p.end) && p.rel !== 'old');
const isResult = d => A.isResultNotice(d);   // 결과·폐강·명단 공고는 기본 흐름에 맡긴다
const match = (a, b) => a.includes(b) || b.includes(a);
const ASKS_DATE = /(언제|마감|기한|기간|일정|날짜|며칠|몇\s*일|까지|부터|시작|종료|발표)/;   // 날짜를 묻는 말투(시험용 사본)

// 1) 데이터 기반
let docsTested = 0, periodsTested = 0, sameEnd = 0;
for (const d of ag.docs) {
  if (d.kind === 'menu' || !d.hb || !d.per || d.per.length < 2) continue;
  if (/[(\[【]\s*(?:모집|신청|접수|참가)?\s*(?:조기\s*)?마감\s*[)\]】]|(?:모집|신청|접수)\s*마감\s*(?:되었|됐|완료)/.test(d.title || '')) continue;
  if (isResult(d)) continue;
  const pool = poolOf(d);
  if (pool.length < 2) continue;
  let any = false;
  for (const p of pool) {
    const mine = toks(p.label).filter(t => t.replace(PART, '') === t || t.replace(PART, '').length >= 2);
    const ttl = String(d.title || '').replace(/[^가-힣a-zA-Z0-9]/g, '');
    const uniq = mine.filter(t => !ttl.includes(t) && !pool.some(q => q !== p && toks(q.label).some(u => match(u, t))));   // 제목에도 있는 낱말은 글의 주제어라 구간 이름표로 쓰지 않는다
    if (!uniq.length) continue;
    const q = `${uniq[0]} 마감 언제야`;
    for (const [T, hm] of DAYS) {
      const base = ag.card(d, T, hm, {});
      if (base.period && base.status.state === (p.role === 'apply' ? base.status.state : 'event') && ag.statusAt(d, T, hm).period && ag.statusAt(d, T, hm).period.end === p.end && (ag.statusAt(d, T, hm).period.end_time || '') === (p.end_time || '')) { sameEnd++; continue; }   // 기본 구간과 마감일이 같으면 같은 일정이라 기본 결과를 그대로 쓴다
      const c = ag.card(d, T, hm, { q });
      const ok = !!(c.period && c.period.label === p.label);
      check(`${d.id} "${q}" ${T}: 구간 "${p.label}"이 나옴`, ok, `got=${c.period && c.period.label} want=${p.label}`);
      if (ok) {
        const st = c.status.state;
        check(`${d.id} "${q}" ${T}: 상태가 구간 날짜와 맞음`, p.role === 'apply' ? ['open', 'upcoming', 'closed', 'noend'].includes(st) : st === 'event', `state=${st} role=${p.role}`);
        check(`${d.id} "${q}" ${T}: 구간이 여러 개라는 꼬리표가 없음`, !(c.flags || []).some(f => /구간이 여러 개/.test(f)), JSON.stringify(c.flags));
      }
    }
    any = true; periodsTested++;
  }
  if (any) docsTested++;
}
check('데이터 기반 시험이 실제로 돌았다(글 수 30개 이상)', docsTested >= 30, `docs=${docsTested} periods=${periodsTested} 같은마감일건너뜀=${sameEnd}`);

// 2) 이름표 말이 없거나 날짜를 묻지 않으면 기존과 같다
const sample = ag.docs.filter(d => d.kind !== 'menu' && d.hb && d.per && d.per.length >= 2).filter((d, i) => i % 7 === 0).slice(0, 120);
const same = (a, b) => JSON.stringify([a.status, a.period, a.otherPeriods, a.flags]) === JSON.stringify([b.status, b.period, b.otherPeriods, b.flags]);
for (const d of sample) {
  const base = ag.card(d, '2026-12-14', '14:00', {});
  for (const q of ['신청 방법 알려줘', '제출 서류 뭐야', '언제까지야 알려줘', '마감 언제야', '신청 자격이 뭐야', '이거 어디서 해']) {
    check(`${d.id} "${q}": 기존 카드와 같음`, same(base, ag.card(d, '2026-12-14', '14:00', { q })), '');
  }
  // 날짜를 묻지 않는 말투는 이름표 낱말이 있어도 바꾸지 않는다
  const pool = poolOf(d);
  for (const p of pool.slice(0, 2)) {
    const t = toks(p.label).find(x => !ASKS_DATE.test(x));
    if (!t || ASKS_DATE.test(`${t} 서류 뭐야`)) continue;
    check(`${d.id} "${t} 서류 뭐야": 날짜를 묻지 않으면 기존 카드와 같음`, same(base, ag.card(d, '2026-12-14', '14:00', { q: `${t} 서류 뭐야` })), '');
  }
}

// 3) AI Builders 공고(n11579): 질문 끝까지 흐름 확인
const AB = ag.docs.find(d => d.id === 'n11579');
if (AB) {
  const run = (q, T, hm) => { const r = ag.ask(q, { today: T, hm: hm || '10:00' }); return { r, c: (r.cards || [])[0] }; };
  let x = run('AI Builders 예선 제출 마감 언제야', '2026-12-20');
  check('AI Builders 예선 제출(12/20): 1위가 이 공고', x.c && x.c.id === 'n11579', JSON.stringify(x.c && x.c.id));
  check('AI Builders 예선 제출(12/20): 구간 이름표 예선 제출', x.c && x.c.period && x.c.period.label === '예선 제출', JSON.stringify(x.c && x.c.period));
  check('AI Builders 예선 제출(12/20): 신청 중 D-21', x.c && x.c.status.state === 'open' && /D-21/.test(x.c.status.label), x.c && x.c.status.label);
  x = run('AI Builders 예선 제출 마감 언제야', '2027-01-11');
  check('AI Builders 예선 제출(1/11 10:00): 마감 1일 지남', x.c && x.c.status.state === 'closed' && /1일 지남/.test(x.c.status.label), x.c && x.c.status.label);
  x = run('AI Builders 예선 제출 마감 언제야', '2027-01-10', '23:30');
  check('AI Builders 예선 제출(1/10 23:30): 신청 중 오늘 마감', x.c && x.c.status.state === 'open' && /오늘 마감/.test(x.c.status.label), x.c && x.c.status.label);
  x = run('AI Builders 본선 제출 기한', '2026-12-20');
  check('AI Builders 본선 제출: 구간 이름표 본선 제출, 신청 중 D-42', x.c && x.c.period && x.c.period.label === '본선 제출' && /D-42/.test(x.c.status.label), x.c && JSON.stringify([x.c.period, x.c.status.label]));
  x = run('AI Builders 제출 마감 언제야', '2026-12-20');
  check('AI Builders 제출 마감: 같은 점수면 가장 가까운 신청형(예선 제출)', x.c && x.c.id === 'n11579' && x.c.period && x.c.period.label === '예선 제출', x.c && JSON.stringify(x.c.period));
  x = run('AI Builders 사전신청 마감', '2026-12-20');
  check('AI Builders 사전신청: 마감 2일 지남', x.c && x.c.period && x.c.period.label === '사전신청' && /2일 지남/.test(x.c.status.label), x.c && JSON.stringify([x.c.period, x.c.status.label]));
  x = run('AI Builders 예선 일정 알려줘', '2026-12-14');
  check('AI Builders 예선 일정: 예선 이름표가 붙은 신청 구간은 예선 제출 하나뿐이면 그 구간(발표평가·결과발표는 신청·행사 구간이 아니라 후보에서 뺌)', x.c && x.c.period && x.c.period.label === '예선 제출', x.c && JSON.stringify(x.c.period));
  x = run('AI Builders 예선 결과발표는 언제야', '2026-12-14');
  check('AI Builders 예선 결과발표: 결과 발표 구간이 더 잘 맞으면 신청 구간으로 바꾸지 않음(기본 구간)', x.c && x.c.period && x.c.period.label === '사전신청', x.c && JSON.stringify(x.c.period));
  x = run('AI Builders 발표평가 언제야', '2026-12-14');
  check('AI Builders 발표평가: 기본 구간 유지', x.c && x.c.period && x.c.period.label === '사전신청', x.c && JSON.stringify(x.c.period));
  x = run('AI Builders Challenge 신청 기간 알려줘', '2026-12-20');
  check('AI Builders 신청 기간: 기본 구간(사전신청)', x.c && x.c.period && x.c.period.label === '사전신청', x.c && JSON.stringify(x.c.period));
  const f = ag.ask('그럼 제출 마감은?', { today: '2026-12-20', hm: '10:00', prev: { id: 'n11579' } });
  check('앞 답을 이어 묻는 "그럼 제출 마감은?": 예선 제출 구간', f.follow && f.cards[0].period && f.cards[0].period.label === '예선 제출', JSON.stringify(f.cards && f.cards[0] && f.cards[0].period));
}
console.log(`  범위: 구간 이름표로 확인한 글 ${docsTested}개, 구간 ${periodsTested}개, 기본 구간과 마감일이 같아 건너뜀 ${sameEnd}`);
done('period_pref_test');

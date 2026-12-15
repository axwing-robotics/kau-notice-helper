// 앞 답 이어가기 시험: "그럼 신청 방법은?", "그거 마감 언제야?"처럼 공지 이름 없이 한 가지만 묻는 말은
// 방금 보여 드린 1위 공지에 대한 질문으로 읽고, 새 주제어가 있는 질문은 새 질문으로 읽는지 본다.
// 특정 공지 제목은 쓰지 않는다(첫 질문의 1위 공지를 그대로 이어 받는다).
// 실행: node tests/follow_up_test.js
const { check, done } = require('./_mini.js');
const { load } = require('./load.js');
const ag = load();
const O = { today: '2026-12-14', hm: '14:00' };

// 첫 질문마다 1위 공지를 prev로 넘긴다
const FIRST = ['일반공지에서 현재 신청 가능한 교내 공모전 알려줘', '휴학 신청 언제까지야', '국가장학금 신청 알려줘', '학사공지에서 지금 신청할 수 있는 것', '생활관 모집'];
const FOLLOW = [
  ['그럼 신청 방법은?', 'how'], ['그거 마감 언제야?', 'when'], ['신청 자격이 뭐야?', 'who'], ['문의처 알려줘', 'contact'], ['상금은 얼마야?', 'benefit'],
  ['어디서 신청해?', 'how'], ['마감일은?', 'when'], ['그럼 대상은 누구야', 'who'], ['그러면 연락처는', 'contact'], ['이거 제출 서류 뭐야', 'how'], ['장소가 어디야?', 'where'],
];
const NEW_TOPIC = ['수강신청 언제까지야?', '휴학 방법', '장학금 신청 자격', '공지 알려줘', '일반공지에서 문의처', '이번 주 마감', '다음 달에 시작하는 신청 있어?', '최근에 올라온 공지', '졸업 요건 알려줘'];

for (const f of FIRST) {
  const r1 = ag.ask(f, O);
  const c0 = (r1.cards || [])[0];
  if (!c0 || !/^n\d+$/.test(c0.id)) { check(`첫 질문 "${f}"의 1위가 공지 카드`, false, JSON.stringify(r1.kind)); continue; }
  const prev = { id: c0.id };
  for (const [q, facet] of FOLLOW) {
    const r = ag.ask(q, Object.assign({ prev }, O));
    const tag = `"${f}" -> "${q}"`;
    check(`${tag}: 앞 공지를 이어감`, r.follow === true && r.kind === 'found' && r.cards.length === 1 && r.cards[0].id === c0.id, `kind=${r.kind} follow=${r.follow} top=${r.cards && r.cards[0] && r.cards[0].id}`);
    check(`${tag}: 묻는 사실 ${facet}`, (r.intent.facets || []).includes(facet), JSON.stringify(r.intent.facets));
    check(`${tag}: 추적 기록에 이어 읽었다고 적힘`, (r.trace || []).some(t => t.t === '앞 답 이어가기'), JSON.stringify((r.trace || []).map(t => t.t)));
    const r0 = ag.ask(q, O);
    check(`${tag}: 앞 공지가 없으면 이어가지 않음`, !r0.follow, `follow=${r0.follow}`);
  }
  for (const q of NEW_TOPIC) {
    const r = ag.ask(q, Object.assign({ prev }, O));
    check(`${f} 뒤 새 질문 "${q}"는 이어가지 않음`, !r.follow, `follow=${r.follow} top=${r.cards && r.cards[0] && r.cards[0].title}`);
  }
}
// 잘못된 prev는 무시한다(메뉴 id, 없는 id, 문자열 아님, 주입 시도)
for (const bad of [{ id: 'm/menu' }, { id: 'n99999999' }, { id: 123 }, { id: 'n1; drop' }, null, {}, { id: '' }]) {
  const r = ag.ask('그럼 신청 방법은?', Object.assign({ prev: bad }, O));
  check(`잘못된 prev ${JSON.stringify(bad)} 무시`, !r.follow, `follow=${r.follow}`);
}
// 기준일이 달라도 이어 받은 공지의 상태는 그 기준일로 계산한다
{
  const r1 = ag.ask('일반공지에서 현재 신청 가능한 교내 공모전 알려줘', O), id = r1.cards[0].id;
  const a = ag.ask('그거 마감 언제야?', { prev: { id }, today: '2026-12-14', hm: '14:00' });
  const b = ag.ask('그거 마감 언제야?', { prev: { id }, today: '2026-12-19', hm: '14:00' });
  check('같은 공지, 기준일 12/14: 신청 중', /신청 중/.test(a.cards[0].status.label), a.cards[0].status.label);
  check('같은 공지, 기준일 12/19: 마감', /마감/.test(b.cards[0].status.label), b.cards[0].status.label);
}
done('follow_up_test');

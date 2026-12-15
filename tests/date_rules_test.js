// 날짜 구조 규칙 회귀 시험(카드 단위): 변경 전·후 표, '~까지 신청/예약', 날짜 칸 뒤 '접수 마감' 설명, '수강 신청 :' 이름표.
// 말뭉치(prototype/data)를 다시 만든 뒤의 카드가 맞는 신청기간을 보이는지, 그리고 건드리면 안 되는 글이 그대로인지 본다.
// 실행: node tests/date_rules_test.js
const { check, done } = require('./_mini.js');
const { load } = require('./load.js');
const ag = load();
const TODAY = '2026-12-14';
const card = id => { const d = ag.byId.get(id); const st = ag.statusAt(d, TODAY, '12:00'); const p = st.period; return { state: st.state, role: p && p.role, start: p && p.start, end: p && p.end, st: p && p.start_time, et: p && p.end_time, label: p && p.label }; };
const show = c => JSON.stringify(c);

// 1. 새 규칙으로 맞게 읽혀야 하는 카드
const GOOD = [
  ['변경 전후 표(접수기간 연장): 변경 후 마감', 'n11147', { role: 'apply', end: '2026-09-09' }],
  ['날짜 칸 뒤 "접수 마감" 설명: 참가 신청 마감', 'n11098', { role: 'apply', end: '2026-09-15' }],
  ['까지 + 사전예약: 신청 마감', 'n11436', { role: 'apply', end: '2026-11-30' }],
  ['까지 + 신청(시각): 신청 마감 23:45', 'n11118', { role: 'apply', end: '2026-12-17', et: '23:45', state: 'open' }],
  ['같은 문서 틀(가정폭력 예방교육)', 'n11119', { role: 'apply', end: '2026-12-17', et: '23:45', state: 'open' }],
  ['수강 신청 이름표: 오리엔테이션 안내', 'n10198', { role: 'apply', start: '2026-02-24', end: '2026-02-25', st: '14:00', et: '16:00' }],
  ['수강신청 이름표: 오리엔테이션 안내(전년)', 'n8830', { role: 'apply', start: '2025-02-25', end: '2025-02-26' }],
  ['수강신청 이름표: 오리엔테이션 안내(전전년)', 'n7680', { role: 'apply', start: '2024-02-27', end: '2024-02-28' }],
  ['까지 재신청 범위', 'n10355', { role: 'apply', start: '2026-03-17', end: '2026-03-22' }],
  ['날짜 뒤 "참가 신청 접수 (10/19까지 신청가능)"', 'n9719', { role: 'apply', end: '2025-10-19' }],
  ['재연장 표는 변경 후(9.20)', 'n11163', { role: 'apply', end: '2026-09-20' }],
  ['라벨 첫 글자 보존(사전신청 -> 전신청 방지)', 'n11579', { role: 'apply', end: '2026-12-18', label: '사전신청' }],
  ['라벨 첫 글자 보존(사물함 추가 신청기간)', 'n10294', { role: 'apply', end: '2026-03-27', label: '사물함 추가 신청기간' }],
];
for (const [name, id, want] of GOOD) {
  const c = card(id);
  check(name + ' (' + id + ')', Object.entries(want).every(([k, v]) => c[k] === v), show(c));
}
// 2. 바뀌면 안 되는 카드(규칙이 넓어져 다른 구간을 밀어내면 실패)
const SAME = [
  ['휴학 신청: 신청기간 구간이 그대로(4주선 인터넷신청 날짜가 밀어내지 않는다)', 'n11553', { start: '2027-02-10', end: '2027-05-10' }],
  ['인권실태조사: 조사기간 구간이 그대로', 'n11386', { start: '2026-10-26', end: '2026-11-30' }],
  ['사회봉사 공모: 접수기간 그대로(결과보고서 제출일은 신청이 아니다)', 'n9649', { start: '2025-09-16', end: '2025-09-25' }],
  ['청년 문화예술패스: 신청 구간 그대로(지원금 회수 문구는 신청 마감이 아니다)', 'n10343', { start: '2026-02-25', end: '2026-06-30' }],
  ['이수증 수령 안내: 지난 신청 구간("신청 받았던")을 신청 카드로 올리지 않는다', 'n10423', { state: 'event' }],
];
for (const [name, id, want] of SAME) {
  const c = card(id);
  check(name + ' (' + id + ')', Object.entries(want).every(([k, v]) => c[k] === v), show(c));
}
done('date_rules_test');

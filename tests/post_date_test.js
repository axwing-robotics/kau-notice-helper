// 게시일 기준 질문 시험: "이번 주에 올라온 학사공지", "최근에 올라온 일반공지 3개", "어제 올라온 공지", "가장 최신 장학공지".
// 신청 상태가 아니라 '올라온 날짜'로 거르고 최신순으로 보여 주는지, 기준일 이후 글을 넣지 않는지,
// 신청 가능·마감 질문이 게시일 질문으로 잘못 읽히지 않는지 본다. 특정 공지 제목은 쓰지 않는다(말뭉치 전체에서 계산한 값과 비교).
// 실행: node tests/post_date_test.js
const { check, done } = require('./_mini.js');
const { load } = require('./load.js');
const ag = load();
const dnum = s => Math.floor(Date.parse(s + 'T00:00:00Z') / 864e5);
const DAYS = ['2026-12-14', '2026-12-08', '2026-11-18', '2026-10-15', '2027-01-20'];
const BOARDS = ['', '일반공지', '학사공지', '장학/대출공지', '행사공지'];
const notices = ag.docs.filter(d => d.kind === undefined || d.kind === 'notice');

// 기준일 T에서 게시일 구간(엔진과 따로 계산한 값)
function win(code, T) {
  const dt = new Date(T * 864e5), y = dt.getUTCFullYear(), m = dt.getUTCMonth(), dow = dt.getUTCDay(), monOff = dow === 0 ? -6 : 1 - dow;
  if (code === 'today') return [T, T];
  if (code === 'yesterday') return [T - 1, T - 1];
  if (code === 'week') return [T + monOff, T];
  if (code === 'last_week') return [T + monOff - 7, T + monOff - 1];
  if (code === 'month') return [Math.floor(Date.UTC(y, m, 1) / 864e5), T];
  if (code === 'last_month') return [Math.floor(Date.UTC(y, m - 1, 1) / 864e5), Math.floor(Date.UTC(y, m, 0) / 864e5)];
  if (code === 'd:7') return [T - 6, T];
  if (code === 'ago:3') return [T - 3, T - 3];
  return null;
}
const PHRASES = [
  ['{b}이번 주에 올라온 공지 알려줘', 'week'],
  ['{b}어제 올라온 공지', 'yesterday'],
  ['{b}오늘 올라온 공지 있어?', 'today'],
  ['{b}지난주에 올라온 공지', 'last_week'],
  ['{b}이번 달에 올라온 공지', 'month'],
  ['{b}지난달에 올라온 공지 알려줘', 'last_month'],
  ['{b}최근 일주일 동안 올라온 공지', 'd:7'],
  ['{b}3일 전에 올라온 공지', 'ago:3'],
  ['{b}최근에 올라온 공지', 'latest'],
  ['{b}가장 최신 공지', 'latest'],
];

for (const day of DAYS) {
  const T = dnum(day);
  for (const b of BOARDS) {
    const bp = b ? b.replace('/대출', '') + '에서 ' : '';   // "장학공지에서"처럼 말한다
    const bname = b;
    for (const [tpl, code] of PHRASES) {
      const q = tpl.replace('{b}', bp);
      const r = ag.ask(q, { today: day, hm: '14:00' });
      const it = r.intent || {};
      const tag = `${day} "${q}"`;
      check(`${tag}: 게시일 질문으로 읽음(${code})`, it.post === code, `post=${it.post} time=${it.time}`);
      check(`${tag}: 주제로 새는 말 없음`, !(it.topic || '').length, `topic="${it.topic}"`);
      check(`${tag}: 게시판 ${bname || '전체'}`, (it.board || '') === bname, `board=${it.board}`);
      const w = win(code, T);
      const oracle = notices.filter(d => d.date && dnum(d.date) <= T && (!bname || d.board === bname) && (!w || (dnum(d.date) >= w[0] && dnum(d.date) <= w[1])));
      const cards = r.cards || [];
      if (oracle.length) {
        check(`${tag}: 목록(list)`, r.kind === 'list', `kind=${r.kind}`);
        const maxDate = oracle.reduce((m, d) => d.date > m ? d.date : m, '');
        check(`${tag}: 첫 글이 가장 최근 게시일(${maxDate})`, cards.length && cards[0].date === maxDate, `first=${cards[0] && cards[0].date}`);
        check(`${tag}: 날짜 내림차순`, cards.every((c, i) => i === 0 || cards[i - 1].date >= c.date), cards.map(c => c.date).join(','));
        check(`${tag}: 기준일 이후 글 없음`, cards.every(c => dnum(c.date) <= T), cards.map(c => c.date).join(','));
        if (w) check(`${tag}: 기간 안의 글만`, cards.every(c => dnum(c.date) >= w[0] && dnum(c.date) <= w[1]), cards.map(c => c.date).join(','));
        if (bname) check(`${tag}: 게시판 일치`, cards.every(c => c.board === bname), cards.map(c => c.board).join(','));
        check(`${tag}: 건수(보인 것+더 있음)가 실제 글 수를 넘지 않음`, !w || cards.length + (r.more || 0) <= oracle.length, `shown=${cards.length}+${r.more} oracle=${oracle.length}`);
      } else {
        check(`${tag}: 글이 없으면 list0`, r.kind === 'list0', `kind=${r.kind}`);
        check(`${tag}: 없다고 말함`, /없어요|찾지 못했어요/.test(r.answer || ''), r.answer);
        const before = notices.filter(d => d.date && dnum(d.date) <= T && (!bname || d.board === bname));
        if (before.length) check(`${tag}: 가장 최근 글을 대신 보여 줌`, (r.latestCards || []).length > 0 && (r.latestCards[0].date <= (before.reduce((m, d) => d.date > m ? d.date : m, ''))), JSON.stringify((r.latestCards || []).map(c => c.date)));
      }
    }
  }
}

// 개수 제한
for (const [q, n] of [['최근에 올라온 일반공지 3개', 3], ['최근 올라온 학사공지 2건', 2], ['가장 최신 장학공지 한 개', 1]]) {
  const r = ag.ask(q, { today: '2026-12-14', hm: '14:00' });
  check(`개수 제한 "${q}" = ${n}`, (r.cards || []).length === n, `cards=${(r.cards || []).length}`);
}
// 주제 + 게시일
{
  const r = ag.ask('이번 달에 올라온 휴학 공지', { today: '2026-12-14', hm: '14:00' });
  check('주제 + 게시일: 주제가 휴학', (r.intent || {}).topic === '휴학', JSON.stringify(r.intent));
  check('주제 + 게시일: 카드가 게시일 구간 안', (r.cards || []).every(c => c.date >= '2026-12-01' && c.date <= '2026-12-14'), JSON.stringify((r.cards || []).map(c => c.date)));
}
// 게시일 질문으로 읽으면 안 되는 질문(신청 가능·마감·일반 검색)
for (const q of ['일반공지에서 현재 신청 가능한 교내 공모전 알려줘', '이번 주 신청 가능한 공지', '이번 주에 마감되는 공지 알려줘', '오늘 마감인 공지 있어?', '최근 개정된 학칙 알려줘', '최신 졸업요건 알려줘', '휴학 신청 언제까지야', '학사공지에서 이번 학기 수강신청 일정', '다음 달에 시작하는 신청 있어?']) {
  const r = ag.ask(q, { today: '2026-12-14', hm: '14:00' });
  check(`게시일 질문이 아님: "${q}"`, !((r.intent || {}).post), `post=${(r.intent || {}).post}`);
}
// 기준일(asof)을 과거로 두면 그 뒤에 올라온 글은 보이지 않는다
{
  const r = ag.ask('최근에 올라온 공지', { today: '2026-10-15', hm: '14:00' });
  check('과거 기준일: 이후 게시글 제외', (r.cards || []).length && (r.cards || []).every(c => c.date <= '2026-10-15'), JSON.stringify((r.cards || []).map(c => c.date)));
}
done('post_date_test');

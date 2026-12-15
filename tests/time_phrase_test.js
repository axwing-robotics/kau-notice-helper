// 시간 표현 해석 시험: 학생이 자주 쓰는 시간 말투가 '주제'로 새지 않고 올바른 기간으로 읽히는지 본다.
// - '이번 주에 마감되는', '오늘 중으로 마감되는', '모레 마감', '다음 달에 시작하는' 같은 말에서
//   조사·동사 조각("에 마감되")이 주제로 남아 결과가 0건이 되던 문제를 막는다.
// - 특정 공지 제목·정답 문장을 쓰지 않는다. 해석한 기간 코드, 남은 주제 말, 카드 날짜가 기간 안에 드는지만 본다.
// 실행: node tests/time_phrase_test.js
const { check, done } = require('./_mini.js');
const { load } = require('./load.js');
const ag = load();
const dnum = s => Math.floor(Date.parse(s + 'T00:00:00Z') / 864e5);
const DAYS = ['2026-12-14', '2026-10-15', '2026-11-18', '2027-01-20', '2026-09-15'];

// [질문, 기대 기간 코드, 기대 시간 조건]
const CASES = [
  ['이번 주에 마감되는 공지 알려줘', 'week', 'soon'],
  ['이번 주에 마감하는 신청 뭐 있어', 'week', 'soon'],
  ['이번주에 마감인 거 알려줘', 'week', 'soon'],
  ['금주에 마감되는 것', 'week', 'soon'],
  ['이번 주 안에 마감되는 공지', 'week', 'soon'],
  ['이번 주중에 마감되는 신청', 'week', 'soon'],
  ['이번 주에는 마감되는 공지 있어?', 'week', 'soon'],
  ['이번 달에 끝나는 공지', 'month', 'soon'],
  ['이번 달에 마감되는 공지 알려줘', 'month', 'soon'],
  ['오늘 마감인 공지 있어?', 'today', 'soon'],
  ['오늘 중으로 마감되는 거', 'today', 'soon'],
  ['오늘 안으로 마감인 공지', 'today', 'soon'],
  ['내일 마감되는 공지', 'tomorrow', 'soon'],
  ['내일에 마감되는 공지', 'tomorrow', 'soon'],
  ['모레 마감되는 신청', 'day2', 'soon'],
  ['내일모레 마감하는 공지', 'day2', 'soon'],
  ['다음 주에 마감되는 공지', 'next_week', 'soon'],
  ['다음 달에 시작하는 신청 있어?', 'next_month', 'upcoming'],
  ['다음달에 신청 시작하는 공지 알려줘', 'next_month', 'upcoming'],
  ['다음 달 마감되는 공지', 'next_month', 'soon'],
  ['내달에 마감하는 신청', 'next_month', 'soon'],
  ['학사공지에서 이번 주에 마감되는 거', 'week', 'soon'],
  ['이번 주 행사 알려줘', 'week', 'event'],
  ['오늘 열리는 행사 있어?', 'today', 'event'],
  ['현재 진행 중인 행사 알려줘', 'today', 'event'],
  ['내일 열리는 행사', 'tomorrow', 'event'],
  ['다음 주에 열리는 행사', 'next_week', 'event'],
  ['행사공지에서 다음 달 행사', 'next_month', 'event'],
  ['12월 10일에 열리는 행사', 'day:12-10', 'event'],
  ['다가오는 행사 알려줘', 'ahead', 'event'],
  ['이번 달 특강 일정', 'month', 'event'],
  ['12월 18일에 마감되는 공지', 'day:12-18', 'soon'],
  ['12월 18일 마감인 거 알려줘', 'day:12-18', 'soon'],
  ['1월 5일에 마감하는 신청', 'day:01-05', 'soon'],
  ['1월 11일에 신청 시작하는 거', 'day:01-11', 'upcoming'],
  ['1월에 신청 시작하는 공지', 'month:1', 'upcoming'],
  ['3월에 시작하는 신청', 'month:3', 'upcoming'],
  ['학사공지에서 다음 달에 시작하는 신청', 'next_month', 'upcoming'],
];
// 주제로 남으면 안 되는 말(시간 말투 조각)
const LEAK = /(^|\s)(에|에는|중으로|안으로|중에|안에)(\s|$)|마감|종료|끝나|모레|내일|오늘|이번|다음|내달|시작/;

const mon = (d, add) => { const t = new Date(dnum(d) * 864e5); const y = t.getUTCFullYear(), m = t.getUTCMonth() + add; return [Math.floor(Date.UTC(y, m, 1) / 864e5), Math.floor(Date.UTC(y, m + 1, 0) / 864e5)]; };

for (const day of DAYS) {
  for (const [q, win, time] of CASES) {
    const r = ag.ask(q, { today: day, hm: '14:00' });
    const it = r.intent || {};
    const tag = `${day} "${q}"`;
    check(`${tag}: 기간 ${win}`, it.win === win, `win=${it.win} time=${it.time}`);
    check(`${tag}: 시간 조건 ${time}`, it.time === time, `time=${it.time}`);
    check(`${tag}: 주제에 시간 말투 조각이 남지 않음`, !LEAK.test(it.topic || '') && (/특강/.test(q) || !(it.topic || '').length), `topic="${it.topic}"`);
    check(`${tag}: 답 종류가 목록(결과 있음 또는 없음 안내)`, r.kind === 'list' || r.kind === 'list0', `kind=${r.kind}`);
    // 카드 날짜가 해석한 기간 안에 드는지
    const w = r.window;
    if (w && r.kind === 'list') {
      for (const c of r.cards || []) {
        const d = ag.byId.get(c.id); if (!d) continue;
        const st = ag.statusAt(d, day, '14:00'), p = st.period || {};
        if (time === 'soon') {
          const e = p.end ? dnum(p.end) : null;
          check(`${tag}: 카드 마감이 기간 안 (${c.id})`, e != null && e >= Math.max(dnum(day), w.a) && e <= w.b, `end=${p.end} 기간=${w.start}~${w.end}`);
        } else if (time === 'event') {
          const a = p.start ? dnum(p.start) : null, b = p.end ? dnum(p.end) : a;
          check(`${tag}: 행사 날짜가 기간과 겹침 (${c.id})`, st.state === 'event' && a != null && b >= w.a && a <= w.b, `state=${st.state} 행사=${p.start}~${p.end} 기간=${w.start}~${w.end}`);
        } else if (time === 'upcoming') {
          const s = p.start ? dnum(p.start) : null;
          check(`${tag}: 카드 시작이 기간 안 (${c.id})`, s != null && s >= w.a && s <= w.b, `start=${p.start} 기간=${w.start}~${w.end}`);
        }
      }
    }
    if (win === 'next_month') {
      const [a, b] = mon(day, 1);
      check(`${tag}: 다음 달 범위 ${a}~${b}`, w && w.a === a && w.b === b, JSON.stringify(w));
    }
    if (win === 'tomorrow' && time === 'event') check(`${tag}: 행사 '내일'은 그날 하루`, w && w.a === dnum(day) + 1 && w.b === dnum(day) + 1, JSON.stringify(w));
    if (win === 'day2') check(`${tag}: 모레는 기준일 포함 3일 창`, w && w.a === dnum(day) && w.b === dnum(day) + 2, JSON.stringify(w));
  }
}
done('time_phrase_test');

// node tests/notice_date_test.js: 실제 공지나 서버 없이 화면의 날짜만 확인한다.
// 도우미 창은 '언제까지, 며칠 남음'으로 쓰고, 학교 게시판 예시는 날짜와 시각을 그대로 적는다.
'use strict';
const { openScreen } = require('./_screen');
const { check, done } = require('./_mini');
const offline = () => ({ ok: false, status: 404 });
const fixture = {
  id: 'demo1', title: '합성 자료', name: '합성 자료', board: '일반공지', dept: '시험 부서', norm: '합성자료',
  date: '2028-12-23', state: 'open', start: '2028-12-24', beg: '09:00', end: '2029-01-01', tm: '18:00',
  periods: [], label: '신청 기간', at: [], quote: '신청 방법: 12월 28일 이후 양식 작성',
};

(async () => {
  const s = await openScreen({ search: '?asof=2028-12-29&hm=12:30', grab: offline });
  s.run(`loaded = true; loadError = false; archive.push(0); saved.add(0); filterSort = 'new'`);
  const read = expr => s.text(s.run(expr)).replace(/\s+/g, ' ').trim();
  const put = (patch = {}) => s.run(`docs[0] = ${JSON.stringify({ ...fixture, ...patch })}`);
  const row = (patch = {}, scope = '') => (put(patch), read(`record(0, '${scope}')`));
  const board = (patch = {}) => (put(patch), read('siteRows()'));
  const verify = (name, actual, expected, exclude) =>
    check(name, expected.test(actual) && (!exclude || !exclude.test(actual)), actual);
  const odd = /D-|D--|NaN|undefined|null|Invalid/;
  const future = /1월 1일 월요일 오후 6시까지 3일 남음/;
  const post = /12월 23일 게시/;

  // ───────── 도우미 창 ─────────
  verify('해를 넘겨도 날짜 차이는 3일', row(), future, odd);
  verify('저장함도 같은 글', read('savedView()'), future, odd);
  verify('최신순은 올라온 날이 앞, 남은 날은 옆', read('findView()'), /합성 자료 12월 23일 게시 3일 남음/, odd);
  verify('최신순에 게시일은 한 번만', read('findView()'), post, /게시.*게시.*게시/);
  verify('질문 화면', read('contextView(0)'), /1월 1일 월요일 오후 6시까지/, odd);
  verify('요약은 남은 날을 크게, 기간은 시작과 끝을 함께', read('articleView(0, docs[0])'), /합성 자료, 3일 남았어요 1월 1일 월요일 오후 6시까지 신청 기간 12월 24일 09:00 ~ 2029년 1월 1일 18:00/, odd);
  verify('오늘의 미래 시각', row({ end: '2028-12-29' }), /12월 29일 금요일 오후 6시까지 오늘 마감/);
  verify('마감 시각과 같은 분', row({ end: '2028-12-29', tm: '12:30' }), /오후 12시 30분까지 오늘 마감/);
  verify('마감 시각 직후', row({ end: '2028-12-29', tm: '12:29' }), /12월 29일 마감/, /남음|까지|오늘/);
  verify('시각이 없으면 당일 유효', row({ end: '2028-12-29', tm: '' }), /12월 29일 금요일까지 오늘 마감/);
  verify('한 자리 시각도 분 단위로 비교', row({ end: '2028-12-29', tm: '9:00' }), /12월 29일 마감/, /남음|까지|오늘/);
  verify('자정 무렵 마감은 그날까지로만', row({ tm: '23:59' }), /1월 1일 월요일까지 3일 남음/, /11시|59분/);
  verify('어제 마감', row({ end: '2028-12-28', tm: '23:59' }), /12월 28일 마감/, /남음|까지/);
  verify('조기 마감 상태 우선', row({ state: 'closed' }), /1월 1일 마감/, /남음|까지/);
  verify('신청 예정은 시작과 마감을 함께, 남은 날은 시작까지', row({ state: 'upcoming', start: '2028-12-30' }), /12월 30일부터 1월 1일까지 내일 시작/, /남음/);
  verify('오늘 신청 시작 전', row({ state: 'upcoming', start: '2028-12-29', beg: '12:31' }), /12월 29일부터 1월 1일까지 오늘 시작/, /남음/);
  verify('시작하는 분부터 마감일까지', row({ state: 'upcoming', start: '2028-12-29', beg: '12:30' }), future);
  verify('마감 달력에서는 마감 시각', row({}, 'end'), /합성 자료 오후 6시까지 3일 남음/);
  verify('시작 달력에는 남은 일수를 붙이지 않음', row({}, 'start'), /합성 자료 오전 9시부터$/, /남음|마감/);
  verify('시작일만 있는 신청', row({ state: 'upcoming', start: '2029-01-02', end: '' }), /1월 2일부터 4일 뒤 시작/, /남음|마감|까지/);
  for (const state of ['info', 'result', 'rolling', 'ended']) {
    verify(state + '는 딸린 행사일과 게시일을 마감으로 쓰지 않음', row({ state }), post, /남음|마감|까지|1월 1일/);
  }
  verify('끝나는 날이 없을 때 게시일에 남은 날 표시 안 함', row({ start: '', end: '' }), /신청 중 · 12월 23일 게시/, /남음|마감/);
  verify('잘못된 날짜로 일수 계산 금지', row({ start: '', end: '2029-02-29' }), post, /남음|NaN|마감|29일/);
  verify('잘못된 시각을 HTML로 내보내지 않음', row({ tm: '<img src=x>' }) + s.run('record(0)'), /1월 1일 월요일까지 3일 남음/, /<img/);
  row();
  s.run(`calFrom = ''; calSel = '2028-12-24'; calScope = 'start'; detailKind = 'start'`);
  verify('시작 달력은 시작일만', read('calendarView()'), /12월 24일 일요일 합성 자료 오전 9시부터/, /남음/);
  verify('시작 일정 저장은 마감이 아님', read('eventView(0)'), /신청 시작 12월 24일 일요일 오전 9시/, /남음|신청 마감/);
  s.run(`calSel = '2029-01-01'; calScope = 'end'; detailKind = 'end'`);
  row({ tm: '' });
  verify('마감 시각 없는 일정은 시각 대신 부서', read('calendarView()'), /1월 1일 월요일 합성 자료 시험 부서 3일 남음/, /오[전후] \d|0시|자정/);
  verify('시각이 없으면 하루 일정이라고 알림', read('eventView(0)'), /신청 마감 1월 1일 월요일 시각이 적혀 있지 않아 하루 일정으로 넣어요/, /오[전후] \d/);
  row();
  verify('마감 달력의 남은 일수', read('calendarView()'), /1월 1일 월요일 합성 자료 오후 6시까지 3일 남음/, odd);
  verify('마감 일정 저장 화면도 같은 날과 시각', read('eventView(0)'), /신청 마감 1월 1일 월요일 오후 6시/, odd);
  row({ end: '2028-12-29', tm: '12:29' });
  s.run(`calSel = '2028-12-29'`);
  verify('시각을 넘긴 일정을 다시 저장하도록 안내하지 않음', read('calendarView()') + read('articleView(0, docs[0])'), /신청이 끝났어요/, /남음|달력에 추가|오늘 마감/);
  row({ periods: [['1차 신청', '2028-12-01', '2028-12-05'], ['2차 신청', fixture.start, fixture.end, fixture.beg, fixture.tm]] });
  verify('회차 표시와 지금 회차의 마감 구분', read('articleView(0, docs[0])'), /3일 남았어요.*1차: .*12월 5일.*2차: .*1월 1일/, odd);
  row();
  verify('발췌 원문은 치환하지 않음', read('sourceView(0, docs[0])'), /12월 28일 이후 양식 작성/);
  verify('일반 답변의 기간 문구 유지', s.run('fieldParts(docs[0], 0)[0].text'), /12월 24일 09:00 ~ 2029년 1월 1일 18:00/, /남음/);

  // ───────── 학교 게시판 예시 ─────────
  const dated = /마감일 2029\.01\.01 18:00 D-3/;
  const posted = /게시 2028\.12\.23/;
  verify('게시판 목록의 마감 표기', board(), dated, /D-0\b|D--|NaN/);
  verify('게시판 글은 시작과 마감을 따로', read('siteArticle(0)'), /신청 시작 2028\.12\.24 09:00 마감일 2029\.01\.01 18:00 D-3/);
  verify('게시판: 마감 시각과 같은 분', board({ end: '2028-12-29', tm: '12:30' }), /12:30 D-day/);
  verify('게시판: 마감 시각 직후', board({ end: '2028-12-29', tm: '12:29' }), /마감 2028\.12\.29 12:29/, /D-/);
  verify('게시판: 신청 예정은 시작과 마감을 구별', board({ state: 'upcoming', start: '2028-12-30' }), /신청 시작 2028\.12\.30 09:00 마감일 2029\.01\.01 18:00 D-3/, /D-1\b/);
  verify('게시판: 신청 공지가 아니면 게시일만', board({ state: 'info' }), posted, /D-|마감/);
  verify('게시판: 회차마다 따로, 남은 일수는 한 번', (put({ periods: [['1차 신청', '2028-12-01', '2028-12-05'], ['2차 신청', fixture.start, fixture.end, fixture.beg, fixture.tm]] }), read('siteArticle(0)')), /1차: 2028\.12\.01 ~ 2028\.12\.05 2차: 신청 시작 .* 18:00 D-3/, /D-3.*D-3/);

  // ───────── 한국 시각의 자정 ─────────
  const realClock = await openScreen({ grab: offline });
  const at = iso => realClock.text(realClock.run(`Date.now = () => Date.parse('${iso}'); docs[0] = ${JSON.stringify({ ...fixture, start: '', end: '2028-03-01', tm: '' })}; record(0)`));
  verify('한국 자정 전 윤일 포함', at('2028-02-28T14:59:59Z'), /3월 1일 수요일까지\s*2일 남음/);
  verify('한국 자정 후 윤일', at('2028-02-28T15:00:00Z'), /3월 1일 수요일까지\s*내일 마감/);
  verify('한국 시각 마감 당일', at('2028-02-29T15:00:00Z'), /3월 1일 수요일까지\s*오늘 마감/);
  verify('한국 시각 다음 날', at('2028-03-01T15:00:00Z'), /3월 1일 마감/, /남음|까지/);
  done('notice_date_test');
})().catch(e => { console.error(e); process.exitCode = 1; });

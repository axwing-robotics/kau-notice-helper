// node tests/notice_date_test.js: 실제 공지나 서버 없이 화면의 날짜만 확인한다.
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
  const read = expr => s.text(s.run(expr));
  const row = (patch = {}, scope = '') => {
    s.run(`docs[0] = ${JSON.stringify({ ...fixture, ...patch })}`);
    return read(`record(0, '${scope}')`);
  };
  const verify = (name, actual, expected, exclude) =>
    check(name, expected.test(actual) && (!exclude || !exclude.test(actual)), actual);
  const future = /마감일 2029\.01\.01 18:00 D-3/;
  const post = /게시 2028\.12\.23/;
  const mixed = /\d월\s*\d+일(?:까지|부터)|D-0\b|D--|NaN/;
  verify('해를 넘겨도 날짜 차이는 3일', row(), future, mixed);
  for (const view of ['siteRows()', 'savedView()', 'findView()', 'contextView(0)', 'articleView(0, docs[0])', 'siteArticle(0)', 'prepView(0, docs[0])']) {
    verify(view + ' 마감 표기', read(view), future, mixed);
  }
  verify('요약은 시작과 마감을 별도 표시', read('articleView(0, docs[0])'), /신청 시작 2028\.12\.24 09:00 마감일 2029\.01\.01 18:00 D-3/);
  verify('최신순 게시일은 부서 옆에 한 번만', read('findView()'), /시험 부서 · 게시 2028\.12\.23/, /게시 2028\.12\.23.*게시 2028\.12\.23/);
  verify('오늘의 미래 시각', row({ end: '2028-12-29' }), /18:00 D-day/);
  verify('마감 시각과 같은 분', row({ end: '2028-12-29', tm: '12:30' }), /12:30 D-day/);
  verify('마감 시각 직후', row({ end: '2028-12-29', tm: '12:29' }), /마감 2028\.12\.29 12:29/, /D-/);
  verify('시각이 없으면 당일 유효', row({ end: '2028-12-29', tm: '' }), /2028\.12\.29 D-day/);
  verify('한 자리 시각도 분 단위로 비교', row({ end: '2028-12-29', tm: '9:00' }), /마감 2028\.12\.29 09:00/, /D-/);
  verify('어제 마감', row({ end: '2028-12-28', tm: '23:59' }), /마감 2028\.12\.28/, /D-/);
  verify('조기 마감 상태 우선', row({ state: 'closed' }), /마감 2029\.01\.01/, /D-/);
  verify('신청 예정은 시작과 마감을 구별한다', row({ state: 'upcoming', start: '2028-12-30' }), /신청 시작 2028\.12\.30 09:00 마감일 2029\.01\.01 18:00 D-3/, /D-1\b/);
  verify('오늘 신청 시작 전', row({ state: 'upcoming', start: '2028-12-29', beg: '12:31' }), /신청 시작 2028\.12\.29 12:31 마감일 2029\.01\.01 18:00 D-3/, /D-day/);
  verify('시작하는 분부터 마감일까지', row({ state: 'upcoming', start: '2028-12-29', beg: '12:30' }), future);
  verify('신청 예정이어도 마감 달력에서는 실제 끝날까지 계산', row({ state: 'upcoming', start: '2028-12-30' }, 'end'), future);
  verify('마감이 있어도 시작 달력에는 남은 일수를 붙이지 않음', row({}, 'start'), /신청 시작 2028\.12\.24 09:00/, /D-|마감/);
  verify('시작일만 있는 신청', row({ state: 'upcoming', start: '2029-01-02', end: '' }), /신청 시작 2029\.01\.02/, /D-|마감/);
  for (const state of ['info', 'result', 'rolling', 'ended']) {
    verify(state + '는 딸린 행사일과 게시일을 마감으로 쓰지 않음', row({ state }), post, /D-|마감/);
  }
  row({ state: 'info', start: '', end: '' });
  check('게시일만 있는 글의 최신순 중복 방지', (read('findView()').match(/게시 2028\.12\.23/g) || []).length === 1);
  verify('끝나는 날이 없을 때 게시일에 D 표시 안 함', row({ start: '', end: '' }), post, /D-|마감/);
  verify('잘못된 날짜로 일수 계산 금지', row({ start: '', end: '2029-02-29' }), post, /D-|NaN|마감/);
  verify('잘못된 시각을 HTML로 내보내지 않음', row({ tm: '<img src=x>' }) + s.run('record(0)'), /D-3/, /<img/);
  row();
  s.run(`calMonth = '2028-12'; calSel = 24; calScope = 'start'; detailKind = 'start'`);
  verify('시작 달력은 시작일만', read('calendarView()'), /신청 시작 2028\.12\.24 09:00/, /D-/);
  verify('시작 일정 저장은 마감이 아님', read('eventView(0)'), /2028\.12\.24/, /D-/);
  s.run(`calMonth = '2029-01'; calSel = 1; calScope = 'end'; detailKind = 'end'`);
  row({ tm: '' });
  verify('마감 시각 없는 일정은 시각을 만들어 내지 않음', read('calendarView()'), /2029\.01\.01 D-3 .*시각 미표기/, /00:00|23:59/);
  row();
  verify('마감 달력에만 남은 일수', read('calendarView()'), future);
  verify('마감 일정 저장 화면도 같은 해와 일수', read('eventView(0)'), /2029\.01\.01 .*신청 마감 D-3/);
  row({ end: '2028-12-29', tm: '12:29' });
  s.run(`calMonth = '2028-12'; calSel = 29`);
  verify('시각을 넘긴 일정을 다시 저장하도록 안내하지 않음', read('calendarView()') + read('tools(0)'), /마감 2028\.12\.29 12:29/, /D-|달력에 추가|일정 저장/);
  row({ periods: [['1차 신청', '2028-12-01', '2028-12-05'], ['2차 신청', fixture.start, fixture.end, fixture.beg, fixture.tm]] });
  verify('회차 표시와 해당 마감만 구분', read('articleView(0, docs[0])'), /1차: 2028\.12\.01 ~ 2028\.12\.05 2차: 신청 시작 .* 18:00 D-3/, /D-3.*D-3/);
  row();
  verify('발췌 원문은 치환하지 않음', read('sourceView(0, docs[0])'), /12월 28일 이후 양식 작성/);
  verify('일반 답변의 기간 문구 유지', s.run('fieldParts(docs[0], 0)[0].text'), /12월 24일 09:00 ~ 2029년 1월 1일 18:00/, /D-/);
  const realClock = await openScreen({ grab: offline });
  const at = iso => realClock.text(realClock.run(`Date.now = () => Date.parse('${iso}'); docs[0] = ${JSON.stringify({ ...fixture, start: '', end: '2028-03-01', tm: '' })}; record(0)`));
  verify('한국 자정 전 윤일 포함', at('2028-02-28T14:59:59Z'), /2028\.03\.01 D-2/);
  verify('한국 자정 후 윤일', at('2028-02-28T15:00:00Z'), /2028\.03\.01 D-1/);
  verify('한국 시각 마감 당일', at('2028-02-29T15:00:00Z'), /2028\.03\.01 D-day/);
  verify('한국 시각 다음 날', at('2028-03-01T15:00:00Z'), /마감 2028\.03\.01/, /D-/);
  done('notice_date_test');
})().catch(e => { console.error(e); process.exitCode = 1; });

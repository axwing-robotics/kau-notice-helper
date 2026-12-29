// node tests/notice_date_test.js: 실제 공지나 서버 없이 화면의 날짜만 확인한다.
// 목록에는 '언제까지, D-3 마감'으로 쓰고, 공지 글에서 옮긴 기간은 날짜와 시각을 그대로 적는다.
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
  const verify = (name, actual, expected, exclude) =>
    check(name, expected.test(actual) && (!exclude || !exclude.test(actual)), actual);
  const odd = /D-(?!\d)|D-0|NaN|undefined|null|Invalid/;
  const future = /1월 1일 월요일 오후 6시까지 D-3 마감/;
  const post = /12월 23일 게시/;

  verify('해를 넘겨도 날짜 차이는 3일', row(), future, odd);
  verify('저장함도 같은 글', read('savedView()'), future, odd);
  verify('최신순은 올라온 날이 앞, 남은 날은 옆', read('findView()'), /합성 자료 12월 23일 게시 D-3 마감/, odd);
  verify('최신순에 게시일은 한 번만', read('findView()'), post, /게시.*게시.*게시/);
  verify('질문 화면', read('contextView(0)'), /1월 1일 월요일 오후 6시까지/, odd);
  verify('요약은 남은 날을 크게, 기간은 시작과 끝을 함께', read('articleView(0, docs[0])'), /합성 자료, 3일 남았어요 1월 1일 월요일 오후 6시까지 신청 기간 12월 24일 09:00 ~ 2029년 1월 1일 18:00/, odd);
  verify('오늘의 미래 시각', row({ end: '2028-12-29' }), /12월 29일 금요일 오후 6시까지 오늘 마감/);
  verify('마감 시각과 같은 분', row({ end: '2028-12-29', tm: '12:30' }), /오후 12시 30분까지 오늘 마감/);
  verify('마감 시각 직후', row({ end: '2028-12-29', tm: '12:29' }), /12월 29일 마감/, /남음|D-|까지|오늘/);
  verify('시각이 없으면 당일 유효', row({ end: '2028-12-29', tm: '' }), /12월 29일 금요일까지 오늘 마감/);
  verify('한 자리 시각도 분 단위로 비교', row({ end: '2028-12-29', tm: '9:00' }), /12월 29일 마감/, /남음|D-|까지|오늘/);
  verify('자정 무렵 마감은 그날까지로만', row({ tm: '23:59' }), /1월 1일 월요일까지 D-3 마감/, /11시|59분/);
  verify('어제 마감', row({ end: '2028-12-28', tm: '23:59' }), /12월 28일 마감/, /남음|D-|까지/);
  verify('조기 마감 상태 우선', row({ state: 'closed' }), /1월 1일 마감/, /남음|D-|까지/);
  verify('신청 예정은 시작과 마감을 함께, 남은 날은 시작까지', row({ state: 'upcoming', start: '2028-12-30' }), /12월 30일부터 1월 1일까지 내일 시작/, /남음|D-/);
  verify('오늘 신청 시작 전', row({ state: 'upcoming', start: '2028-12-29', beg: '12:31' }), /오늘 오후 12시 31분부터 1월 1일까지 오늘 시작/, /남음|D-/);
  verify('시작하는 분부터 마감일까지', row({ state: 'upcoming', start: '2028-12-29', beg: '12:30' }), future);
  verify('마감 달력에서는 마감 시각', row({}, 'end'), /합성 자료 오후 6시까지 D-3 마감/);
  verify('시작 달력에는 남은 일수를 붙이지 않음', row({}, 'start'), /합성 자료 오전 9시부터$/, /남음|D-|마감/);
  verify('시작일만 있는 신청', row({ state: 'upcoming', start: '2029-01-02', end: '' }), /1월 2일부터 D-4 시작/, /남음|마감|까지/);
  for (const state of ['info', 'result', 'rolling', 'ended']) {
    verify(state + '는 딸린 행사일과 게시일을 마감으로 쓰지 않음', row({ state }), post, /남음|D-|마감|까지|1월 1일/);
  }
  verify('끝나는 날이 없을 때 게시일에 남은 날 표시 안 함', row({ start: '', end: '' }), /신청 중 · 12월 23일 게시/, /남음|D-|마감/);
  verify('잘못된 날짜로 일수 계산 금지', row({ start: '', end: '2029-02-29' }), post, /남음|D-|NaN|마감|29일/);
  verify('잘못된 시각을 HTML로 내보내지 않음', row({ tm: '<img src=x>' }) + s.run('record(0)'), /1월 1일 월요일까지 D-3 마감/, /<img/);
  row();
  s.run(`calMonth = ''; calSel = '2028-12-24'; calScope = 'start'; detailKind = 'start'`);
  verify('시작 달력은 시작일만', read('calendarView()'), /12월 24일 일요일 합성 자료 오전 9시부터/, /남음|D-/);
  verify('시작 일정 저장은 마감이 아님', read('eventView(0)'), /신청 시작 12월 24일 일요일 오전 9시/, /남음|D-|신청 마감/);
  s.run(`calMonth = '2029-01'; calSel = '2029-01-01'; calScope = 'end'; detailKind = 'end'`);
  row({ tm: '' });
  verify('마감 시각 없는 일정은 시각 대신 부서', read('calendarView()'), /1월 1일 월요일 합성 자료 시험 부서 D-3 마감/, /오[전후] \d|0시|자정/);
  verify('시각이 없으면 하루 일정이라고 알림', read('eventView(0)'), /신청 마감 1월 1일 월요일 시각이 적혀 있지 않아 하루 일정으로 넣어요/, /오[전후] \d/);
  row();
  verify('마감 달력의 남은 일수', read('calendarView()'), /1월 1일 월요일 합성 자료 오후 6시까지 D-3 마감/, odd);
  verify('마감 일정 저장 화면도 같은 날과 시각', read('eventView(0)'), /신청 마감 1월 1일 월요일 오후 6시/, odd);
  row({ end: '2028-12-29', tm: '12:29' });
  s.run(`calMonth = ''; calSel = '2028-12-29'`);
  verify('시각을 넘긴 일정을 다시 저장하도록 안내하지 않음', read('calendarView()') + read('articleView(0, docs[0])'), /신청이 끝났어요/, /남음|D-|달력에 추가|오늘 마감/);
  row({ periods: [['1차 신청', '2028-12-01', '2028-12-05'], ['2차 신청', fixture.start, fixture.end, fixture.beg, fixture.tm]] });
  verify('회차 표시와 지금 회차의 마감 구분', read('articleView(0, docs[0])'), /3일 남았어요.*1차: .*12월 5일.*2차: .*1월 1일/, odd);
  row();
  verify('발췌 원문은 치환하지 않음', read('sourceView(0, docs[0])'), /12월 28일 이후 양식 작성/);
  verify('일반 답변의 기간 문구 유지', s.run('fieldParts(docs[0], 0)[0].text'), /12월 24일 09:00 ~ 2029년 1월 1일 18:00/, /남음|D-/);

  // ───────── 한 달 달력 ─────────
  const calendar = () => s.run('calendarView()'),
    cells = html => (html.match(/<i><\/i>/g) || []).length;
  s.run(`calMonth = calSel = ''; calScope = 'end'; phase = 'agenda'`);
  row();
  check('제목은 몇 년 몇 월', /<h2>2028년 12월<\/h2>/.test(calendar()) && !/주 동안|주 안에/.test(calendar()));
  check('1일이 금요일인 31일짜리 달은 앞에 다섯 칸을 비우고 여섯 줄', cells(calendar()) === 5 && /calgrid six/.test(calendar()) && /calday:2028-12-31/.test(calendar()) && !/calday:2029/.test(calendar()));
  verify('이번 달에 남은 일정이 없으면 오늘', read('calendarView()'), /12월 29일 금요일 이날은 일정이 없어요/);
  check('이번 달에는 오늘 단추가 없음', s.run('todayButton()') === '');
  s.run("actionFor('calmove:1')");
  check('다음 달은 해를 넘겨 2029년 1월', s.run('calMonth') === '2029-01' && /<h2>2029년 1월<\/h2>/.test(calendar()) && !/calgrid six/.test(calendar()) && cells(calendar()) === 1);
  verify('다음 달을 열면 그달 첫 일정이 골라져 있음', read('calendarView()'), /1월 1일 월요일 합성 자료/, odd);
  check('다른 달을 보면 오늘 단추가 나옴', /caltoday/.test(s.run('todayButton()')) && /caltoday/.test(s.run('head()')));
  s.run("actionFor('calmove:1')");
  verify('일정이 없는 앞달', read('calendarView()'), /2029년 2월.*2월에 마감되는 공지가 없어요/);
  s.run("actionFor('calmode:start')");
  verify('시작 기준으로 일정이 없는 앞달', read('calendarView()'), /2월에 신청이 시작되는 공지가 없어요/);
  s.run("actionFor('caltoday')");
  check('오늘을 누르면 이번 달', s.run("calMonth + calSel") === '');
  s.run("actionFor('calmove:-1'); actionFor('calmode:end')");
  verify('일정이 없는 지난달', read('calendarView()'), /2028년 11월.*11월에 마감된 공지가 없어요/);
  s.run("actionFor('calmove:1')");
  check('이번 달로 돌아오면 비워 두어 달이 바뀌어도 따라감', s.run('calMonth') === '');

  // ───────── 한국 시각의 자정 ─────────
  const realClock = await openScreen({ grab: offline });
  const at = iso => realClock.text(realClock.run(`Date.now = () => Date.parse('${iso}'); docs[0] = ${JSON.stringify({ ...fixture, start: '', end: '2028-03-01', tm: '' })}; record(0)`));
  verify('한국 자정 전 윤일 포함', at('2028-02-28T14:59:59Z'), /3월 1일 수요일까지\s*D-2 마감/);
  verify('한국 자정 후 윤일', at('2028-02-28T15:00:00Z'), /3월 1일 수요일까지\s*내일 마감/);
  verify('한국 시각 마감 당일', at('2028-02-29T15:00:00Z'), /3월 1일 수요일까지\s*오늘 마감/);
  verify('한국 시각 다음 날', at('2028-03-01T15:00:00Z'), /3월 1일 마감/, /남음|D-|까지/);
  done('notice_date_test');
})().catch(e => { console.error(e); process.exitCode = 1; });

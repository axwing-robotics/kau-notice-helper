// node tests/find_panel_test.js : 네트워크와 실제 공지 자료를 쓰지 않는 찾기 화면 시험.
'use strict';
const { check, done } = require('./_mini.js');
const { openScreen } = require('./_screen.js');

const day = '2032-06-10';
const row = (id, date, state, end = '', tm = '', board = '일반공지', start = '') =>
  [id, '모형 ' + id, board, date, '실습 부서', '', state, start, end, tm];
// 원자료가 최신순이 아니어도 게시일로 정렬해야 한다. 예정 공지도 마감일로 비교한다.
const rows = [
  row('later', '2029-11-12', 'open', '2032-06-12', '09:30'),
  row('nodate', '2032-06-08', 'info'),
  row('dueOld', '2030-06-10', 'open', day, '12:30', '학사공지'),
  row('early', '2032-06-09', 'closed', '2032-06-13', '10:00'),
  row('dueNew', '2031-05-10', 'open', day, '12:30', '학사공지'),
  row('minute', '2032-02-25', 'open', day, '12:00'),
  row('roll', '2031-06-15', 'rolling'),
  row('past', '2032-06-07', 'open', day, '11:59'),
  row('unknownTime', '2031-03-24', 'open', day),
  row('upcoming', '2029-10-10', 'upcoming', '2032-06-11', '11:00', '일반공지', '2032-06-11'),
  row('ended', '2032-04-11', 'ended', '2032-05-12'),
  row('event', '2032-06-10', 'info', day, '12:01'),
  row('night', '2032-03-23', 'open', day, '23:59'),
  row('noneOpen', '2031-04-21', 'open'),
  row('yesterday', '2031-04-20', 'open', '2032-06-09', '23:59'),
];
const latest = 'event early nodate past ended night minute roll dueNew noneOpen yesterday unknownTime dueOld later upcoming';
const nearest = 'minute dueNew dueOld night unknownTime upcoming later event early nodate past ended roll noneOpen yesterday';
async function fixture(search = `?asof=${day}&hm=12:00`, kept) {
  const s = await openScreen({ search, kept, grab: async () => ({ ok: false, status: 404, body: '{}' }) });
  s.run(`takeRecords(${JSON.stringify(rows)}); loaded = true; loadError = false; actionFor('find')`);
  const act = code => s.run(`actionFor(${JSON.stringify(code)})`);
  const change = (field, value) => s.run(`changeFilter(${JSON.stringify(field)}, ${JSON.stringify(value)})`);
  const type = word => s.run(`$('.lookup input').value = ${JSON.stringify(word)}`);
  const ids = () => s.run("queryIndex().map(j => docAt(j).id).join(' ')");
  const chips = () => [...s.html().matchAll(/data-act="filterRemove:(\w+)"/g)].map(m => m[1]).join(' ');
  return { ...s, act, change, type, ids, chips };
}
async function main() {
  const s = await fixture();
  const { act, change, type, ids, chips, run, html } = s;
  const history = () => JSON.parse(s.store.get('kau:notices:recent') || '[]');
  const first = () => run('JSON.stringify(searches[0])');
  check('닫힌 필터 하나와 검색창, 선택된 최신순', /class="lookup"[^>]*><input type="search"/.test(html()) &&
    /data-act="filters"[^>]*aria-expanded="false" aria-controls="find-filters"/.test(html()) &&
    !/data-field=|filterRemove:/.test(html()) && /data-act="sort:new"[^>]*aria-pressed="true"/.test(html()));
  check('최신순은 원자료 순서가 아니라 게시일 기준', ids() === latest, ids());
  check('첫 화면 10건과 더 보기', (html().match(/class="resultItem"/g) || []).length === 10 && /data-act="moreFind"/.test(html()));
  act('moreFind');
  check('더 보기는 같은 순서로 목록을 늘린다', !/data-act="moreFind"/.test(html()) && ids() === latest);
  act('sort:active');
  check('남은 마감 분, 동률 게시일, 날짜만 있는 기한, 예정, 기한 없는 나머지 순', ids() === nearest, ids());
  check('정렬 적용 시 10건으로 복귀하고 정렬만으로 기록을 만들지 않는다', run('limit') === 10 && !history().length);
  check('선택한 정렬을 표시하고 중복 문장은 없다', /data-act="sort:active"[^>]*aria-pressed="true"[^>]*>마감 임박순/.test(html()) && !/ordernote|신청 중 먼저|공지부터 보여요/.test(html()));
  act('sort:new');
  check('정렬 전환으로 원자료의 순서가 바뀌지 않는다', ids() === latest && run('archive.every((id, i) => id === i)') && !/ordernote/.test(html()));
  type('  모형 실습  ');
  act('filters');
  const label = name => html().includes(`aria-label="${name}"`);
  check('필터 하나 아래 네 조건: 상태와 종류는 단추, 연도는 선택란', ['신청 상태', '공지 종류', '게시 연도', '시작 연도', '종료 연도'].every(label) &&
    (html().match(/<select /g) || []).length === 2 && (html().match(/data-act="pick:status:/g) || []).length === run('Object.keys(STATES).length') &&
    (html().match(/data-act="pick:kind:/g) || []).length === run('BOARDS.length') && /aria-expanded="true"/.test(html()) && /초기화/.test(html()) && /닫기/.test(html()));
  check('적용 단추에 지금 조건의 건수', /data-act="filterApply"[^>]*>15건 보기/.test(html()) && run('applyText()') === '15건 보기');
  act('pick:status:upcoming');
  check('조건을 누르면 건수만 바뀐다', run('applyText()') === '1건 보기' && run('filterDraft.status') === 'upcoming' && ids() === latest);
  act('pick:status:open');
  check('마감일 없이 상시로 받는 공지도 신청 중에 든다', run('applyText()') === '10건 보기' && run('queryIndex(filterDraft).map(j => docAt(j).id)').includes('roll'), run('applyText()'));
  act('pick:status:all');
  change('status', 'open');
  change('kind', '학사공지');
  change('from', '2031');
  change('to', '2030');
  check('종료를 앞당기면 시작도 자동 조정', run('filterDraft.from === "2030" && filterDraft.to === "2030"'));
  change('from', '2032');
  check('시작을 늦추면 종료도 자동 조정', run('filterDraft.from === "2032" && filterDraft.to === "2032"'));
  check('적용하기 전에는 목록, 칩, 기록 불변', ids() === latest && chips() === '' && !history().length);
  act('filterClose');
  check('닫기는 편집만 취소하고 입력 중인 검색어 유지', run('filterDraft === null && $(".lookup input").value.trim() === "모형 실습"') && !history().length && ids() === latest);
  act('filters');
  change('kind', '학사공지');
  change('status', 'open');
  change('from', '2030');
  change('to', '2031');
  act('filterApply');
  check('네 조건, 제목·부서 검색, 게시 연도 양쪽 끝 포함', ids() === 'dueNew dueOld' && run('searchTerm') === '모형 실습' && !/data-field=/.test(html()), ids());
  check('기본값 없는 네 칩과 각각의 접근 가능한 해제 이름', chips() === 'kind status from to' && (html().match(/aria-label="[^"]+ 필터 해제"/g) || []).length === 4);
  check('한 번 적용한 값만 한 건으로 저장', history().length === 1 && first() === JSON.stringify({ t: 'find', w: '모형 실습', b: '학사공지', s: 'open', o: 'new', f: '2030', y: '2031' }), first());
  act('sort:active');
  const stored = new Map(s.store);
  const saved = first();
  act('filters');
  act('filterReset');
  check('초기화는 편집 중인 네 값만 기본값으로', run('JSON.stringify(filterDraft) === JSON.stringify(filterDefaults)') && first() === saved && chips() === 'kind status from to');
  act('filters');
  check('필터를 다시 눌러도 취소', run('filterDraft === null') && ids() === 'dueNew dueOld' && first() === saved);
  act('filterRemove:from');
  check('시작 연도 칩만 해제, 검색어·나머지·정렬·기록 유지', chips() === 'kind status to' && history().length === 1 && history()[0].o === 'active' && history()[0].f === '' && history()[0].y === '2031' && history()[0].w === '모형 실습');
  act('filterRemove:kind');
  check('종류 해제 후 검색 결과와 칩이 함께 바뀐다', chips() === 'status to' && ids().includes('later'));
  act('filters');
  act('filterReset');
  act('filterApply');
  check('초기화 적용 시 칩 없이 검색어와 임박순 유지', chips() === '' && ids() === nearest && run('searchTerm') === '모형 실습');
  act('filters');
  change('status', 'closed');
  act('filterApply');
  check('기존 마감·종료 묶음 호환', ids() === 'early ended' && chips() === 'status');
  type('없는결과');
  run('applyFilters()');
  check('0건에서도 정렬·해제·최근 검색 사용 가능', !ids() && /공지 0건/.test(html()) && /data-act="sort:new"/.test(html()) && /data-act="past"/.test(html()) && chips() === 'status');
  const replay = await fixture(undefined, stored);
  replay.act('replay:0');
  check('새 화면에서 기존 active 기록을 네 조건과 검색어로 복원', replay.run('filterSort === "active" && !filterDraft && searchTerm === "모형 실습"') && replay.chips() === 'kind status from to' && replay.ids() === 'dueNew dueOld');
  const only = await fixture();
  only.act('filters');
  only.change('kind', '학사공지');
  only.act('filterApply');
  only.act('filterRemove:kind');
  check('검색어 없이 마지막 칩을 지워도 직전 검색 기록 유지', !only.chips() && only.ids() === latest && only.run('searches.length === 1 && searches[0].b === "학사공지"'));
  const after = await fixture(`?asof=${day}&hm=12:01`);
  after.act('sort:active');
  check('기준시각을 1분 늦추면 방금 지난 마감은 뒤로', after.ids().startsWith('dueNew dueOld night unknownTime upcoming later event') && after.ids().indexOf('minute') > after.ids().indexOf('later'), after.ids());
  const live = await fixture('');
  live.run("Date.now = () => Date.parse('2032-06-09T15:01:00Z')");
  live.act('sort:active');
  check('기기 시간대와 무관하게 한국 자정 경계 적용', live.run('clock().date') === day && live.ids().startsWith('past minute dueNew') && live.ids().endsWith('yesterday'), live.ids());
  live.run("Date.now = () => Date.parse('2032-06-10T15:01:00Z')");
  check('다음 날에는 어제 날짜만 적힌 마감도 뒤로', live.ids().startsWith('upcoming later event'), live.ids());
  done('find_panel_test');
}
main().catch(e => { console.error(e); process.exitCode = 1; });

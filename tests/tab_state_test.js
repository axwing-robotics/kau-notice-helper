// node tests/tab_state_test.js : 실제 화면과 로컬 작업자에 클릭, 뒤로 가기, 팝업 환경만 합성한다.
'use strict';
const fs = require('fs');
const vm = require('vm');
const { check, done } = require('./_mini');
const now = '?asof=2026-12-24&hm=20:00';

async function browser(search = now, { embed = false, trail = [] } = {}) {
  const pending = [], events = {};
  let index = Math.max(0, trail.length - 1), writes = 0, ctx;
  function install(c) {
    ctx = c;
    c.location = new URL(c.location.href);
    if (!trail.length) trail.push({ state: null, url: c.location.href });
    c.addEventListener = c.document.addEventListener = (name, fn) => { events[name] = fn; };
    c.history = {
      get state() { return trail[index].state; },
      get length() { return trail.length; },
      replaceState(state, title, url = c.location.href) {
        writes++;
        c.location.href = url;
        trail[index] = { state, url: c.location.href };
      },
      pushState(state, title, url) {
        trail.length = ++index;
        this.replaceState(state, title, url);
      },
      go(n) { pending.push(index + n); },
    };
    if (!embed) return;
    c.parent = c.top = { matchMedia: c.matchMedia };
    c.document.head = { append() {} };
    c.document.documentElement.toggleAttribute = () => {};
    c.frameElement = {
      ownerDocument: { location: c.location },
      hasAttribute: name => name === 'data-kau-panel',
      dispatchEvent() {},
    };
    c.Event = class { constructor(type) { this.type = type; } };
  }
  // 기존 _screen을 그대로 쓰되 이 시험의 모듈에서만 화면 생성 직전에 브라우저 환경을 넣는다.
  const localVM = { ...vm, createContext(c, ...args) {
    if (c.document) install(c);
    return vm.createContext(c, ...args);
  } };
  const mod = {};
  vm.compileFunction(fs.readFileSync(require.resolve('./_screen'), 'utf8'), ['module', 'require', '__dirname'])(
    mod, id => id === 'vm' ? localVM : require(id), __dirname,
  );
  const s = await mod.exports.openScreen({ search });
  function flush() {
    for (let n = 0; pending.length; n++) {
      const to = pending.shift();
      if (!trail[to] || n > 8) throw new Error('범위 밖 또는 반복된 이동: ' + to);
      index = to;
      ctx.location.href = trail[index].url;
      events.popstate({ state: trail[index].state });
    }
  }
  function press(act) {
    if (!s.all().includes(`data-act="${act}"`)) throw new Error(s.run('phase') + '에 없는 단추: ' + act);
    const b = { dataset: { act }, closest: () => null };
    events.click({ target: { closest: () => b }, detail: 1 });
  }
  function submit(value) {
    const target = { matches: sel => sel === '.talk', querySelector: () => ({ value }) };
    events.submit({ target, preventDefault() {} });
  }
  function at(phase, tab, depth, label = phase) {
    flush();
    const buttons = s.run('bottomNav()').match(/<button\b[^>]*>/g);
    const current = buttons.filter(b => b.includes('aria-current="page"'));
    const root = tab === 'home' ? 'start' : tab;
    const hasBack = s.run('head()').includes('data-act="back"');
    check(label + ': 화면과 부모 깊이', s.run('phase') === phase && s.run('prevState.length') === depth && hasBack === (depth > 0), s.run('[phase,prevState.length]'));
    check(label + ': 활성 탭 하나', buttons.length === 4 && current.length === 1 && current[0].includes(`data-act="${tab}"`) &&
      current[0].includes('class="on"') && buttons.filter(b => b.includes('class="on"')).length === 1, current);
    check(label + ': 브라우저 기록', embed ? writes === 0 : index === depth && trail[index].state.kau === depth &&
      trail[index].state.kauTab === root && (ctx.location.searchParams.get('tab') || 'home') === tab, JSON.stringify(trail[index]));
  }
  return { ...s, at, press, submit, trail, pop: (n = -1) => { ctx.history.go(n); flush(); } };
}

async function main() {
  const s = await browser();
  const { run, at, press, pop } = s;
  const scroll = run("$('.widget .scroll')"),
    menu = () => run("actionFor('menu')");
  at('start', 'home', 0);
  for (const tab of ['find', 'agenda', 'saved', 'home', 'find', 'find']) {
    press(tab);
    at(tab === 'home' ? 'start' : tab, tab, 0);
  }
  check('탭만 여러 번 바꿔도 같은 기록 한 칸', s.trail.length === 1);
  run("$('.lookup input').value = '장학'; applyFilters()");
  press('sort:active');
  if (s.html().includes('data-act="moreFind"')) press('moreFind');
  const before = run('[searchTerm,filterSort,limit].join()');
  scroll.scrollTop = 245;
  press('home');
  press('find');
  check('홈을 거쳐도 검색어와 정렬, 펼친 목록, 읽던 자리 유지', before === run('[searchTerm,filterSort,limit].join()') && scroll.scrollTop === 245);
  const j = s.html().match(/data-act="detail:(\d+)"/)[1];
  press('detail:' + j);
  await s.until('!missing(needs()).length');
  at('detail', 'find', 1);
  press('save:' + j);
  check('저장해도 같은 화면', run('phase') === 'detail' && run('saved.has(' + j + ')'));
  scroll.scrollTop = 128;
  press('src:' + j);
  at('src', 'find', 2);
  press('back');
  at('detail', 'find', 1, '근거에서 위쪽 뒤로');
  check('읽던 공지와 위치 복원', run('notice') === +j && scroll.scrollTop === 128);
  s.submit('기간을 알려줘');
  at('ask', 'find', 2, '공지에 이어 묻기');
  pop();
  at('detail', 'find', 1, '이어 묻기에서 복귀');
  pop();
  at('find', 'find', 0, '브라우저 뒤로');
  check('찾기 위치 복원', scroll.scrollTop === 245);
  press('saved');
  press('detail:' + j);
  menu(); // 하위 화면에는 메뉴 단추가 없지만 불려도 자리를 잃지 않는다
  at('menu', 'saved', 2);
  const info = 'about';
  press(info);
  at(info, 'saved', 3);
  press('back');
  at('menu', 'saved', 2, '메뉴 자식에서 복귀');
  press('back');
  at('detail', 'saved', 1, '메뉴를 닫고 원래 공지에서 위임');
  press('handoff:' + j);
  at('handoff', 'saved', 2);
  menu();
  at('menu', 'saved', 3, '위임 중 메뉴');
  pop(-2);
  at('detail', 'saved', 1, '브라우저 두 단계 복귀');
  press('src:' + j);
  press('back'); // 비동기 이동이 끝나기 전에 다른 탭과 메뉴를 누른다.
  press('agenda');
  press('menu');
  at('menu', 'agenda', 1, '빠른 전환');
  pop();
  at('agenda', 'agenda', 0);
  press('calmove:1');
  press('calmode:start');
  const day = run('dayPlus(calFrom, 12)');
  press('calday:' + day);
  scroll.scrollTop = 88;
  press('menu');
  run("actionFor('find')");
  at('find', 'find', 0, '하위 화면에서 다른 탭');
  check('다른 탭에서 돌아와도 찾기 위치 유지', scroll.scrollTop === 245);
  press('agenda');
  check('달력 다섯 주, 기준, 선택일, 스크롤 유지', run('[calFrom,calScope,calSel].join()') === run('dayPlus(weekStart(clock().date), 35)') + ',start,' + day && scroll.scrollTop === 88);
  press('home');
  at('start', 'home', 0, '최근 검색은 홈에서 열기');
  press('past');
  at('past', 'home', 1);
  press('replay:' + run("searches.findIndex(e => e.t === 'find')"));
  at('find', 'find', 0, '최근 검색에서 조건 복원');
  check('기록 재실행은 첫 결과부터', run('searchTerm') === '장학' && scroll.scrollTop === 0);
  press('home');
  press('fresh');
  at('find', 'find', 0, '홈의 최신 공지 바로가기');
  press('home');
  s.submit('장학생');
  at('ask', 'home', 1);
  run("actionFor('saved')");
  await new Promise(resolve => setImmediate(resolve));
  at('saved', 'saved', 0, '답변 대기 중 탭 전환');
  check('이전 질문은 중단', run('!pending && liveState === null'));
  run("actionFor('pc'); actionFor('read:' + archive[0])");
  at('context', 'saved', 1, '게시판의 공지에 질문');
  run("actionFor('find')");
  run("actionFor('siteBack')");
  at('find', 'find', 0, '게시판 목록 복귀 때 탭 중복 방지');
  run("actionFor('back')");
  at('find', 'find', 0, '루트에서 뒤로 요청은 무시');

  const deep = await browser(now + '&tab=saved&q=' + encodeURIComponent('장학생'));
  await deep.until('!pending');
  deep.at('ask', 'saved', 1, '질문 직접 링크');
  check('주소 질문은 재전송할 주소나 최근 검색에 남기지 않음', deep.run('liveState.q === "장학생" && searches.length === 0') &&
    deep.trail.every(e => !new URL(e.url).searchParams.has('q') && new URL(e.url).searchParams.get('hm') === '20:00'));
  const reload = await browser(new URL(deep.trail.at(-1).url).search, { trail: deep.trail.slice() });
  reload.at('saved', 'saved', 0, '하위 화면 새로고침');
  check('새로고침해도 질문을 다시 보내지 않음', reload.run('!liveState && !pending') && !reload.sent.length);
  deep.pop();
  deep.at('saved', 'saved', 0, '직접 링크의 부모');
  const plain = await browser(now + '&q=' + encodeURIComponent('장학생'));
  plain.at('ask', 'home', 1, '탭 지정 없는 질문 링크');
  plain.press('back');
  plain.at('start', 'home', 0, '일반 질문 링크에서 홈 복귀');
  const popup = await browser('?embed=1', { embed: true });
  check('실제 팝업 코드 실행', popup.run('!!kauPanel && !kauPanel.blocked'));
  popup.press('find');
  popup.press('menu');
  popup.at('menu', 'find', 1, '팝업 메뉴');
  popup.press('back');
  popup.at('find', 'find', 0, '팝업 뒤로');
  popup.press('saved');
  popup.at('saved', 'saved', 0, '팝업 탭 전환');
  done('tab_state_test');
}
main().catch(err => { console.error(err); process.exitCode = 1; });

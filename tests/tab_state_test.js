// node tests/tab_state_test.js : 실제 화면과 로컬 작업자에 클릭, 뒤로 가기, 학교 페이지에 띄운 창 환경만 합성한다.
// 앞부분은 탭과 뒤로 가기, 뒷부분은 학교 페이지를 옮겨 다닐 때 창 안의 대화가 이어지는지 본다.
'use strict';
const fs = require('fs');
const vm = require('vm');
const { check, done } = require('./_mini');
const now = '?asof=2026-12-24&hm=20:00';

/** session을 이어 주면 같은 탭에서 다음 페이지로 넘어간 것과 같다. reading은 바깥 페이지가 보여 주는 공지 번호 */
async function browser(search = now, { embed = false, trail = [], session, reading = '', grab } = {}) {
  const pending = [],
    events = {},
    signals = [];
  let index = Math.max(0, trail.length - 1),
    writes = 0,
    ctx;
  function install(c) {
    ctx = c;
    c.location = new URL(c.location.href);
    if (!trail.length) trail.push({ state: null, url: c.location.href });
    c.addEventListener = c.document.addEventListener = (name, fn) => {
      events[name] = fn;
    };
    c.history = {
      get state() {
        return trail[index].state;
      },
      get length() {
        return trail.length;
      },
      replaceState(state, title, url = c.location.href) {
        writes++;
        c.location.href = url;
        trail[index] = { state, url: c.location.href };
      },
      pushState(state, title, url) {
        trail.length = ++index;
        this.replaceState(state, title, url);
      },
      go(n) {
        pending.push(index + n);
      },
    };
    if (!embed) return;
    c.parent = c.top = { matchMedia: c.matchMedia };
    c.document.head = { append: css => css.loaded?.() };
    const make = c.document.createElement;
    c.document.createElement = tag =>
      Object.assign(
        make(tag),
        tag === 'link' && {
          addEventListener(name, fn) {
            this.loaded = fn;
          },
        },
      );
    c.document.documentElement.toggleAttribute = () => {};
    c.frameElement = {
      ownerDocument: { location: c.location },
      hasAttribute: name => name === 'data-kau-panel',
      dataset: { notice: reading },
      dispatchEvent: e => signals.push(e.type.replace('kau-panel-', '')),
    };
    c.Event = class {
      constructor(type) {
        this.type = type;
      }
    };
  }
  // 기존 _screen을 그대로 쓰되 이 시험의 모듈에서만 화면 생성 직전에 브라우저 환경을 넣는다.
  const localVM = {
    ...vm,
    createContext(c, ...args) {
      if (c.document) install(c);
      return vm.createContext(c, ...args);
    },
  };
  const mod = {};
  vm.compileFunction(fs.readFileSync(require.resolve('./_screen'), 'utf8'), ['module', 'require', '__dirname'])(
    mod,
    id => (id === 'vm' ? localVM : require(id)),
    __dirname,
  );
  const s = await mod.exports.openScreen({ search, session, grab });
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
    check(
      label + ': 화면과 부모 깊이',
      s.run('phase') === phase && s.run('prevState.length') === depth && hasBack === depth > 0,
      s.run('[phase,prevState.length]'),
    );
    check(
      label + ': 활성 탭 하나',
      buttons.length === 4 &&
        current.length === 1 &&
        current[0].includes(`data-act="${tab}"`) &&
        current[0].includes('class="on"') &&
        buttons.filter(b => b.includes('class="on"')).length === 1,
      current,
    );
    check(
      label + ': 브라우저 기록',
      embed
        ? writes === 0
        : index === depth &&
            trail[index].state.kau === depth &&
            trail[index].state.kauTab === root &&
            (ctx.location.searchParams.get('tab') || 'home') === tab,
      JSON.stringify(trail[index]),
    );
  }
  return {
    ...s,
    at,
    press,
    submit,
    trail,
    signals,
    fire: (name, e = {}) => events[name](e),
    pop: (n = -1) => {
      ctx.history.go(n);
      flush();
    },
  };
}

/** 학교 페이지를 옮겨 다니는 창 */
async function carried() {
  const dock = async (session, reading, more) => {
    const s = await browser('?embed=1', { embed: true, session, reading, ...more });
    for (let n = 0; n < 1000 && !s.signals.includes('ready'); n++) await new Promise(ok => setTimeout(ok, 10));
    return s;
  };
  const shown = async s => (await s.until('!pending && !missing(needs()).length'), s);
  const one = await dock();
  const [first, second] = one.run('archive.filter(j => docAt(j).body).slice(0, 2).map(j => docAt(j).id)');
  one.press('find');
  one.run("$('.lookup input').value = '장학'; applyFilters()");
  one.press('home');
  one.submit('장학금 신청할 수 있는 거 뭐 있어?');
  await shown(one);
  one.submit('휴학 신청 언제까지야?');
  await shown(one);
  one.run("draft = '쓰다 만 글'; $('.widget .scroll').scrollTop = 77");
  const talk = s =>
    s.run(
      "[phase, liveState.q, liveState.ids.map(j => docAt(j).id).join(), liveState.before.map(r => r.q + r.ids.map(j => docAt(j).id)).join('|'), notice < 0 ? '' : docAt(notice).id, prevState.map(p => p.phase).join('>')].join('/')",
    );
  one.fire('pagehide');
  const two = await dock(one.session, first);
  await shown(two);
  check('다른 페이지에서도 같은 대화와 뒤로 갈 자리', talk(two) === talk(one), talk(two) + ' ≠ ' + talk(one));
  check(
    '쓰던 글과 읽던 자리, 찾기 조건도 그대로',
    two.run('draft') === '쓰다 만 글' && two.run("$('.widget .scroll').scrollTop") === 77 && two.run('searchTerm') === '장학',
  );
  check(
    '대화는 이 탭에만 적고 오래 남는 저장소에는 적지 않는다',
    one.session.size === 1 && ![...two.store.values()].some(v => v.includes('쓰다 만 글')),
  );
  check('이어 연 뒤에 한 번만 준비됐다고 알린다', two.signals.filter(x => x === 'ready').length === 1);
  check('나눈 대화가 있으면 보고 있는 공지로 바꾸지 않는다', two.run('phase') === 'ask');
  two.run('back()');
  check(
    '홈에는 보고 있는 공지에 질문하는 줄',
    two.html().includes('보고 있는 공지에 질문하기') && two.html().includes('data-act="connect:' + two.run(`seatOf('${first}')`)),
  );
  two.fire('pagehide');
  const three = await dock(two.session, first);
  check(
    '첫 화면이었으면 보고 있는 공지부터',
    three.run('phase') === 'context' && three.run('docAt(notice).id') === first && three.text().includes('보고 있는 공지'),
  );
  three.fire('pagehide');
  const four = await dock(three.session, second);
  check('묻기 전에 다른 글로 옮기면 그 글로 바뀌고 쌓이지 않는다', four.run('docAt(notice).id') === second && four.run('prevState.length') === 1);
  four.fire('pagehide');
  const list = await dock(four.session);
  check(
    '목록으로 돌아가면 보던 공지 그대로',
    list.run('phase') === 'context' && list.run('docAt(notice).id') === second && list.text().includes('이 공지에 질문하기'),
  );

  // 되살아난 페이지: 떠날 때 모습 위에, 그사이 다른 페이지에서 나눈 대화를 잇는다
  one.fire('pageshow', { persisted: false });
  check('새로 연 페이지는 그대로', one.run('phase') === 'ask');
  one.session.set('kau:notices:talk', four.session.get('kau:notices:talk'));
  one.fire('pageshow', { persisted: true });
  await one.until("phase === 'context'");
  check('뒤로 가기로 되살아난 페이지도 마지막 모습을 따른다', one.run('docAt(notice).id') === second && one.run('prevState.length') === 1);

  // 떠나는 페이지가 되살아난 페이지보다 늦게 적는 브라우저
  four.submit('복학 신청 언제까지야?');
  await shown(four);
  one.fire('pageshow', { persisted: true });
  four.fire('pagehide');
  one.fire('storage', { key: 'kau:notices:talk', newValue: one.session.get('kau:notices:talk') });
  await one.until("phase === 'ask' && !pending && !missing(needs()).length");
  check('늦게 적힌 대화도 따라잡는다', talk(one) === talk(four), talk(one) + ' ≠ ' + talk(four));
  one.run("draft = '새로 쓰는 글'");
  one.fire('storage', { key: 'kau:notices:recent', newValue: '[]' });
  one.fire('storage', { key: 'kau:notices:talk', newValue: null });
  await new Promise(ok => setTimeout(ok, 30));
  check('대화가 아닌 기록이 바뀌면 그대로 둔다', one.run('draft') === '새로 쓰는 글');
  four.run('back()'); // 아래 시험은 묻기 전의 모습에서 다시 시작한다
  four.fire('pagehide');

  // 답을 기다리다 넘어온 질문
  const asked = await dock();
  asked.submit('복학 신청 언제야?');
  check('답을 기다리는 중', asked.run('pending && liveState.wait'));
  asked.fire('pagehide');
  const answered = await dock(asked.session);
  await shown(answered);
  check(
    '기다리던 질문은 다시 보내 답을 받는다',
    answered.run('liveState.q') === '복학 신청 언제야?' && !answered.run('liveState.wait') && answered.run('liveState.before.length') === 0,
  );

  asked.fire('pageshow', { persisted: true });
  asked.fire('storage', { key: 'kau:notices:talk', newValue: asked.session.get('kau:notices:talk') });
  await new Promise(ok => setTimeout(ok, 30));
  await shown(asked);
  check(
    '되살아난 알림이 겹쳐도 질문은 하나',
    asked.run('liveState.q') === '복학 신청 언제야?' && !asked.run('liveState.wait') && asked.run('liveState.before.length') === 0,
    asked.run('JSON.stringify([liveState.q, liveState.wait, liveState.before.length])'),
  );

  // 이을 수 없는 기록
  const odd = [
    ['내려간 공지를 보던 쪽은 그 앞까지만', t => (t.trail.at(-1).notice = 'n0000001')],
    ['판이 다르면 버린다', t => (t.v = '?v=0')],
    ['모양이 깨졌으면 첫 화면', t => (t.trail = 3)],
  ];
  for (const [name, spoil] of odd) {
    const kept = JSON.parse(four.session.get('kau:notices:talk'));
    spoil(kept);
    const s = await dock(new Map([['kau:notices:talk', JSON.stringify(kept)]]));
    check(name, s.run('phase') === 'start' && s.run('prevState.length') === 0 && s.signals.includes('ready'), s.run('phase'));
  }
  const writer = await dock(new Map(four.session));
  writer.run("actionFor('handoff:' + notice)");
  writer.fire('pagehide');
  check('비서에게 맡기는 글은 적어 두지 않는다', !writer.session.get('kau:notices:talk').includes('handoff'));
  const cold = new Map(four.session),
    broken = await dock(cold, '', { grab: () => ({ ok: false, status: 503, body: '{}' }) });
  broken.fire('pagehide');
  check(
    '자료를 못 읽은 페이지는 앞에서 적어 둔 대화를 지우지 않는다',
    cold.get('kau:notices:talk') === four.session.get('kau:notices:talk') && broken.signals.includes('ready'),
  );

  // Esc는 한 겹씩
  const s = await dock();
  s.press('find');
  s.run('toggleFilters(true)');
  check('필터를 먼저 닫는다', s.run('peel()') && !s.run('filterDraft') && s.run('phase') === 'find');
  s.run("actionFor('src:' + archive[0])");
  check('올라온 시트를 다음에 닫는다', s.run('peel()') && s.run('phase') === 'find');
  s.run("actionFor('detail:' + archive[0])");
  s.run("actionFor('enlarge')");
  check('그다음은 전체 화면', s.signals.at(-1) === 'wide' && s.run('peel()') && !s.run('tall') && s.signals.at(-1) === 'normal');
  check('걷을 것이 없으면 창을 접으라고 알린다', s.run('peel()') === false && s.run('phase') === 'detail');
  const site = await browser();
  site.run("actionFor('detail:' + archive[0])");
  check('사이트에서는 앞 쪽으로 돌아간다', site.run('peel()') && site.run('phase') === 'start' && site.run('peel()') === false);
  check('사이트로 연 화면은 대화를 적어 두지 않는다', !site.session.size);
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
  check(
    '달력 다섯 주, 기준, 선택일, 스크롤 유지',
    run('[calFrom,calScope,calSel].join()') === run('dayPlus(weekStart(clock().date), 35)') + ',start,' + day && scroll.scrollTop === 88,
  );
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
  press('find');
  at('find', 'find', 0, '중단 뒤 다른 탭');
  run("actionFor('back')");
  at('find', 'find', 0, '루트에서 뒤로 요청은 무시');

  const deep = await browser(now + '&tab=saved&q=' + encodeURIComponent('장학생'));
  await deep.until('!pending');
  deep.at('ask', 'saved', 1, '질문 직접 링크');
  check(
    '주소 질문은 재전송할 주소나 최근 검색에 남기지 않음',
    deep.run('liveState.q === "장학생" && searches.length === 0') &&
      deep.trail.every(e => !new URL(e.url).searchParams.has('q') && new URL(e.url).searchParams.get('hm') === '20:00'),
  );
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
  check('이을 것이 없으면 자료를 기다리지 않고 바로 연다', popup.signals.filter(x => x === 'ready').length === 1 && popup.run('phase') === 'start');
  popup.press('find');
  popup.press('menu');
  popup.at('menu', 'find', 1, '팝업 메뉴');
  popup.press('back');
  popup.at('find', 'find', 0, '팝업 뒤로');
  popup.press('saved');
  popup.at('saved', 'saved', 0, '팝업 탭 전환');
  await carried();
  done('tab_state_test');
}
main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});

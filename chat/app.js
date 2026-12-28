/* 화면 상태와 움직임: 쪽 이동, 누르기, 질문, 새 자료 확인 */
'use strict';
let view = 'mobile', // 'mobile' 휴대폰 보기, 'pc' 홈페이지 예시
  phase = 'start', // 도우미 창에 보이는 쪽
  drawn = '', // 방금 그린 쪽. 시트가 새로 열릴 때만 움직임을 준다
  hidden = false, // 도우미 창을 접었는지
  tall = false, // 창을 넓혔는지
  pane = 'both', // 좁은 화면에서 홈페이지 예시의 어느 쪽을 키웠는지
  theme = 'light';
let board = '전체',
  upper = '', // 게시판 쪽에 보이는 것: '' 목록, 'search' 찾기 칸, 'read' 글 하나
  chosen = -1,
  siteWord = '',
  siteLimit = 15;
let notice = -1, // 도우미 창에 연결한 공지
  detailKind = '',
  draft = '',
  liveState = null, // 지금 보는 대화
  pending = false,
  runId = 0;
const filterDefaults = { kind: '전체', status: 'all', from: '', to: '' };
let searchTerm = '',
  filterBoard = filterDefaults.kind,
  filterState = filterDefaults.status,
  filterSort = 'new',
  fromYear = '',
  toYear = '',
  filterDraft = null, // 필터를 열어 둔 동안만 쓰는 값. 적용 전에는 목록과 기록을 바꾸지 않는다.
  limit = 10;
let calScope = 'end',
  calFrom = '', // 일정에 보이는 다섯 주의 첫날(일요일). 비어 있으면 이번 주부터
  calSel = '';
let advice = '',
  choice = '',
  compare = [];
let findSlot = null; // 찾기 화면의 지금 조건을 남긴 최근 검색. 조건만 바꾸는 동안에는 이 기록을 갈아 끼운다
const prevState = [];
const isTabRoot = name => ['start', 'find', 'agenda', 'saved'].includes(name);
const activeTab = () => (isTabRoot(phase) ? phase : prevState[0]?.phase || 'start');
const tabScroll = new Map();
const linked = () => notice >= 0 && ['context', 'detail', 'prep', 'src', 'files', 'ask', 'event'].includes(phase);

/* ───────── 그리기 ───────── */
// 실제 삽입 창은 폭이 좁아도 접을 수 있는 팝업이다.
const popupView = () => !!kauPanel || view === 'pc';
function showCase(at = 0) {
  if (kauPanel) {
    $('#studio').className = 'popup';
    $('#studio').innerHTML = '<div class="overlay"></div>';
    return render(at);
  }
  const phone = view === 'mobile';
  $('#bar').innerHTML = topBrand();
  const host = $('#studio');
  host.className = 'studio ' + view;
  host.innerHTML = `<aside id="guide">${guide()}</aside><div id="stage">${
    phone ? '' : '<div class="pczoom" role="group" aria-label="홈페이지 예시 확대"></div>'
  }<div class="play"><div class="machine ${phone ? 'phone' : 'pcframe'}"><div class="screen">${
    phone ? phoneStatus() : ''
  }<div class="window">${phone ? '' : campus()}<div class="overlay"></div></div></div></div></div></div>`;
  if (phone) $('.sidefoot button')?.remove();
  render(at);
  fit();
}
function render(at = 0) {
  const over = $('.overlay');
  if (!over) return;
  // 홈페이지 예시에서 접거나 키운 뒤 휴대폰으로 돌아와도 대화는 항상 화면을 채운다.
  if (!popupView()) hidden = tall = false;
  if (kauPanel) kauPanel.size(tall);
  over.className = 'overlay' + (hidden ? ' closed' : '') + (tall ? ' big' : '');
  over.innerHTML = hidden
    ? btn('hide', `<img alt="" src="${art.face}">${upper === 'read' ? '이 공지에 질문' : '공지 도우미'}`, 'launcher')
    : `<section class="widget state-${phase}${tall ? ' tall' : ''}${isSheet(phase) && phase !== drawn ? ' rising' : ''}" aria-label="공지 도우미">${frame()}</section>`;
  drawn = hidden ? '' : phase;
  if (!hidden) {
    $('.widget .scroll').scrollTop = at;
    const under = isSheet(phase) && $('.under .scroll');
    if (under) under.scrollTop = prevState.findLast(p => !isSheet(p.phase))?.scroll || 0;
  }
  if (smallPC()) zoomPC();
  updateSteps();
  loadNeeds();
}
/** 자료가 새로 왔을 때 글만 바꾼다. 쓰던 질문과 읽던 자리는 그대로 둔다 */
function refreshView(withBoard = upper === 'read') {
  const box = $('.widget .scroll');
  if (box && !(document.activeElement?.matches('input,select') && box.contains(document.activeElement))) {
    const at = box.scrollTop;
    box.innerHTML = contentView();
    box.scrollTop = at;
  } else if (box && phase === 'start') $('.homebody').innerHTML = homeBody(); // 질문을 쓰는 동안에도 아래 카드는 새로 그린다
  if (isSheet(phase) && $('.sheethead b')) $('.sheethead b').textContent = sheetName();
  if (withBoard && !document.activeElement?.matches('.searchBoard')) updateCampus($('.campus')?.scrollTop || 0);
  updateSteps();
  loadNeeds();
}
/** 이어 물은 대화에서 방금 물은 말이 맨 위에 오게 한다 */
function showTurn() {
  const box = $('.widget .scroll'),
    turn = $$('.widget .turn').at(-1);
  if (!box || !turn || !liveState?.before?.length) return;
  const view = box.getBoundingClientRect(),
    k = view.height / box.offsetHeight || 1; // 휴대폰 틀은 화면에 맞춰 줄여 그린다
  box.scrollTop += (turn.getBoundingClientRect().top - view.top) / k - 8;
}
async function loadNeeds() {
  if (!loaded) return;
  const list = missing(needs());
  if (!list.length) return;
  await needDocs(list);
  refreshView();
  if (phase === 'ask') showTurn();
}
function updateCampus(at = 0) {
  if (kauPanel || view !== 'pc') return;
  $('.campus').outerHTML = campus();
  $('.campus').scrollTop = at;
}
function updateSteps() {
  const active = ['start', 'find', 'agenda', 'saved', 'counsel'].indexOf(phase);
  $$('.step').forEach((b, n) => {
    b.classList.toggle('sel', !hidden && n === active);
    b.setAttribute('aria-pressed', String(!hidden && n === active));
  });
  const fold = $('.sidefoot button');
  if (fold) fold.innerHTML = ic(hidden ? 'chat' : 'doc', 16) + (hidden ? '대화창 열기' : '게시판 보기');
  updateStamp();
  document.documentElement.dataset.theme = theme;
  // 휴대폰 브라우저의 위쪽 띠도 지금 화면의 바탕색을 따른다
  const home = phase === 'start';
  $('meta[name=theme-color]')?.setAttribute('content', theme === 'dark' ? (home ? '#101013' : '#17171c') : home ? '#f2f4f6' : '#ffffff');
}
const updateStamp = () => $$('.checkedAt').forEach(x => (x.textContent = checkedText() + ' · 신청과 제출은 학교에서'));

/* 기기 틀을 창 크기에 맞춘다 */
const smallPC = () => view === 'pc' && window.innerWidth <= 590;
function zoomPC() {
  const bar = $('.pczoom'),
    host = $('.play'),
    device = $('.machine');
  if (!bar || !host || !device) return;
  if (!smallPC()) {
    device.style.removeProperty('left');
    host.style.removeProperty('height');
    host.removeAttribute('data-pane');
    return;
  }
  bar.innerHTML = [
    ['both', '전체 배치'],
    ['board', '게시판 확대'],
    ['chat', '대화창 확대'],
  ]
    .map(([key, name]) => nav('zoom:' + key, name, key === pane))
    .join('');
  const w = host.clientWidth,
    scale = w / (pane === 'both' ? 1000 : pane === 'board' ? 570 : tall ? 556 : 434);
  const h = pane === 'both' ? Math.round(w * 0.85) : Math.max(540, Math.round(Math.min(760, window.innerHeight - 204)));
  host.dataset.pane = pane;
  host.style.height = h + 'px';
  device.style.width = '1000px';
  device.style.height = h / scale + 'px';
  device.style.left = (pane === 'chat' ? w - 1000 * scale : 0) + 'px';
  device.style.setProperty('--scale', scale);
  host.scrollLeft = 0;
}
function fit() {
  const host = $('.play'),
    device = $('.machine');
  if (!host || !device) return;
  zoomPC();
  if (smallPC()) return;
  const w = host.clientWidth,
    h = host.clientHeight;
  const z = view === 'pc' ? Math.min(1, w / 990, h / 665) : window.innerWidth <= 590 ? 1 : Math.min(1, (w - 10) / 396, (h - 10) / 816);
  device.style.setProperty('--scale', z);
  if (view === 'pc') {
    device.style.width = w / z + 'px';
    device.style.height = h / z + 'px';
  }
}

/* ───────── 쪽 이동 ─────────
 * 탭 네 개는 같은 첫 자리다. 하위 화면의 실제 부모만 prevState에 넣고,
 * 브라우저에는 탭과 깊이만 남긴다. 팝업은 바깥 페이지의 기록을 쓰지 않는다. */
let moving = false;
function replaceRoot(root) {
  const url = new URL(location.href);
  url.searchParams.delete('q'); // 주소로 받은 질문을 뒤로 가거나 새로 고칠 때 다시 보내지 않는다
  if (root === 'start') url.searchParams.delete('tab');
  else url.searchParams.set('tab', root);
  history.replaceState({ kau: 0, kauTab: root }, '', url.href);
}
function initialRoute() {
  if (kauPanel) return;
  const params = new URLSearchParams(location.search),
    root = params.get('tab');
  if (isTabRoot(root)) phase = root;
  // 하위 화면에서 새로 고쳤다면 복원할 부모가 없으므로 우리 탭의 첫 자리로 맞춘다.
  const depth = history.state?.kau;
  if (history.state?.kauTab === phase && Number.isSafeInteger(depth) && depth > 0 && depth < history.length) matchTrail();
  else replaceRoot(phase);
  return params.get('q')?.slice(0, 350);
}
function matchTrail() {
  if (kauPanel || moving) return;
  const root = activeTab(),
    depth = history.state?.kau || 0;
  // 뒤로 가는 중 다른 탭에서 바로 글을 열어도, 이전 탭의 첫 자리까지 먼저 돌아간다.
  const target = history.state?.kauTab === root ? prevState.length : 0;
  if (depth > target) {
    moving = true;
    history.go(target - depth);
    return;
  }
  if (history.state?.kauTab !== root) replaceRoot(root);
  for (let n = depth + 1; n <= prevState.length; n++) history.pushState({ kau: n, kauTab: root }, '');
}
function savePage() {
  prevState.push({
    ...{ phase, notice, detailKind, liveState, hidden, advice, choice, delegation },
    ...{ board, upper, chosen, siteLimit, siteWord },
    scroll: $('.widget .scroll')?.scrollTop || 0,
    siteAt: $('.campus')?.scrollTop || 0,
  });
  matchTrail();
}
function clearTrail(root) {
  const first = prevState[0];
  if (first && !first.hidden) tabScroll.set(first.phase, first.scroll);
  else if (!hidden && isTabRoot(phase)) tabScroll.set(phase, $('.widget .scroll')?.scrollTop || 0);
  prevState.length = 0;
  phase = root;
  matchTrail();
}
/** 앞 쪽으로 돌아간다. 화면의 뒤로 단추, Esc, 브라우저의 뒤로 가기가 모두 여기로 온다 */
function back() {
  if (!prevState.length) {
    if (!isTabRoot(phase)) begin();
    return;
  }
  cancelWait();
  const p = prevState.pop();
  ({ phase, notice, detailKind, liveState, hidden, advice, choice, delegation } = p);
  ({ board, upper, chosen, siteLimit, siteWord } = p);
  updateCampus(p.siteAt);
  render(p.scroll);
  matchTrail();
}
function onTrailPop(e) {
  if (kauPanel) return;
  const to = e.state?.kau || 0;
  if (moving || to >= prevState.length) {
    moving = false;
    return matchTrail();
  }
  prevState.length = to + 1;
  back();
}
window.addEventListener('popstate', onTrailPop);

function cancelWait() {
  if (!pending) return;
  pending = false;
  runId++;
  if (liveState?.wait) Object.assign(liveState, { wait: false, answer: '검색을 중단했어요. 다시 질문해 주세요.' });
}
/** 좁은 화면에서 게시판만 키워 둔 채 도우미를 쓰면 대화창 쪽으로 옮긴다 */
const showChat = () => {
  hidden = false;
  if (smallPC() && pane === 'board') pane = 'chat';
};
function go(next, j = notice, change) {
  if (isTabRoot(next)) return begin(next, change, true);
  cancelWait();
  savePage();
  phase = next;
  notice = j;
  change?.();
  retry(j);
  showChat();
  render();
}
/** 앞서 못 받은 공지 글은 다시 열 때 한 번 더 받아 본다 */
function retry(j) {
  const d = docAt(j);
  if (d?.failed) d.quote = undefined;
}
/** 탭을 바꿔도 찾기 조건과 달력은 유지한다. 새 조건으로 찾아 들어갈 때만 맨 위에서 시작한다. */
function begin(root = 'start', change, resetScroll = !!change) {
  cancelWait();
  clearTrail(root);
  notice = -1;
  detailKind = advice = choice = '';
  liveState = delegation = null;
  $('#toast').classList.remove('show');
  change?.();
  showChat();
  render(resetScroll ? 0 : tabScroll.get(root));
}
/** 공지 하나를 연결한다. 게시판에서 고른 글은 게시판에도 펼친다 */
function connect(j, site = false) {
  if (!docAt(j)) return;
  cancelWait();
  savePage();
  retry(j);
  notice = j;
  phase = 'context';
  if (site) {
    upper = 'read';
    chosen = j;
    updateCampus();
  }
  if (!site || !hidden) showChat();
  render();
}
/** 게시판 목록을 바꾸거나 찾기 칸을 연다 */
function openBoard(name, word = false) {
  const keepClosed = hidden || view === 'mobile' || word;
  cancelWait();
  clearTrail('start');
  board = name;
  upper = word ? 'search' : '';
  siteWord = '';
  siteLimit = 15;
  notice = chosen = -1;
  hidden = keepClosed;
  if (smallPC() && pane === 'chat') pane = 'board';
  updateCampus();
  render();
  $('.searchBoard')?.focus();
}
const currentFilters = () => ({ kind: filterBoard, status: filterState, from: fromYear, to: toYear });
function setFilters(fields) {
  ({ kind: filterBoard, status: filterState, from: fromYear, to: toYear } = fields);
  filterDraft = null;
}
function clearFields() {
  setFilters(filterDefaults);
  searchTerm = '';
  filterSort = 'new';
  limit = 10;
  findSlot = null;
}
/** 찾기 조건을 최근 검색에 남긴다. 검색어가 같은 동안에는 한 기록을 갈아 끼워, 조건을 고를 때마다 쌓이지 않게 한다 */
function noteFind() {
  // 마지막 칩을 지워 조건이 없어져도 직전 검색 기록까지 지우지는 않는다.
  if (!searchTerm && Object.entries(currentFilters()).every(([key, value]) => value === filterDefaults[key])) {
    findSlot = null;
    return;
  }
  if (findSlot && findSlot.w === shortText(searchTerm, 100)) dropSearch(findSlot);
  findSlot = noteSearch({ t: 'find', w: searchTerm, b: filterBoard, s: filterState, o: filterSort, f: fromYear, y: toYear });
}
function applyFilters(fields) {
  setFilters(fields || currentFilters());
  searchTerm = $('.lookup input')?.value.trim() ?? searchTerm;
  limit = 10;
  noteFind();
  render();
}
// 검색창의 입력과 스크롤을 그대로 둔 채 필터 시트만 올린다. 열린 동안 뒤 화면은 눌리지 않는다.
function toggleFilters(open) {
  filterDraft = open ? currentFilters() : null;
  const panel = $('#find-filters');
  if (!panel) return;
  if (open) searchTerm = $('.lookup input')?.value.trim() ?? searchTerm;
  panel.hidden = !open;
  panel.innerHTML = filterPanel();
  for (const x of $$('.widget .widgethead, .findbody, .railnav')) if (!panel.contains(x)) x.inert = open;
  $('.filterToggle')?.setAttribute('aria-expanded', String(open));
  if (open) panel.querySelector('.sheethead button')?.focus({ preventScroll: true });
  else focusFilter();
}
// 공통 클릭 처리에서 사라진 단추 대신 머리글로 옮긴 초점을 필터로 돌린다.
const focusFilter = () => queueMicrotask(() => $('.filterToggle')?.focus({ preventScroll: true }));
/** 고른 값과 '몇 건 보기'만 바꾼다. 시트를 다시 그리면 읽던 자리와 초점을 잃는다 */
function syncFilterFields() {
  for (const field of $$('#find-filters select')) field.value = filterDraft[field.dataset.field];
  for (const b of $$('#find-filters [data-act^="pick:"]')) {
    const [, field, value] = b.dataset.act.split(':');
    b.setAttribute('aria-pressed', String(filterDraft[field] === value));
  }
  const go = $('#find-filters .primary');
  if (go) go.textContent = applyText();
}
function changeFilter(field, value) {
  if (!Object.hasOwn(filterDefaults, field)) return;
  const fields = filterDraft || currentFilters();
  fields[field] = value;
  if (fields.from && fields.to && fields.from > fields.to) {
    if (field === 'from') fields.to = value;
    else fields.from = value;
  }
  if (filterDraft) syncFilterFields();
  else applyFilters(fields);
}
// 팝업의 Esc 닫기보다 먼저, 열려 있는 필터만 취소한다.
window.addEventListener(
  'keydown',
  e => {
    if (phase !== 'find' || hidden || !filterDraft || e.key !== 'Escape' || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    toggleFilters(false);
  },
  true,
);

/* ───────── 질문 ───────── */
// 분반만 답하면 방금 물은 날짜를 채워 질문한다. 주제나 날짜를 새로 적었다면 그대로 보낸다.
function completeLesson(q, link, d) {
  if (!link || link.id !== d?.id || !Array.isArray(link.choices) || !link.choices.length) return q;
  const m = /^(?:그럼\s*|그러면\s*)?([a-z]|\d{1,2})\s*(?:분반|반|조)(?:으로|은|는|이요|요|이야|입니다|이에요|도)?[?？!.~]*$/i.exec(q);
  if (!m || !Number.isInteger(link.month) || link.month < 1 || link.month > 12 || !Number.isInteger(link.day) || link.day < 1 || link.day > 31)
    return q;
  const yr = Number.isInteger(link.year) && link.year >= 1900 && link.year <= 2199 ? link.year + '년 ' : '';
  return m[1].toUpperCase() + '반 ' + yr + link.month + '월 ' + link.day + '일 수업 주제';
}
/** 지금까지의 문답. 길어지면 앞에서부터 덜어 낸다 */
const talked = () => (liveState ? [...(liveState.before || []), liveState].slice(-8) : []);
/** quiet이면 최근 검색에 남기지 않는다(권하는 질문 단추, 주소로 넘어온 질문). from은 이어 물을 공지 id다(최근 검색에서 다시 물을 때) */
async function ask(q, { quiet = false, from } = {}) {
  q = q.trim();
  if (!q || pending) return;
  if (from === undefined && phase === 'ask' && linked()) q = completeLesson(q, liveState?.lesson, docAt(notice));
  const rid = ++runId,
    state = { q, wait: true, ids: [], before: phase === 'ask' ? talked() : [] };
  let at = from === undefined && linked() ? notice : -1;
  if (!quiet) noteSearch({ t: 'ask', q, id: at >= 0 ? docAt(at).id : from });
  if (phase !== 'ask') savePage();
  draft = '';
  phase = 'ask';
  liveState = state;
  pending = true;
  showChat();
  const finish = extra => {
    pending = false;
    Object.assign(state, { limit: 8 }, extra, { wait: false });
    notice = state.ids.length === 1 && !state.other ? state.ids[0] : -1;
    render();
    showTurn();
  };
  if (!loaded) {
    render();
    await ready;
    if (rid !== runId) return;
    if (!loaded) return finish({ answer: '공지 자료를 불러오지 못했어요. 인터넷 연결을 확인한 뒤 다시 질문해 주세요.' });
  }
  const fixed = routed(q);
  // '학사일정 알려줘', '등록 기간'은 제목에 그 말이 든 공지 목록보다 학사일정의 날짜가 먼저다
  const byDate = fixed?.mode === 'list' && (await call('dates', { q }).catch(() => false));
  if (rid !== runId) return;

  if (from !== undefined) {
    // 다시 묻는 질문은 그때 읽던 공지를 먼저 받아 온다. 그 공지가 내려갔으면 이어 묻지 않는다
    at = byDoc.get(from) ?? -1;
    if (at >= 0) await needDocs([at]);
    if (rid !== runId) return;
  }
  const lines = at >= 0 && quotedFields(q, docAt(at));

  render();
  showTurn();
  try {
    const r = await call('ask', { q, prev: at >= 0 ? docAt(at).id : '', api: ASK_URL, fixed: !!fixedClock });
    if (rid !== runId) return;
    if (r.server && r.office) return finish({ ...r.office, mode: 'office', ids: [], server: true, answer: r.answer });
    if (!r.server && fixed && !byDate) return finish(fixed);
    if (!r.server && lines && !r.schedule) return finish({ parts: lines, quote: true, ids: [at] });
    fill(r.docs);
    const ids = r.ids.map(id => byDoc.get(id)).filter(k => k !== undefined);
    finish({
      answer: simplify(r.answer),
      parts: compactParts(r.parts),
      ids: r.server ? ids : sortSubset(ids, q),
      page: r.page,
      attachment: r.attachment,
      lesson: r.lesson,
      schedule: r.schedule,
      server: !!r.server,
    });
  } catch (e) {
    console.error(e.message);
    if (rid === runId) finish({ answer: '답을 찾는 중에 문제가 생겼어요. 잠시 뒤 다시 질문해 주세요.' });
  }
}
/** 권하는 질문을 누르면 그 공지의 해당 줄로 바로 답한다 */
function askField(n) {
  const j = notice,
    d = docAt(j),
    q = d?.quote && askables(d).find(([a]) => a === 'field:' + n)?.[1];
  if (!q || pending) return;
  const before = phase === 'ask' ? talked() : [];
  if (phase !== 'ask') savePage();
  phase = 'ask';
  liveState = { q, wait: false, parts: fieldParts(d, n), quote: true, ids: [j], limit: 8, before };
  render();
  showTurn();
}

/** 최근 검색을 누르면 그때 조건으로 다시 찾는다 */
function replay(n) {
  const e = searches[n];
  if (!e) return;
  if (e.t === 'ask') return pending ? toast('앞 질문의 답을 찾고 있어요.') : ask(e.q, { from: e.id || '' });
  if (e.t === 'find') {
    return tab('find', () => {
      clearFields();
      ({ w: searchTerm, b: filterBoard, s: filterState, o: filterSort, f: fromYear, y: toYear } = e);
      findSlot = noteSearch(e);
    });
  }
  const topic = TOPICS.findIndex(([name]) => name === e.a),
    who = PEOPLE.findIndex(([name]) => name === e.c);
  if (topic < 0 || who < 0) return (dropSearch(e), render()); // 지금은 없는 주제나 신분이다
  noteSearch(e);
  go('counsel', -1, () => ((advice = topic), (choice = who)));
}

/* ───────── 달력 파일 ───────── */
function calendarFile(j) {
  const d = docAt(j),
    e = eventOf(j),
    day = e.date.replaceAll('-', '');
  const utc = t => t.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  // 제목이나 주소에 섞인 줄바꿈이 달력 파일의 새 줄이 되지 않게 한 줄로 편다
  const flat = v => String(v).replace(/[\u0000-\u001f\u007f\u0085\u2028\u2029]+/g, ' ');
  const name = flat(d.name + ' ' + e.stage)
    .replace(/신청 신청/g, '신청')
    .replace(/[,;\\]/g, '\\$&');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Xwing//KAU Notices//KO',
    'BEGIN:VEVENT',
    `UID:${d.id.replace(/[^\w]/g, '')}-${detailKind || 'end'}-${day}@kau-notice-helper`,
    'DTSTAMP:' + utc(new Date()),
    e.tm ? 'DTSTART:' + utc(new Date(e.date + 'T' + e.tm + ':00+09:00')) : 'DTSTART;VALUE=DATE:' + day,
    'SUMMARY:' + name,
    'URL:' + (SCHOOL_URL.test(d.url) ? d.url.replace(/[\s\u0000-\u001f\u007f\u0085\u2028\u2029].*$/s, '') : 'https://www.kau.ac.kr'),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' }));
  a.download = flat(d.name).replace(/[\\/:*?"<>|]/g, ' ') + '.ics';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  toast('받은 파일을 열어 달력에 추가하세요.');
}

/* ───────── 누르기 ───────── */
const tab = (name, change) => {
  if (isTabRoot(name)) return begin(name, change);
  if (phase !== name || hidden) return go(name, -1, change);
  change?.();
  render();
};
const actions = {
  home: () => tab('start'),
  back,
  demo: (n, v, at) => actionFor(['home', 'find', 'agenda', 'saved', 'counsel'][n], at),
  find: () => tab('find'),
  fresh: () => tab('find', () => (clearFields(), (filterSort = 'new'))),
  openings: () => tab('find', () => (clearFields(), (filterState = 'open'), (filterSort = 'active'))),
  saved: () => tab('saved'),
  past: () => tab('past'),
  agenda: () => tab('agenda'),
  counsel: () => tab('counsel', () => (advice = choice = '')),
  compare: () => tab('compare', () => pickCompare(prevState.at(-1)?.notice)),
  menu: () => go('menu'),
  handoff: n => KauHand.open(n),
  handTask: n => KauHand.choose(n),
  handCopy: (n, value) => KauHand.copy(value),
  about: () => go('about', -1),
  boardmenu: () => go('boardmenu', -1),
  detail: n => go('detail', n),
  src: n => go('src', n),
  files: n => go('files', n),
  event: n => go('event', n, () => (detailKind = canAdd(docAt(n), 'end') ? 'end' : 'start')),
  eventkind: (n, v, at) => ((detailKind = v), render(at)),
  connect: n => connect(n),
  read: n => connect(n, true),
  field: n => askField(n),
  try: (n, v) => ask(v, { quiet: true }),
  ask() {
    cancelWait();
    savePage();
    phase = 'ask';
    liveState = null;
    notice = -1;
    render();
    $('.talk input')?.focus();
  },
  replay: n => replay(n),
  forget() {
    forgetSearches();
    findSlot = null;
    toast('최근 검색을 지웠어요.');
    render();
  },
  advice: n => go('counsel', -1, () => (advice = n)),
  choose: n => go('counsel', -1, () => ((choice = n), noteSearch({ t: 'counsel', a: TOPICS[advice]?.[0], c: PEOPLE[n]?.[0] }))),
  board: (n, v) => openBoard(v),
  siteSearch: () => openBoard('전체', true),
  siteBack() {
    // 목록에서 바로 온 글이면 보던 자리로, 아니면 지금 게시판 목록으로
    if (prevState.at(-1)?.upper !== 'read' && prevState.length) return back();
    if (!isTabRoot(phase)) savePage();
    upper = '';
    chosen = -1;
    updateCampus();
    render();
  },
  siteMore() {
    siteLimit += 15;
    $('.siterows').innerHTML = siteRows();
  },
  save(n, v, at) {
    const on = !saved.has(n);
    if (on) saved.add(n);
    else saved.delete(n);
    toast(on ? '저장함에 추가했어요.' : '저장한 글에서 뺐어요.');
    keepSaved();
    render(at);
  },
  theme() {
    theme = theme === 'dark' ? 'light' : 'dark';
    keep('theme', theme);
    if (!kauPanel) $('#bar').innerHTML = topBrand();
    $('.switchrow[data-act^="theme"]')?.setAttribute('aria-checked', String(theme === 'dark'));
    updateSteps();
  },
  mobile: (n, v, at) => changeView('mobile', at),
  pc: (n, v, at) => changeView('pc', at),
  zoom(n, v) {
    pane = v;
    if (pane === 'chat' && hidden) {
      hidden = false;
      render();
    }
    fit();
  },
  hide() {
    if (!popupView()) return;
    if (kauPanel) return kauPanel.close();
    hidden = !hidden;
    if (hidden && pane === 'chat') pane = 'both';
    render();
  },
  enlarge(n, v, at) {
    if (!popupView()) return;
    tall = !tall;
    render(at);
  },
  ics: n => calendarFile(n),
  clear: () => (clearFields(), render()),
  filters: () => toggleFilters(!filterDraft),
  filterClose: () => toggleFilters(false),
  filterReset() {
    filterDraft = { ...filterDefaults };
    syncFilterFields();
  },
  pick(n, v) {
    const cut = v.indexOf(':');
    changeFilter(v.slice(0, cut), v.slice(cut + 1));
  },
  filterApply() {
    applyFilters(filterDraft);
    focusFilter();
  },
  filterRemove(n, field) {
    if (!Object.hasOwn(filterDefaults, field)) return;
    applyFilters({ ...currentFilters(), [field]: filterDefaults[field] });
    focusFilter();
  },
  sort: (n, v) => ((filterSort = v), applyFilters()),
  refine() {
    const word = liveState.keyword;
    clearFields();
    searchTerm = word;
    go('find', -1);
  },
  moreFind: (n, v, at) => ((limit += 12), render(at)),
  more: (n, v, at) => ((liveState.limit += 10), render(at)),
  calmove(n) {
    calFrom = dayPlus(calFrom || weekStart(clock().date), n * 35);
    calSel = '';
    render();
  },
  calday: (n, v, at) => ((calSel = v), render(at)),
  caltoday: () => ((calFrom = calSel = ''), render()),
  calmode: (n, v) => ((calScope = v), (calSel = ''), render()),
  reload() {
    loadError = false;
    ready = boot();
    updateCampus();
    render();
  },
};
function changeView(name, at) {
  if (view === name) return;
  view = name;
  pane = 'both';
  showCase(at);
}
function actionFor(code) {
  const cut = code.indexOf(':'),
    name = cut < 0 ? code : code.slice(0, cut),
    value = cut < 0 ? '' : code.slice(cut + 1);
  actions[name]?.(+value, value, $('.widget .scroll')?.scrollTop || 0);
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled || b.closest('[inert]')) return;
  const act = b.dataset.act;
  actionFor(act);
  // 자판으로 눌렀으면 다시 그린 뒤에도 초점을 잃지 않게 한다
  if (e.detail === 0 && !document.activeElement?.matches('input'))
    (
      $$('button[data-act]').find(t => t.dataset.act === act && t.offsetWidth && !t.closest('[inert]')) ||
      $('.widgethead button') ||
      $('.launcher')
    )?.focus({ preventScroll: true });
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.matches('.lookup')) return applyFilters();
  if (!e.target.matches('.talk')) return;
  const box = e.target.querySelector('input');
  if (!box.value.trim()) return box.focus();
  if (pending) return toast('앞 질문의 답을 찾고 있어요.');
  ask(box.value);
});
document.addEventListener('input', e => {
  if (e.target.matches('.talk input')) draft = e.target.value;
  if (e.target.matches('.searchBoard')) {
    siteWord = e.target.value.trim();
    siteLimit = 15;
    $('.siterows').innerHTML = siteRows();
  }
});
document.addEventListener('change', e => {
  const t = e.target,
    { field, check, select } = t.dataset,
    at = $('.widget .scroll')?.scrollTop || 0;
  if (field) return changeFilter(field, t.value);
  if (check !== undefined) {
    if (t.checked) checked.add(check);
    else checked.delete(check);
    keep('checks', [...checked]);
    render(at);
    $$('[data-check]')
      .find(x => x.dataset.check === check)
      ?.focus({ preventScroll: true });
  }
  if (select !== undefined) {
    const side = +select,
      j = +t.value;
    if (j === compare[1 - side]) compare[1 - side] = compare[side];
    compare[side] = j;
    render(at);
    $(`[data-select="${side}"]`)?.focus({ preventScroll: true });
  }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
  actionFor(hidden ? 'hide' : tall ? 'enlarge' : isTabRoot(phase) ? 'hide' : 'back');
});
window.addEventListener('resize', fit);

/* ───────── 처음 열기와 새 자료 확인 ───────── */
async function boot() {
  try {
    if (!worker) startWorker();
    readStatus().then(updateStamp);
    await openData();
    recallSaved();
  } catch (e) {
    loadError = true;
    console.error(e.message);
  }
  refreshView(true);
}
let checking = false;
async function checkFresh() {
  if (fixedClock || document.hidden || checking || pending || !loaded) return;
  checking = true;
  try {
    const before = serverStatus?.last_publish;
    const now = (await readStatus())?.last_publish;
    if (now && now !== before) {
      const added = await openData();
      if (added.length) toast(`새 공지 ${added.length}건이 올라왔어요.`);
    } else await restate();
    refreshView(true);
  } catch (e) {
    console.error(e.message);
  }
  checking = false;
}
let ready;
if (!kauPanel?.blocked) {
  setInterval(checkFresh, 5 * 60 * 1000);
  document.addEventListener('visibilitychange', checkFresh);
  theme = recall('theme') === 'dark' ? 'dark' : 'light';
  recallSearches();
  const firstQuestion = initialRoute();
  showCase();
  document.fonts.ready.then(fit);
  ready = boot();
  kauPanel?.ready();
  if (firstQuestion) ask(firstQuestion, { quiet: true });
}

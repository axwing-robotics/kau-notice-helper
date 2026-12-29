/* 화면 상태와 움직임: 쪽 이동, 누르기, 질문, 새 자료 확인 */
'use strict';
let phase = 'start', // 지금 보이는 쪽
  drawn = '', // 방금 그린 쪽. 시트가 새로 열릴 때만 움직임을 준다
  tall = false, // 학교 페이지에 띄운 창을 전체 화면으로 키웠는지
  wide = false, // 넓은 화면이라 두 칸으로 그리는지
  theme = 'light';
let notice = -1, // 지금 이야기하는 공지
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
  calMonth = '', // 일정에 보이는 달('2027-01'). 비어 있으면 이번 달
  calSel = '';
let advice = '',
  choice = '',
  compare = [-1, -1], // 견줄 공지의 자리. 빈 칸은 -1이다
  pickWord = '', // 비교할 공지를 찾는 말
  pickLimit = 10;
let findSlot = null; // 찾기 화면의 지금 조건을 남긴 최근 검색. 조건만 바꾸는 동안에는 이 기록을 갈아 끼운다
const prevState = [];
const isTabRoot = name => ['start', 'find', 'agenda', 'saved'].includes(name);
const activeTab = () => (isTabRoot(phase) ? phase : prevState[0]?.phase || 'start');
const tabScroll = new Map();
const linked = () => notice >= 0 && ['context', 'detail', 'prep', 'src', 'files', 'ask', 'event'].includes(phase);

/* ───────── 그리기 ─────────
 * 휴대폰, 학교 페이지에 띄운 작은 창, 전체 화면이 모두 같은 쪽을 그린다. 자리가 넓으면 두 칸으로 나눠 놓을 뿐이다 */
/** 두 칸을 놓을 자리가 있는지. 단독 사이트는 창이 넓을 때, 학교 페이지에 띄운 창은 전체 화면으로 키웠을 때다 */
const roomy = window.matchMedia('(min-width: 1000px) and (min-height: 540px)');
const isWide = () => roomy.matches && (!kauPanel || tall);
/** 지금 쪽이 놓인 칸의 움직이는 자리 */
const scroller = () => $(!wide ? '.widget .scroll' : inMain(phase) ? '.main .scroll' : '.pane .scroll');
function render(at = 0) {
  const box = $('#studio');
  kauPanel?.size(tall);
  wide = isWide();
  if (wide) renderWide(box, at);
  else {
    box.innerHTML = `<section class="widget${rising()}" aria-label="공지 도우미">${frame()}</section>`;
    $('.widget .scroll').scrollTop = at;
    const under = isSheet(phase) && $('.under .scroll');
    if (under) under.scrollTop = prevState.findLast(p => !isSheet(p.phase))?.scroll || 0;
  }
  drawn = phase;
  paint();
  loadNeeds();
}
const rising = () => (isSheet(phase) && phase !== drawn ? ' rising' : '');
/** 밝기를 맞춘다. 휴대폰 브라우저의 위쪽 띠도 지금 화면의 바탕색을 따른다 */
function paint() {
  const gray = wide || phase === 'start';
  document.documentElement.dataset.theme = theme;
  $('meta[name=theme-color]')?.setAttribute('content', theme === 'dark' ? (gray ? '#101013' : '#17171c') : gray ? '#f2f4f6' : '#ffffff');
}
/** 넓은 화면은 두 칸을 함께 그린다. 바뀌지 않은 칸은 읽던 자리를 지킨다 */
let drawnMain = '',
  drawnPane = '';
function renderWide(box, at) {
  const spots = wideSpots(),
    last = spots.opened.at(-1),
    mainKey = spots.road.length + spots.main.phase + (spots.main.liveState?.q || '');
  const was = [$('.main .scroll')?.scrollTop || 0, $('.pane .scroll')?.scrollTop || 0];
  box.innerHTML = `<section class="widget wide${rising()}" aria-label="공지 도우미">${wideFrame()}</section>`;
  const first = side, // wideFrame이 고른 오른쪽 첫 쪽
    paneKey = last ? spots.opened.length + last.phase + last.notice : 'first' + first + (spots.main.phase === 'agenda' ? calSel + calMonth : '');
  const left = $('.main .scroll'),
    pane = $('.pane .scroll');
  left.scrollTop = inMain(phase) ? at : mainKey === drawnMain ? was[0] : spots.main.scroll || 0;
  if (pane) pane.scrollTop = paneKey === drawnPane ? was[1] : last ? at : 0;
  drawnMain = mainKey;
  drawnPane = paneKey;
  // 오른쪽에 펼친 공지가 왼쪽 목록의 어느 줄인지 표시한다
  const j = last ? last.notice : first?.[1];
  if (j >= 0) for (const act of ['detail:' + j, 'src:' + j]) $$(`.main [data-act="${act}"]`).at(-1)?.classList.add('picked');
  // 근거가 바로 오른쪽에 펼쳐져 있으면 마지막 답의 근거 단추는 같은 것을 두 번 보이는 셈이다
  if (spots.main.phase === 'ask' && (last || { phase: first?.[0] }).phase === 'src')
    $$('.main .turn').at(-1)?.querySelector('.srcbtn.picked')?.classList.add('shown');
}
/** 왼쪽에서 다른 것을 고르면 오른쪽에 열어 둔 쪽들은 걷어 낸다 */
function closePane() {
  if (inMain(phase)) return;
  while (!inMain(phase) && prevState.length) usePage(prevState.pop());
  if (!inMain(phase)) ((phase = 'start'), (notice = -1));
  matchTrail();
}
/** 자료가 새로 왔을 때 글만 바꾼다. 쓰던 질문과 읽던 자리는 그대로 둔다 */
function refreshView() {
  if (wide) {
    // 쓰던 칸은 건드리지 않고 나머지 칸만 다시 그린다
    const typing = document.activeElement?.matches('input,select') && document.activeElement.closest('.main');
    if (!typing) return render(scroller()?.scrollTop || 0);
    const next = document.createElement('div');
    next.innerHTML = wideFrame();
    if (phase === 'start') $('.main .homebody').innerHTML = homeBody();
    if ($('.pane')) $('.pane').innerHTML = next.querySelector('.pane')?.innerHTML || '';
    return loadNeeds();
  }
  const box = $('.widget .scroll');
  if (box && !(document.activeElement?.matches('input,select') && box.contains(document.activeElement))) {
    const at = box.scrollTop;
    box.innerHTML = contentView();
    box.scrollTop = at;
  } else if (box && phase === 'start') $('.homebody').innerHTML = homeBody(); // 질문을 쓰는 동안에도 아래 카드는 새로 그린다
  if (isSheet(phase) && $('.sheethead b')) $('.sheethead b').textContent = sheetName();
  loadNeeds();
}
/** 이어 물은 대화에서 방금 물은 말이 맨 위에 오게 한다 */
function showTurn() {
  const box = wide ? $('.main .scroll') : $('.widget .scroll'),
    turn = $$('.widget .turn').at(-1);
  if (!box || !turn || !liveState?.before?.length) return;
  box.scrollTop += turn.getBoundingClientRect().top - box.getBoundingClientRect().top - 8;
}
async function loadNeeds() {
  if (!loaded) return;
  const list = missing(needs());
  if (!list.length) return;
  await needDocs(list);
  refreshView();
  if (phase === 'ask') showTurn();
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
  prevState.push({ ...pageState(), scroll: scroller()?.scrollTop || 0 });
  matchTrail();
}
function clearTrail(root) {
  const first = prevState[0];
  if (first) tabScroll.set(first.phase, first.scroll);
  else if (isTabRoot(phase)) tabScroll.set(phase, scroller()?.scrollTop || 0);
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
  const beside = wide && !inMain(phase),
    p = prevState.pop();
  usePage(p);
  render(beside && inMain(phase) ? $('.main .scroll').scrollTop : p.scroll);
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
function go(next, j = notice, change) {
  if (isTabRoot(next)) return begin(next, change, true);
  cancelWait();
  savePage();
  phase = next;
  notice = j;
  change?.();
  retry(j);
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
  render(resetScroll ? 0 : tabScroll.get(root));
}
/** 공지 하나를 연결한다. 이어서 묻는 말은 이 공지에서 답을 찾는다 */
function connect(j) {
  if (!docAt(j)) return;
  cancelWait();
  savePage();
  retry(j);
  notice = j;
  phase = 'context';
  render();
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
/** Esc 한 번에 한 겹씩 걷는다: 필터, 올라온 시트, 전체 화면. 걷을 것이 없으면 false를 돌려주고, 학교 페이지에 띄운 창은 그때 닫힌다 */
function peel() {
  if (filterDraft) toggleFilters(false);
  else if (isSheet(phase) || (!kauPanel && !isTabRoot(phase))) back();
  else if (tall) actionFor('enlarge');
  else return false;
  return true;
}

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
    state = { q, from, wait: true, ids: [], before: phase === 'ask' ? talked() : [] };
  let at = from === undefined && linked() ? notice : -1;
  const noted = quiet ? null : noteSearch({ t: 'ask', q, id: at >= 0 ? docAt(at).id : from });
  if (phase !== 'ask') savePage();
  draft = '';
  phase = 'ask';
  liveState = state;
  pending = true;
  const finish = extra => {
    pending = false;
    Object.assign(state, { limit: 8 }, extra, { wait: false });
    // 물은 날짜에는 없고 다른 날짜의 공지 하나만 알려 줬으면, 이어 묻는 말은 그 공지에 대한 것이다
    const sole = state.ids.length ? state.ids : state.also?.ids || [];
    notice = sole.length === 1 && !state.other ? sole[0] : -1;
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
    if (r.talk) {
      // 인사나 맞장구에는 짧게 답하고, 읽던 공지는 그대로 두어 다음 질문이 이어지게 한다
      if (noted) dropSearch(noted);
      return finish({ answer: r.answer, talk: r.talk, ids: at >= 0 ? [at] : [] });
    }
    if (r.server && r.office) return finish({ ...r.office, mode: 'office', ids: [], server: true, answer: r.answer });
    if (!r.server && fixed && !byDate) return finish(fixed);
    if (!r.server && lines && !r.schedule) return finish({ parts: lines, quote: true, ids: [at] });
    fill(r.docs);
    const seats = list => list.map(id => byDoc.get(id)).filter(k => k !== undefined),
      ids = seats(r.ids);
    finish({
      answer: simplify(r.answer),
      parts: compactParts(r.parts),
      ids: r.server ? ids : sortSubset(ids, q),
      page: r.page,
      attachment: r.attachment,
      lesson: r.lesson,
      schedule: r.schedule,
      about: !!r.about,
      also: r.also && { ...r.also, ids: seats(r.also.ids) },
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
const seekNew = () => ((pickWord = ''), (pickLimit = 10));
const tab = (name, change) => {
  if (isTabRoot(name)) return begin(name, change);
  if (phase !== name) return go(name, -1, change);
  change?.();
  render();
};
const actions = {
  home: () => tab('start'),
  back,
  find: () => tab('find'),
  fresh: () => tab('find', () => (clearFields(), (filterSort = 'new'))),
  openings: (n, board) => tab('find', () => (clearFields(), (filterBoard = board || '전체'), (filterState = 'open'), (filterSort = 'active'))),
  saved: () => tab('saved'),
  past: () => tab('past'),
  agenda: () => tab('agenda'),
  counsel: () => tab('counsel', () => (advice = choice = '')),
  compare: () => tab('compare', () => seekNew()),
  seek: () => $('.pickfind input')?.focus(),
  put(n) {
    const at = compare.indexOf(-1);
    if (at < 0 || compare.includes(n)) return;
    compare[at] = n;
    seekNew();
    render();
  },
  drop: n => ((compare[n] = -1), seekNew(), render()),
  moreput: (n, v, at) => ((pickLimit += 10), render(at)),
  renew: () => ((compare = [-1, -1]), seekNew(), render()),
  menu: () => go('menu'),
  handoff: n => KauHand.open(n),
  handTask: n => KauHand.choose(n),
  handCopy: () => KauHand.copy(),
  about: () => go('about', -1),
  detail: n => go('detail', n),
  src: n => go('src', n),
  files: n => go('files', n),
  event: n => go('event', n, () => (detailKind = canAdd(docAt(n), 'end') ? 'end' : 'start')),
  eventkind: (n, v, at) => ((detailKind = v), render(at)),
  connect: n => connect(n),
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
    $('.switchrow[data-act^="theme"]')?.setAttribute('aria-checked', String(theme === 'dark'));
    paint();
  },
  hide: () => kauPanel?.close(),
  enlarge(n, v, at) {
    if (!kauPanel) return;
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
    const month = monthPlus(calMonth || thisMonth(), n);
    calMonth = month === thisMonth() ? '' : month;
    calSel = '';
    render();
  },
  calday: (n, v, at) => ((calSel = v), render(at)),
  caltoday: () => ((calMonth = calSel = ''), render()),
  calmode: (n, v) => ((calScope = v), (calSel = ''), render()),
  reload() {
    loadError = false;
    ready = boot();
    render();
  },
};
function actionFor(code) {
  const cut = code.indexOf(':'),
    name = cut < 0 ? code : code.slice(0, cut),
    value = cut < 0 ? '' : code.slice(cut + 1);
  actions[name]?.(+value, value, scroller()?.scrollTop || 0);
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled || b.closest('[inert]')) return;
  const act = b.dataset.act;
  if (
    wide &&
    !b.closest('.pane') &&
    !/^(?:save|more|moreFind|filters|filterClose|filterReset|pick|theme|enlarge|hide|home|find|agenda|saved|about|back)(?::|$)/.test(act)
  )
    closePane();
  actionFor(act);
  // 자판으로 눌렀으면 다시 그린 뒤에도 초점을 잃지 않게 한다
  if (e.detail === 0 && !document.activeElement?.matches('input'))
    ($$('button[data-act]').find(t => t.dataset.act === act && t.offsetWidth && !t.closest('[inert]')) || $('.widgethead button'))?.focus({
      preventScroll: true,
    });
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.matches('.pickfind')) return e.target.querySelector('input').blur(); // 찾은 공지는 쓰는 동안 이미 나와 있다
  if (e.target.matches('.lookup')) return applyFilters();
  if (!e.target.matches('.talk')) return;
  const box = e.target.querySelector('input');
  if (!box.value.trim()) return box.focus();
  if (pending) return toast('앞 질문의 답을 찾고 있어요.');
  ask(box.value);
});
document.addEventListener('input', e => {
  if (e.target.matches('.talk input')) draft = e.target.value;
  // 글을 쓰는 칸은 그대로 두고 아래 목록만 바꾼다. 칸까지 다시 그리면 한글을 치다가 끊긴다
  if (e.target.matches('.pickfind input')) {
    pickWord = e.target.value;
    pickLimit = 10;
    $('#picklist').innerHTML = pickList();
  }
});
document.addEventListener('change', e => {
  const t = e.target,
    { field, check } = t.dataset,
    at = scroller()?.scrollTop || 0;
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
});
if (kauPanel) kauPanel.peel = peel;
else document.addEventListener('keydown', e => e.key === 'Escape' && !e.isComposing && !e.ctrlKey && !e.metaKey && !e.altKey && peel());
window.addEventListener('resize', () => isWide() !== wide && render(scroller()?.scrollTop || 0));

/* ───────── 페이지를 옮겨도 이어지는 대화 ─────────
 * 학교 페이지에 띄운 창은 다른 페이지로 넘어가면 함께 사라진다. 떠날 때 보던 쪽과 대화를 이 탭에만 적어 두고 다음 페이지에서 그대로 잇는다.
 * 공지는 화면 안의 자리 대신 공지 번호로 적어, 그사이 자료가 바뀌어도 다른 공지로 바뀌지 않게 한다 */
const TALK = 'kau:notices:talk';
const idOf = j => docAt(j)?.id || '',
  seatOf = id => byDoc.get(id) ?? -1;
/** 한 쪽과 그 대화에 든 공지를 모두 바꿔 적는다(자리에서 번호로, 번호에서 자리로) */
function recast(p, to) {
  const all = list => list?.map(to).filter(x => x !== '' && x !== -1),
    turn = r =>
      r && { ...r, ids: all(r.ids) || [], later: all(r.later), also: r.also && { ...r.also, ids: all(r.also.ids) }, before: r.before?.map(turn) };
  return { ...p, notice: to(p.notice), liveState: turn(p.liveState), delegation: null };
}
function keepTalk() {
  if (!loaded) return; // 자료를 못 읽은 페이지에서는 앞 페이지가 적어 둔 것을 지우지 않는다
  // 비서에게 맡기는 글은 연 순간의 자료로 만든 것이라 잇지 않는다
  const trail = [...prevState, { ...pageState(), scroll: scroller()?.scrollTop || 0 }].filter(p => p.phase !== 'handoff');
  const find = { ...currentFilters(), word: searchTerm, sort: filterSort, limit };
  try {
    sessionStorage.setItem(
      TALK,
      JSON.stringify({
        v: APP_VERSION,
        trail: trail.map(p => recast(p, idOf)),
        find,
        cal: [calScope, calMonth, calSel],
        compare: compare.map(idOf),
        draft,
      }),
    );
  } catch {
    /* 저장소가 막혀 있거나 꽉 찼으면 다음 페이지는 첫 화면부터 연다 */
  }
}
/** 앞 페이지에서 적어 둔 것. 없거나 판이 다르면 null */
function keptTalk() {
  try {
    const kept = JSON.parse(sessionStorage.getItem(TALK) || 'null');
    return kept?.v === APP_VERSION ? kept : null;
  } catch {
    return null; // 저장소가 막혀 있다
  }
}
/** 앞 페이지에서 보던 쪽을 편다 */
async function resumeTalk() {
  const kept = keptTalk();
  if (!kept) return;
  const trail = kept.trail.map(p => recast(p, seatOf)),
    gone = trail.findIndex(p => p.notice < 0 && ['context', 'detail', 'src', 'files', 'event'].includes(p.phase));
  if (gone >= 0) trail.length = gone; // 그사이 내려간 공지를 보던 쪽부터는 버린다
  const last = trail.pop();
  if (!last) return;
  cancelWait();
  setFilters(kept.find);
  ({ word: searchTerm, sort: filterSort, limit } = kept.find);
  [calScope, calMonth, calSel] = kept.cal;
  compare = kept.compare.map(seatOf);
  draft = kept.draft;
  prevState.splice(0, prevState.length, ...trail);
  usePage(last);
  await needDocs(missing(needs())); // 공지 글까지 받은 뒤에 그려야 읽던 자리로 돌아간다
  render(last.scroll);
  if (!liveState?.wait) return;
  // 답을 기다리다 넘어왔으면 그 질문을 다시 보낸다
  const { q, from, before } = liveState;
  liveState = before.length ? { ...before.at(-1), before: before.slice(0, -1) } : null;
  ask(q, { quiet: true, from });
}
/** 하던 대화가 있으면 잇는다. 아직 묻기 전이면 지금 보고 있는 공지부터 보인다. 잇는 일이 겹치면 차례로 한다 */
let picked = Promise.resolve();
const pickUp = () => (picked = picked.then(pickUpNow, pickUpNow));
async function pickUpNow() {
  if (!loaded) return;
  try {
    await resumeTalk();
  } catch (e) {
    console.error(e.message);
    begin();
  }
  const here = seatOf(kauPanel.notice);
  if (here < 0 || here === notice || !['start', 'context'].includes(phase)) return;
  if (phase === 'context') back(); // 앞 페이지의 공지는 지금 공지로 갈아 끼운다
  connect(here);
}
/** 학교 페이지에 띄운 창의 첫 화면 */
async function greet() {
  window.addEventListener('pagehide', keepTalk);
  // 브라우저의 뒤로 가기로 돌아온 페이지는 떠날 때 모습으로 살아난다. 그사이 다른 페이지에서 나눈 대화를 잇는다.
  // 크롬은 되살아난 페이지를 먼저 깨우고 떠나는 페이지가 그 뒤에 적는다. 적힌 것이 바뀌었다는 알림이 오면 다시 잇는다
  const again = () => ready.then(pickUp);
  window.addEventListener('pageshow', e => e.persisted && again());
  window.addEventListener('storage', e => e.key === TALK && e.newValue && again());
  if (kauPanel.notice || keptTalk()) {
    await Promise.race([ready, new Promise(ok => setTimeout(ok, 5000))]);
    if (!loaded) {
      kauPanel.ready();
      await ready;
      if (phase !== 'start' || draft) return; // 기다리는 동안 먼저 쓰기 시작했으면 그대로 둔다
    }
    await pickUp();
  }
  kauPanel.ready();
}

/* ───────── 처음 열기와 새 자료 확인 ───────── */
async function boot() {
  try {
    if (!worker) startWorker();
    readStatus();
    await openData();
    recallSaved();
  } catch (e) {
    loadError = true;
    console.error(e.message);
  }
  refreshView();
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
    refreshView();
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
  $('#studio').className = kauPanel ? 'popup' : 'web';
  const firstQuestion = initialRoute();
  render();
  ready = boot();
  if (kauPanel) greet();
  if (firstQuestion) ask(firstQuestion, { quiet: true });
}

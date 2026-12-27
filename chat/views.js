/* 화면 그리기: 게시판, 도우미 창, 그 안의 쪽들. 상태는 app.js가 갖고 여기서는 글만 만든다 */
'use strict';

/* ───────── 함께 쓰는 조각 ───────── */
const isave = j => {
  const on = saved.has(j);
  return btn('save:' + j, ic('bookmark', 20), 'ico' + (on ? ' starred' : ''), on ? '저장 취소' : '공지 저장', `aria-pressed="${on}"`);
};
const sourceLink = d => aLink(d.url, '학교 원문 열기' + ic('open', 16), 'outline');
const fileRows = list => list.map(a => aLink(a.u, ic('clip', 18) + `<span>${esc(a.n)}</span>` + ic('open', 15), 'row')).join('');
const waiting = '<p class="muted" role="status">공지 글을 불러오고 있어요.</p>';
const loading = () =>
  loadError
    ? emptyBox('공지 자료를 불러오지 못했어요.', '인터넷 연결을 확인한 뒤 다시 시도해 주세요.', outline('reload', '다시 불러오기', 'refresh'))
    : '<p class="muted" role="status">공지를 불러오고 있어요.</p>';

// 날짜를 한국 시각의 달력 날짜끼리 비교한다. 게시일이나 행사일을 마감일로 쓰지 않는다.
const noticeDay = s => {
  if (!/^\d{4}-\d\d-\d\d$/.test(s)) return '';
  const day = new Date(s);
  return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === s ? s : '';
};
const noticeHm = t => (typeof t === 'string' && /^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(t) ? t.padStart(5, '0') : '');
const noticeTime = (day, hm = '') => (day ? `<time datetime="${day}${hm ? 'T' + hm + '+09:00' : ''}">${dots(day)}${hm ? ' ' + hm : ''}</time>` : '');
const noticePost = d => (noticeDay(d.date) ? `<span class="notice-post">게시 ${noticeTime(d.date)}</span>` : '');

function noticeDate(d, scope = '') {
  const application = ['open', 'upcoming', 'closed'].includes(d.state);
  const start = application ? noticeDay(d.start) : '',
    end = application ? noticeDay(d.end) : '';
  const { date, hm } = clock();
  const past = (day, time) => day < date || (day === date && !!time && time < hm);
  const beg = noticeHm(d.beg),
    tm = noticeHm(d.tm);
  const closed = d.state === 'closed' || (end && past(end, tm));
  const before = start > date || (start === date && beg > hm);
  const showStart = start && (scope === 'start' || (!scope && !closed && (before || !end)));
  let label,
    value,
    state,
    left = '';
  if (!scope && showStart && end && !closed) {
    const opening = noticeDate(d, 'start');
    const closing = noticeDate(d, 'end');
    return { ...closing, html: opening.html + closing.html };
  }
  if (showStart) {
    label = '신청 시작';
    value = noticeTime(start, beg);
    state = before ? 'upcoming' : 'info';
  } else if (end) {
    label = closed ? '마감' : '마감일';
    value = noticeTime(end, tm);
    state = closed ? 'closed' : before ? 'upcoming' : 'open';
    if (!closed) {
      const days = (Date.parse(end) - Date.parse(date)) / 86400000;
      left = ` <span class="date-left">${days ? 'D-' + days : 'D-day'}</span>`;
    }
  } else {
    const status = d.state === 'rolling' ? '상시' : stateText(d);
    const prefix = status === '게시' ? '' : `<strong>${status}</strong> · `;
    return { posted: true, html: `<span class="date-line">${prefix}${noticePost(d)}</span>` };
  }
  const html = `<span class="date-line"><strong class="st-${state}">${label}</strong> ${value}${left}</span>`;
  return { html, left, past: showStart ? past(start, beg) : closed };
}

/** 공지 한 줄. 최신순에서는 대표 날짜가 게시일이 아닐 때만 게시일을 덧붙인다. */
function record(j, scope = '', showPosted = false) {
  const d = docAt(j);
  if (!d) return '';
  const when = noticeDate(d, scope);
  const noTime = scope && !noticeHm(scope === 'start' ? d.beg : d.tm);
  const tail = noTime ? ' · 시각 미표기' : showPosted && !when.posted && noticeDay(d.date) ? ' · ' + noticePost(d) : '';
  return `<div class="resultItem"><button type="button" class="resultMain" data-act="detail:${j}"><span class="resmeta">${when.html}</span><b>${esc(d.title)}</b><small>${boardName(d.board)} · ${esc(d.dept || '한국항공대학교')}${tail}</small></button>${isave(j)}</div>`;
}
const results = (ids, max, more = 'more') =>
  ids
    .slice(0, max)
    .map(j => record(j))
    .join('') + (ids.length > max ? btn(more, '공지 더 보기' + ic('down', 16), 'morelist') : '');

const contextLine = j =>
  `<div class="contextline">${btn('connect:' + j, ic('doc', 16) + '<span>' + esc(docAt(j).name) + '</span>' + ic('down', 16), 'focusTitle')}${isave(j)}</div>`;

/** 공지 아래 단추: 준비 서류, 첨부, 원문 가운데 있는 것 하나와 일정 저장(남은 일정이 있을 때) */
function tools(j) {
  const d = docAt(j);
  const main = hasPapers(d)
    ? primary('prep:' + j, '준비 서류', 'tasks')
    : d.at?.length
      ? primary('files:' + j, '첨부 ' + d.at.length + '개', 'clip')
      : aLink(d.url, '학교 원문' + ic('open', 17), 'primary') || primary('src:' + j, '공지 원문', 'book');
  const left = ['open', 'upcoming'].includes(d.state) && noticeDay(d.end) && !noticeDate(d, 'end').past;
  return `<div class="pair">${main}${left ? outline('event:' + j, '일정 저장', 'calendar') : outline('connect:' + j, '이어 묻기', 'chat')}</div>${srcBtn(
    j,
    esc(d.dept || d.board) + ' 공지 근거' + (noticeDay(d.date) ? ' · ' + noticePost(d) : ''),
  )}`;
}

/* ───────── 바깥 틀 ───────── */
const stops = [
  ['home', '첫 화면', '검색하거나 읽고 있는 공지에 바로 질문'],
  ['search', '공지 찾기', '종류와 신청 상태, 게시 연도로 검색'],
  ['calendar', '캘린더', '신청 시작일과 마감일을 달력에서 확인'],
  ['bookmark', '저장함', '책갈피를 누른 공지를 한곳에서 확인'],
  ['chat', '맞춤 상담', '내 상황에 맞는 공지만 골라 보기'],
];
const themeName = () => (theme === 'dark' ? '라이트 모드' : '다크 모드');
const topBrand = () =>
  `<div class="identity"><img src="${art.icon}" alt=""><div><strong>KAU 공지 도우미</strong><span>엑스윙 학생 팀 시제품 · 학교 공식 서비스가 아닙니다</span></div></div><div class="switch" role="group" aria-label="보기 방식">${nav(
    'mobile',
    ic('phone') + '휴대폰 보기',
    view === 'mobile',
  )}${nav('pc', ic('monitor') + '홈페이지 예시', view === 'pc')}</div><div class="rightacts">${btn(
    'theme',
    ic(theme === 'dark' ? 'sun' : 'moon') + `<span>${theme === 'dark' ? '밝게' : '어둡게'}</span>`,
    'gridact',
    themeName(),
  )}${btn('about', ic('info', 17) + '<span>이용 안내</span>', 'gridact', '이용 안내')}</div>`;
const guide = () =>
  `<div class="caption"><span>한국항공대학교 홈페이지 공지에서 찾아요</span><h1>KAU 공지 도우미</h1><p>바로 묻거나, 공지를 읽다<br>궁금한 부분만 이어서 물어보세요.</p></div><nav aria-label="바로 가기" class="steps">${stops
    .map(([icon, name, text], n) => btn('demo:' + n, `<i>${ic(icon)}</i><span><b>${name}</b><small>${text}</small></span>`, 'step', name))
    .join('')}</nav><div class="sidefoot">${btn('hide', '', 'minor')}<small class="checkedAt"></small></div>`;
const phoneStatus = () =>
  '<div class="sys" aria-hidden="true"><b>9:41</b><i></i><svg width="64" height="14" viewBox="0 0 64 14" fill="currentColor"><path d="M2 12V9h3v3zm4 0V7h3v5zm4 0V4h3v8zm4 0V2h3v10zM22 5Q30-2 38 5l-2 2q-6-5-12 0zm3 3q5-5 10 0l-2 2q-3-3-6 0zm3 3q2-2 4 0l-2 2z"/><rect x="42" y="2" width="19" height="10" rx="2.4" fill="none" stroke="currentColor"/><rect x="44" y="4" width="15" height="6" rx="1"/><path d="M62 5h1.5v4H62z"/></svg></div>';

/* ───────── 학교 게시판 ───────── */
const siteList = () => {
  const list = board === '전체' ? archive : archive.filter(j => docAt(j).board === board);
  return siteWord ? filtered(list, siteWord) : list;
};
const shortBoard = b => (b === '장학/대출공지' ? '장학' : b.replace('공지', ''));
function siteRows() {
  if (!loaded) return `<div class="sitewait">${loading()}</div>`;
  const list = siteList();
  if (!list.length) return '<p class="fine">제목이나 부서에 그 말이 든 공지가 없어요.</p>';
  return (
    list
      .slice(0, siteLimit)
      .map(j => {
        const d = docAt(j),
          when = noticeDate(d);
        return btn(
          'read:' + j,
          `<span>${shortBoard(d.board)}</span><strong>${esc(d.title)}${when.posted ? '' : when.html}</strong><span>${esc(d.dept)}</span><span class="site-post"><span>게시</span> ${noticeTime(noticeDay(d.date))}</span>`,
          'siterow',
        );
      })
      .join('') + (list.length > siteLimit ? btn('siteMore', '공지 더 보기' + ic('down', 16), 'morelist') : '')
  );
}
/** digest가 계산한 기간만 다시 그린다. 공지에서 읽은 항목과 본문은 그대로 둔다. */
function noticeField(d, row) {
  if (!row.period && !row.rounds) return rowText(row.v);
  const period = () => (noticeDay(d.start) ? noticeDate(d, 'start').html : '') + noticeDate(d, 'end').html;
  if (row.period) return period();
  return row.rounds
    .map(x => {
      const name = x.n + x.unit + ': ';
      if (dated(d) && d.start === x.start && d.end === x.end) return name + period();
      return name + noticeTime(noticeDay(x.start), noticeHm(x.bt)) + ' ~ ' + noticeTime(noticeDay(x.end), noticeHm(x.et));
    })
    .join('<br>');
}
function siteArticle(j) {
  const d = docAt(j);
  const { list, lines } = digest(d);
  const text = list.map(r => `<p><b>${esc(r.name)}</b>${noticeField(d, r)}</p>`).join('') + lines.map(x => `<p>${rowText(x)}</p>`).join('');
  return `<article><h3>${esc(d.title)}</h3><small>${esc(d.dept)} &nbsp; ${noticePost(d)}</small><div class="articletext">${
    d.quote === undefined ? waiting : text || `<p>${noBody(d)}</p>`
  }</div><div class="articlefoot">${sourceLink(d)}${d.at?.length ? btn('files:' + j, ic('clip') + '첨부파일 ' + d.at.length + '개', 'outline') : ''}</div>${
    text ? '<p class="fine">공지의 일부만 옮긴 글이에요. 전체 내용은 학교 원문에서 확인하세요.</p>' : ''
  }<div class="pair">${btn('siteBack', '목록', 'outline')}${btn('connect:' + j, '이 글에 질문하기', 'primary')}</div></article>`;
}
function campus() {
  const reading = upper === 'read';
  const tabs = BOARDS.map(b => nav('board:' + b, boardName(b), !reading && b === board)).join('');
  const side = BOARDS.map(b => nav('board:' + b, b === '전체' ? '공지사항' : boardName(b), b === (reading ? docAt(chosen).board : board))).join('');
  const search = `<input class="searchBoard" type="search" maxlength="100" placeholder="공지 제목이나 부서" aria-label="게시판에서 찾기" value="${esc(siteWord)}">`;
  return `<div class="campus" aria-label="공지 게시판"><div class="camphead"><img src="${art.logo}" alt="한국항공대학교"><div class="fake-nav" aria-hidden="true"><span>KAU소식</span><span>입학/교육</span><b>항대생활</b><span>학교소개</span><span>연구/산학</span></div>${btn(
    'siteSearch',
    ic('search', 21),
    'ico',
    '공지 검색',
  )}${btn('boardmenu', ic('menu', 22), 'ico', '게시판 선택')}</div><div class="campmain"><div class="campnav"><b>항대생활</b><span>교육과정</span><span>수업 및 성적</span><span>학생민원</span><span>장학 및 대출</span><b>KAU광장</b>${side}</div><div class="board"><div class="desk-trail">항대생활 &nbsp; / &nbsp; KAU광장 &nbsp; / &nbsp; 공지사항</div><h2>${
    reading ? boardName(docAt(chosen).board) : board === '전체' ? '공지사항' : boardName(board)
  }</h2>${
    reading
      ? siteArticle(chosen)
      : `<div class="bnav">${tabs}</div>${upper === 'search' ? search : ''}<div class="sitetable"><div class="thead"><span>구분</span><span>제목</span><span>작성 부서</span><span>게시일</span></div><div class="siterows">${siteRows()}</div></div>`
  }</div></div></div>`;
}

/* ───────── 도우미 창 틀 ───────── */
const heads = {
  start: '공지 도우미',
  find: '공지 찾기',
  agenda: '캘린더',
  saved: '저장함',
  counsel: '맞춤 상담',
  context: '이 공지에 질문',
  detail: '공지 요약',
  ask: '대화',
  prep: '준비 서류',
  src: '근거 확인',
  files: '첨부파일',
  event: '일정 저장',
  past: '최근 검색',
  compare: '두 공지 비교',
  menu: '메뉴',
  handoff: 'AI 비서에게 맡기기',
  about: '이용 안내',
  boardmenu: '게시판 선택',
};
const head = () =>
  `<div class="widgethead">${
    isTabRoot(phase) ? `<img alt="" class="miniavatar" src="${art.face}">` : btn('back', ic('left', 22), 'ico', '이전 화면')
  }<b>${heads[phase]}</b><div class="flex"></div>${
    phase === 'menu' ? '' : btn('menu', popupView() ? ic('menu', 19) + '메뉴' : ic('menu', 22), 'headmenu', '메뉴 열기')
  }${
    popupView()
      ? btn('enlarge', ic(tall ? 'panel' : 'expand'), 'ico', tall ? '기본 크기' : '창 넓히기') +
        btn('hide', ic('close', 21), 'ico', '공지 도우미 접기')
      : ''
  }</div>`;
const NO_ENTRY = ['agenda', 'find', 'saved', 'menu', 'about', 'boardmenu', 'compare', 'handoff'];
const entry = () =>
  NO_ENTRY.includes(phase)
    ? ''
    : `<div class="entry"><form class="talk" role="search"><input type="text" maxlength="350" aria-label="공지 질문" autocomplete="off" enterkeyhint="send" placeholder="${
        linked() ? '이 공지에 이어 물어보세요' : '예: 장학생, 복학 신청 기간'
      }" value="${esc(draft)}"><button aria-label="질문 보내기" class="submit" type="submit">${ic('up', 19)}</button></form></div>`;
const bottomNav = () =>
  `<nav aria-label="도우미 탭" class="railnav">${[
    ['home', 'home', '홈', 'start'],
    ['find', 'search', '찾기', 'find'],
    ['agenda', 'calendar', '일정', 'agenda'],
    ['saved', 'bookmark', '저장함', 'saved'],
  ]
    .map(([a, icon, label, root]) => {
      const on = activeTab() === root;
      return btn(a, ic(icon, 20) + `<span>${label}</span>`, on ? 'on' : '', '', `aria-pressed="${on}"${on ? ' aria-current="page"' : ''}`);
    })
    .join('')}</nav>`;

/* ───────── 첫 화면과 메뉴 ───────── */
/** 최근 검색 한 줄에 보일 글: [아이콘, 찾은 것, 어디서 어떻게 찾았는지] */
function searchLabel(e) {
  if (e.t === 'ask') {
    const d = e.id ? docAt(byDoc.get(e.id)) : null;
    return ['chat', e.q, d ? '질문 · ' + d.name : '질문'];
  }
  if (e.t === 'counsel') return ['tasks', e.a + ', ' + e.c, '맞춤 상담'];
  const terms = [
    e.b !== '전체' && boardName(e.b),
    e.s !== 'all' && STATES[e.s],
    (e.f || e.y) && (e.f || '처음') + ' ~ ' + (e.y || '현재') + ' 게시',
    e.o === 'active' ? '마감 임박순' : '최신순',
  ].filter(Boolean);
  return ['search', e.w || terms.join(' · '), ['공지 찾기', ...(e.w ? terms : [])].join(' · ')];
}
function homeView() {
  const newest = archive.length ? docAt(archive[0]).date : '';
  return `<div class="hello"><div><h2>학교 공지,<br>물어보세요</h2><p>${
    loaded
      ? '공지 ' + archive.length.toLocaleString('ko-KR') + '건에서 찾아요.'
      : loadError
        ? '공지 자료를 불러오지 못했어요.'
        : '공지를 불러오고 있어요.'
  }</p></div><img src="${art.hello}" alt=""></div><div class="pad welcome"><div class="eyebrow">바로 가기${textLink('past', '최근 검색')}</div>${
    loadError ? row('reload', '공지 다시 불러오기', 'refresh') : row('fresh', '새로 올라온 공지', 'doc', noticeTime(noticeDay(newest)))
  }${row('counsel', '맞춤 상담', 'chat')}${row('compare', '두 공지 비교', 'columns')}${row('handoff:-1', 'AI 비서에게 맡기기', 'tasks')}
  <small class="prototype">엑스윙 학생 팀 시제품 · 학교 공식 서비스가 아닙니다</small></div>`;
}
const menuView = () =>
  btn(
    'theme:menu',
    ic('moon', 19) + '<span>다크 모드</span><i aria-hidden="true"></i>',
    'row theme-switch',
    '',
    `role="switch" aria-checked="${theme === 'dark'}"`,
  ) + row('about', '이용 안내', 'info');
const aboutView = () =>
  title('KAU 공지 도우미') +
  `<p>한국항공대학교 홈페이지에 올라온 공지에서 필요한 내용을 찾아요. 서버가 30분마다 새 공지를 확인하고, 이 화면도 열어 둔 동안 스스로 새로 고쳐요. 지금 자료는 ${checkedText()} 자료예요.</p>` +
  '<p>답은 공지에 적힌 내용에서 찾아요. 공지에 없는 내용은 찾지 못했다고 알려 드려요. 신청 자격이나 금액처럼 중요한 조건은 원문에서 확인하세요.</p>' +
  '<p>질문은 답을 찾는 팀 서버로 보내고, 서버에는 남기지 않아요. 서버에 닿지 않으면 이 기기에서 찾아요. 최근 검색과 저장한 공지, 서류 체크는 이 브라우저에만 남아요. 홈의 최근 검색에서 기록을 지울 수 있어요.</p>' +
  '<p>접수나 제출은 대신하지 않아요.</p>' +
  '<small class="credit">공지·홈페이지 이미지: 한국항공대학교 및 각 부서<br>글꼴: Pretendard · SIL OFL 1.1</small>';
const boardMenuView = () =>
  title('게시판 선택') +
  BOARDS.map(b => row('board:' + b, b === '전체' ? '전체 공지' : boardName(b) + (b === '장학/대출공지' ? ' 공지' : ''), 'doc')).join('');

/* ───────── 찾기 ───────── */
function queryIndex() {
  const ids = filtered(archive, searchTerm).filter(j => {
    const d = docAt(j),
      year = +d.date.slice(0, 4);
    const group = d.state === 'ended' ? 'closed' : d.state;
    return (
      (filterBoard === '전체' || filterBoard === d.board) &&
      (filterState === 'all' || filterState === group) &&
      (!fromYear || year >= +fromYear) &&
      (!toYear || year <= +toYear)
    );
  });
  return sortFind(ids, filterSort);
}
function filterPanel() {
  if (!filterDraft) return '';
  const { kind, status, from, to } = filterDraft;
  const years = new Set(archive.map(j => docAt(j).date.slice(0, 4)));
  if (from) years.add(from);
  if (to) years.add(to);
  const options = [
    ['', '전체'],
    ...[...years]
      .sort()
      .reverse()
      .map(y => [y, y + '년']),
  ];
  const boards = BOARDS.map(b => [b, boardName(b)]);
  return `<div class="filters2">${selectBox('kind', '공지 종류', boards, kind)}${selectBox('status', '신청 상태', Object.entries(STATES), status)}</div>
    <div class="filters2" role="group" aria-label="게시 연도">${selectBox('from', '시작 연도', options, from)}${selectBox('to', '종료 연도', options, to)}</div>
    <div class="filterActions">${btn('filterReset', '초기화', 'resetlink')}${outline('filterClose', '닫기')}${primary('filterApply', '적용')}</div>`;
}
function filterChips() {
  const labels = {
    kind: boardName(filterBoard),
    status: STATES[filterState],
    from: fromYear + '년부터',
    to: toYear + '년까지',
  };
  const chips = Object.entries(currentFilters())
    .filter(([field, value]) => value !== filterDefaults[field])
    .map(([field]) => btn('filterRemove:' + field, esc(labels[field]) + ic('close', 15), 'filterChip', labels[field] + ' 필터 해제'));
  return chips.length ? `<div class="filterChips" role="group" aria-label="적용한 필터">${chips.join('')}</div>` : '';
}
function findView() {
  const ids = loaded ? queryIndex() : [];
  const none =
    filterBoard === '행사공지' && filterState === 'open' && !searchTerm ? '현재 신청할 수 있는 행사가 없어요.' : '선택한 조건에 맞는 공지가 없어요.';
  const list = ids.slice(0, limit).map(j => record(j, '', filterSort === 'new'));
  const toggle = btn('filters', '필터' + ic('down', 16), 'filterToggle', '', `aria-expanded="${!!filterDraft}" aria-controls="find-filters"`);
  const recent = searches.length ? btn('past', '최근 검색', 'resetlink') : '';
  const order = nav('sort:new', '최신순', filterSort === 'new') + nav('sort:active', '마감 임박순', filterSort === 'active');
  const summary = `<div class="summarybar"><div class="findCount">공지 ${ids.length.toLocaleString('ko-KR')}건${recent}</div>
    <div class="order" role="group" aria-label="공지 정렬">${order}</div></div>`;
  return `<div class="pad finder"><div class="findTools"><form class="lookup" role="search"><input type="search" enterkeyhint="search" aria-label="공지 제목 또는 부서" placeholder="공지 제목 또는 부서" value="${esc(
    searchTerm,
  )}" maxlength="100"><button type="submit" aria-label="공지 검색 실행" class="ico">${ic('search', 20)}</button></form>${toggle}</div>
    <div id="find-filters" role="group" aria-label="공지 필터"${filterDraft ? '' : ' hidden'}>${filterPanel()}</div>${filterChips()}${loaded ? summary : recent}${
      !loaded
        ? loading()
        : ids.length
          ? list.join('') + (ids.length > limit ? btn('moreFind', '공지 더 보기' + ic('down', 16), 'morelist') : '')
          : emptyBox(none, '', outline('clear', '조건 초기화'))
    }</div>`;
}

/* ───────── 저장함 ───────── */
function savedView() {
  const ids = [...saved].reverse();
  return `<div class="pad savedview">${
    !loaded
      ? loading()
      : ids.length
        ? `<div class="summarybar">저장한 공지 ${ids.length}건<span>${volatile ? '현재 창에서만' : '이 브라우저에 저장'}</span></div>${ids.map(j => record(j)).join('')}`
        : emptyBox('저장한 공지가 없어요.', '공지 옆의 책갈피를 누르면 여기에 모여요.', primary('find', '공지 찾기', 'search'))
  }</div>`;
}

/* ───────── 캘린더 ───────── */
function calendarView() {
  if (!loaded) return `<div class="pad calendar">${loading()}</div>`;
  const { date: today } = clock();
  const [y, m] = calMonth.split('-').map(Number),
    last = new Date(Date.UTC(y, m, 0)).getUTCDate(),
    offset = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const map = new Map();
  for (const j of archive) {
    const d = docAt(j);
    if (!['open', 'upcoming', 'closed'].includes(d.state) || !d[calScope]?.startsWith(calMonth) || !noticeDay(d[calScope])) continue;
    const key = +d[calScope].slice(8);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(j);
  }
  const day = n => calMonth + '-' + pad(n);
  const keys = [...map.keys()].sort((a, b) => a - b),
    active = calSel || keys.find(k => day(k) >= today) || keys[0];
  const all = (active && map.get(active)) || [];
  const cells =
    '<span></span>'.repeat(offset) +
    Array.from({ length: last }, (_, i) => {
      const n = i + 1,
        count = map.get(n)?.length || 0;
      return btn(
        'calday:' + n,
        n + (count ? '<i></i>' : ''),
        (n === active ? 'on ' : '') + (day(n) === today ? 'today' : ''),
        `${m}월 ${n}일${count ? ' 일정 ' + count + '건' : ''}`,
        `aria-pressed="${n === active}"`,
      );
    }).join('');
  const past = active && day(active) < today;
  return `<div class="pad calendar"><div class="month">${btn('calmonth:-1', ic('left', 20), 'ico', '이전 달')}<h2>${y}년 ${m}월</h2>${btn(
    'calmonth:1',
    ic('right', 20),
    'ico',
    '다음 달',
  )}</div><div class="folder">${nav('calmode:end', '마감일', calScope === 'end')}${nav('calmode:start', '신청 시작일', calScope === 'start')}${btn('caltoday', '오늘', 'link')}</div><div class="calgrid">${[
    ...'일월화수목금토',
  ]
    .map(t => `<small>${t}</small>`)
    .join(
      '',
    )}${cells}</div>${active ? `<div class="summarybar">${dots(day(active))} ${calScope === 'end' ? '마감' : '신청 시작'}<span>${past ? '지난 일정' : ''}</span></div>` : ''}${
    all.length
      ? all
          .map(
            j =>
              `<div class="calnotice">${record(j, calScope)}${noticeDate(docAt(j), calScope).past ? '' : btn('calfile:' + j, ic('plus', 15) + '달력에 추가', 'link')}</div>`,
          )
          .join('')
      : sub(active ? '이날 등록된 일정이 없어요.' : '이달에 확인된 일정이 없어요.')
  }</div>`;
}
/** 달력에 넣을 일정. 신청 시작일에서 왔으면 시작일을, 아니면 마감일을 쓴다 */
const eventOf = j => {
  const d = docAt(j);
  return detailKind === 'start' ? { date: d.start, tm: d.beg, stage: '신청 시작' } : { date: d.end, tm: d.tm, stage: '신청 마감' };
};
function eventView(j) {
  const d = docAt(j),
    e = eventOf(j);
  return (
    cue('한국 시간 &nbsp;·&nbsp; 달력에 추가') +
    title(esc(d.name)) +
    `<div class="largeDate">${noticeTime(noticeDay(e.date))} ${wk(e.date)}요일</div>` +
    facts([
      ['일정', e.stage + (noticeDate(d, detailKind === 'start' ? 'start' : 'end').left || '')],
      ['시각', noticeHm(e.tm) || '종일로 저장'],
    ]) +
    primary('ics:' + j, '달력 파일 받기', 'download') +
    sub('파일을 열어 캘린더에 추가하세요. 알림은 캘린더에서 설정할 수 있어요.') +
    srcBtn(j, '공지 근거 보기')
  );
}

/* ───────── 맞춤 상담: 주제와 신분을 고르면 지금 신청할 수 있는 공지와 그 공지에 적힌 대상을 보여 준다 ───────── */
const TOPICS = [
  ['장학금', /장학|국가근로|학자금/],
  ['휴학·복학', /휴학|복학|재입학|학기재수/],
  ['수강신청', /수강|계절학기|학점교류|학점인정|교과목|강의/],
  ['전공 신청', /복수전공|부전공|전과|전공신청|전공배정|융합전공|연계전공|마이크로디그리|학생설계/],
  ['졸업', /졸업|학위|수료|논문/],
  ['등록금', /등록금|분할납부|대출|납부/],
  ['취업·공모전', /채용|취업|인턴|현장실습|창업|공모|경진|대회|콘테스트|해커톤/],
  ['교육·동아리', /프로그램|클리닉|특강|교육|동아리|멘토|캠프|봉사|서포터즈|어학/],
];
const PEOPLE = [
  ['재학생', '재학생'],
  ['신입생·편입생', '신입생|편입생|신·?편입생'],
  ['휴학생', '휴학생|휴학자'],
  ['졸업 예정자', '졸업\\s*(?:예정자|대상자)'],
  ['대학원생', '대학원생'],
];
/** 대상 줄에서 그 신분을 뺀다고 적었는지 본다. '재학생(휴학생, 수료생 제외)'에서 빠지는 것은 괄호 안의 두 신분뿐이다 */
const leftOut = word =>
  new RegExp(
    `(?:${word})(?:\\s*(?:,|·|\\/|및|또는)\\s*[^,.()※*\\n]{2,24}?)*\\s*(?:등|은|는)?\\s*(?:신청|지원|참여|참가|응모|지급)?\\s*(?:불가|제외|할\\s*수\\s*없)|(?:제외\\s*대상|제외자)\\s*[:：][^\\n]*(?:${word})`,
  );
/** 받침에 맞는 조사를 붙인다. josa('휴학생', '은는')은 '휴학생은' */
const josa = (word, pair) => word + pair[(word.charCodeAt(word.length - 1) - 0xac00) % 28 ? 0 : 1];
function counselList() {
  const all = archive.filter(j => TOPICS[advice][1].test(docAt(j).norm));
  const now = all.filter(j => ['open', 'upcoming'].includes(docAt(j).state)).sort(byActive);
  return { now: now.length > 0, ids: now.length ? now : all.slice(0, 3) };
}
function counselRow(j) {
  const d = docAt(j),
    [name, word] = PEOPLE[choice];
  if (d.quote === undefined) return { order: 1, html: record(j) };
  const rows = noticeRows(d.quote, { max: 14 }).rows.filter(r => r.k === '대상' || r.k === '자격');
  const out = leftOut(word).test(rows.map(r => r.v).join('\n') || d.quote),
    named = !out && rows.some(r => new RegExp(word).test(r.v));
  const say = out ? `<p class="who off">${josa(name, '은는')} 대상에서 빠진다고 적혀 있어요.</p>` : '';
  const line = rows.length
    ? rows.map(r => `<p class="who"><b>${esc(r.name)}</b>${rowText(r.v)}</p>`).join('')
    : out
      ? ''
      : '<p class="who">대상은 공지에서 확인하세요.</p>';
  return { order: out ? 2 : named ? 0 : 1, html: record(j) + say + line };
}
function counselView() {
  const page = html => `<div class="pad inner advice">${html}</div>`;
  if (advice === '')
    return page(title('어떤 공지가 필요하세요?') + `<div class="choices two">${TOPICS.map(([t], n) => btn('advice:' + n, t)).join('')}</div>`);
  if (choice === '')
    return page(
      bubble(TOPICS[advice][0]) +
        title('어디에 해당하세요?') +
        sub('이름이나 학번은 필요 없어요.') +
        choices(PEOPLE.map(([t], n) => ['choose:' + n, t])),
    );
  if (!loaded) return page(loading());
  const { now, ids } = counselList();
  const rows = ids.map(counselRow),
    who = PEOPLE[choice][0],
    draw = list => list.map(r => `<div class="calnotice">${r.html}</div>`).join('');
  // 신청할 수 있는 공지는 대상에 따라 세 묶음으로 나눈다. 묶음 안은 신청 중(마감 가까운 순), 신청 예정 순서 그대로다.
  // 글을 다 받기 전에는 나누지 않아, 받는 동안 줄이 이리저리 옮겨 다니지 않게 한다
  const groups = [`대상에 ${josa(who, '이가')} 적힌 공지`, '대상을 직접 확인할 공지', `${josa(who, '은는')} 빠진다고 적힌 공지`]
    .map((name, n) => ({ name, list: rows.filter(r => r.order === n) }))
    .filter(g => g.list.length);
  const split = now && !missing(ids).length && groups.length > 1;
  return page(
    bubble(TOPICS[advice][0] + ', ' + who) +
      (now
        ? `<div class="summarybar">신청 중이거나 예정인 공지 ${ids.length}건${ids.length > 1 ? `<span>${split ? '묶음마다 ' : ''}신청 중 먼저</span>` : ''}</div>`
        : emptyBox('지금 신청할 수 있는 공지가 없어요.', ids.length ? '가장 최근에 올라온 공지예요.' : '')) +
      (split
        ? groups.map(g => `<h3 class="grouphead">${g.name} ${g.list.length}건</h3>` + draw(g.list)).join('')
        : draw(now ? rows : rows.sort((a, b) => a.order - b.order))) +
      (missing(ids).length ? waiting : '') +
      row('counsel', '조건 초기화', 'refresh'),
  );
}

/* ───────── 두 공지 비교 ───────── */
const COMPARE_ROWS = ['기간', '일시', '대상', '자격', '방법', '제출처', '서류', '혜택', '장소', '문의'];
function comparePool() {
  const now = archive.filter(j => ['open', 'upcoming'].includes(docAt(j).state)).sort(byActive);
  return [...new Set([...compare, ...[...saved].reverse(), ...now])].filter(j => docAt(j));
}
/** 공지를 보다가 왔으면 그 공지를 왼쪽에 두고, 모자란 칸은 저장한 공지와 신청 중인 공지로 채운다 */
function pickCompare(first) {
  compare = [...new Set([first, ...compare])].filter(j => docAt(j)).slice(0, 2);
  for (const j of comparePool()) if (compare.length < 2 && !compare.includes(j)) compare.push(j);
}
function compareView() {
  const page = html => `<div class="pad compare">${html}</div>`;
  if (!loaded) return page(loading());
  if (compare.length < 2)
    return page(emptyBox('비교할 공지가 모자라요.', '공지를 두 건 이상 저장하면 비교할 수 있어요.', primary('find', '공지 찾기', 'search')));
  const pool = comparePool(),
    both = compare.map(docAt),
    got = both.map(d => (d.quote === undefined ? null : digest(d, 14).list));
  const pick = side =>
    `<select data-select="${side}" aria-label="${side ? '오른쪽' : '왼쪽'} 공지">${pool
      .map(j => `<option value="${j}"${j === compare[side] ? ' selected' : ''}>${esc(docAt(j).name)}</option>`)
      .join('')}</select>`;
  const cell = (n, k) => {
    const rows = got[n].filter(r => r.k === k);
    return rows.length ? rows.map(r => rowText(r.v)).join('\n') : '<span class="none">발췌에 없음</span>';
  };
  const table = got.includes(null)
    ? waiting
    : COMPARE_ROWS.filter(k => got.some(list => list.some(r => r.k === k)))
        .map(k => `<div class="values"><small>${k}</small><div><p>${cell(0, k)}</p><p>${cell(1, k)}</p></div></div>`)
        .join('');
  return page(
    `<div class="vs">${pick(0)}${pick(1)}</div><div class="vsname">${both
      .map(d => `<p><strong class="st-${d.state}">${stateText(d)}</strong>${esc(d.name)}</p>`)
      .join(
        '',
      )}</div>${table}<div class="pair">${outline('detail:' + compare[0], '왼쪽 공지')}${outline('detail:' + compare[1], '오른쪽 공지')}</div>` +
      sub('저장한 공지와 신청 중인 공지에서 고를 수 있어요.'),
  );
}

/* ───────── 공지 하나 ───────── */
function contextView(j) {
  const d = docAt(j),
    here = upper === 'read' && chosen === j;
  return `<div class="pad connected"><div class="contexttop">${ic('doc', 16)}${here ? '읽고 있는 공지' : '연결된 공지'}<span>${esc(d.dept)}</span></div><div class="contexttitle"><h2>${esc(
    d.name,
  )}</h2>${isave(j)}</div>${noticeDate(d).html}<div class="askline"><img src="${art.face}" alt=""><p>이 글에서 어떤 점이 궁금하세요?</p></div>${
    d.quote === undefined ? waiting : choices([...askFirst(d), ['detail:' + j, '이 공지 요약해 줘']])
  }${srcBtn(j, '공지 근거와 원문')}${KauHand.link(j)}</div>`;
}
const articleView = (j, d) =>
  `<div class="detailhead"><div>${cue(boardName(d.board) + ' · ' + esc(d.dept))}${title(esc(d.name))}</div>${isave(j)}</div>${
    d.quote === undefined
      ? noticeDate(d).html + waiting
      : (d.state === 'upcoming' && !d.end ? noticeDate(d).html : '') + smartDetail(d, r => noticeField(d, r)) + tools(j)
  }${row('connect:' + j, '이 글에 질문하기', 'chat')}`;
const sourceView = (j, d) =>
  cue(boardName(d.board) + ' &nbsp;·&nbsp; ' + esc(d.dept)) +
  title(esc(d.title)) +
  sub(noticePost(d)) +
  (d.quote === undefined ? waiting : `<div class="quote">${evidence(d, prevState.at(-1)?.phase === 'prep' ? '서류' : '')}</div>`) +
  (d.pic && d.quote ? sub(picNote(d)) : d.quote ? sub('공지의 일부만 옮긴 글이에요. 전체 내용은 학교 원문에서 확인하세요.') : '') +
  `<div class="pair">${sourceLink(d)}${d.at?.length ? outline('files:' + j, '첨부파일', 'clip') : outline('saved', '저장한 글', 'bookmark')}</div>` +
  row('connect:' + j, '이 글에 질문하기', 'chat');
const filesView = (j, d) =>
  title(esc(d.name)) +
  `<div class="attach">${d.quote === undefined ? waiting : fileRows(d.at) || sub('가져온 첨부가 없어요. 공지 원문을 확인해 주세요.')}</div>` +
  sourceLink(d);

/** 서류 체크 목록. 체크는 공지 번호와 서류 이름으로 이 브라우저에 남긴다 */
function checks(d, group, items) {
  const key = t => d.id + '|' + group + '|' + t;
  const done = items.filter(t => checked.has(key(t))).length;
  return `<div class="progressCap"><b>${esc(group || '준비 목록')}</b><span>${done} / ${items.length}</span></div><progress max="${items.length}" value="${done}"></progress><div class="checkItems">${items
    .map(t => `<label><input type="checkbox" data-check="${esc(key(t))}"${checked.has(key(t)) ? ' checked' : ''}><span>${esc(t)}</span></label>`)
    .join('')}</div>`;
}
function prepView(j, d) {
  if (d.quote === undefined) return title(esc(d.name)) + waiting;
  const { groups, notes, forms } = paperInfo(d);
  return (
    cue(esc(d.dept)) +
    (['open', 'upcoming'].includes(d.state) ? noticeDate(d).html : '') +
    title(esc(d.name)) +
    groups.map(g => checks(d, g.name, g.items)).join('') +
    notes.map(t => `<p>${rowText(t)}</p>`).join('') +
    (groups.length || notes.length ? '' : sub('공지 발췌에는 서류 목록이 없어요. 아래 양식과 원문에서 확인하세요.')) +
    (forms.length ? `<div class="attach">${fileRows(forms)}</div>` : '') +
    srcBtn(j, '준비 서류 근거와 원문')
  );
}
/** 최근 검색: 누르면 그때 조건으로 다시 찾는다 */
function pastRow(e, n) {
  const [icon, what, how] = searchLabel(e);
  return btn('replay:' + n, `${ic(icon, 19)}<span><b>${esc(what)}</b><small>${esc(how)}</small></span>${ic('right', 16)}`, 'row past');
}
const pastView = () =>
  searches.length
    ? `<div class="summarybar">최근 검색 ${searches.length}건${btn('forget', '기록 지우기', 'resetlink')}</div>` +
      searches.map(pastRow).join('') +
      sub('이 브라우저에만 남아요. 누르면 같은 조건으로 다시 찾아요.')
    : emptyBox('최근 검색이 없어요.', '질문하거나 조건을 골라 찾으면 여기에 남아요.', primary('ask', '새 질문 시작하기', 'plus'));

/* ───────── 지금 쪽 ───────── */
const wholePage = {
  start: homeView,
  agenda: calendarView,
  compare: compareView,
  saved: savedView,
  find: findView,
  counsel: counselView,
  context: () => contextView(notice),
};
const innerPage = {
  about: aboutView,
  menu: menuView,
  handoff: KauHand.view,
  boardmenu: boardMenuView,
  past: pastView,
  ask: () => searchResult(liveState),
  detail: () => articleView(notice, docAt(notice)),
  src: () => sourceView(notice, docAt(notice)),
  files: () => filesView(notice, docAt(notice)),
  prep: () => prepView(notice, docAt(notice)),
  event: () => eventView(notice),
};
function contentView() {
  if (wholePage[phase]) return wholePage[phase]();
  const offer =
    ['detail', 'src', 'prep', 'files', 'event'].includes(phase) ||
    (phase === 'ask' && liveState && !liveState.wait && !liveState.page && liveState.ids?.length === 1 && !liveState.other);
  return `<div class="pad inner">${innerPage[phase]()}${offer ? KauHand.link(notice) : ''}</div>`;
}

/** 지금 쪽을 그리는 데 발췌가 필요한 공지 */
function needs() {
  const list = [];
  if (upper === 'read') list.push(chosen);
  if (['context', 'detail', 'src', 'files', 'prep', 'handoff'].includes(phase)) list.push(notice);
  if (phase === 'ask' && liveState && !liveState.wait)
    list.push(...(liveState.spans?.map(x => x.j) || (liveState.ids?.length === 1 ? liveState.ids : [])));
  if (phase === 'compare') list.push(...compare);
  if (phase === 'counsel' && advice !== '' && choice !== '') list.push(...counselList().ids);
  return list.filter(j => docAt(j));
}

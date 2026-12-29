/* 화면 그리기: 도우미 창의 틀과 그 안의 쪽들. 상태는 app.js가 갖고 여기서는 글만 만든다 */
'use strict';

/* ───────── 함께 쓰는 조각 ───────── */
const isave = j => {
  const on = saved.has(j);
  return btn(
    'save:' + j,
    on ? solid('bookmark') : ic('bookmark', 23, 2),
    'ico' + (on ? ' starred' : ''),
    on ? '저장 취소' : '공지 저장',
    `aria-pressed="${on}"`,
  );
};
const waiting = '<p class="muted" role="status">공지 글을 불러오고 있어요.</p>';
const loading = () =>
  loadError
    ? emptyBox('공지 자료를 불러오지 못했어요.', '인터넷 연결을 확인한 뒤 다시 시도해 주세요.', outline('reload', '다시 불러오기'))
    : '<p class="muted" role="status">공지를 불러오고 있어요.</p>';
/** 첨부 한 줄. 끝에 붙은 글자(hwp, pdf)를 앞에 작게 세운다 */
const fileRows = list =>
  list
    .map(a => {
      const ext = (String(a.n).match(/\.([a-z0-9]{2,5})$/i)?.[1] || '파일').toLowerCase();
      return aLink(a.u, `<i>${esc(ext)}</i><span>${esc(String(a.n).replace(/\.[a-z0-9]{2,5}$/i, ''))}</span><em>받기</em>`, 'file');
    })
    .join('');

// 날짜를 한국 시각의 달력 날짜끼리 비교한다. 게시일이나 행사일을 마감일로 쓰지 않는다.
const noticeDay = s => {
  if (!/^\d{4}-\d\d-\d\d$/.test(s)) return '';
  const day = new Date(s);
  return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === s ? s : '';
};
const noticeHm = t => (typeof t === 'string' && /^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(t) ? t.padStart(5, '0') : '');

/* ───────── 날짜 글 ─────────
 * 목록 한 줄에는 언제까지인지와 며칠 남았는지만 쓴다. 게시일이나 행사일은 마감일로 쓰지 않는다 */
const dayPlus = (s, n) => new Date(Date.parse(s) + n * 864e5).toISOString().slice(0, 10);
const daysTo = day => Math.round((Date.parse(day) - Date.parse(clock().date)) / 864e5);
/** 반년 안의 날짜에는 해를 붙이지 않는다 */
const shortMD = s => (Math.abs(daysTo(s)) <= 183 ? md(s) : longMD(s));
const wkDay = s => shortMD(s) + ' ' + wk(s) + '요일';
const hourText = hm => {
  const [h, m] = hm.split(':').map(Number);
  return (h === 12 && !m ? '낮 12시' : (h < 12 ? '오전 ' : '오후 ') + (h % 12 || 12) + '시') + (m ? ' ' + m + '분' : '');
};
/** 날짜 뒤에 붙일 시각. 자정 무렵에 닫히는 공지는 그날까지라 시각을 쓰지 않는다 */
const atHour = hm => (hm && hm < '23:30' ? ' ' + hourText(hm) : '');
/** 신청 기간과 지금 단계. step은 before(열리기 전), open, closed, 신청 공지가 아니면 '' */
function spanOf(d) {
  const { date, hm } = clock();
  const live = ['open', 'upcoming', 'closed'].includes(d.state);
  const start = live ? noticeDay(d.start) : '',
    end = live ? noticeDay(d.end) : '',
    beg = noticeHm(d.beg),
    tm = noticeHm(d.tm);
  const past = end && (end < date || (end === date && !!tm && tm < hm));
  const before = start && (start > date || (start === date && beg > hm));
  return { start, end, beg, tm, step: !live ? '' : d.state === 'closed' || past ? 'closed' : before ? 'before' : 'open' };
}
/** 열리는 때. 오늘 열리면 날짜 대신 시각을 말한다 */
const opensAt = (start, beg) => (start === clock().date ? '오늘' + atHour(beg) : shortMD(start));
/** 남은 날. 앞에 며칠인지 크게, 뒤에 무엇까지인지 작게 적는다. 오늘과 내일은 말로 쓴다. hot은 사흘 안에 닫히는 공지다 */
const leftMark = (n, word, hot) =>
  `<em class="left${hot ? ' hot' : ''}"><b>${n > 1 ? 'D-' + n : n ? '내일' : '오늘'}</b> <small>${word}</small></em>`;
/** 한 줄에 쓸 글: when 언제까지, left 며칠 남았는지. scope는 달력에서 고른 기준(마감일, 시작일)이라 날짜 대신 시각을, 시각이 없으면 부서를 쓴다.
 * showPosted는 최신순 목록이다. 차례가 눈에 보이게 올라온 날을 앞에 쓴다 */
function dueOf(d, scope = '', showPosted = false) {
  const { start, end, beg, tm, step } = spanOf(d),
    posted = noticeDay(d.date) ? '<span class="hold">' + shortMD(d.date) + ' 게시</span>' : '';
  const word =
      { open: '신청 중', upcoming: '신청 예정', closed: '마감', rolling: '상시 접수', result: '결과 발표', ended: '지난 행사' }[d.state] || '',
    note = step === 'closed' ? '마감' : word;
  let when,
    left = '';
  if (step === 'before') left = leftMark(daysTo(start), '시작');
  if (step === 'open' && end) left = leftMark(daysTo(end), '마감', daysTo(end) <= 3);
  if (scope) {
    const hm = scope === 'start' ? beg : tm;
    when = hm ? hourText(hm) + (scope === 'start' ? '부터' : '까지') : esc(d.dept || boardName(d.board));
    if (scope === 'start' && step !== 'before') left = '';
  } else if (showPosted && posted) when = [posted, !left && note].filter(Boolean).join(' · ');
  else if (end && step === 'closed') when = shortMD(end) + ' 마감';
  else if (step === 'before') when = opensAt(start, beg) + '부터' + (end ? ' ' + shortMD(end) + '까지' : '');
  else if (step === 'open' && end) when = wkDay(end) + atHour(tm) + '까지';
  else when = [note, posted].filter(Boolean).join(' · ');
  return { when, left };
}
/** 아직 남은 날짜라 달력에 넣을 수 있는지 */
const canAdd = (d, kind) => {
  const { start, end, step } = spanOf(d);
  const can = { start: !!start && step === 'before', end: !!end && step !== 'closed' };
  return kind ? can[kind] : can.start || can.end;
};

/** 공지 종류를 알아보기 쉽게 고른 그림. 제목에 뚜렷한 말이 있으면 그 말을, 없으면 게시판을 따른다 */
const GLYPHS = [
  [/장학|학자금|대출/, 'coin'],
  [/등록금|납부/, 'card'],
  [/경진|공모전|대회|챌린지|해커톤/, 'cup'],
  [/창업/, 'shop'],
  [/영어|어학|외국어|회화|토익/, 'talk'],
  [/생활관|기숙사/, 'door'],
  [/수강|계절학기|시험|성적|강의/, 'book'],
  [/졸업|학위|전공|휴학|복학|전과|재수/, 'cap'],
];
const glyphOf = d =>
  GLYPHS.find(([re]) => re.test(d.norm || ''))?.[1] || { '장학/대출공지': 'coin', 학사공지: 'cap', 행사공지: 'flag' }[d.board] || 'mega';

/** 열리는 때를 물어 찾은 공지에는 신청 마감일 대신 그 일의 날짜를 적는다 */
function heldOf(d, [from, to, name]) {
  const until = from.slice(0, 7) === to.slice(0, 7) ? +to.slice(8) + '일' : shortMD(to),
    day = from === to ? wkDay(from) : shortMD(from) + ' ~ ' + until;
  const bits = [name && esc(name), day, spanOf(d).step === 'closed' && '신청 마감'].filter(Boolean);
  return { when: bits.map(t => `<span class="hold">${t}</span>`).join(' · '), left: dueOf(d).left };
}
/** 공지 한 줄. 최신순에서는 대표 날짜가 게시일이 아닐 때만 게시일을 덧붙인다 */
function record(j, scope = '', showPosted = false, tail = '', days, act = 'detail') {
  const d = docAt(j);
  if (!d) return '';
  const { when, left } = days?.[d.id] ? heldOf(d, days[d.id]) : dueOf(d, scope, showPosted);
  return `<div class="resultItem"><button type="button" class="resultMain" data-act="${act}:${j}">${pic(glyphOf(d))}<span><b>${esc(briefOf(d))}</b><small>${when}</small></span>${left}</button>${tail}</div>`;
}
const results = (ids, max, more = 'more', days) =>
  ids
    .slice(0, max)
    .map(j => record(j, '', false, '', days))
    .join('') + (more && ids.length > max ? btn(more, '공지 더 보기' + ic('down', 18, 2.2), 'morelist') : '');
/** 공지 종류 그림이 앞에 서는 메뉴 한 줄 */
const line = (action, icon, name, hint = '', tail = ic('right', 18, 2.2)) =>
  btn(action, `${pic(icon)}<span><b>${name}</b>${hint ? `<small>${hint}</small>` : ''}</span>${tail}`, 'resultMain');
/** 근거 공지 카드. 누르면 앞 화면 위로 근거 글이 올라온다 */
function sourceCard(j, label = '근거 공지') {
  const d = docAt(j);
  const who = [label, esc(d.dept || boardName(d.board)), noticeDay(d.date) && '<span class="hold">' + shortMD(d.date) + '</span>']
    .filter(Boolean)
    .join(' · ');
  return btn('src:' + j, `${ic('doc', 22, 1.9)}<span><b>${esc(d.title)}</b><small>${who}</small></span>${ic('right', 18, 2.2)}`, 'srcbtn');
}

/* ───────── 쪽 하나를 이루는 값 ───────── */
const pageState = () => ({ phase, notice, detailKind, liveState, advice, choice, delegation });
const usePage = p => void ({ phase, notice, detailKind, liveState, advice, choice, delegation } = p);
/** 잠깐 다른 쪽이 된 것처럼 그린다. trail은 그 쪽까지 온 길이다 */
function drawAs(state, trail, draw) {
  const now = pageState(),
    road = prevState.splice(0, prevState.length, ...trail);
  usePage({ ...now, ...state });
  const html = draw();
  usePage(now);
  prevState.splice(0, prevState.length, ...road);
  return html;
}

/* ───────── 도우미 창 틀 ─────────
 * 탭의 첫 화면에만 아래 탭과 메뉴가 있다. 하위 화면은 뒤로 가기 하나로 돌아온다. 근거, 첨부, 달력은 앞 화면 위로 올라오는 시트다 */
const heads = {
  start: '공지 도우미',
  find: '찾기',
  agenda: '일정',
  saved: '저장함',
  past: '최근 검색',
  compare: '두 공지 비교',
  menu: '메뉴',
  handoff: 'AI 비서에게 맡기기',
  about: '이용 안내',
};
const themeName = () => (theme === 'dark' ? '라이트 모드' : '다크 모드');
const isSheet = name => ['src', 'files', 'event'].includes(name);
/** 답변에서 올린 근거라면 그 답의 첫 항목. 근거 글에서 같은 줄을 찾아 칠한다 */
function usedRow() {
  const p = prevState.at(-1),
    r = p?.phase === 'ask' ? p.liveState : null;
  if (!r || r.wait || r.ids?.[0] !== notice || r.ids.length !== 1 || r.page || r.schedule || r.attachment || r.mode) return null;
  const d = docAt(notice),
    parts = r.parts?.length ? r.parts : splitAnswer(r.answer) || [];
  const a = layAnswer(r.q, r.quote || r.about ? parts : contactFirst(r.q, parts), true, r.quote || r.about ? '' : d.quote || '', d, r.about);
  return a.rows[0] || null;
}
const sheetName = () => {
  const d = docAt(notice);
  if (phase === 'files') return '첨부파일' + (d?.at?.length ? ' ' + d.at.length + '개' : '');
  if (phase === 'event') return '달력에 추가할까요?';
  return d?.quote && evidence(d, usedRow()).hit ? '이 문장을 보고 답했어요' : '공지에 이렇게 적혀 있어요';
};
function head() {
  const shut = kauPanel && !wide ? sizeButton() + btn('hide', ic('close', 24, 2), 'ico', '공지 도우미 접기') : '';
  if (isSheet(phase))
    return `<div class="widgethead sheethead"><b>${sheetName()}</b><div class="flex"></div>${btn('back', ic('close', 24, 2), 'ico', '닫기')}</div>`;
  if (isTabRoot(phase))
    return `<div class="widgethead">${phase === 'start' ? `<img alt="" class="miniavatar" src="${art.face}">` : ''}<b>${heads[phase]}</b><div class="flex"></div>${phase === 'agenda' ? todayButton() : ''}${btn(
      'menu',
      ic('menu', 24, 2),
      'ico',
      '메뉴 열기',
    )}${shut}</div>`;
  const keepable = ['ask', 'context', 'detail'].includes(phase) && docAt(notice);
  return `<div class="widgethead sub">${btn('back', ic('left', 26, 2), 'ico', '이전 화면')}<b>${heads[phase] || ''}</b><div class="flex"></div>${keepable ? isave(notice) : ''}${shut}</div>`;
}
/** 작은 창과 전체 화면을 오가는 단추 */
const sizeButton = () => btn('enlarge', ic(tall ? 'shrink' : 'expand', 21, 2), 'ico size', tall ? '작은 창으로 보기' : '전체 화면으로 보기');
const talk = hint =>
  `<form class="talk" role="search"><input type="text" maxlength="350" aria-label="공지 질문" autocomplete="off" enterkeyhint="send" placeholder="${hint}" value="${esc(
    draft,
  )}"><button aria-label="질문 보내기" class="submit" type="submit">${ic('up', 20, 2.6)}</button></form>`;
const entry = () =>
  ['ask', 'context'].includes(phase) ? `<div class="entry">${talk(phase === 'ask' ? '이어서 물어보세요' : '이 공지에 대해 물어보세요')}</div>` : '';
const tabs = () => [
  ['home', 'home', '홈', 'start'],
  ['find', 'search', '찾기', 'find'],
  ['agenda', 'calendar', '일정', 'agenda'],
  ['saved', 'bookmark', '저장함', 'saved'],
];
const bottomNav = () =>
  `<nav aria-label="도우미 탭" class="railnav">${tabs()
    .map(([a, icon, label, root]) => {
      const on = activeTab() === root;
      return btn(a, solid(icon) + `<span>${label}</span>`, on ? 'on' : '', '', `aria-pressed="${on}"${on ? ' aria-current="page"' : ''}`);
    })
    .join('')}</nav>`;
/** 한 화면: 머리, 움직이는 가운데, 질문 칸이나 아래 탭 */
const pageHtml = () => `${head()}<div class="scroll" aria-live="polite">${contentView()}</div>${entry()}${isTabRoot(phase) ? bottomNav() : ''}`;
/** 창 전체. 시트는 바로 앞 화면을 뒤에 깔고 그 위에 올린다. 뒤 화면은 보이기만 하고 눌리지 않는다 */
function frame() {
  if (!isSheet(phase)) return `<div class="page p-${phase}">${pageHtml()}</div>`;
  const p = prevState.findLast(x => !isSheet(x.phase)),
    sheet = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${sheetName()}">${pageHtml()}</div><button type="button" class="dim" data-act="back" tabindex="-1" aria-label="닫기"></button>`;
  return sheet + (p ? drawAs(p, [...prevState], () => `<div class="page under p-${phase}" inert aria-hidden="true">${pageHtml()}</div>`) : '');
}

/* ───────── 첫 화면과 메뉴 ───────── */
/** 최근 검색 한 줄에 보일 글: [아이콘, 찾은 것, 어디서 어떻게 찾았는지] */
function searchLabel(e) {
  if (e.t === 'ask') {
    const d = e.id ? docAt(byDoc.get(e.id)) : null;
    return ['talk', e.q, d ? '질문 · ' + d.name : '질문'];
  }
  if (e.t === 'counsel') return ['person', e.a + ', ' + e.c, '맞춤 상담'];
  const years = e.f && e.y ? (e.f === e.y ? e.f + '년' : e.f + '년~' + e.y + '년') : e.f ? e.f + '년부터' : e.y ? e.y + '년까지' : '',
    terms = [e.b !== '전체' && boardName(e.b), e.s !== 'all' && STATES[e.s], years].filter(Boolean);
  return [
    'page',
    e.w || terms.join(', ') || '전체 공지',
    ['공지 찾기', ...(e.w ? terms : []), e.o === 'active' ? '마감 임박순' : '최신순'].join(' · '),
  ];
}
/** 첫 카드: 곧 마감되는 순서로 세 건. 신청 중인 공지가 없으면 곧 열리는 공지를 보인다 */
function soonCard(max = 3) {
  if (loadError) return `<section class="card">${loading()}</section>`;
  if (!loaded)
    return `<section class="card" aria-busy="true"><h2>곧 마감돼요</h2><p class="muted" role="status">공지를 불러오고 있어요.</p></section>`;
  const live = archive.filter(j => isLive(docAt(j))),
    step = name => live.filter(j => spanOf(docAt(j)).step === name);
  const due = j => docAt(j).end + (noticeHm(docAt(j).tm) || '99'),
    open = onePost(step('open').filter(j => docAt(j).end)).sort((a, b) => (due(a) < due(b) ? -1 : 1));
  const soon = step('before').sort((a, b) => (docAt(a).start < docAt(b).start ? -1 : 1));
  const list = open.length ? open : soon.length ? soon : archive;
  const name = !open.length ? (soon.length ? '곧 열려요' : '새로 올라왔어요') : daysTo(docAt(open[0]).end) <= 7 ? '곧 마감돼요' : '신청 중인 공지';
  const all = onePost(archive.filter(j => isOpen(docAt(j)))).length;
  const foot = all
    ? btn('openings', `신청 중인 공지 ${all}건 보기` + ic('right', 16, 2.2), 'foot')
    : btn('fresh', '최신 공지 보기' + ic('right', 16, 2.2), 'foot');
  return `<section class="card"><h2>${name}</h2>${list
    .slice(0, max)
    .map(j => record(j))
    .join('')}${foot}</section>`;
}
/** 학교 공지 글 위에 떠 있으면 그 공지부터 보인다 */
const hereCard = () => {
  const j = kauPanel ? seatOf(kauPanel.notice) : -1;
  return j < 0
    ? ''
    : `<section class="card menu">${line('connect:' + j, glyphOf(docAt(j)), esc(briefOf(docAt(j))), '보고 있는 공지에 질문하기')}</section>`;
};
const homeBody = () => hereCard() + (wide ? soonCard(5) : soonCard() + homeMenus());
const homeMenus = () => {
  const newest = archive.length ? noticeDay(docAt(archive[0]).date) : '';
  return `<section class="card menu">${line('counsel', 'person', '나에게 맞는 공지', '상태만 고르면 찾아 드려요')}${line(
    'fresh',
    'page',
    '새로 올라온 공지',
    newest ? md(newest) + '에 올라왔어요' : '최신순으로 보여 드려요',
  )}</section><section class="card menu">${line('past', 'clock', '최근 검색')}${line('compare', 'compare', '두 공지 비교')}${line(
    'handoff:-1',
    'task',
    'AI 비서에게 맡기기',
  )}</section><p class="prototype">${loaded ? '공지 ' + archive.length.toLocaleString('ko-KR') + '건에서 찾아요' : ''}<span>엑스윙 학생 팀 시제품</span></p>`;
};
const homeView = () => `<div class="pad home">${talk('궁금한 점을 물어보세요')}<div class="homebody">${homeBody()}</div></div>`;
const toggle = (action, name, on) =>
  btn(action, `<span>${name}</span><i aria-hidden="true"></i>`, 'switchrow', '', `role="switch" aria-checked="${on}"`);
const menuView = () =>
  toggle('theme:menu', '다크 모드', theme === 'dark') + btn('about', '<span>이용 안내</span>' + ic('right', 18, 2.2), 'switchrow');
const aboutView = () =>
  title('학교 공지에서<br>필요한 내용을 찾아요') +
  `<p>한국항공대학교 홈페이지에 올라온 공지를 서버가 30분마다 확인해요. 지금 자료는 ${checkedText().replace(/ (?:기준|확인)$/, '')} 기준이에요.</p>` +
  '<p>답은 공지에 적힌 내용에서 찾아요. 공지에 없는 내용은 찾지 못했다고 알려 드려요. 신청 자격이나 금액처럼 중요한 조건은 원문에서 확인하세요.</p>' +
  `<p>질문은 답을 찾는 팀 서버로 보내고, 서버에는 남기지 않아요. 서버에 닿지 않으면 이 기기에서 찾아요. 최근 검색과 저장한 공지, 서류 체크는 이 브라우저에만 남아요. 홈의 최근 검색에서 기록을 지울 수 있어요.${
    kauPanel ? ' 나누던 대화는 이 탭을 닫을 때까지만 남아요.' : ''
  }</p>` +
  '<p>접수나 제출은 대신하지 않아요.</p>' +
  `<a class="link" href="../agent/" target="_blank" rel="noopener noreferrer">개발자용 연결 안내${ic('open', 16)}</a>` +
  '<small class="credit">공지·홈페이지 이미지: 한국항공대학교 및 각 부서<br>글꼴: Pretendard · SIL OFL 1.1</small>';
/* ───────── 찾기 ───────── */
function queryIndex(fields = currentFilters()) {
  const { kind, status, from, to } = fields;
  const ids = filtered(archive, searchTerm).filter(j => {
    const d = docAt(j),
      year = +d.date.slice(0, 4);
    const group = d.state === 'ended' ? 'closed' : isOpen(d) ? 'open' : d.state;
    return (kind === '전체' || kind === d.board) && (status === 'all' || status === group) && (!from || year >= +from) && (!to || year <= +to);
  });
  return sortFind(status === 'open' ? onePost(ids) : ids, filterSort);
}
const applyText = () => queryIndex(filterDraft).length.toLocaleString('ko-KR') + '건 보기';
/** 조건을 고르는 시트. 고르는 동안 단추의 건수만 바뀌고, 누르기 전에는 목록과 기록을 바꾸지 않는다 */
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
  const group = (field, name, list, now) =>
    `<div class="grp" role="group" aria-label="${name}"><h3>${name}</h3><div class="opts">${list
      .map(([v, t]) => btn('pick:' + field + ':' + v, t, '', '', `aria-pressed="${v === now}"`))
      .join('')}</div></div>`;
  return `<button type="button" class="dim" data-act="filterClose" tabindex="-1" aria-label="닫기"></button><div class="sheet" role="dialog" aria-modal="true" aria-label="공지 필터">
    <div class="widgethead sheethead"><b>어떤 공지를 볼까요?</b><div class="flex"></div>${btn('filterClose', ic('close', 24, 2), 'ico', '닫기')}</div>
    <div class="sheetbody">${group('status', '신청 상태', Object.entries(STATES), status)}${group(
      'kind',
      '공지 종류',
      BOARDS.map(b => [b, boardName(b)]),
      kind,
    )}<div class="grp" role="group" aria-label="게시 연도"><h3>게시 연도</h3><div class="years">${selectBox('from', '시작 연도', options, from)}${selectBox('to', '종료 연도', options, to)}</div></div></div>
    <div class="cta two">${btn('filterReset', '초기화', 'outline')}${btn('filterApply', applyText(), 'primary')}</div></div>`;
}
function filterChips() {
  const labels = {
    kind: boardName(filterBoard),
    status: STATES[filterState],
    from: fromYear + '년부터',
    to: toYear + '년까지',
  };
  return Object.entries(currentFilters())
    .filter(([field, value]) => value !== filterDefaults[field])
    .map(([field]) => btn('filterRemove:' + field, esc(labels[field]) + ic('close', 15, 2.2), 'filterChip', labels[field] + ' 필터 해제'))
    .join('');
}
function findView() {
  const ids = loaded ? queryIndex() : [];
  const none =
    filterBoard === '행사공지' && filterState === 'open' && !searchTerm ? '현재 신청할 수 있는 행사가 없어요.' : '선택한 조건에 맞는 공지가 없어요.';
  const list = ids.slice(0, limit).map(j => record(j, '', filterSort === 'new'));
  const toggle = btn('filters', ic('filter', 18, 2.2) + '필터', 'filterToggle', '', `aria-expanded="${!!filterDraft}" aria-controls="find-filters"`);
  const chips = filterChips(),
    // 고른 조건이 많으면 칩에 자리를 내준다. 최근 검색은 홈에도 있다
    recent = searches.length && chips.split('filterChip"').length < 3 ? btn('past', '최근 검색', 'resetlink') : '';
  const order = nav('sort:new', '최신순', filterSort === 'new') + nav('sort:active', '마감 임박순', filterSort === 'active');
  const summary = `<div class="summarybar"><span class="findCount">공지 ${ids.length.toLocaleString('ko-KR')}건</span><div class="order" role="group" aria-label="공지 정렬">${order}</div></div>`;
  return `<div class="pad finder"><div class="findbody"${filterDraft ? ' inert' : ''}><form class="lookup" role="search"><input type="search" enterkeyhint="search" aria-label="공지 제목 또는 부서" placeholder="공지 이름이나 부서" value="${esc(
    searchTerm,
  )}" maxlength="100"><button type="submit" aria-label="공지 검색 실행" class="ico">${ic('search', 22, 2.2)}</button></form>
    <div class="picks" role="group" aria-label="적용한 필터">${toggle}${chips}${recent}</div>${loaded ? summary : ''}${
      !loaded
        ? loading()
        : ids.length
          ? `<div class="bleed">${list.join('')}${ids.length > limit ? btn('moreFind', '공지 더 보기' + ic('down', 18, 2.2), 'morelist') : ''}</div>`
          : emptyBox(none, '', outline('clear', '조건 초기화'))
    }</div><div id="find-filters"${filterDraft ? '' : ' hidden'}>${filterPanel()}</div></div>`;
}

/* ───────── 저장함 ───────── */
function savedView() {
  const ids = [...saved].reverse();
  return `<div class="pad savedview">${
    !loaded
      ? loading()
      : ids.length
        ? `<div class="summarybar"><span>저장한 공지 ${ids.length}건</span><small>${volatile ? '현재 창에서만 보여요' : '이 브라우저에 저장돼요'}</small></div><div class="bleed">${ids
            .map(j => record(j, '', false, isave(j)))
            .join('')}</div>`
        : `<div class="blank">${pic('page', 64)}${emptyBox('저장한 공지가 없어요.', '공지를 열고 책갈피를 누르면 여기에 모여요.', outline('find', '공지 찾기'))}</div>`
  }</div>`;
}

/* ───────── 일정: 한 달씩 ───────── */
const thisMonth = () => clock().date.slice(0, 7);
const monthPlus = (month, n) => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5) - 1 + n)).toISOString().slice(0, 7);
/** 다른 달이나 다른 날을 보고 있을 때만 나온다 */
const todayButton = () => (calMonth || (calSel && calSel !== clock().date) ? btn('caltoday', '오늘', 'totoday') : '');
function calendarView() {
  if (!loaded) return `<div class="pad calendar">${loading()}</div>`;
  const { grid, day } = calendarParts();
  return `<div class="pad calendar">${grid}${wide ? '' : `<div class="daylist">${day}</div>`}</div>`;
}
function calendarParts() {
  const { date: today } = clock();
  const month = calMonth || thisMonth(),
    [y, m] = month.split('-').map(Number),
    blank = new Date(month + '-01').getUTCDay(), // 1일 앞에 비워 둘 칸
    size = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const map = new Map();
  for (const j of archive) {
    const d = docAt(j),
      day = d[calScope];
    if (!['open', 'upcoming', 'closed'].includes(d.state) || !day?.startsWith(month) || !noticeDay(day)) continue;
    if (!map.has(day)) map.set(day, []);
    map.get(day).push(j);
  }
  const keys = [...map.keys()].sort();
  // 고른 날이 없으면 앞으로 올 첫 일정, 이번 달에 남은 일정이 없으면 오늘, 지난달이면 그달의 첫 일정
  const active = calSel.startsWith(month) ? calSel : keys.find(k => k >= today) || (month === thisMonth() ? today : keys[0]) || '';
  const end = calScope === 'end',
    past = month < thisMonth();
  const cells = Array.from({ length: size }, (_, i) => {
    const day = dayPlus(month + '-01', i),
      count = map.get(day)?.length || 0;
    return btn(
      'calday:' + day,
      `${i + 1}<small>${count ? count + '건' : day === today ? '오늘' : ''}</small>`,
      [day < today && 'past', !count && 'none', day === active ? 'on' : day === today && 'today'].filter(Boolean).join(' '),
      `${md(day)} ${wk(day)}요일${count ? ' 일정 ' + count + '건' : ''}`,
      `aria-pressed="${day === active}"`,
    );
  }).join('');
  const all = map.get(active) || [];
  const grid = `<div class="caltop"><div class="calnav">${btn('calmove:-1', ic('left', 22, 2.2), 'ico', '이전 달')}<h2>${y}년 ${m}월</h2>${btn(
    'calmove:1',
    ic('right', 22, 2.2),
    'ico',
    '다음 달',
  )}</div>${wide ? todayButton() : ''}<div class="seg" role="group" aria-label="날짜 기준">${nav('calmode:end', '마감', end)}${nav(
    'calmode:start',
    '시작',
    !end,
  )}</div></div><div class="calgrid${blank + size > 35 ? ' six' : ''}">${[...'일월화수목금토'].map(t => `<b>${t}</b>`).join('')}${'<i></i>'.repeat(blank)}${cells}</div>`;
  const dayRows = (k, list) =>
    `<h3 class="grouphead">${wkDay(k)}</h3>${list.length ? list.map(j => record(j, calScope)).join('') : sub('이날은 일정이 없어요.')}`;
  const later = wide ? keys.filter(k => k > active) : [];
  const day = active
    ? dayRows(active, all) + later.map(k => dayRows(k, map.get(k))).join('')
    : sub(`${m}월에 ${end ? '마감' : '신청이 시작'}${past ? '된' : '되는'} 공지가 없어요.`);
  return { grid, day };
}
/** 달력에 넣을 일정. 시작일을 골랐으면 시작일을, 아니면 마감일을 쓴다 */
const eventOf = j => {
  const d = docAt(j);
  return detailKind === 'start' ? { date: d.start, tm: d.beg, stage: '신청 시작' } : { date: d.end, tm: d.tm, stage: '신청 마감' };
};
function eventView(j) {
  const d = docAt(j),
    e = eventOf(j),
    hm = noticeHm(e.tm);
  const kinds = [
    ['start', '시작일'],
    ['end', '마감일'],
  ].filter(([k]) => canAdd(d, k));
  return (
    `<p class="basis">${esc(briefOf(d))}</p>` +
    (kinds.length > 1
      ? `<div class="seg" role="group" aria-label="넣을 날짜">${kinds.map(([k, t]) => nav('eventkind:' + k, t, k === detailKind)).join('')}</div>`
      : '') +
    `<h2><small>${e.stage}</small>${noticeDay(e.date) ? wkDay(e.date) : ''}${hm ? '<br>' + hourText(hm) : ''}</h2>` +
    sub((hm ? '' : '시각이 적혀 있지 않아 하루 일정으로 넣어요. ') + '받은 파일을 열면 쓰는 달력에 들어가요. 알림은 달력에서 정하세요.') +
    `<div class="cta">${primary('ics:' + j, '달력 파일 받기')}</div>`
  );
}

/* ───────── 맞춤 상담: 주제와 신분을 고르면 지금 신청할 수 있는 공지와 그 공지에 적힌 대상을 보여 준다 ───────── */
const TOPICS = [
  ['장학금', /장학|국가근로|학자금/, 'coin'],
  ['휴학·복학', /휴학|복학|재입학|학기재수/, 'door'],
  ['수강신청', /수강|계절학기|학점교류|학점인정|교과목|강의/, 'book'],
  ['전공 신청', /복수전공|부전공|전과|전공신청|전공배정|융합전공|연계전공|마이크로디그리|학생설계/, 'cap'],
  ['졸업', /졸업|학위|수료|논문/, 'page'],
  ['등록금', /등록금|분할납부|대출|납부/, 'card'],
  ['취업·공모전', /채용|취업|인턴|현장실습|창업|공모|경진|대회|콘테스트|해커톤/, 'cup'],
  ['교육·동아리', /프로그램|클리닉|특강|교육|동아리|멘토|캠프|봉사|서포터즈|어학/, 'talk'],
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
  const now = onePost(all.filter(j => isLive(docAt(j)))).sort(byActive);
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
  const text = rows.length ? `<p class="who">${esc(rows[0].name)}: ${rowText(rows[0].v.split('\n').slice(0, 3).join(' '))}</p>` : '';
  return { order: out ? 2 : named ? 0 : 1, html: record(j) + say + text };
}
function counselView() {
  const step = advice === '' ? 1 : choice === '' ? 2 : 3;
  const page = html => `<div class="pad advice"><progress max="3" value="${step}" aria-label="맞춤 상담 ${step}단계"></progress>${html}</div>`;
  if (step === 1)
    return page(
      title('어떤 공지가<br>필요하세요?') +
        `<div class="optset two">${TOPICS.map(([t, , icon], n) => btn('advice:' + n, pic(icon, 34) + t, 'opt')).join('')}</div>`,
    );
  if (step === 2)
    return page(
      title('지금 어떤<br>상태인가요?') +
        sub('이름이나 학번은 묻지 않아요.') +
        `<div class="optset">${PEOPLE.map(([t], n) => btn('choose:' + n, t + ic('right', 20, 2.2), 'opt')).join('')}</div>`,
    );
  if (!loaded) return page(loading());
  const { now, ids } = counselList();
  const rows = ids.map(counselRow),
    who = PEOPLE[choice][0],
    draw = list => '<div class="bleed">' + list.map(r => `<div class="calnotice">${r.html}</div>`).join('') + '</div>';
  // 신청할 수 있는 공지는 대상에 따라 세 묶음으로 나눈다. 묶음 안은 신청 중(마감 가까운 순), 신청 예정 순서 그대로다.
  // 글을 다 받기 전에는 나누지 않아, 받는 동안 줄이 이리저리 옮겨 다니지 않게 한다
  const groups = [`대상에 ${josa(who, '이가')} 적힌 공지`, '대상을 직접 확인할 공지', `${josa(who, '은는')} 빠진다고 적힌 공지`]
    .map((name, n) => ({ name, list: rows.filter(r => r.order === n) }))
    .filter(g => g.list.length);
  const split = now && !missing(ids).length && groups.length > 1;
  return page(
    `<p class="basis">${TOPICS[advice][0]}, ${who}</p>` +
      title(now ? `신청할 공지<br><span class="key">${ids.length}건</span>을 찾았어요` : '지금 신청할 수 있는<br>공지가 없어요') +
      sub(
        now
          ? '신청 중이거나 곧 열리는 공지예요.' + (ids.length > 1 ? ' 신청 중인 공지가 먼저 나와요.' : '')
          : ids.length
            ? '가장 최근에 올라온 공지예요.'
            : '',
      ) +
      (split
        ? groups.map(g => `<h3 class="grouphead">${g.name} ${g.list.length}건</h3>` + draw(g.list)).join('')
        : draw(now ? rows : rows.sort((a, b) => a.order - b.order))) +
      (missing(ids).length ? waiting : '') +
      `<div class="cta">${btn('counsel', '조건 초기화', 'outline')}</div>`,
  );
}

/* ───────── 두 공지 비교 ─────────
 * 빈 칸 두 개로 시작한다. 이름으로 찾거나 저장한 공지에서 고르면 왼쪽부터 차고, 두 칸이 다 차면 고르는 목록을 걷고 항목을 나란히 보인다 */
const COMPARE_ROWS = ['기간', '일시', '대상', '자격', '방법', '제출처', '서류', '혜택', '장소', '문의'];
/** 고를 공지. 찾는 말이 있으면 찾은 공지를 최신순으로, 없으면 저장한 공지를 나중에 저장한 것부터 */
function pickList() {
  const word = pickWord.trim(),
    ids = (word ? sortFind(filtered(archive, word), 'new') : [...saved].reverse()).filter(j => !compare.includes(j));
  if (!ids.length)
    return sub(word ? '이 이름의 공지를 찾지 못했어요. 다른 말로 찾아보세요.' : '저장한 공지가 없어요. 위에서 이름으로 찾아 고르세요.');
  return `<h3 class="grouphead">${word ? '찾은 공지 ' + ids.length.toLocaleString('ko-KR') + '건' : '저장한 공지'}</h3><div class="bleed">${ids
    .slice(0, pickLimit)
    .map(j => record(j, '', !!word, '', undefined, 'put'))
    .join('')}${ids.length > pickLimit ? btn('moreput', '공지 더 보기' + ic('down', 18, 2.2), 'morelist') : ''}</div>`;
}
function compareView() {
  const page = html => `<div class="pad compare">${html}</div>`;
  if (!loaded) return page(loading());
  const both = compare.map(j => docAt(j));
  const slot = n => {
    const d = both[n],
      name = n ? '두 번째 공지' : '첫 번째 공지';
    if (!d) return btn('seek', ic('plus', 24, 2) + `<span>${name}</span>`, 'slot', name + ' 고르기');
    const { when, left } = dueOf(d);
    return `<div class="side"><div class="top">${pic(glyphOf(d), 34)}${btn('drop:' + n, ic('close', 20, 2), 'ico', name + ' 빼기')}</div>${btn(
      'detail:' + compare[n],
      `<b>${esc(briefOf(d))}</b><small>${holdDate(when)}</small>${left}`,
    )}</div>`;
  };
  const slots = `<div class="vs">${slot(0)}${slot(1)}</div>`;
  if (both.some(d => !d))
    return page(
      slots +
        `<form class="lookup pickfind" role="search"><input type="search" enterkeyhint="search" aria-label="비교할 공지 찾기" placeholder="공지 이름이나 부서" value="${esc(
          pickWord,
        )}" maxlength="100"><button type="submit" aria-label="공지 찾기" class="ico">${ic('search', 22, 2.2)}</button></form><div id="picklist" aria-live="polite">${pickList()}</div>`,
    );
  const got = both.map(d => (d.quote === undefined ? null : digest(d, 14).list));
  if (got.includes(null)) return page(slots + waiting);
  const cell = (n, k) => {
    const rows = got[n].filter(r => r.k === k);
    return rows.length ? rows.map(r => rowText(r.v)).join('\n') : '<span class="none">원문에서 확인</span>';
  };
  return page(
    slots +
      COMPARE_ROWS.filter(k => got.some(list => list.some(r => r.k === k)))
        .map(k => `<div class="values"><h3>${k}</h3><div><p>${cell(0, k)}</p><p>${cell(1, k)}</p></div></div>`)
        .join('') +
      sub('공지의 일부만 옮긴 글이에요. 전체 내용은 학교 원문에서 확인하세요.') +
      outline('renew', '다른 공지 비교하기'),
  );
}

/* ───────── 공지 하나 ───────── */
function contextView(j) {
  const d = docAt(j);
  return `<div class="pad connected">${pic(glyphOf(d), 48)}<p class="basis">${kauPanel?.notice === d.id ? '보고 있는 공지' : '이 공지에 질문하기'}</p>${title(esc(briefOf(d)))}<p class="when">${dueOf(d).when}</p>${
    d.quote === undefined ? waiting : asks([...askFirst(d), ...(wide ? [] : [['detail:' + j, '이 공지 요약해 줘']])])
  }${wide ? '' : sourceCard(j) + KauHand.link(j)}</div>`;
}
/** 요약 화면의 큰 제목: 공지 이름과 지금 할 일이 언제인지 */
function detailTitle(d) {
  const { start, end, step } = spanOf(d),
    n = step === 'before' ? daysTo(start) : step === 'open' && end ? daysTo(end) : 0;
  const key = (text, hot) => `<span class="${hot ? 'key hot' : 'key'}">${text}</span>`;
  const say =
    step === 'closed'
      ? '신청이 끝났어요'
      : step === 'before'
        ? n > 1
          ? key(n + '일 뒤') + '에 열려요'
          : key(n ? '내일' : '오늘') + ' 열려요'
        : step === 'open' && end
          ? n > 1
            ? key(n + '일', n <= 3) + ' 남았어요'
            : key(n ? '내일' : '오늘', true) + ' 마감돼요'
          : '';
  return title(esc(briefOf(d)) + (say ? ',<br>' + say : ''));
}
/** 서류 이름과 맞는 첨부 양식을 찾는다. 이름이 겹치지 않으면 짝짓지 않는다 */
const formFor = (t, forms) => {
  const core = squash(t.replace(/\([^)]*\)|\d+\s*부.*$|^\s*(?:붙임|첨부)\s*\d*[.)]?/g, ''));
  return core.length > 2 && forms.find(a => squash(a.n).includes(core));
};
/** 준비할 서류. 체크는 공지 번호와 서류 이름으로 이 브라우저에 남긴다 */
function prepView(d) {
  if (!hasPapers(d)) return '';
  const { groups, notes, forms } = paperInfo(d),
    key = (g, t) => d.id + '|' + g.name + '|' + t,
    all = groups.flatMap(g => g.items.map(t => key(g, t)));
  const used = new Set();
  const lists = groups
    .map(
      g =>
        (groups.length > 1 && g.name ? `<h4>${esc(g.name)}</h4>` : '') +
        g.items
          .map(t => {
            const form = formFor(t, forms);
            if (form) used.add(form);
            return `<div class="chk"><label><input type="checkbox" data-check="${esc(key(g, t))}"${checked.has(key(g, t)) ? ' checked' : ''}><i>${ic('check', 18, 2.8)}</i><span>${esc(t)}</span></label>${
              form ? aLink(form.u, '양식 받기', 'mini') : ''
            }</div>`;
          })
          .join(''),
    )
    .join('');
  return `<section class="prep"><h3>준비할 서류${all.length ? `<small>${all.filter(k => checked.has(k)).length} / ${all.length}</small>` : ''}</h3>${lists}${notes
    .map(t => `<p>${rowText(t)}</p>`)
    .join('')}${fileRows(forms.filter(a => !used.has(a)))}</section>`;
}
const askOrOpen = (j, d) => {
  const web = aLink(d.url, '학교 원문 열기', 'primary');
  if (web && talking(j)) return `<div class="cta">${web}</div>`;
  return `<div class="cta${web ? ' two' : ''}">${btn('connect:' + j, '질문하기', web ? 'outline' : 'primary')}${web}</div>`;
};
function articleView(j, d) {
  const top = pic(glyphOf(d), 52) + detailTitle(d) + `<p class="when">${dueOf(d).when}</p>`;
  if (d.quote === undefined) return top + waiting;
  const { list, lines, found } = digest(d),
    prep = prepView(d);
  // 끝나는 날만 적힌 기간은 바로 위에 이미 보였다. 서류는 아래 준비할 서류에서 보인다
  const rows = list.filter(r => !(r.period && !d.start) && !(prep && r.k === '서류'));
  return (
    top +
    rows.map(r => part(r.name, tableText(r.v))).join('') +
    lines.map(x => part('', rowText(x))).join('') +
    (found || lines.length || rows.length ? '' : part('', d.quote ? '자세한 내용은 공지 근거에서 확인하세요.' : noBody(d))) +
    (d.slip && dated(d) ? sub(slipNote(d)) : '') +
    (d.pic && list.length ? sub(picNote(d)) : '') +
    prep +
    sourceCard(j) +
    '<div class="extras">' +
    (d.at?.length ? btn('files:' + j, `<span>첨부파일 ${d.at.length}개</span>` + ic('right', 18, 2.2), 'switchrow') : '') +
    (canAdd(d) ? btn('event:' + j, '<span>달력에 추가</span>' + ic('right', 18, 2.2), 'switchrow') : '') +
    KauHand.link(j) +
    '</div>' +
    askOrOpen(j, d)
  );
}
function sourceView(j, d) {
  if (d.quote === undefined) return waiting;
  const e = evidence(d, usedRow()),
    files = d.at || [];
  return (
    `<div class="quote">${e.html}</div>` +
    (e.rest ? `<details><summary>옮긴 글 모두 보기${ic('down', 18, 2.2)}</summary><div class="quote">${e.rest}</div></details>` : '') +
    `<div class="origin">${pic('page', 34)}<div><b>${esc(d.title)}</b><small>${[boardName(d.board), esc(d.dept), noticeDay(d.date) && shortMD(d.date) + ' 게시'].filter(Boolean).join(' · ')}</small></div></div>` +
    (files.length
      ? `<h3 class="grouphead">첨부 ${files.length}개</h3>` +
        fileRows(files.slice(0, 3)) +
        (files.length > 3 ? btn('files:' + j, '첨부 모두 보기' + ic('right', 16, 2.2), 'foot') : '')
      : '') +
    (d.pic && d.quote ? sub(picNote(d)) : d.quote ? sub('공지의 일부만 옮긴 글이에요. 전체 내용은 학교 원문에서 확인하세요.') : '') +
    KauHand.link(j) +
    (phaseBefore('detail') ? '' : btn('detail:' + j, '<span>공지 요약 보기</span>' + ic('right', 18, 2.2), 'switchrow')) +
    askOrOpen(j, d)
  );
}
/** 바로 앞 화면이 name인지 */
const phaseBefore = name => prevState.at(-1)?.phase === name;
const filesView = (j, d) =>
  `<p class="basis">${esc(briefOf(d))}</p>` +
  (d.quote === undefined ? waiting : fileRows(d.at || []) || sub('가져온 첨부가 없어요. 공지 원문을 확인해 주세요.')) +
  askOrOpen(j, d);

/** 최근 검색: 누르면 그때 조건으로 다시 찾는다 */
function pastRow(e, n) {
  const [icon, what, how] = searchLabel(e);
  return line('replay:' + n, icon, esc(what), esc(how));
}
const pastView = () =>
  searches.length
    ? `<div class="summarybar"><span>최근 검색 ${searches.length}건</span>${btn('forget', '기록 지우기', 'resetlink')}</div><div class="bleed">${searches.map(pastRow).join('')}</div>` +
      sub('이 브라우저에만 남아요. 누르면 같은 조건으로 다시 찾아요.')
    : `<div class="blank">${pic('clock', 64)}${emptyBox('최근 검색이 없어요.', '질문하거나 조건을 골라 찾으면 여기에 남아요.', outline('ask', '새 질문 시작하기'))}</div>`;

/* ───────── 넓은 화면 ─────────
 * 작은 창과 같은 쪽을 그대로 쓰고 놓는 자리만 바꾼다. 아래 탭은 바깥 메뉴로 나가고,
 * 위로 덮이던 공지 요약과 근거는 오른쪽 칸에 놓인다. 그동안 왼쪽 칸은 그대로 남는다 */
const inMain = name => ['start', 'find', 'agenda', 'saved', 'ask', 'context', 'counsel', 'compare', 'past'].includes(name);
/** 왼쪽 칸에 남을 쪽(main), 거기까지 온 길(road), 오른쪽 칸에 차례로 연 쪽(opened) */
function wideSpots() {
  const at = inMain(phase) ? prevState.length : prevState.findLastIndex(p => inMain(p.phase));
  if (at === prevState.length) return { main: pageState(), road: [...prevState], opened: [] };
  if (at < 0) return { main: { phase: 'start', notice: -1, liveState: null, scroll: 0 }, road: [], opened: [...prevState, pageState()] };
  return { main: prevState[at], road: prevState.slice(0, at), opened: [...prevState.slice(at + 1), pageState()] };
}
/** 왼쪽 쪽에 딸려 오른쪽 칸에 먼저 보일 쪽 [쪽, 공지]. 답이 공지 하나에서 나왔으면 그 근거, 목록이면 맨 첫 줄의 공지다. 없으면 null */
let side = null;
function sidePage(html) {
  if (!loaded || ['start', 'agenda', 'past', 'compare'].includes(phase)) return null;
  if (phase === 'context') return ['detail', notice];
  if (phase === 'ask' && liveState?.ids?.length === 1 && !liveState.other) return ['src', liveState.ids[0]];
  const row = /data-act="detail:(\d+)"/.exec(phase === 'ask' ? html.slice(Math.max(0, html.lastIndexOf('<div class="turn'))) : html);
  return row ? ['detail', +row[1]] : null;
}
/** 지금 왼쪽 칸에서 이 공지로 이야기하는 중인지 */
const talking = j => {
  const main = wide && prevState.findLast(p => inMain(p.phase));
  return !!main && ['ask', 'context'].includes(main.phase) && main.notice === j;
};
/** 오른쪽 칸의 한 쪽. 돌아갈 데가 있을 때만 뒤로 단추를 둔다 */
function paneHtml(canBack) {
  const body = `<div class="scroll" aria-live="polite">${contentView()}</div>`;
  if (phase === 'src') return `<div class="page p-src"><div class="widgethead panehead"><b>${sheetName()}</b></div>${body}</div>`;
  const keep = phase === 'detail' && docAt(notice) ? isave(notice) : '';
  const top = canBack
    ? `<div class="widgethead sub">${btn('back', ic('left', 26, 2), 'ico', '이전 화면')}<b>${heads[phase] || ''}</b><div class="flex"></div>${keep}</div>`
    : `<div class="widgethead corner">${keep}</div>`;
  return `<div class="page p-${phase}">${top}${body}</div>`;
}
function wideFrame() {
  const { main, road, opened } = wideSpots(),
    here = [...road, main];
  const left = drawAs(
    main,
    road,
    () =>
      `<div class="page p-${phase}">${isTabRoot(phase) ? '' : head()}<div class="scroll" aria-live="polite">${contentView()}</div>${entry()}</div>`,
  );
  const first = (side = drawAs(main, road, () => sidePage(left)));
  const base = () => {
    if (main.phase === 'agenda' && loaded)
      return `<div class="page p-day"><div class="scroll" aria-live="polite"><div class="pad">${calendarParts().day}</div></div></div>`;
    if (first) return drawAs({ phase: first[0], notice: first[1] }, here, () => paneHtml(false));
    return main.phase === 'compare'
      ? ''
      : `<div class="page p-start"><div class="scroll"><div class="pad home"><div class="homebody">${homeMenus()}</div></div></div></div>`;
  };
  const draw = n => drawAs(opened[n], [...here, ...opened.slice(0, n)], () => paneHtml(n > 0 || !first || first[0] !== phase));
  let right;
  const top = opened.length - 1;
  if (top < 0) right = base();
  else if (!isSheet(phase) || (phase === 'src' && first?.[0] === 'src' && !top)) right = draw(top);
  else {
    const under = opened.findLastIndex(p => !isSheet(p.phase));
    right = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${sheetName()}">${pageHtml()}</div><button type="button" class="dim" data-act="back" tabindex="-1" aria-label="닫기"></button><div class="under" inert aria-hidden="true">${under < 0 ? base() : draw(under)}</div>`;
  }
  return `${wideNav()}<div class="main">${left}</div>${right ? `<div class="pane">${right}</div>` : ''}`;
}
const wideNav = () =>
  `<header class="wnav"><button type="button" class="wbrand" data-act="home"><img alt="" src="${art.face}"><b>공지 도우미</b></button><nav aria-label="도우미 메뉴">${tabs()
    .map(([a, icon, label, root]) =>
      btn(a, solid(icon, 22) + `<span>${label}</span>`, activeTab() === root ? 'on' : '', '', activeTab() === root ? 'aria-current="page"' : ''),
    )
    .join(
      '',
    )}</nav><div class="wtools">${btn('theme', ic(theme === 'dark' ? 'sun' : 'moon', 20, 2) + `<span>${themeName()}</span>`, '', themeName())}${btn('about', ic('info', 20, 2) + '<span>이용 안내</span>', '', '이용 안내')}${
    kauPanel
      ? `<i class="bar"></i>${btn('enlarge', ic('shrink', 20, 2) + '<span>작은 창으로</span>', 'keep', '작은 창으로 보기')}${btn('hide', ic('close', 22, 2) + '<span>닫기</span>', 'keep', '공지 도우미 접기')}`
      : ''
  }</div></header>`;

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
  past: pastView,
  ask: askView,
  detail: () => articleView(notice, docAt(notice)),
  src: () => sourceView(notice, docAt(notice)),
  files: () => filesView(notice, docAt(notice)),
  event: () => eventView(notice),
};
const contentView = () => (wholePage[phase] ? wholePage[phase]() : `<div class="pad inner">${innerPage[phase]()}</div>`);

/** 지금 쪽을 그리는 데 발췌가 필요한 공지 */
function needs() {
  if (!wide) return needsHere();
  const { main, road, opened } = wideSpots();
  return [...new Set([...needsHere(), ...drawAs(main, road, needsHere), ...opened.map(p => p.notice), side ? side[1] : -1])].filter(j => docAt(j));
}
function needsHere() {
  const list = [];
  if (['context', 'detail', 'src', 'files', 'handoff'].includes(phase)) list.push(notice);
  if (phase === 'ask' && !liveState?.wait && liveState?.ids?.length === 1) list.push(...liveState.ids);
  if (phase === 'compare') list.push(...compare);
  if (phase === 'counsel' && advice !== '' && choice !== '') list.push(...counselList().ids);
  return list.filter(j => docAt(j));
}

// node tests/widget_test.js : 외부 주소나 브라우저 없이 실제 로더와 임베드 스크립트를 함께 시험한다.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const loader = read('widget/loader.js'),
  embed = read('chat/embed.js'),
  demo = read('widget/demo.js'),
  index = read('widget/index.html');
const origin = 'https://portal.example.org';
let pass = 0;
function check(name, value) {
  assert.ok(value, name);
  pass++;
}
function style() {
  const rules = new Map();
  return {
    setProperty(k, v, priority = '') {
      rules.set(k, { v, priority });
    },
    getPropertyValue: k => rules.get(k)?.v || '',
    getPropertyPriority: k => rules.get(k)?.priority || '',
    removeProperty: k => rules.delete(k),
  };
}
const late = [];
const settle = () => late.splice(0).forEach(run => run());
const drawer = m => ({ getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) });
class El extends EventTarget {
  constructor(tag) {
    super();
    this.tagName = tag;
    this.nodes = [];
    this.attrs = new Map();
    this.dataset = {};
    this.style = style();
    this.classList = new Set();
    this.classList.remove = this.classList.delete;
    this.classList.toggle = (name, on) => (on ? this.classList.add(name) : this.classList.delete(name));
  }
  setAttribute(k, v) {
    this.attrs.set(k, String(v));
  }
  hasAttribute(k) {
    return this.attrs.has(k);
  }
  toggleAttribute(k, v) {
    if (v) this.setAttribute(k, '');
    else this.attrs.delete(k);
  }
  append(...nodes) {
    this.nodes.push(...nodes);
  }
  prepend(node) {
    this.nodes.unshift(node);
  }
  attachShadow() {
    return (this.shadowRoot = new El('root'));
  }
  focus() {
    this.focusCount = (this.focusCount || 0) + 1;
  }
  blur() {
    this.blurCount = (this.blurCount || 0) + 1;
  }
  show() {
    Object.assign(this, { open: true, modal: false });
  }
  showModal() {
    Object.assign(this, { open: true, modal: true });
  }
  matches(sel) {
    return sel === ':modal' && !!this.modal;
  }
  // 브라우저처럼 닫힘 알림은 하던 일이 끝난 뒤에 온다. settle()이 그 자리다
  close() {
    Object.assign(this, { open: false, modal: false });
    late.push(() => this.fire('close'));
  }
  fire(type, props) {
    const e = Object.assign(new Event(type, { cancelable: true }), props);
    this.dispatchEvent(e);
    return e;
  }
  get(tag) {
    return this.nodes.find(n => n.tagName === tag);
  }
}
/** 로더를 넣은 홈페이지 한 쪽. at은 그 쪽의 주소, session을 이어 주면 같은 탭에서 옮겨 온 것과 같다 */
function page({
  src = origin + '/services/kau/widget/loader.js?v=2',
  nested = false,
  old = false,
  touch = false,
  at = '/',
  session = new Map(),
  local = new Map(),
} = {}) {
  const doc = new El('document'),
    root = new El('html'),
    body = new El('body'),
    head = new El('head');
  const viewport = Object.assign(new El('viewport'), { scale: 1, height: 720, offsetTop: 0 });
  const full = Object.assign(new El('media'), { matches: touch });
  Object.assign(doc, {
    body,
    head,
    documentElement: root,
    currentScript: { src },
    location: Object.assign(new URL(at, origin), {}),
    activeElement: body,
    createElement(tag) {
      return Object.assign(new El(tag), { ownerDocument: doc });
    },
    getElementById: id => body.nodes.find(el => el.id === id),
  });
  let timeout;
  const events = new El('window');
  const ctx = vm.createContext({
    document: doc,
    location: doc.location,
    sessionStorage: drawer(session),
    localStorage: drawer(local),
    addEventListener: (...a) => events.addEventListener(...a),
    URL,
    URLSearchParams,
    Event,
    innerHeight: 720,
    requestAnimationFrame: cb => cb(),
    HTMLDialogElement: old ? undefined : El,
    visualViewport: viewport,
    matchMedia: q => (q.includes('pointer:') ? { matches: touch } : full),
    setTimeout(cb) {
      timeout = cb;
      return 1;
    },
    clearTimeout() {
      timeout = null;
    },
  });
  ctx.window = ctx;
  ctx.top = nested ? {} : ctx;
  const run = () => vm.runInContext(loader, ctx);
  run();
  const host = body.nodes[0];
  return { host, root, doc, ctx, viewport, full, run, session, events, sheet: host?.shadowRoot?.get('link'), expire: () => timeout?.() };
}
/** 단추와 창까지 놓인 쪽 */
function ready(options) {
  const p = page(options);
  p.sheet.fire('load');
  const root = p.host.shadowRoot;
  return Object.assign(p, { button: root.get('button'), dialog: root.get('dialog') });
}
function embedPage(parent, frame, search = '?embed=1', nested = false) {
  const doc = Object.assign(new El('doc'), {
    body: new El('body'),
    documentElement: new El('html'),
    head: new El('head'),
    createElement: tag => new El(tag),
  });
  const input = new El('input'),
    menu = new El('button');
  doc.querySelector = sel => (sel === '.talk input' ? input : menu);
  if (frame) frame.contentDocument = doc;
  const ctx = vm.createContext({
    document: doc,
    location: { origin, search },
    parent,
    top: nested ? {} : parent,
    frameElement: frame,
    Event,
    APP_VERSION: '?v=2',
  });
  ctx.window = ctx;
  const panel = vm.runInContext(embed + '\nkauPanel', ctx);
  return { doc, panel, input, menu };
}
check(
  '시연 페이지 외부 스크립트 금지',
  index.includes("script-src 'self'") && index.includes("frame-src 'self'") && !/<script(?![^>]*src=)|\son\w+=/i.test(index),
);
check('로더는 개인 질문을 받거나 전송하지 않음', !/innerHTML|srcdoc|postMessage|\bfetch\s*\(|document\.cookie/.test(loader + embed));
check(
  '로더가 남기는 것은 창이 열려 있는지 하나, 읽는 것은 밝기뿐',
  loader.match(/Storage\.\w+\([^)]*\)?/g).join(' ') ===
    "Storage.setItem(OPEN, '1') Storage.removeItem(OPEN) Storage.getItem(OPEN) Storage.getItem('kau:notices:theme')" && !/Storage/.test(embed),
);
check(
  '시연 게시판은 공지를 글자로만 넣는다',
  !/innerHTML|outerHTML|insertAdjacent|document\.write/.test(demo) && index.includes("connect-src 'self'"),
);
check(
  '시연 페이지는 학생 팀 예시임을 밝히고 도우미 사이트로 갈 수 있다',
  index.includes('학교가 운영하는 페이지가 아니에요') && index.includes('href="../chat/"'),
);
check('교차 출처 로더 거절', !page({ src: 'https://different.example.org/kau/loader.js' }).host);
check('파일 스킴 거절', !page({ src: 'file:///site/widget/loader.js' }).host);
check('중첩 설치 거절', !page({ nested: true }).host);
const old = page({ old: true }).host.get('a');
check(
  '지원하지 않는 브라우저는 안전한 직접 링크',
  old?.target === '_blank' && old.rel === 'noopener noreferrer' && old.href === origin + '/services/kau/chat/',
);
const fail = page();
fail.sheet.fire('error');
check('외부 CSS 차단 시 링크', fail.host.shadowRoot.get('a')?.href === old.href);
const p = page();
p.run();
check('중복 실행은 한 개만 설치', p.doc.body.nodes.length === 1);
check('경로와 버전 보존', p.sheet.href === origin + '/services/kau/widget/loader.css?v=2');
p.sheet.fire('load');
const root = p.host.shadowRoot,
  button = root.get('button'),
  dialog = root.get('dialog');
check(
  '단추가 배포에 들어 있는 아이콘을 쓴다',
  button.get('img')?.src === origin + '/services/kau/assets/app_icon.svg' && read('assets/app_icon.svg').includes('<svg'),
);
check('열기 전 프레임 없음', !dialog.open && !dialog.get('iframe') && button.attrs.get('aria-expanded') === 'false');
check(
  '화면 읽기 도구에 연결되는 이름과 역할',
  button.attrs.get('aria-controls') === dialog.id && button.attrs.get('aria-haspopup') === 'dialog' && dialog.attrs.has('aria-label'),
);

// ───────── 작은 창과 전체 화면 ─────────
p.root.style.setProperty('overflow-x', 'clip', 'important');
const locked = q => q.root.style.getPropertyValue('overflow-y') === 'hidden';
button.fire('click');
const frame = dialog.get('iframe'),
  progress = dialog.get('div');
check(
  '사용자가 연 뒤 전용 모드만 요청',
  frame.src === origin + '/services/kau/chat/?embed=1' && frame.referrerPolicy === 'no-referrer' && frame.title,
);
check(
  '작은 창은 뒤 홈페이지를 그대로 쓸 수 있게 띄운다',
  dialog.open && !dialog.modal && !locked(p) && button.hidden && button.attrs.get('aria-expanded') === 'true',
);
p.viewport.height = 420;
p.viewport.fire('resize');
check('자판 높이 반영', dialog.style.getPropertyValue('--kau-h') === '420px' && dialog.style.getPropertyValue('--kau-b') === '300px');
p.expire();
check('지연 시 직접 링크와 닫기', progress.get('a')?.href === old.href && progress.get('button') && /못했어요/.test(progress.get('p').textContent));
check('독립 실행은 팝업 아님', embedPage(undefined, null).panel === null);
check('다른 출처에서 온 프레임은 차단', embedPage(p.ctx, null).panel.blocked);
check('허용 표시만 흉내낸 타 출처 거절', embedPage(p.ctx, { ownerDocument: { location: { origin: 'http://elsewhere.example.org' } } }).panel.blocked);
check('다른 프레임 안에 넣은 경우 차단', embedPage(p.ctx, frame, '?embed=1', true).panel.blocked);
check('질문을 주소에 끼워 전달할 수 없음', embedPage(p.ctx, frame, '?embed=1&q=x').panel.blocked);
check('표시 없는 임의 프레임 거절', embedPage(p.ctx, p.doc.createElement('iframe')).panel.blocked);
const inner = embedPage(p.ctx, frame);
inner.panel.ready();
check('CSS 전에는 닫기와 링크 유지', frame.className === 'wait' && !progress.hidden);
inner.doc.head.get('link').fire('load');
check('대화창에 초점을 줌', !frame.className && progress.hidden && inner.input.focusCount === 1);
inner.panel.ready();
check('준비 알림은 한 번만', inner.input.focusCount === 1);
inner.panel.size(true);
settle();
check('전체 화면은 뒤를 잠근다', dialog.classList.has('wide') && dialog.open && dialog.modal && locked(p) && button.hidden);
inner.panel.size(false);
settle();
check(
  '작은 창으로 돌아오면 원래 가로·세로 스크롤 설정 복구',
  !dialog.classList.has('wide') &&
    dialog.open &&
    !dialog.modal &&
    p.root.style.getPropertyValue('overflow-x') === 'clip' &&
    p.root.style.getPropertyPriority('overflow-x') === 'important' &&
    p.root.style.getPropertyValue('overflow-y') === '',
);

// ───────── 닫기 ─────────
const esc = props => (inner.doc.fire('keydown', { key: 'Escape', ...props }), settle());
esc({ isComposing: true });
check('한글 조합 중에는 접지 않음', dialog.open);
const layers = ['시트', '전체 화면'];
inner.panel.peel = () => !!layers.pop();
esc();
esc();
check('Escape는 안쪽부터 한 겹씩', dialog.open && !layers.length);
esc();
check(
  '걷을 것이 없으면 창을 닫고 열기 단추로 복귀',
  !dialog.open && !button.hidden && button.focusCount === 1 && button.attrs.get('aria-expanded') === 'false',
);
button.fire('click');
check('다시 열 때 기존 대화창을 유지', dialog.nodes.filter(el => el.tagName === 'iframe').length === 1 && dialog.get('iframe') === frame);
inner.panel.close();
settle();
check('도우미 내부 닫기 단추', !dialog.open && button.focusCount === 2);

// ───────── 휴대폰 ─────────
const mobile = ready({ touch: true });
mobile.button.fire('click');
const m = embedPage(mobile.ctx, mobile.dialog.get('iframe'));
m.doc.head.get('link').fire('load');
m.panel.ready();
check('휴대폰은 바로 화면을 채우고 뒤를 잠근다', mobile.dialog.modal && locked(mobile) && m.doc.documentElement.hasAttribute('data-popup-full'));
check('터치에서는 키보드를 띄우지 않음', m.menu.focusCount === 1 && !m.input.focusCount);
mobile.full.matches = false;
mobile.full.fire('change');
settle();
check(
  '화면이 넓어지면 작은 창으로 바뀌고 뒤가 풀린다',
  mobile.dialog.open && !mobile.dialog.modal && !locked(mobile) && !m.doc.documentElement.hasAttribute('data-popup-full'),
);

// ───────── 페이지를 옮겨 다닐 때 ─────────
const a = ready();
check('처음에는 스스로 열지 않는다', !a.dialog.open);
a.button.fire('click');
check('열어 둔 것만 이 탭에 남긴다', [...a.session].join() === 'kau:notices:dock,1');
const b = ready({ session: a.session });
check('다음 페이지에서 작은 창을 이어 연다', b.dialog.open && !b.dialog.modal && b.button.hidden && b.dialog.classList.has('again'));
const bi = embedPage(b.ctx, b.dialog.get('iframe'));
bi.doc.head.get('link').fire('load');
bi.panel.ready();
check('이어 연 창은 읽던 페이지의 초점을 뺏지 않는다', !bi.input.focusCount && !bi.menu.focusCount && b.dialog.blurCount === 1);
check('휴대폰에서는 새 페이지를 가리지 않게 닫힌 채로', !ready({ session: a.session, touch: true }).dialog.open);
bi.panel.close();
check('닫는 순간 바로 적어, 곧장 옮겨도 다시 열리지 않는다', !b.session.size);
settle();
check('닫으면 다음 페이지에서도 닫힌 채로', !b.session.size && !ready({ session: b.session }).dialog.open);
b.session.set('kau:notices:dock', '1');
b.events.fire('pageshow', { persisted: false });
check('새로 연 페이지는 다시 맞추지 않는다', !b.dialog.open);
b.events.fire('pageshow', { persisted: true });
check('되살아난 페이지는 그사이 연 창을 따라 연다', b.dialog.open);
b.session.clear();
b.events.fire('pageshow', { persisted: true });
settle();
check('되살아난 페이지는 그사이 닫은 창을 따라 닫는다', !b.dialog.open);
const night = ready({ local: new Map([['kau:notices:theme', '"dark"']]) });
night.button.fire('click');
check('어두운 화면을 고른 사람에게는 창 바탕도 어둡게', night.dialog.classList.has('dark') && !a.dialog.classList.has('dark'));

// ───────── 보고 있는 공지 ─────────
const noticeAt = at => {
  const q = ready({ at });
  q.button.fire('click');
  const f = q.dialog.get('iframe');
  return embedPage(q.ctx, f).panel.notice;
};
check(
  '학교 공지 글이면 그 번호를 알려 준다',
  noticeAt('/kaulife/acdnoti.php?code=s1201&page=&mode=read&seq=123') === 'n123' && noticeAt('/widget/?code=s1301&mode=read&seq=45') === 'n45',
);
for (const at of [
  '/kaulife/notice.php?code=s1101',
  '/kaulife/notice.php?mode=read&seq=1%22onload',
  '/kaulife/faq.php?mode=read&seq=12',
  '/?code=s2101&mode=read&seq=12',
  '/?mode=read&seq=12',
])
  check('공지 글이 아니면 빈칸: ' + at, noticeAt(at) === '');
console.log(`SUMMARY widget_test pass=${pass} fail=0`);

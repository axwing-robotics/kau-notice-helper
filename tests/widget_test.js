// node tests/widget_test.js : 외부 주소나 브라우저 없이 실제 로더와 임베드 스크립트를 함께 시험한다.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const loader = read('widget/loader.js'),
  embed = read('chat/embed.js'),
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
  showModal() {
    this.open = true;
  }
  close() {
    this.open = false;
    this.fire('close');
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
function page({ src = origin + '/services/kau/widget/loader.js?v=2', nested = false, old = false, touch = false } = {}) {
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
    location: { origin },
    createElement(tag) {
      return Object.assign(new El(tag), { ownerDocument: doc });
    },
    getElementById: id => body.nodes.find(el => el.id === id),
  });
  let timeout;
  const ctx = vm.createContext({
    document: doc,
    location: doc.location,
    URL,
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
  return { host, root, doc, ctx, viewport, full, run, sheet: host?.shadowRoot?.get('link'), expire: () => timeout?.() };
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
check('로더는 개인 질문을 받거나 전송하지 않음', !/innerHTML|srcdoc|postMessage|localStorage|\bfetch\s*\(|document\.cookie/.test(loader + embed));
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
check('팝업 단추가 배포에 들어 있는 아이콘을 쓴다', button.get('img')?.src === origin + '/services/kau/assets/app_icon.svg' && read('assets/app_icon.svg').includes('<svg'));
check('열기 전 프레임 없음', !dialog.get('iframe') && button.attrs.get('aria-expanded') === 'false');
check(
  '화면 읽기 도구에 연결되는 이름과 역할',
  button.attrs.get('aria-controls') === dialog.id && button.attrs.get('aria-haspopup') === 'dialog' && dialog.attrs.has('aria-label'),
);
p.root.style.setProperty('overflow-x', 'clip', 'important');
button.fire('click');
const frame = dialog.get('iframe'),
  progress = dialog.get('div');
check(
  '사용자가 연 뒤 전용 모드만 요청',
  frame.src === origin + '/services/kau/chat/?embed=1' && frame.referrerPolicy === 'no-referrer' && frame.title,
);
check(
  '모달을 열고 배경 스크롤 잠금',
  dialog.open && p.root.style.getPropertyValue('overflow-y') === 'hidden' && button.attrs.get('aria-expanded') === 'true',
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
check('CSS 전에는 닫기와 링크 유지', frame.hidden && !progress.hidden);
inner.doc.head.get('link').fire('load');
check('대화창에 초점을 줌', !frame.hidden && progress.hidden && inner.input.focusCount === 1);
inner.panel.size(true);
check('확대', dialog.classList.has('wide'));
inner.panel.size(false);
check('원래 크기', !dialog.classList.has('wide'));
inner.doc.fire('keydown', { key: 'Escape', isComposing: true });
check('한글 조합 중에는 접지 않음', dialog.open);
inner.doc.fire('keydown', { key: 'Escape' });
check('Escape로 닫으면 열기 버튼으로 복귀', !dialog.open && button.focusCount === 1 && button.attrs.get('aria-expanded') === 'false');
check(
  '원래 가로·세로 스크롤 설정 복구',
  p.root.style.getPropertyValue('overflow-x') === 'clip' &&
    p.root.style.getPropertyPriority('overflow-x') === 'important' &&
    p.root.style.getPropertyValue('overflow-y') === '',
);
button.fire('click');
check('다시 열 때 기존 대화창을 유지', dialog.nodes.filter(el => el.tagName === 'iframe').length === 1 && dialog.get('iframe') === frame);
inner.panel.close();
check('도우미 내부 닫기 단추', !dialog.open && button.focusCount === 2);
button.fire('click');
dialog.fire('click');
check('바깥 여백으로 닫기', !dialog.open);
const mobile = page({ touch: true });
mobile.sheet.fire('load');
const mRoot = mobile.host.shadowRoot;
mRoot.get('button').fire('click');
const m = embedPage(mobile.ctx, mRoot.get('dialog').get('iframe'));
m.doc.head.get('link').fire('load');
m.panel.ready();
check('터치에서는 키보드를 띄우지 않음', m.menu.focusCount === 1 && !m.input.focusCount && m.doc.documentElement.hasAttribute('data-popup-full'));
mobile.full.matches = false;
mobile.full.fire('change');
check('화면 회전 시 큰 창 조작 복원', !m.doc.documentElement.hasAttribute('data-popup-full'));
console.log(`SUMMARY widget_test pass=${pass} fail=0`);

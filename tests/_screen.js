// 대화 화면(chat/)을 브라우저 없이 돌리는 틀. 화면 스크립트와 작업자(worker.js)를 파일 그대로 읽어 따로따로 된 방에서 돌리고,
// 자료는 폴더에서 읽는다. 배치와 글꼴은 볼 수 없고, 화면에 넣는 HTML 글과 동작만 본다. 외부 패키지 없음.
//   const s = await openScreen({ search: '?asof=2026-12-24&hm=20:00' });
//   s.run("actionFor('detail:0')"); s.html();
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const P = path.join(__dirname, '..');
const SCREEN = ['ui.js', 'embed.js', 'store.js', 'notice-text.js', 'offices.js', 'answer.js', '../js/pii_mask.js', 'handoff.js', 'views.js', 'app.js'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const copy = x => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
const basics = () => ({ console: { log() {}, warn() {}, error() {}, info() {} }, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, setImmediate, queueMicrotask, URL, URLSearchParams, TextEncoder, TextDecoder, performance, Blob, AbortController });

function element(name) {
  return {
    name, innerHTML: '', outerHTML: '', textContent: '', className: '', value: '', href: '', download: '', scrollTop: 0, inert: false, hidden: false,
    offsetWidth: 390, offsetHeight: 844, clientWidth: 390, clientHeight: 844, scrollWidth: 390, scrollHeight: 844,
    style: { setProperty() {}, removeProperty() {} }, dataset: {}, children: [],
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    setAttribute() {}, removeAttribute() {}, getAttribute: () => null, addEventListener() {}, matches: () => false, contains: () => false, closest: () => null,
    querySelector: () => null, querySelectorAll: () => [], append() {}, remove() {}, focus() {}, blur() {}, scrollTo() {}, scrollIntoView() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 390, bottom: 844, width: 390, height: 844 }),
    click() {},
  };
}

/** grab(주소) → { ok, status, body } 로 자료 읽기를 바꿔 끼울 수 있다. server(보낸 본문) → 답 객체를 주면 질문 API 노릇을 한다(없으면 404라 화면이 제 자료로 답한다)
 *  kept에 앞 화면의 store를 주면 같은 브라우저에서 새로 연 것처럼, session에 앞 화면의 session을 주면 같은 탭에서 다른 페이지로 옮긴 것처럼 남긴 것을 이어받는다 */
async function openScreen({ data = process.env.KAU_DATA_SLIM || path.join(P, 'data'), search = '', grab, server, wait = true, kept, session = new Map() } = {}) {
  const fetched = [], files = [], els = new Map(), store = kept || new Map(), sent = [];
  const get = async (url, opt) => {
    fetched.push(String(url));
    const u = String(url).split('?')[0];
    if (/\/api\/chat$/.test(u)) {
      sent.push({ url: String(url), method: (opt && opt.method) || 'GET', body: (opt && opt.body) || '' });
      const out = server ? await server(JSON.parse((opt && opt.body) || '{}')) : null;
      if (!out) return { ok: false, status: 404, json: async () => { throw new Error('404'); } };
      return { ok: true, status: 200, json: async () => copy(out) };
    }
    if (grab) { const g = await grab(u); if (g) return { ok: g.ok, status: g.status, json: async () => JSON.parse(g.body), text: async () => g.body }; }
    if (/refresh-status$/.test(u)) return { ok: true, status: 200, json: async () => ({ last_ok: '2026-12-24T19:24:13+09:00', last_publish: '2026-12-24T13:55:00+09:00' }) };
    const f = path.join(data, u.replace(/^(?:https?:\/\/[^/]+)?(?:\.\.)?\/data\//, ''));
    if (!f.startsWith(data) || !fs.existsSync(f)) return { ok: false, status: 404, json: async () => { throw new Error('404'); } };
    const body = fs.readFileSync(f, 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body };
  };
  class RoomWorker {
    constructor(url) {
      const me = this;
      const room = Object.assign(basics(), { location: { search: '?' + (String(url).split('?')[1] || '') }, fetch: get, postMessage: m => setImmediate(() => me.onmessage && me.onmessage({ data: copy(m) })) });
      room.self = room; room.globalThis = room;
      room.importScripts = (...list) => { for (const f of list) vm.runInContext(fs.readFileSync(path.join(P, 'chat', f.split('?')[0]), 'utf8'), room, { filename: f }); };
      vm.createContext(room);
      vm.runInContext(fs.readFileSync(path.join(P, 'chat', String(url).split('?')[0]), 'utf8'), room, { filename: 'worker.js' });
      this.room = room;
    }
    postMessage(m) { setImmediate(() => this.room.onmessage({ data: copy(m) })); }
    terminate() {}
  }
  const $ = sel => { if (!els.has(sel)) els.set(sel, element(sel)); return els.get(sel); };
  const drawer = m => ({ getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) });
  const root = element('html'); root.dataset = { v: '1', theme: 'light' };
  const trail = { state: null, replaceState(s) { trail.state = s; }, pushState(s) { trail.state = s; }, go() {}, back() {} };
  const ctx = Object.assign(basics(), {
    document: { querySelector: $, querySelectorAll: () => [], documentElement: root, body: element('body'), activeElement: null, hidden: false, addEventListener() {}, fonts: { ready: Promise.resolve() },
      createElement: tag => { const e = element(tag); if (tag === 'a') e.click = () => files.push({ name: e.download, href: e.href }); return e; } },
    location: { origin: 'http://127.0.0.1', hostname: '127.0.0.1', search, href: 'http://127.0.0.1/chat/' + search, hash: '' }, history: trail,
    localStorage: drawer(store), sessionStorage: drawer(session),
    matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {}, innerWidth: 390, innerHeight: 844, scrollTo() {}, requestAnimationFrame: f => setTimeout(f, 0), getComputedStyle: () => ({}),
    fetch: get, Worker: RoomWorker, ResizeObserver: class { observe() {} disconnect() {} },
  });
  const blobs = [];
  ctx.URL = Object.assign(function (...a) { return new URL(...a); }, { createObjectURL: b => { blobs.push(b); return 'blob:' + blobs.length; }, revokeObjectURL() {} });
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of SCREEN) vm.runInContext(fs.readFileSync(path.join(P, 'chat', f), 'utf8'), ctx, { filename: f });
  const run = code => vm.runInContext(code, ctx);
  const until = async (code, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (run(code)) return true; await sleep(15); } return false; };
  const s = {
    run, until, els, store, session, fetched, files, blobs, sent,
    /** 지금 도우미 창에 그려지는 HTML */
    html: () => run('contentView()'),
    all: () => run('head() + contentView() + entry() + bottomNav()'),
    text: h => String(h === undefined ? s.html() : h).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(),
    async open(action) { run(`actionFor(${JSON.stringify(action)})`); await until('!missing(needs()).length', 8000); return s.html(); },
    async ask(q) { run("actionFor('home')"); run(`ask(${JSON.stringify(q)})`); await until('!pending', 20000); return s.html(); },
  };
  if (wait) await until('loaded || loadError');
  return s;
}
module.exports = { openScreen, sleep, P, SCREEN };

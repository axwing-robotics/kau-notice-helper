// 아주 작은 가짜 DOM. 브라우저 없이 js/app.js와 admin.html의 스크립트를 "그대로" 돌려
// 화면이 만드는 요소·속성·글자를 검사하려고 만들었다(jsdom 같은 외부 패키지 없음).
// 지원하는 것: app.js·admin.html이 쓰는 만큼(createElement, append, setAttribute, addEventListener, querySelector(#id .class tag)).
// 한계: 레이아웃·CSS·실제 이벤트 흐름은 흉내 내지 않는다. 화면 모양은 브라우저로 따로 점검한다(REPORT_E.md의 화면 점검).
const vm = require('vm');
const fs = require('fs');
const path = require('path');

class FText { constructor(t) { this.nodeType = 3; this.data = String(t); this.parentNode = null; } get textContent() { return this.data; } }
class FEl {
  constructor(tag) {
    this.nodeType = 1; this.tagName = String(tag).toUpperCase(); this.attrs = new Map(); this.children = []; this.parentNode = null;
    this.listeners = {}; this.style = { setProperty() {} }; this.hidden = false; this.disabled = false; this.value = ''; this.scrollHeight = 0; this.clicked = 0;
  }
  get className() { return this.attrs.get('class') || ''; }
  set className(v) { this.attrs.set('class', String(v)); }
  setAttribute(k, v) { this.attrs.set(String(k), String(v)); }
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  get textContent() { return this.children.map(c => c.textContent).join(''); }
  set textContent(v) { for (const c of this.children) c.parentNode = null; this.children = []; if (v !== '' && v != null) this.append(String(v)); }
  append(...kids) { for (const k of kids) { const n = typeof k === 'string' ? new FText(k) : k; if (n.parentNode) n.parentNode.removeChild(n); n.parentNode = this; this.children.push(n); } }
  removeChild(n) { const i = this.children.indexOf(n); if (i >= 0) { this.children.splice(i, 1); n.parentNode = null; } }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  before(...kids) { const p = this.parentNode; const i = p.children.indexOf(this); for (const k of kids) { const n = typeof k === 'string' ? new FText(k) : k; if (n.parentNode) n.parentNode.removeChild(n); n.parentNode = p; p.children.splice(i, 0, n); } }
  replaceWith(n) { const p = this.parentNode; const i = p.children.indexOf(this); if (n.parentNode) n.parentNode.removeChild(n); n.parentNode = p; p.children.splice(i, 1, n); this.parentNode = null; }
  addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  dispatch(t, ev) { ev = Object.assign({ preventDefault() {}, currentTarget: this, target: this, key: '', shiftKey: false, isComposing: false }, ev || {}); for (const fn of this.listeners[t] || []) fn(ev); }
  click() { this.clicked++; this.dispatch('click'); }
  focus() {} scrollIntoView() {} showModal() { this.opened = true; } requestSubmit() { this.dispatch('submit'); }
  *walk() { yield this; for (const c of this.children) if (c.nodeType === 1) yield* c.walk(); }
  matches(sel) {
    if (sel[0] === '#') return this.getAttribute('id') === sel.slice(1);
    if (sel[0] === '.') return this.className.split(/\s+/).includes(sel.slice(1));
    const m = sel.match(/^([a-z0-9]+)\[([a-z\-]+)(?:=([^\]]*))?\]$/i);
    if (m) return this.tagName === m[1].toUpperCase() && this.attrs.has(m[2]) && (m[3] == null || this.attrs.get(m[2]) === m[3].replace(/^["']|["']$/g, ''));
    return this.tagName === sel.toUpperCase();
  }
  querySelectorAll(sel) { const out = []; for (const e of this.walk()) if (e !== this && e.matches(sel)) out.push(e); return out; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  get text() { return this.textContent; }
}

// app.js가 id로 찾는 요소들(classic.html과 같은 id)
const IDS = ['fresh', 'starters', 'q', 'ask', 'btnStatus', 'btnSize', 'send', 'intro', 'thread', 'dlg', 'dlgBody'];

function makeEnv(opt) {
  opt = opt || {};
  const body = new FEl('body'), root = new FEl('html');
  const byId = {};
  for (const id of IDS) { const e = new FEl(id === 'q' ? 'textarea' : id === 'ask' ? 'form' : id === 'thread' ? 'ol' : id === 'starters' ? 'ul' : 'div'); e.setAttribute('id', id); byId[id] = e; body.append(e); }
  const store = Object.assign({}, opt.storage || {});
  const blobs = [], fetched = [];
  const doc = {
    body, documentElement: root,
    querySelector(s) { return s[0] === '#' ? (byId[s.slice(1)] || null) : body.querySelector(s); },
    querySelectorAll(s) { return body.querySelectorAll(s); },
    createElement: t => new FEl(t), createTextNode: t => new FText(t),
  };
  const ctx = {
    document: doc, location: { search: opt.search || '' }, console: { log() {}, error() {}, warn() {} },
    setTimeout, clearTimeout, Promise, JSON, Date, Math, Set, Map, URLSearchParams, Blob, Number, String, Array, Object, RegExp, Error, parseInt, parseFloat, isNaN,
    matchMedia: () => ({ matches: false }),
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    URL: { createObjectURL: b => { blobs.push(b); return 'blob:fake/' + blobs.length; } },
    confirm: () => false,
    fetch: async url => {
      fetched.push(String(url));
      const f = String(url).replace(/^data\//, '');
      if (!(f in (opt.data || {}))) return { ok: false, status: 404, json: async () => { throw new Error('404'); } };
      return { ok: true, status: 200, json: async () => opt.data[f] };
    },
  };
  ctx.window = ctx; ctx.self = ctx;
  return { ctx, doc, byId, store, blobs, fetched };
}

function runScript(src, env, filename) {
  vm.createContext(env.ctx);
  new vm.Script(src, { filename }).runInContext(env.ctx);
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, ms, step) {
  const t0 = Date.now();
  while (Date.now() - t0 < (ms || 5000)) { if (fn()) return true; await sleep(step || 10); }
  return !!fn();
}

module.exports = { FEl, FText, makeEnv, runScript, sleep, until, vm, fs, path };

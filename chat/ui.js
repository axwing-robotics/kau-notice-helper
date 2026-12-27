/* 화면을 그리는 작은 도구: 글자 안전 처리, 아이콘, 단추, 날짜 표기 */
'use strict';
const $ = x => document.querySelector(x);
const $$ = x => Array.from(document.querySelectorAll(x));
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pad = n => String(n).padStart(2, '0');
/* index.html의 data-v. 화면 파일을 고치면 이 번호를 올려 옛 파일이 남아 쓰이지 않게 한다 */
const APP_VERSION = '?v=' + (document.documentElement.dataset.v || '0');

const paths = {
  home: 'M3 10 12 3l9 7v11h-6v-7H9v7H3Z',
  panel: 'M3 5h18v14H3z M3 11h18m-11 3h4',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  calendar: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18M7 15h2m3 0h2',
  tasks: 'M3 6l2 2 4-5m3 3h9M3 13l2 2 4-5m3 3h9M3 20l2 2 4-5m3 3h9',
  columns: 'M3 4h7v16H3zm11 0h7v16h-7z',
  bookmark: 'M6 3h12a1 1 0 0 1 1 1v17l-7-5-7 5V4a1 1 0 0 1 1-1Z',
  chat: 'M21 12c0 4.7-4 8-9 8-1.4 0-2.7-.3-4-.8L3 21l1.4-5A8 8 0 0 1 3 12c0-4.5 4-8.5 9-8.5s9 4 9 8.5ZM8 12h.2m3.7 0h.2m3.7 0h.2',
  close: 'm6 6 12 12M18 6 6 18',
  left: 'm15 5-7 7 7 7',
  right: 'm9 5 7 7-7 7',
  up: 'M12 20V4M5 11l7-7 7 7',
  down: 'm5 9 7 7 7-7',
  open: 'M6 18 18 6M7 6h11v11',
  monitor: 'M3 4h18v13H3zM8 21h8m-4-4v4',
  phone: 'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2ZM11 18h2',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Zm-2 5.5 5 5',
  menu: 'M3 6h18M3 12h18M3 18h18',
  doc: 'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6m-6 4h4',
  plus: 'M5 12h14m-7-7v14',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l4 2',
  expand: 'M4 10V4h6m10 10v6h-6M4 4l6 6m4 4 6 6',
  refresh: 'M4 10a8 8 0 1 1 1 7M4 4v6h6',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 11v5m0-9v.4',
  clip: 'm10 13 6-6a2 2 0 0 1 3 3l-8 8a4 4 0 0 1-6-6l9-9m-10 8a6 6 0 0 0 9 9l8-8',
  moon: 'M21 13a9 9 0 0 1-10-10 9 9 0 1 0 10 10Z',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2M2 12h2M12 20v2M20 12h2M5 5l1.5 1.5M17.5 6.5 19 5M5 19l1.5-1.5M17.5 17.5 19 19',
};
const ic = (n, size = 18) =>
  `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="${paths[n]}"/></svg>`;

const art = { logo: 'assets/logo_kau.png', face: '../assets/app_icon.svg', hello: 'assets/notice_plane.svg', icon: '../assets/app_icon.svg' };

/* 누르는 것은 모두 data-act 하나로 처리한다(app.js의 actionFor) */
const btn = (action, content, cls = '', aria = '', attr = '') =>
  `<button type="button" class="${cls}" data-act="${esc(action)}" ${aria ? `aria-label="${esc(aria)}" title="${esc(aria)}"` : ''} ${attr}>${content}</button>`;
const nav = (action, content, on) => btn(action, content, on ? 'on' : '', '', `aria-pressed="${Boolean(on)}"`);
/* 밖으로 나가는 링크는 학교 주소만 만든다. 공지 자료에 다른 주소가 섞여 들어와도 단추가 생기지 않는다 */
const SCHOOL_URL = /^https:\/\/(?:[\w-]+\.)*kau\.ac\.kr\//i;
const schoolLink = url => /^https?:\/\/(?:[\w-]+\.)*kau\.ac\.kr\//i.test(url || '');
const aLink = (url, label, cls = '') =>
  schoolLink(url) ? `<a rel="noopener noreferrer" href="${esc(url)}" class="${cls}" target="_blank">${label}</a>` : '';
const row = (action, text, icon = 'doc', hint = '') =>
  btn(action, `${ic(icon, 19)}<span>${text}</span>${hint ? `<small>${hint}</small>` : ''}${ic('right', 16)}`, 'row');
const outline = (action, text, icon = '') => btn(action, (icon ? ic(icon, 17) : '') + text, 'outline');
const primary = (action, text, icon = '') => btn(action, text + (icon ? ic(icon, 18) : ''), 'primary');
const textLink = (action, text) => btn(action, text + ic('right', 15), 'link');
const srcBtn = (j, text) => btn('src:' + j, ic('book', 16) + text + ic('right', 15), 'srcbtn');
const choices = list => `<div class="choices">${list.map(([a, t]) => btn(a, t + ic('right', 16))).join('')}</div>`;
const cue = v => `<div class="cue">${v}</div>`;
const title = v => `<h2>${v}</h2>`;
const sub = v => `<p class="muted">${v}</p>`;
const bubble = text => `<div class="bubble">${esc(text)}</div>`;
const facts = list => `<dl class="facts">${list.map(([t, x]) => `<div><dt>${t}</dt><dd>${x}</dd></div>`).join('')}</dl>`;
const emptyBox = (head, text = '', action = '') => `<div class="emptybox"><b>${head}</b>${text ? sub(text) : ''}${action}</div>`;
const selectBox = (id, cap, opts, value) =>
  `<label>${cap}<select data-field="${id}" aria-label="${cap}">${opts.map(([v, t]) => `<option value="${esc(v)}"${String(value) === String(v) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;

let toastTime;
function toast(text) {
  clearTimeout(toastTime);
  $('#toast').textContent = text;
  $('#toast').classList.add('show');
  toastTime = setTimeout(() => $('#toast').classList.remove('show'), 2600);
}

/* ───────── 날짜 ─────────
 * 모든 날짜는 한국 시각이다. 주소에 ?asof=2026-12-17&hm=15:59 를 붙이면 그 시각에 멈춘 화면이 된다(시험과 시연용) */
const fixedClock = (() => {
  const p = new URLSearchParams(location.search),
    date = p.get('asof') || '',
    hm = p.get('hm') || '';
  if (!/^20\d\d-[01]\d-[0-3]\d$/.test(date)) return null;
  return { date, hm: /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(hm) ? hm : '12:00' };
})();
const clock = () => {
  if (fixedClock) return fixedClock;
  const k = new Date(Date.now() + 9 * 3600000).toISOString();
  return { date: k.slice(0, 10), hm: k.slice(11, 16) };
};
let today = clock().date;
const md = s => (s ? `${+s.slice(5, 7)}월 ${+s.slice(8, 10)}일` : '');
const wk = s => '일월화수목금토'[new Date(s + 'T12:00:00Z').getUTCDay()];
const dots = s => String(s || '').replaceAll('-', '.');
/* 올해가 아닌 날짜에만 해를 붙인다 */
const longMD = s => (s ? (s.slice(0, 4) !== today.slice(0, 4) ? s.slice(0, 4) + '년 ' : '') + md(s) : '');
/* 서버가 남긴 시각(2026-12-24T19:24:13+09:00)을 '12월 24일 19:24'로 */
const stampText = iso => {
  const t = new Date(iso || '');
  if (isNaN(t)) return '';
  const k = new Date(t.getTime() + 9 * 3600000).toISOString();
  return md(k) + ' ' + k.slice(11, 16);
};

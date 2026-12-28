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
  filter: 'M4 7h16M7 12h10M10 17h4',
  check: 'm6 12.5 4.2 4L18 8',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2M2 12h2M12 20v2M20 12h2M5 5l1.5 1.5M17.5 6.5 19 5M5 19l1.5-1.5M17.5 17.5 19 19',
};
const ic = (n, size = 18, w = 1.8) =>
  `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="${w}"><path d="${paths[n]}"/></svg>`;
/* 채운 아이콘은 아래 탭과 저장 표시에, 두 톤 아이콘은 공지 종류와 메뉴 줄에 쓴다 */
const solids = {
  home: '<path d="M4 10.4 11 4.6a1.6 1.6 0 0 1 2 0l7 5.8V19a1.7 1.7 0 0 1-1.7 1.7H14.6v-4.9H9.4v4.9H5.7A1.7 1.7 0 0 1 4 19z"/>',
  search: '<path fill-rule="evenodd" d="M10.8 3.6a7.2 7.2 0 1 0 4.3 13l3.6 3.6a1.2 1.2 0 0 0 1.7-1.7l-3.6-3.6a7.2 7.2 0 0 0-6-11.3zm0 2.4a4.8 4.8 0 1 1 0 9.6 4.8 4.8 0 0 1 0-9.6z"/>',
  calendar: '<path fill-rule="evenodd" d="M8 3a1.1 1.1 0 0 0-1.1 1.1V5H6a2.5 2.5 0 0 0-2.5 2.5v11A2.5 2.5 0 0 0 6 21h12a2.5 2.5 0 0 0 2.5-2.5v-11A2.5 2.5 0 0 0 18 5h-.9v-.9a1.1 1.1 0 0 0-2.2 0V5H9.1v-.9A1.1 1.1 0 0 0 8 3zM6.2 9.6h11.6v2H6.2z"/>',
  bookmark: '<path d="M7 3.6h10A1.6 1.6 0 0 1 18.6 5.2V20.4L12 16.4l-6.6 4V5.2A1.6 1.6 0 0 1 7 3.6z"/>',
};
const solid = (n, size = 24) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor">${solids[n]}</svg>`;
const pics = {
  talk: '<path d="M9 7h22a5 5 0 0 1 5 5v11a5 5 0 0 1-5 5H20l-7 5.6c-.8.6-1.8.1-1.8-.9V28H9a5 5 0 0 1-5-5V12a5 5 0 0 1 5-5z" fill="#4c86f1"/><path d="M12 14.5h16M12 20.5h10" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>',
  coin: '<circle cx="20" cy="20" r="15.5" fill="#ffc23a"/><circle cx="20" cy="20" r="11.5" fill="#ffd879"/><path d="m13.8 15.5 2.9 9 3.3-9 3.3 9 2.9-9M12.8 19.3h14.4" stroke="#9a6300" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  book: '<path d="M20 11.5C16.6 8.8 11.8 8 6.5 8.4A1.5 1.5 0 0 0 5 9.9v18.6a1.4 1.4 0 0 0 1.5 1.4c5-.3 9.9.4 13.5 3.1z" fill="#4c86f1"/><path d="M20 11.5c3.4-2.7 8.2-3.5 13.5-3.1A1.5 1.5 0 0 1 35 9.9v18.6a1.4 1.4 0 0 1-1.5 1.4c-5-.3-9.9.4-13.5 3.1z" fill="#a9c6fb"/>',
  shop: '<path d="M8 18h24v13a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3z" fill="#cfe0fd"/><path d="M17 25a1.5 1.5 0 0 1 1.5-1.5h5A1.5 1.5 0 0 1 25 25v9h-8z" fill="#22489b"/><path d="M10 6.5h20a2 2 0 0 1 1.8 1.2l3.2 7.8a4.4 4.4 0 0 1-7.5 3.5 5 5 0 0 1-7.5 0 5 5 0 0 1-7.5 0A4.4 4.4 0 0 1 5 15.5l3.2-7.8A2 2 0 0 1 10 6.5z" fill="#4c86f1"/>',
  cap: '<path d="M10 19v8.5c0 2.5 4.5 4.5 10 4.5s10-2 10-4.5V19z" fill="#4c86f1"/><path d="M19.2 8.4 3.9 15.7a.9.9 0 0 0 0 1.6l15.3 7.3c.5.2 1.1.2 1.6 0l15.3-7.3a.9.9 0 0 0 0-1.6L20.8 8.4a1.9 1.9 0 0 0-1.6 0z" fill="#22489b"/><path d="M33.4 18.5v7.5" stroke="#ffc23a" stroke-width="2.4" stroke-linecap="round"/><circle cx="33.4" cy="28" r="2.3" fill="#ffc23a"/>',
  flag: '<path d="M10 6.5v28" stroke="#22489b" stroke-width="3" stroke-linecap="round"/><path d="M11.5 8.5c6.5-3 12 3 20.5 0v14.5c-8.5 3-14-3-20.5 0z" fill="#4c86f1"/>',
  mega: '<path d="M12 24h6l1.7 7.4a1.7 1.7 0 0 1-1.6 2.1h-1.8a1.7 1.7 0 0 1-1.6-1.3z" fill="#22489b"/><path d="M17 12.5h-5.5a6 6 0 0 0 0 12H17z" fill="#a9c6fb"/><path d="M29.5 8.3v20.4a1 1 0 0 1-1.4.9L17 24.5v-12l11.1-5.1a1 1 0 0 1 1.4.9z" fill="#4c86f1"/><path d="M33.3 15a5 5 0 0 1 0 7" stroke="#ffc23a" stroke-width="2.8" stroke-linecap="round"/>',
  cup: '<path d="M12 12H7.5c0 6 2.5 8.5 6.5 9M28 12h4.5c0 6-2.5 8.5-6.5 9" stroke="#e5a100" stroke-width="2.6" stroke-linecap="round"/><path d="M11.5 7h17v9.5a8.5 8.5 0 0 1-17 0z" fill="#ffc23a"/><path d="M18 24h4v5h-4z" fill="#e5a100"/><path d="M13 29.5h14a1.5 1.5 0 0 1 1.5 1.5v2.5h-17V31a1.5 1.5 0 0 1 1.5-1.5z" fill="#22489b"/>',
  person: '<circle cx="20" cy="13.3" r="6.8" fill="#4c86f1"/><path d="M7.5 32.3C7.5 26 13.1 22 20 22s12.5 4 12.5 10.3c0 1-.7 1.7-1.7 1.7H9.2c-1 0-1.7-.7-1.7-1.7z" fill="#a9c6fb"/>',
  page: '<path d="M10.5 5h12.3L32 14.2V32a3 3 0 0 1-3 3H10.5a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3z" fill="#cfe0fd"/><path d="M22.8 5 32 14.2h-6.7a2.5 2.5 0 0 1-2.5-2.5z" fill="#7fabf7"/><path d="M13.5 20.5h12.5M13.5 26.5h8" stroke="#4c86f1" stroke-width="2.8" stroke-linecap="round"/>',
  door: '<path d="M16 6h13a3 3 0 0 1 3 3v22a3 3 0 0 1-3 3H16z" fill="#cfe0fd"/><path d="M5.5 20h16M16 13.5l6.5 6.5-6.5 6.5" stroke="#4c86f1" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>',
  clock: '<circle cx="20" cy="20" r="15" fill="#cfe0fd"/><path d="M20 12v8.5l5.5 3.2" stroke="#2a5fc4" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>',
  card: '<rect x="4.5" y="9" width="31" height="22" rx="4" fill="#4c86f1"/><path d="M4.5 15h31v4.5h-31z" fill="#22489b"/><path d="M10 25.5h7" stroke="#cfe0fd" stroke-width="2.6" stroke-linecap="round"/>',
  compare: '<rect x="4.5" y="7" width="14" height="26" rx="4" fill="#4c86f1"/><rect x="21.5" y="7" width="14" height="26" rx="4" fill="#a9c6fb"/><path d="M8.5 14h6M8.5 20h6M8.5 26h3.5" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path d="M25.5 14h6M25.5 20h6M25.5 26h3.5" stroke="#22489b" stroke-width="2.4" stroke-linecap="round"/>',
  task: '<rect x="7" y="7.5" width="26" height="28" rx="5" fill="#cfe0fd"/><path d="M15 4.5h10a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H15a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2z" fill="#22489b"/><path d="m14 22.5 4.3 4.2 8-8.7" stroke="#2f6fe4" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>',
};
const pic = (n, size = 40) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 40 40" fill="none">${pics[n]}</svg>`;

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
const outline = (action, text, icon = '') => btn(action, (icon ? ic(icon, 17) : '') + text, 'outline');
const primary = (action, text, icon = '') => btn(action, text + (icon ? ic(icon, 18) : ''), 'primary');
const textLink = (action, text) => btn(action, text + ic('right', 15), 'link');
/** 이어서 물을 만한 말. [누를 때 할 일, 글] */
const asks = list => (list.length ? `<div class="next">${list.map(([a, t]) => btn(a, esc(t), 'ask')).join('')}</div>` : '');
const title = v => `<h2>${v}</h2>`;
const sub = v => `<p class="muted">${v}</p>`;
const bubble = text => `<div class="bubble">${esc(text)}</div>`;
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

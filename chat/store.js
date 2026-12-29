/* 공지 자료: 작업자에게 받아 두고, 찾고, 차례를 매기고, 새 자료가 나오면 바꿔 끼운다 */
'use strict';
const SERVER = 'https://kau.13-209-92-75.sslip.io';
// 공지 자료는 30분마다 새로 만드는 서버 것을 먼저 읽고, 못 읽으면 이 주소에 함께 올라온 사본을 읽는다
const atHome = location.origin === SERVER || /^(?:localhost|127\.0\.0\.1)$/.test(location.hostname);
const DATA_BASES = atHome ? ['../data/'] : [SERVER + '/data/', '../data/'];
const STATUS_URL = atHome ? '../refresh-status' : SERVER + '/refresh-status';
// 질문은 공지 본문 전체를 가진 팀 서버에 먼저 묻는다. 서버가 답하지 못하면 이 기기에서 발췌로 답한다
const ASK_URL = atHome ? '../api/chat' : SERVER + '/api/chat';

const docs = []; // 화면이 아는 공지. 자리 번호로 가리킨다
const byDoc = new Map(); // 공지 번호(n11645) → 자리
const archive = []; // 지금 자료에 있는 공지의 자리(게시일 최신순)
const directory = []; // 학교 홈페이지의 학과와 식단표 주소
const docAt = k => docs[+k];
let loaded = false,
  loadError = false,
  volatile = false,
  dataStamp = { built: '', crawl: '' },
  serverStatus = null;

/* ───────── 작업자와 주고받기 ───────── */
const calls = new Map();
let worker,
  callNo = 0;
// 첫 진입에서는 검색 모듈을 동시에 받는다. 미지원 기기와 모듈 로드 실패는 기존 방식으로 한 번만 재시도한다.
function startWorker(modern = typeof HTMLScriptElement !== 'undefined' && 'noModule' in HTMLScriptElement.prototype) {
  try {
    worker = modern ? new Worker('worker-modules.js' + APP_VERSION, { type: 'module' }) : new Worker('worker.js' + APP_VERSION);
  } catch (error) {
    if (modern) return startWorker(false);
    throw error;
  }
  worker.onmessage = ({ data: m }) => {
    const c = calls.get(m.id);
    if (!c) return;
    calls.delete(m.id);
    if (m.error) c.no(new Error(m.error));
    else c.ok(m.out);
  };
  worker.onerror = e => {
    if (modern && !loaded) {
      e.preventDefault?.();
      worker.terminate();
      try {
        startWorker(false);
        for (const c of calls.values()) worker.postMessage(c.request);
        return;
      } catch {
        worker = null;
      }
    } else if (!loaded) {
      worker.terminate();
      worker = null;
    }
    for (const c of calls.values()) c.no(new Error(e.message || '검색 준비 실패'));
    calls.clear();
  };
}
function call(type, data = {}) {
  return new Promise((ok, no) => {
    const id = ++callNo;
    const request = { id, type, ...clock(), ...data };
    calls.set(id, { ok, no, request });
    worker.postMessage(request);
  });
}

// 나머지 화면 코드와 검색 코드를 병렬로 받는다. 초기화 실패 처리는 boot에서 맡는다.
if (!kauPanel?.blocked) {
  try {
    startWorker();
  } catch {
    worker = null;
  }
}

/* ───────── 공지 받아 두기 ───────── */
function takeRecords(records) {
  archive.length = 0;
  for (const [id, rawTitle, board, date, dept, url, state, start, end, tm, beg, periods, label, pic, body, slip, post] of records) {
    let k = byDoc.get(id);
    if (k === undefined) {
      k = docs.length;
      docs.push({ id });
      byDoc.set(id, k);
    }
    const name = titleText(rawTitle);
    Object.assign(docs[k], {
      title: name,
      name,
      board,
      date,
      dept: dept || '',
      url,
      state,
      start: start || '',
      end: end || '',
      tm: tm || '',
      beg: beg || '',
    });
    Object.assign(docs[k], { periods, label, pic, body, slip, post, stage: '신청 마감', norm: alias(name), brief: '' });
    archive.push(k);
  }
  // 신청 중이거나 예정인 공지끼리 짧은 이름이 겹치면 원래 제목으로 돌린다
  const live = archive.map(docAt).filter(isLive),
    names = live.map(briefOf);
  live.forEach((d, n) => {
    if (names.indexOf(names[n]) !== names.lastIndexOf(names[n])) d.brief = d.title;
  });
}
/** 지금 신청할 수 있는 공지. 마감일 없이 상시로 받는 공지도 넣는다(답의 목록과 같은 잣대) */
const isOpen = d => d.state === 'open' || d.state === 'rolling';
const isLive = d => isOpen(d) || d.state === 'upcoming';
/** 여러 게시판에 함께 올라온 같은 글은 한 건으로 센다. 일반, 학사 공지를 먼저 남긴다 */
function onePost(ids) {
  const best = new Map(),
    seat = j => BOARDS.indexOf(docAt(j).board);
  for (const j of ids) {
    const key = docAt(j).post || j;
    if (!best.has(key) || seat(j) < seat(best.get(key))) best.set(key, j);
  }
  return ids.filter(j => best.get(docAt(j).post || j) === j);
}
/** 목록과 큰 제목에 쓰는 짧은 이름. 원래 제목은 근거 카드와 게시판에서 그대로 보인다 */
const briefOf = d => (d.brief ||= briefTitle(d.title, isLive(d)));
/** 처음 읽거나 새 자료로 바꾼다. 새로 생긴 공지의 자리를 돌려준다 */
async function openData() {
  const known = new Set(byDoc.keys());
  today = clock().date;
  const db = await call('open', { bases: DATA_BASES });
  takeRecords(db.records);
  directory.splice(0, directory.length, ...db.menus);
  for (const d of docs) delete d.quote; // 발췌는 새 자료에서 다시 받는다
  dataStamp = { built: db.built, crawl: db.crawl };
  loaded = true;
  loadError = false;
  return archive.filter(k => !known.has(docs[k].id));
}
/** 시간이 지나 마감되거나 열린 공지가 있을 수 있어 상태만 다시 매긴다 */
async function restate() {
  today = clock().date;
  takeRecords((await call('index')).records);
}
/** 첨부 이름이 모두 번호로 시작하면 그 차례로 놓는다. 학교 게시판은 올린 차례와 거꾸로 주기도 한다 */
const inTurn = list => {
  const no = a => +(String(a.n).match(/^\D{0,4}(\d{1,2})(?!\d)/)?.[1] ?? NaN);
  return list.every(a => no(a) >= 0) ? [...list].sort((a, b) => no(a) - no(b)) : list;
};
function fill(list) {
  for (const x of list) {
    const d = docAt(byDoc.get(x.id));
    if (d) Object.assign(d, { quote: x.quote, at: inTurn(x.at.filter(a => SCHOOL_URL.test(a.u))), failed: x.failed });
  }
}
const missing = keys => keys.filter(k => docAt(k) && docAt(k).quote === undefined);
async function needDocs(keys) {
  const ids = missing(keys).map(k => docAt(k).id);
  if (!ids.length) return;
  try {
    fill(await call('docs', { ids }));
  } catch {
    fill(ids.map(id => ({ id, quote: '', at: [], failed: true })));
  }
}

/* ───────── 이 브라우저에만 남기는 것: 저장한 공지, 서류 체크, 밝기, 최근 검색 ───────── */
const saved = new Set();
const checked = new Set();
const KEYS = { saved: 'kau:notices:saved', checks: 'kau:notices:checks', theme: 'kau:notices:theme', recent: 'kau:notices:recent' };
/** quiet이면 못 남겨도 알리지 않는다. 질문할 때마다 알림이 뜨지 않게 최근 검색이 쓴다 */
function keep(name, value, quiet = false) {
  try {
    localStorage.setItem(KEYS[name], JSON.stringify(value));
    volatile = false;
  } catch {
    volatile = true;
    if (!quiet) toast('이 창을 닫을 때까지만 저장해요.');
  }
}
function recall(name) {
  try {
    return JSON.parse(localStorage.getItem(KEYS[name]) || 'null');
  } catch {
    volatile = true;
    return null;
  }
}
const keepSaved = () => keep('saved', [...saved].map(k => docAt(k)?.id).filter(Boolean));
function recallSaved() {
  for (const id of recall('saved') || []) if (byDoc.has(id)) saved.add(byDoc.get(id));
  for (const c of recall('checks') || []) checked.add(String(c));
}

/* ───────── 찾기와 차례 ───────── */
const BOARDS = ['전체', '일반공지', '학사공지', '장학/대출공지', '행사공지'];
const boardName = b => (b === '장학/대출공지' ? '장학·대출' : b);
const STATES = { all: '전체', open: '신청 중', upcoming: '신청 예정', closed: '마감·종료', result: '결과 발표' };

/* ───────── 최근 검색: 직접 친 질문, 찾기 조건, 맞춤 상담 조건. 이 브라우저에만 남고 서버로는 보내지 않는다 ─────────
 * 질문 { t: 'ask', q, id? }       id는 읽던 공지에 이어 물었을 때 그 공지
 * 찾기 { t: 'find', w, b, s, o, f, y }  검색어, 게시판, 신청 상태, 차례, 시작 연도, 끝 연도
 * 상담 { t: 'counsel', a, c }     주제와 신분의 이름 */
const searches = [];
const SEARCH_MAX = 20;
const shortText = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const yearText = v => (/^\d{4}$/.test(v) ? v : '');
/** 남기거나 읽어 온 기록을 정해진 꼴로 맞춘다. 꼴이 다르거나 조건이 하나도 없으면 null */
function searchEntry(x) {
  if (!x || typeof x !== 'object') return null;
  if (x.t === 'ask') {
    const q = shortText(x.q, 350);
    if (!q) return null;
    return /^\w{1,24}$/.test(x.id) ? { t: 'ask', q, id: x.id } : { t: 'ask', q };
  }
  if (x.t === 'find') {
    const e = {
      t: 'find',
      w: shortText(x.w, 100),
      b: BOARDS.includes(x.b) ? x.b : '전체',
      s: Object.keys(STATES).includes(x.s) ? x.s : 'all',
      o: x.o === 'new' ? 'new' : 'active',
      f: yearText(x.f),
      y: yearText(x.y),
    };
    return e.w || e.b !== '전체' || e.s !== 'all' || e.f || e.y ? e : null;
  }
  if (x.t === 'counsel') {
    const a = shortText(x.a, 20),
      c = shortText(x.c, 20);
    return a && c ? { t: 'counsel', a, c } : null;
  }
  return null;
}
const sameSearch = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const keepSearches = () => keep('recent', searches, true);
/** 맨 위에 남긴다. 같은 기록이 있으면 위로 올린다 */
function noteSearch(raw) {
  const e = searchEntry(raw);
  if (!e) return null;
  const at = searches.findIndex(x => sameSearch(x, e));
  if (at >= 0) searches.splice(at, 1);
  searches.unshift(e);
  searches.length = Math.min(searches.length, SEARCH_MAX);
  keepSearches();
  return e;
}
function dropSearch(e) {
  const at = searches.indexOf(e);
  if (at < 0) return;
  searches.splice(at, 1);
  keepSearches();
}
function forgetSearches() {
  searches.length = 0;
  try {
    localStorage.removeItem(KEYS.recent);
  } catch {
    /* 저장소가 막혀 있으면 지울 것도 없다 */
  }
}
function recallSearches() {
  const list = recall('recent');
  searches.length = 0;
  for (const x of Array.isArray(list) ? list : []) {
    const e = searchEntry(x);
    if (e && searches.length < SEARCH_MAX && !searches.some(y => sameSearch(y, e))) searches.push(e);
  }
}
const clean = s =>
  String(s || '')
    .toLowerCase()
    .replace(/\s+|[\[\]「」.·\-()]/g, '');
const alias = s =>
  clean(s)
    .replace(/^국장(?!학)/, '국가장학금')
    .replace(/겨울/g, '동계')
    .replace(/여름/g, '하계');
const seasonOf = s => (/(동계|겨울)/.test(s) ? '동계' : /(하계|여름)/.test(s) ? '하계' : '');
const seasonOK = (d, q) => !seasonOf(q) || !seasonOf(d.title) || seasonOf(d.title) === seasonOf(q);
const stateOrder = d => (isOpen(d) ? 0 : d.state === 'upcoming' ? 1 : 2);
/** 신청 중(마감 가까운 순, 상시 접수는 그 뒤) → 신청 예정(먼저 열리는 순) → 나머지(최신순) */
function byActive(x, y) {
  const a = docAt(x),
    b = docAt(y);
  const near = isOpen(a) ? (a.end || '9').localeCompare(b.end || '9') : a.state === 'upcoming' ? (a.start || '9').localeCompare(b.start || '9') : 0;
  return stateOrder(a) - stateOrder(b) || near || b.date.localeCompare(a.date);
}
/** 찾기 전용. 대화의 byActive와 달리 신청 예정도 시작일 대신 마감일로 비교한다. */
function sortFind(ids, order) {
  const newest = (a, b) => docAt(b).date.localeCompare(docAt(a).date);
  if (order === 'new') return ids.sort(newest);
  const { date, hm } = clock(); // 한국 시각 또는 시연용 기준 시각을 한 번만 읽는다.
  const now = Date.parse(`${date}T${hm}+09:00`);
  const deadlines = new Map();
  for (const id of ids) {
    const { state, end, tm } = docAt(id);
    // 행사 종료일과 조기 마감 공지는 신청 기한이 아니다. 시각 미표기는 그날 맨 뒤로 둔다.
    if ((state !== 'open' && state !== 'upcoming') || !end || end < date) continue;
    const closing = tm ? String(tm).padStart(5, '0') : '23:59:59';
    const due = Date.parse(`${end}T${closing}+09:00`);
    if (due >= now) deadlines.set(id, due); // 신청 상태 계산과 같이 마감 분까지 포함한다.
  }
  return ids.sort((a, b) => {
    const first = deadlines.get(a) ?? Infinity,
      second = deadlines.get(b) ?? Infinity;
    return first === second ? newest(a, b) : first - second;
  });
}
function sortSubset(keys, q) {
  const ok = keys.filter(k => docAt(k) && seasonOK(docAt(k), q));
  if (ok.length > 1 && !/어제|올라온|게시|지난|종료/.test(q)) ok.sort(byActive);
  return ok;
}
function filtered(list, word) {
  const terms = word.trim().split(/\s+/).map(alias).filter(Boolean);
  if (!terms.length) return list;
  return list.filter(k => {
    const d = docAt(k);
    return seasonOK(d, word) && terms.every(t => d.norm.includes(t) || clean(d.dept).includes(t));
  });
}

/* ───────── 새 자료 확인 ─────────
 * 서버는 30분마다 학교 공지를 확인한다. 화면을 열어 두면 5분마다 서버 시각을 보고, 자료가 바뀌었을 때만 다시 받는다 */
async function readStatus() {
  try {
    const r = await fetch(STATUS_URL, { cache: 'no-store' });
    if (r.ok) serverStatus = await r.json();
  } catch {
    /* 서버 시각을 못 읽어도 자료는 그대로 쓴다 */
  }
  return serverStatus;
}
const checkedText = () =>
  fixedClock ? longMD(today) + ' ' + clock().hm + ' 기준' : (stampText(serverStatus?.last_ok || dataStamp.crawl) || md(today)) + ' 확인';

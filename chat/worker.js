/* 공지 자료와 검색을 맡는 작업자(웹 워커).
 * 화면이 멈추지 않도록 자료 읽기, 신청 상태 계산, 질문 답 찾기를 여기서 한다. 질문은 이 기기 밖으로 나가지 않는다.
 *
 * 화면 → 작업자  { id, type, ... }      작업자 → 화면  { id, out } 또는 { id, error }
 *   open   자료를 처음 읽거나 새 자료로 바꾼다
 *   index  지금 시각으로 신청 상태를 다시 계산한다
 *   docs   공지 발췌와 첨부 목록(필요한 묶음만 내려받는다)
 *   dates  학교 학사일정 표에 날짜가 있는 일을 물었는지
 *   ask    질문 하나의 답과 근거 공지 */
'use strict';
const V = self.location.search; // 화면이 붙인 판 번호(?v=)를 검색 코드에도 그대로 쓴다
importScripts(
  ...[
    '../js/engine_v3.js',
    '../js/pii_mask.js',
    '../js/english.js',
    '../js/query_tools.js',
    '../js/agent.js',
    '../js/data_loader.js',
    '../js/reader.js',
    '../js/school_calendar.js',
    './kau-bridge.js',
  ].map(f => f + V),
);

const RESULT = /결과|발표|선정|합격|당첨|수상|입상|시상|명단|선발자|대상자/; // 검색 코드는 폐강 공고와 변경 안내도 '신청 공지가 아님'으로 함께 묶는다
const EXCERPT_MAX = 360; // 화면에 보여 주는 발췌 길이. 공개 자료를 만들 때의 한도와 같다
let store = null; // { base, ver, index, bucketOf, bodies }
let previous = []; // 앞 질문에서 보여 준 공지(이어 묻기용)

/** 자료 파일을 읽는다. 검색 코드가 읽은 묶음도 store에 남겨, 같은 파일을 두 번 받지 않는다 */
function reader(target) {
  return async (url, opt) => {
    const key = String(url).match(/bodies\/([\w-]+)\.json/)?.[1];
    const isIndex = /corpus_index\.json/.test(url);
    if (key && target.bodies.has(key)) return { ok: true, status: 200, json: async () => target.bodies.get(key) };
    const r = await fetch(url, { ...opt, cache: isIndex ? 'no-cache' : 'default' });
    if (!r.ok || !(key || isIndex)) return r;
    const data = await r.json();
    if (key) target.bodies.set(key, data);
    else target.index = data;
    return { ok: true, status: 200, json: async () => data };
  };
}

async function open({ bases, date, hm }) {
  let last;
  for (const base of bases) {
    const next = { base, ver: '', index: null, bucketOf: new Map(), bodies: new Map() };
    next.grab = reader(next);
    try {
      await KauLab.init({ base, fetch: next.grab, defaultAsof: date, defaultHm: hm, forceReload: true });
      if (!next.index) throw new Error('공지 목록 파일을 읽지 못했습니다');
      const docs = KauLab.getData().corpus.docs;
      next.ver = encodeURIComponent(next.index.meta?.built || '');
      for (const r of next.index.hb) next.bucketOf.set(docs[r.i].id, r.k);
      store = next;
      previous = [];
      return { ...index({ date, hm }), menus: menus(), built: next.index.meta?.built || '', crawl: next.index.meta?.last_crawl || '' };
    } catch (e) {
      last = e;
    }
  }
  throw last || new Error('공지 자료를 읽지 못했습니다');
}

const menus = () => (KauLab.getData().menus || []).filter(m => /학과$|학부$|식단|연락처/.test(m.title)).map(({ title, url }) => ({ title, url }));

/** 공지마다 지금 신청할 수 있는지, 언제 열리는지. 기준 시각 뒤에 올라온 공지는 뺀다 */
function index({ date, hm }) {
  KauLab.setAsof(date, hm);
  const records = [];
  for (const d of KauLab.getData().corpus.docs) {
    if (d.date > date) continue;
    const st = KauAgent.statusAt(d, date, hm);
    const p = st.period || {};
    let state = st.state;
    if (state === 'open' && p.start === date && p.start_time && p.start_time > hm) state = 'upcoming';
    if (state === 'event') state = (p.end || p.start || d.date) < date ? 'ended' : 'info';
    if (state === 'result' && !RESULT.test(d.title)) state = 'info';
    if (!['open', 'upcoming', 'result', 'closed', 'ended'].includes(state)) state = 'info';
    const periods = (d.per || [])
      .filter(t => t.start && t.end && /수강|신청|접수|납부|제출|모집|선발|등록/.test(t.label || ''))
      .map(t => [t.label, t.start, t.end, t.start_time, t.end_time]);
    records.push([
      d.id,
      d.title,
      d.board,
      d.date,
      d.dept,
      d.url,
      state,
      p.start,
      p.end,
      p.end_time,
      p.start_time,
      periods,
      p.label,
      d.ocr || d.ir ? 1 : 0,
      d.hb ? 1 : 0,
      p.slip,
    ]);
  }
  return { records };
}

// 떨어진 줄을 나타내는 빈 줄은 글자로 세지 않는다
function cut(text) {
  const room = EXCERPT_MAX + (text.match(/\n(?=\n)/g) || []).length;
  return text.length <= room ? text : text.slice(0, room - 1).replace(/\s+\S*$/, '') + '…';
}

async function docs({ ids }) {
  const { base, ver, bucketOf, bodies, grab } = store;
  const need = [...new Set(ids.map(id => bucketOf.get(id)).filter(k => k && !bodies.has(k)))];
  const failed = new Set();
  await Promise.all(
    need.map(k =>
      grab(base + 'bodies/' + k + '.json' + (ver ? '?v=' + ver : '')).then(
        r => (r.ok ? r.json() : failed.add(k)),
        () => failed.add(k),
      ),
    ),
  );
  return ids.map(id => {
    const key = bucketOf.get(id);
    const b = bodies.get(key)?.[id] || {};
    return { id, quote: cut(String(b.x || '').trim()), at: (b.at || []).map(([n, , u]) => ({ n, u })), failed: failed.has(key) };
  });
}

async function ask({ q, prev, date, hm }) {
  const agent = KauLab.getAgent();
  const opt = { today: date, hm };
  const before = prev && (previous.find(c => c.id === prev) || agent.byId.get(prev));
  if (before && KauLab.isFollowUp(q, before)) Object.assign(opt, { prev: { id: before.id }, prevCard: before, prevCards: [before] });
  const r = await KauLab.ask(q, opt);
  let cards = (r.cards || []).filter(c => c.id && c.kind !== 'menu');
  if (r.sourceIds?.length) cards = cards.filter(c => r.sourceIds.includes(c.id));
  previous = cards.slice(0, 3);
  const ids = cards.slice(0, 12).map(c => c.id);
  return { ids, answer: r.answer, parts: r.answerParts, kind: r.kind, page: r.page, docs: await docs({ ids: ids.slice(0, 2) }) };
}

/** 학사일정 표가 답하는 질문인가. 화면이 제목 목록을 먼저 내밀지 않게 물어본다 */
const dates = ({ q, date }) => !!KauCalendar.answer({ q, res: { kind: 'none' }, menus: KauLab.getData().menus, today: date, A: KauAgent });

const jobs = { open, index, docs, dates, ask };
self.onmessage = async ({ data: m }) => {
  try {
    postMessage({ id: m.id, out: await jobs[m.type](m) });
  } catch (e) {
    postMessage({ id: m.id, error: String((e && e.message) || e) });
  }
};

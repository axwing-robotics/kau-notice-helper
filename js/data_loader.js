/* KAU 공지 도우미 · 데이터 불러오기 계층 (브라우저·Node 공용)
 *
 * 두 가지 데이터 모양을 모두 읽는다.
 *  - full: data/corpus.json 한 파일(공지 본문 포함). 개발용 프로토타입과 dist_full이 쓴다.
 *  - slim: data/corpus_index.json(제목·메타·신청 구간·검색용 키워드, 첫 화면에 필요) +
 *          data/bodies/<버킷>.json(근거 발췌·첨부·구간 원문 줄, 답 카드를 그릴 때만 필요, 지연 로딩).
 *
 * agent.js는 고치지 않는다. 지연 로딩한 값은 agent가 읽는 같은 문서 객체(doc.body, doc.att, doc.per[i].text)에 채워 넣고,
 * 질문마다 askLazy가 (1) 일단 답을 만들어 보고 (2) 답에 나온 공지의 버킷만 받아 (3) 같은 질문을 다시 계산한다.
 * 버킷을 받지 못하면 근거 줄 없이 카드를 그대로 보여 준다(안전한 복구).
 *
 * 검색 색인용 키워드(kw)는 agent.js의 본문 검색(bodyHas: 공백을 지운 본문에 주제어가 들어 있는지)에 쓰이도록 문서 본문 맨 앞의
 * 한 줄로 넣는다. 그 줄은 글자 사이에 U+FEFF(자바스크립트 \s 에 속함)를 끼워서, 공백을 지우는 본문 검색에서는 주제어로 잡히고
 * 근거 문장 고르기(줄 단위 includes·정규식)에서는 절대 잡히지 않게 했다. agent.js가 바뀌어도 이 줄이 근거로 나가지 않도록
 * askLazy가 U+FEFF가 든 근거는 한 번 더 걸러 낸다.
 */
(function (root) {
  'use strict';
  const FEFF = '\uFEFF';
  const IS_NODE = typeof process !== 'undefined' && process.versions && process.versions.node && typeof window === 'undefined';

  // ───────── 인덱스 해석(slim) ─────────
  const PER_DEFAULT = { start: null, end: null, start_time: null, end_time: null, label: '', year_inferred: false, rel: null, open_end: false, lc: false, via: null };
  const kwLine = kw => {
    if (!kw || !kw.length) return '';
    let s = kw.map(t => Array.from(t).join(FEFF)).join('|');
    while (s.length < 14) s += '|'; // 근거를 만들 때 짧은 줄(12자까지)을 앞뒤 줄과 잇는 규칙에 걸리지 않게 채운다
    return s;
  };

  function decodeIndex(ix) {
    if (!ix || ix.v !== 1) throw new Error('corpus_index 형식 오류');
    const c = ix.cols, n = ix.n, docs = new Array(n);
    let seq = 0;
    for (let i = 0; i < n; i++) {
      seq += c.seq[i];
      const bd = ix.boards[c.b[i]];
      const d = { id: 'n' + seq, board: bd.name, code: bd.code, seq, url: ix.base_url + bd.php + '.php?code=' + bd.code + '&page=&mode=read&seq=' + seq, title: c.t[i], dept: ix.depts[c.dp[i]], date: c.dt[i], hb: false };
      docs[i] = d;
    }
    if (ix.ov) for (const k of Object.keys(ix.ov)) Object.assign(docs[+k], ix.ov[k]); // 규칙에 맞지 않는 예외(아이디·주소)
    const bucketOf = new Map(), kwOf = new Map(), stage1 = new Map(), naOf = new Map();
    for (const r of ix.hb) {
      const d = docs[r.i];
      d.hb = true; d.pin = !!r.pin; d.bl = r.bl; d.roll = !!r.roll; d.amend = !!r.amend; d.img = r.img || 0; d.ocr = !!r.ocr; d.ir = !!r.ir; if (r.ocrtxt) d.ocrtxt = r.ocrtxt; d.upd = r.upd == null ? null : r.upd;
      if (r.tm) d.tm = r.tm; // 제목에 학기가 없는 공지의 본문에 적힌 학기
      if (ix.sc) d.sc = r.sc === 1 ? 'in' : r.sc === 2 ? 'out' : ''; // 본문 전체로 가른 교내·교외. 이 값이 없는 옛 자료는 발췌를 보고 가른다
      d.per = (r.per || []).map(p => Object.assign({}, PER_DEFAULT, p, { text: '' }));
      d.att = Array.from({ length: r.na || 0 }, () => ({ n: '', x: '', u: '' })); // 자리표시자: 버킷이 오기 전에도 '첨부 있음' 개수는 맞는다
      let kwl = r.kw || [];
      if (ix.kwd && kwl.length) { let q = 0; kwl = kwl.map(x => ix.kwd[q += x]); } // 사전 번호의 차이값 목록을 낱말로 되돌린다
      const labels = new Set((r.per || []).flatMap(p => String(p.label || '').match(/[가-힣]{3,}/g) || [])); // 기간 이름표('성적증명서 출력일')에 든 낱말도 공지를 고를 때 본다
      for (const w of kwl) labels.delete(w);
      const kl = kwLine(kwl.concat([...labels])); kwOf.set(d.id, kl);
      d.body = [kl, r.org || ''].filter(Boolean).join('\n'); // 버킷이 오기 전: 주최 줄(교내·교외 판정)과 키워드 줄만 있다
      bucketOf.set(d.id, r.k); stage1.set(d.id, d.body); naOf.set(d.id, r.na || 0);
    }
    return { corpus: { meta: ix.meta, docs }, bucketOf, kwOf, stage1, naOf, buckets: ix.buckets || {} };
  }

  // 날짜가 적힌 원문 줄(pt) 가운데 발췌에 없는 것. 본문 뒤에 붙여 '성적증명서는 언제부터'처럼 발췌에 못 담긴 날짜도 찾게 한다
  const flat = s => String(s || '').replace(/\s+/g, '');
  function restOf(b) {
    const have = flat(b.x), out = [], seen = new Set();
    for (const t of b.pt || []) for (const l of String(t || '').split('\n')) { const k = flat(l); if (k.length < 6 || have.includes(k) || seen.has(k)) continue; seen.add(k); out.push(l.trim()); }
    return out.length ? '\n' + out.join('\n') : '';
  }

  function applyBucket(st, key, obj) {
    const byId = st.byId || (st.byId = new Map(st.corpus.docs.map(d => [d.id, d])));
    for (const id of Object.keys(obj)) {
      const d = byId.get(id), b = obj[id]; if (!d) continue;
      d.body = [st.kwOf.get(id) || '', b.x || '', restOf(b)].filter(Boolean).join('\n');
      if (b.at) d.att = b.at.map(a => ({ n: a[0], x: a[1], u: a[2] }));
      if (b.pt) b.pt.forEach((t, i) => { if (d.per[i]) d.per[i].text = t; });
    }
    st.loaded.add(key);
  }

  // 받은 버킷을 모두 비워 '첫 질문' 상태로 되돌린다(시험용: 질문마다 처음 상태에서 재는 데 쓴다)
  function resetBuckets(st) {
    const byId = st.byId || (st.byId = new Map(st.corpus.docs.map(d => [d.id, d])));
    for (const id of st.stage1.keys()) {
      const d = byId.get(id); d.body = st.stage1.get(id);
      d.att = Array.from({ length: st.naOf.get(id) || 0 }, () => ({ n: '', x: '', u: '' }));
      for (const p of d.per) p.text = '';
    }
    st.loaded.clear();
  }

  // 본문 전체가 실린 자료(full)의 공지에 표시를 남긴다. 본문을 근거로 다시 확인하는 규칙(상시 접수 문구 등)은 이 표시가 있을 때만 쓴다.
  // 자료를 글로 옮기거나 서로 견줄 때 끼어들지 않게 열거되지 않는 속성으로 둔다
  function markFull(corpus) {
    for (const d of ((corpus && corpus.docs) || [])) if (d && typeof d === 'object') Object.defineProperty(d, 'fb', { value: true, enumerable: false, configurable: true, writable: true });
  }

  // ───────── Node: 폴더에서 동기 읽기(시험·빌드 검증용) ─────────
  function loadDirSync(dir, opt) {
    opt = opt || {};
    const fs = require('fs'), path = require('path');
    if (!fs.existsSync(path.join(dir, 'alias.json')) && fs.existsSync(path.join(dir, 'data', 'alias.json'))) dir = path.join(dir, 'data'); // dist 폴더 자체를 가리켜도 된다
    const rd = (f, dflt) => { const p = path.join(dir, f); if (!fs.existsSync(p)) { if (dflt !== undefined) return dflt; throw new Error('없는 파일: ' + p); } return JSON.parse(fs.readFileSync(p, 'utf8')); };
    const out = { alias: rd('alias.json'), menus: rd('menus.json'), contacts: rd('contacts.json'), changes: rd('changes.json', []) };
    if (fs.existsSync(path.join(dir, 'corpus_index.json'))) {
      const st = decodeIndex(rd('corpus_index.json'));
      st.loaded = new Set(); st.mode = 'slim';
      if (opt.bodies !== false) for (const k of Object.keys(st.buckets)) applyBucket(st, k, rd('bodies/' + k + '.json'));
      out.corpus = st.corpus; out._store = st; out.mode = 'slim';
    } else { out.corpus = rd('corpus.json'); out.mode = 'full'; markFull(out.corpus); }
    return out;
  }

  // ───────── 브라우저: 지연 로딩 ─────────
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  function makeFetcher(base, f) {
    return async function get(file, tries) {
      let last;
      for (let i = 0; i < (tries || 2); i++) {
        const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const to = ac ? setTimeout(() => ac.abort(), 12000) : null;
        try {
          const r = await f(base + file, ac ? { signal: ac.signal } : undefined);
          if (!r.ok) throw new Error(file + ' ' + r.status);
          return await r.json();
        } catch (e) { last = e; if (i + 1 < (tries || 2)) await sleep(300); } finally { if (to) clearTimeout(to); }
      }
      throw last;
    };
  }

  function collectCards(r) {
    const out = [], seen = new Set();
    const add = c => { if (c && typeof c === 'object' && c.id && c.status && !seen.has(c)) { seen.add(c); out.push(c); } };
    for (const k of Object.keys(r || {})) { const v = r[k]; if (Array.isArray(v)) v.forEach(add); else add(v); }
    return out;
  }

  // 질문 하나에 버킷이 모자라면 받아서 다시 계산한다. 버킷이 없어도 답은 나간다.
  function attachLazy(agent, st, get, note) {
    const inflight = new Map(), failed = new Map();
    async function ensure(keys) {
      const jobs = [];
      for (const k of keys) {
        if (st.loaded.has(k) || (failed.get(k) || 0) >= 2) continue;
        if (!inflight.has(k)) inflight.set(k, get('bodies/' + k + '.json' + (st.ver ? '?v=' + st.ver : '')).then(o => { applyBucket(st, k, o); }).catch(e => { failed.set(k, (failed.get(k) || 0) + 1); console.warn('[data_loader] 근거 파일을 못 받았어요', k, e && e.message); }).finally(() => inflight.delete(k)));
        jobs.push(inflight.get(k));
      }
      await Promise.all(jobs);
    }
    const needOf = r => { const ks = new Set(); for (const c of collectCards(r)) { const k = st.bucketOf.get(c.id); if (k && !st.loaded.has(k)) ks.add(k); } return ks; };
    agent.askLazy = async function (q, opt) {
      let r = agent.ask(q, opt);
      for (let i = 0; i < 3; i++) {
        const need = needOf(r); if (!need.size) break;
        await ensure(need);
        if ([...need].every(k => !st.loaded.has(k))) break; // 모두 실패: 같은 질문을 또 돌려도 달라지지 않는다
        r = agent.ask(q, opt); // 새로 채운 본문으로 다시 계산(주제어 본문 검색·교내 판정은 같고, 근거 줄이 붙는다)
      }
      // 못 받은 버킷의 공지: 근거 줄 없이 카드만 보여 준다
      const cards = collectCards(r);
      for (const c of cards) {
        const k = st.bucketOf.get(c.id);
        if (k && !st.loaded.has(k)) { c.evidence = []; c.degraded = true; if (c.flags && !c.flags.includes(note)) c.flags.push(note); }
        else if (c.evidence && c.evidence.length) c.evidence = c.evidence.filter(e => e.text.indexOf(FEFF) < 0);
      }
      return r;
    };
    agent.dataStore = { loaded: () => [...st.loaded], failed: () => [...failed.keys()], mode: 'slim' };
    return agent;
  }

  async function init(opt) {
    opt = opt || {};
    const A = opt.A || root.KauAgent, base = opt.base || 'data/', f = opt.fetch || (typeof fetch !== 'undefined' ? fetch.bind(root) : null);
    const get = makeFetcher(base, f);
    const mode = opt.mode || root.KAU_DATA_MODE || 'auto';
    const common = [get('alias.json'), get('menus.json'), get('contacts.json'), get('changes.json').catch(() => [])];
    common.forEach(pr => pr.catch(() => {})); // 본문 파일(corpus)을 못 읽어 먼저 던져도 이 요청들의 늦은 실패가 '처리 안 된 거부'로 남지 않게 한다(아래 await Promise.all이 원래 오류를 그대로 던진다)
    let ix = null, corpus = null;
    if (mode === 'slim' || mode === 'auto') {
      try { ix = await get('corpus_index.json'); } catch (e) { if (mode === 'slim') throw e; }
    }
    if (!ix) { corpus = await get('corpus.json'); markFull(corpus); }
    const [alias, menus, contacts, changes] = await Promise.all(common);
    let st = null;
    if (ix) { st = decodeIndex(ix); st.loaded = new Set(); st.ver = (ix.meta && ix.meta.built) ? encodeURIComponent(ix.meta.built) : ''; corpus = st.corpus; }
    const DATA = { corpus, alias, menus, contacts, changes };
    const agent = A.makeAgent({ corpus, alias, menus, contacts, now: opt.now });
    if (st) attachLazy(agent, st, get, opt.degradedNote || '근거 문장을 불러오지 못해서 보여 드리지 못했어요. 원문 링크에서 확인해 주세요.');
    else { agent.askLazy = async (q, o) => agent.ask(q, o); agent.dataStore = { loaded: () => [], failed: () => [], mode: 'full' }; }
    return { agent, DATA, mode: st ? 'slim' : 'full' };
  }

  const api = { decodeIndex, applyBucket, resetBuckets, loadDirSync, init, kwLine, attachLazy, FEFF };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KauData = api;
})(typeof self !== 'undefined' ? self : this);

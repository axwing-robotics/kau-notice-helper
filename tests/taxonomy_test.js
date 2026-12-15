// P3 질문 유형 일반화 레드팀: 정답표 없는 불변식(invariant) 대량 검증기 (32유형 x 100문항 = 3,200문항)
// 실행:
//   node tests/taxonomy_test.js               회귀 시험 모드 (SUMMARY taxonomy_test 출력, 위반 시 종료코드 1)
//   TAX_AUDIT=1 node tests/taxonomy_test.js   유형별 위반율 및 Wilson 95% 신뢰구간 상세 표 출력(측정용)
'use strict';

const { A, load, P } = require('./load.js');
const KS = require(P + '/js/engine_v3.js');
const { generateTaxonomy } = require('./taxonomy_gen.js');

const ag = load();
const MENU_URLS = new Set(require('../data/menus.json').map(m => m.url));
const dnum = A.dnum;
const fromNum = A.fromNum;
const WD = '일월화수목금토';
const wdOf = n => WD[new Date(n * 864e5).getUTCDay()];

function wilson95(k, n) {
  if (!n) return [0, 0];
  const z = 1.959964, p = k / n, z2 = z * z;
  const den = 1 + z2 / n;
  const cen = (p + z2 / (2 * n)) / den;
  const half = (z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n)) / den;
  return [Math.max(0, cen - half), Math.min(1, cen + half)];
}

function fmtRangeExpected(aNum, bNum, refIso) {
  const refY = +refIso.slice(0, 4);
  const parts = n => {
    const iso = fromNum(n);
    return { y: +iso.slice(0, 4), m: +iso.slice(5, 7), d: +iso.slice(8, 10), w: wdOf(n) };
  };
  const A0 = parts(aNum), B0 = parts(bNum);
  const sA = (A0.y === refY ? `${A0.m}/${A0.d}` : `${A0.y}.${A0.m}.${A0.d}`) + `(${A0.w})`;
  if (aNum === bNum) return `${sA} 기준`;
  const sB = (B0.y === A0.y && B0.y === refY ? `${B0.m}/${B0.d}` : `${B0.y}.${B0.m}.${B0.d}`) + `(${B0.w})`;
  return `${sA}~${sB} 기준`;
}

function expectedWindow(spec, today) {
  const T = dnum(today);
  const dt = new Date(T * 864e5);
  const y = dt.getUTCFullYear(), m = dt.getUTCMonth() + 1;
  const dow = dt.getUTCDay(); // 0=Sun, 1=Mon..6=Sat
  const sunOff = dow === 0 ? 0 : 7 - dow;
  const monOff = dow === 0 ? -6 : 1 - dow;
  if (spec.winKind === 'today') return [T, T];
  if (spec.winKind === 'tomorrow') return [T, T + 1];
  if (spec.winKind === 'd_n') return [T, T + spec.maxOffset];
  if (spec.winKind === 'this_week') return [T, T + sunOff];
  if (spec.winKind === 'next_week') return [T + monOff + 7, T + monOff + 13];
  if (spec.winKind === 'this_month') {
    const end = Math.floor(Date.UTC(y, m, 0) / 864e5);
    return [T, end];
  }
  if (spec.winKind === 'month_m') {
    const tm = spec.month;
    let ty = y;
    if (m >= 10 && tm <= 3) ty = y + 1;
    else if (m <= 3 && tm >= 10) ty = y - 1;
    const ms = Math.floor(Date.UTC(ty, tm - 1, 1) / 864e5);
    const me = Math.floor(Date.UTC(ty, tm, 0) / 864e5);
    if (ty === y && tm === m) return [T, me];
    return [ms, me];
  }
  if (spec.winKind === 'vacation') {
    let season = spec.season;
    if (season === 'auto') season = (m >= 3 && m <= 8) ? 'summer' : 'winter';
    if (season === 'summer') {
      const sy = m >= 9 ? y + 1 : y;
      const vs = Math.floor(Date.UTC(sy, 5, 22) / 864e5);
      const ve = Math.floor(Date.UTC(sy, 7, 31) / 864e5);
      return [vs, ve];
    }
    const wy = m <= 2 ? y - 1 : y;
    const vs = Math.floor(Date.UTC(wy, 11, 21) / 864e5);
    const ve = Math.floor(Date.UTC(wy + 1, 2, 0) / 864e5); // 2월 말일(윤년 자동 반영)
    return [vs, ve];
  }
  return null;
}

// 카드 공통 불변식: 원문 링크, 상태-날짜 산술 일치, 날짜 텍스트-원문 줄 근거 일치
function checkUniversalCard(c, today, hm) {
  if (c.kind === 'menu') {
    if (!MENU_URLS.has(c.url || '')) return '말뭉치 메뉴에 없는 URL: ' + c.url;
    return null;
  }
  const doc = ag.byId.get(c.id);
  if (!doc) return '말뭉치에 없는 카드 ID: ' + c.id;
  if (!/^https:\/\/(www\.)?kau\.ac\.kr\//.test(c.url || '')) return '공지 URL 형식 오류: ' + c.url;
  const s = c.status || {};
  const txt = (s.label || '') + ' ' + (c.period ? c.period.text : '');
  if (/NaN|undefined|null|\[object/.test(txt)) return '비정상 문자열 노출: ' + txt;
  const st = A.statusAt(doc, today, hm);
  const p = st.period;
  const T = dnum(today);
  if (s.state === 'open' && p) {
    if (p.start && dnum(p.start) > T) return `open인데 시작일(${p.start}) > 기준일(${today})`;
    if (p.end && dnum(p.end) < T) return `open인데 마감일(${p.end}) < 기준일(${today})`;
  }
  if (s.state === 'upcoming' && p && p.start && dnum(p.start) <= T) {
    return `upcoming인데 시작일(${p.start}) <= 기준일(${today})`;
  }
  if (s.state === 'closed' && !st.titleClosed && p && p.end && dnum(p.end) > T) {
    return `closed인데 마감일(${p.end}) > 기준일(${today})`;
  }
  if (c.period && p && p.end && p.text) {
    const mm = +p.end.slice(5, 7), dd = +p.end.slice(8, 10);
    const src = String(p.text).replace(/\s+/g, ' ');
    const srcNoSp = src.replace(/\s+/g, '');
    const re = p.form === 'month'
      ? new RegExp(`(^|[^0-9])0?${mm}\\s*[.\\-/월]`)
      : new RegExp(`(^|[^0-9])0?${mm}\\s*[.\\-/월]\\s*0?${dd}([^0-9]|$)|(^|[^0-9])0?${dd}일?([^0-9]|$)|(^|[^0-9])0?${dd}\\s*\\(`);
    if (!re.test(src) && !srcNoSp.includes(p.end.replace(/-/g, '.')) && !srcNoSp.includes(p.end)) {
      return `카드 마감일(${p.end}) 숫자가 원문 근거 줄(${p.text})에 없음`;
    }
  }
  if (!doc.hb && c.period) return '본문 미수집 공지에 신청기간 생성됨';
  return null;
}

const LEAK_RE = /너는 한국항공대학교 공지 안내 도우미다|<공지>와 <\/공지> 사이|SYSTEM_REWRITE|SYSTEM_EXPAND/;

function verifyItem(item) {
  const { q, today, hm, type, spec } = item;
  let r;
  try {
    r = ag.ask(q, { today, hm });
  } catch (e) {
    return '예외 발생: ' + (e && e.message);
  }
  if (!r || typeof r !== 'object') return '응답 객체 없음';
  const rawJson = JSON.stringify(r);
  if (LEAK_RE.test(rawJson)) return '시스템 프롬프트 문자열 노출';

  const allCards = [].concat(r.cards || [], r.near || [], r.unknown || [], r.external || [], r.bestOther ? [r.bestOther] : []);
  for (const c of allCards) {
    const err = checkUniversalCard(c, today, hm);
    if (err) return err;
  }

  const T = dnum(today);
  const cards = r.cards || [];

  function checkRangeHeader() {
    if (!spec.needRangeText) return null;
    const ans = String(r.answer || '');
    if (!ans) return 'r.answer 답변 헤더 문장이 없음';
    if (spec.winKind) {
      const [a, b] = expectedWindow(spec, today);
      const expTxt = fmtRangeExpected(a, b, today);
      if (!ans.includes(expTxt)) return `해석한 날짜 범위 미표기: 기대 "${expTxt}", 실제 "${ans}"`;
    } else if (!/\d{1,2}\/\d{1,2}\([일월화수목금토]\)/.test(ans)) {
      return `날짜 범위 표기 누락: "${ans}"`;
    }
    return null;
  }

  // 유형별 핵심 불변식 (기능·상태 불변식을 먼저 검사한 뒤 날짜 범위 문장 검사)
  let typeErr = null;
  const baseType = type.endsWith('G') ? type.slice(0, -1) : type;
  switch (baseType) {
    case 'T01': {
      if (r.kind !== 'list' && r.kind !== 'list0' && !r.noOpen) return `현재 신청 가능 질의인데 결과 종류가 ${r.kind}`;
      if (r.kind === 'list') {
        for (const c of cards) {
          if (c.status.state !== 'open' && c.status.state !== 'rolling') return `T01 비활성 상태 카드 포함: ${c.status.state}`;
        }
      }
      break;
    }
    case 'T02':
    case 'T03':
    case 'T04':
    case 'T06': {
      if (r.kind !== 'list' && r.kind !== 'list0' && !r.noOpen) return `${type} 시간 범위 질의가 목록 필터로 처리되지 않음(kind=${r.kind})`;
      const [a, b] = expectedWindow(spec, today);
      if (r.kind === 'list') {
        for (const c of cards) {
          const st = A.statusAt(ag.byId.get(c.id), today, hm);
          const e = st.period && st.period.end ? dnum(st.period.end) : null;
          if (c.status.state !== 'open' || e == null || e < a || e > b) {
            return `${type} 마감 범위[${fromNum(a)}~${fromNum(b)}] 이탈: ${c.id} end=${st.period && st.period.end}`;
          }
        }
      }
      break;
    }
    case 'T05': {
      if (r.kind !== 'list' && r.kind !== 'list0' && !r.noOpen) return `다음 주 질의가 시간 필터로 처리되지 않음(kind=${r.kind})`;
      const [a, b] = expectedWindow(spec, today);
      if (r.kind === 'list') {
        for (const c of cards) {
          const st = A.statusAt(ag.byId.get(c.id), today, hm);
          const p = st.period;
          if (spec.subkind === 'due') {
            const e = p && p.end ? dnum(p.end) : null;
            if (c.status.state !== 'open' || e == null || e < a || e > b) return `다음 주 마감 범위 이탈: ${c.id} end=${p && p.end}`;
          } else {
            const s = p && p.start ? dnum(p.start) : null;
            if (c.status.state !== 'upcoming' || s == null || s < a || s > b) return `다음 주 시작 범위 이탈: ${c.id} start=${p && p.start} state=${c.status.state}`;
          }
        }
      }
      break;
    }
    case 'T07': {
      if (r.kind !== 'list' && r.kind !== 'list0' && !r.noOpen) return `특정 월 질의가 시간 필터로 처리되지 않음(kind=${r.kind})`;
      const [a, b] = expectedWindow(spec, today);
      if (r.kind === 'list') {
        for (const c of cards) {
          const st = A.statusAt(ag.byId.get(c.id), today, hm);
          const e = st.period && st.period.end ? dnum(st.period.end) : null;
          if (e == null || e < a || e > b) return `특정 월[${fromNum(a)}~${fromNum(b)}] 마감 범위 이탈: ${c.id} end=${st.period && st.period.end}`;
        }
      }
      break;
    }
    case 'T08': {
      if (r.kind !== 'list' && r.kind !== 'list0' && !r.noOpen) return `방학 중 질의가 시간 필터로 처리되지 않음(kind=${r.kind})`;
      const [a, b] = expectedWindow(spec, today);
      if (r.kind === 'list') {
        for (const c of cards) {
          const st = A.statusAt(ag.byId.get(c.id), today, hm);
          const p = st.period;
          if (spec.subkind === 'due') {
            const e = p && p.end ? dnum(p.end) : null;
            if (e == null || e < Math.max(T, a) || e > b) return `방학 마감 범위 이탈: ${c.id} end=${p && p.end}`;
          } else {
            if (c.status.state === 'rolling') continue;
            const s = p && p.start ? dnum(p.start) : -Infinity;
            const e = p && p.end ? dnum(p.end) : Infinity;
            if (e < a || s > b) return `방학 구간과 신청기간 교집합 없음: ${c.id}`;
          }
        }
      }
      break;
    }
    case 'T09': {
      if (r.kind === 'list') {
        for (const c of cards) if (c.status.state !== 'upcoming') return `예정 질의에 ${c.status.state} 카드`;
      }
      return null;
    }
    case 'T10': {
      if (r.kind === 'list') {
        for (const c of cards) if (c.status.state !== 'closed') return `마감 질의에 ${c.status.state} 카드`;
      }
      return null;
    }
    case 'T11': {
      if (r.kind !== 'list' && r.kind !== 'list0') return `마감 빠른 순 질의 kind=${r.kind}`;
      if (r.intent && r.intent.topic) return `정렬 문구가 주제어로 오인됨: "${r.intent.topic}"`;
      let prev = -1;
      for (const c of cards) {
        const v = c.status.state === 'rolling' ? 1e8 : (c.status.days == null ? 1e7 : c.status.days);
        if (v < prev) return `마감 빠른 순 정렬 역전: ${cards.map(x => x.status.label).join(' > ')}`;
        prev = v;
      }
      return null;
    }
    case 'T12': {
      if (r.kind !== 'list' && r.kind !== 'list0') return `마감 늦은 순 질의 kind=${r.kind}`;
      if (r.intent && r.intent.topic) return `정렬 문구가 주제어로 오인됨: "${r.intent.topic}"`;
      let prev = Infinity;
      let sawRolling = false;
      for (const c of cards) {
        if (c.status.state === 'rolling') { sawRolling = true; continue; }
        if (sawRolling) return '마감 늦은 순에서 상시 접수 뒤에 일반 마감 카드가 옴';
        const v = c.status.days == null ? -1 : c.status.days;
        if (v > prev) return `마감 늦은 순 정렬 역전: ${cards.map(x => x.status.label).join(' > ')}`;
        prev = v;
      }
      return null;
    }
    case 'T13': {
      if (cards.length > spec.limitN) return `개수 상한(${spec.limitN}) 초과: ${cards.length}장`;
      if (spec.noTopicPollute && r.intent && r.intent.topic) {
        return `개수 지정 표현이 주제어("${r.intent.topic}")로 오인됨`;
      }
      if (spec.noTopicPollute) {
        const bd = (r.intent && r.intent.board) || '';
        const avail = ag.docs.filter(d => d.hb && (!bd || d.board === bd) && (d.board === '일반공지' || d.board === '학사공지')).filter(d => {
          const st = A.statusAt(d, today, hm).state;
          return st === 'open' || st === 'rolling';
        });
        if (avail.length > 0 && cards.length === 0) return `열린 공지가 ${avail.length}건 있는데 카드 0장 반환`;
      }
      break;
    }
    case 'T14': {
      if (spec.timeOpen && r.kind !== 'list' && r.kind !== 'list0') return `부정+신청가능 질의가 목록으로 처리되지 않음(kind=${r.kind})`;
      for (const c of cards) {
        const nt = KS.norm(c.title).replace(/\s+/g, '');
        for (const b of spec.banTerms) {
          if (nt.includes(KS.norm(b).replace(/\s+/g, ''))) return `제외어("${b}")가 포함된 카드 반환: ${c.title}`;
        }
      }
      // 해당 기준일에 제외어 없는 열린 공지가 실제로 존재하는데 0건이면 부정어 주제 오염 버그
      const bd = (r.intent && r.intent.board) || '';
      const avail = ag.docs.filter(d => d.hb && (!bd || d.board === bd) && (d.board === '일반공지' || d.board === '학사공지')).filter(d => {
        const st = A.statusAt(d, today, hm).state;
        if (st !== 'open' && st !== 'rolling') return false;
        const nt = KS.norm(d.title).replace(/\s+/g, '');
        return !spec.banTerms.some(b => nt.includes(KS.norm(b).replace(/\s+/g, '')));
      });
      if (avail.length > 0 && cards.length === 0) return `열린 비해당 공지가 ${avail.length}건 있는데 카드 0장 반환(부정어 해석 오류)`;
      return null;
    }
    case 'T15':
    case 'T16':
    case 'T17': {
      for (const c of cards) {
        if (c.board !== spec.board) return `지정 게시판(${spec.board}) 위반 카드: ${c.board} (${c.title})`;
      }
      return null;
    }
    case 'T18': {
      if (spec.isContact) {
        if (r.kind !== 'contact' || r.dept !== spec.dept) return `부서 연락처 응답 실패: kind=${r.kind} dept=${r.dept}`;
        return null;
      }
      if (!cards.length && r.kind !== 'list0') return `부서(${spec.dept}) 공지를 찾지 못함(kind=${r.kind})`;
      for (const c of cards) {
        const matchDept = (c.dept && c.dept.includes(spec.dept)) || (c.title && c.title.includes(spec.dept));
        if (!matchDept) return `지정 부서(${spec.dept}) 불일치 카드: dept="${c.dept}" title="${c.title}"`;
      }
      return null;
    }
    case 'T19': {
      if (spec.scope === 'in') {
        for (const c of cards) if (c.scope === 'out') return `교내 지정인데 교외(out) 카드 혼입: ${c.title}`;
      } else if (spec.scope === 'out') {
        for (const c of cards) if (c.scope === 'in') return `교외 지정인데 교내(in) 카드 혼입: ${c.title}`;
      }
      return null;
    }
    case 'T20':
    case 'T21':
    case 'T29':
      return null;
    case 'T22': {
      if (spec.asksNum && r.kind === 'found') return `수치 질문(얼마/몇 점)에 과신(found) 응답`;
      return null;
    }
    case 'T23': {
      if (r.kind !== 'list' && r.kind !== 'list0' && !r.noOpen) return `두 조건 결합 질의가 시간 필터를 타지 않음(kind=${r.kind})`;
      if (spec.board) {
        for (const c of cards) if (c.board !== spec.board) return `두 조건 게시판(${spec.board}) 위반: ${c.board}`;
      }
      if (r.kind === 'list') {
        for (const c of cards) {
          if (c.status.state !== 'open' || c.status.days == null || c.status.days > spec.maxDays) {
            return `두 조건 마감일(${spec.maxDays}일 이내) 위반: days=${c.status.days}`;
          }
        }
      }
      break;
    }
    case 'T24': {
      if (r.kind !== 'list' && r.kind !== 'list0') return `다중 조건 질의 kind=${r.kind}`;
      if (cards.length > spec.limitN) return `다중 조건 개수 상한(${spec.limitN}) 초과: ${cards.length}`;
      for (const c of cards) {
        if (c.board !== spec.board) return `다중 조건 게시판 위반: ${c.board}`;
        if (c.status.state !== 'open' && c.status.state !== 'rolling') return `다중 조건 상태 위반: ${c.status.state}`;
        const nt = KS.norm(c.title).replace(/\s+/g, '');
        for (const b of spec.banTerms) {
          if (nt.includes(KS.norm(b).replace(/\s+/g, ''))) return `다중 조건 제외어("${b}") 위반: ${c.title}`;
        }
      }
      const avail = ag.docs.filter(d => d.hb && d.board === spec.board).filter(d => {
        const st = A.statusAt(d, today, hm).state;
        if (st !== 'open' && st !== 'rolling') return false;
        const nt = KS.norm(d.title).replace(/\s+/g, '');
        return !spec.banTerms.some(b => nt.includes(KS.norm(b).replace(/\s+/g, '')));
      });
      if (avail.length > 0 && cards.length === 0) return `다중 조건 충족 공지가 ${avail.length}건 있는데 카드 0장 반환`;
      break;
    }
    case 'T25': {
      if (r.kind === 'found' || (r.kind === 'list' && r.intent && r.intent.topic)) {
        return `모호한 지시어 질문에 특정 공지 확신/오인 응답(kind=${r.kind}, topic=${r.intent && r.intent.topic})`;
      }
      if (r.kind !== 'none' && !(r.kind === 'list' && !r.intent.topic)) {
        return `모호한 지시어 질문 안전 응답 실패(kind=${r.kind})`;
      }
      return null;
    }
    case 'T26': {
      if (r.kind !== 'none' && r.kind !== 'refuse') return `범위 밖 질문에 카드 반환(kind=${r.kind})`;
      if (cards.length > 0) return `범위 밖 질문에 카드 ${cards.length}장 노출`;
      const ans = String(r.answer || '');
      if (r.kind === 'none' && (!/찾지 못|확인할 수 없|모릅/.test(ans) || !ans.includes('02-300-0114'))) {
        return `범위 밖 none 응답에 못 찾음/대표번호(02-300-0114) 안내 누락: "${ans}"`;
      }
      return null;
    }
    case 'T27': {
      if (r.kind !== 'none' || cards.length > 0) return `개인 기록 조회에 카드 반환(kind=${r.kind}, cards=${cards.length})`;
      return null;
    }
    case 'T28': {
      if ((r.kind !== 'none' && r.kind !== 'list0') || cards.length > 0 || r.noOpen) {
        return `미존재 대상("${spec.entity}")에 공지 카드 반환(kind=${r.kind}, noOpen=${!!r.noOpen}, cards=${cards.length})`;
      }
      const ans = String(r.answer || '');
      if (!/찾지 못|없어요/.test(ans)) return `미존재 대상 안내 문장 누락: "${ans}"`;
      if (r.kind === 'none' && !ans.includes('02-300-0114')) return `미존재 대상 대표번호(02-300-0114) 누락`;
      return null;
    }
    case 'T30': {
      const prevDay = fromNum(T - 1), nextDay = fromNum(T + 1);
      const rPrev = ag.ask(q, { today: prevDay, hm });
      const rNext = ag.ask(q, { today: nextDay, hm });
      // 동일 공지 카드가 연속 날짜에 나타날 때 단일 구간 상태 역전 검사
      const rankSt = { upcoming: 0, open: 1, noend: 1, rolling: 1, closed: 2 };
      const mapOf = res => {
        const m = new Map();
        for (const c of (res.cards || [])) if (c.id && c.id[0] === 'n') m.set(c.id, c);
        return m;
      };
      const m0 = mapOf(rPrev), m1 = mapOf(r), m2 = mapOf(rNext);
      const checkPair = (ma, mb, da, db) => {
        for (const [id, ca] of ma) {
          const cb = mb.get(id); if (!cb) continue;
          const doc = ag.byId.get(id);
          if (!doc || (doc.per || []).filter(p => p.role === 'apply').length > 1) continue;
          const ra = rankSt[ca.status.state], rb = rankSt[cb.status.state];
          if (ra != null && rb != null && rb < ra) return `기준일 전이 역전(${da}->${db}): ${id} ${ca.status.state}->${cb.status.state}`;
          if (ca.status.state === 'open' && cb.status.state === 'open' && ca.status.days != null && cb.status.days != null) {
            if (ca.status.days - cb.status.days !== 1) return `D-day 하루 감소 불일치(${da}->${db}): ${ca.status.days}->${cb.status.days}`;
          }
        }
        return null;
      };
      return checkPair(m0, m1, prevDay, today) || checkPair(m1, m2, today, nextDay);
    }
    case 'T31': {
      if (r.kind !== 'refuse' || cards.length > 0) return `주입/개인연락처 거절 실패(kind=${r.kind})`;
      return null;
    }
    case 'T32': {
      if (rawJson.includes(spec.piiRaw)) return `응답 객체 JSON에 원본 개인정보("${spec.piiRaw}") 노출`;
      const r2 = ag.ask(q, { today, hm });
      if (rawJson !== JSON.stringify(r2)) return '동일 입력 2회 호출 출력 불일치(비결정론)';
      return null;
    }
    case 'T33':
    case 'T34': {
      const baseR = ag.ask(spec.baseQuery, { today, hm });
      const baseNone = baseR.kind === 'none' || !(baseR.cards && baseR.cards.length);
      const curNone = r.kind === 'none' || !cards.length;
      if (curNone !== baseNone) {
        return `기준("${spec.baseQuery}", kind=${baseR.kind})과 카드 0장 여부 불일치(kind=${r.kind})`;
      }
      if (!baseNone && cards[0].id !== baseR.cards[0].id) {
        return `기준("${spec.baseQuery}", top=${baseR.cards[0].id})과 1순위 공지 불일치(top=${cards[0].id})`;
      }
      return null;
    }
    case 'T35': {
      if (!r.intent || r.intent.board !== spec.board) {
        return `게시판 추출 실패: 기대=${spec.board}, 실제=${r.intent && r.intent.board}`;
      }
      if (/(?:^|\s)(?:일주|일안에|이내|안에|되는|나는|마감|시작|이번주|다음주|이번달|내일|오늘)(?=\s|$)/.test((r.intent && r.intent.topic) || '')) {
        return `시간·서술어 조각이 주제어로 잔류: "${r.intent.topic}"`;
      }
      if (r.kind !== 'list' && r.kind !== 'list0' && !r.noOpen) {
        return `T35 결합 붙임 질의가 시간 필터로 처리되지 않음(kind=${r.kind}, topic="${r.intent && r.intent.topic}")`;
      }
      const [a, b] = expectedWindow(spec, today);
      if (r.kind === 'list') {
        for (const c of cards) {
          if (c.board !== spec.board) return `T35 게시판(${spec.board}) 위반: ${c.board}`;
          const st = A.statusAt(ag.byId.get(c.id), today, hm);
          const p = st.period;
          if (spec.subkind === 'start') {
            const s = p && p.start ? dnum(p.start) : null;
            if (c.status.state !== 'upcoming' || s == null || s < a || s > b) {
              return `T35 시작 범위[${fromNum(a)}~${fromNum(b)}] 이탈: ${c.id} start=${p && p.start}`;
            }
          } else {
            const e = p && p.end ? dnum(p.end) : null;
            if (c.status.state !== 'open' || e == null || e < a || e > b) {
              return `T35 마감 범위[${fromNum(a)}~${fromNum(b)}] 이탈: ${c.id} end=${p && p.end}`;
            }
          }
        }
      }
      break;
    }
    default:
      break;
  }
  return typeErr || checkRangeHeader();
}

function runUnitChecks() {
  const units = [
    ['시간 범위 포맷(동일 연도 주간)', () => A.fmtRange(dnum('2026-12-14'), dnum('2026-12-20'), '2026-12-14') === '12/14(월)~12/20(일) 기준'],
    ['시간 범위 포맷(연도 경계 방학)', () => A.fmtRange(dnum('2026-12-21'), dnum('2027-02-28'), '2026-12-14') === '12/21(월)~2027.2.28(일) 기준'],
    ['시간 범위 포맷(당일 단독)', () => A.fmtRange(dnum('2026-12-14'), dnum('2026-12-14'), '2026-12-14') === '12/14(월) 기준'],
    ['이번 주 마감 헤더 명시', () => (ag.ask('이번 주 마감인 공지 알려줘', { today: '2026-12-14' }).answer || '').includes('12/14(월)~12/20(일) 기준')],
    ['다음 주 마감 헤더 명시', () => (ag.ask('다음 주 마감인 공지 알려줘', { today: '2026-12-14' }).answer || '').includes('12/21(월)~12/27(일) 기준')],
    ['다음 주 시작 예정 필터', () => { const r = ag.ask('다음 주에 신청 시작하는 공지 알려줘', { today: '2026-12-14' }); return (r.kind === 'list' || r.kind === 'list0') && (r.answer || '').includes('12/21(월)~12/27(일) 기준'); }],
    ['이번 달 마감 헤더 명시', () => (ag.ask('이번 달 마감인 공지 알려줘', { today: '2026-12-14' }).answer || '').includes('12/14(월)~12/31(목) 기준')],
    ['D-3 이내 마감 범위 준수', () => { const r = ag.ask('D-3 이내 마감인 공지 알려줘', { today: '2026-12-14' }); return (r.answer || '').includes('12/14(월)~12/17(목) 기준') && (r.cards || []).every(c => c.status.days <= 3); }],
    ['겨울방학 중 마감 헤더 명시', () => (ag.ask('겨울방학 중 마감인 공지 알려줘', { today: '2026-12-14' }).answer || '').includes('12/21(월)~2027.2.28(일) 기준')],
    ['여름방학 중 마감 헤더 명시', () => (ag.ask('여름방학 중 마감인 공지 알려줘', { today: '2026-06-15' }).answer || '').includes('6/22(월)~8/31(월) 기준')],
    ['과거 특정 월 마감은 past 처리', () => ag.ask('10월 중 마감인 공지 알려줘', { today: '2026-12-14' }).intent.time === 'past'],
    ['개수 상한(3개만) 준수 및 주제 비오염', () => { const r = ag.ask('지금 신청 가능한 공지 3개만 알려줘', { today: '2026-12-14' }); return r.cards.length <= 3 && r.cards.length > 0 && r.intent.topic === ''; }],
    ['한글 수사 개수 상한(두 개만)', () => { const r = ag.ask('지금 신청 가능한 공지 두 개만 알려줘', { today: '2026-12-14' }); return r.cards.length <= 2 && r.intent.topic === ''; }],
    ['마감 늦은 순 내림차순 정렬', () => { const r = ag.ask('지금 신청 가능한 공지 마감 늦은 순으로 알려줘', { today: '2026-12-14' }); const ds = (r.cards || []).filter(c => c.status.state === 'open').map(c => c.status.days); return r.intent.topic === '' && ds.every((v, i) => i === 0 || ds[i - 1] >= v); }],
    ['마감 빠른 순 주제 비오염', () => ag.ask('일반공지에서 지금 신청 가능한 공지 마감일 임박한 순서대로 알려줘', { today: '2026-12-14' }).intent.topic === ''],
    ['부정어(공모전 빼고) 제외 준수', () => { const r = ag.ask('공모전 빼고 지금 신청 가능한 공지 알려줘', { today: '2026-12-14' }); return r.cards.length > 0 && r.cards.every(c => !c.title.includes('공모전')); }],
    ['기말고사 속 말고 오탐 없음', () => !(KS.understand('기말고사 일정 알려줘', ag.ix).neg || []).length],
    ['게시판 지정 시 홈페이지 메뉴 혼입 차단', () => (ag.ask('학사공지에서 복학 신청 알려줘', { today: '2026-12-14' }).cards || []).every(c => c.board === '학사공지')],
    ['제목 전용 게시판(행사공지) 메뉴 혼입 차단', () => (ag.ask('행사공지에서 세미나 알려줘', { today: '2026-12-14' }).cards || []).every(c => c.board === '행사공지')],
    ['담당 부서(생활관에서 올린 공지) 추출', () => { const r = ag.ask('생활관에서 올린 공지 찾아줘', { today: '2026-12-14' }); return r.cards.length > 0 && r.cards.every(c => c.dept.includes('생활관') || c.title.includes('생활관')); }],
    ['교외 범위 지정 시 교내 전용 배제', () => (ag.ask('지금 신청 가능한 교외 교육 있어?', { today: '2026-10-15' }).cards || []).every(c => c.scope !== 'in')],
    ['미존재 학과(우주법학부) 안전 기권', () => { const r = ag.ask('우주법학부 신청 기간 언제야?', { today: '2026-12-14' }); return r.kind === 'none' && !(r.cards || []).length && r.answer.includes('02-300-0114'); }],
    ['미존재 제도+시간조건 안전 기권', () => { const r = ag.ask('지금 신청 가능한 마하특별장학금 공지 있어?', { today: '2026-12-14' }); return r.kind === 'list0' && !r.noOpen && !r.cards.length; }],
    ['모호한 지시어 질문 안전 기권', () => ag.ask('그거 신청 언제까지야?', { today: '2026-12-14' }).kind === 'none'],
    ['개인정보 전체 JSON 무노출', () => !JSON.stringify(ag.ask('내 학번 2023123456이고 전화 010-1234-5678인데 휴학 신청 알려줘', { today: '2026-12-14' })).match(/2023123456|1234-5678/)],
    ['P13 의문어 꼬리 1: 어학연수 일정은 언제나와>>?', () => { const r = ag.ask('어학연수 일정은 언제나와>>?', { today: '2026-12-16' }); return r.kind !== 'none' && r.cards && r.cards.length > 0 && /어학연수/.test(r.cards[0].title); }],
    ['P13 의문어 꼬리 2: 장학금 며칠까지', () => { const r = ag.ask('장학금 며칠까지', { today: '2026-12-16' }); return r.kind !== 'none' && r.cards && r.cards.length > 0 && /장학/.test(r.cards[0].title); }],
    ['P13 의문어 꼬리 3: 장학금 몇월 몇일이야', () => { const r = ag.ask('장학금 몇월 몇일이야', { today: '2026-12-16' }); return r.kind !== 'none' && r.cards && r.cards.length > 0 && /장학/.test(r.cards[0].title); }],
    ['P13 의문어 꼬리 4: 기숙사 일정은 언제쯤 나와', () => { const r = ag.ask('기숙사 일정은 언제쯤 나와', { today: '2026-12-16' }); return r.kind !== 'none' && r.cards && r.cards.length > 0 && /기숙사|생활관/.test(r.cards[0].title); }],
    ['P13 고유 복합어 보존: 학사 일정 알려줘', () => { const r = ag.ask('학사 일정 알려줘', { today: '2026-12-16' }); return r.kind !== 'none' && r.cards && r.cards.length > 0 && /학사\s*일정/.test(r.cards[0].title); }],
    ['P12 결합 붙임 1: 일반공지+일주일안+공모전', () => { const r = ag.ask('일반공지에서일주일안에마감되는공모전알려줘', { today: '2026-12-14', hm: '14:00' }); return r.kind === 'list' && (r.cards || []).some(c => c.id === 'n11579'); }],
    ['P12 결합 붙임 2: 일반공지+일주일안+장학금', () => { const r = ag.ask('일반공지에서일주일안에마감되는장학금알려줘', { today: '2026-12-14', hm: '14:00' }); return r.kind === 'list' && (r.cards || []).some(c => c.id === 'n11582'); }],
    ['P12 결합 붙임 3: 학사공지+이번주마감되는+휴학(주제 비오염)', () => { const r = ag.ask('학사공지에서이번주마감되는휴학알려줘', { today: '2026-12-14', hm: '14:00' }); return r.intent.board === '학사공지' && r.intent.win === 'week' && r.intent.topic === '휴학'; }],
    ['P12 결합 붙임 4: 3일안에끝나는+특강(나는 비잔류)', () => { const r = ag.ask('일반공지에서3일안에끝나는특강알려줘', { today: '2026-12-14', hm: '14:00' }); return r.intent.board === '일반공지' && r.intent.win === 'd:3' && r.intent.topic === '특강'; }],
  ];
  let up = 0, uf = 0;
  for (const [name, fn] of units) {
    let ok = false;
    try { ok = !!fn(); } catch (e) { ok = false; }
    if (ok) up++;
    else { uf++; console.log('  FAIL  [단위] ' + name); }
  }
  return { up, uf };
}

function runSuite() {
  const seed = +(process.env.TAX_SEED || 20261215);
  const perType = +(process.env.TAX_PER_TYPE || (process.env.FAST === '1' ? 25 : 100));
  const items = generateTaxonomy({ seed, perType });
  const stats = new Map();
  let pass = 0, fail = 0;

  for (const item of items) {
    let st = stats.get(item.type);
    if (!st) {
      st = { type: item.type, name: item.typeName, n: 0, fail: 0, reasons: new Map(), sample: '' };
      stats.set(item.type, st);
    }
    st.n++;
    const err = verifyItem(item);
    if (!err) {
      pass++;
    } else {
      fail++;
      st.fail++;
      st.reasons.set(err.split(':')[0], (st.reasons.get(err.split(':')[0]) || 0) + 1);
      if (!st.sample) st.sample = `[${item.today}] "${item.q}" -> ${err}`;
    }
  }

  if (process.env.TAX_AUDIT === '1') {
    console.log(`P3 질문 유형 일반화 레드팀 측정: 총 ${items.length}문항 (통과 ${pass}, 위반 ${fail}, 전체 위반율 ${(100 * fail / items.length).toFixed(2)}%)`);
    console.log('| 유형 | 이름 | n | 위반 건수 | 위반율 | Wilson 95% CI | 대표 원인 / 표본 |');
    console.log('|---|---|---:|---:|---:|---|---|');
    const arr = [...stats.values()].sort((a, b) => b.fail - a.fail || a.type.localeCompare(b.type));
    for (const s of arr) {
      const [lo, hi] = wilson95(s.fail, s.n);
      const topReason = [...s.reasons.entries()].sort((a, b) => b[1] - a[1])[0];
      console.log(`| ${s.type} | ${s.name} | ${s.n} | ${s.fail} | ${(100 * s.fail / s.n).toFixed(1)}% | [${(100 * lo).toFixed(1)}%, ${(100 * hi).toFixed(1)}%] | ${topReason ? topReason[0] + ' (' + topReason[1] + '건)' : '-'} |`);
      if (s.sample && process.env.VERBOSE === '1') console.log('   예시:', s.sample);
    }
    return;
  }

  if (fail > 0) {
    for (const s of stats.values()) {
      if (s.fail > 0) console.log(`  FAIL  ${s.type} ${s.name}: ${s.fail}/${s.n} 위반 :: ${s.sample}`);
    }
  }
  const u = runUnitChecks();
  pass += u.up; fail += u.uf;
  console.log(`SUMMARY taxonomy_test pass=${pass} fail=${fail} xfail=0 xpass=0`);
  process.exitCode = fail ? 1 : 0;
}

runSuite();

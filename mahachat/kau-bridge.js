/* KAU 30 University AI Counseling UI/UX Lab · Shared Runtime Bridge (window.KauLab)
 * Preserves 100% of Round 1 KauLab contract and adds higher-education academic counseling
 * helpers backed by real DATA.contacts (33 KAU offices) and DATA.menus (209 KAU menus).
 */
(function (root) {
  'use strict';

  const STARTERS = [
    '일반공지에서 일주일 안에 마감되는 공모전이나 장학금 알려줘',
    '어학연수 일정은 언제나와?',
    '학사공지에서 지금 신청할 수 있는 것 알려줘',
    '휴학 신청은 언제까지 하면 돼?',
  ];

  const COUNSELING_CATEGORIES = [
    {
      id: 'leave',
      label: '휴·복학',
      sub: '일반·군휴학, 복학 및 재입학 일정',
      query: '휴학 신청은 언제까지 하면 돼?',
    },
    {
      id: 'course',
      label: '수강·계절학기',
      sub: '수강신청·변경, 학사공지 신청 중 항목',
      query: '학사공지에서 지금 신청할 수 있는 것 알려줘',
    },
    {
      id: 'scholarship',
      label: '장학·학자금',
      sub: '교내·교외 장학금 및 마감 임박 안내',
      query: '일반공지에서 일주일 안에 마감되는 공모전이나 장학금 알려줘',
    },
    {
      id: 'graduation',
      label: '졸업·학점',
      sub: '복수·부전공, 마이크로디그리, 졸업인증',
      query: '복수전공이나 졸업인증 신청 일정 알려줘',
    },
    {
      id: 'global',
      label: '국제교류·어학연수',
      sub: '동·하계 해외 어학연수 및 파견 프로그램',
      query: '어학연수 일정은 언제나와?',
    },
    {
      id: 'contest',
      label: '공모전·비교과',
      sub: 'AI·창업 경진대회 및 역량 비교과 모집',
      query: '일반공지에서 지금 신청할 수 있는 공모전 알려줘',
    },
    {
      id: 'event',
      label: '행사·특강',
      sub: '캠퍼스 설명회, 취업·진로 특강 및 프로그램',
      query: '일반공지에서 지금 신청 가능한 특강이나 프로그램 알려줘',
    },
    {
      id: 'office',
      label: '증명서·부서연락처',
      sub: '행정팀 직통 번호 및 증명서 발급 안내',
      query: '교무팀 전화번호 알려줘',
    },
  ];

  const TOP_FAQS = [
    '일반공지에서 일주일 안에 마감되는 공모전이나 장학금 알려줘',
    '어학연수 일정은 언제나와?',
    '학사공지에서 지금 신청할 수 있는 것 알려줘',
    '휴학 신청은 언제까지 하면 돼?',
    '복수전공이나 부전공 신청 변경 기간 알려줘',
    '학생지원팀 전화번호 알려줘',
  ];

  const DEFAULT_CONTACT = {
    dept: '한국항공대학교 학사·대표안내',
    phone: '02-300-0114',
    tel: '02-300-0114',
    url: 'https://www.kau.ac.kr',
    note: '대학기구 및 학사·행정 종합 대표 안내 (평일 09:00~17:30)',
  };

  const OFFICE_URLS = {
    '교무팀': 'https://kau.ac.kr/kaulife/schedule.php',
    '학생지원팀': 'https://kau.ac.kr/kaulife/onschol.php',
    '국제교류팀': 'https://college.kau.ac.kr/web/index.do?siteFlag=diekor_www',
    '국제교류원': 'https://college.kau.ac.kr/web/index.do?siteFlag=diekor_www',
    '국제교류처': 'https://college.kau.ac.kr/web/index.do?siteFlag=diekor_www',
    '대학일자리플러스센터': 'https://career.kau.ac.kr/',
    '대학일자리센터': 'https://career.kau.ac.kr/',
    '현장실습지원센터': 'https://wess.kau.ac.kr/',
    '미래교육혁신원': 'https://ctl.kau.ac.kr/',
    '교수학습센터': 'https://ctl.kau.ac.kr/',
    '학술정보관': 'https://lib.kau.ac.kr/',
    '중앙도서관': 'https://lib.kau.ac.kr/',
    '입학관리팀': 'https://ibhak.kau.ac.kr/',
    '재무팀': 'https://kau.ac.kr/kaulife/regresearch.php',
    '전산정보전략팀': 'https://nportal.kau.ac.kr/',
    '항공드론사업단': 'https://kau.ac.kr/intro/org.php',
    '첨단분야 혁신융합대학사업단': 'https://kau.ac.kr/intro/org.php',
    '대학원': 'https://grad.kau.ac.kr/',
    '항공경영대학원': 'https://gradbus.kau.ac.kr/',
    '비행교육원': 'https://ftc.kau.ac.kr/',
    '생활관': 'https://kau.ac.kr/intro/org.php',
    '인권센터': 'https://kau.ac.kr/intro/org.php',
    '예비군대대': 'https://kau.ac.kr/kaulife/army.php',
  };

  const ADVISOR_TOPIC_RULES = [
    { re: /휴학|복학|재입학|제적|자퇴|학적|증명서/, dept: '교무팀', hint: '학적·증명서' },
    { re: /졸업|졸업인증|조기졸업|학위/, dept: '교무팀', hint: '졸업' },
    { re: /수강|계절학기|수업|성적|시험|폐강|재수강|복수전공|부전공|다전공|전과|학점|학사공지|학사일정/, dept: '교무팀', hint: '수업' },
    { re: /장학|국가장학|학자금|대출|근로|동아리|학생회|봉사|학생증|장학\/대출공지/, dept: '학생지원팀', hint: '장학' },
    { re: /어학연수|교환학생|유학|국제|해외|산동|외국인|아웃바운드|단기과정/, dept: '국제교류팀', hint: '아웃바운드' },
    { re: /공모전|경진대회|빌더스|ai|비교과|학습|튜터링|멘토링/, dept: '미래교육혁신원', hint: '프로그램' },
    { re: /공모전|장학|비교과|일반공지/, dept: '학생지원팀', hint: '비교과' },
    { re: /취업|창업|진로|채용|인턴|리크루팅|일자리/, dept: '대학일자리플러스센터', hint: '취·창업' },
    { re: /현장실습/, dept: '현장실습지원센터', hint: '현장실습' },
    { re: /드론|마이크로디그리|혁신융합/, dept: '항공드론사업단', hint: '교과운영' },
    { re: /등록금|분할|납부|환불/, dept: '재무팀', hint: '등록금' },
    { re: /기숙사|생활관|은익관|관생/, dept: '생활관', hint: '생활관' },
    { re: /입학|수시|정시|편입|모집요강/, dept: '입학관리팀', hint: '모집요강' },
    { re: /도서관|열람실|도서|대출\/반납|논문/, dept: '학술정보관', hint: '열람' },
    { re: /예비군|병무|병사|군휴학/, dept: '예비군대대', hint: '예비군' },
    { re: /포털|종합정보|로그인|lxp|전산|아이디/, dept: '전산정보전략팀', hint: '종합정보시스템' },
    { re: /대학원|석사|박사/, dept: '대학원', hint: '학적' },
    { re: /비행|조종|시뮬레이터/, dept: '비행교육원', hint: '비행' },
    { re: /심리|인권|성평등|고충/, dept: '인권센터', hint: '상담' },
  ];

  const MENU_TOPIC_SYNONYMS = [
    { re: /휴학|복학|휴복학/, terms: ['휴복학', '학적', '종합정보시스템'] },
    { re: /재입학|제적|자퇴/, terms: ['재입학 및 제적', '학적'] },
    { re: /수강|계절학기|수업|학사공지/, terms: ['수강신청', '학사일정', '학사공지', '수강지도 상담'] },
    { re: /복수전공|부전공|다전공|전과|마이크로디그리/, terms: ['복수전공신청', '부전공신청', '다전공 및 전과', '전과신청'] },
    { re: /졸업|학점/, terms: ['졸업 인증', '졸업 개요', '교과목체계도'] },
    { re: /장학|학자금|대출|국장/, terms: ['교내장학금', '교외장학금', '장학/대출공지'] },
    { re: /어학연수|교환학생|국제|해외/, terms: ['국제교류학부', '일반공지', '학사일정'] },
    { re: /공모전|경진대회|비교과|일반공지/, terms: ['일반공지', '역량관리시스템', '행사공지'] },
    { re: /증명서|발급|성적증명|재학증명/, terms: ['각종 증명서 발급', '각종서식안내', '종합정보시스템'] },
    { re: /등록금|분할|환불/, terms: ['재학생 및 연구등록 안내', '분할신청 안내', '등록금환불 안내'] },
    { re: /취업|창업|인턴|채용|현장실습/, terms: ['대학일자리플러스센터', '취업공지', '현장실습'] },
    { re: /기숙사|생활관|은익관/, terms: ['생활관(은익관)안내', '하숙 및 주거'] },
    { re: /도서관|열람실|책/, terms: ['학술정보관(도서관)'] },
    { re: /전화|연락처|부서|행정실|팀/, terms: ['대학기구', '고객의 소리(VOC)'] },
    { re: /규정|학칙|요람/, terms: ['대학규정', '국문요람'] },
  ];

  const AVATAR_URL = '../assets/maha_avatar.png';
  const FAVICON_URL = '../assets/maha_favicon.png';
  const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const HM_RE = /^\d{2}:\d{2}$/;
  const SAFE_KAU_URL_RE = /^https?:\/\/([a-z0-9-]+\.)*kau\.(ac\.)?kr(\/[^\u0000-\u001f\u007f]*)?$/i;

  let currentAsof = '2026-12-14';
  let currentHm = '14:00';
  let loadedCtx = null;
  let initInflight = null;

  function parseSearch() {
    try {
      if (typeof location !== 'undefined' && location.search) {
        return new URLSearchParams(location.search);
      }
    } catch (e) { /* ignore */ }
    return new URLSearchParams('');
  }

  function readAutoQuery() {
    const qs = parseSearch();
    const aq = (qs.get('autoq') || qs.get('q') || '').trim();
    return aq || null;
  }

  function setBodyAttr(key, val) {
    if (typeof document !== 'undefined' && document.body && document.body.dataset) {
      document.body.dataset[key] = val;
    } else if (typeof document !== 'undefined') {
      document.addEventListener('DOMContentLoaded', function () {
        if (document.body && document.body.dataset) document.body.dataset[key] = val;
      }, { once: true });
    }
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(u) {
    return SAFE_KAU_URL_RE.test(u || '') ? u : '';
  }

  function extractQueryText(input) {
    if (!input) return '';
    if (typeof input === 'string') return input;
    if (typeof input === 'object') {
      const parts = [input.q, input.query, input.dept, input.board, input.title];
      if (Array.isArray(input.cards)) {
        input.cards.slice(0, 3).forEach(function (c) {
          if (c) parts.push(c.dept, c.board, c.title);
        });
      }
      return parts.filter(Boolean).join(' ');
    }
    return String(input);
  }

  function tokenizeKorean(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/[^가-힣a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .map(function (w) { return w.replace(/(에서|에게|으로|이란|이랑|하고|이나|부터|까지|알려줘|알려|언제|어디|무엇|은|는|이|가|을|를|의|에|도|만)$/, ''); })
      .filter(function (w) { return w.length >= 2; });
  }

  function buildContactRecord(deptKey, entry, tokens, hintWord) {
    const rows = (entry && Array.isArray(entry.rows)) ? entry.rows : [];
    if (!rows.length) return null;
    let bestRow = rows[0];
    let bestRowScore = -1;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const work = String(r[2] || '');
      let sc = 0;
      if (hintWord && work.indexOf(hintWord) >= 0) sc += 5;
      for (let t = 0; t < tokens.length; t++) {
        if (work.toLowerCase().indexOf(tokens[t]) >= 0) sc += 3;
      }
      if (sc > bestRowScore) {
        bestRowScore = sc;
        bestRow = r;
      }
    }
    const phone = String(bestRow[1] || '02-300-0114').trim();
    const workNote = String(bestRow[2] || '').replace(/\s+/g, ' ').trim();
    const org = entry.org && entry.org !== deptKey ? entry.org + ' · ' : '';
    const note = (org + (workNote && workNote !== '-' ? workNote : (deptKey + ' 학사·행정 상담'))).slice(0, 90);
    const url = OFFICE_URLS[deptKey] || 'https://kau.ac.kr/intro/org.php';
    return {
      dept: deptKey,
      org: entry.org || deptKey,
      phone: phone,
      tel: phone,
      role: String(bestRow[0] || '담당자'),
      url: url,
      note: note,
    };
  }

  function matchAdvisorContacts(queryOrBoard) {
    const contacts = loadedCtx && loadedCtx.DATA && loadedCtx.DATA.contacts;
    if (!contacts || typeof contacts !== 'object' || Array.isArray(contacts)) {
      return [Object.assign({}, DEFAULT_CONTACT)];
    }

    const raw = extractQueryText(queryOrBoard).trim();
    const lower = raw.toLowerCase();
    const compact = lower.replace(/\s+/g, '');
    const tokens = tokenizeKorean(raw);

    const scores = new Map();
    const hints = new Map();
    const bump = function (deptKey, pts, hint) {
      if (!contacts[deptKey]) return;
      scores.set(deptKey, (scores.get(deptKey) || 0) + pts);
      if (hint && !hints.has(deptKey)) hints.set(deptKey, hint);
    };

    const allKeys = Object.keys(contacts);
    for (let i = 0; i < allKeys.length; i++) {
      const k = allKeys[i];
      const kc = k.toLowerCase().replace(/\s+/g, '');
      if (kc && compact.indexOf(kc) >= 0) {
        bump(k, 30, '');
      }
      const entry = contacts[k];
      if (entry && Array.isArray(entry.rows) && tokens.length) {
        let rowHits = 0;
        for (let r = 0; r < entry.rows.length; r++) {
          const w = String(entry.rows[r][2] || '').toLowerCase();
          for (let t = 0; t < tokens.length; t++) {
            if (w.indexOf(tokens[t]) >= 0) rowHits += 2;
          }
        }
        if (rowHits > 0) bump(k, Math.min(12, rowHits), '');
      }
    }

    for (let i = 0; i < ADVISOR_TOPIC_RULES.length; i++) {
      const rule = ADVISOR_TOPIC_RULES[i];
      if (rule.re.test(lower)) {
        bump(rule.dept, 18 - Math.min(8, i * 0.3), rule.hint);
      }
    }

    const ranked = Array.from(scores.entries())
      .sort(function (a, b) { return b[1] - a[1]; })
      .map(function (pair) {
        const k = pair[0];
        return buildContactRecord(k, contacts[k], tokens, hints.get(k) || '');
      })
      .filter(Boolean);

    const out = [];
    const seenSig = new Set();
    for (let i = 0; i < ranked.length && out.length < 3; i++) {
      const item = ranked[i];
      const sig = (item.org || item.dept) + '|' + item.phone;
      if (seenSig.has(sig)) continue;
      seenSig.add(sig);
      out.push(item);
    }

    if (!out.length) {
      if (contacts['교무팀'] && contacts['학생지원팀']) {
        const c1 = buildContactRecord('교무팀', contacts['교무팀'], tokens, '수업');
        const c2 = buildContactRecord('학생지원팀', contacts['학생지원팀'], tokens, '장학');
        if (c1) out.push(c1);
        if (c2) out.push(c2);
      }
      out.push(Object.assign({}, DEFAULT_CONTACT));
    }
    return out.slice(0, 3);
  }

  function matchPortalMenus(queryText) {
    const menus = loadedCtx && loadedCtx.DATA && loadedCtx.DATA.menus;
    if (!Array.isArray(menus) || !menus.length) return [];
    const raw = extractQueryText(queryText).trim();
    if (!raw) return [];

    const lower = raw.toLowerCase();
    const tokens = tokenizeKorean(raw);
    const boostTerms = [];
    for (let i = 0; i < MENU_TOPIC_SYNONYMS.length; i++) {
      if (MENU_TOPIC_SYNONYMS[i].re.test(lower)) {
        Array.prototype.push.apply(boostTerms, MENU_TOPIC_SYNONYMS[i].terms);
      }
    }

    const scored = [];
    for (let i = 0; i < menus.length; i++) {
      const m = menus[i];
      if (!m || !m.title || !m.url) continue;
      if (!SAFE_KAU_URL_RE.test(m.url)) continue;
      const tLow = String(m.title).toLowerCase();
      const pLow = String(m.path || '').toLowerCase();
      let sc = 0;

      for (let b = 0; b < boostTerms.length; b++) {
        const bt = boostTerms[b].toLowerCase();
        if (tLow === bt) sc += 24 - b;
        else if (tLow.indexOf(bt) >= 0) sc += 14;
        else if (pLow.indexOf(bt) >= 0) sc += 7;
      }

      for (let k = 0; k < tokens.length; k++) {
        const tk = tokens[k];
        if (tLow === tk) sc += 18;
        else if (tLow.indexOf(tk) >= 0) sc += 10;
        else if (pLow.indexOf(tk) >= 0) sc += 4;
      }

      if (sc > 0) {
        if (m.url.indexOf('https://') === 0) sc += 0.5;
        scored.push({ m: m, sc: sc });
      }
    }

    scored.sort(function (a, b) { return b.sc - a.sc; });
    const out = [];
    const seenUrl = new Set();
    for (let i = 0; i < scored.length && out.length < 3; i++) {
      const m = scored[i].m;
      if (seenUrl.has(m.url)) continue;
      seenUrl.add(m.url);
      out.push({
        title: String(m.title),
        path: String(m.path || m.title),
        url: String(m.url),
      });
    }
    return out;
  }

  function decorateCard(c, asOf, asOfTime) {
    if (!c || typeof c !== 'object') return c;
    if (!Array.isArray(c.evidence)) c.evidence = [];
    if (!Array.isArray(c.flags)) c.flags = [];
    if (!Array.isArray(c.attachments)) c.attachments = [];
    if (!c.status) c.status = { state: 'unknown', label: '확인 필요', days: null };
    if (c.kind === 'menu' || (c.status && c.status.state === 'result')) {
      c._endIso = null;
      c._startIso = null;
      return c;
    }
    if (c.period && (c.period.endISO || c.period.startISO)) {
      c._endIso = c.period.endISO || null;
      c._startIso = c.period.startISO || null;
      return c;
    }
    if (loadedCtx && loadedCtx.agent && loadedCtx.agent.byId && root.KauAgent && c.id) {
      const d = loadedCtx.agent.byId.get(c.id);
      if (d) {
        const st = root.KauAgent.statusAt(d, asOf || currentAsof, asOfTime || currentHm);
        c._endIso = st && st.period && st.period.end ? st.period.end : null;
        c._startIso = st && st.period && st.period.start ? st.period.start : null;
      }
    }
    return c;
  }

  function icsFor(card) {
    if (!card) return null;
    const A = root.KauAgent;
    let endIso = card._endIso || null;
    if (!endIso && loadedCtx && loadedCtx.agent && loadedCtx.agent.byId && A && card.id) {
      const d = loadedCtx.agent.byId.get(card.id);
      if (d) {
        const st = A.statusAt(d, currentAsof, currentHm);
        endIso = st && st.period && st.period.end ? st.period.end : null;
      }
    }
    const p = card.period;
    if (!p || !endIso || !A) return null;

    const dateStr = function (s) { return String(s).replace(/-/g, ''); };
    const icsText = function (v) { return String(v == null ? '' : v).replace(/[,;\u0000-\u001f\u007f\u0085\u2028\u2029]+/g, ' '); };
    const icsRaw = function (v) { return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f\u0085\u2028\u2029]+/g, ''); };

    const next = A.fromNum(A.dnum(endIso) + 1);
    const uid = String(card.id || '').replace(/[^A-Za-z0-9_-]/g, '') || 'item';
    const cu = safeUrl(icsRaw(card.url));
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//KAU Notice Helper//KO',
      'BEGIN:VEVENT',
      'UID:' + uid + '-' + dateStr(endIso) + '@kau-notice-helper',
      'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
      'DTSTART;VALUE=DATE:' + dateStr(endIso),
      'DTEND;VALUE=DATE:' + dateStr(next),
      'SUMMARY:' + icsText('[신청 마감] ' + (card.title || '')).slice(0, 120),
      'DESCRIPTION:' + icsText('신청기간 ' + (p.text || '') + (cu ? ' 원문 ' + cu : '')),
      'URL:' + (cu || 'https://kau.ac.kr/'),
      'END:VEVENT',
      'END:VCALENDAR',
    ];
    return lines.join('\r\n');
  }

  function downloadIcs(card) {
    const txt = icsFor(card);
    if (!txt || typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
      return false;
    }
    const fid = String((card && card.id) || '').replace(/[^A-Za-z0-9_-]/g, '') || 'item';
    const blobUrl = URL.createObjectURL(new Blob([txt], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = 'kau-deadline-' + fid + '.ics';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (typeof URL.revokeObjectURL === 'function') {
      setTimeout(function () { URL.revokeObjectURL(blobUrl); }, 1000);
    }
    return true;
  }

  async function init(opt) {
    opt = opt || {};
    const qs = parseSearch();
    const urlAsof = qs.get('asof') || '';
    const urlHm = qs.get('hm') || '';
    const fallbackAsof = ISO_DATE_RE.test(opt.defaultAsof || '') ? opt.defaultAsof : '2026-12-14';
    const fallbackHm = HM_RE.test(opt.defaultHm || '') ? opt.defaultHm : '14:00';

    currentAsof = ISO_DATE_RE.test(urlAsof) ? urlAsof : fallbackAsof;
    currentHm = HM_RE.test(urlHm) ? urlHm : fallbackHm;
    api.autoQuery = readAutoQuery();

    if (!root.KauAgent || !root.KauData) {
      throw new Error('KauAgent / KauData scripts must be loaded before KauLab.init()');
    }

    const base = opt.base || '../data/';
    if (!loadedCtx || opt.forceReload) {
      if (!initInflight || opt.forceReload) {
        initInflight = root.KauData.init({
          A: root.KauAgent,
          base: base,
          now: currentAsof,
          fetch: opt.fetch,
        }).then(function (ctx) {
          loadedCtx = ctx;
          return ctx;
        }).finally(function () {
          initInflight = null;
        });
      }
      await initInflight;
    }

    const DATA = loadedCtx.DATA;
    setBodyAttr('kauBusy', '0');
    setBodyAttr('kauReady', '1');

    return {
      ready: true,
      asof: currentAsof,
      hm: currentHm,
      autoQuery: api.autoQuery,
      meta: {
        totalDocs: DATA && DATA.corpus && Array.isArray(DATA.corpus.docs) ? DATA.corpus.docs.length : 0,
        withBody: DATA && DATA.corpus && DATA.corpus.meta ? DATA.corpus.meta.with_body : 0,
        lastCrawl: DATA && DATA.corpus && DATA.corpus.meta ? DATA.corpus.meta.last_crawl : '',
        offices: DATA && DATA.contacts ? Object.keys(DATA.contacts).length : 0,
        menus: DATA && Array.isArray(DATA.menus) ? DATA.menus.length : 0,
      },
      starters: STARTERS.slice(),
      categories: COUNSELING_CATEGORIES.slice(),
      topFaqs: TOP_FAQS.slice(),
    };
  }

  async function ask(queryText, opt) {
    opt = opt || {};
    if (!loadedCtx) {
      await init();
    }
    const today = ISO_DATE_RE.test(opt.today || '')
      ? opt.today
      : (ISO_DATE_RE.test(opt.asof || '') ? opt.asof : currentAsof);
    const hm = HM_RE.test(opt.hm || '') ? opt.hm : currentHm;

    setBodyAttr('kauBusy', '1');
    try {
      const askOpt = {
        today: today,
        hm: hm,
      };
      if (opt.prev && typeof opt.prev === 'object' && opt.prev.id) {
        askOpt.prev = { id: String(opt.prev.id) };
      }
      const r = await loadedCtx.agent.askLazy(String(queryText == null ? '' : queryText), askOpt);

      const asOf = r.asOf || today;
      const asOfTime = r.asOfTime || hm;
      const cards = Array.isArray(r.cards) ? r.cards.map(function (c) { return decorateCard(c, asOf, asOfTime); }) : [];
      const near = Array.isArray(r.near) ? r.near.map(function (c) { return decorateCard(c, asOf, asOfTime); }) : [];
      const unknown = Array.isArray(r.unknown) ? r.unknown.map(function (c) { return decorateCard(c, asOf, asOfTime); }) : [];
      const external = Array.isArray(r.external) ? r.external.map(function (c) { return decorateCard(c, asOf, asOfTime); }) : [];
      const bestOther = r.bestOther ? decorateCard(r.bestOther, asOf, asOfTime) : null;

      let answer = r.answer || '';
      if ((r.kind === 'found' || r.kind === 'near') && !r.noOpen && cards[0] && cards[0].kind !== 'menu') {
        const top = cards[0];
        const facets = (r.intent && Array.isArray(r.intent.facets)) ? r.intent.facets : [];
        if (facets.indexOf('when') >= 0 && root.KauAgent) {
          const dayLabel = root.KauAgent.fmt(asOf, asOf);
          const detail = (top.period && top.status && top.status.state !== 'result')
            ? '신청기간: ' + top.period.text + '. 기준일(' + dayLabel + ')로 계산하면 “' + top.status.label + '”이에요.'
            : '이 공지 본문에서 신청기간을 읽지 못했어요. 원문과 첨부를 확인해 주세요.';
          if (answer.indexOf('신청기간') < 0) {
            answer = (answer ? answer + ' ' : '') + detail;
          }
        }
      }

      const advisorContacts = matchAdvisorContacts({ q: queryText, cards: cards });
      const portalMenus = matchPortalMenus(queryText);

      return Object.assign({}, r, {
        kind: r.kind || 'none',
        q: r.q != null ? r.q : String(queryText || ''),
        answer: answer,
        asOf: asOf,
        asOfTime: asOfTime,
        cards: cards,
        near: near,
        unknown: unknown,
        external: external,
        bestOther: bestOther,
        window: r.window || null,
        trace: Array.isArray(r.trace) ? r.trace : [],
        contacts: Array.isArray(r.contacts) ? r.contacts : [],
        rows: Array.isArray(r.rows) ? r.rows : [],
        dept: r.dept || '',
        fresh: r.fresh || null,
        advisorContacts: advisorContacts,
        portalMenus: portalMenus,
      });
    } finally {
      setBodyAttr('kauBusy', '0');
    }
  }

  function setAsof(dateStr, hmStr) {
    if (ISO_DATE_RE.test(dateStr || '')) currentAsof = dateStr;
    if (HM_RE.test(hmStr || '')) currentHm = hmStr;
    return { asof: currentAsof, hm: currentHm };
  }

  function getAsof() {
    return { asof: currentAsof, hm: currentHm };
  }

  const api = {
    avatarUrl: AVATAR_URL,
    faviconUrl: FAVICON_URL,
    STARTERS: STARTERS,
    COUNSELING_CATEGORIES: COUNSELING_CATEGORIES,
    TOP_FAQS: TOP_FAQS,
    autoQuery: readAutoQuery(),
    init: init,
    ask: ask,
    setAsof: setAsof,
    getAsof: getAsof,
    downloadIcs: downloadIcs,
    icsFor: icsFor,
    escapeHtml: escapeHtml,
    safeUrl: safeUrl,
    matchAdvisorContacts: matchAdvisorContacts,
    matchPortalMenus: matchPortalMenus,
    get asof() { return currentAsof; },
    get hm() { return currentHm; },
    getData: function () { return loadedCtx ? loadedCtx.DATA : null; },
    getAgent: function () { return loadedCtx ? loadedCtx.agent : null; },
  };

  root.KauLab = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : this));

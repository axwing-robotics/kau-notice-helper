/* KAU 공지 도우미 화면. 모든 글자는 textContent로만 넣는다(공지 본문 속 HTML·명령문이 실행되지 않게). */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const A = window.KauAgent;
  const qs = new URLSearchParams(location.search);
  const OVERRIDE = /^\d{4}-\d{2}-\d{2}$/.test(qs.get('asof') || '') ? qs.get('asof') : '';
  const OVERRIDE_HM = /^\d{2}:\d{2}$/.test(qs.get('hm') || '') ? qs.get('hm') : '12:00';
  const MAX_Q = 300; // 질문 길이 상한. 입력창 maxlength, 예시 버튼, 주소의 ?q= 모두 같은 값으로 자른다
  let agent = null, DATA = null, busy = false;

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) for (const k of Object.keys(attrs)) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v; else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
    return el;
  }
  const safeUrl = u => /^https:\/\/(www\.)?kau\.ac\.kr\/[^\u0000-\u001f\u007f]*$/.test(u || '') ? u : '';
  const fmtDay = s => A.fmt(s, s);
  const nowInfo = () => OVERRIDE ? { date: OVERRIDE, hm: OVERRIDE_HM } : A.kstNow();

  // ───────── 데이터 불러오기 ─────────
  async function load() {
    // 데이터 모양(full: corpus.json 한 파일, slim: corpus_index.json + 지연 로딩 근거 파일)은 data_loader.js가 맡는다
    const L = await window.KauData.init({ A, base: 'data/', now: nowInfo().date });
    DATA = L.DATA; agent = L.agent;
  }

  // ───────── 상단 신선도 ─────────
  function renderFresh() {
    const el = $('#fresh'); el.textContent = '';
    const n = nowInfo(), m = DATA.corpus.meta;
    const lc = m.last_crawl ? new Date(m.last_crawl) : null;
    const lcs = lc ? lc.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '기록 없음';
    el.append('기준일 ', h('b', { text: fmtDay(n.date) }), ' · 본문을 읽은 공지 ', h('b', { text: m.with_body.toLocaleString('ko-KR') + '건' }), ' · 마지막 수집 ', h('b', { text: lcs }));
    if (OVERRIDE) el.append(h('span', { class: 'stale', text: '시험용: 기준일을 고정했어요(' + OVERRIDE + ' ' + OVERRIDE_HM + '). 주소의 asof 값을 지우면 오늘 날짜로 돌아가요.' }));
    else if (lc) {
      const hrs = (Date.now() - lc.getTime()) / 3.6e6;
      if (hrs > 36) el.append(h('span', { class: 'stale', text: '마지막 수집이 ' + (hrs >= 48 ? Math.floor(hrs / 24) + '일' : Math.floor(hrs) + '시간') + ' 전이에요. 그 뒤에 올라온 공지는 빠졌을 수 있고, 신청 상태는 오늘 날짜로 다시 계산했어요.' }));
    }
    if (window.KauRefresh) window.KauRefresh.decorate(el);   // 자동 갱신의 '마지막 확인' 시각(서버가 되면)
    syncBars();
  }
  function syncBars() {
    const rootStyle = document.documentElement && document.documentElement.style;
    if (!rootStyle || typeof rootStyle.setProperty !== 'function') return;
    const topEl = $('.top'), askEl = $('#ask');
    if (topEl && topEl.offsetHeight) rootStyle.setProperty('--top-h', (topEl.offsetHeight + 16) + 'px');
    if (askEl && askEl.offsetHeight) rootStyle.setProperty('--ask-h', (askEl.offsetHeight + 16) + 'px');
  }

  // ───────── 시작 질문 ─────────
  const STARTERS = ['학사공지에서 지금 신청할 수 있는 것 알려줘', '일반공지에서 이번 주 마감인 것 알려줘', '휴학 신청은 언제까지 하면 돼?', '창업동아리 만들고 싶은데 어디서 신청해?'];
  function renderStarters() {
    const ul = $('#starters');
    for (const q of STARTERS) ul.append(h('li', null, h('button', { type: 'button', text: q, onclick: () => submit(q) })));
  }

  // ───────── 달력 파일 ─────────
  function icsFor(c) {
    const p = c.period; if (!p) return null;
    const dateStr = (s) => s.replace(/-/g, '');
    // 달력 파일은 줄 단위 형식이라 제목·원문 주소에 줄바꿈(CR, LF)이나 제어 문자가 있으면 줄을 끼워 넣을 수 있다. 모두 공백으로 바꾼다
    const icsText = (v) => String(v == null ? '' : v).replace(/[,;\u0000-\u001f\u007f\u0085\u2028\u2029]+/g, ' ');
    const icsRaw = (v) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f\u0085\u2028\u2029]+/g, '');
    const day = c._endIso || null; if (!day) return null;
    const next = A.fromNum(A.dnum(day) + 1);
    const uid = String(c.id || '').replace(/[^A-Za-z0-9_-]/g, '') || 'item';
    const cu = safeUrl(icsRaw(c.url));
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//KAU Notice Helper//KO', 'BEGIN:VEVENT', 'UID:' + uid + '-' + dateStr(day) + '@kau-notice-helper',
      'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z', 'DTSTART;VALUE=DATE:' + dateStr(day), 'DTEND;VALUE=DATE:' + dateStr(next),
      'SUMMARY:' + icsText('[신청 마감] ' + c.title).slice(0, 120), 'DESCRIPTION:' + icsText('신청기간 ' + p.text + (cu ? ' 원문 ' + cu : '')), 'URL:' + (cu || 'https://kau.ac.kr/'), 'END:VEVENT', 'END:VCALENDAR'];
    return L.join('\r\n');
  }
  function downloadIcs(c) {
    const txt = icsFor(c); if (!txt) return;
    const fid = String(c.id || '').replace(/[^A-Za-z0-9_-]/g, '') || 'item';
    const u = URL.createObjectURL(new Blob([txt], { type: 'text/calendar' }));
    const a = h('a', { href: u, download: 'kau-deadline-' + fid + '.ics' });
    document.body.append(a); a.click(); a.remove();
    if (typeof URL.revokeObjectURL === 'function') setTimeout(() => URL.revokeObjectURL(u), 1000);
  }

  // ───────── 카드 ─────────
  function stClass(c) {
    const s = c.status;
    if (s.state === 'open' && s.days != null && s.days <= 3) return 'st st-soon';
    return 'st st-' + s.state;
  }
  function cardEl(c, o) {
    o = o || {};
    const url = safeUrl(c.url);
    const el = h('li', { class: 'item' });
    el.append(h('h3', null, url ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', text: c.title }) : c.title));
    if (c.kind === 'menu') { el.append(h('p', { class: 'meta', text: '홈페이지 메뉴 · ' + (c.path || '') })); return el; }
    el.append(h('p', { class: 'meta', text: [c.board, '게시 ' + fmtDay(c.date), c.dept].filter(Boolean).join(' · ') }));
    if (c.organizer && c.scope === 'out') el.append(h('p', { class: 'meta', text: '주최: ' + c.organizer + ' (학교 밖 기관이 주최하고 학교 공지로 올라온 글)' }));
    else if (c.organizer) el.append(h('p', { class: 'meta', text: '주최: ' + c.organizer }));
    if (c.status.state !== 'na' && c.status.label) el.append(h('div', { class: stClass(c), text: c.status.label }));
    if (c.period && c.status.state !== 'result') {
      const row = h('p', { class: 'per' }, h('span', { class: 'k', text: c.status.state === 'event' ? '일시' : (c.period.label ? c.period.label.replace(/[\s:：]+$/, '') : '신청') }), c.period.text);
      el.append(row);
      if (c.otherPeriods && c.otherPeriods.length) el.append(h('p', { class: 'meta', text: '다른 구간: ' + c.otherPeriods.join(' / ') }));
    } else if (c.status.state === 'unknown') {
      el.append(h('p', { class: 'per', text: o.unknownNote || '공지에서 신청기간을 읽지 못했어요. 원문에서 확인해 주세요.' }));
    }
    if (c.evidence && c.evidence.length) {
      const ev = h('div', { class: 'ev' });
      for (const e of c.evidence) ev.append(h('p', { text: '“' + e.text + '”' }));
      ev.append(h('p', { class: 'src', text: c.fromImage ? '위 문장은 공지 이미지 속 글자를 AI가 읽어 옮긴 것이에요.' : '위 문장은 공지 본문에서 그대로 가져왔어요.' }));
      el.append(ev);
    } else if (c.period && c.period.src && o.showSrc !== false && c.status.state !== 'na') {
      const ev = h('div', { class: 'ev' }, h('p', { text: '“' + c.period.src + '”' }), h('p', { class: 'src', text: c.fromImage ? '날짜는 공지 이미지에서 AI가 읽은 이 줄이에요.' : '날짜는 공지 본문의 이 줄에서 읽었어요.' }));
      el.append(ev);
    }
    if (c.flags && c.flags.length) el.append(h('ul', { class: 'flags' }, c.flags.map(f => h('li', { text: f }))));
    if (c.history && c.history.length) {
      const hs = h('p', { class: 'hist' }, '지난 게시: ');
      c.history.forEach((x, i) => { const u = safeUrl(x.url); hs.append(u ? h('a', { href: u, target: '_blank', rel: 'noopener noreferrer', text: x.date }) : x.date); if (i < c.history.length - 1) hs.append(' · '); });
      el.append(hs);
    }
    const acts = h('div', { class: 'acts' });
    if (url) acts.append(h('a', { class: 'main', href: url, target: '_blank', rel: 'noopener noreferrer', text: '원문 열기' }));
    const atts = (c.attachments || []).filter(a => a && safeUrl(a.url));
    if (atts.length && o.att !== false) acts.append(h('a', { href: safeUrl(atts[0].url), target: '_blank', rel: 'noopener noreferrer', text: '첨부 ' + String(atts[0].ext || '').slice(0, 12).toUpperCase() + (atts.length > 1 ? ' 외 ' + (atts.length - 1) : '') }));
    if (c.period && (c.status.state === 'open' || c.status.state === 'upcoming')) {
      const end = c._endIso; if (end) acts.append(h('button', { type: 'button', text: '마감일 달력에 넣기', onclick: () => downloadIcs(c) }));
    }
    el.append(acts);
    return el;
  }

  // ───────── 답 렌더링 ─────────
  const KIND_TIME = { open: '지금 신청할 수 있는', soon: '마감이 가까운', upcoming: '곧 신청이 시작되는', past: '이미 마감된', event: '열리는' };
  function headFor(r) {
    const P = r.intent || {};
    const where = P.board || '전체 공지';
    const topic = P.topic ? `‘${P.topic}’ 관련 ` : '';
    const when = (r.window && r.window.text) ? String(r.window.text).replace(/\s*기준\s*$/, '') : fmtDay(r.asOf);
    if (P.post && !P.time && (r.kind === 'list' || r.kind === 'list0')) return r.answer || '';   // 게시일 기준 질문: 답 문장은 엔진이 만든 그대로
    if (r.kind === 'list') return `${when} 기준, ${where}에서 ${KIND_TIME[P.time]} ${topic}공지 ${r.cards.length + r.more}건을 찾았어요.`;
    if (r.kind === 'list0') return `${when} 기준, ${where}에서 ${KIND_TIME[P.time]} ${topic}공지를 찾지 못했어요.`;
    return '';
  }
  function traceEl(r) {
    if (!r.trace || !r.trace.length) return null;
    return h('details', null, h('summary', { text: '어떻게 찾았어요?' }), h('div', { class: 'in' }, h('ol', null, r.trace.map(t => h('li', { text: t.t + ' · ' + t.d })))));
  }
  function covEl(r) {
    if (!r.coverage || !r.coverage.length) return null;
    const t = r.coverage.map(c => `${c.board} ${c.n.toLocaleString('ko-KR')}건(${c.from} ~ ${c.to} 게시분)`).join(', ');
    return h('p', { class: 'cov', text: '본문까지 읽은 범위: ' + t + '. 이 범위 밖의 글은 제목만 색인돼 있어 신청 상태를 계산하지 못해요.' });
  }
  function feedbackEl(r, ans) {
    const wrap = h('div', { class: 'fb' }, '이 답이 도움이 됐나요?');
    const mk = (label, val) => h('button', { type: 'button', 'aria-pressed': 'false', text: label, onclick: ev => { wrap.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', 'false')); ev.currentTarget.setAttribute('aria-pressed', 'true'); logEvent({ fb: val, q: r.q, kind: r.kind, top: (r.cards && r.cards[0] && r.cards[0].id) || '' }); } });
    wrap.append(mk('도움 됐어요', 'up'), mk('아니에요', 'down'));
    return wrap;
  }
  function logEvent(o) {
    try { const k = 'kau_log_v1', a = JSON.parse(localStorage.getItem(k) || '[]'); if (o && o.q != null) o = Object.assign({}, o, { q: A.maskForLog(o.q) }); // 저장 직전에 한 번 더 가린다(이미 가린 값이면 그대로, 멱등)
    a.push(Object.assign({ t: new Date().toISOString() }, o)); localStorage.setItem(k, JSON.stringify(a.slice(-300))); } catch (e) { /* 저장소 사용 불가 */ }
  }
  function withEnd(c, r) {
    // 달력 파일용 마감일(ISO)을 카드에 붙인다. 카드 객체에는 표시용 글자만 있어서 원본 문서에서 읽는다.
    const d = agent.byId.get(c.id); if (!d) return c;
    // 달력은 질문에서 지정한 구간의 마감일을 사용한다. 기본 구간으로 다시 계산하지 않는다.
    c._endIso = c.period && c.period.endISO || null; return c;
  }

  function answerEl(r) {
    const box = h('div', { class: 'a' });
    const add = e => { if (e) box.append(e); };
    if (r.en) {
      const c=(r.cards||[])[0];
      const head= r.kind==='refuse' ? 'I can only help with public university notices, not private records or personal details.' : r.partialEdition && c ? 'The requested year, semester or round is not fully confirmed. Verify the original before using these dates.' : !c ? 'I couldn’t verify a matching notice. Try a program name or a semester.' : r.kind==='near' ? 'Closest match. Check the original notice before applying.' : r.kind==='list' ? 'Matching notices, with dates in Korea Standard Time.' : 'Matching notice. Check the original for eligibility and details.';
      box.append(h('p',{class:'head',lang:'en',text:head}));
      if(c&&c.status&&c.kind!=='menu') {
        const status={open:'Applications open',closed:'Applications closed',upcoming:'Applications not yet open',rolling:'Rolling applications',event:'Event date',result:'Results notice'}[c.status.state] || 'Check the original for dates';
        const p=c.period, text=p&&['open','closed','upcoming','event'].includes(c.status.state)?[p.startISO?'From '+p.startISO:'',p.endISO?'Until '+p.endISO+(p.endTime?' '+p.endTime:''):''].filter(Boolean).join(' / '):'';
        box.append(h('p',{class:'lede',lang:'en',text:[status,text?text+' (KST)':'',c.fromImage||c.status.uncertain?'Date uncertain. Verify the original.':''].filter(Boolean).join(' · ')}));
      }
      if(c&&safeUrl(c.url))box.append(h('a',{href:safeUrl(c.url),target:'_blank',rel:'noopener noreferrer',text:'Open the original notice in Korean'}));
    }
    if (r.kind === 'refuse') {
      if (r.why === 'person') {
        box.append(h('p', { class: 'head', text: '개인 연락처는 안내하지 않아요.' }),
          h('p', { class: 'lede', text: '공지와 학교 공개 자료에 나온 부서 연락처만 알려 드려요. 부서 이름과 함께 물어보면(예: “학생지원팀 전화번호”) 부서 연락처를 보여 드려요.' }),
          h('p', { class: 'contact' }, '학교 대표전화 ', h('a', { href: 'tel:023000114', text: '02-300-0114' })));
        return box;
      }
      box.append(h('p', { class: 'head', text: r.why === 'inject' ? '그 요청은 따를 수 없어요.' : '그건 제가 도울 수 있는 범위가 아니에요.' }),
        h('p', { class: 'lede', text: '저는 한국항공대학교 공지(일반·학사·장학/대출·행사)를 찾아서 알려 드리는 도우미예요. 내부 설정을 보여 드리거나 역할을 바꾸지는 않아요. 공지에 대해 물어봐 주세요.' }));
      return box;
    }
    if (r.kind === 'contact') {
      box.append(h('p', { class: 'head', text: `${r.dept}${r.org && r.org !== r.dept ? ' (' + r.org + ')' : ''} 연락처예요.` }),
        h('p', { class: 'lede', text: '학교 홈페이지 대학기구 안내에 공개된 부서 연락처예요. 수집한 시점 이후 바뀌었을 수 있어요.' }));
      const tb = h('table', { class: 'tel' }, h('tr', null, h('th', { scope: 'col', text: '담당' }), h('th', { scope: 'col', text: '전화' }), h('th', { scope: 'col', text: '업무' })));
      for (const x of r.rows) {
        const digits = String(x.tel || '').replace(/[^0-9]/g, '');
        tb.append(h('tr', null, h('td', { text: x.role }), h('td', null, digits ? h('a', { href: 'tel:' + digits, text: x.tel }) : String(x.tel || '')), h('td', { text: x.work })));
      }
      box.append(tb, h('p', { class: 'contact' }, '출처: ', h('a', { href: 'https://kau.ac.kr/', target: '_blank', rel: 'noopener noreferrer', text: 'kau.ac.kr 대학기구 안내' })));
      return box;
    }
    if (r.kind === 'hello') { box.append(h('p', { class: 'head', text: '안녕하세요. 공지에 대해 물어봐 주세요.' }), h('p', { class: 'lede', text: '예를 들어 “학사공지에서 지금 신청할 수 있는 것”처럼 물으면 오늘 날짜로 계산해서 답해요.' })); return box; }
    if (r.kind === 'list' || r.kind === 'list0') {
      box.append(h('p', { class: 'head', text: headFor(r) }));
      const isPost = !!(r.intent && r.intent.post && !r.intent.time);
      if (r.kind === 'list') {
        const P = r.intent;
        if (isPost) box.append(h('p', { class: 'lede', text: '올라온 날짜 순서예요(최신이 위). 게시일은 학교 게시판 목록에 적힌 날짜이고, 신청 상태는 공지 본문에서 읽은 값이에요.' }));
        else box.append(h('p', { class: 'lede', text: P.time === 'event' ? '행사 날짜가 가까운 순서예요. 날짜는 공지 본문에서 읽은 값이고, 확신이 낮으면 표시했어요.' : P.time === 'upcoming' ? '시작이 가까운 순서예요.' : P.time === 'past' ? '마감한 지 얼마 안 된 순서예요.' : '마감이 가까운 순서예요. 날짜는 공지 본문에서 읽은 값이고, 확신이 낮으면 표시했어요.' }));
        box.append(h('ol', { class: 'items' }, r.cards.map(c => cardEl(withEnd(c, r)))));
        if (r.more) box.append(h('p', { class: 'note', text: `이 밖에 ${r.more}건이 더 있어요. 질문을 좁혀서 다시 물어보세요(예: 주제 단어 추가).` }));
      } else if (isPost) {
        box.append(h('p', { class: 'lede', text: r.latestCards && r.latestCards.length ? '그 기간에 올라온 글이 없어서, 가장 최근에 올라온 글을 아래에 보여 드려요.' : '조건에 맞는 글을 찾지 못했어요. 학교 대표전화(02-300-0114) 또는 kau.ac.kr에서 직접 확인해 주세요.' }));
        if (r.latestCards && r.latestCards.length) box.append(h('ol', { class: 'items' }, r.latestCards.map(c => cardEl(withEnd(c, r)))));
      } else {
        box.append(h('p', { class: 'lede', text: '본문에서 신청기간을 읽은 공지 중에는 조건에 맞는 글이 없어요. 아래에 날짜를 읽지 못한 글이 있으면 원문에서 확인해 주세요.' }));
      }
      if (r.bestOther) box.append(h('div', { class: 'callout' }, h('strong', { text: '이름이 가장 비슷한 공지는 지금 신청할 수 없어요.' }), h('ol', { class: 'items' }, cardEl(withEnd(r.bestOther, r), { att: false }))));
      if (r.external && r.external.length) {
        box.append(h('details', null, h('summary', { text: `학교 밖 기관이 주최한 글 ${r.external.length}건 (교내 조건에서 뺐어요)` }), h('div', { class: 'in' }, h('ol', { class: 'items' }, r.external.map(c => cardEl(withEnd(c, r), { att: false }))))));
      }
      if (r.unknown && r.unknown.length) {
        box.append(h('details', null, h('summary', { text: `신청기간을 읽지 못한 최근 글 ${r.unknown.length}건 (원문 확인 필요)` }),
          h('div', { class: 'in' }, h('p', { class: 'note', text: '제목은 신청·모집 공지처럼 보이지만 본문이 이미지나 첨부파일에만 있거나 날짜 줄이 없어서 상태를 계산하지 못했어요. 지금 신청 가능한지 짐작하지 않아요.' }), h('ol', { class: 'items' }, r.unknown.map(c => cardEl(c, { att: true }))))));
      }
      add(covEl(r)); add(traceEl(r));
      return box;
    }
    if (r.kind === 'found' || r.kind === 'near') {
      const top = withEnd(r.cards[0], r);
      if (r.noOpen) box.append(h('p', { class: 'head', text: '지금 신청할 수 있는 해당 공지는 찾지 못했어요.' }), h('p', { class: 'lede', text: '가장 가까운 공지와 그 신청 상태를 보여 드려요. 마감됐다면 다음 모집 공고가 올라오는지 지켜보세요.' }));
      else if (r.follow) box.append(h('p', { class: 'head', text: '방금 보여 드린 공지에 대한 답이에요.' }));
      else if (r.kind === 'found') box.append(h('p', { class: 'head', text: '가장 맞는 공지를 찾았어요.' }));
      else if (!r.noOpen) box.append(h('p', { class: 'head', text: '똑같은 공지는 못 찾았고, 가까운 공지예요.' }), h('p', { class: 'lede', text: '말을 바꿔 가며 찾아봤어요. 아래 공지가 맞는지 원문에서 한 번 확인해 주세요.' }));
      // 날짜 문장은 코드가 읽은 값으로만 만든다
      const facets = (r.intent && r.intent.facets) || [];
      if (top.kind !== 'menu' && facets.includes('when')) {
        let s;
        if (top.period && top.status.state !== 'result') s = `신청기간: ${top.period.text}. 기준일(${fmtDay(r.asOf)})로 계산하면 “${top.status.label}”이에요.`;
        else s = '이 공지 본문에서 신청기간을 읽지 못했어요. 날짜를 짐작해서 말하지 않을게요. 원문과 첨부를 확인해 주세요.';
        box.append(h('p', { class: 'lede', text: s }));
      }
      box.append(h('ol', { class: 'items' }, r.cards.map((c, i) => i === 0 ? cardEl(top, { showSrc: true }) : cardEl(withEnd(c, r), { showSrc: false, att: false }))));
      if (top.newer) {
        const u = safeUrl(top.newer.url), nt = (top.newer.date || '') + ' ' + (top.newer.title || '');
        box.append(h('div', { class: 'callout' }, '같은 이름의 더 최근 공지가 있어요: ', u ? h('a', { href: u, target: '_blank', rel: 'noopener noreferrer', text: nt }) : nt));
      }
      add(covEl(r)); add(traceEl(r));
      return box;
    }
    if (r.kind === 'none') {
      box.append(h('p', { class: 'head', text: '학교 공지에서 답이 될 만한 글을 찾지 못했어요.' }),
        h('p', { class: 'lede', text: '없는 정보를 지어내지 않으려고 여기서 멈춰요. 아래 방법으로 확인해 보세요.' }));
      box.append(h('p', { class: 'contact' }, '학교 대표전화 ', h('a', { href: 'tel:023000114', text: '02-300-0114' }), ' · ', h('a', { href: 'https://kau.ac.kr/', target: '_blank', rel: 'noopener noreferrer', text: 'kau.ac.kr에서 직접 검색' })));
      if (r.contacts && r.contacts.length) box.append(h('p', { class: 'contact', text: '관련 부서(학교 대학기구 안내 기준): ' + r.contacts.map(c => `${c.dept} ${c.role} ${c.tel} (${c.work})`).join(' / ') }));
      box.append(h('p', { class: 'note', text: '공지 제목에 있을 법한 단어를 넣고, 게시판(일반·학사·장학/대출·행사 공지)이나 시기를 함께 적으면 더 잘 찾아요.' }));
      if (r.near && r.near.length) box.append(h('details', null, h('summary', { text: '제목이 조금 비슷한 공지 보기' }), h('div', { class: 'in' }, h('ol', { class: 'items' }, r.near.map(c => cardEl(withEnd(c, r), { showSrc: false, att: false }))))));
      add(traceEl(r));
      return box;
    }
    box.append(h('p', { class: 'head', text: '질문을 입력해 주세요.' }));
    return box;
  }

  // ───────── 대화 ─────────
  let lastTop = null;
  function submit(q) {
    q = String(q || '').trim().slice(0, MAX_Q); if (!q || busy || !agent) return;
    busy = true; $('#intro').hidden = true;
    const li = h('li', { class: 'turn' }, h('div', { class: 'u', text: q }));
    const holder = h('div', { class: 'a' }, h('div', { class: 'sk' }, h('i'), h('i'), h('i'), '공지를 찾는 중'));
    li.append(holder); $('#thread').append(li);
    li.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    setTimeout(async () => {
      let r;
      try { const n = nowInfo(), o = OVERRIDE ? { today: n.date, hm: n.hm } : {}; if (lastTop) o.prev = lastTop; r = await agent.askLazy(q, o); }
      catch (e) { r = { kind: 'error', q: '', trace: [] }; console.error(e); }
      let el;
      if (r.kind === 'error') el = h('div', { class: 'a' }, h('p', { class: 'head', text: '답을 만드는 중에 문제가 생겼어요.' }), h('p', { class: 'lede', text: '잠시 뒤 다시 시도하거나 kau.ac.kr에서 직접 확인해 주세요.' }));
      else { el = answerEl(r); if (['list', 'list0', 'found', 'near', 'none', 'contact'].includes(r.kind)) el.append(feedbackEl(r)); }
      // 다음 질문이 '그거 마감 언제야?'처럼 공지 이름 없이 오면 이 답의 1위 공지를 가리키는 것으로 읽는다(이 기기 메모리에만 둔다)
      lastTop = (['found', 'near', 'list'].includes(r.kind) && r.cards && r.cards[0] && /^n\d+$/.test(String(r.cards[0].id || ''))) ? { id: r.cards[0].id } : null;
      holder.replaceWith(el);
      // 답이 붙은 뒤에 한 번 더 맞춘다. "찾는 중" 자리표시 때는 문서가 짧아 맨 위로 못 올라가서, 두 번째 질문부터 새 답이 입력창 아래로 밀렸다.
      // 스크린리더 낭독은 #thread의 aria-live="polite"가 그대로 맡는다(포커스는 아래에서 입력창으로 돌려 준다).
      li.scrollIntoView({ block: 'start', behavior: 'auto' });
      // 언어모델 연결(js/llm_ui.js). 프록시 주소가 없거나 스위치가 꺼져 있으면 아무 일도 하지 않는다.
      if (!r.en && window.KauLLMUI) window.KauLLMUI.after({ r, el, ask: (q2, o2) => agent.ask(q2, o2), askOpt: OVERRIDE ? { today: nowInfo().date, hm: nowInfo().hm } : {}, render: x => { const e2 = answerEl(x); e2.append(feedbackEl(x)); return e2; } });
      logEvent({ q: r.q, kind: r.kind, n: (r.cards || []).length });
      busy = false;
      $('#q').focus({ preventScroll: true });
    }, 30);
  }

  // ───────── 수집 현황 ─────────
  function statusDialog() {
    const m = DATA.corpus.meta, body = $('#dlgBody'); body.textContent = '';
    body.append(h('h2', { id: 'dlgT', text: '수집 현황과 한계' }));
    const lc = m.last_crawl ? new Date(m.last_crawl).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) : '기록 없음';
    body.append(h('p', { text: '마지막 수집: ' + lc + ' · 갱신 방식: ' + (m.refresh_mode || (window.KauRefresh && window.KauRefresh.modeText()) || '자동 갱신 상태를 불러오지 못했어요(수집기를 실행할 때마다 갱신)') }));
    const tb = h('table', null, h('tr', null, h('th', { scope: 'col', text: '게시판' }), h('th', { scope: 'col', text: '본문까지 읽은 글' }), h('th', { scope: 'col', text: '게시 범위' })));
    for (const c of agent.cover ? Object.entries(agent.cover) : []) tb.append(h('tr', null, h('td', { text: c[0] }), h('td', { text: c[1].n.toLocaleString('ko-KR') + '건' }), h('td', { text: c[1].min + ' ~ ' + c[1].max })));
    const read = agent.docs.filter(d => d.hb).length, pins = agent.docs.filter(d => d.hb && d.pin).length, titleOnly = agent.docs.length - read;
    if (pins) tb.append(h('tr', null, h('td', { text: '학사공지 고정공지' }), h('td', { text: pins.toLocaleString('ko-KR') + '건' }), h('td', { text: '게시일과 관계없이 항상 위에 있는 글' })));
    body.append(tb, h('p', { class: 'note', text: '이 밖에 4개 게시판의 제목 ' + titleOnly.toLocaleString('ko-KR') + '건(2026-12-08 목록 기준)을 색인했어요. 제목만 있는 글은 신청 상태를 계산하지 않아요.' }));
    if (DATA.changes && DATA.changes.length) {
      body.append(h('h3', { text: '최근에 새로 읽거나 고친 공지' }));
      body.append(h('ul', null, DATA.changes.slice(0, 8).map(c => h('li', { text: `${c.ts ? c.ts.slice(5, 16).replace('T', ' ') : ''} · ${c.op === 'update' ? '수정 반영' : '신규'} · ${c.title}` }))));
    }
    body.append(h('h3', { text: '못 하는 것' }), h('ul', null,
      h('li', { text: '본문이 이미지나 첨부파일에만 있는 공지는 일부만 읽었어요. 읽지 못한 글은 “신청기간 확인 필요”로 표시해요.' }),
      h('li', { text: '장학/대출공지와 행사공지도 본문을 읽지만 예선 범위(일반공지·학사공지) 밖이라 시험을 덜 했어요. 날짜는 원문 링크에서 꼭 확인해 주세요.' }),
      h('li', { text: (window.KauLLMUI && window.KauLLMUI.statusNote()) || '답 문장은 코드가 공지 본문에서 읽은 값으로 조립해요. 언어모델(AI)은 지금 연결돼 있지 않아요.' }),
      h('li', { text: '로그인이 필요한 정보(내 성적, 내 신청 내역)는 볼 수 없어요.' })));
    $('#dlg').showModal();
  }

  // ───────── 시작 ─────────
  async function init() {
    renderStarters();
    const ta = $('#q');
    $('#ask').addEventListener('submit', e => { e.preventDefault(); const v = ta.value; ta.value = ''; ta.style.height = ''; syncBars(); submit(v); });
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#ask').requestSubmit(); } });
    ta.addEventListener('input', () => { const maxH = typeof getComputedStyle === 'function' ? Math.round((parseFloat(getComputedStyle(document.documentElement).fontSize) || 17) * 8) : 136; ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, maxH) + 'px'; syncBars(); });
    $('#btnStatus').addEventListener('click', () => agent && statusDialog());
    let big = false;
    $('#btnSize').addEventListener('click', () => { big = !big; document.documentElement.style.setProperty('--fs', big ? '20px' : '17px'); $('#btnSize').setAttribute('aria-pressed', big); syncBars(); });
    $('#thread').addEventListener('focusin', e => {
      const t = e && e.target; if (!t || typeof t.getBoundingClientRect !== 'function' || typeof scrollBy !== 'function') return;
      const adjust = () => {
        if (document.activeElement !== t) return;
        const r = t.getBoundingClientRect(), askEl = $('#ask'), topEl = $('.top');
        const askTop = askEl && askEl.getBoundingClientRect ? askEl.getBoundingClientRect().top : 0;
        if (askTop > 0 && r.bottom > askTop - 8) scrollBy(0, r.bottom - askTop + 16);
        else if (topEl && typeof getComputedStyle === 'function' && getComputedStyle(topEl).position === 'sticky') {
          const tb = topEl.getBoundingClientRect().bottom; if (r.top < tb + 8) scrollBy(0, r.top - tb - 16);
        }
      };
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(adjust); else setTimeout(adjust, 0);
    });
    if (typeof addEventListener === 'function') addEventListener('resize', syncBars);
    syncBars();
    let presetDone = false;
    const setBusyUi = on => { $('#send').disabled = on; ta.disabled = on; $('#starters').querySelectorAll('button').forEach(b => { b.disabled = on; }); };
    // 자료 불러오기. 실패하면 안내와 "다시 불러오기" 버튼을 보여 주고, 누르면 페이지를 새로 열지 않고 같은 과정을 다시 한다.
    async function startLoad() {
      setBusyUi(true);
      const f = $('#fresh'); f.setAttribute('role', 'status'); f.textContent = '공지 자료를 불러오는 중이에요.';
      try { await load(); renderFresh(); setBusyUi(false); ta.focus(); }
      catch (e) {
        console.error(e);
        f.textContent = '';
        f.setAttribute('role', 'alert');
        f.append('공지 자료를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요. ',
          h('button', { type: 'button', class: 'btn-quiet', id: 'btnRetry', text: '다시 불러오기', onclick: startLoad }));
        return;
      }
      if (!presetDone) { presetDone = true; const preset = String(qs.get('q') || '').slice(0, MAX_Q); if (preset) submit(preset); }
    }
    await startLoad();
  }
  init();
})();

/* KAU 공지 도우미 · 답 읽기 계층 (브라우저·Node 공용)
 *
 * 검색 엔진(agent.js)과 화면 다리(kau-bridge.js)가 찾은 후보에 제목이 맞는 공지를 더해, 질문에 가장 맞는 공지를 고르고
 * 그 공지 본문에서 질문이 묻는 항목(기간, 방법, 대상, 장소, 서류, 금액, 학점 등)을 찾아 답 글을 만든다.
 *
 *   1) 고르기: 질문 낱말이 제목에 얼마나 들어 있는지, 제목에 질문과 상관없는 낱말이 얼마나 많은지,
 *      학년도·학기가 맞는지, 얼마나 최근 글인지, 지금 신청 중인지를 점수로 매겨 공지 하나를 고른다.
 *   2) 읽기: 본문을 번호·기호 항목, "이름표 : 내용" 줄, 줄로 풀린 표의 행으로 나눈 뒤 질문 낱말이나 질문 종류와 맞는 항목을 찾는다.
 *   3) 쓰기: 고른 공지의 상태(신청 중, 마감 등)와 기간, 찾은 항목, 신청 방법, 출처를 한 답으로 묶는다.
 *
 * 언어모델을 쓰지 않는다. 답에 넣는 사실은 모두 공지 본문의 줄이거나 엔진이 계산한 날짜와 상태다.
 * 특정 질문, 공지 번호, 날짜로 분기하지 않는다. 아래 낱말 목록은 모두 낱말의 종류(대상, 갱신, 표 머리 등)를 가리는 일반 목록이다.
 */
(function (root) {
  'use strict';

  const R_FEFF = /\uFEFF/g;
  const BOARD_ORDER = ['일반공지', '학사공지', '장학/대출공지', '행사공지'];

  // ───────── 글자 다듬기 ─────────
  function makeFlat(KS) {
    return function flat(s) {
      const x = String(s == null ? '' : s).replace(R_FEFF, '');
      return (KS && KS.norm ? KS.norm(x) : x).toLowerCase().replace(/[^가-힣a-z0-9]+/g, '');
    };
  }
  const collapseSpaced = s => {   // "최 소" → "최소" (한 글자씩 띄어 쓴 표 머리)
    const p = String(s).trim().split(/\s+/);
    return p.length >= 2 && p.every(w => w.length === 1) ? p.join('') : String(s).trim();
  };
  const dnumOf = iso => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5);

  /* 제목에서 덧붙임 말을 뗀다: (수정), (2026.11.09. Updated: …), [26.12.08. Update], (~12/16(수) 17:00까지), (마감), _… 수정 */
  const R_TITLE_NOTE = /update|수정|변경|정정|마감|필독|연장|재공지|업데이트|까지|~|\d{1,2}\s*[\/.]\s*\d{1,2}/i;
  function cleanTitle(t) {
    let s = String(t || '');
    for (let pass = 0; pass < 3; pass++) {
      const before = s;
      s = s.replace(/\((?:[^()]|\([^()]*\))*\)|\[[^\[\]]*\]/g, m => (R_TITLE_NOTE.test(m.slice(1, -1)) && !/학년도|학기/.test(m)) ? ' ' : m);
      if (s === before) break;
    }
    s = s.replace(/_[^_]{2,40}(?:수정|변경|정정|추가|연장)\s*$/, ' ');
    return s.replace(/\s+/g, ' ').trim();
  }

  /* 해마다, 학기마다 다시 올라오는 글을 한 갈래로 묶는 이름: 괄호와 연도·학기·차수·날짜를 뗀다 */
  const coreTitle = t => cleanTitle(t).replace(/\((?:[^()]|\([^()]*\))*\)|\[[^\[\]]*\]|[「『<《][^」』>》]*[」』>》]/g, m => (/\d|학기|학년도|안내|공지|센터|팀|수정|추가/.test(m) ? ' ' : m))
    .replace(/20\d{2}\s*(?:학년도|년도|년)?|제?\s*\d+\s*(?:학기|차|회|기|월|일)|[12]학기|동계|하계|여름|겨울|_.*$|[^가-힣a-z]/gi, '').replace(/(?:안내|공고|공지|추가)+$/, '');

  /* 학년도와 학기를 글에서 읽는다. sem: '1' | '2' | 'S'(하계·여름) | 'W'(동계·겨울) */
  function yearSemOf(text) {
    const s = String(text || '');
    let y = null, sem = null, m;
    if ((m = s.match(/(20\d{2})\s*(?:학년도|년도|년)?\s*(?:[-‐.]\s*)?(?:제\s*)?([12])\s*학기/))) { y = +m[1]; sem = m[2]; }
    if (!y && (m = s.match(/(?:^|[^\d])(\d{2})\s*[-‐]\s*([12])\s*학기/))) { y = 2000 + (+m[1]); sem = m[2]; }
    if (!y && (m = s.match(/(20\d{2})\s*(?:학년도|년도|년)/))) y = +m[1];
    if (!y && (m = s.match(/(?:^|[^\d.\/:~-])(20\d{2})(?![\d.\/:-])/))) y = +m[1];
    if (!sem && (m = s.match(/(?:제\s*)?([12])\s*학기/))) sem = m[1];
    if (!sem) { if (/동계|겨울/.test(s)) sem = 'W'; else if (/하계|여름/.test(s)) sem = 'S'; }
    const all = [];                                                     // 글에 적힌 모든 연도: '2025학년도 후기(2026년 8월)'처럼 둘 이상일 수 있다
    const reY = /(20\d{2})\s*(?:학년도|년도|년)/g;
    while ((m = reY.exec(s))) if (!all.includes(+m[1])) all.push(+m[1]);
    // 학년도와 전기·후기(졸업, 학위수여): '2025학년도 후기'는 2026년 8월이다. 학년도 숫자와 달력의 연도를 섞어 맞추지 않게 따로 읽는다
    let acad = null, half = null;
    if ((m = s.match(/(20\d{2})\s*학년도\s*(전기|후기)/))) { acad = +m[1]; half = m[2]; }
    const ym = [];
    const reM = /(20\d{2})\s*년\s*0?(\d{1,2})\s*월/g;
    while ((m = reM.exec(s))) { const k = m[1] + '-' + (+m[2]); if (!ym.includes(k)) ym.push(k); }
    // 날짜가 아닌 달 이름('11월 영어 스피치 클리닉'): 달마다 따로 올라오는 공지를 가른다
    let mon = null;
    if ((m = s.replace(/[(（\[][^)）\]]*[)）\]]/g, ' ').match(/(?:^|[^\d.\/~-])(\d{1,2})\s*월\s+(?!중순|하순|상순|말|초|중|안에|내에|동안|\d)[가-힣A-Za-z]/)) && +m[1] >= 1 && +m[1] <= 12) mon = +m[1];
    return { y, sem, all, acad, half, ym, mon };
  }
  const semType = x => (x === '1' || x === '2') ? 'term' : 'break';
  /* 제목 낱말 가운데 철 이름과 고침 표시. 질문이 학기를 말하지 않았을 때의 철 이름과, 고침 표시는 질문에 없으면 제목을 옮겼는지 볼 때 세지 않는다(1학기·2학기는 처음부터 세지 않는다) */
  const R_SEASON_TOK = /^(?:동계|하계|여름|겨울|(?:동계|하계|여름|겨울)?계절학기|여름학기|겨울학기)$/;
  const R_SEASON_TERM = /계절\s*(?:학기|수업)|동계|하계|(?:여름|겨울)\s*학기/;   // 철 이름을 학기로 부른 말
  const R_NOTE_TOK = /^(?:update|updated|업데이트)$/;
  const namedWords = (tl, sem, ...qs) => tl.filter(w => !(((!sem && R_SEASON_TOK.test(w)) || R_NOTE_TOK.test(w)) && !qs.some(q => q && q.includes(w))));
  /* 공지의 학기가 물은 학기와 같은가 */
  const sameTerm = (dys, a) => !!dys && ((dys.y === a.y && dys.sem === a.sem) || (!!dys.tm && dys.tm === a.y + '-' + a.sem));

  const TERM_ORD = { '1': 0, 'S': 1, '2': 2, 'W': 3 };
  const termKey = (y, sem) => y * 4 + TERM_ORD[sem];
  const termName = (y, sem) => y + '학년도 ' + (sem === 'S' ? '여름 계절학기' : sem === 'W' ? '겨울 계절학기' : sem + '학기');
  /* 물은 학기보다 앞선 학기 가운데, 질문의 주제 낱말이 제목에 든 공지가 있는 학기. 두 해 안에 같은 학기(1학기는 1학기)의 글이 있으면 그 학기를, 없으면 가장 가까운 학기를 고른다.
   * 정규학기는 정규학기끼리, 계절학기는 같은 철끼리 본다 */
  function nearestPastTerm(env, an) {
    if (!an.ys || !an.ys.y || !(an.ys.sem in TERM_ORD)) return null;
    const terms = [];
    for (const g of an.groups) if (g.known && g.said && !g.aux) for (const x of g.terms) if (x[1] >= 0.85 && x[0].length >= 2) terms.push(x[0]);
    if (!terms.length) return null;
    const asked = termKey(an.ys.y, an.ys.sem), regular = semType(an.ys.sem) === 'term';
    let best = null, same = null;
    for (const [id, ys] of env.info.ys) {
      if (!ys || !ys.y || !(ys.sem in TERM_ORD)) continue;
      if (regular ? semType(ys.sem) !== 'term' : ys.sem !== an.ys.sem) continue;
      const k = termKey(ys.y, ys.sem), twin = ys.sem === an.ys.sem && asked - k <= 8;
      if (k >= asked || (best && k <= best.k && !(twin && (!same || k > same.k)))) continue;
      const d = env.agent.byId.get(id);
      if (!d || String(d.date) > env.today) continue;
      const t = env.info.tAll.get(id) || '';
      if (!terms.some(w => t.includes(w))) continue;
      const got = { k, y: ys.y, sem: ys.sem };
      if (!best || k > best.k) best = got;
      if (twin && (!same || k > same.k)) same = got;
    }
    return same || best;
  }
  /* 학기 없이 학년도만 단 글('2031학년도 전과 신청 안내')은 그 해의 어느 학기를 물어도 그 글이다. 제목의 낱말이 모두 질문에 있어야 한다 */
  function wholeYear(env, an, d) {
    const t = env.info.ys.get(d.id) || {}, tl = (env.info.tLit.get(d.id) || []).filter(w => keepTok(w) && !R_AUDIENCE_TOK.test(w));
    return !!an.ys.y && t.y === an.ys.y && !t.sem && !t.tm && tl.length > 0 && tl.every(w => an.qFlat.includes(w));
  }
  const inAskedTerm = (env, an, d) => sameTerm(env.info.ys.get(d.id), an.ys) || wholeYear(env, an, d);
  /* '2031학년도 장학금 뭐 있어?'의 목록에 둘 글인가. 해만 같고 물은 일('장학금')은 제목에도 게시판 이름에도 없는 글과, 다른 해의 글은 뺀다 */
  function yearFits(env, an, d) {
    const t = env.info.ys.get(d.id) || {}, at = (env.info.tAll.get(d.id) || '') + env.flat(d.board || ''), gs = an.groups.filter(g => g.known && g.said && !g.aux);
    if (t.y && t.y !== an.ys.y && !(t.all || []).includes(an.ys.y)) return false;
    return !gs.length || gs.some(g => g.terms.some(x => x[1] >= 0.6 && x[0].length >= 2 && at.includes(x[0])));
  }
  /* 질문이 학년도와 학기를 함께 말했을 때, 그 학년도·학기를 제목에 달고 질문의 주제 낱말이 제목에 든 공지가 이미 올라와 있는지 */
  function postedForAskedTerm(env, an) {
    if (!an.ys || !an.ys.y || !an.ys.sem) return false;
    const terms = [];
    for (const g of an.groups) if (g.known && g.said && !g.aux) for (const x of g.terms) if (x[1] >= 0.85 && x[0].length >= 2) terms.push(x[0]);
    if (!terms.length) return false;
    for (const id of env.info.ys.keys()) {
      const d = env.agent.byId.get(id);
      if (!d || !inAskedTerm(env, an, d) || String(d.date) > env.today) continue;
      const t = env.info.tAll.get(id) || '';
      if (terms.some(w => t.includes(w))) return true;
    }
    return false;
  }

  // ───────── 다음 학기의 글이 아직 없을 때 ─────────
  /* 학기가 끝나는 때. 이날이 지났으면 그 학기의 글은 지난 글이다. 겨울은 이듬해 2월까지다 */
  const TERM_END = { '1': '06-25', 'S': '08-25', '2': '12-20', 'W': '02-25' };
  const termEnds = (y, sem) => (sem === 'W' ? y + 1 : y) + '-' + TERM_END[sem];
  /* 오늘 뒤로 처음 끝나는 그 학기의 학년도. 1학기가 지난 뒤에 1학기를 물으면 다음 해 1학기다 */
  const comingYear = (sem, today) => { let y = +today.slice(0, 4) - 1; while (termEnds(y, sem) < today) y++; return y; };
  /* 글이 말하는 학기. 제목에 해가 없으면 올라온 날로 채운다. 1~2월에 올라온 겨울 글은 앞 학년도의 겨울이다 */
  function termOfDoc(env, d) {
    const t = env.info.ys.get(d.id) || {}, y0 = +d.date.slice(0, 4), m = +d.date.slice(5, 7);
    let y = t.y, sem = t.sem;
    if (!sem && t.tm) { y = +t.tm.slice(0, 4); sem = t.tm.slice(5); }
    if (!(sem in TERM_ORD)) return null;
    if (!y) y = sem === '1' ? (m >= 11 ? y0 + 1 : y0) : sem === '2' ? (m <= 2 ? y0 - 1 : y0) : sem === 'W' ? (m <= 3 ? y0 - 1 : y0) : y0;
    else if (sem === 'W' && y === y0 && m <= 2) y -= 1;
    return { y, sem };
  }
  /* 해마다 다시 올라오는 글의 이름. 제목에서 괄호에 든 말, 학년도와 학기, 차수, '안내' 같은 끝말을 뗀다 */
  const R_NAME_TAIL = /\s*(?:및\s*)?(?:관련\s*)?(?:재?안내문?|공고문?|공지(?:사항)?|알림|(?:선발|모집|최종|신청)?\s*결과(?:\s*발표)?|합격자(?:\s*발표)?|(?:대상자\s*)?명단)\s*$/;
  function noticeName(title) {
    let s = cleanTitle(title).replace(/\((?:[^()]|\([^()]*\))*\)|\[[^\[\]]*\]|【[^】]*】/g, ' ')
      .replace(/(?:20\d{2}|(?<!\d)\d{2}(?=\s*[-‐.]\s*[12]\s*학기))\s*(?:학년도|년도|년)?\s*[-‐.]?\s*(?:제?\s*[12]\s*학기)?/g, ' ')
      .replace(/(?:^|\s)제?\s*[12]\s*학기(?=\s|$)/g, ' ').replace(/(?:^|\s)제?\s*\d+\s*(?:차|회차|회|기)(?=\s|$)/g, ' ')
      .replace(/[^가-힣A-Za-z0-9\s/·&,.+()'’‘"“”:-]+/g, ' ').replace(/\s+/g, ' ').trim();
    for (let i = 0; i < 3; i++) s = s.replace(R_NAME_TAIL, '').trim();
    return s.replace(/^[\s,.·:/-]+|[\s,.·:/-]+$/g, '');
  }
  const R_SEASON_NAME = /(?:하계|동계|여름|겨울)\s*(?:방학|계절\s*(?:학기|수업)|학기)?/;
  /* 학기를 부르는 이름. 계절은 글이 쓴 말(하계방학, 여름 계절학기)을 따른다 */
  const termText = (t, name) => t.y + '학년도 ' + (semType(t.sem) === 'term' ? t.sem + '학기' : (R_SEASON_NAME.exec(name) || [t.sem === 'S' ? '여름' : '겨울'])[0]);
  const termTitle = (t, name) => (semType(t.sem) === 'break' && R_SEASON_NAME.test(name) ? t.y + '학년도 ' : termText(t, name) + ' ') + name;
  /* 지난 일을 물은 말('언제였어', '작년 1학기'). 앞으로 언제인지 물은 것이 아니다 */
  const R_PAST_ASK = /지난(?!\s*(?:거|건|것))|저번|작년|재작년|전년|예전|옛날|당시|그때|였(?:어|나|지|던|는|을|습|고|다)|이었|했었|됐었|언제\s*(?:했|됐|끝났|올라왔|올렸|나왔)/;
  /* 신청이나 때를 물었고 지난 때를 짚지 않았는가 */
  const R_IN_NOTICE = /(?:안내문?|공지|공고문?|게시글)\s*(?:에서|에\s*(?:보면|따르면|적힌|나온|쓰인)|에는)|(?:라고|다고|으로|로)\s*(?:돼|되어|적혀|나와|쓰여)\s*있/;      // 그 글에 무엇이 적혔는지 물은 말
  const asksAhead = (env, an) => (an.applyQ || an.statusQ || an.facets.some(f => f.key === 'when')) && !R_PAST_ASK.test(env.rawQ) && !R_IN_NOTICE.test(env.rawQ);
  const lastDayOf = (d, st) => { const p = st && st.period, e = (p && (p.end || p.start)) || ''; return e > d.date ? e : d.date; };
  /* 고른 글은 지난 학기의 글인데 앞으로의 신청이나 때를 물었으면, 다음에 올 학기를 돌려준다. 그 학기의 글이 이미 있거나 고른 글이 아직 지금의 일이면 null */
  function comingTerm(env, an, d, over) {
    if (env.pin || env.pinAt || env.markRef || env.roundRef || env.oldName) return null;
    const ask = env.termAsk || an.ys, own = ask.y && ask.sem in TERM_ORD && termEnds(ask.y, ask.sem) >= env.today ? termOfDoc(env, d) : null;      // '2031학년도 1학기'처럼 해까지 말했다
    if (own && own.sem === ask.sem && own.y < ask.y) return noticeName(d.title).length < 2 ? null : { next: { y: ask.y, sem: ask.sem }, past: own };
    if (!asksAhead(env, an) || an.ys.y || an.ys.ym.length) return null;
    const got = pastTurn(env, an, d);
    if (!got || an.ys.sem) return got;
    // 학기를 말하지 않았으면 신청이 끝났다고 답한 글만 본다. 학기마다 올라오는 글이면 바로 다음 차례는 다른 학기라서 nextTurn이 알린다
    if (!over) return null;
    const list = turnsAhead(env, an, d), again = env.info.sameTopic(d, 3).some(x => { const t = x.date < d.date && !isLater(x.title) ? termOfDoc(env, x) : null; return !!t && t.y < got.past.y; });      // 앞선 해에도 올라온 글이라야 또 올라올 글로 본다
    return again && (!list.length || list[0].t.sem === got.past.sem) && (list.some(v => v.t.sem !== got.past.sem) || !otherTerm(env, an, d, got.past)) ? got : null;
  }
  /* 물은 말을 제목에 단 글이 지난 한 해 안에 다른 정규학기에도 올라왔는가. 이름이 조금 달라도 학기마다 하는 일이면 다음 차례를 잘못 짚을 수 있다 */
  function otherTerm(env, an, d, t) {
    if (semType(t.sem) !== 'term') return false;
    const gs = an.groups.filter(g => g.known && g.said && !g.aux).map(g => g.terms.filter(x => x[1] >= 0.85 && x[0].length >= 2).map(x => x[0])).filter(g => g.length);
    return gs.length > 0 && env.agent.docs.some(x => {
      if (!x || x.kind === 'menu' || !x.date || x.date > env.today || env.T - dnumOf(x.date) > 400 || isLater(x.title)) return false;
      const u = termOfDoc(env, x), at = env.info.tAll.get(x.id) || '';
      return !!u && semType(u.sem) === 'term' && u.sem !== t.sem && gs.every(g => g.some(w => at.includes(w)));
    });
  }
  /* 지난 학기에 끝난 글이면 다음에 올 학기를 돌려준다 */
  function pastTurn(env, an, d) {
    let st = null;
    try { st = env.A.statusAt(d, env.today, env.hm); } catch (_) { st = null; }
    if (!st || ['open', 'upcoming', 'rolling', 'noend', 'result'].includes(st.state) || /결과|합격|명단/.test(d.title) || (d.per || []).some(p => p && (p.end || p.start || '') >= env.today)) return null;
    const t = termOfDoc(env, d);
    if (!t || env.T - dnumOf(d.date) > 1095 || env.T - dnumOf(lastDayOf(d, st)) < 60 || termEnds(t.y, t.sem) >= env.today || (an.ys.sem && an.ys.sem !== t.sem)) return null;      // 학기를 적지 않은 글은 다시 올라오는 글인지 알 수 없다
    const next = { y: comingYear(t.sem, env.today), sem: t.sem };
    return newerAlready(env, an, d, next) || noticeName(d.title).length < 2 ? null : { next, past: t };
  }
  /* 보던 글이 어느 학기의 무슨 글이고, 다음 학기의 글을 기다리는 지난 글인지 */
  function turnInfo(env, d) {
    env.flat = env.flat || makeFlat(env.KS); env.T = env.T || dnumOf(env.today); env.info = env.info || corpusInfo(env);
    const t = termOfDoc(env, d), name = noticeName(d.title);
    return t && name.length >= 2 ? { sem: t.sem, name: name.replace(R_SEASON_NAME, ' ').replace(/\s+/g, ' ').trim(), past: !!pastTurn(env, { ys: { ym: [] }, groups: [] }, d) } : null;
  }
  /* 고른 글보다 새 글 가운데 다음 학기의 같은 글이 있는가. 이름이 같거나, 물은 말이 제목에 다 든 글이면 같은 글로 본다 */
  function newerAlready(env, an, d, next) {
    const key = env.info.topicKey(d), groups = an.groups.filter(g => g.known && g.said && !g.aux).map(g => g.terms.filter(x => x[1] >= 0.85 && x[0].length >= 2).map(x => x[0])).filter(g => g.length);
    return env.agent.docs.some(x => {
      if (!x || x.kind === 'menu' || !(x.date > d.date) || x.date > env.today) return false;
      if (!sameTerm(env.info.ys.get(x.id), next)) return false;
      const t = env.info.tAll.get(x.id) || '';
      return (key.length >= 3 && env.info.topicKey(x) === key) || (groups.length > 0 && groups.every(g => g.some(w => t.includes(w))));
    });
  }
  /* '분할납부 4차'처럼 뒤 차수의 글을 골랐으면, 다음 학기에 먼저 올라올 글은 첫 차수다. 같은 학기에 물은 말을 제목에 달고 가장 먼저 올라온 글을 찾는다 */
  function firstOfTerm(env, an, d, t) {
    if (!t || an.rounds.length || !roundsOf(d.title).some(r => r > 1)) return null;
    const groups = an.groups.filter(g => g.known && g.said && !g.aux).map(g => g.terms.filter(x => x[1] >= 0.6 && x[0].length >= 2).map(x => x[0])).filter(g => g.length);
    return env.agent.docs.filter(x => {
      if (!x || x.kind === 'menu' || !(x.date < d.date) || x.board !== d.board || x.dept !== d.dept || isLater(x.title) || roundsOf(x.title).some(r => r > 1)) return false;
      const u = termOfDoc(env, x), at = env.info.tAll.get(x.id) || '';
      return !!u && u.y === t.y && u.sem === t.sem && groups.length > 0 && groups.every(g => g.some(w => at.includes(w)));
    }).sort((a, b) => String(a.date).localeCompare(String(b.date)))[0] || null;
  }
  /* 아직 안 올라왔다는 말과 지난 글이 올라온 날 */
  function notYetParts(env, d, t) {
    const asked = ((env.an && env.an.rounds) || []).filter(r => roundsOf(d.title).includes(r)), name = noticeName(d.title) + (asked.length ? ' ' + asked[0] + '차' : '');
    return [
      { tag: '공지 아직 없음', text: termTitle(t.next, name) + ' 공지는 아직 올라오지 않았어요. 아래는 지난 ' + termText(t.past, name) + ' 공지의 내용이에요.' },
      { tag: '지난 공지 올라온 날', text: env.A.fmt(d.date) },
    ];
  }
  /* 같은 이름으로 학기마다 올라오는 글 가운데, 지난 한 해 안에 올라왔고 다음 차례의 글은 아직인 것을 먼저 올라올 차례대로 */
  function turnsAhead(env, an, d) {
    const base = firstOfTerm(env, an, d, termOfDoc(env, d)) || d, first = new Map();                         // 학기마다 처음 올라온 글
    for (const x of env.info.sameTopic(base, 3)) {
      const t = termOfDoc(env, x), age = env.T - dnumOf(x.date);
      if (!t || age < 0 || age > 400 || isLater(x.title) || roundsOf(x.title).some(r => r > 1)) continue;
      const k = t.y + '-' + t.sem, had = first.get(k);
      if (!had || x.date < had.x.date) first.set(k, { x, t });
    }
    return [...first.values()].filter(v => !first.has(v.t.y + 1 + '-' + v.t.sem) && env.T - dnumOf(v.x.date) < 372 && termEnds(v.t.y, v.t.sem) < env.today).sort((p, q) => String(p.x.date).localeCompare(String(q.x.date)));
  }
  /* 학기를 말하지 않고 물어 고른 글의 신청이 끝났을 때, 다음 차례의 글이 아직 안 올라왔으면 알려 준다 */
  function nextTurn(env, an, d, over) {
    if (!over || env.pin || env.pinAt || env.markRef || env.roundRef || env.oldName || env.listZero || !asksAhead(env, an) || an.ys.sem || an.ys.ym.length) return null;
    let st = null;
    try { st = env.A.statusAt(d, env.today, env.hm); } catch (_) { st = null; }
    const own = termOfDoc(env, d), year = an.ys.y || (/(?<![가-힣])내년/.test(env.rawQ) ? +env.today.slice(0, 4) + 1 : 0);      // '내년 기숙사 신청'처럼 해만 말했다
    if (!st || st.state !== 'closed' || !own || (year && own.y >= year) || (d.per || []).some(p => p && p.role === 'apply' && (p.end || p.start || '') >= env.today)) return null;
    // 신청하는 때를 물은 말에만 붙인다. '기숙사 퇴사', '계절학기 환불'처럼 다른 일을 물은 말은 제목이나 신청 기간의 이름표에 없는 이름말로 가린다
    if (an.facets.some(f => !['when', 'how', 'limit'].includes(f.key))) return null;
    const seen = (env.info.tAll.get(d.id) || '') + (st.period ? env.flat(st.period.label || '') : '');
    if (an.groups.some(g => g.known && g.said && !g.aux && !g.terms.some(x => x[1] >= 0.6 && seen.includes(x[0])))) return null;
    const ahead = turnsAhead(env, an, d)[0], next = ahead ? { y: ahead.t.y + 1, sem: ahead.t.sem } : null, step = next ? termKey(next.y, next.sem) - termKey(own.y, own.sem) : 0;
    if (!next || ahead.x.id === d.id || step < 1 || step > 2 || (year && next.y !== year)) return null;      // 두 학기보다 멀면 그사이에 다른 글이 먼저 올라올 수 있다
    const name = noticeName(ahead.x.title);
    if (name.length < 2 || newerAlready(env, an, ahead.x, next)) return null;
    const text = termTitle(next, name) + ' 공지는 아직 올라오지 않았어요. 지난 ' + termText(ahead.t, name) + ' 공지는 ' + env.A.fmt(ahead.x.date) + '에 올라왔어요.';
    return year ? { tag: '공지 아직 없음', text: text + ' 아래는 가장 나중에 올라온 ' + termText(own, noticeName(d.title)) + ' 공지의 내용이에요.', target: { label: termTitle(next, name).slice(0, -name.length).trim(), topic: name, past: false } } : { tag: '다음 공지', text };
  }
  const isLater = title => R_LATER_STEP.test(cleanTitle(title)) || R_UNDO_STEP.test(cleanTitle(title)) || /결과|합격|명단/.test(title);

  // ───────── 말뭉치 정보(제목, 낱말 빈도). 자료가 바뀌면 새로 만든다 ─────────
  const CORPUS = new WeakMap();
  /* 제목에서 주제를 가르지 못하는 낱말 */
  const TITLE_STOP = new Set(['안내', '공지', '공고', '실시', '신청', '모집', '개최', '관련', '및', '등', '대한', '위한', '참여자', '참가자', '참가', '참여', '선발', '접수', '알림', '안내문', '일정', '절차', '학년도', '학기', '년', '년도', '제', '차', '대상', '기간', '방법', '시행', '운영', '확인', '제출', '추가', '계획', '결과', '발표', '우리', '대학', '본교', '필독', '중요', '한국항공대', '한국항공대학교', '항공대', 'kau', '동계', '하계', '겨울', '여름', '방학', '동계방학', '하계방학', '겨울방학', '여름방학']);
  /* 글이 누구를 위한 것인지 나타내는 낱말, 앞 공지를 고쳐 다시 알리는 낱말: 다른 주제로 보지 않는다 */
  const R_WHO_TOK = /^(?:재학생|휴학생|신입생|편입생|신편입생|복학생|졸업생|수료생|학부생|대학생|대학원생|대학원|외국인|유학생|교직원|직장인|일반인|전교생|졸업예정자)$/;
  const R_AUDIENCE_TOK = /^(?:재학생|휴학생|신입생|편입생|신편입생|복학생|졸업생|수료생|학부생|대학원생|대학원|학부|연구등록생|외국인|유학생|교직원|재적생|학생|전체|전교생|졸업예정자)$/;
  const R_UPDATE_TOK = /^(?:축소|변경|연장|재연장|연기|조정|수정|정정|재공지|재안내|업데이트|일부|임시|최종|긴급|(?:신청|접수|모집|제출|지원|참가)(?:기간|일정|기한|마감))$/;
  /* 앞서 올린 공지의 내용을 바꾸거나 다시 알리는 글의 제목 */
  const R_AMEND_T = /[\[(](?:재?연장|변경|정정|수정|재공지|재안내|연기)[\])]|(?:기간|일정|일자|발표일|마감일?|장소|시간)\s*(?:재?연장|변경|연기|조정)|재연장|재공지|재안내|정정\s*(?:안내|공지)/;
  const R_CHANGE_Q = /연장|변경|바뀌|바뀐|바꼈|그대로|미뤄|연기|정정|재공지|재안내|조정|다시\s*(?:올라|공지|안내)/;
  const R_YEARISH = /^(?:20)?\d{2,4}(?:학년도|학년|년도|년)?$|^(?:제)?[12]학기$|^\d+$|^\d+(?:월|일|시|분|차|회|기)$/;
  /* 제목 맨 앞 말머리에 적는 부서 이름: [학생지원팀], [의료지원실] */
  const R_DEPT_TAG = /^[가-힣A-Za-z·\s]{2,16}(?:팀|실|센터|처|원|단|부|대학|관|소|학과|위원회|본부)$/;
  /* 제목 낱말. "수강안내", "모집공고"처럼 뒤에 붙은 안내·공고는 뗀다 */
  const tokensOf = s => String(s || '').toLowerCase().replace(/[^가-힣a-z0-9]+/g, ' ').split(' ').filter(Boolean).map(w => (w.length >= 4 ? w.replace(/(?:안내문|안내|공고|공지|알림)$/, '') : w) || w);

  /* 제목을 괄호 밖(outer)과 안(inner)으로 나눈다. 맨 앞의 부서 말머리는 버린다 */
  function titleParts(title) {
    const ct = cleanTitle(title), inner = [];
    const outer = ct.replace(/\(([^()]*)\)|\[([^\[\]]*)\]|【([^】]*)】/g, (m, a, b, c, at) => { const x = a || b || c || ''; if (!(at <= 1 && R_DEPT_TAG.test(x.trim()))) inner.push(x); return ' '; });
    return { ct, outer, inner };
  }
  const keepTok = w => w.length >= 2 && !TITLE_STOP.has(w) && !R_YEARISH.test(w);
  const joinTopic = words => words.join('').replace(/kau|한국항공대학교|한국항공대|항공대/g, '');
  /* 같은 일을 알리는 글끼리 같은 열쇠. 해, 학기, 대상, '안내' 같은 말은 뺀다. 한글과 영문을 붙여 쓴 낱말('대학MT')은 나눠 본다 */
  const topicKeyOf = title => joinTopic([...new Set(tokensOf(titleParts(title).outer).flatMap(w => w.split(/(?<=[가-힣])(?=[a-z])|(?<=[a-z])(?=[가-힣])/)))].filter(w => keepTok(w) && !R_AUDIENCE_TOK.test(w) && !R_UPDATE_TOK.test(w)));

  function corpusInfo(env) {
    const docs = env.agent.docs;
    let info = CORPUS.get(docs);
    if (info && info.n === docs.length) return info;
    const flat = env.flat, AL = env.alias || {};
    const tMain = new Map(), tAll = new Map(), tToks = new Map(), tLit = new Map(), ys = new Map(), tokDf = new Map(), vocabDf = new Map(), byKey = new Map();
    let N = 0;
    for (const d of docs) {
      if (!d || !d.id || !d.date || d.kind === 'menu') continue;
      N++;
      const { ct, outer, inner } = titleParts(d.title);
      const fAll = flat(ct);
      tAll.set(d.id, fAll);
      tMain.set(d.id, flat(outer));
      const toks = [];
      const seen = new Set();
      for (const w of tokensOf(outer)) { if (!vocabDf.has(w) || !seen.has('v' + w)) { vocabDf.set(w, (vocabDf.get(w) || 0) + 1); seen.add('v' + w); } if (keepTok(w) && !seen.has(w)) { seen.add(w); toks.push([w, R_AUDIENCE_TOK.test(w) ? 0.15 : R_UPDATE_TOK.test(w) ? 0.3 : 1]); } }
      for (const w of tokensOf(inner.join(' '))) { if (!seen.has('v' + w)) { vocabDf.set(w, (vocabDf.get(w) || 0) + 1); seen.add('v' + w); } if (keepTok(w) && !seen.has(w)) { seen.add(w); toks.push([w, 0.15]); } }
      tToks.set(d.id, toks);
      tLit.set(d.id, [...new Set(tokensOf(outer + ' ' + inner.join(' ')).filter(w => w.length >= 2 && !R_YEARISH.test(w)).map(flat).filter(Boolean))]);
      for (const [w] of toks) tokDf.set(w, (tokDf.get(w) || 0) + 1);
      ys.set(d.id, Object.assign(yearSemOf(d.title), d.tm ? { tm: d.tm } : null));   // tm: 제목에는 없고 본문에 한 가지로만 적힌 학기('2026학년도 1학기부터'). 물은 학기와 같을 때만 쓴다
      let L = byKey.get(fAll); if (!L) byKey.set(fAll, L = []); L.push(d);
    }
    info = {
      n: docs.length, N, tMain, tAll, tToks, tLit, ys, byKey, vocabDf,
      tokIdf: w => Math.log(1 + N / (1 + (tokDf.get(w) || 0))),
      aFlat: new Map(),
      aliasFlat(d) { let v = this.aFlat.get(d.id); if (v == null) { v = flat(AL['n' + d.seq] || AL[d.id] || ''); this.aFlat.set(d.id, v); } return v; },
      /* 별칭 한 벌을 같은 갈래의 여러 글이 나눠 가진다. 같은 별칭을 가진 다른 글들의 제목을 모아 두고, 별칭에 섞인 형제 글의 이름을 가리는 데 쓴다 */
      aFam: null, aKin: new Map(),
      aliasKin(d) {
        const own = x => AL['n' + x.seq] || AL[x.id] || '';
        if (!this.aFam) { this.aFam = new Map(); for (const x of docs) { if (!x || !x.id) continue; const a = own(x); if (!a) continue; const k = String(a); let L = this.aFam.get(k); if (!L) this.aFam.set(k, L = []); L.push(x.id); } }
        let v = this.aKin.get(d.id);
        if (v == null) { const a = own(d); v = (a ? this.aFam.get(String(a)) || [] : []).filter(id => id !== d.id).map(id => tAll.get(id) || '').join(' '); this.aKin.set(d.id, v); }
        return v;
      },
      topicMap: null,
      topicKey(d) { return joinTopic((tToks.get(d.id) || []).filter(x => x[1] >= 1).map(x => x[0])); },
      sameTopic(d, min) {
        if (!this.topicMap) { this.topicMap = new Map(); for (const x of docs) { if (!x || !x.id || !x.date || x.kind === 'menu') continue; const k = this.topicKey(x); if (k.length < 3) continue; let L = this.topicMap.get(k); if (!L) this.topicMap.set(k, L = []); L.push(x); } }
        const k = this.topicKey(d);
        return k.length >= (min || 6) ? (this.topicMap.get(k) || []) : [];
      },
      dfCache: new Map(),
      /* 물은 낱말의 앞부분('상대평가'의 '상대')이 제목 낱말로 쓰인 공지 수. 낱말 사이에 걸친 것(졸업대상 대상자)이나 첫 글자 뒤에서 시작하는 것(상상대로)은 그 낱말이 아니다 */
      headCache: new Map(),
      headDf(term) { let v = this.headCache.get(term); if (v == null) { v = 0; for (const toks of tLit.values()) if (toks.some(w => { const k = w.indexOf(term); return k === 0 || k >= 2; })) v++; this.headCache.set(term, v); } return v; },
      titleDf(term) { let v = this.dfCache.get(term); if (v == null) { v = 0; for (const tf of tAll.values()) if (tf.includes(term)) v++; this.dfCache.set(term, v); } return v; },
    };
    CORPUS.set(docs, info);
    return info;
  }

  // ───────── 질문 읽기 ─────────
  /* 질문 종류. q: 질문에서 찾는 표현, label: 본문 이름표에서 찾는 표현, line: 내용 줄에서 찾는 표현, lineW: 내용 줄이 맞을 때의 점수 */
  /* '얼마나 할 수 있어', '얼마 동안', '얼마나 걸려'는 돈이 아니라 길이를 묻는 말이다 */
  const R_SPAN_Q = /얼마나\s*(?:오래|길게|할\s*수|쓸\s*수|쉴\s*수|걸리|걸려|다닐|머물|있을\s*수|빌릴|연장)|얼마\s*동안/;
  const FACETS = [
    { key: 'credit', q: /학점(?!\s*(?:교류|은행|인정))/, label: /학점/, line: /\d+\s*학점/, lineW: 1.2 },
    { key: 'times', q: /몇\s*(?:번|회)|횟수/, label: /횟수/, line: /\d+\s*회(?!차)/, lineW: 1.0 },
    { key: 'when', q: /언제|기간|일정|마감|기한|며칠|날짜|몇\s*월|일시|스케줄|발표일|통보일/, label: /기간|일정|일시|기한|시기|마감|날짜|접수일|신청일|일자|발표|통보|(?:출력|발급|지급|배부|수령|입금|환불|시험|개강|종강|보강|훈련|시행|시작|종료|납부|등록|제출|면접|행사|교육|공개|발송|입사|퇴사|입주)일\s*(?:[(（][^)）]*[)）])?\s*$/, line: /\d{1,2}\s*[.\/월]\s*\d{1,2}|\d\s*(?:일|주|시간|개월)\s*전\s*까지/, lineW: 0.5 },
    { key: 'result', q: /(?:결과|합격자?|선정자?|선발자?|당첨자?|당선작?|수상자?)\s*(?:는|은|가|이|를|을)?\s*(?:언제(?:쯤|즈음)?\s*|며칠(?:에|날)?\s*)?(?:발표|통보|나와|나오|나옴)|발표일|통보일|(?:발표|통보)\s*(?:는|은|가|이|도)?\s*언제|언제\s*(?:발표|통보)/, label: /(?:결과|합격자?|선정자?|선발자?|당첨자?|당선작?|수상자?|대상자)\s*(?:발표|통보|공지|안내|공고|게시)|^(?:최종\s*)?(?:발표|통보)(?:\s*(?:일|일정|일자|일시|예정일))?$|(?:승인|허가)\s*(?:확인|결과|여부|통보|발표)/, line: /(?:결과|합격자?|선정자?|선발자?|당첨자?|당선작?|수상자?)\s*(?:는|은|가|이|를|을)?\s*(?:발표|통보|공지|안내|공고|게시)/, lineW: 1.2 },
    { key: 'dow', q: /요일/, label: /요일|시간/, line: /매주|[월화수목금토일]요일|[월화수목금토일]\s*[,·ㆍ\/]\s*[월화수목금토일](?![가-힣])/, lineW: 2.0 },
    { key: 'clock', q: /몇\s*시|시간|시각/, label: /시간|일시/, line: /\d{1,2}\s*:\s*\d{2}|\d{1,2}\s*시(?!간)/, lineW: 1.0 },
    { key: 'how', q: /어떻게|어떡해|방법|절차|하려면\s*(?:어떻게|어떡|뭘|뭐|무엇|무얼)|뭐부터|인터넷으로|온라인으로|메일\s*주소|어디(?:서|에서|로|에|다)\s*(?:신청|접수|제출|지원|내|해|하|보내|넣)/, label: /방법|절차|접수처|제출처|신청처|경로|시스템|(?:제출|접수|신청)\s*장소/, line: /방법|절차|제출|접수|이메일|메일|방문|온라인|시스템|홈페이지|구글\s*폼|링크|https?:|전화|유선|사무실|QR/, lineW: 0.5 },
    { key: 'who', q: /대상(?!\s*(?:상금|시상|수상|타면|받으면|팀|작품)|(?:은|이)\s*(?:얼마|몇))|자격|누가|누구|조건|요건|(?:성적|평점|선발|지원|신청|참가|경고)\s*기준|도\s*(?:돼|되나|되는|참가|신청|지원|가능)|해당/, label: /(?:대상|자격|요건|조건|기준)자?\s*(?:[(（][^)）]*[)）])?\s*$|^(?:지원|신청|참가|참여|모집|선발|응모|교육|수혜|장학|이수|수강)\s*(?:대상|자격)/, line: /대상|자격|재학생|휴학생|학년|이상|이하|제외|불가/, lineW: 0.5 },
    { key: 'where', q: /어디서|어디에서|어디야|장소|위치|몇\s*호|어디로|어디에|어디(?=\s|$|\?)/, label: /장소|위치|제출처|접수처|반납/, line: /장소|위치|\d+\s*호|센터|강당|홀|회관|\d\s*층/, lineW: 0.8 },
    { key: 'docs', q: /서류|제출물|준비물|양식|첨부|(?:뭐|뭘|무엇을?|무얼)\s*(?:어디[가-힣]*\s*)?(?:내|제출|준비|챙|가져|들고)|필요한/, label: /서류|제출물|준비물|양식|제출\s*자료|구비/, line: /서류|신청서|증명서|사본|계획서|동의서|양식|보고서|서약서|전역증|초본|등본/, lineW: 1.0 },
    { key: 'limit', q: /최대|최소|한도|상한|하한|제한|몇\s*[가-힣]{0,3}\s*(?:까지|이상|이하|이내)|얼마\s*까지/, label: /최대|최소|한도|제한/, line: /최대|최소|까지|이상|이하|이내|한도/, lineW: 0.6 },
    { key: 'cost', q: /(?<!(?:학점|인원|정원|기간|기한|시간|한도|상한선?|하한선?|점수|평점|횟수|경쟁률|분량|나이|비율)(?:이|가|은|는|도|을|를)?\s*(?:대략|보통|최대|최소|총)?\s*)얼마|비용|금액|요금|가격|환불|유료|무료|공짜|참가비|수강료|응시료|등록비|회비|상금|시급|급여|수당|돈(?=\s|[은을이도]|$)/, label: /비용|금액|수강료|등록금|참가비|회비|납부|환불|반환|상금|시상|시급|급여|지원|장학|혜택|응시료|관비|사용료/, line: /\d[\d,]*\s*(?:만\s*)?원|무료|전액(?!\s*장학생)|환급|환불|\d\s*\/\s*\d|\d\s*분의\s*\d/, lineW: 1.0 },
    { key: 'span', q: R_SPAN_Q, label: /(?<!(?:신청|접수|모집|제출|등록|납부|지원|정정|변경)\s*)기간/, line: /\d+\s*(?:년(?![\s\d.]*\d)|개월|학기\s*(?:이내|까지|동안|\))|주(?:간|일)?(?=\s|$|[.,)]))/, lineW: 1.4 },
    { key: 'contact', q: /문의|연락처|연락|전화|담당|누구한테|물어보|물어볼/, label: /문의|연락처|담당/, line: /문의|☎|02-\d|@|담당/, lineW: 0.5 },
    { key: 'benefit', q: /혜택|특전|인센티브|마일리지|뭐\s*(?:줘|받)/, label: /혜택|특전|지원\s*내용|시상|상금|인센티브|마일리지/, line: /혜택|지급|부여|수여/, lineW: 0.5 },
    { key: 'count', q: /몇\s*(?:명|팀)|인원|정원/, label: /인원|정원|규모/, line: /\d+\s*(?:명|팀)/, lineW: 1.0 },
  ];
  /* 주제가 아니라 질문 종류나 범위를 나타내는 낱말. 공지를 고르는 점수에는 넣지 않는다 */
  const FACET_WORDS = new Set(['첨부', '첨부파일', '첨부서류', '신청', '접수', '기간', '일정', '방법', '마감', '안내', '공지', '서류', '대상', '자격', '장소', '문의', '시간', '날짜', '절차', '제출', '모집', '지원', '참가', '참여', '기한', '일시', '위치', '연락처', '조건', '요건', '금액', '비용', '가능', '현재', '지금', '보통', '최대', '최소', '한도', '상한', '상한선', '하한', '제한', '기준', '공지사항', '일반공지', '학사공지', '행사공지', '장학공지', '게시판', '목록', '리스트', '학교', '우리', '관련', '정보', '내용', '확인', '언제', '어디', '얼마', '교내', '학점', '요일', '무슨', '어떤', '몇', '알려줘', '알려', '궁금', '있어', '있나', '해야', '하려면', '전화', '연락', '메일', '이메일', '주소', '번호', '홈페이지', '사이트', '링크', '이유', '관련',
    '동안', '때', '경우', '이후', '이전', '다음', '정도', '사이', '이번', '올해', '내년', '작년', '요즘', '최근', '아직', '이미', '혹시', '제일', '가장', '얼마나', '뭐부터', '무엇', '어느', '하나', '먼저', '나서', '동시', '같이', '따로', '그냥', '바로', '계속', '다시', '처음', '원래', '대략', '정확히', '자세히', '마지막으로', '한번', '여기', '거기', '이거', '그거', '뭔가', '어디서', '언제까지', '어떻게', '찾아가', '찾아가야', '물어보', '여쭤보', '문의하', '알아보']);
  const R_STATUS_Q = /(지금|현재|아직|오늘|요즘).{0,24}(신청|접수|모집|지원|참가|참여|제출|등록|할\s*수|낼\s*수|넣을\s*수|가능|기간|받|(?:해|내|넣어)도\s*(?:돼|되))|(신청|접수|모집|지원|참가|참여|제출|등록)\s*(?:이|은|는|도)?\s*(?:가능|할\s*수\s*있|중|되)|받고\s*있/;
  const R_APPLY_Q = /신청|접수|마감|모집|지원|제출|등록(?!금)|납부|참가|참여|응모|입사/;
  /* 돈을 내는 때나 방법을 묻는 말: 돈 이름 뒤에 '내다, 납부, 입금'이 온다. '내일', '내년', '내 등록금'의 '내'는 아니다 */
  const R_PAY_Q = /(?:수강료|등록금|수업료|학비|회비|참가비|응시료|생활관비|기숙사비|관비|비용|대금|(?<![가-힣])돈)[^.?!]{0,14}?(?:(?<![가-힣])내(?:야|나요|요|는|면|려면|고|지|니|라|도|기|(?=\s*(?:[?？!.]|$)))|낼|납부|납입|입금)/;
  /* 돈이 들어오는 때를 묻는 말: '장학금 언제 들어와', '근로장학금 언제 나와' */
  const R_PAYOUT_Q = /(?:장학금|장학|지원금|보조금|상금|월급|급여|시급|인건비|근로비|알바비|환급금)(?:은|이|는)?\s*(?:언제|며칠|몇\s*일)[^.?!]{0,8}?(들어(?:와|오|옴|왔|온)[가-힣]{0,3}|나(?:와|오나|옴|올)[가-힣]{0,3}|입금[가-힣]{0,3}|받아[가-힣]{0,2}|줘[가-힣]{0,2})/;
  /* 상으로 무엇을 주는지 묻는 말: '상금 얼마야', '시상 내역', '1등 하면 뭐 줘' */
  const R_PRIZE_Q = /상금|포상(?!\s*휴가)|시상\s*(?:내역|내용|규모|품|금)|상품\s*(?:은|이|도)?\s*(?:뭐|얼마|있)|(?:수상|입상|우승|[1-9]\s*[등위])(?:을|를)?\s*(?:하면|시)\s*(?:뭐|뭘|얼마|무엇)|대상\s*(?:을|은|이)?\s*(?:(?:받|타|탈|따|수상)[가-힣]{0,3}\s*)(?:상금\s*)?(?:은|이)?\s*(?:얼마|뭐|뭘|몇\s*만)|대상(?:은|이)\s*(?:얼마|몇\s*만)|(?:최우수상|우수상|장려상|금상|은상|동상|특별상)(?:은|이)?\s*(?:얼마|뭐)/;
  const R_PRIZE_GROUP = /^(?:상금|시상금?|시상내역|시상규모|시상내용|내역|규모|포상금?|상품|수상|입상|우승)$/;
  const R_PRIZE_WORD = /상금|시상|포상|부상(?=[\s:：]|$)|상장|상품권|장학금/;
  const R_PRIZE_MONEY = /\d[\d,.]*\s*(?:만|천|백|억)?\s*원|\d{1,3}(?:,\d{3})+|상품권/;
  const R_PRIZE_COUNT = /\d+\s*(?:명|팀|점|편|작품)|상장|상금|부상|상품|장학금|훈격|트로피|메달|기념품/;
  const R_PRIZE_WHO = /학생|재학|휴학|졸업|신입|편입|대학원|청년|청소년|시민|국민|교직원|이수한|누구나|[가-힣]{2}자(?![가-힣])/;
  const PRIZE_NAME = '(?:총\\s*장\\s*상|대\\s*상|최\\s*우\\s*수\\s*[상작]?|우\\s*수\\s*[상작]?|장\\s*려\\s*[상작]?|입\\s*[선상]|가\\s*작|금\\s*상|은\\s*상|동\\s*상|특\\s*별\\s*상|인\\s*기\\s*상|[1-9]\\s*[등위]상?)';
  const R_PRIZE_LEAD = /^[\s○●◦▶□■◆·•※*⁕\-–>]*(?:[가-하]\s*[.)]\s*|\d{1,2}\s*[.)]\s*|[①-⑳]\s*)?/;
  const R_PRIZE_ROW = new RegExp('^(' + PRIZE_NAME + ')((?:\\s*[(（][^)）]*[)）])?(?:\\s*\\d+\\s*(?:명|팀|점|편|작품))?(?:\\s*[(（][^)）]*[)）])?(?:\\s*(?:상금|장학금|시상금))?)\\s*(?:[:：]\\s*|[-–]\\s*(?=[\\d각]))(\\S.*)$');
  const R_PAY_ONLY = /^(?:장학금?|지원금|보조금|상금|월급|급여|시급|지급|입금)$/;
  const asksWhen = facets => facets.some(f => f.key === 'when');
  const R_HOWMUCH_Q = /얼마|금액|가격|유료|무료|공짜|몇\s*(?:만\s*|천\s*)?원/;
  /* 입말을 공지 말로 옮기는 일반 대응. 특정 공지가 아니라 낱말 뜻의 대응이다 */
  const COLLOQUIAL = [
    { re: /마지막/, terms: [['최종', 1], ['마지막', 1]] },
    { re: /문\s*닫|닫[아는혀히]|안\s*열|못\s*들어가/, terms: [['폐쇄', 1], ['휴관', 1], ['휴무', 0.85], ['휴실', 0.85], ['운영중단', 0.85], ['이용제한', 0.7]] },
    { re: /(?:과목|강의|수업|강좌|분반)[^.?!]{0,14}(?:없어|사라|취소|안\s*열)/, terms: [['폐강', 1]] },
    { re: /글(?:로|을)?\s*(?:써|쓰|적어|지어)|글쓰기|글짓기/, terms: [['수기', 1], ['에세이', 1], ['글쓰기', 0.85], ['글짓기', 0.85], ['독후감', 0.7], ['백일장', 0.7]] },
    { re: /영상(?:으로|을)?\s*(?:찍|만들|촬영)/, terms: [['영상', 1], ['ucc', 1], ['숏폼', 0.85]] },
    { re: /바꾸|바꿔|바꿀|바꿨|바꾼/, terms: [['변경', 1], ['정정', 0.85], ['바꾸', 0.6]] },
    { re: /(?:절대|상대)\s*평가|[a-d]\+?\s*학점[^.?!]{0,10}(?:비율|퍼센트|프로|%)/i, terms: [['성적평가', 1], ['상대평가', 1], ['절대평가', 1]] },
    { re: /보충/, terms: [['보강', 1], ['보충', 1]] },
    { re: /먹통|안\s*터[져지]/, terms: [['불통', 1], ['먹통', 1], ['접속장애', 0.85], ['중단', 0.6]] },
    { re: /내선|구내\s*전화|교내\s*전화/, terms: [['구내전화', 1], ['내선', 1], ['교내전화', 0.85]] },
    { re: /(?:온라인|사이버|인터넷)\s*강의실|강의\s*사이트|이클래스|e-?class/i, terms: [['lxp', 1], ['lms', 1], ['이러닝', 0.85], ['스마트캠퍼스', 0.7]], absorb: true },
    { re: /인터넷\s*(?:강의|수업|교육)(?!실)|인강|온라인\s*(?:강의|수업)(?!실)/, terms: [['온라인', 1], ['인터넷', 1], ['이러닝', 0.85], ['원격', 0.7]] },
    { re: /실무자|현업|(?:회사|기업|직장)(?:에|을|를)?\s*다니는/, terms: [['현직자', 1], ['실무자', 1], ['재직자', 0.85]] },
    { re: /조언/, terms: [['멘토링', 1], ['코칭', 1], ['조언', 1], ['컨설팅', 0.85]] },
    { re: /신분증/, terms: [['학생증', 1], ['신분증', 1]] },
    { re: /(?:여러|두|세|[23])\s*(?:개\s*)?(?:학과|학부|전공|군데|곳|과)(?:에|를|을|로)?[^.?!]{0,12}(?:신청|지원|넣|할\s*수)|(?:신청|지원)[^.?!]{0,8}(?:여러|두|세)\s*(?:개\s*)?(?:학과|학부|전공|군데|곳|과)|동시에?\s*(?:신청|지원)|중복\s*(?:신청|지원)/, terms: [['신청개수', 1], ['중복신청', 1], ['중복지원', 1], ['1개전공', 0.85]] },
    { re: /[컨커]닝|치팅/, terms: [['부정행위', 1], ['컨닝', 0.85], ['커닝', 0.85]], absorb: true },
    { re: /(?:시험|고사)[^.?!]{0,20}(?:못\s*(?:보|봐|봤|본|볼|치|쳐|쳤|칠|가|갔|갈|응시)|안\s*(?:보|봤)|빠지|빠졌|빠질|결시|놓치|놓쳤|불참)|결시|추시|재시험/, terms: [['추가시험', 1], ['결시', 1]] },
    { re: /(?:아프|아파|아픈|아플|병원|입원|다쳐|다쳤|다치|독감|코로나|확진|몸살)(?=[^?!]*(?:시험|고사))|(?<=(?:시험|고사)[^?!]{0,24})(?:아프|아파|아픈|아플|병원|입원|다쳐|다쳤|다치|독감|코로나|확진|몸살)/, terms: [['질병', 1], ['병결', 0.85], ['입원', 0.85], ['진단서', 0.7]], absorb: true },
    { re: /알바|아르바이트/, terms: [['근로', 1], ['아르바이트', 1], ['알바', 1]] },
    { re: /주말/, terms: [['주말', 1], ['휴일', 0.85]] },
    { re: /고치|고쳐|수리/, terms: [['보수', 1], ['수리', 1], ['공사', 0.85]] },
    { re: /^(?!.*장학).*(?:석차|등수)/, terms: [['성적확인', 1], ['석차', 1], ['등수', 0.85]] },
    { re: /졸업\s*(?:요건|조건)/, terms: [['졸업인증', 1], ['졸업요건', 1], ['졸업사정', 0.85], ['졸업', 0.6]], absorb: true },
    { re: /(?:학교|통학|스쿨)\s*버스|셔틀/, terms: [['셔틀', 1], ['통학버스', 1], ['셔틀버스', 1], ['스쿨버스', 0.85]] },
    { re: /(?:등록금|수업료|수강료|학비|관비|보증금)[^.?!]{0,14}(?:환불|반환|환급|돌려\s*(?:받|주|줘))/, terms: [['환불', 1], ['반환', 1]] },
    { re: /방\s*빼|짐\s*빼|퇴실/, terms: [['퇴사', 1], ['퇴실', 1]] },
    { re: /자리\s*(?:맡|잡|예약)|좌석/, terms: [['좌석', 1], ['열람실', 0.85]] },
    { re: /(?:증명서|서류)[^.?!]{0,8}(?:떼|뽑|출력)/, terms: [['발급', 1], ['증명발급', 0.85]] },
    { re: /(?<=(?:근로|알바|아르바이트|조교)[^.?!]{0,8})월급/, terms: [['장학금', 1], ['급여', 1], ['시급', 0.85]], absorb: true },
  ];
  /* 문장을 맺는 말: "몇 학점이야", "얼마인가요", "언제인지". 낱말 뒤에 붙어 온 것을 뗄 때 쓴다 */
  const R_COPULA_END = /(?:이에요|이예요|예요|이야|이냐|이니|인가요|인가|인지|입니까|인데|이지|이죠|일까요|일까|임|인|야|냐|죠)$/;
  const R_COPULA_LONG = /(?:이에요|이예요|예요|이야|이냐|이니|인가요|인가|인지|입니까|인데요|이지요|이죠|일까요|일까)$/;
  /* 낱말 뒤에 붙은 풀이말과 토씨(공사하는, 신청되면, 학점인데). 이름씨가 아니다 */
  const R_TAIL_END = /^(?:하|한|할|함|했|해|되|된|될|됨|됐|돼|받|시|이|인|일|입|에|으|로|을|를|은|는|도|만|까|부|마|처|보|라|나|면|서|고|지|네|요|거|건|것|때|중|후|전|용|들|과|와|랑)/;
  const R_SEASON = /^(?:동계|하계|겨울|여름|방학|동계방학|하계방학|겨울방학|여름방학)$/;
  /* '발표일', '마감일', '신청기한'처럼 공지 안의 날짜를 묻는 말: 공지를 고르는 낱말이 아니라 본문에서 찾을 낱말이다 */
  const R_DATE_NOUN = /^(?:결과|합격자|최종)?(?:발표|마감|신청|접수|통보|제출|납부|등록|지급|시작|종료|선발)(?:일|일자|날짜|기한)$/;
  /* '몇 시까지야'의 '시까지야'처럼 단위와 토씨만 남은 말: 찾을 낱말이 아니다 */
  const R_UNIT_TAIL = /^(?:몇)?(?:시|분|일|월|년|주|번|개|명|원|점|등|층|호|회|건|팀|곳|살|배|권|매)(?:(?:쯤|경|부터|까지|동안|정도|이나|마다)[가-힣]{0,2}|이야|이에요|이예요|인가요?|인지|이지|이죠|이냐|이니)$/;
  /* 시험 이름처럼 한글로도 영문으로도 적는 말. 질문의 한글 꼴을 본문의 영문 꼴로도 찾는다 */
  const TRANSLIT = { '토익': 'toeic', '토플': 'toefl', '아이엘츠': 'ielts', '오픽': 'opic', '텝스': 'teps', '토스': 'toeicspeaking', '지텔프': 'gtelp', '엘엠에스': 'lms' };
  /* "몇 대", "몇 년"처럼 수량을 묻는 말의 단위. 날짜·시각·횟수처럼 따로 다루는 단위는 뺀다 */
  const R_QTY_Q = /몇\s*(개월|개|대|년|주|권|장|부|곳|과목|분|박|매|점|등(?![급록])|층|배|살|세|위|차례|가지|종|문항|문제|시간|퍼센트|프로|%|일(?=\s*(?:동안|간|이나|까지|이내|전|후|씩)))/g;
  const PCT = '(?:%|％|퍼센트)';
  const QTY_LINE = { 퍼센트: PCT, 프로: PCT, '%': PCT };              // '몇 프로'의 답은 %가 붙은 숫자다
  const R_PCT_TAIL = /^(?:프로|퍼센트)(?:야|예요|에요|이야|이에요|인가요?|인지|(?:쯤|까지|이상|이하|정도)[가-힣]{0,2})?$/;
  /* "등록 안 했는데", "복학 못 했어"처럼 하지 않은 일을 말하면 공지 말(미등록, 미복학)로 옮긴다 */
  function negationTerms(q, info, flat) {
    const out = [];
    const re = /([가-힣]{2,4})\s*(?:을|를|은|는|도)?\s*(?:아직\s*)?(?:안|못)\s*(?:했|한|함|하|해)/g;
    let m;
    while ((m = re.exec(q))) { for (const x of [m[1], m[1].slice(0, 2)]) { const t = flat('미' + x); if (info.titleDf(t) > 0) { out.push(t); break; } } }
    return out;
  }
  /* "개강하고 나서", "개강 전에"처럼 때를 붙여 쓴 말을 이름표에 쓰는 꼴(개강후, 개강전)로 만든다 */
  function temporalTerms(q) {
    const out = [];
    let m;
    const after = /([가-힣]{2,8})(?:하고\s*나서|하고\s*난\s*(?:뒤|후)|한\s*(?:뒤|후|다음)에?|\s+(?:이후|후에|뒤에|후|뒤)(?:는|도|엔)?(?=\s|$|[?.,]))/g;
    const before = /([가-힣]{2,8})(?:하기\s*전에?|\s+(?:이전|전에|전)(?:는|도|엔)?(?=\s|$|[?.,]))/g;
    while ((m = after.exec(q))) out.push(m[1] + '후');
    while ((m = before.exec(q))) out.push(m[1] + '전');
    return out;
  }

  /* '○○를 대상으로 해?'처럼 '대상으로 하다'가 서술어인 질문: 본문에 '…를 대상으로'라고 적힌 줄이 물은 것이다. 참가 자격을 적은 항목보다 앞에 둔다.
   * 사람을 물은 말(누구를 대상으로)은 자격 항목이 답이라 해당하지 않는다. 꾸미는 말로 쓴 '○○를 대상으로 하는 △△'는 조건이라 해당하지 않는다.
   * 앞말이 사람이나 집단을 가리키면(학생, 지원자, 학년, 학과) 자격 항목도 답이 되므로 남기고, 본문에 같은 낱말로 적힌 줄만 친다. */
  function targetFacet(q) {
    const tm = String(q || '').match(/(?:(뭘|무얼)|([가-힣A-Za-z0-9]+)(?:을|를))\s*대상으로\s*(?:해|하나|하니|하지|하는지|하는\s*(?:거|건|것|게)|한\s*(?:거|건|것|게)|합니|함|삼)[가-힣]{0,5}[\s?？!.]*$/);
    if (!tm || /^(?:누구|누굴|사람)$/.test(tm[2] || '')) return null;
    const person = /(?:생|자|인|원|민|년|명|분|사람|학년|학과|학부|전공|대학|대학원|팀|들)$/.test(tm[2] || '');
    const line = person ? new RegExp(tm[2].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:을|를)\\s*대상으로') : /[가-힣A-Za-z0-9)）](?:을|를)\s*대상으로/;
    return { dropWho: !person, facet: { key: 'target', q: /대상으로/, label: null, line, lineW: 3.9, block: 12, front: true } };
  }

  /* 공지에 적힌 올린 부서 이름(긴 것부터). 엔진이 질문에서 부서를 읽을 때 쓰는 목록과 같다 */
  const deptMemo = new WeakMap();
  function deptNamesOf(agent) {
    const docs = agent && agent.docs;
    if (!Array.isArray(docs)) return [];
    let v = deptMemo.get(docs);
    if (!v) { const set = new Set(); for (const d of docs) if (d && d.dept && d.dept.length >= 2) set.add(d.dept); v = [...set].sort((a, b) => b.length - a.length); deptMemo.set(docs, v); }
    return v;
  }
  function analyze(env) {
    const q = env.rawQ, info = env.info, flat = env.flat;
    const U = env.KS.understand(env.normQ, env.agent.ix) || {};
    const P = env.agent.parseQuery(env.normQ, deptNamesOf(env.agent)) || {};   // 엔진이 답을 고를 때와 같게, 올린 부서 이름을 함께 넘긴다
    // 문의처를 묻는 말의 '어디로'(문의는 어디로 해, 어디로 전화해)는 장소나 신청 방법을 묻는 것이 아니다
    const qPlace = q.replace(/(문의|연락|전화)([가-힣 ]{0,8})어디[가-힣]*(?:\s*(?:해|하|걸)[가-힣]*)?/g, '$1').replace(/어디[가-힣]*\s*(문의|연락|전화)/g, '$1');
    const qWho = q.replace(/(지금|아직|오늘|현재|이제|내일|올해|요즘|이번에|다음에)도/g, '$1');
    let facets = FACETS.filter(f => f.q.test((f.key === 'where' || f.key === 'how') ? qPlace : f.key === 'who' ? qWho : q));
    if (facets.some(f => f.key === 'span')) facets = facets.filter(f => f.key !== 'cost' && f.key !== 'when');
    // '한도가 어떻게 돼', '기간이 어떻게 되나요'의 '어떻게 되다'는 앞말의 값을 묻는 말이다. 앞말이 다른 종류(한도, 기간, 대상, 비용 …)를 이미 가리키면 방법 질문이 아니다
    { const hm = q.match(/([가-힣A-Za-z0-9]+)(?:이|가|은|는)\s*어떻게\s*(?:돼|되)/);
      if (hm && facets.some(f => f.key !== 'how' && f.q.test(hm[1])) && !/방법|절차/.test(q)) facets = facets.filter(f => f.key !== 'how'); }
    // '여러 번 클릭하면 어떻게 돼', '안 내면 어떻게 되나요'는 그렇게 했을 때 생기는 일을 묻는 말이다. 방법을 묻는 말이 아니다
    // '시험을 못 보면 어떻게 해'처럼 그런 일이 생겼을 때 어떻게 하는지 물은 말도 같다. '신청하려면 어떻게 해'는 방법을 묻는 말이다
    const consequenceQ = /(?:(?<!려)면|경우(?:에는?|엔)?|때(?:는|엔)?)\s*(?:[가-힣]{2,6}(?:은|는|이|가|도)?\s*)?(?:어떻게\s*(?:돼|되|됨|처리)|어찌\s*(?:돼|되))|(?:못|안)\s*[가-힣]{1,6}면\s*(?:어떻게\s*(?:해|하|할|함)|어떡|어쩌|어째)/.test(q) && !/방법|절차/.test(q);
    if (consequenceQ) facets = facets.filter(f => f.key !== 'how');
    // '어디로 내', '어디에 제출'은 내는 곳(방법)을 묻는 말이다
    const submitM = /어디(?:로|에다가?|에|다가?)\s*(신청|접수|제출|지원|내|보내|넣)/.exec(qPlace);
    if (submitM) facets = facets.filter(f => f.key !== 'where');
    // 사람 수를 물었으면('몇 명') 사람을 세는 숫자가 있는 줄, 팀 수를 물었으면('몇 팀') 팀을 세는 숫자가 있는 줄이 답이다
    { const ci = facets.findIndex(f => f.key === 'count');
      if (ci >= 0) {
        const ppl = /몇\s*(?:명|사람)|인원|정원/.test(q), team = /몇\s*(?:개\s*)?팀/.test(q);
        if (ppl !== team) facets[ci] = Object.assign({}, facets[ci], { line: ppl ? /\d+\s*(?:명|인(?![가-힣]))/ : /\d+\s*(?:개\s*)?팀/ });
      } }
    // '○○를 대상으로 해?'처럼 '대상으로 하다'가 서술어인 질문
    { const tf = targetFacet(q); if (tf) { if (tf.dropWho) facets = facets.filter(f => f.key !== 'who'); facets.push(tf.facet); } }
    // 수량을 묻는 말(몇 대, 몇 년): 그 단위가 붙은 숫자가 있는 줄이 답이다
    { let m; R_QTY_Q.lastIndex = 0; const units = new Set(); while ((m = R_QTY_Q.exec(q))) units.add(m[1]);
      for (const u of units) { const re = new RegExp('(?:^|[^\\d.])(?!0+(?!\\d))\\d{1,3}(?:,\\d{3})*\\s*' + (QTY_LINE[u] || u) + '(?![가-힣]*\\d)');   // '000점'처럼 자리만 잡아 둔 숫자는 값이 아니다
        facets.push({ key: 'qty:' + u, q: new RegExp('몇\\s*' + u), label: null, line: re, lineW: 1.6, value: re }); } }
    const scopeList = !!(P && P.scope && P.time === 'open');
    // '○○ 담당자 연락처', '담당자 전화번호가 뭐야'의 '담당자'는 문의처를 묻는 말이다. 주제 낱말이 아니다
    const contactRole = /담당\s*(?:자|부서|직원)?[가-힣]{0,2}\s*(?:의\s*)?(?:연락처|전화\s*번호|전화|번호|메일\s*주소|메일|이메일)/.test(q);
    // 연락처를 묻는 말 자체('전화번호가 뭐야', '이메일 알려줘', '담당 부서 연락처')도 주제 낱말이 아니다
    const contactAsk = /(?:연락처|전화\s*번호|메일\s*주소|이메일)\s*(?:이|가|은|는|을|를|도|좀)?\s*(?:뭐|뭔|무엇|알려|어떻게|몇\s*번|어디|있|궁금|[?？]|$)/.test(q);
    const R_CONTACT_HEAD = new RegExp('^(?:전화번호|번호|이메일|메일주소' + (/담당\s*부서/.test(q) ? '|부서|담당부서' : '') + ')$');
    // 올린 부서로 좁혀 물은 질문('△△팀에서 올린 공지 중')에서 부서 이름이 놓인 자리. 그 안에서 나온 낱말은 주제 낱말이 아니다
    let deptSpan = null;
    if (P && P.dept) { const at = String(env.normQ || '').indexOf(P.dept); if (at >= 0) deptSpan = [at, at + P.dept.length]; }
    const groups = [], tails = [];
    const pctQ = /몇\s*(?:퍼센트|프로|%)/.test(q);
    const seen = new Set();
    const addGroup = (label, terms, wt, said, aux, lit) => {
      const head = flat(label || (terms[0] && terms[0][0]));
      if (!head || seen.has(head)) return;
      seen.add(head);
      let df = 0; for (const [t, w] of terms) if (w >= 0.85) df = Math.max(df, info.titleDf(t));
      const known = df > 0;
      const idf = known ? Math.log(1 + info.N / (1 + df)) : 0.3;      // 어떤 제목에도 없는 낱말(부사, 동사 등)은 약하게
      groups.push({ label: head, terms, w: idf * wt, known, said, aux: !!aux, lit: lit || [] });
    };
    const stemOf = t => {                                             // "공사하" → "공사": 어떤 제목에도 없는 꼴이면 끝을 줄여 본다
      for (let cut = 1; cut <= 3 && t.length - cut >= 2; cut++) { const st = t.slice(0, t.length - cut); if (!FACET_WORDS.has(st) && info.headDf(st) >= (st.length >= 3 ? 1 : 3)) return st; }
      return '';
    };
    // 끝말을 뗀 꼴. 제목에 없는 꼴("학점이야")은 끝말을 떼어 보고, 제목에 있는 꼴이라도 질문에서는 뒤에 끝말이 이어진 조각("학점인가요"의 "학점인")이면 끝말 앞까지만 본다
    const rawWords = String(env.askQ || q).split(/[\s?!.,]+/).map(flat).filter(Boolean);
    const deCopula = t => {
      if (info.titleDf(t) === 0) { const c = t.replace(R_COPULA_END, ''); return (c !== t && c.length >= 2) ? c : t; }
      const sf = rawWords.find(w => w.length > t.length && w.startsWith(t) && R_COPULA_LONG.test(w));
      if (!sf) return t;
      const c = sf.replace(R_COPULA_LONG, '');
      return (c.length >= 2 && c.length < t.length && (FACET_WORDS.has(c) || info.titleDf(c) > 0)) ? c : t;
    };
    const extraAsk = [];
    // '수강료 언제까지 내', '등록금 언제 내야 돼'는 얼마인지가 아니라 내는 때를 묻는 말이다. '납부'라고 적힌 줄이 답이다
    const payQ = R_PAY_Q.test(q);
    if (payQ) { extraAsk.push('납부'); if (!R_HOWMUCH_Q.test(q)) facets = facets.filter(f => f.key !== 'cost'); }
    // '장학금 언제 들어와': '지급시기', '지급일'이라고 적힌 줄이 답이다. 고른 공지에 그 줄이 없으면 근거 확인에서 없다고 말한다
    const payout = R_PAYOUT_Q.exec(q);
    if (payout) { extraAsk.push('지급시기', '지급일', '지급예정'); }
    // 내는 곳을 물었으면 '제출방법', '접수처' 같은 이름표가 붙은 줄이 답이다
    if (submitM) { const v = submitM[1]; for (const t of (v === '신청' ? ['신청방법', '접수처'] : v === '접수' ? ['접수방법', '접수처'] : v === '지원' ? ['지원방법', '접수방법', '접수처'] : ['제출방법', '제출처', '접수처'])) extraAsk.push(t); }
    const firedC = COLLOQUIAL.filter(c => c.re.test(q));
    const colloq = firedC.map(c => c.terms.map(([t, w]) => [flat(t), w]));
    // 한 덩어리로 쓰는 말(온라인 강의실 → LXP)은 그 안의 낱말을 따로 세지 않는다
    const absorbed = firedC.filter(c => c.absorb).map(c => flat((q.match(c.re) || [''])[0])).filter(a => a.length >= 2);
    if (payout) { absorbed.push(flat(payout[1])); tails.push({ tail: '지급', whole: '지급 시기', w: 5, pay: true }); }
    const usedColloq = new Set();
    for (const g of (U.groups || [])) {
      if (!g || g.bonus) continue;                                    // 붙여 쓴 꼴을 덤으로 넣은 묶음은 뺀다
      let terms = (g.terms || []).map(([t, w]) => [flat(t), +w || 0]).filter(([t]) => t.length >= 2);
      if (!terms.length) continue;
      const head = flat(g.label || terms[0][0]);
      if (FACET_WORDS.has(head) || R_YEARISH.test(head)) continue;
      if (contactRole && /^담당(?:자|부서|직원)?$/.test(head)) continue;
      if ((contactRole || contactAsk) && R_CONTACT_HEAD.test(head)) continue;
      // 교내·교외로 좁혀 물은 목록 질문에서 범위를 가리킨 낱말은 주제 낱말이 아니다(본문에 '외부전문가'가 있다고 그 글이 가까운 글이 되지 않게)
      if (scopeList && R_SCOPE_WORD.test(head)) continue;
      // 부서 이름과 그 안의 낱말(대학일자리센터의 '일자리'), 글을 올렸다는 말은 주제 낱말이 아니다(제목에 그 부서 이름이 든 옛 글이 가까운 글이 되지 않게)
      if (deptSpan && ((typeof g.pos === 'number' && g.pos >= deptSpan[0] && g.pos < deptSpan[1]) || /^(?:올린|게시한|공지한|작성한|등록한)$/.test(head))) continue;
      if (terms.every(([t]) => FACET_WORDS.has(t) || R_YEARISH.test(t))) continue;
      if (R_UNIT_TAIL.test(head) || R_DATE_NOUN.test(head) || (pctQ && R_PCT_TAIL.test(head))) continue;
      if (absorbed.length) { const sw = (Array.isArray(g.said) && g.said.length) ? g.said.map(flat) : [head]; if (sw.every(s => absorbed.some(a => a.includes(s)))) continue; }
      // 문장 끝말이 붙은 꼴("학점이야", "얼마인", "학점인지")은 끝말을 떼고 본다. 뗀 말이 질문 종류를 나타내는 말이면 주제 낱말이 아니다
      if (terms.length === 1) {
        const cp = deCopula(terms[0][0]);
        if (cp !== terms[0][0]) {
          if (FACET_WORDS.has(cp) || R_YEARISH.test(cp) || R_DATE_NOUN.test(cp)) continue;
          if (info.titleDf(cp) > 0) terms = [[cp, terms[0][1]]];
        }
      }
      // '졸업유예'를 '졸업'으로 줄였으면 버린 '유예'를 따로 적어 둔다. 고른 공지에 그 말이 없으면 근거 확인에서 걸러, 앞말만 맞는 다른 공지의 날짜로 답하지 않는다
      if (terms.length === 1 && info.titleDf(terms[0][0]) === 0) { const t0 = terms[0][0], st = stemOf(t0); if (st) { const rest = t0.slice(st.length); if (rest.length >= 2 && !R_TAIL_END.test(rest) && !FACET_WORDS.has(rest) && info.titleDf(rest) >= 2) tails.push({ tail: rest, whole: head, w: Math.log(1 + info.N / (1 + info.titleDf(rest))) }); terms = [[st, 0.9]]; extraAsk.push(st); } }
      // 복수 꼴(학생들 → 학생)은 원래 낱말로 본다. '○○자'(이수자 → 이수)는 원래 낱말로도 찾는다
      if (terms.length === 1 && terms[0][0].length >= 3) {
        const t0 = terms[0][0], st0 = t0.slice(0, -1);
        if (/들$/.test(t0) && info.titleDf(st0) > 0) { if (FACET_WORDS.has(st0)) continue; terms = [[st0, terms[0][1]]]; }
        else if (/자$/.test(t0) && !FACET_WORDS.has(st0) && !TITLE_STOP.has(st0) && info.titleDf(st0) > 0) terms.push([st0, 0.85]);
      }
      colloq.forEach((ct, ci) => { if (ct.some(([t]) => terms.some(([x]) => x === t))) { usedColloq.add(ci); for (const [t, w] of ct) if (!terms.some(([x]) => x === t)) terms.push([t, w]); } });
      const said = Array.isArray(g.said) ? g.said.length > 0 : true;  // 질문에 실제로 나온 낱말인가(엔진이 짐작해 넣은 묶음은 약하게)
      addGroup(terms.length === 1 ? terms[0][0] : head, terms, (+g.w || 1) * (said ? 1 : 0.35) * (g.aux ? 0.8 : 1), said, g.aux, Array.isArray(g.said) ? g.said.map(flat).filter(s => s.length >= 2) : []);
    }
    colloq.forEach((ct, ci) => { if (!usedColloq.has(ci)) addGroup(ct[0][0], ct, 1, true, false); for (const [t] of ct) extraAsk.push(t); });
    // 붙여 쓴 낱말 안에 다른 묶음의 낱말이 들어 있으면(모의토익 ⊃ 토익) 그 묶음의 동의어로 바꾼 꼴(모의toeic)도 같은 낱말로 본다
    const lexG = (U.groups || []).filter(g => g && !g.bonus && Array.isArray(g.said) && g.said.length && (g.terms || []).length > 1);
    for (const g of groups) {
      if (g.terms.length !== 1) continue;
      const t0 = g.terms[0][0];
      for (const L of lexG) for (const s0 of L.said) {
        const s = flat(s0);
        if (s.length < 2 || s === t0 || !t0.includes(s)) continue;
        for (const [x0, w] of L.terms) { const x = flat(x0); if (x === s || (+w || 0) < 0.85) continue; const alt = t0.replace(s, x); if (info.titleDf(alt) > 0 && !g.terms.some(([y]) => y === alt)) { g.terms.push([alt, 0.95]); if (!g.known) { g.known = true; g.w = Math.log(1 + info.N / (1 + info.titleDf(alt))) * (g.w / 0.3); } } }
      }
    }
    for (const t of negationTerms(q, info, flat)) { addGroup(t, [[t, 1]], 1, true, false); extraAsk.push(t); }
    // '휴학생', '졸업생'은 사람을 가리키는 말이다. 앞말(휴학, 졸업)이 따로 나오지 않았으면 그 일을 물은 것이 아니다('휴학생인데 복학 신청 언제야')
    { const qf = flat(env.askQ || q);
      for (const g of groups) if (/^(?:휴학|복학|졸업|편입|재입학|입학|자퇴|제적)$/.test(g.label) && qf.includes(g.label + '생') && !qf.split(g.label + '생').join(' ').includes(g.label) && groups.some(o => o !== g && o.said && o.known && !o.aux && !o.label.startsWith(g.label))) g.w *= 0.35; }
    // '교환학생 준비하는 법'의 '준비하는'은 찾을 일의 이름이 아니다. 다른 이름말이 함께 있으면 공지를 고르는 데서 거의 보지 않는다
    for (const g of groups) if (!g.aux && rawWords.some(w => w !== g.label && w.startsWith(g.label) && R_TOPIC_DO.test(w)) && !rawWords.includes(g.label) && groups.some(o => o !== g && o.said && o.known && !o.aux)) { g.aux = true; g.w *= 0.15; }
    // 계절·방학 낱말뿐인 묶음은 약하게 본다: 계절이 맞는지는 학기 맞춤(동계, 하계)에서 따로 따진다
    const ysQ = yearSemOf(q);
    if (ysQ.sem === 'W' || ysQ.sem === 'S') for (const g of groups) if (g.terms.every(([t]) => R_SEASON.test(t))) g.w *= 0.35;
    // 본문 항목을 찾을 낱말: 질문의 내용어. 질문 종류를 나타내는 말과 연·학기는 뺀다
    const plainWord = w => { const cp = deCopula(w); return (cp !== w && (FACET_WORDS.has(cp) || info.titleDf(cp) > 0)) ? cp : w; };
    const words = [...new Set((U.words || []).map(flat).map(plainWord).filter(w => w.length >= 2 && !R_YEARISH.test(w) && !/^(?:일반|학사|행사|장학)공지$/.test(w) && !(payout && flat(payout[1]).startsWith(w))))];
    const tterms = temporalTerms(q).map(flat).filter(w => w.length >= 3);
    // 상태 질문(지금 신청할 수 있어?). '나도 지원할 수 있어? 조건이 뭐야?'처럼 다른 것을 함께 물으면 '지금' 같은 말이 있을 때만 상태 질문으로 본다
    const factF = facets.filter(f => f.key !== 'when' && f.key !== 'how' && f.key !== 'limit' && f.key !== 'result');
    // 대상이 되는지를 물은 말('수료생도 수강신청 할 수 있어?')은 지금 되는지를 묻는 상태 질문이 아니다. 그 대상이 적힌 줄이 답이다
    const eligQ = !!(env.A && typeof env.A.asksEligibility === 'function' && env.A.asksEligibility(env.normQ || q));
    const teamQ = R_TEAM_Q.test(q), teamList = teamQ && (R_TEAM_LISTY.test(q) || !!env.listFields);
    const statusQ = !eligQ && (P.time === 'open' || R_STATUS_Q.test(q)) && (!!env.listFields || /지금|현재|아직|오늘|요즘|이제|당장/.test(q) || (!factF.length && !(teamQ && !teamList)));
    // 상 이름으로 쓴 '대상'(대상 상금, 대상은 얼마): 본문에서 찾을 낱말이다
    if (/대상\s*(?:상금|수상|팀|작품)|대상(?:은|이)\s*(?:얼마|몇)/.test(q)) extraAsk.push('대상');
    // 회차를 짚은 질문('분할납부 4차 언제까지야')이면 본문에서도 그 회차의 줄('4회차 등록기간')을 찾는다
    const rounds = roundsOf(env.askQ || q);
    for (const r of rounds) extraAsk.push(r + '차', r + '회차');
    // 묶음마다 질문에서 그 묶음을 만든 낱말(엔진이 동의어로 묶은 것)
    const saidOf = new Map();
    for (const g of (U.groups || [])) { if (!g || g.bonus || !Array.isArray(g.said)) continue; for (const s0 of g.said) { const s = flat(s0); if (s.length < 2) continue; let L = saidOf.get(s); if (!L) saidOf.set(s, L = []); for (const [t, w] of (g.terms || [])) if ((+w || 0) >= 0.6) L.push(flat(t)); } }
    // 상금을 물었으면 상금은 찾는 값이다. 주제 낱말이 따로 있으면 제목에 '상금'이 적힌 다른 글로 끌려가지 않게 공지를 고르는 데서 뺀다
    const prizeQ = !payout && R_PRIZE_Q.test(q);
    if (prizeQ) {
      if (!facets.some(f => f.key === 'cost')) facets = facets.concat(FACETS.find(f => f.key === 'cost'));
      const rest = groups.filter(g => !R_PRIZE_GROUP.test(g.label));
      if (rest.length < groups.length && rest.some(g => g.said && g.known && !g.aux) && !(P && (P.list || P.time))) groups.splice(0, groups.length, ...rest);
    }
    return { U, P, prizeQ, teamQ, facets, groups, tails, words, extraAsk, submitPlace: !!submitM, payQ: payQ || /등록금/.test(q), payHow: payQ && !asksWhen(facets), payout: !!payout, tterms, statusQ, consequenceQ, end: askedEnd(env.rawQ || q, facets), saidOf, qFlat: flat(env.askQ || q), scheduleQ: /일정|스케줄/.test(q), applyQ: R_APPLY_Q.test(q), leadQ: R_LEAD_Q.test(q), ys: yearSemOf(q), rounds, board: P.board || '' };
  }

  // ───────── 고르기 ─────────
  function recencyPenalty(age) {
    if (age <= 150) return Math.max(0, age) * 0.0002;
    return Math.min(0.85, 0.03 + 0.13 * (age - 150) / 365 + (age > 730 ? 0.1 : 0));
  }
  /* 글이나 질문이 말하는 대상. '신입생'을 물었는데 제목이 '편입생'뿐이면 다른 사람을 위한 글이다 */
  const AUD_KINDS = [/신입생|새내기|신\s*[·ㆍ∙.]?\s*편입/, /편입/, /재학생/, /대학원/];
  const audOf = s => AUD_KINDS.map((r, i) => (r.test(s) ? i : -1)).filter(i => i >= 0);
  const R_AUDIENCE = /신입생|편입생|신\s*[·ㆍ∙.]?\s*편입|대학원|외국인|유학생|교직원|교원/;
  /* '며칠 전까지 신청해야 해'처럼 앞선 날수를 묻는 말과, 그 답이 적힌 줄(훈련일 3일 전까지) */
  const R_START_Q = /언제(?:부터)?\s*(?:시작|개강|열려|열리)|(?:시작|개강)(?:은|이|일|하는\s*날)?[^.?!]{0,6}언제/;
  const R_LEAD_Q = /(?:며칠|몇\s*(?:일|주|시간|달|개월))\s*전(?:까지|에|부터)/;
  const R_LEAD_A = /\d+\s*(?:일|주일?|시간|개월)\s*전(?:까지|에|부터)/;
  const R_RESULT_Q = /결과|발표|합격|명단|선정|폐강|붙었|떨어졌|뽑혔/;
  const R_RESULT_T = /결과|합격자|최종\s*합격|명단|당선작|수상자|시상식|폐강|발표일/;
  const monthSem = iso => { const m = +iso.slice(5, 7); return (m >= 2 && m <= 7) ? '1' : '2'; };
  /* 글이나 질문이 말하는 회차('2차 신청', '제2차', '4-6차'). '4차 산업', '2차전지', '1차원', '1차시'는 회차가 아니다 */
  const R_ROUND = /(?:^|[^\d.,])([1-9])(?:\s*[-~]\s*([1-9]))?\s*차(?!\s*(?:산업|전지|원(?![가-힣]*서)|방정식|함수|시(?!험)|량|년))/g;
  function roundsOf(s) {
    const out = [];
    for (const m of String(s || '').matchAll(R_ROUND)) for (let k = +m[1]; k <= Math.max(+m[1], +(m[2] || 0)); k++) if (!out.includes(k)) out.push(k);
    return out;
  }

  const installment = (env, an, d) => an.payQ && /분할|분납/.test(d.title || '') && !/분할|분납|나눠|나누|할부|\d\s*(?:회차|차)/.test(env.rawQ);
  /* 1단계: 제목과 별칭만 본다(빠름). 2단계 scoreFull에서 본문과 상태를 더한다 */
  function scoreTitle(env, an, d, prior) {
    const info = env.info;
    const tm = info.tMain.get(d.id) || '', ta = info.tAll.get(d.id) || '';
    let af = null;
    const per = [];
    const matched = [];
    let titleHit = 0, tsGot = 0, tsTot = 0;
    for (const g of an.groups) {
      let best = 0, inTitle = false;
      for (const [t, w] of g.terms) { if (w > best && tm.includes(t)) { best = w; inTitle = true; } }
      if (best < 0.8) for (const [t, w] of g.terms) { if (0.8 * w > best && ta.includes(t)) { best = 0.8 * w; inTitle = true; } }
      if (inTitle) { titleHit++; for (const [t] of g.terms) matched.push(t); }
      if (best < 0.6) {
        if (af == null) af = info.aliasFlat(d);
        // 형제 글의 제목에만 있고 이 글 제목에는 없는 말은 이 글의 별칭이 아니다
        if (af) { const kinT = info.aliasKin(d); for (const [t, w] of g.terms) if (0.6 * w > best && af.includes(t) && !(kinT.includes(t) && !ta.includes(t))) best = 0.6 * w; }
      }
      per.push(best);
      if (g.said && !g.aux && g.known) { tsTot += g.w; if (inTitle) tsGot += g.w; }
    }
    // 제목에 질문과 상관없는 낱말이 많으면(다른 세부 주제) 깎는다
    let ex = 0, mt = 0;
    for (const [w, k] of (info.tToks.get(d.id) || [])) {
      const idf = info.tokIdf(w) * k;
      let c = 0;
      for (const t of matched) {
        if (t.includes(w)) { c = 1; break; }
        if (!w.includes(t)) continue;
        const rem = w.replace(t, '');                                    // '성적확인'의 '확인'처럼 남은 말이 주제를 가르지 않는 말이면 다 덮은 것으로 본다
        if (TITLE_STOP.has(rem) || FACET_WORDS.has(rem)) { c = 1; break; }
        c = Math.max(c, t.length / w.length);
      }
      mt += idf * c; ex += idf * (1 - c);
    }
    const extra = (ex + mt) ? ex / (ex + mt) : 0;
    const dys = info.ys.get(d.id) || {};
    let adj = 0, ysMatch = false;
    if (an.ys.acad && dys.acad) { if (an.ys.acad === dys.acad && an.ys.half === dys.half) { adj += 0.18; ysMatch = true; } else adj -= 0.35; }
    else if (an.ys.ym && an.ys.ym.length && dys.ym && dys.ym.length) { if (an.ys.ym.some(k => dys.ym.includes(k))) { adj += 0.18; ysMatch = true; } else adj -= 0.35; }
    else if (an.ys.y) { if (dys.y === an.ys.y || (dys.all || []).includes(an.ys.y) || (dys.tm && sameTerm(dys, an.ys))) { adj += 0.18; ysMatch = true; } else if (dys.y) adj -= 0.35; }
    let rb = 0;
    if (an.rounds.length && roundsOf(d.title).some(r => an.rounds.includes(r))) { rb = 0.1; adj += rb; }
    if (an.ys.mon && dys.mon && !(an.ys.ym && an.ys.ym.length && dys.ym && dys.ym.length)) adj += (an.ys.mon === dys.mon ? 0.12 : -0.2);
    if (an.ys.sem) {
      if (dys.sem && semType(an.ys.sem) === semType(dys.sem)) adj += (an.ys.sem === dys.sem ? 0.10 : -0.30);
      // 정규학기를 물었는데 계절학기 글이거나 그 반대. 질문이나 제목이 둘 다 말했으면 깎지 않는다. '겨울에 다녀오는'처럼 철을 때로만 말한 질문은 학기를 짚은 것이 아니다
      else if (dys.sem && (/[12]/.test(an.ys.sem) || R_SEASON_TERM.test(env.rawQ)) && ![an.qFlat, d.title || ''].some(t => /[12]\s*학기/.test(t) && /동계|하계|여름|겨울|계절/.test(t))) adj -= 0.30;
      else if (!dys.sem && semType(an.ys.sem) === 'term') adj += (monthSem(d.date) === an.ys.sem ? 0.04 : -0.04);   // 제목에 학기가 없으면 올라온 달로 짐작한다
    }
    const age = env.T - dnumOf(d.date);
    // 학교가 게시판 맨 위에 고정해 둔 글(유고결석 기준, 학사 서류양식)은 지금도 쓰는 안내라 오래됐다고 깎지 않는다
    if (!ysMatch) adj -= recencyPenalty(d.pin ? Math.min(age, 150) : age) * (an.statusQ ? 1.5 : 1);
    const isResult = !!(env.A.isResultNotice && env.A.isResultNotice(d));
    if (isResult && R_RESULT_T.test(d.title || '')) adj += R_RESULT_Q.test(env.rawQ) ? 0.05 : -0.12;
    if (R_AMEND_T.test(d.title || '')) adj += R_CHANGE_Q.test(env.rawQ) ? 0.12 : 0.02;       // 바뀐 내용을 알리는 글: 질문이 바뀐 것을 물으면 더 높게
    if (R_AUDIENCE.test(d.title) && !/재학생|학부/.test(d.title) && !R_AUDIENCE.test(env.rawQ)) adj -= 0.05;      // 대상을 좁힌 글(신입생용 등)은 질문이 그 대상을 말할 때만
    { const qa = audOf(env.rawQ), ta = audOf(d.title || ''); if (qa.length && ta.length && !qa.some(x => ta.includes(x))) adj -= 0.2; }
    if (installment(env, an, d)) adj -= 0.2;   // 등록금 내는 때를 물었는데 나눠 내기를 말하지 않았으면 분할납부 안내는 뒤로 둔다
    if (!an.board) adj += (d.board === '일반공지' || d.board === '학사공지') ? 0.02 : -0.08;   // 게시판을 말하지 않은 질문은 일반공지·학사공지를 먼저 본다
    adj += prior || 0;
    // 질문이 제목의 낱말을 빠짐없이 옮겼으면(공지 이름으로 묻기) 그 글이다: '참가팀 1차 선발 안내'와 '참가팀 모집 안내'처럼 주제 낱말이 같은 글을 가른다
    const tl = namedWords(info.tLit.get(d.id) || [], an.ys.sem, an.qFlat);
    const lit = (tl.length >= 3 && tl.every(w => an.qFlat.includes(w))) ? 1 : 0;
    if (lit) adj += 0.05;
    const sc = { d, per, extra, adj, rb, age, titleHit, lit, titleShare: tsTot ? tsGot / tsTot : 0, st: null };
    finish(an, sc);
    return sc;
  }
  function finish(an, sc) {
    let got = 0, tot = 0;
    an.groups.forEach((g, i) => { got += g.w * sc.per[i]; tot += g.w; });
    sc.cover = tot ? got / tot : 0;
    sc.s = sc.cover * (1 - 0.4 * sc.extra) + sc.adj + (sc.stAdj || 0);
  }
  function scoreFull(env, an, sc) {
    const d = sc.d;
    // 제목에 없는 낱말은 본문에서 찾는다(무게 절반)
    if (sc.per.some(v => v < 0.5)) {
      const bf = env.flat(d.body || '');
      if (bf) an.groups.forEach((g, i) => { if (sc.per[i] < 0.5) for (const [t, w] of g.terms) if (0.5 * w > sc.per[i] && bf.includes(t)) sc.per[i] = 0.5 * w; });
    }
    let st = null;
    try { st = env.A.statusAt(d, env.today, env.hm); } catch (_) { st = null; }
    sc.st = st;
    let a = 0;
    const state = st && st.state;
    if (state === 'open') a += an.statusQ ? 0.08 : 0.04;
    else if (state === 'upcoming') a += an.statusQ ? 0.06 : 0.03;
    else if (state === 'rolling' || state === 'noend') a += 0.02;
    else if (state === 'event' && st.rel !== 'past') a += 0.04;                    // 지금 진행 중이거나 곧 열리는 일정
    else if (state === 'closed' && st.days != null && st.days <= 45) a += 0.02;    // 막 끝난 글이 오래전에 끝난 글보다 가깝다
    // 제목에 적힌 기간이 한 달 넘게 지난 글('2025. 08. 26 ~ 12. 31 … 교육 실시')은 끝난 글로 본다
    if (state !== 'open' && state !== 'upcoming') { const sp = dateSpan(d, cleanTitle(d.title)); if (sp && env.T - sp.e > 30) a -= 0.06; }
    // 날짜를 물었고, 물은 말 그대로를 이름으로 단 날짜 줄이 이 글에 있으면 그 글이 답을 가진 글이다
    if (an.facets.some(f => f.key === 'when') && Array.isArray(d.per) && d.per.length) {
      if (env.stageW === undefined) env.stageW = stageWords(env);
      const same = env.stageW ? d.per.filter(p => p && p.lc && p.label && (p.start || p.end) && env.stageW.exact(p.label, env.info.tAll.get(d.id) || '')) : [];
      if (same.length) a += same.some(p => (p.end || p.start) >= env.today) ? 0.22 : 0.1;   // 아직 오지 않은 날짜를 먼저
    }
    if (an.prizeQ) a += prizeOf(d) ? 0.12 : /상금|시상(?!식)|포상/.test(d.body || '') ? 0.06 : 0;   // 상금을 물었으면 상금이 적힌 글이 답을 가진 글이다
    if (an.leadQ && R_LEAD_A.test(d.body || '')) a += 0.05;                       // 앞선 날수를 물었으면 그 날수를 적은 글이 답을 가진 글이다
    sc.stAdj = a;
    finish(an, sc);
    return sc;
  }

  const R_STAGE = /^(?:예선|본선|결선|예심|본심)$/;
  /* 다른 학교에서 듣는 과목의 안내(학점교류)인데 질문이 교류도 그 학교도 말하지 않았는가 */
  const awayNotice = (env, d) => {
    const t = String(d.title || '');
    if (!/학점\s*교류/.test(t) || /교류/.test(env.rawQ)) return false;
    return !(t.match(/[가-힣]{2,}대(?=[)_\]\s,·]|학교|$)/g) || []).some(u => u !== '항공대' && env.rawQ.includes(u));
  };
  function collectCandidates(env, an, res, raw) {
    const byId = env.agent.byId, out = new Map();
    let deep = true;                                                    // 본문까지 본 검색에서 나온 후보인가
    const add = (id, prior) => {
      if (!id || typeof id !== 'string' || id[0] !== 'n') return;
      const d = byId.get(id); if (!d || !d.date) return;
      if (d.date > env.today) return;                                   // 기준일 뒤에 올라온 글은 아직 없는 글이다
      const cur = out.get(id);
      if (cur == null) out.set(id, { prior, deep }); else { if (prior > cur.prior) cur.prior = prior; if (deep) cur.deep = true; }
    };
    const rawCards = (raw && Array.isArray(raw.cards)) ? raw.cards : [];
    rawCards.forEach((c, i) => add(c && c.id, i === 0 ? 0.02 : i === 1 ? 0.012 : i === 2 ? 0.008 : 0.004));
    for (const c of ((raw && raw.near) || [])) add(c && c.id, 0);
    if (raw && raw.bestOther) add(raw.bestOther.id, 0);
    for (const c of (res.cards || [])) add(c && c.id, 0);
    for (const c of (res.near || [])) add(c && c.id, 0);
    let bm = [];
    try { bm = env.agent.bm25(env.normQ, 50, false) || []; } catch (_) { bm = []; }
    for (const x of bm) add(x && x.id, 0);
    // 제목에 질문의 주제 낱말이 든 글을 모두 후보에 넣는다(검색 순위 밖에 있는 최신 글을 놓치지 않게)
    deep = false;
    const keys = [];
    for (const g of an.groups) if (g.known && g.said && !g.aux) for (const [t, w] of g.terms) if (w >= 0.85) keys.push(t);
    if (keys.length) {
      const hits = [];
      for (const [id, ta] of env.info.tAll) { for (const t of keys) if (ta.includes(t)) { hits.push(id); break; } }
      if (hits.length > 600) {                                           // 아주 흔한 낱말이면 최근 2년 글만
        const lim = env.T - 730;
        for (const id of hits) { const d = byId.get(id); if (d && dnumOf(d.date) >= lim) add(id, 0); }
      } else for (const id of hits) add(id, 0);
    }
    // 대회 이름 없이 단계만 말하고 서류, 방법을 물었으면('예선 제출 서류') 그 단계의 날짜가 아직 남은 공지를 물은 것이다. 그런 공지가 하나뿐일 때만 쓴다
    if (an.groups.length && an.groups.every(g => R_STAGE.test(g.label)) && !an.facets.some(f => f.key === 'when' || f.key === 'result')) {
      const live = (env.agent.docs || []).filter(d => d && d.hb && d.per && d.date <= env.today && env.T - dnumOf(d.date) <= 200
        && d.per.some(p => p && p.lc && p.label && (p.end || p.start || '') >= env.today && an.groups.every(g => env.flat(p.label).includes(g.label))));
      if (live.length && new Set(live.map(d => env.info.tAll.get(d.id))).size === 1) { env.nextOnly = new Set(live.map(d => d.id)); for (const d of live) add(d.id, 0); }
    }
    if (an.facets.some(f => f.key === 'when' || f.key === 'result')) {
      if (env.stageW === undefined) env.stageW = stageWords(env);
      const next = [];
      if (env.stageW) for (const d of env.agent.docs || byId.values()) {
        if (!d || !d.hb || !d.per || d.date > env.today || env.T - dnumOf(d.date) > 200 || awayNotice(env, d)) continue;
        if (d.per.some(p => p && p.lc && p.label && (p.end || p.start || '') >= env.today && env.stageW.exact(p.label, env.info.tAll.get(d.id) || ''))) { add(d.id, 0); next.push(d.id); }
      }
      // 그런 날짜가 남은 공지가 하나뿐이면(게시판만 다른 같은 글은 하나로 친다) 그 공지를 물은 것이다: '예선 결과 발표 언제야'
      const alone = ids => (ids.length && new Set(ids.map(id => env.info.tAll.get(id))).size === 1 ? new Set(ids) : null);
      env.nextOnly = alone(next);
      // 이름의 한 조각만 물은 말과 같은 것('본선 언제야' ↔ '본선 및 시상')은 따로 모은다. 고른 글의 날짜가 모두 지났을 때만 쓴다
      env.nextPart = null;
      if (env.stageW && !env.nextOnly && an.facets.some(f => f.key === 'when')) {
        const part = [];
        for (const d of env.agent.docs || byId.values()) {
          if (!d || !d.hb || !d.per || d.date > env.today || env.T - dnumOf(d.date) > 200 || awayNotice(env, d)) continue;
          if (d.per.some(p => p && p.lc && p.label && (p.end || p.start || '') >= env.today && env.stageW.part(p.label, env.info.tAll.get(d.id) || ''))) part.push(d.id);
        }
        env.nextPart = alone(part);
        if (env.nextPart) for (const id of part) add(id, 0);
        // 물은 말 하나는 날짜 이름표에, 나머지는 제목에 있는 것('계절학기 성적 언제 나와' ↔ 「겨울 계절학기 실시 안내」의 '성적상담기간')도 고른 글의 날짜가 모두 지났을 때만 쓴다
        env.nextWord = null;
        if (!env.nextPart && !an.ys.y) {
          const word = [];
          for (const d of env.agent.docs || byId.values()) {
            if (!d || !d.hb || !d.per || d.date > env.today || env.T - dnumOf(d.date) > 200 || awayNotice(env, d) || (an.ys.sem && (env.info.ys.get(d.id) || {}).sem !== an.ys.sem)) continue;
            if (d.per.some(p => p && p.lc && p.label && (p.end || p.start || '') >= env.today && env.stageW.word(p.label, env.info.tAll.get(d.id) || ''))) word.push(d.id);
          }
          env.nextWord = alone(word);
          if (env.nextWord) for (const id of word) add(id, 0);
        }
      }
    }
    return out;
  }

  /* 글에 적힌 날짜가 있고 그 날짜가 모두 기준일 앞인가 */
  const allPast = (env, d) => { const ps = (d.per || []).filter(p => p && (p.end || p.start)); return ps.length > 0 && ps.every(p => (p.end || p.start) < env.today); };

  /* 질문이 짚은 날('6월 15일 사랑의 헌혈')과 기수('11기 추가 모집'). '6월 15일 기준', '6월 15일에 올라온'은 물은 때이거나 글이 올라온 날이라 그 일의 날이 아니다 */
  const R_DAY_Q = /(?<![\d.\/])(?:(20\d{2})\s*[년.\/-]\s*)?(\d{1,2})\s*(?:월\s*|[.\/]\s*(?=\d{1,2}(?![\d.]*\d)))(\d{1,2})(?:\s*일)?(?![\d%])(?:\s*[(（][월화수목금토일][)）])?/;
  const R_DAY_OTHER = /^\s*(?:자로|자\s|자의|날짜|기준|현재|시점|당시|까지|마감|이후|부터|이전|전에|뒤|에?\s*(?:올라|올린|게시|등록|쓴|쓰인|작성|공지|나온|뜬)|학점|점|배|명|개)/;
  function askedDay(env, an) {
    if (an.P && (an.P.post || an.P.dl)) return null;
    const q = String(env.rawQ || ''), m = R_DAY_Q.exec(q);
    if (!m || +m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > 31) return null;
    if (R_DAY_OTHER.test(q.slice(m.index + m[0].length)) || /오늘이?\s*$|^\s*(?:지금이|오늘은)/.test(q.slice(0, m.index))) return null;
    return { y: m[1] ? +m[1] : 0, md: String(+m[2]).padStart(2, '0') + '-' + String(+m[3]).padStart(2, '0'), text: +m[2] + '월 ' + +m[3] + '일' };
  }
  const titleDays = t => [...String(t || '').matchAll(/(?:(20\d{2}|\d{2})\s*[.년\/-]\s*)?(\d{1,2})\s*[.월\/]\s*(\d{1,2})(?!\d)/g)].filter(m => +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31).map(m => String(+m[2]).padStart(2, '0') + '-' + String(+m[3]).padStart(2, '0'));
  const R_ORD = /(?:^|[^\d.,~\-])(?:제\s*)?(\d{1,3})\s*(기|회)(?=$|\s|[(（)）\]」'’"”.,·]|생|모집|추가|신입|수습|졸업|정기|공채|[은는을를의도](?![가-힣]))/g;
  const ordsOf = s => [...String(s || '').matchAll(R_ORD)].map(m => [+m[1], m[2]]);
  /* 맨 앞에 고른 글이 질문이 짚은 날이나 기수의 글이 아니면, 같은 일을 다룬 글 가운데 그 날(기수)의 글로 바꾼다. 없으면 그 글이 없다고 알릴 거리를 남긴다 */
  function pinMark(env, an, top, scored) {
    env.markRef = null;
    const day = askedDay(env, an), ords = ordsOf(env.askQ || env.rawQ);
    if (!day && !ords.length) return top;
    const key = env.info.topicKey(top.d);
    const near = x => x.titleHit >= top.titleHit && x.titleShare >= top.titleShare - 0.1;
    const pool = scored.filter(x => x !== top && near(x)).concat(env.info.sameTopic(top.d, 3).filter(d => d.date <= env.today && d !== top.d && !scored.some(x => x.d === d)).map(d => scoreFull(env, an, scoreTitle(env, an, d, 0))));
    const far = d => Math.abs(env.T - dnumOf(d.date));
    if (day) {
      const yes = iso => String(iso || '').slice(5) === day.md && (!day.y || +String(iso).slice(0, 4) === day.y);
      const on = d => titleDays(d.title).includes(day.md) || (d.per || []).some(p => p && (yes(p.start) || yes(p.end)));
      const within = d => (d.per || []).some(p => p && p.start && p.end && [env.T - 400, env.T + 200].every(Number.isFinite) && String(p.start).slice(0, 4) === String(p.end).slice(0, 4) && String(p.start).slice(5) <= day.md && day.md <= String(p.end).slice(5));
      const said = new RegExp('(?:^|[^\\d])0?' + +day.md.slice(0, 2) + '\\s*[.월\\/]\\s*0?' + +day.md.slice(3) + '(?!\\d)');
      if (!on(top.d) && !within(top.d) && !said.test(String(top.d.body || ''))) {
        const hit = pool.filter(x => on(x.d)).sort((a, b) => far(a.d) - far(b.d))[0];
        if (hit) return hit;
        if (titleDays(top.d.title).length) env.markRef = { what: day.text, kind: 'day' };
      }
    }
    for (const [n, u] of ords) {
      const own = ordsOf(top.d.title).filter(o => o[1] === u);
      if (!own.length || own.some(o => o[0] === n)) continue;
      const hit = pool.filter(x => ordsOf(x.d.title).some(o => o[0] === n && o[1] === u)).sort((a, b) => (b.s - a.s) || String(b.d.date).localeCompare(String(a.d.date)))[0];
      if (hit) return hit;
      env.markRef = { what: n + u, kind: 'ord', later: n > Math.max(...own.map(o => o[0])), got: Math.max(...own.map(o => o[0])) + u };
    }
    return top;
  }

  const R_LATER_STEP = /최종|추가|연장|재공고|재모집|재공지|마지막|잔여|미달|미납/;
  const R_UNDO_STEP = /신청\s*(?:변경|취소|포기|철회)/;                           // 이미 신청한 사람이 고치거나 무르는 일을 알리는 글
  // 제목에서 연도·학기만 바뀐 같은 부서의 글. 새 공지에서 쓰는 항목명이 바뀌어도
  // 옛 공지에 질문과 똑같은 항목명이 있다는 이유만으로 이전 학기로 돌아가지 않는다.
  function earlierEdition(env, an, current, other) {
    if (!current || !other || !(other.date < current.date) || current.dept !== other.dept || current.board !== other.board) return false;
    if (an.ys.y || an.ys.sem || an.ys.mon || an.rounds.length) return false;
    const title = d => (env.info.tLit.get(d.id) || []).filter(w => !R_SEASON_TOK.test(w) && !R_NOTE_TOK.test(w)).join('');
    const key = title(current);
    return key.length >= 6 && key === title(other);
  }

  // 수치를 물으면, 곁가지 글의 제목에서 낱말 조각만 맞은 것보다 물은 주제와 값이
  // 실제 한 줄에 함께 있는 글이 강한 근거다. 먼저 고른 글에 이미 근거가 있으면 유지한다.
  function valueSource(env, an, top, scored) {
    if (an.statusQ || an.prizeQ || an.rounds.length || env.listAsk || env.listZero || top.lit) return top;
    const numeric = an.facets.filter(f => R_AMOUNT_KEY.test(f.key) || f.key === 'cost');
    // 수량 단위를 말하지 않고 자격 항목 이름만 물었으면, 해당 항목에 조건 값도 명시된 때만 바꾼다.
    const who = an.facets.length === 1 && an.facets[0].key === 'who' && an.facets[0];
    if (!who && (numeric.length !== 1 || an.facets.some(f => f.key === 'when' || f.key === 'result'))) return top;
    const facet = who || numeric[0];
    const need = who ? /[:：]\s*\S.*\d|\d[^\n]{0,12}(?:이상|이하|이내|초과|미만)/ : facet.key === 'cost' ? FACET_NUMERIC.cost : amountNeed(facet);
    const names = an.groups.filter(g => g.said && !g.aux && g.known && g.label.length >= 2 && !GATE_GENERIC.test(g.label)
      && !R_FIELD_WORD.test(g.label) && !FACET_WORDS.has(g.label) && !GATE_STOP.has(g.label)).map(g => g.label);
    if (names.length < 2 || !names.some(w => w.length >= 3)) return top;
    const title = d => env.info.tAll.get(d.id) || '';
    const all = d => names.every(w => title(d).includes(w) || flatBody(env, d).includes(w));
    // 수량 단위 앞을 띄어 써도 한 묶음으로 본다. 수치 자체는 같아도 다른 항목의 값일 수 있다.
    const matched = facet.q && String(env.rawQ || '').match(facet.q);
    const unit = matched ? env.flat(matched[0]) : '';
    const field = unit.length >= 2 && names.find(w => an.qFlat.includes(w + unit));
    const missing = field && !flatBody(env, top.d).includes(field + unit) && !title(top.d).includes(field + unit);
    if (who && !missing) return top;
    const hasValue = all(top.d) && need.test(top.d.body || '');
    if (hasValue && !missing) return top;
    const ys = an.ys;
    for (const x of scored) {
      if (top.s - x.s > 0.2) break;
      const d = x.d;
      if (x === top || !d.hb || !x.titleHit || x.cover < 0.6 || d.board !== top.d.board || awayNotice(env, d)) continue;
      const y = env.info.ys.get(d.id) || {};
      if (ys.y ? y.y !== ys.y && !(y.all || []).includes(ys.y) : env.T - dnumOf(d.date) > 400) continue;
      if ((ys.sem && y.sem !== ys.sem) || (ys.ym.length && !ys.ym.some(m => (y.ym || []).includes(m))) || earlierEdition(env, an, top.d, d)) continue;
      if (!names.some(w => title(d).includes(w) && !title(top.d).includes(w)) || !all(d)) continue;
      const lines = String(d.body || '').split('\n').filter(l => need.test(l)).map(l => env.flat(l));
      if (who) {
        if (x.cover >= top.cover && title(d).includes(field) && lines.some(l => l.includes(field + unit))) return x;
        continue;
      }
      if (missing && names.every(w => w === field || title(d).includes(w)) && lines.some(l => l.includes(field + unit))) return x;
      if (!hasValue && x.cover + 0.01 >= top.cover && lines.some(l => names.some(w => l.includes(w)))) return x;
    }
    return top;
  }

  // 제목에 적힌 학기의 차례(1학기, 하계, 2학기, 동계). 학기가 없으면 0
  const termNoOf = (env, d) => { const y = env.info.ys.get(d.id) || {}; return y.y && y.sem ? y.y * 10 + '1S2W'.indexOf(y.sem) : 0; };
  // 더 새 글 가운데 물은 이름이 기간의 이름표에 적혀 있고 그 기간이 아직 지나지 않은 글. 이름표에 없는 말은 제목에 있어야 하고, 지난 글과 같은 일을 다룬 글이어야 한다
  const heldPeriod = (env, an, past) => {
    const flat = env.flat || makeFlat(env.KS), words = [...new Set(an.groups.filter(g => g.said && !g.aux && !GATE_GENERIC.test(g.label) && !R_FIELD_WORD.test(g.label) && !FACET_WORDS.has(g.label) && !GATE_STOP.has(g.label)).map(g => flat(g.label)))].filter(w => w.length >= 2);
    if (words.length < 2) return null;
    const theme = (env.info.tLit.get(past.id) || []).filter(w => w.length >= 3 && !R_SEASON_TOK.test(w) && !R_NOTE_TOK.test(w) && !GATE_GENERIC.test(w) && !/학기$|학년도$|^\d|(?:안내|신청자?|대상자?|모집|공지|제출)$/.test(w) && !words.includes(w)).concat(words);
    return env.agent.docs.filter(d => d.date > past.date && d.date <= env.today && (d.per || []).some(p => {
      if (!p || p.conf === 'low' || (p.end || p.start || '') < env.today) return false;
      const label = flat(p.label), title = flat(d.title), inLabel = words.filter(w => label.includes(w));
      return inLabel.length > 0 && inLabel.some(w => !title.includes(w)) && words.every(w => label.includes(w) || title.includes(w)) && theme.some(w => title.includes(w));
    })).sort((a, b) => String(b.date).localeCompare(String(a.date)))[0] || null;
  };
  // 앞의 글이 뒤의 글보다 새 학기의 글인가. 학기를 적지 않은 글은 열 달 넘게 새 글일 때만
  const laterTerm = (env, a, b) => { const x = termNoOf(env, a), y = termNoOf(env, b); return x && y ? x > y : dnumOf(a.date) - dnumOf(b.date) >= 300; };
  function pickPrimary(env, an, res, raw, only) {
    let stage1 = [];
    if (only && only.length) { for (const d of only) stage1.push(scoreTitle(env, an, d, 0)); }
    else { const cands = collectCandidates(env, an, res, raw); for (const [id, c] of cands) { const sc = scoreTitle(env, an, env.agent.byId.get(id), c.prior); sc.deep = c.deep; stage1.push(sc); } }
    if (an.board) { const inBoard = stage1.filter(x => x.d.board === an.board); if (inBoard.length) stage1 = inBoard; }
    // 목록으로 물은 질문이 교내·교외를 짚었으면 그 범위의 글만 후보로 둔다
    if (env.scopeOnly) stage1 = stage1.filter(x => x.d && scopeFits(env, env.scopeOnly, x.d));
    stage1.sort((a, b) => b.s - a.s);
    const scored = stage1.filter((sc, i) => i < 60 || sc.deep || (only && only.length)).map(sc => scoreFull(env, an, sc));
    const byScore = (a, b) => (b.s - a.s) || String(b.d.date).localeCompare(String(a.d.date));
    scored.sort(byScore);
    if (!scored.length) return null;
    // 상위 후보와 제목의 주제가 같은 더 새 글(같은 일의 다음 회차)이 후보에 없으면 넣는다
    if (!(only && only.length)) {
      const have = new Set(scored.map(x => x.d.id));
      let added = 0;
      for (const sc of scored.slice(0, 3)) for (const x of env.info.sameTopic(sc.d, 3)) {
        if (have.has(x.id) || !(x.date > sc.d.date) || x.date > env.today || (an.board && x.board !== an.board)) continue;
        if (env.scopeOnly && !scopeFits(env, env.scopeOnly, x)) continue;
        have.add(x.id); added++;
        scored.push(scoreFull(env, an, scoreTitle(env, an, x, 0)));
      }
      if (added) scored.sort(byScore);
    }
    let top = scored[0];
    // 누구인지를 나타내는 말('대학원생')만 맞고 물은 일('수강신청')은 제목에도 본문에도 없는 글은 물은 글이 아니다
    if (!(only && only.length) && an.groups.some(g => g.said && R_WHO_TOK.test(g.label))) {
      const topic = an.groups.map((g, i) => (g.said && !g.aux && g.known && !R_WHO_TOK.test(g.label) && !GATE_GENERIC.test(g.label) ? i : -1)).filter(i => i >= 0);
      if (topic.length && !topic.some(i => top.per[i] > 0)) top = scored.find(x => x.titleHit >= 1 && topic.some(i => x.per[i] >= 0.8)) || top;
    }
    // 질문이 콕 집은 드문 이름('명지병원')이 맨 앞 글에는 아예 없고 다른 글의 제목에 있으면, 질문을 뚜렷이 더 많이 덮는 그 글이 물은 글이다
    let byName = false;
    env.oldName = null;
    if (!(only && only.length)) {
      const whole = g => g.terms.filter(([, w]) => w >= 0.85).map(([t]) => t);
      const names = (d, ts) => ts.some(t => (env.info.tAll.get(d.id) || '').includes(t)) || (b => ts.some(t => b.includes(t)))(env.flat(d.body || ''));
      const faint = top.titleHit === 0 && env.T - dnumOf(top.d.date) > 400;   // 제목에는 없고 지난 글의 본문에 한 번 스친 이름은 그 글의 이야기가 아니다
      const at = an.groups.map((g, i) => (g.known && g.said && !g.aux && g.w >= 6 && !R_NOTE_TOK.test(g.label) && top.per[i] < 0.7 && (faint || !names(top.d, whole(g))) ? i : -1)).filter(i => i >= 0);
      const old = x => env.T - dnumOf(x.d.date) > 1095;
      // 3년 넘게 지난 글은 질문이 그 제목을 옮겼거나, 그 이름을 다룬 요즘 글이 하나도 없을 때만 쓴다(여럿이면 가장 나중 글)
      const raw = env.flat(env.rawQ);
      const copied = x => { const tl = env.info.tLit.get(x.d.id) || []; return tl.length >= 3 && tl.join('').length >= 10 && tl.every(w => an.qFlat.includes(w) || raw.includes(w)); };
      const gone = i => !(env.agent.docs || []).some(d => d && d.date && d.date <= env.today && env.T - dnumOf(d.date) <= 400 && names(d, whole(an.groups[i])));
      const pool = at.length ? scored.filter(x => x.titleHit >= 1 && x.cover >= top.cover + 0.2 && at.some(i => x.per[i] >= 0.8)) : [];
      let named = pool.find(x => !old(x) || copied(x));
      if (!named) {
        const last = i => pool.filter(x => x.per[i] >= 0.8).sort((a, b) => String(b.d.date).localeCompare(String(a.d.date)))[0];
        const k = at.find(i => last(i) && gone(i));
        if (k != null) { named = last(k); const lb = (an.groups[k].lit || [])[0] || an.groups[k].label, w0 = gateWords(env).find(w => w.includes(lb)); env.oldName = { name: w0 ? w0.replace(R_GATE_JOSA, '') : lb, id: named.d.id }; }
      }
      if (named) { top = named; byName = true; }
    }
    // 질문이 공지 제목을 통째로 옮겼으면 그 글이 물은 글이다(같은 일의 다른 회차 글이나 더 새 글로 바꾸지 않는다). 그런 글이 여럿이면 제목이 가장 긴 글, 그다음은 가장 나중 글
    if (!(only && only.length) && !byName) {
      const rawF = env.flat(env.rawQ), lit = x => env.info.tLit.get(x.d.id) || [];
      const term = x => { const y = env.info.ys.get(x.d.id) || {}; return (!an.ys.y || y.y === an.ys.y) && (!an.ys.sem || !y.sem || y.sem === an.ys.sem); };   // 질문이 말한 학년도와 학기의 글만(해 없이 학기만 말해도 본다)
      // '안내', '공고' 같은 꼬리말은 어느 제목에나 붙으니 옮겼는지 볼 때 세지 않는다. 제목 낱말은 질문 안에서 차례대로 이어진 한 덩어리여야 한다(뒤에 따로 나온 '신청'까지 끌어다 맞추지 않는다)
      const core = x => namedWords(lit(x), an.ys.sem, an.qFlat, rawF).filter(w => !R_TITLE_TAIL.test(w));
      // 낱말의 차례는 보지 않는다(제목의 괄호 속 낱말은 낱말 표에서 맨 뒤에 놓인다). 모두가 질문의 한 자리에 모여 있는지만 본다
      const inRow = (s, tl) => { let lo = Infinity, hi = -1; for (const w of tl) { const k = s.indexOf(w); if (k < 0) return false; lo = Math.min(lo, k); hi = Math.max(hi, k + w.length); } return hi - lo <= tl.join('').length + 2 * tl.length; };
      // 질문이 몇 월인지 적었으면 제목의 월이 다른 글은 물은 글이 아니다('9월 클리닉'을 물었는데 '8월 클리닉')
      const month = x => { const y = env.info.ys.get(x.d.id) || {}; return !an.ys.mon || !y.mon || y.mon === an.ys.mon; };
      // 연도를 말하지 않은 질문에서는 지금 고른 글보다 옛 글로 바꾸지 않는다(해마다 다시 올라오는 공지는 가장 새 글이 답이다). 회차를 짚었으면 그 회차의 글만
      const fresh = x => !!an.ys.y || String(x.d.date) >= String(top.d.date);
      const round = x => !an.rounds.length || roundsOf(x.d.title).some(r => an.rounds.includes(r));
      const whole = x => { const tl = core(x); return tl.length >= 3 && tl.join('').length >= 10 && x.d.date <= env.today && term(x) && month(x) && fresh(x) && round(x) && (inRow(an.qFlat, tl) || inRow(rawF, tl)); };
      const same = scored.filter(whole).sort((a, b) => (core(b).join('').length - core(a).join('').length) || String(b.d.date).localeCompare(String(a.d.date)));
      // 철 이름을 빼고서야 제목이 다 옮겨진 글은 갈래를 부른 것이지 그 글을 부른 것이 아니다. 아래에서 같은 갈래의 더 새 글로 바꿀 수 있게 둔다
      if (same.length) { top = same[0]; byName = !lit(top).some(w => R_SEASON_TOK.test(w) && !an.qFlat.includes(w) && !rawF.includes(w)); }
    }
    // 회차를 짚은 질문('국가장학금 2차 신청'): 그 회차의 글을 다른 회차의 글로 바꾸지 않는다. 더 뒤 학기의 앞 회차 글로 바꾸는 것(지난 학기 2차 → 새 학기 1차)만 지금의 일이라 두고, 물은 회차는 아직이라고 알린다
    const askR = (only && only.length) ? [] : an.rounds;
    const gapTo = x => (top.s - (top.rb || 0)) - (x.s - (x.rb || 0));
    // 고른 글의 제목에 든 물은 낱말이 그 글의 제목에도 들었는가. 맞은 낱말 수만 같고 다른 낱말이 맞은 글('사이버 강의' ↔ '강의평가')로는 바꾸지 않는다
    const sameHit = x => top.per.every((v, i) => v < 0.8 || x.per[i] > 0.5);
    const termNo = d => termNoOf(env, d);
    const fitsRound = x => {
      if (!askR.length) return true;
      const a = roundsOf(top.d.title), b = roundsOf(x.d.title);
      if (!a.some(r => askR.includes(r)) || b.some(r => askR.includes(r))) return true;
      return b.length > 0 && Math.max(...b) < Math.min(...askR) && termNo(top.d) > 0 && termNo(x.d) > termNo(top.d);
    };
    if (!(only && only.length) && env.nextOnly && !env.nextOnly.has(top.d.id)) top = scored.find(x => env.nextOnly.has(x.d.id) && (top.s - x.s <= 0.2 || (!an.ys.y && (allPast(env, top.d) || awayNotice(env, top.d))))) || top;
    if (!(only && only.length) && env.nextPart && !env.nextPart.has(top.d.id) && !an.ys.y && allPast(env, top.d)) top = scored.find(x => env.nextPart.has(x.d.id)) || top;
    if (!(only && only.length) && env.nextWord && !env.nextWord.has(top.d.id) && (allPast(env, top.d) || awayNotice(env, top.d))) { const x = scored.find(y => env.nextWord.has(y.d.id)); if (x) { top = x; env.wordPick = x.d.id; } }
    const settled = byName || (!(only && only.length) && [env.nextOnly, env.nextPart, env.nextWord].some(s => s && s.has(top.d.id)));   // 이름이나 앞날 날짜로 고른 글은 아래에서 다른 글로 바꾸지 않는다
    // 질문이 연도나 학기를 말하지 않았을 때: 제목이 질문 주제와 똑같이 맞는 더 새 글(같은 일의 다음 회차)이 근소하게 뒤지면 새 글을 쓴다
    if (!(only && only.length) && !an.ys.y && !settled) {
      const laterStep = d => R_LATER_STEP.test(cleanTitle(d.title)) && !R_LATER_STEP.test(cleanTitle(top.d.title)) && !R_LATER_STEP.test(env.rawQ);
      const sk = env.KS.seriesKey ? env.KS.seriesKey(top.d.title || '') : '';
      // 질문이 학기를 말하지 않았으면 철 이름만 다른 글, 제목 낱말의 차례만 다른 글도 같은 갈래다
      const skFree = d => (env.KS.seriesKey ? env.KS.seriesKey(String(d.title || '').replace(/계절\s*학기|여름|겨울/g, ' ')) : '');
      const bagOf = d => (env.info.tLit.get(d.id) || []).filter(w => !R_SEASON_TOK.test(w) && !R_NOTE_TOK.test(w)).slice().sort();
      const kin = x => !an.ys.sem && !laterStep(x.d) && ((skFree(top.d).length >= 6 && skFree(x.d) === skFree(top.d)) || (bagOf(top.d).length >= 3 && bagOf(x.d).join(' ') === bagOf(top.d).join(' ')));
      const newer = scored.filter(x => {
        if (x === top || installment(env, an, x.d) || !(x.d.date > top.d.date) || x.titleHit < 1 || x.titleHit < top.titleHit || x.titleShare < top.titleShare - 0.05 || x.lit < top.lit || !sameHit(x)) return false;
        if (an.ys.sem && (env.info.ys.get(x.d.id) || {}).sem !== an.ys.sem) return false;
        if (R_UNDO_STEP.test(cleanTitle(x.d.title)) && !R_UNDO_STEP.test(cleanTitle(top.d.title)) && !/변경|취소|포기|철회|바꾸|바꿀|바꿔/.test(env.rawQ)) return false;
        const gap = dnumOf(x.d.date) - dnumOf(top.d.date);
        const same = (!!sk && sk.length >= 6 && env.KS.seriesKey(x.d.title || '') === sk) || (env.info.topicKey(top.d).length >= 3 && env.info.topicKey(x.d) === env.info.topicKey(top.d) && !laterStep(x.d)) || kin(x);
        return gapTo(x) <= (gap >= 90 ? 0.18 : same ? 0.06 : 0) && fitsRound(x);
      }).sort((a, b) => String(b.d.date).localeCompare(String(a.d.date)))[0];
      if (newer) top = newer;
    }
    // 한 행사의 특정 단계 장소를 묻는데 그 단계만 있는 다른 행사의 장소를 알려주지 않는다.
    // 이름을 통째로 담은 글에 장소가 없으면 그 글을 기준으로 확인 불가를 알린다.
    if (!(only && only.length) && !settled && !top.lit && !an.ys.y && !an.ys.sem && !an.ys.mon && !an.rounds.length
      && an.facets.some(f => f.key === 'where') && R_ASK_STAGE.test(env.rawQ) && R_ASK_STAGE.test(top.d.title)) {
      const names = an.groups.filter(g => g.said && g.known && !g.aux && !GATE_GENERIC.test(g.label) && !R_ASK_STAGE.test(g.label)
        && !R_FIELD_WORD.test(g.label) && !FACET_WORDS.has(g.label) && !GATE_STOP.has(g.label)).map(g => g.label);
      const title = d => env.info.tAll.get(d.id) || '';
      if (names.some(w => w.length >= 4 && !title(top.d).includes(w) && !flatBody(env, top.d).includes(w))) {
        top = scored.find(x => top.s - x.s <= 0.15 && x.titleHit >= top.titleHit && x.d.board === top.d.board
          && env.T - dnumOf(x.d.date) <= 400 && names.every(w => title(x.d).includes(w)) && !awayNotice(env, x.d)) || top;
      }
    }
    if (!(only && only.length) && !settled) top = valueSource(env, an, top, scored);
    // 해마다 나오는 공지: 고른 글이 열 달도 더 지난 끝난 글이고 같은 부서가 같은 철(동계, 1학기)에 새로 올린 모집 글이 있으면 새 글로 답한다
    if (!(only && only.length) && !an.ys.y && !settled && (an.applyQ || an.statusQ || an.facets.some(f => f.key === 'when')) && !R_RESULT_Q.test(env.rawQ)
      && top.st && top.st.state === 'closed' && top.d.board !== '행사공지' && env.T - dnumOf(top.d.date) >= 300) {
      const term = d => ((d.title || '').match(/동계|하계|[12]\s*학기/) || [''])[0].replace(/\s+/g, '');
      // 질문이 학기를 짚지 않았으면 철만 다른 글(하계와 동계, 1학기와 2학기)도 같은 갈래로 보고 가장 새 글을 고른다
      const kindOf = t => (/계$/.test(t) ? 'season' : t ? 'sem' : ''), loose = !an.ys.sem && !!term(top.d);
      const fresh = scored.filter(x => x !== top && x.d.board === top.d.board && x.d.dept === top.d.dept && (term(x.d) === term(top.d) || (loose && kindOf(term(x.d)) === kindOf(term(top.d)))) && env.T - dnumOf(x.d.date) < 300
        && x.st && x.st.period && x.st.period.role === 'apply' && !installment(env, an, x.d) && x.titleHit > 0 && gapTo(x) <= 0.2 && fitsRound(x))
        .sort((a, b) => (loose ? String(b.d.date).localeCompare(String(a.d.date)) : 0))[0];
      if (fresh) top = fresh;
    }
    // 신청이나 기간을 묻는 질문: 제목이 같은 만큼 맞는 글 가운데 지금 받고 있거나 곧 받을 글이 이미 끝난 글보다 먼저다
    if (!(only && only.length) && !settled && (an.applyQ || an.statusQ || an.facets.some(f => f.key === 'when')) && top.st && top.st.state === 'closed' && !R_RESULT_Q.test(env.rawQ)) {
      // '2학기 ○○ 신청'이라고 학기를 말했고 고른 글이 그 학기의 글이면, 학기가 다르거나 다른 일을 알리는 글로 바꾸지 않는다
      const semOf = d => (env.info.ys.get(d.id) || {}).sem, own = !!an.ys.sem && semOf(top.d) === an.ys.sem, sameSem = x => !own || semOf(x.d) === an.ys.sem || (!semOf(x.d) && env.info.topicKey(x.d) === env.info.topicKey(top.d));
      const live = scored.filter(x => x !== top && sameSem(x) && !installment(env, an, x.d) && x.st && (x.st.state === 'open' || x.st.state === 'upcoming') && x.titleHit >= top.titleHit && x.titleShare >= top.titleShare - 0.05 && x.lit >= top.lit && sameHit(x) && gapTo(x) <= 0.1 && fitsRound(x))[0];
      if (live) top = live;
    }
    // '○○장학금 △△ 동의 언제까지야?': 고른 글은 끝난 지난 글인데, 더 새 글에 물은 이름의 기간이 따로 적혀 있고 아직 지나지 않았으면 그 글이 답이다
    if (!(only && only.length) && !settled && !an.ys.y && !an.ys.sem && !askR.length && an.facets.some(f => f.key === 'when') && allPast(env, top.d) && !R_RESULT_Q.test(env.rawQ)) {
      const held = heldPeriod(env, an, top.d);
      if (held) { const s = top.s; top = scoreFull(env, an, scoreTitle(env, an, held, 0)); top.s = s; env.heldPick = held.id; }
    }
    // 질문이 교내·교외를 짚었을 때: 제목이 같은 만큼 맞는 글 가운데 그 범위의 글이 먼저다
    if (!(only && only.length) && !env.scopeOnly && an.P && an.P.scope && !scopeFits(env, an.P.scope, top.d)) {
      const inScope = scored.filter(x => x !== top && scopeFits(env, an.P.scope, x.d) && x.titleHit >= top.titleHit && x.titleShare >= top.titleShare - 0.05 && x.lit >= top.lit && top.s - x.s <= 0.1)[0];
      if (inScope) top = inScope;
    }
    if (!(only && only.length) && !an.statusQ && !env.listAsk && !env.listZero && !(an.P && an.P.time === 'open')) top = pinMark(env, an, top, scored); else env.markRef = null;
    // 같은 글이 여러 게시판에 올라가 있으면 일반공지·학사공지 쪽을 쓴다(질문이 게시판을 말했으면 그 게시판)
    const twins = (env.info.byKey.get(env.info.tAll.get(top.d.id)) || []).filter(x => x.id !== top.d.id && x.date <= env.today && Math.abs(dnumOf(x.date) - dnumOf(top.d.date)) <= 3);
    if (twins.length) {
      const pref = b => { const i = BOARD_ORDER.indexOf(b); return (an.board && b === an.board) ? -1 : (i < 0 ? 9 : i); };
      const best = twins.concat([top.d]).sort((a, b) => pref(a.board) - pref(b.board))[0];
      if (best.id !== top.d.id) { const sc = scoreFull(env, an, scoreTitle(env, an, best, 0)); sc.s = top.s; top = sc; }
    }
    // 고른 글이 물은 회차의 글이 아니고 본문에도 그 회차의 날짜가 없으면, 물은 회차의 공지가 아직 없다고 알린다
    env.roundRef = null;
    const got = askR.length ? roundsOf(top.d.title) : [];
    const inAsked = s => roundsOf(String(s || '').replace(/([1-9])\s*회\s*차/g, '$1차')).some(r => askR.includes(r));
    if (got.length && !got.some(r => askR.includes(r)) && !(top.d.per || []).some(p => p && inAsked((p.label || '') + ' ' + (p.text || ''))) && !String(top.d.body || '').split('\n').some(l => R_DATE_IN.test(l) && inAsked(l))) {
      const past = scored.find(x => x !== top && x.d.date < top.d.date && inAsked(x.d.title) && x.titleHit >= top.titleHit && x.titleShare >= top.titleShare - 0.05);
      env.roundRef = { ask: askR, got, past: past ? past.d : null, later: Math.min(...askR) > Math.max(...got) };
    }
    return { top, scored };
  }

  // ───────── 본문 읽기 ─────────
  const R_DATE_START = /^\d{1,2}\s*\.\s*\d{1,2}\s*\.?\s*(?:\(|~|-|$|\d{1,2}\s*:|\d{1,2}\s*\.?\s*(?:\(|~|-|$))/;   // 11. 17.(화), 26.08.19(수)
  const R_VALUE_LINE = /^[’'‘]?(?:20\d{2}\s*[.년]\s*)?\d{1,2}\s*[.\/월]\s*\d{1,2}|^(?:각|총|약|팀당|1인당)?\s*\d[\d,]*\s*(?:만\s*)?원/;
  const R_VALUE_TAIL = /~\s*(?:20\d{2}\s*[.년]\s*)?\d{1,2}\s*[.\/월]\s*\d{1,2}/;
  const R_TIME_RANGE = /^\d{1,2}\s*:\s*\d{2}\s*[~\-–]\s*\d{1,2}\s*:\s*\d{2}$/;
  /* 개수·점수·학점처럼 숫자와 단위만 있는 칸 */
  const R_COUNT_VAL = /^(?:총|각|약|팀당|인당|1인당|최대|최소)?\s*\d[\d,.]*\s*(?:개\s*팀|팀|명|개월|개|건|회|점|학점|시간|일|주|%|매|부|과목|인|대)(?:\s*(?:이내|이상|이하|내외|씩))?$/;
  const R_PREDICATE_END = /(?:있음|없음|가능|불가|불가능|함|됨|임|예정|요망|바람|니다|세요|한함|것|[.!?,])$/;
  const HEADER_WORDS = new Set(['구분', '일정', '비고', '내용', '항목', '기간', '방법', '일시', '장소', '대상', '주요내용', '주요 내용', '분류', '종류', '순번', '번호', '연번', '세부내용', '세부 내용', '일자', '날짜', '시간', '금액', '인원', '비 고', '구 분', '운영']);
  const isDateOrMoney = s => R_VALUE_LINE.test(s) || R_TIME_RANGE.test(s) || (s.length <= 44 && R_VALUE_TAIL.test(s) && !/[.]$/.test(s));
  const isValueCell = s => isDateOrMoney(s) || R_COUNT_VAL.test(s);
  const valKind = s => /^(?:각|총|약|팀당|1인당)?\s*\d[\d,]*\s*(?:만\s*)?원/.test(s) ? 'money' : R_COUNT_VAL.test(s) ? 'count' : 'date';
  /* 칸 이름이 가리키는 값의 종류. 알 수 없으면 '' */
  const nameKind = n => /기간|일정|일시|일자|날짜|기한|시간/.test(n) ? 'date' : /금액|상금|비용|료$|장학금|지원금|시급/.test(n) ? 'money' : /인원|규모|정원|팀\s*수|명\s*수/.test(n) ? 'count' : '';
  /* 링크 이름만 적힌 줄("사전신청 바로가기 (구글폼)", "★신청 및 상세내용 바로가기 Click★") */
  const isCaption = s => s.length <= 64 && /바로\s*가기|(?:^|[^a-z])click(?:[^a-z]|$)/i.test(s) && !/https?:\/\//i.test(s);
  /* 끝에 붙는 인사말, 서명, 날짜만 있는 줄 */
  const R_SIGN = /^(?:한국항공대학교)?(?:[가-힣]{2,10}(?:처장|팀장|센터장|원장|관장|단장|학장|소장|실장|위원장|처|팀|센터|위원회|본부|사업단)|총장)$/;
  function isClosing(s) {
    const c = collapseSpaced(s.replace(/^[\s\-–—]+|[\s\-–—]+$/g, '')).replace(/\s+/g, '');
    if (!c || /^끝\.?$/.test(c)) return true;
    if (/^20\d{2}[.년]\d{1,2}[.월]?(?:\d{1,2}[.일]?)?$/.test(c)) return true;
    if (c.length <= 18 && R_SIGN.test(c)) return true;
    if (/^(?:감사합니다|고맙습니다)[.!]?$/.test(c)) return true;
    if (s.length <= 80 && !/\d/.test(s) && /양해|협조|관심|성원|참여/.test(s) && /(?:부탁\s*드립니다|바랍니다|드립니다)[.!]?(?:\s*(?:감사합니다|고맙습니다)[.!]?)?$/.test(s)) return true;
    return false;
  }
  /* 글머리 없이 시작하는 인사말이나 머리말(사실이 들어 있지 않은 줄) */
  const isIntro = s => !/\d/.test(s) && (/^안녕하/.test(s) || /^-?\s*(?:다\s*음|아\s*래)\s*-?$/.test(s) || /(?:합니다|바랍니다|드립니다|드리오니|하오니|주시기\s*바랍니다)[.!]?\s*$/.test(s));

  function okLabel(label, value) {
    const L = label.trim();
    if (L.length < 1 || L.length > 30) return false;
    if (!/[가-힣A-Za-z]/.test(L)) return false;
    if (/\d\s*$/.test(L) && /^\d/.test(value)) return false;       // 10:00 같은 시각
    if (/https?$/i.test(L) || /^\/\//.test(value)) return false;   // 주소
    if (/[.?!]\s/.test(L) || /(?:니다|세요|바람)$/.test(L)) return false;
    if (/^[(（]/.test(L)) return false;                            // 괄호 속 덧붙임 말
    if ((L.match(/[(（]/g) || []).length !== (L.match(/[)）]/g) || []).length) return false;
    return true;
  }
  const R_HD_SYM = /^[■□◆◇●○▶▣◈★☆▒▩◎]\s*([^■□◆◇●○◀▶▣◈★☆▒▩◎:：]{2,30}?)\s*[■□◆◇●○◀▣◈★☆▒▩◎]$/;
  const R_HD_BR = /^[<〈《\[【]\s*([^<>〈〉《》\[\]【】:：]{2,34}?)\s*[>〉》\]】]$/;
  const symOf = mk => { const t = mk.trim(); return /^\(\s*\d/.test(t) ? 'p' : /^\d{1,2}\s*\)/.test(t) ? 'q' : /^[①-⑳]/.test(t) ? 'c' : t.charAt(0); };
  function classify(s, ocr) {
    // 양쪽에 기호를 둔 제목 줄: ■세부 일정■, [본선 진출팀 지원 혜택], <수강안내>
    const hm = s.match(R_HD_SYM) || s.match(R_HD_BR);
    if (hm && !/[.!?]$/.test(hm[1]) && /[가-힣A-Za-z]/.test(hm[1])) return { lv: 2.6, label: collapseSpaced(hm[1].trim()), value: '', note: false, head: true, kind: 'item', sym: '', hd: true };
    let lv = 0, m = null, note = false;
    if ((m = s.match(/^\d{1,2}\s*[.．](?:\s+|(?=\D))/)) && !R_DATE_START.test(s)) lv = 1;
    else if ((m = s.match(/^[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]+\s*[.．]?\s*/))) lv = 1;
    else if ((m = s.match(/^[가-하]\s*[.．)]\s*(?=\S)/))) lv = 2;
    else if ((m = s.match(/^(?:\(\s*\d{1,2}\s*\)|\d{1,2}\s*\)|[①-⑳])\s*/)) && !R_DATE_START.test(s)) lv = 3;
    else if ((m = s.match(/^[○●◦◎▶▷►■□◆◇❍▪▸◼◾￭☞▣]\s*/))) lv = 3;
    else if ((m = s.match(/^[ㅇoO]\s*(?=[가-힣])/)) && (/^[ㅇoO]\s/.test(s) || ocr)) lv = 3;
    else if ((m = s.match(/^[·•ㆍ∙\-–—]\s*/))) lv = 4;
    else if ((m = s.match(/^[※*＊]\s*/))) { lv = 5; note = true; }
    const rest = (m && lv) ? s.slice(m[0].length).trim() : s;
    if (!rest) return null;
    let label = '', value = rest;
    const lm = rest.match(/^([^:：]{1,30}?)\s*[:：]\s*(.*)$/);
    if (lm && okLabel(lm[1], lm[2])) { label = collapseSpaced(lm[1]); value = lm[2].trim(); }
    else if (lv >= 1 && lv <= 2 && rest.length <= 34 && !/[.!?]$|(?:니다|세요|바람|함|됨|임|음)$/.test(rest)) { label = rest; value = ''; }
    if (!lv && !label) {
      // "등록기간 2026. 9. 22.(화) ~ …"처럼 쌍점 없이 이름표와 날짜가 이어진 줄
      const dm = rest.match(/^([가-힣]{0,6}(?:기간|일시|일정|기한|일자|마감일?))\s+((?:20\d{2}\s*[.년]|\d{1,2}\s*[.\/월]|~).*)$/);
      const om = (!dm && ocr) ? rest.match(/^([가-힣]{1,6}(?:장소|은행|대상|방법))\s+([^은는이가을를에의및].{1,40})$/) : null;
      const mm = dm || om;
      if (mm) { label = mm[1]; value = mm[2].trim(); }
    }
    if (!lv && !label) return null;
    if (!lv) lv = 6;
    return { lv, label, value, note, head: lv <= 2 && !!label && !value, kind: 'item', sym: (m && lv >= 3 && lv < 5) ? symOf(m[0]) : '', hd: false };
  }
  /* 이미지에서 읽은 글(d.ocr)에 섞인 깨진 줄: 짧고, 날짜나 금액이 없고, 제목들에 쓰인 어떤 낱말도 들어 있지 않은 줄 */
  const R_FORM_WORD = /문의|연락처|장소|일시|시간|기간|대상|자격|방법|절차|서류|목적|배경|혜택|접수|제출|신청|주최|주관|후원|임기|분량|상금|교시/;
  function isOcrJunk(s, info) {
    if (s.length > 22) return false;
    if (/[ㄱ-ㅎㅏ-ㅣ]/.test(s)) return true;
    if (/\d{1,2}\s*[.\/월]\s*\d{1,2}|(?<!\d)\d{1,2}:\d{2}(?!\d)|\d[\d,]*\s*(?:[만천백억]\s*)?(?:원|명|학점|회차?|일간|시간|%)|[A-Za-z0-9._-]{2,}@[A-Za-z0-9-]+\./.test(s) && !/[|]/.test(s)) return false;
    if (R_FORM_WORD.test(s)) return false;                             // '7. 문의처', '임기 : 위촉일로부터 2년'처럼 안내문에 늘 쓰는 이름이 또렷이 읽힌 줄
    const runs = s.match(/[가-힣]{2,}/g) || [];
    for (const r of runs) for (let a = 0; a < r.length - 1; a++) for (let n = 2; n <= 6 && a + n <= r.length; n++) if ((info.vocabDf.get(r.slice(a, a + n)) || 0) >= 2) return false;
    return true;
  }
  /* 표의 칸이 한 줄씩 풀린 곳을 '이름 : 값' 줄로 되돌린다.
   *  (가) 머리 k칸 바로 뒤에 날짜(또는 금액) k칸: 신청기간 / 사용기간 / 8.27~8.28 / 9.1~1.18
   *  (나) 표 머리말로만 된 머리 k칸 뒤에 값이 한 행만 있는 작은 표: 일자 / 시간 / 장소 / 12.06(일) / 09:00-17:00 / 비전홀 */
  function pairColumns(lines, ocr) {
    const out = lines.slice();
    const plain = s => !classify(s, ocr);
    const cellLabel = s => { const c = collapseSpaced(s); return c.length >= 2 && c.length <= 16 && /[가-힣A-Za-z]/.test(c) && !/[:：,]/.test(c) && !/^[(（~]/.test(c) && !R_PREDICATE_END.test(c) && !isValueCell(c); };
    const noteLine = s => plain(s) && !isValueCell(s.trim()) && !cellLabel(s) && collapseSpaced(s).length >= 8;   // 값 아래에 풀어 쓴 설명 줄
    for (let j = 1; j < out.length; j++) {
      // 값 칸은 날짜·금액, 그리고 '1과목', '18학점' 같은 개수 값(최소 / 최대 / 1과목 / 18학점)
      if (!isValueCell(out[j].trim()) || !plain(out[j])) continue;
      if (isValueCell(out[j - 1].trim()) && plain(out[j - 1])) continue;
      let m = 1; while (m < 5 && j + m < out.length && isValueCell(out[j + m].trim()) && plain(out[j + m])) m++;
      if (m < 2) {
        // (가') 값 칸마다 설명 줄이 하나씩 딸린 표: 최소 / 최대 / 1과목 / (설명) / 18학점 / (설명) → 최소 : 1과목 / (설명) / 최대 : 18학점 / (설명)
        let k = 1; while (k < 4 && j + 2 * k < out.length && noteLine(out[j + 2 * k - 1]) && isValueCell(out[j + 2 * k].trim()) && plain(out[j + 2 * k])) k++;
        if (k < 2) continue;
        let nH = 0; while (nH < 7 && j - 1 - nH >= 0 && cellLabel(out[j - 1 - nH]) && plain(out[j - 1 - nH])) nH++;
        const vs = []; for (let i = 0; i < k; i++) vs.push(out[j + 2 * i]);
        if (nH !== k || new Set(vs.map(valKind)).size !== 1) continue;
        const rebuilt = [];
        for (let i = 0; i < k; i++) { rebuilt.push(collapseSpaced(out[j - k + i]) + ' : ' + vs[i]); if (i < k - 1) rebuilt.push(out[j + 2 * i + 1]); }
        out.splice(j - k, 3 * k - 1, ...rebuilt);
        continue;
      }
      let nL = 0; while (nL < 7 && j - 1 - nL >= 0 && cellLabel(out[j - 1 - nL]) && plain(out[j - 1 - nL])) nL++;
      if (nL !== m || new Set(out.slice(j, j + m).map(valKind)).size !== 1) continue;
      for (let i = 0; i < m; i++) out[j - m + i] = collapseSpaced(out[j - m + i]) + ' : ' + out[j + i];
      out.splice(j, m);
    }
    for (let j = 0; j < out.length; j++) {
      let k = 0; while (k < 5 && j + k < out.length && HEADER_WORDS.has(collapseSpaced(out[j + k])) && plain(out[j + k])) k++;
      if (k < 2) continue;
      let n = 0, len = 0; while (j + k + n < out.length && n <= k + 2 && plain(out[j + k + n]) && !HEADER_WORDS.has(collapseSpaced(out[j + k + n]))) { len += out[j + k + n].length; n++; }
      if (n < k || n > k + 2 || n >= 2 * k || len > 240) { j += k - 1; continue; }
      const vals = out.slice(j + k, j + k + n);
      for (let i = 0; i < k; i++) out[j + i] = collapseSpaced(out[j + i]) + ' : ' + (i < k - 1 ? vals[i] : vals.slice(k - 1).join(' ').replace(/\s+,/g, ','));
      out.splice(j + k, n);
      j += k - 1;
    }
    return out;
  }
  /* 모서리 칸(구분) 뒤에 칸 이름 c개, 그 뒤로 (행 이름 + 숫자 c개)가 되풀이되는 표가 한 칸씩 줄로 풀린 곳을 '행 이름 : 칸 이름 값, …' 줄로 되돌린다.
   *   구분 / 우수상 / 장려상 / 선정팀 / 1 / 2 / 장학금 / 500,000 / 300,000  →  선정팀 : 우수상 1, 장려상 2  /  장학금 : 우수상 500,000, 장려상 300,000
   * 단위가 붙은 값(100만원, 6개팀)은 뒤의 행 읽기가 맡는다. 여기서는 숫자만 적힌 칸이 있어 행으로 읽히지 않던 표만 다룬다. */
  const R_GRID_CORNER = /^(?:구분|분류|항목|종류|부문|유형|[가-힣]{2,4}구분)$/;
  function pairGrid(lines, ocr, made) {
    const plain = s => !classify(s, ocr);
    const numCell = s => /^(?:약\s*)?\d[\d,]*(?:\.\d+)?\s*(?:만\s*원|천\s*원|원|명|개\s*팀|팀|개|건|회|점|학점|시간|%|인|대|석|곳)?(?:\s*\/\s*(?:인|명|팀|개|회|월|학기|년))?$/.test(s);
    const nameCell = s => { const c = collapseSpaced(s); return c.length >= 2 && c.length <= 22 && /[가-힣A-Za-z]/.test(c) && !/[:：|]/.test(c) && !R_PREDICATE_END.test(c) && !numCell(c) && !isValueCell(c) && plain(s); };
    const out = [];
    for (let j = 0; j < lines.length; j++) {
      out.push(lines[j]);
      if (!R_GRID_CORNER.test(collapseSpaced(lines[j])) || !plain(lines[j])) continue;
      let n = 0; while (n < 8 && j + 1 + n < lines.length && nameCell(lines[j + 1 + n])) n++;
      const c = n - 1;                                                   // 이름 줄의 마지막은 첫 행의 이름이다
      if (c < 2) continue;
      const names = lines.slice(j + 1, j + 1 + c).map(collapseSpaced);
      const rows = [];
      let k = j + 1 + c, bare = false;
      while (k + c < lines.length && nameCell(lines[k]) && !R_GRID_CORNER.test(collapseSpaced(lines[k]))) {
        const vals = lines.slice(k + 1, k + 1 + c);
        if (!vals.every(v => numCell(v) && plain(v))) break;
        if (vals.some(v => !isValueCell(v))) bare = true;
        rows.push(collapseSpaced(lines[k]) + ' : ' + vals.map((v, x) => names[x] + ' ' + v).join(', '));
        k += 1 + c;
      }
      if (!rows.length || !bare || (k < lines.length && numCell(lines[k]))) continue;   // 뒤에 숫자 칸이 더 있으면 칸 수를 잘못 센 것이다
      out.pop();
      for (const r of rows) { out.push(r); if (made) made.add(r); }
      j = k - 1;
    }
    return out;
  }
  /* 번호만 따로 떨어진 줄을 다시 잇는다.
   *  (가) 연번으로 시작하는 표가 한 칸씩 줄로 풀린 곳: 번호 줄과 다음 번호 줄 사이를 한 행으로 묶어 '둘째 칸 : 나머지 칸' 줄로 만든다
   *  (나) "1" / "지원 자격" / ○ … 처럼 번호와 제목이 두 줄로 나뉜 곳: "1. 지원 자격" 한 줄로 합친다 */
  function joinNumbered(lines, ocr) {
    const out = [];
    const isNum = (s, n) => s === String(n) || s === String(n) + '.';
    const cellish = s => s.length <= 34 && !classify(s, ocr);
    const typ = s => /^\d+$/.test(s) ? 'i' : /[가-힣A-Za-z]/.test(s) ? 't' : 'n';
    for (let i = 0; i < lines.length; i++) {
      if (!isNum(lines[i], 1)) { out.push(lines[i]); continue; }
      // 표 머리: 번호 1 바로 앞의 짧은 줄들. 첫 칸이 연번·번호·순번 같은 말이어야 표로 본다
      let h = out.length - 1; const hdr = [];
      while (h >= 0 && hdr.length < 10 && out[h].length <= 12 && !/\d{2}/.test(out[h]) && !classify(out[h], ocr)) { hdr.unshift(collapseSpaced(out[h])); h--; }
      const k0 = hdr.findIndex(c => /^(?:연번|번호|순번|순서|no\.?|구분)$/i.test(c));
      const isTable = k0 >= 0 && hdr.length - k0 >= 3;
      const want = isTable ? hdr.length - k0 - 1 : 0;                    // 한 행의 칸 수(연번 칸 제외)
      const pos = [i];
      for (let n = 2; ; n++) {
        const from = pos[pos.length - 1];
        let pick = -1;
        if (isTable) {
          // 학점 칸의 '3'처럼 값이 번호와 같은 칸이 있을 수 있다. 번호 뒤 두 칸의 종류(글, 정수, 그 밖의 숫자)가 첫 행과 같은 줄만 다음 번호로 본다
          for (let j = from + 2; j + 2 < lines.length && j - from <= want + 8; j++) if (isNum(lines[j], n) && typ(lines[j + 1]) === typ(lines[i + 1]) && typ(lines[j + 2]) === typ(lines[i + 2])) { pick = j; break; }
        } else for (let j = from + 1; j < lines.length && j - from <= 14; j++) if (isNum(lines[j], n)) { pick = j; break; }
        if (pick < 0) break;
        pos.push(pick);
      }
      if (pos.length < 2) { out.push(lines[i]); continue; }
      if (isTable) {
        const names = hdr.slice(k0);
        out.length = out.length - names.length;
        out.push(names.slice(1).join(' | '));
        let maxCells = 0, end = pos[pos.length - 1] + 1;
        for (let r = 0; r < pos.length; r++) {
          let a = pos[r] + 1, b;
          if (r + 1 < pos.length) b = pos[r + 1];
          else { b = a; while (b < lines.length && b - a < maxCells + 1 && cellish(lines[b])) b++; end = b; }
          const cells = lines.slice(a, b);
          maxCells = Math.max(maxCells, cells.length);
          if (!cells.length) continue;
          const full = cells.length === names.length - 1;                // 칸 수가 머리와 같으면 칸 이름을 붙인다
          out.push(cells[0] + ' : ' + (full ? cells.slice(1).map((c, x) => names[x + 2] + ' ' + c).join(', ') : cells.slice(1).join(' ')));
        }
        i = end - 1;
        continue;
      }
      const titled = pos.every(p => p + 1 < lines.length && lines[p + 1].length <= 24 && !classify(lines[p + 1], ocr) && !isValueCell(lines[p + 1]));
      if (titled) {
        const P = new Set(pos);
        const last = pos[pos.length - 1];
        for (let j = i; j <= last + 1; j++) { if (P.has(j)) { out.push(lines[j].replace(/\.$/, '') + '. ' + lines[j + 1]); j++; } else out.push(lines[j]); }
        i = last + 1;
        continue;
      }
      out.push(lines[i]);
    }
    return out;
  }
  /* 새 항목이 시작하는 줄: '14:00 ~' 다음 줄이 '나. 장 소 : 강의동 102호'이면 앞줄에 이어진 것이 아니다 */
  const R_PROVISO = /^(?:※\s*)?[(（]?\s*단\s*[,，]\s*\S/;
  const R_DATED_VALUE = /[:：]\s*\S*.*\d{1,2}\s*[.\/월]\s*\d{1,2}\s*[.일]?\s*[(（]\s*[월화수목금토일]/;   // 이름표 뒤에 요일까지 적힌 날짜가 있는 줄
  const R_NEW_ITEM = /^(?:[가-하]\s*[.)]\s*[가-힣]|\d{1,2}\s*[.)]\s*[가-힣A-Za-z]|[①-⑳○●◦◎▶▷►■□◆◇※☞]\s*\S|[·•ㆍ\-]\s*[가-힣]{2,8}\s*[:：])/;
  /* 낼 것을 한 줄에 늘어놓은 글('보고서, 서약서 및 발표영상 제출'). 이런 줄을 보여 주면서 서류를 못 찾았다고 하지 않는다 */
  const R_PAPER_LIST = /(?:신청서|신청원|지원서|보고서|계획서|서약서|동의서|증명서|추천서|확인서|소개서|이력서|사본|등본|초본|성적표|영상|소스\s?코드|발표\s?자료)[^.\n,]{0,12}(?:,|\s및|[와과]\s|·)[^.\n]{1,60}(?:제출|첨부|업로드)/;
  /* 몇 가지인지만 적었거나 아래를 보라고만 한 값: '5종', '총 3가지', '아래 중 하나에 해당하는 자' */
  const R_COUNT_ONLY = /^(?:총\s*)?(?:\d{1,2}|한|두|세|네|다섯)\s*(?:종|가지|개|건|부|항목)$|^(?:아래|다음|하기)(?:의|와)?\s[^.:]{1,24}$/;
  function parseBody(doc, info) {
    const ocr = !!doc.ocr;
    // 공개용 발췌는 본문에서 떨어져 있던 줄 사이에 빈 줄을 둔다. 그 자리를 넘어서는 줄을 잇거나 한 항목으로 묶지 않는다.
    // 발췌인지는 검색용 키워드 줄이 있는지로 안다. 본문 전체에서는 빈 줄을 전처럼 그냥 건너뛴다
    const segs = [[]];
    let slim = false, gapNext = false;
    for (const r0 of String(doc.body || '').split('\n')) {
      if (r0.indexOf('\uFEFF') >= 0) { slim = true; continue; }     // 검색용 키워드 줄
      const s = r0.replace(/[\u00a0\u200b]/g, ' ').replace(/\s+/g, ' ').replace(/^\|\s*|\s*\|$/g, '').trim();
      if (!s) { gapNext = true; continue; }
      if (!/[가-힣A-Za-z0-9]/.test(s)) continue;                     // 빈 칸('-')만 있는 줄
      if (ocr && info && isOcrJunk(s, info)) continue;
      if (gapNext && slim && segs[segs.length - 1].length) segs.push([]);
      gapNext = false;
      segs[segs.length - 1].push(s);
    }
    const nLines = () => { let n = 0; for (const g of segs) n += g.length; return n; };
    for (let n = 0; n < 8 && nLines() > 2; n++) {
      while (segs.length > 1 && !segs[segs.length - 1].length) segs.pop();
      const g = segs[segs.length - 1];
      if (!g.length || !isClosing(g[g.length - 1])) break;
      g.pop();
    }
    const gridRows = new Set();
    let lines = [];
    const gapAt = new Set();                                          // 떨어져 있던 줄이 시작하는 자리
    for (const l0 of segs) {
      for (let k = l0.length - 1; k >= 0; k--) if (/^[-–—\s]*(?:다\s*음|아\s*래)[-–—\s:]*$/.test(l0[k])) l0.splice(k, 1);   // "- 다 음 -"
      // 줄이 '~'나 '→'에서 끊긴 것을 다시 잇는다(표의 한 칸이 여러 줄로 풀린 경우)
      let part = [];
      for (const s of l0) {
        const p = part.length ? part[part.length - 1] : null;
        if (p != null && (/^(?:~|→|->|⇒)/.test(s) || (/(?:~|→|->|⇒)$/.test(p) && !R_NEW_ITEM.test(s)))) part[part.length - 1] = p + ' ' + s;
        else if (p != null && !ocr && R_PROVISO.test(s) && s.length <= 120 && R_DATED_VALUE.test(p) && !R_PROVISO.test(p) && p.length <= 120) part[part.length - 1] = p + ' ' + s;   // 기간 줄 바로 아래의 '※ 단, …'은 그 기간에 딸린 단서다
        // 값 줄과 단서 사이에 짧은 딸린 줄 하나('- 수강신청 및 취소 가능')가 끼어 있어도 단서는 그 값 줄의 것이다
        else if (p != null && part.length >= 2 && !ocr && R_PROVISO.test(s) && s.length <= 120 && /^[-–·•▪]\s*\S/.test(p) && p.length <= 30 && !/\d/.test(p) && R_DATED_VALUE.test(part[part.length - 2]) && !R_PROVISO.test(part[part.length - 2]) && part[part.length - 2].length <= 120) part[part.length - 2] += ' ' + s;
        else part.push(s);
      }
      part = pairColumns(joinNumbered(pairGrid(part, ocr, gridRows), ocr), ocr);
      if (!part.length) continue;
      if (lines.length) gapAt.add(lines.length);
      for (const s of part) lines.push(s);
    }
    const gapIn = (a, b) => { if (gapAt.size) for (const g of gapAt) if (g > a && g < b) return g; return -1; };   // a 뒤, b 앞에 끊긴 자리가 있으면 그 자리
    const items = [], at = new Map();
    for (let i = 0; i < lines.length; i++) { const it = classify(lines[i], ocr); if (it) { it.i = i; it.bodyStart = i + 1; items.push(it); at.set(i, it); } }
    // 양쪽 기호 제목 줄이 여러 번 나오면 가장 큰 묶음(그 사이에 번호 항목이 다시 시작한다), 한 번이면 번호 항목 아래의 작은 묶음
    const hdN = items.filter(x => x.hd).length;
    if (hdN >= 2) for (const x of items) if (x.hd) x.lv = 0.5;
    // 기호 글머리에 짧은 이름만 있고 바로 아래에 내용이 이어지면 이름표로 본다(□배포시간, □유의사항)
    for (let a = 0; a < items.length; a++) {
      const A = items[a];
      if (A.lv !== 3 || A.label || !A.value || A.value.length > 20 || R_PREDICATE_END.test(A.value) || isCaption(A.value) || A.i + 1 >= lines.length || gapAt.has(A.i + 1)) continue;
      const nx = at.get(A.i + 1);
      if (!nx || (nx.lv >= 3 && nx.sym && nx.sym !== A.sym) || gridRows.has(lines[A.i + 1])) { A.label = A.value; A.value = ''; A.head = true; }   // 바로 아래가 되돌린 표의 행이어도 그 표의 제목이다
    }
    // 내용이 없거나 몇 가지인지만 적은 이름표(• 제출서류 : 5종) 바로 아래에 다른 글머리가 오면 그 글머리는 더 깊은 단계다(그 아래의 ①②③)
    const deeper = new Map();
    for (const A of items) {
      if (A.lv < 3 || A.lv >= 5 || !A.label || (A.value && !R_COUNT_ONLY.test(A.value))) continue;
      const B = gapAt.has(A.i + 1) ? null : at.get(A.i + 1);
      if (B && B.lv >= 3 && B.lv < 5 && B.lv <= A.lv && B.sym && B.sym !== A.sym) deeper.set(B.sym, Math.max(deeper.get(B.sym) || 0, A.lv + 0.3));
    }
    if (deeper.size) for (const x of items) if (x.sym && deeper.has(x.sym) && x.lv >= 3 && x.lv < 5) x.lv = Math.max(x.lv, deeper.get(x.sym));
    for (const x of items) if ((!x.label && isCaption(x.value)) || (x.label && !x.value && isCaption(x.label))) x.cap = true;
    // 줄로 풀린 표의 행: 짧은 이름 줄 바로 뒤에 날짜·금액·개수로 시작하는 줄이 오면 한 행으로 본다
    const labelish = (s, first, hdrOk) => {
      const c = collapseSpaced(s);
      if (c.length < 2 || c.length > 14) return false;
      if (!hdrOk && (HEADER_WORDS.has(c) || HEADER_WORDS.has(s))) return false;
      if (first && /^[(（]/.test(c)) return false;
      // 값 칸이 둘 이상 이어지는 행의 이름에는 쉼표가 들 수 있다(미주, 유럽, 오세아니아 / 300만원 / 450만원)
      // 낱말 사이의 쉼표만이다. 숫자에 든 쉼표(80,000원)나 값을 늘어놓은 줄(3학점, *2학점)은 이름이 아니다
      const listed = /,/.test(c) && hdrOk && !/\d/.test(c) && c.split(',').every(w => /^\s*[가-힣A-Za-z][가-힣A-Za-z ]*$/.test(w));
      if (/[:：|]/.test(c) || (/,/.test(c) && !listed) || R_PREDICATE_END.test(c.replace(/,/g, '')) || isValueCell(c) || !/[가-힣A-Za-z]/.test(c)) return false;
      return true;
    };
    const hdrCell = s => { const c = collapseSpaced(s); return c.length >= 2 && c.length <= 10 && /[가-힣A-Za-z]/.test(c) && !/[:：,.()|]/.test(c) && !/\d/.test(c); };
    const inHeader = k => { for (let h = k; h >= 0 && h >= k - 4 && !at.has(h); h--) if (HEADER_WORDS.has(collapseSpaced(lines[h]))) return true; return false; };
    let tbl = null;
    const inRow = new Set();
    for (let j = 1; j < lines.length; j++) {
      if (at.has(j) || !isValueCell(lines[j])) continue;
      if (!at.has(j - 1) && isValueCell(lines[j - 1])) continue;       // 값 줄 묶음의 첫 줄에서만 시작한다
      let m = 1; while (m < 4 && j + m < lines.length && !at.has(j + m) && isValueCell(lines[j + m])) m++;
      let a = j - 1;
      if (at.has(a) || !labelish(lines[a], false, m >= 2)) continue;
      // 이름이 두 줄로 풀린 경우: "수강변경 및 / 추가수강신청", "수업료 / 납부기간", "수강 취소기간 / (개강 후)"
      const p = a - 1;
      if (p >= 0 && !at.has(p) && labelish(lines[p], true, false) && !isValueCell(lines[p])) {
        const cp = collapseSpaced(lines[p]), ca = collapseSpaced(lines[a]);
        if (/^[(（]/.test(ca) || /및$/.test(cp) || (cp.length <= 6 && m === 1 && !inHeader(p))) a = p;
      }
      if (/^[(（]/.test(collapseSpaced(lines[a]))) continue;
      if (gapIn(a, j + m) >= 0) continue;                              // 이름 줄과 값 줄이 본문에서 떨어져 있었다
      let vEnd = j + m;
      if (m === 1 && vEnd < lines.length && !at.has(vEnd) && /^(?:양일\s*각\s*)?\d{1,2}\s*:\s*\d{2}/.test(lines[vEnd]) && lines[vEnd].length <= 24) vEnd++;   // 다음 줄이 시각만 있으면 같은 칸
      const vals = lines.slice(j, vEnd);
      // 값이 여러 칸이면 표 머리에서 칸 이름을 찾아 붙인다(대상 / 1팀 / 200만원 → 시상 규모 1팀, 팀당 상금 200만원)
      let names = null;
      if (m >= 2) {
        let gap = false; if (tbl) for (let k = tbl.until; k < a; k++) if (at.has(k)) gap = true;
        if (tbl && tbl.m === m && a >= tbl.until && a - tbl.until <= 3 && !gap) names = tbl.names;
        else {
          const H = [];
          for (let h = a - 1; h >= 0 && H.length < 6 && !at.has(h) && hdrCell(lines[h]); h--) H.unshift(collapseSpaced(lines[h]));
          names = H.length >= m + 1 ? H.slice(1, 1 + m) : H.length === m ? H : null;
        }
        if (names && names.some((n, i) => { const nk = nameKind(n); return nk && nk !== valKind(vals[i]); })) names = null;   // 칸 이름과 값의 종류가 어긋나면 붙이지 않는다
        tbl = { names, m, until: vEnd };
      }
      const label = lines.slice(a, j).map(collapseSpaced).join(' ');
      const it = { lv: 2.5, label, value: names ? vals.map((v, i) => names[i] + ' ' + v).join(', ') : vals.join(' '), sep: names ? ': ' : ' ', note: false, head: false, kind: 'row', sym: '', hd: false, i: a, bodyStart: vEnd };
      items.push(it); at.set(a, it);
      for (let k = a + 1; k < vEnd; k++) inRow.add(k);
    }
    items.sort((x, y) => x.i - y.i);
    const fieldish = B => B.lv === 6 && B.kind === 'item' && !!B.label && !!B.value && (R_VALUE_LINE.test(B.value) || /기간|일정|일시|기한|발표|통보|심사|첨부|붙임|별첨/.test(B.label));
    for (let a = 0; a < items.length; a++) {
      const A = items[a];
      let end = lines.length;
      for (let b = a + 1; b < items.length; b++) {
        const B = items[b];
        // 값이 있는 항목 뒤에 오는 '이름 : 날짜' 줄이나 '첨부 : …' 줄은 그 항목의 내용이 아니라 다음 항목이다
        if (B.lv <= A.lv || (A.kind === 'row' && B.note) || (A.value && fieldish(B))) { end = B.i; break; }
      }
      // 떨어져 있던 줄은 앞 항목의 내용이 아니다. 값이 없는 제목 줄 아래에 글머리 항목이 이어지는 경우만 그대로 둔다(같은 묶음의 뒤쪽 항목일 수 있다)
      for (let g = gapIn(A.i, end); g >= 0; g = gapIn(g, end)) { if (A.value || !at.has(g) || g < A.bodyStart) { end = g; break; } }
      // '목적 : …' 바로 뒤에 표가 이어지면 그 표는 목적의 내용이 아니라 이 공지의 본론이다
      if (A.value && /^(?:목적|취지|배경)$/.test(A.label) && /\S \| \S/.test(lines[A.i + 1] || '')) end = Math.min(end, A.i + 1);
      A.end = Math.max(end, A.bodyStart);
      let par = null;
      for (let b = a - 1; b >= 0; b--) if (items[b].lv < A.lv && items[b].end > A.i) { par = items[b]; break; }
      A.parent = par;
      A.rows = 0;
    }
    for (const x of items) if (x.kind === 'row') for (let a = x.parent; a; a = a.parent) a.rows++;
    // 글머리도 이름표도 없는 줄(풀어 쓴 문장, '|'로 칸을 나눈 표의 행): 항목으로 고를 수 있게 따로 모은다
    const paras = [];
    for (let i = 0; i < lines.length; i++) {
      if (at.has(i) || inRow.has(i)) continue;
      const s = lines[i];
      if (s.length < 8 || isCaption(s) || isIntro(s)) continue;
      let par = null;
      for (let b = items.length - 1; b >= 0; b--) if (items[b].i < i && items[b].end > i) { par = items[b]; break; }
      paras.push({ lv: 7, label: '', value: s, note: false, head: false, kind: 'para', sym: '', hd: false, i, bodyStart: i + 1, end: i + 1, parent: par, rows: 0 });
    }
    let size = 0; for (const s of lines) size += s.length;
    return { lines, items, at, paras, size, gapAt };
  }

  /* 표가 한 칸씩 줄로 풀린 곳: 머리 k칸 뒤에 값이 k칸씩 이어지면 행으로 다시 묶는다 */
  function tableRun(lines, at, start, end) {
    const hdr = [];
    let k = start;
    while (k < end && !at.has(k) && hdr.length < 5) {
      const c = collapseSpaced(lines[k]);
      if (c.length > 8 || /\d/.test(c) || /[.:,]$/.test(c)) break;
      hdr.push(c); k++;
    }
    if (hdr.length < 2) return null;
    const cells = [];
    while (k < end && !at.has(k) && lines[k].length <= 18) { cells.push(lines[k]); k++; }
    const n = hdr.length;
    if (cells.length < n || cells.length % n !== 0) return null;
    const rows = [];
    for (let i = 0; i < cells.length; i += n) rows.push(cells.slice(i, i + n));
    const text = rows.length === 1
      ? hdr.map((h, j) => h + ' ' + rows[0][j]).join(', ')
      : rows.map(r => r.join(' ')).join(' / ');
    return { text, next: k };
  }

  /* 이름 줄 k개 뒤에 숫자 줄 k개가 오는 가로 표(광명 수원 … / 6 59 …)를 '광명 6, 수원 59'로 읽는다. 여러 번 되풀이될 수 있다 */
  function horizRun(lines, at, start, end) {
    const isName = s => { const c = collapseSpaced(s); return c.length >= 1 && c.length <= 8 && !/\d/.test(c) && !/[.:,]$/.test(c); };
    const isNum = s => /^\d[\d,.]*\s*(?:명|개|팀|원|%|대|석|건|곳)?$/.test(s);
    const pairs = [];
    let k = start;
    for (;;) {
      const names = []; let a = k;
      while (a < end && !at.has(a) && names.length < 10 && isName(lines[a])) { names.push(collapseSpaced(lines[a])); a++; }
      if (names.length < 2) break;
      const vals = []; let b = a;
      while (b < end && !at.has(b) && vals.length < names.length && isNum(lines[b])) { vals.push(lines[b]); b++; }
      if (vals.length !== names.length) break;
      names.forEach((n, j) => pairs.push(n + ' ' + vals[j]));
      k = b;
    }
    return pairs.length ? { text: pairs.join(', '), next: k } : null;
  }
  // '○○학과, △△학과 신청 조건(3학년부터) : …'처럼 이름에 쉼표가 든 줄. 말이 끝난 앞줄에 이어 붙이지 않는다
  const R_NAMED_LINE = /^[가-힣A-Za-z][^:：|()（）]{1,28},\s*[^:：|()（）]{2,30}(?:[(（][^()（）]{1,14}[)）])?\s*[:：]\s+\S/, R_SAID_END = /(?:불가|가능|[함됨음임요다]|이상|이하|이내)[.)）]?$/;
  const itemLine = c => (c.note ? '※ ' : '') + (c.label ? c.label + (c.value ? (c.sep || ': ') + c.value : '') : c.value);
  /* 항목 하나와 그 아래 줄을 조각 목록으로 만든다. 첫 조각이 항목 자신(이름표와 값)이다 */
  function segsOf(parsed, it) {
    const { lines, at } = parsed;
    if (it.kind === 'para') return [it.value];
    const rows = parsed.items.filter(x => x.kind === 'row' && x.i > it.i && x.i < it.end);
    const table = it.kind !== 'row' && rows.length >= 3;              // 표: 행마다 이름과 값만 남긴다
    const skip = new Set();
    if (rows.length) for (let h = rows[0].i - 1; h >= it.bodyStart && !at.has(h) && collapseSpaced(lines[h]).length <= 10 && !isValueCell(lines[h]); h--) skip.add(h);   // 표 머리 칸. 값 칸은 앞 행의 내용이라 건너뛰지 않는다
    const segs = [];
    let cur = it.value || '';
    let k = it.bodyStart;
    if (!it.value && it.kind !== 'row' && !rows.length) { const tr = tableRun(lines, at, k, it.end) || horizRun(lines, at, k, it.end); if (tr) { cur = tr.text; k = tr.next; } }
    for (; k < it.end; k++) {
      const c = at.get(k);
      if (c) {
        if (c.cap) { k = c.bodyStart - 1; continue; }
        segs.push(cur);
        cur = itemLine(c);
        if (c.kind === 'row' && table) { k = Math.max(k, Math.min(c.end, it.end) - 1); continue; }
        if (c.label && !c.value) { const tr = tableRun(lines, at, k + 1, Math.min(c.end, it.end)) || horizRun(lines, at, k + 1, Math.min(c.end, it.end)); if (tr) { cur += ': ' + tr.text; k = tr.next - 1; continue; } }
        k = c.bodyStart - 1;
      } else if (!skip.has(k) && !isCaption(lines[k])) {
        if (R_SAID_END.test(cur) && R_NAMED_LINE.test(lines[k])) { segs.push(cur); cur = lines[k]; }
        else cur = cur ? cur + ' ' + lines[k] : lines[k];
      }
    }
    segs.push(cur);
    return segs;
  }
  /* 조각을 한 글로 잇는다. 길면 질문과 맞는 조각을 먼저 남긴다 */
  function blockText(parsed, it, max, hot) {
    const segs = segsOf(parsed, it);
    const head = segs[0] || '';
    const rest = segs.slice(1).filter(Boolean);
    const all = (head ? [head] : []).concat(rest);
    let text = all.join(' / ');
    if (text.length <= max) return text;
    const keep = new Set();
    let len = head.length;
    const order = rest.map((s, i) => ({ i, v: hot ? hot(s) : 0 })).sort((a, b) => (b.v - a.v) || (a.i - b.i));
    for (const x of order) { if (len + rest[x.i].length + 3 > max) continue; keep.add(x.i); len += rest[x.i].length + 3; }
    const kept = rest.filter((_, i) => keep.has(i));
    text = (head ? [head] : []).concat(kept).join(' / ');
    if (text.length > max) text = text.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
    else if (kept.length < rest.length) text += ' …';
    return text;
  }

  /* 항목에 적힌 날짜가 기준일의 앞인지 뒤인지: 'now' | 'future' | 'past' | '' */
  function timeRel(env, d, text) {
    const sp = dateSpan(d, text);
    if (!sp) return '';
    return env.T < sp.s ? 'future' : env.T > sp.e ? 'past' : 'now';
  }
  /* 글에 적힌 첫 날짜(와 바로 이어지는 끝 날짜)를 날 수로. 연도가 없으면 글이 올라온 날에 맞춰 짐작한다 */
  function dateSpan(d, text) {
    const re = /(?:(20\d{2}|\d{2})\s*[.년]\s*)?(\d{1,2})\s*[.\/월]\s*(\d{1,2})/g;
    const found = [];
    let m;
    while ((m = re.exec(text)) && found.length < 2) {
      const mo = +m[2], da = +m[3];
      if (mo < 1 || mo > 12 || da < 1 || da > 31) continue;
      let y = m[1] ? (+m[1] < 100 ? 2000 + (+m[1]) : +m[1]) : null;
      if (!y) { const dy = +d.date.slice(0, 4), base = dnumOf(d.date); y = dy; const n0 = Math.round(Date.UTC(dy, mo - 1, da) / 864e5); if (n0 < base - 60) y = dy + 1; }
      found.push(Math.round(Date.UTC(y, mo - 1, da) / 864e5));
    }
    if (!found.length) return null;
    return { s: found[0], e: found.length > 1 && found[1] >= found[0] ? found[1] : found[0] };
  }

  // ───────── 항목 고르기 ─────────
  /* 값이 있어야 답이 되는 질문 종류: 이름표만 맞고 그 값(날짜, 금액, 인원, 전화 등)이 없으면 답으로 치지 않는다 */
  const FACET_VALUE = {
    when: /\d{1,2}\s*[.\/월]\s*\d{1,2}|\d{1,2}\s*일\s*[(（]|\d\s*(?:일|주|시간|개월)\s*전\s*까지|상시|수시|매주|매월|소진\s*시|선착순/,
    result: /\d{1,2}\s*[.\/월]\s*\d{1,2}|\d{1,2}\s*일\s*[(（]|개별|추후|예정/,
    clock: /\d{1,2}\s*:\s*\d{2}|\d{1,2}\s*시(?!간)/,
    dow: /매주|[월화수목금토일]요일|[(（][월화수목금토일][)）]|[월화수목금토일]\s*[,·ㆍ\/]\s*[월화수목금토일](?![가-힣])/,
    cost: /\d[\d,]*\s*(?:만\s*|천\s*)?(?:원|위안|달러|엔|유로|불(?![가-힣]))|무료|전액(?!\s*장학생)|(?:^|[:：|\/]\s*|[비료금]\s*)없음|\d+\s*%|\d+\s*분의\s*\d|\$\s*\d|USD|(?:[가-힣]료|[가-힣]{2}비|요금|가격|금액)\s*[:：]?\s*\d{1,3}(?:,\d{3})+(?!\d)/,
    count: /\d[\d,]*\s*(?:명|팀|개\s*팀|인(?![가-힣]))|[0○ㅇ]{1,2}\s*명|약간\s*명/,
    contact: /\d{2,4}\s*[-)]\s*\d{3,4}\s*[-~]\s*\d{4}|\d{3,4}\s*-\s*\d{4}|내선|@|☎|오픈\s*채팅/,
    credit: /\d+\s*학점/,
    times: /\d+\s*회/,
    span: /\d+\s*(?:년(?![\s\d.]*\d)|개월|학기\s*(?:이내|까지|동안|\))|주(?:간|일)?(?=\s|$|[.,)])|일간|박)/,
  };
  /* 숫자로 된 값이 실제로 적힌 항목을 '전액', '무료' 같은 말만 있는 항목보다 앞세운다 */
  const FACET_NUMERIC = {
    when: /\d{1,2}\s*[.\/월]\s*\d{1,2}/,
    result: /\d{1,2}\s*[.\/월]\s*\d{1,2}/,
    dow: /매주|[월화수목금토일]요일|[월화수목금토일]\s*[,·ㆍ\/]\s*[월화수목금토일](?![가-힣])/,
    cost: /\d[\d,]*\s*(?:만\s*|천\s*)?(?:원|위안|달러|엔|유로)|\d+\s*분의\s*\d|\$\s*\d/,
    count: /\d[\d,]*\s*(?:명|팀)/,
    contact: /\d{3,4}\s*-\s*\d{4}|@/,
  };
  const R_APPLY_PERIOD_LABEL = /(?:신청|접수|모집|제출|지원|참가|등록|납부)\s*(?:기간|기한|마감|일정|일시)/;
  const R_ATTACH_LABEL = /^(?:첨부|붙임|별첨|첨부\s*파일|첨부\s*서류|파일)(?:\s*\d+)?$/;
  /* '○○ 방법' 이름표의 ○○(행위). 질문이 다른 행위를 말했으면 그 방법 항목은 질문의 답이 아니다(신청 방법을 물었는데 '승인 확인방법') */
  const ACT_SYN = [['신청', '접수', '지원', '응모', '참가', '참여', '제출', '등록', '예약', '응시', '모집', '수강', '이용', '입사'], ['확인', '조회'], ['취소', '철회', '포기'], ['환불', '반환'], ['납부', '입금', '결제'], ['변경', '정정', '수정'], ['수령', '배부', '배포', '교부'], ['반납'], ['평가', '심사', '선발'], ['발급', '출력']];
  const actClass = w => ACT_SYN.findIndex(c => c.includes(w));
  function howLabelOk(label, rawQ) {
    const L = String(label || '').replace(/\s+/g, '');
    const m = L.match(/([가-힣]{2})(?:방법|절차)/);
    if (!m) return true;
    const c = actClass(m[1]);
    if (c < 0) return true;
    const qActs = new Set();
    ACT_SYN.forEach((cl, i) => { if (cl.some(w => rawQ.includes(w))) qActs.add(i); });
    if (!qActs.size) return true;                                      // 질문이 행위를 말하지 않았으면 가리지 않는다
    return qActs.has(c);
  }
  /* 이 공지에서 찾을 낱말. 제목에 이미 있는 낱말(또는 그 동의어가 제목에 있는 낱말)은 공지를 가리키는 말이라 약하게 본다 */
  const R_PARTICLE = /(?:으로|에서|에게|한테|까지|부터|이랑|이나|이고|이야|이요|라고|은|는|이|가|을|를|의|에|도|만|로|랑|와|과|나|야|요|고)$/;
  const bareTok = (t, KS) => { const w = String(t), s = /가$/.test(w) ? w.replace(KS.GA_TAIL, '') : w.replace(R_PARTICLE, ''); return s.length >= 2 ? s : w; };   // 두 글자 낱말(추가, 평가)은 그대로 둔다
  function askWords(env, an, d) {
    const flat = env.flat;
    const ta = env.info.tAll.get(d.id) || flat(cleanTitle(d.title));
    const bodyN = flat(d.body || '');
    const strong = [], weak = [];
    const inTitle = w => ta.includes(w) || (an.saidOf.get(w) || []).some(t => t.length >= 2 && ta.includes(t));
    const put = w => { if (!w || w.length < 2 || R_UNIT_TAIL.test(w) || (R_PCT_TAIL.test(w) && /몇\s*(?:퍼센트|프로)/.test(env.rawQ)) || strong.includes(w) || weak.includes(w)) return; (inTitle(w) ? weak : strong).push(w); };
    for (const w of an.words) if (!FACET_WORDS.has(w)) put(w);
    for (const w of an.extraAsk) put(w);
    for (const w of an.tterms) if (!strong.includes(w)) strong.push(w);
    const toks = String(env.askQ || env.rawQ || '').replace(/[^가-힣A-Za-z0-9\s]/g, ' ').split(/\s+/).map(flat).filter(Boolean);
    // 질문에 쓴 말 그대로(엔진이 학교 말로 바꾸기 전의 말)가 본문에 있으면 그 말로도 찾는다: '기숙사비'를 '생활관비'로 바꿔 읽었어도 본문은 '기숙사비'라고 쓴 경우
    const nq = flat(env.normQ);
    for (const t of toks) {
      if (t.length < 2 || nq.includes(t)) continue;
      for (let cut = 0; cut <= 2 && t.length - cut >= 2; cut++) { const c = t.slice(0, t.length - cut); if (bodyN.includes(c)) { if (!FACET_WORDS.has(c)) put(c); break; } }
    }
    // 이어 쓴 두 낱말이 본문에 붙은 꼴로 있으면 그 꼴로도 찾는다(추가 수강신청 → 추가수강신청)
    for (let i = 0; i + 1 < toks.length; i++) {
      const a = bareTok(toks[i], env.KS), b = bareTok(toks[i + 1], env.KS);
      if (a.length < 2 || b.length < 2 || FACET_WORDS.has(a) || FACET_WORDS.has(b) || /^\d+$/.test(a) || /^\d+$/.test(b)) continue;
      const j = a + b;
      if (bodyN.includes(j) && !ta.includes(j) && !strong.includes(j)) strong.push(j);
    }
    // 본문에 없는 낱말은 끝 글자를 떼어 본다(재학생인 → 재학생)
    for (let k = 0; k < strong.length; k++) {
      const t = strong[k];
      if (t.length < 3 || bodyN.includes(t)) continue;
      const st = t.slice(0, -1);
      if (bodyN.includes(st) && !FACET_WORDS.has(st) && !strong.includes(st)) { if (ta.includes(st)) { strong.splice(k, 1); k--; if (!weak.includes(st)) weak.push(st); } else strong[k] = st; }
    }
    // '언제 시작해'는 신청이 아니라 그 일이 열리는 때를 묻는 말이다. 본문에 있는 '수업기간', '교육기간' 같은 이름표로 찾는다
    if (R_START_Q.test(env.rawQ) && !an.applyQ) for (const t of ['수업기간', '강의기간', '교육기간', '행사기간', '운영기간', '활동기간', '훈련기간', '개강일', '행사일시', '교육일시']) if (bodyN.includes(t) && !strong.includes(t)) strong.push(t);
    // 낸 돈을 돌려받는 일을 학교 공지는 '환불'로도 '반환'으로도 적는다
    for (const [a, b] of [['환불', '반환'], ['반환', '환불']]) if (strong.includes(a) && !strong.includes(b) && new RegExp('(?:등록금|수업료|수강료|관비|보증금)[^\\n]{0,12}' + b).test(String(d.body || ''))) strong.push(b);
    // 한글로 쓴 시험 이름은 영문 꼴로도 찾는다(토플 → TOEFL)
    for (const t of toks) for (const k in TRANSLIT) if (t.includes(k)) { const alt = TRANSLIT[k]; if (bodyN.includes(alt) && !ta.includes(alt) && !strong.includes(alt)) strong.push(alt); }
    return { strong, weak };
  }

  /* 상 이름이 차례로 적힌 줄(대상 / 최우수상 / 우수상, 1등 / 2등)과 그 금액. '대상 : 재학생'처럼 신청 대상을 적은 줄은 아니다 */
  function prizeRun(lines) {
    const bare = s => String(s || '').replace(R_PRIZE_LEAD, '').trim();
    const isNote = s => /^\s*(?:※|\*\s*(?!\S{0,6}상)|⁕)/.test(s);
    const real = m => R_PRIZE_MONEY.test(m[2] + ' ' + m[3]) || (R_PRIZE_COUNT.test(m[2] + ' ' + m[3]) && !(/^대\s*상$/.test(m[1]) && R_PRIZE_WHO.test(m[3])));
    const rowOf = s => { const m = R_PRIZE_ROW.exec(bare(s)); return m && real(m) ? { name: m[1].replace(/\s+/g, ''), head: (m[1].replace(/\s+/g, '') + m[2]).replace(/\s+/g, ' ').trim(), val: m[3].trim() } : null; };
    let best = null;
    for (let i = 0; i < lines.length; i++) {
      const rows = [], notes = [];
      let j = i;
      for (let k = i; k < lines.length && k - j <= 3; k++) {            // 상 이름 줄 사이에 낀 '※ 시상 내역은 변경될 수 있음' 같은 줄은 건너뛴다
        const r = rowOf(lines[k]);
        if (r) { rows.push(r); j = k + 1; } else if (!rows.length || !isNote(lines[k])) break;
      }
      for (let k = i; k < Math.min(lines.length, j + 1); k++) if (isNote(lines[k]) && !rowOf(lines[k]) && lines[k].length <= 70 && /(?:상|시상|규모|내역|인원).*(?:변경|변동|조정)/.test(lines[k])) notes.push(lines[k].trim());
      if (rows.length >= 2 && new Set(rows.map(r => r.name)).size >= 2 && rows.some(r => R_PRIZE_MONEY.test(r.head + ' ' + r.val))) {
        // 같은 표에 이어진 이름 다른 상(협회상, 특별 부문)과 합계 줄도 함께 읽는다
        const col = (rows[rows.length - 1].val.match(/^[가-힣]{2,8}(?=\s)/) || [''])[0], n0 = rows.length;
        for (; j < lines.length && rows.length < n0 + 16; j++) {
          const m = /^([^:：]{2,40}?)\s*[:：]\s*(\S.*)$/.exec(bare(lines[j]));
          if (!m) break;
          const total = /^(?:합\s*계|총\s*계|계)$/.test(m[1]);
          if (!total && !(col && m[2].startsWith(col) && m[2].includes(' / ') && R_PRIZE_MONEY.test(m[2]))) break;
          rows.push({ name: total ? '합계' : m[1].trim(), head: total ? '합계' : m[1].trim(), val: m[2].trim() });
          if (total) { j++; break; }
        }
        // 바로 위에 적힌 총액('총 시상금 : 2,900만원', '시상(총 9팀, 310만원)')
        let s = i, total = '';
        const up = i > 0 ? bare(lines[i - 1]) : '';
        if (up.length <= 60 && /시상|상금/.test(up) && R_PRIZE_MONEY.test(up) && !rowOf(up)) { total = up; s = i - 1; }
        if (!best || rows.length > best.rows.length) best = { s, e: j, rows, total, note: notes[0] || '' };
      }
      if (j > i) i = j - 1;
    }
    return best;
  }
  const prizeMemo = new WeakMap();
  const prizeOf = d => { let v = prizeMemo.get(d); if (v === undefined) { v = prizeRun(String(d.body || '').split('\n')); prizeMemo.set(d, v); } return v; };
  /* 질문이 짚은 상('우수상은 얼마야', '1등 상금') */
  const PRIZE_SAID = [[/총장상/, /^총장상/], [/최우수상/, /^최우수/], [/(?<!최)우수상/, /^우수/], [/장려상/, /^장려/], [/대상\s*(?:상금|타면|받으면|하면)|대상(?:은|이)\s*(?:얼마|뭐)/, /^대상/], [/(?<!상)금상/, /^금상/], [/은상/, /^은상/], [/동상/, /^동상/], [/특별상/, /^특별상/], [/입선/, /^입선/], [/가작/, /^가작/]];
  function prizeText(run, rawQ) {
    const q = String(rawQ || '').replace(/\s+/g, ' ');
    const want = PRIZE_SAID.filter(([a]) => a.test(q)).map(([, b]) => b);
    const nth = q.match(/([1-9])\s*등/);
    if (nth) want.push(new RegExp('^' + nth[1] + '[등위]'));
    let rows = want.length ? run.rows.filter(r => want.some(b => b.test(r.name))) : run.rows;
    const all = !rows.length || rows.length === run.rows.length;
    if (all) rows = run.rows;
    const one = s => String(s).replace(/(?:\s+\/)+\s+/g, ', ').replace(/\s+/g, ' ').trim();
    const tot = all && run.total ? [one(run.total.replace(/\s*[:：]\s*/, ': '))] : [];
    const out = [];
    for (let i = 0, j; i < rows.length; i = j) {                      // 이름만 다르고 값이 같은 줄이 셋 이상 이어지면 한 줄로 묶는다
      for (j = i + 1; j < rows.length && one(rows[j].val) === one(rows[i].val); j++);
      if (j - i < 3) j = i + 1;
      out.push(rows[i].head.replace(/\s+(?=[)）])/g, '') + (j - i > 1 ? ' 외 ' + (j - i - 1) + '개, 각각' : '') + ': ' + one(rows[i].val));
    }
    return tot.concat(out, all && run.note ? [run.note.replace(/^\s*[※*⁕]+\s*/, '※ ')] : []).join(' / ');
  }

  /* 질문과 맞는 본문 항목을 고른다.
   * 항목마다 어떤 질문 낱말, 질문 종류와 맞았는지를 적어 두고, 두 번째 항목부터는 아직 답하지 못한 것을 새로 덮는 항목만 고른다. */
  /* 값(수, 양, 돈)을 묻는 질문 종류 */
  const R_SCOPE_WORD = /^(?:교내|학내|본교|교외|외부)$/;
  const FACET_ASKS_VALUE = new Set(['count', 'qty', 'cost', 'limit', 'credit', 'times']);
  const FACET_COUNTS = new Set(['count', 'qty', 'times']);
  /* 값을 물은 질문(몇 학점, 얼마, 몇 명)에서 곁가지 묶음 가리기.
   * 한 공지에 같은 종류의 값이 여러 곳에 적혀 있을 때가 있다: 공지 전체에 해당하는 값(수강신청 가능학점 최대 7학점)과,
   * 그 공지 안의 다른 소주제에 딸린 값(현장실습교과목 관련 안내 아래의 학점, 교외 사이버 과목 안내 아래의 신청가능학점).
   * 질문이 그 소주제를 말하지 않았으면 소주제에 딸린 값은 물은 것이 아니다. 점수를 낮춰서, 새로 답하는 것이 없으면 고르지 않게 한다.
   * 소주제인지는 윗제목으로 본다: 윗제목에 질문·공지 제목·흔한 제목 말로 풀리지 않는 낱말이 있으면 다른 소주제다.
   * 모든 후보가 소주제 아래에 있으면(과정별 모집 인원 등) 가를 수 없으므로 건드리지 않는다. */
  const HEAD_GENERIC = ['기본', '유의', '주의', '참고', '기타', '공통', '일반', '주요', '세부', '상세', '전체', '추가', '필수', '중요', '사항', '개요', '요약', '내용', '정보', '안내', '관련', '알림', '수강', '이수', '취득', '등록'];
  function markSideTopics(env, an, d, ask, scored) {
    const flat = env.flat;
    const vKeys = new Set(an.facets.filter(f => FACET_ASKS_VALUE.has(String(f.key).split(':')[0])).map(f => 'f:' + f.key));
    if (!vKeys.size) return;
    const cand = scored.filter(x => x.why.some(w => w.sure && vKeys.has(w.k)));
    if (cand.length < 2) return;
    const qN = flat(String(env.askQ || env.rawQ || '') + ' ' + String(env.normQ || '')), tN = flat(d.title || '');
    const known = new Set(HEAD_GENERIC);
    for (const w of FACET_WORDS) known.add(w);
    for (const w of (an.words || [])) known.add(w);
    for (const w of ask.strong) known.add(w);
    for (const w of ask.weak) known.add(w);
    for (const [, alts] of (an.saidOf || [])) for (const a of alts) if (a && a.length >= 2) known.add(a);
    const byLen = [...known].filter(w => w && w.length >= 2).sort((a, b) => b.length - a.length);
    const explained = tok => {
      if (tok.length < 2 || /^[\d.]+$/.test(tok) || qN.includes(tok) || tN.includes(tok)) return true;
      let left = tok;
      for (const w of byLen) if (left.includes(w)) left = left.split(w).join('');
      return left.length <= 1;
    };
    const headOf = a => a.label || (((a.end - a.i) >= 2 && a.value && a.value.length <= 60) ? a.value : '');
    const foreign = it => {
      for (let a = it.parent; a; a = a.parent) {
        const h = String(headOf(a)).replace(/[(（\[][^)）\]]*[)）\]]/g, ' ');
        const toks = h.split(/[^가-힣A-Za-z0-9]+/).map(flat).filter(t => t.length >= 2);
        if (toks.some(t => !explained(t))) return true;
      }
      return false;
    };
    // 질문이 짚은 낱말이 이름표나 윗제목에 있는 묶음은 물은 것이다
    const named = x => x.why.some(w => w.k[0] === 't' && w.sure && w.v >= 1.4);
    const side = cand.filter(x => !named(x) && foreign(x.it));
    if (!side.length || side.length === cand.length) return;
    for (const x of side) {
      x.side = true;
      for (const w of x.why) { w.v *= 0.4; w.lab = false; }
      x.v = x.base + x.why.reduce((a, w) => a + w.v, 0);
    }
  }
  /* 이름표에 질문과 제목에 없는 영문 약칭(ICU, SDU 등)이 붙은 항목인가 */
  const R_PLAIN_MARK = /^(?:QR|URL|PDF|HWP|TEL|FAX|PPT|IT|AI|SW|ID|PW|OT|MT|KAU|SCM|LMS|LXP|ZOOM|TBL|DAY)$/;
  function foreignMark(env, d, ask, label) {
    const marks = String(label || '').match(/[A-Z]{2,}/g);
    if (!marks) return false;
    const seen = env.flat(String(env.rawQ || '') + ' ' + String(env.normQ || '') + ' ' + String(d.title || '')) + ' ' + ask.strong.join(' ');
    return marks.some(m => !R_PLAIN_MARK.test(m) && !seen.includes(m.toLowerCase()));
  }
  /* 질문이 짚은 것과 물은 종류가 이름표에 함께 있는 항목(질병휴학 제출서류)을 찾았으면, 앞말만 다른 같은 꼴의 항목(일반휴학 제출서류)은 물은 것이 아니다 */
  function dropSiblings(env, ask, scored) {
    const words = ask.strong.concat(ask.weak), flat = env.flat;
    const best = [];
    for (const x of scored) {
      const L = flat(x.it.label);
      if (!L || !x.why.some(w => w.k[0] === 'f' && w.lab)) continue;
      for (const t of words) if (t.length >= 3 && L.startsWith(t) && L.length - t.length >= 2) best.push({ t, tail: L.slice(t.length), parent: x.it.parent });
    }
    if (!best.length) return;
    for (let i = scored.length - 1; i >= 0; i--) {
      const L = flat(scored[i].it.label);
      if (L && !words.some(t => t.length >= 3 && L.includes(t)) && best.some(b => b.parent === scored[i].it.parent && L.length > b.tail.length + 1 && L.endsWith(b.tail))) scored.splice(i, 1);
    }
  }
  /* 질문이 본문의 묶음 이름을 그대로 말했고('예선 제출 서류' ↔ '나. 예선 제출') 그 안에 물은 종류의 항목(제출서류)이 있으면 그 묶음이 답이다.
   * 나란한 다른 묶음(가. 사전신청, 다. 본선 제출)이나 낱말만 스친 다른 곳의 항목은 뺀다. 이름표를 질문이 그대로 말한 항목(일정표의 '예선 제출')은 남긴다 */
  function keepSaidSection(env, an, ask, scored) {
    const flat = env.flat, q = an.qFlat || flat(env.rawQ);
    const told = a => { const h = flat(a.label || a.value); return h.length >= 4 && h.length <= 16 && q.includes(h) && ask.strong.some(t => h.includes(t) && h.length > t.length); };
    const secs = new Set();
    for (const x of scored) if (x.why.some(w => w.k[0] === 'f' && w.lab)) for (let a = x.it.parent; a; a = a.parent) if (told(a)) { secs.add(a); break; }
    if (secs.size !== 1) return null;
    const sec = [...secs][0];
    for (let i = scored.length - 1; i >= 0; i--) if (!within(scored[i].it, sec) && !(scored[i].it.label && told(scored[i].it))) scored.splice(i, 1);
    return sec;
  }
  /* 'OT'와 '오리엔테이션'은 같은 말이다. 질문이 온 낱말로 물었으면 본문의 줄임말도 그렇게 읽는다 */
  const sayOT = (env, s) => (/오리엔테이션/.test(env.askQ || env.rawQ || '') ? String(s || '').replace(/(?<![A-Za-z])O\.?T(?![A-Za-z])/g, '오리엔테이션') : String(s || ''));
  /* 위 끝('몇 학점까지', '최대 몇 명')과 아래 끝('최소 몇 학점') 가운데 무엇을 물었는가. 수를 물은 질문에서만 본다 */
  const R_AMOUNT_KEY = /^(?:credit|count|times|qty)/;
  function askedEnd(q, facets) {
    if (!facets.some(f => R_AMOUNT_KEY.test(f.key))) return '';
    const max = /최대|상한|한도|(?:몇|얼마)\s*[가-힣]{0,4}\s*까지/.test(q), min = /최소|적어도|하한/.test(q);
    return max === min ? '' : max ? 'max' : 'min';
  }
  const amountNeed = f => f.key === 'times' ? R_TIMES_VALUE : f.key === 'credit' ? /\d+\s*(?:학점|과목)/ : f.value || FACET_VALUE[f.key] || /\d/;
  const endOfLabel = l => { const max = /최\s*대|상한|한도/.test(l), min = /최\s*소|하한/.test(l); return max === min ? '' : max ? 'max' : 'min'; };
  /* '성적우수자*'처럼 별표가 붙은 말의 풀이가 바로 아래에 따로 적혀 있으면 그 풀이를 뒤에 붙인다 */
  function footnoteOf(parsed, it, text) {
    const m = /([가-힣A-Za-z]{2,12})\*(?!\*)/.exec(text);
    if (!m) return null;
    const top = it.parent ? it.parent.end : Math.min(parsed.lines.length, it.end + 8);
    const k = parsed.items.findIndex(y => y.i >= it.end && y.i < top && String(y.label || y.value || '').startsWith(m[1]));
    if (k < 0) return null;
    const out = [itemLine(parsed.items[k])];
    let end = parsed.items[k].end;
    for (let j = k + 1; j < parsed.items.length && out.length < 4; j++) { const y = parsed.items[j]; if (y.i >= top || y.parent !== parsed.items[k].parent) break; out.push(itemLine(y)); end = y.end; }
    const s = out.join(' / ');
    return s.length <= 160 && !text.includes(s.slice(0, 20)) ? { text: ' / ' + s, i: parsed.items[k].i, end } : null;
  }
  const R_ACT_TOLD = /신청|접수|제출|지원|등록|응모|예약|납부|입금|발급|조회|확인|로그인/;
  const R_EXAMPLE_LINE = /^[(（]?\s*(?:예|예시|ex|e\.g\.?)\s*[:：)]/i;
  const within = (it, sec) => { for (let a = it; a; a = a.parent) if (a === sec) return true; return false; };
  const R_HOW_NAME = /(?:제출|접수|신청|지원|응모)(?:방법|처|장소|경로)$/;
  function pickBlocks(env, an, d, parsed, ask, budget, dbg) {
    const flat = env.flat;
    const docsAsked = an.facets.some(f => f.key === 'docs');
    const whenAsked = an.scheduleQ || an.facets.some(f => f.key === 'when');
    const fq = new Map();                                               // 질문 종류마다 질문에 실제로 쓰인 말
    for (const f of an.facets) { const m = env.rawQ.match(f.q); const w = m ? flat(m[0]) : ''; if (w.length >= 2) fq.set(f.key, w); }
    const scored = [];
    const cands = parsed.items.concat(parsed.paras);
    for (const it of cands) {
      if (it.cap) continue;
      if (it.label && R_ATTACH_LABEL.test(it.label) && !docsAsked) continue;
      const raw = it.kind === 'para' ? it.value : parsed.lines.slice(it.i, it.end).join(' ');
      const rawHead = (it.kind === 'para' || it.end - it.i <= 8) ? raw : parsed.lines.slice(it.i, it.i + 8).join(' ');   // 이름표가 약속한 값은 항목 앞쪽에 있어야 한다(큰 묶음 끝에 우연히 든 값은 치지 않는다)
      // 표의 한 행은 끝 칸까지가 그 행의 내용이다(일정표의 '주요 내용' 칸처럼 값 칸 뒤에 이어지는 칸)
      const own = it.label + ' ' + it.value + ((it.kind === 'row' && it.end - it.i <= 4 && it.bodyStart < it.end) ? ' ' + parsed.lines.slice(it.bodyStart, it.end).join(' ') : '');
      const labelN = flat(sayOT(env, it.label)), ownN = flat(sayOT(env, own)), blockN = flat(raw);
      let ancN = ''; for (let a = it.parent; a; a = a.parent) ancN += ' ' + flat(a.label);
      const why = [];                                                   // { k: 열쇠, v: 점수, sure: 확실히 답했는가 }
      for (const t of ask.strong) {
        if (labelN && labelN.includes(t)) why.push({ k: 't:' + t, v: 3 * (0.6 + 0.4 * Math.min(1, t.length / labelN.length)), sure: true, lab: true, own: true });   // 이름표가 그 낱말뿐일수록 높게
        else if (ownN.includes(t)) why.push({ k: 't:' + t, v: 1.4, sure: true, own: true });
        else if (ancN.includes(t)) why.push({ k: 't:' + t, v: 2.0, sure: true });
        else if (blockN.includes(t)) why.push({ k: 't:' + t, v: 0.7, sure: false });
      }
      const small = it.end - it.i <= 6;
      const named = why.some(w => w.lab);                               // 이름표가 질문이 짚은 낱말인 항목
      for (const f of an.facets) {
        const need = f.value || FACET_VALUE[f.key];
        const hasVal = !need || need.test(rawHead);
        if (it.label && f.label && f.label.test(it.label)) {
          if (f.key === 'how' && !howLabelOk(it.label, env.rawQ)) continue;
          if (f.key === 'how' && !/방법|절차|처(?![가-힣])|장소/.test(it.label) && !R_ACT_TOLD.test(own + ' ' + (it.parent ? it.parent.label : ''))) continue;   // 주소만 늘어놓은 표의 '학생역량관리시스템'은 방법이 아니다
          if (f.key === 'how' && an.submitPlace && !/제출|접수|신청|지원|응모|방법|절차/.test(it.label)) continue;   // 내는 곳을 물었는데 '자료 경로' 같은 이름표를 답으로 삼지 않는다
          if (!hasVal && !(f.key === 'when' && R_APPLY_PERIOD_LABEL.test(it.label))) continue;
          const num = FACET_NUMERIC[f.key];
          why.push({ k: 'f:' + f.key, v: 2.5 + ((fq.get(f.key) && labelN.includes(fq.get(f.key))) ? 1.2 : 0) + ((num && num.test(rawHead)) ? 0.8 : 0), sure: true, lab: true });   // 질문에 쓴 말이 이름표에 그대로 있으면 더 높게
        }
        else if (f.block && it.end - it.i <= f.block && f.line.test(raw)) why.push({ k: 'f:' + f.key, v: f.lineW, sure: true, front: !!f.front });   // 질문의 서술 표현이 그대로 적힌 작은 묶음
        else if (f.line.test(own) && (!need || need.test(own))) {
          // 수를 물은 질문(몇 팀, 몇 명, 몇 회)에서 질문이 짚은 낱말과 물은 값이 한 줄에 함께 있으면 그 줄이 답이다. 낱말만 맞고 값이 없는 이름표보다 앞세운다
          const both = FACET_COUNTS.has(String(f.key).split(':')[0]) && why.some(w => w.k[0] === 't' && w.sure && w.own);
          why.push({ k: 'f:' + f.key, v: both ? Math.max(f.lineW, 2.5) : f.lineW, sure: f.lineW >= 1 || named });   // 질문이 짚은 이름의 항목이면 그 줄의 값이 곧 답이다
        }
        else if (small && f.line.test(raw) && hasVal) why.push({ k: 'f:' + f.key, v: f.lineW * 0.5, sure: false });
      }
      // '최대', '이상' 같은 말만 맞은 항목은 고르지 않는다
      const end = an.end && it.label ? endOfLabel(it.label) : '', endHit = !!end && end === an.end && an.facets.some(f => R_AMOUNT_KEY.test(f.key) && amountNeed(f).test(rawHead));   // '몇 학점까지'에는 '최대' 줄이 답이다
      if (!endHit && !why.some(w => w.k !== 'f:limit' && w.v >= 0.5)) continue;
      let base = 0;
      for (const t of ask.weak) { if (labelN && labelN.includes(t)) base += 1; else if (ownN.includes(t)) base += 0.3; }   // 제목에도 있는 낱말은 조금만
      if (it.note) base -= 0.6;
      if (endHit) base += 2.5; else if (end && end !== an.end) base -= 2;
      if (R_EXAMPLE_LINE.test(it.value || '') && !/예시|예를|사례/.test(env.rawQ)) base -= 1.5;
      if (env.pinAt && env.pinAt.includes(it.i)) base += 2;            // 본문에서 찾아 둔 그 항목
      if (foreignMark(env, d, ask, it.label)) base -= 1;               // '성적 언제 나와'에 'ICU 본교 성적정정마감'처럼 묻지 않은 곳의 약칭이 붙은 항목은 뒤로 둔다
      if (it.kind === 'para') base -= 0.3;
      if (whenAsked && it.rows >= 3 && /일정|기간|스케줄|일시/.test(it.label)) base += 1.5;      // 일정을 물으면 일정표를 통째로
      const rel = timeRel(env, d, it.kind === 'para' ? it.value : parsed.lines.slice(it.i, Math.min(it.end, it.i + 4)).join(' '));
      if (rel === 'now') base += 0.6; else if (rel === 'future') base += 0.3; else if (rel === 'past') base -= 0.4;
      const v = base + why.reduce((a, w) => a + w.v, 0);
      if (v < 1.0) continue;
      scored.push({ it, v, base, why, size: it.end - it.i, end: endHit });
    }
    markSideTopics(env, an, d, ask, scored);
    dropSiblings(env, ask, scored);
    const section = keepSaidSection(env, an, ask, scored);
    scored.sort((a, b) => (b.v - a.v) || (a.size - b.size) || (a.it.i - b.it.i));
    if (dbg) dbg.blocks = scored.slice(0, 8).map(x => x.v.toFixed(1) + ' ' + (x.it.kind === 'row' ? '행 ' : x.it.kind === 'para' ? '줄 ' : '') + (x.it.label || x.it.value).slice(0, 26) + ' (' + x.size + '줄) ' + x.why.map(w => w.k + (w.sure ? '' : '?')).join(','));
    const hot = s => { const n = flat(s); let h = 0; for (const t of ask.strong) if (n.includes(t)) h += 2; for (const f of an.facets) if (f.line.test(s)) h += 1; return h; };
    const blockLen = it => parsed.lines.slice(it.i, it.end).join(' ').length;
    const smallGroup = it => !!it.label && !it.hd && (it.end - it.i) <= 8 && blockLen(it) <= 330;
    const picked = [], seenText = new Set(), covered = new Set();
    let used = 0, first = 0;
    // 상금을 물었고 상 이름이 차례로 적혀 있으면 그 줄들을 빠짐없이 한 묶음으로 보여 준다
    const run = an.prizeQ ? prizeRun(parsed.lines) : null;
    if (run) {
      const it = { kind: 'item', label: '시상 내역', value: '', i: run.s, end: run.e, bodyStart: run.s, rows: run.rows.length, parent: null };
      const text = prizeText(run, env.rawQ);
      picked.push({ it, text, v: 9, keys: ['f:cost'], front: true, labs: ['f:cost'], label0: it.label });
      covered.add('f:cost'); covered.add('f:benefit');
      for (const t of ask.strong) if (/상금|시상|포상|상품|대상|우수상|장려상|[1-9]등/.test(t)) covered.add('t:' + t);
      used = text.length; first = 2.5;
      for (let i = scored.length - 1; i >= 0; i--) {                  // 상 이름 줄과 겹치거나, 상금 말고는 물은 것에 답하지 않는 항목은 뺀다
        const y = scored[i].it;
        if ((y.i < run.e && run.s < y.end) || R_PRIZE_ROW.test(String(y.label || '') + ' : 0') || !scored[i].why.some(w => w.sure && !covered.has(w.k))) scored.splice(i, 1);
      }
    }
    // 본문에서 찾아 둔 항목은 그 날짜 줄과 함께 맨 먼저 고른다
    if (env.pinAt) {
      const find = k => parsed.at.get(k) || parsed.paras.find(y => y.i === k), it = find(env.pinAt[0]), up = env.pinAt[1] !== env.pinAt[0] ? find(env.pinAt[1]) : null;
      const text = it ? (up ? up.value + ' / ' : '') + blockText(parsed, it, 330, hot) : '';
      if (text) {
        const why = scored.filter(x => x.it === it || x.it === up).flatMap(x => x.why).filter(w => w.sure);
        const box = up ? Object.assign({}, up, { end: Math.max(up.end, it.end) }) : it;
        picked.push({ it: box, text, v: 9, keys: why.map(w => w.k), front: false, labs: why.filter(w => w.lab && w.k[0] === 'f').map(w => w.k), label0: box.label || '', first: true });
        for (const w of why) covered.add(w.k);
        used = text.length; first = 2.5;
      }
    }
    const pool = scored.slice(0, 40);
    const maxPick = (an.facets.length + ask.strong.length) >= 4 ? 4 : 3;
    while (picked.length < maxPick && pool.length) {
      const val = x => x.base + x.why.reduce((a, w) => a + (covered.has(w.k) ? (w.lab ? 0.7 : 0.3) * w.v : w.v), 0);
      pool.sort((a, b) => (val(b) - val(a)) || (a.size - b.size) || (a.it.i - b.it.i));
      const x0 = pool.shift();
      const v0 = val(x0);
      if (v0 < 1.0) break;
      // 첫 항목보다 한참 약한 항목은 넘긴다. 아직 답하지 못한 질문 종류와 이름표가 맞는 항목은 남긴다
      // 값을 물은 질문(몇 팀, 얼마, 몇 학점)에서 그 값이 적힌 줄도 남긴다. 낱말만 맞은 이름표에 밀려 정작 물은 값이 빠지지 않게 한다
      if (picked.length && v0 < first * 0.35 && !x0.why.some(w => w.k[0] === 'f' && !covered.has(w.k) && (w.lab || (w.sure && FACET_ASKS_VALUE.has(w.k.slice(2).split(':')[0]) && x0.why.some(t => t.k[0] === 't' && t.sure))))) continue;
      // 두 번째부터는 아직 답하지 못한 것을 새로 덮거나, 이름표가 질문과 맞는 항목이어야 한다
      if (picked.length && !x0.why.some(w => (w.sure && !covered.has(w.k)) || w.lab)) continue;
      if (env.pinAt && picked.length && !x0.why.some(w => w.k[0] === 't' && w.sure && w.v >= 1.4)) continue;
      let it = x0.it;
      // 표의 행처럼 나란히 놓인 항목 가운데 이름표가 질문이 짚은 낱말(과목 이름, 대학 이름 등)인 것은 그 항목만 보여 준다
      const focus = !!it.parent && (it.end - it.i) <= 3 && x0.why.some(w => w.lab && w.k[0] === 't' && w.v >= 2.5) && parsed.items.filter(y => y.parent === it.parent).length >= 3;
      // 그 밖에는 고른 항목이 작은 묶음의 한 줄이면 묶음째 보여 준다(같은 묶음의 형제 항목이 함께 읽히게)
      const tag0 = x0.end && it.parent && it.parent.label && /^최\s*[대소]$/.test(it.label) ? cleanHeading(it.parent.label) + ' ' + it.label : '';   // '최대 : 18학점'은 무엇의 최대인지 윗제목을 붙인다
      if (!focus && !x0.end) for (let a = it.parent; a; a = a.parent) if (smallGroup(a)) it = a;
      if (picked.some(p => !(it.end <= p.it.i || it.i >= p.it.end))) continue;     // 이미 고른 항목과 겹침
      const room = Math.max(160, budget - used);
      let text = blockText(parsed, it, Math.min(room, picked.length ? 330 : 460), hot);
      if (!text) continue;
      const foot = footnoteOf(parsed, it, text);
      if (foot) text += foot.text;
      if (focus) for (let h = it.parent.bodyStart; h < it.i && h < it.parent.bodyStart + 3; h++) if (!parsed.at.has(h) && /\S \| \S/.test(parsed.lines[h])) { text += ' (표의 칸: ' + parsed.lines[h] + ')'; break; }
      const key = flat(it.label + text);
      if (seenText.has(key)) continue;
      seenText.add(key);
      if (!picked.length) first = v0;
      picked.push({ it, text, v: x0.v, keys: x0.why.filter(w => w.sure).map(w => w.k), front: x0.why.some(w => w.front), labs: x0.why.filter(w => w.lab && w.k[0] === 'f').map(w => w.k), label0: x0.it.label || '', tag0, foot });
      for (const w of x0.why) if (w.sure) covered.add(w.k);
      // 묶음째 보여 주면 그 안의 다른 항목이 덮는 것도 덮은 것으로 친다
      if (it !== x0.it) for (const y of scored) if (y.it.i >= it.i && y.it.i < it.end) for (const w of y.why) if (w.sure && (w.lab || w.k[0] === 't')) covered.add(w.k);
      used += text.length;
      if (used >= budget) break;
    }
    // 마감을 물은 묶음에 내는 방법이 따로 적혀 있으면 함께 보여 준다('예선 제출 마감 언제야' → 그 묶음의 제출방법)
    const how = section && whenAsked && picked.length ? parsed.items.find(y => within(y, section) && R_HOW_NAME.test(flat(y.label)) && !picked.some(p => p.it.i < y.end && y.i < p.it.end)) : null;
    if (how) {
      const text = blockText(parsed, how, 330, hot);
      if (text) { picked.push({ it: how, text, v: 0, keys: ['f:how'], front: false, labs: ['f:how'], label0: how.label }); covered.add('f:how'); used += text.length; }
    }
    picked.sort((a, b) => a.it.i - b.it.i);
    // 다른 항목이 덮는 것을 모두 덮고 그보다 더 덮는 항목이 있으면(현장실습 묶음의 수강료와 그냥 수강료) 그것이 물은 것이다. 맨 앞에 둔다(나머지는 본문 순서 그대로)
    if (picked.length >= 2) {
      const sets = picked.map(p => new Set(p.keys));
      const k = sets.findIndex((s, i) => sets.every((o, j) => j === i || (o.size < s.size && [...o].every(x => s.has(x)))));
      if (k > 0) picked.unshift(picked.splice(k, 1)[0]);
    }
    if (whenAsked && picked.length >= 2 && ask.strong.length) {
      const named = p => ask.strong.some(t => flat(p.label0).includes(t));
      const bi = picked.reduce((b, p, i) => (named(p) && p.keys.includes('f:when') && (b < 0 || p.v > picked[b].v) ? i : b), -1);
      if (bi > 0 && !named(picked[0])) picked.unshift(picked.splice(bi, 1)[0]);
    }
    { const fi = picked.findIndex(p => p.front); if (fi > 0) picked.unshift(picked.splice(fi, 1)[0]); }   // 질문의 서술 표현이 그대로 적힌 묶음이 맨 앞
    if (env.pinAt) picked.sort((a, b) => (b.first ? 1 : 0) - (a.first ? 1 : 0));   // 찾아 둔 항목과 그 날짜 줄을 앞에
    return { picked, covered, used };
  }

  /* 고른 항목 밖의 본문을 조각으로 모은다. 짧은 공지는 남김없이, 긴 공지는 아직 답하지 못한 질문 종류와 맞는 조각만 */
  function restParts(env, an, parsed, takenRanges, budget, wantRe, hotOnly) {
    const { lines, at, items } = parsed;
    const taken = i => takenRanges.some(r => i >= r[0] && i < r[1]);
    const segs = [];                                                    // { i, text, hot }
    for (let i = 0; i < lines.length; i++) {
      if (taken(i)) continue;
      const it = at.get(i);
      if (it) {
        // 맨 위 단계 항목이거나, 부모가 이미 고른 항목과 겹쳐 따로 남은 항목
        if (it.cap) { i = it.bodyStart - 1; continue; }
        let end = it.end;
        for (const r of takenRanges) if (r[0] > i && r[0] < end) end = r[0];   // 안쪽에 이미 고른 항목이 있으면 그 앞까지만
        if (end === it.end) {
          const body = blockText(parsed, it, 300, wantRe ? (s => wantRe.test(s) ? 2 : 0) : null);
          // 이름표를 붙여야 무슨 값인지 알 수 있다
          const text = !it.label ? ((it.note && body) ? '※ ' + body : body) : body ? it.label + ((it.value && body.indexOf(it.value) === 0) ? (it.sep || ': ') : ': ') + body : '';
          if (text) segs.push({ i, text });
          i = it.end - 1;
        }
        else { const t = itemLine(it); if (t && (it.value || !it.head)) segs.push({ i, text: t }); i = it.bodyStart - 1; }
      } else {
        const s = lines[i];
        if (isCaption(s) || isIntro(s) || isClosing(s)) continue;
        if (HEADER_WORDS.has(collapseSpaced(s))) continue;
        segs.push({ i, text: s });
      }
    }
    for (const g of segs) g.hot = wantRe && wantRe.test(g.text) ? 1 : 0;
    const pool = hotOnly ? segs.filter(g => g.hot) : segs;                // 긴 공지에서 이미 답을 찾았으면 물은 것과 맞는 조각만 더한다
    if (!pool.length) return { text: '', all: false, n: 0 };
    let total = 0; for (const g of pool) total += g.text.length + 3;
    if (total <= budget) return { text: pool.map(g => g.text).join(' / '), all: !hotOnly, n: pool.length };
    // 다 못 넣으면 질문 종류와 맞는 조각을 먼저, 그다음 앞에서부터 이어지는 만큼만(띄엄띄엄 고르면 무슨 내용인지 알 수 없다)
    const keep = new Set(); let len = 0;
    for (const g of pool) { if (!g.hot) continue; if (len + g.text.length + 3 > budget) { if (!keep.size) { keep.add(g); len = budget; } continue; } keep.add(g); len += g.text.length + 3; }
    for (const g of pool) { if (g.hot) continue; if (len + g.text.length + 3 > budget) break; keep.add(g); len += g.text.length + 3; }
    const kept = pool.filter(g => keep.has(g));
    let text = kept.map(g => g.text).join(' / ');
    if (text.length > budget + 40) text = text.slice(0, budget + 39).replace(/\s+\S*$/, '') + '…';
    return { text, all: false, n: kept.length };
  }

  /* 신청 방법: '신청방법 : …' 같은 이름표 항목. 여럿이면 시스템·접수처·메일처럼 실제 길이 적힌 짧은 항목, 지금 보는 기간과 같은 묶음의 항목을 먼저 */
  const R_HOW_LABEL = /^(?:[가-힣]{0,12}\s*)?(?:신청|접수|제출|지원|참가|참여|응모|등록|납부|입금|평가|응시|예약|이용|입사|모집|수강|상담)\s*(?:방법|절차)(?!별)|^(?:방법|절차)(?![가-힣])|접수처|제출처|신청처|신청\s*시스템|(?:제출|접수|신청)\s*장소/;
  const R_HOW_LINE = /구글\s*폼|네이버\s*폼|이메일[^.]{0,20}(?:제출|접수|송부|신청)|메일[^.]{0,12}(?:제출|접수|송부|신청)|방문\s*(?:접수|신청|제출)|(?:시스템|홈페이지|사이트|포털|포탈|KAU\s*ON|LMS|LXP)[^.]{0,30}(?:신청|제출|접수|등록)(?!\s*(?:사이트|홈페이지|페이지|시스템|배너|메뉴|기간|내역|서류|여부|확인))|온라인\s*(?:신청|접수|지원|제출)|(?:유선|전화)(?:으로|로)?\s*(?:신청|접수|예약)|QR/i;
  const noUrl = s => String(s || '').replace(/https?:\/\/[^\s)）\]]+/g, 'URL');
  const R_HOW_VALUE = /https?:|@|시스템|홈페이지|포털|포탈|구글\s*폼|네이버\s*폼|QR|방문|이메일|메일|KAU\s*ON|우편|팩스|\d+\s*호|사무실|행정실/i;
  const R_NEG_LINE = /아님|아닙니다|불가|않습니다|않음|없음/;
  const stripBullet = s => String(s).replace(/^[\s○●◦◎▶▷►■□◆◇❍▪▸◼◾￭☞▣·•ㆍ∙\-–—※*＊]+/, '').replace(/^(?:\(\s*\d{1,2}\s*\)|\d{1,2}\s*[.)]|[가-하]\s*[.)])\s*/, '');
  function findHow(env, parsed, periodLabel) {
    const flat = env.flat;
    const pl = flat(periodLabel || '').replace(/(?:기간|기한|일정|마감일?|일시)$/, '');
    const inGroup = it => { if (pl.length < 2) return false; for (let p = it; p; p = p.parent) if (flat(p.label).includes(pl)) return true; return false; };
    const cands = parsed.items.filter(it => it.label && R_HOW_LABEL.test(it.label) && (it.value || it.end > it.bodyStart) && howLabelOk(it.label, env.rawQ));
    const saidAct = ['신청', '접수', '지원', '제출', '응모', '참가', '참여', '등록', '이용', '예약'].filter(w => env.rawQ.includes(w));
    let best = null;
    cands.forEach((it, ord) => {
      const raw = parsed.lines.slice(it.i, it.end).join(' ');
      let v = 0;
      if (R_HOW_VALUE.test(raw)) v += 3;
      if (raw.length > 600) v -= 3; else if (raw.length > 300) v -= 1.5;
      if (inGroup(it)) v += 1.5;
      if (/신청|접수|지원|제출/.test(it.label)) v += 0.5;
      if (/방법|절차/.test(it.label) && !/어디/.test(env.rawQ)) v += 1.5;
      if (saidAct.length && saidAct.some(w => String(it.label).includes(w))) v += 2.5;   // '제출 방법'을 물었으면 '신청방법'보다 '제출방법'
      v -= ord * 0.1;
      if (!best || v > best.v) best = { it, v };
    });
    if (best) return { label: best.it.label, text: blockText(parsed, best.it, 260, x => (R_HOW_LINE.test(x) || R_HOW_VALUE.test(x)) ? 2 : 0), it: best.it };
    // 평가·환불·확인처럼 신청이 아닌 일의 방법을 물었으면 신청 경로가 적힌 줄로 답하지 않는다
    { const acts = new Set(); ACT_SYN.forEach((cl, i) => { if (cl.some(w => env.rawQ.includes(w))) acts.add(i); }); if (acts.size && !acts.has(0)) return null; }
    // 이름표가 없으면 기간과 같은 묶음의 줄, 그다음 본문 전체에서 신청 경로가 적힌 줄을 찾는다
    const okLine = s => R_HOW_LINE.test(noUrl(s)) && s.length <= 200 && !R_NEG_LINE.test(s);
    const row = parsed.items.find(it => it.kind === 'row' && pl.length >= 2 && flat(it.label).includes(pl) && R_HOW_LINE.test(parsed.lines.slice(it.bodyStart, it.end).join(' ')));
    if (row) { const t = parsed.lines.slice(row.bodyStart, row.end).join(' '); return { label: '신청 방법', text: t.length > 240 ? t.slice(0, 239).replace(/\s+\S*$/, '') + '…' : t, it: row }; }
    let k = -1;
    const grp = parsed.items.find(it => inGroup(it) && !it.parent);
    if (grp) for (let i = grp.i; i < grp.end; i++) if (okLine(parsed.lines[i])) { k = i; break; }
    if (k < 0) k = parsed.lines.findIndex(okLine);
    if (k >= 0) return { label: '신청 방법', text: stripBullet(parsed.lines[k]), it: parsed.at.get(k) || null, line: k };
    // 시스템 이름만 적힌 줄(표의 한 칸): 바로 뒤에 주소가 있으면 함께
    k = parsed.lines.findIndex(s => /^[가-힣A-Za-z ]{2,14}시스템$/.test(s));
    if (k >= 0) { const nx = parsed.lines[k + 1] || ''; return { label: '이용 시스템', text: parsed.lines[k] + (/^\(?https?:\/\//.test(nx) ? ' ' + nx : ''), it: null, line: k }; }
    return null;
  }
  /* 방법을 물은 답의 묶음 차례. 질문이 짚은 것(장바구니, 예선)의 방법이 있으면 그것을, 없으면 신청 기간과 같은 묶음의 방법을 맨 앞에 둔다 */
  function howFirst(env, parsed, ask, fKeys, blocks, covered, ah, pp, card) {
    const flat = env.flat;
    const isHow = b => (b.labs || []).includes('f:how') && /방법|절차|처$/.test(flat(b.label0 || ''));
    const obj = ask.strong.find(t => ah.obj && (t === ah.obj || t === ah.glued)) || '';
    const chain = it => { let s = ''; for (let a = it; a; a = a.parent) s += ' ' + flat(a.label); return s; };
    const front = b => [b].concat(blocks.filter(x => x !== b));
    const rawLen = it => parsed.lines.slice(it.i, it.end).join(' ').length;
    if (obj) {
      const hit = blocks.find(b => isHow(b) && chain(b.it).includes(obj)) || blocks.find(b => flat(b.label0 || '').includes(obj));
      // 여러 단계의 방법을 한데 적은 큰 묶음은 물은 단계의 것만 보여 준다('참가신청 및 제출방법' 가운데 '본선 제출')
      blocks = blocks.map(b => {
        if (b === hit || !isHow(b) || rawLen(b.it) <= 400) return b;
        const sub = parsed.items.find(y => y !== b.it && y.i >= b.it.i && y.end <= b.it.end && y.end > y.bodyStart && flat(y.label).includes(obj) && /방법|제출|접수|신청/.test(parsed.lines.slice(y.i, y.end).join(' ')));
        const text = sub ? blockText(parsed, sub, 330, s => (/방법|https?:|메일|@/.test(s) ? 2 : 0)) : '';
        return text ? Object.assign({}, b, { it: sub, text, label0: sub.label }) : b;
      });
      if (hit) { ah.it = hit.it; return front(hit); }
    }
    const h = findHow(env, parsed, card.period && card.period.label);
    if (!h || !h.it || !h.text || !h.it.label || !R_HOW_LABEL.test(h.it.label)) return blocks;
    ah.it = h.it;
    const holds = b => b.it.i <= h.it.i && b.it.end >= h.it.end;
    const own = blocks.find(b => b.it === h.it) || blocks.find(holds);
    covered.add('f:how');
    // 이름표가 물은 종류와 맞지 않고 주제 낱말만 맞은 묶음은 뺀다. 그 낱말은 공지를 가리킨 말이라 본문 여러 줄에 나온다
    const lines = parsed.lines.map(flat);
    const topic = t => lines.filter(s => s.includes(t)).length >= 4;
    // 다른 단계(기한이 따로 적힌 묶음)의 방법은 빼고, 같은 신청의 접수처나 절차는 남긴다
    const otherStep = it => !!it.parent && !!h.it.parent && it.parent !== h.it.parent && parsed.items.some(y => y.parent === it.parent && y !== it && /기간|기한|마감/.test(y.label || '') && R_DATE_IN.test(y.value || ''));
    const keep = b => b.keys.concat(b.labs || []).some(k => k[0] === 'f' && k !== 'f:how') || (isHow(b) && !otherStep(b.it)) || b.keys.some(k => k[0] === 't' && (!topic(k.slice(2)) || (obj && k === 't:' + obj)));
    if (own && own.it !== h.it && rawLen(own.it) <= 330 && flat(own.text).includes(flat(h.text).slice(0, 24)) && !(pp && flat(own.it.label) === flat(pp.label))) { const rest = blocks.filter(b => b !== own && keep(b)); return [own].concat(rest); }
    const rest = blocks.filter(b => b !== own && !(b.it.i < h.it.end && h.it.i < b.it.end) && keep(b));
    const out = [own && own.it === h.it ? own : { it: h.it, text: h.text, v: 9, keys: ['f:how'], front: true, labs: ['f:how'], label0: h.it.label }];
    // 제출서류는 함께 보여 준다. 같은 묶음의 것, 없으면 본문에 하나뿐인 것
    const free = y => y !== h.it && !(y.i <= h.it.i && y.end >= h.it.end) && /^(?:[가-힣]{0,6}\s*)?(?:서류|제출물)(?:\s*(?:목록|안내))?$/.test(cleanHeading(y.label || '')) && !rest.some(b => b.it.i < y.end && y.i < b.it.end);
    const all = parsed.items.filter(free), docs = (h.it.parent && all.find(y => y.parent === h.it.parent)) || (all.length === 1 && !otherStep(all[0]) ? all[0] : null);
    if (docs) { const text = blockText(parsed, docs, 240, () => 0); if (text) { out.push({ it: docs, text, v: 5, keys: ['f:docs'], front: false, labs: ['f:docs'], label0: docs.label }); covered.add('f:docs'); } }
    return out.concat(rest);
  }
  /* 참가비처럼 신청할 때 드는 돈이 한 줄로 적혀 있으면 찾는다. 이름표는 공지에 적힌 말(수강료, 응시료 등) 그대로 */
  const R_FEE_LINE = /(참가비|수강료|응시료|교육비|이용료|등록비|예치금|관리비|사용료|보증금)[^\n]{0,24}?\d[\d,]*\s*(?:만\s*)?원|(참가비|수강료|응시료|교육비)\s*[:：]?\s*(?:무료|없음)/;
  function findFee(parsed) {
    const k = parsed.lines.findIndex(s => R_FEE_LINE.test(s) && s.length <= 170);
    if (k < 0) return null;
    const m = parsed.lines[k].match(R_FEE_LINE);
    return { label: m[1] || m[2], text: stripBullet(parsed.lines[k]), line: k };
  }

  /* 공지에 적힌 이름 붙은 일정 가운데 쓸 수 있는 것(이름표가 문장 조각이나 날짜 조각이 아닌 것) */
  const R_BAD_PER_LABEL = /[(（,]$|(?:위해|경우|으로|에서|하여|통해|따라|및|단)$|^.{19,}$|^[~\-–(（\d]|\d{1,2}\s*[.\/]\s*\d{1,2}|\d\s*:\s*\d|[~→]/;
  /* 이름표가 길어 그대로 못 쓰면 쉼표로 나눈 끝 토막을 쓴다('서류제출, 가구원 동의 기간'을 신청 기간이라고 적지 않게) */
  const plainLabel = (c, p) => (/[,，]/.test(String(p.label || '')) && perLabel(String(p.label).split(/[,，]/).pop())) || (!(p.held || (c && c.status && c.status.state === 'event')) ? '신청 기간' : p.startISO && p.endISO && p.startISO !== p.endISO ? '행사 기간' : '행사 날짜');
  function perLabel(raw) {
    let label = String(raw || '').replace(/[\s:：]+$/, '').replace(/^(?:비고|구분|일정|내용)\s+/, '').trim();
    label = collapseSpaced(label);
    if (label.length < 2 || !/[가-힣A-Za-z]/.test(label) || R_BAD_PER_LABEL.test(label)) return '';
    if ((label.match(/[(（]/g) || []).length !== (label.match(/[)）]/g) || []).length) return '';
    return label;
  }
  function cleanPers(d) {
    const out = [];
    for (const p of (d.per || [])) {
      if (!p || !(p.start || p.end) || p.conf === 'low' || p.form === 'month') continue;
      const label = perLabel(p.label);
      if (label) out.push({ p, label });
    }
    return out;
  }
  function perRel(env, p) {
    const s = p.start ? dnumOf(p.start) : null, e = p.end ? dnumOf(p.end) : s;
    if (s != null && env.T < s) return 'future';
    if (e != null && env.T > e) return 'past';
    if (e != null && env.T === e && p.end_time && env.hm && env.hm > p.end_time) return 'past';
    return 'now';
  }

  // ───────── 쓰기 ─────────
  const cleanTag = s => String(s || '').replace(/[\[\]]/g, '').replace(/\s+/g, ' ').trim();
  /* 긴 이름표는 꼬리표로 쓰지 않고 글 안에 둔다 */
  function partOf(label, text, fallback) {
    const L = cleanTag(label);
    const body = stripLabel(label, text) || text;
    if (!L) return { tag: fallback || '공지 내용', text };
    if (L.length > 18) return { tag: fallback || '공지 내용', text: L + ': ' + body };
    return { tag: L, text: body };
  }
  const stripLabel = (label, text) => { const L = String(label || ''); return (L && text.indexOf(L) === 0) ? text.slice(L.length).replace(/^\s*[:：]?\s*/, '') : text; };
  function statusLead(T, st, days, day, until) {
    if (st === 'rolling' && until) return day + ' 기준, ' + T + ' 공지는 지금 신청할 수 있어요. 마감일은 따로 없고 ‘' + until + '’이라고 적혀 있어요.';
    if (st === 'open') return day + ' 기준, ' + T + ' 공지는 ' + (days === 0 ? '오늘이 마감일이고 아직 신청할 수 있어요.' : '지금 신청할 수 있어요.');
    if (st === 'rolling') return day + ' 기준, ' + T + ' 공지는 상시 접수 중이에요.';
    if (st === 'noend') return day + ' 기준, ' + T + ' 공지는 신청이 시작됐어요. 마감일은 본문에서 찾지 못했어요.';
    if (st === 'upcoming') return day + ' 기준, ' + T + ' 공지는 아직 신청 기간 전이에요.';
    if (st === 'closed') return day + ' 기준, ' + T + ' 공지는 신청이 마감됐어요.';
    return '';
  }
  function periodPart(card, applyLike) {
    const p = card.period;
    if (!p || !p.text) return null;
    const lab = perLabel(p.label) || (/[,，]/.test(String(p.label || '')) && perLabel(String(p.label).split(/[,，]/).pop())) || (applyLike ? '신청 기간' : '일정');
    const sl = applyLike && card.status && card.status.label ? ' (' + card.status.label + ')' : '';
    return { tag: lab, text: p.text + sl, label: lab };
  }
  function sourcePart(d) {
    return { tag: '출처', text: '한국항공대 ' + d.board + (d.dept ? ', ' + d.dept : '') + ', ' + d.date + ' 게시' };
  }
  // '지금 신청할 수 있는 ‘…’ 공지는 찾지 못했어요'에 넣을 주제 이름. 낱말이 아니라 긴 문장이거나 물음말로 끝나면 넣지 않는다
  function topicName(raw) {
    const t = raw.replace(/^(?:게시판\s*)?기준(?:으로)?\s+/, '').trim();
    return t.length > 20 || /(?:언제|어디|얼마|며칠|어떻게|누가|뭐|무엇|몇\s*[가-힣]{1,2})(?:까지|부터|서|에|야|로)?$/.test(t) ? '' : t;
  }
  function joinParts(parts) {
    return parts.map(p => (p.tag ? '[' + p.tag + '] ' : '') + p.text).join(' ');
  }
  /* 기간 조각이 나온 본문 줄(같은 날짜를 두 번 보여 주지 않으려고 찾는다) */
  function periodLine(env, parsed, card) {
    const src = env.flat((card.period && card.period.src) || '').slice(0, 22);
    if (src.length < 8) return -1;
    return parsed.lines.findIndex(s => s.length <= 130 && env.flat(s).includes(src));
  }

  /* 질문이 짚은 단계 그 자체의 날짜가 적힌 줄을 찾는다.
   * '본선은 언제야'의 본선은 '본선 제출'(본선에 내는 것의 기한)이 아니라 '본선 및 시상'(본선이 열리는 날)이다.
   * 이름표를 '및 · / ,'로 나눈 조각 가운데 물은 낱말과 꼭 같은 조각이 있으면 그 줄이 단계 자체를 가리킨다.
   * 다른 말이 붙은 이름표('본선 제출')만 있으면 찾지 못한 것으로 보고 원래 고른 구간을 쓴다. */
  const R_STAGE_PARTICLE = /(?:은|는|이|가|을|를|의|에서|에|도|만|으로|로|까지|부터|이야|야|인가요|인지|요)$/;
  const R_STAGE_SKIP = /^(?:언제|날짜|일정|기간|기한|마감|시작|종료|며칠|알려|어떻게|뭐|무슨|몇|지금|현재|오늘|내일|올해|이번|신청|접수|모집|지원|참가|안내|공지|공고)/;
  /* 날짜를 묻는 말의 풀이말('언제 나와', '언제 떠'): 이름표에 적힐 말이 아니다 */
  const R_STAGE_VERB = /^(?:나(?:와|오나|오는지|오지|옴|올까|온대|왔어)|뜨(?:나|는지|지)|떠|열려|열리(?:나|는지|지)|해|하(?:나|는지|지)|돼|되(?:나|는지|지)|있어|있(?:나|는지|지)|시작(?:해|하나|하는지)|끝나|끝나는지|궁금해|궁금한데)(?:요|죠|유)?$/;
  const R_DATE_IN = /\d{1,2}\s*[.\/월]\s*\d{1,2}/;
  const R_WHEN_WORD = /^(?:기간|기한|일정|일시|일자|날짜|공지|공고|안내)$/;
  const R_STAGE_NAME = /^(?:예선|본선|결선|준결승|결승전?|시상식?|발대식|해단식|수료식|개막식|폐막식|개회식|폐회식)(?:일정|일시|일자|날짜|기간)?$/;
  /* 질문의 낱말(조사를 뗀 꼴과 떼지 않은 꼴)과, 이름표가 그 낱말들로만 되어 있는지 보는 함수 */
  function stageWords(env) {
    const flat = env.flat;
    const words = new Set(), said1 = [];
    for (const w0 of String(env.askQ || env.normQ || '').replace(/[^가-힣a-zA-Z0-9\s]/g, ' ').split(/\s+/)) {
      const forms = [w0, w0.replace(R_STAGE_PARTICLE, '')].filter(w => flat(w).length >= 2 && !R_STAGE_SKIP.test(w)).map(flat);
      if (!forms.length || R_STAGE_VERB.test(w0)) continue;
      // 결과 발표 날짜를 가리키는 합성명사도 일정표의 발표 단계에 대응시킨다.
      if (forms.some(f => /^(?:결과)?발표일(?:자)?$/.test(f))) forms.push('발표', '결과발표');
      forms.forEach(f => words.add(f)); said1.push(forms);
    }
    if (!words.size) return null;
    if (words.has('결과')) words.add('발표');                             // '예선 결과 언제 나와'는 결과 발표를 물은 말이다
    const same = (t, w) => t === w || (w.startsWith(t) && w.length - t.length <= 1);   // '시상식'은 '시상'과 같은 말로 본다
    const said = t => [...words].some(w => same(t, w));
    const byLen = [...words].sort((a, b) => b.length - a.length);
    const noNote = label => String(label).replace(/\s*\([^()]*\)\s*$/, '').trim() || String(label);   // '수강 취소기간 (개강 후)'처럼 끝에 붙은 괄호 속 말은 따지지 않는다. 가운데 낀 것('수강(장바구니) 신청')은 이름의 일부다
    const allSaid = label => {
      const ts = noNote(label).split(/\s+/).map(flat).filter(t => t && t !== '및');
      if (!ts.length || !ts.some(t => !R_WHEN_WORD.test(t))) return false;
      if (ts.every(t => said(t) || R_WHEN_WORD.test(t)) && ts.some(said)) return true;
      let left = ts.join('');                                          // 붙여 쓴 이름표('결과발표', '성적정정기간')도 질문 낱말('결과', '발표')로 남김없이 덮이면 말한 것이다
      for (const w of byLen) left = left.split(w).join('');
      return left === '' || (R_WHEN_WORD.test(left) && byLen.some(w => ts.join('').startsWith(w)));
    };
    // 이름표가 질문의 낱말을 빠짐없이 담고 다른 말은 없는가('성적 상담 기간 언제야' ↔ '성적상담기간')
    // 이름표에 없는 말은 제목에 있어야 한다('공모전 예선 결과 언제 나와' ↔ 「…」 공모전의 '예선 결과발표'). 이름표가 담은 말은 둘 이상이어야 한다
    const exact = (label, title) => {
      const inL = said1.map(fs => fs.some(f => flat(label).includes(f)));
      return inL.filter(Boolean).length >= 2 && allSaid(label) && said1.every((fs, i) => inL[i] || fs.some(f => /^(?:과목|교과목|명단|목록)$/.test(f)) || (!!title && fs.some(f => title.includes(f))));
    };
    // 대회나 프로그램 안에서만 쓰는 단계 이름('본선')이 이름표의 한 조각과 같고('본선 및 시상'), 조각에 없는 물은 말은 모두 제목에 있는가('공모전 본선')
    const has = (t, fs) => fs.some(f => t.includes(f) || same(t, f));
    const part = (label, title) => String(label).split(/\s+및\s+|\s*[·\/,]\s*/).some(ps => R_STAGE_NAME.test(flat(ps)) && allSaid(ps) && said1.every(fs => has(flat(ps), fs) || fs.some(f => title.includes(f))));
    // 이름표가 물은 말로 시작하고, 이름표에 없는 물은 말은 모두 제목에 있는가
    const word = (label, title) => {
      const lf = flat(noNote(label)).replace(/^제?\d차/, '');
      const core = said1.filter(fs => !fs.some(f => TITLE_STOP.has(f)));
      if (core.length < 2 || !/(?:기간|일정|일시|일자|기한|발표|공지|공고|일)$/.test(lf) || !core.some(fs => fs.some(f => lf.startsWith(f)))) return false;
      const inL = core.map(fs => fs.some(f => lf.includes(f)));
      return inL.some(x => !x) && core.every((fs, i) => inL[i] || fs.some(f => title.includes(f)));
    };
    return { said, allSaid, exact, part, word };
  }
  const R_ASK_APPLY_END = /마감|(?:언제까지|까지)\s*(?:신청|접수|지원|응모|제출|해야)|(?:신청|접수|지원|응모|모집)\S{0,2}\s*언제까지/;
  function stageSelfRow(env, d, parsed, curLabel) {
    const flat = env.flat;
    const W = stageWords(env);
    if (!W) return null;
    const { said, allSaid } = W;
    // 원래 고른 구간의 이름표 낱말을 질문이 모두 말했으면('본선 제출 언제까지야') 그 구간이 맞다
    if (curLabel && allSaid(curLabel)) return null;
    const whole = [], part = [];
    for (const it of parsed.items) {
      if (!it.label || !it.value || it.value.length > 60 || !R_DATE_IN.test(it.value)) continue;
      const lf = flat(it.label);
      if (said(lf) || allSaid(it.label)) { whole.push(it); continue; }
      const ps = String(it.label).split(/\s+및\s+|\s*[·\/,]\s*/).map(flat).filter(Boolean);
      if (ps.length >= 2 && ps.some(said)) part.push(it);
    }
    let hits = whole.length ? whole : part;
    if (!hits.length && env.wordPick === d.id) hits = parsed.items.filter(it => it.label && it.value && it.value.length <= 60 && R_DATE_IN.test(it.value) && W.word(it.label, env.info.tAll.get(d.id) || '')).slice(0, 1);
    if (!hits.length || new Set(hits.map(it => flat(it.label))).size !== 1) return null;
    const it = hits[0];
    if (curLabel && flat(curLabel) === flat(it.label)) return null;
    // 원래 고른 구간의 이름표가 질문에 글자 그대로 있고 새로 뽑으려는 줄의 이름표는 없으면, 제목 낱말이 닮았을 뿐이니 원래 구간을 둔다
    const qAll = flat(String(env.askQ || env.rawQ || '')), cf = curLabel ? flat(curLabel) : '';
    if (cf.length >= 4 && qAll.includes(cf) && !qAll.includes(flat(it.label))) return null;
    // 신청이 끝나는 때를 물었는데 뽑으려는 줄이 제목에 든 낱말로만 닮았으면('○○ 견학 신청 마감 언제야'의 견학일정) 신청 구간을 둔다
    if (cf && ACT_SYN[0].some(a => cf.includes(a)) && R_ASK_APPLY_END.test(String(env.askQ || env.rawQ || '')) && !/마감|종료/.test(it.label)) {
      const core = String(it.label).split(/\s+/).map(flat).filter(t => t && !R_WHEN_WORD.test(t)).join('').replace(/(?:일정|기간|일시|날짜|일자)$/, '');
      if (core.length >= 2 && flat(env.info.tAll.get(d.id) || d.title || '').includes(core)) return null;
    }
    const vf = flat(it.value);
    const per = (d.per || []).find(x => x && (x.start || x.end) && x.text && x.form !== 'month' && (flat(x.text) === vf || (vf.length >= 6 && flat(x.text).endsWith(vf)))) || null;
    return { it, label: collapseSpaced(String(it.label).trim()), per };
  }

  /* 물은 일을 하지 않는다고 적은 줄('실시간 온라인 발표 및 질의응답 미실시')을 찾는다. 그 일이 언제인지, 어떻게 하는지 물었으면 이 줄이 답이다.
   * 물은 말은 물음말이나 풀이말 바로 앞에 놓인 이름씨여야 한다('발표 영상은 몇 분'의 발표는 아니다). 예선, 본선 같은 단계 말은 그 항목에 함께 있어야 한다 */
  const R_NOT_HELD = /(?:미실시|미시행|미진행|미개최|생략)(?=\s*(?:[)）.,;\]]|$|입니다|함|됨|합니다|\())|(?:실시|시행|진행|개최|운영)\s*(?:하|되)?지\s*(?:않(?:음|습니다|는다|아요|고)|아니(?:함|합니다|한다))/;
  const R_HELD_ASK = /^(?:언제|어떻게|어떡|어디|며칠|몇|누가|진행|실시|하(?:나|는|지|니|면)|해|있(?:어|나|는|니)|없|돼|되|열리|열려|봐|보(?:나|는|면)|날짜|일정|일시|시간|방법|방식|절차|장소|여부|알려|궁금)/;
  const R_STEP_WORD = /^(?:예선|본선|결선|준결승|결승|[1-9]차|[1-9]단계|[1-9]라운드)$/;
  function notHeld(env, parsed) {
    const flat = env.flat;
    const toks = String(env.askQ || env.rawQ || '').replace(/[^가-힣A-Za-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean).map(w => w.replace(R_STAGE_PARTICLE, '') || w);
    const steps = toks.filter(w => R_STEP_WORD.test(w));
    let ev = '';
    toks.forEach((w, i) => { if (!ev && w.length >= 2 && !R_STEP_WORD.test(w) && !FACET_WORDS.has(w) && !R_HELD_ASK.test(w) && R_HELD_ASK.test(toks[i + 1] || '') && !/^(?:결과|합격자?|선정자?|당첨자?|수상자?|최종|명단)$/.test(toks[i - 1] || '') && !/결과|합격|선정|당첨/.test(w)) ev = w; });
    if (!ev) return null;
    const parts = ev.length >= 4 ? [ev, ev.slice(0, 2), ev.slice(-2)] : [ev];
    for (const it of parsed.items.concat(parsed.paras)) {
      const own = String(it.kind === 'para' ? it.value : it.label + ' ' + it.value);
      const m = R_NOT_HELD.exec(own);
      if (!m) continue;
      const clause = own.slice(0, m.index).split(/[(（.;\/]|(?:하고|이며|으며|하며),?\s/).pop();   // 하지 않는다는 말이 걸리는 토막
      if (!parts.some(p => flat(clause).includes(p))) continue;
      let up = flat(own); for (let a = it.parent; a; a = a.parent) up += flat(a.label);
      if (!steps.every(s => up.includes(s))) continue;
      return it;
    }
    return null;
  }

  /* 혼자 나가도 되는지, 팀이어야 하는지, 몇 명까지 되는지를 물은 말. 조사가 있든 없든, 무엇을 할 수 있느냐는 끝말이 어떻든 같다 */
  const R_TEAM_ACT = '(?:참가|참여|지원|신청|접수|응모|출전|출품|제출|도전|나가|나갈|나와|할\\s*수|해도|하나|해야|가능|되|돼|못\\s*하|안\\s*되)';
  const R_TEAM_Q = new RegExp('(?<![가-힣])(?:혼자(?:서(?:도|는|만)?|도|만)?(?![가-힣])|(?:개인|단독)(?:으로(?:도|만|는)?|도|이|은|자격(?:으로)?|\\s*(?:으로)?)?\\s*' + R_TEAM_ACT + '|(?:1|한|일)\\s*(?:인|명)(?:\\s*팀)?(?:이서|이|도|으로(?:도)?)?\\s*' + R_TEAM_ACT
    + '|(?:꼭|반드시|무조건)\\s*팀|팀\\s*(?:이|을|은|원)?\\s*(?:없이|없어도|없으면|아니어도|아니면|이어야|여야|꼭|필수|필요|있어야|만들어야|짜야|꾸려야|구성(?!원)|단위)|팀(?:으로|으로만|으로도|만|별로)\\s*(?:만\\s*)?' + R_TEAM_ACT
    + '|(?:둘|셋|넷|여럿|(?:두|세|네|여러)\\s*명)(?:이서|이|도|으로)?\\s*(?:같이|함께)?\\s*' + R_TEAM_ACT + '|(?:친구|동기|지인|다른\\s*사람)(?:들)?(?:이랑|랑|하고|와|과)?\\s*(?:같이|함께|팀)\\s*(?:으로\\s*)?' + R_TEAM_ACT + '|개인전|팀전|단체전)');
  // 여럿 가운데 그런 것을 골라 달라는 말('혼자 나갈 수 있는 공모전')
  const R_TEAM_LISTY = /(?:수\s*있는|가능한|되는|하는|나가는|참가하는)\s+(?:[가-힣A-Za-z0-9]+\s+){0,3}?(?:공모전|경진\s*대회|대회|챌린지|해커톤|콘테스트|대외\s*활동|프로그램|장학금|캠프|거|것|게|건)(?![가-힣]{2})/;
  const R_TEAM_LABEL = /^(?:참가|참여|응모|신청|지원|출품)\s*(?:형태|방식|단위|인원|구분)$|^팀\s*(?:구\s*성|인원|원\s*구성|규모)(?:\s*(?:인원|기준|방법|요건))?$|^구성\s*인원$/;
  const R_TEAM_FORM = /(?:개인|단독|1\s*인)\s*(?:참가|참여|신청|지원)?\s*(?:또는|혹은|및|이나|or|,|·|ㆍ|\/|&|과|와)\s*(?:\d[\d~∼\-–\s인명이내상하까지]{0,14})?(?:팀|단체|그룹)|(?:팀|단체|그룹)(?:\s*단위|별)?\s*(?:참가|참여|신청|지원)?\s*(?:또는|혹은|및|이나|,|·|ㆍ|\/)\s*(?:개인|단독)|팀\s*당\s*["“'‘(]?\s*(?:최소|최대|총|약)?\s*\d+\s*(?:[~∼\-–]\s*\d+\s*)?(?:명|인)|\d+\s*(?:[~∼\-–]\s*\d+\s*)?(?:명|인)\s*(?:이상|이하|이내|까지)?\s*(?:의|으로|이)?\s*(?:1\s*(?:개\s*)?팀|한\s*팀|팀\s*(?:구성|단위)|(?:팀\s*)?구성)|(?:개인|단독|공동|1\s*인)(?:으로|은|의\s*경우)?\s*(?:참가|참여|지원|신청|응모|출품|제작)\s*(?:시(?![가-힣])|할\s*(?:때|경우)|은|는|도)?\s*(?:[^\n]{0,14}?)(?:가능|불가)|(?:팀|단체)\s*(?:참가|참여|지원|신청|응모|출품)\s*(?:만\s*|도\s*)?(?:가능|불가)|\d+\s*(?:명|인)\s*(?:이상|이하|이내)?\s*팀(?:으로|\s*참여|\s*참가)|팀(?:을|으로)?\s*(?:이루지\s*않|이루어|구성하여|구성해)|[(（]\s*개인\s*[)）]/;
  function teamLine(env, parsed) {
    let best = null;
    for (const it of parsed.items.concat(parsed.paras)) {
      if (it.cap) continue;
      const own = String(it.kind === 'para' ? it.value : it.label + ' ' + it.value), lab = String(it.label || '').replace(/^[^가-힣A-Za-z0-9]+/, '').trim();
      if (/\d\s*만\s*원|\d{1,3}(?:,\d{3})+\s*원|상금|시상|장학금\s*:/.test(own)) continue;       // 팀 얼마, 개인 얼마로 나눈 상금 줄
      const byLabel = R_TEAM_LABEL.test(lab) && /개인|팀|명|인/.test(it.value || ''), byForm = R_TEAM_FORM.test(own) && own.length <= 160;
      if (!byLabel && !byForm) continue;
      const v = (byLabel ? 2 : 0) + (byForm ? 1.5 : 0) + (/개인|단독|1\s*인|1\s*[~∼-]/.test(own) ? 0.5 : 0) - (it.note ? 0.5 : 0);
      if (!best || v > best.v) best = { it, v };
    }
    return best && best.it;
  }

  /* 신청이나 제출을 어떻게 하는지 물었는가. obj는 '장바구니 신청 방법'의 장바구니처럼 그 일 바로 앞에 놓인 말이다 */
  function askedApplyHow(env) {
    const q = String(env.askQ || env.rawQ || '');
    const acts = new Set(); ACT_SYN.forEach((cl, i) => { if (cl.some(w => q.includes(w))) acts.add(i); });
    if (acts.size !== 1 || !acts.has(0)) return null;
    if (/어떻게\s*(?:돼|되|될|됐)/.test(q) && !/방법|절차|(?:신청|접수|제출|지원|참가|참여|응모|등록)(?:은|는|이|가)?\s*어떻게/.test(q)) return null;   // '자격이 어떻게 돼'는 방법을 물은 말이 아니다
    const m = /신청|접수|지원|응모|참가|참여|제출|등록|예약|응시|이용|입사|방법|절차|어떻게|어떡해|어디/.exec(q);
    if (!m) return null;
    const before = q.slice(0, m.index).replace(/[^가-힣A-Za-z0-9\s]/g, ' ');
    const glued = /[가-힣A-Za-z0-9]$/.test(before);
    const last = before.trim().split(/\s+/).pop() || '';
    const w = glued ? last : last.replace(R_PARTICLE, '') || last;
    return { obj: env.flat(w), glued: glued ? env.flat(last + m[0]) : '' };
  }

  /* 공지에 해가 잘못 적힌 날짜(새해 일정에 지난해 숫자를 그대로 둔 것)를 요일로 바로잡아 답했으면 그 사실을 알린다 */
  function slipNote(env, d, parts) {
    const text = parts.map(p => p.text).join(' ');
    for (const p of (d.per || [])) {
      if (!p || !p.slip || !(p.start || p.end)) continue;
      const days = [p.start, p.end].filter((x, i, a) => x && a.indexOf(x) === i);
      const shown = days.some(iso => {
        const m = +iso.slice(5, 7), dd = +iso.slice(8, 10);
        return new RegExp('(?:^|[^\\d])' + m + '월 ' + dd + '일\\(').test(text)
          || new RegExp('(?:^|[^\\d])(?:20)?' + String(p.slip).slice(2) + '\\s*[.년\\/\\-]\\s*0?' + m + '\\s*[.월\\/\\-]\\s*0?' + dd + '(?!\\d)').test(text);
      });
      if (shown) return '공지에는 연도가 ' + p.slip + '년으로 적힌 곳이 있는데, 요일을 보면 ' + days.map((x, i) => env.A.fmt(x, i ? days[0] : '')).join(' ~ ') + '이 맞아 보여요.';
    }
    return '';
  }

  /* '계절학기 취소 언제까지 돼'처럼 질문이 짚은 낱말이 신청 기간 이름표에는 없고, 날짜가 적힌 다른 항목의 이름표(수강 취소기간)에 있는가 */
  function datedElsewhere(env, ask, blocks, applyLabel) {
    const has = (s, t) => env.flat(s).includes(t);
    const named = ask.strong.filter(t => !has(applyLabel || '', t));
    if (!named.length || named.length < ask.strong.length) return false;
    return blocks.some(b => R_DATE_IN.test(b.text) && b.label0 && named.some(t => has(b.label0, t)));
  }

  /* '등록금 반환 기준(개시일 전일까지)', '등록금 반환 기준(30일까지)'처럼 이름이 같고 괄호 안이나 숫자만 다른 줄이 셋 이상 이어지면 한 표의 여러 행이다.
   * 질문이 그중 하나를 짚지 않았으면 한 묶음으로 보여 준다 */
  const R_ROW_PAREN = /\s*[(（]([^()（）]*)[)）]\s*/g;
  const ROW_UNIT = '(?:회차|차시|차|교시|학기|학점|일차|주차|단계|순위|개월|학년|월|일|부|인|명|번|팀|급|회|주|년|시)';
  const R_ROW_NUM = new RegExp('\\d+\\s*' + ROW_UNIT, 'g');
  const R_ROW_SPAN = new RegExp('(?:(?:(?:20\\d{2}\\s*[.년]\\s*)?\\d{1,2}\\s*[.월/]\\s*\\d{1,2}\\s*[.일]?(?:\\s*[(（][월화수목금토일][)）])?|\\d+\\s*' + ROW_UNIT + '?\\s*(?:부터|까지|이상|이하|미만|초과|이내)?)\\s*(?:[~\\-–∼]\\s*)?)+', 'g');   // '4학점부터 ~ 6학점까지', '8. 25.(월)'
  const rowName = l => String(l || '').replace(R_ROW_PAREN, ' ').replace(/\s+/g, ' ').trim();
  const rowMarks = l => {
    const s = String(l || ''), out = new Set((s.match(R_ROW_NUM) || []).map(x => x.replace(/\s+/g, '').replace('회차', '차')));
    for (const m of s.matchAll(R_ROW_PAREN)) for (const w of m[1].split(/[\s,·\/]+/)) if (/[가-힣A-Za-z]{2,}/.test(w)) out.add(w);
    return out;
  };
  function joinRows(env, parsed, blocks) {
    const flat = env.flat, q = flat(env.rawQ).replace(/회차/g, '차'), out = [], L = parsed.lines;
    const cut = i => { const m = /^\s*(?:[-·•○▶*]\s*)?([^:：|]{2,60}?)\s*[:：]\s+(\S.*)$/.exec(L[i] || ''); return m ? { i, label: m[1], value: m[2], key: flat(rowName(m[1]).replace(R_ROW_SPAN, '#')) } : null; };
    for (const b of blocks) {
      const it = b.it, me = it.kind === 'para' || it.rows ? null : cut(it.i);
      if (out.some(o => o.joined && it.i < o.it.end && o.it.i < it.end)) continue;
      const rows = me ? [me] : [];
      if (me && me.key.replace(/#/g, '').length >= 2) {
        for (let i = it.i - 1, x; (x = cut(i)) && x.key === me.key; i--) rows.unshift(x);
        for (let i = it.i + 1, x; (x = cut(i)) && x.key === me.key; i++) rows.push(x);
      }
      const marks = rows.map(x => rowMarks(x.label));
      const said = rows.filter((x, i) => [...marks[i]].some(m => q.includes(flat(m)) && !marks.every(s => s.has(m))));
      if (rows.length >= 3 && said.length === 1 && said[0].i !== it.i && blocks.some(o => o.it.i === said[0].i)) continue;   // 질문이 짚은 행이 따로 있다
      if (rows.length < 3 || said.length === 1 || it.end > rows[rows.length - 1].i + 1) { out.push(b); continue; }
      const vary = (x, re) => (x.label.match(re) || []).map(t => t.trim().replace(/^[(（](.*)[)）]$/, '$1').trim()).filter(Boolean).join(', ');
      const line = (head, x) => (head ? head + ': ' : '') + x.value;
      let tag = rowName(me.label), text = '';
      if (rows.every(x => flat(rowName(x.label)) === flat(tag))) text = rows.map(x => line(vary(x, R_ROW_PAREN), x)).join(' / ');
      else {
        tag = tag.replace(R_ROW_SPAN, ' ').replace(/\s+/g, ' ').trim();
        if (flat(tag).length >= 4 && !/[~.,:]/.test(tag)) text = rows.map(x => line(vary(x, R_ROW_SPAN), x)).join(' / ');
        else { tag = cleanHeading((it.parent && it.parent.label) || ''); text = rows.map(x => line(x.label, x)).join(' / '); }
      }
      if (text.length > 480) { out.push(b); continue; }
      out.push(Object.assign({}, b, { joined: true, text, it: { kind: 'item', label: tag, value: '', i: rows[0].i, end: rows[rows.length - 1].i + 1, bodyStart: rows[0].i, rows: rows.length, parent: it.parent } }));
    }
    return out;
  }

  const cleanHeading = s => String(s || '').replace(/\s*(?:관련\s*)?(?:안내|사항)$/, '').trim() || String(s || '');
  /* 받침이 있으면 앞의 토씨, 없으면 뒤의 토씨 */
  const josa = (w, a, b) => { const c = String(w || '').trim().charCodeAt(String(w || '').trim().length - 1) - 0xAC00; return c >= 0 && c <= 11171 ? (c % 28 ? a : b) : b; };
  /* 문의처를 물었을 때: 공지에 적힌 전화나 메일을 먼저 찾고, 없으면 없다고 말하고 공지를 올린 부서의 번호를 알려 준다 */
  const R_REACH_ASK = /문의|연락|전화|메일|e-?mail|번호|담당\s*(?:자|부서)|누구한테|누구에게|(?:물어|여쭤)\s*(?:보|볼|봐)/i;
  const R_TEL_VALUE = /0\d{1,2}\s*[-.)]\s*\d{3,4}\s*[-~.]\s*\d{4}|(?<![\d-])1[5-9]\d{2}\s*-\s*\d{4}|(?<![\d.-])(?!20[0-3]\d)\d{3,4}\s*-\s*(?!20[0-3]\d)\d{4}(?![\d-])|내선\s*[:：]?\s*\d{3,4}/;
  const R_MAIL_VALUE = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
  const R_CHAT_VALUE = /오픈\s*채팅|오픈\s*카톡|open\.kakao|카카오톡\s*(?:채널|문의)/;
  const R_REACH_LABEL = /^\[?(?:문의|연락)\s*(?:처|사항|방법|안내)?\]?\s*[:：]\s*(?=\S)(?!없음|없습|해당\s*없)/;
  const R_REACH_WAY = /인스타(?:그램)?|instagram|DM|디엠|카카오톡|카톡|플러스\s*친구|채널|페이스북|메신저|오픈\s*채팅/i;
  const R_TEL_OFF = /(?:유선|전화)[^.。\n]{0,16}(?:없으|없습|불가|받지\s*않|어렵|어려|지양|자제|삼가)/;
  const reachable = s => R_TEL_VALUE.test(s) || R_MAIL_VALUE.test(s) || R_CHAT_VALUE.test(s);
  const deptWords = (env, d) => {
    const c = env.deptTel ? env.deptTel(d) : null;
    if (!c || !c.tel) return '';
    return c.main ? ' 공지를 올린 ' + c.dept + josa(c.dept, '은', '는') + ' 학교 대표전화(' + c.tel + ')로 물어봐 주세요.' : ' 공지를 올린 ' + c.dept + (c.work ? '(' + c.work + ')' : '') + ' 번호는 ' + c.tel + (/[2459]$/.test(c.tel) ? '예요.' : '이에요.');
  };
  const R_TEL_NAMED = /([가-힣A-Za-z][가-힣A-Za-z0-9·]*(?:\s[가-힣A-Za-z0-9·]+)?)\s*[(（]\s*((?:0\d{1,2}\s*[-.)]\s*)?\d{3,4}\s*[-~.]\s*\d{4})\s*[)）]/;
  const telNamed = lines => { for (const l of lines) { const m = R_TEL_VALUE.test(l) && R_TEL_NAMED.exec(l); if (m && R_TEL_VALUE.test(m[2])) return m[1] + '(' + m[2].replace(/\s+/g, '') + ')'; } return ''; };
  function contactPart(env, d, parsed, said) {
    const q = String(env.rawQ || ''), tel = R_TEL_VALUE.test(said), mail = R_MAIL_VALUE.test(said);
    const wantMail = /메일|e-?mail/i.test(q), wantTel = !wantMail && /전화|번호|통화|유선/.test(q);
    const lines = parsed.lines.map(l => String(l || '').trim()).filter(Boolean);
    const bare = s => s.replace(/^[^가-힣A-Za-z0-9(「『\[]+/, '').replace(/^(?:[가-하]\s*\.|\d{1,2}\s*[.)](?!\d)|[①-⑳])\s*/, '');
    if (!tel && !mail && !R_CHAT_VALUE.test(said)) {
      const has = lines.filter(l => reachable(l) && l.length <= 220);
      const best0 = has.find(l => /문의|연락|상담/.test(l)), who = best0 ? '' : telNamed(has.concat(lines.filter(l => l.length > 220)));
      if (who) return { tag: '문의처', text: who };
      const best = best0 || has.find(l => /담당|제출|접수|신청/.test(l)) || has[0];
      // 바로 아래 괄호 줄이 연락할 길을 이어 적은 것이면 함께 보인다
      const tail = k => { const n = lines[k + 1] || ''; return n.length <= 200 && /^[(（].*[)）]$/.test(n) && (reachable(n) || R_REACH_WAY.test(n) || /연락|문의/.test(n)) ? ' ' + n : ''; };
      if (best) return { tag: '문의처', text: bare(best).replace(/^\[?문의\s*(?:처|사항)?\]?\s*[:：]?\s*/, '') + tail(lines.indexOf(best)) };
      // 전화나 메일이 아니어도 '문의:', '연락처:' 이름표 줄에 적힌 것은 문의처다(인스타그램 DM, 방문, 부서 이름). '아래 ○○'라고만 적었으면 그 아랫줄까지 보인다
      const k = lines.findIndex(l => l.length <= 220 && R_REACH_LABEL.test(bare(l)));
      if (k >= 0) {
        const v = bare(lines[k]).replace(R_REACH_LABEL, '').trim(), n = lines[k + 1] || '';
        const below = /아래|하단|다음|하기/.test(v) && n.length <= 220 && R_REACH_WAY.test(n) ? ' / ' + bare(n) : tail(k);
        return { tag: '문의처', text: v + below };
      }
      const partial = (d.bl || 0) > String(d.body || '').length + 80;
      return { tag: '문의처', text: (partial ? '여기에 실린 공지 본문 일부에서는 문의처를 찾지 못했어요.' : '이 공지에는 문의처가 따로 안 적혀 있어요.') + deptWords(env, d), none: true };
    }
    if (wantTel && !tel) {
      const k = lines.findIndex(l => R_TEL_OFF.test(l) && l.length <= 200);
      if (k >= 0) return said.includes(lines[k]) ? null : { tag: '참고', text: bare(lines[k]) + (R_LINE_GOES_ON.test(lines[k]) && lines[k + 1] && lines[k + 1].length <= 160 ? ' ' + lines[k + 1] : '') };
      const at = lines.filter(l => R_TEL_VALUE.test(l)), who = telNamed(at) || (at.find(l => l.length <= 160) || ''); if (who) return { tag: '문의처', text: bare(who) };   // 답에 안 들어갔을 뿐 본문에는 적혀 있다
      return { tag: '참고', text: '전화번호는 이 공지에 안 적혀 있어요.' + deptWords(env, d) };
    }
    if (wantMail && !mail) return { tag: '참고', text: '메일 주소는 이 공지에 안 적혀 있어요.' + (tel ? '' : deptWords(env, d)) };
    return null;
  }

  /* 물은 것이 공지에 없으면 없다고 말한다. 다른 줄만 보여 주고 끝내면 그 줄이 답인 줄 안다.
   * 답에 그 종류의 값이 하나도 없을 때만 말하고, 본문 어딘가에 그 값이 있는데 못 고른 것이면 그 줄을 보여 준다 */
  const R_GO_WHERE = /어디(?:서|에서|로|에|다가?|에다)?\s*(?:[가-힣]{1,8}\s+)?(?:신청|접수|제출|지원|내|보내|넣|확인|조회|발급|떼|뽑|받|다운|문의|연락|물어|여쭤|출력|볼|보[나는면고]|봐|있|등록|납부|입금|예약|써|쓰|쓸|올려|올리|찾)/;
  const R_PLACE_WORD = /(?:장소|위치|개최지|집결지|소재지)|\d\s*(?:호|층)(?![가-힣])|(?:강의실|회의실|세미나실|실습실|컨벤션|호텔|리조트|체육관|운동장|광장|공원|공항|시청|도청|구청|빌딩|타워|스퀘어|아트홀|비전홀|대강당|소강당|강당|라운지|캠퍼스|회관|본관|기계관|전자관|과학관|학술정보관|도서관|연구원|박물관|전시장|컨퍼런스|킨텍스|코엑스|벡스코|버스(?!\s*비))|(?:온라인|비대면)(?!\s*(?:으로\s*)?(?:신청|접수|제출|지원|등록|설문|투표|응모|시스템|홈페이지|서비스))|[Zz]oom|줌(?![가-힣])|웨비나|유튜브|에서\s*(?:개최|진행|실시|열리|만나|집합)/;
  const R_CLOCK_ANY = /\d{1,2}\s*:\s*\d{2}|(?:오전|오후|낮|저녁|밤)?\s*\d{1,2}\s*시(?!간)/;
  const R_CLOCK_START = /(?:\d{1,2}\s*:\s*\d{2}|\d{1,2}\s*시(?!간)(?:\s*\d{1,2}\s*분)?)(?!\s*(?:까지|마감|전까지|이전|한))/;
  /* 내는 돈을 물었는데 상금이나 장학금만 보여 준 것은 답이 아니다 */
  const R_PAY_ASK = /비용|참가비|수강료|응시료|등록비|회비|교육비|재료비|요금|가격|돈\s*(?:내|들|드)|유료|무료|공짜/;
  const R_PAY_WORD = /비용|참\s*가\s*비|수강료|응시료|등록비|등록금|회비|교육비|재료비|숙박비|교통비|요금|가격|대여료|사용료|이용료|입장료|관람료|관리\s*운영비|관비|보증금|수수료|자부담|부담금|입금|납부|무료|유료|원\s*\/\s*(?:인|명)|1인\s*[\d,]+/;
  const R_PAY_FREE = /(?:비용|참\s*가\s*비|수강료|응시료|등록비|교육비|숙박비|교통비|식비)[^\n]{0,14}(?:지원|면제|제공|없음|없습|무료|부담)/;
  const R_PAY_GIVEN = /(?:비용|요금|[가-힣]비|[가-힣]료)(?:도|은|는|을|를|이|가)?\s*(?:지원|지급|제공|보조|대\s*주|대\s*줘|내\s*주|내\s*줘|줘|주나|주는|주니|주시|받을|받나|나와|나오)/;   // '토큰 비용 지원해 줘', '교통비 줘'
  const R_MONEY_GIVEN = /얼마(?:나|를|씩|까지)?\s*(?:받|주(?![차중말간])|줘|나와|나오|지급|지원)|돈(?:을|도|은)?\s*(?:준|주는|주나|줘|받)/;
  const R_CLOCK_SPAN = /\d{1,2}\s*(?::\s*\d{2}|시)\s*[~∼～\-–]\s*(?:오전|오후)?\s*\d{1,2}\s*(?::\s*\d{2}|시)/;
  /* 무엇을 물었는지 확실할 때만 '없다'를 말한다. 맞는 답 위에 틀린 '못 찾았다'가 붙는 것이 빠뜨리는 것보다 나쁘다.
   * 장소: 장소, 위치, 건물, 몇 층을 물었거나 행사를 어디서 하는지 물었을 때. 신청·접수·확인을 어디서 하는지는 창구를, 주최·담당이 어디인지는 기관을 물은 것이다
   * 비용: 돈을 뜻하는 이름말이 있거나 얼마를 내는지 물었을 때. '얼마'만 있으면 학점, 성적, 기간, 인원을 물은 것일 수 있다 */
  const R_WHERE_PLACE = /장소|위치|몇\s*호|몇\s*층|(?:어느|무슨)\s*(?:건물|강의실|교실|방|홀|층|캠퍼스|관|곳|데)/;
  const R_WHERE_ANY = /어디서|어디에서|어디(?:야|예요|에요|인가|인지|죠|지)|어디(?=\s*(?:[?？!.]|$))/;
  const R_WHERE_DESK = /신청|접수|제출|지원|응모|등록|확인|조회|발급|문의|연락|납부|결제|입금|예약|다운|출력|참조/;
  const R_WHERE_ORG = /(?:주최|주관|담당|부서|기관|소속|학과|학부|업체|회사|기업|단체|팀|센터|처)(?:하는|한)?\s*(?:곳|데)?(?:이|가|은|는)?\s*어디/;
  const R_COST_NOUN = /비용|금액|요금|가격|대여료|사용료|이용료|입장료|관람료|수수료|참가비|수강료|응시료|등록비|회비|교육비|재료비|유료|무료|공짜|돈(?:을|은|도|이)?\s*(?:내|들|드|받)/;
  const R_COST_PAY = /얼마(?:나|를|씩|쯤|\s*정도)?\s*(?:내야|내면|내나|내요|내는)/;   // 내는 돈을 물은 것이 분명하다
  const R_COST_HOWMUCH = /얼마(?:야|예요|에요|인가|인지|죠|임|니|냐|일까|인데|입니까)|얼마\s*(?:[?？!.]|$)|얼마(?:나|를|씩|쯤|\s*정도)?\s*(?:들어|드는|들지|듭니|필요)/;
  const R_NOT_MONEY = /학점|평점|성적|점수|기간|기한|인원|정원|시간|며칠|동안|오래|걸리|걸려|지나|이상|이하|까지|부터|분량|횟수|몇/;
  const R_TITLE_TAIL = /^(?:안내|공고|알림|공지|안내문|실시)$/;
  const R_PRIZE_TOLD = /상금|시상(?!\s*식)|포상/;
  const ABSENT = [
    { key: 'where', name: '장소', q: { test: s => R_WHERE_PLACE.test(s) || (R_WHERE_ANY.test(s) && !R_WHERE_DESK.test(s) && !R_WHERE_ORG.test(s)) }, not: R_GO_WHERE, has: R_PLACE_WORD, told: /장소|위치|개최지|집결지|소재지/, off: /제출|접수|신청|문의|방법|서류/ },
    { key: 'cost', name: '비용', q: { test: s => R_COST_NOUN.test(s) || R_COST_PAY.test(s) || (R_COST_HOWMUCH.test(s) && !R_NOT_MONEY.test(s)) }, not: R_MONEY_GIVEN, has: FACET_VALUE.cost, told: /참가비|수강료|응시료|등록비|회비|교육비|재료비|대여료|사용료|이용료|입장료|관람료|수수료|비용|요금|가격|금액|자부담|무료|유료/ },
    { key: 'clock', name: '시각', q: /몇\s*시(?!간)|시각|시작\s*시간|끝나는\s*시간/, has: R_CLOCK_ANY, told: /\d{1,2}\s*[.\/월]\s*\d{1,2}|일시|시간/ },
    { key: 'count', name: '인원', q: /몇\s*(?:명|팀|인(?![가-힣]))|인원|정원/, has: FACET_VALUE.count, told: /인원|정원|모집|선발|팀당|규모/ },
  ];
  const R_ASK_STAGE = /본선|예선|결선|시상식|발표회|발표\s*평가|면접|설명회|오리엔테이션|(?<![A-Za-z])OT(?![A-Za-z])|집합|수령|배부|개회식|졸업식|입학식|박람회/;
  const R_ASK_NAME = { where: /(?:(?:본선|예선|결선|시상식|면접|시험|특강|행사|설명회|OT|집합|수령|배부|교육|발표)\s)?장소|위치/, cost: /참가비|수강료|응시료|등록비|등록금|회비|교육비|재료비|숙박비|교통비|대여료|사용료|이용료|입장료|관람료|수수료|비용|요금|가격|금액/, count: /모집\s*인원|선발\s*인원|팀\s*인원|인원|정원/ };
  function absentPart(env, an, d, parsed, parts, covered) {
    if (env.fullBody === false || env.pinAt || (d.bl || 0) > String(d.body || '').length + 80 || !(d.hb && (d.bl || 0) >= 60)) return null;
    if (an.prizeQ) return /상금/.test(env.rawQ || '') && !R_PRIZE_TOLD.test([d.title, d.body, typeof d.ocr === 'string' ? d.ocr : ''].join(' ')) ? { name: '상금' } : null;
    const q = String(env.rawQ || '');
    for (const f of ABSENT) {
      if (!f.q.test(q) || (f.not && f.not.test(q))) continue;
      // 시작하는 때를 물었으면 '~ 18일 23:59'처럼 끝나는 때만 적힌 줄은 답이 아니다
      const need = f.key === 'clock' && !/까지|마감|끝나/.test(q) ? { test: s => String(s).split(/\s\/\s|\n/).some(x => R_CLOCK_SPAN.test(x) || R_CLOCK_START.test(x.split(/[~∼～]/)[0])) } : f.has;
      const said = parts.filter(p => !/^(?:출처|참고|확인 필요|날짜 확인|첨부파일)$/.test(p.tag || '') && p !== parts[0]);
      // '어디서 해'는 찾아갈 곳이면 무엇이든 답이 된다. '장소, 건물, 몇 층'을 꼭 집어 물었으면 접수처나 스쳐 지나가는 건물 이름은 답이 아니다
      const strict = f.key === 'where' && /장소|위치|건물|강의실|몇\s*[층호]/.test(q), pay = f.key === 'cost' && R_PAY_ASK.test(q) && !/상금|시급|급여|장학|지원금/.test(q) && !R_PAY_GIVEN.test(q);
      if (said.some(p => {
        const tag = p.tag || '', all = tag + ' ' + p.text;
        if (pay) return R_PAY_FREE.test(all) || all.split(/\s\/\s/).some(x => need.test(x) && R_PAY_WORD.test(tag + ' ' + x) && !/상금|시상|장학금|장려금/.test(x));
        if (!strict) return need.test(all);
        return !f.off.test(tag) && need.test(all) && (tag !== '그 밖의 내용' && tag !== '공지 내용' || f.told.test(p.text));
      })) continue;
      if (need.test(d.title || '')) continue;
      const m = R_ASK_NAME[f.key] && q.match(R_ASK_NAME[f.key]), name = m ? m[0].replace(/\s+/g, ' ').trim() : f.name;
      // 본문에 그 종류의 값이 이름표와 함께 적힌 줄이 있으면 없다고 하지 않고 그 줄을 보여 준다
      const stage = (q.match(R_ASK_STAGE) || [''])[0].replace(/\s+/g, '');
      const line = parsed.lines.map(l => String(l || '').trim()).filter(l => l.length <= 170 && (pay ? (need.test(l) && R_PAY_WORD.test(l) && !/상금|시상|장려금/.test(l)) || R_PAY_FREE.test(l) : need.test(l) && f.told.test(l)) && (!stage || l.replace(/\s+/g, '').includes(stage)) && !(f.off && f.off.test(l.split(/[:：]/)[0])))[0];
      if (line) return { line: line.replace(/^[^가-힣A-Za-z0-9(「『\[]+/, '').replace(/^(?:[가-하]\s*\.|\d{1,2}\s*[.)](?!\d)|[①-⑳])\s*/, '') };
      return { name };
    }
    return null;
  }

  function composeSingle(env, an, d, card, dbg) {
    const parsed = parseBody(d, env.info);
    const flat = env.flat;
    const ask = askWords(env, an, d);
    const day = env.A.fmt(env.today, env.today);
    const T = '‘' + d.title + '’';
    let st = (card.status && card.status.state) || '';
    const ocrPeriod = /이미지에서 읽음/.test((card.status && card.status.label) || '');
    const applyLike = ['open', 'upcoming', 'closed', 'noend', 'rolling'].includes(st);
    const fKeys = an.facets.map(f => f.key);
    const factKeys = fKeys.filter(k => !['when', 'how', 'limit', 'result'].includes(k));   // 날짜를 묻는 종류(when, result)는 답의 꼴을 바꾸지 않는다
    let sq = null;
    try { sq = env.A.statusAt(d, env.today, env.hm, { q: env.normQ }); } catch (_) { sq = null; }
    const stage = !!(sq && sq.pref && sq.period);                      // 질문이 이 공지의 한 단계(예선 제출, 발표평가 등)를 짚었다
    const pk = pickBlocks(env, an, d, parsed, ask, 640, dbg);
    let blocks = pk.picked;
    let covered = pk.covered;
    const pp = periodPart(card, applyLike);
    // 같은 이름표의 신청 기간이 여럿이거나(1순위 12/9, 2·3순위 12/10~11) 그 줄에 읽은 것보다 날짜가 더 많으면 공지에 적힌 대로도 보여 준다
    let multiRel = null;
    if (pp && applyLike && !ocrPeriod) {
      const same = [];
      for (const x of cleanPers(d)) { if (x.p.role !== 'apply' || flat(x.label) !== flat(pp.label)) continue; if (!same.some(y => y.p.start === x.p.start && y.p.end === x.p.end)) same.push(x); }
      const k0 = periodLine(env, parsed, card);
      const it0 = k0 >= 0 ? parsed.at.get(k0) : null;
      const rawVal = (it0 && it0.value && it0.value.length <= 130) ? it0.value : '';
      const again = !!rawVal && blocks.some(b => flat(b.text).includes(flat(rawVal)));                // 바로 뒤에 그 줄이 그대로 나온다
      const nRaw = (rawVal.replace(/20\d{2}\s*[.년\/-]\s*/g, '').match(/\d{1,2}\s*[.\/월]\s*\d{1,2}/g) || []).length;
      if (same.length >= 2 && same.length <= 4) {
        same.sort((a, b) => String(a.p.start || a.p.end).localeCompare(String(b.p.start || b.p.end)));
        multiRel = same.map(x => perRel(env, x.p));
        const tagOf = (x, r) => r === 'past' ? '지남' : r === 'future' ? '예정' : ((x.p.end || x.p.start) === env.today ? '오늘 마감' : '진행 중');
        pp.text = same.map((x, i) => env.A.periodText(x.p, env.today) + ' (' + tagOf(x, multiRel[i]) + ')').join(' / ');
        if (rawVal && !again) pp.text += '. 공지에 적힌 대로: ' + rawVal;
        if (['open', 'upcoming', 'closed'].includes(st)) st = multiRel.includes('now') ? 'open' : multiRel.includes('future') ? 'upcoming' : 'closed';
      } else if (rawVal && !again && nRaw > (String(card.period.text || '').match(/\d{1,2}월\s*\d{1,2}일/g) || []).length) {
        // 날짜가 더 많은 까닭이 뒤에 붙은 단서('※ 단, …') 하나뿐이면 그 단서만 덧붙인다
        const cut = rawVal.search(/\s(?:※\s*)?[(（]?\s*단\s*[,，]/), headN = cut > 0 ? (rawVal.slice(0, cut).replace(/20\d{2}\s*[.년\/-]\s*/g, '').match(/\d{1,2}\s*[.\/월]\s*\d{1,2}/g) || []).length : 99;
        pp.text += cut > 0 && headN <= (String(card.period.text || '').match(/\d{1,2}월\s*\d{1,2}일/g) || []).length ? ' ' + rawVal.slice(cut).trim() : '. 공지에 적힌 대로: ' + rawVal;
      }
    }
    // 기간 조각과 같은 이름표의 짧은 항목은 겹치므로 뺀다
    let periodInBlock = false;
    if (pp) blocks = blocks.filter(b => {
      if (!(b.it.label && flat(b.it.label) === flat(pp.label) && (b.it.end - b.it.i) <= 2)) return true;
      if (b.keys.some(k => k !== 'f:when')) { periodInBlock = true; return true; }     // 날짜 말고 다른 것(최대 학점 등)도 답하는 줄이면 남긴다
      return false;
    });
    // 문의처를 물었는데 고른 항목에 전화나 메일, 물어볼 곳이 없으면 그 항목은 답이 아니다
    const reachQ = fKeys.includes('contact') && !env.pinAt && R_REACH_ASK.test(String(env.rawQ || ''));
    const onlyReach = reachQ && fKeys.every(k => k === 'contact' || (k === 'how' && /메일/.test(env.rawQ)) || (k === 'who' && /누구/.test(env.rawQ)) || (k === 'where' && /어디/.test(env.rawQ)));
    if (reachQ) {
      const bad = b => b.keys.length && b.keys.every(k => k === 'f:contact' || (onlyReach && k[0] === 'f')) && !reachable((b.label0 || '') + ' ' + b.text) && !/(?:으로|로|에|에게|께)\s*[가-힣]{0,6}\s*(?:문의|연락)/.test(b.text);
      if (blocks.some(bad)) { blocks = blocks.filter(b => !bad(b)); covered = new Set(); for (const b of blocks) for (const k of b.keys) covered.add(k); }
    }
    // 답의 꼴: status(지금 되는지), stage(짚은 단계의 날짜), fact(특정 항목), apply(신청형 공지의 기간과 방법), info(그 밖)
    let mode;
    if (blocks.length && env.pinAt) mode = 'fact';                    // 본문에서 찾아 둔 항목이 답이다
    else if (an.statusQ) mode = 'status';
    else if (stage && pp && fKeys.includes('when') && !factKeys.length) mode = 'stage';
    else if (factKeys.length && blocks.length) mode = 'fact';
    else if (an.consequenceQ && blocks.length) mode = 'fact';         // 그렇게 하면 어떻게 되는지를 물었으면 그 내용이 적힌 줄이 답이다(신청 기간을 앞세우지 않는다)
    else if (applyLike && an.payHow && blocks.some(b => /납부/.test(flat(b.label0)))) mode = 'fact';
    else if (applyLike) mode = (fKeys.includes('when') && pp && datedElsewhere(env, ask, blocks, pp.label)) ? 'fact' : 'apply';
    else mode = blocks.length ? 'fact' : 'info';
    if (mode === 'status' && applyLike && pp) {
      // 상태를 답할 수 있으면 꼭 맞는 항목만 덧붙인다. 질문이 직접 물은 것(방법, 서류 등)이나 짚은 낱말에 답하는 항목은 남긴다
      const asked = new Set(fKeys.filter(k => k !== 'when').map(k => 'f:' + k));
      const n0 = blocks.length;
      blocks = blocks.filter(b => b.v >= 3 || b.keys.some(k => asked.has(k) || k[0] === 't'));
      if (blocks.length < n0) { covered = new Set(); for (const b of blocks) for (const k of b.keys) covered.add(k); }
    }
    // 물은 일을 하지 않는다고 적은 줄이 있으면 그것이 답이다
    const off = env.pinAt || an.prizeQ ? null : notHeld(env, parsed);
    if (off) {
      const box = off.kind === 'para' && off.parent && off.parent.end - off.parent.i <= 4 ? off.parent : off;
      blocks = blocks.filter(b => b.it.end <= box.i || b.it.i >= box.end);
      blocks.unshift({ it: box, text: blockText(parsed, box, 330, s => (R_NOT_HELD.test(s) ? 3 : 0)), v: 9, keys: [], front: true, labs: [], label0: box.label || '' });
      if (mode !== 'status') mode = 'fact';
    }
    // 혼자 나가도 되는지, 팀이어야 하는지를 물었으면 참가 형태가 적힌 줄이 답이다
    const tm = !off && !env.pinAt && an.teamQ ? teamLine(env, parsed) : null;
    if (tm) {
      const box = tm.parent && tm.parent.label && !tm.parent.hd && tm.parent.end - tm.parent.i <= 7 && parsed.lines.slice(tm.parent.i, tm.parent.end).join(' ').length <= 260 ? tm.parent : tm;
      blocks = blocks.filter(b => (b.it.end <= box.i || b.it.i >= box.end) && !(b.keys || []).every(k => k === 'f:who' || k === 'f:limit' || k === 'f:count'));
      blocks.unshift({ it: box, text: blockText(parsed, box, 330, s => (R_TEAM_FORM.test(s) ? 3 : 0)), v: 9, keys: ['f:who', 'f:count'], front: true, labs: ['f:who'], label0: box.label || '' });
      covered.add('f:who'); covered.add('f:count'); covered.add('f:limit');
    }
    // 신청이나 제출 방법을 물었으면 그 방법이 적힌 항목이 다른 항목보다 앞에 온다
    const ah = !off && !env.pinAt && !an.consequenceQ && mode !== 'stage' && fKeys.includes('how') ? askedApplyHow(env) : null;
    if (ah) blocks = howFirst(env, parsed, ask, fKeys, blocks, covered, ah, pp, card);
    // 그 방법이 지금 보는 신청 기간과 다른 단계의 것이고 그 단계의 기한이 따로 적혀 있으면('예선 제출 방법') 신청이 마감됐다는 말을 앞세우지 않는다
    if (ah && ah.it && ah.it.parent && mode === 'apply' && pp) {
      const own = R_DATE_IN.test(ah.it.value || ''), up = own ? ah.it : ah.it.parent;     // '본선 제출 : 2027. 1. 31.까지'처럼 그 항목이 제 날짜를 갖고 있거나, 같은 묶음에 기한이 있거나
      const lim = own ? ah.it : parsed.items.find(y => y.parent === up && y !== ah.it && /기간|기한|마감|일시/.test(y.label || '') && R_DATE_IN.test(y.value || ''));
      const k0 = periodLine(env, parsed, card), inUp = k0 >= up.i && k0 < up.end;
      const md = s => (String(s || '').replace(/20\d{2}\s*[.년\/-]\s*/g, '').match(/\d{1,2}\s*[.\/월]\s*\d{1,2}/g) || []).map(x => x.match(/\d+/g).map(Number).join('-'));
      if (lim && !inUp && flat(up.label) !== flat(pp.label) && !md(lim.value).some(x => md(card.period.text).includes(x))) mode = 'fact';
    }
    const parts = [];
    const generic = T + ' 공지에서 확인한 내용이에요.';
    let lead = '';
    // 물은 단계 자체의 날짜가 일정표에 따로 있으면 그것을 먼저 말한다(같은 낱말이 든 다른 구간은 바로 뒤에 붙인다)
    const self = (fKeys.includes('when') && !factKeys.length && !an.statusQ && (mode === 'stage' || mode === 'apply' || mode === 'fact')) ? stageSelfRow(env, d, parsed, pp ? pp.label : '') : null;
    if (self) {
      const rel = self.per ? perRel(env, self.per) : '';
      const one = self.per && (!self.per.end || !self.per.start || self.per.start === self.per.end);
      const applyP = !!self.per && self.per.role === 'apply';
      const tail = rel === 'past' ? '이미 지났어요.'
        : rel === 'future' ? (applyP ? '아직 시작 전이에요.' : '아직 그 날짜 전이에요.')
        : rel === 'now' ? ((applyP || !self.per.start) ? (self.per.end === env.today ? '오늘이 마감일이에요.' : '아직 마감 전이에요.') : (one ? '오늘이에요.' : '지금 그 기간이에요.')) : '';
      lead = day + ' 기준, ' + T + ' 공지에 적힌 ' + self.label + ': ' + (self.per ? env.A.periodText(self.per, env.today) : self.it.value) + '. ' + tail;
    } else if (mode === 'stage') {
      const s2 = sq.state, rel = sq.rel || '';
      const tail = s2 === 'open' ? (sq.days === 0 ? '오늘이 마감일이에요.' : '아직 마감 전이에요.') : s2 === 'upcoming' ? '아직 시작 전이에요.' : s2 === 'closed' ? '이미 지났어요.' : s2 === 'event' ? (rel === 'past' ? '이미 지났어요.' : rel === 'today' ? '오늘이에요.' : '아직 그 날짜 전이에요.') : '';
      lead = day + ' 기준, ' + T + ' 공지에 적힌 ' + pp.label + ': ' + card.period.text + '. ' + tail;
    } else if ((mode === 'status' || mode === 'apply') && applyLike && !ocrPeriod) {
      // 이미지에서 읽은 날짜로는 상태를 단정하지 않는다
      if (multiRel && multiRel.includes('now') && multiRel.includes('future')) lead = day + ' 기준, ' + T + ' 공지는 지금 신청할 수 있어요. 신청 기간이 여럿으로 나뉘어 있으니 아래 날짜를 확인해 주세요.';
      else lead = statusLead(T, st, (multiRel || !card.status) ? null : card.status.days, day, (String((card.status && card.status.label) || '').match(/^접수 중 · ([^·]+?)\s*(?:·|$)/) || [])[1]);
    }
    const zero = env.listZero ? day + ' 기준, ' + (env.butSeen || '') + (an.board ? an.board + '에서 ' : '') + '지금 신청할 수 있는 ' + (scopeWord(env, an) ? scopeWord(env, an) + ' ' : '') + (env.listZero.topic ? '‘' + env.listZero.topic + '’ ' : '') + '공지는 찾지 못했어요. ' : '';
    if (mode === 'status' && !lead) {
      // 신청을 받는 글이 아니거나(결과, 행사 안내 등) 신청 기간을 읽지 못한 글
      lead = zero ? zero + '가장 가까운 공지는 ' + T + '예요.' : day + ' 기준, ' + T + ' 공지에서는 신청 기간을 찾지 못했어요.';
    } else if (zero && mode === 'status' && st === 'closed') lead = zero + '가장 가까운 ' + T + ' 공지는 신청이 마감됐어요.';
    parts.push({ tag: '', text: (lead || generic).trim() });
    if (self && stage && pp && !periodInBlock && !foreignMark(env, d, ask, pp.label)) parts.push({ tag: pp.tag, text: pp.text });
    // 이름표가 같은 항목이 둘이면(수강료 … 수강료) 어느 묶음의 것인지 윗제목을 붙여 가른다
    const upLabels = it => { const up = []; for (let a = it.parent; a; a = a.parent) if (a.label) up.unshift(a.label); return up; };
    const upOf = b => {
      const own = b.it.label || '';
      if (!own) return '';
      const twins = blocks.filter(x => x !== b && x.it.label && flat(x.it.label) === flat(own));
      if (!twins.length) return '';
      const theirs = new Set(); for (const x of twins) for (const l of upLabels(x.it)) theirs.add(flat(l));
      const diff = upLabels(b.it).find(l => !theirs.has(flat(l)) && !flat(l).includes(flat(own)));
      return diff ? cleanTag(cleanHeading(diff)) : '';
    };
    if (mode !== 'stage' && !self) blocks = joinRows(env, parsed, blocks);
    const blockParts = blocks.map(b => {
      const own = b.tag0 || b.it.label || (b.it.parent && b.it.parent.label) || '';
      const part = partOf(own, b.text, '공지 내용');
      const up = upOf(b);
      if (up && part.tag === cleanTag(own)) { if (up.length + part.tag.length <= 30) part.tag = up + ' ' + part.tag; else part.text = '(' + up + ') ' + part.text; }
      else if (!up && b.it.label && b.it.parent && part.tag === cleanTag(own)) {
        // 윗제목이 이름표로 끝나는 한 낱말이면(우수활동장학금 아래 표의 '장학금' 행) 윗제목이 더 또렷한 이름이다
        const P = b.it.parent, pn = cleanTag(cleanHeading(P.label || (P.value && P.value.length <= 20 ? P.value : ''))).trim();
        if (pn && pn.length <= 20 && !/\s/.test(pn) && flat(pn) !== flat(own) && flat(pn).endsWith(flat(own))) part.tag = pn;
      }
      return part;
    }).filter((part, i, all) => {
      // 값 없이 이름표만 적힌 줄('신청서 및 서류 제출처')은 뺀다. 그 값은 이어지는 항목에 따로 나온다
      if (all.length < 2 || part.tag !== '공지 내용') return true;
      const t = String(part.text || '').trim();
      return !(t.length <= 24 && !/[\d@:：]|https?/.test(t) && /(?:제출처|접수처|신청처|문의처|제출\s*방법|접수\s*방법|신청\s*방법|지원\s*방법)$/.test(t));
    });
    const shown = t => { const n = flat(t).slice(0, 36); return n.length >= 8 && parts.concat(blockParts).some(b => flat(b.text).includes(n)); };
    const sameTag = t => blockParts.some(b => flat(b.tag) === flat(t));
    const taken = blocks.map(b => [b.it.i, b.it.end]).concat(blocks.filter(b => b.foot).map(b => [b.foot.i, b.foot.end]));
    // 기간
    const showPeriod = !!pp && !env.pinAt && mode !== 'stage' && !self && !sameTag(pp.tag) && (mode !== 'fact' || (fKeys.includes('when') && !periodInBlock)) && !(applyLike && st === 'rolling' && !card.period.text);
    if (showPeriod) { const k = periodLine(env, parsed, card); if (k >= 0 && !taken.some(r => k >= r[0] && k < r[1])) taken.push([k, k + 1]); covered.add('f:when'); }
    if (mode === 'stage') { const k = periodLine(env, parsed, card); if (k >= 0) taken.push([k, k + 1]); covered.add('f:when'); }
    if (mode === 'fact') { for (const b of blockParts) parts.push(b); if (showPeriod) parts.push({ tag: pp.tag, text: pp.text }); }
    else { if (showPeriod) parts.push({ tag: pp.tag, text: pp.text }); for (const b of blockParts) parts.push(b); }
    // 신청형이 아닌 공지에 적힌 이름 붙은 날짜(기존 발표일과 변경 발표일, 평가 기간 등)
    let named = 0;
    if (!applyLike && mode !== 'stage' && !env.pinAt) {
      let pers = cleanPers(d).filter(x => x.p.conf === 'high' && !(pp && showPeriod && flat(x.label) === flat(pp.label)));
      { const home = pers.filter(x => !foreignMark(env, d, ask, x.label)); if (home.length) pers = home; }
      for (const x of pers) {
        if (named >= 4) break;
        if (sameTag(x.label) || parts.some(p => flat(p.tag) === flat(x.label))) continue;
        const text = env.A.periodText(x.p, env.today);
        if (!text || shown(x.label + text)) continue;
        // 이미 고른 항목이 그 날짜를 보여 주고 있으면 다시 적지 않는다
        const src = flat((x.p.text || '')).slice(0, 20);
        const k = src.length >= 8 ? parsed.lines.findIndex(s => flat(s).includes(src)) : -1;
        if (k >= 0 && taken.some(r => k >= r[0] && k < r[1])) continue;
        parts.push({ tag: x.label, text });
        if (k >= 0 && parsed.lines[k].length <= 130) taken.push([k, k + 1]);
        named++;
      }
      if (named) covered.add('f:when');
    }
    // 다른 신청 일정(예: 입사신청과 등록): 지나지 않은 것만 날짜순으로
    if ((mode === 'status' || mode === 'apply') && applyLike && !d.ocr && sq && Array.isArray(sq.others)) {
      const others = sq.others.filter(p => p && p.role === 'apply' && perLabel(p.label) && perRel(env, p) !== 'past' && !(pp && flat(perLabel(p.label)) === flat(pp.label)))
        .sort((a, b) => String(a.start || a.end).localeCompare(String(b.start || b.end))).slice(0, 3)
        .map(p => perLabel(p.label) + ' ' + env.A.periodText(p, env.today));
      if (others.length) parts.push({ tag: '다른 신청 일정', text: others.join(' / ') });
    }
    // 신청은 끝났어도 이미 신청한 사람에게는 남은 일정이 있다(예선 제출, 결과 발표, 본선). 날짜순으로 넷까지
    if (mode === 'status' && applyLike && st === 'closed' && !parts.some(p => p.tag === '다른 신청 일정')) {
      const at = x => String(x.p.end || x.p.start), had = new Set([pp ? flat(pp.label) : '']);
      const left = cleanPers(d).filter(x => x.p.lc && x.p.conf === 'high' && perRel(env, x.p) !== 'past')
        .sort((a, b) => at(a).localeCompare(at(b)))
        .filter(x => { const k = flat(x.label), t = [x.p.start, x.p.end].join(); if (had.has(k) || had.has(t)) return false; had.add(k); had.add(t); return true; });   // 같은 날짜를 두 이름으로 적은 것은 한 번만
      if (left.length) parts.push({ tag: '남은 일정', text: left.slice(0, 4).map(x => x.label.replace(/^[^가-힣A-Za-z0-9(「『]+/, '') + ' ' + env.A.periodText(x.p, env.today)).join(' / ') });
    }
    // 신청 방법: 기간, 방법, 상태를 묻는 질문이면 붙인다(이미 고른 항목이 방법을 말했으면 생략)
    let how = null;
    const wantHow = fKeys.includes('how') || ((mode === 'status' || mode === 'apply') && (st !== 'closed' || !!env.listZero));
    if (wantHow && !covered.has('f:how')) {
      how = findHow(env, parsed, card.period && card.period.label);
      if (how && how.text && !shown(how.text) && !sameTag(how.label)) {
        if (st === 'closed' && !fKeys.includes('how') && how.text.length > 150) how.text = how.text.slice(0, 149).replace(/\s+\S*$/, '') + '…';   // 마감된 공지의 방법은 한 줄만
        parts.push(partOf(how.label, how.text, '신청 방법'));
        if (how.it) taken.push([how.it.i, how.it.end]); else if (how.line != null) taken.push([how.line, how.line + 1]);
        covered.add('f:how');
      } else how = null;
    }
    // 드는 돈: 금액을 물었거나 지금 신청하는 공지일 때
    let fee = null;
    if (!covered.has('f:cost') && !an.prizeQ && (fKeys.includes('cost') || ((mode === 'status' || mode === 'apply') && st !== 'closed'))) {
      fee = findFee(parsed);
      if (fee && !shown(fee.text) && !taken.some(r => fee.line >= r[0] && fee.line < r[1])) { parts.push(partOf(fee.label, fee.text, '비용')); taken.push([fee.line, fee.line + 1]); covered.add('f:cost'); } else fee = null;
    }
    // 서류나 양식을 물었는데 본문에 없으면 첨부파일 이름을 알려 준다
    const atts = (Array.isArray(card.attachments) ? card.attachments : []).map(a => String((a && a.name) || '').trim()).filter(Boolean);
    let attShown = false;
    if (atts.length && ((fKeys.includes('docs') && (!covered.has('f:docs') || /첨부/.test(env.rawQ))) || !(d.hb && (d.bl || 0) >= 100))) { parts.push({ tag: '첨부파일', text: atts.slice(0, 4).join(', ') }); attShown = true; }
    const said0 = () => parts.map(p => (p.tag || '') + ' ' + p.text).join('\n');
    const reach = reachQ ? contactPart(env, d, parsed, said0()) : null;
    if (reach) { parts.splice(1, 0, { tag: reach.tag, text: reach.text }); covered.add('f:contact'); }
    // 공지의 나머지: 짧은 공지는 남김없이, 긴 공지는 아직 답하지 못한 것과 맞는 부분만
    const bodyN = flat(parsed.lines.join(' '));
    const missF = an.facets.filter(f => f.key !== 'limit' && !covered.has('f:' + f.key));
    if (mode === 'status' && !showPeriod && !covered.has('f:when') && !missF.some(f => f.key === 'when')) missF.push(FACETS.find(f => f.key === 'when'));   // 지금 되는지 물었는데 기간을 못 찾았으면 날짜가 적힌 줄이라도 보여 준다
    const missT = ask.strong.filter(t => !covered.has('t:' + t) && bodyN.includes(t));
    const soFar = joinParts(parts).length;
    const size = parsed.size;
    let budget = 0;
    if ((mode === 'status' && st === 'closed') || (env.pinAt && blocks.length) || (reach && onlyReach)) budget = 0;                          // 마감된 공지의 상태 답은 짧게
    else if (size <= 1000) budget = 760;
    else if (missF.length || missT.length || !blocks.length) budget = size <= 1400 ? 560 : 420;
    budget = Math.min(budget, 1250 - soFar);
    let rest = null;
    if (budget >= 120) {
      const res = [];
      for (const f of missF) res.push(f.line.source);
      for (const t of missT) res.push(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').split('').join('\\s*'));
      const wantRe = res.length ? new RegExp(res.join('|'), 'i') : null;
      rest = restParts(env, an, parsed, taken, budget, wantRe, blocks.length > 0 && size > 1300 && !!wantRe);
      // 긴 공지에서 물은 것과 맞는 조각이 하나도 없으면 관계없는 앞부분을 늘어놓지 않는다(아무것도 못 찾았을 때는 앞부분이라도 보여 준다)
      const nothing = !blocks.length && !showPeriod && !named && !how && mode !== 'stage';
      if (rest && rest.text && !rest.all && size > 1300 && wantRe && !wantRe.test(rest.text) && !nothing) rest = null;
      if (rest && rest.text) parts.push({ tag: (blocks.length || showPeriod || named || how) ? '그 밖의 내용' : '공지 내용', text: rest.text }); else rest = null;
    }
    const found = blocks.length > 0 || showPeriod || named > 0 || !!how || !!rest || mode === 'stage' || !!reach;
    const readable = !!(d.hb && (d.bl || 0) >= 100);
    if (!found && !(attShown && readable)) {
      // 본문에서 읽을 것이 없을 때(이미지나 첨부로만 올라온 글): 그대로 말한다
      // 본문이 앞부분만 실려 있을 때(공개용 자료나 아주 긴 공지)는 못 찾았다고 잘라 말하지 않는다
      const partial = (d.bl || 0) > String(d.body || '').length + 80;
      parts.push({ tag: '참고', text: !readable ? '이 공지는 본문이 이미지나 첨부파일로 올라와 있어 내용을 읽지 못했어요. 원문에서 확인해 주세요.' : partial ? '질문하신 항목은 여기에 실린 공지 본문 일부에서는 찾지 못했어요. 원문에서 확인해 주세요.' : '질문하신 항목은 공지 본문에서 찾지 못했어요.' });
    }
    // 본문이 앞부분만 실려 있는데 물은 것(학점, 금액, 자격 등)을 그 안에서 못 찾았으면, 다른 내용만 보여 주고 끝내지 않고 못 찾았다고 알린다
    if (found && (d.bl || 0) > String(d.body || '').length + 80 && !parts.some(p => p.tag === '참고')) {
      const askedMiss = an.facets.filter(f => !['when', 'how', 'result', 'limit'].includes(f.key) && !covered.has('f:' + f.key) && !(f.key === 'docs' && parts.some(p => p.tag !== '그 밖의 내용' && R_PAPER_LIST.test(p.text))));
      // 상금을 물었는데 상 이름 줄이 실려 있지 않아 다른 혜택(사전신청 상품권)만 보여 준 때도 같다
      const prizeMiss = an.prizeQ && !parts.some(p => p.tag !== '그 밖의 내용' && /상금|시상(?!식)|포상|상장|장학금|부상|최우수|우수상|장려상|[1-9]\s*등(?![급록])/.test(p.tag + ' ' + p.text));
      if (askedMiss.length || prizeMiss) parts.push({ tag: '참고', text: '물으신 내용은 여기에 실린 공지 본문 일부에서는 찾지 못했어요. 원문에서 확인해 주세요.' });
    }
    if (found && an.teamQ && !tm && env.fullBody !== false && /공모전|대회|챌린지|해커톤|콘테스트|동아리|공동체|프로젝트|캠프|서포터즈|모집/.test(d.title) && !parts.some(p => /개인|단독|팀/.test(p.text) && p.tag !== '그 밖의 내용')) parts.push({ tag: '참고', text: '혼자 나가도 되는지, 팀이어야 하는지는 이 공지에서 찾지 못했어요.' });
    { const s = found && slipNote(env, d, parts); if (s) parts.push({ tag: '날짜 확인', text: s }); }
    if (found && env.T - dnumOf(d.date) > 1095 && !(env.oldName && env.oldName.id === d.id)) parts.push({ tag: '확인 필요', text: d.date.slice(0, 4) + '년 ' + +d.date.slice(5, 7) + '월에 올라온 글이라 지금과 다를 수 있어요.' });
    // 해를 말하지 않고 신청이나 때를 물었는데 열 달도 더 지난 마감 글로 답할 때: 지난 회차의 글이고 새 공지는 아직 못 찾았다고 알린다
    if (found && st === 'closed' && !(an.ys && an.ys.y) && !env.pinAt && !env.markRef && (an.applyQ || an.statusQ || an.facets.some(f => f.key === 'when')) && env.T - dnumOf(d.date) >= 300 && env.T - dnumOf(d.date) <= 1095 && !parts.some(p => p.tag === '공지 아직 없음'))
      parts.splice(1, 0, { tag: '확인 필요', text: d.date.slice(0, 4) + '년 ' + +d.date.slice(5, 7) + '월에 올라온 지난 공지예요. 이번 일정을 알리는 새 공지는 아직 찾지 못했어요.' });
    if (d.ocr && found) parts.push({ tag: '확인 필요', text: '이 공지는 이미지로 올라와 글자를 기계가 읽었어요. 날짜와 금액은 원문에서 한 번 더 확인해 주세요.' });
    const gone = found && !reach && !parts.some(p => p.tag === '참고') ? absentPart(env, an, d, parsed, parts, covered) : null;
    if (gone && gone.line) { if (!parts.some(p => flat(p.text).includes(flat(gone.line).slice(0, 30)))) parts.splice(1, 0, partOf('', gone.line, '공지 내용')); }
    else if (gone) parts.splice(1, 0, { tag: '참고', text: '물으신 ' + gone.name + josa(gone.name, '은', '는') + ' 이 공지에서 찾지 못했어요.' });
    // 공지 주소를 달라고 했으면 적어 준다. 주소만 물었으면 첫 문장 바로 뒤에, 다른 항목과 함께 물었으면 끝에
    const url = env.linkAsk || (env.listFields && env.listFields.keys.includes('link')) ? noticeUrl(card.url) : '';
    if (url) parts.splice(env.linkAsk ? 1 : parts.length, 0, { tag: '공지 주소', text: url });
    parts.push(sourcePart(d));
    if (dbg) { dbg.ask = ask; dbg.compose = mode; dbg.size = size; dbg.miss = missF.map(f => f.key).concat(missT); }
    if (!found && parts[0].text === generic) parts[0].text = T + ' 공지를 찾았어요.';
    const labeled = []; for (const b of blocks) for (const k of (b.labs || [])) labeled.push({ k, label: b.label0 || '' });
    return { parts, ids: [d.id], found, nBlocks: blocks.length, applyLike, mode, covered: [...covered], labeled };
  }

  /* 질문이 교내·교외를 짚었으면 답 첫 문장에 그 말을 되받는다 */
  function scopeWord(env, an) {
    const sc = an && an.P && an.P.scope; if (!sc) return '';
    const q = String(env.rawQ || '');
    return sc === 'in' ? ((q.match(/교내|학내|본교/) || ['교내'])[0]) : ((q.match(/교외|외부|학교\s*밖/) || ['학교 밖'])[0]).replace(/\s+/g, ' ');
  }
  const scopeFits = (env, sc, d) => !sc || !env.A.scopeOf || (sc === 'in' ? env.A.scopeOf(d) === 'in' : env.A.scopeOf(d) !== 'in');

  /* 제목에서 질문의 주제 낱말 바로 뒤에 다른 일(참관, 관람, 운영진 모집, 설명회 등)이 붙은 글은 그 주제 자체를 신청받는 공지가 아니다.
   * '공모전'을 물었을 때 '○○ 공모전 참관자 모집', '○○ 공모전 Staff 모집'을 목록에서 빼는 데 쓴다 */
  const R_SIDE_WORD = /staff|스태프|스탭|운영\s*요원|운영진|서포터즈|참관|관람|방청|청중|설명회|심사\s*위원|평가\s*위원/i;
  const R_SIDE_OWN = /참가|참여|접수|신청|공모|응모|모집|지원|출품/;             // 이런 말이 먼저 나오면 그 주제 자체를 신청받는 글이다('공모전 참가팀 모집 및 설명회')
  /* 주제 낱말 뒤에 곁가지 일이 바로 붙었거나 짧은 말('행사', '본선') 하나를 사이에 두고 붙었는가 */
  const sideTail = rest => { const m = R_SIDE_WORD.exec(rest); return !!m && m.index <= 12 && !R_SIDE_OWN.test(rest.slice(0, m.index)); };
  function sideNotice(env, an, d) {
    const t = String((d && d.title) || '');
    let found = false;
    for (const g of an.groups) {
      if (!(g.known && g.said && !g.aux)) continue;
      for (const x of g.terms) {
        if (x[1] < 0.85 || !x[0] || x[0].length < 2) continue;
        let i = -1;
        while ((i = t.indexOf(x[0], i + 1)) >= 0) { if (!sideTail(t.slice(i + x[0].length))) return false; found = true; }
      }
    }
    return found;
  }

  /* 목록의 공지 하나에서 물은 항목(대상, 상금, 서류, 문의처)이 적힌 줄. 이름표가 그 항목인 것만 쓴다 */
  function factLine(env, an, d, key) {
    const f = FACETS.find(x => x.key === key);
    if (!f) return '';
    const prize = key === 'cost' && /상금|시상|포상/.test(env.rawQ);
    const env1 = Object.assign({}, env, { pinAt: null });
    let got = null;
    try { got = pickBlocks(env1, Object.assign({}, an, { facets: [f], prizeQ: prize, end: '' }), d, parseBody(d, env.info), { strong: [], weak: [] }, 200, null); } catch (_) { return ''; }
    const b = ((got && got.picked) || []).find(x => (x.labs || []).includes('f:' + key));
    if (!b) return '';
    let t = String(stripLabel(b.label0 || '', b.text) || b.text).replace(/\s+/g, ' ').trim();
    if (key === 'contact') { const all = [...t.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+|0\d{1,2}\s*[-)]\s*\d{3,4}\s*-\s*\d{4}(?:\s*~\s*\d+)?/g)], z = all[all.length - 1]; if (z) t = t.slice(0, z.index + z[0].length); }   // 연락처 뒤에 이어지는 다른 문장은 뺀다
    return t.length > 110 ? t.slice(0, 109).replace(/\s+\S*$/, '') + '…' : t;
  }
  /* 목록의 공지마다 덧붙일 것: 물은 항목, 공지 주소, 출처(게시판, 올린 부서, 올린 날) */
  const LIST_FACTS = [['where', '장소'], ['who', '대상'], ['cost', '상금'], ['docs', '서류'], ['contact', '문의']];
  const noticeUrl = u => String(u || '').replace(/^https?:\/\/(?:www\.)?kau\.ac\.kr\/(kaulife\/[a-z]+\.php)\?(?:[^#]*&)?mode=read(?:&[^#]*?)?&seq=(\d+).*$/i, 'https://www.kau.ac.kr/$1?mode=read&seq=$2');
  function listTail(env, an, d, c, n) {
    const keys = (env.listFields && env.listFields.keys) || [];
    const out = [];
    for (const [k, name] of LIST_FACTS) if (keys.includes(k)) { const v = factLine(env, an, d, k); if (v) out.push((k === 'cost' && !/상금|시상|포상/.test(env.rawQ) ? (/혜택|특전/.test(env.rawQ) ? '혜택' : '금액') : name) + ': ' + v); }
    if (keys.includes('team')) { const it = teamLine(env, parseBody(d, env.info)); out.push('참가 형태: ' + (it ? String(it.kind === 'para' ? it.value : it.value || it.label).replace(/\s+/g, ' ').trim().slice(0, 90) : '공지에 안 적혀 있음')); }
    const link = keys.includes('link') ? noticeUrl(c.url) : '';
    if (n <= 6 || keys.some(k => k === 'dept' || k === 'source' || k === 'posted')) out.push('출처: ' + d.board + (d.dept ? ', ' + d.dept : '') + ', ' + d.date + ' 게시' + (link ? ', ' + link : ''));
    else if (link) out.push('공지 주소: ' + link);
    return out;
  }
  /* 목록 한 줄에 조각을 잇는다. 앞 조각이 마침표로 끝났으면 또 찍지 않는다 */
  const tack = (t, list) => list.reduce((a, x) => a + (/[.!?…]\s*$/.test(a) ? ' ' : '. ') + x, t);

  function composeList(env, an, cards, total, topicLabel) {
    const day = env.A.fmt(env.today, env.today);
    const show = cards.slice(0, LIST_MAX);
    const howMax = show.length > 5 ? 90 : 130;                          // 건수가 많으면 신청 방법을 짧게
    const where = an.board ? an.board + '에서 ' : '';
    const sw = scopeWord(env, an);
    const dp = (an.P && an.P.dept) ? an.P.dept + ' ' : '';             // 올린 부서로 좁혔으면 첫 문장에 그 부서를 적는다
    const parts = [{ tag: '', text: day + ' 기준, ' + (env.butSeen || '') + where + '지금 신청할 수 있는 ' + (sw ? sw + ' ' : '') + dp + (topicLabel ? '‘' + topicLabel + '’ ' : '') + '공지는 ' + total + '건이에요.' + (env.listFields && env.listFields.recent && total > 1 ? ' 최근에 올라온 순서예요.' : '') + (total > show.length ? ' 먼저 ' + show.length + '건을 보여 드려요.' : '') }];
    const ids = [];
    show.forEach((c, i) => {
      const d = env.agent.byId.get(c.id); if (!d) return;
      const p = c.period;
      let t = '‘' + c.title + '’';
      if (p && p.text) t += ' ' + (perLabel(p.label) || plainLabel(c, p)) + ' ' + p.text;
      if (c.status && c.status.label) t += ' (' + c.status.label + ')';
      const how = findHow(env, parseBody(d, env.info), p && p.label);
      if (how && how.text) { const h = stripLabel(how.label, how.text) || how.text; t += '. 신청 방법: ' + (h.length > howMax ? h.slice(0, howMax - 1).replace(/\s+\S*$/, '') + '…' : h); }
      t = tack(t, listTail(env, an, d, c, show.length));
      parts.push({ tag: String(i + 1), text: t });
      ids.push(d.id);
    });
    return { parts, ids };
  }

  /* 글이 올라온 때로 좁힌 목록의 답. 첫 문장은 엔진이 센 범위와 건수 그대로 쓰고, 공지마다 올라온 날과 신청 기간을 붙인다 */
  function composePosted(env, an, raw, cards, total) {
    const show = cards.slice(0, LIST_MAX);
    let lead = String(raw.answer || '').replace(/\s*최신순으로 보여 드려요\.?/, '').trim();
    const dept = an.P && an.P.dept;
    if (dept && !lead.includes(dept)) lead = lead.replace('에 올라온', '에 ' + dept + '에서 올린');
    if (!lead) lead = '찾은 공지는 ' + total + '건이에요.';
    lead += total > show.length ? ' 최신순으로 먼저 ' + show.length + '건을 보여 드려요.' : (/최신순/.test(lead) || total < 2) ? '' : ' 최신순이에요.';
    const parts = [{ tag: '', text: lead }];
    const ids = [];
    show.forEach((c, i) => {
      const d = env.agent.byId.get(c.id); if (!d) return;
      const p = c.period;
      let t = '‘' + c.title + '’ ' + env.A.fmtDay(d.date, env.today) + ' 게시';
      if (p && p.text) t += ', ' + (perLabel(p.label) || plainLabel(c, p)) + ' ' + p.text;
      if (c.status && c.status.label && p && p.text) t += ' (' + c.status.label + ')';
      if (env.listFields) {
        const keys = env.listFields.keys;
        if (keys.includes('how')) { const how = findHow(env, parseBody(d, env.info), p && p.label); if (how && how.text) { const h = stripLabel(how.label, how.text) || how.text; t += '. 신청 방법: ' + (h.length > 90 ? h.slice(0, 89).replace(/\s+\S*$/, '') + '…' : h); } }
        t = tack(t, listTail(env, an, d, c, 99));
      }
      parts.push({ tag: String(i + 1), text: t });
      ids.push(d.id);
    });
    return { parts, ids };
  }

  // ───────── 전체 흐름 ─────────
  const SKIP_KINDS = new Set(['refuse', 'hello', 'contact']);
  const LIST_MAX = 12;                                                  // 목록 답에 싣는 공지 수

  /* 날짜로 좁힌 목록(이번 주에 마감되는 …, 9월 11일에 마감되는 …)의 답 글. 첫 문장은 화면 다리가 센 범위와 건수 그대로 쓰고,
   * 찾은 공지마다 제목과 기간, 상태를 붙인다(카드를 그리지 않는 질문 API에서도 어떤 공지인지 글로 알 수 있게). 출처도 찾은 공지 전부다 */
  /* 목록 한 줄: 제목, 기간, 지금 상태 */
  function windowLine(c) {
    const p = c.period;
    return '‘' + c.title + '’' + (p && p.text ? ' ' + (perLabel(p.label) || plainLabel(c, p)) + ' ' + p.text : '') + (c.status && c.status.label ? ' (' + c.status.label + ')' : '');
  }
  /* 물은 날짜에 맞는 공지와 함께 보일 다른 날짜의 공지. 화면은 이 이름과 번호로 목록을 한 묶음 더 그린다.
   * 열리는 때를 물은 목록이면 공지마다 그 일의 이름과 날짜(days)도 함께 준다. 화면이 신청 마감일 대신 그 날짜를 적는다 */
  function otherDates(env, res) {
    const real = list => (Array.isArray(list) ? list : []).filter(c => c && c.id && c.kind !== 'menu' && env.agent.byId.get(c.id));
    const others = real(res.extraOpenCards).slice(0, 5), days = {};
    for (const c of real(res.allMatchedCards || res.cards).slice(0, LIST_MAX).concat(others)) {
      const p = c.period;
      if (!p || !p.held || !p.startISO || !p.endISO) continue;
      const name = perLabel(p.label);
      days[c.id] = [p.startISO, p.endISO, name.length > 12 || /기간|일시|일정|시간|날짜|일자|행사|\d/.test(name) ? '' : name];
    }
    return { name: others.length ? String(res.extraOpenHeading || '') : '', ids: others.map(c => c.id), days };
  }
  /* 날짜로 좁힌 답이라는 표시(also)는 그 답 글을 그대로 낼 때만 남긴다. 뒤에서 공지 하나를 읽어 답을 새로 지었으면 뗀다 */
  const datedText = new WeakMap();
  const dated = r => { datedText.set(r.also, r.answer); return r; };
  function dropDated(r) {
    if (!r || !r.also || datedText.get(r.also) === r.answer) return r;
    const out = Object.assign({}, r); delete out.also; return out;
  }
  /* 물은 날짜에 맞는 공지가 하나도 없을 때의 답. 다른 날짜의 공지가 있으면 몇 건 있다고만 하지 않고 어떤 공지인지 제목과 기간을 적는다 */
  function composeZero(env, res) {
    const raw = String(res.answer || '').trim(), also = otherDates(env, res);
    const parts = raw.split(/\s*(?=\[(?:신청 마감|참고 목록)\])/).filter(Boolean).map(s => { const m = s.match(/^\[(신청 마감|참고 목록)\]\s*([\s\S]*)$/); return m ? { tag: m[1], text: m[2].trim() } : { tag: '', text: s }; });
    if (also.ids.length) also.ids.forEach((id, i) => parts.push({ tag: String(i + 1), text: windowLine(res.extraOpenCards.find(c => c && c.id === id)) }));
    return dated(Object.assign({}, res, { answer: joinParts(parts), answerParts: parts, also }));
  }
  function composeWindow(env, res, an) {
    const all = (Array.isArray(res.allMatchedCards) && res.allMatchedCards.length ? res.allMatchedCards : (res.cards || [])).filter(c => c && c.id && c.kind !== 'menu');
    const show = all.slice(0, LIST_MAX);
    if (!show.length) return null;
    const raw = String(res.answer || '').trim();
    const cut = raw.search(/\s*\[(?:표시 범위|참고 목록)\]/);
    let lead = (cut >= 0 ? raw.slice(0, cut) : raw).trim();
    const refNote = (raw.match(/\[참고 목록\]\s*([^\[]+)/) || [])[1];
    if (!lead) lead = '찾은 공지는 ' + all.length + '건이에요.';
    // 언제를 기준으로 센 것인지 첫 문장에 밝힌다
    if (!/기준/.test(lead)) lead = lead.replace(/^((?:\[[^\]]+\]\s*)*)/, (m0, tags) => tags + env.A.fmt(env.today, env.today) + ' 기준, ');
    if (all.length > show.length) lead += ' 먼저 ' + show.length + '건을 보여 드려요.';
    const parts = [{ tag: '', text: lead }];
    const ids = [];
    show.forEach((c, i) => {
      const d = env.agent.byId.get(c.id); if (!d) return;
      const p = c.period;
      let t = windowLine(c);
      if (an) {
        if (show.length <= 6 && c.status && c.status.state === 'open') { const how = findHow(env, parseBody(d, env.info), p && p.label); if (how && how.text) { const h = stripLabel(how.label, how.text) || how.text; t += '. 신청 방법: ' + (h.length > 130 ? h.slice(0, 129).replace(/\s+\S*$/, '') + '…' : h); } }
        t = tack(t, listTail(env, an, d, c, show.length));
      }
      parts.push({ tag: String(ids.length + 1), text: t });
      ids.push(d.id);
    });
    if (!ids.length) return null;
    if (refNote) parts.push({ tag: '참고 목록', text: refNote.trim() });
    return { parts, ids };
  }

  /* 제목에 질문의 낱말이 그대로 들어 있고 지금 신청을 받는 공지. 엔진의 주제 맞추기가 놓친 글(붙여 쓴 '직무부트캠프' 등)을 목록에 더하려고 쓴다 */
  function literalOpen(env, an) {
    const topical = an.groups.filter(g => g.known && g.said && !g.aux);
    if (!topical.length || !topical.some(g => g.lit && g.lit.length)) return [];
    // 묶음마다 맞춰 볼 낱말: 질문에 쓴 말 그대로가 있으면 그 말, 없으면 묶음의 대표 낱말
    const need = topical.map(g => (g.lit && g.lit.length) ? g.lit : g.terms.filter(x => x[1] >= 0.95).map(x => x[0]));
    const out = [];
    const lim = env.T - 400;
    // 제목의 낱말 처음에 오거나 두 글자 이상의 말 뒤에 붙은 것만 맞은 것으로 본다(직무부트캠프의 '캠프'는 맞고, 코멘토의 '멘토'는 아니다)
    const hit = (toks, ta, w) => toks.some(t => { const k = t.indexOf(w); return k === 0 || k >= 2; }) || (w.length >= 4 && ta.includes(w) && !toks.some(t => t.includes(w)));
    for (const [id, ta] of env.info.tAll) {
      if (!need.every(L => L.some(w => ta.includes(w)))) continue;
      const d = env.agent.byId.get(id);
      const toks = tokensOf(cleanTitle(d && d.title)).map(env.flat);
      if (!need.every(L => L.some(w => hit(toks, ta, w)))) continue;
      if (!d || !d.date || d.date > env.today || dnumOf(d.date) < lim) continue;
      if (an.board ? d.board !== an.board : !(d.board === '일반공지' || d.board === '학사공지')) continue;
      if (env.A.isResultNotice && env.A.isResultNotice(d)) continue;
      if (an.P.scope && env.A.scopeOf) { const sc = env.A.scopeOf(d); if ((an.P.scope === 'in' && sc !== 'in') || (an.P.scope === 'out' && sc === 'in')) continue; }   // 교내를 물으면 교내로 확인된 글만
      let st = null;
      try { st = env.A.statusAt(d, env.today, env.hm); } catch (_) { st = null; }
      if (!st || st.state !== 'open' || stale(env, d)) continue;
      out.push({ d, days: st.days == null ? 1e6 : st.days });
    }
    out.sort((a, b) => (a.days - b.days) || String(b.d.date).localeCompare(String(a.d.date)));
    return out.map(x => x.d);
  }

  /* 끝나는 날 없이 '접수 중'으로 남아 있는 옛 글인가: 같은 일을 알리는 더 새 글이 있으면 옛 글로 본다(작년 같은 이름의 공지 등) */
  function stale(env, d) {
    let st = null;
    try { st = env.A.statusAt(d, env.today, env.hm); } catch (_) { st = null; }
    if (!st || !(st.state === 'rolling' || st.state === 'noend')) return false;
    return renewedLater(d, env.agent.docs, env.today);
  }
  /* 글 x가 옛 글 d를 두 달 넘게 지나 다시 알린 글인가 */
  const renews = (x, d, today) => x.id !== d.id && x.date > d.date && x.date <= today && dnumOf(x.date) - dnumOf(d.date) >= 60;
  /* 답의 목록과 화면이 '신청 중'을 셀 때 함께 쓴다. 같은 일을 다시 알린 새 글이 있으면 상시 접수라고 적힌 옛 글은 뺀다 */
  const topicKeys = new WeakMap();
  const topicKeyOfDoc = d => { let k = topicKeys.get(d); if (k == null) topicKeys.set(d, k = topicKeyOf(d.title)); return k; };
  function renewedLater(d, docs, today) {
    const key = topicKeyOfDoc(d);
    return key.length >= 6 && docs.some(x => renews(x, d, today) && topicKeyOfDoc(x) === key);
  }

  /* 방학 이름, 활동 갈래, 무엇이 있는지 묻는 말만 남는 질문인가. 다른 이름말(생활관, 집중근로, 영어회화)이 있으면 그 공지를 찾는 질문이다 */
  function breakKindOnly(env) {
    const s = String(env.askQ || env.rawQ || '').replace(/[?!.,~·'"‘’“”()]+/g, ' ');
    if (!/뭐|무엇|무슨|어떤|있어|있나|있을까|있는지|있습|추천|알려|찾아|보여|목록|할\s*만한|할\s*수\s*있는|해\s*볼|열리는|하는|모집/.test(s)) return false;
    const left = s.replace(/(?:20\d{2}(?:학년도|년도?)?\s*)?(?:이번\s*|올\s*|다가오는\s*)?(?:동계|하계|겨울|여름)?\s*방학(?:\s*(?:동안|기간|중|때))?(?:에는|에도|에|의|은|는|이|가|을|를)?/g, ' ')
      .replace(/(?:비교과|교내|학교|우리)?\s*(?:프로그램|특강|행사|활동|캠프|인턴(?:십|쉽)?|연수|세미나|설명회|워크숍|교육|봉사(?:활동)?|대외활동|공모전|거|것|일)(?:들)?(?:에는|에도|에|의|은|는|이|가|을|를|도|로|이나|나|이랑|랑|하고)?/g, ' ')
      .replace(/(?:지금|현재|요즘|혹시|학생(?:이|들이)?|재학생(?:이)?|학교에서|교내에서|참여|신청|모집|지원|가능한|할|만한|수|있는|있어요?|있나요?|있을까요?|있는지|있니|뭐가?|무엇이?|무슨|어떤|어떤게|열리는|열려요?|하는|해볼|해|볼|중인|좀|전부|모두|다|목록|추천(?:해\s*(?:줘요?|주세요|줄래요?))?|알려\s*(?:줘요?|주세요|줄래요?)|찾아\s*(?:줘요?|주세요)|보여\s*(?:줘요?|주세요)|궁금(?:해요?|합니다)?|야|이야|예요|이에요|인가요?|요)(?=\s|$)/g, ' ');
    return !left.replace(/\s+/g, '');
  }

  /* res: 화면 다리가 만든 결과. 돌려주는 값: 고친 결과(고칠 것이 없으면 res 그대로)
   * env: { agent, A, KS, alias, today, hm, rawQ, normQ, raw(엔진 원래 결과), via, buildCards(docs, q), debug } */
  async function refineCore(res, env) {
    if (!res || !env || !env.agent || !env.A || !env.KS) return res;
    // 학교와 상관없는 잡담으로 보인 질문(res.offTopic)은 제목이 잘 맞는 공지가 있는지 한 번 더 본다. 그 밖의 거절은 그대로 둔다
    const contactQ = res.kind === 'contact';                                     // 부서 연락처로 답한 질문: 질문이 공지를 짚었으면 그 공지에 적힌 문의처로 답한다
    if ((SKIP_KINDS.has(String(res.kind)) && !(res.kind === 'refuse' && res.offTopic) && !contactQ) || env.via === 'followup') return res;
    // 날짜 범위로 묻는 목록 질문은 찾은 공지의 제목과 기간을 답 글에 싣는다. 0건이면 '주말' 같은 말이 기간이 아니라 질문 내용일 수 있으니 아래에서 한 번 더 본다
    if (env.via === 'datelist' && res.kind === 'list') {
      env.flat = makeFlat(env.KS);
      env.T = dnumOf(env.today);
      env.info = corpusInfo(env);
      let an0 = null;
      try { an0 = analyze(env); } catch (_) { an0 = null; }
      const w = composeWindow(env, res, an0);
      if (w) res = dated(Object.assign({}, res, { answer: joinParts(w.parts), answerParts: w.parts, sourceIds: w.ids, also: otherDates(env, res), reader: { mode: 'window' } }));
    }
    const emptyRange = env.via === 'datelist' && res.kind === 'list0';
    if (emptyRange) res = composeZero(env, res);
    if (env.via === 'datelist' && !/방학/.test(env.rawQ) && !emptyRange) return res;
    env.flat = makeFlat(env.KS);
    env.T = dnumOf(env.today);
    env.info = corpusInfo(env);
    const an = analyze(env);
    env.an = an;
    // 아직 안 올라온 학기를 물은 경우의 안내는 그대로 둔다. 다만 물은 학년도·학기를 제목에 단 같은 주제의 공지가 이미 있으면(지난 학기를 물은 것) 아래에서 그 공지로 답한다
    const termAsked = !!(res.unpostedTarget && env.via === 'standard' && !env.pin);
    // 물은 학기의 공지가 아직 없으면(앞날의 학기) 같은 갈래의 가장 가까운 지난 학기 공지를 참고로 읽어 준다. 정규학기를 물었는데 계절학기 공지를 끌어오지 않는다
    let termRef = null, termAskedYs = null;
    if (termAsked && !postedForAskedTerm(env, an)) {
      if (res.unpostedTarget.past) return res;
      termRef = nearestPastTerm(env, an);
      if (!termRef) return res;
      termAskedYs = { y: an.ys.y, sem: an.ys.sem };
      an.ys = Object.assign({}, an.ys, { y: termRef.y, sem: termRef.sem, all: [termRef.y], acad: null, half: null, ym: [], mon: null });
    }
    const dbg = env.debug ? { gterms: an.groups.map(g => g.terms.map(t => t[0] + (t[1] === 1 ? '' : ':' + t[1])).join(',')), groups: an.groups.map(g => g.label + ':' + g.w.toFixed(2) + (g.known ? '' : '?') + (g.said ? '' : '~') + (g.aux ? '+' : '')), facets: an.facets.map(f => f.key), statusQ: an.statusQ, words: an.words, via: env.via || '' } : null;
    // 교내·교외를 짚은 목록 질문인데 그 범위에서 접수 중인 공지가 없을 때의 답. 범위가 다른 공지를 끌어오지 않는다
    const zeroScoped = why => {
      const text = env.A.fmt(env.today, env.today) + ' 기준, ' + (an.board ? an.board + '에서 ' : '') + '지금 신청할 수 있는 ' + scopeWord(env, an) + ' ' + ((an.P && an.P.dept) ? an.P.dept + ' ' : '') + (env.listZero.topic ? '‘' + env.listZero.topic + '’ ' : '') + '공지는 찾지 못했어요.';
      return Object.assign({}, res, { kind: 'list0', answer: text, answerParts: [{ tag: '', text }], sourceIds: [], cards: [], near: [], unpostedTarget: null, allClosedOnly: false, clarifyChoices: undefined, reader: Object.assign({ mode: 'list0', kept: why || '' }, dbg || {}) });
    };
    const keep = why => { if (env.listZero && env.scopeOnly) return zeroScoped(why); if (dbg) { dbg.kept = why; return Object.assign({}, res, { reader: dbg }); } return res; };
    let raw = env.raw || null;
    if (!raw) { try { raw = await env.agent.askLazy(env.normQ, { today: env.today, hm: env.hm }); } catch (_) { raw = null; } }
    if (dbg && raw) dbg.raw = raw.kind + ' 카드 ' + ((raw.cards || []).map(c => c && c.id).join(',')) + (raw.more ? ' 외 ' + raw.more : '') + (raw.noOpen ? ' noOpen' : '') + ' time=' + (an.P.time || '') + ' topic=' + (an.P.topic || '');

    // 1) 목록형 질문(지금 신청 가능한 …): 엔진이 조건으로 거른 목록에, 제목에 질문의 낱말이 그대로 든 접수 중 공지를 더한다. 같은 일의 더 새 글이 있는 옛 글은 뺀다
    let only = env.pin && env.agent.byId.get(env.pin) ? [env.agent.byId.get(env.pin)] : null;
    if (only) { /* 부른 쪽이 읽을 공지를 정했다 */ }
    else if (raw && an.P.time === 'open' && an.statusQ && (raw.kind === 'list' || raw.kind === 'list0' || raw.noOpen)) {
      env.scopeOnly = (an.P && an.P.scope) || '';
      // 엔진이 거른 공지를 남김없이 살핀다. 카드로 받은 앞의 몇 건만 보면 모두 몇 건인지 틀리게 말한다
      const fit0 = (raw.kind === 'list' ? raw.ids || [] : []).map(id => env.agent.byId.get(id)).filter(d => d && !stale(env, d) && scopeFits(env, env.scopeOnly, d) && !sideNotice(env, an, d));
      const inYear = an.ys.y ? fit0.filter(d => yearFits(env, an, d)) : fit0, fit = inYear.length ? inYear : fit0;
      const docs = fit.slice(0, (raw.intent && raw.intent.limit) || fit.length), left = fit.length - docs.length;                 // '세 건만 알려줘'라고 했으면 그만큼만 보인다
      for (const d of literalOpen(env, an)) if (!docs.some(x => x.id === d.id) && !sideNotice(env, an, d)) docs.push(d);
      const seenAt = env.skip ? docs.findIndex(d => d.id === env.skip) : -1;
      if (seenAt >= 0) { docs.splice(seenAt, 1); env.butSeen = '방금 본 공지 말고 '; }                              // '이거 말고 다른 장학금'에서 읽고 있던 공지는 뺀다
      // 질문이 짚은 이름(대학, 프로그램 등)이 제목에 든 글이 목록 밖에 따로 있으면 목록 대신 그 글 하나로 답한다. 게시판 이름만 말한 질문에는 짚은 이름이 없다
      const topic = String((raw.intent && raw.intent.topic) || an.P.topic || '');
      let named = false;
      if (docs.length && an.groups.length && topic) {
        const pk0 = pickPrimary(env, an, res, raw, null);
        if (pk0 && !docs.some(d => d.id === pk0.top.d.id)) {
          let bestHit = 0, bestCover = 0;
          for (const d of docs) { const sc = scoreFull(env, an, scoreTitle(env, an, d, 0)); if (sc.titleHit > bestHit) bestHit = sc.titleHit; if (sc.cover > bestCover) bestCover = sc.cover; }
          if (pk0.top.titleHit >= 2 && pk0.top.titleHit > bestHit && pk0.top.cover >= bestCover + 0.2) named = true;   // 종류를 나타내는 낱말 하나(캠프, 멘토)만으로는 목록을 버리지 않는다
        }
      }
      // 목록·조건 질문은 종류 낱말과 조건으로 거른 결과다. 그날 맞는 글이 한 건뿐이거나 없어서 공지 하나를 읽어 답하더라도 목록 질문으로 다룬다(근거 확인에서 쓴다)
      if (!named) env.listAsk = true;
      if (env.listFields && env.listFields.recent) docs.sort((a, b) => String(b.date).localeCompare(String(a.date)));
      if (named) { /* 아래에서 하나를 골라 답한다 */ }
      else if (docs.length >= 2) {
        const cards = await env.buildCards(docs.slice(0, LIST_MAX), env.normQ);
        if (cards.length >= 2) {
          // '공모전 중 신청 가능한 거'의 '중', '가운데'는 주제 낱말이 아니다
          const out = composeList(env, an, cards, docs.length + left, topic.replace(/\s+(?:중에서|중에|중|가운데서|가운데)\s*$/, ''));
          return Object.assign({}, res, { kind: 'found', answer: joinParts(out.parts), answerParts: out.parts, sourceIds: out.ids, cards, near: [], reader: Object.assign({ mode: 'list' }, dbg || {}) });
        }
      } else if (docs.length === 1) only = docs;
      else env.listZero = { topic: topicName(topic.replace(/(?:\s*(?:신청|접수|지원|참가|참여|등록|제출|모집)?\s*(?:돼|되나요?|되니|되는지|됩니까|가능해|가능한가요?|가능한지|가능|할\s*수\s*있[가-힣]*|해도\s*돼|받아|받나요?|하나요?|해요?|중이야|중인가요?|중|가운데서|가운데))+\s*$/, '')) };
    } else if (raw && raw.kind === 'list' && an.P.time && an.P.time !== 'open' && !emptyRange && !an.P.dl && Array.isArray(raw.cards) && raw.cards.length === 1 && !raw.more && an.groups.some(g => g.known && g.said && !g.aux) && an.facets.some(f => !['when', 'result', 'limit'].includes(f.key)) && env.agent.byId.get(raw.cards[0] && raw.cards[0].id)) only = [env.agent.byId.get(raw.cards[0].id)];   // '9월 9일 고양경제포럼 어디서 해'처럼 그날의 일 하나를 짚고 장소나 방법을 물었으면 그 공지를 읽는다
    else if (raw && raw.kind === 'list' && an.P.time && an.P.time !== 'open' && !emptyRange) return keep('목록(다른 시간 조건)');
    // 글이 올라온 때로 좁힌 목록('이번 달에 올라온 장학금 공지', '교무팀에서 지난주에 올린 공지')도 목록이 답이다. 항목(기간, 방법 등)을 함께 물었으면 공지 하나를 읽는다
    else if (raw && raw.kind === 'list' && an.P.post && !an.P.time && (!an.facets.length || env.listFields) && Array.isArray(raw.cards) && raw.cards.length >= 1 && !emptyRange) {
      let rawL = raw;
      if (raw.more > 0) { try { const r2 = await env.agent.askLazy(env.normQ, { today: env.today, hm: env.hm, listMax: LIST_MAX }); if (r2 && r2.kind === 'list' && Array.isArray(r2.cards) && r2.cards.length >= raw.cards.length) rawL = r2; } catch (_) { rawL = raw; } }
      const docs = rawL.cards.map(c => env.agent.byId.get(c && c.id)).filter(Boolean);
      // 기간을 정해 물었으면(어제, 12월 4일, 이번 주) 한 건이어도 '그때 올라온 글은 1건'이라고 답한다. 기간 없이 가장 새 글을 물은 것은 전처럼 공지 하나를 읽는다
      const askFact = env.listFields && env.listFields.keys.some(k => ['where', 'how', 'who', 'cost', 'docs', 'contact', 'core', 'team'].includes(k));
      if (docs.length >= 2 || (docs.length === 1 && rawL.window && !askFact)) {
        const cards = await env.buildCards(docs.slice(0, LIST_MAX), env.normQ);
        if (cards.length >= Math.min(2, docs.length)) {
          const out = composePosted(env, an, rawL, cards, docs.length + (rawL.more || 0));
          return Object.assign({}, res, { kind: 'found', answer: joinParts(out.parts), answerParts: out.parts, sourceIds: out.ids, cards, near: [], reader: Object.assign({ mode: 'posted' }, dbg || {}) });
        }
      } else if (docs.length === 1) only = docs;
    }
    // 0건인 날짜 범위 목록: 날짜 말고 다른 것(방법, 장소, 서류 등)을 물었을 때만 공지 하나를 찾아 답한다
    const factAsked = an.facets.some(f => f.key !== 'when' && f.key !== 'limit');
    if (emptyRange && !factAsked && !/방학/.test(env.rawQ)) return keep('날짜 범위 목록 0건');
    // 글이 올라온 때로 물은 질문에 그 기간 글이 없으면 '없어요'가 답이다. 남은 낱말('등록된'의 '등록')로 다른 날의 공지를 골라 답하지 않는다
    if (raw && raw.kind === 'list0' && an.P.post && !an.P.time && raw.window && !factAsked) return keep('게시일 목록 0건');

    // '장학금 언제 들어와'처럼 어느 장학금인지 말하지 않았으면 아무 장학금이나 골라 답하지 않는다
    if (an.payout && !env.again && an.groups.length && an.groups.every(g => g.aux || R_PAY_ONLY.test(g.label))) {
      const text = '장학금마다 들어오는 때가 달라요. 디딤돌장학금, 국가근로장학금처럼 이름을 함께 적어 주시면 그 공지에 적힌 지급 시기를 찾아볼게요.';
      return Object.assign({}, res, { kind: 'clarify', answer: text, answerParts: [{ tag: '', text }], sourceIds: [], cards: [], near: [], unpostedTarget: null, allClosedOnly: false, clarifyChoices: undefined, advisorContacts: [], reader: Object.assign({ mode: 'clarify' }, dbg || {}) });
    }
    // 2) 공지 하나를 골라 읽는다
    if (!an.groups.length && !only) return keep('주제 낱말 없음');
    let pk = pickPrimary(env, an, res, raw, only);
    if (termAsked && !termRef && !only && pk && !inAskedTerm(env, an, pk.top.d) && !res.unpostedTarget.past) {      // 물은 학기의 글이 있기는 해도 물은 일을 다룬 글이 아니면, 그 일을 다룬 지난 학기의 글을 고른다
      const ref = nearestPastTerm(env, an);
      if (ref) { termRef = ref; termAskedYs = { y: an.ys.y, sem: an.ys.sem }; an.ys = Object.assign({}, an.ys, { y: ref.y, sem: ref.sem, all: [ref.y], acad: null, half: null, ym: [], mon: null }); pk = pickPrimary(env, an, res, raw, only); }
    }
    if (dbg) dbg.next = [env.nextOnly, env.nextPart, env.nextWord].map(s => (s ? [...s].join(',') : ''));
    if (!pk) return keep('후보 없음');
    let top = pk.top;
    if (!env.pin) env.cands = pk.scored.slice(0, 8).map(x => ({ id: x.d.id, titleHit: x.titleHit, cover: x.cover }));   // 거절하거나 물은 줄이 없을 때 다시 볼 후보
    const sole = !only && !env.listZero && !env.oldName && top.titleHit <= 1 && env.heldPick !== top.d.id ? onlyInBody(env, an, pk.scored) : null;   // 제목이 두 낱말 넘게 맞은 글은 그대로 둔다
    if (sole) top = sole;
    // 목록 질문에서 접수 중인 공지를 찾지 못해 가까운 글 하나를 곁들일 때도 곁가지 글(○○ 공모전 STAFF 모집)은 고르지 않는다. 위에서 새 학기의 글로 바꿔 골랐으면 그 글을 쓴다
    if (env.listZero && !only) {
      const main = pk.scored.filter(x => !sideNotice(env, an, x.d));
      if (!main.length) return keep('곁가지 글뿐');
      pk.scored = main;
      if (sideNotice(env, an, top.d) || !laterTerm(env, top.d, main[0].d)) top = main[0];
    }
    if (termAsked && !inAskedTerm(env, an, top.d)) return keep('물은 학기의 공지가 아님');
    // 교내·교외로 좁혀 물었는데 접수 중인 공지가 없을 때 곁들이는 글: 주제가 똑같이 맞는 글 가운데 곧 열릴 글, 없으면 가장 최근에 끝난 글
    // (범위를 짚은 질문은 '교내 공모전'처럼 종류를 묻는 것이라 제목의 다른 낱말 수로 가까움을 따지지 않는다)
    if (env.listZero && env.scopeOnly && !only && top.st && top.st.state === 'closed') {
      const same = pk.scored.filter(x => x.titleHit >= top.titleHit && x.cover >= top.cover - 0.001 && top.s - x.s <= 0.25 && x.st && x.st.period && x.st.period.end);
      const up = same.filter(x => x.st.state === 'upcoming').sort((a, b) => String(a.st.period.start || a.st.period.end).localeCompare(String(b.st.period.start || b.st.period.end)))[0];
      const cl = same.filter(x => x.st.state === 'closed').sort((a, b) => String(b.st.period.end).localeCompare(String(a.st.period.end)))[0];
      if (up || cl) top = up || cl;
    }
    if (dbg && env.debugId) { const w = pk.scored.find(x => x.d.id === env.debugId); dbg.wanted = w ? (pk.scored.indexOf(w) + 1) + '위 ' + w.s.toFixed(3) + ' c' + w.cover.toFixed(2) + ' e' + w.extra.toFixed(2) + ' a' + w.adj.toFixed(2) + ' hit' + w.titleHit + ' per[' + w.per.map(v => v.toFixed(1)).join(',') + ']' : '후보에 없음'; }
    if (dbg) dbg.cands = pk.scored.slice(0, 6).map(x => x.d.id + ' ' + x.s.toFixed(3) + ' c' + x.cover.toFixed(2) + ' e' + x.extra.toFixed(2) + ' a' + x.adj.toFixed(2) + ' ' + ((x.st && x.st.state) || '-') + ' | ' + x.d.date + ' ' + String(x.d.title).slice(0, 44));
    if (!only) {
      // 드문 낱말 둘 이상이 한 공지에 함께 있으면 제목이 덜 맞아도 그 공지로 본다
      let rare = 0; an.groups.forEach((g, i) => { if (g.known && g.said && !g.aux && g.w >= 6 && top.per[i] >= 0.5) rare++; });
      const second = pk.scored.find(x => x !== top);
      const ok = env.heldPick === top.d.id || !!(env.nextOnly && env.nextOnly.has(top.d.id)) || !!(env.nextPart && env.nextPart.has(top.d.id)) || !!(env.nextWord && env.nextWord.has(top.d.id)) || (sole && top === sole) || (top.titleHit >= 1 && top.cover >= 0.45) || top.cover >= 0.6 || (rare >= 2 && top.cover >= 0.35 && (!second || top.s - second.s >= 0.04));
      if (!ok) return keep('확신 낮음 cover=' + top.cover.toFixed(2) + ' share=' + top.titleShare.toFixed(2));
      if (res.kind === 'clarify' && !(top.titleHit >= 1 && top.cover >= 0.6)) return keep('되묻기 유지');
      if (env.via === 'datelist' && res.kind === 'list' && breakKindOnly(env)) return keep('방학 동안 하는 것 목록');
      if (env.via === 'datelist' && !((top.titleHit >= 2 && (/방학|동계|하계|겨울|여름/.test(top.d.title) || top.cover >= 0.6)) || (emptyRange && factAsked && top.titleHit >= 1 && top.cover >= 0.6))) return keep('날짜 범위 목록');
      // 다른 대학 이름이 든 질문: 그 대학 이름이 제목에 든 우리 학교 공지(학점교류 등)가 있을 때만 답한다
      if (res.kind === 'external_univ') {
        const u = String(res.externalUniv || '').replace(/학교$/, '');
        if (!u || !String(top.d.title || '').replace(/\s+/g, '').includes(u.replace(/\s+/g, ''))) return keep('다른 대학 질문');
      }
      if (res.kind === 'refuse' && !(top.titleHit >= 2 && top.cover >= 0.6)) return keep('학교 밖 질문');
      if (contactQ && !(top.titleHit >= 2 && top.cover >= 0.6)) return keep('부서 연락처 질문');
      if (env.via === 'compare' && !(top.lit === 1 || (top.titleHit >= 3 && top.cover >= 0.9))) return keep('두 제도 비교');
    }
    if (env.listZero && !only && top.titleHit >= 2 && top.cover >= 0.8) env.listZero = null;
    const lead = (await env.buildCards([top.d], env.normQ))[0];
    if (!lead) return keep('카드 없음');
    const out = composeSingle(env, an, top.d, lead, dbg);
    const firstCard = (res.cards || [])[0];
    if (contactQ && !out.covered.includes('f:contact')) return keep('공지에 문의처 없음');
    // 본문을 읽지 못한 공지: 제목이 질문과 꼭 맞으면 다른 공지의 내용을 끌어오지 않고 읽지 못했다고 그대로 말한다
    const exact = (top.titleHit >= 2 && top.cover >= 0.9) || termAsked;   // 물은 학년도·학기의 공지를 찾았으면 '아직 안 올라왔다'는 답으로 돌아가지 않는다
    if (!only && !out.found && !exact && firstCard && (firstCard.kind === 'menu' || firstCard.id === lead.id)) return keep('읽은 내용 없음');
    // 홈페이지 메뉴로 답한 질문은 공지가 질문과 잘 맞거나 본문에서 항목을 찾았을 때만 바꾼다
    if (!only && firstCard && firstCard.kind === 'menu' && !(top.cover >= 0.8 || out.nBlocks > 0 || out.applyLike)) return keep('메뉴 답 유지');
    // 카드: 고른 공지를 맨 앞에, 나머지는 원래 순서(같은 글은 빼고)
    const key = env.info.tAll.get(lead.id);
    // 함께 보여 줄 공지는 질문의 주제 낱말이 제목에 든 것만 남긴다('교내' 같은 범위 낱말만 맞은 공지는 뺀다). 범위를 짚은 질문이면 그 범위의 공지만, 그 범위에 접수 중인 것이 없다고 답할 때는 고른 공지 하나만 둔다
    const topicTerms = []; for (const g of an.groups) if (g.known && g.said && !g.aux) for (const x of g.terms) if (x[1] >= 0.85 && x[0].length >= 2) topicTerms.push(x[0]);
    const onTopic = c => { if (c.kind === 'menu' || !topicTerms.length) return true; const t = env.info.tAll.get(c.id) || env.flat(c.title || ''); return topicTerms.some(w => t.includes(w)); };
    const inScope = c => { if (c.kind === 'menu' || !env.scopeOnly) return true; const d2 = env.agent.byId.get(c.id); return !d2 || scopeFits(env, env.scopeOnly, d2); };
    const rest = env.listZero ? [] : (res.cards || []).filter(c => c && c.id !== lead.id && !(c.kind !== 'menu' && env.info.tAll.get(c.id) === key) && onTopic(c) && inScope(c));
    const cards = [lead].concat(rest).slice(0, 4);
    env.readInfo = { id: top.d.id, covered: out.covered || [], labeled: out.labeled || [] };
    if (dbg) { dbg.mode = 'single'; dbg.id = top.d.id; }
    // 물은 학기의 글이 아직 없으면 그 말을 맨 앞에 두고 지난 글을 읽어 준다
    if (termRef) {
      out.parts = notYetParts(env, top.d, { next: termAskedYs, past: termOfDoc(env, top.d) || termRef }).concat(out.parts);
      env.termAsk = termAskedYs;
      return Object.assign({}, res, {
        kind: 'near', answer: joinParts(out.parts), answerParts: out.parts, sourceIds: out.ids, cards, near: [],
        allClosedOnly: false, clarifyChoices: undefined, reader: dbg || { mode: 'single', id: top.d.id },
      });
    }
    if (env.oldName && env.oldName.id === top.d.id) {
      out.parts.unshift({ tag: '오래된 공지', text: '최근 1년 사이에 올라온 공지에는 ‘' + env.oldName.name + '’ 이야기가 없어요. 아래는 ' + top.d.date.slice(0, 4) + '년 ' + +top.d.date.slice(5, 7) + '월에 올라온 글이라 지금과 다를 수 있어요.' });
      return Object.assign({}, res, {
        kind: 'near', answer: joinParts(out.parts), answerParts: out.parts, sourceIds: out.ids, cards, near: [],
        unpostedTarget: null, allClosedOnly: false, clarifyChoices: undefined, reader: dbg || { mode: 'single', id: top.d.id },
      });
    }
    if (env.roundRef) {
      const rr = env.roundRef, n = rr.ask.join('·') + '차', g = rr.got.join('·') + '차', ys = d => env.info.ys.get(d.id) || {}, tn = d => (ys(d).y && ys(d).sem ? termName(ys(d).y, ys(d).sem) + ' ' : '');
      let note = (rr.later ? tn(top.d) + n + ' 공지는 아직 올라오지 않았어요.' : n + ' 공지는 찾지 못했어요.');
      // 지난 학기의 같은 회차가 언제였는지 함께 알려 준다
      let st0 = null; if (rr.past && rr.later) { try { st0 = env.A.statusAt(rr.past, env.today, env.hm); } catch (_) { st0 = null; } }
      const p0 = st0 && st0.period && st0.period.role === 'apply' && (st0.period.start || st0.period.end) ? st0.period : null;
      const l0 = p0 ? cleanTag(String(p0.label || '')).replace(/^제?\d차\s*/, '') : '';
      if (p0) note += ' 지난 ' + tn(rr.past) + n + '는 ' + (/(?:기간|일정|일시|기한)$/.test(l0) && l0.length <= 20 ? l0 : '신청 기간') + '이 ' + env.A.periodText(p0, env.today) + '이었어요.';
      note += (rr.later ? ' 아래는 먼저 올라온 ' : ' 아래는 ') + g + ' 공지의 내용이에요.';
      const said = parseBody(top.d, env.info).lines.map(l => String(l).replace(/^[\s\-–—·•※*○●■□]+/, '').trim()).filter(l => l.length >= 8 && l.length <= 170 && !/(?:경우|하며|이며|하여|및|또는|[은는을를의에,])$/.test(l) && roundsOf(l).some(r => rr.ask.includes(r))).slice(0, 2);
      const head = [{ tag: rr.later ? '공지 아직 없음' : '다른 회차', text: note }];
      if (said.length) head.push({ tag: '이 공지에 적힌 ' + n, text: said.join(' / ') });
      out.parts.unshift(...head);
      return Object.assign({}, res, {
        kind: 'near', answer: joinParts(out.parts), answerParts: out.parts, sourceIds: p0 ? out.ids.concat(rr.past.id) : out.ids, cards, near: [],
        unpostedTarget: null, allClosedOnly: false, clarifyChoices: undefined, reader: dbg || { mode: 'single', id: top.d.id },
      });
    }
    // 질문이 짚은 날이나 기수의 글이 없으면 그렇다고 먼저 말한다
    if (env.markRef) {
      const k = env.markRef, text = k.kind === 'ord' ? (k.later ? k.what + ' 공지는 아직 올라오지 않았어요. 아래는 먼저 올라온 ' + k.got + ' 공지의 내용이에요.' : k.what + ' 공지는 찾지 못했어요. 아래는 ' + k.got + ' 공지의 내용이에요.') : k.what + ' 날짜의 공지는 찾지 못했어요. 아래는 같은 일을 알린 다른 날 공지의 내용이에요.';
      out.parts.unshift({ tag: k.later ? '공지 아직 없음' : '확인 안 됨', text });
      return Object.assign({}, res, { kind: 'near', answer: joinParts(out.parts), answerParts: out.parts, sourceIds: out.ids, cards, near: [], unpostedTarget: null, allClosedOnly: false, clarifyChoices: undefined, reader: dbg || { mode: 'single', id: top.d.id } });
    }
    return Object.assign({}, res, {
      kind: 'found', answer: joinParts(out.parts), answerParts: out.parts, sourceIds: out.ids, cards, near: [],
      unpostedTarget: null, allClosedOnly: false, clarifyChoices: undefined,
      reader: dbg || { mode: 'single', id: top.d.id },
    });
  }

  // ───────── 근거 확인: 답으로 고른 공지에 질문의 주제 낱말이 실제로 있는가 ─────────
  /* 붙여 쓴 글자만으로 맞추면 '학식'이 '입학식'에, '수영'이 '연수(영국)'에 맞는다.
   * 글을 토막(한글끼리, 영문·숫자끼리 이어진 덩어리)으로 나누고, 낱말이 토막 첫머리나 두 글자 뒤에서 시작할 때만 맞은 것으로 본다.
   * 토막을 건너 이어지는 맞춤('수강 신청'의 '수강신청', '접수기간 연장'의 '기간연장')은 앞 토막에 두 글자 이상 걸칠 때만 인정한다 */
  const R_PRE1 = /[재부미비총전본타각제매주휴복저고신구다무불최준반소가편]/;
  function spanText(KS, s) {
    const x0 = String(s == null ? '' : s).replace(R_FEFF, '');
    const x = (KS && KS.norm ? KS.norm(x0) : x0).toLowerCase();
    const f = [], st = [];
    let prev = 0;
    for (let i = 0; i < x.length; i++) {
      const c = x.charCodeAt(i);
      const k = (c >= 0xAC00 && c <= 0xD7A3) ? 1 : ((c >= 48 && c <= 57) || (c >= 97 && c <= 122)) ? 2 : 0;
      if (k) { st.push(k === prev ? 0 : prev ? 1 : 2); f.push(x[i]); }                       // 1은 다른 종류의 글자에 바로 붙은 첫머리('1주차'의 '주차'), 2는 띄어 쓴 첫머리
      prev = k;
    }
    return { f: f.join(''), st };
  }
  function wordIn(sp, term) {
    if (!sp || !term || term.length < 2) return false;
    const f = sp.f, st = sp.st, n = term.length;
    for (let i = f.indexOf(term); i >= 0; i = f.indexOf(term, i + 1)) {
      let s = i; while (s > 0 && !st[s]) s--;
      const off = i - s;
      let first = n; for (let k = i + 1; k < i + n; k++) if (st[k]) { first = k - i; break; }   // 다음 토막으로 넘어가기 전까지의 글자 수
      const startOk = off === 0 || off >= 2 || (off === 1 && R_PRE1.test(f[s]));
      if (startOk && (first === n || off === 0 || first >= 2)) return true;
    }
    return false;
  }
  /* 어느 공지에나 붙는 말: 맞아도 근거로 치지 않는다 */
  const GATE_GENERIC = /^(?:한국항공대학교|한국항공대|항공대학교|항공대|kau|학교|우리학교|본교|교내|학내|캠퍼스|대학교|대학|학생|재학생|학부생|근처|주변|주위|인근|이용|사용|운영|관련|프로그램|몇[가-힣]{1,3})$/;
  /* 이름말이 아닌 말(꾸밈말, 때를 나타내는 말, 가리키는 말): 공지에 없어도 빠진 것으로 치지 않는다 */
  const GATE_STOP = new Set(['들어', '번째', '첫번째', '올라온', '올린', '게시된', '등록된', '나온', '요금', '가격', '각각', '때문', '예전', '옛날', '얘기', '이야기', '공짜', '종류', '내용', '정보', '사항', '부분', '직접', '미리', '나중', '방금', '아까', '대충', '전부', '모두', '진짜', '정말', '완전', '엄청', '너무', '매우', '아주', '많이', '조금', '약간', '일단', '우선', '평소', '주로', '대체로', '거의', '별로', '절대', '반드시', '형식', '시점', '시기', '무렵', '당일', '전날', '다음날', '요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일', '일요일', '주중', '주말', '평일', '휴일', '오전', '오후', '아침', '저녁', '새벽', '본인', '자기', '우리', '저희', '사람', '친구', '학점당', '팀별', '인당', '개별', '각자', '전체', '일부', '나머지', '기타', '이것', '그것', '저것', '여기', '거기', '저기', '무엇', '누구', '어디', '언제', '얼마', '어느', '어떤', '무슨', '혹시', '만약', '만일', '그럼', '그러면', '근데', '그런데', '그리고', '그래서', '하지만', '또는', '혹은', '등등', '시작', '종료', '이후', '이전', '도중', '중간', '처음', '마지막', '실제', '사실', '결국', '원래', '그대로', '따로', '같이', '함께', '서로', '스스로', '혼자', '둘다', '하나', '아무', '어차피', '아마', '분명', '확실', '대신', '만큼', '정도', '경우', '동안', '사이']);
  /* 이름말 뒤에 붙는 말 */
  const R_NPART = /^(?:이|가|을|를|의|에|에서|에게|한테|께|로|으로|와|과|랑|이랑|도|만|까지|부터|보다|은|는|이나|이라도|라도|에도|에는|에서는|에서도|으로는|로는)$/;
  const R_NPART_SOFT = /^(?:도|만|는|은|까지|부터|이나|이라도|라도)$/;        // 풀이말 뒤에도 붙는 말
  const R_VSTEM_END = /[오주하되보가나내지리치기히이르우서사자타뀌꾸끼키피니두추쓰크느므프쁘트드그스즈츠워와여져혀려겨쳐해돼대래매배새재채캐태패깨때빼째]$/;
  /* 풀이말(동사, 형용사)이 바뀐 꼴로 끝나는 말 */
  const R_GATE_PRED = new RegExp('(?:' + [
    '[아어여야요죠까네데며러려돼되와워봐줘써쳐혀겨져씩들든던고서면게해나라다]',
    '(?:[아어여해겨려워와])[주준줄]', '(?:[아어여녀라]|나|들어|돌아|찾아)[오온올]', '(?:보|끝|지|꺼|빼|물어|알아|찾아|해|이겨)[내낸낼]',
    '(?:하|되|있|없|는|은|인|을|일|할|될|한|된|운|린|쓴|뀐|꾼|힌|긴|른|픈|쁜|싼|떤|던|릴|쓸|뀔|꿀|힐|를)지', '(?:하|되|있|없|이|아)니',
    '[한된는은운린쓴뀐꾼힌긴른픈쁜싼]', '(?:끝|지|떠|만|생겨|늘어|태어|일어)[난날]', '(?:마|겹|다|고|가르|끝마)[친칠]',
    '[어아워라러려져][진질]', '[할될을릴쓸뀔꿀힐를]', '[가-힣]{2}[하되]', '(?:나|들어|올라|내려|돌아)갈', '(?:어|아|해|가|와|여)볼',
  ].join('|') + ')$');
  function gateWords(env) {
    const out = [];
    for (const src of [env.askQ, env.rawQ]) for (const w of String(src || '').split(/[\s?!.,]+/)) { const f = env.flat(w); if (f && !out.includes(f)) out.push(f); }
    return out;
  }
  /* 질문에서 이름말로 쓰였다고 볼 근거가 있는가(뒤에 이름말에 붙는 말이 오거나, 풀이말 꼴이 아닌 채로 혼자 쓰임). 모르겠으면 아니라고 본다 */
  function nounLike(env, g, words) {
    const lab = g.label;
    if (!lab || lab.length < 2 || GATE_STOP.has(lab) || FACET_WORDS.has(lab) || /^\d/.test(lab)) return false;
    if (env.KS && env.KS.isPred && env.KS.isPred(lab)) return false;
    const w = words.find(x => x === lab) || words.find(x => x.startsWith(lab)) || words.find(x => x.includes(lab));
    if (!w) return false;
    const tail = w.slice(w.indexOf(lab) + lab.length);
    if (!tail) return !R_GATE_PRED.test(lab);
    if (!R_NPART.test(tail)) return false;
    if (tail === '는' && R_VSTEM_END.test(lab) && (!/가$/.test(lab) || env.KS.GA_TAIL.test(lab))) return false;   // '들어가는'은 풀이말, '절대평가는'은 이름말
    if (R_NPART_SOFT.test(tail) && R_GATE_PRED.test(lab)) return false;
    return true;
  }
  const U_MISS = 6.0, U_BODY = 4.0, SPEC_MIN = 2.5, KNOWN_MISS_MIN = 4.0;
  /* 이름말 뒤에 붙어 풀이말을 만드는 끝: '장소인지', '가능한지', '신청할', '모집중' */
  const R_GATE_COPULA = /(?:인지|이고|이며|이라|이야|이니|중인지|중이야|중인|중|한지|하는지|할지|하는|하고|하면|해서|해야|했던|하게|인|일|한|할|함|해|하|되)$/;
  /* '-ㄴ다', '-었다'로 끝난 풀이말: '한다고 (들었는데)', '뽑는다던데', '열린다는'. 뒤에 이어 주는 끝이 붙었거나 '하다, 되다, 있다, 없다'가 혼자 쓰인 경우만 본다 */
  const R_DECL_TAIL = /^(?:고|구|는데|던데|며|면서|길래|니까|지만|더라|더니|는|던|네|니|면|고요|구요)$/;
  const R_LIGHT_VERB = /^(?:한다|된다|했다|됐다|있다|없다)$/;
  function declarative(label, tail) {
    if (!/다$/.test(label) || label.length < 2) return false;
    const p = label.charCodeAt(label.length - 2) - 0xAC00;
    const nFinal = p >= 0 && p <= 11171 && (p % 28) === 4;             // 받침 ㄴ: 한다, 된다, 뽑는다, 열린다
    if (!nFinal && !/[했됐였었았있없]다$/.test(label)) return false;
    return tail ? R_DECL_TAIL.test(tail) : R_LIGHT_VERB.test(label);
  }
  /* 돈을 묻는 말의 갈래: 내는 돈, 받는 상금, 일한 값, 지원받는 돈, 돌려받는 돈. 갈래가 다르면 같은 항목이 아니다('참가비'를 물었는데 '시상'을 답함) */
  const COST_KINDS = [/비용|요금|가격|참가비|수강료|응시료|등록비|등록금|회비|관비|사용료|납부|입금|수수료|보증금/, /상금|시상|포상|부상/, /시급|급여|수당|임금|보수/, /지원금|장학|혜택|지원/, /환불|반환|환급/];
  /* 질문의 낱말이 물은 값의 이름('정원', '발표', '평점 기준'의 '평점')이고, 답 읽기 계층이 그 종류의 항목을 공지에서 찾아 답했는가.
   * 공지는 같은 것을 다른 이름으로 적는다(정원 ↔ 모집 인원, 결과 발표 ↔ 선발 결과 안내). 그 값이 답에 있으면 이름이 달라도 빠진 것이 아니다.
   * 날짜와 방법은 어느 공지에나 있는 넓은 종류라 근거로 삼지 않는다 */
  function facetAnswered(env, an, ri, word) {
    if (!ri || !word || word.length < 2) return false;
    const cov = new Set(ri.covered || []);
    const rawQ = String(env.rawQ || '');
    for (const f of an.facets) {
      const key = String(f.key).split(':')[0];
      if (key === 'limit' || key === 'when' || key === 'how') continue;
      const m = f.q ? rawQ.match(f.q) : null;
      const isName = (f.label && f.label.test(word)) || (m && env.flat(m[0]).includes(word));
      if (!isName) continue;
      if (key === 'cost') {
        const kinds = COST_KINDS.filter(re => re.test(word));
        const labs = (ri.labeled || []).filter(x => x.k === 'f:cost').map(x => String(x.label || ''));
        if (kinds.length && labs.some(l => kinds.some(re => re.test(l)))) return true;
        continue;
      }
      if (cov.has('f:' + f.key)) return true;
    }
    return false;
  }
  /* 어느 제목에도 없는 이름말('상대평가')로 물었을 때, 물은 이름말이 하나도 빠짐없이 든 최근 두 해 안의 공지가 하나뿐이면 그 공지를 물은 것이다.
   * 제목의 다른 낱말만 맞은 글을 고르면 그 이름말이 없어 답하지 못한다. 그보다 앞서 같은 일을 다룬 옛 글은 견주지 않는다 */
  function onlyInBody(env, an, scored) {
    const words = gateWords(env), nouns = [];
    an.groups.forEach((g, i) => { if (g.said && !g.aux && (g.known || nounLike(env, g, words))) nouns.push([g, i]); });
    if (!nouns.some(([g]) => !g.known && g.label.length >= 3)) return null;
    let hits = scored.filter(x => env.T - dnumOf(x.d.date) <= 730 && nouns.every(([, i]) => x.per[i] >= 0.5));
    if (nouns.length < 2) {                                            // 이름말 하나로 수를 물었으면('A학점은 몇 퍼센트까지 줘') 그 말과 그 수가 한 줄에 적힌 글만 본다
      const vf = an.facets.filter(f => /^qty:/.test(f.key)), lab = nouns[0][0].terms.map(x => x[0]);
      hits = hits.filter(x => String(x.d.body || '').split('\n').some(l => vf.some(f => f.line.test(l)) && lab.some(t => env.flat(l).includes(t))));
    }
    return hits.length === 1 ? hits[0] : null;
  }
  /* 제목에는 없고 본문의 한 항목으로만 적힌 것을 물은 질문('재수강은 몇 번까지 가능해', '즐겨찾기 기능은 언제부터 써').
   * 물은 이름말이 모두 들고 물은 종류의 값(횟수, 날짜, 학점)도 함께 적힌 항목을 최근 공지의 본문에서 찾는다 */
  const VALUE_ASKS = new Set(['times', 'credit', 'qty', 'count', 'cost', 'clock', 'dow', 'when', 'span']);
  const R_TIMES_VALUE = /\d+\s*(?:회(?!차)|번(?![호째길]))|[한두세네]\s*번|제한\s*없/;
  /* 어느 공지에나 있는 칸 이름과 신분, 갈래를 나타내는 말. 이것만으로는 어느 글을 묻는지 알 수 없다 */
  const R_FIELD_WORD = /^(?:제목|이름|성명|담당자?|문의처?|연락처?|부서|출처|예외|작품|질문|내역|기준일?|우선|찾아|평균|검색|내용|사항|구분|비고|항목|번호|파일|양식|주소|위치|링크|누구|친구|답변?|대답|확인|결과|조회|점수|학점|등급|대상자?|기타|추가|변경|수정|선발|선정|외부|대외|교외|국내|해외|온라인|오프라인|오전|오후|재학생?|휴학생?|신입생|편입생|졸업생|졸업예정자?|대학원생?|유학생|외국인|교직원|직원|교수님?|학년|학과|학부|전공|사무실|과목|수업|강의|시험|공모전|장학금|특강|행사|교육|대회|해당|중인|날인)$/;
  const bodyMemo = new WeakMap();
  const flatBody = (env, d) => { let v = bodyMemo.get(d); if (v === undefined) { v = env.flat(d.body || ''); bodyMemo.set(d, v); } return v; };
  function askedNames(env, an) {
    const words = gateWords(env);
    const all = an.groups.filter(g => g.said && !g.aux && !GATE_GENERIC.test(g.label) && !GATE_STOP.has(g.label) && !FACET_WORDS.has(g.label) && (g.known || nounLike(env, g, words)));
    const syn = g => { const c = ACT_SYN.find(x => x.includes(g.label) && x.length <= 3); return g.terms.filter(x => x[1] >= 0.85 && x[0].length >= 2).map(x => x[0]).concat(c || []); };
    // '총학생회장', '학생회비'처럼 아는 낱말 뒤에 한 글자가 더 붙은 말은 그 온 낱말로 찾는다
    const whole = g => { const qw = words.find(x => x.startsWith(g.label)) || ''; let f = qw; for (let k = 0; k < 2; k++) { const c = f.replace(R_GATE_JOSA, ''); if (c !== f && c.length >= g.label.length) f = c; else break; } return f.length === g.label.length + 1 && !R_GATE_PRED.test(f) && !/[하되할한해했된될돼됐됨함시중때뒤후전용별들]$/.test(f) ? f : ''; };
    const G = all.map(g => ({ ts: whole(g) ? [whole(g)] : syn(g), rare: (!g.known || g.w >= 5) && !R_FIELD_WORD.test(g.label), field: R_FIELD_WORD.test(g.label) }));
    const vf = an.facets.filter(f => VALUE_ASKS.has(String(f.key).split(':')[0])).map(f => ({ f, need: f.key === 'times' ? R_TIMES_VALUE : f.value || FACET_VALUE[f.key] })).filter(x => x.need);
    return { G, vf };
  }
  const R_PLACE_TOLD = /\d\s*(?:호|층)|[가-힣](?:관|실|센터|강당|로비|운동장|광장|창구|사무실|캠퍼스)(?![가-힣]{2})|홈페이지|시스템|메일|구글\s*폼|우편|방문/;
  const R_WHEN_FIELD = /일시|기간|일정|시간|날짜|일자|기한|운영|신청|접수|모집|행사|교육|활동|진행|시험|근무|대상|장소|상세|세부/g;
  const R_LINE_GOES_ON = /[,，]$|[가-힣](?:며|고|는|은|을|를|의|에|로|가|와|과|및|한|할|된|될|여|서)$/;
  /* 드문 이름말은 낱말의 첫머리에서만 맞은 것으로 본다('예비군대원'의 '군대', '창업카페'의 '카페'는 다른 말이다) */
  const opensWith = (sp, t) => { for (let i = sp.f.indexOf(t); i >= 0; i = sp.f.indexOf(t, i + 1)) if (sp.st[i]) return true; return false; };
  const saysOne = (sp, g) => g.ts.some(t => (g.rare ? opensWith(sp, t) : wordIn(sp, t)));
  /* 지금 답이 물은 것을 이미 말하고 있는가: 드문 이름말이 제목이나 답에 모두 있고 물은 종류의 값도 답에 있다 */
  function toldInAnswer(env, ask, out) {
    const d = out && out.kind === 'found' && Array.isArray(out.sourceIds) && out.sourceIds.length ? env.agent.byId.get(out.sourceIds[0]) : null;
    if (!d) return false;
    // 고른 글을 지킬지 볼 때는 붙여 쓴 말 속에 든 것도 맞은 것으로 본다('한국강소기업'의 '강소기업')
    const has = (s, g) => g.ts.some(t => s.includes(t)), flat = env.flat;
    const T = flat(d.title), rare = ask.G.filter(g => g.rare), whole = rare.every(g => has(T, g));
    const told = (out.answerParts || []).filter(p => p && !/^(?:출처|참고|확인 필요|날짜 확인)$/.test(p.tag || '')).map(p => ({ s: flat((p.tag || '') + ' ' + p.text), text: p.text, tag: p.tag }));
    if (!rare.every(g => has(T, g) || told.some(p => has(p.s, g)))) return false;
    // 물은 이름말 하나가 그 공지 어디에도 없으면 다른 일을 다룬 글일 수 있다
    { const B = flatBody(env, d); if (!ask.G.every(g => g.field || has(B, g) || has(T, g))) return false; }
    return ask.vf.every(x => told.some(p => x.need.test(p.text) && (p.tag || whole) && (whole || rare.some(g => has(p.s, g)) || (x.f.label && x.f.label.test(p.tag || '')))));
  }
  function itemInBody(env, an, ask, weak) {
    const { G, vf } = ask, flat = env.flat, ys = an.ys || {}, KS = env.KS;
    const rare = G.filter(g => g.rare);
    if (!rare.length) return null;
    const docs = [];
    for (const d of env.agent.docs || []) {
      if (!d || !d.hb || !d.date || d.date > env.today || (an.board && d.board !== an.board)) continue;
      const dy = env.info.ys.get(d.id) || {};
      if (ys.y && ys.sem ? !sameTerm(dy, ys) : ys.y ? !(dy.y === ys.y || (!dy.y && d.date.startsWith(String(ys.y)))) : env.T - dnumOf(d.date) > 400) continue;
      if (!ys.y && ys.sem && dy.sem && dy.sem !== ys.sem) continue;   // 해 없이 학기만 말한 질문: 제목의 학기가 다른 글은 뺀다
      if (R_AUDIENCE.test(d.title || '') && !/재학생|학부/.test(d.title || '') && !R_AUDIENCE.test(env.rawQ)) continue;
      if (awayNotice(env, d)) continue;
      const T = env.info.tAll.get(d.id) || '', B = flatBody(env, d);
      if (G.every(g => g.ts.some(t => B.includes(t) || T.includes(t)))) docs.push(d);
    }
    if (!docs.length) return null;
    docs.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    let best = null;
    const homes = new Set();
    for (const d of docs.slice(0, 40)) {
      const parsed = parseBody(d, env.info), T = spanText(KS, cleanTitle(d.title));
      // 물은 이름말이 제목에 든 공지는 그 일을 다룬 글이다('신입생도 장바구니 신청' → 수강신청 안내가 수강지도상담 안내보다 먼저)
      const base = -recencyPenalty(env.T - dnumOf(d.date)) * 2 - (BOARD_ORDER.indexOf(d.board) > 1 ? 0.6 : 0) + (G.some(g => saysOne(T, g)) ? 1.5 : 0);
      let mine = 0, all = null;
      const inAll = g => { all = all || spanText(KS, String(d.title || '') + '\n' + d.body); return saysOne(all, g); };
      for (const it of parsed.items.concat(parsed.paras)) {
        if (it.cap || it.end - it.i > 8) continue;
        const lines = it.kind === 'para' ? [it.value] : parsed.lines.slice(it.i, it.end), raw = lines.join('\n'), fr = flat(raw);
        if (!rare.some(g => g.ts.some(t => fr.includes(t)))) continue;
        const L = spanText(KS, it.label), R = spanText(KS, raw);
        let above = ''; for (let a = it.parent; a; a = a.parent) above += '\n' + a.label;
        // '수강(장바구니) 신청 : 8. 6. ~' 바로 아래에 딸린 '- 사이버과목 대상' 줄은 그 위 줄의 이름과 날짜를 따른다
        let up = null;
        if (!it.label) for (let k = it.i - 1; k >= 0 && k >= it.i - 6; k--) { const y = parsed.at.get(k); if (!y || !y.label || !y.value) continue; if (y.parent === it.parent) up = y; break; }
        if (up) above += '\n' + up.label;
        const A = spanText(KS, above);
        let v = base, near = 0, ok = true, at = it.i, far = 0;
        for (const g of G) {
          const w = g.rare ? 1 : 0.5;
          if (saysOne(L, g)) { v += 3 * w; if (g.rare) near = 2; } else if (saysOne(R, g)) { v += 1.8 * w; if (g.rare) near = Math.max(near, 1); }
          else if (saysOne(A, g)) v += 1.4 * w; else if (saysOne(T, g)) v += 0.6 * w; else if (!vf.length && inAll(g)) far++; else { ok = false; break; }
        }
        if (!ok || !near || (far && near < 2)) continue;
        // 물은 값은 이름말이 적힌 이름표에 딸렸거나 이름말과 같은 줄에 있어야 한다('운영 일시 : 9. 21. ~' 아래의 '중간고사 기간 제외'는 중간고사 날짜가 아니다)
        const segs = [...new Set(lines.concat(it.value).flatMap(l => String(l || '').split(/\s\/\s/)))];
        for (let k = 0; k + 1 < lines.length; k++) if (R_LINE_GOES_ON.test(lines[k].trim())) segs.push(lines[k].trim() + ' ' + lines[k + 1].trim());   // 다음 줄로 이어지는 문장은 한 줄로 본다
        // 값을 묻지 않은 질문은 물은 말이 이름표에 없으면 한 줄 안에 모두 있어야 한다
        if (!vf.length && near < 2 && !segs.some(l => { const x = spanText(KS, l); return G.every(g => saysOne(x, g) || saysOne(A, g) || saysOne(T, g)); })) continue;
        const lined = x => segs.some(l => x.need.test(l) && (near === 2 || rare.some(g => saysOne(spanText(KS, l), g))));
        let miss = false;
        for (const x of vf) {
          // '본수강신청 : 8. 14. ~'처럼 일의 이름이 붙은 날짜 줄은 아래에 딸린 줄의 날짜이기도 하다
          if (lined(x) || (it.label && x.f.key === 'when' && it.label.replace(R_WHEN_FIELD, '').replace(/[^가-힣a-z]/gi, '').length >= 2 && x.need.test(String(it.value || '').split(/\s\/\s/)[0]))) { v += x.f.label && x.f.label.test(it.label) ? 2 : 1; continue; }
          if (up && (x.f.key === 'when' || x.f.key === 'clock') && x.need.test(up.value)) { v -= 0.5; at = up.i; continue; }
          miss = true; break;
        }
        // 값이 없어도 이름표가 물은 말을 두 가지 넘게 그대로 담고 있으면, 달리 찾은 답이 없을 때 그 항목을 보여 준다
        if (miss) { if (!weak || G.filter(g => saysOne(L, g)).length < 2 || !G.every(g => saysOne(L, g) || saysOne(R, g))) continue; v -= 2; }
        if (!vf.length && G.length < 2 && (near < 2 || L.f.length > Math.max(...G[0].ts.map(t => t.length)) + 8)) continue;
        if (up && rare.some(g => !saysOne(R, g) && saysOne(spanText(KS, up.label), g))) at = up.i;
        // 어디냐고 물었으면 그 항목에 곳이나 길(층·호, 건물, 홈페이지, 메일)이 적혀 있어야 한다
        if (!vf.length && an.facets.some(f => f.key === 'where') && !R_PLACE_TOLD.test(raw)) continue;
        mine++;
        if (!best || v > best.v) best = { d, i: it.i, at, v, near, far, text: it.value || it.label };
      }
      if (mine) homes.add(coreTitle(d.title));
    }
    if (env.debug) env.bodyHomes = [...homes].join('·');
    // 여러 갈래의 공지에 두루 적힌 말이면 어느 글을 묻는지 알 수 없다
    if (best && (homes.size > 3 || (best.far && homes.size > 2))) return null;
    return best;
  }
  /* 질문의 낱말에서 뒤에 붙은 말을 뗀 꼴: '동아리방은' → '동아리방' */
  const R_GATE_JOSA = /(?:에서는|에서도|으로는|에서|에게|한테|으로|이랑|까지|부터|보다|이나|라도|에는|에도|로는|은|는|이|가|을|를|의|에|로|와|과|랑|도|만)$/;
  /* 본문에 그 말이 이름표나 소제목으로 적혀 있는가('성적증명서 출력일 : …') */
  function namedLine(env, d, word) {
    return String(d.body || '').split('\n').some(l => { const m = l.match(/^[^:：|]{2,40}(?=[:：|])/) || (l.trim().length <= 16 ? [l] : null); return !!m && env.flat(m[0]).includes(word); });
  }
  const R_GATE_COMMON = /^(?:학과|학부|전공|대학|학년|학기|과목|센터|교육|신청|필수|선택|일반|공지|안내|사업|행사|프로그램|과정|학생|활동|지원|모집)$/;
  function groundCheck(env, an, d, more) {
    const KS = env.KS, AL = env.alias || {};
    const all = [d].concat(more || []);
    const tSp = spanText(KS, all.map(x => cleanTitle(x.title) + ' / ' + (AL['n' + x.seq] || AL[x.id] || '')).join(' / '));
    const extra = [];
    for (const x of all) extra.push(x.body, typeof x.ocr === 'string' ? x.ocr : '', env.kwOf ? env.kwOf(x) : '', Array.isArray(x.att) ? x.att.map(a => (a && (a.name || a.n)) || (typeof a === 'string' ? a : '')).join(' ') : '');
    const bSp = spanText(KS, extra.join('\n'));
    const inDoc = t => wordIn(tSp, t) || wordIn(bSp, t);
    const words = gateWords(env);
    const seasonQ = !!(an.ys && (an.ys.sem === 'W' || an.ys.sem === 'S'));
    const hit = [], miss = [], soft = [];
    let hitW = 0, missW = 0, partW = 0, spec = 0, titleHits = 0;
    const hitTerms = [];
    const rows = [];
    for (const g of an.groups) {
      if (g.aux || !g.said || GATE_GENERIC.test(g.label) || GATE_STOP.has(g.label)) continue;
      { const cp = g.label.replace(R_GATE_COPULA, ''); if (cp !== g.label && cp.length >= 2 && (GATE_GENERIC.test(cp) || GATE_STOP.has(cp) || FACET_WORDS.has(cp))) continue; }
      const ts = g.terms.filter(x => x[1] >= 0.6 && x[0].length >= 2).map(x => x[0]);
      if (!ts.length) continue;
      // 질문에서 이 묶음을 만든 낱말(붙은 말을 뗀 꼴). 한글로 옮겨 적은 말은 원래 철자로도 찾는다('아이엘츠' → ielts)
      const qw = words.find(x => x === g.label) || words.find(x => x.startsWith(g.label)) || words.find(x => x.includes(g.label)) || '';
      let full = qw; for (let k = 0; k < 2; k++) { const c = full.replace(R_GATE_JOSA, ''); if (c !== full && c.length >= 2 && c.length >= g.label.length) full = c; else break; }
      // 낱말과 뒤에 붙은 말에 걸쳐 생긴 묶음('공모전과'의 '전과')은 질문에 없는 말이다
      if (qw && qw !== g.label && qw.includes(g.label) && !full.includes(g.label)) { soft.push(g.label); continue; }
      // 풀이말로 쓰인 말('한다고 들었는데'의 '한다')은 주제가 아니다
      if (qw && qw.includes(g.label) && declarative(g.label, qw.slice(qw.indexOf(g.label) + g.label.length))) { soft.push(g.label); continue; }
      if (qw && qw.startsWith(g.label) && (R_TOPIC_DO.test(qw) || R_TOPIC_PAST.test(qw))) { soft.push(g.label); continue; }   // '준비할 거', '놓친 신청'
      // '○○중'(방학중, 수강중)은 그런 상태나 때를 말한다. 앞말이 공지에 있으면 맞은 것으로, 없어도 빠진 것으로 치지 않는다
      const stateStem = /^[가-힣]{2,}중$/.test(g.label) ? g.label.slice(0, -1) : '';
      if (stateStem && !ts.includes(stateStem)) ts.push(stateStem);
      for (const k in TRANSLIT) if ((qw && qw.includes(k)) || (g.lit || []).some(x => x.includes(k))) { if (!ts.includes(TRANSLIT[k])) ts.push(TRANSLIT[k]); if (!ts.includes(k)) ts.push(k); }
      // 영문·숫자로 쓴 낱말의 토막만 묶음이 된 경우('atm'의 'at')는 온 낱말로 찾는다
      const latin = /^[a-z0-9]+$/.test(full) && full !== g.label && full.includes(g.label) && /^[a-z0-9]+$/.test(g.label);
      // 계절 낱말뿐인 묶음은 고를 때 약하게 봤지만(학기 맞춤에서 따로 따지므로) 여기서는 원래 무게로 센다
      const gw = (seasonQ && g.known && g.terms.every(x => R_SEASON.test(x[0]))) ? g.w / 0.35 : g.w;
      rows.push({ g, gw, ts: latin ? [full] : ts, qw, full, latin, state: !!stateStem, wt: g.known ? 1 : (g.w / 0.3), show: latin ? full : ((g.lit && g.lit[0]) || g.label) });
    }
    for (const r of rows) {
      const g = r.g;
      // '창업캠프'가 공지의 '창업'만으로 맞은 것처럼 보일 때: 그 '창업'은 다른 묶음으로 이미 세었으므로 두 번 세지 않는다
      const own = r.ts.filter(t => !(t.length < g.label.length && g.label.includes(t) && rows.some(o => o !== r && (o.g.label === t || (o.g.lit || []).includes(t)))));
      r.partOnly = own.length > 0 && own.length < r.ts.length && !own.some(t => wordIn(tSp, t) || wordIn(bSp, t));
      // 제목에 없는 긴 이름('항공우주공학과')이 '학과' 같은 흔한 조각으로만 맞은 것은 맞은 것이 아니다. 이름 전체나 그 이름을 가르는 조각이 있어야 한다
      if (!g.known && !r.partOnly && g.label.length >= 4 && r.ts.length > 1) { const tell = r.ts.filter(t => !R_GATE_COMMON.test(t)); if (tell.length && tell.length < r.ts.length && !tell.some(t => wordIn(tSp, t) || wordIn(bSp, t))) r.partOnly = true; }
      const inT = !r.partOnly && r.ts.some(t => wordIn(tSp, t));
      const inB = !r.partOnly && !inT && r.ts.some(t => wordIn(bSp, t));
      r.hit = inT || inB; r.inT = inT;
      if (r.hit) for (const t of r.ts) hitTerms.push(t);
    }
    for (const r of rows) {
      const g = r.g;
      if (r.hit) {
        let w = g.known ? r.gw : U_BODY * r.wt;
        if (w >= SPEC_MIN) spec++;
        if (r.inT) titleHits++;
        // 낱말 뒤에 한 글자가 더 붙은 말('동아리방', '학생회비')로 물었는데 공지에는 앞 낱말만 있으면 반만 맞은 것이다
        const rest = (r.full && r.full.startsWith(g.label)) ? r.full.slice(g.label.length) : '';
        if (rest.length === 1 && /[가-힣]/.test(rest) && !R_GATE_PRED.test(r.full) && !r.ts.some(t => inDoc(r.full.replace(g.label, t)))) {
          w *= 0.5; partW += U_MISS * 0.5; miss.push({ label: r.full, show: r.full, w: U_MISS * 0.5, known: false, part: true });
        }
        hitW += w * (r.inT ? 1 : 0.8);
        hit.push(g.label + (r.inT ? '' : '(본문)'));
        continue;
      }
      if (r.latin) { missW += U_MISS; miss.push({ label: r.full, show: r.full, w: U_MISS, known: false }); continue; }
      if (r.partOnly) { soft.push(g.label); continue; }
      if (r.state) { soft.push(g.label); continue; }
      if (g.known) {
        if (r.gw >= KNOWN_MISS_MIN) { missW += r.gw; miss.push({ label: g.label, show: r.show, w: r.gw, known: true }); } else soft.push(g.label);
        continue;
      }
      if (!nounLike(env, g, words)) { soft.push(g.label); continue; }
      // 붙여 쓴 말('스키캠프') 안에 이미 맞은 낱말('캠프')이 들어 있으면 남은 말('스키')이 공지에 있는지 본다
      let w = U_MISS * r.wt;
      const inner = hitTerms.find(t => t.length >= 2 && g.label.length - t.length >= 2 && (g.label.startsWith(t) || g.label.endsWith(t)));
      if (inner) {
        const rem = g.label.startsWith(inner) ? g.label.slice(inner.length) : g.label.slice(0, g.label.length - inner.length);
        if (inDoc(rem)) { soft.push(g.label); continue; }
        w = U_MISS;
      }
      missW += w; miss.push({ label: g.label, show: r.show, w, known: false });
    }
    // 어느 제목에도 없는 말('졸업유예')의 날짜나 방법을 물었으면, 그 말의 뒷부분이 제목이나 이름표에 있어야 그 일을 다룬 공지다. 본문에 스쳐 지나가는 것으로는 모자란다
    if (an.facets.some(f => f.key === 'when' || f.key === 'how')) for (const t of (an.tails || [])) {
      if (rows.some(r => r.g.label === t.tail || r.ts.includes(t.tail))) continue;
      if ((t.pay ? all.some(x => env.flat(cleanTitle(x.title)).includes(t.tail)) : wordIn(tSp, t.tail)) || all.some(x => namedLine(env, x, t.tail))) { hit.push(t.whole); hitW += t.w; }
      else { missW += t.w; miss.push({ label: t.tail, show: t.whole, w: t.w, known: true, tail: true, pay: !!t.pay }); }
    }
    return { hit, miss, soft, hitW, missW, partW, spec, titleHits };
  }
  /* '참가비가 얼마야', '심사위원이 누구야'처럼 어떤 값 하나를 물은 질문에서 그 값의 이름 */
  const R_ASKED_NOUN = /([가-힣a-z0-9]{2,})\s+(?:얼마나?|뭐|뭘|뭔|무엇|누구|어디|언제|몇\s*[가-힣]{1,3}|어떻게)[가-힣]{0,6}(?:\s+(?:돼|되나요?|되니|됩니까|해|하나요?|합니까|줘|주나요?|있어|있나요?|나와|나오나요?))?\s*[?？]?\s*$/;
  /* '주차 가능해?', '점심 줘?', '셔틀버스 있어?', '대리 수령 돼?'처럼 어떤 것이 되는지, 있는지, 주는지를 물은 질문에서 그 이름.
   * 이름과 끝말 사이에 '제공, 지급, 인정, 신청' 같은 말이 끼면 그 앞말이 물은 것이다 */
  const YN_MID = '제공|지급|지원|인정|적용|허용|포함|필요|필수|준비|운영|진행|신청|접수|제출|이용|사용|참가|참여|수령|예약|등록|발급|시청';
  const R_ASKED_YN = new RegExp('(?:^|\\s)([가-힣a-z0-9]{2,}?)(?:은|는|이|가|도|을|를|로|으로)?\\s*(?:(?:' + YN_MID + ')(?:이|가|은|는|도|을|를)?\\s*)?'
    + '(?:가능|되나|되니|되는|되면|되요|됩니|될까|돼|있|없|줘|주나|주니|주는|주시|줍니|줄까|제공|지급|지원|인정|적용|허용|포함|필요|필수|준비|나와|나오|나옵|나올|챙겨|챙기|가져|들고|들어\\s*(?:줘|주|가|있)|봐|보나|봅니|받아|받나|받을|해\\s*줘|해\\s*주|해야|하나|합니까|해|해요)[가-힣\\s]{0,10}$');
  /* 공지마다 달리 적는 것들. 앞은 같은 것을 부르는 이름들, 뒤는 그 이름이 없어도 답이 될 수 있는 말(이름표가 붙었거나 준다, 된다고 적힌 줄에 있을 때만 본다) */
  const SAME_THING = [
    ['점심 중식 석식 저녁 식사 오찬 만찬 밥 조식', '식비 도시락 식권 뷔페 아침밥 다과'], ['간식 다과 음료', '커피 케이터링 도시락'], ['숙소 숙박 숙식', '기숙사 생활관 호텔 리조트 박'],
    ['교통비 차비 여비 항공료', '교통 항공권 왕복 유류비 버스'], ['셔틀버스 셔틀 통학버스', '버스 배차'], ['주차 주차장 주차권', ''], ['학점 학점인정', ''], ['환불 환급 반환', ''], ['취소 철회 포기', '취소원'],
    ['기념품 경품 선물 굿즈 사은품 상품권 기프티콘', '증정 부상 추첨'], ['녹화본 녹화 다시보기 vod', ''], ['수료증 이수증 인증서', '확인서 증명서'], ['신분증 학생증', '신분'], ['상장 표창 표창장', '시상 상금 수상 부상'],
    ['봉사시간 봉사', '1365 vms'], ['온라인 비대면 줌 zoom 웨비나', '구글폼 홈페이지 이메일 메일 링크 시스템 http 사이트 qr 포털'], ['오프라인 대면 현장', '방문 장소 강의실'], ['방문 직접방문', '창구 사무실 현장'], ['우편 등기 택배', ''],
    ['복장 의상 드레스코드 옷', '착용 정장'], ['준비물 지참', '준비 신분증'], ['노트북 컴퓨터 랩탑 태블릿', 'pc'], ['통역 번역', ''], ['보험', '상해'], ['추천서', '추천'], ['자기소개서 자소서', '소개서'], ['면접 인터뷰', '면담'],
    ['대리 위임 대리인', '대신'], ['중복', '동시 이중 1인 타팀 제한'], ['외국인 유학생', '국적 외국'], ['휴학생', '휴학'], ['졸업생', '졸업'], ['대학원생', '대학원 석사 박사'], ['신입생', '신입 신편입 1학년'], ['편입생', '편입'],
    ['졸업예정자', '졸업예정 졸업'], ['교직원 직원', '교원 교수'], ['일반인 시민', '국민 누구나'], ['고등학생', '고교 고등'], ['동아리 학회 소모임', ''], ['마일리지 포인트', ''], ['장학금', '장학 지원금'], ['수당 시급 급여 활동비 인건비', '임금'],
    ['인턴 인턴십', '현장실습'], ['계약서', '계약 협약'], ['증빙 증빙서류', '증명 서류'], ['연장', '추가 재모집 변경'], ['재시험 추가시험 재응시', ''], ['주말 토요일 일요일', ''], ['카드 신용카드 체크카드', '결제'], ['분할 분납 할부', ''],
  ].map(x => x.map(y => (y ? y.split(' ') : [])));
  const R_ACT_ASK = /^(?:신청|접수|제출|지원|참가|참여|등록|응모|모집|선발|발표|결과|마감|시작|종료|진행|운영|개최|이용|사용|확인|조회|문의|안내|공지|공고|행사|대회|공모전|프로그램|교육|강의|수업|과목|교과목|일정|기간|방법|서류|자격|대상|혜택|내용|주제|분야|부문|학교|학생|사람|이거|그거|저거|이번|다음|저번|지난번|추가|정보|자료|파일|양식|첨부|첨부파일|공유|가능|필요|상관|문제|괜찮|제한|조건|기준|이유|차이|종류|경우|계획|예정|도움|답변|설명|소개|부탁|취지|목적|의미|관심|생각|궁금|방식|형태|형식|절차|단계|과정|순서|활동|사업|제도|규정|제목|이름|부서|담당|담당자|관련|나머지|전부|여러|각각|언제든|누구나|아직|이제|이미|벌써|계속|다시|바로|그냥|혼자|따로|같이|직접|미리|먼저|나중|늦게|일찍|빨리|전체|모두|무엇|무슨|어떤|얼마|올해|작년|내년|금년|이번주|다음주|오늘|내일|어제|현재|지금|요즘|최근|하루|이틀|며칠|방학|학기|학년|연도|주중|평일|오전|오후)$/;
  const thingSet = w => SAME_THING.find(s => s[0].includes(w));
  /* 끝에 붙은 한 글자(자, 생, 비, 증, 권 …)를 뗀 앞말: '참가자' → '참가' */
  const thingStem = w => (w.length >= 3 && /[자생비장증권료금표본실관원서일]$/.test(w) ? w.slice(0, -1) : '');
  /* 물은 이름이 '행위말+항목말' 꼴이면 공지는 같은 뜻의 다른 행위말로 그 항목을 적기도 한다(접수와 신청, 자격과 대상).
   * 답에 그런 이름표가 있으면 물은 것을 이미 답한 것으로 본다 */
  function toldByActItem(env, w, out, bodyText) {
    const cls = ACT_SYN.find(c => c.some(a => w.length > a.length && w.startsWith(a)));
    if (!cls) return false;
    const act = cls.find(a => w.length > a.length && w.startsWith(a)), item = w.slice(act.length);
    const fs = FACETS.filter(f => f.label && f.q.test(item));
    if (!fs.length) return false;
    // 공지 본문에 적힌 이름표만 친다(답을 짤 때 붙인 꼬리표는 공지의 말이 아니다). 꼬리표 아래 줄 안에 '이름: 값'으로 적힌 것도 본다
    const inBody = t => !bodyText || bodyText.includes(t);
    return (Array.isArray(out.answerParts) ? out.answerParts : []).some(p => {
      const text = String((p && p.text) || ''), t = env.flat((p && p.tag) || ''), a = cls.find(x => t.includes(x));
      if (t && a && inBody(t)) {
        if (fs.some(f => f.label.test(t))) return true;
        if (t.replace(a, '').length <= 2 && fs.some(f => f.line && f.line.test(text))) return true;          // 이름표가 행위말뿐이면('사전신청') 값의 꼴을 본다
      }
      return text.split(/\s\/\s|\n/).some(seg => { const m = /^\s*([가-힣A-Za-z ]{2,14}?)\s*[:：]/.exec(seg), l = m ? env.flat(m[1]) : ''; const a2 = l ? cls.find(x => l.includes(x)) : '';
        if (!a2 || !inBody(l)) return false;
        if (fs.some(f => f.label.test(l))) return true;
        return l.replace(a2, '').length <= 2 && fs.some(f => f.line && f.line.test(seg.slice(m[0].length)));          // 줄 안 이름도 행위말뿐이면 값의 꼴을 본다
      });
    });
  }
  function askedThing(env, an) {
    const words = gateWords(env);
    for (const src of [env.rawQ, env.askQ]) {
      const q = String(src || '').toLowerCase().replace(/[?？!.~…\s]+$/g, '').replace(/[?？!.,]+/g, ' ');
      const wh = R_ASKED_NOUN.exec(q), m = wh || R_ASKED_YN.exec(q);
      if (!m) continue;
      let w = env.flat(m[1]);
      const sure = x => !!thingSet(x);
      if (wh) { const c = w.replace(R_GATE_JOSA, ''); if (c.length >= 2) w = c; } else w = w.replace(/(?:에서|에서도|까지|부터|이랑|이나|라도|에도|에는|한테|에게)$/, '');
      if (w.length < 2 || w.length > 9 || /^\d/.test(w) || R_ACT_ASK.test(w) || GATE_STOP.has(w) || GATE_GENERIC.test(w)) continue;
      if (!sure(w)) {
        if (FACET_WORDS.has(w) || R_GATE_PRED.test(w) || (env.KS.isPred && env.KS.isPred(w))) continue;
        if (/[고며면서게지은는한할된될인던]$/.test(w) && w.length <= 4) continue;                       // '내면', '늦게', '빠진'처럼 바뀐 꼴
      } else if (wh && w === '학점') continue;                                                           // '최대 몇 학점'은 값을 물은 것이다
      // 질문 묶음에 있는 말이거나 표에 있는 말만 이름으로 본다
      const g = an.groups.find(x => x.said && (x.label === w || w.startsWith(x.label) || x.label.startsWith(w) || (x.lit || []).includes(w)));
      if (!sure(w) && (!g || (wh && !g.known && !nounLike(env, g, words)))) continue;
      return { w, g, wh: !!wh, verb: wh ? '' : env.flat(q.slice(m.index + m[0].indexOf(m[1]) + m[1].length)) };
    }
    return null;
  }
  const docText = (env, d) => [d.title, d.body, typeof d.ocr === 'string' ? d.ocr : '', env.kwOf ? env.kwOf(d) : '', Array.isArray(d.att) ? d.att.map(a => (a && (a.name || a.n)) || (typeof a === 'string' ? a : '')).join(' ') : ''].join('\n');
  /* 그 이름이 글에 있는가. '3주차'의 '주차'처럼 숫자 뒤에 붙은 것은 세지 않는다 */
  const tellsName = (flatText, t) => { for (let i = flatText.indexOf(t); i >= 0; i = flatText.indexOf(t, i + 1)) if (!(i > 0 && /\d/.test(flatText[i - 1]) && /^[가-힣]/.test(t))) return true; return false; };
  /* 이름을 찾을 글. 줄과 꼬리표마다 따로 다듬고, 줄 머리 번호('4. 신청기간')나 날짜 끝의 숫자가 뒤 낱말에 붙지 않게 끊는다 */
  const nameText = (env, raw) => String(raw || '').replace(/(\d)[.)]\s*(?=[^\d\s])/g, '$1\n').split(/[\n\[\]]/).map(env.flat).join('\n');
  /* 물은 이름이 적힌 줄. 이름표가 있으면 떼어 꼬리표로 쓴다 */
  const R_TELLS_THING = /[:：]|가능|불가|제공|지급|발급|수여|지원|없음|없습|있음|있습|필요|필수|지참|\d/;
  const thingLines = (env, d, t) => String(d.body || '').split('\n').map(l => l.trim()).filter(l => l.length >= 4 && l.length <= 220 && tellsName(nameText(env, l), t));
  function thingLine(env, d, names) {
    for (const t of names) {
      const hit = thingLines(env, d, t).filter(l => !isIntro(l));
      if (!hit.length) continue;
      const l = hit.find(x => { const m = x.match(/^([^:：|]{2,24})[:：]/); return m && env.flat(m[1]).includes(t); }) || hit.find(x => R_TELLS_THING.test(x) && x.length >= 8) || hit[0];
      const clean = l.replace(/^[^가-힣A-Za-z0-9(「『\[<]+/, '').replace(/^(?:[가-하]\s*\.|\d{1,2}\s*[.)](?!\d)|[①-⑳])\s*/, '');
      const m = clean.match(/^([^:：|\/]{2,20}?)\s*[:：]\s*(.{2,})$/);
      return m && !/^\d/.test(m[1]) ? { tag: m[1].trim(), text: m[2].trim() } : { tag: '공지 내용', text: clean };
    }
    return null;
  }
  const GATE_LIST_MODES = new Set(['list', 'posted', 'window', 'list0']);
  const GATE_NONE_TAIL = ' 없는 정보를 지어내지 않으려고 안내를 멈춰요. 학교 대표전화(02-300-0114) 또는 kau.ac.kr에서 직접 확인해 주세요.';
  /* 물은 일을 다룬 글이 없다는 답 */
  function groundNone(res, out, names, since) {
    const text = (since || '') + '학교 공지에서 ' + names + '에 대한 글을 찾지 못했어요.' + GATE_NONE_TAIL;
    return Object.assign({}, res, { kind: 'none', noneWhy: 'ground', answer: text, answerParts: [{ tag: '', text }], sourceIds: [], cards: [], near: [], unknown: [], external: [], unpostedTarget: null, allClosedOnly: false, clarifyChoices: undefined, advisorContacts: [], reader: Object.assign({}, out.reader || {}, { mode: 'none', inBody: false, inLine: false }) });
  }
  /* 물은 말이 그 공지에 없다고 먼저 밝히고 그 공지의 내용을 보여 주는 답 */
  function groundCaveat(out, names, below, kind, miss) {
    const part = { tag: '확인 안 됨', text: '질문의 ' + names + '에 대한 내용은 이 공지에서 찾지 못했어요. ' + below };
    const twice = p => p && p.tag === '참고' && /^물으신 .{1,24} 이 공지에서 찾지 못했어요\.$/.test(String(p.text || ''));   // 없다는 말은 한 번만 한다
    const parts = Array.isArray(out.answerParts) && out.answerParts.length ? [part].concat(out.answerParts.filter(p => !twice(p))) : null;
    return Object.assign({}, out, { kind, answer: parts ? joinParts(parts) : ('[' + part.tag + '] ' + part.text + ' ' + String(out.answer || '')), answerParts: parts || out.answerParts, groundMiss: miss });
  }
  function groundGate(res, out, env) {
    const an = env.an;
    if (!an || !out || !an.groups.length) return out;
    const kind = String(out.kind);
    if (kind !== 'found' && kind !== 'near') return out;
    const mode = out.reader && out.reader.mode;
    if (GATE_LIST_MODES.has(mode) || env.via === 'followup' || env.via === 'datelist' || env.via === 'compare') return out;
    if (out.unpostedTarget || (res && res.unpostedTarget)) return out;         // 아직 안 올라온 학기 안내는 그대로
    if (an.P && an.P.post) return out;                                         // 글이 올라온 때로 물은 질문은 주제 낱말을 따지지 않는다
    // 답이 실제로 근거로 삼은 공지: 답 읽기 계층이 알려 준 번호, 없으면 답 글이 제목을 댄 공지, 그것도 없으면 맨 앞 공지
    const cardsN = (out.cards || []).filter(c => c && c.kind !== 'menu' && c.id);
    let useIds = Array.isArray(out.sourceIds) ? out.sourceIds.filter(Boolean).slice(0, 3) : [];
    if (!useIds.length) {
      const ans = String(out.answer || '');
      useIds = cardsN.filter(c => { const t = String(c.title || '').replace(R_FEFF, '').trim(); return t.length >= 4 && ans.includes(t); }).slice(0, 3).map(c => c.id);
      if (!useIds.length && cardsN.length) useIds = [cardsN[0].id];
    }
    const used = useIds.map(id => env.agent.byId.get(id)).filter(Boolean);
    if (!used.length) return out;
    const d = used[0];
    if (!env.pin) env.gateId = d.id;
    const gc = groundCheck(env, an, d, used.slice(1));
    // 물은 값의 이름이 공지에 그대로 없어도 답 읽기 계층이 같은 종류의 항목을 찾아 답했으면 빠진 낱말로 치지 않는다
    const ri = env.readInfo && env.readInfo.id === d.id ? env.readInfo : null;
    if (ri && gc.miss.length) {
      const left = [];
      for (const m of gc.miss) {
        if (!m.part && !(env.again && R_COND_NAME.test(m.label)) && facetAnswered(env, an, ri, m.label)) { gc.soft.push(m.label); gc.missW = Math.max(0, gc.missW - m.w); } else left.push(m);
      }
      gc.miss = left;
    }
    // 공지 이름을 그대로 옮긴 질문은 그 글이 맞다(공지를 잘못 골랐는지는 따지지 않는다)
    const tl = env.info.tLit.get(d.id) || [];
    const named = tl.length >= 3 && tl.every(w => an.qFlat.includes(w));
    // 값 하나를 물었는데 그 이름이 공지에 없는 경우
    let asked = null, toldSame = false;
    if (env.fullBody !== false) {
      for (const src of [env.rawQ, env.askQ]) {
        const m = asked ? null : R_ASKED_NOUN.exec(String(src || '').toLowerCase().trim());
        if (m) { const w = env.flat(m[1]).replace(R_GATE_JOSA, ''); asked = gc.miss.find(x => !x.part && w.length >= 2 && (x.label === w || w.startsWith(x.label) || x.show === w)) || null; if (asked && toldByActItem(env, w, out, nameText(env, used.map(x => docText(env, x)).join('\n')))) { asked = null; toldSame = true; } }
      }
      // 되는지, 있는지, 주는지를 물은 것의 이름이 공지 어디에도 없으면 그렇다고 말한다
      const th = asked || toldSame ? null : askedThing(env, an);
      if (th) {
        const uniq = L => L.map(env.flat).filter((t, i, a) => t.length >= 2 && a.indexOf(t) === i), set = thingSet(th.w) || [[], []];
        const names = uniq([th.w].concat(thingSet(th.w) ? [] : thingStem(th.w) || [], set[0], th.g ? th.g.terms.filter(x => x[1] >= 0.6).map(x => x[0]) : [])), near = uniq(set[1]);
        const text = nameText(env, used.map(x => docText(env, x)).join('\n'));
        let at = names.filter(t => tellsName(text, t));
        if (!at.length) at = near.filter(t => used.some(x => thingLines(env, x, t).some(l => R_TELLS_THING.test(l) && !isIntro(l))));
        if (th.verb) gc.miss = gc.miss.filter(x => { const v = th.verb.includes(x.label) && x.label !== th.w; if (v) gc.missW = Math.max(0, gc.missW - x.w); return !v; });   // '제공돼'의 '제공'은 물은 이름이 아니다
        if (!at.length && !toldByActItem(env, th.w, out, text)) asked = Object.assign({}, gc.miss.find(x => !x.part && (x.label === th.w || th.w.startsWith(x.label))) || { label: th.w, w: U_MISS, known: false }, { show: th.w });
        else if (!th.wh && !at.some(t => tellsName(nameText(env, out.answer), t))) {
          // 공지에 적혀 있는데 답에 빠졌으면 그 줄을 보여 준다
          const ln = thingLine(env, d, at);
          if (ln && Array.isArray(out.answerParts) && out.answerParts.length) { const ps = out.answerParts.slice(); ps.splice(1, 0, ln); out = Object.assign({}, out, { answerParts: ps, answer: joinParts(ps) }); }
        }
      }
    }
    let verdict = 'pass';
    const ratio = gc.hitW ? gc.missW / gc.hitW : (gc.missW ? 99 : 0);                 // 온전히 빠진 낱말만
    const ratioAll = gc.hitW ? (gc.missW + gc.partW) / gc.hitW : ((gc.missW + gc.partW) ? 99 : 0);
    if (gc.miss.length && !named) {
      if (gc.missW > 0 && !gc.spec) verdict = 'none';
      else if (env.fullBody !== false && ratio >= 1.6 && gc.titleHits <= 1) verdict = 'none';
      else if (env.fullBody !== false && ratioAll >= 0.7) verdict = 'caveat';
      else if (env.fullBody === false && ratio >= 1.6 && gc.titleHits <= 1 && gc.miss.some(m => m.tail)) verdict = 'caveat';   // 발췌만 있어 없다고 잘라 말하지는 못한다. 가장 가까운 공지라고 밝히고 보여 준다
    }
    if (gc.miss.some(m => m.pay) && (verdict === 'pass' || gc.miss.every(m => m.pay))) verdict = 'caveat';   // 지급 시기만 안 적혀 있는 것이다. 없다고 알리고 그 장학금 공지를 보여 준다
    // 물은 말이 빠진 데다 2년 넘게 지난 글이면 가까운 글이라고 보여 줄 값이 없다('셔틀버스 시간표' ↔ 2012년 수강신청 시간표)
    if (verdict === 'caveat' && kind === 'near' && !env.oldName && !env.roundRef && gc.titleHits <= 1 && !gc.miss.some(m => m.pay) && !(an.ys && an.ys.y) && used.every(x => !x.pin && env.T - dnumOf(x.date) > 730)) verdict = 'none';
    if (verdict === 'pass' && asked) verdict = 'asked';
    // 목록·조건 질문('지금 신청 가능한 ○○')은 종류 낱말과 조건으로 거른 답이다. 종류 낱말이 공지에 있으면 함께 적은 군말이나 꾸밈말 때문에 막지 않는다
    // (두 건 이상이면 목록으로 답해 이 확인을 거치지 않는다. 그날 한 건뿐이거나 없을 때도 같게 다룬다)
    if (env.listAsk && gc.hitW > 0) verdict = 'pass';
    const info = { verdict, id: d.id, hit: gc.hit, miss: gc.miss.map(m => m.label + ':' + m.w.toFixed(1) + (m.known ? '' : '?')), soft: gc.soft, hitW: +gc.hitW.toFixed(2), missW: +gc.missW.toFixed(2), spec: gc.spec };
    const withInfo = o => (env.debug ? Object.assign({}, o, { reader: Object.assign({}, o.reader || {}, { ground: info }) }) : o);
    if (verdict === 'pass' || env.gate === 'log') return withInfo(out);
    const pick = verdict === 'asked' ? [asked] : (verdict === 'none' ? gc.miss.filter(m => !m.part) : gc.miss).slice().sort((a, b) => b.w - a.w).slice(0, 2);
    const names = pick.map(m => '‘' + m.show + '’').join(', ');
    if (env.again) {
      const keys = an.facets.map(f => f.key).filter(k => !['when', 'result', 'limit'].includes(k));
      const near = ri && keys.some(k => ri.covered.includes('f:' + k));             // 물은 종류의 항목은 찾았다('졸업예정자도 돼?' ↔ 참가 대상)
      return withInfo(Object.assign({}, out, { kind: 'found', groundMiss: pick.map(m => m.show), notHere: !near }));
    }
    if (verdict === 'none') return withInfo(groundNone(res, out, names));
    return withInfo(groundCaveat(out, names, verdict === 'asked' ? '아래는 이 공지에 적힌 내용이에요.' : '아래는 가장 가까운 공지의 내용이에요.', verdict === 'asked' ? out.kind : 'near', pick.map(m => m.show)));
  }

  async function refineOnce(res, env) {
    const out = await refineCore(res, env);
    if (!env || env.gate === 'off' || !env.flat || !env.info) return out;
    try { return groundGate(res, out, env) || out; } catch (_) { return out; }
  }
  /* '합격자 발표'를 학교 공지는 '결과 통보', '선발 결과', '승인 확인'으로도 적는다. 그 말로 찾은 답에 발표 날짜가 없으면 그 일을 다룬 공지를 먼저 찾아
   * 거기서 결과를 알리는 줄을 읽는다. 날짜가 적혀 있을 때만 답을 바꾼다 */
  const R_PASS_ASK = /합격\s*자?\s*(?:발표|통보|확인|명단|조회)/;
  const R_RESULT_TOLD = /(?:결과|합격|선정|선발|당첨|승인|허가)[^\/:：]{0,14}(?:발표|통보|확인|공지|안내|게시)[^\/]{0,60}?\d{1,2}\s*[.\/월]\s*\d{1,2}|(?:^|[\s\/(])(?:발표|통보)\s*(?:일|일정|일자|일시|예정일)?\s*[:：]\s*(?:20\d{2}|\d{1,2}\s*[.\/월])/;
  const tellsResult = out => !!out && out.kind === 'found' && (out.answerParts || []).some(p => p && R_RESULT_TOLD.test((p.tag ? p.tag + ': ' : '') + p.text));
  /* 질문에 그 글의 제목이 통째로 들어 있는가. 어느 제목에나 붙는 끝말은 떼고 본다 */
  const saysTitle = (env, d) => { const t = env.flat(cleanTitle((d && d.title) || '')).replace(/(?:안내문|안내|공고|알림|공지|실시)$/, ''); return t.length >= 8 && env.flat(env.rawQ).includes(t); };
  /* 고른 공지에 물은 것이 없으면 본문의 항목으로 적힌 공지를 찾아 그 공지를 읽는다. 물은 이름말과 값이 한 항목에 함께 있을 때만 답을 바꾼다 */
  async function fromBody(res, env, plain, out) {
    const an = env.an, kind = String(out && out.kind), mode = out && out.reader && out.reader.mode;
    if (!an || !env.info || env.markRef || env.termAsk || !/^(?:found|near|none)$/.test(kind) || GATE_LIST_MODES.has(mode) || env.via === 'followup' || env.via === 'datelist' || env.via === 'compare' || env.listAsk || an.statusQ || (an.P && an.P.post) || an.payout || an.prizeQ) return out;
    const ask = askedNames(env, an);
    if (!ask.G.length || toldInAnswer(env, ask, out)) return out;
    const hit = itemInBody(env, an, ask, kind !== 'found');
    if (env.debug) env.bodyDbg = '갈래' + env.bodyHomes + ' ' + (hit ? hit.d.id + ' ' + hit.i + '/' + hit.at + ' ' + hit.v.toFixed(2) : '없음') + ' ' + ask.G.map(g => g.ts.join('/') + (g.rare ? '!' : '')).join(',') + ' | ' + ask.vf.map(x => x.f.key).join(',');
    if (!hit) return out;
    // 질문이 제목을 통째로 부른 글로 이미 답했으면, 부르지 않은 다른 글의 항목으로 넘어가지 않는다
    if (kind === 'found') {
      const cur = env.agent.byId.get((out.sourceIds || [])[0]);
      if (earlierEdition(env, an, cur, hit.d)) return out;
      if (cur && cur.id !== hit.d.id && saysTitle(env, cur) && !saysTitle(env, hit.d)) return out;
      const inYear = d => { const t = env.info.ys.get(d.id) || {}; return t.y === an.ys.y || (t.all || []).includes(an.ys.y); };
      if (cur && an.ys.y && inYear(cur) && !inYear(hit.d)) return out;                          // 물은 해의 글로 답했으면 다른 해의 글로 넘어가지 않는다
    }
    const two = await refineOnce(res, Object.assign({}, plain, { pin: hit.d.id, pinAt: [hit.i, hit.at] }));
    if (!two || two.kind !== 'found' || !env.flat(two.answer).includes(env.flat(hit.text).slice(0, 24))) return out;
    return Object.assign({}, two, { reader: Object.assign({}, two.reader || {}, { inBody: ask.vf.length > 0 || an.facets.some(f => f.key === 'limit') }) });
  }
  /* 공지는 맞게 골랐는데 물은 줄이 답에 없을 때: 그 공지와 제목이 똑같이 맞는 글의 본문에서 물은 말이 가장 많이 든 항목을 찾는다.
   * 물은 말이 모두 있지 않아도 된다. 드문 이름말 하나가 그 항목이나 바로 위 소제목에 있거나 두 낱말이 함께 있어야 하고, 값을 물었으면 그 값이 항목에 적혀 있어야 한다 */
  function looseNames(env, an, docs) {
    const KS = env.KS, base = askedNames(env, an), words = gateWords(env);
    const Ts = docs.map(d => spanText(KS, cleanTitle(d.title))), Bs = docs.map(d => spanText(KS, parseBody(d, env.info).lines.join('\n')));
    // 표에 없는 낱말('재실습하면'의 '재실습')은 후보 공지의 본문에 그 말로 시작하는 낱말이 있을 때만 물은 말로 친다
    const unit = g => [env.askQ, env.rawQ].some(q => env.flat(String(q || '')).includes('몇' + g.label));      // '몇 시야'의 '시야'는 세는 말이다
    const extra = an.groups.filter(g => g.said && !g.aux && !unit(g) && !g.known && !nounLike(env, g, words) && g.label.length >= 2 && !GATE_GENERIC.test(g.label) && !GATE_STOP.has(g.label) && !FACET_WORDS.has(g.label) && !R_FIELD_WORD.test(g.label) && Bs.some(b => opensWith(b, g.label)))
      .map(g => ({ ts: [g.label], rare: true, field: false }));
    const Fs = docs.map(d => env.flat(cleanTitle(d.title)));
    const G = base.G.concat(extra).filter(g => !Ts.every((T, k) => saysOne(T, g) || g.ts.some(t => Fs[k].includes(t))));     // 제목에 든 말은 줄을 가리는 데 도움이 안 된다
    return { G, vf: base.vf };
  }
  const R_SAYS_CAN = /가능|불가|제한|필수|없음|없습|있음|있습|해야|하여야|바람|바랍/;
  function looseItem(env, an, ask, docs) {
    const KS = env.KS, { G, vf } = ask;
    if (!G.length) return null;
    const wOf = g => (g.rare ? 1 : 0.5), total = G.reduce((n, g) => n + wOf(g), 0);
    let best = null;
    docs.forEach((d, di) => {
      const parsed = parseBody(d, env.info);
      for (const it of parsed.items.concat(parsed.paras)) {
        if (it.cap || it.end - it.i > 8) continue;
        const lines = it.kind === 'para' ? [it.value] : parsed.lines.slice(it.i, it.end), raw = lines.join('\n');
        if (isIntro(raw.trim())) continue;
        const L = spanText(KS, it.label), R = spanText(KS, raw);
        let above = ''; for (let a = it.parent; a; a = a.parent) above += '\n' + a.label;
        let up = null;
        if (!it.label) for (let k = it.i - 1; k >= 0 && k >= it.i - 6; k--) { const y = parsed.at.get(k); if (!y || !y.label || !y.value) continue; if (y.parent === it.parent) up = y; break; }
        if (up) above += '\n' + up.label;
        const A = spanText(KS, above);
        let v = 0, got = 0, own = 0, sure = false, n = 0, inLabel = false;
        for (const g of G) {
          const w = wOf(g);
          if (saysOne(L, g)) { v += 3 * w; got += w; own++; n++; if (g.rare && !g.field) { sure = true; inLabel = true; } } else if (saysOne(R, g)) { v += 1.8 * w; got += w; own++; n++; if (g.rare && !g.field) sure = true; } else if (saysOne(A, g)) { v += 1.2 * w; got += w; n++; if (g.rare && !g.field) sure = true; }
        }
        if (!n || got * 2 < total) continue;
        let at = it.i, miss = false, valued = vf.length > 0;
        for (const x of vf) {
          if (lines.concat(it.value || '').some(l => x.need.test(String(l)))) { v += 1; continue; }
          valued = false;
          if (up && x.need.test(String(up.value))) { at = up.i; continue; }
          miss = true; break;
        }
        if (miss) continue;
        // 물은 말이 그 항목에 없고 위 소제목에만 있으면, 물은 값이 그 항목에 적혀 있을 때만 답으로 본다('국외 기관 실습' 아래의 '신청가능학점 : 2학점')
        if (!(own ? sure || n >= 2 || valued : valued)) continue;
        if (!vf.length && R_SAYS_CAN.test(raw)) v += 0.4;
        v -= di * 0.3;
        if (!best || v > best.v + 1e-9) best = { d, i: it.i, at, v, got, inLabel, text: it.value || it.label, value: at !== it.i && up ? String(up.value) : '' };
      }
    });
    return best;
  }
  /* 지금 답의 조각 가운데 물은 말을 가장 많이 담은 것(값을 물었으면 그 값이 든 조각만) */
  function toldLoose(env, ask, out) {
    const KS = env.KS, wOf = g => (g.rare ? 1 : 0.5), has = new Set();
    // 이름표는 붙여 쓴 말 속에 든 것도 맞은 것으로 본다('신청가능학점'의 '가능학점')
    const within = (s, g) => g.ts.some(t => s.includes(t));
    let inTag = false;
    // 값을 물었으면 그 값이나 다른 숫자가 같은 줄에 있어야 그 말을 답한 것이다(일정을 통째로 옮긴 조각 속에 낱말만 있는 줄은 세지 않는다)
    const valued = s => !ask.vf.length || /\d/.test(s) || ask.vf.some(x => x.need.test(s));
    for (const p of out.answerParts || []) {
      if (!p || /^(?:출처|참고|확인 필요|확인 안 됨|날짜 확인)$/.test(p.tag || '')) continue;
      const text = String(p.text || ''), Tg = env.flat(p.tag || ''), tagOk = !!p.tag && valued(text);
      const segs = text.split(/\s\/\s/).map(s => { const m = /^(.{2,60}?)[:：]\s/.exec(s); return { sp: spanText(KS, s), head: m ? env.flat(m[1]) : null, ok: valued(s) }; });
      ask.G.forEach((g, gi) => {
        if (tagOk && within(Tg, g)) { has.add(gi); if (g.rare && !g.field) inTag = true; return; }
        const x = segs.find(x => x.ok && ((x.head && within(x.head, g)) || saysOne(x.sp, g)));
        if (!x) return;
        has.add(gi);
        if (x.head && within(x.head, g) && g.rare && !g.field) inTag = true;      // '○○: 값' 꼴의 줄은 이름표가 붙은 것과 같다
      });
    }
    return { got: [...has].reduce((n, gi) => n + wOf(ask.G[gi]), 0), inTag };
  }
  async function fromLine(res, env, plain, out) {
    const an = env.an, kind = String(out && out.kind), mode = out && out.reader && out.reader.mode;
    if (!an || !env.info || env.markRef || env.termAsk || !/^(?:found|near|none)$/.test(kind) || (kind !== 'none' && GATE_LIST_MODES.has(mode)) || env.via === 'followup' || env.via === 'datelist' || env.via === 'compare' || env.listAsk || an.statusQ || (an.P && an.P.post) || an.payout || an.prizeQ) return out;
    if (kind === 'none' && out.noneWhy !== 'ground') return out;
    if (out.reader && out.reader.inBody) return out;
    const baseId = kind === 'none' ? env.gateId : (Array.isArray(out.sourceIds) && out.sourceIds[0]);
    if (!baseId) return out;
    const cands = env.cands || [], b = cands.find(c => c.id === baseId);
    // 거절한 답이면 읽기 단계가 꼽은 다른 후보도 본다. 이미 답한 글이면 그 글 안에서만 찾는다(제목이 같은 다른 글로 넘어가면 원래 답의 값을 잃는다)
    // 질문이 이름을 댄 공지: 제목 낱말이 둘 넘게 맞았거나, 물은 학년도나 학기의 글이면서 제목이 맞은 글
    const termOf = id => env.info.ys.get(id) || {}, asked = an.ys || {};
    const byTerm = c => !!c && c.titleHit >= 1 && !!(asked.y || asked.sem) && (!asked.y || termOf(c.id).y === asked.y) && (!asked.sem || termOf(c.id).sem === asked.sem);
    const named = c => !!c && (c.titleHit >= 2 || byTerm(c));
    const more = kind === 'none' ? cands.filter(c => c.id !== baseId) : [];
    const docs = [baseId].concat(more.map(c => c.id)).slice(0, 4).map(id => env.agent.byId.get(id)).filter(d => d && d.hb);
    if (!docs.length) return out;
    const ask = looseNames(env, an, docs);
    const hit = looseItem(env, an, ask, docs);
    const told = kind === 'none' ? { got: 0, inTag: false } : toldLoose(env, ask, out);
    if (!hit) return out;
    // 질문이 이름을 대지 않은 글의 줄로는 답을 바꾸지 않는다. 거절을 뒤집는 것은 학년도나 학기까지 짚어 부른 글일 때만 한다(낱말 몇 개가 겹친 줄로 없는 답을 지어내지 않는다)
    { const hc = cands.find(c => c.id === hit.d.id); if (kind === 'none' ? !byTerm(hc) : !named(hc)) return out; }
    // 여러 가지를 한 번에 물은 답은 한 줄에 맞춰 다시 짜면 나머지 항목이 빠진다
    if (kind !== 'none' && an.facets.filter(f => f.key !== 'limit').length >= 2) return out;
    const said = t => !t || env.flat(String(out.answer || '')).includes(env.flat(t).slice(0, 24));
    if (kind !== 'none' && said(hit.text) && said(hit.value)) return out;      // 그 줄이(값을 위 줄에서 읽었으면 그 값도) 이미 답에 있다
    if (!(hit.got > told.got + 1e-9)) return out;
    const two = await refineOnce(res, Object.assign({}, plain, { pin: hit.d.id, pinAt: [hit.i, hit.at] }));
    // 질문이 이름을 댄 공지라면 거절하기보다 가까운 글이라고 밝히고 그 줄을 보여 준다. 이미 답한 글은 온전히 맞을 때만 바꾼다
    if (!two || !(two.kind === 'found' && !two.groundMiss || (kind === 'none' && two.kind === 'near' && named(cands.find(c => c.id === hit.d.id)))) || !env.flat(two.answer).includes(env.flat(hit.text).slice(0, 24))) return out;
    return Object.assign({}, two, { reader: Object.assign({}, two.reader || {}, { inLine: true }) });
  }
  /* ───────── 짧은 질문이 짚은 일이 정말 그 공지의 일인가 ─────────
   * 이름말이 셋을 넘지 않는 질문은 낱말 하나하나가 주제다. '○○ 논문'을 물었는데 '논문'만 든 글이나, '주차'와 '등록'이 본문 여기저기에 따로 적힌 글은 그 일을 다룬 글이 아니다.
   * 물은 이름말이 모두 맞는 다른 글이 있으면 그 글로 답하고, 없으면 찾지 못했다고 먼저 밝힌다. 긴 질문은 군말이 섞이므로 앞의 근거 확인에 맡긴다 */
  const TOPIC_MAX = 3, TOPIC_TOKENS = 6;
  /* 신청하는 사람, 때, 칸 이름, 단계('예선')처럼 어느 공지에나 붙는 말은 주제로 보지 않는다 */
  const R_TOPIC_SKIP = /^(?:예선|본선|결선|결승|준결승|재학생|재학|휴학생|복학생|신입생|편입생|졸업생|졸업예정자?|대학원생|학부생?|교직원|직원|교수님?|학년|학과|학부|과목|국내|해외|교내|교외|타대|타대학|타교|타학교|대내외?|대외|외부|온라인|오프라인|오늘|내일|모레|어제|글피|주말|평일|휴일|오전|오후|누구|누가|친구|제목|이름|담당자?|문의처?|연락처?|부서|점수|학점|등급|결과|내역|기타|추가|변경|수정|선발|선정|중인|해당|날인|주소|위치|링크|파일|양식|번호|항목|사항|내용|검색|평균|질문|답변?|대답|사업|행사|활동|우리|저희|이번|다음|지난|저번|올해|내년|작년|요즘|현재|지금|최근|최신|이번학기|다음학기|지난학기|학기)$/;
  const R_TOPIC_WHO = /^(?:외국인|유학생|외국인유학생|외국인학생|장애인|장애학생|고학년|저학년|고학번|직장인|만학도|예비역)$/;
  const R_COUNT_JOSA = /^(?:내|네|제|누|뭐|년|월|일|주|달|시|분|초|명|개|원|번|회|차|층|호|팀|곳|것|거|때|날|말|수|나|저|너)(?:이|가|은|는|을|를|에|의|도|만|로|와|과|랑)$/;
  /* 배우는 자리를 부르는 말들. 공지마다 달리 부르므로 제목에 하나가 있으면 같은 것으로 본다 */
  const LEARN_KIND = ['교육', '수업', '강의', '강좌', '특강', '클래스', '스쿨', '캠프', '클리닉', '세미나', '워크숍', '워크샵', '아카데미', '강습', '코칭', '튜터링'];
  /* 내는 돈을 부르는 말들 */
  const FEE_KIND = ['등록금', '수강료', '수업료', '참가비', '응시료', '납부', '납입', '입금'];
  const R_OTHER_KIND = /지원|장학|대회|공모|채용|인턴|연수|선발|서베이|설문/;
  /* 한 글자 이름말 가운데 뒷말의 뜻을 바꾸는 말. 공지에는 이런 말로 적힌다 */
  const ONE_SAID = { 군: /(?:^|[^가-힣])군(?:[^가-힣]|인|대|복무|장학|입대|휴학|필)|[육해공]군|국군|예비군|입영|입대|병역|국방|장교|학군단|ROTC/i };
  const R_ARMY = /^(?:군대|군입대|입대|입영|군복무|병역|군인)$/;                                          // 공지는 '군대 휴학'을 '입영휴학'으로 적는다
  /* 이름말 뒤에 붙어 풀이말을 만드는 말: '전역하고', '상담받으면', '폐강됐대' */
  const R_ACT_TAIL = /^(?:하|한|할|해|했|함|되|된|될|돼|됐|됨|받|시키|당하|드리|들)/;
  const R_TONGUE = /^(?:영|일본|중국|한국|독일|프랑스|스페인|러시아|베트남|아랍|외국|제2외국)어$/;          // '일본어'의 '어'는 풀이말의 끝이 아니다
  const TOPIC_ACTS = [['모집', '선발', '채용', '신청', '접수'], ['발급', '교부'], ['대여', '대관', '예약'], ['납부', '입금']];
  /* 일의 이름이 아니라 정도나 때를 꾸미는 말. '중요한', '특별한'처럼 '-한'으로 꾸민 말도 이름말이 아니지만, '특별 장학금'의 '특별'은 이름말이다 */
  const R_TOPIC_ADV = /^(?:가장|제일|빨리|빠르게|일찍|늦게|먼저|바로|얼른|어서|급히|계속|자주|가끔|다시|이미|아직|벌써|새로|당장|금방|조만간|임박|필요|중요|유명|저렴|괜찮|인기|제대로|자세히|간단히|쉽게|편하게|무조건|최대한)$/;
  const R_TOPIC_ADJ = /^(?:간단|특별|다양|편리|안전|건강|적합|적절|적당|우수|유용|유익|친절|완벽|충분|비슷|동일|가능|정확|상세|자세)(?:한|하|할|해)/;
  /* 일의 이름이 아니라 무엇을 한다는 말로 쓰인 것: '준비할 거', '추천해 줘'. '취업 준비', '공모전 추천'처럼 이름으로 쓰인 것은 그대로 본다 */
  const R_TOPIC_DO = /^(?:준비|고민|생각|걱정|선택|도전|시도|활용|대비|희망|주의|유의|조심|고려|기억|이해|파악|구분|비교|부탁|설명|소개|정리|요약|추천)(?:하|할|해|했|한)/;
  /* 지나간 일을 꾸미는 말: '놓친', '졸업을 앞둔' */
  const R_TOPIC_PAST = /^(?:놓친|지친|넘친|펼친|합친|걸친|망친|다친|빠진|모인|쌓인|보인|쓰인|붙인|섞인|줄인|높인|나눈|들어간|나간|지나간|올라간|돌아간|내려간|넘어간|가져온|그만둔|미뤄둔|앞둔)$/;
  /* '열리는', '빌리는'처럼 뒤의 이름말을 꾸미는 풀이말. 줄기에 받침이 있으면('듣는') 언제나 풀이말이고, 받침이 없으면('휴가는', '빌리는') 자주 쓰는 줄기만 풀이말로 본다 */
  const R_VERB_MOD = /(?:하|되|열리|걸리|빌리|올리|알리|달리|돌리|들리|배우|채우|세우|키우|지우|외우|바꾸|바뀌|나누|미루|이루|다루|만드|모이|보이|쓰이|들이|끝나|만나|떠나|나가|들어가|돌아가|올라가|넘어가|나오|들어오|돌아오|올라오|다녀오|다니|가르치|마치|거치|치르|고르|부르|모르|누르|맡기|남기|옮기|즐기|챙기|생기|꾸미|맞추|갖추|그리|느끼|지내|보내|꺼내|해내|이어지|이루어지|정해지|주어지|알려주|도와주|빌려주|돌려주|나눠주|지켜보|알아보|살펴보|해보|써보|가보)$/;
  /* 두 글자 말은 본문에서 낱말 첫머리에 있을 때만 맞은 것으로 본다('본교생'의 '교생'). 숫자에 바로 붙은 말은 세는 말이다('1주차'). 번호 뒤의 말('5. 성적입력기간')은 아니다 */
  function saidIn(sp, t, title) {
    if (!t || t.length < 2) return false;
    if (title || t.length > 2) return wordIn(sp, t);
    const f = sp.f, st = sp.st;
    for (let i = f.indexOf(t); i >= 0; i = f.indexOf(t, i + 1)) {
      let s = i; while (s > 0 && !st[s]) s--;
      if (i - s === 1 || (st[i] === 1 && i > 0 && /\d/.test(f[i - 1]))) continue;
      if (!st[i + 1] || i === s) return true;
    }
    return false;
  }
  /* 질문의 이름말들(차례대로). say는 사용자가 적은 그대로의 글자 */
  function topicWords(env, an) {
    const words = gateWords(env), out = [], raw = String(env.askQ || env.rawQ || '').split(/[\s?!.,·/()[\]'"‘’“”~]+/).filter(w => env.flat(w)), toks = raw.map(w => env.flat(w));
    if (toks.filter(w => !/^\d/.test(w)).length > TOPIC_TOKENS) return out;
    const read = env.flat(env.normQ || '');
    const groups = an.groups.filter(g => g.said && !g.aux), named = g => [g.label].concat(g.lit || []), labels = [...new Set(groups.flatMap(named))].filter(l => l.length >= 2).sort((a, b) => b.length - a.length);
    const plain = w => /^\d/.test(w) || GATE_GENERIC.test(w) || GATE_STOP.has(w) || FACET_WORDS.has(w) || R_TOPIC_SKIP.test(w) || R_SEASON.test(w);
    const inTitles = w => (env.info.titleSet || (env.info.titleSet = new Set([...env.info.tLit.values()].flat()))).has(w);
    const jong = w => { const c = w.charCodeAt(w.length - 1) - 0xAC00; return c >= 0 && c <= 11171 && c % 28 > 0; };
    const modifier = w0 => {
      if (R_TOPIC_ADJ.test(w0) || R_TOPIC_DO.test(w0) || R_TOPIC_PAST.test(w0)) return true;
      const m = /^([가-힣]{2,})(?:는|던)$/.exec(w0), w = m && m[1]; if (!w || inTitles(w)) return false;
      return jong(w) || R_VERB_MOD.test(w);
    };
    const bare = w0 => {
      let w = w0;
      for (let k = 0; k < 2; k++) { const c = w.replace(R_GATE_JOSA, ''); if (c === w) break; if (c.length < 2) return w.length > 2 ? c : w; w = c; }
      const h = labels.find(l => l !== w && w.startsWith(l) && R_ACT_TAIL.test(w.slice(l.length)));
      return h || w;
    };
    let joined = -1;
    toks.forEach((w0, i) => {
      if (i === joined) return;
      let w = bare(w0), say = raw[i].length === w0.length ? raw[i].slice(0, w.length) : w, last = i;
      if (w === w0 && toks[i + 1]) { const n = bare(toks[i + 1]), two = w + n; if (n.length >= 2 && !plain(n) && groups.some(g => g.known && named(g).includes(two))) { say = raw[i] + ' ' + (raw[i + 1].length === toks[i + 1].length ? raw[i + 1].slice(0, n.length) : n); w = two; joined = last = i + 1; } }
      if (w.length === 1) { if (ONE_SAID[w] && w === w0 && toks[i + 1]) out.push({ w, i, last, say, full: say, one: ONE_SAID[w], light: true, v: 3 }); return; }
      const one = w.length >= 3 && ONE_SAID[w[0]] && labels.includes(w.slice(1)) ? w[0] : '';                        // '군휴학'은 '군'과 '휴학'으로 나눠 본다
      if (one) { out.push({ w: one, i, last: i, say: one, full: one, one: ONE_SAID[one], light: true, v: 3, glued: true }); w = w.slice(1); say = say.replace(/^.\s*/, ''); }
      if (R_ARMY.test(w)) { out.push({ w, i, last, say, full: raw[i], one: ONE_SAID.군, light: true, v: 3 }); return; }
      if (R_COUNT_JOSA.test(w) || plain(w) || R_TOPIC_ADV.test(w) || modifier(w0)) return;
      const gs = groups.filter(g => named(g).some(l => w.includes(l))), whole = gs.filter(g => named(g).includes(w));
      if (!whole.some(g => g.known) && !R_TONGUE.test(w) && !nounLike(env, { label: w }, words.concat(w))) { if (gs.some(g => g.known)) out.unsure = true; return; }   // 아는 말이 섞였는데 이름말인지 모르겠으면 이 확인을 하지 않는다
      if (!gs.length) {
        // 앞 단계가 다른 말로 바꿔 읽은 말('학식' → '식당', '기숙사' → '생활관')은 그 말로 찾는다
        if (read && !read.includes(w)) {
          const other = groups.filter(g => g.known && !GATE_GENERIC.test(g.label) && !FACET_WORDS.has(g.label) && !toks.some(t => named(g).some(l => t.includes(l))));
          if (other.length) out.push({ w, i, last, say, full: raw[i], ts: [w].concat(other.flatMap(g => g.terms.filter(t => t[1] >= 0.85).map(t => t[0]))), gs: other, learn: false, light: other.every(g => g.w < KNOWN_MISS_MIN), v: Math.max(...other.map(g => g.w)) });
          return;
        }
        const n = toks[last + 1] ? bare(toks[last + 1]) : ''; if (!n || plain(n) || !labels.some(l => n.startsWith(l))) return;   // 묶음이 되지 못한 말은 바로 뒤에 다른 이름말이 올 때만 이름말로 본다
      }
      // 물은 값의 이름('상금 얼마야'의 '상금')은 앞의 근거 확인에서 본다
      if (an.facets.some(f => !['when', 'how', 'where', 'who', 'limit'].includes(String(f.key).split(':')[0]) && ((f.label && f.label.test(w)) || (f.q && f.q.test(w))))) return;
      const alike = [w]; for (const g of whole) for (const t of g.terms) if (t[1] >= 0.85 && !alike.includes(t[0])) alike.push(t[0]);
      for (const k in TRANSLIT) if (w === k || w === TRANSLIT[k]) for (const t of [k, TRANSLIT[k]]) if (!alike.includes(t)) alike.push(t);
      const own = alike.slice();                                                               // 다른 글을 찾을 때는 이 말로만 찾는다('등록금' ↔ '응시료 지원')
      if (/^(?:등록금|수강료|수업료|참가비|회비|요금)$/.test(w)) for (const t of FEE_KIND) if (!alike.includes(t)) alike.push(t);
      const kn = whole.filter(g => g.known), next = toks[last + 1] || '';
      const place = /에서(?:의)?$/.test(toks[last]) && (modifier(next) || /^(?:하는|있는|하|진행|개최|운영|모집|주최|주관)/.test(next));       // '부산에서 하는 캠프'의 '부산'은 주제가 아니라 조건이다
      out.push({ w, i, last, say, place, full: last > i ? say : raw[i], ts: alike, own, learn: LEARN_KIND.includes(w), gs, tails: whole.flatMap(g => g.terms.filter(t => t[1] >= 0.6 && t[0].length >= 2 && t[0] !== w && w.endsWith(t[0])).map(t => t[0])), light: kn.length > 0 && kn.every(g => g.w < KNOWN_MISS_MIN), v: kn.length ? Math.max(...kn.map(g => g.w)) : U_MISS });
    });
    // 바로 뒤의 행위말('비행교육원 모집'의 '모집')도 부를 때 함께 적는다
    const end = out[out.length - 1], act = end && toks[end.last + 1] ? bare(toks[end.last + 1]) : '';
    if (act && TOPIC_ACTS.some(c => c.includes(act))) out.act = act;
    const qw = toks.map(bare); out.acts = TOPIC_ACTS.filter(c => qw.some(w => c.includes(w)));
    return out;
  }
  const topicSrc = (env, d) => {
    const AL = env.alias || {}, title = cleanTitle(d.title) + ' / ' + (AL['n' + d.seq] || AL[d.id] || '');
    const text = [d.body, typeof d.ocr === 'string' ? d.ocr : '', env.kwOf ? env.kwOf(d) : '', Array.isArray(d.att) ? d.att.map(a => (a && (a.name || a.n)) || (typeof a === 'string' ? a : '')).join(' ') : ''].join('\n');
    return { title, text, T: spanText(env.KS, title), K: spanText(env.KS, title.replace(/\[[^\]]*\]/g, ' ')), B: spanText(env.KS, text) };
  };
  /* 그 이름말이 글에 있는가: 'T' 제목, 'B' 본문, '' 없음 */
  function topicAt(env, x, src) {
    if (x.one) return x.one.test(src.title) ? 'T' : x.one.test(src.text) ? 'B' : '';
    const at = ts => (ts.some(t => saidIn(src.T, t, true)) ? 'T' : ts.some(t => saidIn(src.B, t, false)) ? 'B' : '');
    let v = at(x.ts);
    if (x.learn && v === 'T' && !x.ts.some(t => saidIn(src.K, t, true))) v = 'B';
    if (v !== 'T' && x.learn && (LEARN_KIND.some(t => saidIn(src.K, t, true)) || (/프로그램/.test(src.title) && !R_OTHER_KIND.test(src.title)))) v = 'T';
    // 붙여 쓴 말('국가장학금신청기간')은 둘이나 셋으로 갈라 모두 있는지 본다. 본문에 그대로 적힌 말('봉사활동')도 갈라 놓은 말이 모두 제목에 있으면('사회봉사') 제목에 맞은 것이다
    if (v !== 'T' && !x.learn && x.w.length >= 4) {
      const part = s => { if (GATE_GENERIC.test(s) || FACET_WORDS.has(s) || GATE_STOP.has(s) || R_SEASON.test(s) || R_TOPIC_SKIP.test(s) || /^\d+[가-힣]*$/.test(s)) return '-'; const g = x.gs.find(y => y.label === s || (y.lit || []).includes(s)); return at([s].concat(g ? g.terms.filter(t => t[1] >= 0.85).map(t => t[0]) : [])); };
      const cut = (s, n) => { for (let k = 2; k <= s.length - 2; k++) { const a = part(s.slice(0, k)); if (!a) continue; const b = part(s.slice(k)) || (n ? cut(s.slice(k), n - 1) : ''); if (b) return a + b; } return ''; };
      const c = cut(x.w, 1);
      if (c && /T/.test(c) && (!v ? true : !/B/.test(c))) v = 'T'; else if (!v && /B/.test(c)) v = 'B';
    }
    return v;
  }
  /* 이름말이 모두 한 줄에 적힌 줄이 있는가. 여러 일을 쉼표로 이어 적은 긴 줄(시간표)은 쉼표에서 나눈다 */
  const topicLine = (env, xs, text) => String(text || '').split(/\n|\s\/\s/).flatMap(l => (l.length > 120 ? l.split(/[,;]\s|\.\s(?=[가-힣])/) : [l])).some(l => { const sp = spanText(env.KS, l); return xs.every(x => (x.one ? x.one.test(l) : x.ts.some(t => saidIn(sp, t, false)))); });
  /* 맞으면 null, 아니면 { miss: 빠진 이름말, got: 제목에 맞은 이름말의 무게 } */
  function topicGap(env, xs, d, said, heads) {
    const src = topicSrc(env, d), at = xs.map(x => topicAt(env, x, src)), miss = xs.filter((x, i) => !at[i]);
    const inTitle = xs.filter((x, i) => at[i] === 'T'), got = inTitle.reduce((n, x) => n + x.v, 0);
    // 물은 말 셋 가운데 둘이 제목에 있고 남은 하나도 끝 글자만 다르면('항공권' ↔ '항공') 같은 일이다
    if (miss.length === 1 && inTitle.length >= 2 && !miss[0].one && thingStem(miss[0].w) && saidIn(src.T, thingStem(miss[0].w), true)) return null;
    if (miss.length) return { miss, got, many: inTitle.length >= 2 };
    if (inTitle.length) {
      // 어느 글에나 나오는 가벼운 말('졸업')이 본문에만 있으면, 제목에 맞은 이름말과 한 줄에 적혀 있거나 답의 이름표('성적입력기간')에 있어야 그 일을 말한 것이다
      const loose = xs.filter((x, i) => at[i] === 'B' && x.light && !inTitle.some(y => topicLine(env, [x, y], src.text)) && !topicLine(env, [x], heads));
      return loose.length ? { miss: loose, got } : null;
    }
    // 제목에 물은 말이 하나도 없는 글은, 물은 말이 모두 적힌 줄이 답에 있을 때만 그 일을 말한 것이다. 모집이나 신청을 물었으면 그런 말도 글에 있어야 한다
    const acts = xs.acts || [];
    return { miss: xs, got: 0, told: topicLine(env, xs, said) && acts.every(c => c.some(a => (src.title + src.text).includes(a))) };
  }
  /* 물은 이름말을 사용자가 적은 대로 부른다. 바로 옆에 붙어 적힌 이름말은 함께 부른다('논문'만 맞았을 때의 '졸업 논문') */
  function topicSay(env, xs, miss) {
    const at = x => xs.indexOf(x), touch = (a, b) => !!a && !!b && (a.glued || b.i === a.last + 1);
    let run = xs;
    if (miss.length < xs.length || !xs.every((x, k) => !k || touch(xs[k - 1], x))) { const x = miss[0], next = xs[at(x) + 1], prev = xs[at(x) - 1]; run = touch(x, next) ? [x, next] : touch(prev, x) ? [prev, x] : [x]; }
    const act = xs.act && run[run.length - 1] === xs[xs.length - 1] ? ' ' + xs.act : '';
    return '‘' + run.map((x, k) => (k + 1 < run.length ? x.full + (x.glued ? '' : ' ') : x.say)).join('') + act + '’';
  }
  /* 이름말이 제목에 든 다른 글을 찾는다. full은 물은 말을 다 담은 글, part는 앞말(주제)이 제목에 든 글이다('영어 회화 스터디'의 '영어 회화') */
  function topicElse(env, an, xs, cur) {
    const ys = an.ys || {}, hi = Math.max(0, xs.findIndex(x => !x.place)), head = xs[hi], full = [], part = [], inT = (T, x, t) => (x.one ? x.one.test(t || '') : (x.own || x.ts).some(y => T.includes(y)));
    for (const e of env.agent.docs || []) {
      if (!e || e.id === cur.id || !e.hb || !e.date || e.date > env.today || (!ys.y && env.T - dnumOf(e.date) > 400) || (an.board && e.board !== an.board)) continue;
      const T = env.info.tAll.get(e.id) || env.flat(e.title || '');
      if (!xs.some(x => !x.light && inT(T, x, e.title)) && !xs.every(x => inT(T, x, e.title) || (x.learn && xs.some(y => !y.learn)))) continue;
      // 학년도를 적어 물었으면 그 해의 글만, 아니면 최근 1년 남짓의 글만 본다
      if (ys.y) { const y = env.info.ys.get(e.id) || {}; if (ys.sem ? !sameTerm(y, ys) : !(y.y === ys.y || (!y.y && e.date.startsWith(String(ys.y))))) continue; }
      if (sideNotice(env, an, e) || awayNotice(env, e) || stale(env, e)) continue;
      const src = topicSrc(env, e), at = xs.map(x => topicAt(env, x.own ? Object.assign({}, x, { ts: x.own }) : x, src));
      const close = (x, k) => [xs[k - 1] && [xs[k - 1], x], xs[k + 1] && [x, xs[k + 1]]].some(p => p && !p[0].one && !p[1].one && p[0].ts.some(a => p[1].ts.some(b => src.B.f.includes(a + b))));
      const real = xs.map(x => (x.one ? x.one.test(src.title) : x.ts.some(t => saidIn(x.learn ? src.K : src.T, t, true))));
      if (at.every((v, k) => (v === 'T' && (!xs[k].learn || real[k])) || (v === 'B' && xs[k].light && close(xs[k], k)))) full.push({ e, v: at.filter(v => v === 'T').length });
      else if (at[hi] === 'T' && (!head.light || at.every(v => v === 'T'))) part.push({ e, all: at.every(v => v === 'T'), v: xs.reduce((n, x, k) => n + (at[k] === 'T' ? x.v * (T.includes(x.w) ? 1 : 0.8) : at[k] === 'B' ? x.v * 0.4 : 0), 0), miss: xs.filter((x, k) => k !== hi && !(at[k] === 'T' && real[k])) });
    }
    const best = L => L.sort((a, b) => b.v - a.v || String(b.e.date).localeCompare(String(a.e.date)))[0] || null;
    // 이미 끝난 글이나 물은 말이 본문에만 있는 글보다, 제목이 모두 맞는 더 새로운 글을 앞세운다(지난 학기의 '영어 강좌'보다 이번 방학의 '영어회화 프로그램')
    const f = best(full), p = best(part), over = e => (e.per || []).length > 0 && e.per.every(x => x && (x.end || x.start) && (x.end || x.start) < env.today);
    return f && p && p.all && p.e.date > f.e.date && (f.v < xs.length || over(f.e)) ? { full: null, part: p } : { full: f, part: p };
  }
  async function topicCheck(res, env, plain, out) {
    const an = env.an, mode = out && out.reader && out.reader.mode;
    // 앞의 근거 확인이 이미 '확인 안 됨'으로 밝힌 답도, 곁들인 글이 상관없는 글이면 바꾸거나 뺀다
    const told0 = !!out && out.kind === 'near' && Array.isArray(out.groundMiss) && ((out.answerParts || [])[0] || {}).tag === '확인 안 됨';
    if (!an || !env.info || !out || !(told0 || (out.kind === 'found' && !out.groundMiss)) || env.fullBody === false || env.gate === 'off' || env.listAsk || GATE_LIST_MODES.has(mode) || out.unpostedTarget || (an.P && an.P.post)
      || env.via === 'followup' || (env.via === 'datelist' && mode !== 'single') || env.via === 'compare' || env.markRef) return out;
    if (an.P && an.P.topic === '' && (an.P.win || an.P.time)) return out;                       // '다음 달에 시작하는 신청'처럼 때만 물었으면 빠진 이름말도 없다
    const lead = (out.cards || []).find(c => c && c.kind !== 'menu' && c.id), id = (Array.isArray(out.sourceIds) && out.sourceIds[0]) || (lead && lead.id), d = id ? env.agent.byId.get(id) : null;
    if (!d || env.heldPick === d.id) return out;                                                // 물은 이름의 기간이 적힌 글을 골랐다
    const xs = topicWords(env, an);
    if (!xs.length || xs.length > TOPIC_MAX || xs.unsure) return out;
    const tl = env.info.tLit.get(d.id) || [];
    if (tl.length >= 3 && tl.every(w => an.qFlat.includes(w))) return out;                       // 공지 이름을 그대로 옮긴 질문
    const heads = (out.answerParts || []).flatMap(p => [p.tag].concat(String(p.text || '').split(/\s\/\s/).map(t => (/^(.{2,40}?)\s*[:：]\s/.exec(t) || [])[1]))).filter(Boolean).join('\n');   // 답에 쓰인 이름표들
    const said = (out.answerParts || []).map(p => (p.tag ? p.tag + ': ' : '') + String(p.text || '')).join('\n') || out.answer;       // 답은 칸마다 따로 읽는다
    const gap = topicGap(env, xs, d, said, heads);
    if (env.debug) env.topicDbg = xs.map(x => x.w + (x.light ? '~' : '')).join('+') + (gap ? ' 빠짐 ' + gap.miss.map(x => x.w).join('+') + ' 제목 ' + gap.got.toFixed(1) : ' 맞음');
    if (!gap || (gap.told && !an.facets.length)) return out;
    const alt = topicElse(env, an, xs, d);
    let soft = null;                                                                            // 주제는 맞지만 물은 것 하나가 적혀 있지 않은 글
    const read = async (e, near) => {
      const env2 = Object.assign({}, plain, { pin: e.id }, near ? { gate: 'off' } : {}), two = await refineOnce(res, env2);       // 가까운 글은 물은 말이 빠진 것을 이미 안다
      if (!near && two && Array.isArray(two.groundMiss) && (two.sourceIds || [])[0] === e.id) soft = two;
      if (!two || two.kind !== 'found' || two.groundMiss) return null;
      // 지금 답에 물은 말이 이름표로 적혀 있고 물은 항목도 있으면, 그 항목까지 찾은 글로만 바꾼다(다른 줄에 스친 말이면 제목이 맞는 글을 앞세운다)
      const tells = i => an.facets.every(f => f.key === 'limit' || ((i && i.covered) || []).includes('f:' + f.key));
      const now = topicLine(env, xs, heads) && (!!(out.reader && (out.reader.inBody || out.reader.inLine)) || tells(env.readInfo && env.readInfo.id === d.id ? env.readInfo : null));
      return gap.told && now && !tells(env2.readInfo) ? null : two;
    };
    if (env.debug) env.topicDbg += ' → ' + (alt.full ? '맞는 글 ' + alt.full.e.id : alt.part ? '가까운 글 ' + alt.part.e.id + ' ' + alt.part.v.toFixed(1) : '없음');
    if (alt.full) { const two = await read(alt.full.e); if (two) return two; }
    if (gap.told) return out;                                                                   // 제목은 달라도 물은 말이 모두 적힌 줄로 답했다
    // '외국인 휴학 신청'의 '외국인'처럼 묻는 사람을 가리킨 말만 빼면 맞는 글이 있으면, 그 말이 없다고 밝히고 그 글을 보여 준다
    const what = xs.filter(x => !R_TOPIC_WHO.test(x.w)), some = what.length > 0 && what.length < xs.length, fits = some && !topicGap(env, what, d, said, heads);
    if (fits && told0) return out;                                                              // 앞의 근거 확인이 이미 밝혔다
    const about = some && !fits ? topicElse(env, an, what, {}).full : null, told = fits ? out : about ? await read(about.e, true) : null;
    if (told) { const who = xs.filter(x => R_TOPIC_WHO.test(x.w)); return groundCaveat(told, who.map(x => '‘' + x.say + '’').join(', '), '아래는 가장 가까운 공지의 내용이에요.', 'near', who.map(x => x.say)); }
    // 앞말(주제)이 제목에 든 글은 가까운 글이다. 뒷말(종류)만 같은 글('사진 공모전' ↔ '졸업 사진')은 그 일과 상관이 없으므로 보여 주지 않는다
    let near = out, miss = gap.miss;
    // '연계전공'을 물었을 때의 '복수전공'처럼 한 낱말의 뒷부분이 제목에 맞은 글도 가까운 글이다
    const kin = xs.length === 1 && !!(xs[0].tails || []).length && xs[0].tails.some(t => saidIn(spanText(env.KS, cleanTitle(d.title)), t, true));
    const same = kin || gap.many || (!miss.includes(xs.find(x => !x.place) || xs[0]) && gap.got > 0 && Array.isArray(out.sourceIds) && out.sourceIds.length > 0);
    if (!same) {
      const two = alt.part ? await read(alt.part.e, true) : null;
      if (!two) {
        if (soft) return soft;                                                                 // 빠진 말을 밝힌 채로 그 글을 보여 준다
        const menu = (res.cards || [])[0];                                                     // 엔진이 그 이름의 홈페이지 메뉴를 찾아 두었으면 그 메뉴를 알려 준다. 빠진 말이 메뉴 이름에 없으면 그 메뉴도 물은 것이 아니다
        if (menu && menu.kind === 'menu' && res.kind === 'found' && miss.some(x => !x.light) && miss.every(x => x.ts && x.ts.some(t => env.flat(menu.title || '').includes(t)))) return res;
        return groundNone(res, out, topicSay(env, xs, miss), an.ys && an.ys.y ? '' : '최근 1년 사이 ');
      }
      near = two; miss = alt.part.miss.length ? alt.part.miss : miss;
    }
    if (same && told0) return out;
    const names = topicSay(env, xs, miss);
    return groundCaveat(near, names, '아래는 가장 가까운 공지의 내용이에요.', 'near', miss.map(x => x.say));
  }
  const refine = async (res, env) => {
    const plain = env && !env.pin ? Object.assign({}, env) : null, out = dropDated(await refineAll(res, env)), told = lookAhead(out, env);
    const at = !told || !env ? null : told.ahead ? (told.ahead.past ? told.ahead.id : null) : env.termAsk && told.kind === 'near' ? (told.sourceIds || [])[0] : null;
    const old = at ? env.agent.byId.get(at) : null, first = old ? firstOfTerm(env, env.an, old, termOfDoc(env, old)) : null;
    if (!first) return told;
    const e = Object.assign({}, plain, { pin: first.id }), two = await refineOnce(res, e).catch(() => null);
    return (two && two.kind === 'found' && !two.groundMiss && lookAhead(dropDated(two), Object.assign(e, { pin: null, an: env.an, termAsk: env.termAsk }))) || told;
  };
  /* 공지 하나로 답한 결과에, 다음에 올 학기의 글이 아직 없다는 말을 달아 둔다. 답 글에는 saysAhead가 맨 마지막에 붙인다(학과를 떼거나 메뉴를 견주는 앞 단계의 판단이 바뀌지 않게) */
  function lookAhead(out, env) {
    if (!out || !env || !env.an || !env.info || env.via === 'followup' || out.kind !== 'found' || out.groundMiss || !(out.reader && out.reader.mode === 'single')) return out;
    const d = env.agent.byId.get((out.sourceIds || [])[0]);
    if (!d) return out;
    try {
      const over = /마감됐어요|이미 지났어요/.test(((out.answerParts || [])[0] || {}).text || '');            // 신청이 끝났다고 답했다
      const yet = comingTerm(env, env.an, d, over), name = yet ? noticeName(d.title) : '';
      // '지금 할 수 있어?'에는 할 수 없다는 말이 먼저다. 해를 말하지 않았고 고른 글이 반년 안에 올라온 것이면 다음 차례는 멀었으므로 그 글의 내용부터 답한다
      const after = yet && (env.listZero || (!(env.termAsk || env.an.ys).y && env.T - dnumOf(d.date) < 183));
      const turn = after ? (isLater(d.title) ? null : { tag: '다음 공지', text: termTitle(yet.next, name) + ' 공지는 아직 올라오지 않았어요.' }) : yet ? null : nextTurn(env, env.an, d, over);      // '최종', '추가' 글은 먼저 올라오는 글이 따로 있어 다음 차례를 말하지 않는다
      if (yet && !after) return Object.assign({}, out, { ahead: { id: d.id, past: yet.past, head: notYetParts(env, d, yet), target: { label: termTitle(yet.next, name).slice(0, -name.length).trim(), topic: name, past: false } } });
      if (turn) return Object.assign({}, out, { ahead: { id: d.id, turn } });
    } catch (_) { /* 덧붙이는 말이라 못 만들어도 답은 그대로 둔다 */ }
    return out;
  }
  /* 달아 둔 말을 답에 붙인다. 다음 학기의 글이 아직 없으면 맨 앞에, 다음 차례를 알리는 말은 첫 항목 뒤에 둔다 */
  function saysAhead(out) {
    if (!out || !out.ahead) return out;
    const a = out.ahead, r = Object.assign({}, out);
    delete r.ahead;
    if (r.page || r.kind !== 'found' || r.groundMiss || (r.sourceIds || [])[0] !== a.id || !Array.isArray(r.answerParts) || !r.answerParts.length) return r;
    const parts = r.answerParts.slice();
    const past = p => p.tag === '확인 필요' && /지난 공지예요/.test(p.text), at = parts.findIndex(past);      // 새 공지가 아직 없다고 알려 주므로 같은 말은 뺀다
    const over = parts.findIndex(p => /\(마감 · \d+일 지남\)/.test(p.text));                       // 신청이 끝났다고 적은 줄
    if (a.turn && !a.turn.target && at < 0 && !(over >= 0 && over <= 1)) return r;
    if (a.turn) parts.splice(a.turn.target ? 0 : at >= 0 ? at : over + 1, 0, { tag: a.turn.tag, text: a.turn.text });
    r.answerParts = (a.turn ? parts : a.head.concat(parts)).filter(p => !past(p));
    r.answer = joinParts(r.answerParts);
    const target = a.turn ? a.turn.target : a.target;
    return target ? Object.assign(r, { kind: 'near', unpostedTarget: target }) : r;
  }
  async function refineAll(res, env) {
    if (res && res.kind === 'none' && res.noneWhy === 'scope') return res;      // 엔진이 공지 밖 정보라고 본 질문은 그대로 둔다
    const plain = env && !env.pin ? Object.assign({}, env) : null;
    const fresh = plain && R_PASS_ASK.test(String(env.rawQ || '')) ? plain : null;
    const first = await refineOnce(res, env);
    const body = plain && !fresh ? await fromBody(res, env, plain, first) : first;
    const line = plain && !fresh ? await fromLine(res, env, plain, body) : body;
    const out = plain && !fresh ? await topicCheck(res, env, plain, line).catch(() => line) : line;
    if (!fresh || tellsResult(out)) return out;
    const asked = to => { const e = Object.assign({}, fresh, { raw: null }); for (const k of ['rawQ', 'askQ', 'normQ']) if (e[k]) e[k] = String(e[k]).replace(R_PASS_ASK, to).replace(/\s+/g, ' ').trim(); return e; };
    const about = await refineOnce(res, asked(' 신청 '));
    const id = about && about.kind === 'found' && Array.isArray(about.sourceIds) ? about.sourceIds[0] : null;
    if (!id) return out;
    const two = await refineOnce(res, Object.assign(asked('결과 발표'), { pin: id }));
    return tellsResult(two) ? two : out;
  }

  /* ───────── 방금 본 공지에 이어 묻는 말 ─────────
   * '어떤 서류가 필요해?', '언제까지야?'처럼 주제 낱말 없이 공지라면 으레 적혀 있는 것만 물으면 방금 본 공지에 대한 질문이다.
   * 남은 낱말이 있어도 그 공지 본문에 있고 다른 공지 제목에는 드문 말이면 이어 묻는 말이다.
   * 따로 공지가 있는 일을 물었거나 목록을 달라고 했으면 새 질문이다. */
  const R_THIS = /(?:^|\s)(?:이|그|저|해당|위|방금|아까)\s*(?:본\s*|그\s*)?(?:공지|글|안내|대회|행사|프로그램|장학금|공모전|캠프|특강)|(?:^|\s)(?:이거|그거|이건|그건|이게|그게|이것|그것|요거|여기|거기|여긴|거긴)/;
  const R_ELSE = /말고|빼고|(?:^|\s)(?:또\s*)?다른(?!\s*(?:전공|학과|학부|학년|학교|대학|사람|팀|날|때|방법|시간|조건|서류|곳|데|캠퍼스))|비슷한|(?:^|\s)(?:새로|새로운|최근|요즘|새롭게)(?:에)?(?:\s|$)|최신|목록|추천해|(?:^|\s)(?:너|넌|너는|니가|네가|당신)(?:\s|$)/;
  const R_BUT_ITEM = /([가-힣]{2,8}?)\s*(?:말고|빼고|(?:이?외에)|제외하고)\s*(?:도\s*)?/g;
  const R_POSTS = /공지(?!\s*(?:에|된|한|했))|게시[글물]|(?:^|\s)글(?:들)?(?:은|이|을|도)?(?=\s|$)/;
  const R_TO_BRING = /(?:준비|제출|필요|주의|유의|조심|챙기|챙길|챙겨|가져갈|가져가|낼|내야|내는|써야|쓸|알아야|알아둘)(?:\s*(?:할|한|하는|해야|될|되는|된|인|는|은|있는|던))*\s*(?:거|것|게|점|건)/g;
  const R_PICK = /(?:거|것|게)(?:들)?(?:은|이|가|도|좀)?\s*(?:좀\s*)?(?:뭐|뭔|무엇|무슨|어떤|있|없|알려|보여|찾|골라|모아|정리|다|전부)/;
  const R_DAY_LIST = /(?:오늘|금일|내일|모레|글피|주말|(?:이번|다음|지난|저번)\s*(?:주|달|학기)|금주|차주|이달|내달)[^?？]{0,12}(?:알려|보여|뭐|있|목록|정리|모아)/;
  const R_YES_NO = /(?:야|예요|에요|인가요?|일까요?|인지|이지|맞아요?|맞나요?|돼요?|되나요?|될까요?|되죠|되지|되니|됩니까|가능해요?|가능한가요?|가능할까요?|해요?|하나요?|있어요?|있나요?|늦어요?|늦나요?)\s*[?？!.]*\s*$/;
  const R_ANY = /(?:뭐|뭔가|무엇|무슨|어떤)(?:가|게)?\s*(?:[가-힣]+\s*)?(?:있|없|열|모집)|(?:있어|있나|있니|있을까|있는지|있습니까|없어|없나)/;
  // 그 말만으로 공지의 내용을 묻는 말
  const R_ASKS_IT = /자세히|상세|내용|요약|정리해|설명해|링크|주소|원문|까지(?:야|만|도|는|인|이|\s*(?:돼|되|가능|내|해|신청|접수|제출|받))|(?:^|\s)돈(?:을|은|도|이)?\s*(?:내|들|받|줘|주)|(?:^|\s)(?:꼭|반드시|무조건|혼자|팀으로|팀이|개인으로)(?=\s|$)|^(?:그럼\s*|그러면\s*)?(?:신청|접수|제출|지원|참가|참여)(?:은|는)?\s*[?？]*$/;
  // 때마다 따로 공지가 올라오는 학교 일. 방금 본 공지와 상관없이 새로 찾는다
  const R_SCHOOL_WORK = /학점\s*(?:포기|교류|취소)|성적\s*(?:확인|열람|조회|이의|정정|공시|처리|발표|입력)|전공\s*(?:변경|배정|신청|선택|탐색)|(?:수강|강의)\s*(?:신청|정정|포기|취소|변경|평가|계획)|학적\s*변[동경]|졸업\s*(?:요건|유예|사정|작품|논문|시험|식|앨범|사진)|재\s*수강|등록금\s*(?:을|은|이)?\s*(?:납부|고지|기간|일정|언제|분할|얼마|인상|동결|대출)|기숙사|생활관|학생증|도서관|통학\s*버스|셔틀|와이파이|학식|증명서(?:는|은|를|을)?\s*(?:(?:재)?발급(?!\s*(?:필요|받아야))|어디서|떼|뽑|어떻게\s*(?:떼|뽑|발급|받))/;
  // 학교 전체의 날짜. 그 일을 알리는 공지를 보고 있던 때만 그 공지에 이어 묻는 말이다
  const R_SCHOOL_DAY = /(시험)\s*기간|(성적)(?:은|이)?\s*언제|((?:중간|기말)\s*(?:고사|시험))|(개강|종강|졸업식|입학식|학위\s*수여식)(?:은|는|이)?\s*언제/;
  const oneOf = a => new RegExp('^(?:' + a.join('|') + ')$');
  // 어느 공지에나 붙는 항목, 신청하는 사람의 신분, 행사라면 으레 묻는 것
  const NOTICE_ITEM = oneOf([
    '준비(?:물|사항)?|제출물|서류|신청서|지원서|양식|서식|증빙(?:서류|자료)?|자료|파일|원본|사본|분량|형식|용량|글자수|서명|도장|추천|추천서|자기소개서|자소서|계획서|동의서',
    '기간|기한|일정|마감일?|시작일?|종료일?|요일|시간|당일|첫날|마지막날?',
    '자격|조건|요건|대상자?|해당|기준|제한|이상|이하|미만|초과|나이|연령|학년|[1-6]학년|막학기|초과학기생?|신입생|새내기|재학생|휴학생|복학생|편입생|졸업생|졸업예정자?|수료생|대학원생|대학원|학부생|유학생|외국인|일반인|직장인|교직원|타대생|타대학생|타교생|고등학생|군인|미필|군필|장애학생|내국인|남자|여자|남학생|여학생|비전공자?',
    '방법|절차|순서|온라인|오프라인|인터넷|비대면|대면|방문|우편|팩스|메일|이메일|홈페이지|사이트|포털|링크|주소|창구|대리|대신|직접|구글폼|큐알|qr',
    '장소|위치|건물|강의실|교실|층|호실?|줌|zoom',
    '문의처?|연락처?|전화(?:번호)?|담당(?:자|부서)?|부서|사무실|주최|주관|상담|누구(?:한테|에게)?',
    '비용|금액|요금|참가비|회비|응시료|수수료|납부|입금|계좌|통장|환불|무료|유료|공짜|돈',
    '혜택|특전|상금|상품|상장|시상|부상|지원금|지급|보상|기념품|수료증|이수증|확인서|가산점',
    '인원|정원|팀|팀원|팀장|개인|단체|혼자|친구|경쟁률|명수',
    '선발|선정|심사|평가|배점|점수|합격자?|불합격|탈락|결과|발표|통보|면접|서류전형|전형|추첨|선착순|후보|예비',
    '신청|접수|제출|지원|응모|참가|참여|모집|진행|작성|확인|변경|수정|취소|철회|포기|연장|추가|재신청|재제출|중복|신청개수|동시|발급|수령|통과|완료|미리|늦게|지각|불참|결석|출석|노쇼',
    '주의(?:사항|점)?|유의(?:사항|점)?|불이익|벌점|페널티|패널티|문제|필수|의무|선택',
    '요약|정리|내용|상세|세부|설명|본문|원문|전문|주제|과제|목적|취지|차이|이유',
    '복장|노트북|식사|식비|점심|저녁|간식|다과|숙소|숙박|교통비|교통|녹화|녹음|촬영|다시보기|영어로|한국어로|한글로|번역',
  ]);
  const NOTICE_TIME = /^(?:오늘|내일|모레|주말|평일|휴일|공휴일|방학|방학중|방학때|오전|오후|아침|저녁|밤|낮|새벽|야간|학기중|시험기간|학기|첫학기|이번학기|다음학기|내년|올해)$/;       // '주말에도 돼?'처럼 그때 되는지를 물을 때
  // 그것만 따로 알리는 공지도 있는 말. 조건이나 받는지, 묻는 사람의 처지를 말할 때만 항목으로 본다
  const NOTICE_COND = [
    [/^(?:성적|학점|평점|전공|학과|학부|단과대학?|병역|어학|공인어학|토익|토플|오픽|자격증)$/, /기준|제한|조건|상관|무관|관계\s*없|이상|이하|넘|낮|높|나쁘|나빠|안\s*좋|반영|몇\s*점|필요|있어야|없어도|없으면|(?:도|만)\s*(?:돼|되|될|가능|봐|보|인정|신청|지원|참가|해당|있)/],
    [/^(?:수업료|교재비|재료비|교재)$/, /(?:수업료|교재비?|재료비)(?:도|는|은|가|이|를|을)?\s*(?:따로\s*|별도로\s*)?(?:있|없|내|들|얼마|무료|사야|필요)/],
    [/^(?:학점|마일리지|봉사시간|봉사|인정)$/, /(?:학점|마일리지|봉사\s*시간|포인트)(?:도|은|이|을)?\s*(?:인정|줘|주나|주는|받|나와|나오|몇|얼마|돼|되)/],
    [/^(?:재학|휴학|복학|졸업|졸업인증|군휴학)$/, /(?:휴학|재학|복학|졸업|취업|입대|군\s*복무)\s*(?:중|예정|상태|했|하고|한\s*(?:사람|학생)|앞두)/],
  ];
  const R_NEEDED = /([가-힣]*(?:서|(?<!인)증|사본|통장|면허|여권|사진|성적표|등본|초본|이력서))(?:도|은|는|이|가|을|를)?\s*(?:꼭\s*|따로\s*)?(?:내야|제출|필요|있어야|준비|가져|챙겨|써야|첨부)/;    // '재학증명서도 내야 해?'
  // 공지의 종류를 부르는 말. 앞 공지 제목에 있는 종류면 그 공지를 부른 것이다
  const NOTICE_KIND = /^(?:공모전|대회|경진대회|경연대회|챌린지|해커톤|콘테스트|캠프|특강|세미나|설명회|워크숍|워크샵|포럼|강연|박람회|프로그램|행사|교육|과정|수업|강의|활동|체험|투어|클리닉|동아리|멘토링|멘토|인턴|인턴십|봉사|장학금|장학생|장학|근로|시험|검정|스쿨|클래스|모임|서포터즈|기자단|공연|전시|축제)$/;
  // 한 공지 안에 딸린 순서. 다른 공지 제목에도 흔한 말이라 그 공지에 적혀 있을 때만 이어 묻는 말로 본다
  const NOTICE_PART = /^(?:ot|오티|오리엔테이션|설명회|간담회|발대식|수료식|시상식|해단식|본선|예선|결선|서류심사|본심사|최종심사|사전교육|발표회|면담)$/;
  // '신청할 수 있는 장학금 알려줘'처럼 그런 공지를 찾아 달라는 말
  const listsKind = (q, w) => new RegExp('(?:는|은|한|인|된|될|할|던|같은)\\s+(?:[가-힣]+\\s+)?' + w + '(?:을|를|은|이|도|들|들을)?\\s*(?:좀\\s*)?(?:알려|보여|찾|추천|골라|모아|정리|목록|소개|[?？.]|$)').test(q);
  /* 앞 공지와 상관없는 학교 일이나 학교 날짜를 묻는 말인지. 앞 공지 제목이 바로 그 일이면 아니다 */
  const asksSchool = (q, title) => [R_SCHOOL_WORK, R_SCHOOL_DAY].some(re => { const m = re.exec(q); return !!m && !String(title || '').includes(m[0].slice(0, 2)); });
  /* '뭐 주는데?', '나도 할 수 있어?', '이미 끝났어?'처럼 무엇에 대한 것인지 적지 않은 짧은 말. 방금 본 공지에 대한 말일 수밖에 없다. [꼴, 바꿔 물을 말] */
  const AGAIN_BARE = (() => {
    const lead = '^(?:(?:그럼|그러면|그런데|근데|혹시|그래서|그리고|아|음|이거|그거|이건|그건|이게|그게|여기|거기|여긴|거긴)\\s*)*', tail = '[가-힣]{0,6}(?:\\s+(?:수\\s*)?(?:있|없|돼|되|거|건|한\\s*거|된\\s*거|가능|괜찮|않)[가-힣]{0,6})?\\s*[?？!.~]*$', re = s => new RegExp(lead + '(?:' + s + ')' + tail);
    return [
      [re('(?:뭐|뭘|무엇을?|무얼|어떤\\s*(?:걸|거|것을?))\\s*(?:좀\\s*)?(?:주는|주나|주니|주시|주던|줘|받는|받아|받을\\s*수\\s*있|받게|지원(?!\\s*자격))|(?:좋은\\s*점|장점|이득|메리트|얻는\\s*(?:거|것|게))(?:이|은|는|가|도)?\\s*(?:뭐|뭔|있|무엇)'), '혜택이 뭐야?'],
      [re('(?:나|저|우리|저희)(?:는|도)?\\s*(?:할\\s*수\\s*있|돼|되|가능|신청|참여|참가|지원|해당|들을\\s*수\\s*있|받을\\s*수\\s*있)|(?:내가|제가)\\s*(?:해도|할\\s*수\\s*있|신청|참여|참가|지원|들을\\s*수\\s*있|받을\\s*수\\s*있)'), '누가 신청할 수 있어?'],
      [re('(?:이미|벌써|아직|아직도|여전히)\\s*(?:안\\s*)?(?:끝|마감|닫|지났|해|하고|하나|하는|열려|열리|받|되|돼|가능|신청|접수|모집|유효|진행)|(?:끝났|끝난|마감됐|마감된|마감했)'), '지금 신청할 수 있어?'],
      [re('(?:뭐|뭘|무엇을?|무얼)\\s*(?:부터\\s*|먼저\\s*)?(?:하면|해야|할까|하지)|(?:신청|접수|지원|참가|참여|등록)만\\s*(?:하면|해도)'), '신청 방법 알려줘'],
      [re('(?:(?:더|또|따로|추가로|그\\s*밖에|그\\s*외에)\\s*)*(?:낼|제출할|챙길|준비할|(?:제출해|준비해|내|챙겨)야\\s*(?:하는|할|되는|될))\\s*(?:거|것|게|서류|자료)(?:\\s*(?:뭐|뭐가|또|더))?'), '필요한 서류가 뭐야?'],
      [re('(?:면제|제외|예외)(?:되는|되|인|대상)?\\s*(?:사람|학생|경우|대상자?|조건)?(?:이|가|도|은|는)?\\s*(?:따로\\s*)?(?:있|없|누구|뭐)'), ''],
      [re('(?:(?:다음|나중|내년|다음\\s*(?:학기|달|해|번))(?:에|에도|에는)?\\s*)?(?:또|매년|매\\s*학기|매달|매월|매번|계속|정기적으로)\\s*(?:해|하나|하는|있|열|모집|뽑|신청|접수|올라|나와|나오|진행|돼|되)'), ''],
    ];
  })();
  const R_DESK_NAME = /(?:팀|처|과|부|센터|실|원|관|대학|사업단|본부|연구소)$/;
  const LATIN_DF = new WeakMap();
  /* 영문 이름이 든 제목 수. 'ot'가 'robot' 속에 든 것은 세지 않는다 */
  function latinDf(env, w) {
    let m = LATIN_DF.get(env.agent.docs); if (!m) LATIN_DF.set(env.agent.docs, m = new Map());
    if (!m.has(w)) { const re = new RegExp('(?<![a-z0-9])' + w + '(?![a-z0-9])', 'i'); m.set(w, env.agent.docs.reduce((n, d) => n + (re.test(d.title || '') ? 1 : 0), 0)); }
    return m.get(w);
  }
  /* 돌려주는 값: ''(새 질문), 'item'(항목만 물음), 'body'(그 공지 본문에 있는 말로 물음) */
  function asksAbout(env, d) {
    const q = String((env && env.rawQ) || '').replace(/\s+/g, ' ').trim();
    if (!d || !q || q.length > 90) return '';
    env.flat = makeFlat(env.KS); env.T = dnumOf(env.today); env.info = corpusInfo(env);
    const said = R_THIS.test(q), yesNo = R_YES_NO.test(q);
    const kept = q.replace(R_BUT_ITEM, (m, w) => (NOTICE_ITEM.test(w) ? w + ' ' : m));                                            // '신청서 말고 뭐 내?'는 다른 공지를 찾는 말이 아니다
    if (R_ELSE.test(kept) || (!said && (R_POSTS.test(q) || R_PICK.test(q.replace(R_TO_BRING, ' ')) || R_SCHOOL_WORK.test(q) || (R_DAY_LIST.test(q) && !yesNo)))) return '';
    if (kept !== q) env.rawQ = kept.replace(/\s+/g, ' ').trim();
    const an = analyze(env), P = an.P || {}, facet = k => an.facets.some(f => f.key === k);
    if (P.post || P.dept || (P.win && !yesNo)) return '';
    const butOut = q.replace(R_BUT_ITEM, (m, w) => (NOTICE_ITEM.test(w) ? '' : m)).trim();                                          // '신청서 말고 더 낼 거 있어?'에서 앞말을 뺀 꼴
    if (AGAIN_BARE.some(x => x[0].test(q) || x[0].test(butOut))) return 'item';
    const flat = env.flat, title = flat(cleanTitle(d.title)), day = said ? null : R_SCHOOL_DAY.exec(q); if (day && !title.includes(flat(day.slice(1).find(Boolean)))) return '';
    const raw = [d.body, typeof d.ocr === 'string' ? d.ocr : ''].concat((d.att || []).map(a => (a && (a.n || a.name)) || '')).join(' '), body = flat(raw);
    const all = gateWords(env), toks = q.split(/[\s?!.,？]+/).map(flat).filter(Boolean), cut = w => { let x = w; for (let k = 0; k < 3; k++) { const c = x.replace(R_GATE_JOSA, ''); if (c === x || c.length < 2) break; x = c; } return x; };
    const rare = w => w.length >= 2 && (/^[a-z0-9]+$/.test(w) ? new RegExp('(?<![a-z0-9])' + w + '(?![a-z0-9])', 'i').test(raw) && latinDf(env, w) < 12 : body.includes(w) && env.info.titleDf(w) < 12);
    let labels = null;                                                       // 그 공지의 항목 이름들
    const named = w => { labels = labels || parseBody(d, env.info).items.map(it => flat(it.label || '')).filter(l => l && l.length <= 24); return w.length >= 2 && labels.some(l => l.includes(w)); };
    const need = (R_NEEDED.exec(q) || [])[1] || '', when = facet('when') || facet('how') || facet('where');
    let items = 0, inBody = 0, inName = 0;
    const seen = w => { inBody++; if (named(w)) inName++; };
    for (const g of an.groups) {
      if (g.aux || !g.said || /^(?:[이그저요]건|[이그저요]거|[이그저요]게|[이그]것[만도은이]?|누구)$/.test(g.label)) continue;
      const lit = (g.lit || []).map(flat).filter(Boolean);
      const at = all.find(w => w === g.label) || all.find(w => w.startsWith(g.label)) || all.find(w => lit.some(l => w.includes(l))) || all.find(w => w.includes(g.label)) || g.label;
      const full = cut(at), names = [g.label, at, full, full.replace(R_GATE_COPULA, ''), at.replace(/(?:이야|야|이에요|예요|인가요?)$/, '')];
      const is = re => names.some(n => re.test(n));
      if (is(NOTICE_ITEM) || (yesNo && is(NOTICE_TIME)) || (need && need.includes(g.label))) { items++; continue; }
      if (NOTICE_COND.some(([re, ask], k) => is(re) && ask.test(q) && !(k < 2 && when))) { items++; continue; }
      const sort = names.find(n => NOTICE_KIND.test(n));
      if (sort && !said) {
        if (R_ANY.test(q) && new RegExp(sort + '도\\s').test(q) && body.includes(sort)) { inBody++; continue; }                 // '설명회도 있어?'
        if (R_ANY.test(q) || listsKind(q, sort)) return '';
      }
      if (sort && title.includes(sort) && (an.facets.length || an.statusQ)) { items++; continue; }
      if (names.some(n => NOTICE_PART.test(n)) && (/^[a-z]+$/.test(full) ? new RegExp('(?<![a-z0-9])' + full + '(?![a-z0-9])', 'i').test(raw) : body.includes(full)) && (an.facets.length || yesNo)) { inBody++; continue; }
      if (!g.known && !nounLike(env, g, all)) continue;                        // '받아', '뽑아' 같은 풀이말
      if (rare(full)) { if (facet('contact') && R_DESK_NAME.test(full)) return ''; seen(full); continue; }
      if (named(full) && (an.facets.length || yesNo) && !R_ANY.test(q)) { seen(full); continue; }      // 그 공지에 그 이름의 항목이 따로 있다
      // 두 낱말을 이은 이름('발표 영상')이 본문에 있으면 그 이름으로 본다
      const i = toks.findIndex(t => t === at || t.includes(g.label)), near = i < 0 ? [] : [i > 0 ? cut(toks[i - 1]) + full : '', toks[i + 1] ? full + cut(toks[i + 1]) : ''];
      const joined = near.find(w => w.length > full.length + 1 && rare(w)); if (joined) { seen(joined); continue; }
      return '';
    }
    if (inBody) return inBody === inName ? 'item' : 'body';
    return items || an.facets.length || an.consequenceQ || an.teamQ || (an.statusQ && P.time === 'open') || need || R_ASKS_IT.test(q) || (said && !/[거것]\s*(?:있|알려|보여)/.test(q)) ? 'item' : '';
  }

  /* 이어 묻는 말은 짧고 말하듯이 묻는다. 답 읽기가 아는 말로 바꾼다. [찾는 꼴, 바꿀 말] */
  const AGAIN_SAY = [
    [/(?:담당|주관|주최|어느|무슨|어떤)\s*(?:하는\s*)?(?:부서|팀|기관|사무실)|부서(?:가|는|은)?\s*(?:어디|뭐)|(?:어디(?:에|로|다|에다)?|누구(?:한테|에게)?)\s*(?:물어|여쭤|문의|연락|전화)|어디서\s*(?:올린|낸|하는)\s*(?:거|건|공지)/, '문의처 알려줘'],
    [/(?:며칠|몇\s*일|얼마(?:나|큼)?)\s*(?:이나\s*)?남|늦(?:으면|게|어도)|(?:기간|기한|마감일?|날짜)\s*(?:이|을|가)?\s*(?:지나|놓치|넘)|놓치면/, '언제까지야?'],
    [/^(?:그럼\s*|혹시\s*)?(?:무료|공짜|유료)/, '비용이 얼마야?'],
    [/주의\s*(?:할|사항|점)|조심할|유의할/, '유의사항 알려줘'],
    [/^(?!.*(?:언제|까지|어디|어떻게|몇|분량|형식|용량|크기|방법|기한|마감|수정|변경)).*(?:제출물|(?:제출|준비)\s*(?:해야\s*)?(?:하는|할)\s*(?:거|것|게|자료))/, '필요한 서류가 뭐야?'],
    [/(?:(?:이것|그것|이거|그거)만?|[가-힣]{1,8}(?:서|서류|증|원|표|본|장|파일|양식)만)\s*(?:내|제출하|준비하|챙기|있으|쓰|작성하)면\s*(?:돼|되)/, '필요한 서류가 뭐야?'],
  ];
  /* '배점은 어떻게 돼?'는 방법이 아니라 그것이 무엇인지 묻는 말이다. '신청은 어떻게 돼?'와 '늦으면 어떻게 돼?'는 그대로 둔다 */
  const R_WHAT_HOW = /([가-힣A-Za-z]+?)\s*(?:은|는|이|가)?\s*어떻게\s*(?:돼|되|될)(?:는지|나|니|어|지)?(?:요)?\s*(?:알려\s*(?:줘|주세요))?\s*[?？!.]*$/;
  const whatIs = q => q.replace(R_WHAT_HOW, (m, w) => (/(?:신청|접수|지원|참가|참여|제출|등록|납부|취소|환불|변경|[면고서])$/.test(w) ? m : w + ' 알려줘'));
  const R_AGAIN_LINK = /원문|링크|주소(?!지)|url/i, R_AGAIN_FILE = /첨부|붙임|양식|서식|파일|다운(?:로드|\s*받)|(?:신청서|지원서)\s*(?:는|은|가|좀)?\s*(?:어디|있|받|줘|주세요)/;
  const R_AGAIN_DAY = /^(?:그럼\s*|혹시\s*)?(?:오늘|내일|모레|주말|평일|방학|(?:이번|다음)\s*(?:주|달)|\d{1,2}\s*(?:월|\/)\s*\d{1,2}\s*일?|[월화수목금토일]요일)/;
  const R_AGAIN_ALL = /요약|정리해|(?:간단|간략|자세)[히하한]|상세|설명해|(?:무슨|어떤|전체|전부)\s*(?:내용|공지|글)|내용\s*(?:이|은|을|좀)?\s*(?:뭐|뭔|알려|보여|어떻|[?？]|$)/;
  const R_AGAIN_BRING = /준비물|^(?:그럼\s*|혹시\s*)?(?:(?:뭐|뭘|무엇을?|무얼)\s*)?(?:따로\s*|미리\s*|더\s*)?(?:준비|챙겨|챙길|가져가|가져와|들고)[가-힣]*\s*(?:할|갈|올|야)?\s*(?:거|것|게|해|하|돼|되|있|[?？]|$)/;
  // 이름이 곧 물은 값인 말. 같은 종류의 다른 값(상금 ↔ 등록금)으로 답하지 않는다
  const R_COND_NAME = /^(?:성적|학점|평점|전공|학과|병역|어학|토익|토플|오픽|자격증)$/;
  // 그 자체가 묻는 종류인 말. 공지에는 다른 이름(수상작 발표, 심사 기간)으로 적혀 있을 수 있다
  const R_KIND_NAME = /^(?:결과|발표|합격자?|합격자발표|선정|선발|심사|평가|뽑아|서류|준비물|대상|자격|조건|비용|금액|장소|위치|인원|방법|절차|혜택|특전)$/;
  const R_FEE_NAME = /^(?:참가|수강|수업|응시|등록|교육|교재|재료|이용|사용|입장|회)(?:비|료|비용)$/;
  const R_VALUE_NAME = /^(?:상금|상품|상장|시상|부상|혜택|특전|지원금|보상|기념품|수료증|이수증|확인서|식사|점심|저녁|간식|숙소|교통비|노트북|복장|주차|면접|추첨|환불)$/;
  /* 이어 물은 말이 찾는 것. ask: 질문에서 바로 알아보는 꼴, facet: 질문 종류, name: 없다고 할 때 부르는 이름,
   * label: 그 항목의 이름표(띄어쓰기를 뺀 것), word: 항목으로 적혀 있지 않을 때 대신 보여 줄 줄의 말 */
  const ABOUT = [
    { key: 'pick', ask: /(?:어떻게|뭘로|무엇으로|무슨\s*기준으로)\s*(?:뽑|선발|선정|평가|심사)|(?:선발|선정|심사|평가)\s*(?:은|는|이|가|을|를)?\s*(?:기준|방법|방식|절차|어떻게\s*(?:돼|되|될|해|하|진행))/, name: '선발 기준', label: /^(?!.*(?:성적|강의|수업|교과목?|만족도|학업|상대|절대)\s*평가)[가-힣A-Za-z0-9]{0,16}?(?:선발|선정|심사|평가|전형|채점)(?:방법|기준|절차|방식)?(?:및(?:선발|선정|심사|평가|발표|추천|배점)?)?(?:방법|기준|절차|방식|항목|내용)(?:및.*)?$/, word: /선착순|추첨|면접\s*(?:후|을|은|심사|평가|일정|[:：])|(?:서류|심사|평가|성적|고려)[^.]{0,24}(?:통해|통하여|거쳐|고려|의거)[^.]{0,40}(?:선발|선정)|우선\s*선발|(?:서류|면접|발표|필기|실기)\s*전형\s*(?:[:：]|일정|후|을|은|및)|(?:\d\s*차|서면|서류|발표|작품|예선|본선)\s*(?:서면\s*|서류\s*|발표\s*|작품\s*)?(?:평가|심사)/ },
    { key: 'must', ask: /필수(?:야|인가|예요|에요|인지|\s*[?？]?$)|꼭\s*(?:해야|가야|내야|들어야|신청|참여|참석)|의무(?:야|인가|예요|인지)|(?:안|않)\s*(?:해도|가도|내도|들어도)\s*(?:돼|되|괜찮)/, name: '꼭 해야 하는지', label: /^(?:필수|의무)/, word: /필수|의무(?!\s*복무)|반드시\s*(?:참석|참여|신청|이수|수강|제출|등록)/ },
    { key: 'again', ask: /(?:^|\s)(?:또|매년|매\s*학기|매달|매월|매번|정기적으로)\s*(?:해|하나|하는|있|열|모집|뽑|신청|접수|올라|나와|나오|진행|돼|되)/, name: '다음에 또 하는지', label: /^$/, word: /(?:매년|매\s*학기|매월)[^.]{0,16}(?:모집|선발|신청|접수|진행|운영|개최|시행|실시)|정기\s*(?:모집|선발|신청)|상시|수시\s*(?:모집|접수|선발)|(?:하반기|상반기|차기|다음\s*(?:학기|해|회차)|내년)[^.]{0,20}(?:모집|선발|신청|진행|예정)|추가\s*(?:모집|선발|접수)/ },
    { key: 'skip', ask: /(?:안|못)\s*(?:하|내|가|들으|받으|지키)(?:면|게\s*되면)\s*(?:어떻게|어떡|뭐|무슨|불이익|어찌)|(?:미신청|미제출|미참여|미이수|불참)\s*(?:시|하면|이면)|불이익/, name: '하지 않았을 때 어떻게 되는지', label: /불이익|미(?:신청|제출|이수|참여|복학|등록)/, word: /불이익|제적|미(?:신청|제출|이수|참여|복학|등록|수강)(?!자\s*(?:명단|대상))|하지\s*않(?:을|으면)|자동\s*취소|처리됨|간주/ },
    { key: 'fail', ask: /(?:떨어지|떨어졌으|탈락하|탈락되|불합격하|선발\s*안\s*되|안\s*뽑히|못\s*뽑히)면/, name: '떨어졌을 때 어떻게 되는지', label: /탈락|불합격|미선발|예비/, word: /재신청|재지원|탈락|불합격|미선발|예비\s*(?:합격|순위|번호)|추가\s*(?:선발|모집|합격)/ },
    { key: 'pay', ask: /얼마(?:나|를|씩|만큼)?\s*(?:받|줘|주나|주는|줍|지급|지원)|(?:장학금|지원금|활동비|시급|급여)\s*(?:은|는|이)?\s*얼마/, facet: 'cost', name: '받는 금액', label: /^(?:지원금액?|지급금액?|지급액|장학금액?|장학금|상금|시상(?:내역|규모|금액?)?|시급|급여|활동비|수당|지원(?:내용|규모|사항)|(?:활동|참가|참여|수상|특별)?(?:혜택|특전))$/, word: /(?:지원금|장학금(?!\s*(?:신청|선발|안내))|상금|수당|시급|급여|활동비|마일리지|상품권|기프티콘|쿠폰|기념품)[^.]{0,20}(?:\d\s*(?:만|천|억)?\s*원|지급|제공|수여|지원|증정|드립)|\d[\d,]*\s*(?:만|천)?\s*원[^.]{0,24}(?:지원|지급|수여|제공|증정|드립)/ },
    { key: 'long', ask: /몇\s*시간\s*(?:이나\s*|정도\s*|동안\s*)?(?:해|하|걸|진행|들어|듣|짜리|이야|인가|[?？]?$)|얼마나\s*(?:오래|걸)/, name: '걸리는 시간', label: /(?:운영|교육|진행|수업|강의|활동|소요|행사|총|기간및)시간$/, word: /(?:약|총|각|매회|회당|1인당|하루|1일)\s*\d+(?:\.\d+)?\s*(?:시간|분)|\d+\s*시간\s*(?:과정|동안|씩|진행|소요)|\d+\s*분\s*(?:간|동안|씩|진행|소요)/ },
    { key: 'cost', facet: 'cost', name: '비용', label: /^(?:참가|수강|등록|응시|교육|재료|이용|사용|입장|관리|관|회)(?:비|료)$|^(?:비용|금액|요금|가격|납부금액?|참가비용)$/, word: /참가비|수강료|응시료|등록비|회비|교육비|재료비|이용료|사용료|입장료|비용|자부담|무료|유료/ },
    { key: 'docs', facet: 'docs', name: '제출 서류', label: /(?:제출|구비|필요|신청|지원|첨부|증빙|접수)?서류$|^(?:제출|준비)물|^제출자료/, word: /서류(?!\s*(?:평가|전형|심사|합격|면접))[^.]{0,30}제출|신청서|지원서|(?:신청|지원|접수)\s*양식|증빙|증명서|보고서|(?<!강의|운영\s?)계획서|동의서|사본|지참/ },
    { key: 'result', facet: 'result', name: '결과 발표', label: /(?:발표|통보)(?!(?:평가|심사|자료|영상|자|회|대회|주제|순서|시간|방식|방법|준비))|^(?:선발|선정|심사|평가)(?:기간|일정|일|일자)$/, word: /(?:결과|합격자|선정자|수상자|입상자|수상작|당선작|대상자|선발자)[^.]{0,12}(?:발표|통보|공지|안내|게시)|(?:선발|선정|심사)\s*(?:기간|결과|일정)/ },
    { key: 'benefit', facet: 'benefit', name: '혜택', label: /혜택|특전|지원(?:내용|사항|금액?|규모)$|^시상|상금|장학금|마일리지/, word: /혜택|특전|상금|시상|마일리지|수료증|이수증|지급|제공|수여/ },
    { key: 'credit', facet: 'credit', name: '학점 기준', label: /학점|평점|성적/, word: /학점|평점|성적/ },
    { key: 'how', facet: 'how', name: '신청 방법', label: /방법$|절차$|^(?:신청|접수|제출)처$/, word: /(?:신청|접수|제출|참여|참가)[^.]{0,20}(?:방문|메일|시스템|홈페이지|링크|구글|폼)|(?:방문|메일|시스템|홈페이지|링크|구글|폼)[^.]{0,20}(?:신청|접수|제출)|(?:신청|참가|접수|지원)[^.]{0,20}(?:바로\s*가기|클릭|페이지|사이트|https?:)|(?:참여|응모|제출|접수)(?:합니다|하면|하시면|해\s*주세요)|(?:첨부|붙임)[^.]{0,20}(?:신청|접수|제출|지원)/ },
    { key: 'where', facet: 'where', name: '장소', label: /장소$|위치$|^(?:개최지|집결지|소재지)$/, word: /(?:장소|위치)(?:\s*[:：]|[은는에]|\s*(?:개별|추후|별도|미정))|강당|강의실|세미나실|회의실|\d{3,4}\s*호(?![가-힣])|zoom|줌(?=\s|[으로(])|온라인\s*(?:으로\s*)?(?:진행|강의|교육|수업)/i },
    { key: 'count', facet: 'count', name: '인원', label: /인원$|^정원$|^모집규모$|^선발규모$/, word: /\d+\s*(?:명|팀)|(?:수용|모집|선발)\s*인원|신청자\s*수/ },
    { key: 'who', facet: 'who', name: '신청 대상', label: /^(?:지원|신청|참가|참여|모집|선발|응모|교육|수혜|장학|이수|수강|지급|입사|가입|추천|선정|접수)?(?:대상(?:자|학생|자격)?|자격(?:요건|조건|기준)?|요건|조건)(?:및.*)?$/, word: /(?:재학생|휴학생|졸업(?:예정자|생)|대학원생|학부생|신입생|편입생|누구나|학년(?!도)|학과|전공)[^.]{0,20}(?:대상|가능|누구나|한해|한하여|한정)|(?:학생|국민|시민|청년|교직원|일반인|분)[가-힣\s]{0,8}누구나|(?:대상|자격)\s*[:：은는이](?!\s*장소)|(?:지원|신청|모집|참가|참여|선발)\s*(?:대상|자격)(?!자)/ },
  ];
  const R_ABOUT_WHO = ABOUT.find(x => x.key === 'who').word, R_ABOUT_COST = ABOUT.find(x => x.key === 'cost').word;
  /* 내는 길을 물은 말('메일로 내도 돼?', '대리 신청 돼?'). [질문의 말, 부르는 이름, 공지에서 찾을 말] */
  const R_WAY_ASK = /(?:온라인|인터넷|비대면|오프라인|대면|이?메일|우편|등기|택배|팩스|방문|직접|대리(?:인)?|대신|전화|유선)(?:으로|로|해서)?(?:도|만|은|는)?\s*(?:신청|접수|제출|내(?!용)|보내|가야|가서|해|하|되|돼|가능|할)/;
  const AGAIN_WAY = [
    [/이?메일/, '메일', /메일|e-?mail|@/i], [/온라인|인터넷|비대면/, '온라인', /온라인|인터넷|비대면|홈페이지|시스템|포털|포탈|사이트|누리집|구글|네이버\s*폼|링크|로그인|https?:|www\./i],
    [/우편|등기|택배/, '우편', /우편|등기|택배/], [/팩스/, '팩스', /팩스|fax/i], [/대리|대신/, '대리', /대리|위임|대신하/], [/전화|유선/, '전화', /전화|유선/], [/방문|직접|오프라인|대면|가야/, '방문', /방문|직접|오프라인|대면|내방|사무실|행정실|제출처|\d{2,}\s*호/, /방문|내방|오프라인|(?<!비)대면/],
  ];
  /* 길이나 양을 물은 말과, 그 답이 될 만한 단위. '14시 30분'의 분은 길이가 아니다 */
  const R_SIZE_ASK = /길이|분량|용량|글자\s*수|몇\s*(?:초|쪽|페이지|장|매|자|글자|메가|MB|분(?!\s*(?:이나?\s*)?(?:오|와|참|뽑|선|모)))/i, R_SIZE = /(?<!시\s?)\d+\s*분(?![가-힣]*(?:까지|부터))|\d+\s*(?:초|쪽|페이지|매|자|글자|[KMG]B)(?!\s*[가-힣]{0,2}리)|[A-Z]\d\s*\d+\s*장/i;
  const SAME_WORD = [['대학원생', '대학원'], ['학부생', '학부'], ['졸업생', '졸업자'], ['졸업예정자', '졸업예정'], ['졸업예정자', '졸업 예정'], ['재학생', '재학'], ['휴학생', '휴학'], ['편입생', '편입'], ['수료생', '수료'], ['초과학기생', '초과학기'], ['새내기', '신입생'], ['신입생', '1학년'], ['유학생', '외국인'], ['외국인', '유학생'], ['타대생', '타대학'], ['타대생', '타 대학'], ['타대생', '타교'], ['온라인', '인터넷'], ['인터넷', '온라인'], ['비대면', '온라인'], ['팀원', '팀'], ['수료증', '이수증'], ['이수증', '수료증'], ['취소', '철회'], ['유의사항', '주의사항'], ['유의사항', '유의'], ['유의사항', '주의'], ['결과', '선정'], ['결과', '선발'], ['발표', '결과'], ['발표', '선정'], ['합격자', '선정'], ['합격자', '선발'], ['상금', '시상']];
  /* '신청 링크 줘', '홈페이지 주소 알려줘'처럼 공지 안에 적힌 주소를 물은 말. [물은 말, 그 주소가 있을 줄] */
  const AGAIN_URL = [
    [/(?:신청|접수|지원|참가|참여|제출|등록|구글\s*폼|폼|설문)\s*(?:하는\s*)?(?:페이지|사이트|홈페이지)?\s*(?:링크|주소(?!지)|url)/i, '신청 링크', /신청|접수|지원서|참가|참여|등록|폼|forms?\b|설문/i],
    [/(?:줌|zoom|회의|화상|온라인|강의|구글\s*미트|유튜브)\s*(?:링크|주소(?!지)|url)/i, '접속 링크', /줌|zoom|meet|회의|온라인|접속|통화|유튜브|youtu/i],
    [/(?:홈페이지|사이트|누리집)\s*(?:의\s*)?(?:링크|주소(?!지)|url|는\s*(?:어디|뭐)|가\s*(?:어디|뭐)|\s*(?:어디|알려))/i, '홈페이지 주소', /홈페이지|사이트|누리집|시스템|포털/],
  ];
  const urlsIn = (d, re) => {
    const lines = String(d.body || '').split('\n'), out = [], near = lines.some(ln => /https?:/i.test(ln) && re.test(ln.replace(/https?:\/\/\S+/gi, ' '))) ? ln => ln : (ln, i) => (lines[i - 1] || '') + ' ' + ln;   // 같은 줄에 적힌 것이 먼저다
    lines.forEach((ln, i) => { if (re.test(near(ln, i).replace(/https?:\/\/(?!forms)\S+/gi, ' '))) for (const m of ln.matchAll(/https?:\/\/[^\s)>\]」』’”"<]+/gi)) { let u = m[0].replace(/[.,·;]+$/, ''); const to = /^https?:\/\/www\.google\.com\/url\?q=([^&]+)/i.exec(u); if (to) { try { u = decodeURIComponent(to[1]); } catch (_) { u = to[1]; } } if (/^https?:\/\//i.test(u) && !out.includes(u)) out.push(u); } });
    return out.slice(0, 3);
  };
  /* 방금 본 공지에 이어 물은 말에 답한다. 그 공지를 정해 놓고 읽고, 물은 것이 없으면 없다고 말하고 물어볼 곳을 알려 준다 */
  async function answerAbout(res, env, d) {
    const q0 = String(env.rawQ || '').replace(/\s+/g, ' ').trim(), link = R_AGAIN_LINK.test(q0) && !/메일/.test(q0), say = AGAIN_SAY.concat(AGAIN_BARE).find(x => x[1] && (x[0].test(q0) || x[0].test(q0.replace(R_BUT_ITEM, (m, w) => (NOTICE_ITEM.test(w) ? '' : m)).trim())));
    const read = async ask => {
      const e = Object.assign({}, env, { rawQ: ask, askQ: ask, normQ: ask, raw: { kind: 'found', cards: [] }, via: '', pin: d.id, again: true, linkAsk: link }), r = await refineOnce(res, e);
      return r && r !== res && Array.isArray(r.answerParts) && r.answerParts.length && /^(?:found|near)$/.test(String(r.kind)) ? { r, parts: r.answerParts, an: e.an, has: k => !!(e.readInfo && e.readInfo.covered.includes('f:' + k)) } : null;
    };
    const whole = (r, parts) => Object.assign({}, r, { kind: 'found', answer: joinParts(parts), answerParts: parts }), answer = (r, parts) => Object.assign(whole(r, parts), { about: true });   // about: 물은 것만 골라 답한 글. 화면은 여기에 다른 줄을 더하지 않는다
    const src = parts => parts.filter(p => p.tag === '출처'), body = [d.title, d.body, typeof d.ocr === 'string' ? d.ocr : ''].join(' '), opener = { tag: '', text: '‘' + d.title + '’ 공지에서 확인한 내용이에요.' };
    // '저 ○○학과인데 신청할 수 있어?': 안 된다고 적힌 줄, 적힌 대상, 신청 기간을 차례로 보인다. 신청이 마감됐으면 그것부터 말하고, 그 학과나 처지가 적혀 있지 않으면 없다고 밝힌다
    if (env.mine) {
      const who = await answerAbout(res, Object.assign({}, env, { mine: null }), d), now = await read('지금 신청할 수 있어?'); if (!who || !Array.isArray(who.answerParts)) return who;
      const at = now ? now.parts.find(p => /\((?:오늘 마감|마감|신청 중|신청 예정|상시)[^)]*\)$/.test(p.text)) : null, lead = at && !now.parts[0].tag ? [now.parts[0], at] : [], rest = who.answerParts.filter((p, i) => p.tag !== '출처' && !(lead.length && !p.tag && !i) && !(at && p.text === at.text));
      const flat = env.flat || makeFlat(env.KS), shown = () => flat(rest.map(p => p.tag + p.text).join(' ')), parsed = parseBody(d, env.info || corpusInfo(env)), R_NOT = /불가|제외|제한|않|없습니다/, told = rest.some(p => env.mine.has(p.tag + ' ' + p.text));
      const R_WHO_ROW = /(?:재학|휴학|복학|편입|신입|졸업|수료|교환학|유학|대학원|학부)생|학년|학번/, inTitle = l => flat(d.title).includes(flat(l)), named = parsed.lines.filter(l => env.mine.has(l) && !inTitle(l));
      const rows = named.filter(l => l.length <= 260 && (R_NOT.test(l) || !told) && (/대상|자격|가능|불가|제외|제한|우대|우선|한해|한하여|한정|이상|조건|신청|지원|참가|참여|선발|모집/.test(l) || l.length <= 60 && R_WHO_ROW.test(l)) && !/\d{2,4}\s*[-)]\s*\d{3,4}/.test(l) && !isIntro(l) && !shown().includes(flat(stripBullet(l).replace(/^[^:：]{2,24}[:：]/, '')).slice(0, 24)));
      const under = l => { const i = parsed.lines.indexOf(l), it = parsed.items.filter(x => x.label && x.i < i && x.end > i).pop(), t = it ? cleanTag(it.label) : ''; return t.length >= 2 && t.length <= 24 ? t : '공지 내용'; };   // 그 줄이 든 항목의 이름
      const mine = rows.sort((a, b) => R_NOT.test(b) - R_NOT.test(a)).slice(0, 2).map(l => { const s = stripBullet(l), m = /^([^:：]{2,24}?)\s*[:：]\s*(.{2,})$/.exec(s); return { no: R_NOT.test(l), p: m ? { tag: cleanTag(m[1]), text: m[2] } : { tag: under(l), text: s } }; });
      if (mine.length > 1 && mine[0].no && mine[1].p.tag === mine[0].p.tag) mine[0].p.text += ' / ' + mine.pop().p.text;   // 같은 항목의 두 줄은 이어 적는다
      rest.splice(rest[0] && !rest[0].tag ? 1 : 0, 0, ...mine.filter(x => x.no).map(x => x.p)); rest.push(...mine.filter(x => !x.no).map(x => x.p));
      const names = env.mine.names.map(w => '‘' + w + '’').join(', '), last = env.mine.names[env.mine.names.length - 1] || '', all = env.mine.unit && /(?:전|모든)\s*(?:학과|학부|전공|계열)|(?:학과|전공|학년|소속)\s*(?:에\s*)?(?:무관|(?:제한|상관|관계)\s*없)|누구나/.test(rest.map(p => p.text).join(' '));
      const lack = rest.some(p => p.tag === '확인 안 됨'), over = !lead.length || lack || /\(마감[^)]*\)$/.test(at.text), whole0 = (d.bl || 0) <= String(d.body || '').length + 80 && !!d.hb;
      if (names && !lack && whole0 && !named.length && !told) rest.push({ tag: '참고', text: env.mine.known === false ? names + josa(last, '은', '는') + ' 학교 홈페이지에서 찾지 못한 이름이에요. 위에 적힌 대상에 드는지 확인해 주세요.' : '이 공지에 ' + names + '만 따로 적은 조건은 없어요.' + (all ? '' : ' 위에 적힌 대상에 드는지 확인해 주세요.') });
      if (!over) { const tail = rest.findIndex(p => /^(?:참고|확인 필요|날짜 확인)$/.test(p.tag || '')); rest.splice(tail < 0 ? rest.length : tail, 0, at); rest.unshift(opener); }
      return answer(who, (over ? lead : []).concat(rest, src(who.answerParts)));
    }
    // 요약: 신청 상태와 기간을 앞에 두고 대상, 방법, 서류, 문의처를 차례로 붙인다
    if (R_AGAIN_ALL.test(q0) && !link) {
      const main = await read('내용이 뭐야?'); if (!main) return null;
      const last = p => /^(?:출처|그 밖의 내용|확인 필요|날짜 확인)$/.test(p.tag || ''), parts = main.parts.filter(p => !last(p)), flat = env.flat || makeFlat(env.KS), had = () => flat(parts.map(p => p.tag + p.text).join(' '));
      let at = parts.findIndex((p, i) => i && /기간|기한|일정|마감|접수/.test(p.tag || '')) + 1 || 1;
      for (const [k, ask, own] of [['who', '신청 대상이 누구야?', /대상|자격/], ['where', '장소가 어디야?', /장소|위치/], ['how', '신청 방법 알려줘', /방법|절차/], ['docs', '제출 서류 알려줘', /서류|제출물|준비물/], ['contact', '문의처 알려줘', /문의|연락/]]) {
        const x = await read(ask); if (!x || (k !== 'contact' && !x.has(k))) continue;
        const can = x.parts.filter((p, i) => i && p.tag && !/^(?:출처|참고|확인 필요|날짜 확인|그 밖의 내용|공지 내용)$/.test(p.tag) && !had().includes(flat(p.text).slice(0, 24)) && (k !== 'contact' || own.test(p.tag))), p = can.find(p => own.test(p.tag)) || can[0];
        if (p && joinParts(parts).length + p.text.length < 1100) { if (k === 'who') parts.splice(at++, 0, p); else parts.push(p); }
      }
      return whole(main.r, parts.concat(main.parts.filter(last)));
    }
    const wants = link || /홈페이지|사이트|누리집/.test(q0) ? AGAIN_URL.find(x => x[0].test(q0)) : null, urls = wants ? urlsIn(d, wants[2]) : [];
    if (urls.length) { const x = await read('공지 주소'); return x ? answer(x.r, [opener, { tag: wants[1], text: urls.join(' / ') }].concat(src(x.parts))) : null; }
    if (link) { const x = await read('공지 주소'); return x ? answer(x.r, [wants ? { tag: '확인 안 됨', text: wants[1] + josa(wants[1], '은', '는') + ' 이 공지에 글자로 적혀 있지 않아요. 학교 원문에서 확인해 주세요.' } : opener].concat(x.parts.filter(p => p.tag === '공지 주소' || p.tag === '출처'))) : null; }
    const bring = !say && R_AGAIN_BRING.test(q0) && !/준비물/.test(body);                       // '준비물'이라고 적지 않은 공지에서는 내야 하는 서류가 준비할 것이다
    const bare = whatIs(q0).replace(R_BUT_ITEM, (m, w) => (NOTICE_ITEM.test(w) ? '' : m)).replace(/^(?:(?:그럼|그러면|그런데|근데|혹시|그래서)\s+)?(?:이건|그건|이거는|그거는|이거|그거|이게|그게)\s+/, '');                      // '그건 누구 대상이야?'
    let q = say ? say[1] : bring ? '필요한 서류가 뭐야?' : R_AGAIN_DAY.test(q0) && R_YES_NO.test(q0) ? '언제까지야?' : bare.length > 2 ? bare : q0;
    let got = await read(q); if (!got) return null;
    // 같은 뜻의 다른 말로 적혀 있으면 그 말로 다시 읽는다
    for (const w of got.r.groundMiss || []) {
      const to = SAME_WORD.find(x => x[0] === w && body.includes(x[1])); if (!to || !q.includes(w) && !say) continue;
      const again = await read((q.includes(w) ? q : w + ' 알려줘').replace(w, to[1])); if (again && !again.r.groundMiss) { got = again; break; }
    }
    // '발표영상은 몇 분이야?', '보고서 분량은?'처럼 길이나 양을 물었으면 그 이름과 단위가 함께 적힌 줄이 답이다
    if (R_SIZE_ASK.test(q0) && got.an.groups.length) {
      const flat = env.flat || makeFlat(env.KS), names = got.an.groups.map(g => flat(g.label)).filter(w => w && !/^(?:길이|분량|용량|제한|크기|글자|글자수|최대|최소|(?:쪽|페이지|장|매|자|분|초)(?:이야|야|이에요|예요|인가요?)?)$/.test(w)), L = names.length ? parseBody(d, env.info).lines.filter(l => R_SIZE.test(l) && l.length <= 260 && names.every(w => flat(l).includes(w))).slice(0, 2).map(stripBullet) : [];
      if (L.length) return answer(got.r, [opener, { tag: '공지 내용', text: L.join(' / ') }].concat(src(got.parts)));
    }
    if (env.keep) return null;                                               // 첨부파일을 읽어 답할 차례다
    // 파일이나 양식을 달라고 했으면 첨부파일 이름이 답이다
    const inBody = got.an.groups.some(g => !/첨부|파일|양식|서식|신청서|지원서|붙임|다운/.test(g.label) && String(d.body || '').toLowerCase().includes(g.label));
    if (R_AGAIN_FILE.test(q0) && !inBody) {
      const names = (Array.isArray(d.att) ? d.att : []).map(x => String((x && (x.n || x.name)) || '').trim()).filter(Boolean), no = x => +(/^\D{0,4}(\d{1,2})(?!\d)/.exec(x) || [])[1];
      if (names.every(x => no(x) >= 0)) names.sort((a, b) => no(a) - no(b));                        // '1.', '2.'로 번호를 붙였으면 그 차례로
      if (names.length) return answer(got.r, [opener, { tag: '첨부파일', text: names.slice(0, 6).join(', ') + (names.length > 6 ? ' 외 ' + (names.length - 6) + '건' : '') + '. 공지 원문에서 내려받을 수 있어요.' }].concat(src(got.parts)));
      const how = await read('신청 방법 알려줘');
      return answer(got.r, [{ tag: '확인 안 됨', text: '이 공지에는 첨부파일이 없어요.' }].concat(how && how.has('how') ? how.parts.filter((p, i) => i && /방법|절차|제출처|접수처|서류/.test(p.tag || '')).slice(0, 1) : [], src(got.parts)));
    }
    if (/(?:언제|며칠|몇\s*일)[^?？]{0,6}(?:올라|올린|올렸|게시|등록된|작성)|게시일|작성일|(?:올라온|올린|게시한|작성한)\s*(?:날|때|시간)/.test(q0) && d.date) return answer(got.r, [opener, { tag: '게시일', text: env.A.fmtDay(d.date, env.today) + '에 올라온 공지예요.' }].concat(src(got.parts)));
    const { r, an, has } = got, prize = p => /^대\s*상/.test(p.tag || '') && /상금|시상|상장|만\s*원/.test(p.text), parts = an.facets.some(f => f.key === 'who') ? got.parts.filter(p => !prize(p)) : got.parts, flat = env.flat || makeFlat(env.KS), parsed = parseBody(d, env.info), full = (d.bl || 0) <= String(d.body || '').length + 80 && !!d.hb;
    const plain = p => p !== parts[0] && p.tag && !/^(?:출처|참고|확인 필요|날짜 확인|그 밖의 내용|공지 아직 없음)$/.test(p.tag), care = parts.filter(p => /^(?:확인 필요|날짜 확인)$/.test(p.tag || ''));
    const items = (re, deep) => { const hit = parsed.items.filter(it => it.label && re.test(cleanTag(it.label).replace(/[(（][^)）]*[)）]/g, '').replace(/[^가-힣A-Za-z0-9]/g, '')) && (it.value || it.end > it.bodyStart)); return hit.filter(it => (deep ? !hit.some(o => o.i > it.i && o.end <= it.end) : !hit.some(o => o.i < it.i && o.end >= it.end))).slice(0, 3).map((it, i, all) => { const l = collapseSpaced(it.label), up = it.parent && all.some(o => o !== it && flat(o.label) === flat(it.label)) ? cleanHeading(it.parent.label) + ' ' : '', dup = up && /([가-힣]{2,4}) $/.exec(up); return partOf((dup && l.startsWith(dup[1]) ? up.slice(0, -dup[1].length - 1) : up) + l, blockText(parsed, it, 420).replace(/^\s*[:：]\s*/, ''), '공지 내용'); }).filter(p => p.text && !prize(p)); };
    const lines = (re, n) => { const t = flat(d.title), L = parsed.lines.filter(l => re.test(l) && !(re === R_ABOUT_COST && /지원|지급|환급|보조/.test(l) && !/무료|전액|자부담|참가비|수강료|응시료|등록비|교육비|회비/.test(l)) && l.length <= 220 && (re !== R_ABOUT_WHO || !isIntro(l) || /누구나|한해|한하여|한정/.test(l)) && !t.includes(flat(l))).slice(0, n).map(stripBullet); return L.length ? [{ tag: '공지 내용', text: L.join(' / ') }] : []; };
    // 물어볼 곳은 하나만 댄다: 문의처 항목, 글 속에 적힌 번호, 공지를 올린 부서의 번호 차례
    const reach = async aside => {
      const own = items(/^(?:문의|연락)(?:처|사항|방법|안내)?$|문의처$|연락처$/).find(p => reachable(p.text) || R_REACH_WAY.test(p.text) || !/^(?:없음|추후)/.test(p.text)); if (own) return [{ tag: own.tag, text: own.text.replace(/\s(?:첨부|붙임|별첨)\s*\d*\s*[.):]\s.*$/, '') }];
      const p = contactPart(Object.assign({}, env, { rawQ: '문의처 알려줘' }), d, parsed, ''), t = p ? (aside && p.none ? deptWords(env, d).trim() : p.text) : ''; return t ? [{ tag: p.tag, text: t }] : [];
    };
    const files = (Array.isArray(d.att) ? d.att : []).map(x => String((x && (x.n || x.name)) || '').trim()).filter(Boolean), guides = files.filter(x => !/신청서|지원서|신청원|양식|서식|동의서|서약서|확인서|확약서|보고서|명부|증빙|포스터|홍보/.test(x)), fileSay = guides.length ? ' 첨부파일에 적혀 있을 수 있어요.' : '', namesOf = L => (L.length ? [{ tag: '첨부파일', text: L.slice(0, 4).join(', ') + (L.length > 4 ? ' 외 ' + (L.length - 4) + '건' : '') }] : []), filePart = namesOf(files);
    const lackOf = async name => answer(r, [{ tag: '확인 안 됨', text: name + josa(name, '은', '는') + ' 이 공지에서 찾지 못했어요.' + fileSay }].concat(/서류|준비물/.test(name) ? filePart : namesOf(guides), await reach(true), src(parts)));
    const told = ps => answer(r, [opener].concat(ps, care, src(parts)));
    if (!full) return r;                                                     // 본문이 그림이거나 앞부분만 실려 있으면 없다고 하지 않는다
    // 문의처를 물었으면 그것만 답한다. 전화나 메일을 꼭 집어 물었는데 없을 때는 읽기 계층이 없다고 적은 문장을 그대로 쓴다
    const fine = p => { const it = /방법\s*[:：\/]/.test(p.text) && parsed.items.find(x => /^(?:신청|접수|제출|지원|참가|참여|응모)?방법$/.test(collapseSpaced(x.label || '').replace(/\s/g, '')) && x.parent && flat(p.tag) === flat(cleanTag(collapseSpaced(x.parent.label))) && (x.value || x.end > x.bodyStart)); return it ? partOf(collapseSpaced(it.label), blockText(parsed, it, 420), '신청 방법') : p; };
    const mailAsk = /(?:이?메일|e-?mail)\s*(?:주소|(?:좀\s*)?(?:알려|뭐|있)|[은는이]?\s*[?？]?$)/i.test(q0);
    if (say && say[1] === '문의처 알려줘' || mailAsk || an.facets.some(f => f.key === 'contact') && !an.facets.some(f => /^(?:who|docs|cost|where|result)$/.test(f.key) && has(f.key))) {
      const at = await reach(), no = contactPart(Object.assign({}, env, { rawQ: q0 }), d, parsed, at.map(p => p.text).join(' ')); return told(no && !no.none && !at.some(p => p.text === no.text) ? (no.tag === '문의처' && !/문의/.test((at[0] || {}).tag || '') ? [no] : [no].concat(at)) : at);
    }
    if (R_PRIZE_TOLD.test(q0) && !R_PRIZE_TOLD.test(body)) return lackOf('상금');       // 상금은 드는 돈(비용)이 아니다
    // 내는 길을 물었으면 적힌 방법을 보여 주고, 그 길이 공지에 없으면 없다고 말한다
    const way = R_WAY_ASK.test(q0) && !/주소/.test(q0) ? AGAIN_WAY.find(x => x[0].test(q0)) : null;
    if (way) {
      const w = await read('신청 방법 알려줘'), ways = w && w.has('how') ? w.parts.filter(p => p !== w.parts[0] && /방법|절차|처$|신청|접수|제출/.test(p.tag || '') && p.tag !== '출처' && !/기간|기한|일정/.test(p.tag) && !/\((?:마감|신청 중|신청 예정|상시)[^)]*\)$/.test(p.text)) : [], how = ways.filter(p => /방법|절차|처$/.test(p.tag)).concat(ways).slice(0, 1).map(fine);
      if (how.length && way[2].test(how[0].text)) return told(how);
      const near = lines(way[3] || new RegExp(way[0].source), 1).filter(p => !/문의|질문|궁금/.test(p.text) || /신청|접수|제출/.test(p.text)); if (near.length) return told(near.concat(how));
      return how.length ? answer(r, [{ tag: '확인 안 됨', text: (/신청|접수|제출|(?<![가-힣])내(?!용)|보내/.test(q0) ? ({ 방문: '방문해서', 온라인: '온라인으로', 우편: '우편으로' }[way[1]] || way[1] + '로') + ' 내는 방법은' : '‘' + way[1] + '’에 대한 내용은') + ' 이 공지에서 찾지 못했어요. 아래는 이 공지에 적힌 방법이에요.' }].concat(how, src(parts))) : lackOf('신청 방법');
    }
    const desk = /신청|접수|제출|지원|등록|응모|(?<![가-힣])내(?:야|면|나|요|\s|$|[?？])/.test(q0), twice = ['how', 'where'].every(k => an.facets.some(f => f.key === k));   // '어디서 신청해?'는 방법을, '어디서 해?'는 장소를 물은 말이다
    const keys = an.facets.map(f => f.key).filter(k => k !== 'limit' && !(k === 'when' && an.facets.some(f => f.key === 'result')) && !(twice && k === (desk ? 'where' : 'how')));
    const direct = ABOUT.find(x => x.ask && x.key !== 'pay' && (x.ask.test(q0) || x.key === 'pick' && /배점|채점/.test(q0) && /배\s?점|채\s?점/.test(body))), pay = ABOUT.find(x => x.key === 'pay').ask.test(q0), gone = parts.find(p => p.tag === '참고' && /^물으신 .{1,24}(?:은|는) 이 공지에서 찾지 못했어요\.$/.test(p.text));
    const kindOnly = (r.groundMiss || []).every(x => R_KIND_NAME.test(x)), goneName = gone ? /^물으신 (.+?)(?:은|는) 이 공지에서/.exec(gone.text)[1] : '', goneOf = gone ? ABOUT.find(x => (/장소|위치/.test(goneName) ? 'where' : /인원|정원/.test(goneName) ? 'count' : 'cost') === x.key && !/시각/.test(goneName)) : null;
    const fee = !pay && (r.groundMiss || []).find(x => R_FEE_NAME.test(x));
    const want = direct || (fee ? ABOUT.find(x => x.key === 'cost') : goneOf && !pay && !keys.some(k => k !== goneOf.facet && k !== 'when' && has(k)) ? goneOf : bring && !has('docs') ? ABOUT.find(x => x.key === 'docs') : ABOUT.find(x => (x.key !== 'pay' || pay) && x.facet && keys.includes(x.facet) && (!has(x.facet) || x.key === 'docs' && !items(x.label).length || x.key === 'credit' && !/학점|평점|성적/.test(body))));
    if (want && want.key === 'credit' && !/학점|평점|성적/.test(body)) return lackOf(want.name);
    if (keys.length === 1 && keys[0] === 'docs' && has('docs') && !items(/(?:제출|구비|필요|신청|지원|첨부|증빙|접수)?서류$|^(?:제출|준비)물|^제출자료/).length && !parts.some(p => plain(p) && !/기간|기한|일시|일정|마감/.test(p.tag) && ABOUT.find(x => x.key === 'docs').word.test(p.tag + ' ' + p.text))) {
      const L = lines(ABOUT.find(x => x.key === 'docs').word, 4).flatMap(p => p.text.split(' / ')).filter(l => !/(?:기간|기한|일시|일정)\s*[:：]/.test(l)).slice(0, 2);
      return L.length ? told([{ tag: '공지 내용', text: L.join(' / ') }]) : lackOf('제출 서류');
    }
    const alone = an.teamQ && parts.find(p => p.tag === '참고' && /이 공지에서 찾지 못했어요\.$/.test(p.text) && /혼자/.test(p.text));
    if (alone && !keys.some(k => !/^(?:who|count|when|limit)$/.test(k) && has(k))) return answer(r, [{ tag: '확인 안 됨', text: alone.text + fileSay }].concat(namesOf(guides), await reach(true), src(parts)));
    if (want && (kindOnly || direct || fee)) {
      const own = items(want.label); if (own.length) return told(own);
      if (!direct && keys.some(k => k !== want.facet && has(k))) return r;     // 함께 물은 다른 것은 찾았다
      if (want.key === 'docs') {
        // 서류 항목이 따로 없으면 신청 방법에 적힌 신청서가 낼 서류다
        const w = await read('신청 방법 알려줘'), how = w && w.has('how') ? w.parts.filter(p => p !== w.parts[0] && want.word.test(p.text) && !/^(?:출처|참고|그 밖의 내용)$/.test(p.tag || '')).slice(0, 1) : [];
        const more = parts.filter(p => plain(p) && p.tag !== '첨부파일' && want.word.test(p.text) && !how.some(h => flat(h.text).includes(flat(p.text).slice(0, 24)))).slice(0, 2); if (how.length || more.length) return told(how.concat(more, filePart));
      }
      const near = lines(want.word, 2); return near.length ? told(near) : lackOf(bring ? '준비물' : fee || (want === goneOf && goneName) || want.name);
    }
    const asks = say ? q : q0, named = an.groups.filter(g => g.known && g.said && !R_KIND_NAME.test(g.label)).map(g => flat(g.label).replace(/^\d(?=학년$)/, ''));
    const one = !r.groundMiss && keys.length === 1 && (!named.length || /^(?:who|docs)$/.test(keys[0])) && (!R_YES_NO.test(asks) || /^(?:who|benefit)$/.test(keys[0]) || /누가|누구|몇\s*(?:명|팀)|뭐|뭘|무엇|무슨|어떤|어디/.test(asks)) ? ABOUT.find(x => x.facet === keys[0] && /^(?:who|where|count|benefit|docs)$/.test(x.key)) : null;
    let own1 = one ? items(one.label, one.key === 'docs').filter(p => one.key !== 'benefit' || !/^[\d.\s~()월화수목금토일년말초중순,:예정]+$/.test(p.text)) : [];
    if (one && one.key === 'benefit' && /상금|시상/.test(body)) { const w = await read('상금이 얼마야?'), won = w ? w.parts.filter(p => p.tag === '시상 내역') : []; if (won.length) own1 = won.concat(items(/^(?!.*시상).*(?:혜택|특전|지원(?:내용|사항|금액?|규모))$/)); }
    if (own1.length && own1.length < (one.key === 'docs' ? 4 : 3) && (one.key === 'benefit' || has(one.facet))) {
      const textOf = p => flat(p.tag + p.text), rest = named.filter(w => !own1.some(p => textOf(p).includes(w)));                       // '휴학생도 돼?'의 휴학생이 다른 줄에 적혀 있으면 그 줄까지 보인다
      return told(own1.concat(parts.filter(p => plain(p) && rest.some(w => textOf(p).includes(w)) && !own1.some(o => textOf(o).includes(flat(p.text).slice(0, 24)))).slice(0, 2)));
    }
    if (gone && !r.groundMiss && !keys.some(k => k !== 'when' && has(k))) return lackOf(goneName);
    if (!r.groundMiss) return keys.length && keys.every(k => has(k)) && parts.some(plain) ? whole(r, parts.filter(p => p.tag !== '그 밖의 내용').map(p => (keys.length === 1 && keys[0] === 'how' && plain(p) ? fine(p) : p))) : parts === got.parts ? r : whole(r, parts);
    const said = r.groundMiss.map(x => { const m = new RegExp('[가-힣A-Za-z0-9]*' + String(x).split('').map(c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s?') + '[가-힣A-Za-z0-9]*', 'i').exec(q0); return m ? { at: m.index, w: m[0].length > String(x).length ? m[0].replace(/(?:으로|에서|까지|부터|이나|이랑|하고|되나|하나|되는|하는|인데요?|도|은|는|이|가|을|를|로|에|만|의|랑|나|요|야|돼|되|해)$/, '') : m[0] } : null; }).filter(Boolean).sort((a, b) => a.at - b.at).map(x => x.w).filter((w, i, all) => all.indexOf(w) === i), own = said.filter(w => !/^(?:진행|점수|신청|제출|가능|필요|내용|있어|추가|정도|관련)/.test(w)), names = own.length ? own : said.slice(0, 1);
    const whoIs = keys.length === 1 && keys[0] === 'who' ? items(ABOUT.find(x => x.key === 'who').label) : [];
    const none = { tag: '확인 안 됨', text: (names.length ? names.map(x => '‘' + x + '’').join(', ') + '에 대한' : '물으신') + ' 내용은 이 공지에서 찾지 못했어요.' }, shown = whoIs.length && whoIs.length < 3 ? whoIs : parts.filter(plain);
    if ((!r.notHere || shown === whoIs) && shown.length && !r.groundMiss.some(x => R_VALUE_NAME.test(x))) return answer(r, [Object.assign(none, { text: none.text + ' 아래는 이 공지에 적힌 내용이에요.' })].concat(shown, care, src(parts)));
    return answer(r, [Object.assign(none, { text: none.text + fileSay })].concat(namesOf(guides), await reach(true), src(parts)));
  }

  const api = { asksAbout, asksSchool, answerAbout, roundsOf, stageWords, refine, saysAhead, noticeName, turnInfo, spanText, wordIn, groundCheck, parseBody, blockText, segsOf, pickBlocks, restParts, findHow, findFee, cleanTitle, yearSemOf, classify, tableRun, temporalTerms, FACETS, corpusInfo, renewedLater, stageSelfRow, markSideTopics, sideTail, targetFacet, prizeRun, prizeText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KauReader = api;
})(typeof self !== 'undefined' ? self : this);

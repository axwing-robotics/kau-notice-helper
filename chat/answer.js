/* 질문을 가르고, 찾은 공지로 답을 그린다 */
'use strict';

/* ───────── 글 다듬기 ───────── */
const hideMasks = s =>
  s
    .replace(/([:：]\s*)\[(?:메일|전화)\]/g, '$1원문에서 확인')
    .replace(/\(\s*\[메일\]\s*\)|\[메일\]/g, '(메일은 원문에서 확인)')
    .replace(/\(\s*\[전화\]\s*\)|\[전화\]/g, '(전화는 원문에서 확인)');
/** 'https://apply.gh.or.kr/'처럼 짧은 주소만 글자로 남긴다. 긴 주소는 뺀다(원문 단추로 연다) */
const shortUrl = u => String(u).match(/^(?:https?:\/\/)?(?:www\.)?((?:[a-z0-9-]+\.)+[a-z]{2,})\/?$/i)?.[1] || '';
const simplify = s =>
  hideMasks(String(s || ''))
    .replace(/\[그 밖의 내용\][^\[]*/g, '')
    .replace(/\((https?:\/\/[^)]*|(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^)]*)\)/gi, (_, u) => (shortUrl(u) ? '(' + shortUrl(u) + ')' : ''))
    .replace(/https?:\/\/[^\s\])]+/g, shortUrl)
    .replace(/\(마감\s*·\s*\d+일 지남[^)]*\)/g, '(마감)')
    .replace(/\d+일 전에 열렸어요\.?/g, '지난 행사예요.')
    .replace(/\s*\[출처\][\s\S]*/, '')
    .replace(/‘[\s★☆♣♠◆●■]+/g, '‘')
    .replace(/[\s★☆♣♠◆●■]+’/g, '’')
    .replace(/(공지|공고)’ 공지(?=는|를|에|의|가)/g, '$1’')
    .replace(/([가-힣])’이에요/g, (m, c) => ((c.charCodeAt(0) - 0xac00) % 28 ? m : c + '’예요'))
    .trim();
const compactParts = parts =>
  (parts || [])
    .filter(p => !/(출처|참고 공지)/.test(p.tag || ''))
    .map(p => ({ ...p, text: simplify(p.text) }))
    .filter(p => p.text);
const officePhone = s => s.replace(/\b(0\d{1,2})\s*-\s*(\d{3,4})\s*-\s*(\d{4})\b/g, (_, a, b, c) => a + '-' + b + '-' + c);
/** 전화번호 하나는 줄 끝에서 갈라지지 않게 묶고, '02-300-0111, 0112'처럼 이어진 두 번호는 되도록 같은 줄에 둔다 */
const PHONES = /(?:\(0\d{1,2}\)\s?|0\d{1,2}[-)]\s?)?\b\d{3,4}-\d{4}(?:~\d{1,4})?(?!\d)(?:\s*[,/·]\s*(?:0\d{1,2}-\d{3,4}-)?\d{4}(?![\d.년]))*/g;
const holdPhones = html =>
  html.replace(PHONES, x => {
    const list = x.split(/\s*[,/·]\s*/).map(v => `<span class="hold">${v}</span>`);
    return list.length === 2 ? `<span class="phonegroup">${list.join(', ')}</span>` : list.join(', ');
  });
const inlineText = s => holdPhones(holdDate(esc(officePhone(simplify(s)))));
const rowText = v => inlineText(showLines(v)) || '공지 원문의 링크에서 확인하세요.';
/* '이름: 값' 줄이 셋 이상이면 표에서 온 줄이다. 줄마다 띄워 어디서 끊기는지 보이게 한다 */
const tableText = v => {
  const list = rowText(v)
    .split('\n')
    .filter(s => s.trim());
  const named = list.filter(s => /^[^:<>]{1,40}: \S/.test(s)).length;
  const whole = list.every(s => (s.match(/<\w/g) || []).length === (s.match(/<\//g) || []).length);
  return list.length >= 3 && named >= list.length - 1 && whole ? list.map(s => '<span class="line">' + s + '</span>').join('') : rowText(v);
};

const stateText = d =>
  d.state === 'ended' || (d.board === '행사공지' && d.state === 'closed')
    ? '지난 행사'
    : { open: '신청 중', upcoming: '신청 예정', result: '결과 발표', closed: '마감' }[d.state] || '게시';
const dateText = d =>
  d.state === 'open' && d.end
    ? md(d.end) + (d.tm ? ' ' + d.tm : '') + '까지'
    : d.state === 'upcoming' && d.start
      ? md(d.start) + '부터'
      : dots(d.state === 'closed' && d.end ? d.end : d.date);

/* ───────── 공지 하나 요약 ───────── */
const NO_BODY = '본문 글을 가져오지 못한 공지예요. 학교 원문에서 확인하세요.';
const NOT_NOW = '공지 글을 불러오지 못했어요. 잠시 뒤 다시 열거나 학교 원문에서 확인하세요.';
const noBody = d => (d.failed ? NOT_NOW : NO_BODY);
/** 그림 공지 안내의 '원문'은 바로 열리게 한다 */
const picNote = d =>
  `공지에 그림으로 들어 있던 내용을 글로 옮긴 거예요. 날짜와 금액은 ${aLink(d.url, '원문', 'srcword') || '원문'}에서 한 번 더 확인하세요.`;
/** 학교가 해를 잘못 적은 기간을 요일로 바로잡아 보여 줄 때의 안내 */
const slipNote = d => `공지에는 연도가 ${d.slip}년으로 적힌 곳이 있어요. 요일을 보면 ${(d.end || d.start).slice(0, 4)}년이 맞아 보여요.`;
const sameYear = (a, b) => a && b && a.slice(0, 4) === b.slice(0, 4);
const roundText = x =>
  longMD(x.start) +
  (x.bt ? ' ' + x.bt : '') +
  (x.end === x.start ? (x.et ? ' ~ ' + x.et : '') : ' ~ ' + (sameYear(x.start, x.end) ? md(x.end) : longMD(x.end)) + (x.et ? ' ' + x.et : ''));
const roundLines = rd => rd.list.map(x => x.n + x.unit + ': ' + roundText(x)).join('\n');
/** 이 글에 회차별 줄('1회차: …')이 빠짐없이 적혀 있는지 */
const listsRounds = (v, list) => list.every(x => new RegExp('(?:^|\\n|/)\\s*' + x.n + '\\s*(?:회차|차)\\s*:\\s*\\S').test(v));

const dated = d => d.end && ['open', 'upcoming', 'closed'].includes(d.state);

/** 공지 하나를 [항목 이름, 글, 항목 종류] 줄로 정리한다. 요약, 게시판, 비교, 바로 답하기가 같은 줄을 쓴다 */
function digest(d, max = 6) {
  const rounds = roundPeriods(d.periods);
  const isDated = dated(d);
  const list = [];
  if (isDated && !rounds?.list.some(x => x.start === d.start && x.end === d.end)) {
    const when = d.start ? roundText({ start: d.start, end: d.end, bt: d.beg, et: d.tm }) : longMD(d.end) + (d.tm ? ' ' + d.tm : '') + '까지';
    list.push({ k: '기간', name: keyOf(d.label || '')?.name || '기간', v: when });
  }
  if (rounds) list.push({ k: '기간', name: rounds.name, v: roundLines(rounds) });
  const { rows, rest } = noticeRows(d.quote, { period: isDated, max });
  list.push(...rows.filter(r => !rounds || r.k !== '기간').map(r => ({ k: r.k, name: r.name, v: r.v })));
  return { list, lines: rows.length ? [] : plainLines(rest, d.title), found: rows.length > 0 };
}
function smartDetail(d) {
  const { list, lines, found } = digest(d);
  return (
    (list.length ? '<div class="digest">' + facts(list.map(r => [esc(r.name), rowText(r.v)])) + '</div>' : '') +
    lines.map(x => '<p>' + rowText(x) + '</p>').join('') +
    (found || lines.length ? '' : '<p>' + (d.quote ? '자세한 내용은 공지 근거에서 확인하세요.' : noBody(d)) + '</p>') +
    (d.slip && dated(d) ? sub(slipNote(d)) : '') +
    (d.pic && list.length ? sub(picNote(d)) : '')
  );
}
/** 근거 화면: 공지에서 뽑은 발췌를 그대로 보이고, 날짜나 찾던 항목이 든 줄을 칠한다 */
function evidence(d, focus = '') {
  if (!d.quote) return noBody(d);
  const lit = line =>
    focus
      ? fieldsOf(line).some(f => f.k === focus)
        ? '\u0001' + line + '\u0002'
        : line
      : line.replace(/(\b20\d\d[.년]\s*\d+[.월]\s*\d+[.일][^\n]{0,42}[^\s\u0001\u0002]*)/g, '\u0001$1\u0002');
  const own = squash(titleText(d.title));
  const body = d.quote.split('\n').filter((l, i) => i > 1 || squash(titleText(l)) !== own || d.quote.length < 80);
  const html = holdPhones(holdDate(esc(hideMasks(body.flatMap(cutLine).map(lit).join('\n')))));
  return html.replace(/\u0001/g, '<mark>').replace(/\u0002/g, '</mark>');
}

/* ───────── 준비 서류 ───────── */
const FORM_FILE = /신청서|지원서|신청원|양식|서식|동의서|확인서|계획서|추천서|취소원|지정서/;
const PAPER = /(?:서|원|증|표|본|안|장|록|고|사본|사진|파일|명부|자료|포트폴리오)(?:\s*\([^)]*\))?(?:\s*(?:각\s*)?\d+\s*부)?(?:\s*\([^)]*\))?$/;
/** '신청서 1부, 성적증명서 1부. …' 를 서류 목록과 덧붙은 안내로 나눈다. 목록으로 읽히지 않으면 null */
function paperItems(text) {
  const [list, ...more] = text.split(/(?<=부|서|원|표|\))\.\s+(?=[가-힣])/);
  const items = list
    .replace(/[.。]\s*$/, '')
    .split(/\s*(?:,(?![^(]*\))|\n|;|\s\/\s|(?<=(?:서|표|원|증|본)(?:\s*\([^)]*\))?)\s및\s)\s*/)
    .map(x =>
      unmark(x)
        .replace(/\s*등$/, '')
        .trim(),
    )
    .filter(Boolean);
  const ok =
    items.length &&
    items.every(
      x =>
        x.length >= 3 && x.length <= 70 && x.replace(/\([^)]*\)/g, '').length <= 40 && PAPER.test(x) && !/참조|참고|작성하여|바랍니다|합니다/.test(x),
    );
  return ok ? { items, note: more.join('. ').trim() } : null;
}
function paperInfo(d) {
  const forms = (d.at || []).filter(a => FORM_FILE.test(a.n));
  const groups = [],
    notes = [];
  for (const r of noticeRows(d.quote, { max: 14 }).rows.filter(r => r.k === '서류'))
    for (const line of r.v.split('\n')) {
      const m = r.many && line.match(/^([^:]{2,14}):\s*(.+)$/);
      const got = paperItems(m ? m[2] : line);
      if (got) {
        const name = m ? m[1] : '',
          same = groups.find(g => g.name === name);
        if (same) same.items.push(...got.items.filter(x => !same.items.includes(x)));
        else groups.push({ name, items: got.items });
        if (got.note) notes.push(got.note);
      } else notes.push(line);
    }
  return { groups, notes, forms };
}
const hasPapers = d => {
  const p = paperInfo(d);
  return p.groups.length > 0 || p.forms.length > 0;
};

/* ───────── 읽던 공지에 이어 묻기 ─────────
 * 공지를 연결해 둔 채 '언제까지?', '어디에 내?'처럼 짧게 물으면 그 공지의 발췌에서 해당 줄을 바로 찾는다. 다른 말이 섞이면 검색으로 넘긴다 */
function quotedFields(q, d) {
  if (!d?.quote || q.length > 54) return null;
  const plain = q.toLowerCase().replace(/[\s.,!?~:·]+/gu, '');
  const asked = plain.replace(/^(?:이거|이건|이글|여기|그럼|이공지|해당공지|그거|그건|그리고|그런데)(?:는|은|에|에서|의)?/, '');
  const period = /언제|기간|기한|마감|날짜|일정|몇시|며칠|시작일|종료일|접수일/;
  const method = /어디|어떻게|방법|경로|제출처|절차|장소|방문|어디로|어디에|어디서/;
  const wanted = [];
  if (period.test(asked))
    wanted.push([
      '기간',
      /신청기간|신청일|접수기간|제출기한|접수마감|평가기간|모집기간|상담기간|변경기간|제출기간|제출일시|신청기한|접수기한|신청일시|납부기간|기간:|까지(?:$|[.\/])/,
    ]);
  if (method.test(asked))
    wanted.push([
      '방법과 제출처',
      /신청절차|신청방법|신청장소|제출처|제출장소|제출방법|접수방법|접수처|방문신청|이메일제출|평가방법|인터넷신청|교무팀에|신청서제출|접수장소|제출경로|에신청서제출/,
    ]);
  const left = asked.replace(
    /(?:어디에서|어디까지|어디로|어디에|어디서|어디|어떻게|언제|기간|기한|마감|날짜|일정|몇시|며칠|시작일|종료일|접수일|부터|까지|방법|경로|제출처|절차|장소|방문|신청|접수|제출|지원|내야|내면|낼까|내지|가야|가면|하면|해야|하는|하나|돼요|해요|해줘|인가요|이야|입니까|할까|예요|알려줘|알려주세요|좀|부탁해|하고|되는|해|지|야|요|면|은|는|이|가|도|을|를|에|야|돼|죠|까|나|니|랑|와|과|고|어|서|줘|해도|되나요|어떤)/g,
    '',
  );
  if (!wanted.length || left.length) return null;
  const lines = d.quote
    .split('\n')
    .map(x => x.trim())
    .filter(Boolean);
  const parts = wanted.map(([tag, re]) => ({
    tag,
    text: lines.filter(s => re.test(s.replace(/\s/g, '')) && !/후승인확인방법/.test(s.replace(/\s/g, ''))).join('\n'),
  }));
  return parts.some(p => !p.text) ? null : parts;
}
/** 공지를 열었을 때 먼저 권하는 질문. 그 공지에 실제로 있는 항목만 권한다 */
const ASK_FIRST = [
  [/^기간$/, d => (/신청|접수|모집|제출|지원|응모/.test(d.label || d.title) ? '언제까지 신청해?' : '기간이 언제야?')],
  [/^일시$/, () => '언제 해?'],
  [/^(?:대상|자격)$/, () => '누가 신청할 수 있어?'],
  [/^(?:방법|제출처)$/, () => '어떻게 신청해?'],
  [/^서류$/, () => '어떤 서류가 필요해?'],
  [/^장소$/, () => '어디에서 해?'],
  [/^혜택$/, () => '혜택이 뭐야?'],
  [/^비용$/, () => '비용이 얼마야?'],
  [/^(?:내용|선발|학점)$/, () => '어떤 내용이야?'],
  [/^문의$/, () => '어디에 문의해?'],
];
const askFirst = d => {
  const { list } = digest(d, 14);
  return ASK_FIRST.map(([re, text], n) => (list.some(r => re.test(r.k)) ? ['field:' + n, text(d)] : null))
    .filter(Boolean)
    .slice(0, 3);
};
const fieldParts = (d, n) =>
  digest(d, 14)
    .list.filter(r => ASK_FIRST[n][0].test(r.k))
    .map(r => ({ tag: r.name, text: r.v }));

/* ───────── 질문 가르기 ─────────
 * 회차, 계절학기, 학과 사무실, 제목 찾기처럼 답의 꼴이 정해진 질문은 자료에서 바로 찾는다. 나머지는 작업자의 검색 코드로 보낸다 */
function roundSearch(q) {
  const text = alias(q),
    num = text.match(/([0-9]+)차/);
  if (!num || !/(?:신청|접수|장학|모집|선발|공고)/.test(text) || /계절학기|가구원|서류|지급|동의/.test(text)) return null;
  const year = text.match(/20\d{2}/)?.[0],
    term = text.match(/([12])학기/)?.[1];
  const stem = text.replace(
    /20\d{2}(?:학년(?:도)?|년)?|[12]학기|\d+차|언제|부터|까지|마감|공고|신청|접수|모집|날짜|몇시|기간|기한|공지|알려줘|있어|하나요|할수|가능|예정|인가요|야|이야|해요|에요|\?|!|죠|는$|은$/g,
    '',
  );
  if (stem.length < 2) return null;
  const scope = [];
  for (const j of archive) {
    const d = docAt(j);
    if (!d.norm.includes(stem) || !/(신청|접수|선발|모집)/.test(d.norm)) continue;
    const r = d.norm.match(/(\d+)차/),
      t = d.norm.match(/(20\d{2})(?:학년도|년)?([12])학기/);
    if (!r || !t || (year && t[1] !== year) || (term && t[2] !== term)) continue;
    scope.push({ j, round: r[1], term: t[1] + '년 ' + t[2] + '학기' });
  }
  if (!scope.length) return archive.some(k => docAt(k).norm.includes(stem)) ? { mode: 'unavailable', ids: [] } : null;
  const sem = scope
    .map(v => v.term)
    .sort()
    .at(-1);
  const same = scope.filter(s => s.term === sem),
    exact = same.filter(s => s.round === num[1]);
  const found = exact[0] || same[0],
    d = docAt(found.j);
  return {
    mode: 'round',
    semester: sem,
    round: num[1],
    other: exact.length ? '' : found.round,
    ids: [found.j],
    name: stem,
    deadline: d.end ? longMD(d.end) + (d.tm ? ' ' + d.tm : '') : '',
  };
}
function seasonSearch(q) {
  const s = seasonOf(q),
    a = alias(q);
  if (
    !s ||
    !a.includes('계절학기') ||
    /교류|타대학|장학|수강료|납부|학점|취소|환불|성적|학비|강의실|시간표|문의|전화|개강|종강|시작|끝|수업기간/.test(a)
  )
    return null;
  if (/언제|며칠|날짜/.test(a) && !/신청|변경|추가|정정|폐강|접수|\d차/.test(a)) return null; // 계절학기가 언제인지는 학사일정이 답한다
  if (/어떻게|방법|어디|지금|현재|아직|이미|가능|수있|되나|돼|없어|못/.test(a)) return null; // 방법이나 되는지를 물으면 단계 표가 아니라 공지를 읽어 답한다
  let year = a.match(/20\d{2}/)?.[0];
  let found = archive.filter(j => {
    const d = docAt(j);
    return d.norm.includes('계절학기') && d.norm.includes(s) && !/(교류|타대학)/.test(d.norm) && /실시안내|폐강/.test(d.norm);
  });
  year = year || docAt(found[0])?.title.match(/20\d{2}/)?.[0];
  if (!year) return null;
  found = found.filter(j => docAt(j).title.includes(year));
  const mode = /변경|추가|정정|폐강/.test(a) ? 'change' : /수강신청|접수/.test(a) ? 'start' : 'all',
    rn = a.match(/(\d+)차/)?.[1];
  const spans = [];
  for (const j of found) {
    const d = docAt(j),
      round = d.norm.match(/(\d+)차폐강/)?.[1];
    if (!round && !d.norm.includes('실시안내')) continue;
    if ((round && mode === 'start') || (!round && mode === 'change') || (rn && rn !== round)) continue;
    const p = d.periods?.find(t => (round ? /수강.*변경/.test(t[0]) : /수강신청기간/.test(clean(t[0])) && !/변경|추가/.test(t[0])));
    if (p) spans.push({ j, n: +(round || 0), title: round ? round + '차 폐강 후 변경·추가 신청' : '최초 수강신청', dates: p.slice(1) });
  }
  if (!spans.length) return { mode: 'unavailable', ids: [] };
  spans.sort((x, y) => x.n - y.n);
  return { mode: 'season', name: year + '학년도 ' + s + ' 계절학기', spans, ids: spans.map(x => x.j) };
}
function routed(q) {
  const term = alias(q).replace(/[?!？]+$/g, '');
  const school = directory
    .filter(x => /학과$|학부$/.test(x.title))
    .sort((a, b) => b.title.length - a.title.length)
    .find(m => term.includes(clean(m.title)));
  if (
    /사무실|행정실|전화|연락처|전화번호|홈페이지|학과번호|학부번호/.test(term) &&
    (school || /학과|학부/.test(term)) &&
    !/제출|서류|과목|휴학|복학/.test(term)
  ) {
    const office = officeBook.find(t => term.includes(clean(t.unit)));
    return { mode: 'office', unit: office?.unit || school?.title || '해당 학과', office, school, ids: [] };
  }
  const fixed = roundSearch(q) || seasonSearch(q);
  if (fixed) return fixed;
  if (
    /행사/.test(term) &&
    /(가능|지금|현재|열려|모집중|접수중|신청중|참여할수)/.test(term) &&
    !/(특강|공모전|세미나|다음|어제|이번주|내일|학기|\d|어디|언제|몇시|장소|누구|어떻게|방법|자격|대상|얼마|문의|서류)/.test(term) &&
    !/[“"「『‘'][^”"」』’']{4,}[”"」』’']/.test(q)
  ) {
    const events = archive.filter(i => docAt(i).board === '행사공지').sort(byActive);
    return { mode: 'events', ids: events.filter(j => docAt(j).state === 'open'), later: events.filter(j => docAt(j).state === 'upcoming') };
  }
  if (
    !term ||
    /(언제|가능|얼마|어디|신청해|되나|제출해|연락|누구|필요|마감|자격|대상|전화|방법|신청기간|몇|대해|문의|돼|어떻게|했어|무엇|기한|한도|몇학점|언제까지)/.test(
      term,
    )
  )
    return null;
  const keyword = q
    .replace(/(?:관련\s*)?(?:공지사항|공지만|공지|목록|찾아줘|검색해줘|보여줘|알려줘|추천해줘|알려주세요|찾아주세요|보여주세요|\s|[?!？.])+$/g, '')
    .trim();
  if (keyword.length < 2 || keyword.length > 36) return null;
  const ids = filtered(archive, keyword).sort(byActive);
  // 두 해 넘게 지난 글뿐이면 목록으로 늘어놓지 않고 답 코드에 맡긴다(홈페이지 메뉴를 알려 주거나 오래된 글이라고 알린다)
  const recent = ids.some(j => (Date.parse(today) - Date.parse(docAt(j).date)) / 864e5 <= 730);
  return recent ? { mode: 'list', keyword, ids } : null;
}

/* ───────── 답 그리기 ───────── */
function contactFirst(q, parts) {
  if (
    !/(?:문의처|전화번호|연락처|담당부서|문의할 곳)/.test(q) ||
    /대상|기간|일시|언제|방법|어떻게|자격|준비물|장소|서류|마감|이메일|메일|하고|랑 |와 |과 |및 |도 알려/.test(q)
  )
    return parts;
  const rows = [];
  for (const p of parts) {
    const t = officePhone(p.text);
    const m = t.match(/(?:^|\s+\/\s+|\n)\s*(?:문\s*의\s*(?:처|사\s*항)|연\s*락\s*처|전화번호)\s*[:：]?\s*(.+)$/s);
    const line = m ? m[1] : /^(?:문의처|문의|연락처|전화번호)$/.test(p.tag || '') ? t : '';
    if (line && line.length < 150 && /\b0\d{1,2}-\d{3,4}-\d{4}\b/.test(line)) rows.push(line);
  }
  return rows.length ? [{ tag: '문의처', text: [...new Set(rows)].join('\n') }] : parts;
}
const LOST = {
  방법: '신청 방법은',
  서류: '제출 서류는',
  자격: '자격 조건은',
  대상: '대상은',
  문의: '문의처는',
  제출처: '제출처는',
  장소: '장소는',
  혜택: '금액은',
  상금: '상금은',
  비용: '비용은',
  인원: '인원은',
  학점: '학점 제한은',
  선발: '기준은',
};
const NOW_ASKED = /지금|현재|아직|이미|오늘/;
const CAN_ASKED = /(?:수\s?있|가능|돼|되나|되니|될까|열려|끝났|마감됐)[^?？]{0,6}[?？\s]*$/;
const STATUS_LINE =
  /^\d+월 \d+일\(.\) 기준, ‘[^’]+’(?: 공지)?는 (?:지금 신청할 수 있어요|오늘이 마감일이고 아직 신청할 수 있어요|상시 접수 중이에요|아직 신청 기간 전이에요|신청이 마감됐어요)\.$/;
/** 물은 말('성적')을 이름에 단 날짜 줄이 이미 있으면 회차별 기간을 앞에 세우지 않는다 */
const namedDay = (q, rows, name) =>
  (q.match(/[가-힣]{2,}/g) || [])
    .map(w => w.replace(/(?:은|는|이|가|을|를|도|의)$/, ''))
    .filter(w => w.length > 1 && !/^(?:신청|접수|모집|등록|기간|기한|일정|날짜|마감|언제|며칠|까지|알려)/.test(w) && !name.includes(w))
    .some(w => rows.slice(0, 2).some(r => (r.k === '기간' || r.k === '일시') && (r.name || '').includes(w) && /\d/.test(r.v)));
/** 물은 항목을 먼저 펼쳐 보여 주고 나머지는 접어 둔다. 상태는 기간 줄에 있으므로 같은 말을 문장으로 되풀이하지 않는다 */
function answerHtml(q, parts, one, quote, d) {
  const got = answerRows(q, parts, one, quote, d?.title || '');
  const { head, rows, notes, missing } = got;
  const rounds = one && d ? roundPeriods(d.periods) : null,
    num = q.match(/(\d{1,2})\s*(?:회차|차)(?!원|시|량)/);
  let asked = got.asked;
  if (one && mergeSaidDate(head, rows)) asked = Math.max(asked, 1);
  // 'n차'를 물으면 그 회차의 기간을 먼저, 기간만 물으면 회차별 기간을 함께 보여 준다
  if (rounds) {
    const hit = num && rounds.list.find(x => x.n === +num[1]);
    if (hit) {
      const s = hit.end < today ? '마감' : hit.start > today ? '예정' : '진행 중';
      for (let i = rows.length - 1; i >= 0; i--) if (rows[i].name && /회차|\d차/.test(rows[i].name)) rows.splice(i, 1);
      rows.unshift({ k: '기간', name: hit.n + hit.unit + ' ' + rounds.name, v: roundText(hit) + ' (' + s + ')' });
      asked++;
    } else if (/언제|기간|기한|마감|날짜|일정|며칠|까지/.test(q) && !namedDay(q, rows, rounds.name)) {
      const at = rows.findIndex(r => r.k === '기간') + 1,
        has = rows.findIndex(r => listsRounds(r.v, rounds.list));
      // 답에 회차별 줄이 이미 다 있으면 그 줄을 쓰고, 없으면 공지의 기간으로 만든다
      if (has < 0) rows.splice(at, 0, { k: '기간', name: rounds.name, v: roundLines(rounds) });
      else if (has >= asked) rows.splice(Math.min(at, has), 0, rows.splice(has, 1)[0]);
      if (has < 0 || has >= asked) asked++;
    }
  }
  // 기간 줄에 '신청 중'이 적혀 있으면 상태 문장은 뺀다. 다만 '지금 신청돼?'처럼 되는지를 물었으면 그 문장이 답이다
  const asksNow = NOW_ASKED.test(q) || (CAN_ASKED.test(q) && !/언제|누가|누구|어디|어떻게|몇|얼마|뭐|무엇|무슨/.test(q));
  const told =
    !asksNow &&
    rows.some(r => (r.k === '기간' && /신청 중|예정|마감|시작/.test(r.v)) || (r.k === '일시' && /\((?:신청 중|신청 예정|마감)/.test(r.v)));
  const missed = notes.filter(x => /찾지 못했어요|읽지 못했어요/.test(x));
  const lost = asked
    ? []
    : missed.length
      ? missed
      : missing
        ? [(LOST[missing] || '물으신 내용은') + ' 이 공지 발췌에서 찾지 못했어요. 원문에서 확인해 주세요.']
        : [];
  const closing = head.some(x => /찾지 못했어요/.test(x));
  // '지금 신청돼?'라고 물었는데 답에 상태 문장이 없으면 공지의 기간으로 알려 준다
  const now =
    asksNow &&
    one &&
    d &&
    /신청|접수|지원|모집|응모|제출|참여|참가/.test(q) &&
    rows.some(r => r.k === '기간') &&
    !head.some(x => / 기준, |찾지 못했어요/.test(x))
      ? { open: '지금 신청할 수 있어요.', upcoming: '아직 신청 기간 전이에요.', closed: '신청이 마감됐어요.' }[d.state]
      : '';
  const lead = [
    ...(closing ? [] : lost),
    ...(now ? [md(today) + '(' + wk(today) + ') 기준, ' + now] : []),
    ...head.filter(x => !(one && ((told && STATUS_LINE.test(x)) || (lost.length && /(?:를 찾았어요|확인한 내용이에요)\.$/.test(x))))),
  ];
  const show = Math.max(2, Math.min(asked + 1, 4));
  const absent =
    asked && missed.length && got.absent && LOST[got.absent]
      ? sub(LOST[got.absent] + ' 이 공지 발췌에서 찾지 못했어요. 원문에서 확인해 주세요.')
      : '';
  const line = (r, open) =>
    open
      ? '<p>' + (r.name ? '<b>' + esc(r.name) + '</b>' : '') + tableText(r.v) + '</p>'
      : '<details><summary>' + esc(r.name || '공지 내용') + '</summary><p>' + rowText(r.v) + '</p></details>';
  // 답 코드가 '그 밖의 내용'으로 준 공지의 나머지 줄은 맨 아래에 접어 둔다. 위에 이미 보인 줄은 뺀다
  const seen = squash(head.concat(rows.map(r => r.name + r.v)).join(' '));
  const others = one
    ? (parts || [])
        .filter(p => p.tag === '그 밖의 내용')
        .flatMap(p => String(p.text).split(/\n|\s+\/\s+(?!\d{3,4}(?!\d|-))(?=\S)/))
        .map(x => x.trim())
        .filter((x, i, all) => x.length > 1 && all.indexOf(x) === i && !seen.includes(squash(x)))
    : [];
  const rest = others.length ? '<details><summary>공지의 다른 내용</summary><p>' + rowText(others.join('\n')) + '</p></details>' : '';
  // 학교가 해를 잘못 적은 날짜는 바로 그 줄 아래에서 알린다
  const slip = notes.find(x => /공지에는 연도가/.test(x)) || '',
    slipAt = slip ? rows.slice(0, show).findIndex(r => daysIn(slip).some(x => daysIn(r.v).includes(x))) : -1;
  return (
    lead.map(x => '<p>' + inlineText(x) + '</p>').join('') +
    rows.map((r, i) => line(r, i < show) + (i === slipAt ? sub(inlineText(slip)) : '')).join('') +
    rest +
    absent +
    notes
      .filter(x => !missed.includes(x) && !(slipAt >= 0 && x === slip))
      .map(x => sub(d && /^이 공지는 이미지로 올라와/.test(x) ? picNote(d) : inlineText(x)))
      .join('')
  );
}
/** 목록이 어떤 차례인지 한 줄로 알린다. 목록에 실제로 든 상태만 말한다(신청 중이거나 예정인 공지가 없으면 올라온 날 순서와 같다) */
function orderNote(ids, sort = 'active') {
  if (ids.length < 2) return '';
  const has = n => ids.some(j => stateOrder(docAt(j)) === n);
  const note =
    sort === 'new' || (!has(0) && !has(1))
      ? '최근에 올라온 공지부터 보여요.'
      : has(2)
        ? (has(0) && has(1) ? '신청 중과 신청 예정이' : has(0) ? '신청 중이' : '신청 예정이') + ' 먼저, 나머지는 최신순이에요.'
        : has(0) && has(1)
          ? '신청 중이 먼저, 신청 예정이 다음이에요.'
          : has(0)
            ? '마감이 가까운 공지부터 보여요.'
            : '신청이 먼저 열리는 공지부터 보여요.';
  return `<p class="ordernote">${note}</p>`;
}
function searchResult(r) {
  if (!r)
    return (
      title('무엇이 궁금하세요?') +
      sub('학교 공지에서 필요한 내용을 찾아요.') +
      ['복학 신청 기간 알려줘', '장학생', '동계 계절학기 수강변경 기간'].map(s => row('try:' + s, s, 'chat')).join('')
    );
  const head = bubble(r.q);
  if (r.wait) return head + '<p role="status">공지에서 근거를 찾고 있어요.</p>';
  const ids = r.ids || [],
    j = ids[0],
    d = docAt(j),
    one = ids.length === 1;
  const out = html => head + '<div class="answerText structured">' + html + '</div>';
  if (r.mode === 'list')
    return out(
      `<div class="summarybar">제목·부서 ${ids.length.toLocaleString('ko-KR')}건${textLink('refine', '조건 선택')}</div>` +
        orderNote(ids) +
        results(ids, r.limit),
    );
  if (r.mode === 'unavailable')
    return out(
      title('해당 학기와 회차의 일정을 확인할 수 없어요.') +
        sub('다른 학기나 다른 회차를 대신 표시하지 않았어요.') +
        primary('find', '공지 찾기', 'search'),
    );
  if (r.mode === 'events')
    return out(
      (ids.length ? results(ids, 8) : emptyBox('현재 신청할 수 있는 행사가 없어요.', r.later.length ? '예정된 행사는 아래에서 확인하세요.' : '')) +
        results(r.later, 4),
    );
  if (r.mode === 'office') {
    const o = r.office,
      href = o?.url || r.school?.url;
    return out(
      cue(esc(r.unit)) +
        title(o ? o.office : '학과 사무실') +
        (o
          ? `<a class="officephone" href="tel:${o.phone.replaceAll('-', '')}">${o.phone}</a>${sub(o.room)}`
          : sub('확인된 학과 사무실 번호가 없어요. 다른 부서 번호로 대신하지 않아요.')) +
        aLink(href, (o ? o.source : '학과 홈페이지 열기') + ic('open', 17), 'primary'),
    );
  }
  if (r.mode === 'round')
    return out(
      `${cue(r.semester + ' · ' + esc(r.name))}${title(r.other ? r.round + '차 신청 일정은 확인되지 않아요.' : r.round + '차 신청 마감')}<p>${
        r.other ? md(today) + ' 기준으로 확인한 자료에는 ' + r.other + '차 신청 공지만 있어요.' : r.deadline || '시각은 원문에서 확인하세요.'
      }</p>${r.other && r.deadline ? `<div class="refdate">참고 · ${r.other}차 마감<br><strong>${r.deadline}</strong></div>` : ''}<div class="roundref">${srcBtn(
        j,
        r.other ? r.other + '차 공지 근거와 원문' : '공지 근거와 원문',
      )}${isave(j)}</div>`,
    );
  if (r.mode === 'season')
    return out(
      cue(r.name) +
        title(r.spans.length > 1 ? '단계별 수강 일정' : r.spans[0].title) +
        r.spans
          .map(x => {
            const [a, b, t, u] = x.dates;
            const note = (docAt(x.j).quote || '')
              .split('\n')
              .find(s => /대상\s*[:：]|여석이 남아있는 과목에 한하여/.test(s))
              ?.replace(/^[가-힣]\.\s*(대상|주의사항)\s*[:：]\s*/, '');
            return `<div class="periodrow"><div><strong>${esc(x.title)}</strong>${isave(x.j)}</div><p>${md(a)} ${t || ''} ~ ${md(b)} ${u || ''}</p>${note ? sub(esc(note)) : ''}${textLink('src:' + x.j, '해당 공지 근거')}</div>`;
          })
          .join(''),
    );
  if (r.page) {
    // 학교 홈페이지 학사일정으로 답한 질문: 일정 이름과 날짜를 줄로 보이고 그 쪽을 연다
    const rows = r.parts.filter(p => p.tag && p.tag !== '참고'),
      told = r.parts.filter(p => !p.tag),
      tips = r.parts.filter(p => p.tag === '참고');
    const day = s => inlineText(s).replace(/\((?:오늘|내일|지남|진행 중|\d+일 뒤)[^)]*\)/, '<span class="hold">$&</span>');
    return out(
      told.map(p => '<p>' + inlineText(p.text) + '</p>').join('') +
        (rows.length ? '<div class="digest">' + facts(rows.map(p => [esc(p.tag), day(p.text)])) + '</div>' : '') +
        tips.map(p => sub(inlineText(p.text))).join('') +
        (one ? `<div class="roundref">${srcBtn(j, '같은 날짜가 적힌 공지')}</div>` : '') +
        aLink(r.page.url, (r.page.title === '학사일정' ? '학교 학사일정 열기' : '홈페이지에서 보기') + ic('open', 17), 'primary'),
    );
  }
  let parts = r.parts?.length ? r.parts : splitAnswer(r.answer) || [];
  if (ids.length > 1) {
    // 물은 것에 바로 답한 글이 있으면 그 글을 먼저 보이고 공지 목록을 잇는다
    const told = parts.find(p => p.tag && !/^\d+$|공지 일정|참고|출처|그 밖|일정 (?:기준|안내)/.test(p.tag) && p.text.length > 11);
    // 상태가 섞인 목록은 어떤 차례인지 알린다. 서버가 준 차례 그대로인 목록(어제 올라온 글 같은)에는 붙이지 않는다
    const mixed = new Set(ids.map(k => stateText(docAt(k)))).size > 1 && ids.every((k, i) => !i || byActive(ids[i - 1], k) <= 0);
    return out(
      (told ? '<p><b>' + esc(told.tag) + '</b>' + rowText(told.text) + '</p>' : '') + (mixed ? orderNote(ids) : '') + results(ids, r.limit || 8),
    );
  }
  if (one && !r.quote) parts = contactFirst(r.q, parts);
  const text = parts.length ? answerHtml(r.q, parts, one, one && !r.quote ? d.quote : '', d) : inlineText(r.answer);
  return `${one ? contextLine(j) : ''}${head}${r.quote ? cue('읽던 공지에서 찾은 원문') : ''}<div class="answerText">${text || '공지 원문에서 확인해 주세요.'}</div>${one ? tools(j) : ''}`;
}

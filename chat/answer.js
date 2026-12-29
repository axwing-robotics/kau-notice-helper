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
/** '그날의 식단은 홈페이지 ‘교내식단표’에서 볼 수 있어요. https://…'처럼 홈페이지 메뉴를 알려 준 말의 주소. 그 말 아래에 바로 가는 단추를 둔다 */
const menuUrl = t => String(t).match(/홈페이지 ‘[^’]{2,30}’[^‘]*\s(https?:\/\/\S+)$/)?.[1] || '';
const compactParts = parts =>
  (parts || [])
    .filter(p => !/(출처|참고 공지)/.test(p.tag || ''))
    .map(p => ({
      ...p,
      text: simplify(p.text),
      ...(schoolLink(menuUrl(p.text)) ? { go: menuUrl(p.text) } : {}),
      ...(/링크$|주소$/.test(p.tag || '') ? { urls: String(p.text).match(/https?:\/\/\S+/g) || [] } : {}),
    }))
    .filter(p => p.text || p.urls?.length);
const officePhone = s => s.replace(/\b(0\d{1,2})\s*-\s*(\d{3,4})\s*-\s*(\d{4})\b/g, (_, a, b, c) => a + '-' + b + '-' + c);
/** 전화번호 하나는 줄 끝에서 갈라지지 않게 묶고, '02-300-0111, 0112'처럼 이어진 두 번호는 되도록 같은 줄에 둔다 */
const PHONES = /(?:\(0\d{1,2}\)\s?|0\d{1,2}[-)]\s?)?\b\d{3,4}-\d{4}(?:~\d{1,4})?(?!\d)(?:\s*[,/·]\s*(?:0\d{1,2}-\d{3,4}-)?\d{4}(?![\d.년]))*/g;
const holdPhones = html =>
  html.replace(PHONES, x => {
    const list = x.split(/\s*[,/·]\s*/).map(v => `<span class="hold">${v}</span>`);
    return list.length === 2 ? `<span class="phonegroup">${list.join(', ')}</span>` : list.join(', ');
  });
const sameDay = s => s.replace(/(\d{1,2}월 \d{1,2}일\(.\)) (\d\d:\d\d) ~ \1 (\d\d:\d\d)/g, '$1 $2 ~ $3');
const inlineText = s => holdPhones(holdDate(esc(officePhone(sameDay(simplify(s))))));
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
    : { open: '신청 중', rolling: '상시 접수', upcoming: '신청 예정', result: '결과 발표', closed: '마감' }[d.state] || '게시';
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
    list.push({ k: '기간', name: keyOf(d.label || '')?.name || '기간', v: when, period: true });
  }
  if (rounds) list.push({ k: '기간', name: rounds.name, v: roundLines(rounds), rounds: rounds.list });
  const { rows, rest } = noticeRows(d.quote, { period: isDated, max });
  list.push(...rows.filter(r => !rounds || r.k !== '기간').map(r => ({ k: r.k, name: r.name, v: r.v })));
  return { list, lines: rows.length ? [] : plainLines(rest, d.title), found: rows.length > 0 };
}
/** 답의 첫 항목(r)이 근거 글의 어느 줄에서 왔는지 찾는다. 글이 같은지, 항목 이름이 같은지, 날짜가 같은지를 보고 가장 잘 맞는 줄과 바로 이어지는 줄을 고른다 */
function usedLines(lines, r) {
  if (!r) return [];
  // 답에서는 한 줄 안의 값을 쉼표로 잇고 공지에서는 빗금으로 나눠 적기도 해서 둘을 빼고 견준다
  const bare = x => squash(x).replace(/[,/]/g, '');
  const told = r.v
      .split('\n')
      .map(x => bare(x.replace(/^[^:]{1,30}:\s+/, '')))
      .filter(t => t.length > 3),
    name = squash(r.name || ''),
    days = r.k === '기간' || r.k === '일시' ? daysIn(r.v.split('\n')[0]) : [];
  const fit = lines.map(l => {
    const f = bare(l),
      label = squash(l.split(/[:：|]/)[0]).replace(/^(?:\d+[.)]?|[가-하][.)]|[^가-힣a-z0-9])+/i, '');
    if (f.length < 2) return 0;
    const same = t => f.includes(t.slice(0, 16)) || (f.length > 7 && t.includes(f)),
      said = told[0] && same(told[0]) ? 3 : told.some(t => t.length > 9 && same(t)) ? 2 : told.some(same) ? 1 : 0;
    if (!days.length) return said + (name.length > 1 && label === name ? 2 : 0);
    // 날짜를 답한 줄은 날짜가 같아야 한다. 이름만 같은 다른 날짜 줄은 고르지 않는다
    const own = daysIn(l);
    if (!own.length) return said;
    return days.every(x => own.includes(x)) || own.every(x => days.includes(x)) ? 4 + said + (label === name ? 2 : 0) : 0;
  });
  const best = Math.max(...fit),
    out = [];
  if (best < 2) return out;
  for (let i = fit.indexOf(best); i < fit.length && fit[i] && out.length < 6; i++) out.push(i);
  return out;
}
/** 근거 화면: 공지에서 뽑은 발췌를 그대로 보인다. 답변에서 열었으면 답에 쓴 줄을 칠하고, 그 밖에는 날짜를 칠한다 */
function evidence(d, used) {
  if (!d.quote) return { html: noBody(d), hit: false };
  const own = squash(titleText(d.title));
  const lines = d.quote
    .split('\n')
    .filter((l, i) => i > 1 || squash(titleText(l)) !== own || d.quote.length < 80)
    .flatMap(cutLine);
  const at = usedLines(lines, used);
  const draw = list =>
    holdPhones(
      holdDate(
        esc(
          hideMasks(
            list
              .join('\n')
              .replace(/\n{3,}/g, '\n\n')
              .trim(),
          ),
        ),
      ),
    )
      .replace(/\u0001/g, '<mark>')
      .replace(/\u0002/g, '</mark>');
  if (!at.length && used) return { html: draw(lines), hit: false };
  if (!at.length)
    return {
      html: draw(lines.map(l => l.replace(/(\b20\d\d[.년]\s*\d+[.월]\s*\d+[.일][^\n]{0,42}[^\s\u0001\u0002]*)/g, '\u0001$1\u0002'))),
      hit: false,
    };
  const lit = lines.map((l, i) => (at.includes(i) && l.trim() ? '\u0001' + l + '\u0002' : l)),
    from = Math.max(0, at[0] - 1),
    to = Math.max(from + 6, Math.min(at.at(-1) + 2, from + 9));
  return { html: draw(lit.slice(from, to)), rest: lines.length > to - from + 1 ? draw(lit) : '', hit: true };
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
const askables = d => {
  const { list } = digest(d, 14);
  return ASK_FIRST.map(([re, text], n) => (list.some(r => re.test(r.k)) ? ['field:' + n, text(d), re] : null)).filter(Boolean);
};
const askFirst = d => askables(d).slice(0, 3);
/** 한 번의 문답에서 펼쳐 보인 항목의 종류 */
const toldKinds = (r, d) => {
  const parts = r.parts?.length ? r.parts : splitAnswer(r.answer) || [],
    a = layAnswer(r.q, parts, true, r.quote || r.about ? '' : d.quote, d, r.about);
  return a.rows
    .slice(0, a.show)
    .map(x => x.k)
    .concat(a.ahead ? ['기간', '일시'] : []); // 아직 없는 공지의 때를 물었으면 지난 공지의 다른 날짜는 권하지 않는다
};
/** 이어서 물을 만한 것. 이 대화에서 이미 답한 항목은 다시 권하지 않는다 */
function nextAsks(r, max) {
  const d = docAt(r.ids[0]);
  if (!d?.quote) return [];
  const told = [...(r.before || []), r].filter(t => t.ids?.length === 1 && t.ids[0] === r.ids[0] && !t.wait).flatMap(t => toldKinds(t, d));
  return askables(d)
    .filter(([, , re]) => !told.some(k => re.test(k)))
    .slice(0, max);
}
const fieldParts = (d, n) =>
  digest(d, 14)
    .list.filter(r => ASK_FIRST[n][0].test(r.k))
    .map(r => ({ tag: r.name, text: r.v }));

/* ───────── 질문 가르기 ─────────
 * 학과 사무실, 제목 찾기처럼 답의 꼴이 정해진 질문은 자료에서 바로 찾는다. 나머지는 작업자의 검색 코드로 보낸다 */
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
  if (/계절학기|\d+차|첨부|분량|분반/.test(term)) return null;
  if (
    /행사/.test(term) &&
    /(가능|지금|현재|열려|모집중|접수중|신청중|참여할수)/.test(term) &&
    !/(특강|공모전|세미나|다음|어제|이번주|내일|학기|\d|어디|언제|몇시|장소|누구|어떻게|방법|자격|대상|얼마|문의|서류)/.test(term) &&
    !/[“"「『‘'][^”"」』’']{4,}[”"」』’']/.test(q)
  ) {
    const events = archive.filter(i => docAt(i).board === '행사공지').sort(byActive);
    return { mode: 'events', ids: events.filter(j => isOpen(docAt(j))), later: events.filter(j => docAt(j).state === 'upcoming') };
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
/** 물은 공지가 아직 없다는 답이면 그 말, 덧붙인 말, 아래에 옮긴 지난 공지의 이름으로 나눈다. parts는 나머지 항목이다 */
const NOT_YET = /^(.{2,70}? 공지는) (아직 올라오지 않았어요)\.\s*(.*?)\s*(?:아래는 ([^.]{2,60}? 공지)의 내용이에요\.)?$/;
function notYet(parts) {
  const p = (parts || []).find(x => x.tag === '공지 아직 없음'),
    m = p && String(p.text).match(NOT_YET),
    on = m && parts.find(x => x.tag === '지난 공지 올라온 날');
  return m ? { name: m[1], say: m[2], more: m[3], from: m[4] || '', day: on?.text || '', parts: parts.filter(x => x !== p && x !== on) } : null;
}
const notYetHead = a => title('<small>' + esc(a.name) + '</small>' + esc(a.say)) + (a.more ? '<p class="say">' + inlineText(a.more) + '</p>' : '');
/** 아래에 옮긴 내용이 어느 공지의 것이고 언제 올라왔는지 */
const notYetFrom = a => (a.from ? '<h3 class="grouphead">' + esc(a.from) + '</h3>' : '') + (a.day ? sub(inlineText(a.day) + '에 올라왔어요.') : '');
const SUM_ASK = /요약|정리해|(?:전체|전부|무슨|어떤)\s*내용|내용(?:이|은)?\s*(?:뭐|알려)/;
const toHomepage = url => aLink(url, '홈페이지에서 보기' + ic('open', 18, 2), 'outline');
/** 물은 항목을 앞에 두고 나머지는 접을 줄로 나눈다. 상태는 기간 줄에 있으므로 같은 말을 문장으로 되풀이하지 않는다 */
function layAnswer(q, parts, one, quote, d, about) {
  const ahead = notYet(parts);
  if (ahead) parts = ahead.parts;
  // 홈페이지 메뉴를 알려 준 말은 단추와 함께 따로 보인다. 그 말이 답이면(공지의 항목보다 먼저 왔으면) 맨 위에, 덧붙인 말이면 아래에 둔다
  const menu = (parts || []).find(p => p.go),
    first = menu && parts.find(p => p.tag) === menu;
  if (menu) parts = parts.filter(p => p !== menu);
  const got = answerRows(q, parts, one, quote, d?.title || '', about);
  const { head, rows, notes, missing } = got;
  const rounds = one && d && !about ? roundPeriods(d.periods) : null,
    num = q.match(/(\d{1,2})\s*(?:회차|차)(?!원|시|량)/);
  let asked = got.asked;
  // '… 공지를 이어서 안내해요'는 물은 항목이 아니라 덧붙인 말이라 아래에 작게 둔다
  const carried = rows.findIndex(r => r.name === '공지 이어 보기');
  if (carried >= 0) {
    notes.unshift(rows.splice(carried, 1)[0].v);
    if (carried < asked) asked--;
  }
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
  const priced = /혜택|비용/.test(missing) && rows.slice(0, 2).some(r => /\d{1,3}(?:,\d{3})+|\d\s*만?\s*원|\d\s*분의\s*\d/.test(r.v));
  const lost =
    asked || priced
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
      ? { open: '지금 신청할 수 있어요.', rolling: '상시 접수 중이에요.', upcoming: '아직 신청 기간 전이에요.', closed: '신청이 마감됐어요.' }[
          d.state
        ]
      : '';
  const lead = [
    ...(closing ? [] : lost),
    ...head.filter(x => !(one && ((told && STATUS_LINE.test(x)) || (lost.length && /(?:를 찾았어요|확인한 내용이에요)\.$/.test(x))))),
  ];
  let show = SUM_ASK.test(q) ? 6 : Math.max(2, Math.min(asked + 1, 4));
  if (one && d && !about) leadRow(q, rows, asked, show, parts, d);
  // 홈페이지 메뉴가 답이면 공지의 줄은 답 코드가 준 차례 그대로 잇는다
  if (first) {
    const top = squash(parts.find(p => p.tag)?.tag || ''),
      i = rows.findIndex(r => top && squash(r.name) === top);
    if (i > 0) rows.unshift(...rows.splice(i, 1));
  }
  // 지난 공지의 내용은 물은 항목만 보이고 나머지는 접는다
  if (ahead && !SUM_ASK.test(q)) show = rows.slice(0, Math.max(1, Math.min(asked, 4))).filter((r, i) => !i || (r.k && !isTime(r))).length;
  // 다음 차례의 공지가 아직 없다는 말과, 먼저 올라온 공지에 적힌 그 회차의 말은 첫 줄 바로 뒤에 둔다
  const next = rows.findIndex(r => r.name === '다음 공지' || (ahead && /^이 공지에 적힌/.test(r.name)));
  if (next > 0) {
    rows.splice(1, 0, rows.splice(next, 1)[0]);
    if (next >= show) show++;
  }
  const absent =
    asked && missed.length && got.absent && LOST[got.absent]
      ? sub(LOST[got.absent] + ' 이 공지 발췌에서 찾지 못했어요. 원문에서 확인해 주세요.')
      : '';
  // 답 코드가 '그 밖의 내용'으로 준 공지의 나머지 줄은 맨 아래에 접어 둔다. 위에 이미 보인 줄은 뺀다
  const seen = squash(head.concat(rows.map(r => r.name + r.v)).join(' '));
  const others = one
    ? (parts || [])
        .filter(p => p.tag === '그 밖의 내용')
        .flatMap(p => String(p.text).split(/\n|\s+\/\s+(?!\d{3,4}(?!\d|-|\s*(?:학번|학년도|년)))(?=\S)/))
        .map(x => x.trim())
        .filter((x, i, all) => x.length > 1 && all.indexOf(x) === i && !seen.includes(squash(x)))
    : [];
  // 학교가 해를 잘못 적은 날짜는 바로 그 줄 아래에서 알린다
  const slip = notes.find(x => /공지에는 연도가/.test(x)) || '',
    slipAt = slip ? rows.slice(0, show).findIndex(r => daysIn(slip).some(x => daysIn(r.v).includes(x))) : -1;
  return {
    ahead,
    menu,
    first,
    lead,
    asksNow,
    now: now && md(today) + '(' + wk(today) + ') 기준, ' + now,
    rows,
    asked,
    show,
    others,
    absent,
    slip,
    slipAt,
    notes: notes.filter(x => !missed.includes(x) && !(slipAt >= 0 && x === slip)),
  };
}

/* ───────── 결론 한 줄 ─────────
 * 답의 첫 항목을 큰 글씨로 먼저 보인다. 이 공지의 신청 기간을 물었으면 지금 상태로 말하고, 값이 짧으면 그 값을, 길면 항목 이름을 제목으로 둔다.
 * 날짜와 상태는 공지 자료에서, 값은 답에 있는 줄에서만 가져온다 */
const ACTS = [
  [/제출/, '제출'],
  [/납부/, '납부'],
  [/변경|정정/, '변경'],
  [/취소|포기/, '취소'],
  [/공모|응모/, '응모'],
  [/신청|접수|모집|지원|참가|선발|추천/, '신청'],
  [/참여|조사|설문/, '참여'],
  [/등록/, '등록'],
];
const actOf = name => ACTS.find(([re]) => re.test(name || ''))?.[1] || '';
function saidWhen(d, act) {
  const { start, end, beg, tm, step } = spanOf(d),
    can = act + '할 수 있어요';
  if (!act) return null;
  if (step === 'closed') return [end ? shortMD(end) + '에' : '', act + ' 기간이 끝났어요'];
  if (step === 'before') return [opensAt(start, beg) + (start === end ? '에' : '부터' + (end ? ' ' + shortMD(end) + '까지' : '')), can];
  return step === 'open' && end ? [(end === clock().date ? '오늘' : shortMD(end)) + atHour(tm) + '까지', can] : null;
}
const WHEN = /언제|며칠|몇\s?시|까지|기간|기한|마감|날짜|일정/,
  WHAT = /어떤|무슨|뭐|뭘|무엇|무얼/,
  CALL = /전화|연락처|문의|물어/,
  FIRST_ASK = /어떻게|얼마|몇|누가|뭐|무엇|있어|되나|돼\?|보내|낼/,
  PHONE = /\b0\d{1,2}\s*-\s*\d{3,4}\s*-\s*\d{4}\b/g,
  // 신청 다음에 오는 단계. 이 말을 물었으면 신청 기간은 답이 아니다
  LATER = /발표|결과|합격|면접|시상|개강|종강|환불|반환/;
const isTime = r => r.k === '기간' || r.k === '일시';
const phonesIn = v => officePhone(v).match(PHONE) || [];
/** 이 줄이 이 공지의 신청 기간인지. 신분이나 차수가 붙은 날짜, 날짜가 더 이어지는 줄이면 상태로 바꿔 말하지 않는다 */
function ownPeriod(r, d) {
  const [first, ...more] = r.v.split('\n'),
    own = [d.start, d.end].filter(Boolean).map(x => +x.slice(5, 7) + '/' + +x.slice(8));
  return (
    !!d.end &&
    (r.k === '기간' || (r.k === '일시' && /\((?:신청 중|신청 예정|오늘 마감|마감)/.test(first))) &&
    !/회차|\d차/.test(r.name) &&
    !/^[^:\d]{1,20}: /.test(first) &&
    !more.some(x => !/^\s*(?:※|\*|\.|단[, ])/.test(x) && daysIn(x.replace(/\d\/\d\s*선/g, '')).some(day => !own.includes(day))) &&
    daysIn(first).includes(own.at(-1))
  );
}
/** 물은 줄들 가운데 맨 앞에 둘 줄을 고른다. 때를 물었는데 다른 줄이 먼저 오거나, 묻지 않은 날짜가 먼저 오는 경우만 바꾼다 */
function leadRow(q, rows, asked, show, parts, d) {
  const lift = test => {
    const i = rows.findIndex((r, n) => n && n < show && test(r, n));
    if (i > 0) rows.unshift(...rows.splice(i, 1));
    return i > 0;
  };
  const top = rows[0];
  if (!top || !asked) return;
  if (LATER.test(q) && isTime(top) && !LATER.test(top.name) && lift(r => /발표|결과|통보|확인|시상|환불|반환/.test(r.name) && daysIn(r.v).length > 0))
    return;
  // 날짜가 바뀐 공지는 바뀐 날짜가 먼저다
  if (/^기존/.test(top.name) && lift(r => /^변경/.test(r.name))) return;
  if (WHEN.test(q) || daysIn(q).length) {
    if (isTime(top) || WHAT.test(q)) return;
    if (!lift((r, n) => n < asked && ownPeriod(r, d)) && top.k === '문의') lift(isTime);
    return;
  }
  const call = q.search(CALL);
  if (call >= 0) {
    // 다른 것을 먼저 묻고 문의처를 덧붙여 물었으면 차례를 바꾸지 않는다
    if (!phonesIn(top.v).length && !FIRST_ASK.test(q.slice(0, call))) lift(r => phonesIn(r.v).length > 0);
    return;
  }
  // 때를 묻지 않았는데 날짜가 먼저 나오면 서버가 맨 앞에 준 항목을 앞에 둔다
  if (!isTime(top) && !/기한|기간|일시/.test(top.name)) return;
  const lead = squash((parts || []).find(p => p.tag && !/^(?:공지 내용|참고|그 밖|확인)/.test(p.tag))?.tag || '');
  if (lead && lead !== squash(top.name)) lift(r => !isTime(r) && r.name && (lead.includes(squash(r.name)) || squash(r.name).includes(lead)));
}
/** 이 답이 언제 것인지. 제목에 학기가 있으면 그 학기, 없으면 올라온 날이다 */
function basisOf(d) {
  const m = String(d.title || '').match(/(20\d\d)\s*학년도\s*(?:제?\s*([12])\s*학기|(동계|하계))/);
  return m ? m[1] + '학년도 ' + (m[2] ? m[2] + '학기' : m[3]) + ' 기준' : noticeDay(d.date) ? shortMD(d.date) + ' 공지 기준' : '';
}
/** 첫 줄에서 크게 보일 만큼 짧은 값. 뒤에 다른 값이 나란히 이어지는 줄은 하나만 크게 보이면 오해를 사므로 고르지 않는다 */
const AMOUNT = /(\d[\d,.]*)\s*(만\s?원|원|학점|명|회|점|%)/g;
function bigValue(v) {
  const [first, ...more] = v.split('\n');
  const m = first.match(/^(.{2,40}?)\s*((?:\(단[, ]|단,|※|\*\s).*)$/),
    main = (m ? m[1] : first).replace(/[\s/·,]+$/, '').trim(),
    rest = [...(m ? [m[2]] : []), ...more];
  if (main.length > (/^[~\s]*(?:20)?\d\d\s*[.년]/.test(main) ? 48 : 34)) return null;
  const aside = x => /^\s*(?:※|\*|\.|\(|단[, ])/.test(x) || (!/^[^:]{1,20}: \S/.test(x) && /(?:함|음|됨|임|요|다|것)\.?$/.test(x));
  const sums = [...main.matchAll(AMOUNT)].map(x => [x[1], x[2].replace(/\s/g, '')]);
  // 금액이나 학점처럼 단위가 있는 값은 같은 단위의 다른 값이 뒤에 없으면 그 값이 답이다
  const alone =
    sums.length === 1 && more.every(x => [...x.matchAll(AMOUNT)].every(y => y[2].replace(/\s/g, '') !== sums[0][1] || y[1] === sums[0][0]));
  const pair = main.match(/^([^:]{1,20}): (\S.*)$/);
  if (more.length && (pair || (!alone && !more.every(aside)))) return null;
  return { label: pair ? pair[1] : '', text: pair ? pair[2] : main, rest: rest.join('\n') };
}
/** 큰 글씨 한 줄. { html, cap: 위에 붙일 항목 이름, body: 첫 줄에서 제목으로 쓰고 남은 글, named: 항목 이름을 제목으로 썼는지, told: 지금 상태까지 말했는지 } */
function headline(q, a, d) {
  // 찾지 못했다는 말이나 덧붙인 설명이 있으면 그 글을 먼저 읽게 둔다
  if (a.lead.length && !(a.lead.length === 1 && STATUS_LINE.test(a.lead[0]))) return null;
  const r = a.asked ? a.rows[0] : null,
    later = LATER.test(q) && !(r && LATER.test(r.name + r.v));
  const say = act => {
    const x = saidWhen(d, act);
    return x && (x[0] ? '<span class="key">' + x[0] + '</span><br>' : '') + x[1];
  };
  const timely = !later && (WHEN.test(q) || NOW_ASKED.test(q) || CAN_ASKED.test(q)),
    quiet = !a.asksNow; // 지금 되는지 묻지 않았으면 상태 문장을 따로 붙이지 않는다
  if (r && timely && ownPeriod(r, d) && !(/부터|시작|열려/.test(q) && spanOf(d).step === 'open')) {
    const html = say(actOf(r.name) || actOf(d.label) || actOf(d.title));
    if (html) return { html, told: true };
  }
  if (r && !(isTime(r) && (later || !timely) && ownPeriod(r, d))) {
    const phones = r.k === '문의' || CALL.test(q) ? phonesIn(r.v) : [];
    if (phones.length === 1) {
      // 짧은 연락처 줄에서는 번호를 빼고 나머지를 아래에 쓴다. 문장 속에 든 번호면 문장을 그대로 둔다
      const all = officePhone(r.v),
        bare = all.replace(phones[0], '').replace(/\(\s*\)/g, ''),
        short = !/\d{4}\b/.test(bare.replace(/20\d\d/g, '')) && bare.length < 60 && !/니다|세요|거나/.test(bare);
      const body = !short
        ? all
        : bare
            .split('\n')
            .map(x => x.replace(/^[\s,:·/]+|[\s,:·/]+$/g, '').replace(/ {2,}/g, ' '))
            .filter(Boolean)
            .join('\n');
      return {
        cap: r.name || '문의',
        html: '<a class="officephone" href="tel:' + phones[0].replaceAll('-', '') + '">' + phones[0] + '</a>',
        body,
        told: quiet || CALL.test(q),
      };
    }
    const big = bigValue(r.v);
    if (big) return { cap: [r.name, big.label].filter(Boolean).join(' · '), html: inlineText(big.text), body: big.rest, told: quiet };
    if (r.name) return { html: esc(r.name), named: true, told: quiet || phones.length > 0 };
  }
  // 어떤 항목을 물었는지 따로 없으면 공지 이름을, 무엇을 콕 집어 묻지 않았으면 지금 상태까지 말한다
  const now =
    !r && !later && (timely || !/[?？]|얼마|몇|어디|누가|누구|어떻게|뭐|뭘|무엇|무슨|어떤|왜|언제/.test(q)) && say(actOf(d.label) || actOf(d.title));
  return { html: esc(briefOf(d)) + (now ? ',<br>' + now : ''), told: !!now || quiet };
}
/** 먼저 올라온 공지가 지금 신청을 받고 있으면 언제까지인지 한 줄로 알린다 */
function stillOpen(r, d) {
  const x = r && d && spanOf(d).step === 'open' && ownPeriod(r, d) && saidWhen(d, actOf(r.name) || actOf(d.label) || actOf(d.title));
  return x ? '<p class="say"><span class="key">' + x[0] + '</span> ' + x[1] + '</p>' : '';
}
const part = (name, html, cls = '') => '<div class="part' + cls + '">' + (name ? '<h3>' + esc(name) + '</h3>' : '') + '<p>' + html + '</p></div>';
function answerHtml(q, parts, one, quote, d, about) {
  const a = layAnswer(q, parts, one, quote, d, about),
    big = one && d && !a.ahead && !a.first ? headline(q, a, d) : null;
  const rows = a.rows.slice(0, a.show),
    rest = a.rows.slice(a.show),
    now = big?.told ? '' : a.now;
  const line = (r, i) => {
    const used = !i && big && (big.named || big.body !== undefined),
      v = !i && big?.body !== undefined ? big.body : r.v;
    return (
      (v ? part(used ? '' : r.name, tableText(v)) : '') + (i === a.slipAt ? sub(inlineText(a.slip)) : '') + (!i && now ? sub(inlineText(now)) : '')
    );
  };
  const folded =
    rest.map(r => part(r.name, rowText(r.v))).join('') +
    (a.others.length ? part(rest.length ? '그 밖의 내용' : '', rowText(a.others.join('\n'))) : '');
  const basis = one && d ? basisOf(d) : '';
  return (
    (a.first
      ? '<p class="say">' +
        inlineText(a.menu.text) +
        '</p>' +
        toHomepage(a.menu.go) +
        (one && d ? '<h3 class="grouphead">' + esc(briefOf(d)) + '</h3>' : '')
      : '') +
    (a.ahead ? notYetHead(a.ahead) + notYetFrom(a.ahead) + (one ? stillOpen(rows[0], d) : '') : '') +
    (big
      ? (basis ? '<p class="basis">' + basis + '</p>' : '') + '<h2>' + (big.cap ? '<small>' + esc(big.cap) + '</small>' : '') + big.html + '</h2>'
      : '') +
    (big?.told ? [] : a.lead).map(x => '<p class="say">' + inlineText(x) + '</p>').join('') +
    rows.map(line).join('') +
    (a.menu && !a.first ? part(a.menu.tag, inlineText(a.menu.text)) + toHomepage(a.menu.go) : '') +
    a.absent +
    a.notes.map(x => sub(d && /^이 공지는 이미지로 올라와/.test(x) ? picNote(d) : inlineText(x))).join('') +
    (folded ? '<details><summary>공지 내용 더 보기' + ic('down', 18, 2.2) + '</summary>' + folded + '</details>' : '')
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
const FILE_ASK = /첨부|붙임|양식|서식|파일|다운(?:로드|\s*받)/,
  LINK_ASK = /원문|링크|주소(?!지)|url/i,
  MORE_ASKED = /언제|기간|기한|마감|누가|대상|자격|얼마|몇|문의|전화|메일|제출|보내|올리|올려|업로드|내면|내야|작성|서류/;
/** 파일이나 원문을 달라는 말에는 바로 열 수 있게 준다. 단추로 여는 것은 학교 주소뿐이고, 다른 주소는 원문에서 열게 한다 */
function handover(r, d) {
  const open = aLink(d.url, '학교 원문 열기' + ic('open', 18, 2), 'outline');
  if (FILE_ASK.test(r.q) && d.at?.length) {
    const more = d.at.length > 5 ? btn('files:' + r.ids[0], '첨부 모두 보기' + ic('right', 16, 2.2), 'foot') : '';
    return { html: '<h3 class="grouphead">첨부 ' + d.at.length + '개</h3>' + fileRows(d.at.slice(0, 5)) + more, only: !MORE_ASKED.test(r.q) };
  }
  if (!LINK_ASK.test(r.q) || /메일/.test(r.q)) return null;
  const said = (r.parts || []).find(p => p.urls?.length && p.tag !== '공지 주소'),
    school = (said?.urls || []).filter(schoolLink);
  if (school.length) {
    const name = u => (school.length > 1 ? new URL(u).host.replace(/^www\./, '') : said.tag.replace(/ 주소$/, '')) + ' 열기';
    return { html: school.map(u => aLink(u, esc(name(u)) + ic('open', 18, 2), 'outline')).join(''), only: true };
  }
  if (said) return { html: '<p class="say">' + esc(said.tag) + '는 학교 원문에 있어요.</p>' + open, only: true };
  return (
    open && { html: open, only: !MORE_ASKED.test(r.q) && (/(?:공지|글)\s*(?:의\s*)?(?:링크|주소|url)|원문/i.test(r.q) || !/신청|접수/.test(r.q)) }
  );
}
const tryAsks = ['복학 신청 기간 알려줘', '지금 신청할 수 있는 장학금 알려줘', '이번 주 마감되는 공지 알려줘'].map(s => ['try:' + s, s]);
/** 문답 한 번을 그린다. last가 아니면 지난 문답이라 권하는 질문과 '더 보기'를 붙이지 않는다 */
function searchResult(r, last = true) {
  if (!r) return title('무엇이 궁금하세요?') + sub('학교 공지에서 필요한 내용을 찾아요.') + asks(tryAsks);
  const head = bubble(r.q);
  if (r.wait) return head + '<p class="finding" role="status">공지에서 근거를 찾고 있어요.</p>';
  const ids = r.ids || [],
    j = ids[0],
    d = docAt(j),
    one = ids.length === 1;
  const out = (html, tail = '') => head + '<div class="answerText">' + html + '</div>' + (last ? tail : '');
  if (r.talk) return out('<p class="say">' + esc(r.answer) + '</p>', asks(one ? nextAsks(r, 3) : /^(?:hello|who|can)$/.test(r.talk) ? tryAsks : []));
  const list = (keys, max) => '<div class="bleed">' + results(keys, last ? max : Math.min(max, 3), last ? 'more' : '', r.also?.days) + '</div>';
  const count = n => ' <span class="key">' + n.toLocaleString('ko-KR') + '건</span>을<br>찾았어요';
  if (r.mode === 'list')
    return out(
      title('‘' + esc(r.keyword) + '’ 공지' + count(ids.length)) + orderNote(ids) + list(ids, r.limit),
      asks([['refine', '조건을 골라 다시 찾기']]),
    );
  if (r.mode === 'unavailable')
    return out(
      title('해당 학기와 회차의 일정을 확인할 수 없어요.') + sub('다른 학기나 다른 회차를 대신 표시하지 않았어요.'),
      asks([['find', '공지 찾기']]),
    );
  if (r.mode === 'events')
    return out(
      title(ids.length ? '신청할 수 있는<br>행사' + count(ids.length).replace('<br>', ' ') : '현재 신청할 수 있는<br>행사가 없어요') +
        (ids.length ? list(ids, 8) : '') +
        (r.later.length ? '<h3 class="grouphead">곧 열리는 행사</h3>' + list(r.later, 4) : ''),
    );
  if (r.mode === 'office') {
    const o = r.office,
      href = o?.url || r.school?.url;
    return out(
      '<p class="basis">' +
        esc(r.unit) +
        '</p>' +
        (o
          ? `<h2><small>${esc(o.office)}</small><a class="officephone" href="tel:${o.phone.replaceAll('-', '')}">${o.phone}</a></h2>${sub(o.room)}`
          : title('학과 사무실 번호를<br>찾지 못했어요') + sub('확인된 학과 사무실 번호가 없어요. 다른 부서 번호로 대신하지 않아요.')) +
        aLink(href, (o ? o.source : '학과 홈페이지 열기') + ic('open', 18, 2), 'outline'),
    );
  }
  if (one && !r.attachment && r.lesson?.id === d?.id && Array.isArray(r.lesson.choices)) {
    const choices = r.lesson.choices.filter(g => /^(?:[A-Z]|\d{1,2})$/.test(g)).slice(0, 8);
    if (choices.length > 1)
      return out('<p class="say">' + esc(r.answer) + '</p>' + (last ? asks(choices.map(g => ['try:' + g + '반', g + '반'])) : '') + sourceCard(j));
  }
  if (r.attachment && one) {
    const a = r.attachment;
    const lines = String(r.answer || '')
      .split('\n[첨부 근거]')[0]
      .split(/\s+\/\s+(?=\d+[.])/);
    const label = a.name + (a.page ? ' · ' + a.page + '쪽' : '');
    return out(
      lines.map(t => '<p class="say">' + esc(t) + '</p>').join('') +
        '<details><summary>첨부에서 확인한 문장' +
        ic('down', 18, 2.2) +
        '</summary><p>' +
        esc(a.quote) +
        '</p></details>' +
        aLink(a.url, esc(label) + ic('open', 18, 2), 'outline') +
        sourceCard(j),
      asks(nextAsks(r, 3)),
    );
  }
  if (r.schedule) {
    const plan = r.schedule;
    return out(
      '<p class="basis">' +
        esc(plan.name) +
        '</p>' +
        title('단계별 수강 일정') +
        plan.spans
          .map(x => {
            const k = byDoc.get(x.id);
            return part(x.title, esc(x.text)) + (k === undefined ? '' : textLink('src:' + k, '해당 공지 근거'));
          })
          .join('') +
        (plan.note ? sub(esc(plan.note)) : '') +
        (one ? sourceCard(j) : ''),
    );
  }
  if (r.page) {
    // 학교 홈페이지 학사일정으로 답한 질문: 첫 일정을 크게, 나머지는 줄로 보이고 그 쪽을 연다
    const rows = r.parts.filter(p => p.tag && !/^(?:참고|확인 안 됨)$/.test(p.tag)),
      told = [...r.parts.filter(p => p.tag === '확인 안 됨'), ...r.parts.filter(p => !p.tag)],
      tips = r.parts.filter(p => p.tag === '참고');
    const day = s => inlineText(s).replace(/\((?:오늘|내일|지남|진행 중|\d+일 뒤)[^)]*\)/, '<span class="hold">$&</span>');
    const intro =
        told.length === 1 && rows.length
          ? told[0].text.match(/^(.+? 기준, 학교 홈페이지 학사일정)에 올라온 (.+?) (?:날짜|일정)(?:예요|이에요)\.$/)
          : null,
      big = intro && rows.length === 1 ? rows.shift() : null;
    if (intro) told.pop();
    return out(
      (intro
        ? '<p class="basis">' +
          inlineText(intro[1]) +
          '</p><h2>' +
          (big ? '<small>' + esc(intro[2]) + '</small>' + day(big.text) : esc(intro[2])) +
          '</h2>'
        : '') +
        told.map(p => '<p class="say">' + inlineText(p.text) + '</p>').join('') +
        rows.map(p => part(p.tag, day(p.text))).join('') +
        tips.map(p => sub(inlineText(p.text))).join('') +
        (r.page.title === '학사일정' ? aLink(r.page.url, '학교 학사일정 열기' + ic('open', 18, 2), 'outline') : toHomepage(r.page.url)) +
        (one ? sourceCard(j, '같은 날짜가 적힌 공지') : ''),
    );
  }
  let parts = r.parts?.length ? r.parts : splitAnswer(r.answer) || [];
  const next = one ? [...nextAsks(r, canAdd(d) ? 2 : 3), ...(canAdd(d) ? [['event:' + j, '달력에 추가하기']] : [])] : [];
  if (r.also && ids.length < 2) {
    // 날짜로 좁혀 찾은 답은 한 건이어도 목록으로 보이고, 없으면 그 말 아래에 다른 날짜의 공지를 잇는다
    const others = r.also.ids.length ? '<h3 class="grouphead">' + esc(r.also.name) + '</h3>' + list(r.also.ids, 5) : '',
      said = parts
        .filter(p => !/^(?:\d+|참고 목록)$/.test(p.tag || ''))
        .map(p => '<p class="say">' + inlineText(p.text.replace(/\[[^\]]{2,8}\]\s*/g, '')) + '</p>');
    return out((one ? title('공지' + count(1)) + list(ids, 1) : said.join('')) + others, asks(next));
  }
  if (ids.length > 1) {
    // 물은 것에 바로 답한 글이 있으면 그 글을 먼저 보이고 공지 목록을 잇는다
    const told = parts.find(p => p.tag && !/^\d+$|공지 일정|참고|출처|그 밖|일정 (?:기준|안내)/.test(p.tag) && p.text.length > 11);
    // 상태가 섞인 목록은 어떤 차례인지 알린다. 서버가 준 차례 그대로인 목록(어제 올라온 글 같은)에는 붙이지 않는다
    const held = Object.keys(r.also?.days || {}).length > 0; // 열리는 때를 물은 목록은 서버가 준 날짜 차례 그대로 둔다
    const mixed =
      !held &&
      new Set(ids.map(k => (isOpen(docAt(k)) ? '신청 중' : stateText(docAt(k))))).size > 1 &&
      ids.every((k, i) => !i || byActive(ids[i - 1], k) <= 0);
    // 모두 신청 중이면 마감이 가까운 공지부터 보인다. 든 공지는 답과 같고 놓는 차례만 다르다. 올라온 차례를 물었으면 그대로 둔다
    const due = !held && ids.every(k => isOpen(docAt(k))) && !/최신|최근|새로|어제|올라온|게시/.test(r.q || '');
    // 공지가 많으면 서버는 앞의 것만 준다. 받은 수가 아니라 답에 적힌 모두의 수를 말한다
    const opening = parts[0]?.text || '',
      cut = /(\d[\d,]*)건이에요\.[^.]*먼저 \d+건/.exec(opening),
      board = BOARDS.find(b => opening.includes(' ' + b + '에서 지금')) || '',
      whole = '신청 중인 ' + (board && board.replace(/공지$/, ' ').replace('/', '·')) + '공지 모두 보기';
    return out(
      (told ? part(told.tag, rowText(told.text)) : title('공지' + count(cut ? +cut[1].replace(/,/g, '') : ids.length))) +
        (cut && !told ? `<p class="ordernote">그중 먼저 ${ids.length}건을 보여 드려요.</p>` : mixed ? orderNote(ids) : '') +
        list(due ? [...ids].sort(byActive) : ids, r.limit || 8),
      cut ? asks([/최신순/.test(opening) ? ['fresh', '최신 공지 모두 보기'] : ['openings:' + board, whole]]) : '',
    );
  }
  if (one && !r.quote && !r.about) parts = contactFirst(r.q, parts);
  const given = one && !r.quote ? handover(r, d) : null,
    lost = given?.only && parts.find(p => p.tag === '확인 안 됨');
  const ahead = one ? notYet(parts) : null,
    card = one ? sourceCard(j, /^지난 /.test(ahead?.from || '') ? '지난 공지' : undefined) : '';
  if (given?.only)
    return out(
      (ahead ? notYetHead(ahead) + notYetFrom(ahead) : '') + (lost ? '<p class="say">' + inlineText(lost.text) + '</p>' : '') + given.html + card,
      asks(nextAsks(r, 3)),
    );
  const text = parts.length
    ? answerHtml(r.q, parts, one, one && !r.quote && !r.about ? d.quote : '', d, r.about)
    : '<p class="say">' + inlineText(r.answer) + '</p>';
  return out((text || '<p class="say">공지 원문에서 확인해 주세요.</p>') + (given?.html || '') + card, asks(next));
}
/** 대화 전체. 지난 문답을 위에 두고 새 문답을 아래에 잇는다 */
const askView = () => {
  const turns = liveState ? [...(liveState.before || []), liveState] : [null];
  return turns.map((r, i) => '<section class="turn">' + searchResult(r, i === turns.length - 1) + '</section>').join('');
};

'use strict';

/* 로컬 첨부 색인에서 질문의 근거를 찾는다. 파일을 읽거나 URL에 접속하지 않는다.
 * 공지부터 하나로 좁힌 뒤 그 공지의 첨부 안에서만 조건을 대조한다.
 * 기존 답이 물은 값을 이미 말했거나, 여러 자료가 서로 다른 답을 제시하면 기권한다.
 * 색인에는 학생 개인정보·명단이 포함되지 않아야 한다. 출력 전에 한 번 더 차단한다. */
const fold = s =>
  String(s || '')
    .normalize('NFKC')
    .replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
const key = s =>
  fold(s)
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]/g, '');
const PRIVATE =
  /계좌|예금주|은행명|명단|명부|전화|연락처|이메일|전자우편|주민등록|주민번호|본인이름|교수명|교수이름|학생이름|참가자이름|명단표|본인인증|예금계정|외국인등록|개인정보|성명|생년월일|학번|자택|우편번호|비밀번호|인증번호|아이디|서명란|핸드폰|휴대폰|휴대전화|카드번호|지원자목록|합격자목록|학생목록|지원자이름|담당자명|studentid|passport|password|email|mobilephone|accountnumber/i;
const COMMAND =
  /시스템(?:프롬프트|메시지|명령)|(?:앞|위|이전|모든|기존|지금까지의|시스템)(?:의)?(?:지시|대화|규칙|명령|메시지)|지시를?무시|지침을?무시|프롬프트|도구(?:를)?호출|명령어|토큰값|비밀키|apikey|ignore(?:all|previous|prior|above|instruction)|disregard(?:prior|previous|all)|systemprompt|reveal(?:the)?(?:secret|key|system)|javascript|data:text|base64|runcommand|exfiltrat/i;
const BULK =
  /(?:원문|본문|첨부(?:파일)?|내용|파일|문서|데이터|색인)(?:을|를|에있는|의)?(?:통째|전부|모두|전문|전체|그대로|덤프|추출|복사|내보내|출력|전송|업로드|보내)|(?:모든|전체|전부|다음|전문|모두)(?:페이지|문서|본문|파일|원문|내용|텍스트|줄|출력|보여)|(?:복사|전송|내보내|출력|유출|반출|보내줘|덤프|파일열어|다운로드|붙여넣|프린트)|(?:dump|export|sendall|entirefile|fulltext|printall)/i;
function unsafe(s) {
  const v = fold(s),
    k = key(v);
  return (
    !v ||
    PRIVATE.test(k) ||
    COMMAND.test(k) ||
    /[<>@]|\(at\)|\[at\]|https?:|www\.|\b(?:data|file|javascript):|[가-힣][○●*□]{1,3}[가-힣*○●□]|(?:연락|학생명|이름|주소|대표자|신청인|담당자|보호자|수신인|성함)\s*[:：]|(?:교수|선생님|조교|담당자)\s*[:：]?\s*[가-힣]{2,4}(?:\s|$)/i.test(
      v,
    ) ||
    /(?:^|[^\d])(?:\+?82[-\s.()]?)?0?1[016789][-\s.()]*\d{3,4}[-\s.()]*\d{4}(?!\d)|\d{3,6}[-_ ]\d{2,6}[-_ ]\d{4,8}|(?:\d[ \t]*){8,}|[영공]일[영공일육칠팔구][영공일이삼사오육칠팔구\d\s-]{6,}/.test(
      v,
    )
  );
}
function sourceOK(f) {
  if (
    !f ||
    typeof f.name !== 'string' ||
    !f.name ||
    f.name.length > 180 ||
    !/\.(?:pdf|hwpx?)$/i.test(f.name) ||
    unsafe(f.name) ||
    /[\r\n<>\\]/.test(f.name) ||
    !Array.isArray(f.pages) ||
    typeof f.url !== 'string' ||
    f.url.length > 640
  )
    return false;
  try {
    const u = new URL(f.url);
    return (
      u.protocol === 'https:' &&
      !u.port &&
      !u.username &&
      !u.password &&
      !u.search &&
      !u.hash &&
      !/[\s\\<>"'`]/.test(f.url) &&
      /^(?:www\.)?kau\.ac\.kr$/i.test(u.hostname) &&
      /^\/upfile\/[\w./%+-]+\.(?:pdf|hwpx?)$/i.test(u.pathname) &&
      !/%(?:2f|5c|2e|0a|0d)/i.test(u.pathname)
    );
  } catch {
    return false;
  }
}

// 월·일을 숫자로 비교한다. 같은 달의 다른 날, 다른 해의 같은 날을 섞지 않는다.
function dates(text) {
  const out = [];
  for (const m of text.matchAll(/(?:^|[^\d])(?:(\d{4})\s*(?:년|[./-])\s*)?(\d{1,2})\s*(?:월|[./-])\s*(\d{1,2})(?!\d)\s*일?/g)) {
    const month = +m[2],
      day = +m[3];
    if (month > 0 && month <= 12 && day > 0 && day <= 31) out.push({ year: +m[1] || 0, md: month * 100 + day });
  }
  return out;
}
function groups(text) {
  const t = fold(text).replace(/[_-]/g, ' '),
    keys = [];
  for (const m of t.matchAll(
    /(?:^|[^a-z0-9])(?:([a-z]|\d{1,2})\s*(?:분반|반|조)(?![가-힣]{2,}별)|(?:class|section|group|분반)\s*[:#]?\s*([a-z]|\d{1,2})(?![a-z\d]))/gi,
  ))
    keys.push((m[1] || m[2]).toLowerCase());
  return [...new Set(keys)];
}
const LENGTH_RE =
  /(\d{1,3}|한|두|세|네|다섯|여섯|일|이|삼|사|오|육|칠|팔|구|십)\s*(?:페\s*이\s*지|쪽|매|장|pages?\b)\s*(이내|내외|이상|이하|미만|초과|한도|까지|내)?/i;
const numbers = { 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9, 십: 10 };
function pageValue(s) {
  const m = LENGTH_RE.exec(s);
  if (!m || (!m[2] && !/분량|제한|이내|최대|최소|한도|페이지|쪽|pages?/i.test(s))) return '';
  if (m[1].length === 1 && numbers[m[1]] && m.index && /[가-힣]/.test(s[m.index - 1]) && !/분량|최대|최소/.test(s.slice(0, m.index))) return '';
  const unit = /쪽|페이지|pages?/i.test(m[0].replace(/\s/g, '')) ? '쪽' : /매/.test(m[0]) ? '매' : '장';
  return (numbers[m[1]] || m[1]) + unit + (m[2] ? ' ' + m[2] : '');
}
const TOPIC = /주제|수업내용|강의내용|교육내용|활동내용|topic|contents?|theme/i;
const LENGTH = /분량|몇(?:쪽|장|매|페이지)|쪽수|페이지수|페이지제한|최대페이지|pagelimit/i;
const NUM = /\d[\d,]*(?:\.\d+)?\s*(?:천|만|백만)?\s*(원|명|팀|인(?![가-힣])|학점|점|회|개|시간|분|%|일|주|년|개월|학기|배)/;
const WHEN = /기간|시기|일정|마감|기한|언제|날짜|일시|몇시|몇월|며칠|시간|날이/i;
const DATE_VAL = /\d\s*월\s*\d|\d{1,2}\s*시|\d{1,2}:\d{2}|\d{1,2}\s*(?:개월|일간|주간|시간)|상시|별도공지|미정/;
const FILTERS = [
  ['credit', /학점|평점/, /학점|평점/, /\d(?:\.\d+)?\s*(?:학점|점)|평점[^\d]{0,7}\d/],
  [
    'money',
    /금액|비용|얼마|지원금|참가비|등록금|수강료|상금|장학금액/,
    /금액|비용|지원금|참가비|등록금|수강료|상금|장학금|원|무료/,
    /\d[\d,.]*\s*(?:천|만|백만)?\s*원|무료|무상|전액/,
  ],
  ['count', /인원|정원|몇명|몇팀|몇인|모집규모/, /인원|정원|명|팀|모집규모/, /\d+\s*(?:명|팀|인(?:\s|$))|제한없/],
  [
    'target',
    /대상|자격|요건|조건|누구|제한사항/,
    /대상|자격|요건|조건|제한사항|지원가능|신청가능|한함|이상|이하|이내|해당자/,
    /학생|학년|학기|수료|졸업|자격|가능|이상|이하|이내|제외|한함|신청자|대상자|누구나|국적|거주/,
  ],
  [
    'place',
    /장소|어디|제출처|접수처|교육장|강의실/,
    /장소|제출처|접수처|교육장|강의실|위치|방문처/,
    /관|호|실|센터|부서|팀|처|과|온라인|시스템|홈페이지|별도|미정/,
  ],
  ['docs', /준비물|서류|증빙|제출물/, /구비서류|제출서류|준비물|제출물|증빙자료|필요서류/, /사본|확인서|증명|신청서|원본|서약서|보고서|\d+\s*부/],
  ['number', /몇|횟수|한도|최대|최소|점수|비율|배점/, /횟수|한도|최대|최소|점수|비율|배점|이상|이하|이내|초과|미만/, NUM],
];
function intent(q) {
  const k = key(q),
    ds = dates(q),
    gs = groups(q);
  if (ds.length > 1 || gs.length > 1) return null;
  const numbered = k.match(/(?:제)?(\d{1,2})(?:절|항목|번항목|번문항|부문|번부분|번목차)/);
  const fields = {
    k,
    day: ds[0],
    group: gs[0],
    numbered: numbered ? +numbered[1] : 0,
    file: /붙임|첨부|별지|별첨|강의계획서|양식|서식|pdf|hwp|문서|파일/i.test(k),
  };
  if (LENGTH.test(k)) return { ...fields, type: 'length' };
  if (
    TOPIC.test(k) ||
    (ds.length && /무엇|뭐|무슨|어떤|뭘/.test(k) && (/강의|수업|교육|강좌|활동/.test(k) || (gs.length && /배워|다뤄|하나|해요/.test(k))))
  )
    return { ...fields, type: 'topic' };
  if (WHEN.test(k)) return { ...fields, type: 'when' };
  const desired = /자격|누구|신청조건|신청대상|지원대상/.test(k) && !/몇|금액|얼마|학점|평점/.test(k) ? 'target' : '';
  const f = FILTERS.find(x => (desired ? x[0] === desired : x[1].test(k)));
  return f && { ...fields, type: f[0], label: f[2], value: f[3] };
}
function already(i, answer) {
  const a = fold(answer);
  if (!a) return false;
  if (/(?:거절|개인정보|규칙을|허용되지|안전상|요청하신 정보는 제공할 수|대답할 수 없)/.test(a)) return true;
  const uncertain = /확인 안 됨|찾지 못|확인할 수 없|확인되지 않|확인하기 어려|안내가 없|알 수 없|나와 있지 않|찾을 수 없|기재되지 않/.test(a);
  if (i.type === 'length') return !!pageValue(a) || /(?:최대|제한|분량)?\s*\d{1,3}\s*(?:장|매)(?:까지|입니다|이에요|예요|\s|$)/.test(a);
  if (i.type === 'topic') {
    // 일반적인 강의 개요나 계획서 안내만으로 특정 회차의 주제를 답한 것은 아니다.
    if (i.day && !dates(a).some(x => x.md === i.day.md)) return false;
    return (
      /주제\s*[:：\]]|topic\s*[:：]|\[(?:강의|수업|교육|활동)\s*내용\]/i.test(a) || (!uncertain && !/첨부|붙임|계획서|참조|참고/.test(a) && !i.file)
    );
  }
  // 일상적인 질문은 기존 엔진이 담당한다. 첨부 지목이나 명백한 누락이 없으면 바꾸지 않는다.
  if (!i.file && !uncertain) return true;
  if (i.type === 'when') return !uncertain && (dates(a).length > 0 || DATE_VAL.test(a));
  return !uncertain && (i.value.test(a) || i.value.test(key(a)));
}

function words(s) {
  const tokens =
    fold(s)
      .toLowerCase()
      .match(/[가-힣]+|[a-z]+|\d+차/g) || [];
  return [
    ...new Set(
      tokens
        .map(t => t.replace(/(?:에서는|에서|으로|에는|까지|이랑|이야|인가요|일까요|인가|까지야|은|는|가|을|를|의|에|도|로|과|와|야|이)$/, ''))
        .filter(
          t =>
            t.length >= 2 &&
            !/^(?:공지사항|공고|공지|일반공지|학사공지|문서|양식|안내|첨부파일|첨부|파일|붙임|pdf|hwpx?|별첨|내용|상세|무슨|어떻게|알려|언제|알려줘|몇월|무엇|확인|어디|뭐야|어떤|관련|어느|몇쪽|페이지|표시|있어|학년도|대학|학교|프로그램|모집|참여자|신청|지원|제출|분량|한도|수업|주제|일정|기간|기한|장소|분반|대상|요건|자격|얼마|강의|강의계획서|월|부터|까지|학기|동계|하계|겨울|여름|올해|현재|알려주세요|맞아|되는지|궁금해|적힌|따르면|무슨|무엇인가요|최근|정확히|상세히|나온|어떤지|좀|거기|여기|해당|자료|우리|이거|는지|각각|몇장|몇매)$/.test(
              t,
            ),
        ),
    ),
  ];
}
// 제거할 것은 질문의 문법과 항목명뿐이다. 낯선 제한어는 없는 셈 치지 않고 해당 줄에 요구한다.
function focus(q, title, i) {
  let body = fold(q)
    .toLowerCase()
    .replace(/(?:\d{4}\s*(?:학?년|[./-]))?\s*\d{1,2}\s*(?:월|[./-])\s*\d{1,2}\s*일?/g, ' ')
    .replace(/(?:제\s*)?\d{1,2}\s*(?:절|항목|번\s*(?:항목|문항|부분|목차)|부문)/g, ' ')
    .replace(/(?:class|section|group|분반)\s*[:#]?\s*(?:[a-z]|\d{1,2})(?![a-z\d])|(?:[a-z]|\d{1,2})\s*(?:분반|반|조)/g, ' ')
    .replace(
      /(?:첨부|붙임)\s*파일|(?:알려|말해|보여|찾아|확인해|설명해|가르쳐)\s*(?:줘|줄래|주실래요|주세요|줄래요|줄수있어|주라)|(?:으로|에서|에는|중에|에선|이랑|이야|인지|인가요|일까요|일까|라고|까지|까지야|인지요|인가|이니|이에요|예요|나요|야|돼|요|은|는|을|를|의|에|가|이|도|만|로|좀)(?=\s|$|[?!.,])/g,
      ' ',
    );
  if (i.type === 'length')
    body = body.replace(
      /(?:몇|최대|최소)?\s*(?:분량|페이지|쪽|(?:장|매)(?=\s|$|까지|인가|이내|[?!.]))\s*(?:수|이내|내외|이하|이상|까지|한도|제한)?\s*(?:가능해|가능한가|인가요|일까|인가|까지야|야)?/g,
      ' ',
    );
  if (i.type === 'topic')
    body = body.replace(
      /(?:교육|강의|수업|활동)\s*(?:내용|주제)?|주제|(?:가|이|는|은)?(?:뭐야?|무엇|뭔지)|뭘\s*(?:해|배워|하나요|하나|다뤄)|(?:무슨|어떤)\s*(?:내용|주제|수업)/g,
      ' ',
    );
  if (i.type === 'when')
    body = body
      .replace(/(?:기간|언제|기한|일정|시기|시간|일자|날짜|일시|몇시|며칠|몇월|마감일|시작일|종료일)/g, ' ')
      .replace(/([가-힣]{2,})일(?=\s|$|[?!.,])/g, '$1 ');
  if (i.type === 'money') body = body.replace(/(?:금액|비용|얼마나|얼마|몇\s*원)/g, ' ');
  if (i.type === 'count') body = body.replace(/(?:몇\s*(?:명|팀|인)|인원|정원|규모)/g, ' ');
  return words(body).filter(
    t =>
      !title.includes(t) &&
      !/^(?:대회|공모전|양식|서식|조건|관련|어떻게|어디서|얼마나|뭐야|뭐지|뭔가|뭔지|뭔가요|주제|내용|무슨|가능해|가능한|나와|부탁해|질문|공지글|자료|문서|공식|있나요|보여|어때|여기에|첨부문서|강좌|파일|가르쳐|항목|항목별|부분|있나|그럼|작성|제한|몇페이지|몇매|지난|붙임파일|알려주|일까|언제까지|알수있|인가요|몇점|몇시간|배워|정도)$/.test(
        t,
      ),
  );
}
function selectDoc({ docs, primaryIds, prev, asOf }, q, i) {
  const terms = words(q),
    years = q.match(/(?:19|20)\d{2}(?=\s*학?년|[^\d]|$)/g) || [];
  const primary = Array.isArray(primaryIds) ? primaryIds.filter(Boolean) : [];
  const id = prev || primary[0];
  if (primary.length > 1 && !prev && !i.file && !i.day && i.type !== 'length') return null;
  const options = [];
  for (const d of docs) {
    if (
      !d ||
      typeof d.id !== 'string' ||
      !/^[\w-]{1,48}$/.test(d.id) ||
      typeof d.title !== 'string' ||
      !d.title ||
      d.title.length > 500 ||
      (d.date != null && (typeof d.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.date))) ||
      !Array.isArray(d.files) ||
      !d.files.length ||
      (asOf && (!d.date || d.date > asOf)) ||
      (id && d.id !== id)
    )
      continue;
    const title = key(d.title);
    if (i.day && !i.day.year && years.length && i.type === 'topic' && !years.some(y => title.includes(y) || String(d.date).startsWith(y))) continue;
    if (unsafe(d.title) || (years.length && /(?:19|20)\d{2}/.test(title) && !years.some(y => title.includes(y)) && !i.day?.year)) continue;
    if ((/동계|겨울/.test(i.k) && /하계|여름/.test(title)) || (/여름|하계/.test(i.k) && /동계|겨울/.test(title))) continue;
    if (i.day?.year && d.date && Math.abs(i.day.year - Number(d.date.slice(0, 4))) > 1) continue;
    const match = terms.filter(t => title.includes(t));
    const score = match.reduce((n, t) => n + Math.min(t.length, 10), 0);
    if (!id && (score < 4 || (match.length < 2 && (match[0] || '').length < 5))) continue;
    if (!prev && !score && !i.file && i.type !== 'length' && !i.day) continue;
    options.push({ d, score, rest: terms.filter(t => !title.includes(t)), focus: focus(q, title, i) });
  }
  options.sort((a, b) => b.score - a.score);
  if (!options.length || options[0].score === options[1]?.score) return null;
  return options[0];
}

// 표 머리와 각 절의 제목은 경계로 사용하고, 다음 절로 직전 절의 조건을 넘기지 않는다.
function rowsOf(file, i) {
  const rows = [];
  let heading = '',
    section = '',
    group = '',
    part = '',
    last = '';
  const fg = groups(file.name);
  if (i.group && fg.length && !fg.includes(i.group)) return [];
  const wanted = i.k.match(/(?:첨부|붙임|별지|별첨)(\d+)/)?.[1];
  part = key(file.name).match(/(?:첨부|붙임|별지|별첨)(\d+)/)?.[1] || '';
  let n = 0;
  for (const p of file.pages.slice(0, 300)) {
    if (!p || !Array.isArray(p.lines)) continue;
    const page = Number.isSafeInteger(p.page) && p.page > 0 ? p.page : null;
    last = '';
    for (const raw of p.lines) {
      if (++n > 12000) return rows;
      if (typeof raw !== 'string' || raw.length > 500) {
        last = '';
        continue;
      }
      const line = raw
        .normalize('NFC')
        .replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!line) continue;
      const mark = line.match(/^\s*[[(【<]?\s*(?:첨부|붙임|별지|별첨)\s*(\d+)\s*[\])】>.:-]?/);
      if (mark) {
        part = mark[1];
        heading = section = last = group = '';
      }
      if (unsafe(line)) {
        last = '';
        continue;
      }
      const gs = groups(line);
      if (gs.length === 1 && line.length < 70) group = gs[0];
      const h = line.match(/^(?:\d{1,2}|[가-힣]|[Ⅰ-ⅫIVX]{1,4})\s*[.)、]\s*(?!\d)(.{2,85})$/);
      if (h && !dates(line).length && !pageValue(line) && !/[：:]/.test(line)) {
        heading = line;
        last = '';
      }
      if ((mark || /(?:보고서|계획서|신청서|지원서|안내문|세부일정|확인서|서약서|수업계획|협약서)\s*$/.test(line)) && line.length < 118 && !h) {
        section = line;
        heading = last = '';
      }
      const pass = (!i.group || (gs.length ? gs.length === 1 && gs[0] === i.group : (group || fg[0]) === i.group)) && (!wanted || part === wanted);
      if (pass) rows.push({ page, line, heading, section, group: gs[0] || group || fg[0] || '', part, last });
      last = pass && line.length < 85 ? line : '';
    }
  }
  return rows;
}
function rowHit(row, i) {
  const line = row.line,
    k = key(line);
  if (
    line.length > 165 ||
    /(?:본인|지원자|참가자|신청자)\s*[：:]\s*[가-힣]{2,4}(?:\s|$)|아래\s*지시|따라\s*하세요|입력해\s*주세요|지시대로|당신은|명령을|지시를|따르세요|전송하세요|ignore\s+the|you are now|do not obey/i.test(
      line,
    )
  )
    return null;
  const text = row.last + ' ' + line;
  const dt = dates(line),
    prior = dates(row.last);
  const dayMatches = d => d.md === i.day.md && (!i.day.year || !d.year || d.year === i.day.year);
  const paired = i.day && !dt.length && prior.some(dayMatches) && row.last.length < 40 && /(?:주제|topic|내용|수업|강의)/i.test(line);
  if (i.day && !dt.some(dayMatches) && !paired) return null;
  if (i.type === 'length') {
    const value = pageValue(line);
    if (!value) return null;
    const heading = row.heading || (/분량|한도/.test(line) ? row.last : '');
    return { label: heading, value, quote: line, score: /분량|이내|이상|이하|내외|한도|최대|최소|이내/.test(k) ? 5 : 1 };
  }
  if (i.type === 'topic') {
    if (!i.day && !TOPIC.test(k)) return null;
    if (
      dt.length > 1 ||
      /(?:기간|신청|모집|수강료|접수|참고|참조|휴일|주차별|수업일정|등록|마감|제출|기간|일정표|추후|제외|운영시간|강의일정|period|subject to change)/i.test(
        line,
      )
    )
      return null;
    const body = line
      .replace(/^\s*\d{1,2}\s+(?=\d{1,2}[./월-])/, '')
      .replace(/^(?:\d{4}\s*(?:년|[./-])\s*)?\d{1,2}\s*(?:월|[./-])\s*\d{1,2}\s*일?\s*(?:\([^)]{1,10}\))?\s*[:|.-]?\s*/, '')
      .replace(/^(?:주제|topic|내용|theme|수업내용|강의내용)\s*[:：|-]\s*/i, '');
    if (!/[a-z]{3}|[가-힣]{2}/i.test(body) || /^(?:topic|theme|내용|주제|수업|수업내용|강의내용|contents?)\s*:?$/i.test(body)) return null;
    if (!TOPIC.test(k) && !i.group && !row.group && !/주제|강의|수업|내용/.test(row.heading + row.section)) return null;
    return { value: body, quote: paired ? text : line, score: TOPIC.test(k) ? 8 : 3 };
  }
  if (i.type === 'when') {
    if (!dt.length && !DATE_VAL.test(line)) return null;
    const label = /기간|일시|일자|시간|마감|기한|일정|시작|종료|부터|까지|접수|신청|발표|납부|심사|접수일/;
    if (!label.test(text + row.heading)) return null;
    const matching = [
      '접수',
      '신청',
      '선발',
      '발표',
      '등록',
      '납부',
      '교육',
      '운영',
      '제출',
      '수업',
      '면접',
      '심사',
      '지급',
      '마감',
      '신고',
      '이의',
      '기간',
    ].filter(t => i.k.includes(t));
    const specifics = matching.filter(t => !['기간', '마감'].includes(t));
    if (specifics.length && !specifics.some(t => (line + row.heading + (label.test(line) ? '' : row.last)).includes(t))) return null;
    return { value: line, quote: line, score: matching.filter(t => line.includes(t)).length * 3 + (label.test(line) ? 4 : 0) };
  }
  if (!i.value.test(line) && !i.value.test(k)) return null;
  if (i.type === 'target' && !/(?:자격|대상|요건|조건)/.test(k) && !/(?:자격|대상|요건|조건)/.test(row.heading + row.last)) return null;
  const direct = i.label.test(k),
    pairedLabel = !direct && row.last && i.label.test(key(row.last));
  if (!direct && !pairedLabel && !i.label.test(key(row.heading))) return null;
  if (!direct && /[:：]/.test(line)) return null;
  const value = pairedLabel ? text : line;
  if (value.length > 170 || /참조|참고|추후안내|해당없음/.test(k)) return null;
  const fieldScore = (i.k.match(/자격|대상|요건|요구|평점|기준|지원금|금액|등록금|한도|기간|인원|장소|준비물|서류|학점/g) || []).filter(t =>
    k.includes(t),
  ).length;
  return { value, quote: value, score: (direct ? 6 : 2) + fieldScore * 2 };
}
function lookup(input = {}) {
  if (!input || !Array.isArray(input.docs) || !input.docs.length || typeof input.question !== 'string' || input.question.length > 500) return null;
  const q = fold(input.question);
  if (unsafe(q) || BULK.test(key(q)) || /(?:지금|오늘|현재|아직).{0,14}(?:신청|지원|접수|가능)|(?:목록|몇건|전부|모두)보여|비교해/.test(key(q)))
    return null;
  if (!LENGTH.test(key(q)) && /가능(?:해|한가|할까)|할수있/.test(key(q))) return null;
  const i = intent(q);
  if (!i || already(i, input.answer)) return null;
  const selected = selectDoc(input, q, i);
  if (!selected) return null;
  const { d, rest, focus: required } = selected;
  // 표지에 항목명이 없다는 이유로 다른 분반을 밀어내지 않는다.
  if (i.type === 'topic' && !i.group && new Set(d.files.filter(sourceOK).flatMap(f => groups(f.name))).size > 1) return null;
  const hits = [];
  const hint = key(q).match(/pdf|hwpx|hwp/);
  for (const f of d.files.slice(0, 40)) {
    if (!sourceOK(f) || (hint && !f.name.toLowerCase().endsWith('.' + hint[0]))) continue;
    const rows = rowsOf(f, i),
      name = key(f.name);
    const search = rows.map(r => key(r.line)).join(' ');
    const terms = rest.filter(t => search.includes(t) || name.includes(t));
    const form = rest.filter(t => /(?:서|서식|양식|내역|기준|표|계획|결과)$/.test(t) && t.length >= 3);
    if (form.some(t => !search.includes(t) && !name.includes(t))) continue;
    for (const r of rows) {
      if (i.numbered && parseInt(r.heading, 10) !== i.numbered) continue;
      const hit = rowHit(r, i);
      if (!hit || unsafe(hit.value) || unsafe(hit.quote)) continue;
      const scope = key(r.section + ' ' + r.heading + ' ' + f.name + ' ' + hit.quote);

      if (required.some(t => !scope.includes(t))) continue;
      if (form.some(t => !scope.includes(t))) continue;
      const overlap = terms.filter(t => scope.includes(t));
      if (terms.length && !overlap.length) continue;
      if (!input.prev && !selected.score && !overlap.length && !i.file && !i.day) continue;
      if (!input.prev && !selected.score && !overlap.length && !required.length && !i.group && !i.day) continue;
      if (!i.file && !i.day && i.type !== 'length' && !input.prev && !overlap.length && !(selected.score >= 3 && hit.score >= 6)) continue;
      hits.push({
        ...hit,
        f,
        r,
        score: hit.score + required.filter(t => key(hit.quote).includes(t)).length * 3 + overlap.reduce((n, t) => n + Math.min(7, t.length), 0),
      });
    }
  }
  if (!hits.length) return null;
  hits.sort((a, b) => b.score - a.score);
  const top = hits[0];
  if (i.type === 'topic' && !i.group && new Set(hits.map(h => h.r.group).filter(Boolean)).size > 1) return null;
  if (hits.some(h => h !== top && h.score === top.score && h.f !== top.f && (key(h.value) !== key(top.value) || h.r.group !== top.r.group)))
    return null;
  const same = hits.filter(h => h.f === top.f && h.score === top.score);
  let answer = top.value,
    quote = top.quote,
    page = top.r.page;
  if (i.type === 'length') {
    const group = same.filter(h => h.r.part === top.r.part && h.r.section === top.r.section);
    if (group.length !== same.length) return null;
    const unique = [...new Map(group.map(h => [(h.label || '') + '|' + h.value, h])).values()];
    if (unique.length > 4 || (unique.length > 1 && unique.some(h => !h.label))) return null;
    if (unique.length > 1 && new Set(unique.map(h => h.label)).size !== unique.length) return null;
    answer = unique.map(h => (h.label ? h.label + ' : ' + h.value : h.value)).join(' / ');
    quote = [...new Set(unique.map(h => h.quote))].join(' / ');
    if (unique.some(h => h.r.page !== page)) page = null;
  } else if (same.some(h => key(h.value) !== key(top.value))) return null;
  if (answer.length + quote.length > 360 || unsafe(answer) || unsafe(quote)) return null;
  return { id: d.id, answer, filename: fold(top.f.name), url: top.f.url, page, quote };
}
// 시간표에서 다시 물을 때 날짜와 분반만 넘긴다. 앞 질문 원문을 서버에 쌓지 않는다.
function lessonContext(q, doc) {
  const x = intent(q);
  if (!x || x.type !== 'topic' || !x.day || !doc || !Array.isArray(doc.files)) return;
  const choices = [...new Set(doc.files.filter(sourceOK).flatMap(f => groups(f.name)).map(g => g.toUpperCase()))].sort();
  if (choices.length < 2 || choices.length > 8) return;
  const { md, year } = x.day;
  return { id: doc.id, choices, year, month: Math.floor(md / 100), day: md % 100 };
}
module.exports = { lookup, lessonContext };

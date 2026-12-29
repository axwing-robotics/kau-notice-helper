/* 학사일정으로 답하기
 *
 * 개강, 종강, 수강신청, 등록, 졸업식 같은 날짜는 공지보다 학교 홈페이지 학사일정에 먼저 올라온다.
 * 그 표를 읽어 둔 것(menus.json의 '학사일정' 항목에 딸린 cal)으로 '언제'를 답한다.
 *
 * - 질문이 학사일정에 있는 일 하나와 때를 묻는 말로만 되어 있을 때만 나선다. 다른 말(분할납부, 방법, 학점, 신입생 …)이 섞이면 공지 답을 그대로 둔다.
 * - 같은 일을 다룬 공지가 지금이나 앞날의 날짜를 이미 알려 주면 공지 답이 먼저다(시각과 방법까지 적혀 있다). 공지가 지난 학기 것이거나 없을 때 학사일정이 답한다.
 * - 표에 없는 날짜(다음 학기 개강일, 방학 시작일)는 짐작하지 않고 없다고 말한다.
 * - 특정 연도나 날짜로 갈라지는 규칙은 없다. 날짜는 모두 표에서 온다. */
(function (root) {
  'use strict';
  const DAY = 864e5;
  const num = iso => Date.parse(iso + 'T00:00:00Z') / DAY;

  /* 물을 수 있는 일. re: 질문에서 찾는 말, row: 표의 이름, title: 같은 일을 다룬 공지의 제목 */
  const KINDS = [
    { key: 'all', re: /학사\s*일정\s*표?|학사\s*력|학교\s*(?:전체\s*|주요\s*)?일정|학기\s*(?:전체\s*|주요\s*)?일정/ },
    { key: 'season', re: /계절\s*(?:학기|수업)/, row: /계절학기/, title: /계절\s*학기/, what: '계절학기' },
    { key: 'basket', re: /(?:수강\s*(?:신청\s*)?)?장바구니(?:\s*(?:수강\s*신청|신청))?/, row: /장바구니/, title: /수강\s*신청/, prep: true, what: '장바구니 수강신청', tip: '시각과 방법' },
    { key: 'change', re: /수강\s*(?:신청\s*)?(?:정정|변경)(?:\s*신청)?/, row: /수강신청\s*변경/, title: /수강\s*(?:신청|변경|정정)/, what: '수강신청 변경', tip: '시각과 방법' },
    { key: 'sugang', re: /(?:본\s*)?수강\s*신청/, row: /수강신청(?!\s*변경)/, title: /수강\s*신청/, prep: true, what: '수강신청', tip: '시각과 방법' },
    { key: 'tuition', re: /등록금(?:\s*납부)?|등록(?=\s*(?:기간|일정|날짜|기한|마감|언제|은|는|이))/, row: /^등록/, title: /등록금|등록\s*(?:기간|안내)|최종\s*등록/, prep: true, what: '등록', tip: '고지서와 납부 방법' },
    { key: 'leave', re: /휴학(?:\s*집중)?(?:\s*신청)?/, row: /휴학/, title: /휴학/, prep: true, what: '휴학 집중신청', tip: '방법과 서류' },
    { key: 'back', re: /복학(?:\s*집중)?(?:\s*신청)?/, row: /복학/, title: /복학/, prep: true, what: '복학 집중신청', tip: '방법과 서류' },
    { key: 'final', re: /기말\s*(?:고사|시험|평가)?(?:\s*기간)?/, row: /기말/, title: /기말/, what: '기말시험', tip: '시간표' },
    { key: 'makeup', re: /보강/, row: /보강/, title: /보강/, what: '보강', tip: '지정 보강일' },
    { key: 'grad', re: /졸업식|학위\s*수여식/, row: /학위수여식/, title: /학위\s*수여식|졸업식/, what: '졸업식(학위수여식)', tip: '시간과 장소' },
    { key: 'enter', re: /입학식/, row: /입학식/, title: /입학식/, prep: true, what: '입학식', tip: '시간과 장소' },
    { key: 'days', re: /수업\s*일수(?:\s*(?:4\s*주\s*선?|2\s*\/\s*3\s*선?|3\s*분의\s*2\s*선?))?/, row: /수업일수/, title: /수업\s*일수/, what: '수업일수 기준일' },
    { key: 'open', re: /개강/, row: /개강/, title: /개강/, what: '개강' },
    { key: 'close', re: /종강/, row: /종강/, title: /종강/, what: '종강' },
    { key: 'vac', re: /방학/, title: /방학/, what: '방학' },
  ];
  /* 표에 있는 쉬는 날. 학생이 쓰는 이름으로도 찾는다 */
  const HOLIDAYS = [
    [/크리스마스|성탄절/, /성탄절/, '성탄절'], [/설날?(?:\s*연휴)?|구정/, /^설날/, '설날 연휴'], [/추석(?:\s*연휴)?/, /^추석/, '추석'], [/신정|새해\s*첫날/, /신정/, '신정'],
    [/개교\s*기념일/, /개교기념일/, '개교기념일'], [/삼일절|3\s*[.·]\s*1절/, /^삼일절/, '삼일절'], [/어린이날/, /^어린이날/, '어린이날'], [/석가\s*탄신일|부처님\s*오신\s*날/, /석가탄신일|부처님/, '석가탄신일'],
    [/현충일/, /현충일/, '현충일'], [/광복절/, /^광복절/, '광복절'], [/개천절/, /^개천절/, '개천절'], [/한글날/, /^한글날/, '한글날'], [/선거일/, /선거일/, '선거일'],
    [/공휴일|휴일|쉬는\s*날|빨간\s*날/, /신정|설날|추석|성탄절|삼일절|어린이날|석가탄신일|현충일|광복절|개천절|한글날|선거일|기념일|대체/, '쉬는 날'],
  ];
  /* 때를 묻는 말과 토씨. 물은 일을 뺀 나머지가 이 말들로만 되어 있어야 한다 */
  const CHUNK = [
    '언제(?:부터|까지|쯤|인지|인가요?|야|예요|에요|이야|이에요|이예요|죠|지|니|임|일까요?)?', '며칠(?:부터|까지|이야|인가요?|날)?', '몇월(?:며칠|몇일)?', '몇일(?:부터|까지|이야)?',
    '날짜', '일정', '기간', '기한', '일자', '시기', '날', '일',
    '시작(?:일|날|해요?|하나요?|하는|하지|하니|합니까|되나요?|돼요?|이야|인가요?)?', '끝(?:나요?|나는|나지|나니|남|날|일)?', '마감(?:일|이야)?', '종료(?:일)?', '열려요?', '열리나요?',
    '신청(?:해요?|하나요?|하는|하지|하면|할|기간|일자|일정|일)?', '납부(?:해요?|하나요?|하는|해야|기간|기한|일자|일)?', '내(?:야|요|나요|면|는|지|도|기|라고)?', '낼',
    '(?:해야|내야)(?:돼요?|되나요?|되|해요?|하나요?|함|합니까)', '돼요?', '되나요?', '되지', '되니', '하나요?', '해요?', '하는', '하지', '하니', '할', '함', '합니까', '됩니까',
    '인가요?', '인지', '이에요', '이예요', '예요', '에요', '이야', '야', '요', '임', '죠', '지', '니', '나요?', '까요?', '거야', '건가요?', '거예요', '건지',
    '알려(?:줘요?|주세요|주라|줄래요?)?', '궁금(?:해요?|합니다)?', '가르쳐(?:줘요?|주세요)', '보여(?:줘요?|주세요)', '확인', '좀', '뭐(?:야|예요|에요|있어요?|있나요?)?', '어떻게(?:돼요?|되나요?|됩니까)', '있어요?', '있나요?', '정확히', '대략', '혹시', '그럼', '근데',
    '우리', '학교', '한국항공대(?:학교)?', '항공대(?:학교)?', '학부생?', '재학생', '전체', '주요', '집중', '연휴',
    '은', '는', '이', '가', '을', '를', '의', '에', '도', '로', '부터', '까지', '때', '중', '엔', '에는',
  ].join('|');
  const R_REST = new RegExp('^(?:' + CHUNK + ')*$');
  const R_WHEN = /언제|며칠|몇월|몇일|날짜|일정|기간|기한|일자|시기|시작|끝|마감|종료|까지|부터|열려|열리/;

  const TERM = { spring: '1', fall: '2' };
  const termName = t => t.y + '학년도 ' + (t.s === 'W' ? '겨울 계절학기' : t.s === 'S' ? '여름 계절학기' : t.s + '학기');
  const sameTerm = (a, b) => !!a && !!b && a.y === b.y && a.s === b.s;

  /* 표의 한 줄이 어느 학기의 일인가. 1~2월의 수강신청·등록·입학식은 그해 1학기를, 7~8월 것은 2학기를 준비하는 일이다 */
  function termOf(row) {
    const y = +row[0].slice(0, 4), m = +row[0].slice(5, 7), n = row[2];
    if (/계절학기/.test(n)) return m >= 11 ? { y, s: 'W' } : m <= 2 ? { y: y - 1, s: 'W' } : { y, s: 'S' };
    if (/수강신청(?!\s*변경)|^등록|휴학|복학|입학식/.test(n) && (m <= 2 || m === 7 || m === 8)) return { y, s: m <= 2 ? TERM.spring : TERM.fall };
    if (m <= 2) return { y: y - 1, s: TERM.fall };
    return { y, s: m <= 7 ? TERM.spring : TERM.fall };
  }
  /* 오늘이 속한 학기: 3~8월은 1학기, 9~2월은 2학기 */
  function nowTerm(today) {
    const y = +today.slice(0, 4), m = +today.slice(5, 7);
    return m <= 2 ? { y: y - 1, s: '2' } : m <= 8 ? { y, s: '1' } : { y, s: '2' };
  }
  const nextTerm = t => (t.s === '1' ? { y: t.y, s: '2' } : { y: t.y + 1, s: '1' });
  const prevTerm = t => (t.s === '2' ? { y: t.y, s: '1' } : { y: t.y - 1, s: '2' });

  /** 질문을 읽는다. 학사일정으로 답할 질문이 아니면 null */
  function readQuestion(q0, today) {
    let s = ' ' + String(q0 || '').replace(/[?？!！.,~·:;"'‘’“”()（）\[\]]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
    if (s.length < 4 || s.length > 60) return null;
    const ty = +today.slice(0, 4), tm = +today.slice(5, 7), now = nowTerm(today);
    const out = { y: 0, s: '', term: null, month: 0, my: 0, season: '', half: '', kind: null, holiday: null, edge: '' };
    let m;
    const take = (re, f) => { m = s.match(re); if (!m) return false; f(m); s = s.replace(re, ' '); return true; };
    // 물은 때: 학년도와 학기, 이번·다음 학기, 달, 계절
    take(/(?:(20\d{2})|(?:^|\s)(\d{2}))\s*(?:학년도|년도|년)?\s*[-]?\s*제?\s*([12])\s*학기/, x => { out.y = x[1] ? +x[1] : 2000 + +x[2]; out.s = x[3]; });
    take(/(이번|다음|지난|저번|다가오는|새)\s*학기/, x => { out.term = /이번/.test(x[1]) ? now : /다음|다가오는|새/.test(x[1]) ? nextTerm(now) : prevTerm(now); out.said = 'term'; });
    take(/(20\d{2})\s*(?:학년도|년도|년)?/, x => { out.y = +x[1]; });
    take(/(?:^|\s)(올해|금년|이번\s*년도|내년|작년|지난\s*해|재작년)(?:도|에|의)?/, x => { const w = x[1].replace(/\s/g, ''); out.y = w === '내년' ? ty + 1 : w === '작년' || w === '지난해' ? ty - 1 : w === '재작년' ? ty - 2 : ty; });
    take(/제?\s*([12])\s*학기/, x => { out.s = x[1]; });
    take(/(이번|다음|지난)\s*달/, x => { const k = tm + (x[1] === '다음' ? 1 : x[1] === '지난' ? -1 : 0); out.month = k > 12 ? 1 : k < 1 ? 12 : k; out.my = k > 12 ? ty + 1 : k < 1 ? ty - 1 : ty; });
    take(/(?:^|\s)(\d{1,2})\s*월/, x => { if (+x[1] >= 1 && +x[1] <= 12) out.month = +x[1]; });
    take(/(전기|후기)/, x => { out.half = x[1]; });
    take(/(동계|겨울|하계|여름)/, x => { out.season = /동계|겨울/.test(x[1]) ? 'W' : 'S'; });
    take(/(이번|다음|다가오는)(?=\s)/, () => {});
    // 누구의 일인지 밝힌 말. 복학생, 4학년, 21학번도 같은 날짜를 따른다(신입생과 편입생은 따로 하므로 여기서 떼지 않는다)
    take(/(?:^|\s)(?:(?:저는?|나는?|제가|내가)\s+)?(?:복학\s*(?:예정)?자|복학(?:예정)?생|휴학생|재학생|[1-4]\s*학년(?:생)?|\d{2}\s*학번)(?:인데요?|이라|이고|들?(?:은|는|이|가|도|의)?)?(?=\s)/, () => {});
    // 대학원생이 물은 것: 학사일정에는 대학원 일정이 따로 없으니 적힌 날짜를 보여 주되 그 사실을 알린다
    take(/(?:^|\s)(?:(?:저는?|나는?|제가|내가)\s+)?(?:(?:일반|항공\s*경영)?\s*대학원생?|석사(?:\s*과정)?생?|박사(?:\s*과정)?생?|석\s*박사(?:\s*과정)?생?)(?:인데요?|이라|이고|들?(?:은|는|이|가|도|의)?)?(?=\s)/, () => { out.grad = true; });
    // 물은 일
    for (const k of KINDS) if (k.re.test(s)) { out.kind = k; s = s.replace(k.re, ' '); break; }
    // '학사일정 어디서 봐', '학사일정표 링크': 보는 곳을 물어도 앞으로 있을 일정과 그 화면 주소로 답한다
    if (out.kind && out.kind.key === 'all') s = s.replace(/어디(?:에서|에|서|로|야|예요|있)?|링크|주소|홈페이지|파일|[Pp][Dd][Ff]|(?:보|찾)(?:는|려면|려고|고|나요|아요?|면|여)?(?=\s|곳|싶)|봐(?:요|야)?|볼|찾을|곳|수(?=\s)|싶(?:어요?|은데요?|습니다)?/g, ' ');
    if (out.kind && out.kind.key === 'season') take(/(개강|종강)\s*일?/, x => { out.edge = x[1] === '개강' ? 'open' : 'close'; });
    if (!out.kind) for (const h of HOLIDAYS) if (h[0].test(s)) { out.kind = { key: 'holiday', row: h[1], what: h[2] }; s = s.replace(h[0], ' ').replace(/(?:학교\s*)?쉬(?:어요?|나요?|는지|는|니|지)/, ' 언제 '); break; }
    // '새 학기 언제 시작해', '2학기 언제 끝나', '수업 언제부터야': 개강과 종강을 달리 말한 것
    if (!out.kind && (out.term || out.s || /학기|수업/.test(s))) {
      const s2 = s.replace(/학기|수업/g, ' ');
      if (/시작|언제\s*부터/.test(s2)) out.kind = KINDS.find(k => k.key === 'open'); else if (/끝|종료|언제\s*까지/.test(s2)) out.kind = KINDS.find(k => k.key === 'close');
      if (out.kind) s = s2;
    }
    if (!out.kind) return null;
    const rest = s.replace(/\s+/g, '');
    if (rest.length > 34 || !R_REST.test(rest)) return null;
    const k = out.kind.key;
    if (k !== 'all' && out.kind.what !== '쉬는 날' && !R_WHEN.test(rest) && !/(?:개강|종강|보강)\s*일/.test(q0) && !(k === 'season' && out.edge)) return null;
    if (k === 'season') { if (/신청|납부|내/.test(rest)) return null; if (!out.edge) out.edge = /끝|종료|까지/.test(rest) ? 'close' : /시작|부터/.test(rest) ? 'open' : ''; }
    if (/^(?:open|close|vac|holiday|grad|enter|makeup|days|final)$/.test(k) && /신청|납부|내야/.test(rest)) return null;
    if (k === 'vac') out.edge = /끝|종료|까지/.test(rest) ? 'close' : 'open';
    if (out.season && !/^(?:season|vac)$/.test(k)) return null;
    // '1학기'만 말했으면 앞날의 1학기를 먼저 본다. 학년도와 학기를 다 말했으면 그 학기만 본다
    if (out.y && out.s) out.term = { y: out.y, s: out.s };
    return out;
  }

  const rel = (r, t) => (num(r[1]) < t ? 'past' : num(r[0]) > t ? 'future' : 'now');
  function rowPart(A, r, today, tag) {
    const t = num(today), w = rel(r, t), one = r[0] === r[1];
    const when = (A.fmtDay || A.fmt)(r[0], today) + (one ? '' : ' ~ ' + A.fmt(r[1], r[0]));
    const st = w === 'past' ? '지남' : w === 'now' ? (one ? '오늘' : '진행 중') : num(r[0]) - t === 1 ? '내일' + (one ? '' : '부터') : num(r[0]) - t + '일 뒤' + (one ? '' : ' 시작');
    return { tag: tag || r[2].replace(/\s*\(\s*제\s*\d+\s*회\s*\)/, ''), text: when + ' (' + st + ')' + (r[3] ? '. 학사일정에는 요일이 다르게 적혀 있으니 한 번 더 확인해 주세요' : '') };
  }

  /** 표에서 답이 될 줄을 고른다. { lead, parts, future, exact } 또는 null */
  function pick(A, Q, rows, today) {
    const t = num(today), k = Q.kind, key = k.key, now = nowTerm(today);
    const first = rows[0][0], last = rows[rows.length - 1][1];
    const day = A.fmt(today, today) + ' 기준, ';
    const upTo = '지금 학사일정에는 ' + +last.slice(0, 4) + '년 ' + +last.slice(5, 7) + '월까지 나와 있어요.';
    const live = L => L.filter(r => rel(r, t) !== 'past');
    const termRows = (re, T) => rows.filter(r => re.test(r[2]) && !/계절학기/.test(r[2]) && sameTerm(termOf(r), T));
    // 물은 해가 표에 없으면 답하지 않는다(옛 학사일정을 물은 것이면 그때 공지가 답이다)
    const askedY = (Q.term && Q.term.y) || Q.y;
    if (askedY && (askedY < +first.slice(0, 4) || askedY > +last.slice(0, 4) + 1)) return null;

    if (key === 'all') {
      let L, head;
      if (Q.month) {
        const y = Q.my || Q.y || (Q.month < +today.slice(5, 7) ? +today.slice(0, 4) + 1 : +today.slice(0, 4)), ym = y + '-' + String(Q.month).padStart(2, '0');
        L = rows.filter(r => r[0].slice(0, 7) <= ym && r[1].slice(0, 7) >= ym);
        head = y + '년 ' + Q.month + '월';
        if (!L.length) return { lead: day + '학교 홈페이지 학사일정에 ' + head + ' 일정은 ' + (ym > last.slice(0, 7) ? '아직 올라오지 않았어요. ' + upTo : '없어요.'), parts: [], future: false, exact: false };
      } else if (Q.term || Q.s) {
        const T = Q.term || [now, nextTerm(now)].find(x => x.s === Q.s);
        L = rows.filter(r => sameTerm(termOf(r), T)); head = termName(T);
        if (!L.length) return { lead: day + '학교 홈페이지 학사일정에 ' + head + ' 일정은 아직 올라오지 않았어요. ' + upTo, parts: [], future: false, exact: false };
        if (live(L).length) L = live(L);
      } else { L = live(rows); head = '앞으로 있을'; if (!L.length) return null; }
      return { lead: day + '학교 홈페이지 학사일정에 올라온 ' + head + ' 일정이에요.', parts: L.slice(0, 14).map(r => rowPart(A, r, today)), future: true, exact: true };
    }

    // 계절학기: 개강과 종강을 함께 보여 준다. 물은 쪽을 앞에 둔다
    const seasonPair = S => {
      const L = rows.filter(r => /계절학기/.test(r[2]) && (!S || termOf(r).s === S) && (!Q.y || termOf(r).y === Q.y || +r[0].slice(0, 4) === Q.y));
      const near = live(L)[0] || L[L.length - 1];
      return near ? L.filter(r => sameTerm(termOf(r), termOf(near))) : [];
    };
    if (key === 'season') {
      const L = seasonPair(Q.season);
      if (!L.length) return null;
      if (Q.edge) L.sort((a, b) => (/개강/.test(b[2]) === (Q.edge === 'open') ? 1 : 0) - (/개강/.test(a[2]) === (Q.edge === 'open') ? 1 : 0));
      return { lead: day + '학교 홈페이지 학사일정에 올라온 ' + termName(termOf(L[0])) + ' 날짜예요.', parts: L.map(r => rowPart(A, r, today)), future: live(L).length > 0, exact: true, hits: L };
    }

    // 개강
    if (key === 'open') {
      const reg = rows.filter(r => /^개강/.test(r[2]));
      const inTerm = Q.term ? reg.filter(r => sameTerm(termOf(r), Q.term)) : reg.filter(r => (!Q.s || termOf(r).s === Q.s) && (!Q.y || termOf(r).y === Q.y));
      const tagOf = r => termName(termOf(r)) + ' 개강';
      const up = live(inTerm);
      if (up.length) return { lead: day + '학교 홈페이지 학사일정에 올라온 개강 날짜예요.', parts: [rowPart(A, up[0], today, tagOf(up[0]))], future: true, exact: true, hits: [up[0]] };
      if (Q.term && inTerm.length) return { lead: day + '학교 홈페이지 학사일정에 올라온 개강 날짜예요.', parts: [rowPart(A, inTerm[0], today, tagOf(inTerm[0]))], future: false, exact: true, hits: inTerm };
      const T = Q.term || (Q.s ? [nextTerm(now), nextTerm(nextTerm(now))].find(x => x.s === Q.s) : nextTerm(now));
      const parts = [];
      const past = reg.filter(r => termOf(r).s === T.s && rel(r, t) === 'past').pop() || reg.filter(r => rel(r, t) === 'past').pop();
      if (!Q.term && !Q.s) for (const r of live(rows).filter(r => /계절학기\s*개강/.test(r[2])).slice(0, 1)) parts.push(rowPart(A, r, today));
      if (past) parts.push(rowPart(A, past, today, '지난 ' + tagOf(past)));
      return { lead: day + termName(T) + ' 개강일은 학교 홈페이지 학사일정에 아직 올라오지 않았어요. ' + upTo, parts, future: true, exact: false };
    }

    // 종강, 방학: 표에 정규학기 종강일과 방학 시작일은 없다. 그 학기의 마지막 일정(기말시험, 보강)을 보여 주고 없다고 말한다
    if (key === 'close' || key === 'vac') {
      let T = Q.term || null;
      if (!T && key === 'vac' && Q.season) T = Q.season === 'W' ? (now.s === '2' ? now : { y: now.y, s: '2' }) : (now.s === '1' ? now : { y: now.y + 1, s: '1' });
      if (!T && Q.s) T = now.s === Q.s ? now : nextTerm(now);
      if (!T) T = now;
      if (Q.y && !Q.term) T = { y: Q.y, s: T.s };
      const own = rows.filter(r => /^종강|방학/.test(r[2]) && sameTerm(termOf(r), T));
      if (own.length) return { lead: day + '학교 홈페이지 학사일정에 올라온 날짜예요.', parts: own.map(r => rowPart(A, r, today)), future: live(own).length > 0, exact: true, hits: own };
      const tail = termRows(/기말|보강/, T);
      const S = T.s === '2' ? 'W' : 'S';
      const pair = rows.filter(r => /계절학기/.test(r[2]) && termOf(r).s === S && termOf(r).y === T.y);
      if (!tail.length && !pair.length) return { lead: day + '학교 홈페이지 학사일정에 ' + termName(T) + ' ' + k.what + ' 날짜는 아직 올라오지 않았어요. ' + upTo, parts: [], future: false, exact: false };
      const open = key === 'vac' && Q.edge === 'close';
      const none = open ? '학교 홈페이지 학사일정에 다음 학기 개강일은 아직 올라오지 않았어요.' : '학교 홈페이지 학사일정에 ' + (key === 'vac' ? '방학 시작일' : termName(T) + ' 종강일') + '은 따로 적혀 있지 않아요.';
      const nextOpen = open ? live(rows.filter(r => /^개강/.test(r[2])))[0] : null;
      if (nextOpen) return { lead: day + '학교 홈페이지 학사일정에 올라온 다음 학기 개강 날짜예요.', parts: [rowPart(A, nextOpen, today, termName(termOf(nextOpen)) + ' 개강')], future: true, exact: true, hits: [nextOpen] };
      return { lead: day + none + (open ? ' ' + upTo : ' ' + T.s + '학기의 마지막 일정과 계절학기 날짜는 이래요.'), parts: (open ? pair : tail.concat(pair)).map(r => rowPart(A, r, today, /계절/.test(r[2]) || /학기/.test(r[2]) ? '' : T.s + '학기 ' + r[2])), future: true, exact: false };
    }

    // 그 밖의 일: 앞날의 것을 먼저, 없으면 가장 가까운 지난 것
    let L = rows.filter(r => k.row.test(r[2]) && !/계절학기/.test(r[2]));
    if (Q.half) L = L.filter(r => r[2].includes(Q.half));
    if (Q.month) L = L.filter(r => +r[0].slice(5, 7) === Q.month || +r[1].slice(5, 7) === Q.month);
    if (Q.my) L = L.filter(r => +r[0].slice(0, 4) === Q.my);
    if (Q.term) L = L.filter(r => sameTerm(termOf(r), Q.term));
    else { if (Q.s) L = L.filter(r => termOf(r).s === Q.s); if (Q.y) L = L.filter(r => termOf(r).y === Q.y || +r[0].slice(0, 4) === Q.y); }
    const ahead = live(L);
    if (key === 'holiday' && ahead.length) { const G = k.what === '쉬는 날' ? ahead.slice(0, 6) : ahead.filter(r => num(r[0]) - num(ahead[0][0]) <= 10); return { lead: day + '학교 홈페이지 학사일정에 올라온 ' + k.what + ' 날짜예요.', parts: G.map(r => rowPart(A, r, today)), future: true, exact: true, hits: G }; }
    if (ahead.length) {
      const T = termOf(ahead[0]);
      // 수강신청은 장바구니와 본 수강신청이 이어진다. 같은 학기의 것은 함께 보여 준다
      const G = L.filter(r => sameTerm(termOf(r), T) && (rel(r, t) !== 'past' || k.prep)).slice(0, 4);
      const named = /^(?:grad|enter|days|holiday)$/.test(key) ? '' : termName(T) + ' ';
      return { lead: day + '학교 홈페이지 학사일정에 올라온 ' + named + k.what + ' 날짜예요.', parts: G.map(r => rowPart(A, r, today)), future: true, exact: true, hits: G, tip: k.tip || '' };
    }
    const past = L[L.length - 1];
    if (!past) return Q.term || Q.y || Q.month ? { lead: day + '학교 홈페이지 학사일정에 ' + (Q.term ? termName(Q.term) + ' ' : Q.y ? Q.y + '년 ' : '') + (Q.month ? Q.month + '월 ' : '') + k.what + ' 날짜는 아직 올라오지 않았어요. ' + upTo, parts: [], future: false, exact: false } : null;
    const G = L.filter(r => sameTerm(termOf(r), termOf(past)) && num(past[0]) - num(r[0]) <= 45);
    const told = !!(Q.term || Q.y || Q.half || Q.month);
    return { lead: day + (told ? '학교 홈페이지 학사일정에 올라온 ' + k.what + ' 날짜예요. 이미 지난 일정이에요.' : '다음 ' + k.what + ' 날짜는 학교 홈페이지 학사일정에 아직 올라오지 않았어요. 가장 최근 일정은 이래요.'), parts: G.map(r => rowPart(A, r, today)), future: false, exact: told, hits: G };
  }

  /** 공지 답이 같은 일의 지금이나 앞날을 이미 말하고 있는가 */
  function noticeCurrent(res, Q, today) {
    if (!res || String(res.kind) !== 'found' || res.unpostedTarget) return null;
    const ids = Array.isArray(res.sourceIds) ? res.sourceIds : [];
    const c = (res.cards || []).find(x => x && x.kind !== 'menu' && x.id && (!ids.length || ids.includes(x.id)));
    if (!c || !(Q.kind.title && Q.kind.title.test(c.title || ''))) return { card: null, live: false };
    const st = (c.status && c.status.state) || '', p = c.period || {}, end = p.endISO || p.startISO || '';
    return { card: c, live: st === 'rolling' || st === 'noend' || (['open', 'upcoming', 'event'].includes(st) && !!end && end >= today) };
  }

  /** 학사일정으로 답할 질문이면 답을 돌려준다. 아니면 null
   * o: { q, res, menus, today, A } */
  function answer(o) {
    const m = (o.menus || []).find(x => x && x.cal && Array.isArray(x.cal.rows) && x.cal.rows.length);
    if (!m || !o.res) return null;
    const Q = readQuestion(o.q, o.today);
    if (!Q) return null;
    const rows = m.cal.rows.slice().sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    const got = pick(o.A, Q, rows, o.today);
    if (!got) return null;
    const N = noticeCurrent(o.res, Q, o.today), key = Q.kind.key;
    const calendarOnly = /^(?:all|season|open|close|vac)$/.test(key);          // 공지가 아니라 학사일정이 정하는 날짜
    if (!calendarOnly && N && N.live) return null;
    if (!calendarOnly && N && N.card && !got.future) return null;               // 둘 다 지난 일이면 자세히 적힌 공지가 낫다
    if (key === 'season' && N && N.card && /일정/.test(o.q)) return null;             // 계절학기 전체 일정은 폐강, 납부, 성적까지 적힌 실시 안내 공지가 낫다
    const parts = (Q.grad ? [{ tag: '확인 안 됨', text: '학사일정에는 대학원 일정이 따로 적혀 있지 않아요. 아래는 학사일정에 적힌 날짜이고, 대학원 일정은 대학원 홈페이지나 대학원 행정실에서 확인해 주세요.' }] : []).concat([{ tag: '', text: got.lead }], got.parts);
    if (got.tip && got.future) parts.push({ tag: '참고', text: got.tip + (/[가-힣]$/.test(got.tip) && (got.tip.charCodeAt(got.tip.length - 1) - 0xac00) % 28 ? '은' : '는') + ' 이 일정의 안내 공지가 올라오면 확인해 주세요.' });
    // 같은 날짜가 적힌 공지가 있으면 그 공지도 근거로 함께 보인다(계절학기 실시 안내의 수업기간)
    const both = [];
    if (N && N.card && got.exact && got.hits) {
      const text = String(o.res.answer || '').replace(/\s+/g, ' ');
      const said = iso => new RegExp('(?:^|[^\\d])0?' + +iso.slice(5, 7) + '\\s*[.월\\/]\\s*0?' + +iso.slice(8, 10) + '(?!\\d)').test(text);
      if (got.hits.every(r => said(r[0]))) both.push(N.card);
    }
    parts.push({ tag: '출처', text: '한국항공대 홈페이지 학사일정' + (both.length ? ', ‘' + both[0].title + '’ 공지' : '') });
    return { kind: got.exact && !Q.grad ? 'found' : 'near', parts, page: { title: m.title, url: m.url, path: m.path || '' }, menu: m, notices: both, key };
  }

  const api = { answer, readQuestion, pick, termOf, nowTerm, KINDS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KauCalendar = api;
})(typeof self !== 'undefined' ? self : this);

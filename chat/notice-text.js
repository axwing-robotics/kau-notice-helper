// 공지 글을 항목별로 나눠 읽기 쉽게 한다.
// 같은 줄에 항목 이름과 내용이 함께 있을 때만 항목으로 쓴다. 발췌는 앞뒤 줄이 이어진다는 보장이 없어 소제목에 다음 줄을 붙이지 않는다.
const MARK =
  /^(?:\s*(?:\(?[1-9]\d?\s*\)(?!\s*[:：])|[1-9]\d?\s*\.(?=\s*20\d\d|\s*[^\d\s])|[①-⑳]|\(?[가나다라마바사아자차카타파하]\s*[.)](?=\s*[가-힣(\[<「『○A-Za-z0-9])|[○●□■▪•◆◇▶▷▽▼★☆※→*·\-–—>|│]+|~+(?!\s*\d)|[oO](?=\s)|[IVXⅠ-Ⅹ]{1,4}\s*\.(?=\s)))+\s*/;
const unmark = s =>
  String(s || '')
    .replace(MARK, '')
    .trim();
const titleText = s =>
  String(s || '')
    .replace(/^[\s○●◆◇■□▶▷★☆※♣*]+/, '')
    .replace(/[\s○●◆◇■□▶▷★☆♣*]+$/, '')
    .trim();
/* 목록과 큰 제목에 쓰는 짧은 이름. 앞의 [부서]와 뒤의 '안내'처럼 뜻을 바꾸지 않는 꾸밈말만 뗀다.
 * live(신청 중이거나 예정)면 학년도와 학기도 뗀다. 지난 글은 언제 것인지 알아야 하므로 남긴다 */
const TERM = '(?:20\\d\\d|\\d\\d)\\s*(?:학년도|년도|년)';
const HALF = '(?:제?\\s*[12]\\s*학기|동계|하계|상반기|하반기|전기|후기)';
const TERM_IN = new RegExp(TERM + '(?:\\s*' + HALF + ')?');
const TERM_AT = new RegExp(
  '^(?:' + TERM + '(?:도)?\\s*[,.]?\\s*(?:' + HALF + '|[1-9]\\d?\\s*월)?|\\d\\d-[12]\\s*학기|20\\d\\d(?=\\s)|' + HALF + '(?=\\s))\\s*',
);
const ROUND_AT = /^(?:제\s*)?\d{1,3}\s*회\s+(?=\S)/;
const SIDE_NOTE =
  /(?:접수|신청|제출|납부|모집)?\s*(?:기간|기한|마감|일자)|까지|온라인|오프라인|수정|추가|변경|업데이트|update|재공지|재안내|필독|중요|긴급|첨부|링크|상시|선착순|[~∼]|\d{1,2}\s*[./월]\s*\d{1,2}/i;
const TAIL_NOTE =
  /\s*(?:에\s*대한|에\s*관한|관련|및)?\s*(?:재?안내(?:\s*(?:공지|드립니다))?|안내문|공지(?:사항)?|공고(?:문)?|알림|알려\s*드립니다)\s*[.!~]*$/;
/* 제목 앞에 붙는 부서나 말머리. '[(주)회사] 행사'처럼 안에 괄호가 또 있어도 짝이 맞는 데까지 뗀다 */
const HEAD_TAG =
  /^(?:\s*(?:\[[^\]]{1,40}\]|［[^］]{1,40}］|【[^】]{1,40}】|〔[^〕]{1,40}〕|<[^>]{1,40}>|＜[^＞]{1,40}＞|\([^()]{1,40}\)|（[^（）]{1,40}）)\s*)+(?=\S)/;
function briefTitle(title, live) {
  const full = String(title || '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim();
  let s = full
    .replace(HEAD_TAG, m => (live ? '' : (m.match(TERM_IN)?.[0] || '') + ' '))
    // 따옴표와 낫표는 벗기되, 뒤 낱말과 붙어 버리지 않게 띄운다('…2027」경진대회'). 조사는 그대로 잇는다
    .replace(/[「『“"‘']([^「」『』“”"‘’']{2,60})[」』”"’'](\s*)(?=(.{0,3}))/g, (m, x, gap, next) =>
      gap || !/^[가-힣A-Za-z0-9]/.test(next) || /^(?:은|는|이|가|을|를|의|에|와|과|로|도)(?:\s|$)/.test(next) ? x + gap : x + ' ',
    )
    .replace(/_[^\s_]{2,40}$/, '')
    .replace(/\((?:재|사|주)\)\s*/g, '')
    .replace(/\s*[[(（［]([^()[\]（）［］]*)[\])）］]/g, (m, x) => (SIDE_NOTE.test(x) || (live && /20\d\d\s*(?:년|학년도)/.test(x)) ? '' : m))
    .trim();
  if (live) s = s.replace(TERM_AT, '').replace(ROUND_AT, '');
  // '집중호우에 따른 안내'에서 '안내'를 떼면 말이 끊긴다
  const cut = s.replace(TAIL_NOTE, '');
  s = (/(?:따른|위한|의한|하는|되는|있는|없는|할|될|된|의|및)$/.test(cut) ? s : cut)
    .replace(/\s*[-–:,·/~]+$/, '')
    .replace(/^[-–:,·/~]+\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return s.replace(/[^가-힣A-Za-z0-9]/g, '').length >= 4 ? s : full;
}
const squash = s => String(s || '').replace(/\s+/g, '');
const WORDS =
  '수강신청|계절학기|신청|접수|모집|제출|지원|응모|공모|등록|납부|추천|예약|투표|참가|참여|선발|교육|행사|특강|시험|운영|대회|강연|설명회|진행|실시|개최|활동|체험|공연|수강|이용|적용|시행|조사|관람|수령|입주|입사|응시|장학생|장학금|장학|이수|휴학|복학|전과|재입학|평가|점검|공사|프로그램|봉사|작업|구비|필요|첨부|기타|관련|상세|주요|교내|세부|근로|인턴|실습|채용|파견|멘토링|멘토|캠프|동아리|발급|조회|확인|대여|반납|상담|검사|접종|훈련|강의|과정|지급|수혜|시상|서류|및|추가|재학생|신입생|학점교류|대출|환불|취소|변경|정정|휴복학|참석|방문|우편|온라인|인터넷|1차|2차|3차';
const P = '(?:' + WORDS + ')';
const RULES = [
  [
    '기간',
    new RegExp(
      '^' + P + '{0,3}(?:신청|접수|모집|제출|지원|응모|공모|등록|납부|추천|예약|투표|참가신청)(?:기간|기한|일정|마감일시|마감일|마감|일시|일자)$',
    ),
  ],
  ['일시', new RegExp('^' + P + '{0,3}(?:일시|일자|기간|일정|시간|날짜)(?:및장소)?$')],
  ['대상', new RegExp('^' + P + '{0,3}(?:대상|대상자|대상및자격|대상자격)$')],
  ['자격', new RegExp('^' + P + '{0,3}(?:자격|자격요건|자격및요건|요건|자격조건)$')],
  [
    '방법',
    new RegExp(
      '^' +
        P +
        '{0,3}(?:신청|접수|제출|지원|참가|참여|응모|등록|납부|예약|이용|발급|조회|확인|휴학|복학|수강|추천|취소|변경|정정|환불|투표|대출)(?:방법|방식|절차|링크|경로|시스템|사이트|홈페이지)$|^(?:방법|절차|메뉴위치|신청링크)$',
    ),
  ],
  ['제출처', new RegExp('^' + P + '{0,3}(?:신청|접수|제출|지원|응모|등록|납부|서류)(?:처|장소)$')],
  ['선발', new RegExp('^' + P + '{0,3}(?:선발|심사|평가|지급|진행|운영|시험|교육|전형)(?:방법|방식|절차|기준)$')],
  ['서류', new RegExp('^' + P + '{0,3}(?:서류|제출물|서식|구비서류)$')],
  [
    '혜택',
    new RegExp(
      '^' + P + '{0,3}(?:금액|혜택|특전|규모)$|^(?:지원|장학|시상|지급|수혜)내용$|^(?:장학금|상금|시상|시상내역|총?시상금|총상금|지원내역|장학내역)$',
    ),
  ],
  ['비용', /^(?:참가비|참가비용|수강료|교육비|비용|응시료|등록비|관람료|회비|프로그램비용|납부금액|수강금액)$/],
  ['학점', /^(?:수강신청학점|신청학점|신청가능학점|최대신청학점|수강학점|최대학점|이수학점)$/],
  ['내용', new RegExp('^(?:주요|행사|교육|활동|프로그램|특강|강연|대회|모집|공모)(?:내용|주제|분야)$|^주제$')],
  ['장소', new RegExp('^' + P + '{0,3}(?:장소|위치)$')],
  ['인원', new RegExp('^' + P + '{0,3}(?:인원|정원)$')],
  ['문의', /^(?:기타|관련|상세|행사|접수|신청|참가|세부|이메일|지원)?(?:문의|문의처|문의사항|문의전화|문의및접수|연락처|담당자|담당부서|담당)$/],
];
// '교환 방법', '배부 장소'처럼 위 낱말 목록에 없는 말이 앞에 붙은 이름표. 위 규칙이 모두 안 맞을 때만 본다
const WIDE_RULES = [
  ['방법', /^[가-힣]{2,5}방법$/],
  ['장소', /^[가-힣]{2,5}장소$/],
  ['대상', /^[가-힣]{2,5}대상$/],
  ['일시', /^[가-힣]{2,9}(?:기간|기한|일시|마감일)$/],
];
// 신청 일정이 아닌 다른 단계의 날짜
const OTHER_DATE =
  /^(?:결과|합격|최종|면접|심사|전형|지급|발표|환불|정정|취소|성적|시상|서류심사|납부|수업|강의|파견|적용|조회|발급|장학금지급|장학지급)/;
const STARTS_BAD =
  /^(?:(?:서류|심사|면접|합격자?)\s*발표|및|은|는|이|가|을|를|과|와|의|으로|로|에|중|등|후|전|내|별|외|자는|자가|안내|확인|참고|변경|공지|관련|별도|추후|구분|비고|유의|준수|미비|충족|부합|여부|해당|기준|검토|심사|평가|통과)(?=[\s은는이가을를에의:：,)]|$)/;
const LABELISH =
  /^(?:신청|접수|모집|제출|지원|선발|교육|참가|참여|장학|대상|자격|방법|기간|일정|서류|장소|금액|내용|구분|비고|개요|절차|안내|사항|직무|인원|문의|증빙|기타|유의|혜택|일시|방식|요건|성명|학번|학과|항목|시간|교과목|주요|평가|명단|결과|및|각|별|세부|심사|기준|복학|휴학|이수|등록|첨부|파일|양식|붙임|선수과목|필요|시|프로그램|목적|활동|운영|계획|담당|부서|전화|순번|번호|날짜|요일|[·,()\s:：\-–\/|<>\[\]]|[1-9][.)]?|[가나다라마바사]\.)+$/;
const TAIL =
  /(?:대상|자격|방법|개요|서류|일정|기간|금액|내용|절차|사항|안내|방식|요건|기준|장소|일시|문의처?|인원|혜택|목적|현황|구분|비고|공고|모집)$/;
const headingOnly = s => {
  const t = unmark(s)
    .replace(/[:：]\s*$/, '')
    .trim();
  return (
    !t ||
    /^[\[<「(][^\])>」]{1,30}[\])>」]$/.test(t) ||
    (t.length <= 26 && LABELISH.test(t)) ||
    (t.length <= 22 && !/[:：]/.test(t) && TAIL.test(t) && !/\d{1,2}[.월\/]\s*\d/.test(t))
  );
};
// 한 줄에 소제목이 여러 개 붙어 있으면 나눈다. 번호는 가~사까지만 본다("…인 자. 신청 당시"의 '자.'는 번호가 아니다).
function cutLine(s) {
  return String(s || '')
    .replace(/([^\s(])\s+(?=[○●□■▪◆◇▶▷]\s?\S)/g, '$1\n')
    .replace(/([^\d.\s(~\-:：])\s+(?=(?:[가나다라마바사]\s?\.|\d{1,2}\s?[.)])\s*[가-힣]{2})/g, '$1\n')
    .replace(/\s*[:：]\s+(?=([가-힣][가-힣 ]{1,11}?)\s*[:：]\s*\S)/g, (m, l) => (keyOf(l) ? '\n' : m))
    .split('\n')
    .map(x => x.trim())
    .filter(Boolean);
}
const lastPiece = s =>
  String(s || '')
    .split(/(?:^|[\s\-–])(?:\d{1,2}\s?[.)]|[가-하]\s?[.)]|[①-⑳])\s*/)
    .at(-1);
const PRETTY = {
  시상금: '시상금',
  총시상금: '총 시상금',
  총상금: '총 상금',
  담당부서: '담당 부서',
  구비서류: '구비 서류',
  자격요건: '자격 요건',
  자격조건: '자격 조건',
  대상및자격: '대상과 자격',
  대상자격: '대상과 자격',
  문의전화: '문의 전화',
  프로그램비용: '프로그램 비용',
  신청링크: '신청 링크',
  메뉴위치: '메뉴 위치',
  마감일시: '마감 일시',
  참가비용: '참가 비용',
  시상내역: '시상 내역',
  지원내역: '지원 내역',
  장학내역: '장학 내역',
  기간및장소: '기간과 장소',
};
function nameOf(k, x, spaced = x) {
  const core =
    x.match(
      /(?:마감일시|마감일|자격요건|자격조건|대상및자격|대상자격|대상자|문의전화|문의사항|담당부서|구비서류|프로그램비용|신청링크|메뉴위치|교육비|수강료|참가비용|참가비|응시료|등록비|관람료|장학금|시상내역|지원내역|장학내역|제출처|접수처|신청처|문의처|시스템|사이트|홈페이지|기간|기한|일정|마감|일시|일자|시간|날짜|대상|자격|요건|방법|방식|절차|경로|장소|위치|링크|기준|서류|제출물|서식|금액|혜택|특전|규모|내용|주제|분야|인원|정원|학점|문의|담당자|담당|상금|시상|비용|회비)(?:및장소)?$/,
    )?.[0] || x;
  let pre = x.slice(0, x.length - core.length).replace(/^및|및$/g, '');
  if (/^(?:기간|기한|일시|마감일)$/.test(core) && pre.length > 3 && x.length <= 11 && !new RegExp('^' + P + '+$').test(pre)) return spaced;
  if (pre.length > 3) pre = (pre.match(new RegExp('(' + WORDS + ')$')) || [''])[0];
  if (pre.length > 4 || /^(?:기타|관련|상세|세부|및|필요)$/.test(pre)) pre = '';
  return (pre ? pre + ' ' : '') + (PRETTY[core] || core.replace(/및장소$/, ''));
}
const PRE_STOP =
  /^(?:아래|다음|상기|위|본|각|해당|관련|기타|세부|상세|주요|전체|모든|및|그|이|신청|접수|모집|제출|지원|참가|참여|선발|교육|행사|운영|활동|사업|공지|안내|이메일|온라인|공통|추가|별도|최종|당일|현장|프로그램|대회|자세한|구체적인|학생)$/;
const headOf = s => {
  const x = String(s || '')
    .replace(/^[<\[(「『]\s*|\s*[>\])」』]$/g, '')
    .trim();
  return /^[가-힣][가-힣·\/ ]{1,9}$/.test(x) && !PRE_STOP.test(x) && !/(?:은|는|을|를|의|에|로|와|과|및|한|할|된|인)$/.test(x) ? x : '';
};
// '기말시험 기간', '상담 방법'처럼 앞말이 있어야 뜻이 통하는 이름표
const BARE = /^(?:기간|기한|일시|일정|방법|절차|대상|장소)$/,
  FRONT = /^[가-힣]{2,5}$/,
  NOT_WHAT = /^(?:신청|지원|참가|참여|접수|수강)$/; // '전과 신청 불가 대상'
function keyOf(label) {
  const whole = lastPiece(unmark(label)),
    t = whole
      .replace(/^[<\[(「『]\s*|\s*[>\])」』]$/g, '')
      .replace(/\([^)]*\)\s*$/, '')
      .split(/\s+/)
      .filter(Boolean);
  if (!t.length) return null;
  const tries = [RULES, WIDE_RULES].flatMap(rules => [t.length, 3, 2, 1].filter(n => n <= t.length).map(n => [rules, n]));
  for (const [rules, n] of tries) {
    const x = t.slice(-n).join('');
    for (const [k, re] of rules)
      if (re.test(x))
        return OTHER_DATE.test(x) && /^(?:기간|일시)$/.test(k)
          ? null
          : {
              k,
              name:
                (n === 1 && BARE.test(x) && FRONT.test(t.at(-2) || '') && !PRE_STOP.test(t.at(-2))
                  ? (/^(?:불가|제외)$/.test(t.at(-2)) && NOT_WHAT.test(t.at(-3) || '') ? t.at(-3) + ' ' : '') + t.at(-2) + ' '
                  : '') + nameOf(k, x, t.slice(-n).join(' ')),
              pre: headOf(whole.split(/\s+/).slice(0, -n).join(' ')),
              whole: whole.split(/\s+/).slice(0, -n).join(' '),
              who: (whole
                .split(/\s+/)
                .slice(0, -n)
                .join(' ')
                .match(
                  /^[(\[<][^)\]>]{2,20}[)\]>]|\d\s*(?:차|학년|학기)(?=\s|$)|20\d\d\s*학번(?:부터|까지|이후|이전|이상|이하)?(?=\s|$)|(?:신입생|재학생|편입생|휴학생|복학생|졸업생|대학원생|학부생|외국인|이수자)(?=\s|$)/,
                ) || [''])[0],
            };
  }
  return null;
}
// 같은 말이 바로 이어 두 번 나온 것
const undouble = s => {
  let p;
  do {
    p = s;
    s = s.replace(/(^|[\s/])([^\s/].{3,160}?)\s*(?:\/\s*)?\2(?=\s|$|[,./)])/g, '$1$2');
  } while (p !== s);
  return s;
};
function tidyValue(v, max = 220) {
  v = undouble(unmark(v))
    .replace(/^\|\s*|\s*\|$/g, '')
    .replace(/\s*\|\s*/g, ' · ')
    .replace(/\(\s*[,·]?\s*\)/g, '')
    .replace(/[,·]\s*\)/g, ')')
    .replace(/\s+([,)])/g, '$1')
    .replace(/\(\s+/g, '(')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[:：–·,\s]+|[:：\-–·,\s]+$/g, '')
    .trim();
  if (v.length > max) {
    const c = v.slice(0, max),
      e = Math.max(...['다. ', '요. ', '음. ', '함. ', '능. ', '가. ', '). ', '자. '].map(x => c.lastIndexOf(x) + 1)),
      k = c.lastIndexOf(' ');
    v = e > max * 0.55 ? c.slice(0, e + 1).trim() : c.slice(0, k > max * 0.6 ? k : max).replace(/[\s,·(]+$/, '') + '…';
  }
  const bare = v.replace(/(^|[^(\d])0\d{1,2}\)/g, '$1'),
    o = (bare.match(/\(/g) || []).length,
    c = (bare.match(/\)/g) || []).length;
  if (c > o && /\)$/.test(v)) v = v.replace(/\)$/, '');
  else if (o > c && /\([^)]{0,4}$/.test(v)) v = v.replace(/\s*\([^)]*$/, '');
  else if (o > c && /^\(/.test(v)) v = v.slice(1).trim();
  // 다음 줄로 이어지다 끊긴 값은 끊긴 것을 표시한다
  return v
    .replace(/\s+[가-힣]{1,2}…$/, '…')
    .replace(/([.)])…$/, '$1')
    .replace(/\s+(?:또는|및|혹은|그리고|중|등록된|소속)$/, m => (/중|소속|등록된/.test(m) ? m + '…' : '…'))
    .replace(
      /(?:(?<![가마노])을|[가-힣]를|[가-힣](?:들|자|생|서|표|원|부|팀|일|간)(?:과|와|의)|하여|하고|하며|에서|에게|하는|되는|위한|위해|대한|으로|발생한)$/,
      m => m + '…',
    );
}
const DATE = /\d{1,2}\s*[.월\/]\s*\d{1,2}|20\d\d\s*[.년]|\d{1,2}\s*:\s*\d{2}|\d{1,2}\s*시/;
// '시상 : 2027. 2. 3.(수)'는 시상식 날이고, '대상 : 1팀, 상금 200만원'은 상 이름이다. 받는 것이나 신청 대상으로 읽지 않는다
const ONLY_DATE = /^(?:20\d\d\s*[.년]\s*)?\d{1,2}\s*[.월\/]\s*\d{1,2}\s*[.일]?\s*(?:\([^)]{1,4}\))?[\s\d:~시분부터까지예정중.()월화수목금토일]*$/;
const PRIZE_OF = /\d+\s*(?:명|팀|편|점|작품)?.{0,24}(?:\d\s*(?:만|천|억)?\s*원|상금|시상금|상품|상장|장학금)/;
const PERSON = /학생|재학|휴학|졸업|신입|편입|대학|청년|청소년|시민|국민|교직원|누구|이수|[가-힣]{2}자(?![가-힣])/;
function valid(k, v, raw, colon) {
  const t = squash(v);
  if (
    t.length < 2 ||
    headingOnly(raw) ||
    STARTS_BAD.test(raw) ||
    (!/^(?:문의|비용|인원|혜택)$/.test(k) && /^[\d.,)(\-~·:\s]+$/.test(v) && !DATE.test(v))
  )
    return false;
  if (k === '기간' || k === '일시') return DATE.test(v) || /상시|수시|매주|매월|선착순|소진/.test(v);
  if (k === '인원') return /\d|명|제한/.test(v);
  if (k === '비용') return /\d|무료|없음|전액/.test(v);
  if (k === '혜택') return /\d\s*(?:만|천|억)?\s*원|전액|반액|\d\s*%/.test(v) || (colon && !ONLY_DATE.test(v.trim()));
  if ((k === '대상' || k === '자격') && (!/[가-힣]{2}/.test(v) || (PRIZE_OF.test(v) && !PERSON.test(v)))) return false;
  if (/^(?:step|스텝)?\s*1\s*(?:단계|[.)])/i.test(v) && !/2\s*(?:단계|[.)])/.test(v)) return false;
  if ((k === '방법' || k === '선발') && (t.length < 5 || /^[가-힣]{2,8}(?:팀|처|과|실|센터|사업단)$/.test(t))) return false;
  if (k === '문의') return /\d{3,4}|@|[가-힣]{2,}(?:팀|처|과|실|센터|사업단|본부|재단|협회|부|담당자|사무국)(?![가-힣])/.test(v);
  if (k === '내용') return colon && t.length > 5;
  if (!colon && t.length < 4) return false;
  return true;
}
// 두 항목을 한 이름으로 묶은 줄("신청방법 및 제출서류: … 제출서류 …")을 나눈다
function pairOf(label, value) {
  const p = lastPiece(unmark(label))
    .split(/\s*(?:및|,|·|\/|과(?=\s)|와(?=\s))\s*/)
    .filter(Boolean);
  if (p.length !== 2) return null;
  const a = keyOf(p[0]),
    b = keyOf(p[1]);
  if (!a || !b || a.k === b.k) return null;
  const out = [],
    add = (f, raw) => {
      const v = tidyValue(raw);
      if (valid(f.k, v, raw, true)) out.push({ ...f, v });
    };
  if (a.k === '일시' && b.k === '장소') {
    add({ k: '일시', name: '일시와 장소' }, value);
    return out.length ? out : null;
  }
  const re = new RegExp('(?:^|[\\s.])' + [...squash(p[1])].map(c => (/[가-힣a-z0-9]/i.test(c) ? c : '\\' + c)).join('\\s*') + '\\s*[:：]?\\s+'),
    m = value.match(re);
  if (m && m.index > 3) {
    add(a, value.slice(0, m.index + 1));
    add(b, value.slice(m.index + m[0].length));
  } else add(a, value);
  return out.length ? out : null;
}
function fieldsOf(seg) {
  const m = unmark(seg).match(/^([^:：|]{4,30}?)\s*[:：|]\s*(.+)$/);
  if (m) {
    const two = pairOf(m[1], m[2]);
    if (two) return two;
  }
  const f = fieldOf(seg);
  return f ? [f] : [];
}
const WHO_FIRST = /^(?:\d\s*학년|신입생|재학생|편입생|휴학생|복학생|졸업생|대학원생|학부생|외국인)/;
function fieldOf(seg) {
  const s = unmark(seg);
  if (!s) return null;
  const m = s.match(/^([^:：|]{1,30}?)\s*[:：|]\s*(.+)$/);
  if (m && !/\d\s*$/.test(m[1]) && !/^\/\//.test(m[2])) {
    let f = keyOf(m[1]);
    if (
      !f &&
      /(?:신청|접수|모집|마감|제출|응모|공모)$/.test(squash(m[1])) &&
      /^[~\s'‘]*(?:20\d\d|\d{1,2}\s*[.월\/]\s*\d)/.test(m[2]) &&
      !OTHER_DATE.test(squash(unmark(m[1])))
    )
      f = { k: '기간', name: '기간' };
    if (f) {
      const v = tidyValue(m[2]);
      if (valid(f.k, v, m[2], true))
        return {
          k: f.k,
          name: f.name,
          pre: f.who ? '' : f.pre || '',
          v: f.who && !(/학년$/.test(f.who) ? v.startsWith(f.who) : v.includes(f.who)) ? (WHO_FIRST.test(v) ? f.whole + ':' : f.who) + ' ' + v : v,
        };
      return null;
    }
  }
  const t = s.split(/\s+/);
  for (let n = Math.min(3, t.length - 1); n >= 1; n--) {
    const h = t
      .slice(0, n)
      .join('')
      .replace(/[:：]$/, '');
    const r = RULES.concat(WIDE_RULES).find(([, re]) => re.test(h));
    if (!r) continue;
    const rest = t.slice(n).join(' ');
    if (/^[>→]/.test(rest) || (r[0] === '대상' && /^[가-힣]{2,6}(?:은|는|이|가|을|를)\s/.test(rest))) return null; // '대상 도서는 4월 1일부터'는 이름표가 아니라 문장이다
    if (OTHER_DATE.test(h) && /^(?:기간|일시)$/.test(r[0])) return null;
    const v = tidyValue(rest);
    if (!valid(r[0], v, rest, false) || (r[0] === '서류' && /^(?:작성|제출|접수|준비|구비|업로드|다운로드|발송|확인)(?=\s|하|및|후)/.test(rest)))
      return null;
    return { k: r[0], name: nameOf(r[0], h), v };
  }
  return null;
}
// 같은 항목이 구분만 달리해 두 번 나오면 구분을 앞에 달아 한 항목으로 묶는다
const KIND = /(?:전공|학부|대학|대학원|학과|과정|전형|유형|분야|부문|학생|입생|학생|업생|수생|자|식|형|반|팀|회차)$/;
function join2(p, f) {
  if (!p.pre || !f.pre || p.pre === f.pre || p.v.includes(f.v) || (p.many || 1) >= 4 || (p.v + f.v).length > 420) return false;
  if (!p.many) {
    p.v = p.pre + ': ' + p.v;
    p.many = 1;
  }
  p.v += '\n' + f.pre + ': ' + f.v;
  p.many++;
  return true;
}
const PRIZE_ASKED = /상금|포상(?!\s*휴가)|시상\s*(?:내역|내용|규모|금)/;
const PRIZE_TOLD = /상금|시상(?!식)|포상|상장|장학금|부상|최우수|우수상|장려상|[1-9]\s*등(?![급록])/;
const ORDER = ['기간', '일시', '대상', '자격', '방법', '제출처', '서류', '혜택', '비용', '장소', '인원', '내용', '선발', '문의'];
// 소제목만 있는 줄 아래에 이어 적힌 줄을 그 항목의 내용으로 묶는다: [항목, 묶을 줄 수]
const UNDER = { 방법: 3, 제출처: 2, 서류: 8, 대상: 3, 자격: 3, 장소: 2, 문의: 2 };
function noticeRows(text, o = {}) {
  const rows = [],
    rest = [];
  // 지금 묶고 있는 소제목. 발췌의 빈 줄은 본문에서 떨어진 곳이라는 표시이므로 거기서 끝난다
  let under = null;
  for (const raw of String(text || '').split('\n')) {
    if (!raw.trim()) under = null;
    for (const seg of cutLine(raw)) {
      const fs = fieldsOf(seg);
      if (!fs.length) {
        const head = headingOnly(seg);
        if (head) {
          const f = keyOf(unmark(seg).replace(/\s*[:：]\s*$/, ''));
          under = f && UNDER[f.k] && !rows.some(r => r.k === f.k) ? { f, n: 0 } : null;
        } else if (under && under.n < UNDER[under.f.k]) {
          const v = tidyValue(seg);
          if (valid(under.f.k, v, seg, under.n > 0) && ((under.row?.v || '') + v).length <= 320) {
            if (under.n++) under.row.v += '\n' + v;
            else rows.push((under.row = { k: under.f.k, name: under.f.name, pre: '', v }));
            continue;
          }
          under = null;
        }
        rest.push(seg);
        continue;
      }
      const open = under?.row;
      under = null;
      for (const f of fs) {
        if (o.period && (f.k === '기간' || (f.k === '일시' && /^(?:기간|일정|일시|일자|시간|날짜)$/.test(f.name)))) continue;
        const p = rows.find(r => r.k === f.k);
        if (!p) rows.push({ ...f });
        else if (p === open) p.v += '\n' + f.v;
        else join2(p, f);
      }
    }
  }
  for (const r of rows) if (!r.many && r.pre && KIND.test(r.pre) && r.pre.length <= 6 && !r.name.startsWith(r.pre)) r.name = r.pre + ' ' + r.name;
  const cap = o.max || 6;
  let out = rows;
  if (out.length > cap) {
    const drop = ['선발', '내용', '인원', '제출처', '비용', '장소', '서류', '혜택'];
    for (const k of drop) {
      if (out.length <= cap) break;
      out = out.filter(r => r.k !== k);
    }
  }
  return { rows: out.sort((a, b) => ORDER.indexOf(a.k) - ORDER.indexOf(b.k)), rest };
}
const GREET = /^(?:안녕하|다음과 같이|아래와 같이|감사합니다|붙임|첨부|별첨|끝\.|다\s*음|아\s*래|바랍니다|많은 (?:관심|참여)|수신|발신)/;
function plainLines(rest, title, n = 2) {
  const t = squash(titleText(title)),
    all = [];
  for (const x of rest) {
    const s = tidyValue(x, 170),
      q = squash(s);
    if (q.length < 12 || headingOnly(x) || GREET.test(s) || !/[가-힣]{2}/.test(s) || q === t || t.includes(q)) continue;
    const hello = /(?:다음|아래)[과와] ?같이|첨부와 같이/.test(s) && !/\d/.test(s),
      open = /…$|(?:하오니|드리오니|바라오니)$/.test(s);
    all.push({ s, q, i: all.length, w: open ? 3 : hello ? 2 : /(?:다|요|까|음|함|임|됨|능|가)[.!~]?$/.test(s) ? 0 : 1 });
  }
  const out = [];
  for (const x of [...all].sort((a, b) => a.w - b.w || a.i - b.i)) {
    if (out.some(o => o.q.includes(x.q) || x.q.includes(o.q))) continue;
    if (x.w > 1 && out.length) break;
    out.push(x);
    if (out.length >= n) break;
  }
  return out.sort((a, b) => a.i - b.i).map(x => x.s);
}
// 화면에 내보내기 직전 손질(HTML로 바꾼 뒤): 날짜 하나, '학부(과)장' 같은 낱말, 화살표가 두 줄로 갈라지지 않게 한다. 메뉴 경로의 '>'는 앞뒤를 띄운다.
const holdDate = s =>
  String(s)
    .replace(/\s*(?:-{1,2}|=)(?:>|&gt;)\s*/g, ' → ')
    .replace(/(?<!(?:<|&lt;)[^<>&\n]{0,40})(?<=[가-힣A-Za-z0-9)\]])\s*(?:&gt;)\s*(?=[가-힣A-Za-z(\[])/g, ' &gt; ')
    .replace(/(20\d\d년)(\s?\d{1,2}월[^~\n]{2,24})~\s*\1\s*/g, '$1$2~ ')
    .replace(/(?<![가-힣(])(?!일\([월화수목금토일]\))[가-힣]{1,6}\([가-힣·\/]{1,5}\)[가-힣]{1,5}(?![가-힣])/g, '<span class="hold">$&</span>')
    .replace(/((?:20\d\d|[’']\d\d)\.)\s+(?=\d{1,2}\.)/g, '$1\u00a0')
    .replace(/(\d{1,2}\.)\s+(?=\d{1,2}\.?\s?\([월화수목금토일]\))/g, '$1\u00a0')
    .replace(/(\d\u00a0\d{1,2}\.|20\d\d\.\u00a0\d{1,2}\.)\s+(?=\d{1,2}(?!\d|월|시|명|개))/g, '$1\u00a0')
    .replace(/(20\d\d년)\s+(?=\d{1,2}월)/g, '$1\u00a0')
    .replace(/(\d{1,2}월)\s+(?=\d{1,2}일)/g, '$1\u00a0')
    .replace(/(\d분의)\s+(?=\d)/g, '$1\u00a0')
    // 요일 괄호가 날짜와, 짧은 조사가 앞 기호와 떨어지지 않게 묶는다
    .replace(/\d{1,2}[.일]?[ \u00a0]?\([월화수목금토일]\)/g, '<span class="hold">$&</span>')
    // '(신청 중 · D-8)'은 한 덩어리로 다음 줄에 내려간다
    .replace(/\((?:신청 중|신청 예정|오늘 마감|마감|진행 중)(?: · [^()<>\n]{1,14})?\)(?![가-힣])/g, '<span class="hold">$&</span>')
    .replace(/(?:&gt;|[)\]」』》〉%℃*+])[가-힣]{1,4}(?![가-힣])/g, '<span class="hold">$&</span>');
// 화면에 보일 때 줄을 나누는 자리: ' / '로 이은 항목, ※ 와 * 로 시작하는 단서
const showLines = v =>
  String(v || '')
    .replace(/(?<=[^\n/]{6})\s+\/\s+(?!\d{3,4}(?!\d|-|\s*(?:학번|학년도|년)))(?=[^\n/]{4})/g, '\n')
    .replace(/(?<=\d)\s+-\s+(?=[가-힣])/g, '\n')
    .replace(/(?<=\d(?:만|천)?\s?원)\s+(?=20\d\d(?:학년도|년))/g, '\n')
    .replace(/\s+(?=※)/g, '\n')
    .replace(/\s+\*\s*(?=[가-힣])/g, '\n※ ')
    .replace(/\n{2,}/g, '\n')
    .trim();
// 한 줄로 온 답('[신청 방법] … [담당 부서] …')을 조각으로 나눈다. 따옴표 안의 대괄호는 제목이므로 건드리지 않는다.
function splitAnswer(s) {
  s = String(s || '');
  const out = [];
  let depth = 0,
    from = 0,
    tag = '';
  // 따옴표로 옮긴 한 줄은 따옴표를 벗긴다. 뒤에 괄호로 덧붙인 말이 있어도 같다(닫는 따옴표만 남지 않게)
  const push = to => {
    const text = s
      .slice(from, to)
      .trim()
      .replace(/^“([^“”]*)”(\s*\([^()]*\))?\.?$/, '$1$2');
    if (text) out.push({ tag, text });
  };
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '‘') depth++;
    else if (s[i] === '’') depth = Math.max(0, depth - 1);
    else if (s[i] === '[' && !depth && (i === 0 || /[.”\s]/.test(s[i - 1]))) {
      const m = s.slice(i).match(/^\[([가-힣][가-힣 ·]{1,13})\]\s/);
      if (m) {
        push(i);
        tag = m[1];
        from = i + m[0].length;
        i = from - 1;
      }
    }
  }
  push(s.length);
  return out.length > 1 || tag ? out : null;
}
const WHERE_DESK = /신청|접수|제출|지원|응모|등록|확인|조회|발급|문의|연락|납부|결제|입금|예약|다운|출력|들어|접속/;
const WHERE_ORG = /(?:주최|주관|담당|부서|기관|소속|학과|학부|업체|회사|기업|단체|팀|센터|처)(?:하는|한)?\s*(?:곳|데)?(?:이|가|은|는)?\s*어디/;
const MONEY_NOUN =
  /금액|비용|요금|가격|수강료|참가비|응시료|등록비|등록금|회비|상금|지원금|장학금|혜택|돈|[가-힣]료(?![가-힣])|얼마(?:나|를|씩|쯤)?\s*(?:내|받|주|줘|들어|드는)/;
const NOT_MONEY = /학점|평점|성적|점수|기간|기한|인원|정원|시간|며칠|동안|오래|걸리|걸려|지나|이상|이하|까지|부터|분량|횟수|몇/;
// 질문이 묻는 항목
const ASKED = [
  ['문의', /문의|전화|연락처|연락할|담당|메일/],
  ['서류', /서류|준비물|제출물|양식|서식|챙겨(?!\s?주)|챙길|지참|보여\s?(?:줘야|주면)|(?:뭘|무엇을|뭐)\s?(?:내|제출|준비)/],
  ['제출처', /제출처|접수처|어디(?:에서?|로|서)?[\s,]*(?:내|제출|접수)/],
  [
    '방법',
    /방법|어떻게|절차|경로|하려면(?!.*(?:몇|얼마|뭐|무엇|무슨|언제|누가))|사이트|홈페이지|메뉴|어디(?:에서?|로|서)?[\s,]*(?:신청|접수|확인|조회|들어|봐|접속|발급)/,
  ],
  [
    '자격',
    /자격|조건|요건|나도|(?:성적|평점|학점)\s?기준|(?:학생|학년|생|자)(?:도|은|이)?\s.{0,14}(?:가능|할\s?수\s?있|돼|되나)|(?:인데|이면|이어도|여도)\s?(?:돼|되나|되니|가능|괜찮|신청|지원|참여)/,
  ],
  ['대상', /대상(?!\s*(?:상금|시상|수상|타면|받으면)|[은이]?\s*얼마)|누가|누구|자격|나도/],
  ['선발', /기준(?!으로|\s?(?:현재|오늘))|(?:선발|심사|평가)\s?방법/],
  ['학점', /몇\s?학점|학점\s?(?:까지|제한|한도)|최대\s?학점/],
  ['기간', /기간|기한|언제|마감|며칠|몇\s?시|날짜|일정|시점|지금|아직/],
  ['일시', /언제|며칠|몇\s?시|날짜|일시|일정|시점/],
  ['혜택', /금액|얼마|혜택|상금|지원금|(?:뭘|무엇을|뭐)\s?(?:받|줘)/],
  ['비용', /수강료|참가비|비용|얼마/],
  ['장소', /장소|어디|위치/],
  ['인원', /몇\s?명|인원/],
];
// 같은 물음에 답이 되는 항목끼리 묶는다. '어디에 내?'는 제출처, 장소, 방법 가운데 하나가 있으면 답한 것이다
const SAME = { 기간: '때', 일시: '때', 대상: '누구', 자격: '누구', 혜택: '돈', 비용: '돈' };
const FILLS = {
  제출처: ['제출처', '장소', '방법'],
  장소: ['장소', '제출처'],
  선발: ['선발', '자격'],
  자격: ['자격', '대상'],
  대상: ['대상', '자격'],
};
// 이름표 없이 값의 꼴로 찾는 줄: 물은 항목이 어느 이름표에도 없을 때만 본다
const LOOKS = {
  서류: /(?:학생증|신분증|증명서|신청서|사본).{0,16}(?:지참|제시|인증|제출|첨부)/,
  문의: /\b0\d{1,2}\s?-\s?\d{3,4}\s?-\s?\d{4}|@[\w-]+\./,
  장소: /[가-힣]{1,8}(?:관|센터|동)\s*(?:지하\s*)?\d+\s*(?:층|호)/,
  자격: /(?:평점|평균평점|성적).{0,20}이상/,
};
// 이름표가 달라도 이런 값이 든 줄이면 물은 것에 답한 줄이다('운영 방법: 팀원 3~6명으로 구성', '예선 제출: … 보고서, 서약서 및 발표영상 제출')
const PAPER_LIST =
  /(?:신청서|신청원|지원서|보고서|계획서|서약서|동의서|증명서|추천서|확인서|소개서|이력서|사본|등본|초본|성적표|영상|소스\s?코드|발표\s?자료)[^.\n,]{0,12}(?:,|\s및|[와과]\s|·)[^.\n]{1,60}(?:제출|첨부|업로드)/;
const INSIDE = {
  서류: PAPER_LIST,
  학점: /\d+\s*학점/,
  인원: /\d+\s*(?:명|팀)/,
  혜택: /\d[\d,]*\s*(?:만|천|억)?\s*원/,
  비용: /\d[\d,]*\s*(?:만|천|억)?\s*원/,
};
// 날짜로 시작하는 값, 그리고 물은 때가 아니라 곁다리인 단계의 이름
const STARTS_DATE = /^[~(\s]*(?:20\d\d\s*[.년]|'?\d{2}\s*\.\s*\d|\d{1,2}\s*[.월\/]\s*\d{1,2}|매주|매월|상시)/;
const SIDE_STEP = [/결과|발표|통보|합격|선정/, /확인|조회|오픈/, /납부|환불|반환/, /검토|심사|면접/, /폐강/, /부여|발급|배부/, /성적/, /결제|지급/];
const sideStep = (r, q) => SIDE_STEP.some(re => re.test((r.name || '') + ' ' + String(r.v || '').slice(0, 8)) && !re.test(q));
const APPLY = /신청|접수|제출|지원|응모/;
const ASK_NOW = /지금|아직|이제|현재|(?:신청|접수|제출|지원|응모)(?:해도|하면|할\s*수|이|은)?\s*(?:돼|되나|되는|될까|가능|있어|있나)/;
const MARKED = /\((?:신청 중|신청 예정|오늘 마감|마감|진행 중)/;
// 이름 대신 값의 꼴로 알아보는 항목: [항목, 보여 줄 이름, 값의 꼴]
const VALUE_KIND = [
  ['학점', '신청 학점', /^(?:약\s*)?\d+(?:\.\d+)?\s*학점/],
  ['인원', '인원', /^(?:약\s*)?\d+(?:\s*[~\-–]\s*\d+)?\s*(?:명|팀|인)(?![가-힣])/],
  ['비용', '비용', /^(?:약\s*)?\d[\d,]*\s*(?:만|천)?\s*원/],
];
// 질문에서 뜻이 있는 낱말만 고른다. 공지 줄에 같은 말이 있는지 견줄 때 쓴다
const PLAIN_WORD =
  /^(?:언제|어디|어떻게|무엇|얼마|신청|기간|기한|마감|방법|공지|안내|학기|학년도|일반공지|학사공지|행사공지|장학공지|기준|지금|현재|아직|오늘|내일|이번|다음|있어|있나|있는|하려면|하려는|알려줘|알려|되나|해야|하는|같은|대한|관련|학교|학생|우리|이거|정도|경우|때문|확인|가능|제출|접수|지원|참여|참가|일정|날짜|시간|내용|무슨|어떤|그거|수강|몇시|며칠|제일|가장|정확|혹시|그럼)$/;
const askWords = q => [
  ...new Set(
    String(q)
      .replace(/[^가-힣A-Za-z0-9\s]/g, ' ')
      .split(/\s+/)
      .map(w =>
        w.length > 2
          ? w
              .replace(/(?<=[가-힣]{2})(?:하려면|하려고|하는데|했는데|하는|하면|하고|한)$/, '')
              .replace(
                /(?:에서는|에서도|으로는|이라도|이랑|에서|에게|한테|부터|까지|으로|하고|이나|라도|처럼|보다|마다|밖에|은|는|이|가|을|를|에|의|도|로|와|과|랑|만)$/,
                '',
              )
          : w,
      )
      .filter(w => w.length >= 2 && !/^\d+[가-힣]?$/.test(w) && !PLAIN_WORD.test(w)),
  ),
];
const daysIn = v =>
  [
    ...String(v)
      .replace(/20\d\d\s*[.년\-]\s*/g, '')
      .matchAll(/(\d{1,2})\s*[.월\/]\s*(\d{1,2})/g),
  ].map(m => +m[1] + '/' + +m[2]);
// '…로 전화주시거나'처럼 말이 끝나지 않은 줄은 발췌에서 바로 다음 줄을 이어 붙인다
const OPEN_END = /(?:,|거나|하고|하며|하여|하되|및|또는|이며|으며|[가-힣]면|[가-힣](?:은|는|을|를|의))…?$/;
function carryOn(v, lines) {
  const last = v.split('\n').at(-1).replace(/…$/, ''),
    own = squash(last);
  if (own.length < 8 || !OPEN_END.test(last)) return v;
  const at = lines.findIndex(l => squash(l).endsWith(own)),
    next = at >= 0 ? unmark(lines[at + 1] || '') : '';
  if (!next || headingOnly(next) || fieldsOf(next).length || next.length > 140) return v;
  const all = v.replace(/…$/, '') + ' ' + next;
  return /\)$/.test(all) && all.split(')').length > all.split('(').length ? all.slice(0, -1) : all;
}
// '제출서류 신청원 1부'처럼 이름표 뒤에 쌍점이 없는 줄
const bareLabel = v => {
  const m = v.match(/^([가-힣]{2,4}(?:서류|방법|자격|대상|기간|기한|장소))\s+(?=[가-힣A-Z0-9'‘「(])(.{4,})$/s),
    g = m && keyOf(m[1]);
  return g && valid(g.k, m[2], m[2], false) ? { k: g.k, name: g.name, v: m[2] } : null;
};
const PAPER_LINE = /^[가-힣 ]{0,10}(?:증명서|신청서|신청원|지원서|동의서|계획서|확인서|추천서|내역서)\s*[:：]/;
const PAPER_IN = /(?:신청서|신청원|지원서|증명서|동의서|계획서|확인서|추천서|신분증|사본).{0,40}(?:제출|지참|첨부|업로드)/;
const HOW_LINE = /(?:이메일|메일|방문|우편|온라인|인터넷|홈페이지|시스템|링크|구글\s?폼|QR|전화|사무실|행정실).{0,24}(?:제출|접수|신청)/;
// '단, 신입생 및 편입생,'처럼 쉼표로 끝난 줄은 다음 줄과 한 문장이다
const wholeLines = list =>
  list.reduce((out, s) => {
    if (out.length && /,$/.test(out.at(-1))) out[out.length - 1] += ' ' + s;
    else out.push(s);
    return out;
  }, []);
const NOTE = /^(?:확인 필요|날짜 확인|참고)$/;
const sameDays = v =>
  [
    ...String(v)
      .replace(/20\d\d\s*[.년\-]\s*/g, '')
      .matchAll(/(\d{1,2})\s*[.월\/]\s*(\d{1,2})/g),
  ]
    .map(m => +m[1] + '/' + +m[2])
    .join();
// 한 공지가 여러 단계로 나뉠 때의 단계 이름, 그리고 발췌에서 그 줄이 든 묶음의 소제목('나. 예선 제출')
const STEP = /예선|본선|결선|결승|시상|발대식|해단식|수료식/;
function headOver(lines, v) {
  const own = squash(String(v).split('\n')[0]).slice(0, 24);
  let i = own ? lines.findIndex(l => squash(l).includes(own)) : -1;
  while (--i >= 0 && lines[i].trim()) if (!fieldsOf(lines[i]).length && lines[i].trim().length <= 26) return squash(lines[i]);
  return '';
}
// 답 코드가 단계의 날짜를 한 문장으로 말한 꼴. 화면에는 이름과 날짜 한 줄로 보인다
const SAID_DATE =
  /^\d+월 \d+일\(.\) 기준, ‘.+’ 공지에 적힌 ([^:]{1,30}): (.+?)\. (?:(이미 지났어요)|(아직 시작 전이에요)|(아직 그 날짜 전이에요)|(오늘이 마감일이에요)|(아직 마감 전이에요)|(오늘이에요)|(지금 그 기간이에요))\.$/;
const SAID_STATE = ['지남', '시작 전', '예정', '오늘 마감', '마감 전', '오늘', '진행 중'];
/** '…공지에 적힌 예선 제출: 1월 10일(일) 23:59까지. 아직 마감 전이에요.'와 '[예선 제출] 2027. 1. 10. …'처럼 같은 날짜가 문장과 줄에 거듭 나오면 줄 하나로 합친다 */
function mergeSaidDate(head, rows) {
  const at = head.findIndex(x => SAID_DATE.test(x));
  if (at < 0) return false;
  const m = head[at].match(SAID_DATE),
    state = SAID_STATE[m.slice(3).findIndex(Boolean)],
    v = m[2] + ' (' + state + ')',
    i = rows.findIndex(r => sameDays(r.v.split('\n')[0]) === sameDays(m[2]) && (SAME[r.k] === '때' || !r.k));
  head.splice(at, 1);
  const old = i >= 0 ? rows.splice(i, 1)[0] : null,
    more = old ? old.v.split('\n').slice(1) : [];
  rows.unshift({ k: old?.k || '일시', name: old?.name || m[1], v: [v, ...more].join('\n') });
  return true;
}
// 엔진이 준 답 조각을 항목으로 나눈다. 이어 붙은 소제목을 풀고, 같은 말을 한 번만 남기고, 물은 항목을 앞에 둔다.
// 표의 머리줄('구분 | 평가항목 | 배점'). 아래 줄마다 이름과 값이 있으니 따로 보이지 않는다.
// '납부장소 | 모든 은행'처럼 이름과 값이 나란한 줄은 머리줄이 아니다
const TABLE_ROW = /^[^\d|:：]{1,12}(?:\s\|\s[^\d|:：]{1,12})+$/,
  TABLE_ROW_AT_END = /(?<=[가-힣)\]])\s[^\s\d|:：]{1,8}(?:\s\|\s[^\s\d|:：]{1,8})+$/,
  HEAD_CELL = /^(?:구분|항목|분류|번호|순번|비고)$/,
  HEAD_NEXT =
    /^(?:세부)?(?:내용|배점|점수|연락처|전화번호|이메일|(?:추진)?일정|기간|일시|날짜|시간|장소|대상|인원|금액|학점|(?:교)?과목명?|담당(?:교수|자|부서)|학과|학부|부서|이름|성명)$/;
const tableHead = x => {
  const cells = TABLE_ROW.test(x) ? x.split(' | ').map(squash) : [],
    next = cells.filter(c => HEAD_NEXT.test(c)).length;
  return cells.length > 1 && (HEAD_CELL.test(cells[0]) || HEAD_CELL.test(cells.at(-1)) || next === cells.length);
};
// about는 보던 공지에 이어 물은 답이라 물은 것만 들어 있다. 다른 줄을 더하지 않고 온 차례 그대로 둔다.
function answerRows(q, parts, one, quote, title = '', about = false) {
  const head = [],
    notes = [],
    rows = [];
  const loose = [];
  const heading = x => !about && headingOnly(x);
  /** '유형1(방문) 장학금'에서 이름 앞에 붙은 구분 */
  const kindOf = (tag, name) => {
    const t = unmark(tag).trim();
    return name && t.length > name.length + 1 && t.endsWith(name) && /[)\d]\s*$/.test(t.slice(0, -name.length))
      ? t.slice(0, -name.length).trim()
      : '';
  };
  const put = (k, name, raw, pre = '') => {
    let v = tidyValue(raw, 420),
      later = '';
    if (/^(?:구분|내용|비고|항목|순번|번호|일자)$/.test(name) && v.length < 40) return;
    if (/^(?:구분|내용|비고|항목|순번|번호|일자|일정)$/.test(squash(v))) return;
    const bare = !k && !name && bareLabel(v);
    if (bare) ({ k, name, v } = bare);
    if (k === '방법' && PAPER_LINE.test(v)) {
      k = '서류';
      name = '제출 서류';
    }
    // 답 코드가 신청 상태를 붙인 줄('9월 1일 ~ 9월 5일 (신청 중 · D-3)')은 이름이 무엇이든 기간이다
    if (!k && DATE.test(v) && /\((?:신청 중|신청 예정|오늘 마감|마감|진행 중|지남)/.test(v)) k = '기간';
    if ((k === '기간' || k === '일시') && !DATE.test(v) && !/상시|수시|매주|매월|선착순|소진|추후|미정/.test(v)) {
      k = '';
      name = '';
    }
    // 기간 줄 뒤에 다른 문장이 이어 붙었으면 줄을 나누고, 길면 기간만 남긴다
    if ((k === '기간' || k === '일시') && (v.length > 60 || /\s[가-힣]{2,4}(?:서류|방법|자격|대상|장소)\s/.test(v))) {
      const m = v.match(
        /^(?:[~\s]*(?:20\d\d\s*[.년]\s*)?\d{1,2}\s*[.월\/]\s*\d{1,2}\s*[.일]?\s*(?:\([^)]{1,4}\))?\s*(?:(?:오전|오후)?\s*\d{1,2}(?::\d{2}|시)(?:\s*\d{1,2}분)?)?\s*(?:부터|까지)?[~\-–,·\s]*){1,4}(?:\([^)]{1,60}\))?/,
      );
      if (m && m[0].trim().length > 8) {
        const more = v.slice(m[0].length).trim();
        v = m[0].replace(/[~\-–,·\s]+$/, '');
        if (more.length > 1 && more.length <= 95) {
          if (DATE.test(more) || more.length < 16) v += '\n' + more;
          else later = more;
        }
      }
    }
    const a = squash(v);
    if (!a) return;
    for (const r of rows) {
      const b = squash(r.v);
      if (b.includes(a)) return;
      if (a.startsWith(b) && b.length > 8) {
        let i = 0,
          j = 0;
        while (j < b.length) {
          if (!/\s/.test(v[i])) j++;
          i++;
        }
        const more = tidyValue(v.slice(i), 420);
        if (more) r.v += '\n' + more;
        return;
      }
    }
    if (k === '기간' || k === '일시') {
      const d = sameDays(v.split('\n')[0]);
      if (d && rows.some(r => (r.k === '기간' || r.k === '일시') && sameDays(r.v.split('\n')[0]) === d)) return;
    }
    const same = k && rows.find(r => r.k === k && r.name === name);
    if (same) {
      if (!join2(same, { pre, v })) same.v += '\n' + v;
    } else rows.push({ k, name, v, pre });
    if (later && !rows.some(r => squash(r.v).includes(squash(later)))) rows.push(bareLabel(later) || { k: '', name: '', v: later });
  };
  // 표의 한 줄이 '[구분] 9/1 오전 변경 건 [내용] 9/1 13:00'으로 나뉘어 오면 구분을 이름으로 삼아 한 줄로 둔다
  const both = [];
  for (const p of parts) {
    const last = both.at(-1);
    if (p.tag === '내용' && last?.tag === '구분' && String(last.text).trim().length <= 30)
      both[both.length - 1] = { tag: String(last.text).trim(), text: p.text };
    else both.push(p);
  }
  for (const p of both) {
    const tag = String(p.tag || '').trim(),
      text = undouble(String(p.text || '').trim());
    if (!text) continue;
    if (tag === '그 밖의 내용') {
      loose.push(...text.split(/\n|\s+\/\s+(?!\d{3,4}(?!\d|-|\s*(?:학번|학년도|년)))(?=\S)/));
      continue;
    }
    if (/^(?:확인 안 됨|공지 아직 없음|다른 회차|오래된 공지)$/.test(tag)) {
      head.unshift(text); // 못 찾았다거나 아직 올라오지 않았다는 말은 가까운 공지의 내용보다 먼저 보인다
      continue;
    }
    if (!tag) {
      head.push(text);
      continue;
    }
    if (NOTE.test(tag)) {
      notes.push(text);
      continue;
    }
    if (tag === '시상 내역') {
      // 상 이름마다 상금을 적은 줄은 나누지 않는다('대상: 1팀, 상금 200만원'의 대상은 신청 대상이 아니다)
      rows.push({ k: '혜택', name: tag, v: text.split(/\s+\/\s+/).join('\n'), pre: '' });
      continue;
    }
    if (/^첨부/.test(tag)) {
      put('첨부', tag, text);
      continue;
    }
    // 태그가 '방법 인터넷신청'처럼 이름 뒤에 말이 더 붙은 꼴이면 뒤엣것을 내용으로 옮긴다
    const two = text.split(/\n|\s+\/\s+/).filter(x => fieldsOf(x).length).length > 1 ? null : pairOf(tag, text);
    if (two) {
      for (const o of two) put(o.k, o.name, o.v);
      continue;
    }
    let f = keyOf(tag.replace(/\s*(?:구\s?분|비\s?고|내용)$/, '')),
      lead = '';
    if (!f) {
      const t = unmark(tag).split(/\s+/);
      for (let n = t.length - 1; n >= 1; n--) {
        const g = keyOf(t.slice(0, n).join(' '));
        if (g && /^(?:확인|조회|결과|발표|통보|공개|오픈)$/.test(t[n])) break; // '시험일정 확인'은 시험 일정이 아니라 확인하는 날이다
        if (g) {
          f = g;
          lead = t.slice(n).join(' ') + ': ';
          break;
        }
      }
    }
    let inner = false,
      k = f?.k || '',
      name = f?.name || lastPiece(unmark(tag)).trim() || tag;
    const lines = text.split(/\n|\s+\/\s+(?!\d{3,4}(?!\d|-|\s*(?:학번|학년도|년)))(?=\S)/),
      segs = lines
        .filter((x, i) => i + 1 === lines.length || !tableHead(x))
        .map((x, i, all) => (i + 1 === all.length ? x : x.replace(TABLE_ROW_AT_END, m => (tableHead(m.trim()) ? '' : m))))
        .flatMap(x => cutLine(x));
    let table = lines.length > 1 && tableHead(lines[0]); // 머리줄을 뺀 표의 이름은 이름표 없는 첫 줄에 붙인다
    if (!f && /(?:신청|접수|모집|마감|제출|응모|공모)$/.test(squash(tag)) && /^[~\s]*(?:20\d\d|\d{1,2}\s*[.월\/]\s*\d)/.test(text)) {
      k = '기간';
      name = unmark(tag);
    }
    const cutOff = s => /(?:아래|다음)[과와]\s?같이(?:\s?[가-힣]{0,12})?[.…]?$/.test(s) && !DATE.test(s);
    const before = rows.length;
    segs.forEach((seg, i) => {
      if (segs.length > 1 && cutOff(seg)) return;
      // '신청서류 / 등록 신청서 / 명부'처럼 조각 안에 소제목이 또 있으면 그 뒤는 그 항목이다
      if (segs.length > i + 1 && headingOnly(seg)) {
        const g = keyOf(seg);
        if (g) {
          k = g.k;
          name = g.name;
          lead = '';
          f = null;
          inner = true;
        }
        if (g || !about) return;
      }
      const bare = seg.match(/^(?:내용|개요|목적|취지|배경|안내)\s*[:：]\s*(.{6,})$/);
      if (bare && !i) {
        put('', '', bare[1]);
        k = '';
        name = '';
        return;
      }
      if (i && PAPER_LINE.test(seg)) {
        put('서류', '제출 서류', seg);
        k = '';
        name = '';
        return;
      }
      const own = seg.length > 6 ? fieldsOf(seg) : [];
      if (own.length && !(i === 0 && f && own[0].k === f.k)) {
        for (const o of own) put(o.k, o.name, o.v, o.pre);
        if (!i && !table) {
          k = '';
          name = '';
        }
        return;
      }
      const v = i === 0 && own.length ? own[0].v : (i ? '' : lead) + seg,
        pre = own[0]?.pre || (i ? '' : f?.pre || kindOf(tag, name)) || '';
      if (!i) table = false;
      if (inner || (i && (table || rows.length === before))) {
        inner = table = false;
        if (!heading(v)) put(k, name === '공지 내용' ? '' : name, v, pre);
      } else if (i && rows.length && !heading(seg)) {
        const last = rows.at(-1),
          a = squash(v);
        if (!rows.some(r => squash(r.v).includes(a))) last.v += '\n' + tidyValue(v, 420);
      } else if (!heading(v) || (rows.length === 0 && segs.length === 1)) put(k, name === '공지 내용' ? '' : name, v, pre);
    });
  }
  for (const r of rows)
    if (r.k && !r.many && r.pre && KIND.test(r.pre) && r.pre.length <= 6 && !r.name.startsWith(r.pre)) r.name = r.pre + ' ' + r.name;
  const opener = x => /^‘[^’]+’ ?(?:공지)?(?:에서 확인한 내용이에요|를 찾았어요)\.$/.test(x);
  if (about)
    return { head: head.filter(x => !rows.length || !opener(x)), rows, notes: [...new Set(notes)], missing: '', absent: '', asked: rows.length };
  // 질문에 나온 차례대로 물은 항목을 적는다
  const want = ASKED.map(([k, re]) => [k, q.search(re)])
    .filter(([, at]) => at >= 0)
    .sort((a, b) => a[1] - b[1])
    .map(([k]) => k);
  const days = daysIn(q);
  if (!want.length && days.length) want.push('기간'); // '12월 9일에 나온다던데 그대로야?'
  if (want.includes('제출처') && !want.includes('방법')) want.push('방법');
  // '어디서 신청해?', '신청은 어디서 해?'는 신청하는 곳을, '주최 기관이 어디야?'는 기관을 물은 것이지 행사 장소를 물은 것이 아니다.
  // 무엇을 물었는지 확실하지 않으면 물은 항목으로 치지 않는다(맞는 답 위에 '장소는 찾지 못했어요'를 붙이지 않는다)
  if (want.includes('장소') && !/장소|위치/.test(q) && (want.includes('제출처') || WHERE_DESK.test(q) || WHERE_ORG.test(q))) {
    want.splice(want.indexOf('장소'), 1);
    if (WHERE_DESK.test(q) && !WHERE_ORG.test(q) && !want.includes('방법')) want.push('방법');
  }
  // '얼마나 걸려', '성적이 얼마 이상'의 '얼마'는 돈을 물은 것이 아니다
  if (!MONEY_NOUN.test(q) && /얼마/.test(q) && NOT_MONEY.test(q))
    for (const k of ['혜택', '비용']) if (want.includes(k)) want.splice(want.indexOf(k), 1);
  const asksTime = want.some(k => SAME[k] === '때');
  // '[최대] 18학점'처럼 이름만으로는 항목을 알 수 없는 조각은 값의 꼴로 알아본다. 물은 값이 맨 앞에 온다
  for (const [k, name, re] of VALUE_KIND)
    if (want.includes(k) && !rows.some(r => r.k === k))
      for (const r of rows)
        if (!r.k && r.name.includes(k) && /\d/.test(r.v)) r.k = k;
        else if (!r.k && r.name && r.name.length <= 8 && re.test(r.v)) Object.assign(r, { k, name, v: r.name + ' ' + r.v });
  const words = askWords(q),
    known = squash(title),
    apart = words.filter(w => !known.includes(w)); // 공지 제목에 있는 낱말은 그 공지의 줄을 가리는 데 도움이 안 된다
  const sum = (list, x) => list.reduce((n, w) => n + (x.includes(w) ? Math.min(w.length, 5) : 0), 0);
  const sameDay = t => days.length > 0 && daysIn(t).some(d => days.includes(d));
  const fit = t => sum(words, squash(t)) + (sameDay(t) ? 4 : 0);
  const answers = k => FILLS[k] || (SAME[k] ? Object.keys(SAME).filter(x => SAME[x] === SAME[k]) : [k]);
  // '개설과목 확인 메뉴'는 신청 방법이 아니다. 신청하는 법을 물었으면 신청을 적은 줄만 답으로 친다
  const serves = (k, r) =>
    answers(k).includes(r.k) &&
    !(k === '방법' && r.k === '방법' && APPLY.test(q) && /메뉴|확인|조회|링크|사이트|홈페이지/.test(r.name) && !APPLY.test(r.name + r.v));
  const has = k => (k ? rows.some(r => serves(k, r)) : want.some(w => rows.some(r => serves(w, r))));
  // 때를 물었으면 '운영일'처럼 이름표가 낯설어도 날짜로 시작하는 줄이 답이다. 결과 발표나 납부처럼 묻지 않은 단계는 뺀다
  if (asksTime) for (const r of rows) if (!r.k && (STARTS_DATE.test(r.v) ? !sideStep(r, q) : DATE.test(r.v) && fit(r.name + r.v) >= 3)) r.k = '일시';
  // 물은 항목이 답에 없으면 같은 공지 발췌에서 그 항목만 찾아 더한다
  let missing = '';
  const quoted = String(quote || '').split('\n'),
    lines = quoted.concat(loose);
  if (one && want.length && (want.some(k => !has(k)) || want.includes('학점'))) {
    const found = noticeRows(quote || '', { max: 14 }),
      rest = wholeLines(found.rest).map(x => tidyValue(x, 200));
    for (const f of loose.flatMap(x => fieldsOf(x)))
      if (!found.rows.some(r => squash(r.v).includes(squash(f.v)) || squash(f.v).includes(squash(r.v)))) found.rows.push({ ...f });
    // 찾은 줄이 다른 칸 뒤에 붙어 있거나 이름 없이 들어 있으면 그쪽에서는 뺀다
    const pull = texts => {
      for (let i = rows.length - 1; i >= 0; i--) {
        if (want.includes(rows[i].k)) continue;
        const left = rows[i].v.split('\n').filter(l => !texts.some(t => squash(t).includes(squash(l))));
        if (left.length) rows[i].v = left.join('\n');
        else rows.splice(i, 1);
      }
    };
    const add = list => {
      pull(list.map(r => r.v));
      rows.push(...list);
    };
    for (const k of want) {
      if (has(k)) continue;
      const own = found.rows.filter(r => serves(k, r));
      add(
        own
          .filter(r => r.k === k)
          .concat(own.filter(r => r.k !== k))
          .slice(0, 2),
      );
      if (has(k) || (LOOKS[k] && rows.some(r => INSIDE[k]?.test(r.v)))) continue;
      if (k === '방법') {
        const x = rest.concat(loose).find(l => HOW_LINE.test(l) && !headingOnly(l));
        if (x) add([{ k, name: /제출/.test(x) ? '제출 방법' : '신청 방법', v: tidyValue(x, 200) }]);
      } else if (SAME[k] === '때') {
        // 이름표가 없는 줄이라도 날짜가 있고 질문 낱말이 들었으면 답이다
        const x = [...new Set(lines)].filter(l => DATE.test(l) && !headingOnly(l) && fit(l) >= 3).sort((a, b) => fit(b) - fit(a))[0];
        if (x) add([{ k, name: '', v: carryOn(tidyValue(x, 200), lines) }]);
      } else if (LOOKS[k]) {
        const at = rows.filter(r => !r.k && LOOKS[k].test(r.v)).sort((a, b) => fit(b.name + b.v) - fit(a.name + a.v))[0];
        if (at) {
          at.k = k;
          continue;
        }
        const x = lines.filter(l => LOOKS[k].test(l) && !headingOnly(l)).sort((a, b) => fit(b) - fit(a))[0],
          f = x && fieldsOf(x)[0];
        if (x) add([{ k, name: f?.name || '', v: f?.v || tidyValue(x, 200) }]);
      } else if (INSIDE[k] && !rows.some(r => INSIDE[k].test(r.v))) {
        const x = lines.filter(l => INSIDE[k].test(l) && !headingOnly(l) && sum(words, squash(l)) >= 2).sort((a, b) => fit(b) - fit(a))[0],
          m = x && unmark(x).match(/^([가-힣][가-힣 ]{1,11}?)\s*[:：]\s*(.{4,})$/);
        if (x) add([{ k, name: m ? m[1] : '', v: tidyValue(m ? m[2] : x, 200) }]);
      }
    }
    if (want.includes('학점')) {
      const r = rows.find(r => r.k === '학점'),
        x = rest
          .filter(l => /\d+\s*학점/.test(l) && /까지|최대|이내|가능|초과/.test(l) && /[가-힣]{4}/.test(l))
          .filter(l => !r || !squash(r.name + r.v).includes(squash(l).replace(/[:：]/g, '')))
          .slice(0, 2);
      pull(x);
      if (r) r.v = [r.v, ...x].join('\n');
      else if (x.length) add([{ k: '학점', name: '신청 학점', v: x.join('\n') }]);
    }
    // '신청서와 성적증명서를 이메일로 제출'처럼 방법 줄에 서류가 적혀 있으면 그 줄이 답이다
    if (!has('서류') && want.includes('서류') && rows.some(r => r.k === '방법' && PAPER_IN.test(r.v))) want.push('방법');
    if (!has() && !rows.some(r => !r.k && r.v.length > 5)) missing = want.find(k => !/기간|일시/.test(k)) || '';
  }
  // 질문에 적은 날짜가 답 줄에 없으면 그 날짜를 적은 줄을 찾아 맨 앞에 둔다
  if (one && asksTime && days.length && !rows.some(r => sameDay(r.v))) {
    const x = [...new Set(lines)].filter(l => sameDay(l) && !headingOnly(l) && sum(words, squash(l)) >= 2).sort((a, b) => fit(b) - fit(a))[0];
    if (x) rows.unshift({ k: '일시', name: '', v: carryOn(tidyValue(x, 200), lines), day: true });
  }
  // 언제까지인지 물은 공지에 신청 방법이 적혀 있으면 기간 다음에 둔다. '본선 언제야'처럼 단계를 물었으면 그 단계의 방법일 때만 둔다
  if (one && want.length && want.every(k => SAME[k] === '때') && has() && !rows.some(r => r.k === '방법')) {
    const how = noticeRows(quote || '', { max: 14 }).rows.find(r => r.k === '방법'),
      step = q.match(STEP)?.[0];
    if (how && (!step || headOver(quoted, how.v).includes(step)) && !rows.some(r => squash(r.v).includes(squash(how.v)))) rows.push({ ...how });
  }
  if (one && !rows.length && quote) for (const v of plainLines(noticeRows(quote).rest, '', 2)) rows.push({ k: '', name: '', v });
  for (const r of rows) r.v = carryOn(r.v, lines);
  // 뒤가 잘린 '… 다음과 같이' 문장은 다른 항목이 있으면 뺀다
  for (let i = rows.length - 1; i >= 0 && rows.length > 1; i--) {
    const v = rows[i].v.replace(/(?:^|(?<=[.!?\n])\s*)[^.!?\n]*(?:아래|다음)[과와]\s?같이(?:\s?[가-힣]{0,12})?[.…]?$/, '').trim();
    if (v) rows[i].v = v;
    else rows.splice(i, 1);
  }
  // '최대 18학점'처럼 다른 항목의 글에 이름째 들어 있는 항목은 빼고 긴 쪽만 남긴다
  for (let i = rows.length - 1; i >= 0; i--) {
    const own = squash(rows[i].name) + squash(rows[i].v);
    if (rows.some((x, j) => j !== i && squash(x.v).length > own.length && squash(x.v).includes(own))) rows.splice(i, 1);
  }
  /* 차례: 물은 항목마다 한 줄씩 질문 순서대로 → 때를 물었으면 나머지 때(셋까지) → 질문 낱말이 든 줄 → 방법과 기간 → 그 밖의 줄
   * 때가 여럿이면 질문에만 있는 낱말이 이름에 든 줄 → (신청을 물었으면) 신청 상태가 붙은 줄 → 답 코드가 준 차례. 묻지 않은 단계는 뒤로 */
  const sorted = [],
    left = rows.slice(),
    take = r => r && sorted.push(...left.splice(left.indexOf(r), 1));
  const nowQ = APPLY.test(q) && ASK_NOW.test(q); // '14일부터라던데 지금 신청해도 돼?'는 신청 상태가 먼저다
  const lateness = r =>
    (r.day && !nowQ ? -8 : 0) +
    (!(r.day && nowQ) && sum(apart, squash(r.name || r.v.split('\n')[0])) >= 2 ? -4 : 0) +
    (sideStep(r, q) ? 4 : 0) +
    (APPLY.test(q) ? (MARKED.test(r.v) ? -2 : r.k === '기간' ? -1 : 0) : 0);
  const times = () => left.filter(r => SAME[r.k] === '때').sort((a, b) => lateness(a) - lateness(b));
  const inside = k => INSIDE[k] && left.filter(r => INSIDE[k].test(r.v)).sort((a, b) => fit(b.name + b.v) - fit(a.name + a.v))[0];
  const groups = new Set();
  let absent = '';
  for (const k of want) {
    const g = SAME[k] || k;
    if (groups.has(g)) continue;
    groups.add(g);
    if (g === '때') {
      take(times()[0]);
      continue;
    }
    const shown = sorted.some(r => serves(k, r) || INSIDE[k]?.test(r.v)),
      r = left.find(r => r.k === k && serves(k, r)) || (shown ? null : left.find(r => serves(k, r)) || inside(k));
    take(r);
    if (!r && !shown) absent = absent || k;
  }
  // 질문에만 있는 낱말이 든 줄을 찾았으면 그런 줄만 하나 더, 아니면 다른 때도 둘까지 보여 준다
  const when = sorted.find(r => SAME[r.k] === '때'),
    sure = when && lateness(when) <= -4;
  if (asksTime)
    for (const r of times()
      .filter(r => lateness(r) < (sure ? -3 : 4))
      .slice(0, sure ? 1 : 2))
      take(r);
  for (const r of left.filter(r => !r.k && !(asksTime && sideStep(r, q)) && fit(r.name + r.v) >= 3).slice(0, 1)) take(r);
  const direct = sorted.length;
  if (want.length && want.every(k => SAME[k] === '때')) take(left.find(r => r.k === '방법'));
  const rank = r => (want.some(k => serves(k, r)) && lateness(r) < 4 ? 0 : SAME[r.k] === '때' ? 1 : 2);
  // 상금을 물었는데 다른 혜택(사전신청 상품권)만 실려 있으면 답한 것으로 치지 않는다
  const noPrize = one && PRIZE_ASKED.test(q) && !rows.some(r => PRIZE_TOLD.test(r.name + ' ' + r.v));
  sorted.push(...left.sort((a, b) => rank(a) - rank(b)));
  return {
    head: one && rows.length ? head.filter(x => !opener(x) && !(sorted[0]?.day && /신청 기간을 찾지 못했어요\.$/.test(x))) : head,
    rows: sorted,
    notes: [...new Set(notes)],
    missing: noPrize ? '상금' : missing,
    absent,
    asked: noPrize ? 0 : direct,
  };
}
// 한 공지 안에서 1차, 2차(1회차, 2회차)로 나뉜 기간을 한 항목으로 묶는다
const ROUND = /(\d{1,2})\s*(회차|차)(?!원|시|량|이|별|수)/;
function roundPeriods(periods) {
  const g = new Map();
  for (const [label, start, end, bt, et] of periods || []) {
    const l = unmark(String(label || '').replace(/^[oO•]\s?/, '')),
      m = l.match(ROUND);
    if (!m || !start || !end) continue;
    const core = l.replace(m[0], ' ').replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
    if (/검토|실행/.test(core)) continue;
    const key = squash(core);
    if (!g.has(key)) g.set(key, { core, list: [] });
    g.get(key).list.push({ n: +m[1], unit: m[2], start, end, bt, et });
  }
  const x = [...g.values()].filter(x => new Set(x.list.map(y => y.n)).size > 1).sort((a, b) => b.list.length - a.list.length)[0];
  if (!x) return null;
  const f = keyOf(x.core);
  return { name: f?.name || (x.core.length > 1 && x.core.length <= 12 ? x.core : '회차별 기간'), list: x.list.sort((a, b) => a.n - b.n) };
}
if (typeof module !== 'undefined')
  module.exports = {
    holdDate,
    roundPeriods,
    splitAnswer,
    answerRows,
    mergeSaidDate,
    titleText,
    briefTitle,
    noticeRows,
    plainLines,
    showLines,
    cutLine,
    fieldsOf,
    keyOf,
    headingOnly,
    undouble,
    tidyValue,
    unmark,
  };

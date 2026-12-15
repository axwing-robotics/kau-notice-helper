/* 개인정보 가리기 (브라우저·Node 공용). 질문 로그 저장(agent.js)과 언어모델 전송(llm_adapter.js)이 같은 함수를 쓴다.
 *
 * 가리는 것: 주민등록번호·외국인등록번호(부분 마스킹 포함), 카드번호(15~16자리), 전화번호(점·하이픈·공백·슬래시·괄호·붙여 씀·+82·050 안심번호·한글 숫자),
 *           메일(공백·(at)·전각 포함), 계좌번호(3~4묶음 및 은행명 동반), 학번(8~10자리 이상, 하이픈·한글 숫자·전각 포함), 우편번호(문맥 동반),
 *           한글 이름(호칭 동반 및 자기소개 문맥), 영문 이름(자기소개·호칭 문맥).
 * 건드리지 않는 것: 날짜(2026-12-14, 20261215, 12월 18일 24:00), 학년도·학기, 금액(100만원, 7,500원), 공지 번호(5~7자리), 제2026-1234호.
 * 표식에 숫자가 없어서 한 번 더 가려도 값이 같다(멱등).
 *
 * 옵션
 *   keepPublic: true 이면 학교 번호(02-300-xxxx, 대표번호 02-300-0114와 부서 번호)는 가리지 않는다. 로그에는 남겨도 되는 공개 번호라서 켠다.
 *               언어모델로 나가는 질문에서는 켜지 않는다(번호 형태는 모두 가린다).
 *   max: 처리할 최대 글자 수(기본 1000). 정규식이 긴 글에서 느려지지 않게 앞부분만 처리한다.
 */
(function (root) {
  'use strict';
  const SURN = '김이박최정강조윤장임한오서신권황안송류전홍고문양손배백허유남심노하곽성차주우구민나진지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용예경봉사부가';
  const R_NAME = new RegExp('(^|[^가-힣])([' + SURN + '][가-힣]{1,2})(\\s*)(교수님?|조교님?|팀장님?|선생님?|과장님?|처장님?|원장님?|님|씨|학생|학우)', 'g');
  const R_SELF_KO1 = new RegExp('((?:(?:내|제|본인)\\s*이름(?:은|이)?|이름\\s*(?:은|이|:|：)|성명\\s*(?:은|이|:|：)?|성함\\s*(?:은|이|:|：)?|(?:^|\\s)(?:이름|성명)\\s+)\\s*)([' + SURN + '][가-힣]{1,3})(?=$|[^가-힣]|입니다|이에요|예요|인데|이고|이라|학번|전화|연락)', 'g');
  const R_SELF_KO2 = new RegExp('((?:저는|제가|본인은)\\s+(?:[가-힣A-Za-z0-9]{2,14}(?:학과|학부|전공|대학|학년|학번|학생|재학생|휴학생)\\s+)*)([' + SURN + '][가-힣]{1,2})(?=입니다|이에요|예요|인데|라고\\s*합|이라고\\s*합)', 'g');
  const NOT_NAME = /^(우리|담당|지도|학과|학부|전공|해당|센터|학생|부서|행정|인사|입학|교무|학사|총학|국제|기숙|도서|전산|장학|취업|수강|성적|졸업|휴학|복학|신청|안내|문의|본부|대학|대학원|학교|연구|산학|공과|이공|항공|한국|주임|부장|국장|실장|소장|관장|단장|그분|저분|어떤|누구|다른|하나|사무|조교|교수|팀장|과장|처장|원장|선생|직원|교직|학장|총장|이사|고객|사장|주님|하느|신입|편입|유학|복수|연계|융합|교환|방문|타대|일반|전체|우수|선발|지원|참가|합격|수상|수험|관리|책임|관계|외국|직장|미필|군필|예비)/;
  const ROLE_END = /(신입|편입|복학|휴학|재학|졸업|유학|장학|수험|대학|학부|연구|교육|훈련|실습|연수|근로|취업|교환|방문)생$|(담당|관리|신청|지원|대상|합격|수상|참가|책임|관계|발표|작성|대표)자$/;
  const isNotKoName = nm => !nm || NOT_NAME.test(nm) || ROLE_END.test(nm);

  const EN_STOP = /^(Korean|Aerospace|University|National|Student|Exchange|International|Graduate|Undergraduate|Freshman|Sophomore|Junior|Senior|Master|Bachelor|Doctor|Applying|Looking|Asking|Wondering|Interested|Notice|Helper|Scholarship|Leave|Return|Dormitory|Tuition|Course|Semester|Department|School|College|Engineering|Science|Business|Aviation)$/i;
  const isEnNameWords = s => { const ws = s.trim().split(/[\s-]+/); return ws.length >= 1 && ws.every(w => !EN_STOP.test(w)); };

  const R_STAMP_CHAIN = /^(?:19|20)\d{2}-(?:0\d|1[0-2])-(?:[0-2]\d|3[01])-(?:[01]\d|2[0-3])(?:-[0-5]\d){0,2}$/; // 2008-04-22-18, 2008-04-22-18-14-05 같은 날짜-시각 이름
  const PUBLIC_TEL = /^023000\d{3,4}$/; // 학교 번호 02-300-xxxx(대표번호 02-300-0114, 부서 번호 02-300-0025 등)
  const DEFAULT_MAX = 1000;

  // 전각 숫자·이메일 문자열만 반각 ASCII로 바꾼다(일반 문장의 전각 기호는 건드리지 않는다)
  const fwToAscii = s => s.replace(/[\uff01-\uff5e]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
  function normalizeFullwidthPII(s) {
    s = s.replace(/[-\w.+\uff01-\uff5e]+(?:@|\uff20)[-\w.\uff01-\uff5e]+/g, m => /[\uff01-\uff5e]/.test(m) ? fwToAscii(m) : m);
    s = s.replace(/[\uff10-\uff19][\uff10-\uff190-9\uff0b\uff0d\uff0e\uff08\uff09\uff0f\s\-._~()*+/]{2,}[\uff10-\uff190-9\uff0a*]/g, m => {
      const nFw = (m.match(/[\uff10-\uff19]/g) || []).length;
      return nFw >= 3 ? fwToAscii(m) : m;
    });
    return s;
  }

  // 8자리 숫자(YYYYMMDD)가 학번이 아니라 실제 날짜 표기인지 판별한다
  const ID_BEFORE = /(학번|사번|교번|수험\s*번호|아이디|\bid\b|이름|성명|내\s*번호|제\s*번호|저는|제가|본인)[\s:：=]*$/i;
  const ID_AFTER = /^\s*(학번|번(?:호|입니다|이에요|예요|이|은|\b)|입니다|이에요|예요|인데)/;
  const DATE_BEFORE = /(기준일?|날짜|기간|마감일?|시작일?|게시일?|일시|일정|오늘|현재|금일|asof|[~∼\-–])\s*$/i;
  const DATE_AFTER = /^\s*(년|월|일|부터|까지|이전|이후|기준|현재|마감|시작|접수|신청|공지|게시|[~∼\-–])/;
  function isDate8(d8, before, after) {
    const y = +d8.slice(0, 4), m = +d8.slice(4, 6), d = +d8.slice(6, 8);
    if (y < 1990 || y > 2039 || m < 1 || m > 12 || d < 1) return false;
    const maxD = new Date(Date.UTC(y, m, 0)).getUTCDate();
    if (d > maxD) return false;
    if (ID_BEFORE.test(before) || ID_AFTER.test(after)) return false;
    if (DATE_BEFORE.test(before) || DATE_AFTER.test(after)) return true;
    return y >= 2026 && y <= 2035;
  }

  const KO_DIG = '공영일이삼사오육륙칠팔구';
  const R_KO_PHONE = new RegExp('(?:(?:공|영)\\s*일\\s*[공영일육륙칠팔구][-._~\\s/]*[0-9' + KO_DIG + ']{3,4}[-._~\\s/]*[0-9' + KO_DIG + ']{4}|01[016789][-._~\\s/]*(?:[' + KO_DIG + ']{3,4}[-._~\\s/]*[0-9' + KO_DIG + ']{4}|\\d{3,4}[-._~\\s/]*[' + KO_DIG + ']{4}))', 'g');
  const R_KO_SID = new RegExp('(?:이공|일구)[0-9' + KO_DIG + ']{6,8}|[' + KO_DIG + ']{8,11}', 'g');

  function maskPII(q, opt) {
    opt = opt || {};
    const max = opt.max == null ? DEFAULT_MAX : opt.max;
    let s = String(q == null ? '' : q).slice(0, max);
    // 복사·붙여넣기 때 끼어드는 방향 제어 문자와 폭 없는 공백을 정리한다(U+FEFF는 data_loader 경계라 건드리지 않는다)
    s = s.replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069]/g, '');
    s = normalizeFullwidthPII(s);

    // 1. 한글 발음 전화번호·학번
    s = s.replace(R_KO_PHONE, '[전화]');
    s = s.replace(R_KO_SID, '[학번]');

    // 2. 주민등록번호·외국인등록번호 (뒷자리 부분 * 마스킹 포함)
    s = s.replace(/(?<!\d)\d{6}(?:\s*[-~_]\s*[1-8][\d*]{6}|\s*[1-8]\d{6})(?!\d)/g, '[주민번호]');

    // 3. 카드번호 (16자리 4-4-4-4, 중간 * 마스킹, AMEX 15자리 4-6-5)
    s = s.replace(/(?<!\d)\d{4}(?:[-.\s_]\d{4}|[-.\s_]\*{4}){2}[-.\s_]\d{4}(?!\d)/g, '[카드]');
    s = s.replace(/(?<!\d)\d{4}[-.\s]?\d{4}[-.\s]?\d{4}[-.\s]?\d{4}(?!\d)/g, '[카드]');
    s = s.replace(/(?<!\d)3[47]\d{2}[-.\s]?\d{6}[-.\s]?\d{5}(?!\d)/g, '[카드]');

    // 4. 전화번호 (+82, 82-, 0082, 괄호 지역번호, 050 안심번호, 점·하이픈·공백·슬래시·물결·붙여 씀)
    s = s.replace(/(?<!\d)(?:(?:\+|00)?82[-.\s/_~]?(?:\(0\))?\(?0?(?:1[016789]|2|[3-6][1-5]|70|80|50\d)\)?|\(?(?:01[016789]|02|0[3-6][1-5]|070|080|050\d)\)?)[-.\s)/_~]*\d{3,4}[-.\s/_~]*\d{4}(?!\d)/g,
      m => (opt.keepPublic && PUBLIC_TEL.test(m.replace(/\D/g, ''))) ? m : '[전화]');

    // 5. 이메일 (표준, @ 앞뒤 공백, (at)·[at] 변형, ReDoS 방지 단어 경계)
    s = s.replace(/(?<![\w.+-])[\w.+-]{1,64}(?:@|\s+@\s+|\s*(?:\(at\)|\[at\])\s*)[\w-]{1,63}(?:\.[\w-]{2,24})+/gi, '[메일]');

    // 6. 계좌번호 (3~4묶음 하이픈, 기업·구형 4묶음, 은행명·'계좌' 문맥 동반 공백·2묶음)
    s = s.replace(/(?<!\d)\d{3,6}-\d{2,6}-\d{4,8}(?:-\d{1,4})?(?!\d)/g, '[계좌]');
    s = s.replace(/(?<!\d)\d{2,6}-\d{2,6}-\d{2,6}-\d{1,5}(?!\d)/g, (m, off, str) => {
      // 날짜와 시각을 이어 붙인 파일·폴더 이름(2008-04-22-18-14-05)은 계좌번호가 아니다: 앞뒤로 이어진 숫자·하이픈 덩어리 전체가 날짜-시각 꼴이면 그대로 둔다
      let a = off, b = off + m.length;
      while (a > 0 && /[\d-]/.test(str[a - 1])) a--;
      while (b < str.length && /[\d-]/.test(str[b])) b++;
      return R_STAMP_CHAIN.test(str.slice(a, b)) ? m : '[계좌]';
    });
    s = s.replace(/((?:계좌(?:\s*번호)?|(?:국민|신한|우리|하나|농협|기업|카카오\s*뱅크|카뱅|토스\s*뱅크|케이\s*뱅크|새마을\s*금고|수협|신협|우체국|씨티|SC\s*제일)\s*(?:은행)?)\s*[:：]?\s*)\d{2,6}(?:[-.\s]\d{1,8}){1,3}(?!\d)/gi, '$1[계좌]');

    // 7. 우편번호 (문맥 동반 5자리: 공지 seq 번호 5자리와 겹치지 않게 '우편번호'·'(우)' 표지가 있을 때만)
    s = s.replace(/((?:우편\s*번호|\(\s*우\s*\))\s*[:：]?\s*)\(?\d{5}\)?(?!\d)/g, '$1[우편]');

    // 8. 학번 (하이픈·공백 구분 8~10자리, 한국항공대 10자리 20xx-xxxxxx, 9자리 이상 연속 숫자, 8자리 날짜 구분)
    s = s.replace(/((?:학번|사번|교번|수험\s*번호)(?:은|이|:\s*|：\s*|\s+))(?:19|20)?\d{2}[-\s]\d{4,8}(?!\d)/g, '$1[학번]');
    s = s.replace(/(?<!\d)20[0-3]\d-\d{6}(?!\d)/g, '[학번]');
    s = s.replace(/(?<!\d)(?:19|20)\d{2}-\d{5,6}(?=\s*(?:학번|번\b|입니다|이에요|예요))/g, '[학번]');
    s = s.replace(/\d{9,}/g, '[학번]');
    s = s.replace(/(?<!\d)\d{8}(?!\d)/g, (m, off, str) => isDate8(m, str.slice(Math.max(0, off - 18), off), str.slice(off + 8, off + 20)) ? m : '[학번]');

    // 9. 한글·영문 이름 (호칭 동반 및 자기소개 문맥)
    s = s.replace(R_NAME, (m, a, nm, sp, t) => isNotKoName(nm) ? m : a + '[이름]' + sp + t);
    s = s.replace(R_SELF_KO1, (m, pre, nm) => isNotKoName(nm) ? m : pre + '[이름]');
    s = s.replace(R_SELF_KO2, (m, pre, nm) => isNotKoName(nm) ? m : pre + '[이름]');
    s = s.replace(/((?:[Mm]y\s+[Nn]ame\s+[Ii]s|[Nn]ame\s*[:=]|성명\s*[:=：]|이름\s*(?:은|이|[:=：]))\s*)([A-Z][a-z]{1,20}(?:-[a-z]{1,12})?(?:[-\s][A-Z][a-z]{1,20}(?:-[a-z]{1,12})?){0,2}|[A-Z]{2,20}(?:[-\s][A-Z]{2,20}){0,2})/g,
      (m, pre, nm) => isEnNameWords(nm) ? pre + '[이름]' : m);
    s = s.replace(/(\b(?:I\s+am|I'm|Prof\.?|Dr\.?|Mr\.?|Ms\.?|Mrs\.?)\s+)([A-Z][a-z]{1,18}(?:-[A-Za-z][a-z]{1,18})?\s+[A-Z][a-z]{1,18}(?:-[a-z]{1,12})?)\b/g,
      (m, pre, nm) => isEnNameWords(nm) ? pre + '[이름]' : m);

    return s;
  }

  const api = { maskPII, DEFAULT_MAX, isDate8 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KauMask = api;
})(typeof self !== 'undefined' ? self : this);

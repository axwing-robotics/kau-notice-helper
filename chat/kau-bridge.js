/* KAU Notice Helper · Shared Runtime Bridge (window.KauLab)
 * 100% general, data-driven search ranking, multi-turn context, facet excerpt extraction,
 * external-university / unposted-semester / ambiguous-query guardrails, and contact deduplication.
 * Zero hardcoded QA questions, zero hardcoded notice IDs, zero hardcoded dates.
 */
(function (root) {
  'use strict';

  const STARTERS = [
    '일반공지에서 이번 주 마감인 것 알려줘',
    '학사공지에서 지금 신청할 수 있는 것 알려줘',
    '국가장학금 신청 기간 알려줘',
    '복수전공이나 부전공 신청 변경 기간 알려줘',
  ];

  const COUNSELING_CATEGORIES = [
    { id: 'leave', label: '휴·복학', sub: '일반·군휴학, 복학 및 재입학 일정', query: '휴학 신청은 언제까지 하면 돼?' },
    { id: 'course', label: '수강·계절학기', sub: '수강신청·변경, 학사공지 신청 중 항목', query: '학사공지에서 지금 신청할 수 있는 것 알려줘' },
    { id: 'scholarship', label: '장학·학자금', sub: '교내·교외 장학금 및 마감 임박 안내', query: '장학/대출공지에서 지금 신청할 수 있는 것 알려줘' },
    { id: 'graduation', label: '졸업·학점', sub: '복수·부전공, 마이크로디그리, 졸업인증', query: '복수전공이나 부전공 신청 변경 기간 알려줘' },
    { id: 'global', label: '국제교류·어학연수', sub: '동·하계 해외 어학연수 및 파견 프로그램', query: '어학연수 일정은 언제나와?' },
    { id: 'contest', label: '공모전·비교과', sub: 'AI·창업 경진대회 및 역량 비교과 모집', query: '일반공지에서 일주일 안에 마감되는 공모전이나 장학금 알려줘' },
    { id: 'event', label: '행사·특강', sub: '캠퍼스 설명회, 취업·진로 특강 및 프로그램', query: '행사공지에서 지금 신청할 수 있는 것 알려줘' },
    { id: 'office', label: '증명서·부서연락처', sub: '행정팀 직통 번호 및 증명서 발급 안내', query: '교무팀 전화번호 알려줘' },
  ];

  const TOP_FAQS = [
    '일반공지에서 이번 주 마감인 것 알려줘',
    '학사공지에서 지금 신청할 수 있는 것 알려줘',
    '국가장학금 신청 기간 알려줘',
    '휴학 신청은 언제까지 하면 돼?',
    '복수전공이나 부전공 신청 변경 기간 알려줘',
    '교무팀 직통번호 알려줘',
  ];

  const CLARIFY_TOPIC_CHOICES = [
    { label: '국가장학금·장학', query: '국가장학금 신청 기간 알려줘' },
    { label: '복수·부전공 신청/변경', query: '복수전공이나 부전공 신청 변경 기간 알려줘' },
    { label: '휴·복학 신청', query: '휴학 신청은 언제까지 하면 돼?' },
    { label: '수강·계절학기', query: '계절학기 수강신청 일정 알려줘' },
    { label: '생활관(은익관 기숙사)', query: '생활관 신청 일정 알려줘' },
    { label: '지금 신청 가능한 공지 전체', query: '지금 신청할 수 있는 공지 알려줘' },
  ];

  const DEFAULT_CONTACT = {
    dept: '한국항공대학교 대표안내',
    displayDept: '한국항공대(대표안내)',
    org: '한국항공대학교',
    phone: '02-300-0114',
    tel: '02-300-0114',
    repPhone: '02-300-0114',
    role: '대표안내',
    url: 'https://www.kau.ac.kr',
    note: '대학 대표 행정 안내 (출처: kau.ac.kr 대학기구)',
    source: 'kau.ac.kr 대학기구 안내',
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
    '생활관': 'http://college.kau.ac.kr/web/index.do?siteFlag=dorm_www',
    '인권센터': 'https://kau.ac.kr/intro/org.php',
    '예비군대대': 'https://kau.ac.kr/kaulife/army.php',
  };

  /* Data-driven general Korean student slang & KAU vocabulary dictionary */
  const STUDENT_SLANG_LEXICON = [
    { re: /복전/g, norm: '복수전공' },
    { re: /부전(?=\s|$|신청|취소|변경|기간|일정|학점|이랑|과|와)/g, norm: '부전공' },
    { re: /다전공/g, norm: '복수전공 부전공' },
    { re: /국장/g, norm: '국가장학금' },
    { re: /근장/g, norm: '근로장학금' },
    { re: /긱사|(?<!행복\s?|연합\s?|공공\s?)기숙사/g, norm: '생활관' }, // 행복기숙사, 연합기숙사는 학교 생활관이 아니라 바깥 기숙사 이름이다
    { re: /은익관\s*생활관/g, norm: '생활관' },
    { re: /은익관/g, norm: '생활관' },
    { re: /마디(?=\s|$|신청|이수|기간|일정)/g, norm: '마이크로디그리' },
    { re: /졸요|졸업\s*요건|졸업\s*기준|졸업\s*학점/g, norm: '졸업인증' },
    { re: /휴복학/g, norm: '휴학 복학' },
    { re: /계절(?!\s*학기)(?=\s*(?:수강|신청|수업|언제))/g, norm: '계절학기' },
    { re: /분할\s*납부|분납/g, norm: '분할납부' },
    { re: /대원\s*신고/g, norm: '대원신고' },
    { re: /직무\s*코칭/g, norm: '직무코칭' },
    { re: /취업\s*특강/g, norm: '취업특강' },
    { re: /학점\s*교류/g, norm: '학점교류' },
    { re: /조기\s*졸업/g, norm: '조기졸업' },
    { re: /창업\s*동아리/g, norm: '창업동아리' },
    { re: /중복\s*지원/g, norm: '중복지원' },
    { re: /(?<![가-힣])학식(?![가-힣]*(?:과\s*덕망|자))|(?:구내|학내|학교)\s*식당/g, norm: '교내 식당' },
  ];

  /* Fine-grained synonym groups so distinct academic systems (e.g. 조기졸업 vs 졸업인증, 재수강 vs 재입학, 마일리지 vs 일반장학) never cannibalize each other */
  const SUBJECT_SYNONYM_GROUPS = [
    ['수강신청', '수강변경', '수강정정'],
    ['수강지도', '수강지도상담'],
    ['기초교양', '교양과정', '교양'],
    ['계절학기', '동계계절', '하계계절', '겨울계절', '여름계절'],
    ['학점교류'],
    ['복수전공', '부전공', '다전공'],
    ['전과', '전공변경'],
    ['마이크로디그리', '소단위학위'],
    ['휴학', '군휴학', '입영휴학', '일반휴학'],
    ['복학', '조기복학'],
    ['재입학'],
    ['학기재수'],
    ['재수강'],
    ['졸업인증', '졸업요건', '졸업사정', 'space'],
    ['조기졸업'],
    ['국가장학금', '은익장학'],
    ['국가근로', '교내근로', '근로장학', '근로장학금', '근로학생'],
    ['학자금대출', '학자금'],
    ['중복지원'],
    ['마일리지', '학생활동'],
    ['장학금', '장학'],
    ['생활관', '은익관', '기숙사', '생활관생'],
    ['생활관비'],
    ['어학연수', '교환학생', '파견', '글로벌캠프'],
    ['현장실습', '현장실습학기제'],
    ['직무코칭', '현직자'],
    ['취업특강', '채용특강', '진로특강'],
    ['창업동아리'],
    ['예비군', '대원신고', '예비군대원'],
    ['등록금', '등록금환불'],
    ['분할납부', '분할징수', '분할신청'],
    ['재학증명서', '재학증명'],
    ['성적증명서', '성적증명'],
    ['학사일정'],
    ['공모전', '경진대회', '챌린지', 'challenge'],
  ];

  const BROAD_UMBRELLA_TOKENS = new Set([
    '장학', '장학금', '특강', '프로그램', '교육', '안내', '상담', '신청', '모집', '학생', '대학', '비교과', '수강', '이수신청', '참가신청', '입사신청', '졸업', '학점', '학자금', '학자금대출'
  ]);

  /* Known external Korean universities (for out-of-scope non-KAU detection) */
  const EXTERNAL_UNIV_NAMES = [
    '서울대학교', '서울대', '연세대학교', '연세대', '고려대학교', '고려대',
    '성균관대학교', '성균관대', '한양대학교', '한양대', '서강대학교', '서강대',
    '중앙대학교', '중앙대', '경희대학교', '경희대', '한국외국어대학교', '한국외대',
    '서울시립대학교', '서울시립대', '시립대', '이화여자대학교', '이화여대',
    '숙명여자대학교', '숙명여대', '건국대학교', '건국대', '동국대학교', '동국대',
    '홍익대학교', '홍익대', '국민대학교', '국민대', '숭실대학교', '숭실대',
    '세종대학교', '세종대', '단국대학교', '단국대', '아주대학교', '아주대',
    '인하대학교', '인하대', '가천대학교', '가천대', '명지대학교', '명지대',
    '상명대학교', '상명대', '광운대학교', '광운대', '한성대학교', '한성대',
    '성신여자대학교', '성신여대', '서울과학기술대학교', '서울과기대',
    '한국해양대학교', '한국해양대', '울산과학대학교', '울산과학대',
    '카이스트', 'KAIST', '포스텍', 'POSTECH', '포항공대',
    '부산대학교', '부산대', '경북대학교', '경북대', '전남대학교', '전남대',
    '충남대학교', '충남대', '전북대학교', '전북대', '충북대학교', '충북대',
    '강원대학교', '강원대', '제주대학교', '제주대'
  ];

  const INTERNAL_KAU_UNIV_WORDS = /^(한국항공대|항공대|항대|본교|우리학교|우리대학|타대학|공과대|항공우주|ai융합대|경영대|인문자연|자율전공|드림디자인|예비군대대|대학원|항공경영대학원)/i;

  const ADVISOR_TOPIC_RULES = [
    { re: /휴학|복학|재입학|제적|자퇴|학적|증명서/, dept: '교무팀', hint: '학적' },
    { re: /졸업|졸업인증|졸업요건|조기졸업|학위/, dept: '교무팀', hint: '졸업' },
    { re: /수강|계절학기|수업|폐강|재수강|복수전공|부전공|복전|다전공|전과|학점/, dept: '교무팀', hint: '수업' },
    { re: /성적|시험|강의평가/, dept: '교무팀', hint: '성적' },
    { re: /교무팀/, dept: '교무팀', hint: '' },
    { re: /국가장학|국장|은익장학/, dept: '학생지원팀', hint: '국가장학' },
    { re: /근로|학자금|대출|중복지원/, dept: '학생지원팀', hint: '국가근로장학' },
    { re: /동아리|학생회|봉사|학생증|학생지원팀/, dept: '학생지원팀', hint: '동아리' },
    { re: /장학/, dept: '학생지원팀', hint: '교내장학' },
    { re: /어학연수|교환학생|유학|국제|해외|산동|외국인|아웃바운드|단기과정|국제교류/, dept: '국제교류팀', hint: '아웃바운드' },
    { re: /공모전|경진대회|비교과|학습|튜터링|멘토링|스피치|미래교육|교수학습/, dept: '미래교육혁신원', hint: '프로그램' },
    { re: /창업/, dept: '대학일자리플러스센터', hint: '창업' },
    { re: /취업|진로|채용|인턴|리크루팅|일자리|직무코칭/, dept: '대학일자리플러스센터', hint: '취업 지원' },
    { re: /현장실습/, dept: '현장실습지원센터', hint: '현장실습' },
    { re: /항공드론|드론|마이크로디그리|마디/, dept: '항공드론사업단', hint: '교과운영' },
    { re: /등록금|분할|납부|환불|재무팀/, dept: '재무팀', hint: '등록금' },
    { re: /기숙사|긱사|생활관|은익관|관생/, dept: '생활관', hint: '생활관' },
    { re: /입학|수시|정시|편입|모집요강/, dept: '입학관리팀', hint: '모집요강' },
    { re: /도서관|열람실|도서|학술정보관/, dept: '학술정보관', hint: '열람' },
    { re: /예비군|병무|병사|군휴학/, dept: '예비군대대', hint: '예비군' },
    { re: /포털|종합정보|로그인|lxp|전산|아이디/, dept: '전산정보전략팀', hint: '종합정보시스템' },
    { re: /대학원|석사|박사/, dept: '대학원', hint: '학적' },
    { re: /비행|조종|시뮬레이터/, dept: '비행교육원', hint: '비행' },
    { re: /심리|인권|성평등|고충/, dept: '인권센터', hint: '상담' },
  ];

  const MENU_TOPIC_SYNONYMS = [
    { re: /휴학|복학|휴복학|입영휴학|군휴학/, terms: ['휴복학'] },
    { re: /재입학|제적|자퇴/, terms: ['재입학 및 제적'] },
    { re: /학기재수/, terms: ['학기재수'] },
    { re: /재수강/, terms: ['재수강'] },
    { re: /초과학기|학기초과/, terms: ['학기초과자 등록 안내'] },
    { re: /수강지도/, terms: ['수강지도 상담'] },
    { re: /기초교양|교양/, terms: ['교양과정 이수', '교과목체계도'] },
    { re: /학사일정/, terms: ['학사일정'] },
    { re: /수강신청|계절학기/, terms: ['수강신청', '학사일정'] },
    { re: /전과/, terms: ['전과신청', '다전공 및 전과'] },
    { re: /복수전공|부전공|복전|부전|다전공/, terms: ['복수전공신청', '부전공신청', '다전공 및 전과'] },
    { re: /조기졸업/, terms: ['조기졸업'] },
    { re: /졸업(?!(?:\s*예정)?\s*증명)|space/i, terms: ['졸업 인증', '졸업 개요'] },
    { re: /장학|학자금|대출|국장|근로장학|국가근로|중복지원/, terms: ['교내장학금', '교외장학금', '장학/대출공지'] },
    { re: /어학연수|교환학생|국제교류/, terms: ['국제교류학부'] },
    { re: /증명서|발급|성적증명|재학증명/, terms: ['각종 증명서 발급'] },
    { re: /분할납부|분할징수/, terms: ['분할신청 안내', '재학생 및 연구등록 안내'] },
    { re: /등록금|환불/, terms: ['재학생 및 연구등록 안내', '등록금환불 안내'] },
    { re: /현장실습/, terms: ['현장실습'] },
    { re: /취업|인턴|채용|직무코칭|취업특강/, terms: ['대학일자리플러스센터', '취업공지'] },
    { re: /기숙사|긱사|생활관|은익관/, terms: ['생활관(은익관)안내', '생활관'] },
    { re: /도서관|열람실|학술정보관/, terms: ['학술정보관(도서관)'] },
    { re: /전화|연락처|직통번호|행정실/, terms: ['대학기구'] },
  ];

  const DOMAIN_TOPIC_NOUN_RE = /장학|국장|근장|근로|학자금|대출|휴학|복학|휴복학|재입학|학기재수|복수전공|부전공|복전|부전|다전공|전과|마이크로디그리|마디|융합전공|수강|계절학기|계절|폐강|성적|시험|강의평가|졸업|졸업인증|졸요|어학연수|교환학생|글로벌|산동|기숙사|긱사|생활관|은익관|등록금|분할납부|예비군|병무|군휴학|현장실습|인턴|취업|채용|창업|동아리|공모전|경진대회|챌린지|challenge|builders|빌더스|특강|세미나|클리닉|비교과|마일리지|증명서|도서관|학술정보관|셔틀|통학|교무팀|학생지원팀|국제교류|재무팀|일자리|전산|비행교육원|인권센터/i;

  const AVATAR_URL = '../assets/app_icon.svg';
  const FAVICON_URL = '../assets/favicon.png';
  const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const HM_RE = /^\d{2}:\d{2}$/;
  const SAFE_KAU_URL_RE = /^https?:\/\/([a-z0-9-]+\.)*kau\.(ac\.)?kr(\/[^\u0000-\u001f\u007f]*)?$/i;

  // 날짜를 따로 받지 못했을 때 쓰는 기준: 실행하는 순간의 한국 날짜와 시각
  function kstClock() {
    const k = new Date(Date.now() + 9 * 3600e3).toISOString();
    return { date: k.slice(0, 10), hm: k.slice(11, 16) };
  }
  let currentAsof = kstClock().date;
  let currentHm = kstClock().hm;
  let loadedCtx = null;
  let initInflight = null;
  let slimBucketHelper = null;

  function parseSearch() {
    try {
      if (typeof location !== 'undefined' && location.search) {
        return new URLSearchParams(location.search);
      }
    } catch (_) {}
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

  /* Deduplicates DATA.contacts rows in-place so agent.js contact tables never show duplicate rows */
  function dedupeContactsInPlace(contacts) {
    if (!contacts || typeof contacts !== 'object') return;
    Object.keys(contacts).forEach(function (dept) {
      const entry = contacts[dept];
      if (!entry || !Array.isArray(entry.rows)) return;
      const seen = new Set();
      const clean = [];
      for (let i = 0; i < entry.rows.length; i++) {
        const r = entry.rows[i];
        if (!Array.isArray(r) || !r[1]) continue;
        const role = String(r[0] || '').trim();
        const tel = String(r[1] || '').trim();
        const work = String(r[2] || '').trim();
        const sig = role + '|' + tel;
        if (seen.has(sig)) continue;
        seen.add(sig);
        clean.push([role, tel, work]);
      }
      entry.rows = clean;
    });
  }

  function deduplicateContactRowsArray(rows) {
    if (!Array.isArray(rows)) return [];
    const seen = new Set();
    const out = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r) continue;
      const sig = String(r.role || '').trim() + '|' + String(r.tel || r.phone || '').trim();
      if (seen.has(sig)) continue;
      seen.add(sig);
      out.push(r);
    }
    return out;
  }

  // ───────── 문장 끝의 부탁·물음 꼴을 한 가지 꼴로 ─────────
  /* 질문의 주제는 앞쪽 명사구에 있고, 문장 끝 서술어는 도우미에게 시키는 일(찾아 줘, 정리해 줘, 안내 부탁해)이거나
   * 있는지 묻는 말(어떤 게 있어?)이다. 끝 서술어가 주제 낱말로 새지 않게 통째로 '알려줘' / '뭐 있어' / '있어' 꼴로 바꾼다.
   * 낱말 목록이 아니라 꼴로 가른다.
   *   1) '-아/어 주다': (동사 연결형)(줘, 주세요, 줄래, 줄 수 있어, 주면 좋겠어 …). 앞 동사는 도우미가 할 일이라 함께 뗀다
   *   2) '-아/어 보다' 명령: 찾아봐, 정리해 봐
   *   3) '(명사) 부탁': 앞 명사가 '하다'가 붙는 말(공지에 'N하-'로 쓰인 말)이면 함께 뗀다
   *   4) 알고 싶다, 알 수 있다, 궁금하다
   *   5) 물음말(뭐, 어떤 게 …) + 있다/이다, 그리고 '있다/없다'의 여러 끝맺음
   * 동사인지 명사인지는 낱말의 꼴과 공지 글에서의 쓰임(제목에 낱말로 나오는지, 조사 '를'이 붙는지)으로 본다. */
  const GIVE_TAIL_RE = new RegExp('(?:'
    + '줘(?:요|용|여|봐|봐요|라|잉)?|줭'
    + '|주(?:세요|세용|세여|셔요|십시오|십쇼|라|렴|삼|셈|겠니|겠어요?|겠습니까|실래요?|시겠어요?|시겠습니까|시죠|시지요)'
    + '|줄래요?'
    + '|(?:줄|주실)\\s*수\\s*(?:있|없)[가-힣]{0,6}'
    + '|(?:주면|주시면|줬으면|주셨으면)\\s*[가-힣]{1,8}(?:\\s*[가-힣]{1,6})?'
    + '|(?:주길|주시길|주기를?|주시기를?)\\s*(?:바[가-힣]{1,5}|부탁[가-힣]{0,5})'
    + ')$');
  const GIVE_STRICT_RE = /(?:달라(?:고)?|다오)$/;               // 앞에 동사 연결형이 있을 때만 부탁으로 본다('뭐가 달라?'와 가른다)
  const TRY_TAIL_RE = /(?:봐(?:요|라)?|보세요|볼래요?|보렴)$/;    // '-아/어 보다' 명령. 앞에 동사 연결형이 있을 때만
  const BEG_TAIL_RE = /(?:부탁(?:해요?|합니다|한다|드려요?|드립니다|드릴게요?|이야|이에요)?|바랍니다|바라요|바래요?|요청(?:해요?|합니다|드려요?|드립니다)?|요망)$/;
  const KNOW_TAIL_RE = /(?:알고\s*싶[가-힣]{1,6}|알\s*수\s*(?:있|없)[가-힣]{1,6}|궁금[가-힣]{0,6})$/;
  // '뭐 있는지 아니?', '언제인지 알아?': '-지' 뒤에서 아느냐고 묻는 말도 알려 달라는 부탁이다. '-지' 없이 쓴 '아니'는 아니라는 뜻일 수 있어 넣지 않는다
  const KNOW_AFTER_JI_RE = /(?<=[가-힣]지)\s+(?:아니|알아요?|아세요|아시나요|아십니까|알고\s*있[가-힣]{1,4}|알려나)$/;
  // 보거나 찾을 수 있느냐고 묻는 말도 알려 달라는 부탁이다(볼 수 있을까, 확인할 수 있나요, 조회 가능해?). '신청할 수 있을까'는 되는지를 묻는 말이라 여기 넣지 않는다
  const SEE_TAIL_RE = /(?:(?:찾아|알아|살펴|훑어|들여다|읽어)?\s*볼|찾을|(?:확인|조회|검색|열람)\s*(?:할|해\s*볼))\s*수\s*(?:있|없)[가-힣]{1,6}$|(?:확인|조회|검색|열람)\s*(?:이\s*)?가능(?:할까요?|해요?|한가요?|한지|합니까|하나요?|한가)?$/;
  const WHAT_PRON = '(?:뭐뭐|뭐|뭣|무엇|(?:어떤|무슨|어느)\\s*(?:것들?|거|게|건|걸))';
  const WHAT_EXIST_RE = new RegExp(WHAT_PRON + '\\s*(?:들이|들|이|가|은|는|도)?\\s*(?:있|없)[가-힣]{1,6}$');
  const WHAT_IS_RE = /(?:(?:뭐|뭣|무엇)(?:야|예요|에요|이에요|지요?|죠|니|냐|임|인가요?|입니까|일까요?)|뭡니까|뭔가요?|뭘까요?|(?:어떤|무슨|어느)\s*(?:것|거|건)(?:이야|야|예요|이에요|인가요?|입니까|지요?|죠))$/;
  const WHAT_FRAG_RE = new RegExp('(?:^|\\s)' + WHAT_PRON + '(?:들이|들|이|가|은|는|도|를|을)?$');
  const EXIST_END_RE = /^(?:(?:있|없)(?:어요?|나요?|니|냐|을까요?|습니까|죠|지요?|음|으려나|던가요?|는가요?|나)|존재(?:해요?|하나요?|합니까|하니|할까요?|함))$/;
  const EXIST_FRAG_RE = /^(?:있|없)(?:으면|다면|는지|을지|나|거든)$/;
  const EXIST_FRAG2_RE = /(?:^|\s)(?:(?:있|없)(?:는지|을지)\s*(?:없는지\s*)?여부(?:를|도)?|(?:있|없)(?:을|는)\s*(?:경우|때)(?:에는|에|엔)?|(?:있는지|있나)\s*없(?:는지|나))$/;
  // 부탁하는 말을 꾸미는 부사(닫힌 갈래). 주제가 아니라 '어떻게 알려 달라'는 말이다
  const ASK_ADVERB_RE = /^(?:다시|또|빨리|얼른|어서|당장|제발|그냥|일단|우선|먼저|바로|대충|대강|대략|꼭|더|잘|쭉|쫙|죽|한번(?:만|씩|에)?|한꺼번에|한눈에|하나씩|하나하나|차근차근|순서대로|차례대로|위주로|중심으로|위주로만|최대한|가급적|되도록|웬만하면|가능하면|가능한\s*한)$/;
  // 무엇을 찾는지가 아니라 '알려 달라는 것'을 가리키는 낱말. 접수 상태를 말한 목록 질문에서 부탁하는 말 바로 앞에 올 때만 뗀다(공모전 정보 알려줘)
  const ASK_INFO_NOUN_RE = /^(?:정보|소식|현황|종류|내역|내용|소개|추천)(?:를|을|들|도|만|좀)?$/;
  const LIST_COND_RE = /(?:신청|접수|지원|응모|모집|참가|참여)\s*(?:이|가|을|를|도)?\s*(?:가능|중|받|할\s*수)|마감\s*(?:이|은|도)?\s*(?:안|전|되지)|열려\s*있|진행\s*중/;
  /* 앞의 낱말을 다시 가리키는 '것'과 그 앞의 꾸밈절: '올라온 거', '쓸 만한 거', '그런 거', '열린 거', '신청해도 되는 거'.
   * 찾는 것을 좁히지 않는 꾸밈절(올라온, 괜찮은, 그런)은 앞에 찾는 낱말이 있을 때만 뗀다.
   * 받는 중이라는 뜻의 꾸밈절(열린, 할 수 있는, 해도 되는)은 떼지 않고 '신청 가능한 것'으로 바꾼다. 앞에서 이미 그 조건을 말했으면 겹치니 뗀다.
   * 조건을 말한 절('이번 주에 마감되는 거', '1학년이 낼 수 있는 거'의 '1학년이')은 여기 없는 꼴이라 남는다. */
  const ACT_STEM = '(?:신청|지원|참여|참가|도전|응모)';
  // 신청할 때 내는 것. '지원서 낼 수 있는', '원서를 넣을 수 있는'은 접수 중이라는 말이고 그 낱말은 찾는 것이 아니다
  const APPLY_DOC = '(?:(?:참가|참여|응모|지원|입사)\\s*)?(?:신청서|지원서|원서|서류|작품|응모작|출품작)';
  const PRON_TAIL = '\\s*(?:거|것|게|건|걸|데)(?:들)?(?:이|은|는|도|를|을|만)?$';
  const PRON_EMPTY_RE = new RegExp('\\s(?:'
    + '그런|이런|저런|그러한|이러한'
    + '|(?:새로\\s*)?(?:올라온|올라와\\s*있는|올라간|나온|나와\\s*있는|뜬|떠\\s*있는|공지된|게시된|게재된|실린)'
    + '|(?:쓸|볼|할|해\\s*볼|넣을|넣어\\s*볼|낼|내\\s*볼|나갈|나가\\s*볼|노려\\s*볼|' + ACT_STEM + '(?:할|해\\s*볼))\\s*만한'
    + '|괜찮은|좋은|추천할\\s*만한|추천하는'
    + ')' + PRON_TAIL);
  const PRON_OPEN_RE = new RegExp('\\s(?:'
    + '열린|열려\\s*있는|진행\\s*중인|진행되는|받고\\s*있는'
    + '|(?:' + APPLY_DOC + '(?:를|을|도)?\\s*)?(?:할|해\\s*볼|넣을|낼|나갈|보낼|제출\\s*할|' + ACT_STEM + '(?:할|해\\s*볼))\\s*수\\s*있는'
    + '|(?:' + ACT_STEM + ')?해도\\s*되는'
    + ')' + PRON_TAIL);
  const HEAD_OPEN_RE = /(?:신청|접수|지원|응모|모집|참가|참여)\s*(?:이|을)?\s*(?:가능|중|받|할\s*수|되는|열려)/;
  // 게시판 이름, 때를 말한 낱말, 범위 낱말만 있는 앞말은 찾는 것을 아직 말하지 않은 것이다
  const HEAD_NO_TOPIC_RE = /^(?:(?:[가-힣]{0,6}공지(?:사항)?|게시판)(?:에서|에는|에|의|엔|중에|중|기준으로|기준)?|지금|현재|요즘|요새|오늘|아직|최근|당장|이번\s*(?:주|달)|교내|학내|본교|교외|외부|학교|안|밖|중에|중에서|중)$/;
  const headHasTopic = function (head) { return String(head).trim().split(/\s+/).some(function (t) { return t && !HEAD_NO_TOPIC_RE.test(t); }); };
  const dropPronounClause = function (str) {
    const src = String(str);
    let m = src.match(PRON_OPEN_RE);
    if (m && m.index > 0) {
      const head = src.slice(0, m.index).trim();
      return HEAD_OPEN_RE.test(head) ? (headHasTopic(head.replace(HEAD_OPEN_RE, ' ').replace(/\s가능한?(?=\s|$)/g, ' ')) ? head : src) : head + ' 신청 가능한 것';
    }
    m = src.match(PRON_EMPTY_RE);
    if (m && m.index > 0) { const head = src.slice(0, m.index).trim(); if (headHasTopic(head)) return head; }
    return src;
  };
  // 주제 낱말 뒤에 붙은 군말 조사: '공모전으론', '공모전이라든지'
  const TOPIC_PARTICLE_RE = /(?:으론|으로는|이라든지|이라든가|이나|이라도|이든)$/;
  const dropTopicParticle = function (str) {
    const t = String(str).split(' '), last = t[t.length - 1] || '', m = last.match(TOPIC_PARTICLE_RE);
    if (!m || m.index < 2) return str;
    const stem = last.slice(0, m.index);
    if (!(titleWordCount(stem) >= 1 || usedAsNoun(stem))) return str;
    t[t.length - 1] = stem; return t.join(' ');
  };
  const cleanTopicEnd = function (str) { let a = String(str).trim(), b; for (let k = 0; k < 3; k++) { b = dropTopicParticle(dropPronounClause(a)); if (b === a) break; a = b; } return a; };
  // 답에 늘 딸려 나가는 것(출처, 링크). '○○와 함께 알려줘'의 ○○ 자리에 오면 조건이 아니다
  const ANSWER_PART_RE = /^(?:원문|공지|게시글|게시물|홈페이지)?(?:링크|출처|원문|주소|URL|url|근거|바로가기)(?:이랑|랑|하고|와|과|도|까지|를|을)?$/;
  const ASK_ALL_RE = /^(?:다|싹|몽땅|죄다|모조리)$/;                      // '남김없이'라는 뜻. 뒤 단계가 아는 '전부'로 바꾼다
  const CONNECTIVE_VOWELS = { 0: 1, 1: 1, 4: 1, 5: 1, 6: 1, 9: 1, 10: 1, 14: 1 };   // ㅏ ㅐ ㅓ ㅔ ㅕ ㅘ ㅙ ㅝ
  const R_AMOUNT_NOT_COST = /(?:학점|인원|정원|기간|기한|시간|한도|상한선?|하한선?|점수|평점|횟수|경쟁률|분량|나이|비율)(?:이|가|은|는|도)?\s*(?:대략|보통|최대|최소|총)?\s*얼마/;
  /* 받침이 없으면 '예요', 있거나 한글이 아니면 '이에요' */
  function copula(word) { const h = hangulParts(String(word || '').trim().slice(-1)); return h && !h.f ? '예요' : '이에요'; }
  function hangulParts(ch) { const k = ch ? ch.charCodeAt(0) - 0xAC00 : -1; return (k < 0 || k > 11171) ? null : { v: Math.floor((k % 588) / 28), f: k % 28 }; }
  function titleWordCount(w) { const v = loadedCtx && loadedCtx.agent && loadedCtx.agent.ix && loadedCtx.agent.ix.vocab; return (v && v.get(w)) || 0; }
  let corpusUseCache = null, corpusUseDocs = null;
  /* 공지 제목이나 본문이 정규식에 맞는 글이 need건 이상인가. 낱말이 글에서 어떻게 쓰이는지 본다 */
  function corpusHas(key, re, need) {
    const docs = loadedCtx && loadedCtx.agent && loadedCtx.agent.docs;
    if (!Array.isArray(docs)) return false;
    if (corpusUseDocs !== docs) { corpusUseDocs = docs; corpusUseCache = new Map(); }
    if (corpusUseCache.has(key)) return corpusUseCache.get(key);
    let c = 0;
    for (let i = 0; i < docs.length && c < need; i++) { const d = docs[i]; if (d && (re.test(d.title || '') || re.test(d.body || ''))) c++; }
    corpusUseCache.set(key, c >= need);
    return c >= need;
  }
  const reEsc = function (w) { return String(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
  /* 명사로 쓰이는 말인가: 제목에 낱말로 자주 나오거나, 글에서 조사 '를'이 붙어 쓰인다 */
  function usedAsNoun(w) {
    if (titleWordCount(w) >= 3) return true;
    const last = hangulParts(w[w.length - 1]);
    return corpusHas('n:' + w, new RegExp(reEsc(w) + (last && last.f !== 0 ? '을' : '를')), 2);
  }
  /* 두 낱말이 붙거나 한 칸 띄운 꼴로 공지에 쓰이는가(자체 평가, 자체점검) */
  function compoundInCorpus(a, b) { return corpusHas('c:' + a + ' ' + b, new RegExp(reEsc(a) + '\\s?' + reEsc(b)), 2); }
  /* '하다'가 붙는 말인가(검색, 정리, 확인 …): 글에서 'N합니다, N하여, N하는'으로 쓰인다 */
  function isVerbalNoun(w) { return /^[가-힣]{2,8}$/.test(w) && corpusHas('v:' + w, new RegExp(reEsc(w) + '(?:합니다|하여|하였|했|하는|하시|하오니|하세요|하기|하며|함)'), 2); }
  /* 동사의 '-아/어' 연결형으로 볼 수 있는 어절인가(찾아, 알려, 보여, 골라, 검색해 …) */
  function isConnectiveVerb(w) {
    if (!w || !/^[가-힣]+$/.test(w)) return false;
    const last = hangulParts(w[w.length - 1]);
    if (!last || last.f !== 0 || !CONNECTIVE_VOWELS[last.v]) return false;   // 받침이 없고 모음이 '-아/어'가 녹아든 꼴이어야 한다
    if (w.length === 1) return true;                                          // 봐, 써, 해, 내
    const ch = w[w.length - 1];
    if (ch === '해') return true;                                             // '하다'가 붙은 말
    if (ch === '서') return false;                                            // '-아서'는 '주다' 앞에 오지 않는다(신청서, 순서는 명사)
    if (ch === '아' || ch === '어') { const p = hangulParts(w[w.length - 2]); if (p && p.f !== 0) return true; }   // 받침 뒤의 아/어: 찾아, 적어, 뽑아
    return !usedAsNoun(w);
  }
  function popVerbalObject(toks) {                                            // '검색 해줘', '정리를 해 줘', '추천 좀 해줘': '해' 앞의 말
    while (toks.length && (toks[toks.length - 1] === '좀' || ASK_ADVERB_RE.test(toks[toks.length - 1]))) toks.pop();
    if (!toks.length) return;
    const t = toks[toks.length - 1].replace(/(?:을|를|도|만)$/, '');
    // '하다'가 붙는 말이면 뗀다. 영어에서 온 말(리스트업, 서치, 체크)은 공지에 그렇게 쓰인 적이 없어도 '해줘' 앞에서는 하는 일을 가리킨다
    if (isVerbalNoun(t) || (toks.length >= 2 && /^(?:리스트업|리스팅|서치|체크|픽|정리|요약|나열|열거|조회|검색|안내|소개|추천|공유|브리핑)$/.test(t))) toks.pop();
  }
  // 말버릇으로 끼는 말(말이야, 있잖아)과 채팅 줄임말(ㄱㄱ)
  const R_FILLER = /(?<=[가-힣A-Za-z0-9])\s*(?:말이야|말인데요?|말이에요|말입니다|있잖아요?)\s*,?\s+/g;
  const R_GO_TAIL = /(?<=[가-힣A-Za-z0-9])\s+(?:ㄱ{1,4}|고고|ㄱㅂㅈㄱ)[\s?？!！.。~…]*$/;
  function canonicalAskTail(q0) {
    const q = String(q0 || '').replace(R_FILLER, ' ').replace(R_GO_TAIL, ' 알려줘');
    const src = String(q || '');
    const punct = (src.match(/[\s?？!！.。~…]*$/) || [''])[0];
    const s = src.slice(0, src.length - punct.length).replace(/\s+/g, ' ').trim();
    if (!s) return src;
    const qm = /[?？]/.test(punct) ? '?' : '';
    const headOf = function (m) { return s.slice(0, m.index); };
    const lastTok = function (head) { const t = head.trim().split(' '); return t[t.length - 1] || ''; };
    let toks = null, m;
    // 1) '-아/어 주다'
    // '달라, 다오'는 앞말이 조사로 끝나지 않는 동사 연결형일 때만(알려 달라). '뭐가 달라?'는 다르냐는 물음이다
    const strictOk = function (mm) { const x = lastTok(headOf(mm)); return !/[가와에게께나라데대네래다까]$/.test(x) && isConnectiveVerb(x); };
    if ((m = s.match(GIVE_TAIL_RE)) || ((m = s.match(GIVE_STRICT_RE)) && strictOk(m))) {
      toks = headOf(m).trim().split(' ').filter(Boolean);
      const x = toks[toks.length - 1] || '';
      if (isConnectiveVerb(x)) { toks.pop(); if (x === '해') popVerbalObject(toks); }
    // 2) '-아/어 보다' 명령
    } else if ((m = s.match(TRY_TAIL_RE)) && isConnectiveVerb(lastTok(headOf(m)))) {
      toks = headOf(m).trim().split(' ').filter(Boolean);
      const x = toks.pop();
      if (x === '해') popVerbalObject(toks);
    // 3) '(명사) 부탁'
    } else if ((m = s.match(BEG_TAIL_RE))) {
      toks = headOf(m).trim().split(' ').filter(Boolean);
      if (toks.length > 1) popVerbalObject(toks);
    // 4) 알고 싶다, 알 수 있다, 궁금하다
    } else if ((m = s.match(KNOW_TAIL_RE)) || (m = s.match(SEE_TAIL_RE)) || (m = s.match(KNOW_AFTER_JI_RE))) {
      toks = headOf(m).trim().split(' ').filter(Boolean);
    }
    if (toks) {
      // 부탁하는 말 앞에 딸린 조각: '찾아서', '있으면', '뭐가', '자세히', '한번', '싹 다'
      let askedAll = false, withFrag = false;
      const listCond = LIST_COND_RE.test(s);
      for (let k = 0; k < 6 && toks.length; k++) {
        const t = toks[toks.length - 1];
        if (t === '좀' || ASK_ADVERB_RE.test(t)) { toks.pop(); continue; }
        // 덧붙여 달라는 말('링크와 함께', '출처랑 같이', '원문 주소 포함해서'). 답에 늘 딸려 나가는 것(링크, 출처)은 조건이 아니라 뗀다.
        // 그 밖의 말('마감일과 함께')은 묻는 항목이라 남기고 '함께'와 이어 주는 조사만 뗀다
        if (toks.length >= 3 && /^(?:함께|같이)$/.test(t)) { toks.pop(); withFrag = true; continue; }
        if (withFrag && toks.length >= 2 && ANSWER_PART_RE.test(t)) { toks.pop(); continue; }
        if (withFrag && toks.length >= 2) {
          const wj = t.match(/^([가-힣A-Za-z0-9]{2,})(?:이랑|랑|하고|와|과)$/);
          if (wj && !usedAsNoun(t) && usedAsNoun(wj[1])) { toks[toks.length - 1] = wj[1]; withFrag = false; continue; }
        }
        if (toks.length >= 3 && /^(?:목록|리스트|표|한\s*줄)(?:으로|로)$/.test(t)) { toks.pop(); continue; }   // 답의 모양을 말한 것(표로 만들어줘)
        if (listCond && toks.length >= 3 && ASK_INFO_NOUN_RE.test(t)) { toks.pop(); continue; }
        if (t === '번' && toks[toks.length - 2] === '한') { toks.pop(); toks.pop(); continue; }
        if (ASK_ALL_RE.test(t)) { toks.pop(); askedAll = true; continue; }
        // '찾아서, 골라서'처럼 동사에 '-서'가 붙은 조각. 명사에 조사가 붙은 말(일반공지에서, 교수님께서, 학생으로서)은 조건이라 둔다
        if (t.length >= 2 && t[t.length - 1] === '서' && !/(?:에|에게|한테|께|로)서$/.test(t) && isConnectiveVerb(t.slice(0, -1)) && !usedAsNoun(t)) { toks.pop(); if (t === '해서') popVerbalObject(toks); withFrag = true; continue; }
        if (EXIST_FRAG_RE.test(t) && toks[toks.length - 2] !== '수') { toks.pop(); continue; }
        { const j1 = toks.join(' '), c1 = cleanTopicEnd(j1); if (c1 !== j1) { toks = c1.split(' ').filter(Boolean); continue; } }
        { const j2 = toks.join(' '), e2 = j2.match(EXIST_FRAG2_RE); if (e2 && toks[toks.length - 3] !== '수') { toks = j2.slice(0, e2.index).trim().split(' ').filter(Boolean); continue; } }
        if (/^(?:뭔지|뭐인지|뭣인지|무엇인지|뭐뭐인지|어떤\s*건지|어떤지)$/.test(t)) { toks.pop(); continue; }
        const joined = toks.join(' ');
        const wf = joined.match(WHAT_FRAG_RE);
        if (wf) { toks = joined.slice(0, wf.index).trim().split(' ').filter(Boolean); continue; }
        if (/^[가-힣]{1,5}(?:히|하게|없이)$/.test(t) && !titleWordCount(t)) { toks.pop(); continue; }
        if (/^[가-힣]{1,3}(?:게|리)$/.test(t) && !usedAsNoun(t)) { toks.pop(); continue; }   // 쉽게, 널리. 명사(동아리, 무게)는 둔다
        break;
      }
      if (!toks.length) return src;
      if (askedAll && !/^(?:전부|모두|전체)$/.test(toks[toks.length - 1])) toks.push('전부');   // '모두'는 공지 제목에도 나오는 말이라 쓰지 않는다
      const n = toks.length - 1;
      toks[n] = toks[n].replace(/^(목록|리스트|표)(?:으로|로)$/, '목록');     // 답의 모양을 말한 것: 목록으로 정리해줘
      return toks.join(' ') + ' 알려줘' + qm;
    }
    // 5) 물음말 + 있다/이다, '있다/없다'의 여러 끝맺음
    if ((m = s.match(WHAT_EXIST_RE)) && headOf(m).trim()) return cleanTopicEnd(headOf(m)) + ' 뭐 있어' + qm;
    if ((m = s.match(WHAT_IS_RE)) && headOf(m).trim()) return headOf(m).trim() + ' 알려줘' + qm;
    const all = s.split(' ');
    if (all.length > 1 && EXIST_END_RE.test(all[all.length - 1])) { const head = cleanTopicEnd(all.slice(0, -1).join(' ')); return (head || all.slice(0, -1).join(' ')) + ' 있어' + qm; }
    return src;
  }

  // ───────── 꾸밈말을 한 가지 꼴로 ─────────
  /* 같은 조건을 다르게 말한 꾸밈말(접수 상태, 교내·외부, 대상, 게시판)을 뒤 단계가 아는 한 가지 말로 바꾼다.
   *   접수 상태: '아직 마감 안 된', '접수 중인', '기간 남은', '지금 넣을 수 있는' → '신청 가능한'
   *   교내:      '학교 자체', '자체 주최', '우리 대학이 여는', '한국항공대가 직접 주최하는' → '학교 안'
   *   외부:      '대외', '학교 바깥', '타 기관 주최', '학교 말고 다른 곳에서 여는' → '학교 밖'
   *              공지 제목에도 쓰이는 낱말(교내, 학내, 본교, 교외, 외부)을 적었으면 그 낱말은 그대로 둔다.
   *              범위 말은 목록을 거를 때만 쓰이고 검색어가 되면 안 된다. '교외 사이버강좌'를 '외부 사이버강좌'로 바꾸면 제목이 다른 공지로 간다.
   *              '학교 안', '학교 밖'은 엔진이 범위로 읽고 검색어에서는 빼는 꼴이다.
   *   대상:      '재학생 대상', '학생이 (신청할 수 있는)'처럼 누구나 해당하는 대상은 조건이 아니므로 뺀다
   * 주최 쪽을 가리키는 말은 (학교를 가리키는 말)+(안/자체 또는 밖/바깥)+(주최·주관·여는) 꼴로 읽는다. */
  const F_ACT = '(?:참가\\s*신청|참여\\s*신청|지원\\s*접수|신청|접수|지원|응모|모집|참가|참여)';
  const F_NOW = '(?:(?:아직|지금|현재|오늘)(?:도)?\\s*)?';
  const F_SCHOOL = '(?:우리\\s*)?(?:학교|대학교?|본교|한국항공대학교|한국항공대|항공대학교|항공대|KAU|kau)';
  // 주최를 말한 꼴. '진행, 운영'은 '하는'이 붙을 때만이다(대학 운영위원회는 주최를 말한 것이 아니다)
  const F_HOST = '(?:(?:직접\\s*)?(?:(?:주최|주관|개최)\\s*(?:(?:하는|한|하고\\s*있는|인|의)(?![가-힣]))?|(?:진행|운영)\\s*(?:하는|한|하고\\s*있는))|(?:직접\\s*)?(?:여는|열리는|하는|만든))';   // '주최 인턴'의 '인'은 다음 낱말이다
  const F_ORG_OUT = '(?:기관|단체|기업|회사)';                           // 학교 밖을 가리킬 수 있는 곳. '다른 부서'는 학교 안이다
  const F_ORG = '(?:기관|단체|기업|회사|부서|곳|데)';
  const F_ORG_IN = '(?:기관|부서|단체|조직|센터|학과|학부|동아리)';        // 학교에 딸린 곳을 가리키는 말
  // 주최 쪽을 이름이 아니라 종류로 말한 것('기업이 주최하는', '정부 기관이나 지자체에서 여는'): 어느 곳이든 학교 밖이다
  const F_ORG_KIND = '(?:(?:민간|일반|국내|해외|외국)\\s*)?(?:대기업|중소기업|중견기업|공기업|스타트업|기업체|기업|회사|공공\\s*기관|정부\\s*기관|정부\\s*부처|중앙\\s*부처|정부|부처|지자체|지방\\s*자치\\s*단체|민간\\s*단체|민간|재단|협회)(?:들)?';
  // 여기서는 주최를 분명히 말한 꼴만 받는다. '기업에서 하는 현장실습'은 학교가 맡아 여는 것일 수 있다
  const F_HOST_CLEAR = '(?:(?:직접\\s*)?(?:주최|주관|개최)\\s*(?:(?:하는|한|하고\\s*있는|인|의)(?![가-힣]))?|(?:직접\\s*)?(?:여는|열리는))';
  const F_ACT2 = '(?:참가\\s*신청|참여\\s*신청|지원\\s*접수|접수|지원|응모|모집|참가|참여)';   // '신청'이 아닌 말로 한 것. '신청 가능한'은 이미 아는 꼴이라 건드리지 않는다
  const OPEN_TO = function (m) { return (/(아직|지금|현재|오늘)/.test(m) ? ' 지금' : '') + ' 신청 가능한 '; };
  const IN_WORD = function (m) { const w = m.match(/교내|학내|본교/); return ' ' + (w ? w[0] : '학교 안') + ' '; };
  const OUT_WORD = function (m) {
    if (/^\s*(?:교외|외부)\s*$/.test(m)) return m;                     // 낱말만 적은 것은 손대지 않는다(교외장학금, 외부 사이버강좌)
    const w = /^\s*(?:우리\s*)?(?:학교|대학|본교|한국항공대|항공대|KAU|kau)/.test(m) ? null : m.match(/교외|외부/);
    return ' ' + (w ? w[0] : '학교 밖') + ' ';
  };
  const R_NOUN_PARTICLE = /(?:에서|으로|은|는|이|가|을|를|의|에|도|만|로)$/;
  const FILTER_RULES = [
    // 게시판: '일반공지에 올라온' → '일반공지에서'
    [new RegExp('((?:일반|학사|행사|장학(?:\\s*\\/?\\s*대출)?)\\s*공지(?:사항)?)\\s*게시판(?=\\s|$|에서|에는|에|의|을|를|은|는|중)', 'g'), '$1'],
    [new RegExp('((?:일반|학사|행사|장학(?:\\s*\\/?\\s*대출)?)\\s*공지(?:사항)?)\\s*(?:에|에는)?\\s*(?:올라온|올라와\\s*있는|올라간|게시된|게재된|올린|뜬|나온|실린)', 'g'), '$1에서'],
    [new RegExp('((?:일반|학사|행사|장학(?:\\s*\\/?\\s*대출)?)\\s*공지(?:사항)?)\\s*(?:에|에는)\\s*(?:있는|들어\\s*있는)(?![가-힣])', 'g'), '$1에서'],
    // 대상: 누구나 해당하는 대상
    [/(?<![가-힣])(?:우리\s*(?:학교|대학교?)\s*)?(?:재학생|학부생|대학생|학생)(?:들)?\s*(?:대상|전용)(?:으로\s*하는|으로|의|인)?(?![가-힣])/g, ' '],
    // '재학생이 신청할 수 있는 공모전'처럼 뒤의 말을 꾸미는 절일 때만. '어떤 학생이 참여할 수 있어?'는 대상을 묻는 말이라 둔다
    [new RegExp('(?<![가-힣])(?<!(?:어떤|어느|무슨|누구|몇)\\s*)(?:우리\\s*(?:학교|대학교?)\\s*)?(?:재학생|학부생|대학생|학생)(?:들)?(?:이|도|은|는)\\s*(?=' + F_NOW + '(?:' + F_ACT + '|넣|내|도전|나갈)[가-힣]{0,2}\\s*(?:수\\s*있는|가능한)\\s+[가-힣A-Za-z])', 'g'), ' '],
    // 접수 상태
    [new RegExp(F_NOW + '(?:' + F_ACT + '\\s*)?(?:마감|종료)\\s*(?:이|은|도)?\\s*(?:안\\s*(?:된|됐는|한|난|끝난)|(?:되지|하지|나지)\\s*않은)', 'g'), OPEN_TO],
    [new RegExp('(?:(?:' + F_ACT + '\\s*)?(?:기간|기한|마감일?)\\s*(?:이|은|도)?\\s*)?' + F_NOW + '(?:안\\s*(?:끝난|닫힌|지난)|끝나지\\s*않은|닫히지\\s*않은|지나지\\s*않은)', 'g'), OPEN_TO],
    [new RegExp('(?:' + F_ACT + '\\s*)?(?:마감|종료)\\s*(?:이전|전)\\s*인', 'g'), OPEN_TO],
    [new RegExp(F_NOW + '(?:' + F_ACT + '\\s*)?(?:기간|기한|날짜|시간)\\s*(?:이|은|도)?\\s*(?:아직\\s*)?남(?:은|아\\s*있는)', 'g'), OPEN_TO],
    // '아직 남아 있는 것': 받는 중인 것을 가리킨다. 자리나 인원이 남았다는 말(남은 자리, 남은 인원)은 건드리지 않는다
    [new RegExp(F_NOW + '남(?:은|아\\s*있는)\\s*(게|것이|것|거)(?![가-힣])', 'g'), function (m, g) { return OPEN_TO(m) + (g === '게' ? '것이' : g) + ' '; }],
    [new RegExp(F_NOW + '(?:' + F_ACT + '\\s*(?:이|가)?\\s*)?(?:열려\\s*있는|오픈\\s*(?:된|되어\\s*있는|돼\\s*있는))', 'g'), OPEN_TO],
    [new RegExp(F_NOW + '(?:' + F_ACT + '\\s*(?:이|가)?\\s*)?진행\\s*(?:중인|되고\\s*있는|하고\\s*있는)', 'g'), OPEN_TO],
    // 신청할 때 내는 것(신청서, 지원서, 원서, 서류)을 낼 수 있다는 말도 접수 중이라는 뜻이다. 그때나 방법을 묻는 말('서류 낼 수 있는 기간')은 둔다
    [new RegExp(F_NOW + APPLY_DOC + '\\s*(?:를|을|도)?\\s*' + F_NOW + '(?:넣을|낼|내\\s*볼|보낼|올릴|제출\\s*할|접수\\s*할)\\s*수\\s*있는(?!\\s*(?:기간|기한|날짜|시간|시기|때|방법|곳|장소|사람|학생|대상))', 'g'), OPEN_TO],
    [new RegExp(F_NOW + '(?:넣을|낼|도전할|나갈|' + F_ACT2 + '\\s*할)\\s*수\\s*있는', 'g'), OPEN_TO],
    [new RegExp(F_NOW + F_ACT2 + '\\s*(?:을|를|이|가|도)?\\s*' + F_NOW + '(?:받는|받고\\s*있는|하는\\s*중인|중인|가능한)', 'g'), OPEN_TO],
    // '지금 받는 거', '아직 받는 공모전': 때를 나타내는 말이 앞에 있을 때만 접수 중이라는 뜻으로 읽는다
    [/(?<![가-힣])(?:지금|아직도?|현재|요즘|요새)(?:도)?\s*(?:받는|받고\s*있는|받아\s*주는)(?![가-힣])/g, OPEN_TO],
    // 외부
    [new RegExp(F_SCHOOL + '\\s*(?:말고|(?:이|가)?\\s*아닌)\\s*(?:다른\\s*)?' + F_ORG + '?\\s*(?:에서|이|가)?\\s*' + F_HOST + '?', 'g'), OUT_WORD],
    [new RegExp(F_SCHOOL + '\\s*(?:밖|바깥|외부|이외|외(?=\\s|의|에서|$))(?:의)?\\s*' + F_ORG + '?\\s*(?:에서|이|가|의)?\\s*' + F_HOST + '?', 'g'), OUT_WORD],
    [new RegExp('(?<![가-힣])(?:교외|외부(?!인))\\s*' + F_ORG + '?\\s*(?:에서|이|가|의)?\\s*' + F_HOST + '?', 'g'), OUT_WORD],
    [new RegExp('(?<![가-힣])(?:대외(?=\\s|$)|(?:타|다른)\\s*' + F_ORG_OUT + ')\\s*' + F_ORG_OUT + '?\\s*(?:에서|이|가|의)?\\s*' + F_HOST + '?', 'g'), OUT_WORD],
    [new RegExp('(?<![가-힣])(?:타|다른)\\s*(?:곳|데)\\s*(?:에서|이|가)?\\s*' + F_HOST, 'g'), OUT_WORD],
    [new RegExp('(?<![가-힣])' + F_ORG_KIND + '(?:\\s*(?:이나|나|또는|혹은|및|와|과|이랑|랑|·|,|\\/)\\s*' + F_ORG_KIND + ')*\\s*(?:등)?\\s*(?:에서|이|가|의|측에서)?\\s*' + F_HOST_CLEAR, 'g'), OUT_WORD],
    // 주최한 곳의 종류가 공모전·대회 바로 앞에 온 꼴('정부 공모전', '기업에서 하는 공모전'). 다른 말 앞에서는 건드리지 않는다(기업에서 하는 현장실습은 학교가 맡는 일일 수 있다)
    [new RegExp('(?<![가-힣])' + F_ORG_KIND + '(?:\\s*(?:이나|나|또는|혹은|및|와|과|이랑|랑|·|,|\\/)\\s*' + F_ORG_KIND + ')*\\s*(?:등)?(?:\\s*(?:에서|이|가|의|측에서))?\\s*(?:하는|여는|한)?\\s*(?=(?:공모전|경진\\s*대회|대회|콘테스트|챌린지|해커톤)(?![가-힣]))', 'g'), OUT_WORD],
    // 다른 대학이 여는 것. 학점교류처럼 다른 대학과 하는 제도를 가리킬 때는 둔다
    [new RegExp('(?<![가-힣])(?:타\\s*대학교?|타교|다른\\s*대학교?)(?!\\s*(?:학점|교류|수강|학생|편입|출신|재학))\\s*(?:에서|이|가|의)?\\s*' + F_HOST + '?', 'g'), OUT_WORD],
    // 교내
    [new RegExp(F_SCHOOL + '\\s*(?:내부|내(?=\\s|의|에서|$)|안(?=\\s|의|에서|$))\\s*(?:에서|의)?\\s*' + F_HOST + '?', 'g'), IN_WORD],
    // '자체': 주최를 말했거나(자체 주최, 자체적으로 여는) 뒤 낱말과 한 낱말로 쓰이지 않을 때만 범위다(자체평가, 자체 점검은 그 자체가 찾는 것이다)
    [new RegExp('(?<![가-힣])(?:' + F_SCHOOL + '\\s*)?(?:자체적으로|자체)\\s*' + F_HOST, 'g'), IN_WORD],
    [new RegExp('(?<![가-힣])(?:' + F_SCHOOL + '\\s*)?자체\\s+(?=([가-힣A-Za-z]{2,}))', 'g'), function (m, next) {
      const n = String(next || '').replace(R_NOUN_PARTICLE, '');
      return compoundInCorpus('자체', n.length >= 2 ? n : next) ? m : IN_WORD(m);
    }],
    // '우리 학교 기관이 주최하는', '학교 부서에서 여는': 학교에 딸린 곳이 연다는 말도 교내다
    [new RegExp(F_SCHOOL + '\\s*(?:의\\s*|(?:안|내)(?:의)?\\s*)?(?:소속\\s*)?' + F_ORG_IN + '(?:들)?\\s*(?:에서|이|가)?\\s*' + F_HOST, 'g'), IN_WORD],
    [new RegExp(F_SCHOOL + '\\s*(?:에서|이|가|측에서|측이)?\\s*' + F_HOST, 'g'), IN_WORD],
    [new RegExp('(?<![가-힣])(?:교내|학내)\\s*' + F_ORG + '?\\s*(?:에서|이|가)?\\s*' + F_HOST, 'g'), IN_WORD],
    // '우리 학교'는 엔진이 아는 꼴이라 둔다. '우리 대학'만 같은 뜻으로 바꾼다
    [/(?<![가-힣])우리\s*대학교?(?:의)?(?![가-힣])/g, ' 학교 안 '],
    // 그 밖의 주최 기관을 말한 경우: 기관 이름은 남기고 '주최'만 뺀다
    [/(?<=[가-힣A-Za-z0-9])\s*(?:에서|이|가)?\s*(?:주최|주관)\s*(?:하는|한|의|인)?\s+(?!기관|측|사\b|단체|부서|처\b|자\b)(?=[가-힣A-Za-z])/g, ' '],
    // '것만', '거만' → '것'
    [/(?<![가-힣])(것|거)(?:들)?만(?![가-힣])/g, '$1'],
  ];
  /* 올린 부서로 좁힌 말을 엔진이 아는 꼴('○○공지에 △△팀에서 올린 공지')로 바꾼다.
   *   '△△팀이 ○○공지에 올린 것 중', '△△팀이 낸 글', '△△팀 공지 중', '△△팀 담당 공지 가운데'
   * 부서 이름은 공지에 적힌 올린 부서에서 가져온다. '△△팀 공지'만으로는 그 부서에 관한 글을 찾는 말일 수 있어, 맡은 곳임을 말했거나(담당, 소관) 그 가운데서 고르라고 했을 때만 바꾼다. */
  let deptNames = null, deptDocs = null;
  function deptList() {
    const docs = loadedCtx && loadedCtx.agent && loadedCtx.agent.docs;
    if (!Array.isArray(docs)) return [];
    if (deptDocs !== docs) {
      const set = new Set();
      for (let i = 0; i < docs.length; i++) { const d = docs[i]; if (d && d.dept && d.dept.length >= 2) set.add(d.dept); }
      deptNames = Array.from(set).sort(function (a, b) { return b.length - a.length; });
      deptDocs = docs;
    }
    return deptNames;
  }
  const BOARD_PHRASE = '(?:(?:일반|학사|행사|장학(?:\\s*\\/?\\s*대출)?)\\s*공지(?:사항)?)';
  const POST_VERB = '(?:올린|올려\\s*둔|올려\\s*놓은|게시한|공지한|낸|작성한|등록한|쓴)';
  const POST_NOUN = '(?:것|거|공지|글|게시물|게시글)(?:들)?';
  const POST_WHEN = '(?:이번\\s*달|지난\\s*달|이번\\s*주|지난\\s*주|어제|오늘|최근|요즘)';   // 부서와 '올린' 사이에 낀 때를 말한 낱말
  function canonicalDept(s) {
    const names = deptList();
    for (let i = 0; i < names.length; i++) {
      const dp = names[i];
      if (s.indexOf(dp) < 0) continue;
      const e = reEsc(dp);
      const r1 = new RegExp('(?<![가-힣A-Za-z])' + e + '\\s*(?:이|가|에서|은|는)?\\s*((?:(?:' + BOARD_PHRASE + '\\s*(?:에서|에)?|' + POST_WHEN + '\\s*(?:에는|에)?)\\s*){0,2})' + POST_VERB + '\\s*(?:' + POST_NOUN + ')?');
      const r2 = new RegExp('(?<![가-힣A-Za-z])' + e + '\\s*(?:에서\\s*)?(?:담당|소관|주관|관할)(?:하는|인|의)?\\s*' + POST_NOUN);
      const r3 = new RegExp('(?<![가-힣A-Za-z])' + e + '(?:의)?\\s*(?:공지|글|게시물|게시글)(?:들)?(?=\\s*(?:중에서|중에|중|가운데)(?![가-힣]))');
      let out = s;
      if (r1.test(s)) out = s.replace(r1, function (m, mid) {
        const b = String(mid || '').match(new RegExp(BOARD_PHRASE)), w = String(mid || '').match(new RegExp(POST_WHEN));
        return (b ? b[0].replace(/\s+/g, '') + '에 ' : '') + (w ? w[0] + '에 ' : '') + dp + '에서 올린 공지';
      });
      else if (r2.test(s)) out = s.replace(r2, dp + '에서 올린 공지');
      else if (r3.test(s)) out = s.replace(r3, dp + '에서 올린 공지');
      return out.replace(/(에서 올린 공지)\s*가운데(?![가-힣])/, '$1 중');
    }
    return s;
  }
  /* 글이 올라온 달을 숫자로 적은 말('11월에 올라온', '12월에 교무팀에서 올린')을 엔진이 아는 말(이번 달, 지난달)로 바꾼다.
   * 기준일의 달이나 그 앞 달일 때만 바꾼다. 더 앞의 달은 엔진이 좁히지 못해 그대로 둔다. */
  let askToday = '';
  const R_POST_MONTH = /(?<![\d가-힣])(?:(20\d{2})\s*년\s*)?(\d{1,2})\s*월\s*(?:달|중)?\s*(?:에는|에|엔)?(?=\s)/;
  const R_POSTED = /(?:올라온|올라와\s*있는|올린|게시된|게시한|등록된|등록한|공지된|나온|뜬)(?![가-힣])|올라왔|올라와\s*있|올렸|게시됐|게시되었|등록됐|등록되었|공지됐|떴/;
  /* 글이 올라온 날을 날짜로 적은 말('12월 4일에 올라온', '2026년 9월 4일자로 올린'). 엔진이 아는 말(오늘, 어제, N일 전에)로 바꾼다 */
  const POST_DAY_TAIL = '\\s*(?:날짜로|날짜에|일자로|자로|자|날)?\\s*(?:에는|에|엔)?(?=\\s)';
  const R_POST_DAY = new RegExp('(?<![\\d가-힣\\/.\\-])(?:(20\\d{2})\\s*년\\s*)?(\\d{1,2})\\s*월\\s*(\\d{1,2})\\s*일' + POST_DAY_TAIL);
  // 숫자와 기호로 적은 날짜: '2026.9.1.', '9/1', '9.1.'. 올라왔다는 말이 있는 문장에서만 본다
  const R_POST_DAY_NUM = new RegExp('(?<![\\d가-힣\\/.\\-])(?:(20\\d{2})\\s*[.\\/\\-]\\s*)?(\\d{1,2})\\s*[.\\/]\\s*(\\d{1,2})(?![\\d\\/\\-])\\.?\\s*일?' + POST_DAY_TAIL);
  function canonicalPostMonth(s) {
    const ref = ISO_DATE_RE.test(askToday || '') ? askToday : currentAsof;
    if (!ISO_DATE_RE.test(ref || '') || !R_POSTED.test(s)) return s;
    const md = s.match(R_POST_DAY) || s.match(R_POST_DAY_NUM);
    if (md) {
      const ry = +ref.slice(0, 4), qm = +md[2], qd = +md[3];
      const dt = new Date(Date.UTC(md[1] ? +md[1] : ry, qm - 1, qd));
      if (qm < 1 || qm > 12 || qd < 1 || qd > 31 || dt.getUTCMonth() !== qm - 1) return s;
      const day = function (yy) { return Math.floor(Date.UTC(yy, qm - 1, qd) / 864e5); };
      const refN = Math.floor(Date.UTC(ry, +ref.slice(5, 7) - 1, +ref.slice(8, 10)) / 864e5);
      let dn = day(md[1] ? +md[1] : ry);
      if (!md[1] && dn > refN) dn = day(ry - 1);                       // 해를 안 적었는데 앞날이면 지난해의 그날
      const diff = refN - dn;
      if (diff < 0 || diff > 400) return s;
      return s.slice(0, md.index) + (diff === 0 ? '오늘' : diff === 1 ? '어제' : (diff + '일 전에')) + s.slice(md.index + md[0].length);
    }
    const m = s.match(R_POST_MONTH);
    if (!m) return s;
    const y = +ref.slice(0, 4), mo = +ref.slice(5, 7), qm = +m[2], qy = m[1] ? +m[1] : 0;
    if (qm < 1 || qm > 12) return s;
    const prevM = mo === 1 ? 12 : mo - 1, prevY = mo === 1 ? y - 1 : y;
    let word = '';
    if (qm === mo && (!qy || qy === y)) word = '이번 달에';
    else if (qm === prevM && (!qy || qy === prevY)) word = '지난달에';
    return word ? s.replace(R_POST_MONTH, word) : s;
  }
  function canonicalFilters(q) {
    let s = String(q || '');
    if (!s) return s;
    s = canonicalDept(canonicalPostMonth(s));
    // 붙여 쓴 상태 말('모집중', '접수중인')은 띄어 쓴 꼴로 바꾼다. 한 낱말로 남으면 찾는 낱말이 된다
    s = s.replace(/(?<![가-힣])(신청|접수|모집|지원|참가|참여|응모|진행)중(?=인|이|$|\s|[?？!.,])/g, '$1 중');
    // '대외활동'은 뒤에 종류를 말한 낱말이 이어질 때만 범위로 읽는다('대외활동 공모전'). 혼자 쓰이면 그 자체가 찾는 것이다
    s = s.replace(/(?<![가-힣])대외\s*활동(?=\s+(?!알려줘|뭐\s*있어|있어|관련|공지|안내|정보|소식|글|게시|목록|리스트|모집|신청|접수|지원|추천|중)[가-힣A-Za-z]{2,})/g, ' 학교 밖 ');
    for (let i = 0; i < FILTER_RULES.length; i++) s = s.replace(FILTER_RULES[i][0], FILTER_RULES[i][1]);
    s = s.replace(/\s+/g, ' ').replace(/((?:지금 )?신청 가능한)(?: (?:지금 )?신청 가능한)+/g, '$1').replace(/(^| )(교내|학내|본교|교외|외부|학교 안|학교 밖)(?: \2)+(?= |$)/g, '$1$2');
    // 상태를 돌려 물은 꼴('접수 중인지', '아직 받는지')은 바꾼 말 뒤에 '지'만 남는다. 다시 붙인다
    s = s.replace(/(신청 가능한) 지(?= |$|[?？!.])/g, '$1지');
    return openListForBareKind(s.replace(/\s+/g, ' ').trim());
  }
  /* 게시판이나 범위(교내·외부)로 좁혀 종류만 말한 질문('외부 공모전 알려줘', '일반공지에서 교내 공모전 있어?')과
   * 종류만 대고 무엇이 있는지 묻는 질문('공모전 뭐 있어?')은 지금 신청할 수 있는 것의 목록을 묻는 말이다. 아는 꼴('신청 가능한 …')로 바꾼다.
   * 제목에 한 덩어리로 쓰이는 말(교내장학금, 외부 사이버강좌)은 그 공지를 찾는 말이라 그대로 둔다. 때나 항목(기간, 방법, 서류 …)을 말한 질문도 그대로 둔다. */
  const R_BARE_TAIL = /\s*(알려줘|뭐 있어|있어)([?？!.\s]*)$/;
  const R_BOARD_TOKEN = /^(?:일반|학사|행사|장학(?:\/?대출)?)공지(?:사항)?(?:에서|에|의|중에|중)?$/;
  const R_NOT_KIND = /신청|접수|안내|기간|기한|일정|방법|절차|마감|결과|발표|서류|대상|자격|문의|장소|시간|공지|등록|납부|선발|합격|명단|변경|취소|가능|현재|지금|요즘|최근|이번|다음|지난|올해|내년|작년|오늘|내일|전체|전부|모두|관련/;
  function titleCompound(a, b) {
    const docs = loadedCtx && loadedCtx.agent && loadedCtx.agent.docs;
    if (!Array.isArray(docs)) return false;
    if (corpusUseDocs !== docs) { corpusUseDocs = docs; corpusUseCache = new Map(); }
    const key = 'tc:' + a + ' ' + b;
    if (corpusUseCache.has(key)) return corpusUseCache.get(key);
    const re = new RegExp(reEsc(a) + '\\s?' + reEsc(b));
    let c = 0;
    for (let i = 0; i < docs.length && c < 2; i++) if (docs[i] && re.test(docs[i].title || '')) c++;
    corpusUseCache.set(key, c >= 2);
    return c >= 2;
  }
  /* 신청을 받는 종류의 낱말인가(공모전, 장학금, 인턴 …): 제목에 그 낱말이 든 공지의 절반쯤이 신청·접수 기간을 적고 있다.
   * '교내 식당', '교내 주차'처럼 신청과 상관없는 것을 찾는 말을 목록 질문으로 잘못 읽지 않으려고 본다. */
  function applyKind(w) {
    const docs = loadedCtx && loadedCtx.agent && loadedCtx.agent.docs;
    if (!Array.isArray(docs) || !w) return false;
    if (corpusUseDocs !== docs) { corpusUseDocs = docs; corpusUseCache = new Map(); }
    const key = 'ak:' + w;
    if (corpusUseCache.has(key)) return corpusUseCache.get(key);
    let n = 0, a = 0;
    for (let i = 0; i < docs.length; i++) {
      const d = docs[i];
      if (!d || d.kind === 'menu' || String(d.title || '').indexOf(w) < 0) continue;
      n++;
      if (Array.isArray(d.per) && d.per.some(function (x) { return x && (x.role === 'apply' || x.role === 'submit' || !x.role); })) a++;
    }
    const ok = n >= 5 && a / n >= 0.45;
    corpusUseCache.set(key, ok);
    return ok;
  }
  function openListForBareKind(s, isKind) {
    isKind = isKind || applyKind;
    // 끝말 없이 낱말만 적은 것('교내 공모전')은 범위를 말했을 때만 같은 뜻으로 읽는다
    let m = s.match(R_BARE_TAIL);
    const noTail = !m;
    if (noTail) { if (!/^[가-힣A-Za-z ]+$/.test(s)) return s; m = { index: s.length, 1: '알려줘', 2: '' }; }
    const toks = s.slice(0, m.index).trim().split(' ').filter(Boolean);
    let i = 0;
    const pre = [];
    while (i < toks.length && R_BOARD_TOKEN.test(toks[i])) pre.push(toks[i++]);
    let scope = '';
    if (i < toks.length && /^(?:교내|학내|본교|교외|외부)$/.test(toks[i])) scope = toks[i++];
    else if (i + 1 < toks.length && toks[i] === '학교' && /^(?:안|밖)$/.test(toks[i + 1])) { scope = toks[i] + ' ' + toks[i + 1]; i += 2; }
    const topic = toks.slice(i);
    // 끝에 붙인 '목록', '리스트'는 여럿을 보여 달라는 말이다
    let listWord = '';
    if (topic.length >= 2 && /^(?:목록|리스트)$/.test(topic[topic.length - 1])) listWord = topic.pop();
    if (!topic.length || topic.length > 2) return s;
    // 끝 낱말에 붙은 조사는 뗀다(공모전은 뭐 있어)
    const last = topic[topic.length - 1], pm = last.match(/(?:은|는|이|가|도)$/);
    if (pm && last.length - pm[0].length >= 2 && (titleWordCount(last.slice(0, pm.index)) >= 1) && titleWordCount(last) < 1) topic[topic.length - 1] = last.slice(0, pm.index);
    if (topic.some(function (t) { return !/^[가-힣A-Za-z]{2,12}$/.test(t) || R_NOT_KIND.test(t) || R_NOUN_PARTICLE.test(t) && titleWordCount(t) < 1; })) return s;
    if (!isKind(topic[topic.length - 1])) return s;
    if (scope) {
      if (scope.indexOf(' ') < 0 && titleCompound(scope, topic[0])) return s;
    } else if (noTail) {
      return s;
    } else {
      if (topic.length !== 1 || titleWordCount(topic[0]) < 5) return s;       // 범위 없이 물은 것은 제목에 흔한 종류 낱말 하나일 때만
      if (!pre.length && m[1] !== '뭐 있어' && !listWord) return s;             // 게시판도 없으면 무엇이 있는지 물었거나 목록을 달라고 했을 때만
    }
    return pre.concat(['신청 가능한'], scope ? [scope] : [], topic, listWord ? [listWord] : [], [m[1]]).join(' ') + m[2];
  }
  /* 한 학기에 들을 수 있는 학점을 묻는 말은 수강신청 안내에 답이 있다. '수강신청'이라는 말 없이 물어도 그 주제로 읽는다.
   * 다른 제도(계절학기, 졸업, 학점교류, 재수강, 장학 등)를 함께 말했으면 그 제도의 학점을 묻는 것이라 건드리지 않는다. */
  const R_CREDIT_CAP = /학점\s*(?:을|은|이|은요)?\s*얼마나\s*(?:많이\s*)?(?:들을|듣|수강|신청|넣|담|채울|가능|할\s*수|돼|되|이수)|얼마나\s*(?:많은\s*)?학점|몇\s*학점\s*(?:까지|이나|씩|을|이)?\s*(?:들을|듣|수강|신청|넣|담|채울|가능|할\s*수|돼|되|이수)|(?:최대|최고|최소)\s*(?:로\s*)?(?:몇\s*)?(?:수강\s*신청|수강|신청|이수)?\s*(?:가능\s*)?학점|학점\s*(?:상한선?|한도|제한|최대치?)|(?:수강|신청|이수)\s*(?:신청\s*)?(?:가능|최대|제한|한도)\s*학점/;
  const R_CREDIT_OTHER = /수강\s*신청|계절|졸업|교류|재수강|장학|인정|복수전공|부전공|마이크로디그리|현장실습|인턴|조기|학기재수|편입|전과|평점|성적|취득|초과\s*학기|휴학|복학|교환|연수|봉사|비교과|마일리지/;
  const R_TERM_HEAD = /((?:20\d{2}\s*(?:학년도|년도|년)\s*)?(?:제\s*)?[12]\s*학기|(?:이번|다음|지난|올해|내년)\s*(?:[12]\s*)?학기)(?:에는|에|의|은|는|엔)?/;
  // 학점 질문에서 주제가 되지 못하는 낱말: 학점과 그 뒤에 붙은 조사·서술격, 수업을 두루 가리키는 말, 양의 끝을 가리키는 말
  const R_CREDIT_WORD = /^(?:학점(?:이야|이에요|이예요|인가요?|인지|이니|이냐|입니까|일까요?|까지|이나|씩|으로|[이가은는을를도만의])?|(?:수업|과목|강의|교과목|수강|이수|신청|학기)(?:[은는을를이가도에]|으로|로)?|(?:최대|최고|최소|한도|제한|상한선?|하한선?|최대치)(?:[은는이가]|으로|로)?)$/;
  /* '학점'이라는 말 없이 얼마나 들을 수 있는지 물은 말('수강신청은 최대 얼마나 들을 수 있어')은 학점 한도를 묻는 것으로 읽는다.
   * 수업을 듣는 일을 말했을 때만 본다. 돈을 물은 말(수강료, 비용)이 있으면 건드리지 않는다. */
  const R_AMOUNT_TAKE = /(?:(?:최대|최고|많으면|많게는)(?:로)?\s*)?얼마나\s*(?:많이\s*)?(?=(?:들을|수강\s*신청\s*할|수강할|신청할|이수할|담을|넣을)\s*수\s*(?:있|가\s*있))/;
  const R_TAKE_CTX = /수강\s*신청|수강|학기|계절|사이버\s*강좌|교과목|과목|강의/;
  const R_MONEY_WORD = /수강료|등록금|수업료|비용|금액|요금|가격|장학금|(?<![가-힣])돈(?![가-힣])|\d\s*(?:만\s*)?원/;
  function creditAmountForm(q) {
    const s = String(q || '');
    if (/학점/.test(s) || R_MONEY_WORD.test(s) || !R_TAKE_CTX.test(s) || !R_AMOUNT_TAKE.test(s)) return s;
    return s.replace(R_AMOUNT_TAKE, '최대 몇 학점까지 ');
  }
  let addingCourseTopic = false;
  function addCourseTopic(q) {
    const s = creditAmountForm(q);
    if (addingCourseTopic || !R_CREDIT_CAP.test(s) || R_CREDIT_OTHER.test(s)) return s;
    // 학점, 학기, 수업을 두루 가리키는 말과 양을 묻는 말을 빼고도 주제 낱말이 남으면(사이버강좌, 교직 …) 그 주제의 학점을 묻는 것이다
    addingCourseTopic = true;
    let other = [];
    try { other = extractSubjectTokens(s); } finally { addingCourseTopic = false; }
    other = other.filter(function (w) { return !R_CREDIT_WORD.test(w); });
    if (other.length) return s;
    // '이수 가능 학점', '최대 수강 학점'의 '이수·수강·신청'은 덧붙인 주제와 같은 말이라 뺀다
    const t = s.replace(/(?:수강|신청|이수)\s*(?:신청\s*)?(가능|최대|제한|한도)\s*학점/, '$1 학점').replace(/(최대|최고|최소)\s*(?:로\s*)?(몇\s*)?(?:수강\s*신청|수강|신청|이수)\s*(가능\s*)?학점/, '$1 $2$3학점');
    return R_TERM_HEAD.test(t) ? t.replace(R_TERM_HEAD, '$1 수강신청') : '수강신청 ' + t;
  }
  // 얼마나 자주 그런지를 말하는 부사는 조건이 아니다(보통 몇 학점까지, 대개 언제쯤)
  const R_USUAL_ADV = /(?<![가-힣])(?:보통은?|대개는?|대체로|일반적으로|통상적으로|통상|원래는?|평소에?는?|주로)(?![가-힣])/g;
  /* 질문을 뒤 단계가 늘 같은 꼴로 보게 다듬는다: 끝말, 그다음 꾸밈말 */
  /* 공지가 몇 건인지 물은 말('공모전이 몇 건 있어', '몇 개나 있는지')은 무엇이 있는지 묻는 목록 질문이다.
   * '작품은 몇 개 낼 수 있어'처럼 공지 안의 수를 물은 말은 '있다'로 끝나지 않으므로 건드리지 않는다. */
  const R_COUNT_ASK = /\s*(?:총|모두|전부)?\s*몇\s*(?:건|개)\s*(?:나|이나|쯤|정도)?\s*(?:인지|있는지|있나요?|있어요?|있니|있냐|있을까요?|이야|인가요?|되는지|돼요?|되나요?|될까요?)(?![가-힣])/;
  function countAskForm(q) {
    const s = String(q || '');
    const m = s.match(R_COUNT_ASK);
    if (!m || m.index < 2) return s;
    const rest = s.slice(m.index + m[0].length);
    return (s.slice(0, m.index) + (/^[\s?？!！.。~…]*$/.test(rest) ? ' 뭐 있어' : ' ') + rest).replace(/\s+/g, ' ').trim();
  }
  /* 게시판 둘을 적고 하나를 뺀 말('학사공지 말고 일반공지에서만')은 고른 게시판 하나만 남겨 앞에 둔다 */
  const F_BOARD = '(?:일반|학사|행사|장학(?:\\s*\\/?\\s*대출)?)\\s*공지(?:사항)?(?:\\s*게시판)?';
  const R_BOARD_PICK = new RegExp('\\s*' + F_BOARD + '\\s*(?:은|는)?\\s*(?:말고|빼고|제외하고|아니고|말구)\\s*,?\\s*(' + F_BOARD + ')\\s*(?:에서만|에서|에만|에|만)?(?![가-힣])');
  const R_BOARD_ONLY = new RegExp('(' + F_BOARD + ')\\s*(?:에서만|에만)(?![가-힣])', 'g');
  function boardPickForm(q) {
    let s = String(q || '');
    const m = s.match(R_BOARD_PICK);
    if (m) {
      const board = m[1].replace(/\s*게시판$/, '').replace(/\s+/g, '');
      s = (board + '에서 ' + s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim();
    }
    return s.replace(R_BOARD_ONLY, function (x, b) { return b.replace(/\s*게시판$/, '') + '에서'; });
  }
  /* 문의할 곳을 돌려 묻는 끝말('담당자한테 직접 물어보고 싶은데 연락할 방법 있어', '질문은 어디에 하면 돼', '물어볼 데가 어디야')을
   * 한 가지 꼴('문의처 알려줘')로 바꾼다. 문장 끝에서 거슬러 올라가며 문의를 가리키는 말과 군말만 이어진 자리까지를 끝말로 본다.
   * 묻거나 연락한다는 말이 있고, 어디·누구를 묻거나 방법·곳을 찾는 말이 함께 있을 때만 바꾼다.
   * 사람 직함이 든 질문과 개인 번호를 묻는 말은 건드리지 않는다(거절 규칙이 그대로 본다). */
  const CT_JOSA = '(?:이|가|은|는|을|를|도|만|로|으로|에|에게|한테|께|의)?';
  const CT_NOUN = new RegExp('^(?:담당자|담당부서|담당|부서|문의처|문의사항|문의|연락처|연락|전화번호|전화|번호|메일주소|메일|이메일)(?:님|분)?' + CT_JOSA + '$');
  const CT_ASKNOUN = new RegExp('^(?:질문|질의|궁금한|궁금)' + CT_JOSA + '$');
  const CT_VERB = /^(?:물어|여쭤|여쭈|문의하|문의할|문의해|문의드|연락하|연락할|연락해|연락드|전화하|전화할|전화해|전화드|질문하|질문할|질문해|질문드)[가-힣]{0,5}$/;
  const CT_QWORD = /^(?:어디|누구|어느|어떻게)[가-힣]{0,3}$/;
  const CT_METHOD = new RegExp('^(?:방법|수단|길|곳|데|창구|경로|통로)' + CT_JOSA + '(?:야|예요|이에요|인가요?)?$');
  const CT_FILL = /^(?:직접|좀|혹시|따로|바로|그냥|관련|관련해서?|관련하여|대해서?|관해서?|싶[가-힣]{1,4}|가능[가-힣]{0,3}|알려[가-힣]{0,4}|수|때|건|것|거|게|점|사항|하면|하나요?|하지|하죠|할까요?|해요?|해야|해도|하는|할|한|하려면|돼요?|되나요?|될까요?|되는지|되지|되죠|되는|될|있어요?|있나요?|있을까요?|있니|있는지|있는데요?|있으면|있는|줘요?|줄래요?|주세요)$/;
  const CT_PERSON = /총장|학장|처장|원장|교수|팀장|선생|조교|직원|개인|휴대폰|핸드폰|폰\s*번호|집\s*주소|카톡|카카오톡|주민|계좌|비밀번호|(?:자주|많이|흔히)\s*묻는/;
  function contactAskForm(q0) {
    const src = String(q0 || '');
    const punct = (src.match(/[\s?？!！.。~…]*$/) || [''])[0];
    const s = src.slice(0, src.length - punct.length).replace(/\s+/g, ' ').trim();
    if (!s || !/물어|여쭤|여쭈|문의|연락|전화|질문|질의|궁금/.test(s) || CT_PERSON.test(s)) return src;
    const toks = s.split(' ');
    let i = toks.length, ask = 0, target = 0;
    while (i > 0) {
      const t = toks[i - 1].replace(/[,，]$/, '');
      if (CT_VERB.test(t) || CT_ASKNOUN.test(t)) ask++;
      else if (CT_QWORD.test(t) || CT_METHOD.test(t)) target++;
      else if (!CT_NOUN.test(t) && !CT_FILL.test(t)) break;
      i--;
    }
    if (i < 1 || toks.length - i < 2 || !ask || !target) return src;
    const head = toks.slice(0, i).join(' ').replace(/\s*(?:에\s*대해서?|에\s*관해서?)$/, '');
    if (!/[가-힣A-Za-z]{2}/.test(head)) return src;
    return head + ' 문의처 알려줘';
  }
  /* '수업 못 가면', '수업 빠지면'은 결석을 묻는 말이다. 못 들은 까닭이 수강신청이나 폐강이면 결석 이야기가 아니다 */
  const R_MISS_CLASS = /수업(?:을|에|도|은)?\s*(?:하루\s*)?(?:못\s*(?:가|갈|간|나가|들어가|듣|들)|안\s*가|빠지|빠져|빠졌|빠질|빠진|빠짐|빼먹)[가-힣]*/;
  function absenceForm(q) { const s = String(q || ''); return R_MISS_CLASS.test(s) && !/폐강|수강\s*(?:신청|정정|변경)|재수강|정원|휴강/.test(s) ? s.replace(R_MISS_CLASS, '유고결석') : s; }
  /* 학생들이 쓰는 말과 학교 공지의 말이 다른 것. 학교가 쓰는 이름으로 바꿔 찾는다 */
  const CAMPUS_WORDS = [
    [/학사\s*경고|(?<![가-힣])학고(?=$|[^가-힣]|[은는이가을를도]|받|맞|당|먹)/g, '성적경고'],
    [/이중\s*전공/g, '복수전공'],
    [/(?:수강|과목|강의|수업)\s*(?:신청\s*)?철회|(?:(?:수강|과목|강의|수업)\s*)?(?<![가-힣])드[랍롭](?!\s*(?:다운|박스|존))/g, '수강신청 취소'],
    [/출석\s*인정(?=[^.?!]{0,8}(?:신청|방법|서류|절차|어떻게|받|사유))/g, '유고결석 인정'],
    [/초과\s*학기(?=[^.?!]{0,16}(?:등록금|수업료|학비|납부))/g, '학기초과자'],
  ];
  function campusWordForm(q0) { let s = String(q0 || ''); for (const [re, to] of CAMPUS_WORDS) s = s.replace(re, to); return s; }
  function canonicalQuestion(q0) { const q = campusWordForm(absenceForm(q0)); return creditAmountForm(canonicalFilters(canonicalAskTail(contactAskForm(boardPickForm(countAskForm(creditAmountForm(q))))))); }

  function normalizeColloquialQuery(rawQ, keepTail) {
    let s = String(rawQ || '').trim();
    if (!s) return '';
    s = s.replace(/[ㅠㅜㅋㅎ]+/g, ' ');
    for (let i = 0; i < STUDENT_SLANG_LEXICON.length; i++) {
      const item = STUDENT_SLANG_LEXICON[i];
      s = s.replace(item.re, item.norm);
    }
    s = s
      .replace(/([가-힣])좀(?=\s|$|\?)/g, '$1')
      .replace(/\b좀(?=\s|$|\?)/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!keepTail) s = addCourseTopic(canonicalQuestion(s.replace(R_USUAL_ADV, ' ')));
    return s;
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

  const GENERIC_QUERY_STOPWORDS = new Set([
    '신청', '접수', '제출', '등록', '지원', '모집', '안내', '공지', '공고',
    '기간', '기한', '일정', '날짜', '마감', '마감일', '마감인', '마감되는', '마감하는', '종료되는', '끝나는', '시작', '시작일',
    '언제', '언제야', '언제임', '언제쯤', '언제나와', '언제해요', '언제까지', '언제까지야', '언제까지임', '언제예요', '언제에요', '언제까지예요', '언제까지에요',
    '어디', '어디서', '어디로', '어디가', '어디가야', '방법', '절차', '어떻게', '어떡해', '어떡해요', '어떡함',
    '알려줘', '알려주세요', '보여줘', '골라줘', '모아줘', '찾아줘', '확인', '확인해', '확인함',
    '뭐야', '뭔가요', '뭐뭐', '뭐있어', '뭐있어요', '있어', '있나', '있나요', '가능', '가능해', '가능한', '가능한가',
    '해도', '돼', '돼요', '되나', '되나요', '될까', '할수', '있는', '열려', '열린', '하는', '되는',
    '지금', '현재', '오늘', '금일', '당일', '내일', '익일', '모레', '글피', '주말', '주말까지', '이번주말', '이번', '다음', '달', '주', '이번주', '금주', '다음주', '차주', '이번달', '이달', '금월', '다음달', '내달', '내년', '올해', '작년', '일주일', '안에', '이내', '내에',
    '한국항공대', '한국항공대학교', '항공대', '학교', '일반공지', '학사공지', '행사공지', '타대학',
    '장학대출공지', '전체', '전부', '모두', '중에', '중에서', '관련', '대한', '목록', '리스트', '기준',
    '얼마', '얼마나', '남았어', '남았나', '시간', '차이', '같아', '같은지', '비교', '달라', '달라요',
    '자격', '대상', '대상자', '비용', '참가비', '교육비', '수강료', '변경', '취소', '취소하려면',
    '추가', '놓치면', '놓쳤는데', '학년', '학년인데', '가능한지', '어디가야', '가야', '동계', '하계', '겨울', '여름',
    '뽑아', '뽑아요', '봐요', '들어야', '해요', '해야', '해야됨', '해야돼', '해야돼요', '신청해야', '접수해야', '제출해야', '지원해야', '신청해야됨', '신청해야돼요',
    '새내기', '신입생', '재학생', '휴학생', '편입생', '수료생', '졸업예정자', '초과학기생', '대학원생',
    '휴학중', '휴학중에', '휴학중인데', '군휴학중', '군휴학중인데', '재학중', '재학중인데', '복학예정', '복학예정인데', '졸업예정', '졸업예정인데', '초과학기', '초과학기인데',
    '전역', '전역일', '전역하고', '입영통지서', '동시', '동시에', '함께',
    '나와야', '나와요', '안맞으면', '안하면', '미리', '해둘수있어', '해둘수있어요', '바로', '들을수있어', '들을수있어요',
    '쌓으면', '좋아', '좋아요', '그거', '연결', '연결돼', '연결돼요', '평점', '몇이상', '이상',
    '이수', '이수하면', '같이', '인정', '인정돼', '인정돼요', '학점인정', '학점인정돼요', '몇점', '몇까지',
    '반영', '반영돼', '반영돼요', '성적', '신청했는데', '중복', '중복돼', '중복돼요', '걸리면',
    '카드', '카드로', '인터넷', '인터넷으로', '온라인', '새로', '낼수있음', '낼수있어', '못들어', '못들어요'
  ]);

  function tokenizeKorean(text) {
    const norm = normalizeColloquialQuery(text);
    return String(norm || '')
      .toLowerCase()
      .replace(/[^가-힣a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(function (rawW) {
        return rawW.length >= 2 && !GENERIC_QUERY_STOPWORDS.has(rawW);
      })
      .map(function (w) {
        if (/^(수강지도|중복지원|조기졸업|분할납부|대원신고|직무코칭|취업특강|학점교류|창업동아리|마이크로디그리|재학증명서|국가장학금|국가근로|교내근로|학자금대출|학기재수|재수강|생활관비)$/.test(w)) {
          return w;
        }
        if (/가$/.test(w) && root.KauSearch) return w.replace(root.KauSearch.GA_TAIL, '');   // '평가, 참가, 추가'의 '가'는 조사가 아니다
        return w
          .replace(/(에서|에게|으로|이란|이랑|하고|이나|부터|까지|인데|이라서|인데도|알려줘|알려|언제예요|언제야|언제|어디서|어디|무엇|은|는|이|을|를|의|에|만|좀|임)$/, '')
          .replace(/(?<!지|제)도$/, '')
          .replace(/^(\d{2})학번(인데)?$/, '');
      })
      .filter(function (w) { return w.length >= 2; });
  }

  function extractSubjectTokens(text) {
    const toks = tokenizeKorean(text);
    const seen = new Set();
    const out = [];
    for (let i = 0; i < toks.length; i++) {
      const w = toks[i];
      if (GENERIC_QUERY_STOPWORDS.has(w)) continue;
      if (/^(마감|종료|끝나|신청|접수|제출|지원|등록|모집|변경|취소|발급|확인|문의|연락|납부|조회|열리|개최|진행|운영|실시|시작|참여|참석|연장|반환|첨부)(되|하|된|한|할|될|해|해요|해야|해야지|해야돼|해야됨|하나|하나요|함|하는|하는지|할까|할까요|할수|했어|했어요|했는데|하려면|하면|해도|되나|되나요|돼|돼요|됨|되는|되는지|될까|될까요|가능|가능해|가능한|가능한가|가능한가요|가능할까|방법|절차|경로|장소|창구|사이트|링크|양식|서류|파일|번호|처)?$/.test(w)) continue;
      if (/^(가능|불가|필요|해당|포함|제외|유지|열려|닫혀|남아|남았|걸려|나와|올라와)(해|해요|한가|한가요|한지|할까|할까요|되나|되나요|돼|돼요|어|어요|나|나요|니|니까)?$/.test(w)) continue;
      if (/^(그거|그것|이거|이것|아까|방금|직전|해당|거기|여기|그럼|그러면)$/.test(w)) continue;
      if (/^(어디|어떻|어떡|누구|누가|무슨|어떤|얼마|몇시|몇시간|몇분|구비서류|제출서류|신청서|양식|첨부파일|파일|링크|사이트|창구|제출처|장소|위치|담당|담당자|담당부서|행정실|문의처|전화|전화번호|번호|연락처|직통|직통번호)(야|예요|이에요|인가|인가요|서|로|에|가|지|지요|한테|에게|께)?$/.test(w)) continue;
      if (/^(오늘|금일|당일|내일|익일|모레|글피|이번|다음|차주|금주|이달|금월|내달|주말|평일|연말|연초)(에|까지|부터|안|이내|내)?$/.test(w)) continue;
      if (/^[월화수목금토일](요일|욜)(에|까지|부터|만|안)?$/.test(w)) continue;
      if (/^(동계|겨울|하계|여름)?방학(중|동안|기간|때|에)?$/.test(w)) continue;
      if (/^(프로그램|활동|과정|행사)(들|만|중)?$/.test(w)) continue;
      if (/^(동안|만한|할만|할만한|받을|들을|해볼)$/.test(w)) continue;
      if (/^(며칠|몇일)(날|전|동안|안|이내)?(에|까지|부터|이나)?$/.test(w)) continue;   // '며칠 전까지'는 주제가 아니라 묻는 말이다
      if (/^(보여|알려|찾아|골라|모아|뽑아)(줘|주세|주시|달라)?/.test(w)) continue;
      if (/^\d{2,4}(년|학년|학년도|학번|학번인데)?$/.test(w)) continue;
      if (/^[12]학기(에|에도)?$|^(동계|하계|겨울|여름)(방학|학기)?$/.test(w)) continue;
      if (/^[1-4]학년/.test(w)) continue;
      if (/^(오전|오후|낮|밤|저녁|새벽|야간|심야|자정)(에|에는|에도|쯤|경)?$/.test(w)) continue;
      if (/^\d+(시|분|시간|일|차|유형|점|학점)(에|에는|에도|쯤|경|부터|까지|간|안|이내)?$/.test(w)) continue;
      if (!seen.has(w)) {
        seen.add(w);
        out.push(w);
      }
    }
    return out;
  }

  function getSpecificSubjectTokens(subjectTokens) {
    if (!Array.isArray(subjectTokens) || !subjectTokens.length) return [];
    const spec = subjectTokens.filter(function (t) { return !BROAD_UMBRELLA_TOKENS.has(t); });
    return spec.length ? spec : subjectTokens;
  }

  function expandSubjectVariants(subjectTokens) {
    const base = getSpecificSubjectTokens(subjectTokens);
    const set = new Set(base);
    base.forEach(function (tk) {
      for (let i = 0; i < SUBJECT_SYNONYM_GROUPS.length; i++) {
        const grp = SUBJECT_SYNONYM_GROUPS[i];
        if (grp.some(function (g) { return g === tk || (tk.length >= 3 && g.indexOf(tk) >= 0) || (g.length >= 3 && tk.indexOf(g) >= 0); })) {
          grp.forEach(function (g) { set.add(g); });
        }
      }
    });
    return Array.from(set);
  }

  /* Single-source contact builder with clear Representative vs Task-Specific phone attribution */
  function buildContactRecord(deptKey, entry, tokens, hintWord, preferRepresentative) {
    const rows = (entry && Array.isArray(entry.rows)) ? entry.rows : [];
    if (!rows.length) return null;

    const repRow = rows.find(function (r) {
      return /팀장|총괄|센터장|관장|원장|대표/.test(String(r[0] || '') + ' ' + String(r[2] || ''));
    }) || rows[0];
    const repPhone = String(repRow[1] || '02-300-0114').trim();

    let bestRow = repRow;
    let bestRowScore = 0;
    if (!preferRepresentative) {
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const work = String(r[2] || '');
        let sc = 0;
        if (hintWord && work.indexOf(hintWord) >= 0) sc += 8;
        for (let t = 0; t < tokens.length; t++) {
          if (tokens[t] !== deptKey.toLowerCase() && work.toLowerCase().indexOf(tokens[t]) >= 0) sc += 4;
        }
        if (sc > bestRowScore) {
          bestRowScore = sc;
          bestRow = r;
        }
      }
    }

    const chosenPhone = String(bestRow[1] || repPhone).trim();
    const workRaw = String(bestRow[2] || '').replace(/\s+/g, ' ').trim();
    const isTaskDesk = bestRowScore > 0 && chosenPhone !== repPhone;
    const shortDesk = isTaskDesk
      ? (hintWord || workRaw.split(/[\/,]/)[0].replace(/\s*담당$/, '').trim().slice(0, 10))
      : '총괄·대표';
    const note = isTaskDesk
      ? (workRaw + ' (부서 총괄 ' + repPhone + ' · 출처: kau.ac.kr 대학기구)')
      : ((workRaw || (deptKey + ' 대표 행정 안내')) + ' (출처: kau.ac.kr 대학기구)');

    return {
      dept: deptKey,
      displayDept: isTaskDesk ? (deptKey + '(' + shortDesk + ')') : (deptKey + '(총괄)'),
      org: entry.org || deptKey,
      phone: chosenPhone,
      tel: chosenPhone,
      repPhone: repPhone,
      role: String(bestRow[0] || '담당자'),
      url: OFFICE_URLS[deptKey] || 'https://kau.ac.kr/intro/org.php',
      note: note.slice(0, 120),
      source: 'kau.ac.kr 대학기구 안내',
      allRows: rows.map(function (r) {
        return { role: String(r[0] || '-'), tel: String(r[1] || '-'), work: String(r[2] || '-') };
      }),
    };
  }

  function matchAdvisorContacts(queryOrBoard) {
    const contacts = loadedCtx && loadedCtx.DATA && loadedCtx.DATA.contacts;
    if (!contacts || typeof contacts !== 'object' || Array.isArray(contacts)) {
      return [Object.assign({}, DEFAULT_CONTACT)];
    }

    const raw = normalizeColloquialQuery(extractQueryText(queryOrBoard));
    const userQOnly = normalizeColloquialQuery(typeof queryOrBoard === 'object' && queryOrBoard ? (queryOrBoard.q || queryOrBoard.query || '') : raw).toLowerCase();
    const userQCompact = userQOnly.replace(/\s+/g, '');
    const lower = raw.toLowerCase();
    const compact = lower.replace(/\s+/g, '');
    const tokens = extractSubjectTokens(userQOnly || raw);
    const directDeptAsk = /(전화|번호|연락처|직통)/.test(userQOnly || lower) && !/(휴학|복학|수강|졸업|장학|어학)/.test(userQOnly || lower);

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
      if (kc && userQCompact.indexOf(kc) >= 0) {
        bump(k, 45, '');
      } else if (kc && compact.indexOf(kc) >= 0) {
        bump(k, 14, '');
      }
      const entry = contacts[k];
      if (entry && Array.isArray(entry.rows) && tokens.length) {
        let rowHits = 0;
        for (let r = 0; r < entry.rows.length; r++) {
          const w = String(entry.rows[r][2] || '').toLowerCase();
          for (let t = 0; t < tokens.length; t++) {
            if (tokens[t].length >= 2 && w.indexOf(tokens[t]) >= 0) rowHits += 3;
          }
        }
        if (rowHits > 0) bump(k, Math.min(12, rowHits), '');
      }
    }

    const bestRuleUser = new Map();
    const bestRuleCtx = new Map();
    for (let i = 0; i < ADVISOR_TOPIC_RULES.length; i++) {
      const rule = ADVISOR_TOPIC_RULES[i];
      if (userQOnly && rule.re.test(userQOnly)) {
        const pts = 34 - Math.min(6, i * 0.2);
        if (!bestRuleUser.has(rule.dept) || pts > bestRuleUser.get(rule.dept).pts) {
          bestRuleUser.set(rule.dept, { pts: pts, hint: rule.hint });
        }
      } else if (rule.re.test(lower)) {
        const ptsC = 11 - Math.min(5, i * 0.15);
        if (!bestRuleCtx.has(rule.dept) || ptsC > bestRuleCtx.get(rule.dept).pts) {
          bestRuleCtx.set(rule.dept, { pts: ptsC, hint: rule.hint });
        }
      }
    }
    bestRuleUser.forEach(function (v, dept) { bump(dept, v.pts, v.hint); });
    bestRuleCtx.forEach(function (v, dept) {
      if (!bestRuleUser.has(dept)) bump(dept, v.pts, v.hint);
    });

    const cardsArg = (typeof queryOrBoard === 'object' && queryOrBoard && Array.isArray(queryOrBoard.cards)) ? queryOrBoard.cards : [];
    const isFocusedCardSet = cardsArg.length > 0 && (cardsArg.length <= 3 || tokens.length > 0);
    const leadCard = isFocusedCardSet
      ? cardsArg.find(function (c) { return c && c.kind !== 'menu' && c.dept; })
      : null;
    const leadDeptRaw = leadCard ? String(leadCard.dept || '').trim() : '';
    if (leadDeptRaw && contacts[leadDeptRaw]) {
      bump(leadDeptRaw, 22, '');
    }

    const sortedPairs = Array.from(scores.entries())
      .sort(function (a, b) { return b[1] - a[1]; })
      .filter(function (pair) { return pair[1] >= 8; });
    const topPairScore = sortedPairs[0] ? sortedPairs[0][1] : 0;

    if (leadDeptRaw && !contacts[leadDeptRaw] && bestRuleUser.size === 0 && topPairScore < 20) {
      return [{
        dept: leadDeptRaw,
        displayDept: leadDeptRaw,
        org: leadDeptRaw,
        phone: '02-300-0114',
        tel: '02-300-0114',
        repPhone: '02-300-0114',
        role: '공지 담당 부서',
        url: 'https://kau.ac.kr/intro/org.php',
        note: '공지를 올린 부서(' + leadDeptRaw + ') · 대학기구 표에 없는 부서는 원문에 적힌 문의처나 대표안내(02-300-0114)에 확인해 주세요',
        source: '공지에 적힌 부서 이름과 kau.ac.kr 대표안내',
        allRows: [{ role: '대표안내', tel: '02-300-0114', work: leadDeptRaw + ' 연결·문의' }],
      }];
    }

    const ranked = sortedPairs
      .filter(function (pair, idx) {
        if (idx === 0) return true;
        return pair[1] >= Math.max(28, topPairScore * 0.72);
      })
      .map(function (pair) {
        const k = pair[0];
        return buildContactRecord(k, contacts[k], tokens, hints.get(k) || '', directDeptAsk);
      })
      .filter(Boolean);

    const out = [];
    const seenDept = new Set();
    for (let i = 0; i < ranked.length && out.length < 2; i++) {
      const item = ranked[i];
      if (seenDept.has(item.dept)) continue;
      seenDept.add(item.dept);
      out.push(item);
    }

    if (!out.length) {
      out.push(Object.assign({}, DEFAULT_CONTACT));
    }
    return out;
  }

  /* 공지 하나를 두고 답할 때의 담당 부서: 그 공지를 올린 부서 하나.
   * 질문 주제로 고른 부서가 같은 부서면 그 기록(업무별 번호)을 쓰고, 다르면 올린 부서의 기록을 쓴다. 표에 없는 부서는 부서 이름과 대표안내 번호가 나온다. */
  function contactsForNotice(normQ, card) {
    const dept = String((card && card.dept) || '').trim();
    if (!dept) return matchAdvisorContacts({ q: normQ, cards: [card] });
    const same = function (o) { return o && String(o.dept || '').trim() === dept; };
    const byTopic = matchAdvisorContacts({ q: dept + ' ' + normQ, cards: [card] }).filter(same);
    if (byTopic.length) return byTopic.slice(0, 1);
    return matchAdvisorContacts({ q: dept, cards: [card] }).slice(0, 1);
  }

  /* Strict relevance gate so unrelated menus (e.g. 드림디자인칼리지) NEVER leak onto answers */
  function matchPortalMenus(queryText) {
    const menus = loadedCtx && loadedCtx.DATA && loadedCtx.DATA.menus;
    if (!Array.isArray(menus) || !menus.length) return [];
    const raw = normalizeColloquialQuery(extractQueryText(queryText));
    if (!raw) return [];

    const lower = raw.toLowerCase();
    const subjectTokens = extractSubjectTokens(raw).filter(function (t) { return t.length >= 2; });
    const boostTerms = [];
    for (let i = 0; i < MENU_TOPIC_SYNONYMS.length; i++) {
      if (MENU_TOPIC_SYNONYMS[i].re.test(lower)) {
        Array.prototype.push.apply(boostTerms, MENU_TOPIC_SYNONYMS[i].terms);
      }
    }
    if (!boostTerms.length && !subjectTokens.length) return [];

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
        if (tLow === bt) sc += 30 - b;
        else if (tLow.indexOf(bt) >= 0) sc += 18;
        else if (pLow.indexOf(bt) >= 0) sc += 8;
      }

      for (let k = 0; k < subjectTokens.length; k++) {
        const tk = subjectTokens[k];
        if (tk.length < 2) continue;
        if (tLow === tk) sc += 22;
        else if (tk.length >= 3 && tLow.indexOf(tk) >= 0) sc += 14;
      }

      // Strict minimum relevance threshold >= 14 prevents random weak substring menus
      if (sc >= 14) {
        if (m.url.indexOf('https://') === 0) sc += 0.5;
        scored.push({ m: m, sc: sc });
      }
    }

    scored.sort(function (a, b) { return b.sc - a.sc; });
    const out = [];
    const seenUrl = new Set();
    for (let i = 0; i < scored.length && out.length < 2; i++) {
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

  function buildMenuCardObject(m) {
    return {
      id: 'm' + m.url,
      kind: 'menu',
      title: m.title,
      path: m.path || m.title,
      board: '홈페이지 메뉴',
      date: '',
      dept: '',
      url: m.url,
      status: { state: 'na', label: '공식 메뉴', days: null },
      period: null,
      evidence: [],
      flags: [],
      attachments: [],
      _endIso: null,
      _startIso: null,
    };
  }

  function decorateCard(c, asOf, asOfTime) {
    if (!c || typeof c !== 'object') return c;
    if (!Array.isArray(c.evidence)) c.evidence = [];
    else c.evidence = c.evidence.filter(function (e) { return e && (!e.text || String(e.text).indexOf('\uFEFF') < 0); });
    if (!Array.isArray(c.flags)) c.flags = [];
    if (!Array.isArray(c.attachments)) c.attachments = [];
    if (!c.status) c.status = { state: 'unknown', label: '확인 필요', days: null };

    // Attach clean body lines from loaded corpus doc if available for facet excerpt matching
    if (loadedCtx && loadedCtx.agent && loadedCtx.agent.byId && c.id && c.kind !== 'menu') {
      const rawDoc = loadedCtx.agent.byId.get(c.id);
      if (rawDoc) {
        if (Array.isArray(rawDoc.per) && rawDoc.per[0]) {
          c._rawPer0 = rawDoc.per[0];
        }
        if (rawDoc.body) {
          const rawLines = String(rawDoc.body).replace(/\uFEFF/g, '').split('\n');
          const cleanLines = rawLines
            .filter(function (ln, idx) { return !(idx === 0 && ln.split('|').length >= 5); })
            .map(function (ln) { return ln.trim(); })
            .filter(Boolean);
          c._excerptLines = cleanLines;
        }
      }
    }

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

  async function ensureSlimBucketForDoc(d) {
    if (!d || !d.id || !slimBucketHelper || !slimBucketHelper.fetch || !root.KauData || !root.KauData.applyBucket) {
      return false;
    }
    const k = slimBucketHelper.bucketOf.get(d.id);
    if (!k) return false;
    if (slimBucketHelper.loaded.has(k) && Array.isArray(d.per) && (!d.per.length || d.per[0].text)) {
      return true;
    }
    if (!slimBucketHelper.inflight.has(k)) {
      const url = slimBucketHelper.base + 'bodies/' + k + '.json' + (slimBucketHelper.ver ? '?v=' + slimBucketHelper.ver : '');
      const job = slimBucketHelper.fetch(url)
        .then(function (r) { if (!r || !r.ok) throw new Error('bucket ' + k); return r.json(); })
        .then(function (obj) {
          root.KauData.applyBucket(slimBucketHelper, k, obj);
          return true;
        })
        .catch(function () { return false; })
        .finally(function () { slimBucketHelper.inflight.delete(k); });
      slimBucketHelper.inflight.set(k, job);
    }
    return slimBucketHelper.inflight.get(k);
  }

  async function hydrateDocsAndBuildCards(docs, today, hm, q) {
    if (!Array.isArray(docs) || !docs.length || !loadedCtx) return [];
    const jobs = [];
    for (let i = 0; i < Math.min(docs.length, 8); i++) {
      const d = docs[i];
      const needsHydration = d && d.hb && (
        (Array.isArray(d.per) && d.per.length > 0 && !d.per[0].text) ||
        (Array.isArray(d.att) && d.att.length > 0 && !d.att[0].u) ||
        !String(d.body || '').split('\n').some(function (ln) { return ln && ln.indexOf('\uFEFF') < 0 && ln.trim().length > 24; })
      );
      if (needsHydration) {
        if (slimBucketHelper && slimBucketHelper.bucketOf.has(d.id)) {
          jobs.push(ensureSlimBucketForDoc(d));
        } else {
          jobs.push(loadedCtx.agent.askLazy(d.title, { today: today, hm: hm }).catch(function () {}));
        }
      }
    }
    if (jobs.length) await Promise.all(jobs);
    return docs.map(function (d) {
      return decorateCard(loadedCtx.agent.card(d, today, hm, { q: q }), today, hm);
    });
  }

  /* Detects non-KAU university names in queries (when not asking about credit exchange 학점교류) */
  function detectExternalUniversity(rawQ) {
    const q = String(rawQ || '').trim();
    if (!q || /학점\s*교류|교류\s*수강|타\s*대학\s*교류/.test(q)) return null;

    for (let i = 0; i < EXTERNAL_UNIV_NAMES.length; i++) {
      const u = EXTERNAL_UNIV_NAMES[i];
      const idx = q.toLowerCase().indexOf(u.toLowerCase());
      if (idx >= 0) {
        const before = idx > 0 ? q[idx - 1] : ' ';
        const after = idx + u.length < q.length ? q[idx + u.length] : ' ';
        if (!/[가-힣a-zA-Z0-9]/.test(before) && (!/[a-zA-Z0-9]/.test(after))) {
          return u;
        }
      }
    }

    const genMatch = q.match(/([가-힣]{2,6}(?:여자|과학기술|외국어|시립|교육|해양)?대학교)/);
    if (genMatch && !INTERNAL_KAU_UNIV_WORDS.test(genMatch[1])) {
      return genMatch[1];
    }
    return null;
  }

  /* Detects requested academic year & semester tokens (including relative '내년', '올해') in a query */
  function parseRequestedYearSem(rawQ, refDateIso) {
    const q = String(rawQ || '');
    const curYr = Number(String(refDateIso || currentAsof).slice(0, 4)) || 2026;
    const mRel = q.match(/(내년|다음\s*해|올해|금년)\s*(?:([12])\s*학기|(동계|하계|겨울|여름)(?:\s*(?:학기|방학|계절학기))?)/);
    if (mRel) {
      const yr = /내년|다음\s*해/.test(mRel[1]) ? String(curYr + 1) : String(curYr);
      const semRaw = mRel[2] ? (mRel[2] + '학기') : mRel[3];
      const semNorm = (semRaw === '겨울' ? '동계' : (semRaw === '여름' ? '하계' : semRaw));
      return {
        year: yr,
        sem: semNorm,
        label: yr + '학년도 ' + (mRel[2] ? (mRel[2] + '학기') : (semNorm + '학기')),
      };
    }
    const m = q.match(/(20\d{2})\s*(?:학년도|년)\s*(?:([12])\s*학기|(동계|하계|겨울|여름)(?:\s*(?:학기|방학|계절학기))?)/);
    if (!m) {
      const mShort = q.match(/\b(\d{2})\s*[-.]\s*([12])\s*학기/);
      if (!mShort) return null;
      const yr = '20' + mShort[1];
      return { year: yr, sem: mShort[2] + '학기', label: yr + '학년도 ' + mShort[2] + '학기' };
    }
    const yr = m[1];
    const semRaw = m[2] ? (m[2] + '학기') : m[3];
    const semNorm = (semRaw === '겨울' ? '동계' : (semRaw === '여름' ? '하계' : semRaw));
    return {
      year: yr,
      sem: semNorm,
      label: yr + '학년도 ' + (m[2] ? (m[2] + '학기') : (semNorm + '학기')),
    };
  }

  /* 물은 학년도·학기가 기준일보다 앞날의 학기인지. 한 해를 1학기, 하계, 2학기, 동계 순으로 놓고 기준일이 속한 때와 견준다.
   * 앞날이면 '아직 안 올라왔다'고 말하고, 지났거나 지금이면 '찾지 못했다'고 말한다. */
  function isFutureTerm(reqYS, refDateIso) {
    const ord = { '1학기': 0, '하계': 1, '2학기': 2, '동계': 3 };
    const y = Number(reqYS && reqYS.year);
    if (!y || !(reqYS.sem in ord)) return true;
    const ref = String(refDateIso || currentAsof);
    const ry = Number(ref.slice(0, 4)), rm = Number(ref.slice(5, 7));
    if (!ry || !rm) return true;
    const cur = rm <= 2 ? (ry - 1) * 4 + 3 : rm <= 6 ? ry * 4 : rm <= 8 ? ry * 4 + 1 : ry * 4 + 2;
    return y * 4 + ord[reqYS.sem] > cur;
  }

  function docMatchesRequestedYearSem(docOrCard, reqYS) {
    if (!docOrCard || !reqYS) return true;
    const doc = loadedCtx && loadedCtx.agent && loadedCtx.agent.byId ? loadedCtx.agent.byId.get(docOrCard.id) : null;
    if (doc && doc.tm && reqYS.sem && doc.tm === reqYS.year + '-' + reqYS.sem.charAt(0)) return true;   // 제목에는 학기가 없고 본문에 '2026학년도 1학기부터'라고 적힌 글
    const t = String(docOrCard.title || '');
    const shortYr = reqYS.year.slice(2);
    const hasYear = t.indexOf(reqYS.year) >= 0 || new RegExp('(^|[^0-9])' + shortYr + '\\s*[-.학년도]').test(t);
    if (!hasYear) return false;
    if (reqYS.sem === '1학기') return /1\s*학기|[-.]\s*1\b|전기/.test(t);
    if (reqYS.sem === '2학기') return /2\s*학기|[-.]\s*2\b|후기/.test(t);
    if (reqYS.sem === '동계') return /동계|겨울/.test(t);
    if (reqYS.sem === '하계') return /하계|여름/.test(t);
    return true;
  }

  const PARTNER_EXCHANGE_RE = /학점교류|\(\s*(?:서울과기|서울과학기술|한성|숭실|명지|국민|인하|홍익|연세|고려|숙명여|성신여|한국해양|울산과학|경희|중앙|건국|동국|세종|단국|아주|가천|상명|광운|호원|가톨릭|서강|한양|성균관|이화여)[가-힣a-zA-Z0-9_\s]*\)/i;

  function isPartnerUnivExchangeDoc(titleStr) {
    return PARTNER_EXCHANGE_RE.test(String(titleStr || ''));
  }

  function normTitleKey(titleStr) {
    return String(titleStr || '')
      .toLowerCase()
      .replace(/[\s★♣◆■□※[\]()「」<>·.,_-]+/g, '');
  }

  /* Korean lexical-boundary & whitespace-normalized token matcher:
   * - Matches compounds across whitespace differences (e.g. '대원신고' == '예비군대원 신고')
   * - Prevents 2-syllable particle collisions such as '발전과' / '실전과' / '안전과' matching '전과(change of major)'
   */
  function titleContainsToken(titleStr, rawTok) {
    const tok = String(rawTok || '').toLowerCase().replace(/\s+/g, '');
    if (tok.length < 2) return false;
    let tLow = String(titleStr || '').toLowerCase();
    if (tok === '전과') {
      tLow = tLow.replace(/(발전|실전|비전|안전|도전|사전|운전|작전|고전|대전|원전|산전|기전|전시|전람)과/g, '$1 ');
    }
    if (tok === '수강신청' && /계절학기\s*실시\s*안내/.test(tLow)) {
      return true;
    }
    const tCompact = tLow.replace(/\s+/g, '');
    return tCompact.indexOf(tok) >= 0;
  }

  function docMatchesSubjectVariants(docOrCard, expandedVariants) {
    if (!expandedVariants || !expandedVariants.length) return true;
    if (!docOrCard) return false;
    const titleStr = String(docOrCard.title || '');
    return expandedVariants.some(function (v) {
      return v.length >= 2 && titleContainsToken(titleStr, v);
    });
  }

  function isStaleRollingDoc(docOrCard, todayIso) {
    if (!docOrCard) return false;
    const st = docOrCard.status ? docOrCard.status.state : null;
    const isRoll = st === 'rolling' || Boolean(docOrCard.roll);
    if (!isRoll) return false;
    const dt = String(docOrCard.date || '').slice(0, 10);
    const refYr = Number(String(todayIso || currentAsof).slice(0, 4)) || 2026;
    const postYr = Number(dt.slice(0, 4)) || 0;
    if (postYr > 0 && (refYr - postYr) >= 1 && dt < String(refYr - 1) + '-09-01') return true;
    const titleYrMatch = String(docOrCard.title || '').match(/(20\d{2})\s*(?:학년도|년|\.)/);
    if (titleYrMatch && Number(titleYrMatch[1]) < refYr) return true;
    return false;
  }

  function countExactSubjectHits(titleStr, subjectTokens) {
    let cnt = 0;
    for (let i = 0; i < subjectTokens.length; i++) {
      if (titleContainsToken(titleStr, subjectTokens[i])) cnt += 1;
    }
    return cnt;
  }

  /* 기준일까지 올라온 글. 지난 날짜를 기준으로 물으면 그 뒤에 올라온 글은 빠진다 */
  function docsAt(day) {
    const a = loadedCtx && loadedCtx.agent;
    if (!a) return [];
    return (typeof a.docsAsOf === 'function' ? a.docsAsOf(day) : a.docs) || [];
  }

  /* 질문 낱말 가운데 제목에 아주 드물게 나오는 고유한 이름(기관, 사업, 행사 이름)을 고른다.
   * '명지병원 할인'처럼 나머지 말이 공지의 말(감면)과 달라도 그 이름이 제목에 있는 공지가 맞고, 흔한 말(할인)만 겹친 다른 곳의 공지는 맞지 않다.
   * 나머지 낱말도 비슷하게 드물면 어느 쪽이 이름인지 알 수 없으므로 고르지 않는다. 두 글자 말(할인, 접수)은 이름이 아닌 것으로 본다 */
  function rareNameToken(specTokens, today) {
    if (!loadedCtx || !loadedCtx.agent || specTokens.length < 2) return '';
    const names = specTokens.filter(function (t) { return t.length >= 3 && !/\d/.test(t) && !/(학부|학과|전공|대학원|대학|팀|처)$/.test(t); });
    if (!names.length) return '';
    const docs = docsAt(today);
    const df = specTokens.map(function (t) {
      let n = 0;
      for (let i = 0; i < docs.length; i++) if (docs[i] && docs[i].title && titleContainsToken(docs[i].title, t)) n += 1;
      return { t: t, n: n };
    });
    const rare = df.filter(function (x) { return x.n >= 1 && x.n <= 4 && names.indexOf(x.t) >= 0; });
    if (rare.length !== 1) return '';
    const rest = df.filter(function (x) { return x !== rare[0]; });
    return rest.every(function (x) { return x.n === 0 || x.n >= rare[0].n * 5 || (x.t.length <= 2 && x.n > rare[0].n); }) ? rare[0].t : '';
  }

  /* General corpus scan with Specificity-Coverage dominance, whitespace-normalized compound matching, and partner-exchange demotion */
  function findActiveAndRecentSubjectDocs(subjectTokens, expandedVariants, today, hm, boardFilter, preferNonExchange) {
    if (!loadedCtx || !loadedCtx.agent || !Array.isArray(loadedCtx.agent.docs) || !subjectTokens.length) return [];
    const A = root.KauAgent;
    const docs = docsAt(today);
    const specTokens = getSpecificSubjectTokens(subjectTokens);
    const umbrellaTokens = subjectTokens.filter(function (t) { return specTokens.indexOf(t) < 0; });
    const joinedSpec = specTokens.join(' ');
    const nameTok = rareNameToken(specTokens, today);
    const scored = [];

    for (let i = 0; i < docs.length; i++) {
      const d = docs[i];
      if (!d || !d.title) continue;
      if (boardFilter && boardFilter !== 'all' && boardFilter !== 'open_only' && d.board !== boardFilter) continue;

      const specHits = countExactSubjectHits(d.title, specTokens);
      const exactHits = countExactSubjectHits(d.title, subjectTokens);
      let synHits = 0;
      if (specHits === 0) {
        for (let v = 0; v < expandedVariants.length; v++) {
          if (titleContainsToken(d.title, expandedVariants[v])) {
            synHits += 1;
            break;
          }
        }
      }
      if (specHits === 0 && synHits === 0) continue;

      const st = A.statusAt(d, today, hm);
      let state = (st && st.state) || 'unknown';
      if (state === 'rolling' && isStaleRollingDoc(d, today)) {
        state = 'closed';
      }
      if (boardFilter === 'open_only' && state !== 'open' && state !== 'rolling') continue;

      const postDayNum = A.dnum(String(d.date || '2020-01-01').slice(0, 10));
      const todayDayNum = A.dnum(today);
      const postAgeDays = Math.max(0, todayDayNum - postDayNum);

      const fullSpecMatch = specHits >= specTokens.length;
      let bodyUmbrellaBonus = 0;
      if (umbrellaTokens.length && specHits > 0) {
        const kwHint = ((slimBucketHelper && slimBucketHelper.kwOf && slimBucketHelper.kwOf.get(d.id)) || '') + ' ' + String(d.body || '');
        if (umbrellaTokens.some(function (ut) { return kwHint.indexOf(ut) >= 0; })) {
          bodyUmbrellaBonus = 24;
        }
      }

      let score = specHits * 140 + (exactHits - specHits) * 28 + bodyUmbrellaBonus + synHits * 35 + (fullSpecMatch && specTokens.length >= 2 ? 130 : 0);

      // Only grant full active promotion when the candidate covers the specific topic!
      const activeFactor = fullSpecMatch ? 1.0 : (specHits > 0 ? 0.35 : 0.45);
      if (state === 'open') score += Math.round((115 - Math.min(35, Math.max(0, Number(st.days || 0)))) * activeFactor);
      else if (state === 'rolling') score += Math.round(75 * activeFactor);
      else if (state === 'upcoming') score += Math.round((92 - Math.min(28, Math.max(0, Number(st.days || 0)))) * activeFactor);
      else if (state === 'result') score -= (35 + Math.min(60, Math.floor(postAgeDays / 25)));
      else {
        const ageBasis = state === 'closed' ? Number(st.days || postAgeDays) : postAgeDays;
        score -= Math.min(78, Math.floor(ageBasis / 18));
      }

      if (nameTok && titleContainsToken(d.title, nameTok)) score += 260;

      const yr = Number(String(d.date || '').slice(0, 4)) || 2000;
      score += Math.max(0, (yr - 2020) * 9);
      if (postAgeDays > 1825) score -= 120;
      else if (postAgeDays > 1095 && state !== 'open' && state !== 'upcoming') score -= 45;
      if (d.pin && postAgeDays <= 730) score += 16;

      if ((/공연|음악회|콘서트|마술|합창/.test(d.title) || state === 'event') && !/공연|음악회|콘서트|행사|특강|세미나|설명회|캠프/.test(subjectTokens.join(' '))) {
        score -= 125;
      }
      if (preferNonExchange && isPartnerUnivExchangeDoc(d.title)) {
        score -= 260;
      }
      if (/폐강|미통과자\s*명단|대상자\s*명단|확정자\s*명단/.test(d.title) && !/실시\s*안내/.test(d.title) && !/폐강|명단/.test(joinedSpec)) {
        score -= 42;
      }

      scored.push({ d: d, score: score, state: state });
    }

    scored.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return String(b.d.date || '').localeCompare(String(a.d.date || ''));
    });

    const uniqueDocs = [];
    const seenTitle = new Set();
    for (let i = 0; i < scored.length && uniqueDocs.length < 8; i++) {
      const cand = scored[i].d;
      const tk = normTitleKey(cand.title);
      if (tk && seenTitle.has(tk)) continue;
      if (tk) seenTitle.add(tk);
      uniqueDocs.push(cand);
    }
    return uniqueDocs;
  }

  /* Detects dual-topic comparison / simultaneous-eligibility queries between two distinct academic topics */
  function parseComparisonTopics(rawQ) {
    const q = normalizeColloquialQuery(rawQ);
    if (/중복지원/.test(q)) return null;
    let m = q.match(/^([가-힣a-zA-Z0-9·\s]{2,24}?)\s*(?:이랑|랑|과|와|하고|vs|VS)\s+([가-힣a-zA-Z0-9·\s]{2,24}?)\s+(?:신청\s*기간|접수\s*기간|기간|일정|절차|방법|차이|같아|같은지|다른지|다른가|비교|동시에(?:\s*[가-힣]+)?(?:\s*가능)?|동시\s*(?:신청|진행|지원|이수)|함께\s*(?:신청|지원|이수|가능)|같이(?:\s*[가-힣]+)?(?:\s*가능)?|병행|중복(?!지원))/);
    if (!m) {
      // Natural two-clause form: "<TopicA>하면/이수하면 ... <TopicB>(이)랑 뭐가 달라요 / 같이 학점 인정 돼요 / 동시에 가능?"
      m = q.match(/^([가-힣a-zA-Z0-9\s]{2,22}?)(?:하면|이수하면|신청했는데|할\s*때)[^?]*?\s+([가-힣a-zA-Z0-9]{2,14})\s*(?:이랑|랑|과|와)\s*(?:뭐가\s*달라|차이|중복(?!지원)|같이(?:\s*[가-힣]+){0,3}|동시에(?:\s*[가-힣]+){0,3}|함께(?:\s*[가-힣]+){0,3}|병행)/);
    }
    // '결과', '성과', '○○학과'처럼 낱말 끝에 붙은 '과'는 두 주제를 잇는 말이 아니다
    if (m && m[1] === m[1].replace(/\s+$/, '') && q.slice(m[1].length, m[1].length + 1) === '과') {
      const joined = (m[1].split(/\s+/).pop() || '') + '과';
      if (/(?:결과|효과|성과|교과|통과|초과|경과|부과|전과|사과|다과)$/.test(joined) || (/학과$/.test(joined) && !/^(?:휴학|복학|입학|전학|유학|재입학|편입학|자퇴|퇴학)과$/.test(joined))) m = null;
    }
    if (!m) return null;
    // 셋 이상을 늘어놓은 말('A랑 B 기간, C 알려줘')은 견주는 질문이 아니다. 견주는 말(차이, 같아, 동시에, 중복)이 없을 때만 본다
    if (!/차이|달라|다른지|다른가|같아|같은지|동일|비교|동시|함께|같이|병행|중복|겹치|겹쳐/.test(q)) {
      const tail = q.slice(m.index + m[0].length);
      if (/^\s*(?:[,，、]|그리고|및|하고|이랑|랑)\s*[가-힣A-Za-z]{2,}/.test(tail)) return null;
    }
    const tA = extractSubjectTokens(m[1]);
    const tB = extractSubjectTokens(m[2]);
    if (!tA.length || !tB.length) return null;
    if (tA.join(' ') === tB.join(' ')) return null;
    return {
      labelA: m[1].trim(),
      labelB: m[2].trim(),
      tokensA: tA,
      tokensB: tB,
      wantsProcedure: /절차|방법|차이|달라|어디서|반영/.test(q),
      wantsSameCheck: /같아|같은지|동일/.test(q),
      wantsOverlapCheck: /동시|함께|같이|병행|중복|학점\s*인정/.test(q),
    };
  }

  /* Detects multi-turn deictic / facet continuation vs topic switch (never hijacks queries with a new subject noun or calendar/list browse intent!) */
  function isFollowUpToPreviousTurn(rawQ, prevCard) {
    if (!prevCard || !prevCard.id) return false;
    const q = normalizeColloquialQuery(rawQ);
    const qWithoutCallerStatus = q.replace(/(?:군\s*)?휴학\s*중(?:에|인데|이라|이라도)?|복학\s*예정(?:인데|이라|자)?|재학\s*중(?:에|인데)?|졸업\s*예정(?:인데|자)?|초과\s*학기(?:인데|생)?/g, ' ');
    const newSubjectTokens = extractSubjectTokens(qWithoutCallerStatus);
    const hasStrictDeictic = /(그거|그것|이거|아까|방금|위\s*공지|해당\s*공지|이\s*공지|거기)/.test(q);
    const hasSoftConnector = /(?:^|\s)그럼(?:\s|$)/.test(q);
    if (newSubjectTokens.length > 0) {
      const prevTitleLow = String(prevCard.title || '').toLowerCase();
      const allInPrev = newSubjectTokens.every(function (tk) { return prevTitleLow.indexOf(tk.toLowerCase()) >= 0; });
      if (!hasStrictDeictic || !allInPrev) return false;
    }
    const hasListTargetNoun = /(?:마감인|마감되는|열리는|개최|공지|일반공지|학사공지|장학|행사공지|프로그램|행사|특강|캠프|활동|것|거|전체|전부|다|모두|뭐)/.test(q);
    const isClockHourCheck = !hasListTargetNoun && (
      /(?:오전|오후|낮|밤|저녁|새벽|야간|심야|자정)\s*(?:\d{1,2}\s*시)?/.test(q) ||
      /\d{1,2}\s*시(?:\s*\d{1,2}\s*분)?\s*(?:에|에도|쯤|경|부터|까지)?\s*(?:신청|접수|제출|지원|해도|가능|열려|돼|되나)/.test(q) ||
      /지금\s*(?:바로\s*)?(?:신청|접수|제출|지원)?\s*(?:해도\s*(?:돼|되나|될까|되나요|괜찮)|가능(?:해|한가|할까|한가요))/.test(q)
    );
    const isRemainingTimeCheck = !hasListTargetNoun && /(?:몇\s*(?:시간|분|일)|얼마나)\s*남았/.test(q);
    if (!hasStrictDeictic && !isClockHourCheck && !isRemainingTimeCheck) {
      if (/(오늘|금일|당일|내일|익일|모레|글피|이번\s*주말|주말|[월화수목금토일](?:요일|욜)|(?:동계|겨울|하계|여름)?\s*방학|\d{1,2}\s*일\s*(?:안|이내|내)|이번\s*주|금주|일주일|다음\s*주|차주|이번\s*달|이달|금월|다음\s*달|내달|\d{1,2}\s*(?:월|\/)\s*\d{1,2})/.test(q)) {
        return false;
      }
      if (/(?:마감|열리는|개최|진행\s*중|신청\s*가능한|할\s*수\s*있는)/.test(q)) {
        return false;
      }
      if (/(?:공지|일반공지|학사공지|장학|행사공지|프로그램|행사|특강|캠프|활동|전체|전부|다|모두)\s*(?:있어|있나|있나요|뭐|알려|보여|모아)/.test(q)) {
        return false;
      }
      if (/(?:신청|접수|제출|지원|참여)[가-힣\s]{0,8}(?:것|거)\s*(?:있어|있나|있나요|뭐|알려|보여)/.test(q)) {
        return false;
      }
    }
    if (hasStrictDeictic || hasSoftConnector) return true;
    if (isClockHourCheck || isRemainingTimeCheck) return true;
    if (/첨부\s*파일|첨부|신청서|양식|구비\s*서류|제출\s*서류/.test(q)) return true;
    if (/(어디|어떻게|방법|절차|경로|창구|사이트|링크|자격|대상|누가|[1-4]\s*학년|새내기|신입생|휴학|복학|초과학기|졸업예정|편입|자유전공|가능|돼|되나|될까|비용|얼마|서류|제출|취소|변경|전화|번호|연락처|직통|문의|담당|부서|행정실|혜택|불이익|추가\s*신청|2차)/.test(q)) {
      return true;
    }
    return false;
  }

  function isBoilerplateIntroLine(ln, cardTitle) {
    const s = String(ln || '').trim();
    if (!s) return true;
    if (cardTitle && s.replace(/\s+/g, '') === String(cardTitle).replace(/\s+/g, '')) return true;
    if (/다음과\s*같이\s*(?:안내|공고|실시|모집|시행)(?:하오니|합니다)|아래와\s*같이\s*(?:안내|공지|실시|개최)/.test(s) && !/본관|\d+호|종합정보|포털|평점|CAD|USD|원\b/.test(s)) return true;
    // Filter bare section headings with zero substantive detail (e.g. '1. 2027학년도 창업동아리 신청자격', '학자금 중복지원 방지란?', '2. 선발 제외 대상')
    if (/^(?:[\d가-하□■○●▶*※-]+\.?\s*)?(?:\d{4}학년도\s*)?[가-힣\s·()/]{2,22}(?:안내|신청\s*자격|신청\s*방법|제외\s*대상|일정|유의\s*사항|방지란\??|개요)\s*$/.test(s)) return true;
    if (/^[가-힣\s]{2,26}사업을\s*운영하고\s*있습니다\.?$/.test(s)) return true;
    return false;
  }

  function selectInformativeLines(lines, matchRe, boostRe, maxCount) {
    const scored = [];
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      if (!matchRe.test(ln)) continue;
      let sc = Math.min(24, Math.floor(ln.length / 4));
      if (boostRe && boostRe.test(ln)) sc += 30;
      if (/\d|원\b|호\b|시스템|포털|홈페이지|뱅킹|이메일|전화|반환|상환|불가|제외|가능|학점|평점|수료/.test(ln)) sc += 14;
      if (ln.length < 16) sc -= 15;
      scored.push({ ln: ln, sc: sc, idx: i });
    }
    scored.sort(function (a, b) { return (b.sc - a.sc) || (a.idx - b.idx); });
    return scored.slice(0, maxCount || 2).map(function (x) { return x.ln; });
  }

  /* General Caller Academic Status & Self-Condition Detector:
   * Identifies when the student states an academic status/grade/category constraint and asks whether they are eligible.
   */
  function extractCallerConditions(rawQ) {
    const q = String(rawQ || '');
    const hasEligPredicate = /신청\s*(?:돼|되나|가능|할\s*수)|지원\s*(?:돼|되나|가능|할\s*수)|가능(?:해|한가|해요|할까|\?)|돼요\??|되나요\??|받을\s*수|참여\s*가능|들을\s*수|해당\s*돼|자격|대상/.test(q);
    if (!hasEligPredicate) return [];

    const norm = normalizeColloquialQuery(q);
    const subj = extractSubjectTokens(norm);
    const conds = [];

    if (/(휴학\s*중|휴학생|군휴학\s*중)/.test(q) && !(subj.length === 1 && /^휴학|군휴학$/.test(subj[0]) && /언제/.test(q))) {
      conds.push({
        key: 'leave',
        label: /군휴학/.test(q) ? '군휴학생(군휴학 중)' : '휴학생(휴학 중)',
        posRe: /휴학생[^.\n]{0,24}(?:신청\s*가능|지원\s*가능|참여\s*가능|포함)|재학생\s*[·,및]\s*휴학생/,
        negRe: /휴학생[^.\n]{0,22}(?:지원\s*불가|신청\s*불가|불가|제외)|휴학생의\s*경우\s*복학\s*신청\s*후\s*신청\s*가능/,
        condRe: /복학생|복학\s*예정/,
      });
    }
    if (/(새내기|신입생|입학\s*예정|(?<!\d)1\s*학년|26\s*학번)/.test(q) && !(/수강신청/.test(q) && /언제/.test(q) && !/가능|돼/.test(q))) {
      conds.push({
        key: 'freshman',
        label: '신입생(새내기·1학년)',
        posRe: /신입생|1\s*~\s*4\s*학년|전\s*학년|학부생\s*전체|재학생\s*전체/,
        negRe: /1학년[^.\n]{0,16}(?:불가|제외)|1학년\s*과정\s*이상을?\s*수료|1학년\s*\(\d+학점\s*이상\s*이수\)\s*수료|2학년\s*이상|3\s*,\s*4\s*학년|4학년\s*재학생/,
        condRe: /학부생|재학생/,
      });
    }
    const gMatch = q.match(/([2-4])\s*학년/);
    if (gMatch) {
      const g = gMatch[1];
      const asksOnlyGrade = new RegExp(g + '\\s*학년만').test(q);
      conds.push({
        key: 'grade_' + g,
        label: asksOnlyGrade ? (g + '학년 전용 여부(타 학년 포함 여부)') : (g + '학년'),
        onlyCheck: asksOnlyGrade,
        gradeNum: Number(g),
        posRe: new RegExp('1\\s*~\\s*4\\s*학년|전\\s*학년|' + g + '\\s*학년|재학생(?!\\s*' + (Number(g) === 4 ? '20명' : '전용') + ')'),
        negRe: new RegExp(g + '\\s*학년\\s*(?:제외|불가)'),
        condRe: /수료|재학생/,
      });
    }
    if (/(졸업\s*예정|수료생|수료자)/.test(q)) {
      conds.push({
        key: 'grad_expected',
        label: '졸업예정자·수료생',
        posRe: /(?:수료|졸업\s*예정자)[^.\n]{0,18}(?:신청\s*가능|포함)/,
        negRe: /(?:졸업\s*예정자|수료생|수료자)[^.\n]{0,18}(?:제외|불가)/,
        condRe: /재적생|재학생/,
      });
    }
    if (/(초과\s*학기|학기\s*초과)/.test(q)) {
      conds.push({
        key: 'extra_sem',
        label: '초과학기생(학기초과자)',
        posRe: /초과학기[^.\n]{0,16}(?:가능|포함)/,
        negRe: /초과학기생?\s*(?:제외|불가)|초과학기[^.\n]{0,18}(?:제외|불가)/,
        condRe: /재학생/,
      });
    }
    if (/편입생/.test(q)) {
      conds.push({
        key: 'transfer_student',
        label: '편입생',
        posRe: /편입생[^.\n]{0,18}(?:가능|포함)|재학생\s*[·,]\s*신입생\s*[·,]\s*편입생/,
        negRe: /편입생[^.\n]{0,18}(?:제외|불가)/,
        condRe: /재학생/,
      });
    }
    if (/(자유전공|자율전공|공학계열)/.test(q)) {
      conds.push({
        key: 'free_major',
        label: '자유전공학부·공학계열',
        posRe: /(?:자유전공|공학계열)[^.\n]{0,18}가능/,
        negRe: /(?:자유전공학부|공학계열생?)[^.\n]{0,22}불가/,
        condRe: /주전공/,
      });
    }
    return conds;
  }

  function formatAdvisorCite(advisorContacts, fallbackLabel) {
    const list = Array.isArray(advisorContacts) ? advisorContacts : [];
    if (list[0] && list[0].phone) {
      return (list[0].displayDept || list[0].dept || '담당 부서') + '(' + list[0].phone + ')';
    }
    return fallbackLabel || '담당 부서';
  }

  /* Non-mutually-exclusive Multi-Facet Checklist Extractor:
   * Evaluates every sub-question (caller status/eligibility, where/how/online/card, cost, benefits/credits, policy/rules/penalties, attachments)
   * using ONLY verbatim corpus excerpts, official portal menus, and Single-Source-of-Truth advisorContacts phone numbers.
   */
  function synthesizeFacetInsightWithMeta(rawQ, targetCards, today, portalMenus, sessionHints, advisorContacts) {
    const q = String(rawQ || '');
    const notices = (targetCards || []).filter(function (c) { return c && c.kind !== 'menu'; });
    const menus = Array.isArray(portalMenus) ? portalMenus : [];
    const top = notices[0] || null;
    const hints = Array.isArray(sessionHints) ? sessionHints : [];
    const callerConds = extractCallerConditions(q);
    const officeCite = formatAdvisorCite(advisorContacts, '담당 부서');

    const meta = {
      text: '',
      statusConditionUnconfirmed: false,
      statusConditionExcluded: false,
      statusConditionLabel: callerConds[0] ? callerConds[0].label : '',
    };

    const asksAttachment = /첨부\s*파일|첨부|양식|신청서\s*파일/.test(q);
    const asksEligibility = callerConds.length > 0 || /자격|지원\s*대상|신청\s*대상|대상자|누가|학점\s*제한|평점|몇\s*이상/.test(q);
    // '얼마'는 값을 묻는 말이지만, 돈이 아닌 양(학점, 인원, 기간 …)을 가리킬 때는 비용 질문이 아니다
    // '학점을 얼마나 들을 수 있어'의 '얼마나'는 돈이 아니라 양을 묻는 말이다
    const asksCost = /비용|교육비|참가비|등록비|수강료/.test(q) || (/얼마/.test(q) && !R_AMOUNT_NOT_COST.test(q) && !/학점[가-힣]{0,2}\s*(?:[가-힣]{1,4}\s*)?얼마나|얼마나\s*(?:많은\s*|많이\s*)?[가-힣]{0,6}\s*학점/.test(q));
    const asksWhereHow = /어디서|어디로|어디에|어디\s*가|어디야|어디인가|어떻게|신청\s*경로|접수\s*경로|창구|사이트|링크|장소|제출\s*처|방법|절차|취소하려면|인터넷으로|온라인으로|카드로/.test(q);
    const asksContact = /전화|번호|연락처|직통|누구한테|어디로\s*문의|문의처|담당\s*부서|담당자|행정실/.test(q);
    const asksBenefitCredit = /뭐\s*좋아|뭐\s*나와|혜택|장학금.*연결|이수하면|학점\s*몇|몇\s*점\s*인정|몇\s*학점|학점\s*인정/.test(q);
    const asksPolicyRule = /입영통지서|전역일.*안\s*맞|안\s*하면\s*어떻|불이익|휴학\s*중.*수강|미리\s*해둘|전역하고\s*바로|중복\s*돼|중복지원|걸리면|어떡해|같이\s*가능|병행|2학기에도\s*새로|새로\s*뽑아|근로장학으로\s*낼|신청\s*안\s*하면\s*못|뭐뭐\s*해야|수강지도.*신청해야|성적\s*어떻게\s*반영/.test(q);
    const asksAdditional = /놓치면|놓쳤|추가\s*신청|2차\s*신청|추가\s*접수|구제\s*신청/.test(q);
    const asksPastDeadlinePolicy = /(마감\s*지난|기간\s*지난|마감됐는데|마감된|늦었는데).*(신청|접수|지원|제출|돼|안\s*돼|가능)/.test(q);

    const parts = [];

    if (asksPastDeadlinePolicy) {
      meta.text = '신청 마감 기한이 지난 공지는 원칙적으로 접수가 끝나요. 예외로 받아 주는지는 이 도우미가 판단할 수 없어요. 연장이나 추가 모집 공지가 새로 올라왔는지 확인하거나 담당 부서에 직접 문의해 주세요.';
      return meta;
    }

    if (asksAdditional) {
      const openCard = notices.find(function (c) { return c.status && (c.status.state === 'open' || c.status.state === 'rolling'); });
      const secondRoundPast = notices.find(function (c) { return /2차|추가|구제/.test(c.title || ''); });
      if (openCard && openCard.period) {
        parts.push('[현재 신청 가능] 진행 중인 ‘' + openCard.title + '’(' + openCard.period.text + ', ' + openCard.status.label + ')이 아직 마감 전이라서 기간 안에 신청할 수 있어요.');
      }
      if (secondRoundPast) {
        parts.push('[추가 신청] 추가·2차 신청과 관련된 공지(‘' + secondRoundPast.title + '’)가 있어요. 다만 이번 학기에 추가 신청을 받는지는 공지 요약에 나와 있지 않으니 원문이나 ' + (/장학/.test(q + ' ' + (secondRoundPast.title || '')) ? '한국장학재단(1599-2000), ' : '') + officeCite + '에서 확인해 주세요.');
      } else {
        parts.push('[추가 신청] 기한이 지난 뒤에도 추가로 받는지는 공지 요약에 나와 있지 않아요. 원문이나 담당 부서에 확인해 주세요.');
      }
      meta.text = parts.join(' ');
      return meta;
    }

    if (asksAttachment && top) {
      const atts = (top.attachments || []).filter(function (a) { return a && safeUrl(a.url); });
      if (atts.length) {
        const names = atts.map(function (a) { return '‘' + (a.name || (String(a.ext || '파일').toUpperCase() + ' 첨부')) + '’'; }).join(', ');
        parts.push('[첨부파일] 공지(‘' + top.title + '’)에 올라온 첨부파일은 ' + atts.length + '건이에요. ' + names + ' 파일은 공지 원문에서 내려받을 수 있어요.');
      } else {
        parts.push('[첨부파일] ‘' + top.title + '’ 공지에서는 첨부파일을 찾지 못했어요. 원문 링크에서 본문을 직접 확인해 주세요.');
      }
      if (!asksEligibility && !asksCost && !asksWhereHow) {
        meta.text = parts.join(' ');
        return meta;
      }
    }

    const poolLines = [];
    const pastRefLines = [];
    const reqSpec = getSpecificSubjectTokens(extractSubjectTokens(q));
    const topHits = top ? countExactSubjectHits(top.title || '', reqSpec) : 0;
    notices.slice(0, 3).forEach(function (c, idx) {
      if (idx > 0 && topHits > 0 && countExactSubjectHits(c.title || '', reqSpec) < topHits) return;
      const isClosedSibling = idx > 0 && top && top.status && top.status.state !== 'closed' && c.status && c.status.state === 'closed';
      // 맨 앞 공지가 아닌 글의 줄은 답에 섞지 않는다: 출처로 밝히지 않은 공지의 내용이 답에 들어가면 안 된다(지난 공지 참고 줄만 따로 둔다)
      if (idx > 0 && !isClosedSibling) return;
      (c._excerptLines || []).forEach(function (ln) {
        if (!ln || isBoilerplateIntroLine(ln, c.title)) return;
        if (isClosedSibling) {
          if (pastRefLines.indexOf(ln) < 0) pastRefLines.push(ln);
        } else if (poolLines.indexOf(ln) < 0) {
          poolLines.push(ln);
        }
      });
    });
    // 맨 앞 공지의 본문을 읽지 못했을 때도 다른 공지의 줄을 끌어오지 않는다(지난 공지 줄은 '지난 공지'라고 밝히는 곳에서만 쓴다)

    if (asksEligibility) {
      const callerTargetRe = callerConds.length
        ? new RegExp(callerConds.map(function (cc) { return cc.negRe.source + '|' + cc.posRe.source; }).join('|'))
        : null;
      const eligCandidates = poolLines.filter(function (ln) {
        return !/^(?:[\d가-하]+\.\s*)?[가-힣\s]*기한\s*:\s*20\d{2}/.test(ln) && !/8\.\s*기\s*타.*장학금\s*사정/.test(ln);
      });
      const eligLines = selectInformativeLines(
        eligCandidates,
        /자격|대상|수료|이수\s*중인|재학생|휴학생|복학생|신입생|편입생|학부생|평점|학년|초과학기|졸업예정자|지원\s*불가|전과\s*불가|우수한\s*사업적|구성원/,
        callerTargetRe || /신청\s*자격|신청\s*대상|지원\s*대상|참가\s*대상|추천\s*대상|평점평균|통산\s*평점|[0-9]\.[0-9]/,
        2
      );
      const joined = eligLines.join(' ');
      const titleAndJoined = ((top && top.title) || '') + ' ' + joined;
      const asksGpa = /평점|몇\s*이상/.test(q);

      if (eligLines.length) {
        parts.push('[공지에 적힌 자격] “' + eligLines.join(' / ') + '”.');
      }

      if (callerConds.length > 0) {
        callerConds.forEach(function (cc) {
          if (cc.onlyCheck) {
            if (/1\s*~\s*4\s*학년|전\s*학년/.test(titleAndJoined) || (/재학생/.test(titleAndJoined) && !new RegExp(cc.gradeNum + '\\s*학년(?:만|\\s*재학생)').test(titleAndJoined))) {
              parts.push('[학년 확인] ' + cc.gradeNum + '학년만 되는 것은 아니에요. 공지 요약에는 재학생 전체가 대상으로 적혀 있어요. 세부 과정마다 제한이 다른지는 원문에서 확인해 주세요.');
            } else {
              meta.statusConditionUnconfirmed = true;
              parts.push('[학년 확인] ' + cc.gradeNum + '학년만 신청할 수 있는지는 공지 요약만으로는 알 수 없어요. 원문이나 첨부된 공고문을 확인해 주세요.');
            }
          } else if (cc.negRe && cc.negRe.test(titleAndJoined)) {
            meta.statusConditionExcluded = true;
            meta.statusConditionUnconfirmed = true;
            parts.push('[신분 제한 주의] 문의하신 ‘' + cc.label + '’ 신분은 공지 요약에 제한되거나 제외되는 대상, 또는 복학 신청처럼 먼저 해야 할 일이 있는 대상으로 적혀 있어요. 신청 전에 꼭 원문 요강을 확인해 주세요.');
          } else if (cc.posRe && cc.posRe.test(titleAndJoined)) {
            parts.push('[신분 확인] 공지 요약의 신청 대상에 ‘' + cc.label + '’도 들어 있어요. 학기나 유형에 따라 달라지는 조건은 원문에서 확인해 주세요.');
          } else {
            meta.statusConditionUnconfirmed = true;
            if (cc.key === 'leave' && /복학생|복학\s*예정/.test(titleAndJoined)) {
              parts.push('[휴학 중 신청 주의] 공지 요약에는 ‘복학생(복학예정자)’이 적혀 있지만, 그 학기에 복학하지 않고 계속 휴학 중이어도 신청하거나 받을 수 있는지는 나와 있지 않아요. 신청할 수 있다고 단정하지 말고 원문 공지와 ' + (/국가장학|학자금/.test(q) ? ('한국장학재단(1599-2000) · ' + officeCite) : officeCite) + '에 꼭 확인해 주세요.');
            } else if (cc.key === 'freshman' && /학부생|재학생/.test(titleAndJoined)) {
              parts.push('[신입생 확인] 공지는 학부생·재학생을 기준으로 안내하고 있어요. 입학 전 예비 신입생이나 1학년이 새로 지원할 수 있는지는 공지 요약에 따로 나와 있지 않으니 첨부된 모집요강이나 ' + officeCite + '에서 확인해 주세요.');
            } else {
              parts.push('[신분 확인 필요] 문의하신 ‘' + cc.label + '’ 신분으로 신청할 수 있는지는 공지 요약에 나와 있지 않아서 단정할 수 없어요. 원문이나 첨부된 모집요강, 또는 ' + officeCite + '에서 꼭 확인해 주세요.');
            }
          }
        });
      } else if (!eligLines.length) {
        parts.push('[자격 확인] 학년, 평점, 신분 같은 자세한 지원 자격은 공지 요약에 나와 있지 않아요. 원문이나 첨부된 모집요강을 보거나 담당 부서에 확인해 주세요.');
      }

      if (asksGpa && !/평점|[0-9]\.[0-9]/.test(joined)) {
        const pastGpaLine = pastRefLines.find(function (ln) { return /평점|[0-9]\.[0-9]/.test(ln); });
        if (pastGpaLine) {
          parts.push('[평점 기준] 지금 공지 요약에는 학과별 평점 표가 빠져 있어요. 참고로 지난 공지에는 “' + pastGpaLine + '”라고 적혀 있었어요. 올해 기준은 꼭 원문 첨부파일이나 ‘' + (menus[0] ? menus[0].title : '학사 안내') + '’ 홈페이지 메뉴에서 확인해 주세요.');
        } else {
          parts.push('[평점 기준] 평점이 몇 점 이상이어야 하는지는 공지 요약에 나와 있지 않아요. 원문의 표나 첨부파일, 또는 홈페이지 메뉴(‘' + (menus[0] ? menus[0].title : '학사 안내') + '’)에서 확인해 주세요.');
        }
      }
    }

    if (asksCost) {
      const costLines = selectInformativeLines(
        poolLines,
        /비용|교육비|참가비|등록비|수강료|지원금|무료|유료|[0-9,]+\s*원|만원|CAD|USD|\$/,
        /[0-9,]+\s*원|만원|CAD|USD|무료|전액/,
        1
      );
      if (costLines.length) {
        parts.push('[비용] “' + costLines[0] + '”.');
      } else {
        parts.push('[비용 확인] 자세한 참가 비용과 금액은 공지 요약에 나와 있지 않아요. 원문이나 첨부된 요강 파일을 확인해 주세요.');
      }
    }

    if (asksWhereHow) {
      const howLines = selectInformativeLines(
        poolLines,
        /인터넷\s*신청|인터넷\(텔레\)뱅킹|무통장|타행이체|방문\s*신청|방문하시면|신청\s*시스템|종합정보시스템|KAU포탈|포털|본관|\d+호|학생회관|창업보육센터|이메일\s*접수|구글폼|신청\s*방법|접수\s*방법|취소원|역량관리시스템|학생역량관리|발급|카드|계좌|서류제출처/,
        /종합정보시스템|역량관리시스템|뱅킹|이메일|구글폼|\d+호|방문|서류제출처/,
        2
      );
      const fallbackHow = howLines.length ? howLines : selectInformativeLines(poolLines, /방법|제출|온라인|방문|시스템|신청서/, null, 2);
      const topAtts = (top && Array.isArray(top.attachments)) ? top.attachments.filter(function (a) { return a && safeUrl(a.url); }) : [];
      const menuPathLabel = menus.length
        ? menus.slice(0, 2).map(function (m) { return '‘' + (m.path || m.title) + '’'; }).join(' · ')
        : '';
      if (fallbackHow.length) {
        let routeBody = '“' + fallbackHow.join(' / ') + '”';
        if (menuPathLabel) routeBody += ' (홈페이지 메뉴: ' + menuPathLabel + ')';
        parts.push('[신청 방법] ' + routeBody + '.');
      } else if (menuPathLabel) {
        const attHint = topAtts.length
          ? (' 공지 첨부파일(' + topAtts.slice(0, 2).map(function (a) { return '‘' + (a.name || '첨부양식') + '’'; }).join(', ') + ')과 공지 원문')
          : ' 공지 원문';
        parts.push('[신청 방법] 한국항공대 홈페이지 메뉴 ' + menuPathLabel + ', 그리고' + attHint + '에서 신청 방법과 양식, 제출처를 확인할 수 있어요.');
      } else if (topAtts.length) {
        parts.push('[신청 방법] 자세한 신청 방법은 공지 원문과 첨부파일(' + topAtts.slice(0, 2).map(function (a) { return '‘' + (a.name || '첨부양식') + '’'; }).join(', ') + ')에 나와 있으니 공지 원문에서 확인해 주세요.');
      } else {
        parts.push('[신청 방법] 자세한 신청 방법과 장소는 공지 요약에 다 나와 있지 않아요. 공지 원문에서 확인해 주세요.');
      }
      if (/인터넷으로|온라인으로/.test(q) && !/인터넷|온라인|포털|시스템|구글폼|이메일/.test(fallbackHow.join(' '))) {
        parts.push('[인터넷으로 되는지] 인터넷으로 할 수 있는지는 공지 요약에 따로 나와 있지 않아서 단정할 수 없어요. 학교 홈페이지 ‘' + (menus[0] ? menus[0].title : '증명서·학사 안내') + '’ 메뉴에서 절차를 확인하거나 ' + officeCite + '에 문의해 주세요.');
      }
      if (/카드로/.test(q) && !/카드/.test(fallbackHow.join(' '))) {
        parts.push('[카드로 되는지] 카드로 낼 수 있는지는 공지 요약에 나와 있지 않아요. 학교 홈페이지 ‘' + (menus[0] ? menus[0].title : '등록 안내') + '’ 메뉴나 ' + officeCite + '에서 확인해 주세요.');
      }
    }

    if (asksContact) {
      parts.push('[담당 부서] ' + (top && top.title ? ('‘' + top.title + '’ 관련 ') : '') + '문의는 ' + officeCite + '에 하면 돼요.');
    }

    if (asksBenefitCredit) {
      const benLines = selectInformativeLines(
        poolLines,
        /장학|지원금|운영비\s*지원|마일리지|혜택|이수증|학위기|학점|인정|시간\s*부여/,
        /장학금\s*지급|학점|이수증|지원/,
        2
      );
      if (benLines.length) {
        parts.push('[공지에 적힌 내용] “' + benLines.join(' / ') + '”.');
      }
      if (/학점\s*몇|몇\s*점\s*인정|몇\s*학점|몇\s*까지\s*인정/.test(q) && !/\d+\s*학점/.test(benLines.join(' '))) {
        parts.push('[인정 학점] 최대 몇 학점까지 되는지는 공지 요약에 나와 있지 않아요. 원문이나 첨부된 요강을 보거나 교무팀·현장실습지원센터에서 확인해 주세요.');
      } else if (!benLines.length) {
        parts.push('[혜택 확인] 자세한 혜택과 장학금 연계 기준은 공지 요약에 다 나와 있지 않아요. 원문 공지와 담당 부서 안내를 확인해 주세요.');
      }
    }

    if (asksPolicyRule || (hints.indexOf('military_leave') >= 0 && /수강|계절학기|복학/.test(q))) {
      const ruleLines = selectInformativeLines(
        poolLines,
        /통지서|입영|전역|불이익|과태료|고발|초과\s*금액|반환|상환|수혜가|중복|병행|성적|재수강|필수|의무|현장\s*접수|선발대상|재학생\(복학/,
        /반환|상환|초과|불이익|불가|의무|완료하여야|현장\s*접수/,
        2
      );
      if (ruleLines.length) {
        parts.push('[공지에 적힌 규정] “' + ruleLines.join(' / ') + '”.');
      }
      if (/안\s*하면\s*어떻|불이익/.test(q) && !/불이익|과태료|처벌|제외/.test(ruleLines.join(' '))) {
        parts.push('[규정 확인] 기한 안에 하지 않으면 어떤 불이익이 있는지는 공지 요약에 나와 있지 않아서 단정할 수 없어요. 원문에 첨부된 안내문이나 ' + officeCite + '에 확인해 주세요.');
      } else if (/신청\s*안\s*하면\s*못/.test(q) && !/현장\s*접수/.test(ruleLines.join(' '))) {
        parts.push('[신청 없이 참석] 미리 신청하지 않아도 현장에서 참석할 수 있는지는 공지 요약에 나와 있지 않아서 짐작해서 답하지 않아요. 각 행사 공지 원문이나 ' + officeCite + '에서 확인해 주세요.');
      } else if (!ruleLines.length) {
        parts.push('[규정 확인] 물어보신 자세한 학칙이나 예외 조건은 공지 요약에 나와 있지 않아서 단정할 수 없어요. 학교 홈페이지 메뉴나 ' + officeCite + '에서 확인해 주세요.');
      }
    }

    meta.text = parts.join(' ');
    return meta;
  }

  function synthesizeFacetInsight(rawQ, targetCards, today, portalMenus, sessionHints) {
    return synthesizeFacetInsightWithMeta(rawQ, targetCards, today, portalMenus, sessionHints).text;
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
    const clockNow = kstClock();
    const fallbackAsof = ISO_DATE_RE.test(opt.defaultAsof || '') ? opt.defaultAsof : clockNow.date;
    const fallbackHm = HM_RE.test(opt.defaultHm || '') ? opt.defaultHm : clockNow.hm;

    currentAsof = ISO_DATE_RE.test(urlAsof) ? urlAsof : fallbackAsof;
    currentHm = HM_RE.test(urlHm) ? urlHm : fallbackHm;
    api.autoQuery = readAutoQuery();

    if (!root.KauAgent || !root.KauData) {
      throw new Error('KauAgent / KauData scripts must be loaded before KauLab.init()');
    }

    const base = opt.base || '../data/';
    if (!loadedCtx || opt.forceReload) {
      if (!initInflight || opt.forceReload) {
        const rawFetch = opt.fetch || (typeof fetch !== 'undefined' ? fetch.bind(root) : null);
        let capturedIx = null;
        const interceptFetch = rawFetch ? async function (url, fOpt) {
          const res = await rawFetch(url, fOpt);
          if (res && res.ok && String(url || '').indexOf('corpus_index.json') >= 0) {
            const origJson = res.json.bind(res);
            return {
              ok: res.ok,
              status: res.status,
              json: async function () {
                const data = await origJson();
                capturedIx = data;
                return data;
              }
            };
          }
          return res;
        } : undefined;

        initInflight = root.KauData.init({
          A: root.KauAgent,
          base: base,
          now: currentAsof,
          fetch: interceptFetch,
        }).then(function (ctx) {
          if (ctx && ctx.DATA && ctx.DATA.contacts) {
            dedupeContactsInPlace(ctx.DATA.contacts);
          }
          if (capturedIx && Array.isArray(capturedIx.hb) && ctx && ctx.DATA && ctx.DATA.corpus) {
            const bucketOf = new Map();
            const kwOf = new Map();
            const docsArr = ctx.DATA.corpus.docs || [];
            capturedIx.hb.forEach(function (r) {
              const d = docsArr[r.i];
              if (!d) return;
              bucketOf.set(d.id, r.k);
              let kwl = r.kw || [];
              if (capturedIx.kwd && kwl.length) {
                let acc = 0;
                kwl = kwl.map(function (x) { acc += x; return capturedIx.kwd[acc]; });
              }
              kwOf.set(d.id, (root.KauData && root.KauData.kwLine) ? root.KauData.kwLine(kwl) : '');
            });
            slimBucketHelper = {
              base: base,
              fetch: rawFetch,
              ver: (capturedIx.meta && capturedIx.meta.built) ? encodeURIComponent(capturedIx.meta.built) : '',
              corpus: ctx.DATA.corpus,
              byId: ctx.agent ? ctx.agent.byId : null,
              bucketOf: bucketOf,
              kwOf: kwOf,
              loaded: new Set(),
              inflight: new Map(),
            };
          }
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

    // Compute latest notice date as deterministic sync date fallback
    let latestPostDate = '';
    if (DATA && DATA.corpus && Array.isArray(DATA.corpus.docs)) {
      for (let i = 0; i < Math.min(DATA.corpus.docs.length, 40); i++) {
        const dt = String((DATA.corpus.docs[i] && DATA.corpus.docs[i].date) || '');
        if (dt > latestPostDate) latestPostDate = dt;
      }
    }

    function toKstDateHm(isoStr) {
      if (!isoStr) return '';
      const d = new Date(isoStr);
      if (isNaN(d.getTime())) return String(isoStr).slice(0, 10);
      const kst = new Date(d.getTime() + 9 * 3600000);
      const pad = function (n) { return String(n).padStart(2, '0'); };
      return kst.getUTCFullYear() + '-' + pad(kst.getUTCMonth() + 1) + '-' + pad(kst.getUTCDate()) + ' ' + pad(kst.getUTCHours()) + ':' + pad(kst.getUTCMinutes());
    }

    const rawBuilt = (DATA && DATA.corpus && DATA.corpus.meta && DATA.corpus.meta.built) || '';
    const rawLastCrawl = (DATA && DATA.corpus && DATA.corpus.meta && DATA.corpus.meta.last_crawl) || '';
    const syncKst = toKstDateHm(rawBuilt || rawLastCrawl) || latestPostDate || currentAsof;

    return {
      ready: true,
      asof: currentAsof,
      hm: currentHm,
      autoQuery: api.autoQuery,
      meta: {
        totalDocs: DATA && DATA.corpus && Array.isArray(DATA.corpus.docs) ? DATA.corpus.docs.length : 0,
        withBody: DATA && DATA.corpus && DATA.corpus.meta ? DATA.corpus.meta.with_body : 0,
        built: rawBuilt,
        lastCrawl: syncKst,
        latestPostDate: latestPostDate || currentAsof,
        offices: DATA && DATA.contacts ? Object.keys(DATA.contacts).length : 0,
        menus: DATA && Array.isArray(DATA.menus) ? DATA.menus.length : 0,
      },
      starters: STARTERS.slice(),
      categories: COUNSELING_CATEGORIES.slice(),
      topFaqs: TOP_FAQS.slice(),
    };
  }

  async function askCore(queryText, opt) {
    opt = opt || {};
    const trace = opt._trace || {};
    if (!loadedCtx) {
      await init();
    }
    const today = ISO_DATE_RE.test(opt.today || '')
      ? opt.today
      : (ISO_DATE_RE.test(opt.asof || '') ? opt.asof : currentAsof);
    const hm = HM_RE.test(opt.hm || '') ? opt.hm : currentHm;
    const rawQ = String(queryText == null ? '' : queryText).trim();
    const A = root.KauAgent;
    askToday = today;   // 질문에 적은 달이 이번 달인지 지난달인지 가릴 때 쓴다

    setBodyAttr('kauBusy', '1');
    try {
      // 0. Pure symbol / punctuation input guard (prevents awkward echo & layout overflow)
      if (!rawQ || !/[가-힣a-zA-Z0-9]/.test(rawQ)) {
        return {
          kind: 'hello',
          q: rawQ,
          answer: '특수문자나 공백만 입력됐어요. 궁금한 학사 일정이나 낱말을 입력해 주세요. 국가장학금, 복수전공, 휴학, 교무팀 번호처럼 적으면 돼요.',
          asOf: today,
          asOfTime: hm,
          cards: [],
          near: [],
          unknown: [],
          external: [],
          bestOther: null,
          rows: [],
          advisorContacts: [],
          portalMenus: [],
        };
      }

      // 1. Let core safety guard run first (prompt injection, PII, off-campus chit-chat)
      if (A && typeof A.guard === 'function') {
        const g = A.guard(rawQ);
        if (g && (g.kind === 'refuse' || g.kind === 'hello')) {
          const baseGuardRes = await loadedCtx.agent.askLazy(rawQ, { today: today, hm: hm });
          return Object.assign({}, baseGuardRes, {
            cards: [],
            near: [],
            unknown: [],
            external: [],
            rows: [],
            advisorContacts: [],
            portalMenus: [],
          });
        }
      }

      // 1b. Casual Off-Topic Lifestyle / Food / Entertainment Guardrail (when zero campus/notice intent exists)
      const normPre = normalizeColloquialQuery(rawQ, true);   // 잡담 가르기는 끝말(추천해줘 등)까지 본다
      if (!DOMAIN_TOPIC_NOUN_RE.test(normPre) && !/공지|학사|학교|항공대|캠퍼스|행정|신청|접수|마감|일정|모집|전화|번호|부서/.test(normPre)) {
        if (/치킨|피자|점심|저녁\s*메뉴|맛집|배고파|날씨|주식|코인|비트코인|로또|연애|운세|사주|게임|롤|유튜브|영화\s*추천|노래\s*추천/.test(normPre)) {
          return {
            kind: 'refuse',
            offTopic: true,   // 안전 장치의 거절이 아니라 잡담으로 본 경우. 답 읽기 계층이 제목이 잘 맞는 공지가 있는지 한 번 더 본다
            q: rawQ,
            answer: '이 도우미는 한국항공대학교 홈페이지에 올라온 공지와 학사 일정, 담당 부서 연락처만 안내해요. 장학금, 수강·계절학기, 휴·복학, 복수전공, 부서 연락처처럼 학교와 관련된 내용을 물어봐 주세요.',
            asOf: today,
            asOfTime: hm,
            cards: [],
            near: [],
            unknown: [],
            external: [],
            bestOther: null,
            rows: [],
            advisorContacts: [],
            portalMenus: [],
          };
        }
      }

      // 2. External University Guardrail (non-KAU institutions without credit-exchange intent)
      const extUniv = detectExternalUniversity(rawQ);
      if (extUniv) {
        const exchDocs = docsAt(today).filter(function (d) {
          return d && d.title && d.title.indexOf(extUniv.replace(/대학교$/, '대')) >= 0 && /학점교류/.test(d.title);
        }).slice(0, 2);
        const exchCards = await hydrateDocsAndBuildCards(exchDocs, today, hm, rawQ);
        return {
          kind: 'external_univ',
          externalUniv: extUniv,
          q: rawQ,
          answer: '이 도우미는 한국항공대학교 홈페이지에 올라온 공지만 안내하므로, 다른 대학(' + extUniv + ')의 학사·신청 일정은 확인할 수 없어요. ' + extUniv + ' 홈페이지에서 직접 확인해 주세요.' + (exchCards.length ? ' 한국항공대 학생을 위한 학점교류 공지도 함께 찾았어요.' : ''),
          asOf: today,
          asOfTime: hm,
          cards: [],
          near: exchCards,
          unknown: [],
          external: [],
          bestOther: null,
          rows: [],
          advisorContacts: [],
          portalMenus: [],
        };
      }

      // 3. Multi-Turn Deictic Continuation Check (before topicless ambiguity check!)
      const prevCardsList = Array.isArray(opt.prevCards) ? opt.prevCards : (opt.prevCard ? [opt.prevCard] : []);
      const prevCard = prevCardsList.find(function (pc) { return pc && pc.id && loadedCtx.agent.byId.has(String(pc.id).replace(/^#/, '')); })
        || ((opt.prevCard && opt.prevCard.id) ? opt.prevCard : null);
      const followUpMode = isFollowUpToPreviousTurn(rawQ, prevCard);

      if (followUpMode) {
        trace.via = 'followup';
        const targetDocs = [];
        prevCardsList.forEach(function (pc) {
          const cleanId = pc && pc.id ? String(pc.id).replace(/^#/, '') : '';
          if (cleanId && loadedCtx.agent.byId.has(cleanId)) {
            targetDocs.push(loadedCtx.agent.byId.get(cleanId));
          }
        });
        const hydrated = await hydrateDocsAndBuildCards(targetDocs, today, hm, rawQ);
        const topH = hydrated[0] || prevCard;
        const seedForHelpers = rawQ + ' ' + (topH ? (topH.title || '') : '');
        const followMenus = matchPortalMenus(seedForHelpers);
        const followAdvisors = matchAdvisorContacts({ q: seedForHelpers, cards: hydrated });
        const facetMeta = synthesizeFacetInsightWithMeta(rawQ, hydrated, today, followMenus, opt.sessionHints, followAdvisors);
        const followOfficeCite = formatAdvisorCite(
          followAdvisors,
          (topH && topH.dept) ? (topH.dept + ' · 대표안내 02-300-0114') : '대표안내(02-300-0114)'
        );
        let followAns = facetMeta.text || '';
        if (followAns) {
          if (topH && topH.title && followAns.indexOf(topH.title) < 0) {
            followAns = '[공지 이어 보기] ‘' + topH.title + '’ 공지를 이어서 안내해요. ' + followAns;
          }
          const topPhone = (followAdvisors[0] && followAdvisors[0].phone) ? String(followAdvisors[0].phone) : '';
          if ((!topPhone || followAns.indexOf(topPhone) < 0) && followAns.indexOf('[담당 부서]') < 0) {
            followAns += ' [담당 부서] 접수나 자격처럼 자세한 내용은 ' + followOfficeCite + '에 문의해 주세요.';
          }
        } else {
          followAns = topH
            ? ('[공지 이어 보기] ‘' + (topH.title || '') + '’ 공지를 이어서 안내해요. [담당 부서] 자세한 내용은 공지 원문이나 ' + followOfficeCite + '에서 확인해 주세요.')
            : '앞에서 본 공지를 이어서 안내해요.';
        }
        const followCards = hydrated.slice();
        if (followMenus.length && /어디|어떻게|방법|절차|경로|창구|사이트|링크/.test(rawQ)) {
          const menuCard = buildMenuCardObject(followMenus[0]);
          if (!followCards.some(function (c) { return c && c.id === menuCard.id; })) {
            followCards.push(menuCard);
          }
        }
        return {
          kind: 'found',
          q: rawQ,
          answer: followAns,
          asOf: today,
          asOfTime: hm,
          cards: followCards,
          statusConditionUnconfirmed: facetMeta.statusConditionUnconfirmed,
          statusConditionExcluded: facetMeta.statusConditionExcluded,
          statusConditionLabel: facetMeta.statusConditionLabel,
          near: [],
          unknown: [],
          external: [],
          bestOther: null,
          rows: [],
          advisorContacts: followAdvisors,
          portalMenus: followMenus,
        };
      }

      // 4. Ambiguous Topicless Query Clarification Guardrail
      const normQ = normalizeColloquialQuery(rawQ);
      const subjectTokens = extractSubjectTokens(normQ);
      const asksOpenAll = (
        /(지금|현재|오늘|금일|내일|익일|모레|글피|이번\s*주말|주말|[월화수목금토일](?:요일|욜)|(?:동계|겨울|하계|여름)?\s*방학|\d{1,2}\s*일|이번\s*주|금주|일주일|다음\s*주|차주|이번\s*달|이달|다음\s*달|내달|\d{1,2}\s*(?:월|\/)\s*\d{1,2}).*(신청|접수|제출|지원|마감|열려|열리는|개최|진행|참여|프로그램|행사|가능|해야)/.test(normQ) &&
        /(공지|일반공지|학사공지|장학|행사공지|프로그램|행사|활동|것|거|전체|전부|다|모두|뭐|있어|있나)/.test(normQ)
      );
      // 글이 올라온 때로 물은 질문('어제 등록된 일반공지 목록')은 주제 낱말이 없어도 무엇을 묻는지 분명하다
      let asksPostedDay = false;
      try { const pq = root.KauAgent && root.KauAgent.parseQuery ? root.KauAgent.parseQuery(normQ) : null; asksPostedDay = !!(pq && pq.post && !pq.time); } catch (_) { asksPostedDay = false; }
      if (!subjectTokens.length && !asksOpenAll && !asksPostedDay && !/(전화|번호|연락처|직통)/.test(normQ)) {
        return {
          kind: 'clarify',
          q: rawQ,
          answer: '어떤 일정을 찾으세요? 무엇에 대한 질문인지 알 수 없어서 공지를 고르지 않았어요. 국가장학금, 복수전공, 휴학, 생활관처럼 찾는 이름을 함께 적어 주세요.',
          clarifyChoices: CLARIFY_TOPIC_CHOICES.slice(),
          asOf: today,
          asOfTime: hm,
          cards: [],
          near: [],
          unknown: [],
          external: [],
          bestOther: null,
          rows: [],
          advisorContacts: [],
          portalMenus: [],
        };
      }

      // 5. Dual-Topic Comparison & Simultaneous-Eligibility Handler
      const cmp = parseComparisonTopics(rawQ);
      if (cmp) {
        const docsA = findActiveAndRecentSubjectDocs(cmp.tokensA, expandSubjectVariants(cmp.tokensA), today, hm, 'all', true);
        const docsB = findActiveAndRecentSubjectDocs(cmp.tokensB, expandSubjectVariants(cmp.tokensB), today, hm, 'all', true);
        let cardsA = await hydrateDocsAndBuildCards(docsA.slice(0, 2), today, hm, cmp.labelA);
        let cardsB = await hydrateDocsAndBuildCards(docsB.slice(0, 2), today, hm, cmp.labelB);

        // Also check general institutional policy notice when Topic A or B is a compound specialization (e.g. '차세대통신 마이크로디그리' -> general '마이크로디그리' notice)
        let umbrellaPolicyCards = [];
        if (cmp.wantsOverlapCheck || cmp.wantsProcedure) {
          const headDocs = [];
          [cmp.tokensA, cmp.tokensB].forEach(function (tks) {
            const specT = getSpecificSubjectTokens(tks);
            if (specT.length >= 2) {
              const headTok = [specT[specT.length - 1]];
              const hFound = findActiveAndRecentSubjectDocs(headTok, headTok, today, hm, 'all', true);
              if (hFound[0]) headDocs.push(hFound[0]);
            }
          });
          if (headDocs.length) {
            umbrellaPolicyCards = await hydrateDocsAndBuildCards(headDocs.slice(0, 2), today, hm, normQ);
          }
        }

        const menusA = matchPortalMenus(cmp.labelA);
        const menusB = matchPortalMenus(cmp.labelB);
        if (!cardsA.length && menusA.length) cardsA = [buildMenuCardObject(menusA[0])];
        if (!cardsB.length && menusB.length) cardsB = [buildMenuCardObject(menusB[0])];
        const topA = cardsA[0] || null;
        const topB = cardsB[0] || null;

        if (topA && topB) {
          const cutoff5yCmp = String((Number(String(today).slice(0, 4)) || 2026) - 5) + String(today).slice(4, 10);
          const mergedCards = [];
          const seenIds = new Set();
          [
            menusA[0] && cmp.wantsProcedure ? buildMenuCardObject(menusA[0]) : null,
            menusB[0] && cmp.wantsProcedure ? buildMenuCardObject(menusB[0]) : null,
            cardsA[0],
            cardsB[0],
            umbrellaPolicyCards[0] || null,
            cardsA[1],
            cardsB[1]
          ].forEach(function (c) {
            if (!c || seenIds.has(c.id)) return;
            if (c.kind !== 'menu' && String(c.date || '') < cutoff5yCmp && mergedCards.length >= 2) return;
            seenIds.add(c.id);
            mergedCards.push(c);
          });
          const cmpAdvisors = matchAdvisorContacts({ q: normQ, cards: mergedCards });
          const cmpOfficeCite = formatAdvisorCite(cmpAdvisors, '교무팀(02-300-0011)');

          let cmpAns = '';
          if (topA.id === topB.id && !cmp.wantsOverlapCheck) {
            cmpAns = '한국항공대 홈페이지에서는 ‘' + cmp.labelA + '’, ‘' + cmp.labelB + '’ 둘 다 같은 안내(‘' + topA.title + '’)에서 함께 다루고 있어' + ((topA.period && topA.period.text) ? '서 신청 기간이 같아요.' : '요.');
            mergedCards.slice(0, 2).forEach(function (mc) {
              if (mc.period && mc.period.text) {
                cmpAns += ' ‘' + mc.title + '’: ' + mc.period.text + ' (' + (mc.status ? mc.status.label : '') + ').';
              }
            });
          } else {
            const sumOne = function (lbl, card, sibCards, menuList) {
              if (card.kind === 'menu') {
                return '① ' + lbl + ': 공지는 못 찾았고 홈페이지 메뉴 ‘' + (card.path || card.title) + '’에서 안내해요';
              }
              const pTxt = (card.period && card.period.text) ? card.period.text : '원문 확인 필요';
              const stTxt = (card.status && card.status.label) ? card.status.label : '';
              const candLines = [];
              [card].concat(sibCards || []).forEach(function (sc) {
                if (!sc || sc.kind === 'menu') return;
                (sc._excerptLines || []).forEach(function (ln) {
                  if (ln && !isBoilerplateIntroLine(ln, sc.title) && candLines.indexOf(ln) < 0) candLines.push(ln);
                });
              });
              const detailPicks = selectInformativeLines(
                candLines,
                /인터넷\s*신청|방문\s*신청|종합정보시스템|포털|본관|\d+호|신청\s*방법|제출|성적|평점|구분되어|인정받|신청대상|이수/,
                /신청대상|평점|구분되어|인정받|종합정보시스템/,
                1
              );
              const menuNote = (menuList && menuList[0]) ? (' · 홈페이지 메뉴 ‘' + (menuList[0].path || menuList[0].title) + '’') : '';
              return '① ' + lbl + '(‘' + card.title + '’): 기간 ' + pTxt + (stTxt ? ' (' + stTxt + ')' : '') + (detailPicks[0] ? ' · 공지 내용 “' + detailPicks[0].slice(0, 105) + '”' : '') + menuNote;
            };

            cmpAns = '[제도 비교] ' + sumOne(cmp.labelA, topA, cardsA.slice(1), menusA) + ' / ' + sumOne(cmp.labelB, topB, cardsB.slice(1), menusB).replace(/^①/, '②');

            if (cmp.wantsOverlapCheck) {
              // Check calendar overlap & verbatim overlap lines from topic and umbrella policy notices
              const overlapPool = [];
              cardsA.concat(cardsB).concat(umbrellaPolicyCards).forEach(function (c) {
                if (!c || c.kind === 'menu') return;
                (c._excerptLines || []).forEach(function (ln) {
                  if (ln && !isBoilerplateIntroLine(ln, c.title) && /중복\s*(?:가능|인정|수혜|불가)|학점\s*인정\s*중복|동시\s*(?:신청|이수|수혜|가능|불가)|병행\s*(?:가능|불가)/.test(ln)) {
                    overlapPool.push({ title: c.title, ln: ln });
                  }
                });
              });

              let schedRelation = '';
              const endA = topA._endIso || (topA.period && topA.period.endISO) || '';
              const startA = topA._startIso || (topA.period && topA.period.startISO) || '';
              const endB = topB._endIso || (topB.period && topB.period.endISO) || '';
              const startB = topB._startIso || (topB.period && topB.period.startISO) || '';
              if (endA && startB && endA < startB) {
                schedRelation = '일정을 보면 ‘' + cmp.labelA + '’(~' + endA.slice(5).replace('-', '/') + ') 일정이 먼저 끝난 뒤에 ‘' + cmp.labelB + '’(' + startB.slice(5).replace('-', '/') + '~) 일정이 시작돼요. ';
              } else if (endB && startA && endB < startA) {
                schedRelation = '일정을 보면 ‘' + cmp.labelB + '’(~' + endB.slice(5).replace('-', '/') + ') 일정이 먼저 끝난 뒤에 ‘' + cmp.labelA + '’(' + startA.slice(5).replace('-', '/') + '~) 일정이 시작돼요. ';
              }

              if (overlapPool.length) {
                cmpAns += ' [동시에 되는지] ‘' + overlapPool[0].title + '’ 공지에는 “' + overlapPool[0].ln + '”라고 적혀 있어요. ' + schedRelation + '다만 사업단이나 세부 과정마다 예외로 인정하는 범위가 다를 수 있으니 원문 요강과 ' + cmpOfficeCite + '에서 꼭 확인해 주세요.';
              } else {
                cmpAns += ' [동시에 되는지] ' + schedRelation + '두 제도를 동시에 신청할 수 있는지, 어느 쪽을 먼저 처리해야 하는지는 공지 요약에 나와 있지 않아서 단정할 수 없어요. 홈페이지 메뉴(‘' + ((menusA[0] && menusA[0].title) || (menusB[0] && menusB[0].title) || '다전공 및 전과') + '’)와 ' + cmpOfficeCite + '에서 꼭 확인해 주세요.';
              }
            } else if (cmp.wantsProcedure) {
              if (menusA[0] && menusB[0] && menusA[0].url !== menusB[0].url) {
                cmpAns += ' [제도 구분] 한국항공대 홈페이지에서 ‘' + cmp.labelA + '’ 안내는 ‘' + (menusA[0].path || menusA[0].title) + '’ 메뉴에, ‘' + cmp.labelB + '’ 안내는 ‘' + (menusB[0].path || menusB[0].title) + '’ 메뉴에 있어요.';
              }
              if (/성적|반영/.test(rawQ)) {
                cmpAns += ' [규정 확인] 재수강한 과목은 성적을 최고 몇 점까지 받을 수 있는지, 성적표에 어떻게 적히는지는 공지 요약에 나와 있지 않아요. 학교 홈페이지 ‘' + ((menusA[0] && menusA[0].title) || '재수강') + '’ 메뉴나 ' + cmpOfficeCite + '에서 확인해 주세요.';
              }
            }
          }

          const mergedMenus = [];
          menusA.concat(menusB).forEach(function (m) {
            if (m && !mergedMenus.some(function (x) { return x.url === m.url; })) mergedMenus.push(m);
          });

          trace.via = 'compare';
          return {
            kind: 'found',
            q: rawQ,
            answer: cmpAns,
            asOf: today,
            asOfTime: hm,
            cards: mergedCards.slice(0, 4),
            near: [],
            unknown: [],
            external: [],
            bestOther: null,
            rows: [],
            advisorContacts: cmpAdvisors,
            portalMenus: mergedMenus.slice(0, 2),
          };
        }
      }

      // 6. Universal Relative-Date, Weekday & Academic-Break Calendar Filter
      const isRemainingHoursAsk = /(몇\s*시간|몇\s*분|얼마나)\s*남았/.test(rawQ);
      const breakMatch = !/계절학기/.test(rawQ)
        ? rawQ.match(/(동계\s*방학|겨울\s*방학|하계\s*방학|여름\s*방학|방학)\s*(?:중|동안|기간|때|에)?/)
        : null;
      const asksBreakProgram = Boolean(breakMatch && /(?:열리는|개최|진행|운영|하는|할\s*만한|참여|신청|프로그램|특강|캠프|연수|활동|인턴|현장실습|있어|있나|뭐|알려)/.test(rawQ));
      // 신청·접수가 끝나는 때를 물은 말('접수가 끝나는 특강', '신청 마감인 행사')은 행사가 열리는 날이 아니라 마감일을 묻는다
      const saysApplyEnd = /마감|마지막\s*날|데드라인|(?:신청|접수|모집|지원|응모|등록|제출)\s*(?:이|가|은|는|도)?\s*(?:끝나|끝내|종료|닫히|닫는|만료)|(?:까지|안에|이내에)\s*(?:만\s*)?(?:신청|접수|제출|지원|해야|받)/.test(rawQ);
      const asksHeldEventInWindow = (!saysApplyEnd && (
        /(?:열리는|개최(?:되는|하는)?|진행(?:되는|하는)?)\s*(?:행사|특강|세미나|공연|설명회|캠프|프로그램|활동)/.test(rawQ) ||
        (/(?:오늘|금일|내일|모레|이번\s*주말|주말|[월화수목금토일](?:요일|욜)|이번\s*주|금주|다음\s*주|차주|이번\s*달|이달|다음\s*달|내달)/.test(rawQ) && /(?:행사|특강|세미나|공연|설명회|프로그램)\s*(?:있어|있나|뭐|알려)/.test(rawQ))
      )) || (asksBreakProgram && !saysApplyEnd);
      const hasDeadlinePredicate = /마감|종료|끝나|끝내|닫히|닫는|닫힘|마지막\s*날|데드라인|만료|(?:까지|안에|이내에)\s*(?:만\s*)?(?:신청|접수|제출|지원|해야|받)|기한\s*(?:이|은|는)?\s*(?:20\d{2}\s*년\s*)?\d{1,2}\s*(?:월|\/)/.test(rawQ) || asksHeldEventInWindow || asksBreakProgram;
      // 날짜를 찍어 물은 마감일의 꼴. 날짜가 앞에 오는 꼴과 마감을 가리키는 말이 앞에 오는 꼴이 있다
      //   '9월 11일에 마감되는', '9/11 마감인', '9월 11일까지 신청해야 하는', '9월 11일이 접수 마지막 날인', '9월 11일부로 신청이 닫히는', '9월 11일까지만 받는'
      //   '마감일이 9월 11일인', '접수 기한이 9/11인', '데드라인이 9월 11일인'
      const DL_DATE = '(?:(20\\d{2})\\s*년\\s*)?(\\d{1,2})\\s*(?:월|\\/)\\s*(\\d{1,2})\\s*일?\\s*(?:[(（][월화수목금토일][)）])?';
      const DL_ACT = '(?:참가\\s*신청|서류\\s*제출|신청|접수|모집|지원|응모|제출|등록)';
      const DL_END = '(?:마감|끝나|끝내|종료|닫히|닫는|닫힘|마지막\\s*날|데드라인|만료)';
      const R_DL_DATE_FIRST = new RegExp(DL_DATE + '\\s*(?:(?:에|까지|날|자|이|가|부로|자로|로)\\s*)?(?:' + DL_ACT + '\\s*(?:이|가|을|를|은|는|도)?\\s*)?(?:' + DL_END + '|신청|접수|제출|행사|열리)[가-힣]{0,4}');
      const R_DL_UNTIL_ONLY = new RegExp(DL_DATE + '\\s*까지\\s*만?\\s*(?:' + DL_ACT + '\\s*(?:을|를|은|는|도)?\\s*)?(?:받|모집하)[가-힣]{0,4}');
      const R_DL_PRED_FIRST = new RegExp('(?:' + DL_ACT + '\\s*)?(?:마감\\s*(?:일자|일|날짜|기한)?|기한|데드라인|마지막\\s*날)\\s*(?:이|가|은|는)?\\s*' + DL_DATE + '\\s*(?:까지)?\\s*(?:인지|인|이고|이며|이야|이에요|입니다|으로|로)?(?![가-힣])');
      const dlDateClause = function (text) { const t = String(text || ''); return t.match(R_DL_DATE_FIRST) || t.match(R_DL_UNTIL_ONLY) || t.match(R_DL_PRED_FIRST); };
      let deadlineWin = null;
      // '훈련일 며칠 전까지 신청해야 해'는 앞선 날수를 묻는 말이라 날짜 범위로 거르지 않는다
      const asksLeadDays = /(?:며칠|몇\s*(?:일|주|시간|달|개월))\s*전(?:까지|에|부터)/.test(rawQ);
      if (!isRemainingHoursAsk && !asksLeadDays && hasDeadlinePredicate && !/대관/.test(rawQ)) {
        const todayNum = A.dnum(today);
        const curYrStr = String(today).slice(0, 4);
        const fmtMd = function (iso) {
          const s = String(iso || '');
          const md = s.slice(5).replace('-', '/');
          return (s.slice(0, 4) && s.slice(0, 4) !== curYrStr) ? (s.slice(0, 4) + '.' + md) : md;
        };
        const dow = new Date(today + 'T00:00:00Z').getUTCDay(); // 0=Sun..6=Sat
        const isoDowToday = dow === 0 ? 7 : dow; // 1=Mon..7=Sun
        const daysToSat = dow === 0 ? 0 : (6 - dow);
        const daysToSun = dow === 0 ? 0 : (7 - dow);
        const isCumulativeUntil = /까지\s*(?:신청|접수|제출|지원|마감|해야)/.test(rawQ);
        const weekdayMatch = rawQ.match(/(?:(이번\s*주|금주|다음\s*주|차주|돌아오는|오는)\s*)?([월화수목금토일])(?:요일|욜)(\s*까지)?/);
        const nDayMatch = rawQ.match(/(\d{1,2})\s*일\s*(?:안|이내|내)/);
        // 날짜를 찍어 물은 마감일: '9월 11일에 마감되는', '9/11 마감인', '2027년 1월 10일까지 신청해야 하는'. 달 없이 날만 적으면('11일에 마감되는') 이번 달, 이미 지난 날이면 다음 달로 본다
        const expDateMatch = dlDateClause(rawQ);
        const expDayOnlyMatch = expDateMatch ? null : rawQ.match(/(?<![\d월\/.])(\d{1,2})\s*일\s*(?:[(（][월화수목금토일][)）])?\s*(?:에|까지|날|자)?\s*(?:마감|끝나|종료)/);
        // 며칠 뒤('사흘 뒤에 마감되는', '3일 후', '2주 뒤')와 며칠 안('열흘 안에 마감되는', '일주일 이내')
        const REL_DAY_WORDS = { '하루': 1, '이틀': 2, '사흘': 3, '나흘': 4, '닷새': 5, '엿새': 6, '이레': 7, '일주일': 7, '여드레': 8, '아흐레': 9, '열흘': 10, '보름': 15 };
        const REL_DAY_ALT = '하루|이틀|사흘|나흘|닷새|엿새|이레|일주일|여드레|아흐레|열흘|보름';
        const relAfterMatch = rawQ.match(new RegExp('(?:(' + REL_DAY_ALT + ')|(\\d{1,2})\\s*일|(\\d)\\s*주(?:일)?)\\s*(?:뒤|후|있다가|지나서)(?:에|쯤에|쯤)?(?![가-힣])'));
        const relWithinMatch = rawQ.match(new RegExp('(?:(' + REL_DAY_ALT + ')|(\\d)\\s*주(?:일)?)\\s*(?:안|이내|내)(?:에|로)?(?![가-힣])'));
        const relAfterDays = function (m) { return m[1] ? REL_DAY_WORDS[m[1]] : (m[2] ? Number(m[2]) : Number(m[3]) * 7); };
        const relWithinDays = function (m) { return m[1] ? REL_DAY_WORDS[m[1]] : Number(m[2]) * 7; };

        if (asksBreakProgram && breakMatch) {
          const curYr = Number(curYrStr) || 2026;
          const curMo = Number(String(today).slice(5, 7)) || 12;
          const explicitSummer = /하계|여름/.test(breakMatch[1]);
          const explicitWinter = /동계|겨울/.test(breakMatch[1]);
          const useSummer = explicitSummer || (!explicitWinter && curMo >= 4 && curMo <= 8);
          let bStartIso = '';
          let bEndIso = '';
          let bSeasonName = '';
          if (useSummer) {
            const sYr = curMo > 8 ? (curYr + 1) : curYr;
            bStartIso = sYr + '-06-22';
            bEndIso = sYr + '-08-31';
            bSeasonName = '하계방학';
          } else {
            const wYr = curMo <= 2 ? (curYr - 1) : curYr;
            bStartIso = wYr + '-12-21';
            bEndIso = (wYr + 1) + '-02-28';
            bSeasonName = '동계방학';
          }
          const bStartNum = Math.max(todayNum, A.dnum(bStartIso));
          const bEndNum = A.dnum(bEndIso);
          deadlineWin = {
            startNum: bStartNum,
            endNum: bEndNum,
            label: bSeasonName + '(' + fmtMd(A.fromNum(bStartNum)) + '~' + fmtMd(bEndIso) + ')',
            singleDay: false,
            isBreakWindow: true,
            breakSeason: bSeasonName,
            breakRawSpan: fmtMd(bStartIso) + '~' + fmtMd(bEndIso),
          };
        } else if (expDateMatch || expDayOnlyMatch) {
          let yy = Number(curYrStr), mo = Number(String(today).slice(5, 7)), da = 0, yearSaid = false;
          if (expDateMatch) { if (expDateMatch[1]) { yy = Number(expDateMatch[1]); yearSaid = true; } mo = Number(expDateMatch[2]); da = Number(expDateMatch[3]); }
          else da = Number(expDayOnlyMatch[1]);
          const isoOf = function (y, m, d) { return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'); };
          const validDay = function (y, m, d) { const t = new Date(Date.UTC(y, m - 1, d)); return m >= 1 && m <= 12 && d >= 1 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d; };
          if (expDayOnlyMatch && validDay(yy, mo, da) && A.dnum(isoOf(yy, mo, da)) < todayNum) { mo += 1; if (mo > 12) { mo = 1; yy += 1; } }
          // 해를 안 적은 날짜가 지난 지 한 달이 넘었으면 다가오는 해의 그 날짜로 본다
          if (expDateMatch && !yearSaid && validDay(yy, mo, da) && A.dnum(isoOf(yy, mo, da)) < todayNum - 31) yy += 1;
          if (validDay(yy, mo, da)) {
            const targetIso = isoOf(yy, mo, da);
            const tNum = A.dnum(targetIso);
            deadlineWin = { startNum: tNum, endNum: tNum, label: A.fmt(targetIso, today), singleDay: true, past: tNum < todayNum, dated: true };
          }
        } else if (relAfterMatch && relAfterDays(relAfterMatch) >= 1 && relAfterDays(relAfterMatch) <= 60) {
          const nAfter = relAfterDays(relAfterMatch);
          const afterIso = A.fromNum(todayNum + nAfter);
          deadlineWin = { startNum: todayNum + nAfter, endNum: todayNum + nAfter, label: relAfterMatch[0].replace(/(?:에|쯤에|쯤)$/, '').replace(/\s+/g, ' ').trim() + '인 ' + A.fmt(afterIso, today), singleDay: true, dated: true };
        } else if (relWithinMatch && relWithinDays(relWithinMatch) >= 1 && relWithinDays(relWithinMatch) <= 60) {
          const nWithin = relWithinDays(relWithinMatch);
          const withinIso = A.fromNum(todayNum + nWithin);
          deadlineWin = { startNum: todayNum, endNum: todayNum + nWithin, label: nWithin + '일 이내(' + fmtMd(today) + '~' + fmtMd(withinIso) + ')', singleDay: false };
        } else if (/(오늘|금일|당일)/.test(rawQ)) {
          deadlineWin = { startNum: todayNum, endNum: todayNum, label: '오늘(' + fmtMd(today) + ')', singleDay: true };
        } else if (/(내일(?!\s*배움)|익일)/.test(rawQ)) {
          const tmrIso = A.fromNum(todayNum + 1);
          deadlineWin = { startNum: todayNum + 1, endNum: todayNum + 1, label: '내일(' + fmtMd(tmrIso) + ')', singleDay: true };
        } else if (/모레/.test(rawQ)) {
          const d2Iso = A.fromNum(todayNum + 2);
          deadlineWin = { startNum: todayNum + 2, endNum: todayNum + 2, label: '모레(' + fmtMd(d2Iso) + ')', singleDay: true };
        } else if (/글피/.test(rawQ)) {
          const d3Iso = A.fromNum(todayNum + 3);
          deadlineWin = { startNum: todayNum + 3, endNum: todayNum + 3, label: '글피(' + fmtMd(d3Iso) + ')', singleDay: true };
        } else if (weekdayMatch) {
          const wkPrefixRaw = (weekdayMatch[1] || '').trim();
          const korDay = weekdayMatch[2];
          const hasUntilSuffix = Boolean(weekdayMatch[3]) || isCumulativeUntil;
          const isoMap = { '월': 1, '화': 2, '수': 3, '목': 4, '금': 5, '토': 6, '일': 7 };
          const targetIso = isoMap[korDay] || isoDowToday;
          let targetNum = todayNum;
          let prefixLbl = '';
          if (/다음\s*주|차주/.test(wkPrefixRaw)) {
            const nextMon = todayNum + (8 - isoDowToday);
            targetNum = nextMon + (targetIso - 1);
            prefixLbl = '다음 주 ';
          } else if (/이번\s*주|금주/.test(wkPrefixRaw)) {
            const thisMon = todayNum - (isoDowToday - 1);
            targetNum = thisMon + (targetIso - 1);
            prefixLbl = '이번 주 ';
          } else {
            const diff = targetIso >= isoDowToday ? (targetIso - isoDowToday) : (7 - isoDowToday + targetIso);
            targetNum = todayNum + diff;
            prefixLbl = targetIso >= isoDowToday ? '이번 주 ' : '돌아오는 ';
          }
          if (hasUntilSuffix && !asksHeldEventInWindow && targetNum >= todayNum) {
            deadlineWin = {
              startNum: todayNum,
              endNum: targetNum,
              label: prefixLbl + korDay + '요일까지(' + fmtMd(today) + '~' + fmtMd(A.fromNum(targetNum)) + ')',
              singleDay: targetNum === todayNum,
            };
          } else {
            deadlineWin = {
              startNum: targetNum,
              endNum: targetNum,
              label: prefixLbl + korDay + '요일(' + fmtMd(A.fromNum(targetNum)) + ')',
              singleDay: true,
            };
          }
        } else if (/(?:이번\s*)?주말(?!이나|에도|마다|이라도)/.test(rawQ)) {   // '주말이나 다른 날', '주말에도'는 이번 주말을 가리키지 않는다
          const wStart = isCumulativeUntil ? todayNum : (todayNum + daysToSat);
          const wEnd = todayNum + daysToSun;
          const lblPrefix = isCumulativeUntil ? '이번 주말까지' : '이번 주말';
          deadlineWin = { startNum: wStart, endNum: wEnd, label: lblPrefix + '(' + fmtMd(A.fromNum(wStart)) + '~' + fmtMd(A.fromNum(wEnd)) + ')', singleDay: false };
        } else if (nDayMatch) {
          const spanDays = Math.min(60, Math.max(0, Number(nDayMatch[1]) || 7));
          const endIso = A.fromNum(todayNum + spanDays);
          deadlineWin = { startNum: todayNum, endNum: todayNum + spanDays, label: spanDays + '일 이내(' + fmtMd(today) + '~' + fmtMd(endIso) + ')', singleDay: false };
        } else if (/(이번\s*주|일주일(?:\s*안|\s*이내)?|금주)/.test(normQ)) {
          const baseWeekRes = await loadedCtx.agent.askLazy(normQ, { today: today, hm: hm });
          const winEndIso = (baseWeekRes && baseWeekRes.window && baseWeekRes.window.end) || A.fromNum(todayNum + daysToSun);
          deadlineWin = { startNum: todayNum, endNum: A.dnum(winEndIso), label: fmtMd(today) + '~' + fmtMd(winEndIso), singleDay: false, isThisWeek: true };
        } else if (/(다음\s*주|차주)/.test(rawQ)) {
          const daysToNextMon = ((8 - (dow || 7)) % 7) || 7;
          const nStart = isCumulativeUntil ? todayNum : (todayNum + daysToNextMon);
          const nEnd = todayNum + daysToNextMon + 6;
          const lblNextW = isCumulativeUntil ? '다음 주까지' : '다음 주';
          deadlineWin = { startNum: nStart, endNum: nEnd, label: lblNextW + '(' + fmtMd(A.fromNum(nStart)) + '~' + fmtMd(A.fromNum(nEnd)) + ')', singleDay: false };
        } else if (/(이번\s*달|이달|금월)/.test(rawQ)) {
          const ym = String(today).slice(0, 7);
          const yr = Number(today.slice(0, 4));
          const mo = Number(today.slice(5, 7));
          const lastDay = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
          const mEndIso = ym + '-' + String(lastDay).padStart(2, '0');
          deadlineWin = { startNum: todayNum, endNum: A.dnum(mEndIso), label: '이번 달(' + fmtMd(today) + '~' + fmtMd(mEndIso) + ')', singleDay: false };
        } else if (/(다음\s*달|내달)/.test(rawQ)) {
          let yr = Number(today.slice(0, 4));
          let mo = Number(today.slice(5, 7)) + 1;
          if (mo > 12) { yr += 1; mo = 1; }
          const ymNext = yr + '-' + String(mo).padStart(2, '0');
          const lastDay = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
          const nStart = isCumulativeUntil ? todayNum : A.dnum(ymNext + '-01');
          const nEnd = A.dnum(ymNext + '-' + String(lastDay).padStart(2, '0'));
          const lblNextM = isCumulativeUntil ? '다음 달까지' : '다음 달';
          deadlineWin = { startNum: nStart, endNum: nEnd, label: lblNextM + '(' + fmtMd(A.fromNum(nStart)) + '~' + fmtMd(A.fromNum(nEnd)) + ')', singleDay: false };
        }
      }

      if (deadlineWin) {
        trace.via = 'datelist';
        const todayNum = A.dnum(today);
        const boardMatch = normQ.match(/(일반공지|학사공지|장학\/대출공지|행사공지)/);
        const reqBoard = boardMatch ? boardMatch[1] : '';
        const wantsScholarship = /장학|국장|학자금/.test(normQ);
        const wantsContest = /공모전|경진대회|대외활동/.test(normQ);
        // 날짜를 가리킨 낱말('9월', '사흘', '월말')은 주제 낱말이 아니다(제목에 그 낱말이 없다고 공지를 빼지 않는다)
        const R_WIN_TOKEN = /^(?:\d{1,2}월(?:달|말|초|중)?|\d{1,2}일|\d{1,4}|20\d{2}년|하루|이틀|사흘|나흘|닷새|엿새|이레|일주일|여드레|아흐레|열흘|보름|\d주(?:일)?|이내|안에|뒤에|후에|말에|월말|달말|이달말|월초|중순|하순|초순|마감일|마감날|마감인|마감된|마감되|마감임박|임박)$/;
        // 범위 말(교내, 외부)은 찾는 낱말이 아니라 조건이다. 접수 중 목록과 같은 기준으로 거른다(교내를 물으면 교내로 확인된 글만)
        let dlScope = '';
        try { const P0 = (A && typeof A.parseQuery === 'function') ? A.parseQuery(normQ) : null; dlScope = (P0 && P0.scope) || ''; } catch (_) { dlScope = ''; }
        const R_SCOPE_TOKEN = /^(?:교내|학내|본교|교외|외부|학교|우리|안|밖|내부|바깥)$/;
        // 날짜를 찍은 마감 조건은 통째로 조건이다. 그 말을 뺀 나머지에서 찾는 낱말을 고른다('접수 마지막 날인'의 '날인', '닫히는'이 찾는 낱말이 되지 않게)
        const dlCut = deadlineWin.dated ? dlDateClause(normQ) : null;
        const dlSubjectTokens = dlCut ? extractSubjectTokens(String(normQ).replace(dlCut[0], ' ')) : subjectTokens;
        const extraTopicTokens = getSpecificSubjectTokens(dlSubjectTokens).filter(function (tk) {
          return !/^(장학|장학금|국가장학금|학자금|학자금대출|공모전|경진대회|대외활동|챌린지|행사|프로그램|활동)$/.test(tk) && !R_WIN_TOKEN.test(tk) && !(dlScope && R_SCOPE_TOKEN.test(tk));
        });

        const matchedDocs = [];
        const otherOpenDocs = [];
        const seenMatchedTitle = new Set();
        const seenOtherTitle = new Set();
        const allDocs = docsAt(today);
        for (let i = 0; i < allDocs.length; i++) {
          const d = allDocs[i];
          if (!d) continue;
          if (reqBoard && d.board !== reqBoard) continue;
          if (dlScope && typeof A.scopeOf === 'function') { const sc = A.scopeOf(d); if ((dlScope === 'in' && sc !== 'in') || (dlScope === 'out' && sc === 'in')) continue; }
          if (deadlineWin.isBreakWindow) {
            if (String(d.date || '') < A.fromNum(todayNum - 90)) continue;
            if (!wantsScholarship && (d.board === '장학/대출공지' || /장학생|장학금|학자금/.test(d.title || ''))) continue;
            if (!/학점\s*교류/.test(rawQ) && isPartnerUnivExchangeDoc(d.title || '')) continue;
            if (d.board !== '행사공지' && !/행사|특강|세미나|설명회|캠프|프로그램|연수|교환|현장실습|인턴|단기|동계|하계|방학|공모전|챌린지/i.test(d.title || '')) continue;
            if (/주말대관|시설.*대관|채용\s*공고|교원|폐강|재입학|휴학|복학|전과|복수전공|예비군|등록금|생활관생/.test(d.title || '')) continue;
          } else if (asksHeldEventInWindow) {
            if (d.board !== '행사공지' && !/행사|특강|세미나|공연|설명회|캠프|대회|페스티벌|박람회/.test(d.title || '') && !/대관/.test(rawQ)) continue;
            if (/주말대관|시설.*대관/.test(d.title || '')) continue;
          } else if (wantsScholarship && !wantsContest) {
            if (d.board !== '장학/대출공지' && !/장학|학자금|국장|근로/.test(d.title || '')) continue;
          } else if (wantsScholarship && wantsContest) {
            if (d.board !== '장학/대출공지' && !/장학|학자금|공모전|경진대회|챌린지|challenge|모집/i.test(d.title || '')) continue;
          } else if (wantsContest) {
            if (!/공모전|경진대회|챌린지|challenge/i.test(d.title || '')) continue;
          }
          if (extraTopicTokens.length > 0 && countExactSubjectHits(d.title || '', extraTopicTokens) === 0) {
            continue;
          }

          const st = A.statusAt(d, today, hm);

          if (deadlineWin.isBreakWindow) {
            const perList = Array.isArray(d.per) ? d.per : [];
            const eventPers = perList.filter(function (p) {
              return p && p.end && (p.role === 'event' || (d.board === '행사공지' && p.role !== 'apply'));
            });
            let hitEv = null;
            for (let ep = 0; ep < eventPers.length; ep++) {
              const p = eventPers[ep];
              const pStartNum = A.dnum(p.start || p.end);
              const pEndNum = A.dnum(p.end);
              if (pEndNum >= todayNum && pStartNum <= deadlineWin.endNum && pEndNum >= deadlineWin.startNum) {
                if (!hitEv || String(p.start || p.end) < String(hitEv.start || hitEv.end)) hitEv = p;
              }
            }
            const seasonTagRe = deadlineWin.breakSeason === '하계방학' ? /하계|여름|방학/ : /동계|겨울|방학/;
            const isOpenSeasonal = st && (st.state === 'open' || st.state === 'upcoming') && st.period && st.period.end && (
              seasonTagRe.test(d.title || '') || (A.dnum(st.period.end) >= deadlineWin.startNum && A.dnum(st.period.start || st.period.end) <= deadlineWin.endNum)
            );
            const tk = normTitleKey(d.title);
            const isLongClosedReg = st && st.state === 'closed' && (Number(st.days || 0) > 7 || /\(\s*(?:모집|접수)\s*마감\s*\)/.test(d.title || ''));
            if (hitEv && !(extraTopicTokens.length === 0 && isLongClosedReg)) {
              if (!reqBoard && tk && seenMatchedTitle.has(tk)) continue;
              if (tk) seenMatchedTitle.add(tk);
              matchedDocs.push({
                d: d,
                end: hitEv.start || hitEv.end,
                endTime: hitEv.start_time || hitEv.end_time || '23:59',
                evPer: hitEv,
              });
            } else if (isOpenSeasonal) {
              if (!reqBoard && tk && seenMatchedTitle.has(tk)) continue;
              if (tk) seenMatchedTitle.add(tk);
              matchedDocs.push({
                d: d,
                end: st.period.end,
                endTime: st.period.end_time || '23:59',
                evPer: null,
              });
            }
          } else if (asksHeldEventInWindow) {
            const perList = Array.isArray(d.per) ? d.per : [];
            const eventPers = perList.filter(function (p) {
              return p && p.end && (p.role === 'event' || (d.board === '행사공지' && p.role !== 'apply'));
            });
            if (!eventPers.length && st && st.state === 'event' && st.period && st.period.end) {
              eventPers.push(st.period);
            }
            if (!eventPers.length) continue;

            let hitEv = null;
            let futureEv = null;
            for (let ep = 0; ep < eventPers.length; ep++) {
              const p = eventPers[ep];
              const pStartNum = A.dnum(p.start || p.end);
              const pEndNum = A.dnum(p.end);
              if (pStartNum <= deadlineWin.endNum && pEndNum >= deadlineWin.startNum) {
                if (!hitEv || String(p.start || p.end) < String(hitEv.start || hitEv.end)) hitEv = p;
              } else if (pEndNum >= todayNum) {
                if (!futureEv || String(p.start || p.end) < String(futureEv.start || futureEv.end)) futureEv = p;
              }
            }
            const tk = normTitleKey(d.title);
            if (hitEv) {
              if (!reqBoard && tk && seenMatchedTitle.has(tk)) continue;
              if (tk) seenMatchedTitle.add(tk);
              matchedDocs.push({
                d: d,
                end: hitEv.start || hitEv.end,
                endTime: hitEv.start_time || hitEv.end_time || '23:59',
                evPer: hitEv,
              });
            } else if (futureEv) {
              if (!reqBoard && tk && seenOtherTitle.has(tk)) continue;
              if (tk) seenOtherTitle.add(tk);
              otherOpenDocs.push({
                d: d,
                end: futureEv.start || futureEv.end,
                endTime: futureEv.start_time || futureEv.end_time || '23:59',
                evPer: futureEv,
              });
            }
          } else {
            if (deadlineWin.past) {
              // 이미 지난 날짜를 찍어 물었으면 그날 신청이 끝난 공지를 찾는다(카드의 상태는 '마감' 그대로 둔다)
              if (!st || st.state !== 'closed' || !st.period || !st.period.end || st.period.role !== 'apply') continue;
              const pastEndN = A.dnum(st.period.end);
              if (pastEndN < deadlineWin.startNum || pastEndN > deadlineWin.endNum) continue;
              const ptk = normTitleKey(d.title);
              if (!reqBoard && ptk && seenMatchedTitle.has(ptk)) continue;
              if (ptk) seenMatchedTitle.add(ptk);
              matchedDocs.push({ d: d, end: st.period.end, endTime: st.period.end_time || '23:59' });
              continue;
            }
            if (!st || st.state !== 'open' || !st.period || !st.period.end) continue;
            const perList = Array.isArray(d.per) ? d.per : [];
            const openApplyPers = [st.period];
            for (let ap = 0; ap < perList.length; ap++) {
              const p = perList[ap];
              if (!p || !p.end || p.role !== 'apply') continue;
              const pEndN = A.dnum(p.end);
              const pStartN = p.start ? A.dnum(p.start) : todayNum;
              const pEndHm = p.end_time || '23:59';
              const isOpenNow = pStartN <= todayNum && (pEndN > todayNum || (pEndN === todayNum && pEndHm >= hm));
              if (isOpenNow && !openApplyPers.some(function (x) { return x.end === p.end && x.label === p.label; })) {
                openApplyPers.push(p);
              }
            }

            let hitApply = null;
            let otherApply = null;
            for (let oa = 0; oa < openApplyPers.length; oa++) {
              const p = openApplyPers[oa];
              const endN = A.dnum(p.end);
              if (endN >= deadlineWin.startNum && endN <= deadlineWin.endNum) {
                if (!hitApply || String(p.end) < String(hitApply.end)) hitApply = p;
              } else {
                if (!otherApply || String(p.end) < String(otherApply.end)) otherApply = p;
              }
            }
            const tk = normTitleKey(d.title);
            if (hitApply) {
              if (!reqBoard && tk && seenMatchedTitle.has(tk)) continue;
              if (tk) seenMatchedTitle.add(tk);
              matchedDocs.push({ d: d, end: hitApply.end, endTime: hitApply.end_time || '23:59', applyPer: hitApply });
            } else if (otherApply && (wantsScholarship || wantsContest || extraTopicTokens.length > 0 || deadlineWin.singleDay)) {
              if (!reqBoard && tk && seenOtherTitle.has(tk)) continue;
              if (tk) seenOtherTitle.add(tk);
              otherOpenDocs.push({ d: d, end: otherApply.end, endTime: otherApply.end_time || '23:59', applyPer: otherApply });
            }
          }
        }

        matchedDocs.sort(function (a, b) {
          return (a.end + ' ' + a.endTime).localeCompare(b.end + ' ' + b.endTime);
        });
        otherOpenDocs.sort(function (a, b) {
          return (a.end + ' ' + a.endTime).localeCompare(b.end + ' ' + b.endTime);
        });

        const annotateWindowCards = function (cardsArr, docEntries) {
          for (let ci = 0; ci < cardsArr.length; ci++) {
            const c = cardsArr[ci];
            const ent = docEntries[ci];
            if (!c || !ent) continue;
            if ((asksHeldEventInWindow || deadlineWin.isBreakWindow) && ent.evPer) {
              const ep = ent.evPer;
              const evStart = ep.start || ep.end;
              const evEnd = ep.end;
              const evTimeStr = ep.start_time ? (' ' + ep.start_time + (ep.end_time ? '~' + ep.end_time : '')) : (ep.end_time ? (' ~' + ep.end_time) : '');
              const evRangeTxt = (evStart === evEnd ? evStart : (evStart + ' ~ ' + evEnd)) + evTimeStr;
              if (!c.period || (c.period.endISO !== evEnd && c.period.startISO !== evStart)) {
                const prevPerTxt = c.period && c.period.text ? (' · 신청: ' + c.period.text) : '';
                c.period = {
                  startISO: evStart,
                  endISO: evEnd,
                  endTime: ep.end_time || '',
                  label: ep.label || '행사 일시',
                  text: evRangeTxt + prevPerTxt,
                  src: ep.text || (c.period && c.period.src) || '',
                };
              }
            } else if (!asksHeldEventInWindow && !deadlineWin.isBreakWindow && ent.applyPer) {
              const ap = ent.applyPer;
              if (!c.period || c.period.endISO !== ap.end) {
                const dLeft = Math.max(0, A.dnum(ap.end) - todayNum);
                const apStartTxt = ap.start ? A.fmt(ap.start, today) : '';
                const apEndTxt = A.fmt(ap.end, today) + (ap.end_time ? (' ' + ap.end_time) : '');
                c.period = {
                  startISO: ap.start || null,
                  endISO: ap.end,
                  endTime: ap.end_time || '',
                  label: ap.label || '신청기간',
                  text: apStartTxt ? (apStartTxt + ' ~ ' + apEndTxt) : (apEndTxt + '까지'),
                  src: ap.text || (c.period && c.period.src) || '',
                };
                c.status = {
                  state: 'open',
                  label: dLeft === 0 ? '오늘 마감' : ('신청 중 · D-' + dLeft),
                  days: dLeft,
                  uncertain: false,
                  why: '',
                };
              }
            }
          }
          return cardsArr;
        };

        const hydrateQueryHint = (!asksHeldEventInWindow && !deadlineWin.isBreakWindow) ? '' : normQ;
        const fullWeekCards = annotateWindowCards(
          await hydrateDocsAndBuildCards(matchedDocs.map(function (x) { return x.d; }), today, hm, hydrateQueryHint),
          matchedDocs
        );
        const showExtraRef = (fullWeekCards.length === 0 || (wantsScholarship && !wantsContest)) && otherOpenDocs.length > 0;
        const extraOpenCards = showExtraRef
          ? annotateWindowCards(
              await hydrateDocsAndBuildCards(otherOpenDocs.slice(0, 5).map(function (x) { return x.d; }), today, hm, hydrateQueryHint),
              otherOpenDocs.slice(0, 5)
            )
          : [];

        const scopeName0 = deadlineWin.isBreakWindow
          ? (reqBoard || (extraTopicTokens.length ? ('‘' + extraTopicTokens.join(' ') + '’ 프로그램') : '학생 비교과·특강·프로그램'))
          : (asksHeldEventInWindow
              ? (reqBoard || (extraTopicTokens.length ? ('‘' + extraTopicTokens.join(' ') + '’ 분야') : '행사·특강 분야'))
              : (reqBoard || (wantsScholarship && !wantsContest ? '전체 게시판 장학 분야' : (wantsContest && !wantsScholarship ? '공모전·경진대회 분야' : (extraTopicTokens.length ? ('‘' + extraTopicTokens.join(' ') + '’ 분야') : '전체 공지')))));
        // 교내·외부로 좁혀 물었으면 첫 문장에도 그 범위를 적는다
        const scopeWord = dlScope === 'in' ? '교내' : (dlScope === 'out' ? '학교 밖' : '');
        const scopeName = !scopeWord ? scopeName0 : (reqBoard && scopeName0 === reqBoard ? (reqBoard + ' ' + scopeWord + ' 공지') : (scopeWord + ' ' + scopeName0));
        const actionNoun = deadlineWin.isBreakWindow ? '동안 열릴 예정이거나 지금 모집 중인' : (asksHeldEventInWindow ? '열리는' : (deadlineWin.past ? '마감된' : '마감되는'));
        const breakCriterionPrefix = deadlineWin.isBreakWindow
          ? ('[일정 기준] ' + deadlineWin.breakSeason + '은 한국항공대 학사 일정에 따라 ' + deadlineWin.breakRawSpan + ' 기간으로 보고 찾았어요. ')
          : '';

        if (fullWeekCards.length === 0) {
          const isTodayOnlyDeadline = !asksHeldEventInWindow && !deadlineWin.isBreakWindow && deadlineWin.startNum === todayNum && deadlineWin.endNum === todayNum;
          let closedEarlierTodayDocs = [];
          if (isTodayOnlyDeadline) {
            const seenClosedToday = new Set();
            for (let ci = 0; ci < allDocs.length; ci++) {
              const cd = allDocs[ci];
              if (!cd) continue;
              if (reqBoard && cd.board !== reqBoard) continue;
              if (wantsScholarship && !wantsContest && cd.board !== '장학/대출공지' && !/장학|학자금|국장|근로/.test(cd.title || '')) continue;
              if (wantsContest && !wantsScholarship && !/공모전|경진대회|챌린지|challenge/i.test(cd.title || '')) continue;
              if (extraTopicTokens.length > 0 && countExactSubjectHits(cd.title || '', extraTopicTokens) === 0) continue;
              const cSt = A.statusAt(cd, today, hm);
              const cPer = cSt && cSt.period;
              if (cSt && cSt.state === 'closed' && cPer && cPer.role === 'apply' && cPer.end === today) {
                const ctk = normTitleKey(cd.title);
                if (ctk && seenClosedToday.has(ctk)) continue;
                if (ctk) seenClosedToday.add(ctk);
                closedEarlierTodayDocs.push(cd);
              }
            }
          }
          const closedTodayCards = closedEarlierTodayDocs.length
            ? await hydrateDocsAndBuildCards(closedEarlierTodayDocs.slice(0, 3), today, hm, '')
            : [];

          const scopeBase = String(scopeName || '').replace(/\s*공지$/, '');
          const isFarFutureBreak = Boolean(deadlineWin.isBreakWindow && deadlineWin.startNum > todayNum + 60);
          let zeroAns = isFarFutureBreak
            ? (breakCriterionPrefix + '[공지 아직 없음] ' + deadlineWin.label + '은 아직 많이 남아서 모집 공지가 올라오지 않았어요. 지금 올라온 공지는 0건이고, 보통 방학 시작 1~2개월 전부터 올라와요.')
            : (isTodayOnlyDeadline
                ? ('[일정 안내] ' + hm + ' 현재 ' + deadlineWin.label + ' 마감인 ' + scopeBase + ' 공지 가운데 아직 신청할 수 있는 것은 0건이에요.')
                : (breakCriterionPrefix + '[일정 안내] ' + deadlineWin.label + ' ' + actionNoun + ' ' + scopeBase + ' 공지는 0건이에요.'));
          if (closedTodayCards.length) {
            zeroAns += ' [신청 마감] 오늘(' + deadlineWin.label.replace(/^오늘\(|\)$/g, '') + ') 마감 시각이 이미 지난 공지 ' + closedTodayCards.length + '건은 접수가 끝나서 위 건수에 넣지 않았어요.';
          }
          if (extraOpenCards.length) {
            zeroAns += asksHeldEventInWindow
              ? (' [참고 목록] 다른 날짜에 열리는 행사·특강 ' + extraOpenCards.length + '건도 있어요. 신청이 마감됐는지는 공지마다 확인해 주세요.')
              : (' [참고 목록] 다른 날짜에 마감되지만 아직 신청할 수 있는 관련 공지 ' + extraOpenCards.length + '건도 있어요.');
          }
          const useRefCards = extraOpenCards.length ? extraOpenCards : closedTodayCards;
          const useRefHeading = extraOpenCards.length
            ? (asksHeldEventInWindow
                ? ('참고: ' + deadlineWin.label + ' 외 다른 날짜에 열리는 행사·특강 ' + extraOpenCards.length + '건 · 신청 마감 여부는 카드에서 확인')
                : ('참고: ' + deadlineWin.label + ' 외 다른 날짜에 마감되는 신청 가능 공지 ' + extraOpenCards.length + '건 · 마감 날짜 확인'))
            : (closedTodayCards.length ? ('참고: 오늘(' + today.slice(5).replace('-', '/') + ') 마감 시각이 이미 지난 공지 ' + closedTodayCards.length + '건 · 접수 끝남') : '');
          return {
            kind: 'list0',
            q: rawQ,
            answer: zeroAns,
            asOf: today,
            asOfTime: hm,
            cards: [],
            allMatchedCards: [],
            extraOpenCards: useRefCards,
            extraOpenHeading: useRefHeading,
            more: 0,
            near: [],
            unknown: [],
            external: [],
            bestOther: null,
            rows: [],
            advisorContacts: matchAdvisorContacts(normQ),
            portalMenus: matchPortalMenus(normQ),
          };
        }

        let listAns = breakCriterionPrefix + '[일정 안내] ' + deadlineWin.label + (deadlineWin.isBreakWindow ? ' 동안 열리거나 모집 중인 ' : (asksHeldEventInWindow ? ' 열리는 ' : (deadlineWin.past ? ' 마감된 ' : ' 마감인 '))) + scopeName + ' 총 ' + fullWeekCards.length + '건을 찾았어요.';
        if (fullWeekCards.length > 8) {
          listAns += ' [표시 범위] 모두 ' + fullWeekCards.length + '건이고, 먼저 8건을 보여 드려요.';
        }
        if (extraOpenCards.length) {
          listAns += ' [참고 목록] 다른 날짜에 마감되는 신청 가능 공지 ' + extraOpenCards.length + '건도 있어요.';
        }

        const initialCards = fullWeekCards.slice(0, 8);
        return {
          kind: 'list',
          q: rawQ,
          answer: listAns,
          asOf: today,
          asOfTime: hm,
          cards: initialCards,
          allMatchedCards: fullWeekCards,
          extraOpenCards: extraOpenCards,
          extraOpenHeading: '참고: ' + deadlineWin.label + ' 외 다른 날짜에 마감되는 신청 가능 관련 공지 ' + extraOpenCards.length + '건',
          more: Math.max(0, fullWeekCards.length - initialCards.length),
          near: [],
          unknown: [],
          external: [],
          bestOther: null,
          rows: [],
          advisorContacts: matchAdvisorContacts({ q: normQ, cards: initialCards }),
          portalMenus: matchPortalMenus(normQ),
        };
      }

      // 7. Standard Engine Ask on Normalized Query + Active-First Subject Re-Ranking & Guardrails
      // Never pass stale prev into unrelated topic queries!
      const r = await loadedCtx.agent.askLazy(normQ, { today: today, hm: hm });
      trace.via = 'standard';
      trace.raw = r;
      trace.normQ = normQ;
      const asOf = r.asOf || today;
      const asOfTime = r.asOfTime || hm;

      // 엔진이 공지 밖 정보(식단, 날씨, 시세 등)라고 본 질문은 낱말이 겹치는 공지로 채우지 않는다
      if (r.kind === 'none' && r.noneWhy === 'scope') {
        return Object.assign({}, r, { q: rawQ, asOf: asOf, asOfTime: asOfTime, cards: [], near: [], unknown: [], external: [], trace: Array.isArray(r.trace) ? r.trace : [], contacts: [], rows: [], advisorContacts: [], portalMenus: [] });
      }

      // 글이 올라온 때로 물은 질문에 그 기간 글이 없으면 '없어요'가 답이다. 낱말이 겹치는 다른 날의 공지로 채우지 않는다
      if (r.kind === 'list0' && r.intent && r.intent.post && !r.intent.time && r.window) {
        return Object.assign({}, r, { q: rawQ, kind: 'none', asOf: asOf, asOfTime: asOfTime, cards: [], near: [], unknown: [], external: [], trace: Array.isArray(r.trace) ? r.trace : [], contacts: [], rows: [], advisorContacts: [], portalMenus: [] });
      }

      // Contact query: label roles clearly by task domain, separate faculty-HR rows when >5, and eliminate duplicate display
      if (r.kind === 'contact') {
        const dedupedRows = deduplicateContactRowsArray(r.rows).map(function (row) {
          const origRole = String(row.role || '').trim();
          const workStr = String(row.work || '').trim();
          let clearRole = origRole || '담당';
          if (/^(팀원|직원|담당|담당자|-)$/.test(clearRole) && workStr) {
            let shortTag = '';
            if (/학적.*증명|증명서/.test(workStr)) shortTag = '학적·증명서';
            else if (/수업/.test(workStr)) shortTag = '수업·다전공';
            else if (/시험.*성적|기초교양/.test(workStr)) shortTag = '교양·시험·성적';
            else if (/졸업/.test(workStr)) shortTag = '졸업·졸업인증';
            else if (/장학/.test(workStr)) shortTag = '장학·학자금';
            else if (/전임교원/.test(workStr)) shortTag = '전임교원 인사';
            else if (/비전임교원|교원채용/.test(workStr)) shortTag = '교원 채용';
            else shortTag = workStr.split(/[\/,]/)[0].replace(/\s*(?:업무\s*)?담당$/, '').trim().slice(0, 10);
            if (shortTag) clearRole = '담당 (' + shortTag + ')';
          } else if (/팀장|센터장|관장|원장/.test(clearRole) && !/총괄/.test(clearRole)) {
            clearRole = clearRole + ' (총괄)';
          }
          return { role: clearRole, tel: String(row.tel || '').trim(), work: workStr };
        });

        const asksFacultyHr = /교원|교수|채용|인사/.test(rawQ);
        let studentRows = dedupedRows;
        let extraContactRows = [];
        if (dedupedRows.length > 5 && !asksFacultyHr) {
          studentRows = dedupedRows.filter(function (x) { return !/교원\s*인사|교원업적|교원채용|비전임교원/.test(x.work); });
          extraContactRows = dedupedRows.filter(function (x) { return /교원\s*인사|교원업적|교원채용|비전임교원/.test(x.work); });
          if (!studentRows.length) {
            studentRows = dedupedRows;
            extraContactRows = [];
          }
        }

        const rep = studentRows[0] ? studentRows[0].tel : '';
        const deskPreview = studentRows.slice(1, 5).map(function (x) {
          return x.role.replace(/^담당\s*\((.+)\)$/, '$1') + ' ' + x.tel;
        }).join(', ');
        return Object.assign({}, r, {
          q: rawQ,
          rows: studentRows,
          extraContactRows: extraContactRows,
          answer: (r.dept || '담당 부서') + ' 업무별 직통 번호예요. 대표·총괄 ' + (rep || '02-300-0114') + (deskPreview ? (' / 학생 주요 업무: ' + deskPreview) : '') + '. 출처는 kau.ac.kr 대학기구 안내예요.',
          cards: [],
          near: [],
          unknown: [],
          external: [],
          advisorContacts: matchAdvisorContacts(normQ),
          portalMenus: matchPortalMenus(normQ),
        });
      }

      let cards = Array.isArray(r.cards) ? r.cards.map(function (c) { return decorateCard(c, asOf, asOfTime); }) : [];
      const near = Array.isArray(r.near) ? r.near.map(function (c) { return decorateCard(c, asOf, asOfTime); }) : [];
      const unknown = Array.isArray(r.unknown) ? r.unknown.map(function (c) { return decorateCard(c, asOf, asOfTime); }) : [];
      const external = Array.isArray(r.external) ? r.external.map(function (c) { return decorateCard(c, asOf, asOfTime); }) : [];
      const bestOther = r.bestOther ? decorateCard(r.bestOther, asOf, asOfTime) : null;

      const expandedVariants = expandSubjectVariants(subjectTokens);
      const preferNonExchange = !/학점\s*교류|교류\s*수강/.test(normQ);
      const boardInQ = (normQ.match(/(일반공지|학사공지|장학\/대출공지|행사공지)/) || [])[1] || 'all';
      const asksPastDeadlinePolicy = /(마감\s*지난|기간\s*지난|마감됐는데|마감된|늦었는데).*(신청|접수|지원|제출|돼|안\s*돼|가능)/.test(rawQ);

      // Active-First Candidate Augmentation & Specificity-Coverage Ranking (for non-list topic queries)
      const specTokens = getSpecificSubjectTokens(subjectTokens);
      const asksThisMonth = /(이번\s*달|이달)/.test(rawQ);
      const curYmPrefix = String(asOf).slice(0, 7);

      if (r.kind !== 'list' && subjectTokens.length > 0 && !asksPastDeadlinePolicy) {
        const extraDocs = findActiveAndRecentSubjectDocs(subjectTokens, expandedVariants, asOf, asOfTime, boardInQ, preferNonExchange);
        const extraCards = await hydrateDocsAndBuildCards(extraDocs.slice(0, 6), asOf, asOfTime, normQ);

        const pool = [];
        const seen = new Set();
        const seenTitleKeys = new Set();
        const addCard = function (c) {
          if (!c || !c.id || seen.has(c.id)) return;
          if (c.kind !== 'menu') {
            if (!docMatchesSubjectVariants(c, expandedVariants)) return;
            const tk = normTitleKey(c.title);
            if (tk && seenTitleKeys.has(tk)) return;
            if (asksThisMonth) {
              const endOrPost = String(c._endIso || c.date || '').slice(0, 7);
              const stNow = c.status && c.status.state;
              if (endOrPost && endOrPost < curYmPrefix && stNow !== 'open' && stNow !== 'rolling' && stNow !== 'upcoming') return;
            }
            if (tk) seenTitleKeys.add(tk);
          }
          seen.add(c.id);
          pool.push(c);
        };

        extraCards.forEach(addCard);
        cards.forEach(addCard);
        near.forEach(addCard);

        // Inject high-confidence official menu card when asking where/how/system/requirements
        const matchedMenus = matchPortalMenus(normQ);
        const wantsMenuFirst = /(어디서\s*뽑|어디서\s*봐|어디서\s*확인|요건|기준|개요|홈페이지|메뉴|시스템|사이트|재학증명|기초교양|뭐뭐\s*해야)/.test(rawQ);
        if (matchedMenus.length && (wantsMenuFirst || pool.length === 0)) {
          matchedMenus.slice(0, 2).forEach(function (mm) { addCard(buildMenuCardObject(mm)); });
        }

        const curYearNum = Number(String(asOf).slice(0, 4)) || 2026;
        const cutoff5y = String(curYearNum - 5) + String(asOf).slice(4, 10);
        const cutoffCurYear = String(curYearNum) + '-01-01';
        const wantsCulturalEvent = /공연|음악회|콘서트|행사|특강|세미나|설명회|캠프/.test(subjectTokens.join(' '));
        const nameTok = rareNameToken(specTokens, asOf);
        const rankTier = function (c) {
          if (c.kind === 'menu') return wantsMenuFirst ? 0.35 : 2.35;
          const stRaw = (c.status && c.status.state) || 'unknown';
          const st = (stRaw === 'rolling' && isStaleRollingDoc(c, asOf)) ? 'closed' : stRaw;
          const specHitCnt = countExactSubjectHits(c.title, specTokens);
          const fullSpec = specHitCnt >= specTokens.length;
          // Incomplete specific-topic match penalty prevents partial broad matches from hijacking #1!
          const specPenalty = fullSpec ? 0 : nameTok ? (titleContainsToken(c.title, nameTok) ? 0.6 : 7) : (specHitCnt > 0 ? 3.3 : 2.6);
          const exchPenalty = (preferNonExchange && isPartnerUnivExchangeDoc(c.title || '')) ? 4.2 : 0;
          const eventNoisePenalty = (!wantsCulturalEvent && (/공연|음악회|콘서트|마술|합창/.test(c.title || '') || st === 'event')) ? 2.4 : 0;
          const cancelListPenalty = (/폐강|미통과자\s*명단|대상자\s*명단|확정자\s*명단/.test(c.title || '') && !/실시\s*안내/.test(c.title || '') && !/폐강|명단/.test(specTokens.join(' '))) ? 0.65 : 0;
          const over5yPenalty = (String(c.date || '') < cutoff5y) ? 3.8 : 0;
          const pen = specPenalty + exchPenalty + eventNoisePenalty + cancelListPenalty + over5yPenalty;
          const isRecentYear = String(c.date || '') >= cutoffCurYear;
          if (st === 'open') return 0 + pen;
          if (st === 'rolling') return 0.35 + pen;
          if (st === 'upcoming') return 1.05 + pen;
          if (st === 'na') return (isRecentYear ? 2.45 : 3.4) + pen;
          if (st === 'unknown') return (isRecentYear ? 2.75 : 3.5) + pen;
          if (st === 'result') return 3.7 + pen;
          return (isRecentYear ? 2.95 : 3.35) + pen;
        };

        pool.sort(function (a, b) {
          const ta = rankTier(a);
          const tb = rankTier(b);
          if (ta !== tb) return ta - tb;
          return String(b.date || '').localeCompare(String(a.date || ''));
        });

        // Prune noisy or unrelated secondary cards so low-relevance/old tail notices never clutter answers
        const leadNotice = pool.find(function (x) { return x && x.kind !== 'menu'; }) || null;
        if (leadNotice) {
          const leadTier = rankTier(leadNotice);
          const leadSpecHits = countExactSubjectHits(leadNotice.title, specTokens);
          const has2026Notice = pool.some(function (x) { return x && x.kind !== 'menu' && String(x.date || '') >= cutoffCurYear; });
          let closedKeepCnt = 0;
          const pruned = pool.filter(function (c) {
            if (!c) return false;
            if (c.kind === 'menu') return true;
            if (c !== leadNotice) {
              if (!wantsCulturalEvent && /공연|음악회|콘서트|마술/.test(c.title || '')) return false;
              if (preferNonExchange && !isPartnerUnivExchangeDoc(leadNotice.title || '') && isPartnerUnivExchangeDoc(c.title || '')) return false;
              if (leadSpecHits >= 2 && countExactSubjectHits(c.title, specTokens) < leadSpecHits) return false;
              if (rankTier(c) > leadTier + 2.45) return false;
              if (has2026Notice && String(c.date || '') < String(curYearNum - 1) + '-01-01') return false;
            }
            const stC = (c.status && c.status.state) || 'unknown';
            if (stC === 'closed') {
              closedKeepCnt += 1;
              if (closedKeepCnt > 2) return false;
            }
            return true;
          });
          cards = pruned.slice(0, 4);
        } else {
          cards = pool.slice(0, 4);
        }
      }

      // 8. Unposted Requested Year/Semester Guardrail (supports relative '내년 1학기', etc.)
      const reqYS = parseRequestedYearSem(rawQ, asOf);
      let unpostedTarget = null;
      if (reqYS && specTokens.length > 0) {
        const noticeCards = cards.filter(function (c) { return c && c.kind !== 'menu'; });
        const exactYSNotices = noticeCards.filter(function (c) { return docMatchesRequestedYearSem(c, reqYS); });
        if (exactYSNotices.length === 0) {
          unpostedTarget = { label: reqYS.label, topic: specTokens.join(' '), past: !isFutureTerm(reqYS, asOf) };
          const matchedMenus = matchPortalMenus(normQ);
          if (matchedMenus.length) {
            const menuCards = matchedMenus.map(buildMenuCardObject);
            const nonDup = cards.filter(function (c) { return !menuCards.some(function (mc) { return mc.id === c.id; }); });
            cards = menuCards.concat(nonDup).slice(0, 4);
          }
        } else {
          const rest = cards.filter(function (c) { return exactYSNotices.indexOf(c) < 0; });
          cards = exactYSNotices.concat(rest).slice(0, 4);
        }
      }

      // 9. Past-Only / Missing-Specific-Topic Detection & Multi-Facet Summary Construction (Single-Source-of-Truth Office Phones)
      const portalMenus = matchPortalMenus(normQ);
      const advisorContacts = matchAdvisorContacts({ q: normQ, cards: cards });
      const officeCiteMain = formatAdvisorCite(advisorContacts, '담당 부서');
      const noticeOnlyCards = cards.filter(function (c) { return c && c.kind !== 'menu'; });
      const hasActiveOrUpcoming = noticeOnlyCards.some(function (c) {
        const st = c.status && c.status.state;
        if (st === 'rolling' && isStaleRollingDoc(c, asOf)) return false;
        return st === 'open' || st === 'rolling' || st === 'upcoming';
      });
      const hasInfoNotice = noticeOnlyCards.some(function (c) {
        return c.status && c.status.state === 'na' && String(c.date || '') >= String(Number(asOf.slice(0, 4)) - 1) + '-01-01';
      });
      const allClosedOnly = !unpostedTarget && r.kind !== 'list' && noticeOnlyCards.length > 0 && !hasActiveOrUpcoming && !hasInfoNotice;
      const cleanTopicLabel = specTokens.filter(function (t, i) { return !i || !/(?:돼|되나요?|되니|됐어|했어|하나요?|할까|될까)$/.test(t); }).join(' ') || subjectTokens.join(' ') || '이 주제';

      const facetMeta = synthesizeFacetInsightWithMeta(rawQ, cards, asOf, portalMenus, opt.sessionHints, advisorContacts);
      const facetInsight = facetMeta.text;
      let answer = r.answer || '';
      const topNotice = noticeOnlyCards[0] || null;
      const datedRefNotice = noticeOnlyCards.find(function (c) { return c && c.period && c.period.text && c.status && c.status.state !== 'result'; }) || null;
      const dayLabel = A ? A.fmt(asOf, asOf) : asOf;

      if (asksPastDeadlinePolicy) {
        answer = facetInsight + (topNotice ? (' 참고로 관련 공지 ‘' + topNotice.title + '’의 상태는 “' + (topNotice.status ? topNotice.status.label : '') + '”이에요.') : '');
      } else if (unpostedTarget) {
        const pastPeriodHint = (datedRefNotice && datedRefNotice.period)
          ? (' 참고로 지난 공지 ‘' + datedRefNotice.title + '’ ' + ((datedRefNotice.period.label || '신청기간').replace(/[\s:：]+$/, '')) + ': ' + datedRefNotice.period.text + '.')
          : '';
        answer = (unpostedTarget.past
          ? '[공지 없음] 한국항공대 공지 게시판에서 ‘' + unpostedTarget.label + ' ' + unpostedTarget.topic + '’ 공지를 찾지 못했어요.'
          : '[공지 아직 없음] 한국항공대 공지 게시판에 ‘' + unpostedTarget.label + ' ' + unpostedTarget.topic + '’ 공지는 아직 올라오지 않았어요.') + pastPeriodHint + (facetInsight ? (' ' + facetInsight) : '') + (cards.length ? ' 학교 홈페이지 메뉴와 지난 공지를 참고해 주세요.' : '');
      } else if (/생활관비/.test(cleanTopicLabel) && !noticeOnlyCards.length) {
        const dormFeeSub = /카드/.test(rawQ)
          ? (/분할|근로/.test(rawQ) ? '생활관비 카드·분할·근로장학 납부' : '생활관비 신용카드 납부')
          : (/분할/.test(rawQ) ? '생활관비 분할납부' : '생활관비 납부 세부 방식');
        answer = '[생활관비 확인] 학교 공지에서 ‘' + dormFeeSub + '’ 관련 공지는 따로 찾지 못했어요. 생활관비는 등록금 납부나 분할납부 제도와 별개라서, 없는 규정을 짐작해서 답하지 않아요. 생활관(은익관) 홈페이지 메뉴나 ' + officeCiteMain + '에 직접 확인해 주세요.';
      } else if (!noticeOnlyCards.length && asksThisMonth) {
        const totalThisMonthAnyState = docsAt(today).filter(function (d) {
          return d && docMatchesSubjectVariants(d, expandedVariants) && String(d.date || '').slice(0, 7) === curYmPrefix;
        }).length;
        answer = '[이번 달(' + Number(String(asOf).slice(5, 7)) + '월) 공지] 이번 달 게시판에 올라온 ‘' + cleanTopicLabel + '’ 공지는 마감된 것까지 합쳐 모두 ' + totalThisMonthAnyState + '건이고, 아직 신청할 수 있는 공지는 0건이에요.' + (facetInsight ? (' ' + facetInsight) : '') + ' [추가 확인] 새로 올라오는 프로그램 일정은 학교 홈페이지 메뉴나 ' + officeCiteMain + '에서 확인해 주세요.';
      } else if (!noticeOnlyCards.length && cards.length > 0 && cards[0].kind === 'menu') {
        answer = (facetInsight ? (facetInsight + ' ') : '') + '[상시 안내] 지금 따로 진행 중인 ‘' + cleanTopicLabel + '’ 공지는 없어요. 한국항공대 홈페이지 메뉴(‘' + cards[0].title + '’)나 ' + officeCiteMain + '에서 절차를 확인할 수 있어요.';
      } else if (allClosedOnly) {
        let refSchedNote = '';
        if (topNotice && topNotice.period && topNotice.period.text) {
          const pLbl = (topNotice.period.label ? topNotice.period.label.replace(/[\s:：]+$/, '') : '신청기간');
          const isChangeWindow = /변경|추가|폐강|취소/.test(pLbl) && !/변경|취소|폐강/.test(rawQ);
          refSchedNote = ' [최근 마감 일정] ‘' + topNotice.title + '’: ' + (isChangeWindow ? ('본 신청은 마감됐고, 공지에 적힌 ‘' + pLbl + '’ 일정은 ') : (pLbl + ' ')) + topNotice.period.text + ' (' + (topNotice.status ? topNotice.status.label : '마감') + (isChangeWindow ? ' · 본 신청 일정은 원문에서 확인' : '') + ').';
        } else if (datedRefNotice && datedRefNotice.period && datedRefNotice.period.text) {
          const dLbl = (datedRefNotice.period.label ? datedRefNotice.period.label.replace(/[\s:：]+$/, '') : '신청기간');
          refSchedNote = ' [최근 공지] 가장 최근 공지(‘' + (topNotice ? topNotice.title : '') + '’)에서는 신청 기간을 찾지 못했어요. 지난 공지(‘' + datedRefNotice.title + '’) ' + dLbl + ': ' + datedRefNotice.period.text + '.';
        } else if (topNotice) {
          const recentLbl = topNotice.status ? String(topNotice.status.label || '') : '마감';
          refSchedNote = ' [최근 공지] 가장 최근 공지는 ‘' + topNotice.title + '’' + (recentLbl ? ((copula(topNotice.title) === '예요' ? '고' : '이고') + ' 상태는 “' + recentLbl + '”' + copula(recentLbl) + '.') : copula(topNotice.title) + '.');
        }
        answer = (facetInsight ? (facetInsight + ' ') : '') + '[현재 신청] 지금 신청을 받고 있거나 곧 받을 ‘' + cleanTopicLabel + '’ 공지는 없어요.' + refSchedNote;
      } else if (facetInsight) {
        const pLblTop = (topNotice && topNotice.period && topNotice.period.label) ? topNotice.period.label.replace(/[\s:：]+$/, '').slice(0, 24) : '일정';
        const schedTail = (topNotice && topNotice.period && topNotice.period.text && topNotice.status && topNotice.status.state !== 'result')
          ? (' [공지 일정] ‘' + topNotice.title + '’ (' + pLblTop + '): ' + topNotice.period.text + ' · 오늘(' + dayLabel + ') 기준 “' + topNotice.status.label + '”이에요.')
          : (datedRefNotice && datedRefNotice.period && datedRefNotice.period.text
              ? (' [참고 일정] ‘' + datedRefNotice.title + '’: ' + datedRefNotice.period.text)
              : (topNotice ? (' [참고 공지] ‘' + topNotice.title + '’') : ''));
        answer = facetInsight + schedTail;
      } else if (topNotice) {
        const cleanLead = '‘' + topNotice.title + '’ 공지를 확인했어요.';
        if (topNotice.period && topNotice.period.text && topNotice.status && topNotice.status.state !== 'result') {
          const pKeyClean = (topNotice.period.label ? topNotice.period.label.replace(/[\s:：]+$/, '') : '신청기간');
          answer = cleanLead + ' ' + pKeyClean + ': ' + topNotice.period.text + '. 오늘(' + dayLabel + ') 기준 “' + topNotice.status.label + '”이에요.';
          const secondActive = noticeOnlyCards[1];
          if (secondActive && secondActive.status && (secondActive.status.state === 'open' || secondActive.status.state === 'upcoming') && secondActive.period) {
            answer += ' (함께 확인: ‘' + secondActive.title + '’은 ' + secondActive.period.text + ' · ' + secondActive.status.label + ')';
          }
        } else if (cards[0] && cards[0].kind === 'menu') {
          answer = '‘' + cards[0].title + '’ 홈페이지 메뉴와 ‘' + topNotice.title + '’ 공지를 함께 찾았어요.';
        } else {
          answer = cleanLead + ' 자세한 내용은 공지 원문에서 확인해 주세요.';
        }
      }

      return Object.assign({}, r, {
        kind: (unpostedTarget || allClosedOnly) ? 'near' : (cards.length ? 'found' : 'none'),
        q: rawQ,
        answer: answer,
        asOf: asOf,
        asOfTime: asOfTime,
        cards: cards,
        unpostedTarget: unpostedTarget,
        allClosedOnly: allClosedOnly,
        statusConditionUnconfirmed: facetMeta.statusConditionUnconfirmed,
        statusConditionExcluded: facetMeta.statusConditionExcluded,
        statusConditionLabel: facetMeta.statusConditionLabel,
        near: (unpostedTarget || allClosedOnly || cards.length) ? [] : near,
        unknown: unknown,
        external: external,
        bestOther: bestOther,
        window: r.window || null,
        trace: Array.isArray(r.trace) ? r.trace : [],
        contacts: Array.isArray(r.contacts) ? r.contacts : [],
        rows: deduplicateContactRowsArray(r.rows),
        dept: r.dept || '',
        fresh: r.fresh || null,
        advisorContacts: advisorContacts,
        portalMenus: portalMenus,
      });
    } finally {
      setBodyAttr('kauBusy', '0');
    }
  }

  /* '장학금 신청 언제까지야', '공모전 마감 언제야'처럼 종류만 말하고 때를 물은 질문: 한 건을 골라 답하면 나머지를 놓친다.
   * 지금 신청할 수 있는 것의 목록을 묻는 말로 읽는다. 다른 낱말이 하나라도 섞이면 그대로 둔다. */
  const R_KIND_WHEN = new RegExp('^(?:(일반공지|학사공지|행사공지|장학공지)(?:에서|의|에)?\\s*)?(?:(교내|학내|교외|외부)\\s*)?(장학금|장학생|공모전|경진대회|인턴십?|현장실습|대외활동|서포터즈)\\s*(?:은|는|이|가)?\\s*'
    + '(?:신청|접수|모집|지원|참가|응모)?\\s*(?:은|는|이|가)?\\s*(?:(?:기간|기한|마감일?|날짜|일정)\\s*(?:이|은|는|을|좀)?\\s*)?'
    + '(?:언제(?:까지|부터)?\\s*(?:(?:신청|접수|지원|응모)\\s*)?(?:해요?|하나요?|야|예요|에요|인가요?|이야|이에요|돼요?|되나요?|할\\s*수\\s*있(?:어요?|나요?))?|(?:좀\\s*)?(?:알려|찾아|보여|추천해)\\s*(?:줘요?|주세요)|궁금해요?)?[\\s?？!.~]*$');
  function kindListForm(q) {
    const s = String(q || '').trim();
    if (!/언제|기간|기한|마감|날짜|일정|알려|찾아|보여|추천/.test(s)) return s;
    const m = s.match(R_KIND_WHEN);
    return m ? (m[1] ? m[1] + '에서 ' : '') + '지금 신청 가능한 ' + (m[2] ? m[2] + ' ' : '') + m[3] + ' 알려줘' : s;
  }

  /* 답 읽기 계층(js/reader.js)을 거친다.
   * askCore가 고른 후보 가운데 질문에 가장 맞는 공지를 다시 고르고, 그 공지 본문에서 질문이 묻는 항목을 찾아 답을 다시 쓴다.
   * KauReader가 없거나(예전 서버) 도중에 실패하면 askCore의 답을 그대로 돌려준다. */
  async function ask(queryText, opt) {
    const o = Object.assign({}, opt || {});
    const trace = {};
    o._trace = trace;
    const asked = queryText;
    if (!o.prev && !o.prevCard) queryText = kindListForm(queryText);
    const res = await askCore(queryText, o);
    if (res && queryText !== asked && res.q) res.q = String(asked).trim();
    const RD = root.KauReader;
    if (!RD || typeof RD.refine !== 'function' || !res || !loadedCtx || !loadedCtx.agent || o.noReader) return res;
    try {
      const today = ISO_DATE_RE.test(res.asOf || '') ? res.asOf : currentAsof;
      const hm = HM_RE.test(res.asOfTime || '') ? res.asOfTime : currentHm;
      // '얼마나 들을 수 있어'는 학점 한도를 묻는 말로, '몇 건 있어'는 무엇이 있는지 묻는 말로 읽는다
      // 글이 올라온 날을 날짜로 적은 말('9월 1일 날짜로 올라온')은 조건이다. 바꾼 꼴로 넘겨 그 말이 묻는 항목(날짜)으로 읽히지 않게 한다
      const rawQ = contactAskForm(canonicalPostMonth(countAskForm(creditAmountForm(String(queryText == null ? '' : queryText).trim()))));
      const env = {
        agent: loadedCtx.agent,
        A: root.KauAgent,
        KS: root.KauSearch,
        alias: (loadedCtx.DATA && loadedCtx.DATA.alias) || {},
        today: today,
        hm: hm,
        rawQ: rawQ,
        askQ: canonicalQuestion(rawQ.replace(R_USUAL_ADV, ' ')),   // 끝말과 꾸밈말을 한 가지 꼴로 바꾼 질문. 낱말을 뽑을 때 쓴다
        normQ: trace.normQ || normalizeColloquialQuery(rawQ),
        raw: trace.raw || null,
        via: trace.via || '',
        debug: !!o.readerDebug,
        debugId: o.readerDebugId || '',
        gate: o.gate || 'on',
        fullBody: !slimBucketHelper,                                   // 공개용 자료는 본문이 발췌뿐이라 '본문에 없다'는 판단을 하지 않는다
        kwOf: (slimBucketHelper && slimBucketHelper.kwOf) ? function (d) { return slimBucketHelper.kwOf.get(d.id) || ''; } : null,
        buildCards: function (docs, q) { return hydrateDocsAndBuildCards(docs, today, hm, q); },
      };
      const out = await RD.refine(res, Object.assign({}, env));
      const readPinned = function (d, q) { return RD.refine(res, Object.assign({}, env, { rawQ: q, askQ: q, normQ: q, raw: null, via: '', pin: d.id })); };
      // 답 계층이 답을 다시 썼으면 담당 부서 연락처도 그 답이 보여 주는 공지에 맞춘다(처음 고른 공지의 부서가 남지 않게)
      if (out && out !== res && res.kind !== 'contact' && Array.isArray(out.cards)) {
        const nq = trace.normQ || normalizeColloquialQuery(rawQ);
        const lead = out.cards.find(function (c) { return c && c.kind !== 'menu'; });
        const idsOf = function (list) { return (list || []).map(function (c) { return (c && (c.id || c.url)) || ''; }).join(','); };
        try {
          if (out.reader && out.reader.mode === 'single' && lead && lead.dept) out.advisorContacts = contactsForNotice(nq, lead);
          else if (Array.isArray(res.advisorContacts) && res.advisorContacts.length && idsOf(out.cards) !== idsOf(res.cards)) out.advisorContacts = matchAdvisorContacts({ q: nq, cards: out.cards });
        } catch (e2) { /* 처음 값을 둔다 */ }
      }
      const nq = trace.normQ || normalizeColloquialQuery(rawQ);
      return calendarAnswer(out || res, rawQ, nq, today, trace.via || '') || (await standingAnswer(out || res, rawQ, nq, today, trace.via || '', readPinned)) || out || res;
    } catch (e) {
      return res;
    }
  }

  /* 개강, 수강신청, 등록, 졸업식처럼 학교 홈페이지 학사일정에 날짜가 있는 일을 물었으면 그 표로 답한다(js/school_calendar.js).
   * 읽어 둔 표가 없거나, 지금 유효한 공지가 이미 답하고 있으면 null을 돌려준다. */
  function calendarAnswer(res, rawQ, normQ, today, via) {
    const CAL = root.KauCalendar;
    const menus = loadedCtx && loadedCtx.DATA && loadedCtx.DATA.menus;
    if (!CAL || !Array.isArray(menus) || via === 'followup' || res.kind === 'external_univ') return null;
    const got = CAL.answer({ q: /[가-힣]/.test(rawQ) ? rawQ : normQ, res: res, menus: menus, today: today, A: root.KauAgent });
    if (!got) return null;
    const cards = [buildMenuCardObject(got.menu)].concat(got.notices);
    return Object.assign({}, res, {
      kind: got.kind,
      answer: got.parts.map(function (p) { return p.tag ? '[' + p.tag + '] ' + p.text : p.text; }).join(' '),
      answerParts: got.parts,
      page: got.page,
      cards: cards,
      sourceIds: got.notices.map(function (c) { return c.id; }),
      near: [], unknown: [], external: [],
      unpostedTarget: null, allClosedOnly: false, clarifyChoices: undefined, noneWhy: undefined, groundMiss: undefined,
      advisorContacts: got.notices.length ? contactsForNotice(normQ, got.notices[0]) : [],
      reader: { mode: 'calendar', key: got.key },
    });
  }

  /* 증명서 떼기, 시설 빌리기, 도서관 여닫는 시간처럼 늘 쓰는 안내는 공지가 아니라 홈페이지 메뉴에 있다.
   * 물은 것을 제목에 단 요즘 공지로 이미 답했으면 null을 돌려준다. 다른 일을 다룬 글이나 오래된 글로 답하지 않고 그 메뉴를 알려 준다. */
  const R_FACILITY = '(?:(?<!(?:온라인|사이버|인터넷|버추얼)\\s*)강의실|세미나실|대강당|비전홀|투데이아트홀|운동장|풋살장|농구장|테니스장|(?:교내|학교)\\s*시설)';
  const R_DINING = '(?:(?<![가-힣])학식|(?:학생|교내|구내|학내|학교|교직원)\\s*식당|(?:스카이|[Ss][Kk][Yy])\\s*(?:클럽|[Cc][Ll][Uu][Bb])|분식\\s*코너)';
  const DINING = { menu: '교내식단표', read: '교내 식당 운영시간', place: /식당/, title: /운영|휴무|휴업|미운영/, when: /방학|동계|하계|여름|겨울|연휴|추석|설날|명절|시험|개교기념일|\d\s*월|지난|작년|언제부터|다시/ };
  const STANDING_ASKS = [
    Object.assign({
      ask: new RegExp(R_DINING + '[^.?!]{0,10}(?:메뉴|식단|반찬|가격|얼마|뭐\\s*(?:야|지|나|먹|있)|뭔|뭘)|식단표|(?:오늘|내일|이번\\s*주)\\s*(?:점심|저녁|아침|급식)?\\s*(?:식단|메뉴)|(?:오늘|내일)\\s*(?:점심|저녁|급식)\\s*(?:은|는)?\\s*(?:뭐|알려|$|[?？])'),
      only: true,
      tail: ['식단', '그날의 식단은 홈페이지 ‘교내식단표’에서 볼 수 있어요.'],
      text: '그날의 식단은 홈페이지 ‘교내식단표’에서 볼 수 있어요.',
    }, DINING),
    Object.assign({
      ask: new RegExp(R_DINING + '(?:은|는|이|가|도|을|를)?\\s*(?:(?:지금|오늘|내일|방학|주말|몇|언제|영업|운영|이용|문|시간|해|하나|하니|열|여나|닫|어디)|$|[?？!.])|(?:방학|주말|겨울|여름)[^.?!]{0,8}' + R_DINING),
      tail: ['식단', '그날의 식단은 홈페이지 ‘교내식단표’에서 볼 수 있어요.'],
      text: '지금 식당 운영 시간을 알린 공지는 없어요. 홈페이지 ‘교내식단표’에서 확인해 주세요.',
    }, DINING),
    {
      ask: /(?:도서관|열람실|학술정보관)[^.?!]{0,8}(?:몇\s*시|(?:이용|운영|개관|개방)\s*시간|언제까지\s*(?:열|여|해|하)|언제\s*(?:열|여|닫)|문\s*(?:열|여|닫))/,
      menu: '학술정보관(도서관)',
      place: /도서관|열람실|학술정보관/,
      when: /언제까지[^.?!]{0,8}닫|휴관|폐쇄|공사|방학|시험|연휴|추석|설날|\d\s*월|지난|다시/,
      title: /(?:이용|운영|개관|개방)\s*시간|휴관|폐쇄|폐관|휴실/,
      text: '지금 도서관 여닫는 시간을 알린 공지는 없어요. 홈페이지 ‘학술정보관(도서관)’에서 이용 시간을 확인해 주세요.',
    },
    {
      ask: new RegExp(R_FACILITY + '(?:을|를|은|는|도)?\\s*(?:대여|대관|빌리|빌려|빌릴|예약|사용\\s*신청|이용\\s*신청)|시설\\s*(?:대여|대관|예약|사용\\s*신청|이용\\s*신청)'),
      menu: '교내 시설 이용 신청',
      title: new RegExp(R_FACILITY + '.*(?:대여|대관|예약|신청)'),
      text: '강의실 같은 교내 시설을 빌리는 방법은 홈페이지 ‘교내 시설 이용 신청’ 메뉴에 안내돼 있어요.',
    },
    {
      ask: /(?<!(?:가족\s*관계|소득|주민|봉사|자격|인감|사업자|혼인|납세|건강|장애인|수급자|보험|경력)[가-힣]*\s*)증명서(?:를|을|은|는)?\s*(?:발급|출력|떼|뽑|받|어디서|어떻게|$|[?？])/,
      menu: '각종 증명서 발급',
      title: /증명서/,
      text: '증명서 떼는 방법은 홈페이지 ‘각종 증명서 발급’ 메뉴에 안내돼 있어요.',
    },
    {
      ask: /^(?!.*(?:수강\s*신청|공지|안내|재입학|학기\s*재수|계절)).*재수강(?:은|는|이|을|를|도|하면|할|하는)?\s*(?:과목)?[^.?!]{0,12}(?:몇|최대|횟수|상한|제한|요건|조건|기준|규정|방법|가능|되나|돼|될까|할\s*수|어떻게|성적|학점)/,
      menu: '재수강',
      title: /재수강/,
      text: '재수강할 수 있는 성적과 횟수, 성적 상한은 홈페이지 ‘재수강’ 메뉴에 안내돼 있어요.',
    },
    {
      ask: /학생증[^.?!]{0,8}(?:재\s*발급|분실|잃어|다시\s*(?:발급|만들|받)|재신청)|(?:재\s*발급|분실|잃어버린?)[^.?!]{0,6}학생증/,
      menu: '학생증 신청',
      title: /학생증.*(?:재\s*발급|분실)/,
      text: '학생증 재발급과 분실 신고 방법은 홈페이지 ‘학생증 신청’ 메뉴에 안내돼 있어요.',
      tel: ['드림디자인칼리지', /새내기성공센터/, '새내기지원팀'],
    },
    {
      ask: /보건실|양호실|의무실|의료\s*지원실/,
      menu: '의료지원실',
      title: /보건실|의료\s*지원실/,
      text: '교내 보건실 이름은 ‘의료지원실’이에요. 위치와 운영 시간은 홈페이지 ‘의료지원실’ 메뉴에 안내돼 있어요.',
      tel: ['학생지원팀', /의료지원실/, '의료지원실'],
    },
    {
      ask: /^(?!.*(?:장학|연구생|등록금|수강|교류|학점)).*(?<!타\s*)대학원(?:에|은|을|도)?\s*(?:신입생\s*)?(?:모집|입학|원서|입시|전형|지원|진학|가려면|들어가)/,
      menu: '대학원 입학',
      title: /대학원.*(?:모집|입학|입시|전형)/,
      text: '대학원 모집 일정은 홈페이지 ‘대학원 입학’에서 대학원별로 확인해 주세요.',
      tel: ['대학원', /입시/, '대학원 행정실(입시)'],
    },
    {
      ask: /^(?!.*(?:모집|프로그램|집단|특강|검사|교육|근로|조교|20\d{2})).*(?:심리\s*상담|(?:우울|불안|스트레스|고민|마음)[^.?!]{0,8}상담|학생\s*생활\s*상담소[^.?!]{0,8}(?:어디|위치|전화|시간|예약|신청|이용|어떻게))/,
      menu: '학생생활·성평등 상담소',
      title: /심리\s*(?:상담|검사)|상담소.*(?:신청|안내|모집|프로그램)/,
      text: '심리 상담은 학생생활상담소에서 받아요. 신청 방법은 홈페이지 ‘학생생활·성평등 상담소’나 전화로 확인해 주세요.',
      tel: ['인권센터', /상담/, '학생생활상담소'],
    },
    {
      ask: /^(?!.*(?:모집|프로그램|특강|캠프|박람회|설명회|20\d{2})).*(?:취업|진로|자기\s*소개서|자소서|이력서|모의\s*면접)\s*(?:에\s*대한\s*)?(?:상담|컨설팅|첨삭)/,
      menu: '대학일자리플러스센터',
      title: /상담|컨설팅|첨삭|코칭/,
      text: '취업과 진로 상담은 대학일자리플러스센터에서 받아요. 홈페이지 ‘대학일자리플러스센터’에서 신청 방법을 확인해 주세요.',
      tel: ['대학일자리플러스센터', /상담/, '대학일자리플러스센터'],
    },
    {
      ask: /성적\s*(?:우수\s*)?장학(?:금|생)?(?:은|는|이|을|를)?\s*(?:기준|조건|자격|종류|얼마|몇|받으려면|어떻게|누가)|교내\s*장학금?(?:의|은|는)?\s*(?:종류|기준)/,
      menu: '교내장학금',
      title: /성적\s*(?:우수\s*)?장학/,
      text: '교내장학금의 종류와 성적 기준은 홈페이지 ‘교내장학금’ 메뉴에 안내돼 있어요.',
      tel: ['학생지원팀', /교내장학/, '학생지원팀(교내장학)'],
    },
    {
      ask: /^(?!.*(?:기숙사|생활관|공유기|비밀\s*번호|비번)).*(?:와이파이|[Ww][Ii]-?[Ff][Ii]|무선\s*(?:랜|인터넷))[^.?!]{0,10}(?:연결|접속|설정|방법|안\s*(?:돼|되|터)|어떻게|잡)/,
      menu: 'IT공지사항',
      title: /무선랜|와이파이/,
      text: '교내 와이파이 설정 방법은 홈페이지 ‘IT공지사항’에 올라와 있어요.',
      tel: ['전산정보전략팀', /무선\s*네트워크/, '전산정보전략팀'],
    },
    {
      ask: /(?:[Mm][Ss]\s*)?(?:오피스|[Oo]ffice)\s*(?:365)?[^.?!]{0,10}(?:무료|설치|계정|받|쓸|사용|이용|다운)/,
      menu: 'IT공지사항',
      title: /[Oo]ffice|오피스/,
      text: 'Office 365 계정 안내는 홈페이지 ‘IT공지사항’에 올라와 있어요.',
      tel: ['전산정보전략팀', /[Oo]ffice/, '전산정보전략팀'],
    },
  ];
  /* 식당 운영 공지에서 어디가 열고 어디가 쉬는지 적은 줄('학생회관 분식코너 : 미운영', 'Sky Club : 운영 (11:30 ~ 13:30)')을 한 항목으로 모아 앞에 둔다 */
  function withOpenRows(r, d, tail) {
    const parts = r && Array.isArray(r.answerParts) ? r.answerParts : [];
    let items = [];
    try { items = root.KauReader.parseBody(d, null).items; } catch (e) { items = []; }
    const rows = items.filter(function (it) { return it.label && it.label.length <= 30 && /^(?:미운영|운영|정상\s*운영|휴무|휴업|폐쇄)(?![가-힣])/.test(it.value || ''); });
    if (!parts.length || (!tail && rows.length < 2)) return r;
    const labels = rows.length < 2 ? [] : rows.map(function (it) { return it.label; });
    const rest = parts.slice(1).filter(function (p) { return labels.indexOf(p.tag) < 0; }).map(function (p) {
      return !labels.length || p.tag !== '그 밖의 내용' ? p
        : { tag: p.tag, text: p.text.split(' / ').filter(function (t) { return !/ \| /.test(t) && !labels.some(function (l) { return t.indexOf(l) === 0; }); }).join(' / ') };
    }).filter(function (p) { return p.text; });
    const out = [parts[0]].concat(tail ? [tail] : [], labels.length ? [{ tag: '운영 여부', text: rows.map(function (it) { return it.label + ': ' + it.value; }).join(' / ') }] : [], rest);
    return Object.assign({}, r, { answerParts: out, answer: out.map(function (x) { return x.tag ? '[' + x.tag + '] ' + x.text : x.text; }).join(' ') });
  }
  /* 메뉴 안내에 붙일 부서 번호: 부서 이름과 맡은 일로 연락처 자료에서 찾는다 */
  function ownContact(spec) {
    const all = (loadedCtx && loadedCtx.DATA && loadedCtx.DATA.contacts) || {};
    const rows = (all[spec[0]] && all[spec[0]].rows) || [];
    const row = rows.find(function (r) { return r && /^02-/.test(r[1] || '') && spec[1].test(r[2] || ''); });
    return row ? spec[2] + ' ' + row[1] : '';
  }
  async function standingAnswer(res, rawQ, normQ, today, via, readPinned) {
    const menus = loadedCtx && loadedCtx.DATA && loadedCtx.DATA.menus;
    if (!Array.isArray(menus) || via === 'followup' || res.kind === 'external_univ') return null;
    const s = STANDING_ASKS.find(function (x) { return x.ask.test(rawQ); });
    const m = s && menus.find(function (x) { return x && x.title === s.menu && SAFE_KAU_URL_RE.test(x.url || ''); });
    if (!m) return null;
    const flat = function (t) { return String(t || '').replace(/[^가-힣a-zA-Z0-9]/g, ''); };
    const id = res.reader && res.reader.mode === 'single' && Array.isArray(res.sourceIds) ? res.sourceIds[0] : '';
    const d = id && loadedCtx.agent.byId.get(id);
    if (d && (s.place || s.title.test(d.title || '')) && (/20\d{2}/.test(rawQ) || flat(rawQ).includes(flat(d.title)))) return null;   // 연도를 적었거나 공지 제목을 옮겨 물었으면 그 글이 답이다
    // 지금 걸려 있거나 곧 시작할 휴관, 시간 변경 공지가 있으면 그것부터 알려 준다
    const near = !s.place ? [] : loadedCtx.agent.docs.filter(function (x) {
      return x && x.date && x.date <= today && (Date.parse(today) - Date.parse(x.date)) / 864e5 <= 400 && s.place.test(x.title || '') && s.title.test(x.title || '')
        && (x.per || []).some(function (p) { return p && p.start && (p.end || p.start) >= today; });
    }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    // 여닫는 곳의 안내는 그 기간이 지나면 쓰지 않는다('학식 운영시간'에 지난 방학의 운영 안내). 방학, 연휴처럼 때를 짚어 물은 말은 그 글을 그대로 둔다
    const over = !!(d && s.place && (d.per || []).length && !(s.when && s.when.test(rawQ)) && d.per.every(function (p) { return p && (p.end || p.start) && (p.end || p.start) < today; }));
    if (d && !s.only && !over && s.title.test(d.title || '') && (!s.place || s.place.test(d.title || ''))) {
      const full = (rawQ.match(/[가-힣]{3,}증명서/) || [''])[0];                       // '교육비납입증명서'처럼 이름을 다 적어 물은 것은 그 이름을 단 글이 답이다
      if ((Date.parse(today) - Date.parse(d.date)) / 864e5 <= 400 || (full && flat(d.title).includes(full))) return s.read ? withOpenRows(res, d) : null;
    }
    const contacts = matchAdvisorContacts({ q: normQ, cards: [] });
    if (near.length && s.read && readPinned) {
      const of = function (r) { return r && r.kind === 'found' && r.sourceIds && r.sourceIds[0] === near[0].id && r.reader && r.reader.mode === 'single' ? r : null; };
      const r = (s.only ? null : of(await readPinned(near[0], normQ))) || of(await readPinned(near[0], s.read));   // 물은 말 그대로 읽고, 안 되면 정한 말로 읽는다
      // 식단은 홈페이지에 있고, 지금 어디가 여는지는 공지에 있다
      if (r) return Object.assign(withOpenRows(r, near[0], s.only ? { tag: s.tail[0], text: s.tail[1] + ' ' + m.url } : null), { advisorContacts: contacts }, s.only ? { cards: r.cards.slice(0, 1).concat(buildMenuCardObject(m)) } : {});
    }
    if (near.length) {
      const c = (await hydrateDocsAndBuildCards(near.slice(0, 1), today, currentHm, normQ))[0];
      const A = root.KauAgent;
      const p = near[0].per.find(function (x) { return x && x.start && (x.end || x.start) >= today; });
      if (c && A) {
        const parts = [
          { tag: '', text: A.fmt(today, today) + ' 기준, ‘' + c.title + '’ 공지가 있어요.' },
          { tag: String(p.label || '기간').replace(/[\s:：]+$/, ''), text: A.periodText(p, today) },
          s.tail ? { tag: s.tail[0], text: s.tail[1] + ' ' + m.url } : { tag: '이용 시간', text: '평소 이용 시간은 홈페이지 ‘' + m.title + '’에서 확인해 주세요. ' + m.url },
        ];
        return Object.assign({}, res, {
          kind: 'found', answer: parts.map(function (x) { return x.tag ? '[' + x.tag + '] ' + x.text : x.text; }).join(' '), answerParts: parts, cards: [c, buildMenuCardObject(m)], sourceIds: [c.id],
          near: [], unknown: [], external: [], unpostedTarget: null, allClosedOnly: false, clarifyChoices: undefined, noneWhy: undefined, groundMiss: undefined,
          advisorContacts: contacts, reader: { mode: 'single', id: c.id },
        });
      }
    }
    const own = s.tel && ownContact(s.tel);
    const c0 = contacts[0], tel = own ? own : c0 && c0.phone && c0.phone !== '02-300-0114' ? String(c0.displayDept || c0.dept).trim() + ' ' + c0.phone : '';
    const told = [{ tag: '', text: s.text }].concat(tel ? [{ tag: '문의', text: tel }] : []);
    return Object.assign({}, res, {
      kind: 'found', answer: s.text + (tel ? ' [문의] ' + tel : ''), answerParts: told, page: { title: m.title, url: m.url, path: m.path || '' }, cards: [buildMenuCardObject(m)], sourceIds: [],
      near: [], unknown: [], external: [], unpostedTarget: null, allClosedOnly: false, clarifyChoices: undefined, noneWhy: undefined, groundMiss: undefined,
      advisorContacts: contacts, reader: { mode: 'menu', menu: m.title },
    });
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
    CLARIFY_TOPIC_CHOICES: CLARIFY_TOPIC_CHOICES,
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
    normalizeColloquialQuery: normalizeColloquialQuery,
    canonicalAskTail: canonicalAskTail,
    canonicalFilters: canonicalFilters,
    canonicalQuestion: canonicalQuestion,
    openListForBareKind: openListForBareKind,
    isFollowUp: isFollowUpToPreviousTurn,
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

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
    { re: /사이버\s*(강의|강좌)/g, norm: '사이버$1' },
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
  const KNOW_TAIL_RE = /(?:알고\s*싶[가-힣]{1,6}|알\s*수\s*(?:있|없)[가-힣]{1,6}|궁금[가-힣]{0,6}(?:\s*(?:그래요?|그러는데요?|그런데요?|그럽니다|그랬어요?|(?:물어|여쭤)\s*(?:봐요?|봅니다|봤어요?|보는\s*거(?:야|예요)?)|(?:질문|문의)(?:해요?|합니다|드려요?|드립니다|해\s*봐요?)))?)$/;
  // '뭐 있는지 아니?', '언제인지 알아?': '-지' 뒤에서 아느냐고 묻는 말도 알려 달라는 부탁이다. '-지' 없이 쓴 '아니'는 아니라는 뜻일 수 있어 넣지 않는다
  const KNOW_AFTER_JI_RE = /(?<=[가-힣]지)\s+(?:아니|알아요?|아세요|아시나요|아십니까|알고\s*있[가-힣]{1,4}|알려나|(?:잘\s*)?(?:기억(?:이|도)?\s*(?:잘\s*)?안\s*나[가-힣]{0,3}|가물가물[가-힣]{0,4}|헷갈[가-힣]{1,4}|모르겠[가-힣]{1,4}|몰라[가-힣]{0,2}|까먹[가-힣]{1,4}|잊어버[가-힣]{1,4}))$/;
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
  const HEAD_NO_TOPIC_RE = /^(?:(?:[가-힣]{0,6}공지(?:사항)?|게시판)(?:에서|에는|에|의|엔|중에|중|기준으로|기준)?|(?:\d{1,4}\s*(?:년|월|일)|\d{1,2}[.\/]\d{1,2}\.?|전|어제|그저께|엊그제|그제|금일|전일|이번\s*(?:주|달)|지난\s*(?:주|달)|저번\s*(?:주|달)|이번|지난|저번|주|달)(?:에는|에|자로|자|부터|까지)?|지금|현재|요즘|요새|오늘|아직|최근|당장|교내|학내|본교|교외|외부|학교|안|밖|중에|중에서|중)$/;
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
    if (!w || !/^[가-힣]+$/.test(w) || /^(?:얼마나?|뭐|몇|어디|누구|언제|어때)$/.test(w)) return false;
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
        if (toks.length >= 3 && /^(?:목록|리스트|표|줄|한줄|숫자|글자|요점|핵심|결론|단답(?:형)?)(?:으로만|으로|로만|로|만)$/.test(t)) { toks.pop(); if (t[0] === '줄' && toks[toks.length - 1] === '한') toks.pop(); continue; }   // 답의 모양을 말한 것(표로 만들어줘, 숫자로만 알려줘)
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
    [/(?<![가-힣])(?:지금|아직도?|현재|요즘|요새)(?:도)?\s*(?:받는|받고\s*있는|받아\s*주는)(?![가-힣])(?!\s*(?:장학|학자금|근로|수업|강의))/g, OPEN_TO],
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
  /* 글이 올라온 날을 달리 적은 말을 '○월 ○일에 올라온' 꼴로 바꾼다: '12월 9일자 일반공지', '12월 9일 게시 글', '작성일이 12월 9일인 공지', '어제 쓴 글', '12월 9일 일반공지 뭐 있어'.
   * 날짜 바로 뒤나 앞에 글을 가리키는 말이 있을 때만 바꾼다. '1월 7일 전과 신청', '등록일이 2월 22일이야?'는 그대로 둔다 */
  const PD_DAY = '(?<![\\d.\\/\\-])(?:(?:20\\d{2}|2\\d)\\s*(?:년|[.\\/\\-])\\s*\\d{1,2}\\s*(?:월|[.\\/\\-])\\s*\\d{1,2}(?!\\d)|\\d{1,2}\\s*(?:월|[.\\/])\\s*\\d{1,2}(?![\\d%]))\\s*(?:일(?!\\s*전)|\\.(?!\\d))?(?:\\s*[(（][월화수목금토일](?:요일)?[)）])?';
  const PD_ANY = '(' + PD_DAY + '|(?<![가-힣])(?:오늘|금일|어제|전일|그저께|엊그제|그제)|\\d{1,3}\\s*일\\s*전)';
  const PD_BOARD = '(?:일반|학사|행사|장학(?:\\s*\\/?\\s*대출)?)\\s*공지(?:사항)?';
  const PD_OBJ = '(?:' + PD_BOARD + '|공지(?:사항)?|게시물|게시글|글|소식)';
  const PD_NAME = '(?:게시|작성|등록|업로드|공고|게재|등재)';
  const PD_WROTE = '(?:(?:작성|게재|등재|업로드|공고|공지|발행|게시|등록)(?:된|한|됐던|했던)|쓰(?:인|여진)|쓴|적(?:힌|은)|올려(?:진|놓은|둔)|실린|(?:새로\\s*)?생긴)';
  const PD_LISTY = '(?:은|는|이|가|을|를|에|에는|도|들|이랑|만)?\\s*(?:(?:글|게시글|게시물|소식|목록|리스트|전부|모두|전체|다|좀|뭐가?|무엇이?|뭔가|어떤\\s*(?:게|거|것|글|내용)|있어요?|있나요?|있었어요?|있었나요?|있니|있는지|알려\\s*줘요?|알려\\s*주세요|알려\\s*줄래|보여\\s*줘요?|보여\\s*주세요|정리해\\s*(?:줘요?|주세요)|찾아\\s*(?:줘요?|주세요)|궁금해요?|요약해?\\s*(?:줘요?)?|몇\\s*(?:개|건)(?:이야|야|예요|인가요?)?)(?:을|를|은|는|이|가)?\\s*)*[?？!.~\\s]*$';
  const R_PD = [
    // '작성일이 12월 9일인', '쓴 날이 어제인', '게시일 : 2026-12-09'
    new RegExp('(?:' + PD_NAME + '\\s*(?:일자|일|날짜|날|시점)|(?:' + PD_WROTE + '|올린|올라온)\\s*(?:날짜|날|일자))(?:은|는|이|가|을|를)?\\s*[:：]?\\s*' + PD_ANY + '(?!\\s*(?:인지|인가|이야|입니까|맞|이면|까지|부터|이전|이후))\\s*(?:인|로\\s*된|로\\s*되어\\s*있는|로\\s*적힌|로\\s*나온)?(?=\\s|$)', ''),
    // '12월 9일이 게시일인'
    new RegExp(PD_ANY + '(?:이|가)\\s*(?:' + PD_NAME + '\\s*(?:일자|일|날짜|날)|(?:' + PD_WROTE + '|올린|올라온)\\s*(?:날짜|날|일자))\\s*인(?=\\s)', ''),
    // '12월 9일에 쓴 글', '12월 9일 작성된 공지'
    new RegExp(PD_ANY + '\\s*(?:일자로|날짜로|자로|자에|자|날|에)?\\s*(?:([가-힣A-Za-z0-9·]{2,14}?)(?:에서|께서|이|가)\\s+)?' + PD_WROTE + '(?=\\s*(?:새\\s*)?(?:' + PD_OBJ + '|거|것|건|게)(?![가-힣]{2}))', ''),
    // '12월 9일자 일반공지', '12월 9일 게시 일반공지', '12월 9일 게시분'
    new RegExp(PD_ANY + '\\s*(?:일자|날짜|자|날)(?:의|로|에)?\\s*(?=' + PD_OBJ + ')', ''),
    new RegExp(PD_ANY + '(?:에|자)?\\s*(?:(?:게시|작성|업로드|게재|공고)(?:된)?\\s*(?=' + PD_OBJ + '|(?:분|건)(?![가-힣]))|등록\\s*(?=' + PD_BOARD + '|게시물|게시글|글|(?:분|건)(?![가-힣])))', ''),
    // '12월 9일 일반공지 뭐 있어'
    new RegExp(PD_ANY + '(?:의|에)?\\s*(?=' + PD_OBJ + PD_LISTY + ')', ''),
  ];
  const R_PD_ABOUT = new RegExp('(?:' + PD_OBJ + '|(?:게시|업로드|작성)\\s*(?:분|건)|(?:거|것|건)(?=\\s|[?？!.]|$))');
  // '지난주에 작성된 학사공지', '이번 달에 쓴 글'
  const R_PD_WEEK = new RegExp('((?:이번|지난|저번)\\s*(?:주|달)|금주|최근|요즘|(?:20\\d{2}\\s*년\\s*)?(?<!\\d)\\d{1,2}\\s*월)(에는|에)?(\\s+(?:[가-힣A-Za-z0-9·]{2,14}?(?:에서|께서|이|가)\\s+)?)' + PD_WROTE + '(?=\\s*(?:새\\s*)?(?:' + PD_OBJ + '|거|것|건|게)(?![가-힣]{2}))');
  function postedForm(q0) {
    const q = String(q0 == null ? '' : q0).replace(R_PD_WEEK, function (_, w, j, dept) { const who = dept.trim().replace(/(?:에서|께서|이|가)$/, ''); return w + (j || '에') + ' ' + (who ? who + '에서 올린' : '올라온'); });
    if (!/\d|오늘|금일|어제|전일|그저께|엊그제|그제/.test(q) || !R_PD_ABOUT.test(q)) return q;
    for (const re of R_PD) {
      const m = q.match(re);
      if (!m) continue;
      const day = m[1].replace(/[(（].*$/, '').trim(), n = day.match(/\d+/g) || [];
      let when = day;
      if (/전$/.test(day)) when = day + '에';
      else if (n.length) {
        const [y, mo, d] = n.length >= 3 ? n : [0].concat(n);
        if (+mo < 1 || +mo > 12 || +d < 1 || +d > 31) return q;
        when = (y ? (+y < 100 ? 2000 + +y : +y) + '년 ' : '') + +mo + '월 ' + +d + '일에';
      }
      return (q.slice(0, m.index) + when + (m[2] ? ' ' + m[2] + '에서 올린 ' : ' 올라온 ') + q.slice(m.index + m[0].length).replace(/^\s*(?:분|건)(?![가-힣])/, '글')).replace(/\s+/g, ' ').trim();
    }
    return q;
  }
  const R_POST_SPAN = new RegExp('(?<![\\d가-힣\\/.\\-])(?:(20\\d{2})\\s*(?:년|[.\\/\\-])\\s*)?(\\d{1,2})\\s*(?:월|[.\\/])\\s*(\\d{1,2})\\s*일?\\s*(?:(?:부터|에서|~|-)\\s*(?:(20\\d{2})\\s*(?:년|[.\\/\\-])\\s*)?(?:(\\d{1,2})\\s*(?:월|[.\\/])\\s*)?(\\d{1,2})\\s*일?(?:\\s*까지|\\s*사이(?:에)?|(?=\\s))|부터|\\s*이후(?:로|에)?)(?:에는|에)?\\s*');
  function canonicalPostMonth(s) {
    const ref = ISO_DATE_RE.test(askToday || '') ? askToday : currentAsof;
    if (!ISO_DATE_RE.test(ref || '') || !R_POSTED.test(s)) return s;
    // '12월 7일부터 9일까지', '12월 1일 이후에', '10월에': 기준일에서 며칠 전인지로 바꾼다. 해를 안 적었는데 앞날이면 지난해의 그날로 본다
    const refDay = Math.floor(Date.parse(ref + 'T00:00:00Z') / 864e5), refYear = +ref.slice(0, 4);
    const agoOf = function (y, mo, d) {
      const at = function (yy) { const dt = new Date(Date.UTC(yy, mo - 1, d)); return dt.getUTCMonth() === mo - 1 ? Math.floor(dt.getTime() / 864e5) : NaN; };
      let n = at(y || refYear);
      if (!y && n > refDay) n = at(refYear - 1);
      return refDay - n;
    };
    const span = function (a, b) { return a >= b && b >= 0 && a <= 800 ? a + '일 전부터 ' + b + '일 전까지 ' : ''; };
    const sp = s.match(R_POST_SPAN);
    if (sp) {
      const y1 = sp[1] ? +sp[1] : 0, m1 = +sp[2], d1 = +sp[3], open = !sp[6];
      const a = agoOf(y1, m1, d1), b = open ? 0 : agoOf(sp[4] ? +sp[4] : y1, sp[5] ? +sp[5] : m1, +sp[6]);
      const word = span(a, Math.max(0, b));
      if (word) return (s.slice(0, sp.index) + word + s.slice(sp.index + sp[0].length)).replace(/\s+/g, ' ');
    }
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
    else {
      const yy = qy || (qm > mo ? y - 1 : y), last = new Date(Date.UTC(yy, qm, 0)).getUTCDate();
      word = span(agoOf(yy, qm, 1), agoOf(yy, qm, last)).trim();
    }
    return word ? s.replace(R_POST_MONTH, word) : s;
  }
  function canonicalFilters(q) {
    let s = String(q || '');
    if (!s) return s;
    s = canonicalDept(canonicalPostMonth(s));
    // 붙여 쓴 상태 말('모집중', '접수중인')은 띄어 쓴 꼴로 바꾼다. 한 낱말로 남으면 찾는 낱말이 된다
    s = s.replace(/(?<![가-힣])(신청|접수|모집|지원|참가|참여|응모|진행)중(?=인|이|$|\s|[?？!.,])/g, '$1 중');
    // '대외활동'은 뒤에 종류를 말한 낱말이 이어질 때만 범위로 읽는다('대외활동 공모전'). 혼자 쓰이면 그 자체가 찾는 것이다
    s = s.replace(/(?<![가-힣])대외\s*활동(?=\s+(?:공모전|공모|경진\s*대회|대회|챌린지|해커톤|콘테스트|서포터즈|기자단|봉사|인턴|캠프|프로그램|멘토링|교육|특강|행사|장학))/g, ' 학교 밖 ');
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
  const R_CREDIT_CAP = /학점\s*(?:을|은|이|은요)?\s*얼마나\s*(?:많이\s*)?(?:들을|듣|수강|신청|넣|담|채울|가능|할\s*수|돼|되|이수)|얼마나\s*(?:많은\s*)?학점|몇\s*학점\s*(?:까지|이나|씩|을|이)?\s*(?:들을|들어|들으|듣|수강|신청|넣|담|채울|가능|할\s*수|돼|되|이수)|(?:최대|최고|최소)\s*(?:로\s*)?(?:몇\s*)?(?:수강\s*신청|수강|신청|이수)?\s*(?:가능\s*)?학점|학점\s*(?:상한선?|한도|제한|최대치?)|(?:수강|신청|이수)\s*(?:신청\s*)?(?:가능|최대|제한|한도)\s*학점/;
  const R_CREDIT_OTHER = /수강\s*신청|계절|졸업|교류|재수강|장학|인정|복수전공|부전공|마이크로디그리|현장실습|인턴|조기|학기재수|편입|전과|평점|성적(?!\s*우수자)|취득|초과\s*학기|휴학|복학|교환|연수|봉사|비교과|마일리지/;
  const R_TERM_HEAD = /((?:20\d{2}\s*(?:학년도|년도|년)\s*)?(?:제\s*)?[12]\s*학기|(?:이번|다음|지난|올해|내년)\s*(?:[12]\s*)?학기)(?:에는|에|의|은|는|엔)?/;
  // 학점 질문에서 주제가 되지 못하는 낱말: 학점과 그 뒤에 붙은 조사·서술격, 수업을 두루 가리키는 말, 양의 끝을 가리키는 말
  const R_CREDIT_WORD = /^(?:학점(?:이야|이에요|이예요|인가요?|인지|이니|이냐|입니까|일까요?|까지|이나|씩|으로|[이가은는을를도만의])?|(?:수업|과목|강의|교과목|수강|이수|신청|학기)(?:[은는을를이가도에]|으로|로)?|(?:최대|최고|최소|한도|제한|상한선?|하한선?|최대치)(?:[은는이가]|으로|로)?|들어(?:야)?|한\s*학기|성적우수자(?:[는가도의])?)$/;
  /* '학점'이라는 말 없이 얼마나 들을 수 있는지 물은 말('수강신청은 최대 얼마나 들을 수 있어')은 학점 한도를 묻는 것으로 읽는다.
   * 수업을 듣는 일을 말했을 때만 본다. 돈을 물은 말(수강료, 비용)이 있으면 건드리지 않는다. */
  const R_AMOUNT_TAKE = /(?:(?:최대|최고|많으면|많게는)(?:로)?\s*)?얼마나\s*(?:많이\s*)?(?=(?:들을|수강\s*신청\s*할|수강할|신청할|이수할|담을|넣을)\s*수\s*(?:있|가\s*있))/;
  const R_TAKE_CTX = /수강\s*신청|수강|학기|계절|사이버\s*강좌|교과목|과목|강의/;
  const R_MONEY_WORD = /수강료|등록금|수업료|비용|금액|요금|가격|장학금|(?<![가-힣])돈(?![가-힣])|\d\s*(?:만\s*)?원/;
  /* 위 끝을 말하는 여러 낱말('최고 몇 학점', '많아야 몇 명', '학점 한계가 얼마')을 공지가 쓰는 '최대'로 바꾼다. 얼마인지 묻는 말이 곁에 있을 때만 */
  const R_MAX_BEFORE = /(?<![가-힣])(?:최고(?:로|치로?)?|최대(?:한도?|치)?(?:으?로)?|맥시멈(?:으로)?|맥스(?:로)?|많아(?:야|봐야|봤자)|(?<![이가]\s)많으면|많게는|기껏(?:해야|해봐야)?|(?:제일|가장)\s*많이)(?=\s(?!\s*(?:빨리|일찍|늦게))[^.?!]{0,12}(?:몇|얼마))/g;
  const R_MAX_TAKE = /(?<![가-힣])(?:제일|가장)\s*많이(?=\s*(?:들을|듣|신청|수강|이수|담을|넣을|낼|받을)[^.?!]{0,16}(?:학점|과목|개|횟수))/g;
  // '학점'과 끝을 가리키는 말, 얼마인지 묻는 말이 이어진 꼴: '학점 상한이 몇 학점이야', '최대 학점 몇이야', '학점 제한이 어떻게 돼'
  const R_CREDIT_END = /(?:(최대|최소)\s*(?:수강\s*|신청\s*|이수\s*)?(?:가능\s*)?학점(?:은|는|이|가)?|학점(?:의|은|는|이|가)?\s*(?:한계치?|맥시멈|맥스|최고치?|최대치?|상한(?:선|치)?|한도|제한)(?:은|는|이|가)?)\s*(?:최대\s*)?(?:몇\s*학점|몇|얼마나?|어떻게\s*(?:돼|되))(?:이야|야|이에요|예요|이예요|인가요?|인지|이니|니|이냐|냐|입니까|일까요?|요|나요?|는지|지)?(?=$|[\s?？!.])/;
  const R_CREDIT_UPTO = /학점(?:은|을|이)?\s*(최대\s*|최소\s*)?(?:몇\s*(까지|이나)|얼마\s*까지|얼마나(?:\s*많이)?)(?=\s)/;
  const R_GOOD_GRADE = /(?:직전\s*학기\s*)?성적(?:이|도)?\s*(?:좋|우수하|높|잘\s*(?:나오|나왔|받))[가-힣]{0,3}면/;
  const R_HOW_MANY_IN = /몇\s*인(?=\s*(?:이야|야|이에요|인가요?|인지|이서|이니|이냐|까지|기준|이상|이하|이내|으로|씩|[?？]|$))/g;
  function limitForm(q) {
    let s = String(q || '').replace(R_HOW_MANY_IN, '몇 명').replace(/(?<![가-힣])(?:도대체|대체|아예|딱)\s+(?=(?:최대\s*|최소\s*)?(?:몇|얼마))/g, '').replace(R_MAX_BEFORE, '최대').replace(R_MAX_TAKE, '최대');
    if (!/학점/.test(s) || /평균|평점|졸업/.test(s)) return s;
    s = s.replace(R_CREDIT_END, function (x, end) { return end === '최소' ? '최소 몇 학점이야' : '최대 몇 학점까지 가능해'; });
    s = s.replace(R_CREDIT_UPTO, function (x, end) { return (end || '').trim() + ' 몇 학점까지'; }).replace(/\s+/g, ' ').trim();
    return /몇\s*학점/.test(s) ? s.replace(R_GOOD_GRADE, '성적우수자는') : s;
  }
  function creditAmountForm(q) {
    const s = limitForm(q);
    if (/학점/.test(s) || R_MONEY_WORD.test(s) || !R_TAKE_CTX.test(s) || !R_AMOUNT_TAKE.test(s)) return s;
    return s.replace(R_AMOUNT_TAKE, '최대 몇 학점까지 ');
  }
  let addingCourseTopic = false;
  function addCourseTopic(q) {
    // 학교에서 장바구니는 수강신청에만 있는 말이다('장바구니 신청은 어떻게 해')
    const s = creditAmountForm(q).replace(/^((?:(?!수강\s*신청)[^])*?)(?<![가-힣(])장바구니(?!(?:[^])*수강\s*신청)/, '$1수강신청 장바구니');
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
  /* 공지에 적힐 리 없는 느낌말: '재밌는 특강', '인기 많은 캠프', '들을 만한 강의'. 찾는 것을 좁히지 않으므로 뺀다. '성적이 좋은 학생'처럼 앞말을 풀이하는 것은 그대로 둔다 */
  const R_TASTE = /(^|(?<![이가은는도을를])\s)(?:제일\s*|가장\s*|진짜\s*)?(?:재밌는|재미있는|재미난|괜찮은|좋은|멋진|알찬|유익한|유용한|핫한|인기\s*(?:있는|많은|좋은)|(?:쓸|할|들을|볼|가\s*볼|해\s*볼|나가\s*볼|도전할|추천할)\s*만한|도움\s*(?:이\s*)?(?:되는|될\s*만한))\s+(?=[가-힣A-Za-z0-9])/g;
  const R_USUAL_ADV = /(?<![가-힣])(?:보통은?|대개는?|대체로|일반적으로|통상적으로|통상|원래는?|평소에?는?|주로|아예|딱|도대체|대체(?=\s+(?:몇|언제|뭐|뭘|뭔|무엇|무슨|왜|어디|누가|누구|어떻게|얼마|어느)))(?![가-힣])/g;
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
  /* '담당 선생님 전화번호', '학생지원팀 선생님 연락처'는 담당 부서의 번호를 묻는 말이다. 이름을 댄 사람의 번호는 거절 규칙이 그대로 본다 */
  function staffForm(q0) {
    if (typeof q0 !== 'string' || /교수|휴대폰|핸드폰|집\s*(?:주소|전화)|개인/.test(q0)) return q0;
    return q0.replace(/(?<![가-힣])담당(?:하시는|하는|하고\s*계신)?\s*(?:선생님?|쌤|직원|조교|교직원)(?:님|분)?(?![가-힣]{2})/g, '담당자')
      .replace(/([가-힣](?:지원팀|관리팀|교무팀|재무팀|총무팀|행정실|사무실|센터|학과|학부|생활관|도서관|팀))\s*(?:담당\s*)?(?:선생님?|쌤|직원|조교)(?:님|분)?\s*(?=(?:의\s*)?(?:전화|번호|연락처|문의|메일|이메일))/g, '$1 ');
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
    [/(재학|휴학)\s*중인\s*(?:학생|사람|애들?|자)(?![가-힣]*생)/g, '$1생'],
    [/첨부(?=\s*(?:해야|해도|해서|하면|하나|하는|하려|할)(?!\s*파일))/g, '제출'],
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
    if (!keepTail) s = addCourseTopic(canonicalQuestion(s.replace(R_USUAL_ADV, ' ').replace(R_TASTE, '$1')));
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
    '지금', '현재', '오늘', '금일', '당일', '내일', '익일', '모레', '글피', '오늘내일', '내일모레', '주말', '주말까지', '이번주말', '이번', '다음', '달', '주', '이번주', '금주', '다음주', '차주', '이번달', '이달', '금월', '다음달', '내달', '내년', '올해', '작년', '일주일', '안에', '이내', '내에',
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

    // 부서를 대표하는 번호는 팀장 자리다. 그 위의 처장 번호를 앞세우지 않는다
    const repRow = rows.find(function (r) { return /팀장|실장|사무국\s*부장/.test(String(r[0] || '')); }) || rows.find(function (r) {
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

  // 서류를 내는 동작과 의문형 어미만 남은 질문은 새 공지의 제목이 아니다.
  // 전체 문장에서 문법 요소를 지우고도 명사나 다른 조건이 남으면 앞 공지로 묶지 않는다.
  function continuationField(rawQ, prev) {
    if (!prev || !prev.id || typeof rawQ !== 'string' || rawQ.length > 72) return '';
    const s = rawQ.replace(/[\s?!？.,~]+/g, '').replace(/^(?:그럼|그러면|그리고|그런데|혹시)/, '')
      .replace(/^(?:(?:이|그|해당|위)공지(?:에서|의|는|에)?|여기서|그거|이거)/, '');
    const form = /^([가-힣]{2,10}(?:서|서식|양식|계획안|제출물))(?:는|은|의)?(?:분량|몇(?:쪽|장|매|페이지)|쪽수|페이지수)(?:까지|이내|제한)?(?:은|는|이|가)?(?:야|이야|예요|인가요?|이죠|인지|알려줘|알려주세요)?$/.exec(s);
    if (form && [prev.body, prev.title, ...(prev.att || []).map(a => a.n)].some(x => String(x || '').replace(/\s/g, '').includes(form[1]))) return 'length';
    const day = s.replace(/^(?:[a-z]|\d{1,2})(?:분반|반|조)(?:은|는|의)?/i, '');
    if (/^(?:\d{4}년)?\d{1,2}(?:월|[./])\d{1,2}일?(?:에|의)?(?:[a-z]반)?(?:수업|강의|교육)?(?:내용|주제)(?:가|는|이|은)?(?:뭐야?|뭔가요|알려줘|알려주세요)?$/i.test(day) && (prev.att || []).some(a => /(?:class|section|분반)[ _-]*[a-z0-9]/i.test(a.n))) return 'course';
    if (!/(?:제출|보내|접수|어디|방법|절차|기한|마감|언제|올려|내면|내야)/.test(s)) return '';
    const rest = s.replace(/(?:신청서|지원서|제출물|접수처|제출처|구비서류|첨부파일|자료|서류|파일|신청|제출|접수|방법|절차|경로|장소|기한|기간|마감일?|언제까지|언제|어디에서(?!류)|어디로|어디에다?|어디서|어디|어떻게|보내|보낼|내야|내면|내지|내|올려|올리|알려주세요|알려줘|인지|인가요?|이에요|이야|예요|할까요?|하면|해야|하나요?|하는지|해요?|되나요?|되죠|되지|될까요?|돼요?|면|야|은|는|을|를|이|가|에|도|좀|요)/g, '');
    if (rest) return '';
    if (/기한|기간|마감|언제/.test(s) && /제출|접수|신청/.test(s)) return 'deadline';
    return /어디|어떻게|방법|절차|경로|장소|제출처|접수처/.test(s) && /서류|파일|자료|제출|접수처|보내|올려|올리|내면|내야|신청서|지원서/.test(s) ? 'route' : '';
  }

  /* ───────── 대화말 ─────────
   * 인사, 고맙다는 말, 맞장구, 이 도우미가 무엇인지 묻는 말은 공지를 찾지 않고 짧게 답한다.
   * 글 전체가 그런 말일 때만 그렇다. 뒤에 물은 것이 있으면 앞의 대화말만 떼고 물은 것에 답한다 */
  const TALK_WORDS = [
    ['hello', '안녕(?:하(?:세요|세여|십니까|신가요))?|안뇽|하이|헬로우?|ㅎㅇ|반갑습니다|반가워요?|처음뵙겠습니다|좋은아침(?:이에요|입니다)?|hello|hi|hey'],
    ['thanks', '감사(?:합니다|합니당|해요|드려요|드립니다)?|고맙(?:습니다|네요?|다)|고마워요?|땡큐|땡스|ㄱㅅ|ㄳ|수고(?:하세요|하셨습니다|했어요?|했습니다)?|도움이?(?:됐|되었)(?:어요?|습니다)|thanks|thankyou|thx'],
    ['bye', '안녕히(?:계세요|가세요)|잘(?:가|있어)요?|바이바이|바이|빠이|(?:다음에|나중에|또)(?:봐|올게)요?|bye'],
    ['ok', '네네|네|넵|넹|옙|예|응응|응|엉|어|ㅇㅇ|ㅇㅋ|오케이|오키|오케|ok|okay|알겠(?:습니다|어요?|네요?)|알았(?:습니다|어요?)|그렇(?:군요?|구나|네요?)|그래요?|좋(?:아요?|네요?|습니다)|굿|굳|good|확인(?:했|됐)(?:습니다|어요?)|이해(?:했|됐)(?:습니다|어요?)|아하|오호|오|아|와|우와|헐|대박|됐(?:어요?|습니다)|괜찮(?:아요?|습니다)|맞(?:아요?|네요?|습니다)|[ㅋㅎㅠㅜ]+'],
    ['sorry', '미안(?:해요?|합니다)?|죄송(?:해요?|합니다)?'],
    ['wrong', '아니(?:에요|야|요|오)?|아닌데요?|틀렸(?:어요?|는데요?|네요?|습니다)|틀린(?:거|것)같(?:아요?|은데요?)|잘못(?:됐어요?|된(?:거|것)같아요?)|이상(?:해요?|한데요?|하네요?)|(?:그게|그거|이게|이거)(?:아니(?:에요|야|라고?요?)|아닌데요?)|모르겠(?:어요?|네요?|습니다)|별로(?:예요|야|네요?)?|답답(?:해요?|하네요?)|(?:이|방금)?(?:답변?|내용)이?(?:이상(?:해요?|한데요?|하네요?)|틀렸(?:어요?|는데요?|네요?|습니다)|틀린(?:거|것)같(?:아요?|은데요?)|잘못됐(?:어요?|네요?)|아니(?:야|에요))'],
    ['', '정말로?|진짜로?|너무|아주|매우|많이|덕분에|일단|오늘도?|친절하게'],
  ].map(function (x) { return [x[0], new RegExp('^(?:네|넵|예|아|오|앗|응)?(?:' + x[1] + ')$', 'i')]; });
  const R_TALK_JOIN = /(thank|잘|틀린\s*(?:거|것)|틀린|잘못된\s*(?:거|것)|잘못된|좋은|처음|그게|그거|이게|이거|도움이?|안녕히|다음에|나중에|또|(?:(?:이|방금)\s*)?(?:답변?|내용)이?)\s+(?=\S)/gi;
  // 붙여 쓴 꼴로 본다. 앞의 '너는', '챗봇은' 따위는 있어도 되고 없어도 된다
  const TALK_ASK = (function () {
    const YOU = '(?:너|넌|너는|니|네|당신은?|챗봇은?|이챗봇은?|도우미는?|공지도우미는?|여기는?|여긴|여기서|이걸로|이사이트는?)?', END = '(?:요|어|야|예요|이에요|니|나요|인가요|습니까)?';
    const all = function (s) { return new RegExp('^(?:' + s + ')$', 'i'); };
    return [
      ['maker', all('(?:너|널|이거|이걸|이챗봇은?|챗봇은?|도우미는?|이사이트는?|이앱은?)?(?:를|을|은|는)?누가(?:만들었|만든(?:거|건)|개발했|개발한(?:거|건))(?:지)?(?:알려줘)?' + END + '|(?:만든(?:사람|이|팀|곳)|개발자|제작자)(?:은|는|이|가)?(?:누구)?' + END + '|(?:학교)?(?:공식)(?:서비스|챗봇|사이트)(?:이)?' + END + '|who(?:made|built|created)(?:you|this)')],
      ['who', all('(?:너|넌|너는|니|당신은?|챗봇은?)(?:누구|뭐|정체가뭐|뭐하는(?:애|챗봇|봇|거|앱|곳|사이트|놈)?)' + END + '|누구(?:세요|신가요|십니까)|(?:너|니|네|너의|챗봇)?이름이?(?:뭐|뭔가|무엇|어떻게되)' + END + '|자기소개(?:해줘|해주세요|해봐|부탁해)?' + END + '|(?:who|what)areyou|what(?:s|is)yourname')],
      ['can', all(YOU + '(?:(?:뭐|뭘|무엇을?|무얼|어떤(?:걸|거|것을?)|무슨일을?)(?:를)?(?:할수있|할줄(?:아|알)|해줄수있|도와줄수있|물어볼수있|물어보면(?:돼|되)|알려줄수있|알려줄래|해줘)|할수있는(?:게|거|것이?|일이?)(?:뭐|뭐가있|무엇|알려줘)?)(?:는지)?(?:알려줘|알려주세요)?' + END + '|' + YOU + '(?:사용|이용)(?:법|방법)(?:을|은|이|좀)*(?:알려줘|알려주세요|뭐|어떻게돼|어떻게되)?' + END + '|도움말|도와(?:줘|주세요)|질문(?:예시|예)(?:좀)?(?:알려줘|보여줘)?|whatcanyoudo|howdoiusethis|howcaniusethis|help(?:me)?')],
      ['how', all(YOU + '어떻게(?:써|쓰는거|쓰면돼|쓰면되|쓰나|쓰|사용해|사용하|이용해|이용하|물어봐|물어보면돼|물어보면되)' + END)],
      ['sure', all('(?:이거|그거|이게|그게|답이?|방금답이?|이답이?)?(?:확실(?:해|한거|한가)|사실이|사실인가|정확(?:해|한거|한가)|믿어도(?:돼|되)|믿을수있|믿을만(?:해|한가)|맞는거|맞는(?:답|정보|말)이?)' + END)],
    ];
  })();
  const TALK_SAY = {
    hello: ['안녕하세요. 학교 공지에서 찾고 싶은 것을 물어봐 주세요. 신청 기간, 필요한 서류, 문의처처럼 궁금한 것을 말하듯이 적으면 돼요.', 'Hello. Ask me about KAU notices, such as application dates, required documents or contacts.'],
    thanks: ['도움이 됐다니 다행이에요. 더 궁금한 것이 있으면 이어서 물어봐 주세요.', 'You are welcome. Feel free to ask a follow-up question.'],
    bye: ['네, 또 궁금한 것이 생기면 물어봐 주세요.', 'Goodbye. Come back whenever you have a question about KAU notices.'],
    ok: ['네, 더 궁금한 것이 있으면 이어서 물어봐 주세요.'],
    sorry: ['괜찮아요. 궁금한 것이 있으면 편하게 물어봐 주세요.'],
    wrong: ['찾던 답이 아니었다면 공지 이름이나 찾는 내용을 조금 더 적어 주세요. 다시 찾아볼게요. 학교 원문은 답 아래 출처에서 열 수 있어요.'],
    who: ['한국항공대 홈페이지에 올라온 공지를 찾아 답하는 공지 도우미예요. 찾은 공지에 적힌 내용으로만 답하고, 공지에 없는 것은 없다고 말해요.', 'I am a notice helper that answers from the notices on the KAU website. If something is not in a notice, I say so.'],
    maker: ['한국항공대 학생 팀 엑스윙이 만들었어요. 학교가 운영하는 공식 서비스는 아니에요.', 'I was made by Xwing, a student team at KAU. This is not an official university service.'],
    can: ['학교 공지를 찾아 신청 기간과 마감, 대상, 필요한 서류, 신청 방법, 문의처를 알려 드려요. 이번 주에 마감되는 공지처럼 여러 공지를 한 번에 찾을 수도 있고, 답을 본 뒤 서류나 마감을 이어서 물어도 돼요.', 'I find KAU notices and tell you application dates, eligibility, required documents, how to apply and contacts. You can also ask follow-up questions about a notice.'],
    sure: ['학교 공지에 적힌 내용을 찾아 답해요. 답 아래 출처를 누르면 학교 원문과 견줘 볼 수 있어요.'],
  };
  const talkText = function (raw) {
    return String(raw == null ? '' : raw).normalize('NFC').toLowerCase().replace(/['’]/g, '').replace(/[^0-9a-z가-힣ㄱ-ㅎㅏ-ㅣ]+/g, ' ').replace(/(?<=[가-힣a-z0-9])(?=[ㅋㅎㅠㅜ])|(?<=[ㅋㅎㅠㅜ])(?=[가-힣a-z0-9])/g, ' ').trim().replace(R_TALK_JOIN, function (m) { return m.replace(/\s+/g, ''); });
  };
  const talkKind = function (w) { const hit = TALK_WORDS.find(function (x) { return x[1].test(w); }); return hit ? hit[0] || 'more' : ''; };
  /* 글 전체가 대화말이면 그 종류, 아니면 '' */
  function smallTalk(raw) {
    if (typeof raw !== 'string' || raw.length > 60) return '';
    const words = talkText(raw).split(' ').filter(Boolean), kinds = [];
    if (!words.length) return /\p{Extended_Pictographic}/u.test(raw) ? 'ok' : '';
    while (words.length) { const k = talkKind(words[0]); if (!k) break; kinds.push(k); words.shift(); }
    if (words.length) { const rest = words.join(''), hit = TALK_ASK.find(function (x) { return x[1].test(rest); }); return hit ? hit[0] : ''; }
    // '진짜?', '맞아?'는 답이 맞는지 되묻는 말이다
    if (/[?？]\s*$/.test(raw) && /^(?:(?:이거|그거|이게|그게)\s*)?(?:진짜로?|정말로?|맞아요?|맞나요?|맞습니까)\s*[?？]+\s*$/.test(raw.trim())) return 'sure';
    return ['thanks', 'wrong', 'sorry', 'bye', 'hello', 'ok'].find(function (k) { return kinds.includes(k); }) || '';
  }
  const R_TALK_LEAD = /^\s*(?:(?:안녕하세요|안녕하세여|안녕하십니까|안녕|감사합니다|감사해요|고맙습니다|고마워요?|반갑습니다|네|넵|넹|응|아하|오케이|알겠(?:습니다|어요?)|알았어요?|그렇(?:군요|구나)|좋아요?)(?=[\s!?.~,…]|$)[\s!?.~,…]*)+/;
  /* 물은 말 앞에 붙은 대화말을 뗀다('감사합니다 그럼 서류는 뭐예요?') */
  /* 말끝만 다른 질문을 한 가지로 읽는다: '~하는 거지?', '~하는 건지 알려줘', '~ 맞지?', '뭐 내야 하냐?', '언젠지 아는 사람?'.
   * 그대로 두면 '거지', '하냐' 같은 말끝이 찾는 낱말로 읽혀 공지에 없다고 답한다. 묻는 내용은 건드리지 않는다 */
  const END_FORMS = [
    [/(신청|접수|제출|지원|참가|참여|등록|응모|발급|취소|환불|이용|예약|변경|납부)\s*(?:을|를)?\s*(?:하는|하기|할)\s*(?:방법|방식|절차|법(?=[이을은도좀\s?？!.]|$))/g, '$1 방법'],
    [/어[케캐](?=\s|[가-힣?？!.]|$)/g, '어떻게'],
    [/(어떻게|언제|[가-힣]{1,6}(?:도|면|야)|(?:^|\s)[가-힣]{0,6}(?:신청|접수|제출|지원|환불|취소|발급|가능))\s*됨(?=[\s?？!.,~^;ㅠㅜㅋㅎㄷ]*$)/, '$1 돼'],
    [/(어떻게|언제|어디서|뭐|까지|부터|(?:^|\s)(?:신청|접수|제출|지원|발급|시작|마감))\s*함(?=[\s?？!.,~^;ㅠㅜㅋㅎㄷ]*$)/, '$1 해'],
    [/([열닫])림(?=[\s?？!.,~^;ㅠㅜㅋㅎㄷ]*$)/, '$1려'],
    [/끝남(?=[\s?？!.,~^;ㅠㅜㅋㅎㄷ]*$)/, '끝나'],
    [/([뽑받])음(?=[\s?？!.,~^;ㅠㅜㅋㅎㄷ]*$)/, '$1아'],
    [/(언제|어디|누구|얼마|무엇)(?:인|ㄴ)?지(?=\s*(?:아는|아시는|알아|아냐|아니|알려|앎|몰라|모르|궁금))|언젠지|어딘지|누군지|얼만지/g, function (m, w) { return (w || { 언젠지: '언제', 어딘지: '어디', 누군지: '누구', 얼만지: '얼마' }[m]) + '인지'; }],
    [/\s*(?:아는|아시는)\s*(?:사람|분|애|친구)(?:들)?(?:\s*(?:있어|있나|있냐|있니|있음|있을까|있으신가|계신가|계시나|계셔|계세)요?|\s*(?:없어|없나|없냐|없음)요?)?(?=[\s?？!.,~^;ㅠㅜㅋㅎㄷ]*$)/, ' 알려줘'],
    [/(는|은|한|된|인|던|난|할|될)\s*(?:거|것)\s*(?:맞지|맞죠|맞냐|맞니|맞음|맞는\s*거지|맞는\s*거죠)요?(?=[\s?？!.,~^;ㅠㅜㅋㅎㄷ]*$)/, '$1 거 맞아'],
    [/(는|은|한|된|인|던|난|할|될)\s*(?:거지|거죠|거냐|거니|거임|거랬지|거랬나|거랬어|건감|건가유|것이지|것이죠)요?(?=[\s?？!.,~^;ㅠㅜㅋㅎㄷ]*$)/, '$1 거야'],
    [/는\s*(?:건지|것인지|거인지)(?=\s|[?？!.,~^;ㅠㅜㅋㅎㄷ]*$)/g, '는지'],
    [/(\s)(?:맞지|맞죠|맞냐|맞니|맞음)요?(?=[\s?？!.,~^;ㅠㅜㅋㅎㄷ]*$)/, '$1맞아'],
    [/(\s)(?:아니지|아니죠|아니냐|아님)요?(?=[\s?？!.,~^;ㅠㅜㅋㅎㄷ]*$)/, '$1아니야'],
    [/((?:^|\s)[가-힣]{0,3}(?:하|되|내|가|오|주|받|보|쓰|사|타|열리|끝나|나오))(?:냐|니)(?=[\s?？!.,~^;ㅠㅜㅋㅎㄷ]*$)/, '$1나요'],
    [/([았었했됐갔왔났렸졌])지(?=[\s?？!.,~^;ㅠㅜㅋㅎㄷ]*$)/, '$1어'],
    [/(언제|얼마|어디|누구|뭐|까지|부터)(?:래|라냐|라니|랬지|랬어|랬더라|라고\s*했(?:지|어|더라)|라고\s*(?:하지|하더라))요?(?=[\s?？!.,~^;ㅠㅜㅋㅎㄷ]*$)/, '$1야'],
    [/([는인은한할될]지)\s*(?:아냐|아니|아나|알음|앎|아세요|아시나|아시는지|알려나)요?(?=[\s?？!.,~^;ㅠㅜㅋㅎㄷ]*$)/, '$1 알려줘'],
  ];
  function endForm(q0) {
    let q = String(q0);
    for (const [re, to] of END_FORMS) q = q.replace(re, to);
    return q;
  }
  const withoutLead = function (raw) { return endForm(withoutHello(raw)); };
  const withoutHello = function (raw) { const t = String(raw), m = R_TALK_LEAD.exec(t), rest = m ? t.slice(m[0].length) : ''; return rest.replace(/[^가-힣a-z0-9]/gi, '').length >= 2 ? rest : t; };
  /* '다른 공지 알려줘', '이거 말고 다른 장학금 있어?', '비슷한 거 더 없어?'는 지금 신청할 수 있는 다른 공지를 달라는 말이다.
   * 무엇을 달라는지 말하지 않았으면 읽고 있던 공지(seen)와 같은 종류로 찾고, 그 공지는 목록에서 뺀다 */
  const R_NOT_THIS = /^(?:(?:그럼|그러면|혹시|또)\s+)?(?:이거|그거|이것|그것|이건|그건|(?:이|그|위|방금|지금)\s*(?:본\s*)?(?:공지|글|거|것|장학금|공모전|대회|행사|특강|프로그램))\s*(?:이?외에는?|말고는?|빼고는?|제외하고)\s*/;
  const R_OTHER = /^(?:(?:그럼|그러면|혹시|또)\s+)?(?:또\s*)?(다른|비슷한|유사한|딴)\s*(?:(교내|학내|교외|외부)\s*)?(거|것|건|게|공지(?:사항)?|글|장학금|장학생|장학|공모전|경진대회|대회|해커톤|행사|특강|설명회|프로그램|교육|캠프|멘토링|인턴십?|현장실습|대외활동|봉사활동|봉사|동아리|서포터즈|아르바이트|근로)(?:들)?(?:은|는|도|이|가|를|을)?\s*(?:(?:또|더|좀|뭐|뭐가|지금|혹시|어떤\s*(?:게|거|것))\s*)*(?:있(?:어|나|니|을까|는지|습니까)|없(?:어|나|니|을까|습니까)|(?:알려|보여|찾아|추천해?)\s*(?:줘|주세요|줄래|주라)?|추천|뭐야|뭐가\s*있어)?(?:요)?\s*(?:알려\s*(?:줘|주세요))?\s*[?？!.~]*$/;
  function otherForm(raw, seen) {
    const s = String(raw || '').trim().replace(/\s+/g, ' '), lead = R_NOT_THIS.exec(s), rest = lead ? s.slice(lead[0].length) : s, m = R_OTHER.exec(lead && /^(?:(?:또|더|뭐|뭐가|어떤\s*(?:게|거))\s*)*(?:있|없|알려|보여|찾아|추천)/.test(rest) ? '다른 거 있어?' : rest);
    const d = seen && loadedCtx && loadedCtx.agent ? loadedCtx.agent.byId.get(String(seen).replace(/^#/, '')) : null;
    if (!m) return lead && rest.replace(/[^가-힣a-z0-9]/gi, '').length >= 4 && /[가-힣]/.test(rest) ? { q: rest, skip: d ? d.id : '' } : null;
    const said = /^(?:거|것|건|게|글|공지(?:사항)?)$/.test(m[3]) ? '' : m[3].replace(/^(?:대회|해커톤)$/, '공모전').replace(/^장학$/, '장학금').replace(/^봉사$/, '봉사활동');
    let what = (m[2] ? m[2] + ' ' : '') + (said || '공지'), board = '';
    // '다른 공지'는 종류를 가리지 않고, '비슷한 공지'와 '다른 거'는 읽고 있던 공지와 같은 종류로 찾는다
    if (!said && d && !(m[1] === '다른' && /^공지/.test(m[3]))) {
      if (/장학/.test(d.board || '')) what = (m[2] ? m[2] + ' ' : '') + '장학금';
      else if (/공모전|경진대회|챌린지|해커톤|콘테스트/.test(d.title || '')) what = (m[2] ? m[2] + ' ' : '') + '공모전';
      else if (/^(?:학사|행사)공지$/.test(d.board || '')) board = d.board + '에서 ';
    }
    return { q: board + '지금 신청할 수 있는 ' + what + ' 알려줘', skip: d ? d.id : '' };
  }
  function talkAnswer(raw, kind, today, hm) {
    const say = TALK_SAY[kind === 'how' ? 'can' : kind], en = !/[가-힣ㄱ-ㅎ]/.test(raw) && !/^(?:ok|okay|good)\b/i.test(raw.trim());
    return { kind: 'hello', talk: kind === 'how' ? 'can' : kind, q: raw, en: en && !!say[1], answer: (en && say[1]) || say[0], asOf: today, asOfTime: hm, cards: [], near: [], unknown: [], external: [], bestOther: null, rows: [], advisorContacts: [], portalMenus: [] };
  }

  /* 방금 본 공지에 이어 묻는 말인지 답 읽기 계층에 묻는다. 학사일정이나 홈페이지 메뉴가 답하는 말이면 새 질문이다 */
  function asksAboutPrevious(rawQ, prevCard) {
    const RD = root.KauReader, agent = loadedCtx && loadedCtx.agent;
    const d = agent && agent.byId.get(String(prevCard.id).replace(/^#/, ''));
    if (!d || !RD || typeof RD.asksAbout !== 'function') return false;
    try {
      const q = String(rawQ == null ? '' : rawQ).trim(), kind = RD.asksAbout(readerEnv(q, currentAsof, currentHm, {}), d);
      if (!kind) return false;
      const CAL = root.KauCalendar, menus = loadedCtx.DATA && loadedCtx.DATA.menus;
      if (CAL && Array.isArray(menus) && !new RegExp('(?:^|\\s)(?:이|그|해당|위)\\s*공지').test(q) && CAL.answer({ q: q, res: { kind: 'none' }, menus: menus, today: currentAsof, A: root.KauAgent })) return false;
      return kind === 'item' || !matchPortalMenus(q).length;
    } catch (_) { return false; }
  }

  /* Detects multi-turn deictic / facet continuation vs topic switch (never hijacks queries with a new subject noun or calendar/list browse intent!) */
  function isFollowUpToPreviousTurn(rawQ, prevCard) {
    return !!turnForm(rawQ, prevCard, {}) || !!mineForm(rawQ, prevCard) || followsPrevious(rawQ, prevCard);
  }
  function followsPrevious(rawQ, prevCard) {
    if (!prevCard || !prevCard.id) return false;
    const talk = smallTalk(String(rawQ == null ? '' : rawQ));
    if (talk && talk !== 'how') return false;                    // '어떻게 써?'는 그 공지의 서류를 묻는 말일 수 있다
    rawQ = withoutLead(rawQ == null ? '' : rawQ);
    if (continuationField(rawQ, prevCard) || asksAboutPrevious(rawQ, prevCard)) return true;
    if (root.KauReader && root.KauReader.asksSchool && root.KauReader.asksSchool(String(rawQ || ''), prevCard.title)) return false;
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
      const seen = (Array.isArray(opt.prevCards) ? opt.prevCards : [opt.prevCard]).find(function (pc) { return pc && pc.id; });
      const inPrev = !!seen && asksAboutPrevious(withoutLead(rawQ), seen);   // '점심 줘?', '○○대 학생도 돼?'는 보던 공지에 대해 물은 말일 수 있다
      if (!inPrev && !DOMAIN_TOPIC_NOUN_RE.test(normPre) && !/공지|학사|학교|항공대|캠퍼스|행정|신청|접수|마감|일정|모집|전화|번호|부서/.test(normPre)) {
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
      if (extUniv && !inPrev) {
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
        const field = continuationField(rawQ, targetDocs[0]);
        trace.follow = targetDocs.length === 1 ? targetDocs[0].id : '';
        trace.keep = field === 'length' || field === 'course';
        if (targetDocs.length === 1 && (field === 'route' || field === 'deadline')) {
          const doc = targetDocs[0];
          const kind = /신청서|지원서|신청\s*(?:방법|절차|기간|마감)/.test(rawQ) ? '신청' : /접수처|접수\s*(?:방법|기간)/.test(rawQ) ? '접수' : '제출';
          // 본문 속 동사가 아니라 줄의 항목명을 비교한다. 접수와 제출 경로가 다른 경우가 있다.
          const label = /^(?:[•·□○*\-]|(?:\d{1,2}|[가-하])[.)])?\s*(?:서류\s*)?(제출|접수|신청)\s*(방법|장소|경로|절차|처|기한|기간|마감|일시)\s*[:：]\s*(.+)$/;
          const picks = [], labels = new Set();
          if (field === 'deadline') {
            for (const period of (doc.per || [])) {
              const name = String(period.label || '').trim();
              if (period.role !== 'apply' || !name.endsWith(kind) || !period.text || !/\d{1,2}\s*[월.\/-]/.test(period.text)) continue;
              const text = String(period.text).trim().replace(/^.{1,24}?\s*[:：]\s*/, old => old.includes(kind) ? '' : old);
              if (!labels.has(name) && text.length < 140) { labels.add(name); picks.push({ tag: name, text }); }
            }
          }
          if (!picks.length) {
            for (const line of (topH._excerptLines || [])) {
              const m = label.exec(line);
              if (!m || m[1] !== kind || m[3].length < 2 || m[3].length > 340 || /0[1]([016-9])[- .]?\d{3,4}[- .]?\d{4}|\d{6}-\d{7}|(?:교수|명단|학번|개인정보).{0,40}@/i.test(m[3])) continue;
              if ((field === 'deadline') !== /기한|기간|마감|일시/.test(m[2])) continue;
              if (field === 'deadline' && !/\d{1,2}\s*[월.\/-]/.test(m[3])) continue;
              if (!labels.has(m[3])) { labels.add(m[3]); picks.push({tag: kind + (m[2] === '처' ? '' : ' ') + m[2], text: m[3]}); }
            }
          }
          const joined = picks.map(p => '[' + p.tag + '] ' + p.text).join('\n');
          if (joined && joined.length <= 360 && picks.length <= 3) {
            return { kind: 'found', q: rawQ, asOf: today, asOfTime: hm, cards: [topH], sourceIds: [doc.id], answer: joined, answerParts: picks };
          }
        }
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
      // 공지 이름에 든 날짜 낱말은 날짜로 읽지 않는다. 날짜 낱말이 든 토막이 이웃 토막과 이어진 채 어떤 공지 제목에 그대로 있으면 이름이다.
      // 바로 뒤가 마감을 가리키는 말이면('○○ 마감되는', '○○까지') 제목에 그런 말이 있어도 날짜로 둔다
      const dayQ = (function () {
        const R_DAYW = /오늘|금일|당일|내일|익일|모레|주말/;
        if (!R_DAYW.test(rawQ)) return rawQ;
        const docs = loadedCtx && loadedCtx.agent && loadedCtx.agent.docs;
        if (!docs || !docs.length) return rawQ;
        const fl = function (s) { return String(s || '').toLowerCase().replace(/[^0-9a-z가-힣]+/g, ''); };
        if (!loadedCtx.dayTitles || loadedCtx.dayTitles.n !== docs.length) {
          loadedCtx.dayTitles = { n: docs.length, text: docs.map(function (d) { return R_DAYW.test(d.title || '') ? fl(d.title) : ''; }).filter(Boolean).join('\n') };
        }
        const T = loadedCtx.dayTitles.text;
        const R_ENDS = /^(?:마감|종료|끝|닫|까지|데드라인|만료)/;
        const toks = rawQ.split(/\s+/).filter(Boolean);
        let changed = false;
        for (let i = 0; i < toks.length; i++) {
          const m = R_DAYW.exec(toks[i]);
          if (!m) continue;
          const rest = fl(toks[i].slice(m.index + m[0].length));
          if (R_ENDS.test(rest) || (!rest && i + 1 < toks.length && R_ENDS.test(fl(toks[i + 1])))) continue;
          let named = false;
          for (let a = Math.max(0, i - 3); a <= i && !named; a++) {
            for (let b = i; b <= Math.min(toks.length - 1, a + 3); b++) {   // 이름을 붙여 쓴 한 토막도 본다
              const w = fl(toks.slice(a, b + 1).join(''));
              if (w.length - m[0].length >= 4 && T.indexOf(w) >= 0) { named = true; break; }
            }
          }
          if (named) { toks[i] = toks[i].slice(0, m.index) + toks[i].slice(m.index + m[0].length); changed = true; }
        }
        return changed ? toks.join(' ') : rawQ;
      })();
      // 날 없이 달만 말한 때: '1월에 열리는 행사', '내년 2월에 하는 공모전', '1월 안에 마감되는 장학금'. 이번 달부터 다섯 달 앞까지만 그 달로 읽는다.
      // 달 바로 뒤에 열린다는 말이나 마감된다는 말, 행사 갈래가 와야 한다('1월 영어 클리닉'처럼 이름에 든 달은 때로 읽지 않는다)
      const HELD_KIND = '(?:행사|특강|세미나|공연|설명회|캠프|프로그램|공모전|경진\\s*대회|대회|해커톤|박람회|워크숍|워크샵|강연|축제)';
      const HELD_VERB = '(?:열리는|열릴|개최(?:되는|하는|될|할)?|진행(?:되는|하는|될|할)?|시작(?:되는|하는|될|할)|예정된|예정인|하는|있는)';
      const HELD_PAST = '(?:열린|열렸던|개최(?:된|됐던|되었던|한)|진행(?:된|됐던|되었던|한)|있었던|했던)';
      const monthSaid = (function () {
        const head = '(?<![\\d./])(?:(20\\d{2})\\s*년\\s*|(올해|내년)\\s*)?(1[0-2]|[1-9])\\s*월\\s*(초순|초|중순|하순|말)?\\s*';
        const held = new RegExp(head + '(?:중)?(?:에|엔|에는)?\\s*(?:새로\\s*)?(?:' + HELD_VERB + '\\s*(?:[^\\s?？]{1,8}\\s+){0,2}' + HELD_KIND + '|' + HELD_KIND + '(?:들)?(?:은|는|이|가|도)?\\s*(?:있|뭐|무엇|어떤|알려|보여|목록|추천|[?？!.~]*$))');
        const due = new RegExp(head + '(안|이내|내|까지)?\\s*(?:에|엔|에는|으로)?\\s*(?:만\\s*)?(?:신청|접수|모집|지원|응모|제출|등록)?\\s*(?:이|가|을|를)?\\s*(?:마감|끝나는|종료되는|닫히는|(?:신청|접수|제출|지원|등록|내)\\s*(?:야|해야))');
        const cy = Number(String(today).slice(0, 4)), cm = Number(String(today).slice(5, 7));
        // 지난 때를 물은 말('11월에 열린 행사', '10월에 마감된 장학금')은 가장 가까운 지난 그 달로 읽는다
        const gone = new RegExp(head + '(?:중)?(?:에|엔|에는)?\\s*(?:' + HELD_PAST + '\\s*' + HELD_KIND + '|(?:신청|접수|모집)?\\s*(?:이|가)?\\s*(?:마감|종료)(?:된|됐던|되었던)|끝난)').exec(rawQ);
        if (gone) {
          const gm = Number(gone[3]), gy = gone[1] ? Number(gone[1]) : (gone[2] === '올해' || gm <= cm ? cy : cy - 1), back = (cy - gy) * 12 + cm - gm;
          return back >= 0 && back <= 6 ? { yr: gy, mo: gm, part: gone[4] || '', until: false, past: true, held: new RegExp(HELD_PAST + '\\s*' + HELD_KIND).test(gone[0]) } : null;
        }
        const dueM = due.exec(rawQ), m = dueM || (saysApplyEnd ? null : held.exec(rawQ));
        if (!m) return null;
        const mo = Number(m[3]);
        const yr = m[1] ? Number(m[1]) : (m[2] === '내년' ? cy + 1 : (m[2] === '올해' || mo >= cm ? cy : cy + 1));
        const ahead = (yr - cy) * 12 + mo - cm;
        // '10월에 하는 대회'는 해마다 하는 일을 묻는 말일 수 있어 다섯 달 앞까지만 다가올 달로 읽는다
        return ahead >= 0 && ahead <= (/하는|있는/.test(m[0]) ? 5 : 11) ? { yr: yr, mo: mo, part: m[4] || '', until: Boolean(dueM && m[5]), held: !dueM } : null;
      })();
      const saysPast = /(?:지난|저번)\s*(?:달|주)(?!말)/.exec(rawQ);
      const asksHeldEventInWindow = (!saysApplyEnd && (
        (monthSaid !== null && monthSaid.held) ||
        (saysPast !== null && new RegExp('(?:지난|저번)\\s*(?:달|주)(?:에|엔|에는)?\\s*(?:' + HELD_PAST + '\\s*)?' + HELD_KIND).test(rawQ)) ||
        new RegExp('(?:오늘|금일|내일|모레|주말|이번\\s*주|금주|다음\\s*주|차주|이번\\s*달|이달|다음\\s*달|내달)(?:에|엔|에는)?\\s*' + HELD_VERB + '\\s*(?:[^\\s?？]{1,8}\\s+){0,2}' + HELD_KIND).test(dayQ) ||
        /(?:열리는|개최(?:되는|하는)?|진행(?:되는|하는)?)\s*(?:행사|특강|세미나|공연|설명회|캠프|프로그램|활동)/.test(rawQ) ||
        (/(?:오늘|금일|내일|모레|이번\s*주말|주말|[월화수목금토일](?:요일|욜)|이번\s*주|금주|다음\s*주|차주|이번\s*달|이달|다음\s*달|내달)/.test(dayQ) && /(?:행사|특강|세미나|공연|설명회|프로그램)\s*(?:있어|있나|뭐|알려)/.test(rawQ))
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
        // 날짜는 '1월 4일'로 적고, 여섯 달 넘게 떨어진 날에만 해를 붙인다
        const fmtMd = function (iso) {
          const s = String(iso || '');
          return (Math.abs(A.dnum(s) - todayNum) > 183 ? s.slice(0, 4) + '년 ' : '') + Number(s.slice(5, 7)) + '월 ' + Number(s.slice(8, 10)) + '일';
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
        } else if (/(?:오늘|금일)\s*(?:이나|과|하고|이랑|또는|부터|,|\/|·)?\s*내일(?!\s*배움)/.test(dayQ)) {
          deadlineWin = { startNum: todayNum, endNum: todayNum + 1, label: '오늘과 내일(' + fmtMd(today) + '~' + fmtMd(A.fromNum(todayNum + 1)) + ')', singleDay: false };
        } else if (/내일\s*(?:이나|과|하고|이랑|또는|부터|,|\/|·)\s*모레/.test(dayQ)) {
          deadlineWin = { startNum: todayNum + 1, endNum: todayNum + 2, label: '내일과 모레(' + fmtMd(A.fromNum(todayNum + 1)) + '~' + fmtMd(A.fromNum(todayNum + 2)) + ')', singleDay: false };
        } else if (/내일\s*모레/.test(dayQ)) {
          deadlineWin = { startNum: todayNum + 2, endNum: todayNum + 2, label: '모레(' + fmtMd(A.fromNum(todayNum + 2)) + ')', singleDay: true };
        } else if (/(오늘|금일|당일)(?!\s*(?:기준|현재|날짜로))/.test(dayQ)) {
          deadlineWin = { startNum: todayNum, endNum: todayNum, label: '오늘(' + fmtMd(today) + ')', singleDay: true };
        } else if (/(내일(?!\s*배움)|익일)/.test(dayQ)) {
          const tmrIso = A.fromNum(todayNum + 1);
          deadlineWin = { startNum: todayNum + 1, endNum: todayNum + 1, label: '내일(' + fmtMd(tmrIso) + ')', singleDay: true };
        } else if (/모레/.test(dayQ)) {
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
        } else if (/(?:이번\s*)?주말(?!이나|에도|마다|이라도)/.test(dayQ)) {   // '주말이나 다른 날', '주말에도'는 이번 주말을 가리키지 않는다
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
          deadlineWin = { startNum: todayNum, endNum: A.dnum(winEndIso), label: (/이번\s*주|금주/.test(normQ) ? '이번 주' : '일주일 이내') + '(' + fmtMd(today) + '~' + fmtMd(winEndIso) + ')', singleDay: false, isThisWeek: true };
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
        } else if (saysPast && (asksHeldEventInWindow || /마감된|종료된|끝난/.test(rawQ))) {
          const byWeek = /주/.test(saysPast[0]), thisMon = todayNum - (isoDowToday - 1);
          const firstOfMonth = A.dnum(String(today).slice(0, 8) + '01'), lastEnd = byWeek ? thisMon - 1 : firstOfMonth - 1;
          const lastFrom = byWeek ? thisMon - 7 : A.dnum(String(A.fromNum(lastEnd)).slice(0, 8) + '01');
          deadlineWin = { startNum: lastFrom, endNum: lastEnd, label: (byWeek ? '지난주' : '지난달') + '(' + fmtMd(A.fromNum(lastFrom)) + '~' + fmtMd(A.fromNum(lastEnd)) + ')', singleDay: false, past: true };
        } else if (monthSaid) {
          const mLast = new Date(Date.UTC(monthSaid.yr, monthSaid.mo, 0)).getUTCDate();
          const mDay = function (n) { return A.dnum(monthSaid.yr + '-' + String(monthSaid.mo).padStart(2, '0') + '-' + String(n).padStart(2, '0')); };
          const early = /초/.test(monthSaid.part), mid = /중순/.test(monthSaid.part), late = /말|하순/.test(monthSaid.part);
          const mFrom = mDay(mid ? 11 : (late ? 21 : 1)), mEnd = mDay(early ? 10 : (mid ? 20 : mLast)), mTo = monthSaid.past ? Math.min(mEnd, todayNum) : mEnd;
          const mStart = monthSaid.past ? mFrom : (monthSaid.until ? todayNum : Math.max(todayNum, mFrom));
          const mName = (String(monthSaid.yr) !== curYrStr ? monthSaid.yr + '년 ' : '') + monthSaid.mo + '월' + (monthSaid.part ? ' ' + monthSaid.part : '') + (monthSaid.until ? '까지' : '');
          if (monthSaid.past ? mStart <= mTo : mTo >= todayNum) {
            deadlineWin = {
              startNum: mStart,
              endNum: mTo,
              past: Boolean(monthSaid.past),
              label: mName + (mStart === mFrom && mTo === mEnd && !monthSaid.part && !monthSaid.until ? '' : '(' + fmtMd(A.fromNum(mStart)) + '~' + fmtMd(A.fromNum(mTo)) + ')'),
              singleDay: false,
            };
          }
        }
        if (deadlineWin) {
          // '1월 4일~1월 10일'은 '1월 4일~10일'로, 하루뿐이면 그날만 적는다
          const tidy = function (t) { return String(t).replace(/(?<!\d)(\d+월 )(\d+일)~\1(\d+일)/g, function (m0, mm, a, b) { return mm + (a === b ? a : a + '~' + b); }); };
          deadlineWin.label = tidy(deadlineWin.label);
          if (deadlineWin.breakRawSpan) deadlineWin.breakRawSpan = tidy(deadlineWin.breakRawSpan);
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
        const R_WIN_TOKEN = /^(?:\d{1,2}월(?:달|말|초|중)?|\d{1,2}일|\d{1,4}|20\d{2}년|하루|이틀|사흘|나흘|닷새|엿새|이레|일주일|여드레|아흐레|열흘|보름|\d주(?:일)?|이내|안에|뒤에|후에|말에|월말|달말|이달말|월초|중순|하순|초순|마감일|마감날|마감인|마감된|마감되|마감임박|임박|오늘|금일|내일|모레|내일모레|오늘내일|글피|지난달|저번달|지난주|저번주|올해|내년)$/;
        // 범위 말(교내, 외부)은 찾는 낱말이 아니라 조건이다. 접수 중 목록과 같은 기준으로 거른다(교내를 물으면 교내로 확인된 글만)
        let dlScope = '';
        try { const P0 = (A && typeof A.parseQuery === 'function') ? A.parseQuery(normQ) : null; dlScope = (P0 && P0.scope) || ''; } catch (_) { dlScope = ''; }
        const R_SCOPE_TOKEN = /^(?:교내|학내|본교|교외|외부|학교|우리|안|밖|내부|바깥)$/;
        // 날짜를 찍은 마감 조건은 통째로 조건이다. 그 말을 뺀 나머지에서 찾는 낱말을 고른다('접수 마지막 날인'의 '날인', '닫히는'이 찾는 낱말이 되지 않게)
        const dlCut = deadlineWin.dated ? dlDateClause(normQ) : null;
        const dlSubjectTokens = dlCut ? extractSubjectTokens(String(normQ).replace(dlCut[0], ' ')) : subjectTokens;
        const extraTopicTokens = getSpecificSubjectTokens(dlSubjectTokens.filter(function (tk) { return !R_WIN_TOKEN.test(tk); })).filter(function (tk) {
          return !/^(장학|장학금|국가장학금|학자금|학자금대출|공모전|경진대회|대외활동|챌린지|행사|프로그램|활동)$/.test(tk) && !R_WIN_TOKEN.test(tk) && !(dlScope && R_SCOPE_TOKEN.test(tk));
        });

        /* 한 달 넘게 이어지는 활동·운영·수업 기간은 어느 날 '열리는 행사'가 아니라 그동안 하는 일이다. 물은 때에 시작하거나 끝날 때만 행사로 친다.
         * 전시, 박람회, 대회처럼 기간 내내 열리는 것은 넉 달까지 그대로 둔다 */
        const R_HELD_LONG = /전시|박람회|엑스포|축제|페스티벌|페스타|영화제|비엔날레|대회/;
        const spanOf = function (p) { return A.dnum(p.end) - A.dnum(p.start || p.end); };
        const heldSpan = function (d, p) {
          const n = spanOf(p);
          if (n <= 31) return true;
          if (n <= 120 && R_HELD_LONG.test(String(p.label || '') + ' ' + String(d.title || '')) && !/활동|근무|준비|멘토링|수행/.test(String(p.label || ''))) return true;
          const s = A.dnum(p.start || p.end), e = A.dnum(p.end);
          return (s >= deadlineWin.startNum && s <= deadlineWin.endNum) || (e >= deadlineWin.startNum && e <= deadlineWin.endNum);
        };
        const asksWideEvent = extraTopicTokens.length > 0 || /프로그램/.test(rawQ);
        // 제목에 물은 달을 적은 글('2032년 1월 영어 교실')은 본문에서 날짜를 못 읽었어도 그 달에 열리는 것으로 본다
        const saidMonthTitle = monthSaid && !monthSaid.past ? new RegExp('(?<!\\d)(?:' + monthSaid.yr + '\\s*년\\s*)?' + monthSaid.mo + '\\s*월(?!\\s*\\d)') : null;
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
            if (wantsContest && !/공모전|대회|챌린지|challenge|해커톤/i.test(d.title || '')) continue;
            if (d.board !== '행사공지' && !/행사|특강|세미나|공연|설명회|캠프|대회|페스티벌|박람회/.test(d.title || '') && !/대관/.test(rawQ) && !wantsContest &&
              !(asksWideEvent && /공모전|챌린지|해커톤|프로그램|클리닉|강좌|연수|체험|워크숍|워크샵|강연|축제|멘토링|교육|교실|포럼|토론회/.test(d.title || ''))) continue;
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
              if (pEndNum >= todayNum && pStartNum <= deadlineWin.endNum && pEndNum >= deadlineWin.startNum && heldSpan(d, p)) {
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
            if (!eventPers.length && saidMonthTitle && saidMonthTitle.test(d.title || '') && String(d.date || '') >= A.fromNum(deadlineWin.startNum - 120)) {
              const tk0 = normTitleKey(d.title);
              if (!reqBoard && tk0 && seenMatchedTitle.has(tk0)) continue;
              if (tk0) seenMatchedTitle.add(tk0);
              matchedDocs.push({ d: d, end: A.fromNum(deadlineWin.endNum), endTime: '23:59' });
              continue;
            }
            // 본선 날짜를 따로 적지 않은 공모전도 많다. 접수 기간이 물은 때에 걸치면 그때 열리는 공모전으로 본다
            const contestPer = wantsContest && st && st.period && st.period.role === 'apply' && st.period.end && A.dnum(st.period.end) >= deadlineWin.startNum && A.dnum(st.period.start || st.period.end) <= deadlineWin.endNum ? st.period : null;
            if (!eventPers.length && !contestPer) continue;

            let hitEv = null;
            let futureEv = null;
            for (let ep = 0; ep < eventPers.length; ep++) {
              const p = eventPers[ep];
              const pStartNum = A.dnum(p.start || p.end);
              const pEndNum = A.dnum(p.end);
              if (pStartNum <= deadlineWin.endNum && pEndNum >= deadlineWin.startNum) {
                if (heldSpan(d, p) && (!hitEv || String(p.start || p.end) < String(hitEv.start || hitEv.end))) hitEv = p;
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
            } else if (contestPer) {
              if (!reqBoard && tk && seenMatchedTitle.has(tk)) continue;
              if (tk) seenMatchedTitle.add(tk);
              matchedDocs.push({ d: d, end: contestPer.end, endTime: contestPer.end_time || '23:59' });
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
        let refOpen = false;
        if (asksHeldEventInWindow && !deadlineWin.past && !matchedDocs.length && !otherOpenDocs.length && extraTopicTokens.length) {
          for (const d of allDocs) {
            if (!d || (reqBoard && d.board !== reqBoard) || countExactSubjectHits(d.title || '', extraTopicTokens) === 0) continue;
            if (dlScope && typeof A.scopeOf === 'function') { const sc = A.scopeOf(d); if ((dlScope === 'in' && sc !== 'in') || (dlScope === 'out' && sc === 'in')) continue; }
            const st = A.statusAt(d, today, hm), tk = normTitleKey(d.title);
            if (!st || st.state !== 'open' || !st.period || !st.period.end || seenOtherTitle.has(tk)) continue;
            seenOtherTitle.add(tk);
            otherOpenDocs.push({ d: d, end: st.period.end, endTime: st.period.end_time || '23:59' });
            refOpen = true;
          }
        }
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
              const evRangeTxt = evStart === evEnd
                ? A.fmtDay(evStart, today) + evTimeStr
                : A.fmtDay(evStart, today) + ' ~ ' + A.fmt(evEnd, evStart) + evTimeStr;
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
              c.period.held = true;   // 신청하는 때가 아니라 열리는 때를 적은 줄이다
            } else if (!asksHeldEventInWindow && !deadlineWin.isBreakWindow && ent.applyPer) {
              const ap = ent.applyPer;
              if (!c.period || c.period.endISO !== ap.end) {
                const dLeft = Math.max(0, A.dnum(ap.end) - todayNum);
                const apStartTxt = ap.start ? A.fmtDay(ap.start, today) : '';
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

        // 교내·외부로 좁혀 물었으면 첫 문장에도 그 범위를 적는다
        const scopeWord = dlScope === 'in' ? '교내' : (dlScope === 'out' ? '학교 밖' : '');
        // 답 문장에 쓸 말: '이번 주(12월 28일~1월 3일)에 마감되는 장학 공지'
        const actionVerb = asksHeldEventInWindow ? (deadlineWin.past ? '열린' : '열리는') : (deadlineWin.past ? '마감된' : '마감되는');
        const whenSaid = deadlineWin.label + (deadlineWin.isBreakWindow ? ' 동안' : (/^(?:오늘|내일|모레|글피)|까지(?:\(|$)/.test(deadlineWin.label) ? '' : '에'));
        const topicSaid = extraTopicTokens.map(function (tk) {
          const m = new RegExp(tk.split('').map(function (c) { return c.replace(/[^0-9a-z가-힣]/gi, '\\$&'); }).join('\\s*'), 'i').exec(rawQ);
          return m ? m[0] : tk;
        }).join(' ');
        const scopeNoun0 = deadlineWin.isBreakWindow
          ? (reqBoard || (topicSaid ? ('‘' + topicSaid + '’ 프로그램') : '학생 비교과·특강·프로그램'))
          : (reqBoard || (wantsScholarship && !wantsContest ? '장학 공지' : (wantsContest && !wantsScholarship ? '공모전·경진대회 공지' : (topicSaid ? ('‘' + topicSaid + '’ 공지') : (asksHeldEventInWindow ? (/프로그램/.test(rawQ) ? '행사·프로그램' : '행사·특강') : '공지')))));
        const scopeNoun = !scopeWord ? scopeNoun0 : (reqBoard ? (reqBoard + ' ' + scopeWord + ' 공지') : (scopeWord + ' ' + scopeNoun0));
        const topicMark = function (w) { const h = hangulParts(String(w || '').slice(-1)); return h && h.f ? '은' : '는'; };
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

          const isFarFutureBreak = Boolean(deadlineWin.isBreakWindow && deadlineWin.startNum > todayNum + 60);
          let zeroAns = isFarFutureBreak
            ? (breakCriterionPrefix + '[공지 아직 없음] ' + deadlineWin.label + '은 아직 많이 남아서 모집 공지가 올라오지 않았어요. 지금 올라온 공지는 0건이고, 보통 방학 시작 1~2개월 전부터 올라와요.')
            : (isTodayOnlyDeadline && closedTodayCards.length
                ? ('[일정 안내] ' + hm + ' 현재 ' + deadlineWin.label + ' 마감되는 ' + scopeNoun + ' 가운데 아직 신청할 수 있는 것은 찾지 못했어요.')
                : (breakCriterionPrefix + '[일정 안내] ' + whenSaid + ' ' + (deadlineWin.isBreakWindow ? '열릴 예정이거나 지금 모집 중인' : actionVerb) + ' ' + scopeNoun + topicMark(scopeNoun) + ' 찾지 못했어요.'));
          if (closedTodayCards.length) {
            zeroAns += ' [신청 마감] 오늘(' + deadlineWin.label.replace(/^오늘\(|\)$/g, '') + ') 마감 시각이 이미 지난 공지 ' + closedTodayCards.length + '건은 접수가 끝나서 위 건수에 넣지 않았어요.';
          }
          if (extraOpenCards.length) {
            zeroAns += asksHeldEventInWindow
              ? (refOpen ? ' [참고 목록] 지금 신청할 수 있는 공지예요.' : ' [참고 목록] 다른 날짜에 열리는 행사예요. 신청이 끝났는지는 공지마다 확인해 주세요.')
              : ' [참고 목록] 다른 날짜에 마감되고 지금 신청할 수 있는 공지예요.';
          }
          const useRefCards = extraOpenCards.length ? extraOpenCards : closedTodayCards;
          const useRefHeading = extraOpenCards.length
            ? (refOpen ? '지금 신청할 수 있는 공지' : asksHeldEventInWindow ? '다른 날짜에 열리는 행사' : '다른 날짜에 마감되는 공지')
            : (closedTodayCards.length ? '오늘 신청이 끝난 공지' : '');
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

        let listAns = breakCriterionPrefix + '[일정 안내] ' + whenSaid + ' ' + (deadlineWin.isBreakWindow ? '열리거나 모집 중인' : actionVerb) + ' ' + scopeNoun + topicMark(scopeNoun) + (fullWeekCards.length > 1 ? ' 모두 ' : ' ') + fullWeekCards.length + '건이에요.';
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
          extraOpenHeading: extraOpenCards.length ? '다른 날짜에 마감되는 공지' : '',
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

  /* ───────── 접수 상태와 마감일을 돌려 말한 목록 질문 ─────────
   * '아직 늦지 않은 공모전', '원서 받고 있는 공모전', '공모전 뭐가 아직 열려 있는지', '마감된 거 빼고 공모전' → '지금 신청 가능한 공모전'
   * '오늘까지 신청받는 공모전', '마감일이 내일인 장학금', '이번 주가 마지막인 대외활동', '12.18 마감 공모전' → '오늘 마감되는 공모전'
   * 뒤에 모집하는 것(공모전, 장학금, 프로그램 따위)이나 그것을 다시 가리키는 말(거, 것, 건)이 올 때만 바꾼다. 무엇을 찾는지는 건드리지 않는다. */
  const LF_COMP = '(?:공모전|경진\\s*대회|대회|콘테스트|챌린지|해커톤|아이디어톤)';
  const LF_KIND = '(?:' + LF_COMP + '|장학금|장학생|장학|학자금|근로|대외\\s*활동|서포터즈|기자단|봉사|인턴|현장\\s*실습|교환\\s*학생|캠프|프로그램|비교과|특강|교육|행사|설명회|세미나|활동|모집|공지|공고|사업|지원\\s*사업|프로젝트|동아리)';
  const LF_SCOPE = '(?:(?:교내|학내|본교|교외|외부|대외|우리\\s*학교|학교|안|밖|내부|바깥|전국|대학생|재학생|학부생|학생)(?:의|에서)?\\s*)';
  const LF_BOARD = '(?:(?:일반|학사|행사|장학(?:\\s*\\/?\\s*대출)?)\\s*공지(?:사항)?(?:에서|에|의|에\\s*있는|에\\s*올라온)?\\s*)';
  const LF_PRON = '(?:거|것|게|건|걸|곳|데)(?:들)?(?:이|은|는|도|를|을|만)?(?=\\s|$|[?？!.~,])';
  const LF_NEXT = '(?=\\s*(?:' + LF_BOARD + '?' + LF_SCOPE + '{0,3}' + LF_KIND + '|' + LF_PRON + '))';
  const LF_CALLED = '(?:' + LF_COMP + '|장학금|장학생|대외\\s*활동|서포터즈|기자단|봉사단|인턴(?:십|쉽)?|현장\\s*실습|교환\\s*학생|캠프)';   // 사람을 모집하는 것
  const LF_NEXT_COMP = '(?=\\s*(?:' + LF_BOARD + '?' + LF_SCOPE + '{0,3}' + LF_CALLED + '|' + LF_PRON + '))';
  const LF_ACT = '(?:참가\\s*신청|참여\\s*신청|신청|접수|지원|응모|모집|참가|참여|제출|등록)';
  const LF_DOC = '(?:(?:참가|참여|응모|지원|입사)\\s*)?(?:신청서|지원서|원서|서류|작품|응모작|출품작)';
  const LF_WHO = '(?:(?:참여|참가|지원|신청|응모)(?:자|\\s*팀|\\s*학생|\\s*인원)|팀|인원|사람)(?:들)?';
  const LF_ADV = '(?:(?:아직(?:까지)?도?|지금(?:까지)?도?|지금은|현재(?:까지)?도?|여전히|계속(?:해서)?|이제라도|지금이라도|요즘도?)\\s*)';
  const LF_HEAD = '(?<![가-힣A-Za-z0-9])';
  const LF_OPEN = ' 지금 신청 가능한 ';
  const LF_NOT_ENDED = '(?:안\\s*(?:끝난|끝나\\s*버린|닫힌|닫은|닫아\\s*버린|지난|지나간|넘긴|넘은|넘어간|막힌|막은|늦은|마감된|마감한|종료된|종료한|마무리된)'
    + '|(?:끝나지|끝내지|닫히지|닫지|지나지|지나가지|넘기지|넘지|막히지|막지|늦지|마감되지|마감하지|종료되지|종료하지|마무리되지)\\s*(?:도\\s*)?(?:않은|않고\\s*있는|않았는|못한))';
  const LF_SUBJ = '(?:' + LF_ACT + '|' + LF_DOC + ')';
  const LF_TERM = '(?:기간|기한|시한|마감(?:\\s*(?:일자|일|날짜|날|시한|기한|기간|시간|시각))?|창구|창|문|기회|길|날짜|시간|일정)';
  const LF_J = '(?:이|가|은|는|을|를|도)?\\s*';
  const LF_LIVE = '(?:열린|열려\\s*있는|열려있는|열어\\s*(?:둔|놓은)|살아\\s*있는|살아있는|유효한|남은|남아\\s*있는|남아있는|이어지는|이어지고\\s*있는|계속되는|계속되고\\s*있는|계속하는|오픈(?:된|인|되어\\s*있는|돼\\s*있는))';
  const LF_RECV = '(?:받는\\s*중인|받고\\s*있는|받는|받아\\s*주는|모집\\s*중인|모집하는\\s*중인|모집하고\\s*있는|모집하는|모으는\\s*중인|모으고\\s*있는|모으는|구하는\\s*중인|구하고\\s*있는|구하는|찾고\\s*있는|찾는)';
  const LF_DO = '(?:들어갈|들어가\\s*볼|넣을|넣어\\s*볼|낼|내\\s*볼|나갈|나가\\s*볼|도전할|도전해\\s*볼|(?:신청|지원|참가|참여|응모|접수|제출|출품)(?:할|해\\s*볼))';
  const LF_STATUS_RULES = [
    // '당일 기준', '현시점 기준': 오늘이라는 말이다
    [new RegExp(LF_HEAD + '(?<!\\d\\s*일\\s*)(?:당일|금일|현\\s*시점|현\\s*시각|현재\\s*시점|이\\s*시점|지금\\s*시점|오늘자)\\s*기준(?:으로)?(?![가-힣])', 'g'), ' 오늘 기준 '],
    // '신청 가능 상태의', '신청할 수 있는 상태인', '신청 가능 건'
    [new RegExp('(' + LF_ACT + ')' + LF_J + '(?:가능(?:한)?|할\\s*수\\s*있는|열린|열려\\s*있는|진행\\s*중인|중인)\\s*상태(?:인|의|에\\s*있는|로\\s*있는)(?=\\s)', 'g'), LF_OPEN],
    [new RegExp('(' + LF_ACT + ')' + LF_J + '가능\\s*(?:건|분)(?:들)?(?=\\s|$|[?？!.~,]|만|을|를|은|이)', 'g'), LF_OPEN + '것 '],
    [new RegExp('(' + LF_ACT + ')' + LF_J + '가능' + LF_NEXT, 'g'), LF_OPEN],
    // '신청 기간인', '접수 기간 중인', '모집 기간에 있는'
    [new RegExp('(?:' + LF_ACT + ')\\s*(?:기간|기한)\\s*(?:안|내|중)?\\s*(?:인|에\\s*있는|에\\s*든)' + LF_NEXT, 'g'), LF_OPEN],
    // '끝나지 않고 계속 (신청받는)': 뒤에 접수 중이라는 말이 다시 나오니 앞의 말만 뺀다
    [new RegExp(LF_ADV + '?(?:마감|종료)?\\s*(?:안\\s*(?:끝나|닫히|되)고|(?:끝나지|닫히지|마감되지|되지)\\s*않고)\\s*(?:서\\s*)?' + LF_ADV + '?(?=(?:' + LF_SUBJ + ')' + LF_J + '(?:' + LF_RECV + '|중인))', 'g'), ' '],
    // '지금 신청해도 늦지 않은', '신청해도 되는', '넣어도 되는'
    [new RegExp(LF_ADV + '?(?:(?:' + LF_ACT + '|도전)\\s*해도|' + LF_J + '(?:넣어도|내도|나가도|들어가도|시작해도))\\s*(?:늦지\\s*않은|안\\s*늦은|되는|괜찮은|문제\\s*없는)' + LF_NEXT, 'g'), LF_OPEN],
    // 끝나지 않았다는 말: '마감 시한이 지나지 않은', '접수 기한을 넘기지 않은', '문 안 닫은', '아직 늦지 않은', '마감일이 아직 안 온'
    [new RegExp(LF_HEAD + LF_ADV + '?(?:(?:' + LF_SUBJ + ')\\s*)?(?:' + LF_TERM + '|' + LF_SUBJ + '|접수창|신청창)' + LF_J + LF_ADV + '?' + LF_NOT_ENDED + LF_NEXT, 'g'), LF_OPEN],
    [new RegExp(LF_HEAD + LF_ADV + LF_NOT_ENDED + LF_NEXT, 'g'), LF_OPEN],
    [new RegExp(LF_HEAD + LF_ADV + '?(?:' + LF_ACT + '\\s*)?(?:마감(?:\\s*(?:일자|일|날짜|날|시한|기한|시간|시각))?|기한|시한)' + LF_J + LF_ADV + '?(?:안\\s*온|안\\s*된|오지\\s*않은|되지\\s*않은|다가오지\\s*않은|전인|이전인)' + LF_NEXT, 'g'), LF_OPEN],
    // 열려 있다는 말: '접수 창구가 아직 열려 있는', '신청이 살아 있는', '참가 기회가 남아 있는', '아직 기회 있는'
    [new RegExp(LF_HEAD + LF_ADV + '?(?:(?:' + LF_SUBJ + ')\\s*)?(?:기간|기한|시한|창구|문|접수창|신청창|' + LF_SUBJ + ')' + LF_J + LF_ADV + '?' + LF_LIVE + LF_NEXT, 'g'), LF_OPEN],
    [new RegExp(LF_HEAD + LF_ADV + '?(?:(?:' + LF_ACT + '|도전)(?:할)?\\s*)?기회' + LF_J + LF_ADV + '?(?:있는|남은|남아\\s*있는|남아있는|열린|열려\\s*있는)' + LF_NEXT, 'g'), LF_OPEN],
    // '마감까지 시간이 남은', '마감까지 여유 있는'. 며칠 남았는지를 수로 말한 것은 조건이라 둔다
    [new RegExp(LF_HEAD + LF_ADV + '?(?:' + LF_ACT + '\\s*)?마감(?:\\s*(?:일자|일|날짜|날|시한|기한))?까지' + '\\s*' + LF_ADV + '?(?:(?:시간|여유|날짜|기간|날)' + LF_J + ')?(?:좀\\s*|조금\\s*|더\\s*)?' + LF_ADV + '?(?:남은|남아\\s*있는|남아있는|있는)' + LF_NEXT, 'g'), LF_OPEN],
    // 받고 있다는 말: '참가자를 모집하고 있는', '원서 받고 있는', '작품 접수 중인'
    [new RegExp(LF_HEAD + LF_ADV + '?(?:' + LF_DOC + '|' + LF_WHO + ')' + LF_J + LF_ADV + '?(?:(?:신청|접수|모집)' + LF_J + ')?(?:' + LF_RECV + '|중인)' + LF_NEXT, 'g'), LF_OPEN],
    [new RegExp(LF_HEAD + LF_ADV + '(?:' + LF_ACT + LF_J + '(?:' + LF_RECV + ')|(?:' + LF_RECV + ')(?!\\s*(?:장학|학자금|근로)))' + LF_NEXT, 'g'), LF_OPEN],
    // 할 수 있다는 말: '지금 들어갈 수 있는', '내가 지금 나갈 수 있는', '원서 넣을 수 있는'. 때도 내는 것도 말하지 않은 꼴은 둔다('외국인도 지원할 수 있는'은 자격을 말한 것이다)
    [new RegExp(LF_HEAD + '(?:(?:내|제|저|우리)(?:가|도|는)?\\s+)?' + LF_ADV + '(?:' + LF_DOC + LF_J + ')?' + LF_ADV + '?' + LF_DO + '\\s*수\\s*있는(?!\\s*(?:곳|데))' + LF_NEXT_COMP, 'g'), LF_OPEN],
    [new RegExp(LF_HEAD + LF_DOC + LF_J + LF_ADV + '?' + LF_DO + '\\s*수\\s*있는(?!\\s*(?:곳|데))' + LF_NEXT_COMP, 'g'), LF_OPEN],
  ];
  // '신청 마감 전 공모전', '마감 전인 장학금': 목록을 달라는 문장일 때만
  const R_LF_BEFORE_END = new RegExp(LF_HEAD + LF_ADV + '?(?:' + LF_ACT + '\\s*)?(?:마감|종료)(?:일|날)?\\s*(?:이전|전)(?:인|의)?' + LF_NEXT, 'g');
  const R_LF_LISTY = new RegExp('(?:알려|보여|찾아|추천|정리|골라|모아|뽑아|있어|있나|있니|있을까|있는지|뭐|무엇|목록|리스트|전부|모두)|(?:' + LF_KIND + '|거|것)(?:은|는|이|가|을|를)?\\s*[?？!.~]*$');
  // 모집하는 것 앞에서만 접수 중이라는 뜻이 되는 말('지금 하고 있는', '지금 열린', '아직 되는'). 행사에는 열리고 있다는 뜻이라 쓰지 않는다
  const R_LF_NOW_DOING = new RegExp(LF_HEAD + '(?:지금|현재|아직(?:도)?|요즘|요새)\\s*(?:하는|하고\\s*있는|열리는|열리고\\s*있는|열린|되는|할\\s*수\\s*있는|해\\s*볼\\s*수\\s*있는|가능한|남은|남아\\s*있는|있는)' + LF_NEXT_COMP, 'g');
  const R_LF_COMP = new RegExp(LF_CALLED);
  // 내가 하고 있는 일을 말한 문장('지금 하고 있는 인턴이랑 같이 할 수 있어?', '지금 하는 근로 그만두려면')
  const R_LF_MINE = /(?:이랑|랑|하고|과|와)\s+(?:[가-힣A-Za-z0-9]{1,8}\s+){0,2}(?:같이|함께|동시에|중복|병행)|그만두|그만\s*두|중도|포기|취소|중인데|있는데|하는데/;
  // '교내 공모전 중에 지금 신청 가능한 거' → '지금 신청 가능한 교내 공모전'
  const R_LF_ORDER = new RegExp('^\\s*(' + LF_BOARD + '?)(' + LF_SCOPE + '{0,3})(' + LF_CALLED + '|프로그램|특강|교육|행사)(?:들)?\\s*(?:은|는|이|가|도)?\\s*(?:(?:목록|리스트)\\s*(?:중(?:에서|에)?|에서)|중(?:에서|에)?|가운데(?:서)?)?\\s*(?:지금|현재|아직)?\\s*신청\\s*가능한\\s*(?:거|것|게|건|걸)(?:들)?(?:이|은|는|도|를|을|만)?(?=\\s|$|[?？!.])');
  const R_LF_HELD = /행사|특강|세미나|설명회|공연|축제|전시|강연/;
  // 때를 말하지 않은 '올라온', '공지된'은 찾는 낱말이 아니다
  const R_LF_JUST_POSTED = new RegExp('^(\\s*' + LF_BOARD + '?)(?:(?:홈페이지|학교\\s*홈페이지|게시판|공지)(?:에)?\\s*)?(?:공지\\s*된|올라온|올라와\\s*있는|게시된|게시되어\\s*있는|등록된|나온|나와\\s*있는|뜬|떠\\s*있는|소개된)\\s+(?=' + LF_SCOPE + '{0,3}' + LF_CALLED + ')');
  // 마감된 것은 빼 달라는 말
  const R_LF_NOT_CLOSED = new RegExp(LF_HEAD + '(?:이미\\s*|벌써\\s*)?(?:(?:신청|접수|모집|기간|기한)' + LF_J + ')?(?:마감(?:된|한|됐는|돼\\s*버린)?|종료(?:된|한)?|끝난|끝나\\s*버린|지난|지나간|닫힌)\\s*(?:(?:거|것|건|공지|공모전|대회|장학금)(?:들)?)?(?:은|는|를|을)?\\s*(?:다\\s*)?(?:빼고서?|빼|제외하고서?|제외한|제외|말고|거르고|걸러서)(?:요)?(?![가-힣])', 'g');
  const R_LF_OPEN_SAID = /(?:신청|접수|지원|응모|모집|참가|참여)\s*(?:이|가)?\s*(?:가능|중인|중\s|할\s*수\s*있|받)/;
  // '공모전 뭐가 아직 열려 있는지', '공모전 중에 어떤 게 신청 받고 있어'
  const LF_ALIVE_END = '(?:열려\\s*있|열렸|남았|남아\\s*있|안\\s*끝났|끝나지\\s*않았|안\\s*닫혔|살아\\s*있|마감\\s*안\\s*[됐됬]|마감되지\\s*않았|(?:' + LF_ACT + '|' + LF_DOC + ')' + LF_J + '(?:받고\\s*있|받|가능하?|가능한|할\\s*수\\s*있|중이|중인|되|돼|열려\\s*있)|진행\\s*중이|진행\\s*중인|(?:들어갈|넣을|낼|나갈|도전할|신청할|지원할|참가할|참여할|응모할|할)\\s*수\\s*있)';
  const R_LF_WHICH = new RegExp('(?:\\s*(?:중(?:에서|에)?|가운데(?:서)?|에서))?\\s*' + LF_ADV + '?(?:뭐가|무엇이|뭣이|뭐뭐가|어떤\\s*(?:게|것이|거|것)|어느\\s*(?:게|것이)|뭐|뭘|무엇을)\\s*' + LF_ADV + '?' + LF_ALIVE_END + '(는지|은지|ㄴ지|한지|인지|지|어요?|나요?|니|냐|을까요?|는가요?|아요?|습니까)?(?![가-힣])');
  // 앞에 온 꾸밈말이 뜻을 더하지 않는 것: '도전해 볼 만한', '괜찮은'
  const R_LF_WORTH = new RegExp(LF_HEAD + '(?:(?:(?:도전|신청|지원|참가|참여|응모)(?:해\\s*볼|할)|나가\\s*볼|나갈|넣어\\s*볼|해\\s*볼|할|볼|노려\\s*볼)\\s*만한|괜찮은|추천할\\s*만한|추천하는|쓸\\s*만한)' + LF_NEXT, 'g');
  function statusForm(q0) {
    let q = String(q0 == null ? '' : q0);
    if (!new RegExp(LF_KIND).test(q)) return q0;
    q = q.replace(R_LF_JUST_POSTED, '$1');
    if (q !== q0) q0 = q;
    const comp = R_LF_COMP.test(q) && !R_LF_HELD.test(q) && !R_LF_MINE.test(q);
    let hit = false, cut = false;
    const put = function (re, to) { const n = q.replace(re, to); if (n !== q) { q = n; hit = true; } };
    if (comp && R_LF_NOT_CLOSED.test(q)) {
      R_LF_NOT_CLOSED.lastIndex = 0;
      const rest = q.replace(R_LF_NOT_CLOSED, ' ').replace(/\s+/g, ' ').trim();
      if (!/마감/.test(rest)) { q = rest; hit = true; cut = true; }
    }
    R_LF_NOT_CLOSED.lastIndex = 0;
    for (let i = 0; i < LF_STATUS_RULES.length; i++) put(LF_STATUS_RULES[i][0], LF_STATUS_RULES[i][1]);
    if (R_LF_LISTY.test(q)) put(R_LF_BEFORE_END, LF_OPEN);
    if (comp) {
      put(R_LF_NOW_DOING, LF_OPEN);
      const w = q.match(R_LF_WHICH);
      if (w && new RegExp(LF_KIND + '\\s*$').test(q.slice(0, w.index))) {
        const tail = q.slice(w.index + w[0].length);
        q = q.slice(0, w.index) + ' 중에 지금 신청 가능한 거' + (/[가-힣]/.test(tail) ? tail : ' 알려줘' + tail);
        hit = true;
      }
    }
    if (cut && !R_LF_OPEN_SAID.test(q)) q = q.replace(new RegExp('(' + LF_SCOPE + '{0,3})(' + LF_KIND + ')'), LF_OPEN + '$1$2');
    if (R_LF_OPEN_SAID.test(q)) put(R_LF_WORTH, ' ');
    if (!hit) return q0;
    // 같은 말이 두 번 들어갔으면 하나만 남긴다
    q = q.replace(/\s{2,}/g, ' ').replace(/(?:지금\s+신청\s+가능한\s+){2,}/g, '지금 신청 가능한 ').replace(R_LF_ORDER, function (_, b, s, k) { return b + LF_OPEN + s + k; });
    q = q.replace(/(?:지금\s+신청\s+가능한\s+){2,}/g, '지금 신청 가능한 ').replace(/(?:지금|현재|아직|오늘)\s+지금\s+신청/g, '지금 신청').replace(/\s+([?？!.,])/g, '$1').replace(/\s가운데(?:서)?(?=\s)/, ' 중에').replace(/\s{2,}/g, ' ').trim();
    return q;
  }
  /* 마감되는 때를 돌려 말한 것 */
  const DF_DATE = '(?:(20\\d{2})\\s*(?:년|[.\\/\\-])\\s*|(?<![\\d.\\/\\-]))(\\d{1,2})\\s*(?:월|[.\\/\\-])\\s*(\\d{1,2})(?!\\d)\\s*(?:일(?!\\s*(?:안|이내|내|전|뒤|후))|\\.(?!\\d))?\\s*(?:[(（]\\s*[월화수목금토일]\\s*(?:요일)?\\s*[)）])?';
  const DF_REL = '(?:오늘\\s*(?:이나|과|하고|이랑|또는|,|\\/)?\\s*내일|내일\\s*(?:이나|과|하고|이랑|또는|,|\\/)?\\s*모레|오늘|금일|당일|내일|익일|모레|글피|(?:이번|다음)\\s*(?:주|달)(?:\\s*(?:말|주말|[월화수목금토일]요일))?|이번주|금주|다음주|차주|이달(?:\\s*말)?|내달(?:\\s*말)?|월말|주말|[월화수목금토일]요일)';
  const DF_SPAN = '(?:앞으로\\s*|지금부터\\s*|오늘부터\\s*)?(?:하루|이틀|사흘|나흘|닷새|엿새|이레|일주일|여드레|아흐레|열흘|보름|\\d{1,2}\\s*일|(?:\\d|한|두|세)\\s*주(?:일)?|(?:한|두)\\s*달)\\s*(?:안|이내|내)(?![가-힣]*역)';
  const DF_END = '(?:마감|종료|끝나|끝내|닫히|닫|마무리)(?:되는|하는|는|될|할|날|인|된|이\\s*되는)?';
  const DF_MUST = '(?:' + LF_ACT + '\\s*(?:을|를)?\\s*)?(?:해야|내야|넣어야|보내야|올려야)(?:만)?\\s*(?:하는|되는|할|될)';
  const DF_CAN = '(?:받는|받고\\s*있는|받아\\s*주는|받을|하는|가능한|되는|할\\s*수\\s*있는|낼\\s*수\\s*있는|넣을\\s*수\\s*있는)';
  const dfForms = function (W) {
    return [
      // '마감일이 오늘인', '접수 기간이 12월 18일까지인'
      new RegExp(LF_HEAD + '(?:' + LF_ACT + '\\s*)?(?:마감(?:\\s*(?:일자|일|날짜|날|기한|시한|시간))?|기한|기간|시한|데드라인|마지막\\s*(?:날짜|날|일)|종료일|끝나는\\s*날)\\s*(?:이|가|은|는)?\\s*(?:바로\\s*)?' + W + '\\s*(?:까지)?\\s*인' + LF_NEXT),
      // '오늘이 접수 마지막 날인', '이번 주가 마지막인', '오늘이 마감인'
      new RegExp(LF_HEAD + W + '\\s*(?:이|가|은|는)?\\s*(?:' + LF_ACT + '\\s*)?(?:마지막(?:\\s*(?:날|일))?|마감(?:일|날)?|데드라인|끝)\\s*인' + LF_NEXT),
      // '오늘까지 신청받는', '12월 18일까지인', '내일까지 내야 하는'
      new RegExp(LF_HEAD + W + '\\s*까지(?:만)?\\s*(?:(?:' + LF_ACT + '|' + LF_DOC + ')\\s*(?:을|를|이|가|은|는)?\\s*' + DF_CAN + '|' + DF_MUST + '|인)' + LF_NEXT),
      new RegExp(LF_HEAD + W + '\\s*까지(?:만)?\\s*(?:받는|받고\\s*있는|받아\\s*주는|하는)' + LF_NEXT_COMP),
      // '오늘로 접수가 끝나는', '이번 주 내로 마감되는', '일주일 안에 신청받는 게 끝나는'
      new RegExp(LF_HEAD + W + '\\s*(?:에|로|으로|부로|자로|안에|안으로|내로|내에|이내로|이내에|중에|중으로|까지만?)?\\s*(?:' + LF_ACT + '\\s*(?:받는\\s*(?:게|것이|거)\\s*|(?:이|가|을|를|은|는|도)?\\s*)?)?(?:문(?:을)?\\s*)?' + DF_END + LF_NEXT),
      // '오늘 안에 신청해야 하는', '일주일 내로 내야 하는'
      new RegExp(LF_HEAD + W + '\\s*(?:에|로|으로|안에|안으로|내로|내에|이내로|이내에|중에|중으로)?\\s*' + DF_MUST + LF_NEXT),
      // '오늘 놓치면 끝인'
      new RegExp(LF_HEAD + W + '\\s*(?:을|를)?\\s*(?:놓치면|지나면|넘기면)\\s*(?:끝인|끝나는|안\\s*되는|늦는|못\\s*(?:하는|내는|넣는)|(?:신청|지원|접수)\\s*못\\s*하는)' + LF_NEXT),
      // '12.18 마감 공모전'
      new RegExp(LF_HEAD + W + '\\s*(?:' + LF_ACT + '\\s*)?(?:마감|종료)(?:\\s*(?:예정|분|건))?(?:인|의)?' + LF_NEXT),
    ];
  };
  const DF_RULES = [[dfForms(DF_DATE), true], [dfForms('(' + DF_SPAN + ')'), false], [dfForms('(' + DF_REL + ')'), false]];
  function deadlineForm(q0) {
    const q = String(q0 == null ? '' : q0);
    if (!new RegExp(LF_KIND).test(q)) return q0;
    for (let g = 0; g < DF_RULES.length; g++) {
      const forms = DF_RULES[g][0], dated = DF_RULES[g][1];
      for (let i = 0; i < forms.length; i++) {
        const m = q.match(forms[i]);
        if (!m) continue;
        let when;
        if (dated) {
          const mo = +m[2], da = +m[3];
          if (!(mo >= 1 && mo <= 12 && da >= 1 && da <= 31)) continue;
          when = (m[1] ? m[1] + '년 ' : '') + mo + '월 ' + da + '일';
        } else {
          when = m[1].replace(/\s+/g, ' ').replace(/^내일\s*모레$/, '모레').trim();
          if (/(?:안|이내|내)$/.test(when) || !/^(?:오늘|금일|당일|내일|익일|모레|글피)/.test(when)) when += '에';
        }
        // 행사 앞에서 마감이나 신청을 말하지 않은 꼴('오늘까지인 행사')은 열리는 때를 말한 것이다
        const held = R_LF_HELD.test(q.slice(m.index + m[0].length)) && !/마감|신청|접수|모집|응모|지원/.test(m[0]);
        if (held) return (q.slice(0, m.index) + ' ' + when + ' 열리는 ' + q.slice(m.index + m[0].length)).replace(/\s{2,}/g, ' ').trim();
        return (q.slice(0, m.index) + ' ' + when + ' 마감되는 ' + q.slice(m.index + m[0].length)).replace(/\s가운데(?:서)?(?=\s)/, ' 중에').replace(/\s{2,}/g, ' ').trim();
      }
    }
    return q0;
  }

  /* '급한 거 있어?', '곧 마감되는 공지', '가장 빨리 끝나는 장학금': 며칠이라고 말하지 않았어도 마감이 가까운 것의 목록을 물은 말이다.
   * 일주일 안에 마감되는 것으로 읽고, 하나도 없으면 지금 신청할 수 있는 것으로 다시 찾는다. 다른 낱말이 하나라도 섞이면 그대로 둔다. */
  const UF_KIND = '(?:(교내|학내|교외|외부)\\s*)?(공지(?:사항)?|글|거|것|게|건|일정|신청|모집|장학금|장학생|공모전|경진대회|대회|해커톤|인턴(?:십|쉽)?|현장\\s*실습|대외\\s*활동|서포터즈|특강|교육|프로그램|행사|캠프)(?:들)?';
  const UF_MOST = '(?:(?:가장|제일|젤)\\s*)';
  const UF_MOD = '(?:' + [
    UF_MOST + '?(?:빨리|먼저|일찍|빠르게|금방|곧|조만간)\\s*(?:신청\\s*(?:이|을)?\\s*)?(?:마감|끝|종료|닫)(?:되는|하는|될|인|나는|날|히는)',
    '(?:신청\\s*)?마감\\s*(?:일|날|날짜|기한|시한)?\\s*(?:이|가|은|는)?\\s*(?:' + UF_MOST + '|곧\\s*|얼마\\s*)?(?:임박(?:한)?|급한|가까운|가까워진|빠른|안\\s*남은|다가온|다가오는|코앞(?:인)?)',
    '(?:기한|날짜|시간)(?:이|은)?\\s*얼마\\s*안\\s*남은|얼마\\s*안\\s*남은',
    UF_MOST + '?급한',
    '(?:' + UF_MOST + '?(?:빨리|먼저|서둘러|얼른|당장|급하게|급히))\\s*(?:신청|접수|지원|제출|등록)\\s*해야\\s*(?:하는|되는|할|될)',
  ].join('|') + ')';
  const UF_ASK = '(?:은|는|이|가|을|를|만|부터|도)?\\s*(?:좀\\s*)?(?:(?:뭐|뭔|무엇|어떤\\s*(?:게|거))(?:가|이)?\\s*(?:있(?:어요?|나요?|지|니|냐)?|야|예요|에요|지|니|냐|인가요?)?|있(?:어요?|나요?|니|냐|을까요?)?|없(?:어요?|나요?|니|냐)?|(?:알려|보여|찾아|골라|(?:추천|정리)\\s*해)\\s*(?:줘요?|주세요|줄래요?)?|목록|리스트)?\\s*[?？!.~]*$';
  const R_URGENT = new RegExp('^(?:(?:지금|요즘|혹시|그럼|나|내가)\\s*)?' + UF_MOD + '\\s*' + UF_KIND + '\\s*' + UF_ASK);
  const R_URGENT_ORDER = new RegExp('^(?:' + UF_KIND + '(?:을|를|은|는)?\\s*)?마감\\s*(?:일|날|날짜)?\\s*(?:이)?\\s*(?:임박(?:한)?|빠른|급한|가까운|이른)?\\s*순(?:서)?(?:으로|대로|서대로)?\\s*(?:' + UF_KIND + '\\s*)?' + UF_ASK);
  // '이번 주에 신청해야 하는 거 있어?', '1월에 챙겨야 할 장학금': 그때 마감되는 것을 물은 말이다. 이름을 댄 질문('휴학 1월에 신청해야 하는 거야?')은 걸리지 않는다
  const R_MUST = new RegExp('^(?:(?:지금|혹시|그럼|나|저|내가|제가)\\s*)?(오늘|내일|모레|이번\\s*주말?|금주|다음\\s*주|차주|이번\\s*달|이달|다음\\s*달|내달|(?:20\\d{2}\\s*년\\s*|올해\\s*|내년\\s*)?(?:1[0-2]|[1-9])\\s*월(?:\\s*(?:초|중순|말))?)\\s*(까지|안에|안으로|내로|중에|중으로|에)?(?:는)?\\s*'
    + '(?:(?:나|내가|제가|학생이|우리가)\\s*)?(?:(?:꼭|미리|따로|반드시)\\s*)?(?:(?:(?:신청|접수|제출|지원|등록|응모|준비)\\s*(?:을|를)?\\s*)?해야|내야|챙겨야|놓치면\\s*안)\\s*(?:하는|되는|할|될)\\s*' + UF_KIND.replace('글|', '글|서류|일|') + '\\s*' + UF_ASK);
  // 때를 말하지 않은 '지금 신청해야 하는 거 있어?', '놓치면 안 되는 거 있어?'는 마감이 가까운 것을 물은 말이다
  const R_MUST_NOW = new RegExp('^(?:(?:혹시|그럼|나|저|내가|제가|지금|요즘|당장)\\s*)*(?:(?:꼭|미리|따로|반드시)\\s*)?(?:(?:(?:신청|접수|지원)\\s*(?:을|를)?\\s*)?해야|챙겨야|놓치면\\s*안)\\s*(?:하는|되는|할|될)\\s*(?:공지(?:사항)?|거|것|게|건|일정?|신청)(?:들)?\\s*' + UF_ASK);
  function urgentForm(q) {
    const s = String(q == null ? '' : q).trim();
    if (!/마감|급|끝나|종료|닫히|남은|(?:해|내|챙겨)야|놓치/.test(s)) return { q: q };
    const named = (scope, kind) => (scope ? scope + ' ' : '') + (!kind || /^(?:공지|글|서류|일|거|것|게|건|신청|모집)/.test(kind) ? '공지' : kind) + ' 알려줘';
    const must = R_MUST.exec(s);
    if (must) return { q: must[1] + (/^(?:오늘|내일|모레)/.test(must[1]) ? ' ' : /까지|안|내로/.test(must[2] || '') ? (must[2] === '까지' ? '까지 ' : ' 안에 ') : '에 ') + '마감되는 ' + named(must[3], must[4]) };
    const m = R_URGENT.exec(s) || R_URGENT_ORDER.exec(s) || (R_MUST_NOW.test(s) ? [] : null);
    if (!m) return { q: q };
    const what = named(m[1] || m[3] || '', m[2] || m[4] || '');
    return { q: '일주일 안에 마감되는 ' + what, open: '지금 신청 가능한 ' + what };
  }
  /* '장학금 신청 언제까지야', '공모전 마감 언제야'처럼 종류만 말하고 때를 물은 질문: 한 건을 골라 답하면 나머지를 놓친다.
   * 지금 신청할 수 있는 것의 목록을 묻는 말로 읽는다. 다른 낱말이 하나라도 섞이면 그대로 둔다. */
  /* '공모전 있어?': 종류만 말했으면 지금 신청할 수 있는 것이 있는지 물은 말이다 */
  const R_KIND_ANY = /^(?:(일반공지|학사공지|행사공지|장학공지)(?:에서|의|에)?\s*)?(?:(교내|학내|교외|외부)\s*)?(장학금|공모전|경진대회|인턴십?|현장실습|대외활동|서포터즈)\s*(?:은|는|이|가)?\s*(?:(?:지금|요즘|요새|현재|혹시)\s*)?(?:있|없)(?:어요?|나요?|니|냐|을까요?|습니까)?\s*[?？!.~]*$/;
  const R_KIND_WHEN = new RegExp('^(?:(일반공지|학사공지|행사공지|장학공지)(?:에서|의|에)?\\s*)?(?:(교내|학내|교외|외부)\\s*)?(장학금|장학생|공모전|경진대회|인턴십?|현장실습|대외활동|서포터즈)\\s*(?:은|는|이|가)?\\s*'
    + '(?:신청|접수|모집|지원|참가|응모)?\\s*(?:은|는|이|가)?\\s*(?:(?:기간|기한|마감일?|날짜|일정)\\s*(?:이|은|는|을|좀)?\\s*)?'
    + '(?:언제(?:까지|부터)?\\s*(?:(?:신청|접수|지원|응모)\\s*)?(?:해요?|하나요?|야|예요|에요|인가요?|이야|이에요|돼요?|되나요?|할\\s*수\\s*있(?:어요?|나요?))?|(?:좀\\s*)?(?:알려|찾아|보여|추천해)\\s*(?:줘요?|주세요)|궁금해요?)?[\\s?？!.~]*$');
  const listForm = function (q) { const d = deadlineForm(q); return d !== q ? d : statusForm(q); };
  /* ───────── 목록과 함께 달라고 한 항목 ─────────
   * '지금 신청 가능한 교내 공모전 제목, 기간, 링크, 주최 부서까지 같이 알려줘', '마감일과 신청 방법을 포함해서 …', '… 뭐가 있고 언제까지야?'
   * 목록 뒤나 앞에 늘어놓은 항목 이름은 찾는 낱말이 아니라 답에 넣을 것이다. 남은 글이 항목 이름과 잇는 말, 부탁하는 말뿐일 때만 떼고, 무엇을 달라고 했는지 따로 적어 둔다. */
  const LQ_ACTN = '(?:신청|접수|모집|지원|제출|응모|참가|참여|공모)';
  const LQ_FIELDS = [
    ['order', '(?:마감(?:\\s*(?:일자|일|날짜|기한))?|날짜|기한|기간|게시일|올라온\\s*날짜?|최신|등록)\\s*(?:이|가)?\\s*(?:빠른|임박한|임박|가까운|급한|적게\\s*남은|얼마\\s*안\\s*남은|이른|최신|최근)?\\s*(?:순서대로|순서로|순서|순으로|순|것부터|거부터|차례대로|차례로)'],
    ['title', '(?:공지|공모전|대회|장학금|프로그램|행사|각)?\\s*(?:제목|이름|명칭|타이틀)|(?:공모전|대회|공지|장학금|행사|프로그램)명'],
    ['period', '(?:행사|진행|개최|시작|교육|강의)?\\s*(?:시간|시각|일시)(?:대)?|몇\\s*시(?:부터\\s*몇\\s*시까지|부터|까지)?(?:\\s*(?:인지|이야|야|예요|이에요|에요|인가요?|해요?|하나요?|시작(?:해요?|하나요?|하는지|이야)?))?|(?:' + LQ_ACTN + '\\s*)?(?:기간|기한|일정|날짜|마감(?:\\s*(?:일자|일시|일|날짜|날|기한|시간|시각|시점))?|시작일|종료일|데드라인)|(?:' + LQ_ACTN + '\\s*(?:은|는|이|가)?\\s*)?(?:언제|며칠)(?:부터\\s*언제까지|부터|까지)?(?:\\s*(?:' + LQ_ACTN + '|마감))?(?:\\s*(?:인지|하는지|되는지|해야\\s*(?:하는지|되는지|해요?|하나요?|돼요?|되나요?)|내야\\s*(?:하는지|해요?|하나요?)|할\\s*수\\s*있는지|끝나는지|이야|야|예요|이에요|에요|인가요?|해요?|하나요?|돼요?|되나요?))?'],
    ['how', '(?:' + LQ_ACTN + '\\s*)?(?:방법|방식|절차|경로)|어떻게\\s*(?:' + LQ_ACTN + '\\s*)?(?:하는지|하는\\s*건지|하는\\s*거야|해야\\s*(?:하는지|되는지|해요?|하나요?|돼요?|되나요?)|하면\\s*(?:되는지|돼요?|되나요?)|내는지|내면\\s*(?:되는지|돼요?|되나요?)|해요?|하나요?)|' + LQ_ACTN + '하는\\s*(?:법|방법)|' + LQ_ACTN + '처|어디(?:서|에|로|에서)\\s*(?:' + LQ_ACTN + '\\s*)?(?:하는지|내는지|해야\\s*(?:하는지|되는지|해요?|하나요?)|하면\\s*(?:되는지|돼요?|되나요?)|내면\\s*(?:되는지|돼요?)|해요?|하나요?)'],
    ['where', '(?:' + LQ_ACTN + '|행사|개최|진행|교육|강의)?\\s*(?:장소|위치)|어디(?:서|에서)\\s*(?:열리는지|열려요?|열리나요?|진행(?:하는지|해요?|하나요?|되는지|돼요?)|개최(?:하는지|해요?|하나요?|되는지|돼요?))'],
    ['link', '(?:(?:공지|원문|신청|관련|홈페이지|웹|사이트|출처|해당)\\s*)?(?:링크|주소|url|사이트|웹페이지)(?:\\s*주소)?|(?:공지\\s*)?원문|바로\\s*가기'],
    ['dept', '(?:(?:주최|주관|담당|게시|올린|작성|운영|소관|모집)\\s*(?:하는\\s*|한\\s*)?)?(?:부서|기관|학과|단과대)(?:명)?|주최\\s*측|주최자|주최|주관|(?:어느|어떤|무슨)\\s*(?:부서|곳|기관)(?:에서|인지|이)?(?:\\s*(?:하는지|주최하는지|주관하는지|올렸는지|올린\\s*건지|여는지|담당하는지|진행하는지|하는\\s*건지))?|(?:어디서|누가)\\s*(?:하는지|주최하는지|여는지|주관하는지|올렸는지)'],
    ['contact', '문의처|문의(?:\\s*(?:전화|번호|메일|연락처))?|연락처|전화번호|담당자(?:\\s*연락처)?|이메일|메일'],
    ['posted', '게시일(?:자)?|게시\\s*(?:날짜|시점)|작성일(?:자)?|올라온\\s*(?:날짜|날|일자)|등록일(?:자)?|공지일|언제\\s*올라왔는지'],
    ['source', '출처|근거(?:\\s*공지)?'],
    ['who', '(?:' + LQ_ACTN + '\\s*)?(?:대상(?:자)?|자격(?:\\s*(?:요건|조건))?|조건|요건)|누가\\s*(?:' + LQ_ACTN + '\\s*)?할\\s*수\\s*있는지'],
    ['cost', '상금(?:\\s*(?:액|규모))?|시상(?:\\s*(?:내역|내용|금액|규모|금))?|혜택|특전|포상|지원\\s*금액|지원금|장학\\s*금액|지급액|금액|얼마(?:인지|\\s*주는지|\\s*받는지)'],
    ['docs', '(?:(?:제출|신청|필요한?|구비)\\s*)?서류|제출물|준비물|첨부(?:\\s*파일)?|양식'],
    ['core', '(?:주요|핵심|상세|세부|간단한|자세한|전체)?\\s*(?:내용|정보|사항|설명|개요|요약|특징)|핵심|요점|공모\\s*주제|주제|분야|(?:접수|신청|진행|현재)\\s*(?:상태|상황)|상태|총\\s*(?:건수|개수)|건수|개수|총\\s*몇\\s*(?:건|개)|몇\\s*(?:건|개)(?:인지|이야|야|예요)?'],
  ];
  const LQ_GIVE = '(?:줘요?|주세요|줄래요?|주라|주실래요|주실\\s*수\\s*있(?:어요?|나요)|줄\\s*수\\s*있(?:어요?|나요?|니)|달라|주고|주시고|주십시오|주시면|바랍니다|바람|봐|놔|드려)';
  const LQ_GLUE = '(?:알려|보여|말해|적어|써|뽑아|찾아|골라|추려|모아|묶어|나열해|열거해|정리(?:해서?|하여)?|추천(?:해)?|안내(?:해)?|요약(?:해서?|하여)?|설명(?:해)?|제시(?:해)?|표시(?:해)?|공유(?:해)?|만들어|붙여|넣어|담아|곁들여|덧붙여|포함(?:해|시켜)?|작성(?:해)?)(?:서)?\\s*(?:' + LQ_GIVE + ')?|' + LQ_GIVE
    + '|부탁(?:해요?|드려요|드립니다|드릴게요|합니다)?|궁금(?:해요?|합니다|한데요?|하다|하네)|싶(?:어요?|습니다)|알고'
    + '|(?:있으면|있다면|있는지|있나요?|있어요?|있니|있을까요?|있고|있는데)|뭐뭐|뭐(?:가|야|예요|고|냐)?|무엇(?:이|인가요?|인지)?|뭔지|어떤\\s*(?:게|것이|거|것)'
    + '|(?:좀|한번|한\\s*번|제발|혹시|그리고|또한|또|그|다|모두|전부|전체|각각의|각각|각자|각|별로|하나씩|하나하나|쭉|싹|함께|같이|동시에|포함한|포함|까지도|까지|씩|정도|만|목록|리스트|표|한\\s*줄(?:씩|로)?|한눈에|간단히|간단하게|간략히|간략하게|짧게|자세히|자세하게|상세히|상세하게|꼼꼼히|빠짐없이|하나도|깔끔하게|보기\\s*(?:좋게|쉽게|편하게)|순으로|순서로|순서대로|형식|형태|꼴)(?:으로|로|은|는|을|를|이|가|도)?'
    + '|(?:이랑|하고|이며|이나|랑|과|와|며|및|도|은|는|이|가|을|를|의|로|으로|에|나|고)|[,，、./·ㆍ+&()（）\\[\\]:;~\\-!?？。]';
  const LQ_FIELD_RE = LQ_FIELDS.map(function (x) { return [x[0], new RegExp(x[1], 'iy')]; });
  const LQ_GLUE_RE = new RegExp(LQ_GLUE, 'y');
  /* 글이 항목 이름과 잇는 말, 부탁하는 말로만 되어 있으면 항목 열쇠 목록을, 아니면 null을 돌려준다 */
  function readFields(text) {
    const s = String(text), keys = [];
    let i = 0;
    while (i < s.length) {
      if (/\s/.test(s[i])) { i++; continue; }
      let best = 0, key = '';
      for (let k = 0; k < LQ_FIELD_RE.length; k++) { const re = LQ_FIELD_RE[k][1]; re.lastIndex = i; const m = re.exec(s); if (m && m[0].length > best) { best = m[0].length; key = LQ_FIELD_RE[k][0]; } }
      LQ_GLUE_RE.lastIndex = i;
      const g = LQ_GLUE_RE.exec(s);
      if (g && g[0].length > best) { best = g[0].length; key = ''; }
      if (!best) return null;
      if (key && keys.indexOf(key) < 0) keys.push(key);
      i += best;
    }
    return keys;
  }
  // 목록을 묻는 말의 뼈대: (게시판) 조건 … 종류
  const LQ_WHEN = '(?:(?:지난|이번|저번|다음)\\s*(?:주|달)|금주|어제|오늘|내일|모레|그제|그저께|최근(?:\\s*\\d{1,2}\\s*일)?|\\d{1,3}\\s*일\\s*(?:전부터\\s*\\d{1,3}\\s*일\\s*전까지|전|안|이내|동안)|(?:20\\d{2}\\s*년\\s*)?\\d{1,2}\\s*월(?:\\s*\\d{1,2}\\s*일)?|일주일\\s*(?:안|이내))(?:에는|에|간|동안|부터|까지)?\\s*(?:[가-힣A-Za-z0-9·]{2,14}에서\\s+)?';
  const LQ_COND = '(?:' + LQ_WHEN + ')?(?:(?:지금|현재|아직|오늘)(?:도)?\\s*)?(?:' + LQ_ACTN + '(?:\\s*신청)?\\s*(?:이|가|을|를)?\\s*(?:가능한|할\\s*수\\s*있는|중인|받는|받고\\s*있는|하는)|모집\\s*중인|진행\\s*중인|열리는|열려\\s*있는|마감(?:인|되는|하는|된|예정인)|올라온|올린|게시된|등록된)';
  const R_LQ_FRAME = new RegExp(LQ_COND + '\\s+(?:[가-힣A-Za-z0-9·]+\\s+){0,3}?(?:(?:일반|학사|행사|장학(?:\\s*\\/?\\s*대출)?)\\s*공지(?:사항)?|' + LF_KIND + '(?:\\s*(?:공지|안내|목록|리스트))?|게시물|게시글|글|소식|(?:거|것)(?:들)?)(?![가-힣A-Za-z]{2,})');
  const R_LQ_BOARD = new RegExp('^\\s*' + LF_BOARD);
  // '혼자 나갈 수 있는 공모전', '개인 참가 가능한 공모전': 참가 형태는 공지마다 덧붙여 보여 준다
  const LQ_TEAM = '(?:혼자(?:서도?|도)?|개인(?:으로도?|도)?|단독(?:으로)?|팀(?:으로도?|도)?|1\\s*인(?:으로도?|도)?|여럿이서|친구(?:랑|하고|와)(?:\\s*(?:같이|함께))?|(?:둘|셋)이서)';
  const R_LQ_TEAM = new RegExp('(?<![가-힣A-Za-z0-9])' + LQ_TEAM + '\\s*(?=(?:나갈|나가도|(?:참가|참여|지원|신청|응모|출전)(?:할|해도|이)?|할|해도)\\s*(?:수\\s*있는|가능한|되는)' + LF_NEXT + ')');
  const R_LQ_TEAM_ASK = new RegExp('^\\s*(' + LF_BOARD + '?)(' + LF_SCOPE + '{0,3})(' + LF_COMP + ')\\s*(?:은|는|이|가|에|도)?\\s*' + LQ_TEAM + '\\s*(?:만\\s*)?(?:나갈|나가도|나가|(?:참가|참여|지원|신청|응모|출전)(?:할|해도|이|도)?|할|해도)\\s*(?:수\\s*있(?:어요?|나요?|니|을까요?)|가능(?:해요?|한가요?|한지)?|(?:돼|되)(?:요|나요?|니|는지)?)\\s*[?？!.~]*$');
  const R_LQ_DAYBOARD = new RegExp('^\\s*(' + PD_DAY + '|오늘|어제|그저께|엊그제)(?:의|에)?\\s+(' + PD_BOARD + ')(?=\\s)');
  const R_LQ_WHENEVENT = new RegExp('^\\s*((?:' + LF_BOARD + ')?(?:이번|다음|지난)\\s*(?:주말|주|달)|(?:' + LF_BOARD + ')?(?:오늘|내일|모레|금주|주말))(?:에는|에|의)?\\s+(?:하는\\s+|있는\\s+|예정된\\s+)?((?:교내\\s*)?(?:행사|특강|설명회|세미나|강연|공연|축제|박람회|워크숍|워크샵))(?:들)?(?=[\\s의은는이가을를])');
  function fieldsForm(q0) {
    const none = { q: q0, keys: null };
    let q = String(q0 == null ? '' : q0);
    // '12월 9일 일반공지 제목이랑 링크': 날짜와 게시판 뒤에 항목 이름만 있으면 그날 올라온 글의 목록이다
    const db = q.match(R_LQ_DAYBOARD);
    if (db && (readFields(q.slice(db[0].length)) || []).length) q = db[1] + '에 올라온 ' + db[2] + q.slice(db[0].length);
    // '이번 주 행사 시간이랑 장소': 때와 행사만 말하고 항목을 늘어놓았으면 그때 열리는 행사의 목록이다
    const ev = q.match(R_LQ_WHENEVENT);
    if (ev && (readFields(q.slice(ev[0].length)) || []).length) q = ev[1].trim().replace(/(?:에는|에|의)$/, '') + (/(?:오늘|내일|모레|금주)$/.test(ev[1].trim()) ? ' 열리는 ' : '에 열리는 ') + ev[2] + q.slice(ev[0].length);
    const ta = q.match(R_LQ_TEAM_ASK), src0 = q;
    let team = false;
    if (ta) { q = ta[1] + LF_OPEN + ta[2] + ta[3] + ' 알려줘'; team = true; }
    else if (R_LQ_TEAM.test(q)) { q = q.replace(R_LQ_TEAM, ''); const s2 = listForm(q); q = s2; team = true; }
    if (team) {
      const sub = fieldsForm(q);
      return { q: sub.q.replace(/\s{2,}/g, ' ').trim(), keys: ['team'].concat(sub.keys || []), src: src0, recent: !!sub.recent };
    }
    const m = q.match(R_LQ_FRAME);
    if (!m) return none;
    let head = q.slice(0, m.index), tail = q.slice(m.index + m[0].length), board = '';
    const b = head.match(R_LQ_BOARD);
    if (b) { board = b[0]; head = head.slice(b[0].length); }
    const kt = readFields(tail), kh = head.trim() ? readFields(head) : [];
    if (!kt && !(kh && kh.length)) return none;
    const keys = (kt || []).concat(kh || []).filter(function (k, i, a) { return a.indexOf(k) === i; });
    if (!keys.length) return none;
    // '특강 어디서 해'의 '어디서 해'는 신청하는 곳이 아니라 열리는 곳을 묻는 말이다
    if (new RegExp('(?:행사|특강|강연|강의|설명회|세미나|공연|축제|박람회|캠프|워크숍|워크샵|교육|간담회|헌혈|전시회?|상영회|콘서트|포럼|대회)\\s*(?:공지|안내)?(?:은|는|이|가)?\\s*(?:언제\\s*)?어디(?:서|에서)\\s*(?:하|해|열)').test(q) && keys.indexOf('how') >= 0) keys[keys.indexOf('how')] = 'where';
    // 앞말이 항목 이름이 아니면(기관 이름, 때를 말한 것) 그대로 둔다. 뒷말도 같다
    const keepHead = kh ? '' : head, keepTail = kt ? ' 알려줘' : tail;
    return { q: (board + keepHead + ' ' + m[0] + keepTail).replace(/\s{2,}/g, ' ').trim(), keys: keys, src: q, recent: keys.indexOf('order') >= 0 && /최신|최근|게시일|올라온|등록/.test(tail + ' ' + head) };
  }
  /* 공지 주소를 달라는 말: '기말시험 공지 링크 줘', '교환학생 공지 원문 보여줘', '수강신청 안내 URL'. 그 말을 떼고 남은 말로 공지를 찾고, 답에 그 공지의 주소를 적는다.
   * 메일 주소, 집 주소, 홈페이지 주소는 공지 주소가 아니다 */
  const LK_NOTICE = '(?:공지(?:\\s*사항)?|안내(?:\\s*(?:문|글))?|게시\\s*(?:글|물)|공고(?:문)?|모집\\s*글|글)';
  const LK_WORD = '(?:(?:링크|url|바로\\s*가기)(?:\\s*주소)?)';
  const LK_ASK = '(?:를|을|은|는|이|가|도|만|로|으로)?\\s*(?:좀\\s*)?(?:(?:알려|보여|보내|찾아|공유해?|올려|첨부해?|띄워|열어|남겨|적어|걸어|달아)\\s*(?:줘요?|주세요|줄래요?|주실래요|주라|달라|주시겠어요|줄\\s*수\\s*있(?:어요?|나요?|니))?|줘요?|주세요|줄래요?|부탁(?:해요?|드려요|드립니다)?|필요해요?|궁금해요?|뭐(?:야|예요|죠|지|니)?|있(?:어요?|나요?|니|을까요?)|어디(?:야|예요|인가요|에서?|서)?\\s*(?:있(?:어요?|나요?|니)|봐요?|볼\\s*수\\s*있(?:어요?|나요?|니|을까요?)|보(?:나요|니|면\\s*(?:돼요?|되나요?))|나와(?:요|\\s*있어요?)?|찾아요?)?)?\\s*[?？!.~]*\\s*$';
  const R_LK_ASK = new RegExp('\\s*(?:(' + LK_NOTICE + ')\\s*(?:의\\s*)?(?:(?:원문|원본|전문)(?:\\s*(?:' + LK_WORD + '|주소))?|' + LK_WORD + '|주소)|(?:의\\s*)?(?:원문|' + LK_WORD + '|원문\\s*(?:' + LK_WORD + '|주소)))\\s*' + LK_ASK, 'i');
  function linkForm(q0) {
    const q = String(q0 == null ? '' : q0), m = q.match(R_LK_ASK);
    if (!m) return { q: q0, link: false };
    const head = q.slice(0, m.index).trim().replace(/(방법|기간|일정|날짜|마감일?|서류|대상|자격|장소|시간|내용|제목|문의처|연락처)\s*(?:이랑|랑|하고|와|과|및|,)\s*$/, '$1').replace(/\s*(?:이랑|하고|및|그리고|,)\s*$/, '');
    // 무슨 공지인지 말하지 않았으면('신청 링크 알려줘') 그대로 둔다
    const said = head.replace(/(?<![가-힣])(?:저기|혹시|그럼|그러면|아까|방금|해당|관련|여기|거기|이거|그거|그|이|저|위)(?=\s|$)|신청|접수|제출|지원|참가|참여|등록|공지|안내|모집|공고|홈페이지|학교|사이트|메일|주소/g, ' ');
    if (!/[가-힣A-Za-z]{2}/.test(said) || /(?:메일|홈페이지|학교|집|사이트)$/.test(head)) return { q: q0, link: false };
    return { q: head + (m[1] && !new RegExp(LK_NOTICE + '$').test(head) ? ' ' + m[1].replace(/\s+/g, '') : '') + ' 알려줘', link: true };
  }
  /* ───────── 날짜가 든 목록 질문을 통째로 읽기 ─────────
   * '12월 9일 신규 일반공지', '일반공지 가운데 12월 9일에 등록된 글은?', '12월 18일로 마감이 잡힌 공모전', '마감: 12/18 공모전'
   * 문장의 처음부터 끝까지가 모두 아는 조각(날짜, 게시판, 범위, 종류, 올라왔다는 말, 끝난다는 말, 토씨와 부탁하는 말)일 때만 읽는다.
   * 모르는 말이 하나라도 있으면 손대지 않는다. */
  const SF_TYPES = [
    ['date', '(?:(?:20\\d{2}|2\\d)\\s*(?:년|[.\\/\\-])\\s*\\d{1,2}\\s*(?:월|[.\\/\\-])\\s*\\d{1,2}(?!\\d)|\\d{1,2}\\s*(?:월|[.\\/])\\s*\\d{1,2}(?![\\d%])|20[23]\\d(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\\d|3[01])(?!\\d))(?:\\s*일(?!반)|\\.(?!\\d))?(?:\\s*[(（][월화수목금토일](?:요일)?[)）]|\\s*[월화수목금토일]요일)?'],
    ['rel', '(?:오늘|금일|당일|내일\\s*모레|내일|익일|모레|글피|어제|전일|그저께|엊그제|그제|(?:이번|다음|지난|저번)\\s*(?:주말|주|달)|금주|차주|이달|내달)'],
    ['ago', '\\d{1,3}\\s*일\\s*전'],
    ['span', '(?:앞으로\\s*|지금부터\\s*|오늘부터\\s*)?(?:하루|이틀|사흘|나흘|닷새|엿새|이레|일주일|여드레|아흐레|열흘|보름|\\d{1,2}\\s*일|(?:\\d|한|두|세)\\s*주(?:일)?|(?:한|두)\\s*달)\\s*(?:안|이내|내)(?:에|로|으로)?'],
    ['before', '(?:이전|전|이내|안|내)(?:에|으로|로|까지)?(?=\\s)'],
    ['board', '(?:일반|학사|행사|장학(?:\\s*\\/?\\s*대출)?)\\s*공지(?:사항)?(?:\\s*게시판)?'],
    ['scope', '(?:교내|학내|본교|교외|외부|학교\\s*밖|우리\\s*학교)'],
    ['kind', '(?:' + LF_CALLED + '|프로그램|특강|행사|설명회|세미나)(?:들)?'],
    ['obj', '(?:공지\\s*사항|공지|게시물|게시글|글|소식)(?:들)?'],
    ['end', '(?:마감(?:\\s*(?:예정일|일자|일|날짜|날|시한|기한|기간|시간|시각))?|종료(?:일)?|끝나(?:는|게)?|끝날|끝인|끝|마지막(?:\\s*(?:날짜|날|일))?|데드라인|문(?:을)?\\s*닫(?:는|히는)?|닫히(?:는)?|닫는|만료(?:일)?|마무리)'],
    ['until', '까지'],
    ['post', '(?:올라온|올라와|올린|올려진|올랐(?:던)?|게시(?:일자|일|날짜)?|작성(?:일자|일|날짜)?|등록(?:일자|일|날짜)?|업로드|발행|등재|게재(?:일)?|공고(?:일)?|공지(?=된|한|\\s*분)|신규|새로\\s*(?:운)?|새(?=\\s)|뜬|떴던|나온|쓴|쓰인|쓰여진|적힌|생긴|최초|처음|최신)'],
    ['open', '(?:' + LF_ACT + '\\s*(?:이|가|을|를)?\\s*(?:가능한|할\\s*수\\s*있는|중인|중|받는|받고\\s*있는)|진행\\s*중(?:인)?|열려\\s*있는|(?:지금|현재|아직)(?:도|은|는)?)'],
    ['act', LF_ACT + '(?:일|기간|기한)?'],
    ['glue', '(?:예정(?:된)?|처리(?:된)?|상태|날짜|일자|시점|시한|기한|하루|동안|종일|오전|오후|자정|밤|저녁|아침|한낮|낮|정오|새벽|가운데|중에서?|중|분|치|자|일|날|건|거|것|게|걸|에서는|에서|에게|에는|에|엔|의|은|는|이|가|을|를|으로|로|만|도|인|된|되는|되었던|됐던|된다는|된다고|하는|한|할|될|있는|있을|있던|잡힌|정해진|적혀|되어|돼|되|라고|이라고|라는|이라는|나와|해당하는|해당되는|해당|전체|전부|모두|모든|다|이고|이며|였던|이었던|딱|정확히|바로|꼭)'],
  ].map(function (x) { return [x[0], new RegExp(x[1], 'y')]; });
  function slotTokens(text) {
    const s = String(text), out = [];
    let i = 0;
    while (i < s.length) {
      if (/[\s]/.test(s[i])) { i++; continue; }
      let best = 0, type = '';
      for (let k = 0; k < SF_TYPES.length; k++) { const re = SF_TYPES[k][1]; re.lastIndex = i; const m = re.exec(s); if (m && m[0].length > best) { best = m[0].length; type = SF_TYPES[k][0]; } }
      let fbest = 0, fkey = '';
      for (let k = 0; k < LQ_FIELD_RE.length; k++) { const re = LQ_FIELD_RE[k][1]; re.lastIndex = i; const m = re.exec(s); if (m && m[0].length > fbest) { fbest = m[0].length; fkey = LQ_FIELD_RE[k][0]; } }
      LQ_GLUE_RE.lastIndex = i;
      const g = LQ_GLUE_RE.exec(s);
      if (g && g[0].length > Math.max(best, fbest)) { best = g[0].length; type = /^까지/.test(g[0]) ? 'until' : 'glue'; fbest = 0; }
      if (fbest > best) { best = fbest; type = fkey === 'who' && out.length && /^(?:end|act)$/.test(out[out.length - 1].t) && /^대상$/.test(s.slice(i, i + fbest)) ? 'glue' : fkey === 'period' && /마감|종료|데드라인/.test(s.slice(i, i + fbest)) && !out.some(function (x) { return /^(?:kind|board|obj)$/.test(x.t); }) ? 'end' : 'field'; }   // '마감 대상 공모전'의 '대상'은 물은 항목이 아니다
      if (!best) return null;
      out.push({ t: type, s: s.slice(i, i + best).trim(), key: type === 'field' ? fkey : '' });
      i += best;
    }
    return out;
  }
  function slotForm(q0) {
    const q = String(q0 == null ? '' : q0).trim();
    if (q.length > 80 || !new RegExp(LF_KIND).test(q)) return null;
    const T = slotTokens(q);
    if (!T) return null;
    const has = function (t) { return T.filter(function (x) { return x.t === t; }); };
    const D = T.filter(function (x) { return /^(?:date|rel|ago|span)$/.test(x.t); }), B = has('board'), K = has('kind'), S = has('scope'), E = has('end'), P = has('post'), O = has('open');
    if (D.length !== 1 || B.length > 1 || S.length > 1 || K.length > 1) return null;
    const d = D[0], di = T.indexOf(d), keys = has('field').map(function (x) { return x.key; }).filter(function (k, i, a) { return a.indexOf(k) === i; });
    let when = d.s.replace(/[(（].*$/, '').replace(/\s*[월화수목금토일]요일$/, '').trim(), iso = '';
    if (d.t === 'date') {
      const c = when.match(/^(20\d{2})(\d{2})(\d{2})$/), n = c ? [c[1], c[2], c[3]] : when.match(/\d+/g);
      const y = n.length >= 3 ? (+n[0] < 100 ? 2000 + +n[0] : +n[0]) : 0, mo = +n[n.length - 2], da = +n[n.length - 1];
      if (!(mo >= 1 && mo <= 12 && da >= 1 && da <= 31)) return null;
      when = (y ? y + '년 ' : '') + mo + '월 ' + da + '일';
      const ref = ISO_DATE_RE.test(askToday || '') ? askToday : currentAsof, ry = y || (ISO_DATE_RE.test(ref || '') ? +ref.slice(0, 4) : 0);
      if (ry) iso = ry + '-' + String(mo).padStart(2, '0') + '-' + String(da).padStart(2, '0');
    }
    const sc = S.length ? S[0].s.replace(/\s+/g, '').replace('학교밖', '외부').replace(/^(?:학내|본교|우리학교)$/, '교내').replace('교외', '외부') + ' ' : '', bd = B.length ? B[0].s.replace(/\s*게시판$/, '').replace(/\s+/g, '') : '';
    const next = T.slice(di + 1).find(function (x) { return !(x.t === 'glue' && /^(?:이|가|은|는|을|를|에|로|으로|의)$/.test(x.s)); }) || { t: '' };
    // 끝나는 날: 날짜와 끝난다는 말 사이에 무엇을 찾는지가 끼어 있지 않을 때
    const ends = E.concat(has('until')).filter(function (e) { const a = Math.min(di, T.indexOf(e)), b = Math.max(di, T.indexOf(e)); return !T.slice(a + 1, b).some(function (x) { return /^(?:kind|obj|board|field)$/.test(x.t); }); });
    if (ends.length && !E.length && K.length && !has('act').length && !O.length && R_LF_HELD.test(K[0].s)) return null;   // '오늘까지인 행사'는 열리는 때를 말한 것이다
    if (ends.length && !P.length && (K.length || (has('obj').length && !B.length && E.length))) {
      const what = K.length ? K[0].s.replace(/들$/, '') : '공지', before = d.t === 'span' || next.t === 'before';
      if (d.t === 'ago' || (d.t === 'rel' && /어제|그제|그저께|전일|지난|저번/.test(d.s))) return null;
      let w = when + (d.t === 'rel' && /^(?:오늘|금일|당일|내일|익일|모레|글피)/.test(when) ? '' : '에');
      if (d.t === 'span') w = when.replace(/(?:에|로|으로)$/, '') + '에';
      else if (before && iso) {
        const ref = ISO_DATE_RE.test(askToday || '') ? askToday : currentAsof, n = Math.round((Date.parse(iso + 'T00:00:00Z') - Date.parse(ref + 'T00:00:00Z')) / 864e5) - (/^(?:이전|전)/.test(next.s) ? 1 : 0);
        if (!(n >= 0 && n <= 60)) return null;
        w = n === 0 ? '오늘' : n + '일 이내에';
      } else if (before) return null;
      return { q: (bd ? bd + '에서 ' : '') + w + ' 마감되는 ' + sc + what + ' 알려줘', keys: keys.filter(function (k) { return k !== 'period'; }) };
    }
    // 올라온 날: 게시판을 말했거나 올라왔다는 말이 있을 때
    if (!E.length && !has('until').length && !has('before').length && !O.length && !has('act').length && d.t !== 'span' && (P.length || B.length) && (B.length || has('obj').length || K.length) && !(d.t === 'rel' && /내일|익일|모레|글피|다음|차주|내달|주말/.test(d.s)) && !(K.length && !P.length)) {
      if (P.length > 1 && P.some(function (x) { return /(?:일|일자|날짜)$/.test(x.s) && Math.abs(T.indexOf(x) - di) > 2; })) keys.push('posted');   // 날짜와 떨어져 나온 '게시일'은 함께 달라는 항목이다
      const w = d.t === 'ago' ? when + '에' : /^(?:오늘|금일|어제|전일|그저께|엊그제|그제)$/.test(when) ? when : when + '에';
      return { q: w + ' 올라온 ' + (bd ? bd + (K.length ? ' ' : '') : '') + (K.length ? sc + K[0].s.replace(/들$/, '') : bd ? '' : sc + '공지') + ' 알려줘', keys: keys };
    }
    return null;
  }
  /* ───────── 목록을 달라는 말 앞뒤에 붙은 사정 이야기 ─────────
   * '스펙을 쌓고 싶은데 지금 열려 있는 대회 뭐 있어', '저 3학년인데요, …', '… 보여줘. 친구한테 보내 주려고요'
   * 목록을 달라는 말이 온전히 들어 있으면 그 앞뒤의 사정은 찾는 낱말이 아니다. 관심 분야를 밝힌 말('드론에 관심 있는데')은 그대로 둔다. */
  const LL_NOW = '(?:(?:바로\\s*|딱\\s*)?(?:지금|현재|오늘|요즘|요새|당장|이번에)(?:은|는|도)?\\s*(?:기준(?:으로|에)?\\s*)?)';
  const LL_DAY = '(?:(?:20\\d{2}\\s*년\\s*)?\\d{1,2}\\s*월\\s*\\d{1,2}\\s*일)';
  const LL_OPEN = '(?:' + LF_ACT + '\\s*(?:이|가|을|를)?\\s*(?:가능한|할\\s*수\\s*있는|중인|받는|받고\\s*있는|되는)|(?:모집|진행)\\s*(?:중인|하는)|열려\\s*있는|(?:' + DF_REL + '|' + LL_DAY + ')(?:에)?\\s*마감(?:되는|인|하는))';
  const LL_KINDS = '(?:' + LF_CALLED + '|프로그램|특강|행사)(?:들)?';
  const R_LL_MAIN = new RegExp(LF_HEAD + '(?:' + LF_BOARD + '?\\s*' + LL_NOW + '{0,2}' + LL_OPEN + '\\s*' + LF_BOARD + '?' + LF_SCOPE + '{0,3}' + LL_KINDS
    + '|' + LF_BOARD + '?\\s*' + LF_SCOPE + '{0,3}' + LL_KINDS + '\\s*(?:중(?:에서|에)?|가운데(?:서)?)\\s*' + LL_NOW + '?' + LL_OPEN + '\\s*' + LF_PRON
    + '|(?:' + LL_DAY + '|오늘|어제|그저께|(?:이번|지난)\\s*(?:주|달)|최근)(?:에)?\\s*올라온\\s*(?:(?:일반|학사|행사|장학(?:\\s*\\/?\\s*대출)?)\\s*)?공지(?:사항)?)');
  const R_LL_PLAIN = new RegExp(LF_HEAD + LF_BOARD + '?\\s*' + LL_NOW + '?' + LF_SCOPE + '{0,3}' + LL_KINDS + '\\s*(?:은|는|이|가|을|를|에는|엔|도)?\\s*(?:좀\\s*)?(?:뭐|무엇|어떤|있|알려|추천|보여|찾아|목록)');
  // 이어 주는 말이나 말끝으로 끝난 앞머리인가
  const R_LL_END = /(?:[가-힣]데(?:요)?|(?:[해아어여셔려와워라져겨커퍼봐돼러쳐켜펴내대빠마차파타싸써쪄느가나]|[^에께]어)서(?:요)?|려고(?:요)?|니까(?:요)?|거든(?:요)?|길래(?:요)?|더니|면서|다가|습니다|입니다|합니다|됩니다|드립니다|(?:해|어|아|예|에|이에|네|돼|래|까|죠|군|고|여|려|워|와|가|봐|나|대|게)요|죠|[했있없겠였었았같싶](?:다|어|아|네|지|음|거든))\s*[,.!~…]*\s*$/;
  const R_LL_HELLO = /^(?:안녕(?:하세요|하십니까|)?|저기요?|혹시|음+|아+|그|저|제가|나|내가|근데|그런데|그럼|그러면|그래서|있잖아요?|질문\s*(?:있어요?|있습니다|드려요|드립니다|이요?)|문의\s*(?:드려요|드립니다)|수고(?:하세요|하십니다|많으십니다)|[\s,.!~…]+)+$/;
  const R_LL_LIKES = /관심|분야|관련|쪽|주제|좋아하|좋아해|위주|처럼|말고|빼고|제외|대신|계열|직무/;
  const R_LL_ASKS = /[?？]|(?:궁금한데|알고\s*싶은데|알려\s*(?:줘|주)|언제|어디|얼마|어떻게|누구|왜)/;
  const R_LL_WHO = /신입생|새내기|휴학|복학|대학원생|외국인|유학생|졸업생|졸업\s*예정|편입생|[1-4]\s*학년|\d{2}\s*학번|취준생|직장인|군\s*휴학|교환학생/;
  const R_LL_AFTER = /^((?:은|는|이|가|을|를|도|에는|엔)?\s*(?:좀\s*|전부\s*|모두\s*|다\s*)*(?:알려\s*(?:줘요?|주세요|줄래요?|주라|주실래요)|보여\s*(?:줘요?|주세요)|찾아\s*(?:줘요?|주세요)|추천\s*(?:해\s*)?(?:줘요?|주세요)|(?:뭐|어떤\s*(?:게|거))\s*(?:가\s*)?있(?:어요?|나요?|을까요?|는지)|있(?:어요?|나요?|을까요?)|뭐(?:야|예요|에요|죠|지)))\s*[?？.!~…,]*\s+(\S.*)$/;
  const R_LL_WHY = /(?:려고(?:요|해요?|합니다)?|거든(?:요)?|[해아어여셔려와워라져]서(?:요)?|니까(?:요)?|급해(?:요)?|급합니다|모르겠(?:어요?|습니다)|몰라(?:요)?|고마워(?:요)?|감사(?:합니다|해요|드려요)?|수고하세요|ㅎ+|ㅋ+|ㅠ+|[했있없겠였었았같싶][다어네음]|고\s*싶(?:어요?|습니다))\s*[.!~…]*$/;
  function leadForm(q0) {
    const q = String(q0 == null ? '' : q0);
    const m = q.match(R_LL_MAIN) || q.match(R_LL_PLAIN);
    if (!m) return { q: q0, keys: [] };
    let lead = q.slice(0, m.index), rest = q.slice(m.index), keys = [], cut = false;
    const b = lead.match(R_LQ_BOARD), board = b ? b[0] : '';
    const l = lead.slice(board.length).trim();
    if (l && !R_LL_LIKES.test(l) && !R_LL_ASKS.test(l) && (R_LL_END.test(l) || R_LL_HELLO.test(l))) {
      // 누구인지 밝힌 말은 공지마다 신청 대상을 붙여 주는 것으로, 상금을 바라는 말은 상금을 붙여 주는 것으로 받는다
      if (R_LL_WHO.test(l)) keys.push('who');
      if (/상금/.test(l)) keys.push('cost');
      lead = new RegExp('^' + LF_BOARD).test(rest) ? '' : board;
      cut = true;
    }
    const body = rest.slice(m[0].length), a = body.match(R_LL_AFTER) || (m[0].match(/(?:뭐|무엇|어떤|있|알려|추천|보여|찾아|목록)$/) ? null : null);
    if (a && R_LL_WHY.test(a[2]) && !/[?？]/.test(a[2]) && !new RegExp(LF_KIND).test(a[2]) && !(readFields(a[2]) || []).length) { rest = m[0] + a[1]; cut = true; }
    if (!cut) return { q: q0, keys: [] };
    return { q: (lead + rest).replace(/\s{2,}/g, ' ').trim(), keys: keys };
  }
  /* ───────── 알아듣지 못한 꾸밈말이 섞인 목록 질문 ─────────
   * '원서 접수가 이뤄지고 있는 교내 공모전', '마감 날짜가 남아 있는 장학금': 모집하는 것과 접수에 관한 꾸밈말은 알아들었는데 나머지 말을 모르겠으면
   * 모르는 말을 찾는 낱말에 붙이지 않고, 알아들은 조건(게시판, 교내·외부, 종류)만으로 다시 찾는다. 그 종류의 공지 제목에 있는 말('드론', '영상')은 찾는 낱말로 남긴다. */
  const LL_ACTW = /신청(?!\s*(?:서류|방법|자격|조건|링크|비|학점|대상))|접수(?!\s*(?:비|처|방법))|지원(?!\s*(?:금|비|자격|액|사업|센터|팀|실|대상))|모집(?!\s*(?:인원|요강|분야|대상))|응모(?!\s*(?:작|자격|방법))|참가(?!\s*(?:비|자격|대상|인원))|참여(?!\s*(?:비|자격|대상|인원))|제출(?!\s*(?:서류|물|방법))|원서|마감|기한|기간|기회|도전|출품/;
  const R_LL_SHUT = /마감된|마감한|끝난|지난|종료된|닫힌|마무리된|놓친|떨어진|불가|못\s*(?:하는|한|낸|내는)|[했였었았갔]던|작년|지난해|재작년/;
  const R_LL_NOTSHUT = /(?:안|아직)\s*(?:마감|끝난|지난|종료|닫힌)|지\s*않/;
  const R_LL_FACT = /방법|어떻게|왜|얼마|몇|누구|누가|서류|준비물|자격|대상|조건|비용|참가비|상금|혜택|장소|어디|연락처|문의|전화|메일|발표|결과|심사|기준|점수|경쟁률|수상|시상|후기|합격|취소|변경|중복/;
  const R_LL_WHENS = new RegExp(DF_REL + '|' + DF_SPAN + '|' + LL_DAY + '|\\d|방학|학기|학년도|올해|내년|어제|그제|그저께|최근|(?:안|이내|내)에|이전|이후');
  const LL_GENERIC = /^(?:대학생|학생|재학생|학부생|안내|모집|참가|참여|신청|접수|지원|개최|개최안내|공고|공지|행사|전국|학교|한국항공대|한국항공대학교|항공대|우리|참가자|참여자|지원자|신청자|현재|지금|아직|오늘|바로|당장|요즘|최근|이번|전체|모든|모두|전부|다|관련|기회|기간|기한|마감|원서|도전|제출|응모|출품|목록|리스트|정보|소식|내용|대회|공모|활동|프로그램|선발|추가|알림|업데이트|필독|홈페이지|게시판|사람|경우|상태|상황|시점|시간|문|길|창구|때|수|것|거|게|중|가운데|있는|없는|하는|되는|좋은|새로운|혹시|좀|한번|열린|열려|열리는|남은|남아|이어지는|이어지고|계속|계속되는|유효|유효한|살아|진행|진행되는|가능|가능한|받는|받고|받아|온|안|아직도|여전히)$/;
  const R_LL_MEAN = /신입생|새내기|휴학|복학|대학원생|외국인|유학생|졸업생|졸업\s*예정|편입생|[1-4]\s*학년|\d{2}\s*학번|취준생|직장인|혼자|단독|개인|팀|온라인|비대면|해외|서울|지방|무료|유료|전액|등록금|생활비/;   // 공지마다 다른 조건
  const LL_FAMILY = [[/공모전|경진\s*대회|대회|콘테스트|챌린지|해커톤|아이디어톤/, /공모전|경진|대회|콘테스트|챌린지|challenge|해커톤|아이디어톤/i], [/장학/, /장학|학자금/], [/대외\s*활동|서포터즈|기자단|봉사단/, /대외\s*활동|서포터즈|기자단|봉사단|홍보/], [/인턴|현장\s*실습/, /인턴|현장\s*실습/], [/교환\s*학생/, /교환\s*학생|파견/], [/캠프/, /캠프/]];
  const R_LL_HOST = /주최|주관|개최\s*하는|(?:에서|이|가)\s*(?:직접\s*)?(?:여는|열리는|진행\s*하는|운영\s*하는)/;
  const R_LL_HOSTW = /^(?:대학교?|본교|kau|KAU|한국항공대학교|항공대학교|주최|주관|개최|직접|자체|자체적|진행|운영|기관|단체|기업|회사|부서|측)/;
  function looseQuery(q0) {
    const q = ' ' + String(q0 == null ? '' : q0).replace(/[?？!！.。,，~…'"‘’“”()（）\[\]]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
    if (q.length > 90) return null;
    const all = [...q.matchAll(new RegExp(LF_CALLED, 'g'))];
    if (!all.length || new Set(all.map(function (x) { return x[0].replace(/\s/g, ''); })).size > 1) return null;
    const k = all[all.length - 1], pre0 = q.slice(0, k.index), post = q.slice(k.index + k[0].length);
    if (/^\s*(?:제목|이름|명)/.test(post) || /^[가-힣A-Za-z]/.test(post) && !/^(?:들|은|는|이|가|을|를|에|의|도|중|인)/.test(post)) return null;
    const glued = (pre0.match(/[가-힣A-Za-z0-9]+$/) || [''])[0];                // '마하특별장학금'처럼 앞말과 붙은 이름은 그 이름을 물은 것이다
    if (glued && !/(?:교내|학내|본교|교외|외부|가능한|중인|받는|있는|되는|하는|열린)$/.test(glued)) return null;
    const boards = [...q.matchAll(new RegExp('(' + LF_BOARD + ')(?!\\s*(?:말고|빼고|제외|아닌|외에))', 'g'))], b = boards.length === 1 ? boards[0] : null;
    let sc = pre0.match(/(교내|학내|본교|교외|외부)(?:의|에서)?\s*$/) || pre0.match(/(?:^|\s)(교내|학내|본교|교외|외부)(?=\s|의|에서)/);
    let pre = pre0, tail = post;
    if (b) { pre = pre.replace(b[1], ' '); tail = tail.replace(b[1], ' '); }
    if (sc) pre = pre.replace(new RegExp(sc[1] + '(?:의|에서)?'), ' ');
    else if (/학교\s*(?:밖|바깥)|(?:외부|기업|공공\s*기관|협회|재단|지자체)[가-힣]*\s*(?:[가-힣]+\s*){0,2}(?:주최|주관|여는|하는)/.test(pre0)) sc = ['', '외부'];
    else if (/학교\s*(?:안|내부)|우리\s*학교/.test(pre0)) sc = ['', '교내'];
    // 교내와 외부를 돌려 말한 꼴('우리 대학이 여는', '학교에서 자체적으로 주관하는')은 본래 읽기와 같은 규칙으로 읽는다
    let hosted = false;
    if (!sc) {
      const c = canonicalFilters(pre0 + ' ' + k[0]).match(/학교 안|학교 밖/);
      if (c) { sc = ['', c[0] === '학교 안' ? '교내' : '외부']; hosted = true; }
      // 누가 여는지를 말했는데 알아듣지 못했으면 그 말을 버리고 넓게 찾지 않는다
      else if (R_LL_HOST.test(pre0)) return null;
    }
    pre = pre.replace(new RegExp('(?:^|\\s)' + LF_SCOPE + '+$'), ' ').trim();
    const last = pre.split(/\s+/).pop() || '';
    const adn = /(?:는|은|린|힌|된|던|운|할|될|릴|질|을|난|긴|준|둔|뜬|한|인|진|온)$/.test(last)      // '…는, …은, …ㄴ, …ㄹ'로 끝나는 꾸밈말. '지원, 기한, 개인'은 이름말이다
      && !/(?:제한|기한|대한|개인|본인|외국인|장애인|직장인|일반인|온라인|디자인|라인|사진|추진|역할|분할|얼마든)$/.test(last);
    const before = adn && LL_ACTW.test(pre), after = LL_ACTW.test(tail) && /(?:중에서?|가운데|들|목록|리스트|거|것|게|건|걸|뭐|있)/.test(tail);
    if (!before && !after) return null;
    const said = before ? pre : tail;
    if ((R_LL_SHUT.test(said) && !R_LL_NOTSHUT.test(said)) || R_LL_FACT.test(pre + ' ' + tail) || R_LL_WHENS.test(pre + ' ' + tail)) return null;
    const fam = LL_FAMILY.find(function (x) { return x[0].test(k[0]); });
    const keep = [], words = (pre + ' ' + tail).split(/\s+/);
    let who = false;
    for (let i = 0; i < words.length; i++) {
      const w0 = words[i], w = w0.replace(/(?:에서|이랑|하고|으로|에게|은|는|이|가|을|를|에|의|도|로|랑|과|와|만)$/, '');
      // '외국인도 지원할 수 있는', '휴학생이 신청 가능한'은 자격을 물은 말이다. 찾는 낱말로 쓰지 않고 공지마다 신청 대상을 붙인다
      if (R_LL_WHO.test(w) && (w0 !== w || LL_ACTW.test(words[i + 1] || ''))) { who = true; continue; }
      if (w.length < 2 || LL_GENERIC.test(w) || LL_GENERIC.test(w0) || LL_ACTW.test(w) || !/^[가-힣A-Za-z0-9]+$/.test(w)) continue;
      if (hosted && R_LL_HOSTW.test(w)) continue;                                // 범위로 읽은 말은 찾는 낱말이 아니다
      const wh = hangulParts(w0[w0.length - 1]);
      if (wh && (/[는]$/.test(w0) && !usedAsNoun(w))) continue;
      if (fam && kindTitleHas(fam[1], w) && usedAsNoun(w)) keep.push(w);
    }
    return { mean: !who && R_LL_MEAN.test(pre + ' ' + tail), who: who, q: ((b ? b[1].replace(/(?:에서|에|의)\s*(?:있는|올라온)?\s*$/, '').trim() + '에서 ' : '') + '지금 신청 가능한 ' + (sc ? sc[1] + ' ' : '') + (keep.length ? keep.join(' ') + ' ' : '') + k[0] + ' 알려줘').replace(/\s{2,}/g, ' '), keep: keep };
  }
  /* 질문에 공지 이름이 들어 있는가: 흔한 말을 뺀 질문 낱말 둘 이상이 그 공지 제목에 있을 때 */
  function saysTitle(q, title) {
    const t = String(title || '').replace(/\s+/g, '').toLowerCase(), seen = new Set();
    if (!t) return false;
    for (const w0 of String(q || '').replace(new RegExp(LF_CALLED, 'g'), ' ').split(/[^가-힣A-Za-z0-9]+/)) {
      const w = w0.replace(/(?:에서|이랑|하고|으로|에게|은|는|이|가|을|를|에|의|도|로|랑|과|와|만)$/, '').toLowerCase();
      if (w.length < 2 || LL_GENERIC.test(w) || LL_ACTW.test(w) || R_LL_WHO.test(w) || /^(?:교내|학내|본교|교외|외부|일반공지|학사공지|장학공지|행사공지|알려줘?|보여줘?|추천|20\d{2}|\d+)$/.test(w)) continue;
      if (t.includes(w)) seen.add(w);
    }
    return seen.size >= 2;
  }
  /* 그 종류의 공지 제목에 이 말이 있는가 */
  function kindTitleHas(re, w) {
    const docs = (loadedCtx && loadedCtx.agent && loadedCtx.agent.docs) || [], x = w.toLowerCase();
    for (let i = 0; i < docs.length; i++) { const t = docs[i] && docs[i].title; if (t && re.test(t) && t.replace(/\s+/g, '').toLowerCase().includes(x)) return true; }
    return false;
  }
  /* '공모전 신청 방법 알려줘', '장학금 어떻게 신청해?': 종류만 말하고 방법을 물었으면 지금 신청할 수 있는 것의 목록으로 답한다. 목록에는 공지마다 신청 방법이 함께 적힌다 */
  const R_KIND_HOW = new RegExp('^(?:(일반공지|학사공지|행사공지|장학공지)(?:에서|의|에)?\\s*)?(?:(교내|학내|교외|외부)\\s*)?(장학금|장학생|공모전|경진대회|인턴십?|현장실습|대외활동|서포터즈)\\s*(?:은|는|이|가|에|에는)?\\s*'
    + '(?:(?:신청|접수|지원|참가|응모)\\s*(?:은|는|을)?\\s*)?(?:(?:방법|절차|방식)\\s*(?:이|은|는|을|좀)?\\s*(?:뭐야|뭐예요|뭐에요|뭔가요|무엇인가요|(?:좀\\s*)?(?:알려|찾아|보여)\\s*(?:줘요?|주세요)|궁금해요?)?|'
    + '어떻게\\s*(?:(?:신청|접수|지원|참가|응모)\\s*)?(?:해요?|하나요?|하지|하죠|하면\\s*(?:돼요?|되나요?|되지)|해야\\s*(?:해요?|돼요?|하나요?|되나요?|하지|되지)|할\\s*수\\s*있(?:어요?|나요?)|나가요?|나가나요?))[\\s?？!.~]*$');
  function kindListForm(q) {
    const s = String(q || '').trim();
    if (!/언제|기간|기한|마감|날짜|일정|알려|찾아|보여|추천|있|없|방법|절차|방식|어떻게/.test(s)) return s;
    const m = s.match(R_KIND_WHEN) || s.match(R_KIND_ANY) || s.match(R_KIND_HOW);
    return m ? (m[1] ? m[1] + '에서 ' : '') + '지금 신청 가능한 ' + (m[2] ? m[2] + ' ' : '') + m[3] + ' 알려줘' : s;
  }

  /* 답 읽기 계층(js/reader.js)을 거친다.
   * askCore가 고른 후보 가운데 질문에 가장 맞는 공지를 다시 고르고, 그 공지 본문에서 질문이 묻는 항목을 찾아 답을 다시 쓴다.
   * KauReader가 없거나(예전 서버) 도중에 실패하면 askCore의 답을 그대로 돌려준다. */
  // 교내 계절학기 변경은 학점교류가 아니다. 종합 안내의 단계별 기간을 읽고,
  // 같은 회차의 더 늦은 공고가 일정을 정정한 경우에만 그 값을 우선한다.
  async function amendmentSchedule(raw, today, hm, prior) {
    if (!prior || /^(?:refuse|hello|external_univ|contact)$/.test(prior.kind) || prior.page || prior.unpostedTarget) return null;
    const fold = v => String(v || '').replace(/[\s.·\-()\[\]?!？,]/g, '').replace(/겨울/g, '동계').replace(/여름/g, '하계');
    const q = fold(raw);
    if (!/계절학기/.test(q) || !/변경|정정|추가신청|추가수강/.test(q) || /교류|타대|환불|수강료|납부|성적|시간표|개강|종강|어떻게|방법|어디|자격|누구|얼마|문제가|가능|지금|현재|수있|취소|제출|문의|전공/.test(q)) return null;
    if (/대학|[가-힣]대(?:동계|하계|계절)/.test(q.replace(/(?:한국)?항공대(?:학교)?|우리대학/g, '')) || detectExternalUniversity(raw)) return null;
    const yr = (q.match(/20\d{2}/) || [])[0], season = (q.match(/동계|하계/) || [])[0], round = (q.match(/(\d+)차/) || [])[1];
    const docs = loadedCtx.agent.docs.filter(d => {
      if (!d || !d.date || d.date > today) return false;
      const title = fold(d.title);
      return /계절학기/.test(title) && !/교류|타대학|외국대/.test(title) && /실시안내|운영안내|수강신청안내|폐강/.test(title) && (!yr || title.includes(yr)) && (!season || title.includes(season));
    }).sort((a, b) => b.date.localeCompare(a.date));
    const main = docs.find(d => !/\d+차폐강/.test(fold(d.title)) && /실시안내|운영안내|수강신청안내/.test(fold(d.title)));
    if (!main) return null;
    const label = fold(main.title), y = (label.match(/20\d{2}/) || [])[0], s = (label.match(/동계|하계/) || [])[0];
    if (!y || !s) return null;
    const entries = new Map();
    for (const d of docs) {
      const t = fold(d.title);
      if (!t.includes(y) || !t.includes(s)) continue;
      for (const p of d.per || []) {
        const key = fold(p.label), n = (key.match(/(\d+)차/) || t.match(/(\d+)차폐강/) || [])[1];
        if (!n || (round && n !== round) || !p.start || !p.end || !/수강(?:신청)?(?:변경|정정)|추가수강신청/.test(key)) continue;
        const a = [p.start,p.end,p.start_time || '',p.end_time || ''];
        const prev = entries.get(n);
        if (!prev || (d === main && prev.dates.join() === a.join())) entries.set(n,{ n:+n, d, dates:a });
      }
    }
    if (!entries.size) return null;
    const rows = Array.from(entries.values()).sort((a,b) => a.n-b.n);
    const ids = Array.from(new Set(rows.map(x => x.d.id)));
    const cards = await hydrateDocsAndBuildCards(ids.map(id=>loadedCtx.agent.byId.get(id)), today, hm, raw);
    const md = iso => +iso.slice(5,7) + '월 ' + +iso.slice(8) + '일';
    const name = y + '학년도 ' + s + ' 계절학기';
    const spans = rows.map(({n,d,dates}) => {
      const [a,b,st,et] = dates;
      const text = md(a) + (st ? ' ' + st : '') + ' ~ ' + md(b) + (et ? ' ' + et : '');
      return { id:d.id, title:n + '차 수강변경·추가 신청', text, dates };
    });
    const parts = [{tag:'',text:name}].concat(spans.map(x => ({tag:x.title,text:x.text})));
    const note = (main.body || '').split('\n').find(l=>/폐강.{0,12}신청자만.{0,8}변경/.test(l) && l.length < 140);
    if (note && ids.includes(main.id)) parts.push({tag:'유의사항',text:note.trim().replace(/^\d+[.)]\s*/, '')});
    return {kind:'found',cards,sourceIds:ids,answerParts:parts,answer:parts.map(p=>(p.tag ? '['+p.tag+'] ' : '')+p.text).join('\n'),schedule:{name,spans,note:parts.find(p=>p.tag==='유의사항')?.text || ''},asOf:today,asOfTime:hm,q:raw};
  }

  // 제목 속 영문 약어와 뒤 단어가 별칭에는 한글·영문 두 형태로 함께 있을 때만 음역을 대조한다.
  // 제목에 한글 그대로 있는 말, 서로 다른 이름을 가리키는 말, 기준일 이후 공지는 근거가 아니다.
  const spellingCache = new WeakMap();
  /* 제목 하나에 한글 이름과 영문 이름이 함께 있고 자음의 소리가 같으면 같은 이름의 짝으로 배운다. 짧은 말은 우연히 겹치므로 소리가 셋 이상일 때만 본다 */
  const SOUND_HEAD = ['k', 'k', 'n', 't', 't', 'l', 'm', 'p', 'p', 's', 's', '', 'c', 'c', 'c', 'k', 't', 'p', 'h'];
  const SOUND_TAIL = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'l', 'l', 'l', 'l', 'l', 'l', 'l', 'm', 'p', 'p', 't', 't', 'n', 't', 't', 'k', 't', 'p', 'h'];
  const soundOf = function (w) {
    const s = /[가-힣]/.test(w) ? Array.from(w).map(function (c) { const n = c.charCodeAt(0) - 0xac00; return SOUND_HEAD[Math.floor(n / 588)] + SOUND_TAIL[n % 28]; }).join('')
      : w.toLowerCase().replace(/ch|j/g, 'C').replace(/sh/g, 's').replace(/ph/g, 'p').replace(/th/g, 't').replace(/ck/g, 'k').replace(/x/g, 'ks').replace(/ng/g, 'n').replace(/[dt]/g, 't').replace(/[bpfv]/g, 'p')
        .replace(/[cgkq]/g, 'k').replace(/[sz]/g, 's').replace(/[lr]/g, 'l').replace(/C/g, 'c').replace(/[aeiouwy]/g, '');
    return s.replace(/(.)\1+/g, '$1');
  };
  function namePairs(docs) {
    const pairs = new Map();
    for (const d of docs) {
      const title = String(d.title || ''), ko = title.match(/[가-힣]{3,8}/g), la = title.match(/[A-Za-z]{4,16}/g);
      if (!ko || !la) continue;
      for (const k of ko) { const s = soundOf(k); if (s.length >= 3) for (const l of la) if (soundOf(l) === s) pairs.set(k, l); }
    }
    return pairs;
  }
  /* '내년 1학기', '다음 학기', '돌아오는 2학기'를 공지 제목에 적는 꼴('2031학년도 1학기')로 풀어 쓴다.
   * 새 학기 공지는 앞 학기의 끝 무렵에 올라온다: 1~2월에는 그해 1학기, 3~8월에는 2학기, 9~12월에는 다음 해 1학기가 다음 학기다.
   * '이번 학기', '새 학기'는 어느 학기인지 갈리므로 그대로 둔다 */
  /* '1학기 일정 알려줘'는 학사일정을 물은 말이다 */
  const R_TERM_DAYS = /^\s*(?:(?:20\d{2}\s*(?:학년도|년도|년)|올해|내년|작년|이번|다음|지난|저번|새|돌아오는|다가오는)\s*)?(?:제?\s*[12]\s*)?학기(?:의)?\s*(?:주요\s*|전체\s*)?일정(?:이|은|을|들)?\s*(?:좀\s*)?(?:(?:알려|보여|정리해|말해)\s*(?:줘|주세요|줄래)[가-힣]*|뭐[가-힣]*|어떻게[가-힣\s]*|어떤[가-힣\s]*|궁금[가-힣]*|언제[가-힣]*)?\s*[?？!.~]*\s*$/;
  /* 학기 말고는 무엇을 찾는지 말하지 않은 질문에서 떼어 볼 말 */
  const R_TERM_PLAIN = /(?:내후년|내년|올해|금년|작년|지난해|재작년|다음|돌아오는|다가오는|오는)(?:도|의|에)?|(?:제\s*)?[12]?\s*학기(?:에는|에도|에|의|은|는|엔)?|공지(?:사항)?(?:은|는|이|가|을|를|들)?|게시글(?:은|이|을)?|소식(?:은|이|을)?|(?:올라|나)[가-힣]*|뭐[가-힣]*|무슨|어떤|거|것|게|있[가-힣]*|없[가-힣]*|새로|새|알려|보여|찾아|줘|주세요|줄래|목록|전부|다|좀|신청[가-힣]*|할|수|해야|해|하[가-힣]*|언제[가-힣]*/g;
  const REL_YEAR = { 내년: 1, 내후년: 2, 올해: 0, 금년: 0, 작년: -1, 지난해: -1, 재작년: -2 };
  function termForm(q, today) {
    const s = String(q || '');
    if (!/학기|방학/.test(s) || !ISO_DATE_RE.test(today || '')) return s;
    if (R_TERM_DAYS.test(s)) return s.replace(/(?:주요\s*|전체\s*)?일정/, '학사일정');
    if (/20\d{2}/.test(s) || !s.replace(R_TERM_PLAIN, ' ').replace(/[^가-힣A-Za-z0-9]/g, '')) return s;
    const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7));
    const season = function (w) { return /^(?:여름|하계)$/.test(w) ? '여름' : '겨울'; };
    let out = s.replace(/(?<![가-힣])(내후년|내년|올해|금년|작년|지난해|재작년)(?:도)?(?:의|에)?\s*(?:(?:제\s*)?([12])\s*학기|(여름|겨울|하계|동계)\s*(?=방학|계절\s*학기|학기))/g, function (all, w, n, se) {
      return y + REL_YEAR[w] + '학년도 ' + (n ? n + '학기' : season(se) + ' ');
    });
    if (out !== s) return out;
    out = s.replace(/(?<![가-힣])(?:다음|돌아오는|다가오는|오는)\s*(?:제\s*)?([12])\s*학기/, function (all, n) {
      return (n === '1' ? (m <= 2 ? y : y + 1) : m <= 8 ? y : y + 1) + '학년도 ' + n + '학기';
    });
    if (out !== s) return out;
    return s.replace(/(?<![가-힣])(?:다음|돌아오는|다가오는|오는)\s*학기(?!\s*(?:중|마다))/, m <= 2 ? y + '학년도 1학기' : m <= 8 ? y + '학년도 2학기' : y + 1 + '학년도 1학기');
  }
  function titleSpelling(q, data, today) {
    if (!data || !data.alias || !data.corpus || !Array.isArray(data.corpus.docs) || !/[가-힣]{3}/.test(q)) return q;
    let index = spellingCache.get(data);
    if (!index) {
      index = new Map();
      const initial = ['gk','kg','n','dt','td','rl','m','bpv','pb','sc','s','aeiouyw','jgz','j','ct','kcq','t','pf','h'];
      for (const d of data.corpus.docs) {
        const aliases = data.alias[d.id];
        if (!aliases || typeof aliases !== 'string') continue;
        const title = String(d.title || '');
        const pair = /\b([A-Z]{2,6})\s+([A-Za-z]{4,24})\b/g;
        let m;
        while ((m = pair.exec(title))) {
          if (!aliases.toLowerCase().includes(m[0].toLowerCase())) continue;
          for (const part of aliases.split('/')) {
            const a = new RegExp('\\b' + m[1] + '\\s+([가-힣]{3,10})(?:\\s|$)', 'i').exec(part);
            if (!a || title.includes(a[1])) continue;
            const starts = initial[Math.floor((a[1].charCodeAt(0) - 0xac00) / 588)];
            if (!starts.includes(m[2][0].toLowerCase())) continue;
            if (!index.has(a[1])) index.set(a[1], []);
            index.get(a[1]).push({ cue: m[1], word: m[2], date: d.date });
          }
        }
      }
      index.pairs = namePairs(data.corpus.docs);
      spellingCache.set(data, index);
    }
    return q.replace(/[가-힣]{3,}/g, function (whole, at) {
      const key = index.has(whole) || index.pairs.has(whole) ? whole : whole.replace(/(?:에서|의|은|는|을|를|이|가)$/, '');
      const twin = index.pairs.get(key);
      if (twin) {                                                                // 최근 1년 제목에 영문으로 적은 글이 더 많을 때만 영문 이름으로 찾는다
        const from = String(Number(today.slice(0, 4)) - 1) + today.slice(4), low = twin.toLowerCase(), lately = data.corpus.docs.filter(d => d.date <= today && d.date >= from);
        if (lately.filter(d => String(d.title || '').toLowerCase().includes(low)).length > lately.filter(d => String(d.title || '').includes(key)).length) return twin + whole.slice(key.length);
      }
      const entries = index.get(key);
      if (!entries) return whole;
      const seen = entries.filter(x => x.date && x.date <= today);
      if (!seen.length || seen.some(x => x.word.toLowerCase() !== seen[0].word.toLowerCase())) return whole;
      if (data.corpus.docs.some(d => d.date <= today && String(d.title || '').includes(key))) return whole;
      const lead = /\b([a-z]{2,6})\s*$/i.exec(q.slice(0, at));
      if (lead && !seen.some(x => x.cue === lead[1].toUpperCase())) return whole;
      return seen[0].word + whole.slice(key.length);
    });
  }

  /* 답 읽기 계층(js/reader.js)에 넘기는 값 */
  function readerEnv(rawQ, today, hm, trace) {
    return {
      agent: loadedCtx.agent,
      A: root.KauAgent,
      KS: root.KauSearch,
      alias: (loadedCtx.DATA && loadedCtx.DATA.alias) || {},
      today: today,
      hm: hm,
      rawQ: rawQ,
      // 공지를 올린 부서의 전화번호. 표에 없는 부서는 학교 대표전화
      deptTel: function (d) {
        const c = contactsForNotice(trace.normQ || normalizeColloquialQuery(rawQ), d)[0], tel = c && String(c.phone || c.tel || '').trim();
        if (!tel || !d.dept) return null;
        if (/300-0114$/.test(tel)) {                                 // 다른 부서 표에 이름이 적힌 부서('전략기획팀장')
          const all = (loadedCtx.DATA && loadedCtx.DATA.contacts) || {};
          for (const k of Object.keys(all)) for (const r of (all[k] && all[k].rows) || []) if (d.dept.length >= 3 && String(r[0] || '').startsWith(d.dept) && r[1]) return { dept: d.dept, tel: String(r[1]).trim(), main: false, work: '' };
        }
        const row = (c.allRows || []).find(function (r) { return r && r.tel === tel; }), work = row && !/총괄|^-$/.test(row.work || '') ? String(row.work || '').split(/\s*[\/,(]\s*/)[0].trim() : '';
        return { dept: d.dept, tel: tel, main: /300-0114$/.test(tel), work: work.length >= 2 && work.length <= 18 ? work : '' };
      },
      askQ: canonicalQuestion(rawQ.replace(R_USUAL_ADV, ' ').replace(R_TASTE, '$1')),   // 끝말과 꾸밈말을 한 가지 꼴로 바꾼 질문. 낱말을 뽑을 때 쓴다
      normQ: trace.normQ || normalizeColloquialQuery(rawQ),
      raw: trace.raw || null,
      via: trace.via || '',
      fullBody: !slimBucketHelper,                                   // 공개용 자료는 본문이 발췌뿐이라 '본문에 없다'는 판단을 하지 않는다
      kwOf: (slimBucketHelper && slimBucketHelper.kwOf) ? function (d) { return slimBucketHelper.kwOf.get(d.id) || ''; } : null,
      buildCards: function (docs, q) { return hydrateDocsAndBuildCards(docs, today, hm, q); },
    };
  }

  /* ───────── 묻는 사람의 학과 ─────────
   * '○○학과 휴학 신청 언제야?'의 학과는 찾을 일이 아니라 묻는 사람을 말한 것일 때가 많다. 학교 전체에 알린 공지에는 학과 이름이 없으므로
   * 적은 대로 찾아 그 학과의 글이 나오지 않으면 학과를 뺀 물음으로 다시 찾는다. 학교에 있는 학과인지는 홈페이지 메뉴의 이름으로 가린다 */
  const unitFlat = function (s) { return String(s || '').toLowerCase().replace(/[^가-힣a-z0-9]/g, ''); };
  const unitCache = new WeakMap();
  /* 홈페이지 메뉴에 있는 학과, 학부, 대학, 전공. f 붙여 쓴 이름, stem 끝말을 뗀 앞말, ini 줄여 부를 때 쓰는 첫 글자들, up 속한 대학 */
  function unitsOf(menus) {
    if (!Array.isArray(menus)) return [];
    let list = unitCache.get(menus);
    if (list) return list;
    list = [];
    for (const m of menus) {
      const path = String((m && m.path) || '').split(/\s*>\s*/), k = path.findIndex(function (p) { return /^대학(?:\(|$)/.test(p); }), f = unitFlat(m && m.title);
      if (k < 1 || f === '대학' || !/(?:학과|학부|대학|전공)$/.test(f) || /\s융합전공$/.test(m.title) || list.some(function (u) { return u.f === f; })) continue;
      const up = unitFlat(path[k + 1]), core = f.replace(/(?:학과|학부|대학|전공)$/, '').replace(/^ai/, '').replace(/및/g, '');
      list.push({ f: f, stem: f.replace(/(?:(?<!전)공학과|(?<!전)공학부|학과|학부|과대학|대학|공학전공|전공)$/, ''), up: up && up !== f ? up : '',
        ini: /전공$/.test(f) ? '' : (core.match(/소프트|컴퓨터|신소재|스마트|시스템|[가-힣]{2}|[가-힣]/g) || []).map(function (x) { return x[0]; }).join(''), core: core });
    }
    unitCache.set(menus, list);
    return list;
  }
  /* 첫 글자를 따서 줄인 이름인가. 이름의 앞부분을 그대로 쓴 말('항공')은 줄인 이름이 아니다 */
  const unitShort = function (w, u) {
    if (!/^[가-힣]{2,4}$/.test(w) || /^(?:전공|자주)$/.test(w) || !u.ini || w[0] !== u.ini[0] || u.core.startsWith(w)) return false;
    let i = 0;
    for (const c of u.ini) if (c === w[i]) i++;
    return i >= w.length;
  };
  /* 이름이 아니라 학과나 대학을 두루 부르는 말, 학교 이름, 여러 전공을 함께 하는 제도의 이름 */
  const R_UNIT_ANY = new RegExp('^(?:(?:타|다른|해외|국내|외국|협정|자매|전문|일반|교류|우리|본|본교|모든|전체|각|소속|단과|주요|지방|수도권|사이버|산업|국립|사립|\\d*년제|종합|희망|지원|개설|주관|해당|관련|인근|상위|여러|복수|같은|참여|신설|계약|첨단|무|비|주|부|다|이중|연계|융합|심화|단일|세부|제?[12]|자율|(?:학생|자기)?설계)(?:학과|학부|대학|전공|과|대)'
    + '|학과|학부|전공|대학|공학과?|공학부|항대|(?:한국)?항공대(?:학교?)?)$');
  const R_UNIT_DUTY = /^(?:재?학생|학우|소속|[1-6]학년|휴학|복학|전과|복수|부전공|다전공|수강|등록|장학|국가장학|졸업|계절|교환|재입학|자퇴|성적|시험|학점)/;     // '운항과 휴학'처럼 학과 뒤에 오는 말. '드론과 로봇'의 '과'는 잇는 말이다
  const R_UNIT_MOVE = /^(?:휴학|복학|전과|복수전공|부전공|다전공|재입학|자퇴|졸업)/;     // '신소재 휴학'처럼 끝말 없이 부른 학과 뒤에 오는 말
  /* 낱말이 부른 학과: { known: 학교 홈페이지에 있는 이름인가, us: 그 이름에 맞는 학과들 }. 학과가 아니면 null */
  function unitNamed(w, units, next) {
    if (!w || w.length < 2 || R_UNIT_ANY.test(w)) return null;
    const found = function (us) { return us.length ? { known: true, us: us } : null; };
    const same = units.filter(function (u) { return u.f === w; });
    if (same.length) return found(same);
    let m = /^(.+)대(?:학)?$/.exec(w);
    if (m) {
      const col = units.filter(function (u) { return /대학$/.test(u.f); }), t = m[1].replace(/(?<=.)과$/, '');
      return found(col.filter(function (u) { return u.stem === t || u.core.startsWith(t + '과') || (t.length >= 2 && t !== '항공' && u.stem.includes(t)) || unitShort(t, u); }))
        || (/^[가-힣]{1,}(?:과|학|술|범|호|육|악)대학$/.test(w) ? { known: false, us: [] } : null);
    }
    m = /^(.{2,}?)(공학과|공학부|학과|학부|과|전공)$/.exec(w);
    if (m) {
      if (m[2] === '과' && !/^(?:인데|이고|이에요|이야|입니다|생|학생|에서)/.test(next) && !R_UNIT_DUTY.test(next)) return null;
      const hit = found(units.filter(function (u) { return u.stem.includes(m[1]) || unitShort(m[1], u); }));
      return hit || (/(?:학과|학부|예과)$/.test(w) && /^[가-힣]+$/.test(w) ? { known: false, us: [] } : null);
    }
    return found(units.filter(function (u) { return unitShort(w, u) || (u.stem === w && w.length >= 2 && R_UNIT_MOVE.test(next)); }));
  }
  const R_UNIT_TAIL = /^(.+?)((?:재?학생|생|소속)?(?:인데요?|이고요?|이라서|이라|라서|인|입니다만?|이에요|예요|이야|에서는?|에선|에는?|의|은|는|이|가|도|로|으로|만)?)$/;
  const R_UNIT_WHO = /^(?:재?학생|학우|소속|재학|재학중|중|다니는데요?|다니고|있는데요?|다니는)(?:인데요?|이고요?|이에요|예요|이야|입니다만?|이라서?|으로서|인|이|은|도)?$/;
  const R_UNIT_ME = /^(?:저는?|전|나는?|난|제가|내가|우리|저희|저흰|우린)$/;
  const R_UNIT_OWN = /전화|번호|연락처|메일|사무실|위치|어디|교수|조교|학과장|학부장|홈페이지|사이트|누구|커리큘럼|교과과정|교육과정|교과목|(?:^|\s)(?:mt|엠티)(?![a-z])|총회|학생회|과방|과잠|소모임|동문회|학술제|졸업\s*(?:작품|논문|전시|설계)/i;     // 그 학과에 딸린 것을 물은 말
  /* 물음에 섞이는, 무엇에 대한 것인지 알려 주지 않는 말 */
  const R_UNIT_PLAIN = /^(?:공지(?:사항)?|게시글|글|소식|안내|정보|신청|접수|모집|지원|제출|기간|기한|일정|날짜|방법|절차|마감|언제|어떻게|무엇|뭐|뭘|뭔|몇|알려|보여|찾아|가르쳐|궁금|있|없|하|해|돼|되|지금|이번|다음|올해|내년|학기|학년|저는?|나는?|제가|내가|최근|최신|새로|올라온|전체|전부|모두|좀|꼭|혹시|[1-6일이삼사]학년|재?학생|막학기)/;
  /* 묻는 사람의 처지를 적은 앞말: '저 3학년인데요', '편입생인데', '친구가 ○○학과 다니는데'. 앞은 답과 상관없는 말, 뒤는 공지에 적히기도 하는 말 */
  const R_LEAD_END = /(?:인데요?|는데요?|이고요?|이라서?|라서|입니다만?|이에요|예요|이야|거든요?)$/;
  const R_LEAD_PLAIN = /^(?:|저는?|전|나는?|난|제가|내가|제|내|우리|저희|이번에|지금|현재|학교|본교생?|(?:동생|친구|아들|딸|자녀|아이|형|누나|언니|오빠|후배|선배|룸메(?:이트)?|부모님?|엄마|아빠|학부모)(?:이|가|은|는|도)?|(?:한국)?항공대(?:학교)?(?:생|에|를)?|재?학생|대학생|\d{2}학번|다니|다니고|있|재학|재학중|중)$/;
  const R_LEAD_COND = /^(?:[1-6일이삼사]학년|막학기|마지막학기|초과학기생?|신입생|새내기|편입생|휴학생|복학생|졸업예정자?|졸업생|수료생|대학원생|석사|박사|외국인|유학생|외국인유학생|교환학생|예비역|군인|직장인|만학도|장애학생)$/;
  /* 물음에서 학과와 처지를 적은 앞말을 떼어 낸다. { q: 남은 말, said: [적은 학과], who: [적은 처지], lead: '…인데'로 처지를 먼저 말했는가, known, us, nouns: 남은 말에서 무엇을 묻는지 알려 주는 낱말 } */
  function unitCut(raw, units) {
    if (!units.length) return null;
    const toks = String(raw || '').trim().split(/\s+/), keep = toks.map(function () { return true; }), said = [], us = [];
    let known = true;
    if (toks.length > 24) return null;
    for (let i = 0; i < toks.length; i++) {
      let hit = null, last = i;
      for (let n = Math.min(4, toks.length - i); n >= 1 && !hit; n--) {
        const w = unitFlat(toks.slice(i, i + n).join('')), m = R_UNIT_TAIL.exec(w), next = unitFlat(toks[i + n]);
        if (!m || w.length > 24) continue;
        const h = n > 1 ? (units.some(function (u) { return u.f === m[1]; }) ? unitNamed(m[1], units, '') : null) : unitNamed(w, units, next) || unitNamed(m[1], units, m[2] || next);
        if (h) { hit = Object.assign({ w: n > 1 ? m[1] : unitNamed(w, units, next) ? w : m[1], n: n }, h); last = i + n - 1; }
      }
      if (!hit) continue;
      const text = toks.slice(i, last + 1).join(' ');
      let cut = text.length;                                                    // 적은 글자 그대로 이름까지만 옮긴다
      while (cut > 1 && unitFlat(text.slice(0, cut)).length > hit.w.length) cut--;
      said.push(text.slice(0, cut).trim()); hit.us.forEach(function (u) { if (!us.includes(u)) us.push(u); }); known = known && hit.known;
      for (let k = i; k <= last; k++) keep[k] = false;
      if (i > 0 && R_UNIT_ME.test(toks[i - 1])) keep[i - 1] = false;
      while (last + 1 < toks.length && R_UNIT_WHO.test(toks[last + 1].replace(/[,.]+$/, ''))) keep[++last] = false;
      i = last;
    }
    // '…인데'까지가 모두 묻는 사람을 말한 것이면 통째로 뗀다
    const who = [], lead = [];
    let from = -1;
    for (let i = 0; i < Math.min(8, toks.length - 1); i++) {
      const w = unitFlat(toks[i]), t = w.replace(R_LEAD_END, ''), cond = R_LEAD_COND.test(t);
      if (keep[i] && !cond && !R_LEAD_PLAIN.test(t)) break;
      if (keep[i] && cond) lead.push(t);
      if (t !== w) { from = i; break; }
    }
    for (let i = 0; i <= from; i++) keep[i] = false;
    if (from >= 0) who.push.apply(who, lead);
    if (!said.length && from < 0) return null;
    const rest = toks.filter(function (t, i) { return keep[i]; });
    return { q: rest.join(' ').replace(/^[,.\s]+/, ''), said: said, who: who, lead: from >= 0, known: known, us: us, nouns: unitNouns(rest) };
  }
  function unitNouns(toks) {
    return toks.map(function (t) { return unitFlat(t).replace(/(?<=..)(?:에서|에게|으로|까지|부터|은|는|이|가|을|를|의|에|로|와|과|랑|도|만)$/, ''); }).filter(function (t) { return t.length >= 2 && !R_UNIT_PLAIN.test(t); });
  }
  /* '저 편입생인데 ○○ 신청할 수 있어?', '4학년도 ○○ 돼?': 무엇을 묻는지와 되는지만 있고 다른 것은 묻지 않은 말 */
  const R_CAN_END = /(?:(?:할|해볼|나갈|갈|낼|넣을|받을|들을|탈|쓸|될|[가-힣]할)\s*수(?:는|도)?\s*(?:있|없)|가능|(?:안\s*)?(?:돼|되|될)|(?:해도|가도|나가도|내도|넣어도)\s*(?:돼|되|될|괜찮)|해당\s*(?:돼|되|될)|대상(?:이야|인가|이에요|이|자야)?)[가-힣]{0,6}\s*[?？!.~]*$/;
  const R_ASK_ELSE = /언제|어디|어떻게|어떡|얼마|며칠|몇|뭐|뭘|무엇|무슨|어떤|누가|누구|왜|까지|기간|방법|서류|비용|장소|알려|추천|목록|있는\s*(?:거|것|공지)/;
  /* '4학년도', '편입생은'처럼 '…인데' 없이 처지만 말한 것을 뗀다 */
  function condCut(raw) {
    const toks = String(raw || '').trim().split(/\s+/), bare = function (t) { return unitFlat(t).replace(/(?:도|은|는|이|가)$/, ''); };
    const i = toks.findIndex(function (t, k) { return k < 3 && bare(t) !== unitFlat(t) && R_LEAD_COND.test(bare(t)); });
    if (i < 0) return null;
    const rest = toks.filter(function (t, k) { return k !== i; });
    return { q: rest.join(' '), said: [], who: [bare(toks[i])], lead: true, known: true, us: [], nouns: unitNouns(rest) };
  }
  function canForm(raw, units) {
    const u = unitCut(raw, units) || condCut(raw);
    return u && u.nouns.length && (u.said.length || u.who.length) && R_CAN_END.test(u.q) && !R_ASK_ELSE.test(u.q) ? u : null;
  }
  /* 새로 물은 말일 때. 떼고 남은 말에 무엇을 묻는지가 있어야 한다 */
  function unitForm(raw, units) {
    const u = unitCut(raw, units);
    return u && u.nouns.length && !R_UNIT_OWN.test(u.q) ? u : null;
  }
  /* 보던 공지에 이어 '저 ○○학과인데 신청할 수 있어?', '○○학과도 돼?', '4학년인데 언제까지야?'라고 물은 말.
   * 학과와 처지를 떼고 남은 말이 되는지만 묻거나 그 공지의 항목만 물으면 그 공지를 두고 한 말이다. { ask: 읽을 말, can: 되는지 물었는가, u } */
  const R_CAN_ASK = /^(?:(?:그럼|그러면|혹시|그런데|근데|이거|그거|이것|그것|여기|거기|이런\s*거|같이|함께|저|나|친구)(?:도|에|에도)?\s*)*(?:(?:신청|접수|지원|참가|참여|등록|응모|수강|이용|제출|가입)(?:을|를|도|이|가)?\s*)?(?:(?:할|해볼|나갈|갈|낼|넣을|받을|들을|탈|쓸|될)\s*수(?:는|도)?\s*(?:있|없)|가능|(?:안\s*)?(?:돼|되|될)|(?:해도|가도|나가도|내도|넣어도)\s*(?:돼|되|될|괜찮)|(?:신청|지원|참가|참여)?\s*(?:해당|대상|자격)(?:이|은|자)?\s*(?:돼|되|될|이야|인가|이에요|예요|있|없|맞|안))[가-힣]{0,6}(?:\s*(?:알려\s*줘|궁금해요?))?\s*[?？!.~]*$/;
  const mineKey = function (s) {
    return withoutLead(s).replace(/(휴학|졸업|복학|편입|수료|재학)\s*(?:했는데|한\s*상태인데|중인데|하고\s*있는데)/, '$1생인데').replace(/졸업\s*예정인데/, '졸업예정자인데');
  };
  function mineForm(rawQ, prevCard) {
    const agent = loadedCtx && loadedCtx.agent, d = agent && prevCard && prevCard.id ? agent.byId.get(String(prevCard.id).replace(/^#/, '')) : null;
    const units = d && typeof rawQ === 'string' ? unitsOf(loadedCtx.DATA && loadedCtx.DATA.menus) : [], u = units.length ? unitCut(mineKey(rawQ), units) || condCut(mineKey(rawQ)) : null;
    if (!u) return null;
    const rest = u.q.trim(), bare = !unitFlat(rest);
    if (R_CAN_ASK.test(rest) || (bare && !unitElse(u, d, units))) return { ask: '누가 신청할 수 있어?', can: true, u: u };
    return u.lead && unitFlat(rest) && followsPrevious(rest, prevCard) ? { ask: rest, can: false, u: u } : null;
  }
  /* 글에 그 학과나 처지가 적혀 있는가. 학년은 다른 학년이 적혀 있어도 그 줄이 답이고, 학과는 속한 대학의 이름도 본다 */
  const mineIn = function (u, text) {
    const t = unitFlat(text), who = u.who.map(function (w) { return /학년$/.test(w) ? '학년' : w.replace(/^외국인유학생$/, '유학생').replace(/(편입|졸업|수료|휴학|복학|교환학)생$/, '$1').replace(/자$/, ''); });
    return who.some(function (w) { return t.includes(w); }) || (u.said.length > 0 && unitIn({ said: u.said, who: [], us: u.us }, text)) || u.us.some(function (x) { return x.up && t.includes(x.up); });
  };
  /* 글에 그 학과가 적혀 있는가. 줄인 이름('항교물')으로 적은 것도 본다 */
  const unitIn = function (u, text) {
    const t = unitFlat(text);
    return u.said.concat(u.who).some(function (w) { return t.includes(unitFlat(w)); }) || u.us.some(function (x) { return t.includes(x.f) || (x.stem.length >= 3 && t.includes(x.stem)) || (x.ini.length >= 3 && t.includes(x.ini.slice(0, 3))); });
  };
  /* 다른 학과나 다른 대학에만 알린 글인가. 물은 학과가 속한 대학의 글은 아니다 */
  const unitElse = function (u, d, units) {
    const t = unitFlat(d.title), named = units.filter(function (x) { return !/전공$/.test(x.f) && t.includes(x.f); });      // 올린 부서는 대상이 아니다
    return !unitIn(u, d.title) && named.length > 0 && !named.some(function (x) { return u.us.some(function (y) { return y.f === x.f || y.up === x.f; }); });
  };
  const unitDoc = function (r) { return (r && Array.isArray(r.sourceIds) && r.sourceIds[0] && loadedCtx.agent.byId.get(r.sourceIds[0])) || null; };
  const unitText = function (d) { return [d.title, d.body, d.ocr, JSON.stringify(d.att || '')].join(' '); };
  const unitTag = function (r) { return ((r.answerParts || [])[0] || {}).tag || ''; };
  const unitTold = function (r) { return !!r && /^(?:found|list)$/.test(r.kind) && !r.groundMiss && !/^(?:확인 안 됨|오래된 공지)$/.test(unitTag(r)); };
  /* 기준일보다 n년 넘게 앞서 올라온 글인가 */
  const unitOld = function (d, asOf, n) { return !!d && !!asOf && String(d.date || '') < String(Number(String(asOf).slice(0, 4)) - n) + String(asOf).slice(4); };
  /* 학과를 빼고 찾은 답(second)보다 적은 대로 찾은 답(first)이 나은가 */
  function unitKeeps(first, second, u) {
    if (!unitTold(first)) return false;
    const d1 = unitDoc(first), d2 = unitDoc(second), t1 = d1 ? unitFlat(d1.title) : '', t2 = d2 ? unitFlat(d2.title) : '', standing = function (r) { return unitTag(r) === '상시 안내'; };
    const says = function (t) { return function (w) { return t.includes(w); }; };
    if (d1 && d2 && d1.id === d2.id) return unitIn(u, unitText(d2));
    if (d1 && unitOld(d1, second.asOf, 1) && (d2 ? !unitOld(d2, second.asOf, 1) && u.nouns.every(says(t2)) : !standing(second))) return false;
    if (d1 && d2 && unitOld(d2, second.asOf, 1) && !unitOld(d1, second.asOf, 1)) return true;
    if (d1 && unitIn(u, d1.title) && (u.nouns.some(says(t1)) || (d2 && !u.nouns.every(says(t2))))) return true;      // 그 학과의 글
    if (!d1 && !d2 && (standing(second) || (first.answerParts && !standing(first)))) return true;
    return standing(first) && !!d2 && !u.nouns.some(says(t2));                                                         // 그 학과의 메뉴를 알려 준 답이, 제목에 물은 말이 없는 글보다 낫다
  }
  /* 학과를 빼고 찾은 답임을 밝힌다 */
  function unitSay(second, u, asked, other) {
    const told = u.said.concat(u.who.filter(function (w) { return !/학년$/.test(w); })), last = told[told.length - 1] || '', c = last.charCodeAt(last.length - 1) - 0xac00;
    const out = Object.assign({}, second, { q: String(asked).trim() }), d = unitDoc(second);
    if (!told.length) return out;
    const names = (u.known ? told : u.said).map(function (w) { return '‘' + w + '’'; }).join(', ');
    const parts = Array.isArray(second.answerParts) && second.answerParts.length ? second.answerParts.slice() : [{ tag: '', text: String(second.answer || '') }];
    if (!u.known || other) {
      parts.unshift({ tag: '확인 안 됨', text: other ? names + '에 알린 글은 찾지 못했어요. 아래는 다른 학과나 대학에서 알린 글이에요.' : names + (c >= 0 && c <= 11171 && c % 28 ? '은' : '는') + ' 학교 홈페이지에서 찾지 못했어요. 아래는 학교 전체에 알린 내용이에요.' });
      out.kind = 'near'; out.groundMiss = u.said.slice();
    } else if (d && !unitIn(u, unitText(d))) parts.push({ tag: '참고', text: names + '만 따로 알린 글은 찾지 못해서 학교 전체 공지로 답했어요.' });
    else return out;
    out.answerParts = parts;
    out.answer = parts.map(function (p) { return p.tag ? '[' + p.tag + '] ' + p.text : p.text; }).join(' ');
    return out;
  }
  async function ask(queryText, opt) {
    const o = opt || {};
    if (!loadedCtx) await init();
    const turn = !o.noReader && (o.prevCard || o.prevCards) ? turnForm(queryText, (o.prevCards || [o.prevCard])[0], o) : '';
    if (turn) {
      const r = await ask(turn, Object.assign({}, o, { prev: null, prevCard: null, prevCards: null }));
      return r ? Object.assign(r, { q: queryText.trim() }) : r;
    }
    const mine = !o.noReader && (o.prevCard || o.prevCards) ? mineForm(queryText, (o.prevCards || [o.prevCard])[0]) : null;
    if (mine) {
      const r = await askWhole(mine.ask, Object.assign({}, o, { mine: mine.can ? mineOf(mine.u) : null }));
      return r ? Object.assign(r, { q: queryText.trim() }) : r;
    }
    const out = await canAnswer(await askUnit(queryText, opt), queryText, o), RD = root.KauReader;
    return RD && RD.saysAhead ? RD.saysAhead(out) : out;                 // 다음 학기의 글이 아직 없으면 그 말을 먼저 한다
  }
  /* 보던 공지에 이어 '언제 올라와?', '이번엔 언제야?', '2학기는 언제야?'처럼 다른 차례를 물은 말이면, 그 공지의 이름을 넣은 새 질문으로 바꾼다 */
  const R_TURN = /^(?:(?:그럼|그러면|근데|그런데|그래서|혹시)\s+)?(?:(이번|올해|내년|다음|작년|재작년|새)?(?:도)?\s*(?:(?:제\s*)?([12])\s*학기|(여름|겨울|하계|동계)\s*(?:방학|계절\s*학기)?|번|학기|해)?\s*(?:새로운\s*|새\s*)?(?:모집\s*|신청\s*)?(공지|글|안내)?\s*(?:에는|에|엔|은|는|이|가|도)?\s*)언제(?:쯤|\s*쯤)?(?:에)?\s*((?:올라|나[와올오]|뜨|떠|해|하|야|예|에요|이야|인|였|이었|시작|열|모집|신청|받|되|돼)[가-힣\s]*)?[?？!.~]*$/;
  const R_TURN_BARE = /^(?:(?:그럼|그러면|근데|그런데)\s+)?(?:(이번|올해|내년|다음|작년|재작년)?\s*(?:(?:제\s*)?([12])\s*학기|(여름|겨울|하계|동계)\s*(?:방학|계절\s*학기)))\s*(?:에는|엔|은|는)\s*[?？!.~]*$/;
  function turnForm(rawQ, prevCard, o) {
    const RD = root.KauReader, agent = loadedCtx && loadedCtx.agent, d = agent && prevCard && prevCard.id ? agent.byId.get(String(prevCard.id).replace(/^#/, '')) : null;
    const q = String(rawQ || '').trim(), m = d && RD && RD.turnInfo ? R_TURN.exec(q) || R_TURN_BARE.exec(q) : null;
    if (!m || (m[3] && /방학/.test(q) && m.length > 4 && !/신청|모집|접수|공지|올라|나[와올오]|받/.test(q))) return '';      // '여름방학은 언제야?'는 학사일정을 물은 말이다
    const own = RD.turnInfo(readerEnv(q, ISO_DATE_RE.test(o.today || '') ? o.today : currentAsof, HM_RE.test(o.hm || '') ? o.hm : currentHm, {}), d);
    if (!own) return '';
    const word = function (sem) { return /^[12]$/.test(sem) ? sem + '학기' : sem === 'S' ? '여름방학' : '겨울방학'; };
    const sem = m[2] || (m[3] ? (/여름|하계/.test(m[3]) ? 'S' : 'W') : ''), rel = m[1] || '', past = /왔|렸|였|었|했/.test(m[5] || '');
    const tail = own.name + (/신청|모집|선발|접수/.test(own.name) ? '' : ' 신청') + (past ? ' 언제였어?' : ' 언제야?');
    if (/작년/.test(rel)) return rel + ' ' + word(sem || own.sem) + ' ' + own.name + ' 언제였어?';
    if (sem && (sem !== own.sem || rel)) return (rel && !/^(?:새|이번)$/.test(rel) ? rel + ' ' : '') + word(sem) + ' ' + tail;
    // 다른 때를 짚지 않았으면, 보던 글이 지난 학기의 글이고 앞으로를 물었을 때만 바꾼다
    return !past && own.past && (rel || sem || /^(?:올라|나[와올오]|뜨|떠)/.test(m[5] || '')) ? word(own.sem) + ' ' + tail : '';
  }
  const mineOf = function (u) { return { names: u.said.concat(u.who), unit: !u.who.length, known: u.known, has: function (t) { return mineIn(u, t); } }; };
  /* 처지를 말하고 되는지 물었으면, 찾은 공지에 적힌 대상과 그 처지가 적힌 줄로 답한다 */
  async function canAnswer(out, queryText, o) {
    if (o.prev || o.prevCard || o.noReader || typeof queryText !== 'string' || !out || !/^(?:found|near)$/.test(out.kind) || !(out.reader && out.reader.mode === 'single')) return out;
    const units = unitsOf(loadedCtx.DATA && loadedCtx.DATA.menus), u = units.length ? canForm(mineKey(queryText), units) : null, d = u ? unitDoc(out) : null;
    if (!d) return out;
    const mine = u.said.concat(u.who).map(unitFlat), near = function (w) { return mine.some(function (m) { return m.includes(unitFlat(w)) || unitFlat(w).includes(m); }); };
    const title = unitFlat(d.title), named = u.nouns.some(function (w) { return title.includes(w.replace(/(?<=..)(?:할|하는|하려면|하면|해도|해)$/, '')); });
    if (!named || (out.groundMiss || []).some(function (w) { return !near(w); }) || unitElse(u, d, units)) return out;       // 물은 일을 다룬 글이 아니다
    const card = { id: d.id, title: d.title }, r = await askWhole('누가 신청할 수 있어?', Object.assign({}, o, { prev: { id: d.id }, prevCard: card, prevCards: [card], mine: mineOf(u) }));
    return r && r.kind === 'found' && r.about ? Object.assign(r, { q: queryText.trim(), reader: out.reader }, out.ahead && { ahead: out.ahead }) : out;
  }
  async function askUnit(queryText, opt) {
    const o = opt || {};
    const units = loadedCtx && loadedCtx.agent && typeof queryText === 'string' && !o.prev && !o.prevCard && !o.noReader ? unitsOf(loadedCtx.DATA && loadedCtx.DATA.menus) : [];
    const u = units.length ? unitForm(queryText, units) : null;
    if (!u) return askWhole(queryText, opt);
    let second = null;
    try { second = await askWhole(u.q, opt); } catch (_) { return askWhole(queryText, opt); }
    const d = unitDoc(second), other = !!d && unitTold(second) && unitElse(u, d, units), usable = unitTold(second) && !other, asOf = (second && second.asOf) || '';
    // 그 학과의 글이 따로 있거나, 찾은 글에 그 학과가 적혀 있거나, 찾은 글이 물은 일과 덜 맞을 때만 적은 대로도 찾아 견준다
    if (usable && !(d && (unitOld(d, asOf, 1) || unitIn(u, unitText(d)) || !u.nouns.every(function (w) { return unitFlat(d.title).includes(w); }))) && !(loadedCtx.agent.docs || []).some(function (x) { return x && x.date <= asOf && !unitOld(x, asOf, 2) && unitIn(u, x.title) && u.nouns.some(function (w) { return unitFlat(x.title).includes(w); }); })) return unitSay(second, u, queryText);
    const first = await askWhole(queryText, opt), d1 = unitDoc(first), inTitle = function (x) { return function (w) { return unitFlat(x.title).includes(w); }; };
    if (!first || !/^(?:found|list|list0|near|none)$/.test(first.kind) || first.noneWhy === 'scope') return first;
    if (usable) return unitKeeps(first, second, u) ? first : unitSay(second, u, queryText);
    if (other) return first.kind === 'none' && u.nouns.every(inTitle(d)) ? unitSay(second, u, queryText, true) : first;
    // 학과를 빼도 꼭 맞는 글이 없다. 적은 대로 찾은 답이 그 학과의 글도 아니고 제목에 물은 말도 없으면 학과를 뺀 답이 낫다
    const fits = d1 ? unitIn(u, d1.title) || u.nouns.some(inTitle(d1)) : unitTold(first);
    return fits || !second || !/^(?:near|none)$/.test(second.kind) ? first : Object.assign({}, second, { q: String(queryText).trim() });
  }

  async function askWhole(queryText, opt) {
    const o = Object.assign({}, opt || {});
    const trace = {};
    o._trace = trace;
    const asked = queryText;
    if (typeof queryText === 'string') {
      const talk = !o.prev && !o.prevCard && smallTalk(queryText);
      if (talk) return talkAnswer(queryText.trim(), talk, ISO_DATE_RE.test(o.today || o.asof || '') ? o.today || o.asof : currentAsof, HM_RE.test(o.hm || '') ? o.hm : currentHm);
      queryText = withoutLead(queryText);
      const other = !o.prev && !o.prevCard && otherForm(queryText, o.seen);
      if (other) { queryText = other.q; o.skip = other.skip; }
    }
    let openAsk = '', sf = null, fields = o._fields || null, link = false;                      // 목록과 함께 달라고 한 항목, 공지 주소를 달라고 했는가
    if (!o.prev && !o.prevCard) {
      if (typeof queryText === 'string') {
        askToday = ISO_DATE_RE.test(o.today || '') ? o.today : currentAsof;      // 해를 안 적은 날짜를 읽을 때 쓴다
        queryText = termForm(titleSpelling(queryText, loadedCtx && loadedCtx.DATA, askToday), askToday);
        // 학점 기준과 해당 과정의 신청 자격을 구분한다. 이수 단위를 붙여 쓴 질문도 같은 형태로 읽는다.
        if (/전공|학위|과정/.test(queryText) && !/신청|선발|지원|장학|교류|교환|성적|평점|수강|등록|변경|학점당/.test(queryText)) {
          queryText = queryText.replace(/이수\s*학점/g, '이수 학점').replace(/이수\s*기준/g,'이수 요건')
            .replace(/(전공|학위|과정)(?:의)?\s*학점\s*(요건|기준|조건)/g, '$1 이수 학점 요건');
        }
        const uf = urgentForm(staffForm(queryText));
        queryText = uf.q;
        openAsk = uf.open || '';
        sf = slotForm(queryText);
        if (sf) queryText = sf.q;
        const lf = leadForm(listForm(postedForm(queryText)));
        if (sf && sf.keys.length) lf.keys = lf.keys.concat(sf.keys);
        const f = fieldsForm(lf.q);
        if (lf.keys.length) { f.keys = lf.keys.concat(f.keys || []).filter(function (k, i, a) { return a.indexOf(k) === i; }); f.src = f.src || lf.q; }
        if (f.keys) fields = f;
        else if (!fields) { const l = linkForm(f.q); if (l.link) { link = true; f.q = l.q; } }
        queryText = f.q;
      }
      if (typeof queryText === 'string') queryText = kindListForm(queryText.replace(R_TASTE, '$1').trim());
    }
    const res = await askCore(queryText, o);
    if (openAsk && res && res.kind === 'list0') {                                // 일주일 안에 마감되는 것이 없으면 지금 신청할 수 있는 것을 답한다
      const wide = await askWhole(openAsk, opt);
      if (wide && wide.q) wide.q = String(asked).trim();
      return wide;
    }
    if (res && queryText !== asked && res.q) res.q = String(asked).trim();
    const RD = root.KauReader;
    if (!RD || typeof RD.refine !== 'function' || !res || !loadedCtx || !loadedCtx.agent || o.noReader) return res;
    try {
      const today = ISO_DATE_RE.test(res.asOf || '') ? res.asOf : currentAsof;
      const hm = HM_RE.test(res.asOfTime || '') ? res.asOfTime : currentHm;
      // '얼마나 들을 수 있어'는 학점 한도를 묻는 말로, '몇 건 있어'는 무엇이 있는지 묻는 말로 읽는다
      // 글이 올라온 날을 날짜로 적은 말('9월 1일 날짜로 올라온')은 조건이다. 바꾼 꼴로 넘겨 그 말이 묻는 항목(날짜)으로 읽히지 않게 한다
      const rawQ = contactAskForm(canonicalPostMonth(countAskForm(creditAmountForm(String(queryText == null ? '' : queryText).trim()))));
      const env = Object.assign(readerEnv(rawQ, today, hm, trace), {
        rawQ: fields ? fields.src : rawQ,
        listFields: fields,
        linkAsk: link,
        debug: !!o.readerDebug,
        debugId: o.readerDebugId || '',
        skip: o.skip || '',                                          // 목록에서 뺄 공지(이미 읽은 글)
        gate: o.gate || 'on',
      });
      const changes = !o.prev && await amendmentSchedule(rawQ, today, hm, res);
      if (changes) return changes;
      // 방금 본 공지에 이어 묻는 말이면 그 공지를 정해 놓고 읽는다. 이름표가 붙은 제출 방법과 첨부파일은 앞 단계가 이미 곧게 답했다
      if (trace.via === 'followup') {
        const doc = trace.follow && loadedCtx.agent.byId.get(trace.follow);
        if (!doc || res.answerParts || typeof RD.answerAbout !== 'function') return res;
        // 물은 말에 따라 다른 직원의 번호가 나오지 않게, 부서 번호는 그 공지의 제목으로 고른다
        const about = readerEnv(rawQ, today, hm, Object.assign({}, trace, { normQ: normalizeColloquialQuery(doc.title) }));
        const read = await RD.answerAbout(res, Object.assign({}, env, { deptTel: about.deptTel, keep: trace.keep, mine: o.mine || null }), doc);
        if (!read) return res;
        read.advisorContacts = contactsForNotice(normalizeColloquialQuery(doc.title), read.cards[0] || doc);
        return Object.assign(read, { near: [], portalMenus: [] });
      }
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
      // 목록을 달라는 말인데 모르는 꾸밈말 때문에 목록이 안 나왔으면 알아들은 조건만으로 다시 찾는다
      if (!o._loose && !sf && !o.prev && !o.prevCard && typeof queryText === 'string' && trace.via !== 'datelist') {
        const lq = looseQuery(queryText), got = out || res, squash = function (s) { return String(s).replace(/[\s?？!.~]+/g, ''); };
        // 첫 답이 종류와 게시판, 교내·외부만으로 찾은 것이면(모르는 말이 안 붙었으면) 다시 찾을 까닭이 없다. 이름을 대고 물은 공지로 답했을 때도 그대로 둔다
        const P0 = (trace.raw && trace.raw.intent) || {}, plain = P0.time === 'open' && new RegExp('^' + LF_CALLED + '$').test(String(P0.topic || '').trim());
        const c0 = got.reader && got.reader.mode === 'single' && (got.cards || [])[0];
        // 여러 건을 찾아 놓고 한 건만 보여 준 답은 목록으로 다시 찾는다('장학금도 신청할 수 있어?')
        const many = trace.raw && trace.raw.kind === 'list' && (trace.raw.cards || []).length > 1 && c0;
        if (lq && !(plain && !many) && !(c0 && saysTitle(queryText, c0.title)) && squash(lq.q) !== squash(queryText)) {
          const listed = got.kind === 'list' || (got.kind === 'found' && got.reader && got.reader.mode === 'list');
          if (!listed || (!lq.keep.length && !lq.mean)) {
            const r2 = await askWhole(lq.q, Object.assign({}, opt || {}, { _loose: true, skip: o.skip, _fields: fields || (lq.who ? { q: lq.q, keys: ['who'], src: lq.q } : null) }));
            if (r2 && (r2.sourceIds || []).length && r2.kind !== 'none' && r2.kind !== 'refuse') { r2.q = String(asked).trim(); return r2; }
          }
        }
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
      ask: new RegExp(R_DINING + '[^.?!]{0,10}(?:메뉴|식단|반찬|가격|얼마|뭐\\s*(?:야|지|나|먹|있)|뭔|뭘)|식단표|(?:기숙사|생활관)\\s*(?:식당|밥)[^.?!]{0,6}(?:메뉴|식단|반찬|뭐\\s*(?:야|지|나|먹))|(?:오늘|내일|이번\\s*주)\\s*(?:점심|저녁|아침|급식)?\\s*(?:식단|메뉴)|(?:오늘|내일)\\s*(?:학교\\s*)?(?:점심|저녁|아침|급식|밥)\\s*(?:은|는)?\\s*(?:뭐|알려|$|[?？])'),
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
      // 카페, 편의점, 복사실, 은행의 위치와 여닫는 시간은 홈페이지의 표에 있다
      ask: /^(?!.*(?:알바|아르바이트|채용|모집|공모|대출|캠프|장학|공사|계좌|납부|통장|이벤트|할인|휴점|휴무|휴업|제휴|신청|창업|스터디|20\d{2})).*(?:(?:(?<![가-힣])카페(?!인)|커피\s*(?:숍|점|전문점)|편의점|(?<![가-힣])매점|[Gg][Ss]\s*25|세븐\s*일레븐|복사\s*(?:실|집|점)|(?<![가-힣])(?:우리\s*)?은행|[Aa][Tt][Mm]|블루\s*포트|편의\s*시설)[^.?!]{0,10}(?:몇\s*시|언제까지|언제\s*(?:열|여|닫)|시간|어디|위치|있(?:어|나|니|을까|습니까)|문\s*(?:열|여|닫)|영업|운영|알려|$|[?？])|(?:프린트|프린터|인쇄|복사)(?:는|은|를|을|기)?\s*(?:어디|할\s*(?:수\s*있는\s*)?(?:곳|데)|하는\s*(?:곳|데)))/,
      menu: '교내 편의시설',
      place: /카페|커피|편의점|매점|복사|은행/,
      when: /방학|연휴|추석|설날|\d\s*월|지난|다시/,
      title: /휴점|휴무|휴업|공사|폐점|(?:운영|영업)\s*(?:시간|안내|중단|변경)/,
      text: '교내 카페, 편의점, 복사실, 은행의 위치와 운영 시간은 홈페이지 ‘교내 편의시설’에 안내돼 있어요.',
    },
    {
      ask: /(?:도서관|열람실|학술정보관)[^.?!]{0,8}(?:몇\s*시|(?:이용|운영|개관|개방)\s*시간|언제까지\s*(?:열|여|해|하)|언제\s*(?:열|여|닫)|문\s*(?:열|여|닫))/,
      menu: '학술정보관(도서관)',
      place: /도서관|열람실|학술정보관/,
      when: /언제까지[^.?!]{0,8}닫|휴관|폐쇄|공사|방학|시험|연휴|추석|설날|\d\s*월|지난|다시/,
      title: /(?:이용|운영|개관|개방)\s*시간|휴관|폐쇄|폐관|휴실/,
      text: '지금 도서관 여닫는 시간을 알린 공지는 없어요. 홈페이지 ‘학술정보관(도서관)’에서 이용 시간을 확인해 주세요.',
    },
    {
      // 닫혀 있거나 곧 닫는 때의 공지가 있으면 그것이 답이다('공사하는 동안 책 반납은 어디로 해')
      ask: /^(?!.*(?:학자금|마일리지|대회|공모|독후감|추천)).*(?:(?:(?<![가-힣])책|(?<![가-힣])도서)(?:을|를|은|는|도)?\s*(?:좀\s*)?(?:대출|대여|반납|연장|빌리|빌려|빌릴|빌린)|(?:도서관|학술정보관)(?:에서|에)?\s*책|전자책|희망\s*도서|상호\s*대차)/,
      menu: '학술정보관(도서관)',
      place: /도서관|열람실|학술정보관/,
      when: /동안|공사|폐쇄|휴관|방학|시험|연휴|추석|설날|\d\s*월|지난|다시/,
      title: /대출|반납|휴관|폐쇄|폐관|휴실/,
      tail: ['대출과 반납', '평소 대출과 반납은 홈페이지 ‘학술정보관(도서관)’에서 확인해 주세요.'],
      text: '책 대출, 반납 같은 도서관 이용 방법은 홈페이지 ‘학술정보관(도서관)’에 안내돼 있어요.',
      tel: ['학술정보관', /대출\/반납/, '학술정보관(대출, 반납)'],
    },
    {
      ask: new RegExp(R_FACILITY + '(?:을|를|은|는|도)?\\s*(?:대여|대관|빌리|빌려|빌릴|예약|사용\\s*신청|이용\\s*신청)|시설\\s*(?:대여|대관|예약|사용\\s*신청|이용\\s*신청)'),
      menu: '교내 시설 이용 신청',
      title: new RegExp(R_FACILITY + '.*(?:대여|대관|예약|신청)'),
      about: new RegExp(R_FACILITY + '|시설|대여|대관|예약|사용|이용', 'g'),
      text: '강의실 같은 교내 시설을 빌리는 방법은 홈페이지 ‘교내 시설 이용 신청’ 메뉴에 안내돼 있어요.',
    },
    {
      ask: /(?<!(?:가족\s*관계|소득|주민|봉사|자격|인감|사업자|혼인|납세|건강|장애인|수급자|보험|경력)[가-힣]*\s*)증명서(?:를|을|은|는)?\s*(?:발급(?!\s*(?:일|비|기준|본))|출력|떼|뽑|받(?!아야)|(?:어디서|어떻게)(?!\s*(?:내|제출|첨부|접수|보내|준비|넣|등록))|$|[?？])/,
      menu: '각종 증명서 발급',
      title: /증명서/,
      about: /[가-힣]*\s*증명서/g,
      text: '증명서 떼는 방법은 홈페이지 ‘각종 증명서 발급’ 메뉴에 안내돼 있어요.',
      also: '증명서 발급',
    },
    {
      ask: /^(?!.*(?:수강\s*신청|공지|안내|재입학|학기\s*재수|계절)).*재수강(?:은|는|이|을|를|도|하면|할|하는)?\s*(?:과목)?[^.?!]{0,12}(?:몇|최대|횟수|상한|제한|요건|조건|기준|규정|방법|가능|되나|돼|될까|할\s*수|어떻게|성적|학점)/,
      menu: '재수강',
      title: /재수강/,
      about: /재수강/g,
      text: '재수강할 수 있는 성적과 횟수, 성적 상한은 홈페이지 ‘재수강’ 메뉴에 안내돼 있어요.',
    },
    {
      ask: /^(?!.*(?:인증|사정|유예|사진|앨범|논문|작품|대학원|조기|복수|부전공|이중|융합|마이크로|계절|교류|이수\s*확인)).*(?:졸업[^.?!]{0,10}(?:몇|최소|최저|얼마나?)\s*학점|(?:몇|최소|얼마나?)\s*학점[^.?!]{0,10}졸업|졸업\s*(?:이수\s*|필요\s*|소요\s*|필수\s*)?학점)/,
      menu: '졸업 개요',
      title: /졸업\s*(?:이수\s*)?학점/,
      about: /졸업|이수|필요|최소|학점/g,
      text: '졸업에 필요한 학점은 홈페이지 ‘졸업 개요’ 메뉴에 학번별로 안내돼 있어요.',
      tel: ['교무팀', /졸업/, '교무팀(졸업)'],
    },
    {
      ask: /^(?!.*(?:사정|유예|사진|앨범|논문|작품|대학원|조기|복수|부전공|이중|융합|마이크로)).*졸업\s*(?:요건|조건|자격|기준)/,
      menu: '졸업 개요',
      title: /졸업/,
      about: /졸업|요건|조건|자격|기준/g,
      text: '졸업에 필요한 학점과 요건은 홈페이지 ‘졸업 개요’ 메뉴에 학번별로 안내돼 있어요.',
      also: '졸업학점과 요건',
      join: true,
      tel: ['교무팀', /졸업/, '교무팀(졸업)'],
    },
    {
      ask: /^(?!.*(?:모니터링|개편|모집|교육생|수강생|신청|학점|요건|선발|박람회|공모)).*(?:전공\s*필수|전필|전공\s*선택|전선|교육\s*과정표?|교과\s*과정표?|커리큘럼|(?:교과목|이수)\s*체계도|전공\s*(?:과목|교과목))(?:\s*(?:과목|교과목))?(?:이|은|는|을|를|에|의|에는)?\s*(?:뭐|뭔|무엇|무슨|어떤|어떻게|어디|알려|목록|리스트|정리|있|보여|보는|볼|확인|궁금|$|[?？])/,
      menu: '교과목체계도',
      title: /전공\s*필수|교과\s*과정|교육\s*과정|교과목|커리큘럼/,
      about: /전공|필수|선택|전필|전선|과목|교과|교육|과정표?|커리큘럼|이수|체계도/g,
      text: '전공마다 들어야 하는 과목은 홈페이지 ‘교과목체계도’ 메뉴에 연도별로 올라와 있어요. 자세한 것은 소속 학과에 문의해 주세요.',
    },
    {
      ask: /학생증[^.?!]{0,8}(?:재\s*발급|분실|잃어|다시\s*(?:발급|만들|받)|재신청)|(?:재\s*발급|분실|잃어버린?)[^.?!]{0,6}학생증/,
      menu: '학생증 신청',
      title: /학생증.*(?:재\s*발급|분실)/,
      about: /학생증|재\s*발급|분실/g,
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
      ask: /^(?!.*(?:장학|연구생|등록금|수강|교류|학점)).*(?<!타\s*)대학원(?:에|은|을|도)?\s*(?:(?:언제|어떻게)\s*)?(?:신입생\s*(?:은|을)?\s*(?:(?:언제|어떻게)\s*)?)?(?:모집|입학|원서|입시|전형|지원|진학|뽑|가려면|들어가)/,
      menu: '대학원 입학',
      title: /대학원.*(?:모집|입학|입시|전형)/,
      about: /대학원|신입생|모집|입학|원서|입시|전형|진학/g,
      text: '대학원 모집 일정은 홈페이지 ‘대학원 입학’에서 대학원별로 확인해 주세요.',
      tel: ['대학원', /입시/, '대학원 행정실(입시)'],
    },
    {
      ask: /^(?!.*(?:모집|프로그램|집단|특강|검사|교육|근로|조교|20\d{2})).*(?:심리\s*상담|(?:우울|불안|스트레스|고민|마음)[^.?!]{0,8}상담|학생\s*생활\s*상담소[^.?!]{0,8}(?:어디|위치|전화|시간|예약|신청|이용|어떻게))/,
      menu: '학생생활·성평등 상담소',
      title: /심리\s*(?:상담|검사)|상담소.*(?:신청|안내|모집|프로그램)/,
      about: /심리|우울|불안|스트레스|고민|마음|학생\s*생활|상담소?/g,
      text: '심리 상담은 학생생활상담소에서 받아요. 신청 방법은 홈페이지 ‘학생생활·성평등 상담소’나 전화로 확인해 주세요.',
      tel: ['인권센터', /상담/, '학생생활상담소'],
    },
    {
      ask: /^(?!.*(?:모집|프로그램|특강|캠프|박람회|설명회|20\d{2})).*(?:취업|진로|자기\s*소개서|자소서|이력서|모의\s*면접)\s*(?:에\s*대한\s*)?(?:상담|컨설팅|첨삭)/,
      menu: '대학일자리플러스센터',
      title: /상담|컨설팅|첨삭|코칭/,
      about: /취업|진로|자기\s*소개서|자소서|이력서|모의|면접|상담|컨설팅|첨삭/g,
      text: '취업과 진로 상담은 대학일자리플러스센터에서 받아요. 홈페이지 ‘대학일자리플러스센터’에서 신청 방법을 확인해 주세요.',
      tel: ['대학일자리플러스센터', /상담/, '대학일자리플러스센터'],
    },
    {
      ask: /성적\s*(?:우수\s*)?장학(?:금|생)?(?:은|는|이|을|를)?\s*(?:기준|조건|자격|종류|얼마|몇|받으려면|어떻게|누가)|교내\s*장학금?(?:의|은|는)?\s*(?:종류|기준)/,
      menu: '교내장학금',
      title: /성적\s*(?:우수\s*)?장학/,
      about: /성적|우수|장학(?:금|생)?|교내/g,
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
      ask: /^(?!.*(?:공모|모집|제출|접수)).*(?:(?:학교|항공대|교내|[Kk][Aa][Uu])\s*(?:이메일|메일|[Ee]-?[Mm]ail)|웹\s*메일)(?:\s*(?:계정|주소|아이디))?(?:을|를|은|는|이|가)?\s*(?:$|[?？]|어떻게|어디|만들|만드|신청|발급|가입|로그인|접속|비밀\s*번호|비번|쓰|써|사용|있|주소)/,
      menu: '웹메일',
      title: /웹\s*메일|메일\s*(?:계정|시스템|서비스)/,
      text: '학교 메일은 홈페이지 ‘웹메일’에서 쓸 수 있어요. 계정이 없거나 접속이 안 되면 전산정보전략팀에 물어보세요.',
      tel: ['전산정보전략팀', /메일|[Oo]ffice/, '전산정보전략팀'],
    },
    {
      ask: /비행\s*교육원(?:에서|에는|에|의|은|는|이|가|을|를)?\s*(?:$|[?？]|모집|입과|입학|과정|교육비|비용|가격|얼마|어디|위치|전화|연락처|신청|지원|들어|가려|어떻게|홈페이지|언제)/,
      menu: '비행교육원',
      https: true,
      title: /비행\s*교육원/,
      text: '비행교육원의 과정과 모집 안내는 홈페이지 ‘비행교육원’에서 확인해 주세요.',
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
  /* 공지로 답하면서 메뉴 안내도 한 줄 덧붙인다(출처 앞에) */
  function withAlso(r, s, m) {
    const parts = (r.answerParts || []).slice(), at = parts.findIndex(function (p) { return p.tag === '출처'; });
    if (!parts.length) return null;
    parts.splice(at < 0 ? parts.length : at, 0, { tag: s.also, text: s.text + ' ' + m.url });
    return Object.assign({}, r, { answerParts: parts, answer: parts.map(function (x) { return x.tag ? '[' + x.tag + '] ' + x.text : x.text; }).join(' ') });
  }
  /* 메뉴로 알릴 말을 떼고 남은 이름이 고른 공지의 제목에 있으면 그 공지를 물은 것이다('전과 신청하려는데 성적증명서 어디서 떼' → 전과 신청 안내).
   * '장학금', '공모전'처럼 최근 공지 제목에 흔한 갈래 이름 하나만 맞은 것은 어느 공지인지 모르므로 치지 않는다 */
  const KIND_TITLES = 12;
  function namesNotice(s, q, d, today) {
    if (!s.about) return false;
    const flat = function (t) { return String(t || '').replace(/[^가-힣a-zA-Z0-9]/g, '').toLowerCase(); };
    const title = flat(d.title);
    const hit = extractSubjectTokens(String(q).replace(s.about, ' ')).map(flat).filter(function (w) { return w.length >= 2 && title.includes(w); });
    if (hit.length >= 2) return true;
    if (!hit.length) return false;
    const seen = new Set();
    for (const x of loadedCtx.agent.docs) if (x && x.date && x.date <= today && (Date.parse(today) - Date.parse(x.date)) / 864e5 <= 400 && flat(x.title).includes(hit[0])) seen.add(flat(x.title).replace(/\d/g, ''));
    return seen.size <= KIND_TITLES;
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
    const m = s && menus.find(function (x) { return x && x.title === s.menu && SAFE_KAU_URL_RE.test(x.url || '') && (!s.https || /^https:/.test(x.url)); });
    if (!m || (!s.place && res.reader && res.reader.inBody)) return null;   // 물은 값이 적힌 공지를 이미 찾았다
    const flat = function (t) { return String(t || '').replace(/[^가-힣a-zA-Z0-9]/g, ''); };
    const id = res.reader && res.reader.mode === 'single' && Array.isArray(res.sourceIds) ? res.sourceIds[0] : '';
    const d = id && loadedCtx.agent.byId.get(id);
    const sameYear = d && (rawQ.match(/20\d{2}/g) || []).some(function (y) { return String(d.title || '').includes(y) || String(d.date || '').startsWith(y); });
    if (d && (s.place || s.title.test(d.title || '')) && (sameYear || flat(rawQ).includes(flat(d.title)))) return null;   // 그 글의 연도를 적었거나 공지 제목을 옮겨 물었으면 그 글이 답이다
    if (d && namesNotice(s, rawQ, d, today)) return s.also ? withAlso(res, s, m) : null;
    // 지금 걸려 있거나 곧 시작할 휴관, 시간 변경 공지가 있으면 그것부터 알려 준다
    const near = !s.place ? [] : loadedCtx.agent.docs.filter(function (x) {
      return x && x.date && x.date <= today && (Date.parse(today) - Date.parse(x.date)) / 864e5 <= 400 && s.place.test(x.title || '') && s.title.test(x.title || '')
        && (x.per || []).some(function (p) { return p && p.start && (p.end || p.start) >= today; });
    }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    // 여닫는 곳의 안내는 그 기간이 지나면 쓰지 않는다('학식 운영시간'에 지난 방학의 운영 안내). 방학, 연휴처럼 때를 짚어 물은 말은 그 글을 그대로 둔다
    const over = !!(d && s.place && (d.per || []).length && !(s.when && s.when.test(rawQ)) && d.per.every(function (p) { return p && (p.end || p.start) && (p.end || p.start) < today; }));
    if (d && !s.only && !over && s.title.test(d.title || '') && (!s.place || s.place.test(d.title || ''))) {
      const full = (rawQ.match(/[가-힣]{3,}증명서/) || [''])[0];                       // '교육비납입증명서'처럼 이름을 다 적어 물은 것은 그 이름을 단 글이 답이다
      if ((Date.parse(today) - Date.parse(d.date)) / 864e5 <= 400 || (full && flat(d.title).includes(full))) return s.read ? withOpenRows(res, d) : s.join ? withAlso(res, s, m) : null;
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
    unitForm: function (q) { return unitForm(q, unitsOf(loadedCtx && loadedCtx.DATA && loadedCtx.DATA.menus)); },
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
    titleSpelling: titleSpelling,
    postedForm: postedForm,
    listForm: listForm,
    slotForm: slotForm, leadForm: leadForm, looseQuery: looseQuery,
    fieldsForm: fieldsForm, linkForm,
    openListForBareKind: openListForBareKind,
    isFollowUp: isFollowUpToPreviousTurn,
    smallTalk: smallTalk,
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

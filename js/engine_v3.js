/* KAU 공지 키워드 탐색 엔진 v3 (v2 + 계절·학교 약칭·'말고' 제외·흔한 말 낮추기·공지별 학생 표현 색인)
 * 질문 → (1) 줄임말 펼치기 (2) 의도 문구 떼기 (3) 학생 말 → 공지 용어 개념 사전 (4) 복합어 쪼개기·붙이기
 *      → (5) 하이브리드 점수: 개념 묶음별 용어 일치(idf) + 글자 2-gram 유사도
 *      → (6) 최신 가중치, 절차형 질문이면 홈페이지 메뉴 가산
 *      → (7) 결과가 약하면 다시 찾기(의도어 빼기 → 글자 단위로 넓히기)
 *      → (8) 매년 반복 공지는 시리즈로 묶어 최신 1건 + 지난 게시일 이력
 *      → (9) 모든 핵심어를 가진 공지가 없으면 핵심어별 대표를 섞어 보여 줌
 * 12/15 보강(B): '기말고사'의 '말고'를 제외 표현으로 읽던 오류 수정 · 개념 사전 확대(시험·행사·기관·장애·한영 표기, 상반기/하반기) · 약어 확대
 *      · 질문 단서(결과·취소/변경·신청)와 공지 유형(결과 발표·취소/변경 글) 맞추기 · 장학 질문의 장학/대출공지 가산
 *      · 속도: 2-gram 역색인으로 점수 계산 후보 거르기 · 시리즈 묶기 역색인 · 용어 일치 메모. 규칙마다 평가용 출처 꼬리표(ruleOn)가 있음
 * 12/14 보강: 동사·어미 조각(내야, 가려는데, 받을까 등)은 핵심어에서 뺌 · 군대/입대/입영 개념 · 대회 동의어(올림피아드 등)
 *      · 홈페이지 메뉴 본문 표현(휴복학·병사안내) · 표시용 핵심어(질문에 쓴 말 우선, 영문 대소문자 유지)
 *      · 넓은 질문(장학금 뭐 받아?)은 '넓음'으로 표시하고 대표 게시판의 최신 공지 순으로 · 등급(Q/Q0/Q1) 판정 함수
 */
(function (root) {
  'use strict';
  // [평가용 스위치] 3분할 교차검증에서 '검증 세트에서 나온 실패로 만든 규칙'을 끄기 위한 장치. 운영에서는 설정하지 않음(전부 켜짐).
  //  규칙마다 origin(그 규칙을 떠올리게 한 실패가 있던 블라인드 세트 A·B·C, 처음부터 일반 상식이면 G)을 달고, KAU_CV_OFF=A 처럼 주면 origin에 A가 든 규칙을 끈다.
  const CV_OFF = (typeof process !== 'undefined' && process.env && process.env.KAU_CV_OFF) || '';
  const p1Mode = () => (typeof process !== 'undefined' && process.env && process.env.KAU_P1_EXP) || 'ab';
  const hasP1 = ch => { const m = p1Mode(); return m !== 'none' && m.includes(ch); };
  const p2On = () => !(typeof process !== 'undefined' && process.env && process.env.KAU_P2_OFF === '1');
  const ruleOn = o => !o || !CV_OFF || ![...CV_OFF].some(ch => o.includes(ch));
  const sp = s => s.replace(/\s+/g, '');
  const norm = s => String(s || '').toLowerCase().replace(/&#0?39;|&quot;|&amp;/g, ' ').replace(/[「」『』《》<>\[\]()（）{}"'“”‘’·ㆍ・,.!?！？~:;|/\\_★☆◈■□▶※\-]/g, ' ').replace(/\s+/g, ' ').trim();
  // 받침을 보고 조사와 이름의 끝 글자를 가른다. 앞 글자의 받침이 맞춤법과 다르면 조사가 아니다
  //   가: 받침 없는 글자 뒤에 온다. '평가, 참가, 국가'는 떼지 않는다('학점인가'처럼 묻는 끝말이 되는 ㄴ 받침 뒤는 뗀다). '추가, 휴가, 허가, 전문가, 단가, 원가'는 한 낱말이다
  //   과·이: 받침 뒤에 온다. '비교과, 릴레이'는 떼지 않는다      로: 받침이 없거나 ㄹ 받침일 때 온다. '국가근로, 진로'는 떼지 않는다
  const withFinal = (...finals) => '[' + finals.map(f => Array.from({ length: 399 }, (_, i) => String.fromCharCode(0xac00 + i * 28 + f)).join('')).join('') + ']';
  const OPEN = withFinal(0);
  const GA_JOSA = '(?<=[^가-힣]|' + withFinal(0, 4) + ')(?<!추|(?<!제)휴|(?<!특)허|전문|단|원)가';
  const JOSA = new RegExp('(으로서|으로|에서|에게|까지|부터|이랑|이나|이라|처럼|보다|랑|은|는|(?<!' + OPEN + ')이|' + GA_JOSA + '|(?<!마)을|를|에|(?<=[^가-힣]|' + withFinal(0, 8) + ')로|와|(?<!' + OPEN + ')과|도|만|의|좀|요)$');
  const titleWord = w => { const t = w.replace(JOSA, ''); return t.length === 1 && w.length === 2 ? w : t; };   // 제목의 두 글자 낱말(결과, 강의)은 그대로 센다
  const VERB_END = /(하면서|하려면|하려고|하는데|하는|하면|하고|해서|해야|할래|할|한|되는|되면|돼|됨|함|임)$/;

  // 동사·형용사 활용꼴 판별 (제목에 자주 나오는 말은 예외). 공지 제목은 명사 위주라 활용꼴은 핵심어가 될 수 없음
  const jo = ch => { const c = ch ? ch.charCodeAt(0) - 0xAC00 : -1; return c < 0 || c > 11171 ? null : { v: Math.floor((c % 588) / 28), f: c % 28 }; };
  const OPEN_V = new Set([0, 1, 4, 5, 6, 9, 10, 11, 14]); // ㅏㅐㅓㅔㅕㅘㅙㅚㅝ, 받침 없음 → 가야·내야·해서·나눠서
  const PRED_IN = /싶|했|됐|었|았|였|겠|갔|왔|봤|줬|냈|섰|탔|샀|썼|켰|졌|쳤|놨|뒀|줘야|봐야/;
  const PRED_TAIL = /((으|[하가오보되주쓰내사타서])려(는데|는|면|고|구|다|요)?|려(는데|면|고|구)|나면|는데|은데|던데|는지|은지|을지|할지|될지|나요|까|세요|어요|아요|해요|돼요|되요|예요|에요|대요|래요|게요|네요|거든|잖아|니까|으면|하면|되면|이면|거나|든지|(하|계|되|주|오|가|드)신|(있|없|되|받|가|오|주|내|들|알|맞|하)나)$/;
  const VSTEM = /^(다니|만들|들어가|나가|나오|옮기|바꾸|모르|그만두|보내|끝내|가르치|배우|알아보|찾아보|물어보|들어오|올리|내리|구하|고르|채우|맞추|버리|지내|받|내|가|오|주|보|듣|들|쓰|찾|넣|빼|알|두|놓)(고|면|며|지|는|던|자|러|은|을)?$/;
  function isPred(w, vocab) {
    if (!/[가-힣]$/.test(w)) return false;
    if (vocab && (vocab.get(w) || 0) >= 3) return false;
    if (/(명세서|소개서)$/.test(w)) return false;
    if (PRED_IN.test(w) || PRED_TAIL.test(w) || VSTEM.test(w)) return true;
    const n = w.length, last = w[n - 1], p = n >= 2 ? jo(w[n - 2]) : null;
    if ((last === '야' || last === '서') && p && p.f === 0 && OPEN_V.has(p.v) && n <= 4 && !/(에서|에야)$/.test(w)) return true; // -아야/-어야/-아서 줄임꼴
    if (p && ((last === '데' && p.f === 4) || ('래게까'.includes(last) && p.f === 8))) return true; // -ㄴ데, -ㄹ래/-ㄹ게/-ㄹ지/-ㄹ까
    return false;
  }
  // 홈페이지 메뉴 본문에 실제로 있는 표현(2026-12-14 kau.ac.kr 확인). 메뉴 제목만으로는 학생 말과 이어지지 않는 곳만
  const MENU_ALIAS = {
    'leave.php': '휴학 신청 / 복학 신청 / 일반휴학 / 입영휴학 / 군휴학 / 입대 / 입영 / 입대증빙서류 / 입영통지서 / 복무확인서 / 전역 / 제대복학 / 전역증빙서류 / 질병휴학 / 창업휴학 / 육아휴학 / 휴학연장 / 조기복학 / 미복학 / 등록금 반환 / 제출서류',
    'army.php': '예비군 / 예비군대원 신고 / 예비군훈련 / 예비군대대 / 학군단 / rotc / 학군사관',
  };
  const menuAlias = u => { const k = String(u || '').split('?')[0].split('/').pop(); return /kau\.ac\.kr\/kaulife\//.test(u || '') ? (MENU_ALIAS[k] || '') : ''; };

  const ABBR = [[/복전/g, '복수전공'], [/부전(?!공)/g, '부전공'], [/국장/g, '국가장학금'], [/국근/g, '국가근로'], [/마디/g, '마이크로디그리'], [/계절(?!학기|수업)/g, '계절학기'], [/학고/g, '학사경고'], [/졸작/g, '졸업작품'], [/휴복(?!학)/g, '휴복학'], [/기숙(?!사)/g, '기숙사'], [/수신/g, '수강신청'], [/장학(?!금|생|재단|사업)/g, '장학금'], [/교환(?!학생)/g, '교환학생'], [/분납/g, '분할납부']];
  // 12/15 추가: 학생들이 흔히 줄여 쓰는 말(일반 약어). 공지 제목의 정식 이름으로 펼침. 세 번째 값은 평가용 출처 꼬리표(H: 간이 홀드아웃 문항을 만든 뒤에 추가한 것)
  const ABBR_NEW = [[/사봉(?!사)/g, '사회봉사', 'H'], [/항경대/g, '항공경영대학', 'H'], [/포닥/g, '박사후연구원', 'H'], [/자소서/g, '자기소개서', 'G'], [/코이카/g, 'koica', 'H'], [/근장/g, '근로장학', 'G'], [/(^|\s)오티(?=\s|$|에|가|는|도)/g, '$1오리엔테이션', 'G']];
  ABBR.push(...ABBR_NEW.filter(r => ruleOn(r[2])).map(r => [r[0], r[1]]));
  const SCHOOL = { '연대': '연세대', '고대': '고려대', '숙대': '숙명여대', '이대': '이화여대', '성대': '성균관대', '외대': '한국외대', '시립대': '서울시립대', '과기대': '서울과기대', '홍대': '홍익대', '건대': '건국대', '중대': '중앙대', '한양대': '한양대', '경희대': '경희대', '서강대': '서강대', '인하대': '인하대', '국민대': '국민대', '숭실대': '숭실대', '동국대': '동국대', '세종대': '세종대', '아주대': '아주대', '울산과학대': '울산과학대', '한서대': '한서대', '전남대': '전남대', '서울대': '서울대' };
  const expandSchool = s => s.split(' ').map(w => { const b = w.replace(/(에서|에서도|이랑|랑|에|의|로|도|가|이|은|는|을|를)$/, ''); return SCHOOL[b] && SCHOOL[b] !== b ? SCHOOL[b] + w.slice(b.length) : w; }).join(' ');

  // ── P2: 일반 한영 캠퍼스 용어·숫자 표기·캠퍼스 약어 정규화 및 말뭉치 자동 추출 초성 역색인
  const CHO_ARR = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
  function toChosung(w) {
    let o = '';
    for (const ch of w) {
      const c = ch.charCodeAt(0) - 0xAC00;
      if (c >= 0 && c <= 11171) o += CHO_ARR[Math.floor(c / 588)];
      else return '';
    }
    return o;
  }
  function buildChoMap(notices, menus, opt) {
    const counts = new Map();
    const addW = (w, weight) => {
      if (!w || w.length < 2 || w.length > 8 || !/^[가-힣]+$/.test(w)) return;
      const cho = toChosung(w);
      if (!cho || /^(ㅋㅋ+|ㅎㅎ+)$/.test(cho)) return;
      let m = counts.get(cho);
      if (!m) { m = new Map(); counts.set(cho, m); }
      m.set(w, (m.get(w) || 0) + weight);
    };
    for (const n of notices) {
      for (let w of norm(n.title).split(' ')) {
        if (!w) continue;
        addW(w, 2);
        const st = /[가-힣]학과$/.test(w) ? w : w.replace(JOSA, '');
        if (st && st !== w) addW(st, 3);
      }
      const al = opt.alias ? opt.alias(n) : '';
      if (al) for (let w of norm(al).split(' ')) { const st = w.replace(JOSA, ''); addW(st || w, 1); }
    }
    for (const m of (menus || [])) {
      for (const w of norm(m.title || '').split(' ')) addW(w.replace(JOSA, '') || w, 2);
    }
    const choMap = new Map();
    for (const [cho, m] of counts) {
      const top = [...m.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).slice(0, 3);
      choMap.set(cho, top);
    }
    return choMap;
  }
  function buildChoMapFromDocs(docs) {
    const counts = new Map();
    const addW = (w, weight) => {
      if (!w || w.length < 2 || w.length > 8 || !/^[가-힣]+$/.test(w)) return;
      const cho = toChosung(w);
      if (!cho || /^(ㅋㅋ+|ㅎㅎ+)$/.test(cho)) return;
      let m = counts.get(cho);
      if (!m) { m = new Map(); counts.set(cho, m); }
      m.set(w, (m.get(w) || 0) + weight);
    };
    for (let i = 0; i < docs.length; i++) {
      const d = docs[i];
      if (d.kind === 'notice') {
        const ws = d._w || [];
        for (let j = 0; j < ws.length; j++) {
          const w = ws[j]; if (!w) continue;
          addW(w, 2);
          const st = /[가-힣]학과$/.test(w) ? w : w.replace(JOSA, '');
          if (st && st !== w) addW(st, 3);
        }
        if (d._optAlNorm) {
          const aws = d._optAlNorm.split(' ');
          for (let j = 0; j < aws.length; j++) { const w = aws[j], st = w.replace(JOSA, ''); addW(st || w, 1); }
        }
      } else {
        for (const w of norm(d.title || '').split(' ')) addW(w.replace(JOSA, '') || w, 2);
      }
    }
    const choMap = new Map();
    for (const [cho, m] of counts) {
      const top = [...m.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).slice(0, 3);
      choMap.set(cho, top);
    }
    return choMap;
  }

  const EN_PHRASE_MAP = [
    [/\bleave\s+of\s+absence\b/gi, '휴학'],
    [/\breturn\s+to\s+school\b/gi, '복학'],
    [/\bcourse\s+registration\b/gi, '수강신청'],
    [/\bseasonal\s+semester\b/gi, '계절학기'],
    [/\bscholarships?\b/gi, '장학금'],
    [/\bdormitor(?:y|ies)\b|\bdorms?\b/gi, '생활관'],
    [/\btuition\b/gi, '등록금'],
    [/\bgraduation\b/gi, '졸업'],
    [/\binternships?\b|\binterns?\b/gi, '인턴'],
    [/\bexchange\b/gi, '학점교류 교환학생'],
    [/\bseminars?\b/gi, '특강 세미나'],
    [/\bmentoring\b/gi, '멘토링'],
    [/\bstartups?\b/gi, '창업 startup'],
    [/\bcontests?\b/gi, '공모전 contest'],
    [/\bprograms?\b/gi, '프로그램 program'],
    [/\btraining\b/gi, '교육'],
    [/\bstudents?\b/gi, '학생'],
    [/\bapplications?\b|\bapply\b/gi, '신청'],
    [/\brecruitment\b|\brecruiting\b/gi, '모집'],
    [/\bnotices?\b/gi, '공지'],
    [/(?:^|\s)ot(?=\s|$|[가-힣?!.,])/gi, ' 오리엔테이션'],
  ];
  const EN_LEX_PAIRS = [
    [/\bscholarships?\b/, ['장학금', '장학', 'scholarship']],
    [/\binternships?\b|\binterns?\b/, ['인턴', '인턴십', '현장실습', 'intern', 'internship']],
    [/\bgraduation\b/, ['졸업', '졸업인증', '졸업사정', 'graduation']],
    [/\bexchange\b/, ['학점교류', '교환학생', '교환', 'exchange']],
    [/\bseminars?\b/, ['특강', '세미나', '강연', 'seminar']],
    [/\bmentoring\b/, ['멘토링', '멘토', 'mentoring']],
    [/\bstartups?\b/, ['창업', '스타트업', 'startup']],
    [/\bprograms?\b/, ['프로그램', 'program']],
    [/\btraining\b/, ['교육', '연수', '실습', 'training']],
    [/\bstudents?\b/, ['학생', '재학생', 'student']],
    [/\bcontests?\b/, ['공모전', '경진대회', 'contest', '콘테스트']],
  ];
  const P2_ABBR = [
    [/(^|\s)학공(?=에서|의|은|는|\s|$)/g, '$1학사공지'],
    [/(^|\s)일공(?=에서|의|은|는|\s|$)/g, '$1일반공지'],
    [/(^|\s)장공(?=에서|의|은|는|\s|$)/g, '$1장학공지'],
    [/(^|\s)행공(?=에서|의|은|는|\s|$)/g, '$1행사공지'],
    [/계학/g, '계절학기'],
    [/학교류/g, '학점교류'],
    [/졸인/g, '졸업인증'],
    [/창동/g, '창업동아리'],
    [/학연생/g, '학부연구생'],
    [/(^|\s)현실(?=\s*(?:신청|모집|접수|기간|안내|공지|학점|어케|어떻게|언제))/g, '$1현장실습'],
  ];
  const KOR_DIGIT = { '일': '1', '이': '2', '삼': '3', '사': '4', '오': '5' };
  function normalizeP2(s) {
    if (!p2On()) return s;
    let out = String(s || '');
    // 채팅 웃음·울음 자모 제거 (초성 질의와 혼동되지 않도록 ㅋ 2개 이상, ㅎ 3개 이상, ㅠ/ㅜ 2개 이상 정리)
    out = out.replace(/(^|\s)(?:ㅋ{2,}|ㅎ{3,}|ㅠ{2,}|ㅜ{2,})(?=\s|$|[?!.,~^])/g, ' ')
             .replace(/([가-힣a-z0-9])(?:ㅋ{2,}|ㅎ{3,}|ㅠ{2,}|ㅜ{2,})(?=\s|$|[?!.,~^])/gi, '$1');
    if (/[a-z]{2,}/i.test(out)) {
      for (const [re, to] of EN_PHRASE_MAP) out = out.replace(re, to);
    }
    for (const [re, to] of P2_ABBR) out = out.replace(re, to);
    // 한글 수사·제N 표기 정규화 (일학기/제1학기 -> 1학기, 이차/제2차 -> 2차)
    // 앞 낱말의 끝 글자와 뒤 낱말의 첫 글자를 묶지 않는다('금일 기준'은 '금1기준'이 아니다). 수사는 낱말의 첫 글자여야 한다.
    // '차, 기'는 다른 낱말의 첫 글자이기도 하므로(기준, 차례) 수사에 붙여 쓰고 뒤가 조사나 문장 끝일 때만 바꾼다. '제'가 앞에 있으면 띄어 써도 바꾼다
    out = out.replace(/(?<![가-힣A-Za-z0-9])(?:제\s*)?(일|이|삼|사|오)\s*(학기|학년)(?=\s|$|[가-힣?!.,])/g, (m, k, u) => KOR_DIGIT[k] + u);
    out = out.replace(/(?<![가-힣A-Za-z0-9])(?:(제)\s*)?(일|이|삼|사|오)(\s*)(차|기)(?=\s|$|[?!.,]|(?:에는|에서|에|의|는|은|가|를|도|만|부터|까지|로)(?=\s|$|[?!.,]))/g, (m, je, k, sp, u) => (je || !sp) ? KOR_DIGIT[k] + u : m);
    out = out.replace(/제\s*([1-9])\s*(학기|차|기|학년)/g, '$1$2');
    return out.replace(/\s+/g, ' ').trim();
  }

  // 120자 이상 장문 사연형 질문에서 인사말·배경 잡담 서두와 감사 인사 결미를 걷어내고 핵심 질문 절을 추출
  const LONG_PIVOT_RE = /^(?:[\s\S]{35,210}?)(?:바쁘시겠지만|여쭤봅니다(?:\s*지금\s*기준으로)?|꼭\s*확인해야\s*하는\s*내용인데요|질문드립니다(?:\s*혹시)?|문의드립니다(?:\s*혹시)?|물어보려고\s*합니다)\s+/;
  const LONG_TAIL_RE = /\s+(?:관련해서\s*해당되는\s*공지사항이\s*있으면[\s\S]*|에\s*대해서\s*자세하게\s*나와\s*있는\s*최근\s*게시글이[\s\S]*|(?:원문\s*링크랑\s*같이\s*)?정확하게\s*좀\s*찾아서\s*알려주시면\s*정말\s*감사[\s\S]*|오늘\s*하루도\s*좋은\s*하루[\s\S]*|큰\s*도움이\s*될\s*것\s*같습니다[\s\S]*)$/;
  function trimVerboseQuery(s) {
    if (!p2On()) return s;
    const raw = String(s || '').trim();
    if (raw.length < 120) return raw;
    let t = raw.replace(/^(?:혹시\s*바쁘시겠지만\s*질문\s*하나\s*드립니다\s*)+/, '');
    t = t.replace(LONG_PIVOT_RE, '');
    t = t.replace(LONG_TAIL_RE, '');
    t = t.replace(/(?:안녕하세요|수고\s*많으십니다|감사하겠습니다|감사합니다|부탁드립니다)/g, ' ').replace(/\s+/g, ' ').trim();
    return t.replace(/[^가-힣a-zA-Z0-9ㄱ-ㅎ]/g, '').length >= 4 ? t : raw;
  }

  const expandAbbr = s => expandSchool(ABBR.reduce((a, [re, to]) => a.replace(re, to), normalizeP2(s)));

  // ── P1(a): 말뭉치 제목·별칭·기능어 자동 추출 사전 기반 Viterbi 어절 분절기 + 한 글자 띄움 복원
  const FUNC_WORDS = [
    '일반공지', '학사공지', '장학공지', '대출공지', '행사공지', '공지사항', '공지',
    '지금', '현재', '오늘', '내일', '이번주', '다음주', '이번달', '이번학기', '다음학기',
    '겨울방학', '동계방학', '여름방학', '하계방학', '교내', '교외', '우리학교',
    '신청하고', '싶은데', '하고싶은데', '신청하려는데', '하려는데', '할수있는', '할수있어',
    '언제까지야', '언제까지', '언제야', '언제', '어떻게', '어디서', '어디에', '누구야', '누구',
    '알려주세요', '알려줘요', '알려줘', '보여줘', '찾아줘', '궁금해', '필요해', '있나요', '있어',
    '가능한', '가능해', '마감임박', '마감된', '마감인', '마감', '시작하는', '시작', '올라온',
    '신청', '접수', '모집', '선발', '안내', '관련', '지원', '자격', '조건', '방법', '일정', '기간',
    '참가', '참여', '대상', '제출', '서류', '혜택', '내용', '이나', '빼고', '말고', '제외하고', '제외한', '혹시',
    '언제쯤', '언제부터', '언제나와', '며칠', '며칠날', '며칠까지', '며칠부터', '며칠이야', '며칠날이야',
    '몇월', '몇월달', '몇월이야', '몇월달이야', '몇일', '몇일이야', '몇시', '몇시까지', '몇시부터',
    '어느때', '나와요', '나오나요', '나와', '올라와요', '올라오나요', '올라와', '뜨나요', '떠요',
    '기한', '날짜', '어떻게돼',
    '일주일', '이주일', '주일', '이내', '안에', '내에', '중에', '중에서',
    '이달말', '이달', '금주', '차주', '모레', '내일까지', '오늘까지',
    '마감되는', '마감하는', '종료되는', '종료된', '끝나는', '끝난', '시작되는', '열리는', '열릴', '남은',
    '마감일', '빠른', '늦은', '임박한', '여유있는', '여유', '있는', '순서대로', '순으로', '순서',
  ];
  const JOSA_LIST = ['으로서', '으로', '에서', '에게', '까지', '부터', '이랑', '이나', '처럼', '보다', '대로', '은', '는', '이', '가', '을', '를', '에', '로', '와', '과', '도', '만', '의'];
  const JOSA_SET = new Set(JOSA_LIST);

  function buildSegDict(notices, menus, opt) {
    const dict = new Map();
    const add = (w, c) => { if (w && w.length >= 2 && w.length <= 14) dict.set(w, (dict.get(w) || 0) + c); };
    for (const n of notices) {
      const src = norm(n.title) + ' ' + norm(n.dept || '') + ' ' + norm(opt.alias ? opt.alias(n) : '');
      for (const rawW of src.split(' ')) {
        if (!rawW || rawW.length < 2) continue;
        add(rawW, 2);
        const stem = rawW.replace(JOSA, '');
        if (stem && stem !== rawW && stem.length >= 2) add(stem, 3);
      }
    }
    for (const m of (menus || [])) {
      for (const rawW of norm((m.title || '') + ' ' + (m.path || '')).split(' ')) {
        if (rawW.length >= 2) add(rawW, 2);
      }
    }
    for (const fw of FUNC_WORDS) add(fw, 40);
    for (const js of JOSA_LIST) dict.set(js, Math.max(dict.get(js) || 0, 15));
    for (const k of Object.keys(SCHOOL)) { add(k, 20); add(SCHOOL[k], 30); }
    return dict;
  }

  function buildSegDictFromDocs(docs) {
    const dict = new Map();
    const deptCache = new Map();
    const add = (w, c) => { if (w && w.length >= 2 && w.length <= 14) dict.set(w, (dict.get(w) || 0) + c); };
    const addToken = rawW => {
      if (!rawW || rawW.length < 2) return;
      add(rawW, 2);
      const stem = rawW.replace(JOSA, '');
      if (stem && stem !== rawW && stem.length >= 2) add(stem, 3);
    };
    for (let i = 0; i < docs.length; i++) {
      const d = docs[i];
      if (d.kind === 'notice') {
        const ws = d._w || [];
        for (let j = 0; j < ws.length; j++) addToken(ws[j]);
        if (d.dept) {
          let dw = deptCache.get(d.dept);
          if (!dw) { const nd = norm(d.dept); dw = nd ? nd.split(' ') : []; deptCache.set(d.dept, dw); }
          for (let j = 0; j < dw.length; j++) addToken(dw[j]);
        }
        if (d._optAlNorm) {
          const aw = d._optAlNorm.split(' ');
          for (let j = 0; j < aw.length; j++) addToken(aw[j]);
        }
      } else {
        for (const rawW of norm((d.title || '') + ' ' + (d.path || '')).split(' ')) {
          if (rawW.length >= 2) add(rawW, 2);
        }
      }
    }
    for (const fw of FUNC_WORDS) add(fw, 40);
    for (const js of JOSA_LIST) dict.set(js, Math.max(dict.get(js) || 0, 15));
    for (const k of Object.keys(SCHOOL)) { add(k, 20); add(SCHOOL[k], 30); }
    return dict;
  }

  // 3글자 이상 연속으로 한 글자씩 띄어 쓴 구간("국 가 장 학 금 신 청")을 먼저 붙인다
  function collapseCharSpaces(s) {
    return String(s || '').replace(/(?:^|\s)([가-힣a-zA-Z0-9](?:\s+[가-힣a-zA-Z0-9]){2,})(?=\s|$|[?？!！.,~])/g, (m, grp) => {
      const lead = /^\s/.test(m) ? ' ' : '';
      return lead + grp.replace(/\s+/g, '');
    });
  }

  function viterbiToken(tok, dict, forceAll) {
    const n = tok.length;
    if (n < 4) return [tok];
    if (!forceAll && n < 6) return [tok];
    // 이미 사전에 단일 어휘로 등록된 단어(예: 국가장학금, 창업동아리, 마이크로디그리)이고 뒤에 기능어 꼬리가 붙지 않았으면 그대로 유지
    if ((dict.get(tok) || 0) >= 2 && !/(알려줘|보여줘|찾아줘|언제까지|어떻게|하고싶|하려는데|에서|있어|궁금해)$/.test(tok)) return [tok];
    // 공백이 이미 있는 문장 속 기관·제도 복합 고유명사(예: 반물질추진학과, 인공중력연구소인턴)나 동사 어미(신청하는지)는 쪼개지 않음
    if (!forceAll) {
      if (ENTITY_HEAD.test(tok) && !(dict.get(tok) || 0) && !/^(일반|학사|장학|행사)공지/.test(tok)) return [tok];
      if (/(하는지|하려는데|하고싶은데|할수있는)$/.test(tok) && n <= 6) return [tok];
    }

    const dp = new Float64Array(n + 1).fill(-1e9);
    const prev = new Int32Array(n + 1).fill(-1);
    const known = new Uint8Array(n + 1);
    dp[0] = 0;
    const PENALTY = 4.2;

    for (let i = 0; i < n; i++) {
      if (dp[i] <= -1e8) continue;
      // 1글자 이동 (조사 또는 미등록 글자)
      const ch1 = tok.slice(i, i + 1);
      const isJ1 = i > 0 && JOSA_SET.has(ch1);
      const sc1 = dp[i] + (isJ1 ? 2.4 : 0.15) - PENALTY;
      if (sc1 > dp[i + 1]) { dp[i + 1] = sc1; prev[i + 1] = i; known[i + 1] = isJ1 ? 1 : 0; }

      // 영문 또는 숫자 연속 덩어리는 하나로 묶음
      const mAscii = tok.slice(i).match(/^[a-z0-9]+/i);
      if (mAscii && mAscii[0].length >= 2) {
        const L = mAscii[0].length;
        const scA = dp[i] + L * 2.8 - PENALTY;
        if (scA > dp[i + L]) { dp[i + L] = scA; prev[i + L] = i; known[i + L] = 1; }
      }

      const maxL = Math.min(14, n - i);
      for (let L = 2; L <= maxL; L++) {
        const sub = tok.slice(i, i + L);
        const freq = dict.get(sub) || 0;
        if (!freq) continue;
        const isJ = JOSA_SET.has(sub);
        const wScore = isJ
          ? (L * 2.1 + 1.0)
          : (L * 2.6 + (L >= 3 ? 1.2 : 0) + Math.min(3.2, Math.log(1 + freq) * 0.5));
        const cand = dp[i] + wScore - PENALTY;
        if (cand > dp[i + L]) {
          dp[i + L] = cand;
          prev[i + L] = i;
          known[i + L] = 1;
        }
      }
    }

    const rawSegs = [];
    let cur = n;
    let uncovChars = 0;
    while (cur > 0) {
      const p = prev[cur] >= 0 ? prev[cur] : cur - 1;
      const piece = tok.slice(p, cur);
      const k = known[cur] === 1;
      if (!k) uncovChars += piece.length;
      rawSegs.push({ piece, k });
      cur = p;
    }
    rawSegs.reverse();

    // 이미 띄어쓰기가 있는 질문 속 어절이거나 미등록 수식어+기관·제도명인데 미등록 글자 조각이 2글자 이상 남으면 쪼개지 않고 원형 보존
    if ((!forceAll || (ENTITY_HEAD.test(tok) && !(dict.get(tok) || 0))) && uncovChars >= 2) return [tok];

    // 인접한 미등록 1글자들은 하나의 미등록 토큰으로 병합하고, 조사는 앞 명사에 붙여 자연스러운 한국어 어절로 복원
    const merged = [];
    for (const s of rawSegs) {
      if (!s.k && merged.length && !merged[merged.length - 1].k) {
        merged[merged.length - 1].piece += s.piece;
      } else {
        merged.push({ piece: s.piece, k: s.k });
      }
    }
    const eojeols = [];
    for (const s of merged) {
      if (eojeols.length && JOSA_SET.has(s.piece) && eojeols[eojeols.length - 1].length >= 2) {
        eojeols[eojeols.length - 1] += s.piece;
      } else {
        eojeols.push(s.piece);
      }
    }
    return eojeols;
  }

  function _resolveSegDict(ixOrDict) {
    if (!ixOrDict) return null;
    return typeof ixOrDict.get === 'function' ? ixOrDict : ixOrDict.segDict;
  }

  function isGluedToken(body, ixOrDict) {
    if (body.length >= 8) return true;
    if (/^(일반|학사|장학|행사)공지(에서|중에서)?[가-힣]{2,}$/.test(body)) return true;
    if (body.length >= 6 && /(알려줘|보여줘|찾아줘|언제까지야|언제까지|어떻게해|신청방법|신청기간|접수기간|지원자격)$/.test(body)) {
      const dict = _resolveSegDict(ixOrDict);
      if (!(dict && dict.get(body))) return true;
    }
    return false;
  }

  function segmentQuery(q, ix) {
    if (!hasP1('a') || !ix) return String(q || '');
    const raw = String(q || '').trim();
    if (!raw) return raw;
    const collapsed = collapseCharSpaces(raw);
    const hasSpace = /\s/.test(collapsed);
    const tokens = collapsed.split(/\s+/);
    const out = [];
    for (const t0 of tokens) {
      const m = t0.match(/^([^가-힣a-zA-Z0-9]*)([가-힣a-zA-Z0-9]+)([^가-힣a-zA-Z0-9]*)$/);
      if (!m) {
        if (!hasSpace && t0.length >= 6 && ix.segDict) {
          const parts = t0.split(/([^가-힣a-zA-Z0-9]+)/);
          const rebuilt = parts.map(p => /^[가-힣a-zA-Z0-9]{4,}$/.test(p) ? viterbiToken(p.toLowerCase(), ix.segDict, true).join(' ') : p).join('');
          out.push(rebuilt);
        } else out.push(t0);
        continue;
      }
      const [, pre, body, post] = m;
      const bLow = body.toLowerCase();
      if ((!hasSpace ? bLow.length >= 4 : isGluedToken(bLow, ix)) && ix.segDict) {
        const segs = viterbiToken(bLow, ix.segDict, !hasSpace);
        if (segs.length > 1) {
          segs[0] = pre + segs[0];
          segs[segs.length - 1] = segs[segs.length - 1] + post;
          out.push(...segs);
          continue;
        }
      }
      out.push(t0);
    }
    return out.join(' ').replace(/\s+/g, ' ').trim();
  }

  function hasSpacingAnomaly(q, ix) {
    const raw = String(q || '').trim();
    if (!raw) return false;
    if (collapseCharSpaces(raw) !== raw) return true;
    if (!/\s/.test(raw) && raw.length >= 4) return true;
    if (ix) {
      for (const t0 of raw.split(/\s+/)) {
        const b = t0.replace(/[^가-힣a-zA-Z0-9]/g, '').toLowerCase();
        if (isGluedToken(b, ix)) return true;
      }
    }
    return false;
  }

  const INTENT_TAIL = /(하고\s*싶어요?|하고싶어요?|싶어요?|싶은데|싶다|하려면|하려고|하려는데|할\s*수\s*있어|할수있어|할래요?|해야\s*돼|해야돼|해야\s*하나요?|어떻게\s*(해|돼|하나요|하면\s*돼)?|알려\s*줘|알려줘|가르쳐\s*줘|언제(야|예요|인가요|까지야?|함)?|뭐\s*있어|뭐야|있어|있나요|있을까|궁금해|되나요?|가능해?|가능한가요|돼|해|함)\s*$/;
  const STOP = new Set('또는 나의 저의 보이 나 저 내 제 우리 학교 학교에서 거 것 수 좀 혹시 그 이거 저거 그거 하는 해 하고 하면 하면서 받고 받으려면 받을 가고 나가고 들고 듣고 만들고 다니고 해보고 살고 내고 벌고 들어가고 옮기고 가서 끌고 친구 관련 대한 때 뭐 어디 어디서 무슨 방법 언제 어떻게 있어 있는 되는 할 하기 되고 같은 정도 주는 해주는 도와주는 지원해주는 확인하고 인정받고 배우고 공부 공부하고 하나 더 따고 빠지면 새로 이번 다시 빨리 다른 거야 건가 가능 가능한가요 가능해 싶어 싶은데 하려면 처럼 일할 있는 한번에 힘들어 못 갔어 걸려서 잃어버렸어 사고 가보고 나가보고 싶다 받을 열려 안하면 조건 대학생 대상 필요 필요해 필요해요 같은거 같은 있나 있음 어케 어케해 어케함 하는거 받는거 뭐뭐 울학교 이번학기 신청하고싶어 신청하고싶음 있어요 있나요 해요 됨 되나 언제야 언제임 언제까지 언제까지임 어디서 어디에 어디로 뭐임 뭔 얘기 얘기야 알려주세요 알려줘요 하나요 할까 할수있어 들을수있어 들을 듣는 듣고싶은데 듣고싶음 하고싶은데 하고싶음 하고싶어 싶어요 싶음 거야 건데 근데 쪽 관련해서 오늘 지금 요즘 내일 어제 이번주 몇시 몇시까지 몇분 얼마 얼마야 얼마임 열어 열려 열려있어 나와 나와요 돼요 되나요'.split(' '));

  // 학생 말 → 공지 용어 개념 묶음. 한 묶음 안의 용어는 서로 대체어(OR). 운영 시 LLM 재작성이 이 자리를 보강.
  const LEX = [
    [/기숙사|생활관|은익관/, ['생활관', '기숙사', '생활관생']],
    [/방학/, ['방학', '동계', '하계']],
    [/겨울/, ['동계', '겨울']],
    [/봄\s*학기|봄에|봄\s*정규|봄학기|1\s*학기/, ['1학기', '봄학기']],
    [/가을\s*학기|가을에|가을학기|2\s*학기|담\s*학기|다음\s*학기/, ['2학기', '가을학기']],
    [/여름/, ['하계', '여름']],
    [/(방학|겨울|여름|계절).*(수업|강의|학기|듣)|계절\s*학기|계절수업/, ['계절학기', '계절수업']],
    [/다른\s*과|과를?\s*옮|과\s*바꾸|전공을?\s*바꾸|전과|전부\s*\(?과/, ['전과', '전부(과)']],
    [/전공.*(하나\s*더|두\s*개|추가|하나더)|복수\s*전공|다전공|이중\s*전공/, ['복수전공', '다전공', '부전공']],
    [/부\s*전공/, ['부전공']],
    [/(빨리|일찍|조기)\s*졸업/, ['조기졸업']],
    [/졸업.*(확인|가능|요건|할\s*수|되는지|사정|조건)/, ['졸업사정', '졸업인증', '졸업요건', '졸업']],
    [/졸업식|학위\s*수여/, ['학위수여식', '졸업식']],
    [/(외국|해외|미국|일본|유럽).*(학교|대학|공부)|교환\s*학생/, ['교환학생', '파견', '교환']],
    [/영어\s*시험|토익|toeic|토플|toefl|어학\s*시험|오픽|opic/, ['공인어학', '토익', 'toeic', '어학']],
    [/응시료/, ['응시료']],
    [/어학\s*연수|언어\s*연수/, ['어학연수']],
    [/일하면서|알바|아르바이트|일해서|돈\s*벌|근로|학교에서\s*일/, ['근로', '국가근로', '근로장학']],
    [/장학|돈\s*(받|주)|학비\s*지원/, ['장학금', '장학']],
    [/생활비/, ['생활비']],
    [/대출|빌리|융자/, ['대출', '학자금', '융자']],
    [/나눠서?\s*(내|납부)|분할|나눠\s*내|한번에\s*내기|한\s*번에\s*내/, ['분할', '분할납부', '분할징수']],
    [/등록금.*(언제|내|납부|기간)|등록\s*기간/, ['등록기간', '납부'], 'aux'],
    [/등록금|학비/, ['등록금', '등록']],
    [/다시\s*다니|복학|돌아오|복귀/, ['복학', '휴복학', '재입학']],
    [/휴학|쉬고|쉬려|군대|입대|군\s*휴학/, ['휴학', '휴복학']],
    [/군대|입대|입영|군\s*휴학|군\s*입대|군\s*복무|병역|병무청|(^|\s)군에?\s*(가|간|갈)/, ['입영', '입대', '군휴학', '병역', '군입대', '군복무']],
    [/(^|\s)(전역|제대(?!로))/, ['전역', '제대']],
    [/재입학/, ['재입학']],
    [/차\s*끌|차를|자동차|자차|주차|차\s*가지고/, ['주차', '주차권', '정기주차']],
    [/아파|(?<![가-힣])(?:대학|동네)?병원|입원|결석|(?<![가-힣])공결|(?:생리|유고|예비군|훈련|병가|면접)\s*공결|병결|코로나|독감|수업\s*못/, ['유고결석', '결석', '공결', '병결']],
    [/독감|인플루엔자/, ['독감', '인플루엔자']],
    [/코로나/, ['코로나']],
    [/학부모|부모님/, ['학부모', '부모']],   // '명지병원'처럼 이름에 든 병원은 결석 이야기가 아니다
    [/가르치|멘토|튜터|후배/, ['멘토링', '튜터링', '멘토', '튜터']],
    [/회사|현장\s*실습|인턴/, ['현장실습', '인턴십', '인턴']],
    [/취업|취직|일자리|채용/, ['취업', '채용', '진로']],
    [/코딩|프로그래밍|개발.*배우|소프트웨어|\bsw\b/, ['sw', '코딩', '프로그래밍', '해커톤']],
    [/다른\s*(학교|대학).*(수업|강의|학점)|타\s*(학교|대학)|학점\s*교류/, ['학점교류']],
    [/동아리/, ['동아리']],
    [/창업|스타트업/, ['창업', '스타트업']],
    [/(동아리|팀|모임).*(만들|창설|세우|꾸리|차리|들어가)|(만들|창설).*동아리/, ['선발', '모집'], 'aux'],
    [/한국어/, ['한국어']],
    [/상담|심리/, ['상담', '상담소']],
    [/학생증/, ['학생증']],
    [/공모전|대회|경진|해커톤|올림피아드/, ['공모전', '경진대회', '해커톤', '대회', '올림피아드']],
    [/수강\s*신청/, ['수강신청']],
    [/강의\s*평가|수업\s*평가/, ['강의평가']],
    [/예비군/, ['예비군']],
    [/봉사/, ['봉사']],
    [/드론/, ['드론']],
    [/마이크로\s*디그리/, ['마이크로디그리']],
    [/도서관/, ['도서관', '학술정보관']],
    [/ai|인공지능/, ['ai', '인공지능']],
  ];
  // 12/15 추가 개념 사전. [정규식, 용어들, aux, origin]. origin은 평가용(교차검증) 꼬리표, G는 처음부터 일반 상식으로 넣은 것.
  //  원칙: 학생이 공지 제목과 다른 말로 부르는 흔한 대상(시험·행사·기관·상태)을 공지 용어와 이어 줄 뿐, 특정 공지·질문을 가리키지 않는다.
  const LEX_NEW = [
    [/중간\s*고사|중간\s*시험/, ['중간시험', '중간고사'], false, 'G'],
    [/기말\s*고사|기말\s*시험/, ['기말시험', '기말고사'], false, 'C'],
    [/휴강|보강/, ['보강', '휴강'], false, 'H'],
    [/증명서|재학\s*증명|졸업\s*증명|성적\s*증명|증명\s*발급/, ['증명서', '증명발급', '증명서발급'], false, 'G'],
    [/재수강|성적\s*포기/, ['재수강', '성적포기'], false, 'G'],
    [/영어\s*(회화|말하기|스피킹)|스피킹|회화/, ['영어회화', '회화', '영어'], false, 'H'],
    [/자기\s*소개서|이력서|면접|인적성|취업\s*준비/, ['자기소개서', '이력서', '면접', '취업'], false, 'G'],
    [/학부\s*연구생|연구실\s*(인턴|참여)|랩\s*인턴|연구\s*인턴/, ['학부연구생', '연구인턴', '연구실'], false, 'G'],
    [/특허|지식\s*재산|지재권/, ['특허', '지식재산'], false, 'C'],
    [/캡스톤|졸업\s*작품/, ['캡스톤', '캡스톤디자인', '졸업작품'], false, 'H'],
    [/자유\s*전공|전공\s*자유/, ['전공자유선택제', '자유전공', '전공자유'], false, 'C'],
    [/편입|전학\s*(오|가)/, ['편입학', '편입'], false, 'G'],
    [/강연|특강|세미나|초청\s*(강|연)/, ['특강', '세미나', '강연', '초청'], false, 'C'],
    [/(?<!행|공|농|회)사장|(?<=회)사장(?=님|이|은|을|과|\s|$)|대표\s*이사|\bceo\b|회장님|임원/, ['사장', 'ceo', '대표', '임원'], false, 'C'],   // 행사장, 공사장은 사람이 아니라 곳
    [/외국|해외|글로벌|국제/, ['글로벌', '해외', '국제', '외국'], false, 'AC'],
    [/견학|탐방|현장\s*방문/, ['견학', '탐방', '기업탐방', '현장견학'], false, 'C'],
    [/시골|농촌|농어촌|지방\s*출신/, ['농촌출신', '농촌', '농어촌'], false, 'B'],
    [/(월세|자취|주거|집세).*(지원|장학|보조)|(지원|장학|보조).*(월세|자취)/, ['주거안정', '주거', '월세'], false, 'C'],
    [/사고|재난|위험|예방/, ['안전', '예방', '사고'], false, 'A'],
    [/(자료|논문|문헌).*(찾|검색|조사)|정보\s*검색|검색\s*대회/, ['정보검색', '검색'], false, 'A'],
    [/겨루|경연|겨뤄|시합|토너먼트/, ['대회', '경진대회', '경연대회'], false, 'A'],
    [/5\s*g|6\s*g|무선\s*통신|이동\s*통신|통신\s*기술/, ['차세대통신', '통신', '무선통신', '5g'], false, 'A'],
    [/불통|먹통|고장|접속\s*(불가|안)|오류|(작동|동작)\s*(안|불)|장애(?![인학우아])/, ['불통', '장애', '오류', '고장', '중단'], true, 'C'],
    [/(?=.*(수업|강의|학점|듣|계절))(다른|타)\s*(학교|대학|대)/, ['학점교류'], false, 'C'],
    [/폐강\s*(될|예상|위기)|폐강될/, ['폐강예상', '폐강'], false, 'A'],
    // 한글·영문 표기 짝: 학생은 한글로 묻고 공지 제목은 영문으로 쓰는(또는 그 반대) 흔한 이름. 공지 제목에 두 표기가 모두 실제로 쓰이는 것만 둠
    [/보잉|boeing/, ['boeing', '보잉'], false, 'H'],
    [/에어버스|airbus/, ['airbus', '에어버스'], false, 'H'],
    [/코이카|koica/, ['koica', '코이카'], false, 'H'],
    [/나사(?![가-힣])|nasa/, ['nasa', '나사'], false, 'H'],
    [/콘테스트|contest/, ['contest', '콘테스트'], false, 'H'],
    [/챌린지|challenge/, ['challenge', '챌린지'], false, 'H'],
    [/아카데미|academy/, ['academy', '아카데미'], false, 'H'],
    [/비전\s*캠프|비전\s*캐프|vision\s*camp/, ['비전캠프', 'vision camp', '비전캐프'], false, 'H'],
    [/(?:신입생|새내기)\s*(?:오리엔테이션|오티|ot(?![a-z]))/, ['오리엔테이션', 'vision camp', '비전캠프'], false, 'H'],   // 학교는 신입생 오리엔테이션을 VISION CAMP라는 이름으로 연다
    [/캠프|camp/, ['camp', '캠프'], false, 'H'],
    [/이에스지|esg/, ['esg', '이에스지'], false, 'H'],
    [/포럼|forum/, ['forum', '포럼'], false, 'H'],
    [/엑스포|expo/, ['expo', '엑스포'], false, 'H'],
    [/어워드|award/, ['award', '어워드'], false, 'H'],
  ];
  const LEX_ALL = LEX.concat(LEX_NEW.filter(r => ruleOn(r[3])).map(r => [r[0], r[1], r[2]]));
  // 기존 사전 묶음에 덧붙이는 동의어(첫 용어 기준). 봄·1학기 ↔ 상반기, 가을·2학기 ↔ 하반기 (지자체·재단 공지는 '상반기/하반기'로 쓴다)
  const EXT_W = 0.6;
  const LEX_EXT = { '1학기': [['상반기', 'A']], '2학기': [['하반기', 'A']] };
  const INTENTS = [
    ['apply', /싶|하려|신청|들어가|참여|나가|해보|만들|할래|받고|받으려/, ['신청', '모집', '선발']],
    ['when', /언제|일정|기간|기한|마감|며칠|몇\s*(?:월|일|시)|어느\s*때|날짜/, ['기간', '일정']],
    ['how', /^(?!.*(?:일정|기간|기한|날짜)\S*\s*어떻게\s*(?:돼|되)).*(?:어떻게|방법|하려면|절차|조건)/, ['안내', '방법']],
  ];

  // 12/15 추가: 묻는 것의 종류(결과를 묻나, 취소·변경을 묻나, 신청 방법을 묻나)와 공지의 종류(결과 발표 글, 취소·변경 글)를 맞춘다.
  //  결과를 묻지 않는 신청·모집 질문에서 '수상자 발표·선발 결과' 글이 신청 안내 글을 앞지르지 않게 하고, 결과를 묻는 질문에서는 반대로 올린다.
  const CUE_RES = /붙었|붙은|합격|결과|발표|당첨|뽑혔|뽑힌|선발됐|선정됐|됐는지|되었는지|떨어졌|입상|수상|명단|통과\s*(했|됐|여부)/;
  const CUE_CHG = /취소|연기|미뤄|미루|바뀌|바뀐|변경|정정|연장|늘어|늘었|달라졌|옮겨/;
  const CUE_APPLY = /신청|지원\s*(방법|하|할|해|하고|하려)|참가\s*(하|할|신청)|모집|접수|들어가|나가보|나가려|뽑는|선발한|응시|참여하/;
  const T_RES = /(결과|합격자|최종\s*합격|명단|수상자|당선|입상|선정자|발표)/, T_RES_NOT = /(모집|신청|접수|공모|개최|설명회|발표\s*(대회|회|자료|세션)|참가자|지원자)/;
  const T_CHG = /(취소|연기|변경|정정|중지|연장|재공지)/;
  // 학사 용어(수강·학점·졸업·휴복학 …)로 묻는 질문은 학사공지 게시판 글을, 장학·학자금 질문은 장학/대출공지 글을 조금 앞세운다(같은 말이 일반공지의 다른 부서 글에도 나오기 때문)
  const Q_ACAD = /수강|학점|졸업|휴학|복학|전과|복수전공|부전공|계절학기|등록금|성적|학사|시험|재수강|학위|제적|강의평가|교직|학기/, Q_SCHOL = /장학|학자금|대출/;
  const BPRI = 0, BPRI_S = ruleOn('A') ? 0.1 : 0; // 학사 질문의 학사공지 가산은 교차검증에서 효과가 없어 0, 장학 질문의 장학/대출공지 가산만 0.1 (origin A)
  const RES_UP = 1.3, RES_DN = 0.8, CHG_UP = 1.15;
  function bigrams(s) { const t = sp(s); const g = new Set(); for (let i = 0; i < t.length - 1; i++) g.add(t.slice(i, i + 2)); return g; }

  function build(notices, menus, opt = {}) {
    const now = opt.now ? new Date(opt.now) : new Date();
    const nowMs = +now;
    if (opt.eagerRef) {
      const docs = [];
      for (const n of notices) docs.push({ kind: 'notice', ...n });
      for (const m of (menus || [])) docs.push({ kind: 'menu', ...m, board: '홈페이지 메뉴' });
      docs.forEach((d, i) => { d._i = i; });
      for (const d of docs) {
        const last = d.kind === 'menu' ? (d.path || '').split('>').pop() : '';
        const text = norm(d.kind === 'menu' ? d.title + ' ' + last : d.title);
        d._t = sp(text); d._w = text.split(' '); d._g = bigrams(d._t);
        d._main = sp(norm(String(d.title).replace(/\([^)]*\)/g, ' ')));
        d._res = d.kind === 'notice' && T_RES.test(d.title) && !T_RES_NOT.test(d.title); d._chg = d.kind === 'notice' && T_CHG.test(d.title);
        const age = d.date ? (now - new Date(d.date)) / 3.156e10 : 0;
        d._fresh = d.kind === 'menu' ? 0.9 : Math.exp(-Math.max(0, age) / 2.5);
        const al = [opt.alias ? opt.alias(d) : '', d.kind === 'menu' ? menuAlias(d.url) : ''].filter(Boolean).join(' / ');
        d._a = al ? sp(norm(al)) : ''; d._ag = al ? bigrams(d._a) : null;
        d._bs = d.body ? sp(norm(d.body)) : '';
      }
      const vocab = new Map();
      for (const n of notices) for (let w of norm(n.title).split(' ')) { w = titleWord(w); if (w.length >= 2 && w.length <= 8 && /[가-힣]/.test(w)) vocab.set(w, (vocab.get(w) || 0) + 1); }
      const dfCache = new Map(); const N = docs.length;
      const idf = t => { if (!dfCache.has(t)) { let c = 0; for (const d of docs) if (d._t.includes(t)) c++; dfCache.set(t, c); } const df = dfCache.get(t); return df ? Math.log(1 + (N - df + 0.5) / (df + 0.5)) : 0; };
      const gdf = new Map(); for (const d of docs) for (const g of d._g) gdf.set(g, (gdf.get(g) || 0) + 1);
      const post = new Map();
      for (const d of docs) { for (const g of d._g) { const L = post.get(g); if (L) L.push(d._i); else post.set(g, [d._i]); } if (d._ag) for (const g of d._ag) if (!d._g.has(g)) { const L = post.get(g); if (L) L.push(d._i); else post.set(g, [d._i]); } }
      const gidf = g => Math.log(1 + (N - (gdf.get(g) || 0) + 0.5) / ((gdf.get(g) || 0) + 0.5));
      const adfCache = new Map();
      const adf = t => { if (!adfCache.has(t)) { let c = 0; for (const d of docs) if (d._a && d._a.includes(t)) { c++; if (c > 2) break; } adfCache.set(t, c); } return adfCache.get(t); };
      const segDict = buildSegDict(notices, menus, opt);
      const choMap = buildChoMap(notices, menus, opt);
      return { docs, vocab, idf, gidf, adf, now, post, segDict, choMap };
    }

    const menuArr = menus || [];
    const N = notices.length + menuArr.length;
    const docs = new Array(N);
    let idx = 0;
    for (let i = 0; i < notices.length; i++) { const d = Object.assign({ kind: 'notice' }, notices[i]); d._i = idx; docs[idx++] = d; }
    for (let i = 0; i < menuArr.length; i++) { const d = Object.assign({ kind: 'menu', board: '홈페이지 메뉴' }, menuArr[i]); d._i = idx; docs[idx++] = d; }

    const vocab = new Map(), gdf = new Map(), post = new Map();
    for (let i = 0; i < N; i++) {
      const d = docs[i];
      const isMenu = d.kind === 'menu';
      const titleStr = String(d.title || '');
      const last = isMenu ? (d.path || '').split('>').pop() : '';
      const text = norm(isMenu ? d.title + ' ' + last : d.title);
      const tSp = sp(text), wArr = text.split(' ');
      const gSet = bigrams(tSp);
      d._t = tSp; d._w = wArr; d._g = gSet;
      d._main = (!isMenu && titleStr.indexOf('(') < 0) ? tSp : sp(norm(titleStr.replace(/\([^)]*\)/g, ' ')));
      d._res = !isMenu && T_RES.test(d.title) && !T_RES_NOT.test(d.title);
      d._chg = !isMenu && T_CHG.test(d.title);
      const age = d.date ? (nowMs - Date.parse(d.date)) / 3.156e10 : 0;
      d._fresh = isMenu ? 0.9 : Math.exp(-Math.max(0, age) / 2.5);
      const optAl = opt.alias ? opt.alias(d) : '';
      const mAl = isMenu ? menuAlias(d.url) : '';
      d._optAlNorm = optAl ? norm(optAl) : '';
      const fullAlNorm = (optAl && mAl) ? norm(optAl + ' / ' + mAl) : (d._optAlNorm || (mAl ? norm(mAl) : ''));
      d._a = fullAlNorm ? sp(fullAlNorm) : '';
      const agSet = d._a ? bigrams(d._a) : null;
      d._ag = agSet;

      if (!isMenu) {
        for (let j = 0; j < wArr.length; j++) {
          const w = titleWord(wArr[j]);
          if (w.length >= 2 && w.length <= 8 && /[가-힣]/.test(w)) vocab.set(w, (vocab.get(w) || 0) + 1);
        }
      }
      for (const g of gSet) {
        gdf.set(g, (gdf.get(g) || 0) + 1);
        const L = post.get(g); if (L) L.push(i); else post.set(g, [i]);
      }
      if (agSet) {
        for (const g of agSet) if (!gSet.has(g)) {
          const L = post.get(g); if (L) L.push(i); else post.set(g, [i]);
        }
      }
    }

    const dfCache = new Map();
    const idf = t => { if (!dfCache.has(t)) { let c = 0; for (let i = 0; i < N; i++) if (docs[i]._t.includes(t)) c++; dfCache.set(t, c); } const df = dfCache.get(t); return df ? Math.log(1 + (N - df + 0.5) / (df + 0.5)) : 0; };
    const gidf = g => Math.log(1 + (N - (gdf.get(g) || 0) + 0.5) / ((gdf.get(g) || 0) + 0.5));
    const adfCache = new Map();
    const adf = t => { if (!adfCache.has(t)) { let c = 0; for (let i = 0; i < N; i++) if (docs[i]._a && docs[i]._a.includes(t)) { c++; if (c > 2) break; } adfCache.set(t, c); } return adfCache.get(t); };

    let _segDict = null, _choMap = null;
    const ixObj = { docs, vocab, idf, gidf, adf, now, post };
    Object.defineProperties(ixObj, {
      segDict: { get() { return _segDict || (_segDict = buildSegDictFromDocs(docs)); }, enumerable: true },
      choMap: { get() { return _choMap || (_choMap = buildChoMapFromDocs(docs)); }, enumerable: true },
    });
    return ixObj;
  }

  function segment(word, vocab) {
    const out = []; let i = 0, uncov = '';
    while (i < word.length) {
      let hit = '';
      for (let L = Math.min(8, word.length - i); L >= 2; L--) { const s = word.slice(i, i + L); if (vocab.has(s) && vocab.get(s) >= 2) { hit = s; break; } }
      if (hit) { if (uncov.length >= 2) out.push('!' + uncov); uncov = ''; out.push(hit); i += hit.length; } else { uncov += word[i]; i++; }
    }
    if (uncov.length >= 2) out.push('!' + uncov);
    return out;
  }

  const ENTITY_HEAD = /(공학과|공학|학과|학부|전공|대학원|캠퍼스|장학금|장학|기숙사|생활관|교환학생|학점교류|어학연수|졸업인증|마이크로디그리|캡스톤|전과제도|제도|예비군연대|연구소인턴|인턴|캠프|동아리지원금|지원금|셔틀)$/;
  const ENTITY_GEN_MOD = /^(이번|다음|올해|작년|내년|겨울|여름|동계|하계|봄|가을|1학기|2학기|교내|교외|국가|학교|대학|대학생|신입생|재학생|학부생|신규|추가|특별|일반|정규|단기|장기|해외|국내|국제|글로벌)$/;
  const PRED_END = /(요|해|돼|야|지|까|나|니|음|임|함|데|고|면|서|게|며|죠|네|어|아|자|래|대|는|은|던|된|할|한|신|시|려|을|를|이|가|도|만|에|로|랑|든|쯤|건|거|걸|줘|봐|와|과)$/;
  const NEG = /(\S+?)\s*(말고|빼고|아니고|말구|제외하고|제외한)(?=\s|$|[도는만요에])/g; // 단어 끝에서만('기말고사' 속 '말고'를 제외 표현으로 읽지 않게)
  const NEG_OLD = /(\S+?)\s*(말고|빼고|아니고|말구|제외하고)/g; // (origin C) 고치기 전 규칙. 평가용 스위치에서만 사용
  const GENERIC = /^(신청|모집|선발|안내|공지|정보|종류|목록|리스트|전체|모든|아무|무슨|어떤|추천|기간|일정|방법|현재|최근|올해|학기|학생|대학생|프로그램|지원|참가|참여|혜택|자격|대상|종류별|알려|뭐뭐|들)$/;
  const BROAD_DF = 300;
  const INTENT_W = /^(신청|모집|선발|접수|참가|참여|지원|일정|기간|기한|날짜)$/;
  // P13: 일정·기한을 묻는 의문사·출현 서술어 결합꼴(언제나와, 언제쯤, 며칠까지, 몇월, 몇일이야, 몇시까지, 어느때, 올라와 등)은 주제어가 아니라 when 의도로만 처리
  const WHEN_INTERROG_W = /^(?:언제(?:쯤|경|부터|까지|든|라도|인|야|예요|에요|임|인가요?|인지|냐|니|죠|지|고|구|요|까|나요|쯤이야|부터야|까지야|나와요?|나오나요?|나오는지|나옴|올라와요?|올라오나요?|올라오는지|떠요?|뜨나요?|발표돼요?|시작해요?|끝나요?|나)*|며칠(?:날|째|쯤|경|간|동안|부터|까지|에|이|인|야|예요|에요|임|인가요?|인지|냐|니|죠|지|요|까|나요|부터야|까지야|이야|날이야)*|몇(?:월달?|일날?|시|분|요일)(?:쯤|경|부터|까지|에|간|인|야|예요|에요|임|인가요?|인지|냐|니|죠|지|요|까|나요|부터야|까지야|이야|달이야)*(?:몇(?:일날?|시|분)(?:쯤|경|부터|까지|에|인|야|예요|에요|임|인가요?|인지|냐|니|죠|지|요|까|나요|부터야|까지야|이야)*)?|(?:어느때|어느날|어느달|무슨요일|어떤날)(?:쯤|부터|까지|에|인|야|예요|에요|임|인가요?|인지|냐|니|요|까)*|어느|나와요?|나오나요?|나오는지|나왔어요?|나왔나요?|나옴|올라와요?|올라오나요?|올라오는지|올라왔어요?|올라왔나요?|올라옴|떠요?|뜨나요?|뜨는지|떴어요?|떴나요?)$/;
  const WHEN_FACET_NOUN = /^(일정|기간|기한|날짜)$/;
  const KEEP_WHEN_COMPOUND_PREV = /^(학사|수업|시험|등록)$/;
  const ASK_PCT = /몇\s*(?:퍼센트|프로|%)(?:쯤|정도|까지|이상|이하)?(?:야|예요|에요|인가요?|인지|이야|이에요|지|죠)?(?=\s|$)/g; // '몇 퍼센트까지야'는 묻는 말이지 찾을 낱말이 아니다
  const SYN_BG = 0.3; // 질문에 안 쓴 동의어(대표 용어 제외)의 글자 2-gram 가중
  function understand(q, ix) {
    const qTrim = trimVerboseQuery(q);
    const qPre = normalizeP2(qTrim);
    const qSeg = ix ? segmentQuery(qPre, ix) : qPre;
    let raw = expandAbbr(norm(qSeg)).replace(ASK_PCT, ' ');
    const neg = []; raw = raw.replace(ruleOn('C') ? NEG : NEG_OLD, (m, w) => { neg.push(w.replace(JOSA, '')); return ' '; }).replace(/\s+/g, ' ').trim();
    let core = raw; for (let k = 0; k < 3; k++) core = core.replace(INTENT_TAIL, '').trim();
    const intents = INTENTS.filter(([, re]) => re.test(raw)).map(([k]) => k);
    const groups = []; // {terms:[[t,tw]], w, src, label}
    const words = [], preds = [];
    const rescue = w => { for (let L = w.length - 1; L >= 2; L--) { const p = w.slice(0, L); if ((ix.vocab.get(p) || 0) >= 2 && !STOP.has(p) && !isPred(p, ix.vocab)) return p; } return ''; };
    // 떼면 한 글자만 남는데 제목에 그대로 쓰인 낱말(결과, 강의, 제도)은 떼지 않는다
    const stripJosa = s => { if (/[가-힣]학과$/.test(s)) return s; const t = s.replace(JOSA, ''); return t.length === 1 && s.length === 2 && ix && ix.vocab && (ix.vocab.get(s) || 0) >= 2 ? s : t; };
    for (const w0 of core.split(' ')) {
      const w0Clean = w0.replace(INTENT_TAIL, '');
      if (WHEN_INTERROG_W.test(w0) || WHEN_INTERROG_W.test(w0Clean)) continue;
      let w = stripJosa(w0Clean);
      if (!STOP.has(w) && w.length >= 3) w = w.replace(VERB_END, '');
      w = stripJosa(w);
      if (w.length < 2 || STOP.has(w) || WHEN_INTERROG_W.test(w)) continue;
      // 동사·어미 조각(내야, 가려는데, 받을까요 …)은 핵심어에서 빼고, 앞에 붙은 명사만 살림(휴학하려는데 → 휴학)
      if (isPred(w, ix.vocab) || (/요$/.test(w0) && w0.slice(0, -1) === w && isPred(w0, ix.vocab))) {
        const r = rescue(w); preds.push(w);
        if (!r || WHEN_INTERROG_W.test(r)) continue; w = r;
      }
      if (!words.includes(w)) words.push(w);
    }
    // 구체적 주제어(어학연수, 교환학생, 장학금 등)가 함께 있을 때 단독 '일정/기간/기한/날짜'는 필수 주제어가 아니라 when 의도(U.weak)로만 쓴다(학사일정·등록기간 등 고유 복합어는 보존)
    if (words.some(x => !WHEN_FACET_NOUN.test(x))) {
      for (let wi = words.length - 1; wi >= 0; wi--) {
        if (WHEN_FACET_NOUN.test(words[wi])) {
          const prev = wi > 0 ? words[wi - 1] : '';
          if (!(prev && KEEP_WHEN_COMPOUND_PREV.test(prev) && ix.idf(prev + words[wi]) > 0)) {
            words.splice(wi, 1);
          }
        }
      }
    }
    // 개념 사전
    const lexHits = [];
    const rawS = sp(raw);
    const activeLex = p2On() ? LEX_ALL.concat(EN_LEX_PAIRS) : LEX_ALL;
    // 낱말과 그 뒤에 붙은 조사에 걸쳐 맞은 것('공모전과 신청 방법'의 '전과', '이전과 같이'의 '전과')은 질문에 없는 말이다.
    // 어절 가운데서 시작해 조사 자리까지 이어지고, 조사를 뗀 말이 공지에 쓰이는 낱말일 때만 그렇게 본다
    const straddlesJosa = (s, at, len) => {
      let ws = at; while (ws > 0 && s[ws - 1] !== ' ') ws--;
      if (ws === at) return false;
      let we = at + len; while (we < s.length && s[we] !== ' ') we++;
      const eo = s.slice(ws, we), stem = stripJosa(eo);
      if (stem === eo || stem.length < 2 || at + len - ws <= stem.length) return false;
      return (ix.vocab.get(stem) || 0) >= 2;
    };
    const lexMatch = re => {
      const m = raw.match(re);
      if (!m) return rawS.match(re);
      if (!ix || !ix.vocab || m.index == null || !straddlesJosa(raw, m.index, m[0].length)) return m;
      const g = new RegExp(re.source, re.flags.replace('g', '') + 'g');       // 다른 자리에 온전히 쓰였으면 그것을 쓴다
      let x; while ((x = g.exec(raw))) { if (!x[0].length) { g.lastIndex++; continue; } if (!straddlesJosa(raw, x.index, x[0].length)) return x; }
      return null;
    };
    for (const [re, ts0, aux] of activeLex) {
      const m = lexMatch(re); if (!m) continue;
      const ts = ts0.concat((LEX_EXT[ts0[0]] || []).filter(e => ruleOn(e[1])).map(e => e[0]));
      lexHits.push(m[0]);
      const terms = ts.map((t, i) => [sp(norm(t)), i === 0 ? 1 : (i >= ts0.length ? EXT_W : 0.85)]); // 덧붙인 동의어(상반기·하반기)는 본래 용어보다 가볍게
      // 화면에 보일 이름: 질문에 쓴 공지 용어 > 질문에 쓴 명사 > 대표 용어
      const said = terms.map(([t]) => t).filter(t => rawS.includes(t)).sort((a, b) => b.length - a.length).filter((t, i, a) => !a.slice(0, i).some(o => o.includes(t))).sort((a, b) => rawS.indexOf(a) - rawS.indexOf(b));
      const mw = m[0].trim();
      const show = aux ? '' : said.length ? said.join(' ') : (/^[가-힣a-z0-9]{2,6}$/.test(mw) && !isPred(mw, ix.vocab) && !STOP.has(mw) ? mw : ts[0]);
      // 질문에 쓴 말이 있으면, 쓰지 않은 동의어가 그 말보다 더 높은 점수를 받지 않게(예: 대회라고 물었는데 올림피아드·해커톤 제목이 앞서는 것 방지)
      const cap = said.length ? Math.max(...said.map(t => ix.idf(t))) : 0;
      groups.push({ terms, w: 1, src: 'lex', label: ts[0], show, said, cap, aux: !!aux, pos: raw.match(re) ? m.index : 99 });
    }
    const covered = w => lexHits.some(h => sp(h).includes(w) || w.includes(sp(h)));
    const oovEntity = [];
    for (const w of words) {
      // P2: 초성 토큰([ㄱ-ㅎ]{2,8})이 들어오면 말뭉치 자동 추출 초성 역색인(choMap)에서 상위 후보 용어 묶음으로 복원
      if (p2On() && ix && /^[ㄱ-ㅎ]{2,8}$/.test(w) && !/^(ㅋㅋ+|ㅎㅎ+)$/.test(w) && ix.choMap) {
        const hits = ix.choMap.get(w);
        if (hits && hits.length) {
          const terms = hits.map(([hw], idx) => [sp(hw), idx === 0 ? 0.95 : 0.78]);
          const topHw = hits[0][0];
          raw = raw.replace(w, topHw);
          groups.push({ terms, w: 1, src: 'lex', label: topHw, show: topHw, said: [sp(topHw)], cap: 0, aux: false, pos: raw.indexOf(topHw) });
          continue;
        }
      }
      const alts = [[w, 1]];
      const rawSeg = segment(w, ix.vocab);
      const seg = rawSeg.filter(s => s[0] !== '!');
      const uncov = rawSeg.filter(s => s[0] === '!').map(s => s.slice(1));
      if (seg.length > 1) for (const s of seg) if (!STOP.has(s)) alts.push([s, 0.6]);
      // 고유명사형 복합어(<수식어>+<학과·장학금·기숙사·캠퍼스 등>)인데 전체 단어가 말뭉치에 없고 수식어 부분도 미등록이거나 조합이 말뭉치에 없는지 기록
      const sw = sp(w);
      if (sw.length >= 4 && ix.idf(sw) === 0 && ix.adf(sw) === 0) {
        const em = sw.match(ENTITY_HEAD);
        if (em) {
          const mod = sw.slice(0, sw.length - em[0].length);
          if (mod.length >= 2 && !ENTITY_GEN_MOD.test(mod)) oovEntity.push({ full: sw, mod, head: em[0], parts: seg });
        } else if (uncov.some(u => u.length >= 2 && ix.idf(u) === 0 && ix.adf(u) === 0)) {
          oovEntity.push({ full: sw, mod: uncov[0], head: '', parts: seg });
        }
      }
      // 이미 사전 묶음이 같은 뜻을 잡았으면 원문 단어는 가볍게
      const inLex = groups.some(g => g.src === 'lex' && g.terms.some(([t]) => t === sp(w)));
      if (inLex) continue; // 사전 묶음과 같은 단어면 중복 가산하지 않음
      const at = raw.indexOf(w);
      // '신청·모집' 같은 의도어는 무엇을 찾는지가 아니라 하려는 일이라 가볍게(기숙사 신청 → '신청'이 제목에 없는 생활관생 모집도 충분히 맞음)
      groups.push({ terms: alts, w: covered(w) || INTENT_W.test(w) ? 0.4 : 1, src: 'word', label: w, show: w, uncov, pos: at < 0 ? 98 : at });
    }
    // 띄어 쓴 두 단어를 붙인 복합어도 후보로 (창업 휴학 → 창업휴학)
    for (let i = 0; i + 1 < words.length; i++) { const c = words[i] + words[i + 1]; if (c.length <= 8 && ix.idf(c) > 0) groups.push({ terms: [[c, 1]], w: 0.8, src: 'join', label: c, bonus: true }); }
    const weak = [];
    for (const [k, , ts] of INTENTS) if (intents.includes(k)) ts.forEach(t => weak.push(t));
    // '말고' 앞 단어와 같은 뜻 묶음은 빼고, 그 말을 가진 공지는 낮춤
    const negTerms = [];
    for (const w of neg) { negTerms.push(sp(w)); for (const [re, ts] of LEX_ALL) if (re.test(w) && !re.test(raw)) ts.forEach(t => negTerms.push(sp(norm(t)))); }
    const G2 = negTerms.length ? groups.filter(g => !g.terms.some(([t]) => negTerms.includes(t))) : groups;
    const cue = { res: CUE_RES.test(raw), chg: CUE_CHG.test(raw), apply: CUE_APPLY.test(raw), board: Q_SCHOL.test(raw) ? '장학/대출공지' : Q_ACAD.test(raw) ? '학사공지' : '' };
    const qFlat = sp(core.replace(/(신청|접수|모집|안내|공지|방법|기간|일정|자격|조건|대상|서류|혜택|내용|관련|이번학기|혹시|어디서|언제|어떻게|누구|뭐|필요)/g, ' '));
    return { q, raw, core, qFlat, words, preds, intents, groups: G2, weak, neg: negTerms, cue, oovEntity };
  }

  function matchA(d, t) { return d._a && t.length >= 2 && d._a.includes(t) ? 0.55 : 0; }
  function matchQ(d, t) {
    if (!d._t.includes(t)) return matchA(d, t);
    const f = d._main.includes(t) ? 1 : 0.5;
    return f * matchQ0(d, t);
  }
  function matchQ0(d, t) {
    if (t.length >= 3) return 1;
    let best = 0;
    for (const w of d._w) { const i = w.indexOf(t); if (i < 0) continue; if (i === 0) return 1; best = Math.max(best, (i + t.length === w.length && /[과와이가을를은는도의]$/.test(t)) ? 0.15 : 0.5); }
    return best || 0.5;
  }

  // P1(c): 공백 제거 제목·별칭에 대한 최장 연속 부분문자열·접두 일치 길이 계산 (4글자 이상일 때만)
  function longestFlatMatch(qFlat, target) {
    if (!qFlat || qFlat.length < 4 || !target || target.length < 4) return { len: 0, prefix: false };
    if (target.includes(qFlat)) return { len: qFlat.length, prefix: target.startsWith(qFlat) };
    let best = 0, pref = false;
    const maxL = Math.min(qFlat.length, 16);
    for (let i = 0; i <= qFlat.length - 4; i++) {
      if (qFlat.length - i <= best) break;
      if (!target.includes(qFlat.slice(i, i + 4))) continue;
      for (let L = Math.min(maxL, qFlat.length - i); L >= Math.max(4, best + 1); L--) {
        const sub = qFlat.slice(i, i + L);
        if (target.includes(sub)) {
          best = L;
          if (target.startsWith(sub)) pref = true;
          break;
        }
      }
    }
    return { len: best, prefix: pref };
  }

  function scoreAll(U, ix, mode) {
    const G = U.groups.filter(g => mode !== 'core' || g.src !== 'intent');
    const useC = hasP1('c') && U.qFlat && U.qFlat.length >= 4;
    const GB = G.map(g => g.terms.map(([t, tw], i) => { const k = g.src === 'lex' && i > 0 && !(g.said || []).includes(t) ? SYN_BG : 1; return [...bigrams(t)].map(b => [b, k * tw * g.w]); }).filter(x => x.length));
    const totW = G.filter(g => !g.bonus).reduce((a, g) => a + g.w, 0);
    const res = [];
    // 후보 거르기: 용어(·'full'일 때 약한 의도어)의 글자 2-gram을 하나도 가지지 못한 문서는 어떤 항도 0이라 점수가 생기지 않는다
    let cand = null;
    if (ix.post && !ix.only) {
      const ts = []; for (const g of G) for (const [t] of g.terms) ts.push(t); if (mode === 'full') for (const t of U.weak) ts.push(t);
      if (useC) ts.push(U.qFlat);
      if (ts.length && ts.every(t => t.length >= 2)) { cand = new Uint8Array(ix.docs.length); for (const t of ts) for (const b of bigrams(t)) { const L = ix.post.get(b); if (L) for (const i of L) cand[i] = 1; } }
    }
    for (const d of ix.docs) {
      if (cand && !cand[d._i]) continue;
      if (ix.only && !ix.only(d)) continue; // [2026-12-14 추가] 후보 제한(시간 조건으로 먼저 거른 공지만 점수)
      if (ix.maxDate && d.date && d.date > ix.maxDate) continue;      // 지난 날짜를 기준으로 물으면 그 뒤에 올라온 글은 후보가 아니다
      let s = 0, hitW = 0;
      if (mode !== 'fuzzy') {
        for (const g of G) { let best = 0; for (const [t, tw] of g.terms) { const m = matchQ(d, t); if (m) best = Math.max(best, m * tw * (g.cap && !g.said.includes(t) ? Math.min(ix.idf(t), g.cap) : ix.idf(t))); } if (best) { s += g.w * best; if (!g.bonus) hitW += g.w * Math.min(1, best / (ix.idf(g.terms[0][0]) || best)); } }
        if (mode === 'full') for (const t of U.weak) if (d._t.includes(t)) s += 0.15 * ix.idf(t);
      }
      let gs = 0; const used = new Set();
      for (const gb of GB) { let best = 0, bestB = null; for (const tb of gb) { let v = 0; for (const [b, w] of tb) { if (used.has(b)) continue; if (d._g.has(b)) v += w * ix.gidf(b); else if (d._ag && d._ag.has(b)) v += 0.45 * w * ix.gidf(b); } if (v > best) { best = v; bestB = tb; } } if (bestB) { gs += best; for (const [b] of bestB) used.add(b); } }
      s += (mode === 'fuzzy' ? 1 : 0.2) * gs;
      if (useC) {
        const mT = longestFlatMatch(U.qFlat, d._main || d._t);
        const mA = mT.len >= U.qFlat.length ? { len: 0, prefix: false } : longestFlatMatch(U.qFlat, d._a);
        if (mT.len >= 4) {
          s += mT.len * (mT.prefix ? 1.55 : 1.2);
          if (totW > 0) hitW = Math.max(hitW, totW * Math.min(1, mT.len / U.qFlat.length));
        } else if (mA.len >= 4) {
          s += mA.len * 0.7;
          if (totW > 0) hitW = Math.max(hitW, totW * 0.75 * Math.min(1, mA.len / U.qFlat.length));
        }
      }
      if (U.neg && U.neg.length && U.neg.some(t => d._t.includes(t))) continue;
      if (s <= 0) continue;
      const cov = totW ? Math.min(1, hitW / totW) : (useC ? 0.65 : 0);
      s *= (0.5 + 0.9 * cov);
      s *= (0.45 + 0.55 * d._fresh);
      if (d.kind === 'menu' && (U.intents.includes('how') || U.intents.includes('apply'))) s *= 1.1;
      if (U.cue && U.cue.board && d.board === U.cue.board) s *= 1 + (U.cue.board === '학사공지' ? BPRI : BPRI_S);
      if (ruleOn('C') && U.cue) { // (origin C: 결과·취소 단서)
        if (U.cue.res) { if (d._res) s *= RES_UP; } else if (U.cue.apply && d._res) s *= RES_DN;
        if (U.cue.chg && d._chg) s *= CHG_UP;
      }
      res.push({ d, s, cov });
    }
    res.sort((a, b) => b.s - a.s);
    return res;
  }

  const seriesKey = t => sp(norm(t).replace(/20\d\d|\d{2}(학년도|년)|[0-9]+(차|기|회|학기)|\d+\/\d+|\d+\.\d+|\d+월|\d+일|제\s*\d+|동계|하계|1학기|2학기|업데이트|updated|수정|연장|재공지|마감|까지|학년도|년도/g, ' ')).replace(/\d+/g, '').slice(0, 30);
  const dice = (a, b) => { let i = 0; for (const g of a) if (b.has(g)) i++; return 2 * i / Math.max(1, a.size + b.size); };

  function search(q, ix, opt = {}) {
    const k = opt.k || 5;
    const U = understand(q, ix);
    const steps = [];
    const strong = r => r.length && r[0].cov >= 0.45 && r[0].s > 3;
    let res = scoreAll(U, ix, 'full'); steps.push({ t: '핵심어 + 뜻이 같은 공지 용어로 찾기', n: res.length });
    if (!strong(res)) { const r2 = scoreAll(U, ix, 'core'); steps.push({ t: '의도 표현 빼고 다시 찾기', n: r2.length }); if (r2.length && (!res.length || r2[0].s > res[0].s)) res = r2; }
    if (!strong(res)) { const r3 = scoreAll(U, ix, 'fuzzy'); steps.push({ t: '글자 단위로 넓혀 찾기', n: r3.length }); if (!res.length) res = r3; }
    // 넓은 질문: 일반어를 빼면 개념이 하나뿐이고, 그 말을 가진 공지가 아주 많고(BROAD_DF건 이상), '언제/어떻게'가 없는 목록형 질문
    //  (예: 장학금 뭐 받을 수 있어) → 하나를 골라 답하지 않고, 그 말이 가장 많이 올라오는 게시판의 최신 공지 순으로 보여 줌
    let broad = null;
    const content = U.groups.filter(g => !g.bonus && !g.aux && g.src !== 'join' && !GENERIC.test(g.label) && !GENERIC.test(g.show || ''));
    if (content.length === 1 && !U.neg.length && !U.intents.includes('when') && !U.intents.includes('how')) {
      const g = content[0], key = g.said && g.said.length ? g.said : g.terms.map(([t]) => t);
      const hit = ix.docs.filter(d => d.kind === 'notice' && !(ix.maxDate && d.date && d.date > ix.maxDate) && key.some(t => d._t.includes(t)));
      if (hit.length >= BROAD_DF) {
        const cnt = {}; for (const d of hit) cnt[d.board] = (cnt[d.board] || 0) + 1;
        const [bb, bn] = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
        const board = bn / hit.length >= 0.5 ? bb : '';
        broad = { label: g.show || g.label, n: hit.length, board };
        const isHit = r => r.d.kind === 'notice' && g.terms.some(([t]) => r.d._t.includes(t));
        const wantApply = U.intents.includes('apply'), ap = r => wantApply && /신청|모집|선발|참가자|접수/.test(r.d.title) ? 1 : 0;
        const top = res.filter(isHit).sort((a, b) => ((b.d.board === board) - (a.d.board === board)) || (ap(b) - ap(a)) || b.d.date.localeCompare(a.d.date));
        res = top.concat(res.filter(r => !isHit(r)));
      }
    }
    // 시리즈 묶기
    const groups = [];
    // 시리즈 묶기: 제목 키의 글자 2-gram이 80% 이상(dice) 겹치면 같은 시리즈. 기존 그룹을 전부 훑는 대신 2-gram 역색인으로 겹친 개수를 세어 같은 결과를 더 빨리 얻는다
    const inv = new Map(), exact = new Map();
    for (const r of res.slice(0, 300)) {
      if (r.d.kind === 'menu') { const mg = groups.find(x => x.key === 'm' + r.d.url); if (mg) mg.list.push(r); else groups.push({ key: 'm' + r.d.url, kg: null, list: [r] }); continue; }
      const key = seriesKey(r.d.title), kg = bigrams(key);
      let gi = exact.has(key) ? exact.get(key) : -1;
      const cnt = new Map();
      for (const b of kg) { const L = inv.get(b); if (L) for (const j of L) cnt.set(j, (cnt.get(j) || 0) + 1); }
      for (const [j, c] of cnt) if ((gi < 0 || j < gi) && 2 * c / Math.max(1, kg.size + groups[j].kg.size) >= 0.8) gi = j;
      if (gi >= 0) groups[gi].list.push(r);
      else { const j = groups.length; groups.push({ key, kg, list: [r] }); if (!exact.has(key)) exact.set(key, j); for (const b of kg) { const L = inv.get(b); if (L) L.push(j); else inv.set(b, [j]); } }
    }
    let out = groups.map(g => {
      const top = g.list[0];
      const near = g.list.filter(x => x.s >= top.s * 0.85 && x.d.date).sort((a, b) => b.d.date.localeCompare(a.d.date))[0] || top;
      const hist = g.list.filter(x => x.d.date).map(x => x.d).sort((a, b) => b.date.localeCompare(a.date));
      return { d: near.d, s: top.s, cov: top.cov, history: hist.slice(0, 6).map(x => ({ date: x.date, title: x.title, url: x.url })) };
    });
    if (!broad) out.sort((a, b) => (Math.round(b.s * 100) - Math.round(a.s * 100)) || (b.history.length - a.history.length)); // 동점이면 여러 해 올라온 대표 공지 먼저
    out = out.slice(0, 30);
    // 모든 핵심어를 다 가진 결과가 없으면 핵심어별 대표 섞기
    const coreG = U.groups.filter(g => (g.src === 'word' && g.w >= 0.4) || g.src === 'lex').filter((g, i, a) => a.findIndex(x => x.label === g.label) === i);
    const has = (r, g) => g.terms.some(([t]) => matchQ(r.d, t) >= 0.5);
    if (out.length && coreG.length > 1 && !coreG.every(g => has(out[0], g))) {
      const picked = [out[0]];
      for (const g of coreG) if (!picked.some(p => has(p, g))) { const b = out.find(r => !picked.includes(r) && has(r, g)); if (b) picked.push(b); }
      for (const r of out) if (!picked.includes(r)) picked.push(r);
      out = picked;
    }
    // 희귀어 일치: 질문의 핵심어 중 공지 제목(또는 학생 표현)에 그대로 있는 가장 드문 말의 idf
    for (const r of out.slice(0, k)) { let mx = 0; for (const g of U.groups) { if (g.bonus) continue; for (const [t] of g.terms) { if (t.length < 2) continue; const f = r.d._t.includes(t) ? 1 : (r.d._a && r.d._a.includes(t) ? 0.55 : 0); if (f) mx = Math.max(mx, f * ix.idf(t)); } } r.mx = mx; }
    // 확신 조건 보강: 질문에서 가장 드문 핵심어(공지에 실제로 있는 말 중 idf 최대)를 1위 결과가 갖고 있어야 함
    let rare = null, rareIdf = 0;
    for (const g of U.groups) { if (g.bonus || g.src === 'join') continue; const v = Math.max(...g.terms.map(([t]) => ix.idf(t))); if (v > rareIdf) { rareIdf = v; rare = g; } }
    const top0 = out[0];
    const rareHit = !rare || !top0 ? true : rare.terms.some(([t]) => top0.d._t.includes(t) || (top0.d._a && top0.d._a.includes(t)));
    // 공지 제목·학생 표현 어디에도 없는 말(예: 학식, 셔틀버스, 미존재 학과·제도)이 있으면 '확신'하지 않음 (단, 개념 사전이 이미 덮은 한영 용어는 미등록어로 세지 않음)
    const lexCovered = lbl => U.groups.some(lg => lg.src === 'lex' && lg.terms.some(([t]) => t === sp(lbl)));
    const unknown = U.groups.filter(g => g.src === 'word' && !g.bonus && g.label.length >= 2 && !lexCovered(g.label) && !PRED_END.test(g.label) && !/어케|언제|며칠|어느|무슨|어떤|어디|뭐|왜|어떻게|어떡|얼마|몇|아직|담번|이번|다음|요즘|저번|지난번|벌써|혹시|진짜|그냥|빨리|제일|가장|다시/.test(g.label) && (g.terms.every(([t]) => ix.idf(t) === 0 && ix.adf(t) === 0) || (g.uncov && g.uncov.some(u => u.length >= 2 && ix.idf(u) === 0 && ix.adf(u) === 0)))).map(g => g.label);
    // 고유명사형 미존재 학과·제도·장학금 판정: <수식어>+<기관/제도 접미사>에서 수식어가 1위 문서의 제목·별칭·본문 어디에도 없으면 없는 제도임
    const bodySp = d => d._bs !== undefined ? d._bs : (d._bs = d.body ? sp(norm(d.body)) : '');
    const docHas = (d, t) => !!(d && t && (d._t.includes(t) || (d._a && d._a.includes(t)) || bodySp(d).includes(t)));
    const modKnownInDoc = (d, mod) => docHas(d, mod) || LEX_ALL.some(([re, ts]) => re.test(mod) && ts.some(t => docHas(d, sp(norm(t)))));
    const fakeEntity = (U.oovEntity || []).filter(e => e.head && (!top0 || (!docHas(top0.d, e.full) && !modKnownInDoc(top0.d, e.mod)))).map(e => e.full);
    for (const fe of fakeEntity) if (!unknown.includes(fe)) unknown.push(fe);
    // 드문 핵심어(idf 높은 말)가 1위 결과에 몇 개나 빠졌는지
    const HI = +(opt.hiIdf || 6);
    const hitG = g => top0 && g.terms.some(([t]) => top0.d._t.includes(t) || (top0.d._a && top0.d._a.includes(t)));
    const missHi = U.groups.filter(g => !g.bonus && g.src !== 'join' && g.src !== 'intent' && Math.max(...g.terms.map(([t]) => ix.idf(t))) >= HI && !hitG(g)).map(g => g.label);
    // 점수·학점·인원처럼 수치를 묻는 질문(몇 점, 얼마)은 공지 제목만으로 답할 수 없어 '확신'하지 않음(날짜·시각·차수를 묻는 몇 일·몇 월·몇 시 등은 예외)
    const asksNum = /얼마(?!\s*안\s*남)|몇(?!\s*(일|월|시|분|요일|주|달|학기|차|기|회|학년도|년|일날|째))/.test(U.raw);
    const confident = !!strong(res) && (rareHit || (top0 && top0.cov >= 0.99)) && !unknown.length && (opt.noMissHi ? !missHi.length : true) && !asksNum;
    // 화면에 보일 핵심어: 질문에 쓴 순서, 긴 말 우선(창업동아리 > 창업), 영문은 질문에 쓴 대소문자 그대로
    const ql = String(q).toLowerCase();
    const disp = s => { if (!/[a-z]/.test(s)) return s; const i = ql.indexOf(s); return i >= 0 ? String(q).substr(i, s.length) : s.toUpperCase(); };
    const cand = U.groups.filter(g => !g.bonus && !g.aux && g.src !== 'join' && (g.show || g.label)).map(g => ({ k: g.show || g.label, pos: g.pos == null ? 99 : g.pos }));
    const kept = [];
    for (const c of cand.slice().sort((a, b) => b.k.length - a.k.length || a.pos - b.pos)) if (!kept.some(o => o.k.includes(c.k) || c.k.includes(o.k))) kept.push(c);
    const kw = kept.sort((a, b) => a.pos - b.pos).map(c => disp(c.k));
    return { rare: rare ? rare.label : '', rareHit, unknown: unknown.map(disp), fakeEntity, missHi: missHi.map(disp), broad, asksNum, U: { raw: U.raw, core: U.core, words: U.words, preds: U.preds, intents: U.intents, neg: U.neg, oovEntity: U.oovEntity, kw, groups: U.groups.map(g => disp(g.label) + (g.terms.length > 1 ? '(' + g.terms.map(t => t[0]).join('/') + ')' : '')), weak: U.weak }, steps, results: out.slice(0, k), confident };
  }

  // 등급: Q(찾음) / Q0(가까운 것·넓은 질문, 원문 확인) / Q1(못 찾음). o.s·o.c는 Q0 문턱(점수·덮은 비율)
  function grade(r, o = {}) {
    const TS = o.s == null ? 8 : +o.s, TC = o.c == null ? 0.34 : +o.c, t = r.results[0];
    if (!t) return 'Q1';
    if (r.fakeEntity && r.fakeEntity.length) return 'Q1'; // 말뭉치에 없는 학과·제도·장학금 고유명사는 엉뚱한 공지로 대체하지 않고 기권
    if (r.broad) return 'Q0';
    if (r.confident) return 'Q';
    if (r.asksNum && t.cov <= 0.5) return 'Q1'; // 수치를 묻는데 질문의 절반 이하만 맞는 공지 → 못 찾음
    return ((t.s >= TS || t.cov >= TC) && !(r.unknown.length && r.missHi.length) && !(r.unknown.length >= 2 && t.cov < 0.5) && !(r.missHi.length && t.cov <= 0.5 && t.s < 8) && !(r.unknown.length && t.cov <= 0.5 && t.s < 5)) ? 'Q0' : 'Q1';
  }

  // [2026-12-14 추가] 시리즈 묶기 없이 점수순 전체를 돌려줌. only(d)로 후보를 제한할 수 있음. 시간 조건 질문(현재 신청 가능한 …)에서 쓴다.
  function rank(q, ix, only) {
    ix.only = only || null;
    try {
      const U = understand(q, ix);
      const strong = r => r.length && r[0].cov >= 0.45 && r[0].s > 3;
      let res = scoreAll(U, ix, 'full');
      if (!strong(res)) { const r2 = scoreAll(U, ix, 'core'); if (r2.length && (!res.length || r2[0].s > res[0].s)) res = r2; }
      if (!res.length) res = scoreAll(U, ix, 'fuzzy');
      return { U, res };
    } finally { ix.only = null; }
  }

  const api = { JOSA, GA_TAIL: new RegExp(GA_JOSA + '$'), build, search, grade, understand, norm, seriesKey, isPred, rank, bigrams, segmentQuery, collapseCharSpaces, hasSpacingAnomaly, longestFlatMatch, toChosung, normalizeP2, trimVerboseQuery };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KauSearch = api;
})(typeof window !== 'undefined' ? window : globalThis);

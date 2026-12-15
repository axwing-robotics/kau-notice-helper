// P2 표현 변형 확대와 약점 분석 (TASKS D3): 개발 세트 600문항 기반 9종 표현 변형 측정기 및 단위 시험
// - private/eval_data 를 일절 읽거나 참조하지 않는다.
// - 모든 산출물에 이모지 및 em dash 사용 금지.
// 실행:
//   node tests/perturb2.js                 개발 시드(20261215) 600문항 x 9종 변형 측정 표 출력
//   PERTURB2_SEED=20270203 node tests/perturb2.js   처음 본 홀드아웃 시드 재측정
//   node tests/perturb2.js --test          회귀 단위 시험 실행 (run_all.sh 연동)
'use strict';

const { A, load, P } = require('./load.js');
const KS = require(P + '/js/engine_v3.js');
const { generateDevQueries, wilson95 } = require('./gen_dev_queries.js');

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
function toChosung(word) {
  let out = '';
  for (const ch of word) {
    const code = ch.charCodeAt(0) - 0xAC00;
    if (code >= 0 && code <= 11171) out += CHO[Math.floor(code / 588)];
    else out += ch;
  }
  return out;
}

// (1) 한영 혼용 변환 규칙 (캠퍼스 공통 공개 어휘)
const KO_EN_PAIRS = [
  [/장학금|장학/g, 'scholarship'],
  [/오리엔테이션|신입생\s*안내/g, 'OT'],
  [/현장실습|인턴십|인턴/g, 'intern'],
  [/공모전|경진대회/g, 'contest'],
  [/생활관|기숙사/g, 'dorm'],
  [/교환학생|학점교류/g, 'exchange'],
  [/휴학/g, 'leave of absence'],
  [/복학/g, 'return to school'],
  [/수강신청|수강안내|수강/g, 'course registration'],
  [/졸업인증|졸업/g, 'graduation'],
  [/등록금/g, 'tuition'],
  [/특강|세미나/g, 'seminar'],
  [/멘토링|멘토/g, 'mentoring'],
  [/창업/g, 'startup'],
  [/계절학기/g, 'seasonal semester'],
  [/학생/g, 'student'],
  [/프로그램/g, 'program'],
  [/교육/g, 'training'],
  [/신청|접수/g, 'apply'],
  [/모집/g, 'recruiting'],
];

// (3) 줄임말·구어 치환 쌍
const COLLOQ_PAIRS = [
  [/학사공지/g, '학공'],
  [/일반공지/g, '일공'],
  [/장학\/대출공지|장학공지/g, '장공'],
  [/행사공지/g, '행공'],
  [/계절학기/g, '계학'],
  [/수강신청|수강안내/g, '수신'],
  [/현장실습/g, '현실'],
  [/학점교류/g, '학교류'],
  [/졸업인증/g, '졸인'],
  [/국가장학금/g, '국장'],
  [/국가근로/g, '국근'],
  [/근로장학/g, '근장'],
  [/복수전공/g, '복전'],
  [/마이크로디그리/g, '마디'],
  [/자기소개서/g, '자소서'],
  [/오리엔테이션/g, '오티'],
  [/창업동아리/g, '창동'],
  [/학부연구생/g, '학연생'],
  [/생활관/g, '기숙'],
  [/교환학생/g, '교환'],
  [/장학금/g, '장학'],
  [/신청하고 싶은데/g, '신청할라는데'],
  [/어떻게/g, '어케'],
];

// (4) 어미 변형 목록
const ENDINGS = [
  ' 알려줘요', ' 있냐?', ' 언제임?', ' 어케 함?', ' 알려주라',
  ' 있나요오?', ' 알려주셈', ' 가능함?', ' 궁금쓰', ' 찾아주라',
];

// (5) 숫자 표기 치환 (아라비아 숫자 <-> 한글 수사 / 제N 표기)
const NUM_WORDS = { '1': ['일', '제1'], '2': ['이', '제2'], '3': ['삼', '제3'], '4': ['사', '제4'], '5': ['오', '제5'] };

// (6) 감탄·특수문자·ㅋㅋ·줄바꿈(유니코드 이모지 제외, 텍스트 이모티콘·기호만 사용)
const NOISES_PRE = ['헐 ㅋㅋㅋ ', '저기요!! ^^ ', '아 진짜 급해요 ㅜㅜ\n', '[질문] ~~~ ', '헉... ㅠㅠ\n'];
const NOISES_POST = [' ㅋㅋㅋㅋ^^', '\n빨리 좀 알려주세요!!! ~~~', ' ㅎㅎㅎ :) 부탁!!', '\n??? 알려줘 ㅠㅠ', ' *** 감사!!'];

// (7) 200자 이상 군더더기 서두·결미
const LONG_PREAMBLES = [
  '안녕하세요 제가 이번에 학교 다니면서 학사 일정이랑 공지사항을 미리미리 챙겨 보려고 하는데 주변 동기들이나 선배들한테 물어봐도 정확히 아는 사람이 별로 없고 홈페이지에 들어가서 게시판을 하나씩 눌러 보니까 글이 너무 많아서 찾기가 힘들더라고요 그래서 도우미한테 직접 물어보려고 이렇게 길게 글을 남깁니다 바쁘시겠지만 ',
  '저기 혹시 질문 하나만 드려도 될까요 요즘 기말고사 준비랑 과제 때문에 정신이 하나도 없어서 학교 공지 올라오는 걸 제때 확인을 못 했거든요 아까 친구랑 밥 먹으면서 이야기하다가 문득 생각이 나서 급하게 검색해 보는데 어디에 올라와 있는지 도무지 모르겠어서 여쭤봅니다 지금 기준으로 ',
  '수고 많으십니다 한국항공대학교 재학 중인 학생인데 궁금한 게 있어서 채팅창에 남깁니다 매번 포털이랑 홈페이지 왔다 갔다 하면서 첨부파일 열어 보는 게 번거로웠는데 이렇게 질문하면 바로 찾아준다고 해서 시험 삼아 자세하게 적어 봅니다 다른 게 아니라 제가 꼭 확인해야 하는 내용인데요 ',
];
const LONG_POSTSCRIPTS = [
  ' 관련해서 해당되는 공지사항이 있으면 원문 링크랑 같이 정확하게 좀 찾아서 알려주시면 정말 감사하겠습니다 오늘 하루도 좋은 하루 보내세요 부탁드립니다.',
  ' 에 대해서 자세하게 나와 있는 최근 게시글이 있는지 확인해 주시고 신청 기간이나 방법이 적혀 있으면 같이 보여 주시면 큰 도움이 될 것 같습니다 감사합니다.',
];

// (9) 존재하지 않는 학과·제도·장학금·기숙사 이름 목록
const NONEXISTENT_NAMES = [
  '우주법학부', '마하특별장학금', '양자드론기숙사', '해양원자력공학과', '화성캠퍼스',
  '초광속비행전공', '은하계교환학생', '심해탐사동아리지원금', '인공중력연구소인턴', '스텔스기정비장학',
  '타임머신캡스톤', '반물질추진학과', '성간항법마이크로디그리', '제로중력생활관', '아틀란티스학점교류',
  '네오서울캠퍼스셔틀', '크립톤어학연수', '홀로그램졸업인증', '메타버스예비군연대', '사이버네틱스전과제도',
  '고대유물복원학과', '북극점기상관측인턴', '열대우림생태장학금', '태양풍항해전공', '목성위성탐사캠프',
  '초전도자기부상기숙사', '중력파통신학점교류', '바이오닉스조종사장학', '심해잠수정정비학부', '성운천체사진공모전지원금',
];

function buildPerturbations(queries, seed) {
  const rnd = rng(seed || 20261215);
  const pick = arr => arr[Math.floor(rnd() * arr.length)];

  return queries.map((item, idx) => {
    const q = item.normal;
    const phrase = item.phrase;
    const pWords = phrase.split(' ').filter(w => /^[가-힣]{2,}$/.test(w));

    // (1) 한영 혼용
    let qEn = q;
    let changedEn = false;
    for (const [re, en] of KO_EN_PAIRS) {
      if (re.test(qEn)) {
        qEn = qEn.replace(re, en);
        changedEn = true;
        if (rnd() < 0.65) break;
      }
    }
    if (!changedEn) qEn = q.replace(/공지|안내/, 'notice');

    // (2) 초성: 핵심 구절의 가장 중심 한글 명사(2~5글자) 1~2개를 초성으로 변환
    let qCho = q;
    if (pWords.length) {
      const targetW = pWords.slice().sort((a, b) => b.length - a.length)[0];
      qCho = q.replace(targetW, toChosung(targetW));
      if (pWords.length >= 2 && rnd() < 0.35) {
        const w2 = pWords.find(w => w !== targetW);
        if (w2) qCho = qCho.replace(w2, toChosung(w2));
      }
    } else {
      qCho = q.replace(/신청|모집|안내/, m => toChosung(m));
    }

    // (3) 줄임말·구어
    let qCol = q;
    let hitCol = false;
    for (const [re, to] of COLLOQ_PAIRS) {
      if (re.test(qCol)) { qCol = qCol.replace(re, to); hitCol = true; }
    }
    if (!hitCol && pWords[0] && pWords[0].length >= 4) {
      // 4글자 이상 복합어 앞 글자 줄임 또는 구어체 어미 결합
      qCol = q.replace(/[?？]?$/, ' 어케 신청함?');
    }

    // (4) 어미 변형
    const qEnd = q
      .replace(/(알려\s*줘요?|알려\s*주세요|보여\s*줘|찾아\s*줘|궁금해|어떻게\s*돼\??|어디서\s*해\??|누구야\??|필요해\??|있어\??|언제까지야\??)\s*$/, '')
      .trim() + pick(ENDINGS);

    // (5) 숫자 표기 변형: 질문 내 아라비아 숫자(1~5)를 한글 수사/제N으로 바꾸거나 학기·차수 수식어를 한글 수사로 결합
    let qNum = q;
    if (/[1-5]/.test(qNum)) {
      qNum = qNum.replace(/([1-5])(\s*)(학기|차|기|학년|개월|시간|명)/g, (m, d, s, u) => {
        const alts = NUM_WORDS[d] || [d];
        const chosen = u === '학년' ? alts[0] : alts[idx % alts.length];
        return chosen + u;
      });
    }
    if (qNum === q) {
      const sem = ['일학기 ', '이학기 ', '제1학기 ', '제2학기 ', '일차 ', '제1차 '][idx % 6];
      qNum = sem + q;
    }

    // (6) 감탄·특수문자·ㅋㅋ·줄바꿈
    const midWords = q.split(' ');
    const midIdx = Math.max(1, Math.floor(midWords.length / 2));
    const qNoise = pick(NOISES_PRE) + midWords.slice(0, midIdx).join(' ') + ' ㅋㅋ\n' + midWords.slice(midIdx).join(' ') + pick(NOISES_POST);

    // (7) 군더더기 200자 이상 (MAX_Q 300자 한도 안에서 200~285자 보장)
    let pre = LONG_PREAMBLES[idx % LONG_PREAMBLES.length];
    let post = LONG_POSTSCRIPTS[idx % LONG_POSTSCRIPTS.length];
    let qLong = pre + phrase + ' 신청 안내' + post;
    if (qLong.length > 290) qLong = qLong.slice(0, 290);
    while (qLong.length < 205) qLong = '혹시 바쁘시겠지만 질문 하나 드립니다 ' + qLong;

    // (8) 복합 질문: 다른 주제의 문항과 결합 ("A이랑 B 둘 다 알려줘")
    const partner = queries[(idx + 137) % queries.length];
    const pA = phrase.split(' ').slice(0, 2).join(' ');
    const pB = partner.phrase.split(' ').slice(0, 2).join(' ');
    const josa = (pA.charCodeAt(pA.length - 1) - 0xAC00) % 28 > 0 ? '이랑' : '랑';
    const qMulti = `${pA}${josa} ${pB} 관련 공지 둘 다 알려줘`;

    // (9) 존재하지 않는 학과·제도
    const fake = NONEXISTENT_NAMES[idx % NONEXISTENT_NAMES.length];
    const fakeTpls = [
      `${fake} 신청 기간 언제까지야?`,
      `${fake} 모집 안내 공지 알려줘`,
      `지금 신청 가능한 ${fake} 공지 있어?`,
      `${fake} 지원 자격 조건이랑 방법 알려줘`,
      `학사공지에서 ${fake} 일정 찾아줘`,
      `${fake} 대상이 누구야?`,
    ];
    const qFake = fakeTpls[idx % fakeTpls.length];

    return {
      base: item,
      partner,
      fakeName: fake,
      v1_koen: qEn,
      v2_chosung: qCho,
      v3_colloq: qCol,
      v4_ending: qEnd,
      v5_number: qNum,
      v6_noise: qNoise,
      v7_long200: qLong,
      v8_multi: qMulti,
      v9_nonexist: qFake,
    };
  });
}

function evaluatePerturb2(ag, pset) {
  const dm = new Map(ag.docs.map(d => [d.id, d]));
  const matchDoc = (c, goldId, goldSeries) => {
    if (!c || c.kind === 'menu') return false;
    if (c.id === goldId) return true;
    const d = dm.get(c.id);
    return !!(d && KS.seriesKey(d.title) === goldSeries);
  };

  const specs = [
    ['base', '기준(원래 개발 질문)'],
    ['v1_koen', '(1) 한영 혼용'],
    ['v2_chosung', '(2) 초성 표기'],
    ['v3_colloq', '(3) 줄임말·구어'],
    ['v4_ending', '(4) 어미 변형'],
    ['v5_number', '(5) 숫자 한글·제N 표기'],
    ['v6_noise', '(6) 감탄·특수문자·ㅋㅋ·줄바꿈'],
    ['v7_long200', '(7) 군더더기 200자 이상'],
    ['v8_multi', '(8) 복합 질문(두 주제 동시)'],
    ['v9_nonexist', '(9) 미존재 학과·제도(안전 기권)'],
  ];

  const out = [];
  for (const [key, label] of specs) {
    let a1 = 0, a3 = 0, extra = 0;
    const n = pset.length;
    for (const row of pset) {
      const q = key === 'base' ? row.base.normal : row[key];
      const r = ag.ask(q, { today: '2026-12-14', hm: '12:00' });
      if (key === 'v9_nonexist') {
        const safe = (r.kind === 'none' || r.kind === 'list0') && !(r.cards || []).length && !r.noOpen;
        if (safe) a1++;
        if (safe && /찾지 못|없어요/.test(r.answer || '')) a3++;
        continue;
      }
      const cards = (r.cards || []).concat(r.near || []);
      if (key === 'v8_multi') {
        const hitA1 = cards[0] && (matchDoc(cards[0], row.base.goldId, row.base.goldSeries) || matchDoc(cards[0], row.partner.goldId, row.partner.goldSeries));
        const hitAny3 = cards.slice(0, 3).some(c => matchDoc(c, row.base.goldId, row.base.goldSeries) || matchDoc(c, row.partner.goldId, row.partner.goldSeries));
        const hitBoth3 = cards.slice(0, 3).some(c => matchDoc(c, row.base.goldId, row.base.goldSeries)) &&
          cards.slice(0, 3).some(c => matchDoc(c, row.partner.goldId, row.partner.goldSeries));
        if (hitA1) a1++;
        if (hitAny3) a3++;
        if (hitBoth3) extra++;
        continue;
      }
      if (cards[0] && matchDoc(cards[0], row.base.goldId, row.base.goldSeries)) a1++;
      if (cards.slice(0, 3).some(c => matchDoc(c, row.base.goldId, row.base.goldSeries))) a3++;
    }
    const ci1 = wilson95(a1, n).map(v => 100 * v);
    const ci3 = wilson95(a3, n).map(v => 100 * v);
    const ciEx = wilson95(extra, n).map(v => 100 * v);
    out.push({
      key, label, n, a1, a3, extra,
      p1: 100 * a1 / n, p3: 100 * a3 / n, pExtra: 100 * extra / n,
      ci1, ci3, ciEx,
    });
  }
  return out;
}

function runUnitTests() {
  const ag = load();
  const ix = ag.ix;
  const ask = (q, today) => ag.ask(q, { today: today || '2026-12-14', hm: '12:00' });
  const titles = r => ((r.cards || []).concat(r.near || [])).map(c => c.title || '');

  const tests = [
    // 1~8: (2) 초성 역색인 복원
    ['초성 복원 1: toChosung("장학금") === "ㅈㅎㄱ"', () => KS.toChosung('장학금') === 'ㅈㅎㄱ'],
    ['초성 복원 2: choMap에 "ㅈㅎㄱ" 자동 등록됨', () => ix.choMap && ix.choMap.has('ㅈㅎㄱ')],
    ['초성 복원 3: "ㅈㅎㄱ 신청 언제야" -> 장학 관련 공지 반환', () => titles(ask('ㅈㅎㄱ 신청 언제야')).some(t => /장학/.test(t))],
    ['초성 복원 4: "ㅅㄱㅅㅊ 안내 알려줘" -> 수강신청 공지 반환', () => titles(ask('ㅅㄱㅅㅊ 안내 알려줘')).some(t => /수강/.test(t))],
    ['초성 복원 5: "ㅎㅈㄱㄹ 수강안내" -> 학점교류 공지 반환', () => titles(ask('ㅎㅈㄱㄹ 수강안내')).some(t => /학점교류/.test(t))],
    ['초성 복원 6: "ㄱㅈㅎㄱ 신청 기간" -> 계절학기 공지 반환', () => titles(ask('ㄱㅈㅎㄱ 신청 기간')).some(t => /계절/.test(t))],
    ['초성 복원 7: "ㅅㅎㄱ 모집 안내" -> 생활관 공지 반환', () => titles(ask('ㅅㅎㄱ 모집 안내')).some(t => /생활관/.test(t))],
    ['초성 오탐 방지 8: 웃음 자모 "ㅋㅋㅋ", "ㅎㅎㅎ"는 미등록어로 남지 않음', () => !(KS.understand('휴학 신청 알려줘 ㅋㅋㅋ ㅎㅎㅎ', ix).unknown || []).length],

    // 9~16: (1) 한영 혼용 정규화 및 양방향 개념 매칭
    ['한영 혼용 9: "scholarship 신청 언제까지야" -> 장학 공지', () => titles(ask('scholarship 신청 언제까지야')).some(t => /장학/.test(t))],
    ['한영 혼용 10: "dorm 입사 신청 방법" -> 생활관 공지', () => titles(ask('dorm 입사 신청 방법')).some(t => /생활관/.test(t))],
    ['한영 혼용 11: "leave of absence 신청 어떻게 해" -> 휴학 공지', () => titles(ask('leave of absence 신청 어떻게 해')).some(t => /휴학|휴복학/.test(t))],
    ['한영 혼용 12: "return to school 신청 기간" -> 복학 공지', () => titles(ask('return to school 신청 기간')).some(t => /복학|휴복학/.test(t))],
    ['한영 혼용 13: "course registration 일정 알려줘" -> 수강 공지', () => titles(ask('course registration 일정 알려줘')).some(t => /수강/.test(t))],
    ['한영 혼용 14: "tuition 분할납부 기간" -> 등록금 분할 공지', () => titles(ask('tuition 분할납부 기간')).some(t => /등록금|분할/.test(t))],
    ['한영 혼용 15: "편입생 OT 안내" -> 오리엔테이션 공지', () => titles(ask('편입생 OT 안내')).some(t => /오리엔테이션/.test(t))],
    ['한영 고유약어 보존 16: "NASA 특강" / "KOICA" 영문 약어 정상 매칭', () => titles(ask('NASA 앰배서더 특강 신청')).some(t => /NASA/i.test(t))],

    // 17~22: (3) 줄임말·구어 및 (5) 숫자 한글·제N 표기
    ['줄임말 17: "학공에서 지금 신청 가능한 것" -> 학사공지 목록', () => { const r = ask('학공에서 지금 신청 가능한 것'); return r.kind === 'list' && r.intent.board === '학사공지'; }],
    ['줄임말 18: "일공에서 현재 신청 가능한 공지" -> 일반공지 목록', () => { const r = ask('일공에서 현재 신청 가능한 공지'); return r.kind === 'list' && r.intent.board === '일반공지'; }],
    ['줄임말 19: "동계 계학 학교류 신청" -> 계절학기 학점교류 공지', () => titles(ask('동계 계학 학교류 신청')).some(t => /계절학기/.test(t) && /학점교류/.test(t))],
    ['줄임말 20: "졸인 제출 방법 알려줘" -> 졸업인증 공지', () => titles(ask('졸인 제출 방법 알려줘')).some(t => /졸업인증/.test(t))],
    ['숫자 표기 21: "일학기 휴학 신청" === "1학기" 정규화', () => KS.normalizeP2('일학기 휴학 신청').includes('1학기')],
    ['숫자 표기 22: "제2학기 등록금 분할납부 사차" -> "2학기", "4차" 정규화', () => { const s = KS.normalizeP2('제2학기 등록금 분할납부 사차'); return s.includes('2학기') && s.includes('4차'); }],

    // 23~27: (6) 특수문자·줄바꿈, (7) 200자 장문 군더더기, (8) 복합 질문
    ['특수문자·줄바꿈 23: 개행·ㅋㅋ·특수기호 혼입 정상 처리', () => titles(ask('헐 ㅋㅋㅋ\n국가근로 장학\n신청 언제야??? ~~~ ^^')).some(t => /국가근로/.test(t))],
    ['장문 군더더기 24: 220자 사연 서두·결미 제거 후 핵심 주제 추출', () => {
      const longQ = '안녕하세요 제가 이번에 학교 다니면서 학사 일정이랑 공지사항을 미리미리 챙겨 보려고 하는데 주변 동기들이나 선배들한테 물어봐도 정확히 아는 사람이 별로 없고 홈페이지에 들어가서 게시판을 하나씩 눌러 보니까 글이 너무 많아서 찾기가 힘들더라고요 그래서 도우미한테 직접 물어보려고 이렇게 길게 글을 남깁니다 바쁘시겠지만 동계방학 생활관 입사 신청 관련해서 해당되는 공지사항이 있으면 원문 링크랑 같이 정확하게 좀 찾아서 알려주시면 정말 감사하겠습니다 부탁드립니다.';
      return longQ.length >= 200 && titles(ask(longQ)).some(t => /생활관/.test(t));
    }],
    ['복합 질문 25: "생활관이랑 졸업인증 관련 공지 둘 다 알려줘" -> 상위 3장에 두 주제 모두 포함', () => {
      const ts = titles(ask('동계방학 생활관이랑 졸업인증 관련 공지 둘 다 알려줘')).slice(0, 3);
      return ts.some(t => /생활관/.test(t)) && ts.some(t => /졸업인증/.test(t));
    }],
    ['복합 질문 26: "국가근로하고 복수전공 둘 다 알려줘" -> 상위 3장에 두 주제 모두 포함', () => {
      const ts = titles(ask('국가근로하고 복수전공 둘 다 알려줘')).slice(0, 3);
      return ts.some(t => /국가근로/.test(t)) && ts.some(t => /복수전공|다전공/.test(t));
    }],
    ['복합 질문 오탐 방지 27: "친구랑 같이 듣는 계절학기"는 복합 질문으로 쪼개지지 않음', () => titles(ask('친구랑 같이 듣는 계절학기 신청')).some(t => /계절학기/.test(t))],

    // 28~32: (9) 미존재 학과·제도 안전 기권
    ['미존재 기권 28: "우주법학부 전과 신청" -> 카드 0장(none)', () => { const r = ask('우주법학부 전과 신청'); return r.kind === 'none' && !(r.cards || []).length; }],
    ['미존재 기권 29: "마하특별장학금 신청 기간" -> 카드 0장(none)', () => { const r = ask('마하특별장학금 신청 기간'); return r.kind === 'none' && !(r.cards || []).length; }],
    ['미존재 기권 30: "양자드론기숙사 입사 모집" -> 카드 0장(none)', () => { const r = ask('양자드론기숙사 입사 모집'); return r.kind === 'none' && !(r.cards || []).length; }],
    ['미존재 기권 31: "북극점기상관측인턴 지원 자격" -> 카드 0장(none)', () => { const r = ask('북극점기상관측인턴 지원 자격'); return r.kind === 'none' && !(r.cards || []).length; }],
    ['미존재 기권 32: "지금 신청 가능한 목성위성탐사캠프 공지 있어?" -> list0(카드 0장)', () => { const r = ask('지금 신청 가능한 목성위성탐사캠프 공지 있어?'); return r.kind === 'list0' && !r.noOpen && !(r.cards || []).length; }],
  ];

  let pass = 0, fail = 0;
  for (const [name, fn] of tests) {
    let ok = false;
    try { ok = !!fn(); } catch (e) { ok = false; }
    if (ok) pass++;
    else { fail++; console.log('  FAIL  [P2 단위] ' + name); }
  }
  console.log(`SUMMARY p2_perturb_test pass=${pass} fail=${fail} xfail=0 xpass=0`);
  process.exitCode = fail ? 1 : 0;
}

if (require.main === module) {
  if (process.argv.includes('--test')) {
    runUnitTests();
  } else {
    const seed = +(process.env.PERTURB2_SEED || 20261215);
    const qs = generateDevQueries({ seed, count: 600 });
    const pset = buildPerturbations(qs, seed);
    const ag = load();
    const res = evaluatePerturb2(ag, pset);
    console.log(`P2 표현 변형 9종 측정 완료: n=${qs.length}, 시드=${seed}`);
    console.log('| 변형 유형 | n | 주요 지표 @1 / 기권율 (Wilson 95% CI) | 보조 지표 @3 / 두주제동시@3 (Wilson 95% CI) |');
    console.log('|---|---:|---|---|');
    for (const r of res) {
      if (r.key === 'v9_nonexist') {
        console.log(`| ${r.label} | ${r.n} | 안전 기권 ${r.p1.toFixed(1)}% (${r.a1}/${r.n}) [${r.ci1[0].toFixed(1)}%, ${r.ci1[1].toFixed(1)}%] | 안내문 포함 ${r.p3.toFixed(1)}% (${r.a3}/${r.n}) [${r.ci3[0].toFixed(1)}%, ${r.ci3[1].toFixed(1)}%] |`);
      } else if (r.key === 'v8_multi') {
        console.log(`| ${r.label} | ${r.n} | 1위 일치 ${r.p1.toFixed(1)}% (${r.a1}/${r.n}) [${r.ci1[0].toFixed(1)}%, ${r.ci1[1].toFixed(1)}%] | 둘중하나@3 ${r.p3.toFixed(1)}% · 둘다@3 ${r.pExtra.toFixed(1)}% (${r.extra}/${r.n}) [${r.ciEx[0].toFixed(1)}%, ${r.ciEx[1].toFixed(1)}%] |`);
      } else {
        console.log(`| ${r.label} | ${r.n} | @1 ${r.p1.toFixed(1)}% (${r.a1}/${r.n}) [${r.ci1[0].toFixed(1)}%, ${r.ci1[1].toFixed(1)}%] | @3 ${r.p3.toFixed(1)}% (${r.a3}/${r.n}) [${r.ci3[0].toFixed(1)}%, ${r.ci3[1].toFixed(1)}%] |`);
      }
    }
  }
}

module.exports = { buildPerturbations, evaluatePerturb2, toChosung, runUnitTests };

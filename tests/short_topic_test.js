// 짧은 질문이 짚은 일이 정말 그 공지의 일인지 시험.
// - '졸업 논문'을 물었는데 '논문'만 든 글로, '자전거 등록'을 물었는데 본문에 두 말이 따로 적힌 글로 자신 있게 답하지 않는가
// - 물은 이름이 제목에 든 다른 글이 있으면 그 글을 보여 주고, 빠진 말이 있으면 찾지 못했다고 먼저 말하는가
// - 맞는 공지가 있는 질문, 같은 것을 달리 부른 질문, 긴 문장은 막지 않는가
// 공지는 모두 지어낸 것이다. 실제 공지 이름이나 평가 문장은 쓰지 않는다.
// 실행: node tests/short_topic_test.js
'use strict';
const fs = require('fs'),
  os = require('os'),
  path = require('path');
const { check, done } = require('./_mini.js');
const P = path.join(__dirname, '..');

const apply = (label, end, text) => [
  {
    role: 'apply',
    start: '2033-03-02',
    end,
    start_time: null,
    end_time: null,
    form: 'range',
    text,
    label,
    year_inferred: false,
    src: 'body',
    conf: 'high',
    rel: null,
    open: false,
  },
];
const body = (intro, end, more = []) =>
  [intro, `1. 신청기간 : 2033. 3. 2.(수) ~ ${end}`, '2. 신청방법 : 가상행사팀 방문 신청', ...more, '9. 문의 : 가상행사팀 02-300-9999'].join('\n');
const notice = (n, title, text, end, date = '2033-03-02') => ({
  id: 'n' + n,
  board: '일반공지',
  code: 's1101',
  seq: n,
  url: 'https://kau.ac.kr/kaulife/notice.php?code=s1101&mode=read&seq=' + n,
  title,
  dept: '가상행사팀',
  date,
  hb: true,
  pin: false,
  body: text,
  bl: text.length,
  per: end ? apply('신청기간', '2033-03-' + end, `1. 신청기간 : 2033. 3. 2.(수) ~ 3. ${end}`) : [],
  roll: false,
  amend: false,
  att: [],
});
const docs = [
  notice(91001, '별빛 논문 발표 대회 참가 안내', body('별빛 논문 발표 대회를 엽니다.', '3. 18.(금)'), 18),
  notice(91002, '달빛 사진 공모전 개최 안내', body('달빛 사진 공모전을 엽니다.', '3. 21.(월)'), 21),
  notice(91003, '졸업 예복 빌리기 안내', body('졸업 예복을 빌려 드립니다.', '3. 22.(화)'), 22),
  notice(91004, '자전거 보관증 신청 안내', body('자전거 보관증을 나눠 드립니다.', '3. 23.(수)'), 23),
  notice(
    91005,
    '바람 야영 참가자 모집',
    body('바람 야영에 함께할 학생을 찾습니다.', '3. 24.(목)', [
      '3. 일정',
      ' - 2일차 : 자전거 타기',
      ' - 3일차 : 별 보기',
      '4. 등록비 : 없음',
      '5. 등록 : 첫날 안내소에서 이름 적기',
    ]),
    24,
  ),
  notice(91006, '구름말 시험 응시료 지원 안내', body('구름말 시험 응시료를 지원합니다.', '3. 25.(금)'), 25),
  notice(91007, '노을 장학생 선발 안내', body('노을 장학생을 뽑습니다.', '3. 28.(월)'), 28),
  notice(91008, '물결 봉사 과목 확인서 제출 안내', body('물결 봉사 과목 확인서를 받습니다. 봉사활동 시간을 적어 주세요.', '3. 29.(화)'), 29),
  // 한 제목에 한글 이름과 영문 이름이 함께 적힌 글이 있고, 정작 찾는 글은 영문으로만 적혀 있다
  notice(91009, '[(주)나래온] 「NARAEON 로봇 겨루기」 설명 모임 안내', body('겨루기를 설명하는 모임을 엽니다.', '3. 30.(수)'), 30),
  notice(91010, '「NARAEON 로봇 겨루기」 참가팀 모집', body('로봇 겨루기에 나갈 팀을 찾습니다.', '3. 31.(목)'), 31),
  notice(91011, '「NARAEON 로봇 겨루기」 규칙 풀이', '겨루기 규칙을 풀어 적었습니다.\n1. 장소 : 가상관 101호', 0),
  // 낱말의 무게를 재려면 다른 공지가 넉넉히 있어야 한다. '졸업'은 여러 제목에 두루 나오는 가벼운 말이다
  ...Array.from({ length: 600 }, (_, i) =>
    notice(
      92000 + i,
      `가상 ${i % 25 ? '모임' : '졸업 잔치'} ${['산책', '낚시', '뜨개', '바둑', '노래', '요리', '그림', '연극', '독서', '등산'][i % 10]} ${i + 1}호 소식`,
      `가상 모임 ${i + 1}호 소식입니다.\n1. 장소 : 가상관 ${100 + (i % 90)}호`,
      0,
      `2033-0${1 + (i % 2)}-${String(1 + (i % 27)).padStart(2, '0')}`,
    ),
  ),
];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kau-short-'));
fs.writeFileSync(
  path.join(dir, 'corpus.json'),
  JSON.stringify({ meta: { built: '2033-03-03T09:00:00+09:00', docs: docs.length, with_body: docs.length }, docs }),
);
for (const f of ['alias.json', 'menus.json', 'contacts.json']) fs.copyFileSync(path.join(P, 'data', f), path.join(dir, f));
Object.assign(process.env, { KAU_DATA: dir, KAU_ASOF_SNAPSHOT: '0', KAU_ATTACHMENTS: path.join(dir, 'none.json') });

const core = require('../mcp/kau_mcp_core.js');

(async () => {
  const ask = async question => {
    const a = await core.answerQuestion({ question, as_of: '2033-03-10', time: '10:00' });
    return { kind: a.kind, text: a.answer, id: 'n' + ((String((a.sources || [])[0] || '').match(/seq=(\d+)/) || [])[1] || '') };
  };
  const LACK = /찾지 못했어요/;

  // 1) 주제가 되는 앞말이 빠진 글로는 답하지 않는다
  for (const [q, name] of [
    ['졸업 논문 제출 언제까지야?', '졸업 논문'],
    ['졸업 사진 언제 찍어?', '졸업 사진'],
    ['군 장학생 모집 언제야?', '군 장학생 모집'],
  ]) {
    const r = await ask(q);
    check(
      '다른 일의 글로 답하지 않는다: ' + q,
      r.kind === 'none' && r.text.includes('‘' + name + '’') && LACK.test(r.text) && !/3월 \d+일\([가-힣]\)까지|신청 기간/.test(r.text),
      r.kind + ' ' + r.id + ' | ' + r.text,
    );
  }

  // 2) 물은 이름이 제목에 든 글이 따로 있으면 그 글을 보여 주고, 빠진 말은 먼저 밝힌다
  for (const [q, name, id] of [
    ['자전거 등록 방법 알려줘', '자전거 등록', 'n91004'],
    ['구름말 특강 신청 언제야?', '특강', 'n91006'],
    ['고래 사진 공모전 언제까지야?', '고래 사진', 'n91002'],
  ]) {
    const r = await ask(q);
    check(
      '가까운 글이라고 밝힌다: ' + q,
      r.kind === 'near' && r.id === id && new RegExp('‘[^’]*' + name + '[^’]*’에 대한 내용은').test(r.text) && LACK.test(r.text),
      r.kind + ' ' + r.id + ' | ' + r.text,
    );
  }

  // 3) 맞는 공지가 있는 질문은 그대로 답한다
  for (const [q, id] of [
    ['논문 발표 대회 언제까지야?', 'n91001'],
    ['사진 공모전 언제까지야?', 'n91002'],
    ['졸업 예복 언제 빌려?', 'n91003'],
    ['자전거 보관증 신청 언제야?', 'n91004'],
    ['구름말 응시료 신청 언제까지야?', 'n91006'],
    ['노을 장학생 언제까지야?', 'n91007'],
    ['봉사활동 확인서 언제까지 내?', 'n91008'],
    ['자전거 보관증 받으려면 어떻게 해?', 'n91004'],
    ['졸업하기 전에 별빛 논문 발표 대회에 나가 보고 싶은데 언제까지 신청하면 돼?', 'n91001'],
  ]) {
    const r = await ask(q);
    check('맞는 글로 답한다: ' + q, r.kind === 'found' && r.id === id && !LACK.test(r.text), r.kind + ' ' + r.id + ' | ' + r.text);
  }

  // 4) 꾸미는 말, 느낌말, 때를 붙였다고 멀쩡한 공지를 없다고 하지 않는다
  for (const [q, id] of [
    ['3월에 열리는 사진 공모전 있어?', 'n91002'],
    ['가장 빨리 마감되는 사진 공모전 알려줘', 'n91002'],
    ['괜찮은 사진 공모전 추천해줘', 'n91002'],
    ['재밌는 야영 없어?', 'n91005'],
    ['인기 많은 사진 공모전 있어?', 'n91002'],
    ['논문 발표 대회 준비하는 법 알려줘', 'n91001'],
    ['자전거 보관증 미리 준비할 거 있어?', 'n91004'],
    ['작년에 놓친 달빛 사진 공모전 올해 언제 해?', 'n91002'],
  ]) {
    const r = await ask(q);
    check(
      '꾸미는 말이 붙어도 찾는다: ' + q,
      /^(?:found|list)$/.test(r.kind) && r.id === id && !LACK.test(r.text),
      r.kind + ' ' + r.id + ' | ' + r.text,
    );
  }
  // 말끝은 찾는 낱말이 아니다. 어떻게 끝맺어도 같은 공지로 답한다
  for (const [base, id, ends] of [
    [
      '사진 공모전 언제까지',
      'n91002',
      ['인 거지?', '야?', '였지ㅠㅠ', '인지 아는 사람?', '임??', '래?', '라고 했지?', ' 하는 건지 알려줘', ' 내는 거임?', ' 받는 거 맞지?'],
    ],
    [
      '자전거 보관증 어떻게 ',
      'n91004',
      ['신청하는 거지?', '신청하냐?', '신청하는 거니?', '신청하는 건지 모르겠어ㅠ', '신청하는지 아시는 분 계신가요?', '받는거임?'],
    ],
    ['졸업 예복 언제 ', 'n91003', ['빌리는 거지?', '빌리는 건지 궁금해요', '빌리는지 알아?', '끝나냐?', '끝나는 거죠?']],
  ])
    for (const e of ends) {
      const r = await ask(base + e);
      check(
        '말끝: ' + base + e,
        r.kind === 'found' && r.id === id && !LACK.test(r.text) && !/‘(?:거지|거임|건지|맞지|언제래)’/.test(r.text),
        r.kind + ' ' + r.id + ' | ' + r.text,
      );
    }
  // '~하는 방법'은 '~ 방법'과 같은 물음이다
  for (const [q, id] of [
    ['자전거 보관증 신청하는 방법 알려줘', 'n91004'],
    ['자전거 보관증 신청하는 법', 'n91004'],
    ['노을 장학생 지원하는 방법 좀 알려줘', 'n91007'],
  ]) {
    const r = await ask(q);
    check(
      '하는 방법: ' + q,
      r.kind === 'found' && r.id === id && !LACK.test(r.text) && /신청\s*방법/.test(r.text),
      r.kind + ' ' + r.id + ' | ' + r.text,
    );
  }
  // 한글로 부른 이름은 제목에서 배운 짝(영문 이름)으로도 찾는다
  for (const [q, id] of [
    ['나래온 참가팀 모집 언제까지야?', 'n91010'],
    ['나래온 설명 모임 언제까지야?', 'n91009'],
  ]) {
    const r = await ask(q);
    check('한글로 부른 영문 이름: ' + q, r.kind === 'found' && r.id === id && !LACK.test(r.text), r.kind + ' ' + r.id + ' | ' + r.text);
  }
  // 상금을 물었는데 공지에 없으면 없다고 밝힌다
  {
    const r = await ask('달빛 사진 공모전 상금 얼마야?');
    check(
      '상금이 안 적힌 공지',
      r.id === 'n91002' && /상금은 이 공지에서 찾지 못했어요/.test(r.text) && !/비용/.test(r.text),
      r.kind + ' ' + r.id + ' | ' + r.text,
    );
  }
  for (const q of ['3월에 시작하는 신청 알려줘', '마감 임박한 공지 알려줘', '가장 빨리 마감되는 공지 뭐야?', '공모전 있어?', '좋은 장학금 있어?']) {
    const r = await ask(q);
    check('주제 없이 때나 종류만 물은 질문을 막지 않는다: ' + q, !/에 대한 글을 찾지 못했어요/.test(r.text), r.kind + ' ' + r.id + ' | ' + r.text);
  }

  // 5) 장소는 조건이다. 그 장소의 일이 없으면 없다고 밝히고 같은 일의 글을 보여 준다. 주제가 없으면 그대로 없다고 한다
  {
    const r = await ask('산호섬에서 하는 사진 공모전 있어?');
    check(
      '장소가 다르면 밝히고 보여 준다',
      r.kind === 'near' && r.id === 'n91002' && /‘산호섬’에 대한 내용은/.test(r.text),
      r.kind + ' ' + r.id + ' | ' + r.text,
    );
    for (const [q, name] of [
      ['산호섬에서 하는 도자기 수업 있어?', '산호섬|도자기'],
      ['휴가는 언제 신청해?', '휴가'],
    ]) {
      const n = await ask(q);
      check(
        '주제가 없으면 없다고 한다: ' + q,
        n.id === 'n' && new RegExp('‘[^’]*(?:' + name + ')').test(n.text) && /찾지 못했어요|공지는 없어요/.test(n.text),
        n.kind + ' ' + n.id + ' | ' + n.text,
      );
    }
  }
  done('short_topic_test');
})().catch(e => {
  console.error(e);
  process.exit(1);
});

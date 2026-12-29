// 학과를 붙여 물은 질문의 시험.
// - '○○학과 휴학 신청 언제야?'처럼 묻는 사람의 학과를 적은 질문에, 학과를 뺀 질문과 같은 공지로 답하는가
// - 그 학과만 따로 알린 글이 있으면 그 글로 답하고, 없으면 학교 전체 공지로 답했다고 밝히는가
// - 학교에 없는 학과는 없다고 먼저 말하는가. 학과가 아닌 말('복수전공', '타대학')을 학과로 읽지 않는가
// - 보던 공지에 '저 ○○학과인데 신청할 수 있어?'라고 이어 물으면 그 공지의 신청 상태와 대상으로 답하는가
// 공지와 학과 이름은 모두 지어낸 것이다. 실제 공지 이름이나 평가 문장은 쓰지 않는다.
// 실행: node tests/unit_name_test.js
'use strict';
const fs = require('fs'),
  os = require('os'),
  path = require('path');
const { check, done } = require('./_mini.js');
const P = path.join(__dirname, '..');

const notice = (n, title, lines, end, more = {}) => {
  const text = [
    title + ' 드립니다.',
    ...(end ? [`1. 신청기간 : 2033. 3. 2.(수) ~ 3. ${end}`] : []),
    ...lines,
    '9. 문의 : 가상행사팀 02-300-9999',
  ].join('\n');
  return Object.assign(
    {
      id: 'n' + n,
      board: '일반공지',
      code: 's1101',
      seq: n,
      url: 'https://kau.ac.kr/kaulife/notice.php?code=s1101&mode=read&seq=' + n,
      title,
      dept: '가상행사팀',
      date: '2033-03-02',
      hb: true,
      pin: false,
      body: text,
      bl: text.length,
      per: end
        ? [
            {
              role: 'apply',
              start: '2033-03-02',
              end: '2033-03-' + end,
              start_time: null,
              end_time: null,
              form: 'range',
              text: `1. 신청기간 : 2033. 3. 2.(수) ~ 3. ${end}`,
              label: '신청기간',
              year_inferred: false,
              src: 'body',
              conf: 'high',
              rel: null,
              open: false,
            },
          ]
        : [],
      roll: false,
      amend: false,
      att: [],
    },
    more,
  );
};
const how = '2. 신청방법 : 가상행사팀 방문 신청';
const docs = [
  notice(93001, '2033학년도 1학기 휴학 신청 안내', [how, '3. 대상 : 재학생'], 18, { board: '학사공지' }),
  notice(93002, '2033학년도 1학기 복수전공 신청 안내', [how, '3. 대상 : 2학년 이상'], 21, { board: '학사공지' }),
  notice(93003, '2033학년도 1학기 전과 신청 안내', [how, '3. 학과별 여석', '구름공학과 : 5명', '노을사진학과 : 3명'], 22, { board: '학사공지' }),
  notice(93004, '[구름공학과] 고래 관찰 프로그램 참가자 모집', [how, '3. 대상 : 구름공학과 재학생'], 23, { dept: '구름공학과' }),
  notice(93005, '노을사진학과 필름 보관함 신청 안내', [how, '3. 대상 : 노을사진학과 재학생'], 24, { dept: '노을사진학과' }),
  notice(93006, '가상 창업동아리 신청 안내', [how, '3. 대상 : 세 명 이상의 모임'], 25),
  notice(
    93010,
    '가상 여름 바람 측정단 모집',
    [
      how,
      '3. 신청대상',
      '측정단에 들 수 없는 곳 : 노을사진학과는 신청 불가',
      '하늘구름공학과, 노을사진공학과 참가 조건(2031학번까지) : 평점평균 3.0이상',
    ],
    27,
  ),
  notice(
    93009,
    '가상 가을 노을 기록반 모집',
    [how, '3. 신청자격 : 노을 사진을 한 장 이상 찍어 본 모임', '4. 기록반 구성', '- 가상대학교 학부 재학생 및 휴학생', '- 한 모임은 네 명까지'],
    27,
  ),
  notice(93008, '가상 봄 구름 관찰단 모집', [how, '3. 신청대상 : 재학생', '4. 신청 제외 대상 : 편입생은 제외'], 27),
  notice(
    93007,
    '가상 겨울 별자리 탐험대 모집',
    [how, '3. 신청대상 : 재학생과 휴학생', '4. 신청 불가 대상 : 편입생과 노을사진학과 학생은 신청 불가'],
    8,
  ),
  ...Array.from({ length: 70 }, (_, i) => {
    const d = notice(93100 + i, `가상 소식 ${i + 1}호 안내`, [`1. 장소 : 가상관 ${100 + i}호`], 0);
    d.date = `2033-0${1 + (i % 2)}-${String(1 + (i % 27)).padStart(2, '0')}`;
    return d;
  }),
];
const unit = (title, up) => ({
  title,
  path: '입학/교육 > 대학(admission/univ.php) > ' + up,
  url: 'https://kau.ac.kr/unit/' + encodeURIComponent(title),
});
const menus = [
  { title: '대학', path: '입학/교육 > 대학 > 대학', url: 'https://kau.ac.kr/admission/univ.php' },
  { title: '별빛과학대학', path: '입학/교육 > 대학 > 별빛과학대학', url: 'https://kau.ac.kr/unit/a' },
  { title: '달빛예술대학', path: '입학/교육 > 대학 > 달빛예술대학', url: 'https://kau.ac.kr/unit/b' },
  unit('구름공학과', '별빛과학대학'),
  unit('바람물결학부', '별빛과학대학'),
  unit('노을사진학과', '달빛예술대학'),
  { title: '동아리', path: '항대생활 > 학생활동 > 동아리', url: 'https://kau.ac.kr/kaulife/club.php' },
];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kau-unit-'));
const put = (name, data) => fs.writeFileSync(path.join(dir, name), JSON.stringify(data));
put('corpus.json', { meta: { built: '2033-03-03T09:00:00+09:00', docs: docs.length, with_body: docs.length }, docs });
put('menus.json', menus);
for (const f of ['alias.json', 'contacts.json']) fs.copyFileSync(path.join(P, 'data', f), path.join(dir, f));
Object.assign(process.env, { KAU_DATA: dir, KAU_ASOF_SNAPSHOT: '0', KAU_ATTACHMENTS: path.join(dir, 'none.json') });

const core = require('../mcp/kau_mcp_core.js');

(async () => {
  const ask = async (question, prev) => {
    const a = await core.answerQuestion({ question, as_of: '2033-03-10', time: '10:00', ...(prev ? { prev } : {}) });
    return { kind: a.kind, text: a.answer, id: 'n' + ((String((a.sources || [])[0] || '').match(/seq=(\d+)/) || [])[1] || '') };
  };
  const say = r => r.kind + ' ' + r.id + ' | ' + r.text;
  const TOLD = /학교 전체 공지로 답했어요/;

  // 1) 묻는 사람의 학과를 적어도 학과를 뺀 질문과 같은 공지로 답하고, 학교 전체 공지임을 밝힌다
  const base = await ask('휴학 신청 언제야?');
  check('바탕 질문', base.kind === 'found' && base.id === 'n93001', say(base));
  for (const lead of [
    '구름공학과',
    '저 구름공학과 학생인데',
    '구름공학과인데요',
    '나 구름공학과 2학년인데',
    '구름공학과에서',
    '구름 공학과',
    '구름과 학생인데',
    '바람물결학부',
    '바물',
    '별빛과학대학',
    '별빛과학대',
  ]) {
    const r = await ask(lead + ' 휴학 신청 언제야?');
    check('학과를 붙여도 같은 공지: ' + lead, r.kind === 'found' && r.id === 'n93001' && /3월 18일/.test(r.text) && TOLD.test(r.text), say(r));
  }
  for (const q of ['구름공학과 복수전공 신청 언제까지야?', '바람물결학부 학생도 복수전공 할 수 있어?']) {
    const r = await ask(q);
    check('다른 일도 같다: ' + q, r.kind === 'found' && r.id === 'n93002', say(r));
  }

  // 2) 글에 그 학과가 적혀 있거나 그 학과의 글이 있으면 그 글로 답한다
  const seats = await ask('구름공학과 전과 신청 언제야?');
  check('학과가 적힌 공지에는 토를 달지 않는다', seats.kind === 'found' && seats.id === 'n93003' && !TOLD.test(seats.text), say(seats));
  const own = await ask('구름공학과 고래 관찰 프로그램 신청 언제까지야?');
  check('그 학과의 글로 답한다', own.kind === 'found' && own.id === 'n93004' && !TOLD.test(own.text), say(own));
  const theirs = await ask('구름공학과 필름 보관함 신청 언제야?');
  check(
    '다른 학과의 글을 그 학과의 글처럼 답하지 않는다',
    theirs.kind === 'none' || (theirs.kind === 'near' && /^\[확인 안 됨\]/.test(theirs.text)),
    say(theirs),
  );

  // 3) 학교에 없는 학과는 없다고 먼저 말한다
  for (const [q, name] of [
    ['안개약학과 휴학 신청 언제야?', '안개약학과'],
    ['저 안개약학과 학생인데 휴학 신청 언제야?', '안개약학과'],
    ['안개과학대학 휴학 신청 언제야?', '안개과학대학'],
  ]) {
    const r = await ask(q);
    check(
      '없는 학과라고 밝힌다: ' + q,
      r.kind === 'near' && r.id === 'n93001' && new RegExp('^\\[확인 안 됨\\] ‘' + name + '’[은는] 학교 홈페이지에서 찾지 못했어요').test(r.text),
      say(r),
    );
  }

  // 4) 무엇을 묻는지가 학교에 없으면 학과를 적어도 없다고 한다
  for (const q of ['구름공학과 승마 동아리 있어?', '승마 동아리 신청 언제야?', '구름공학과 잠수 훈련 신청 언제야?']) {
    const r = await ask(q);
    check('없는 일은 없다고 한다: ' + q, r.kind === 'none' && /찾지 못했어요/.test(r.text), say(r));
  }

  // 5) 묻는 사람을 가리킨 다른 말도 그 일을 다룬 글을 가리지 않는다
  const who = await ask('외국인 휴학 신청 언제야?');
  check('사람을 가리킨 말이 없다고 밝히고 그 글을 보여 준다', who.kind === 'near' && who.id === 'n93001' && /‘외국/.test(who.text), say(who));

  // 6) 학과가 아닌 말은 학과로 읽지 않는다
  const { KL } = await core.ensureLoaded();
  for (const q of [
    '복수전공 신청 언제야?',
    '융합전공 신청 언제야?',
    '타대학 학점교류 언제야?',
    '다른 학과 수업 들을 수 있어?',
    '항공대 휴학 신청 언제야?',
    '비교과 프로그램 신청 언제야?',
    '심사 결과 발표 언제야?',
    '구름과 바람 사진전 언제야?',
    '구름공학과 사무실 전화번호 알려줘',
    '구름공학과 공지 알려줘',
  ])
    check('학과로 읽지 않는다: ' + q, KL.unitForm(q) === null, JSON.stringify(KL.unitForm(q)));

  // 7) 보던 공지에 자기 학과나 처지를 말하며 이어 물으면 그 공지로 답한다. 신청 상태를 먼저, 적힌 대상을 다음에 보인다
  for (const [q, name] of [
    ['저 구름공학과 학생인데 신청할 수 있어?', '구름공학과'],
    ['구름공학과도 돼?', '구름공학과'],
    ['나 바람물결학부인데 참가 돼?', '바람물결학부'],
    ['바물도 참가할 수 있어?', '바물'],
    ['구름공학과는?', '구름공학과'],
    ['저 신입생인데 가능한가요?', '신입생'],
    ['저 4학년인데 나갈 수 있어?', '4학년'],
    ['친구가 구름공학과인데 같이 할 수 있어?', '구름공학과'],
  ]) {
    const r = await ask(q, 'n93007');
    const at = [/신청이 마감됐어요/, /재학생과 휴학생/, new RegExp('이 공지에 ‘' + name + '’만 따로 적은 조건은 없어요')].map(re =>
      r.text.search(re),
    );
    check('보던 공지로 답한다: ' + q, r.id === 'n93007' && at[0] >= 0 && at[1] > at[0] && at[2] > at[1], say(r));
  }
  for (const q of ['저 편입생인데 신청할 수 있어?', '노을사진학과인데 돼?', '노을사진학과 학생도 신청 가능해?']) {
    const r = await ask(q, 'n93007');
    check(
      '안 된다고 적힌 줄을 보여 준다: ' + q,
      r.id === 'n93007' && /신청 불가 대상\] 편입생과 노을사진학과/.test(r.text) && !/따로 적은 조건은 없어요/.test(r.text),
      say(r),
    );
  }
  for (const q of ['저 편입생인데 신청할 수 있어?', '편입생도 신청할 수 있어?', '편입생도 돼?', '편입생은?']) {
    const r = await ask(q, 'n93008');
    const at = [/신청 제외 대상\] 편입생은 제외/, /신청대상\] 재학생/, /3월 27일/].map(re => r.text.search(re));
    check(
      '받고 있는 공지는 안 된다고 적힌 줄부터 보인다',
      r.id === 'n93008' && at[0] >= 0 && at[1] > at[0] && at[2] > at[1] && !/지금 신청할 수 있어요/.test(r.text),
      say(r),
    );
    const ok = await ask('저 구름공학과인데 신청할 수 있어?', 'n93008');
    const to = [/신청대상\] 재학생/, /3월 27일/, /따로 적은 조건은 없어요/].map(re => ok.text.search(re));
    check('받고 있는 공지는 대상을 먼저 보인다', ok.id === 'n93008' && to[0] >= 0 && to[1] > to[0] && to[2] > to[1], say(ok));
  }
  {
    const r = await ask('누가 신청할 수 있어?', 'n93010');
    check(
      '말이 끝난 줄에 다음 조건을 이어 붙이지 않는다',
      r.id === 'n93010' && /신청 불가 \/ 하늘구름공학과, 노을사진공학과 참가 조건/.test(r.text),
      say(r),
    );
  }
  // 처지가 '신청자격'이 아닌 다른 항목 아래에 적혀 있어도 찾는다
  {
    const r = await ask('휴학생인데 신청할 수 있어?', 'n93009');
    check(
      '다른 항목 아래에 적힌 처지도 보인다',
      r.id === 'n93009' && /기록반 구성\] 가상대학교 학부 재학생 및 휴학생/.test(r.text) && !/따로 적은 조건은 없어요/.test(r.text),
      say(r),
    );
    const no = await ask('대학원생인데 신청할 수 있어?', 'n93009');
    check('적혀 있지 않은 처지는 없다고 말한다', no.id === 'n93009' && /‘대학원생’만 따로 적은 조건은 없어요/.test(no.text), say(no));
  }
  // 새로 물은 말에 이름과 처지가 함께 있고 되는지 물었으면 적힌 대상부터 보인다
  for (const q of ['편입생인데 가상 봄 구름 관찰단 신청할 수 있어?', '편입생도 가상 봄 구름 관찰단 돼?']) {
    const r = await ask(q);
    const at = [/신청 제외 대상\] 편입생은 제외/, /신청대상\] 재학생/, /3월 27일/].map(re => r.text.search(re));
    check(
      '새 질문도 안 되는 대상부터 보인다: ' + q,
      r.id === 'n93008' && at[0] >= 0 && at[1] > at[0] && at[2] > at[1] && !/지금 신청할 수 있어요/.test(r.text),
      say(r),
    );
  }
  {
    const r = await ask('편입생인데 가상 봄 구름 관찰단 언제까지 신청해?');
    check('기한을 물었으면 기한부터 보인다', r.id === 'n93008' && /지금 신청할 수 있어요/.test(r.text) && /3월 27일/.test(r.text), say(r));
  }
  const rest = await ask('저 휴학 중인데 신청할 수 있어?', 'n93007');
  check(
    '대상에 적힌 처지에는 토를 달지 않는다',
    rest.id === 'n93007' && /재학생과 휴학생/.test(rest.text) && !/따로 적은 조건은 없어요/.test(rest.text),
    say(rest),
  );
  const till = await ask('저 구름공학과인데 언제까지야?', 'n93006');
  check('다른 항목도 그 공지로 답한다', till.id === 'n93006' && /3월 25일/.test(till.text), say(till));
  const nobody = await ask('저 안개약학과인데 신청할 수 있어?', 'n93006');
  check('없는 학과라고 밝힌다', nobody.id === 'n93006' && /‘안개약학과’는 학교 홈페이지에서 찾지 못한 이름이에요/.test(nobody.text), say(nobody));
  for (const [q, id] of [
    ['저 구름공학과 학생인데 전과 신청 언제야?', 'n93003'],
    ['구름공학과 복수전공 신청할 수 있어?', 'n93002'],
  ]) {
    const r = await ask(q, 'n93007');
    check('다른 일을 물으면 새 질문이다: ' + q, r.id === id, say(r));
  }
  done('unit_name_test');
})().catch(e => {
  console.error(e);
  process.exit(1);
});

// 보던 공지에 이어 묻는 말과 인사말 시험.
// - '어떻게 뽑아?', '참가비 있어?'처럼 공지 이름 없이 물으면 방금 본 공지를 읽고 답하는가, 없는 것은 없다고 하는가
// - 새 공지를 찾는 말, 학교와 상관없는 말은 앞 공지에 붙이지 않는가
// - 인사, 고맙다는 말, 누구냐는 말에 공지를 찾지 못했다고 답하지 않는가
// - 화면이 서버가 고른 답에 다른 줄을 붙이지 않는가
// 공지는 모두 지어낸 것이다. 실제 공지 이름이나 평가 문장은 쓰지 않는다.
// 실행: node tests/about_notice_test.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { check, done } = require('./_mini.js');
const P = path.join(__dirname, '..');

const ROBOT = `2033학년도 달빛 로봇 만들기 대회를 다음과 같이 열고자 하오니 많은 참여 바랍니다.
1. 대회 개요
  가. 참가대상 : 본교 학부 및 대학원 재학생
   - 개인 또는 팀 단위 참가(팀당 1~4명)
  나. 대회장소 : 가상관 301호
2. 신청 안내
  가. 신청기간 : 2033. 3. 2.(수) ~ 3. 18.(금) 17:00
  나. 신청방법 : 신청서를 작성하여 이메일(robot@example.com)로 제출
  다. 제출서류 : 참가신청서 1부, 작품설명서(A4 3쪽 이내) 1부
3. 로봇 작품 및 시연 심사 방법
  가. 서류 심사
  나. (필요시) 시연 심사
4. 참가팀 지원사항
  가. 재료비 팀당 10만원 지원
  나. 로봇 부품 대여
5. 문의 : 가상행사팀 02-300-9999`;
const WRITE = `별빛 글쓰기 교실을 다음과 같이 운영합니다.
1. 교육대상 : 학부 재학생
2. 교육일시 : 2033. 4. 1.(금) 18:00
3. 신청기간 : 2033. 3. 2.(수) ~ 3. 25.(금)
4. 신청방법 : 가상학습센터 방문 신청
5. 문의 : 가상학습센터 02-300-9998`;
const period = (end, time, text) => [{ role: 'apply', start: '2033-03-02', end, start_time: null, end_time: time, form: 'range', text, label: '신청기간', year_inferred: false, src: 'body', conf: 'high', rel: null, open_end: false, lc: true, via: null }];
const notice = (n, title, dept, body, per, att = []) => ({
  id: 'n' + n, board: '일반공지', code: 's1101', seq: n, url: 'https://kau.ac.kr/kaulife/notice.php?code=s1101&mode=read&seq=' + n,
  title, dept, date: '2033-03-02', hb: true, pin: false, body, bl: body.length, per, roll: false, amend: false, att,
});
const docs = [
  notice(90001, '2033학년도 달빛 로봇 만들기 대회 참가자 모집 안내', '가상행사팀', ROBOT, period('2033-03-18', '17:00', '가. 신청기간 : 2033. 3. 2.(수) ~ 3. 18.(금) 17:00'), [
    { n: '2. 작품설명서 양식.hwp', x: 'hwp', u: 'https://kau.ac.kr/upfile/2033/03/02/b.hwp' },
    { n: '1. 참가신청서.hwp', x: 'hwp', u: 'https://kau.ac.kr/upfile/2033/03/02/a.hwp' },
  ]),
  notice(90002, '별빛 글쓰기 교실 신청 안내', '가상학습센터', WRITE, period('2033-03-25', null, '3. 신청기간 : 2033. 3. 2.(수) ~ 3. 25.(금)')),
  ...['은하 사진 전시회 관람 안내', '바람개비 만들기 체험 안내', '노을 합창단 단원 모집', '새벽 산책 모임 안내', '조약돌 도감 만들기 안내'].map((t, i) => notice(90003 + i, t, '가상행사팀', t + '\n1. 일시 : 2033. 4. ' + (5 + i) + '.\n2. 장소 : 가상관 ' + (101 + i) + '호', [])),
];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kau-about-'));
fs.writeFileSync(path.join(dir, 'corpus.json'), JSON.stringify({ meta: { built: '2033-03-03T09:00:00+09:00', docs: docs.length, with_body: docs.length }, docs }));
for (const f of ['alias.json', 'menus.json', 'contacts.json']) fs.copyFileSync(path.join(P, 'data', f), path.join(dir, f));
Object.assign(process.env, { KAU_DATA: dir, KAU_ASOF_SNAPSHOT: '0', KAU_ATTACHMENTS: path.join(dir, 'none.json') });

const core = require('../mcp/kau_mcp_core.js');
const KL = require('../chat/kau-bridge.js');
const { openScreen } = require('./_screen');
const LACK = /찾지 못했어요/;

(async () => {
  const ask = async (question, prev = 'n90001') => {
    const a = await core.answerQuestion({ question, ...(prev ? { prev } : {}), as_of: '2033-03-10', time: '10:00', screen: 1 });
    return { text: a.answer, s: a.screen, ids: a.screen.ids || [], about: a.screen.about === true };
  };
  const stays = r => r.ids[0] === 'n90001';

  // 1) 있는 것은 그 줄만 골라 답한다. [질문, 들어야 할 말, 들면 안 되는 말]
  const TELLS = [
    ['누가 신청할 수 있어?', /대학원 재학생/, /신청방법|10만원/],
    ['나도 할 수 있어?', /학부 및 대학원 재학생/, LACK],
    ['대학원생도 돼?', /대학원 재학생/, LACK],
    ['그건 누구 대상이야?', /학부 및 대학원 재학생/, LACK],
    ['어떻게 뽑아?', /서류 심사[^]*시연 심사/, /이메일|10만원/],
    ['심사는 어떻게 돼?', /서류 심사[^]*시연 심사/, /이메일|10만원/],
    ['대상이 어떻게 돼?', /학부 및 대학원 재학생/, /이메일|10만원/],
    ['신청은 어떻게 돼?', /이메일\(robot@example\.com\)/, LACK],
    ['장소는 어디야?', /가상관 301호/, LACK],
    ['메일로 내도 돼?', /이메일\(robot@example\.com\)/, LACK],
    ['뭘 내야 해?', /참가신청서 1부/, LACK],
    ['제출물이 뭐야?', /참가신청서 1부/, LACK],
    ['제출해야 하는 거 뭐야?', /작품설명서\(A4 3쪽 이내\) 1부/, LACK],
    ['혼자 나가도 돼?', /개인 또는 팀 단위 참가\(팀당 1~4명\)/, LACK],
    ['신청서 말고 더 낼 거 있어?', /작품설명서\(A4 3쪽 이내\) 1부/, LACK],
    ['신청서만 내면 돼?', /작품설명서\(A4 3쪽 이내\) 1부/, LACK],
    ['신청만 하면 돼?', /이메일/, LACK],
    ['작품설명서는 몇 쪽이야?', /3쪽 이내/, LACK],
    ['혜택이 뭐야?', /재료비 팀당 10만원/, LACK],
    ['뭐 지원해줘?', /재료비 팀당 10만원/, LACK],
    ['얼마 받아?', /10만원/, LACK],
    ['어디에 물어봐?', /02-300-9999/, /robot@|이메일/],
    ['언제까지야?', /3월 18일/, LACK],
    ['이미 끝났어?', /지금 신청할 수 있어요/, LACK],
    ['이 공지 언제 올라왔어?', /3월 2일/, LACK],
  ];
  for (const [q, has, not] of TELLS) {
    const r = await ask(q);
    check('이어 묻기: ' + q, stays(r) && has.test(r.text) && !not.test(r.text), r.ids.join() + ' | ' + r.text);
  }

  // 2) 없는 것은 없다고 말하고 물어볼 곳을 댄다. 비슷한 다른 값으로 답하지 않는다
  const LACKS = [
    ['참가비 있어?', /참가비는 이 공지에서 찾지 못했어요/, /10만원/],
    ['수료증 나와?', /‘수료증’에 대한 내용은 이 공지에서 찾지 못했어요/, /10만원/],
    ['꼭 해야 돼?', /꼭 해야 하는지는 이 공지에서 찾지 못했어요/, /신청방법/],
    ['또 해?', /다음에 또 하는지는 이 공지에서 찾지 못했어요/, /신청방법/],
    ['몇 시간 해?', /걸리는 시간은 이 공지에서 찾지 못했어요/, /신청방법/],
    ['수업료 있어?', /수업료는 이 공지에서 찾지 못했어요/, /10만원/],
    ['면제되는 사람 있어?', /‘면제’에 대한 내용은 이 공지에서 찾지 못했어요/, /신청방법/],
    ['연장돼?', /‘연장’에 대한 내용은 이 공지에서 찾지 못했어요/, /신청방법/],
  ];
  for (const [q, has, not] of LACKS) {
    const r = await ask(q);
    check('없는 것: ' + q, stays(r) && r.about && has.test(r.text) && /02-300-9999/.test(r.text) && !not.test(r.text), r.text);
  }
  {
    const r = await ask('우편으로 내도 돼?');
    check('적히지 않은 내는 길은 없다고 하고 적힌 방법을 보인다', stays(r) && /우편으로 내는 방법은 이 공지에서 찾지 못했어요/.test(r.text) && /이메일/.test(r.text), r.text);
    const w = await ask('외국인도 돼?');
    check('적히지 않은 신분은 없다고 하고 적힌 대상을 보인다', stays(w) && /‘외국인’만 따로 적은 조건은 없어요/.test(w.text) && /대학원 재학생/.test(w.text) && !/신청방법/.test(w.text), w.text);
  }

  // 3) 링크, 첨부, 요약
  {
    const link = await ask('링크 줘');
    check('링크를 달라면 공지 주소를 준다', stays(link) && /kau\.ac\.kr\/kaulife\/notice\.php\?\S*seq=90001/.test(link.text), link.text);
    const file = await ask('신청서 양식 어디 있어?');
    check('첨부는 붙인 번호 차례로 부른다', stays(file) && /1\. 참가신청서\.hwp, 2\. 작품설명서 양식\.hwp/.test(file.text), file.text);
    const sum = await ask('요약해줘');
    check('요약에는 기간, 대상, 방법, 서류, 문의처가 든다', stays(sum) && !sum.about && [/3월 18일/, /대학원 재학생/, /이메일/, /참가신청서/, /02-300-9999/].every(re => re.test(sum.text)), sum.text);
  }

  // 4) 새 질문은 앞 공지에 붙이지 않는다
  for (const q of ['별빛 글쓰기 교실은 언제까지야?', '노을 합창단 장소는 어디야?']) {
    const r = await ask(q), first = q.startsWith('별빛') ? 'n90002' : 'n90005';
    check('다른 공지를 부르면 그 공지로 답한다: ' + q, r.ids[0] === first, r.ids.join() + ' | ' + r.text);
  }
  for (const q of ['다른 공지 알려줘', '치킨 추천해줘', '오늘 날씨 어때?', '이번 주에 마감되는 공지 알려줘', '수강신청은 언제야?']) {
    const r = await ask(q);
    check('앞 공지와 상관없는 말: ' + q, !(stays(r) && r.ids.length === 1), r.ids.join() + ' | ' + r.text);
  }
  {
    const r = await ask('어떻게 뽑아?', '');
    check('앞 공지가 없으면 공지를 지어 고르지 않는다', !r.about && !stays(r), r.ids.join() + ' | ' + r.text);
    const bad = await ask('참가비 있어?', 'n90099');
    check('없는 공지 번호는 무시한다', !bad.about, bad.text);
  }

  // 5) 인사와 맞장구
  const TALK = [['안녕하세요', 'hello'], ['감사합니다!', 'thanks'], ['고마워 ㅎㅎ', 'thanks'], ['네 알겠습니다', 'ok'], ['잘 있어', 'bye'], ['너 누구야?', 'who'], ['누가 만들었어?', 'maker'], ['뭐 할 수 있어?', 'can'], ['이거 확실해?', 'sure'], ['틀렸어', 'wrong']];
  for (const [q, kind] of TALK) {
    check('대화말 종류: ' + q, KL.smallTalk(q) === kind, KL.smallTalk(q));
    const r = await ask(q);
    check('대화말에는 공지를 찾지 못했다고 하지 않는다: ' + q, r.s.talk === kind && !r.ids.length && !/공지에서 답이 될 만한 글을 찾지 못했어요/.test(r.text), JSON.stringify(r.s).slice(0, 200));
  }
  for (const q of ['안녕 글쓰기 교실 언제야?', '바이오 캠프 신청', '네트워크 특강 일정', '하이킹 모임 있어?', '감사 편지 공모전', '좋은 글 공모전 알려줘']) check('대화말이 아니다: ' + q, KL.smallTalk(q) === '', KL.smallTalk(q));
  {
    const r = await ask('감사합니다 그럼 서류는 뭐야?');
    check('대화말 뒤에 물은 것은 이어 묻기로 읽는다', stays(r) && /참가신청서/.test(r.text), r.text);
    check('학교 공식 서비스라고 하지 않는다', /공식 서비스는 아니에요/.test((await ask('누가 만들었어?')).text));
  }

  // 6) 보던 공지 말고 다른 공지를 달라는 말
  for (const q of ['다른 공지 알려줘', '이거 말고 다른 공지 있어?', '비슷한 거 더 있어?', '이 공지 말고 지금 신청할 수 있는 거 알려줘']) {
    const r = await ask(q);
    check('보던 공지를 빼고 다른 공지를 보인다: ' + q, r.ids.includes('n90002') && !r.ids.includes('n90001') && !/‘(?:다른|말고|비슷한)/.test(r.text), r.ids.join() + ' | ' + r.text);
  }
  {
    const r = await ask('다른 공지 알려줘', '');
    check('보던 공지가 없으면 모두 보인다', r.ids.includes('n90001') && r.ids.includes('n90002') && !/방금 본/.test(r.text), r.ids.join() + ' | ' + r.text);
    const more = await ask('다른 서류는 없어?');
    check('다른 서류는 보던 공지에 묻는 말이다', stays(more) && /참가신청서/.test(more.text), more.text);
  }
  // 7) 화면: 서버가 고른 답은 그 줄만 보이고, 대화말 뒤에도 읽던 공지가 이어진다
  {
    let id = '';
    const sent = [];
    const s = await openScreen({
      data: process.env.KAU_DATA_SLIM || path.join(P, 'data'), search: '?asof=2026-12-24&hm=20:00',
      server: async b => {
        sent.push(b);
        if (/감사/.test(b.question)) return { answer: '도움이 됐어요.', screen: { answer: '도움이 됐어요.', parts: null, ids: [], kind: 'hello', page: null, talk: 'thanks' } };
        const parts = [{ tag: '', text: '‘보기’ 공지에서 확인한 내용이에요.' }, { tag: '심사 방법', text: '구분 | 배점 / 서류 심사 / (필요시) 시연 심사' }, { tag: '출처', text: '보기' }];
        return { answer: '', screen: { answer: '‘보기’ 공지에서 확인한 내용이에요.', parts, ids: [id], kind: 'found', page: null, about: true } };
      },
    });
    id = s.run('docAt(0).id');
    await s.open('detail:0');
    const turn = () => s.text(s.html().split('<section class="turn">').at(-1));
    s.run("ask('어떻게 신청받아서 뽑아?')"); await s.until('!pending', 20000);
    const t = turn(), rows = s.run('layAnswer(liveState.q, liveState.parts, true, docAt(0).quote, docAt(0), liveState.about).rows');
    check('화면은 이어 묻기 답에 다른 줄을 더하지 않는다', rows.length === 1 && rows[0].name === '심사 방법' && /서류 심사/.test(t) && /시연 심사/.test(t), JSON.stringify(rows));
    check('화면은 표의 머리줄을 답으로 보이지 않는다', !/구분|배점/.test(t), t);
    check('같은 답도 표시가 없으면 예전처럼 항목을 찾아 더한다', s.run('layAnswer(liveState.q, liveState.parts, true, docAt(0).quote, docAt(0)).rows.length') >= 1);
    s.run("ask('감사합니다')"); await s.until('!pending', 20000);
    check('대화말의 답은 짧게 보인다', /도움이 됐어요/.test(turn()) && !/근거 공지/.test(turn()), turn());
    check('대화말 뒤에도 읽던 공지가 이어진다', s.run('linked()') && s.run('docAt(notice).id') === id);
    check('대화말은 최근 검색에 남기지 않는다', !s.run('searches.some(x => /감사/.test(x.q || ""))'));
    s.run("ask('그럼 어떻게 뽑아?')"); await s.until('!pending', 20000);
    check('대화말 뒤의 질문에도 읽던 공지 번호를 보낸다', sent.at(-1).prev === id, JSON.stringify(sent.at(-1)));
  }
  fs.rmSync(dir, { recursive: true, force: true });
  done('about_notice_test');
})().catch(e => {
  console.error(e.stack);
  process.exitCode = 1;
});

// 다음 차례의 공지가 아직 안 올라왔을 때의 답 시험.
// - '1학기 ○○ 신청 언제야?'에 지난번 날짜만 내놓지 않고, 새 공지가 아직 없다고 먼저 말하는가
// - 새 공지가 올라와 있거나, 지난 일을 묻거나, 다시 올라오는 공지인지 알 수 없으면 그 말을 붙이지 않는가
// - 화면이 그 말을 큰 글씨로, 지난번 날짜는 지난 공지라고 밝혀 보이는가. 홈페이지를 보라는 답에는 가는 단추가 있는가
// 공지는 모두 지어낸 것이다. 실제 공지 이름이나 평가 문장은 쓰지 않는다.
// 실행: node tests/not_yet_test.js
'use strict';
const fs = require('fs'),
  os = require('os'),
  path = require('path');
const { check, done } = require('./_mini.js');
const P = path.join(__dirname, '..');

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const dot = iso => `${iso.slice(0, 4)}. ${+iso.slice(5, 7)}. ${+iso.slice(8)}.(${WEEK[new Date(iso + 'T00:00:00Z').getUTCDay()]})`;
let next = 90100;
function notice(title, dept, board, date, start, end, more = []) {
  const seq = next++,
    text = `1. 신청기간 : ${dot(start)} ~ ${dot(end)}`,
    body = [title, text, ...more].join('\n');
  const per = {
    role: 'apply',
    start,
    end,
    start_time: null,
    end_time: null,
    form: 'range',
    text,
    label: '신청기간',
    year_inferred: false,
    src: 'body',
    conf: 'high',
    rel: null,
    open_end: false,
    lc: true,
    via: null,
  };
  const url = 'https://kau.ac.kr/kaulife/notice.php?code=s1101&mode=read&seq=' + seq;
  return {
    id: 'n' + seq,
    board,
    code: 's1101',
    seq,
    url,
    title,
    dept,
    date,
    hb: true,
    pin: false,
    body,
    bl: body.length,
    roll: false,
    amend: false,
    att: [],
    per: [per],
  };
}
const house = (term, ...days) =>
  notice(`${term} 달빛관 입사생 모집 안내`, '달빛관', '일반공지', ...days, [
    '2. 신청방법 : 달빛관 누리집에서 신청',
    '3. 제출서류 : 건강검진 결과지 1부',
  ]);
const fund = (term, ...days) => notice(`${term} 새벽장학금 신청 안내`, '학생지원팀', '장학/대출공지', ...days, ['2. 신청대상 : 학부 재학생']);
const stage = (term, ...days) => notice(`${term} 조각배 졸업작품 심사 신청 안내`, '교무팀', '학사공지', ...days);
const D = {
  house32: house('2032학년도 1학기', '2032-01-12', '2032-01-16', '2032-01-22'),
  house33: house('2033학년도 1학기', '2033-01-12', '2033-01-17', '2033-01-23'),
  autumn33: house('2033학년도 2학기', '2033-07-18', '2033-07-20', '2033-07-26'),
  winter33: house('2033학년도 동계방학', '2033-11-21', '2033-11-22', '2033-11-28'),
  house34: house('2034학년도 1학기', '2034-01-11', '2034-01-16', '2034-01-22'),
  fund33: fund('2033학년도 1학기', '2032-12-13', '2032-12-14', '2033-01-07'),
  fund34: fund('2034학년도 1학기', '2033-12-12', '2033-12-13', '2034-01-09'),
  stage32: stage('2032학년도 2학기', '2032-05-10', '2032-05-12', '2032-05-20'),
  stage33: stage('2033학년도 2학기', '2033-05-09', '2033-05-11', '2033-05-19'),
  major34: notice('2034학년도 전공 바꾸기 신청 안내', '교무팀', '학사공지', '2033-12-05', '2034-01-04', '2034-01-10', [
    '2. 제출서류 : 전공 바꾸기 신청서 1부',
  ]),
  photo33: notice('제5회 은하수 사진 공모전 참가자 모집', '홍보팀', '일반공지', '2033-03-07', '2033-03-08', '2033-03-31', ['2. 상금 : 50만원']),
};
const others = [
  '바람개비 만들기 체험 안내',
  '노을 합창단 단원 모집',
  '새벽 산책 모임 안내',
  '조약돌 도감 만들기 안내',
  '은하 사진 전시회 관람 안내',
].flatMap((title, i) => [0, 1, 2, 3].map(k => notice(title, '가상행사팀', '일반공지', ...['02', '10', '20'].map(day => `203${k}-0${3 + i}-${day}`))));
const docs = [...Object.values(D), ...others];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kau-not-yet-'));
fs.writeFileSync(
  path.join(dir, 'corpus.json'),
  JSON.stringify({ meta: { built: '2034-01-12T09:00:00+09:00', docs: docs.length, with_body: docs.length }, docs }),
);
for (const f of ['alias.json', 'menus.json', 'contacts.json']) fs.copyFileSync(path.join(P, 'data', f), path.join(dir, f));
Object.assign(process.env, { KAU_DATA: dir, KAU_ASOF_SNAPSHOT: '0', KAU_ATTACHMENTS: path.join(dir, 'none.json') });

const core = require('../mcp/kau_mcp_core.js');
const { openScreen } = require('./_screen');
const TODAY = '2033-12-30',
  POSTED = '2034-01-12'; // 새 공지가 올라온 다음 날
const nameOf = id => Object.keys(D).find(k => D[k].id === id) || id;
const send = (question, day = TODAY, prev) =>
  core.answerQuestion({ question, as_of: day, time: '11:00', screen: 1, ...(prev && { prev: D[prev].id }) });
const head = (coming, past) => `[공지 아직 없음] ${coming} 공지는 아직 올라오지 않았어요. 아래는 지난 ${past} 공지의 내용이에요.`;

(async () => {
  const ask = async (question, day, prev) => {
    const a = await send(question, day, prev);
    return { text: a.answer.replace(/\s+/g, ' '), id: nameOf((a.screen.ids || [])[0]) };
  };
  const spring = head('2034학년도 1학기 달빛관 입사생 모집', '2033학년도 1학기');

  // 1) 새 공지가 아직 없으면 그 말이 맨 앞에, 지난 공지의 날짜는 뒤에 온다. [질문, 고를 공지, 맨 앞 말, 날짜, 묻는 날, 보던 공지]
  const YET = [
    ['1학기 달빛관 신청 언제야?', 'house33', spring, '1월 17일'],
    ['내년 1학기 달빛관 신청 언제부터야?', 'house33', spring, '1월 17일'],
    ['다음 학기 달빛관 입사 신청 언제 해?', 'house33', spring, '1월 17일'],
    ['2034학년도 1학기 달빛관 신청 기간 알려줘', 'house33', spring, '1월 17일'],
    ['조각배 졸업작품 심사 신청 언제야?', 'stage33', head('2034학년도 2학기 조각배 졸업작품 심사 신청', '2033학년도 2학기'), '5월 11일'],
    ['겨울방학 달빛관 신청 언제야?', 'winter33', head('2034학년도 동계방학 달빛관 입사생 모집', '2033학년도 동계방학'), '11월 22일', '2034-11-01'],
    ['1학기 달빛관 신청 언제야?', 'house34', head('2035학년도 1학기 달빛관 입사생 모집', '2034학년도 1학기'), '1월 16일', '2034-09-01'],
    ['언제 올라와?', 'house33', spring, '1월 17일', TODAY, 'house33'],
  ];
  for (const [q, id, first, date, day, prev] of YET) {
    const r = await ask(q, day, prev);
    check(
      `아직 없다는 말이 먼저: ${q} ${day || ''}`,
      r.id === id && r.text.startsWith(first) && r.text.indexOf(date) > first.length,
      r.id + ' ' + r.text.slice(0, 260),
    );
  }
  check('지난 공지가 올라온 날을 알린다', (await ask('1학기 달빛관 신청 언제야?')).text.includes('[지난 공지 올라온 날] 2033년 1월 12일(수)'));

  // 2) 새 공지가 있거나 지난 일을 물었으면 붙이지 않는다. [질문, 고를 공지, 묻는 날]
  const PLAIN = [
    ['1학기 달빛관 신청 언제야?', 'house34', POSTED],
    ['다음 학기 달빛관 입사 신청 언제 해?', 'house34', POSTED],
    ['1학기 달빛관 신청 언제야?', 'house34', '2034-03-02'],
    ['1학기 달빛관 신청 언제야?', 'house33', '2033-01-18'],
    ['1학기 새벽장학금 신청 언제야?', 'fund34'],
    ['1학기 전공 바꾸기 신청 언제야?', 'major34'],
    ['작년 1학기 달빛관 신청 언제였어?', 'house32'],
    ['2033학년도 1학기 달빛관 신청 언제였어?', 'house33'],
    ['은하수 사진 공모전 신청 언제야?', 'photo33'],
  ];
  for (const [q, id, day] of PLAIN) {
    const r = await ask(q, day);
    check(`그대로 답한다: ${q} ${day || ''}`, r.id === id && !r.text.includes('아직 올라오지 않았어요'), r.id + ' ' + r.text.slice(0, 260));
  }

  // 3) 학기를 말하지 않았거나 방금 지난 학기를 물었으면 공지 내용부터 답하고, 다음 차례는 한 줄로 덧붙인다
  for (const [q, id, coming, prev] of [
    ['달빛관 신청 언제야?', 'winter33', '2034학년도 1학기'],
    ['2학기 달빛관 신청 언제야?', 'autumn33', '2034학년도 2학기'],
    ['2학기는?', 'autumn33', '2034학년도 2학기', 'house33'],
  ]) {
    const r = await ask(q, TODAY, prev),
      at = r.text.indexOf(`[다음 공지] ${coming} 달빛관 입사생 모집 공지는 아직 올라오지 않았어요.`);
    check(
      '내용 뒤에 다음 공지: ' + q,
      r.id === id && at > r.text.indexOf('[신청기간]') && r.text.indexOf('[신청기간]') > 0,
      r.id + ' ' + r.text.slice(0, 330),
    );
  }

  // 4) 화면. 지어낸 공지의 답을 실제 자료의 자리 하나에 얹어 그린다
  let seat = '';
  const onSeat = a => JSON.parse(docs.reduce((t, d) => t.split(`"${d.id}"`).join(`"${seat}"`), JSON.stringify(a)));
  const s = await openScreen({
    data: process.env.KAU_DATA_SLIM || path.join(P, 'data'),
    search: `?asof=${TODAY}&hm=11:00`,
    server: async b => onSeat(await send(b.question)),
  });
  seat = s.run('docAt(0).id');
  const yet = await s.ask('1학기 달빛관 신청 언제야?'),
    words = s.text(yet.split('<details>')[0]);
  check(
    '큰 글씨는 아직 없다는 말',
    yet.includes('<h2><small>2034학년도 1학기 달빛관 입사생 모집 공지는</small>아직 올라오지 않았어요</h2>'),
    yet.slice(0, 400),
  );
  check(
    '지난 날짜 위에 지난 공지라고 적는다',
    /<h3 class="grouphead">지난 2033학년도 1학기 공지<\/h3>/.test(yet) && words.indexOf('지난 2033학년도 1학기 공지') < words.indexOf('1월 17일'),
    words,
  );
  check('지난 날짜에는 해를 붙인다', words.includes('2033년 1월 12일(수) 에 올라왔어요') && words.includes('2033년 1월 17일(월)'), words);
  check('근거도 지난 공지라고 부른다', s.text(yet).includes('지난 공지 ·') && !s.text(yet).includes('근거 공지'), s.text(yet));
  const later = await s.ask('달빛관 신청 언제야?');
  check(
    '다음 차례는 신청 기간 아래 한 줄',
    !later.includes('grouphead') && later.indexOf('신청 기간') < later.indexOf('<h3>다음 공지</h3>'),
    s.text(later),
  );
  check('새 공지가 있으면 평소처럼 보인다', !/아직 올라오지|지난 공지/.test(s.text(await s.ask('1학기 새벽장학금 신청 언제야?'))));

  // 5) 홈페이지에서 보라는 답에는 가는 단추가 말 바로 아래 있다
  for (const [q, page] of [
    ['내일 점심 뭐 나와?', 'foodmenu.php'],
    ['학교 안에 프린트하는 곳 있어?', 'facilities.php'],
  ]) {
    const html = (await s.ask(q)).replace(/<svg[^]*?<\/svg>/g, '');
    check(
      '홈페이지로 가는 단추: ' + q,
      new RegExp(`홈페이지 ‘[^’]+’[^<]*</p><a [^>]*href="https://kau\\.ac\\.kr/kaulife/${page}"[^>]*>홈페이지에서 보기</a>`).test(html),
      s.text(html),
    );
  }
  check('학교 주소가 아니면 단추를 만들지 않는다', s.run(`toHomepage('https://kau.ac.kr.example.com/a') + toHomepage('javascript:alert(1)')`) === '');
  fs.rmSync(dir, { recursive: true, force: true });
  done('not_yet_test');
})().catch(e => {
  console.error(e.stack);
  process.exitCode = 1;
});

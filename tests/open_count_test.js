// node tests/open_count_test.js : '지금 신청할 수 있는 공지'를 첫 화면, 찾기, 질문의 답이 같은 잣대로 세는지 본다. 외부 패키지와 네트워크를 쓰지 않는다.
//  1) 상태 계산: 여는 시각 전, 연중무휴, 올라온 지 오래된 상시 접수
//  2) 화면: 상시 접수도 신청 중으로 세고, 여러 게시판에 함께 올라온 글은 한 건으로 센다
//  3) 공개 자료 전체: 날짜와 게시판을 바꿔 가며 화면의 건수와 답의 건수를 견준다
'use strict';
const path = require('path');
const P = path.join(__dirname, '..');
process.env.KAU_DATA = process.env.KAU_DATA_SLIM || path.join(P, 'data'); // 화면과 답이 같은 자료를 읽게 한다
process.env.KAU_ASOF_SNAPSHOT = '0';
const { check, done } = require('./_mini.js');
const { openScreen } = require('./_screen.js');
const A = require('../js/agent.js'),
  RD = require('../js/reader.js'),
  core = require('../mcp/kau_mcp_core.js');

const per = (start, end, st, et, more) =>
  Object.assign(
    {
      role: 'apply',
      start,
      end,
      start_time: st || null,
      end_time: et || null,
      form: end ? 'range' : 'from',
      conf: 'high',
      lc: true,
      label: '신청기간',
      text: '',
    },
    more,
  );
const doc = (list, more) =>
  Object.assign({ id: 'n1', title: '모형 프로그램 신청 안내', board: '일반공지', date: '2031-03-02', hb: true, bl: 400, body: '', per: list }, more);
const at = (d, day, hm) => A.statusAt(d, day, hm);

function states() {
  const ten = doc([per('2031-03-10', '2031-03-14', '10:00', '17:00')]);
  const early = at(ten, '2031-03-10', '08:00');
  check('S1 여는 시각 전에는 신청 중이 아니다', early.state === 'upcoming' && early.days === 0, JSON.stringify(early).slice(0, 120));
  check(
    'S1 이름표에 오늘 여는 시각을 적는다',
    A.statusLabel(early, '2031-03-10') === '신청 예정 · 오늘 10:00 시작',
    A.statusLabel(early, '2031-03-10'),
  );
  check('S1 여는 시각부터 신청 중', at(ten, '2031-03-10', '10:00').state === 'open' && at(ten, '2031-03-10', '16:59').state === 'open');
  check('S1 전날은 하루 뒤 시작', A.statusLabel(at(ten, '2031-03-09', '23:00')) === '신청 예정 · 1일 뒤 시작');
  check('S1 여는 시각이 없으면 그날 내내 신청 중', at(doc([per('2031-03-10', '2031-03-14')]), '2031-03-10', '00:01').state === 'open');
  check('S1 시각을 모르고 물으면 날짜로만 본다', at(ten, '2031-03-10').state === 'open');
  check(
    'S1 끝나는 날이 없는 글도 여는 시각을 지킨다',
    at(doc([per('2031-03-10', null, '13:00')]), '2031-03-10', '12:59').state === 'upcoming' &&
      at(doc([per('2031-03-10', null, '13:00')]), '2031-03-10', '13:00').state === 'noend',
  );
  const roll = (body, more) =>
    Object.defineProperty(doc([], Object.assign({ title: '모형 지원 안내', roll: true, body }, more)), 'fb', { value: true });
  check('S2 연중무휴 상담은 상시 접수가 아니다', at(roll('상담 전화는 연중무휴 24시간 운영합니다'), '2031-03-10', '12:00').state !== 'rolling');
  check('S2 연중 접수는 상시 접수', at(roll('연중 접수하며 예산이 떨어지면 끝납니다'), '2031-03-10', '12:00').state === 'rolling');
  const open = (d, day) => A.isOpenNow(at(d, day, '12:00'), d, day);
  check('S3 상시 접수는 올라온 지 1년까지만 센다', open(roll('상시 접수'), '2032-03-01') && !open(roll('상시 접수'), '2032-03-03'));
  const again = [
    doc([], { id: 'a', title: '2031년 솔빛시 대학 MT 지원 사업 모집 안내', date: '2031-03-02' }),
    doc([], { id: 'b', title: '2031년 솔빛시 대학MT 지원사업 안내', date: '2031-06-09' }),
  ];
  check(
    'S3 같은 일을 다시 알린 새 글이 있으면 옛 글은 빼고, 띄어쓰기가 달라도 같은 일로 본다',
    RD.renewedLater(again[0], again, '2031-07-01') &&
      !RD.renewedLater(again[1], again, '2031-07-01') &&
      !RD.renewedLater(again[0], again, '2031-06-01'),
  );
  check('S3 마감일이 있는 글은 기간대로', open(ten, '2031-03-12') && !open(ten, '2031-03-15') && !open(ten, '2031-03-09'));
}

async function screen() {
  const row = (id, board, state, post, end = '') => [
    id,
    '모형 ' + id,
    board,
    '2031-03-02',
    '실습 부서',
    '',
    state,
    '',
    end,
    '',
    '',
    [],
    '',
    0,
    1,
    '',
    post,
  ];
  const s = await openScreen({ search: '?asof=2031-03-05&hm=12:00', grab: async () => ({ ok: false, status: 404, body: '{}' }) });
  s.run(
    'takeRecords(' +
      JSON.stringify([
        row('e', '행사공지', 'open', 'k', '2031-03-09'),
        row('g', '일반공지', 'open', 'k', '2031-03-09'),
        row('r', '일반공지', 'rolling', 'r'),
        row('x', '학사공지', 'closed', ''),
        row('u', '학사공지', 'upcoming', ''),
      ]) +
      "); loaded = true; loadError = false; actionFor('home')",
  );
  const ids = () => s.run("queryIndex().map(j => docAt(j).id).join(' ')");
  check(
    'V1 첫 화면: 같은 글은 한 번, 상시 접수까지 2건',
    /신청 중인 공지 2건 보기/.test(s.html()) && (s.html().match(/모형 g|모형 e/g) || []).join() === '모형 g',
    s.text().slice(0, 160),
  );
  s.run("actionFor('openings')");
  check('V1 단추를 누르면 같은 2건', ids() === 'g r' && /공지 2건/.test(s.text()), ids());
  s.run("actionFor('openings:행사공지')");
  check('V2 게시판을 고르면 그 게시판에 올라온 글이 남는다', ids() === 'e' && s.run('filterBoard') === '행사공지', ids());
  s.run("actionFor('openings')");
  check('V2 게시판 없이 누르면 전체로 돌아간다', ids() === 'g r' && s.run('filterBoard') === '전체', ids());
  const show = text => s.run('searchResult(' + JSON.stringify({ q: '물음', ids: [1, 2], limit: 8, parts: [{ tag: '', text }] }) + ')');
  check(
    'V3 답에 적힌 모두의 수를 말한다',
    /<span class="key">14건<\/span>/.test(show('3월 5일(수) 기준, 지금 신청할 수 있는 공지는 14건이에요. 먼저 12건을 보여 드려요.')) &&
      /data-act="openings:"/.test(show('3월 5일(수) 기준, 지금 신청할 수 있는 공지는 14건이에요. 먼저 12건을 보여 드려요.')),
    show('3월 5일(수) 기준, 지금 신청할 수 있는 공지는 14건이에요. 먼저 12건을 보여 드려요.').slice(0, 200),
  );
  check(
    'V3 게시판을 짚은 답은 그 게시판의 목록을 연다',
    /data-act="openings:장학\/대출공지"[^>]*>신청 중인 장학·대출 공지 모두 보기/.test(
      show('3월 5일(수) 기준, 장학/대출공지에서 지금 신청할 수 있는 공지는 14건이에요. 먼저 12건을 보여 드려요.'),
    ),
    show('3월 5일(수) 기준, 장학/대출공지에서 지금 신청할 수 있는 공지는 14건이에요. 먼저 12건을 보여 드려요.').slice(-200),
  );
}

async function whole() {
  const st = await core.ensureLoaded(),
    docs = st.agent.docs,
    last = docs.reduce((m, d) => (d.date > m ? d.date : m), ''),
    back = n => new Date(Date.parse(last) - n * 864e5).toISOString().slice(0, 10);
  const say = async (q, today, hm) => +(/공지는 (\d+)건이에요/.exec((await st.KL.ask(q, { today, hm })).answer || '')?.[1] ?? -1);
  let n = 0;
  const off = [];
  for (const [ago, hm] of [
    [0, '09:30'],
    [19, '08:00'],
    [47, '14:00'],
    [101, '08:30'],
    [166, '12:00'],
    [230, '08:00'],
    [301, '18:00'],
  ]) {
    const day = back(ago),
      s = await openScreen({ search: '?asof=' + day + '&hm=' + hm });
    for (const board of ['', '일반공지', '학사공지', '장학/대출공지']) {
      s.run("actionFor('openings:" + board + "')");
      const seen = s.run('queryIndex().length'),
        told = await say((board ? board + '에서 ' : '') + '지금 신청할 수 있는 공지 알려줘', day, hm);
      n++;
      if (seen !== told && !(seen < 2 && told < 0)) off.push([day, hm, board || '전체', '화면 ' + seen, '답 ' + told].join(' '));
    }
    s.run("actionFor('home')");
    const all = +(/신청 중인 공지 (\d+)건 보기/.exec(s.text())?.[1] ?? 0);
    s.run("actionFor('openings')");
    if (all !== s.run('queryIndex().length')) off.push(day + ' 첫 화면 ' + all);
  }
  check('W1 날짜와 게시판을 바꿔도 화면과 답의 건수가 같다', n === 28 && !off.length, off.join(' | '));
  const lost = [];
  for (const ago of [0, 40, 80, 120, 200, 280]) {
    const day = back(ago),
      got = new Set((await st.agent.askLazy('지금 신청할 수 있는 장학금 알려줘', { today: day, hm: '12:00' })).ids);
    for (const d of docs)
      if (d.date <= day && d.board === '장학/대출공지' && d.title.includes('장학') && at(d, day, '12:00').state === 'open' && !got.has(d.id))
        lost.push(d.id);
  }
  // 여러 게시판에 함께 올라온 글은 한 장만 남으므로 제목이 같은 글이 들었으면 된다
  check('W2 장학 게시판의 신청 중인 장학 공지가 장학금 목록에 모두 든다', !lost.length, lost.join());
}

(async () => {
  states();
  await screen();
  await whole();
  done('open_count_test');
})().catch(e => {
  console.error(e);
  process.exit(1);
});

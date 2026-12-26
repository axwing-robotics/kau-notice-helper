/* 질문 API 시험: POST /api/chat {"question"} → {"answer","sources","gen_time"}
 * 2026 KAU AI Builders Challenge 심사용 API 규격: sources는 주소 글자열의 배열, gen_time은 밀리초 정수.
 * 확인하는 것: 응답 모양, 화면이 쓰는 KauLab.ask 답과 글자까지 같은지, 출처 주소, 여러 입력 형식, 오류 처리, 동시 요청.
 * 실행: node tests/ask_api_test.js   (네트워크·언어모델 호출 없음)
 */
'use strict';
const http = require('http');
const S = require('../mcp/server.js');
const core = require('../mcp/kau_mcp_core.js');

let pass = 0, fail = 0;
const fails = [];
function ok(cond, name) { if (cond) pass++; else { fail++; fails.push(name); } }

function request(port, method, path, body, headers) {
  return new Promise((resolve, reject) => {
    const data = body == null ? null : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf8');
    const h = Object.assign({}, headers || {});
    if (data && !h['Content-Type']) h['Content-Type'] = 'application/json';
    if (data) h['Content-Length'] = data.length;
    const req = http.request({ host: '127.0.0.1', port, path, method, headers: h }, res => {
      let buf = '';
      res.setEncoding('utf8');
      res.on('data', c => { buf += c; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(buf); } catch (_) {}
        resolve({ status: res.statusCode, headers: res.headers, body: buf, json });
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}
const enc = encodeURIComponent;
const KAU_URL = /^https?:\/\/([a-z0-9-]+\.)*kau\.ac\.kr\//;
const NOTICE_URL = /^https:\/\/www\.kau\.ac\.kr\/kaulife\/(notice|acdnoti|scholnoti|event)\.php\?mode=read&seq=\d+$/;   // 공식 예시와 같은 모양
const seqOf = u => (String(u || '').match(/[?&]seq=(\d+)/) || [])[1] || '';
// 답의 출처 주소는 공식 예시와 같은 짧은 꼴이고 자료의 주소는 게시판 코드가 붙은 꼴이다. 게시판 파일 이름과 글 번호로 같은 공지를 찾는다
const urlKey = u => { const m = String(u || '').match(/\/([a-z_]+)\.php\?/); const q = seqOf(u); return m && q ? m[1] + ':' + q : ''; };
const docIndex = docs => { const by = new Map(); for (const d of docs) { const k = d && urlKey(d.url); if (k) by.set(k, d); } return u => by.get(urlKey(u)); };
const D = '2026-12-22', T = '10:00';
const fixed = '?as_of=' + D + '&time=' + enc(T);

const QUESTIONS = [
  '국가장학금 신청 기간 알려줘',
  '2026학년도 2학기 수강신청은 몇 학점까지 가능해?',
  '휴학 신청은 언제까지 하면 돼?',
  '복수전공이나 부전공 신청 변경 기간 알려줘',
  '현재 신청 가능한 장학금은?',
  '학사공지에서 지금 신청할 수 있는 것 알려줘',
  '일반공지에서 이번 주 마감인 것 알려줘',
  '재학증명서 어디서 뽑아?',
  '학생지원팀 전화번호 알려줘',
  '기숙사 신청 언제야?',
  '전과 신청 기간 알려줘',
  'When is the national scholarship application deadline?',
  '서울대 수강신청 언제야?',
  'asdfqwer',
  '안녕',
  '신청',
];

(async () => {
  process.env.KAU_ASK_RATE_PER_MIN = '100000';
  process.env.KAU_MCP_RATE_PER_MIN = '100000';
  const srv = S.runHttp(0, '127.0.0.1');
  await new Promise(r => srv.on('listening', r));
  const port = srv.address().port;
  const st = await core.ensureLoaded();
  try {
    // 1. 응답 모양
    const t0 = Date.now();
    const r1 = await request(port, 'POST', '/api/chat' + fixed, { question: QUESTIONS[0] }, { 'Content-Type': 'application/json', Accept: 'application/json' });
    const wall = Date.now() - t0;
    ok(r1.status === 200 && r1.json, 'POST /api/chat 200 JSON');
    ok(/application\/json/.test(r1.headers['content-type'] || ''), 'content-type JSON');
    ok(r1.headers['access-control-allow-origin'] === '*', 'CORS 열림');
    ok(JSON.stringify(Object.keys(r1.json || {})) === JSON.stringify(['answer', 'sources', 'gen_time']), '키는 answer, sources, gen_time 셋뿐');
    ok(typeof r1.json.answer === 'string' && r1.json.answer.length > 10, 'answer는 글');
    ok(Array.isArray(r1.json.sources) && r1.json.sources.length >= 1 && r1.json.sources.every(u => typeof u === 'string'), 'sources는 주소 글자열의 배열');
    ok(NOTICE_URL.test(r1.json.sources[0]), 'sources의 공지 주소는 공식 예시와 같은 모양: ' + r1.json.sources[0]);
    ok(seqOf(r1.json.sources[0]) === '11489', '국가장학금 질문의 출처는 그 공지 원문');
    ok(Number.isInteger(r1.json.gen_time) && r1.json.gen_time >= 1 && r1.json.gen_time <= wall + 50, 'gen_time은 밀리초 정수이고 실제 걸린 시간을 넘지 않음 (' + r1.json.gen_time + ' / ' + wall + ')');
    ok(!/\uFEFF/.test(r1.body), '응답에 FEFF 없음');

    // 2. 화면이 쓰는 답과 글자까지 같음(여러 질문, 두 기준일)
    for (const day of [D, '2027-01-05']) {
      for (const q of QUESTIONS) {
        const direct = await st.KL.ask(q, { today: day, hm: T });
        const r = await request(port, 'POST', '/ask?as_of=' + day + '&time=' + enc(T) + '&detail=1', { question: q });
        ok(r.status === 200 && r.json, '200 ' + q + ' ' + day);
        if (!r.json) continue;
        ok(r.json.answer === String(direct.answer || '').replace(/\uFEFF/g, ''), 'answer가 KauLab.ask와 같음: ' + q + ' ' + day);
        ok(r.json.as_of === day + ' ' + T + ' KST', 'as_of 반영 ' + q + ' ' + day);
        ok(Array.isArray(r.json.sources) && r.json.sources.every(u => typeof u === 'string' && /^https?:\/\//.test(u)), 'sources는 주소 글자열 배열 ' + q);
        ok(r.json.sources.length <= 12, 'sources는 12개 이하 ' + q); // 목록으로 물으면 답에 적은 공지만큼 준다
        ok(Array.isArray(r.json.source_details) && r.json.source_details.length === r.json.sources.length && r.json.source_details.every((x, i) => x && x.url === r.json.sources[i] && typeof x.title === 'string'), 'source_details는 sources와 같은 순서 ' + q);
        ok(new Set(r.json.sources).size === r.json.sources.length, 'sources 중복 없음 ' + q);
        ok(r.json.sources.every(u => KAU_URL.test(u)), 'sources 도메인 ' + q + ' ' + r.json.sources.join(' '));
        ok(r.json.source_details.every(x => x.type !== 'notice' || NOTICE_URL.test(x.url)), '공지 주소는 공식 예시와 같은 모양 ' + q);
        ok(Number.isInteger(r.json.gen_time) && r.json.gen_time >= 1, 'gen_time 밀리초 정수 ' + q);
        // 답 글이 제목을 댄 공지가 카드에 있으면 출처는 그 공지들이고, 이름을 대지 않은 공지는 넣지 않는다
        const named = (direct.cards || []).filter(c => c && c.kind !== 'menu' && c.title && String(direct.answer).includes(c.title));
        if (named.length && !['none', 'list0', 'refuse', 'hello', 'clarify', 'external_univ'].includes(String(direct.kind))) {
          ok(seqOf(r.json.sources[0]) === String(named[0].seq || seqOf(named[0].url)), '첫 출처는 답이 이름을 댄 공지 ' + q + ' ' + day);
          const namedSeqs = new Set(named.map(c => String(c.seq || seqOf(c.url))));
          ok(r.json.sources.every(u => namedSeqs.has(seqOf(u))), '답이 이름을 대지 않은 공지는 출처에 없음 ' + q + ' ' + day);
        }
        if (['none', 'list0', 'hello', 'clarify', 'external_univ', 'refuse'].includes(String(direct.kind))) {
          ok(r.json.sources.length === 0, '못 찾은 답은 출처를 비움 ' + q + ' (' + direct.kind + ')');
        }
      }
    }
    const contact = await request(port, 'POST', '/ask' + fixed, { question: '학생지원팀 전화번호 알려줘' });
    ok(contact.json && /02-300-\d{4}/.test(contact.json.answer) && contact.json.sources.length >= 1 && KAU_URL.test(contact.json.sources[0]), '연락처 답은 번호와 학교 페이지 출처');
    const menu = await request(port, 'POST', '/ask' + fixed, { question: '재학증명서 어디서 뽑아?' });
    ok(menu.json && menu.json.sources.length >= 1 && KAU_URL.test(menu.json.sources[0]), '메뉴 안내 답도 출처가 있음');

    // 3. 입력 형식
    const base = (await request(port, 'POST', '/ask' + fixed, { question: QUESTIONS[2] })).json;
    const same = (r, name) => ok(r.status === 200 && r.json && r.json.answer === base.answer && JSON.stringify(r.json.sources) === JSON.stringify(base.sources), name);
    same(await request(port, 'GET', '/ask' + fixed + '&question=' + enc(QUESTIONS[2])), 'GET ?question=');
    same(await request(port, 'GET', '/ask' + fixed + '&q=' + enc(QUESTIONS[2])), 'GET ?q=');
    same(await request(port, 'POST', '/ask' + fixed, 'question=' + enc(QUESTIONS[2]), { 'Content-Type': 'application/x-www-form-urlencoded' }), '폼 본문');
    same(await request(port, 'POST', '/ask' + fixed, QUESTIONS[2], { 'Content-Type': 'text/plain; charset=utf-8' }), '글자 그대로의 본문');
    same(await request(port, 'POST', '/ask' + fixed, JSON.stringify(QUESTIONS[2])), 'JSON 글자열 본문');
    same(await request(port, 'POST', '/ask' + fixed, { query: QUESTIONS[2] }), 'query 키');
    same(await request(port, 'POST', '/ask' + fixed, { Question: QUESTIONS[2] }), '대문자 키');
    same(await request(port, 'POST', '/ask' + fixed, { inputs: { question: QUESTIONS[2] } }), '한 겹 싼 본문');
    same(await request(port, 'POST', '/ask', { question: QUESTIONS[2], as_of: D, time: T }), '본문의 as_of, time');
    same(await request(port, 'POST', '/ask' + fixed, '\uFEFF' + JSON.stringify({ question: '  ' + QUESTIONS[2] + '  ' })), 'BOM과 앞뒤 빈칸');
    same(await request(port, 'POST', '/ask' + fixed, { question: QUESTIONS[2] }, { 'Content-Type': 'text/plain' }), 'content-type이 달라도 JSON 본문을 읽음');
    for (const p of ['/api/chat', '/api/chat/', '/ask/', '/api/ask', '/mcp/ask']) same(await request(port, 'POST', p + fixed, { question: QUESTIONS[2] }), '경로 ' + p);
    same(await request(port, 'GET', '/api/chat' + fixed + '&question=' + enc(QUESTIONS[2])), 'GET /api/chat?question=');
    const noDate = await request(port, 'POST', '/ask', { question: QUESTIONS[0] });
    ok(noDate.status === 200 && noDate.json.answer.length > 10, '기준일 없이 부르면 지금 시각으로 답함');

    // 4. 오류 처리
    const e1 = await request(port, 'POST', '/ask', { question: '   ' });
    ok(e1.status === 400 && e1.json && typeof e1.json.error === 'string', '빈 질문 400');
    ok((await request(port, 'POST', '/ask', '')).status === 400, '빈 본문 400');
    ok((await request(port, 'POST', '/ask', '{bad json')).status === 400, '깨진 JSON 400');
    ok((await request(port, 'POST', '/ask', '[1,2]')).status === 400, '배열 본문 400');
    ok((await request(port, 'GET', '/ask')).status === 400, '질문 없는 GET 400');
    ok((await request(port, 'PUT', '/ask', { question: 'x' })).status === 405, 'PUT 405');
    ok((await request(port, 'OPTIONS', '/ask')).status === 204, 'OPTIONS 204');
    ok((await request(port, 'POST', '/asks', { question: 'x' })).status === 404, '다른 경로 404');
    ok((await request(port, 'POST', '/api/chats', { question: 'x' })).status === 404, '비슷한 다른 경로 404');
    ok((await request(port, 'PUT', '/api/chat', { question: 'x' })).status === 405, 'PUT /api/chat 405');
    const long = await request(port, 'POST', '/ask' + fixed, { question: '휴학 '.repeat(400) });
    ok(long.status === 200 && typeof long.json.answer === 'string', '아주 긴 질문도 200');
    const odd = await request(port, 'POST', '/ask' + fixed, { question: '<script>alert(1)</script> \u0000 "\' ; DROP TABLE -- 휴학' });
    ok(odd.status === 200 && typeof odd.json.answer === 'string', '이상한 글자가 섞여도 200');
    const num = await request(port, 'POST', '/ask' + fixed, { question: 12345 });
    ok(num.status === 400, '글이 아닌 question 400');
    ok((await request(port, 'GET', '/mcp/health')).json.ok === true, '기존 health 그대로');
    const rpc = await request(port, 'POST', '/mcp', { jsonrpc: '2.0', id: 1, method: 'ping' });
    ok(rpc.status === 200 && rpc.json && rpc.json.result, '기존 MCP 경로 그대로');

    // 5. 동시 요청: 한꺼번에 보내도 하나씩 보낸 답과 같음
    const seq = [];
    for (const q of QUESTIONS) seq.push((await request(port, 'POST', '/ask' + fixed, { question: q })).json);
    for (let round = 0; round < 3; round++) {
      const par = await Promise.all(QUESTIONS.map(q => request(port, 'POST', '/ask' + fixed, { question: q })));
      par.forEach((r, i) => {
        ok(r.status === 200 && r.json && r.json.answer === seq[i].answer && JSON.stringify(r.json.sources) === JSON.stringify(seq[i].sources), '동시 요청 ' + (round + 1) + '회차: ' + QUESTIONS[i]);
      });
    }

    // 6. 도우미 함수
    ok(S.pickAskQuestion({ question: ' a ' }) === 'a' && S.pickAskQuestion({ q: '' , message: 'b' }) === 'b' && S.pickAskQuestion(null) === '', 'pickAskQuestion');
    ok(S.parseAskBody('{"question":"x"}').question === 'x' && S.parseAskBody('{x').bad === true && S.parseAskBody('그냥 글').question === '그냥 글', 'parseAskBody');
    ok(S.parseAskBody('a=b 처럼 보이는 질문이야?', 'text/plain').question === 'a=b 처럼 보이는 질문이야?', '등호가 든 글은 질문 그대로');
    ok(S.ASK_PATHS.has('/api/chat'), '공식 경로 /api/chat');
    ok(core.officialNoticeUrl('https://kau.ac.kr/kaulife/notice.php?code=s1101&page=&mode=read&seq=11579') === 'https://www.kau.ac.kr/kaulife/notice.php?mode=read&seq=11579', '공지 주소를 공식 예시 모양으로');
    ok(core.officialNoticeUrl('https://kau.ac.kr/kaulife/acdnoti.php?code=s1201&page=&mode=read&seq=10959') === 'https://www.kau.ac.kr/kaulife/acdnoti.php?mode=read&seq=10959', '학사공지 주소도 같은 모양');
    ok(core.officialNoticeUrl('https://kau.ac.kr/kaulife/notice.php?code=s1101') === 'https://kau.ac.kr/kaulife/notice.php?code=s1101', '글 주소가 아니면 그대로');
    ok(core.officialNoticeUrl('https://kau.ac.kr.evil.example/kaulife/notice.php?mode=read&seq=1') === 'https://kau.ac.kr.evil.example/kaulife/notice.php?mode=read&seq=1', '다른 도메인은 건드리지 않음');
  } finally {
    srv.close();
  }

  // 7. 호출 제한: 한도를 넘으면 429
  process.env.KAU_ASK_RATE_PER_MIN = '2';
  const srv2 = S.runHttp(0, '127.0.0.1');
  await new Promise(r => srv2.on('listening', r));
  const port2 = srv2.address().port;
  try {
    const codes = [];
    for (let i = 0; i < 4; i++) codes.push((await request(port2, 'POST', '/ask' + fixed, { question: QUESTIONS[0] })).status);
    ok(codes[0] === 200 && codes[1] === 200 && codes[2] === 429 && codes[3] === 429, '분당 한도 초과 429 (' + codes.join(',') + ')');
  } finally {
    srv2.close();
  }

  // 8. 질문 글에 적은 기준 날짜: 심사용 API는 question 하나만 받으므로 날짜는 질문에 적는 수밖에 없다
  const TODAY = '2027-01-12';
  const BASIS = [
    ['2026년 10월 1일 기준으로 학사공지에서 받는 중인 장학금 알려줘', '2026-10-01', '학사공지에서 받는 중인 장학금 알려줘'],
    ['12월 20일 기준 일반공지에서 현재 신청 가능한 교내 공모전 알려줘', '2026-12-20', '일반공지에서 현재 신청 가능한 교내 공모전 알려줘'],
    ['일반공지에서 신청 가능한 공모전 알려줘 (2026.10.1. 기준)', '2026-10-01', '일반공지에서 신청 가능한 공모전 알려줘'],
    ['2026-10-01 기준 신청 가능한 장학금', '2026-10-01', '신청 가능한 장학금'],
    ['10/1 기준으로 장학금 뭐 있어?', '2026-10-01', '장학금 뭐 있어?'],
    ['10월 1일(목) 현재 신청 가능한 공모전 알려줘', '2026-10-01', '신청 가능한 공모전 알려줘'],
    ['2026년 10월 1일 시점에 신청 가능한 공모전 알려줘', '2026-10-01', '신청 가능한 공모전 알려줘'],
    ['오늘이 2026년 10월 1일이라면 신청 가능한 공모전 뭐 있어?', '2026-10-01', '신청 가능한 공모전 뭐 있어?'],
    ['오늘은 10월 1일이야. 지금 신청 가능한 장학금 알려줘', '2026-10-01', '지금 신청 가능한 장학금 알려줘'],
    ['기준일은 2026년 10월 1일이야. 장학금 뭐 있어?', '2026-10-01', '장학금 뭐 있어?'],
    ['1월 20일 기준 신청 가능한 장학금', '2027-01-20', '신청 가능한 장학금'],   // 해가 없으면 오늘에 가장 가까운 해
    ['12.18 기준 일반공지에서 신청 가능한 공모전 알려줘', '2026-12-18', '일반공지에서 신청 가능한 공모전 알려줘'],
    ['12월 18일 날짜 기준으로 신청 가능한 교내 공모전 알려줘', '2026-12-18', '신청 가능한 교내 공모전 알려줘'],
    ['12월 18일에 일반공지에서 신청 가능했던 교내 공모전 알려줘', '2026-12-18', '일반공지에서 신청 가능한 교내 공모전 알려줘'],   // 지난 일로 물으면 그날이 기준일
  ];
  for (const [q, date, rest] of BASIS) {
    const b = core.basisDateOf(q, TODAY);
    ok(b && b.date === date && b.rest === rest, '기준 날짜 읽기: ' + q + ' → ' + JSON.stringify(b));
  }
  // 그때를 가리키는 다른 말('당시'), 지난 해를 가리키는 말, 날짜 뒤에 적은 시각
  const BASIS2 = [
    ['10월 1일 당시 신청 가능한 공모전 알려줘', '2026-10-01', '신청 가능한 공모전 알려줘', undefined],
    ['작년 10월 1일 기준 신청 가능한 장학금', '2026-10-01', '신청 가능한 장학금', undefined],
    ['지난 12월 18일 기준으로 일반공지에서 신청 가능한 교내 공모전 알려줘', '2026-12-18', '일반공지에서 신청 가능한 교내 공모전 알려줘', undefined],
    ['2026년 10월 1일 오전 10시 기준 신청 가능한 장학금 알려줘', '2026-10-01', '신청 가능한 장학금 알려줘', '10:00'],
    ['10월 1일 15:30 기준으로 신청 가능한 공모전 알려줘', '2026-10-01', '신청 가능한 공모전 알려줘', '15:30'],
    ['10월 1일 오후 3시 반 기준 신청 가능한 공모전', '2026-10-01', '신청 가능한 공모전', '15:30'],
    ['10월 1일 정오 기준 신청 가능한 장학금', '2026-10-01', '신청 가능한 장학금', '12:00'],
    // 문장을 맺는 꼴, 날짜를 가정한 꼴, '당일', '날짜로'
    ['일반공지에서 신청 가능한 공모전 알려줘 (11월 5일 기준이야)', '2026-11-05', '일반공지에서 신청 가능한 공모전 알려줘', undefined],
    ['지금이 11월 5일이라고 치고 신청 가능한 공모전 알려줘', '2026-11-05', '신청 가능한 공모전 알려줘', undefined],
    ['2026년 11월 5일 날짜로 신청 가능한 공모전 알려줘', '2026-11-05', '신청 가능한 공모전 알려줘', undefined],
    ['11월 5일 당일 기준 신청 가능한 공모전 알려줘', '2026-11-05', '신청 가능한 공모전 알려줘', undefined],
    ['11월 5일로 가정하고 신청 가능한 장학금 알려줘', '2026-11-05', '신청 가능한 장학금 알려줘', undefined],
    // 날짜 뒤에 '무렵'이 붙거나 점으로 줄여 쓴 날짜도 그날을 기준으로 묻는 말이다
    ['10월 1일 무렵 신청 가능한 공모전', '2026-10-01', '신청 가능한 공모전', undefined],
    ['11.3 기준 신청 가능한 장학금', '2026-11-03', '신청 가능한 장학금', undefined],
  ];
  for (const [q, date, rest, time] of BASIS2) {
    const b = core.basisDateOf(q, TODAY);
    ok(b && b.date === date && b.rest === rest && b.time === time, '기준 날짜와 시각 읽기: ' + q + ' → ' + JSON.stringify(b));
  }
  for (const q of ['당시 신청 가능한 공모전 알려줘', '오전 10시 기준 신청 가능한 공모전', '10월 1일 10시까지 신청 가능한 공모전 알려줘', '작년 기준 장학금 알려줘',
    '일반공지에 12월 9일 날짜로 올라온 글 보여줘', '12월 9일 날짜로 마감되는 공모전', '11월 5일로 연기된 행사 알려줘']) {
    ok(core.basisDateOf(q, TODAY) === null, '기준 날짜 아님: ' + q + ' → ' + JSON.stringify(core.basisDateOf(q, TODAY)));
  }
  {
    const r = await core.answerQuestion({ question: '2026년 12월 1일 오전 10시 기준으로 ' + QUESTIONS[4] });
    ok(r.as_of === '2026-12-01 10:00 KST', '질문에 적은 시각이 기준 시각 ' + r.as_of);
  }
  // 마감 조건, 게시일, 날짜가 아닌 수, 없는 날짜는 기준 날짜가 아니다
  for (const q of ['10월 1일까지 신청 가능한 공모전 알려줘', '10월 1일에 올라온 공지 알려줘', '성적 기준이 어떻게 돼?', '평점 3.5 기준으로 장학금 받을 수 있어?',
    '수업일수 2/3 기준으로 출석 인정돼?', '2월 30일 기준 공모전 알려줘', '오늘 기준 신청 가능한 공모전', '2026학년도 2학기 기준으로 수강신청 최대 학점', '오늘 10월 1일까지 마감인 공모전 알려줘', '2026년 10월 1일 기준',
    '성적 4.5 기준으로 환산해줘', '버전 1.10 기준 안내 알려줘']) {
    ok(core.basisDateOf(q, TODAY) === null, '기준 날짜 아님: ' + q + ' → ' + JSON.stringify(core.basisDateOf(q, TODAY)));
  }
  // 질문에 적은 날짜로 물은 답은 as_of로 물은 답과 같다. as_of를 따로 주면 그것이 먼저다
  for (const q of [QUESTIONS[4], QUESTIONS[5]]) {
    const viaText = await core.answerQuestion({ question: '2026년 12월 1일 기준으로 ' + q });
    const viaArg = await core.answerQuestion({ question: q, as_of: '2026-12-01' });
    ok(viaText.as_of === viaArg.as_of && viaText.answer === viaArg.answer && viaText.sources.join() === viaArg.sources.join(), '질문에 적은 날짜 = as_of: ' + q);
    ok(/^2026-12-01 /.test(viaText.as_of), '기준일이 그 날짜 ' + viaText.as_of);
    const both = await core.answerQuestion({ question: '2026년 12월 1일 기준으로 ' + q, as_of: D, time: T });
    ok(both.as_of === D + ' ' + T + ' KST', 'as_of를 주면 그것이 먼저 ' + both.as_of);
  }

  // 9. 지난 날짜를 기준으로 물으면 그 뒤에 올라온 글은 답의 출처가 될 수 없다. 그날에는 없던 글이다.
  //    엔진을 날짜마다 따로 만들지 않는 설정(공개 서버가 그렇다)에서도 같아야 한다
  {
    const prevSnap = process.env.KAU_ASOF_SNAPSHOT;
    try {
      const st = await core.ensureLoaded();
      const A = st.A, last = st.lastDate, docOf = docIndex(st.agent.docs);
      const back = n => A.fromNum(A.dnum(last) - n);
      const PAST_Q = ['일반공지에서 현재 신청 가능한 교내 공모전 알려줘', '현재 신청 가능한 장학금은?', '학사공지에서 지금 신청할 수 있는 것 알려줘',
        '이번 달에 올라온 일반공지 알려줘', '수강신청 기간 알려줘', '일반공지에서 이번 주 마감인 것 알려줘'];
      ok(typeof st.agent.docsAsOf === 'function' && st.agent.docsAsOf(last) === st.agent.docs, '마지막 게시일을 기준으로 하면 문서 목록이 그대로');
      for (const n of [20, 75, 140]) {
        const day = back(n);
        const seen = st.agent.docsAsOf(day);
        ok(seen.length < st.agent.docs.length && seen.every(d => !(d.date && d.date > day)), '기준일까지 올라온 글만 ' + day + ' (' + seen.length + '건)');
        for (const q of PAST_Q) {
          process.env.KAU_ASOF_SNAPSHOT = '0';
          const off = await core.answerQuestion({ question: q, as_of: day, time: T });
          const srcDocs = off.sources.map(u => docOf(u));
          // 날짜만 물은 질문은 학교 학사일정 쪽이 출처일 수 있다. 공지가 아니므로 게시일을 따지지 않는다
          const isCal = u => /^https:\/\/kau\.ac\.kr\/kaulife\/schedule\.php/.test(u);
          ok(srcDocs.every((d, i) => d || isCal(off.sources[i])), '출처 주소가 자료의 공지와 맞음 ' + day + ' ' + q + ' → ' + off.sources.filter((u, i) => !srcDocs[i]).join(', '));
          const late = srcDocs.filter(d => d && d.date > day).map(d => d.id + ' ' + d.date);
          ok(late.length === 0, '기준일 뒤 글이 출처에 없음 ' + day + ' ' + q + ' → ' + late.join(', '));
          ok(off.answer.length > 10 && /^\d{4}-\d\d-\d\d /.test(off.as_of) && off.as_of.indexOf(day) === 0, '답과 기준일 ' + day + ' ' + q);
        }
      }
      // 엔진을 따로 만드는 설정과 답이 같다(한 날짜, 세 질문만. 엔진을 새로 만드는 데 시간이 든다)
      {
        const day = back(75);
        for (const q of PAST_Q.slice(0, 3)) {
          process.env.KAU_ASOF_SNAPSHOT = '0';
          const off = await core.answerQuestion({ question: q, as_of: day, time: T });
          delete process.env.KAU_ASOF_SNAPSHOT;
          const on = await core.answerQuestion({ question: q, as_of: day, time: T });
          ok(on.answer === off.answer && on.sources.join() === off.sources.join(), '엔진을 따로 만든 답과 같음 ' + day + ' ' + q);
        }
      }
      // 마감 목록 도구도 같다
      {
        const day = back(75);
        const r = await core.listDeadlines({ as_of: day, time: T, within_days: 60, include_upcoming: true, limit: 30 });
        const items = (r && r.results) || [];
        ok(Array.isArray(items) && items.every(x => !(x && x.posted && x.posted > day)), '마감 목록에 기준일 뒤 글이 없음 ' + day + ' (' + items.length + '건)');
      }
    } finally {
      if (prevSnap === undefined) delete process.env.KAU_ASOF_SNAPSHOT; else process.env.KAU_ASOF_SNAPSHOT = prevSnap;
    }
  }

  // 10. 같은 것을 다른 말로 물으면 답한 공지가 같다. 근거를 확인하는 단계가 목록·조건 질문이나 끝말만 바꾼 질문을 막지 않는다.
  //     접수 중인 것이 두 건 이상이면 목록으로 답해 그 단계를 거치지 않으므로, 공식 예시 문장이 접수 중인 공지 한 건으로 답하는 날을 자료에서 골라 본다.
  //     날짜와 공지 번호는 적어 두지 않는다. 마지막 게시일에서 거꾸로 훑어 고른다
  {
    const st = await core.ensureLoaded();
    const A = st.A, last = st.lastDate, docOf = docIndex(st.agent.docs);
    const back = n => A.fromNum(A.dnum(last) - n);
    const openOn = (d, day) => !!d && (d.per || []).some(p => p && p.end && p.end >= day && (!p.start || p.start <= day));
    const noted = r => /^\[확인 안 됨\]/.test(String(r.answer));
    const BASE = '일반공지에서 현재 신청 가능한 교내 공모전 알려줘';
    const oneDays = [];
    for (let n = 0; n <= 240 && oneDays.length < 2; n += 2) {
      const day = back(n);
      const r = await core.answerQuestion({ question: BASE, as_of: day, time: T });
      // 접수 중인 것이 없어 가장 가까운 공지를 덧붙인 날은 뺀다
      if (r.kind === 'found' && r.sources.length === 1 && !/찾지 못했/.test(r.answer) && openOn(docOf(r.sources[0]), day) && !oneDays.some(x => x.src === r.sources[0])) oneDays.push({ day, src: r.sources[0] });
    }
    ok(oneDays.length >= 1, '공식 예시 문장이 접수 중인 공지 한 건으로 답하는 날이 있음 (' + oneDays.map(x => x.day).join(', ') + ')');
    // 조건을 말하는 꼴, 군말, 함께 물은 항목만 바꾼 문장들
    const LIST_SHAPES = [
      '교내 공모전 현재 모집중 목록',
      '교내 공모전 중에 아직 신청 되는 거 알려줘',
      '교내 공모전, 지금 신청서 낼 수 있는 것만 알려줘',
      '지금 지원서 낼 수 있는 교내 공모전 알려줘',
      '교내 공모전 지금 신청 가능한지 알려줘',
      '일반공지에서 지금 접수 중인 교내 공모전 있는지 알려줘',
      '우리 학교 기관이 주최하는 공모전 중에 아직 신청 되는 거 알려줘',
      '일반공지에서 현재 신청 가능한 교내 공모전 제목만 알려줘',
      '일반공지에서 현재 신청 가능한 교내 공모전과 신청 방법 알려줘',
      '일반공지에서 현재 신청 가능한 교내 공모전 링크랑 같이 알려줘',
      '교내 공모전 요즘 참가 신청 받는 곳 있어?',
    ];
    for (const { day, src } of oneDays) {
      for (const q of LIST_SHAPES) {
        const r = await core.answerQuestion({ question: q, as_of: day, time: T });
        ok(r.kind !== 'none' && r.sources.indexOf(src) >= 0 && !noted(r), '한 건뿐인 날의 목록 말투 ' + day + ' ' + q + ' → [' + r.kind + '] ' + r.sources.map(seqOf).join(',') + ' ' + String(r.answer).slice(0, 50));
      }
    }
    // 공식 학점 예시의 끝만 바꾼 질문: 답한 공지와 답의 종류가 같고, 못 찾았다는 말이 새로 붙지 않는다
    const HEAD = '2026학년도 2학기 수강신청은 보통 몇 학점까지 ';
    const base = await core.answerQuestion({ question: HEAD + '가능해?', as_of: D, time: T });
    ok(base.kind === 'found' && base.sources.length >= 1, '학점 예시 문장이 공지를 답함 [' + base.kind + ']');
    for (const tail of ['가능한지 알려줘', '가능한가요?', '가능한지 궁금해', '가능할까?', '되는지 알려줘', '들을 수 있는지 알려줘', '신청할 수 있어?', '가능한지 좀 알려줄래?']) {
      const r = await core.answerQuestion({ question: HEAD + tail, as_of: D, time: T });
      ok(r.kind === base.kind && r.sources[0] === base.sources[0] && noted(r) === noted(base), '학점 예시의 끝말 바꾸기: ' + tail + ' → [' + r.kind + '] ' + r.sources.map(seqOf).join(',') + ' ' + String(r.answer).slice(0, 40));
    }
  }

  // 11. 날짜를 여러 꼴로 적은 조건: 글이 올라온 날, 마감일. 꼴이 달라도 답한 공지가 같다. 문의할 곳을 돌려 물어도 같다.
  {
    const st = await core.ensureLoaded();
    const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
    const srcSet = r => r.sources.map(seqOf).sort().join(',');
    // 올라온 글이 1~4건인 날을 자료에서 고른다
    const byDay = new Map();
    for (const d of st.agent.docs) { if (!d || !d.id || d.kind === 'menu' || d.board !== '일반공지' || !d.date || d.date < '2026-09-01') continue; if (!byDay.has(d.date)) byDay.set(d.date, []); byDay.get(d.date).push(d); }
    const days = [...byDay.entries()].filter(([, v]) => v.length >= 1 && v.length <= 4).map(([k]) => k).sort().slice(-12).filter((_, i) => i % 4 === 0);
    ok(days.length >= 2, '게시일 시험에 쓸 날을 자료에서 찾음 ' + days.join(','));
    for (const day of days) {
      const [, m, d] = day.split('-').map(Number); const asof = addDays(day, 2);
      const want = byDay.get(day).map(x => seqOf(x.url)).sort().join(',');
      for (const q of [m + '월 ' + d + '일에 올라온 일반공지 알려줘', m + '월 ' + d + '일자 일반공지 뭐 올라왔어?', m + '/' + d + '에 등록된 일반공지 목록', '일반공지 중 ' + m + '월 ' + d + '일에 게시된 글 알려줘',
        m + '월 ' + d + '일 날짜로 올라온 일반공지 있어?', m + '월 ' + d + '일에 일반공지에 무슨 글이 올라왔는지 알려줘', m + '.' + d + '. 게시된 일반공지 알려줘']) {
        const r = await core.answerQuestion({ question: q, as_of: asof, time: T });
        ok(srcSet(r) === want, '게시일을 적은 꼴 ' + asof + ' ' + q + ' → ' + srcSet(r) + ' (기대 ' + want + ')');
      }
    }
    // 글이 올라오지 않은 날을 물으면 없다고 답한다. 낱말이 겹치는 다른 날의 공지를 출처로 내지 않는다
    {
      const posted = new Set(byDay.keys());
      const empties = [];
      for (let k = 3; k < 60 && empties.length < 3; k++) { const day = addDays(D, -k); const wd = new Date(day + 'T00:00:00Z').getUTCDay(); if (wd >= 1 && wd <= 5 && !posted.has(day)) empties.push(day); }
      ok(empties.length >= 1, '글이 없는 평일을 자료에서 찾음 ' + empties.join(','));
      for (const day of empties) {
        const [, m, d] = day.split('-').map(Number);
        for (const [q, asof] of [[m + '월 ' + d + '일에 올라온 일반공지 알려줘', addDays(day, 1)], ['어제 올라온 일반공지 알려줘', addDays(day, 1)], [m + '/' + d + '에 등록된 일반공지 목록', addDays(day, 2)]]) {
          const r = await core.answerQuestion({ question: q, as_of: asof, time: T });
          ok(r.sources.length === 0 && /없어요/.test(r.answer), '글이 없는 날의 게시일 질문 ' + asof + ' ' + q + ' → ' + r.sources.map(seqOf).join(',') + ' ' + String(r.answer).slice(0, 40));
        }
      }
    }
    // 목록 질문의 끝을 바꿔도 답한 공지가 같다(답 모양을 부탁한 말, 되묻는 말, 말버릇은 찾는 것을 좁히지 않는다)
    for (const day of ['2026-11-05', '2026-07-20']) {
      const head = '일반공지에서 현재 신청 가능한 외부 공모전';
      const base = await core.answerQuestion({ question: head + ' 알려줘', as_of: day, time: T });
      for (const tail of [' 제목만 알려줘', ' 마감일도 같이 알려줘', ' 이름만 알려줘', ' 있다며?', ' 있다는데 맞아?', ' 어떤 것들이야?', ' 확인하고 싶어', ' 물어봐도 돼?', ' 궁금해서 그래', ' 링크와 함께 알려줘']) {
        const r = await core.answerQuestion({ question: head + tail, as_of: day, time: T });
        ok(srcSet(r) === srcSet(base), '목록 질문의 끝 바꾸기 ' + day + tail + ' → ' + srcSet(r) + ' (기준 ' + srcSet(base) + ')');
      }
    }
    // 대상이 되는지를 물으면 그 주제의 공지에서 답한다(접수 중인 다른 공지나 거절이 아니다)
    // 신분을 적은 줄은 본문 깊숙이 있어 짧은 발췌만 든 공개 자료에는 없을 수 있다. 서버가 읽는 본문 전체 자료일 때만 본다
    if (st.agent.docs.some(d => d && d.fb)) {
      const base = await core.answerQuestion({ question: '2026학년도 2학기 수강신청은 보통 몇 학점까지 가능해?', as_of: D, time: T });
      for (const q of ['2026학년도 2학기에 수료생도 수강신청 할 수 있어?', '2026학년도 2학기 재수강 과목도 수강신청 할 수 있어?', '2026학년도 2학기 휴학생도 수강신청 할 수 있어?']) {
        const r = await core.answerQuestion({ question: q, as_of: D, time: T });
        ok(r.kind === 'found' && r.sources[0] === base.sources[0], '대상이 되는지 묻는 꼴: ' + q + ' → [' + r.kind + '] ' + r.sources.map(seqOf).join(',') + ' ' + String(r.answer).slice(0, 40));
      }
    }
    // 마감일을 적은 꼴: 같은 날을 가리키면 답한 공지가 같다
    for (const [asof, m, d] of [['2026-12-15', 12, 18], ['2026-11-25', 11, 29], ['2026-09-08', 9, 11]]) {
      const base = await core.answerQuestion({ question: m + '월 ' + d + '일에 마감되는 공모전 알려줘', as_of: asof, time: T });
      for (const q of [m + '월 ' + d + '일이 접수 마지막 날인 공모전 있어?', m + '월 ' + d + '일에 접수가 끝나는 공모전 알려줘', '마감일이 ' + m + '월 ' + d + '일인 공모전 알려줘', m + '/' + d + ' 마감 공모전 목록',
        m + '월 ' + d + '일부로 신청이 닫히는 공모전 뭐 있어?', '공모전 중에 ' + m + '월 ' + d + '일까지만 받는 거 알려줘']) {
        const r = await core.answerQuestion({ question: q, as_of: asof, time: T });
        ok(srcSet(r) === srcSet(base), '마감일을 적은 꼴 ' + asof + ' ' + q + ' → ' + srcSet(r) + ' (기준 ' + srcSet(base) + ')');
      }
    }
    // 문의할 곳을 돌려 물은 말: 문의처를 물은 것과 같은 공지를 답하고 값(전화나 메일)이 같다
    const withContact = st.agent.docs.filter(x => x && x.id && x.date >= '2026-09-01' && x.board === '일반공지' && /(?:^|\n)[^\n]{0,6}문의(?:처|사항)?\s*[:：][^\n]*0\d{1,2}-\d{3,4}-\d{4}/.test(String(x.body || ''))).slice(-9).filter((_, i) => i % 3 === 0);
    const telOf = t => (String(t).match(/0\d{1,2}\s*-\s*\d{3,4}\s*-\s*\d{4}/g) || []).map(x => x.replace(/\s/g, '')).sort().join(',');
    for (const x of withContact) {
      const title = String(x.title).replace(/\[[^\]]*\]/g, ' ').replace(/\([^)]*\)/g, ' ').replace(/[「」『』<>‘’“”"']/g, ' ').replace(/\s+/g, ' ').trim();
      const base = await core.answerQuestion({ question: title + ' 문의처 알려줘', as_of: x.date, time: '18:00' });
      for (const tail of [' 담당자한테 직접 물어보고 싶은데 연락할 방법 있어?', ' 질문은 어디에 하면 돼?', ' 물어볼 데가 어디야?', ' 관련 문의하려면 어디로 연락해야 해?']) {
        const r = await core.answerQuestion({ question: title + tail, as_of: x.date, time: '18:00' });
        ok(r.sources[0] === base.sources[0] && telOf(r.answer) === telOf(base.answer), '문의할 곳을 돌려 물음: ' + title.slice(0, 24) + tail + ' → ' + r.sources.map(seqOf).join(',') + ' ' + telOf(r.answer) + ' (기준 ' + telOf(base.answer) + ')');
      }
    }
  }

  if (fails.length) console.log('실패:\n - ' + fails.slice(0, 30).join('\n - '));
  console.log('SUMMARY ask_api_test pass=' + pass + ' fail=' + fail + ' xfail=0 xpass=0');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('시험 실행 중 예외:', e && e.stack || e); process.exit(1); });

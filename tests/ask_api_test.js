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
        ok(r.json.sources.length <= 5, 'sources는 5개 이하 ' + q);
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
  // 마감 조건, 게시일, 날짜가 아닌 수, 없는 날짜는 기준 날짜가 아니다
  for (const q of ['10월 1일까지 신청 가능한 공모전 알려줘', '10월 1일에 올라온 공지 알려줘', '성적 기준이 어떻게 돼?', '평점 3.5 기준으로 장학금 받을 수 있어?',
    '수업일수 2/3 기준으로 출석 인정돼?', '2월 30일 기준 공모전 알려줘', '오늘 기준 신청 가능한 공모전', '2026학년도 2학기 기준으로 수강신청 최대 학점', '오늘 10월 1일까지 마감인 공모전 알려줘', '2026년 10월 1일 기준',
    '성적 4.5 기준으로 환산해줘', '버전 1.10 기준 안내 알려줘', '11.3 기준 신청 가능한 장학금']) {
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

  if (fails.length) console.log('실패:\n - ' + fails.slice(0, 30).join('\n - '));
  console.log('SUMMARY ask_api_test pass=' + pass + ' fail=' + fail + ' xfail=0 xpass=0');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('시험 실행 중 예외:', e && e.stack || e); process.exit(1); });

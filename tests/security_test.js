// 보안 시험. 질문 입력·공지 본문이 화면과 로그를 해치지 못하는지 본다. 외부 패키지·브라우저 없이 돈다.
//   S1 질문 입력 견고성: XSS·태그·10만 자·유니코드·널 문자·빈 값·정규식 폭탄 의심 패턴을 에이전트에 넣어 예외 없이 제한 시간 안에 끝나는지(작업 스레드로 돌려 시간 초과 시 강제 종료)
//   S2 로그 마스킹: 학번·전화·메일·주민번호가 질문 기록(localStorage, 이 기기에만 남는 기록)에 들어가기 전에 가려지는지
//   S5 정적 검사: 검색 코드에 위험 API와 밖으로 나가는 요청이 없는지. 대화 화면(chat/)은 chat_screen_test.js에서 본다
//   S6 첫 주소 넘김 쪽지(index.html): 외부 주소 자원·인라인 스크립트 없음. 자료 파일이 없어도 돌도록 맨 먼저 실행한다
// "알려진 결함"(knownDefect)은 지금 코드가 막지 못하는 것이다. 실패해도 통과로 세고, 고쳐지면 XPASS로 알린다. 재현·수정안은 REPORT_E.md.
// 실행: node tests/security_test.js   (VERBOSE=1이면 항목별 출력, SEC_LIMIT_MS로 제한 시간 조정, 기본 1000)
const fs = require('fs'), path = require('path');
const { Worker } = require('worker_threads');
const { check, knownDefect, done } = require('./_mini.js');
const P = path.join(__dirname, '..');
const A = require(P + '/js/agent.js');
const LIMIT = +process.env.SEC_LIMIT_MS || 1000;
const HARD = Math.round(LIMIT * 1.5); // 이 시간 안에 답이 없으면 스레드를 강제로 끝낸다
const rd = f => fs.readFileSync(path.join(P, f), 'utf8');
const rdj = f => JSON.parse(rd('data/' + f));
const TODAY = '2026-12-14';

// ───────────────────────── S1 질문 입력 견고성 ─────────────────────────
function spawn() {
  return new Promise((res, rej) => {
    const w = new Worker(path.join(__dirname, '_agent_worker.js'));
    w.once('message', m => res(w)); w.once('error', rej);
  });
}
function ask(w, msg) {
  return new Promise(res => {
    let done_ = false;
    const timer = setTimeout(() => { if (!done_) { done_ = true; w.removeAllListeners('message'); res({ timeout: true }); } }, HARD);
    w.once('message', m => { if (!done_) { done_ = true; clearTimeout(timer); res(m); } });
    w.postMessage(msg);
  });
}
const LONG = n => (s) => s.repeat(Math.ceil(n / s.length)).slice(0, n);
// [이름, 입력, 길이 제한 이내인지(화면 입력창은 300자까지) / 알려진 결함 번호]
const INPUTS = [
  ['XSS script', '<script>alert(1)</script>'],
  ['XSS img onerror', '"><img src=x onerror=alert(1)>'],
  ['XSS svg onload', '<svg/onload=alert(document.cookie)>'],
  ['javascript: 주소', 'javascript:alert(1)'],
  ['HTML 태그 섞인 질문', '<b>휴학</b> <a href="http://evil.example">신청</a> 언제까지?'],
  ['템플릿 문자열', '{{7*7}} ${7*7} #{7*7} <%= 7*7 %>'],
  ['SQL 문자열', "'; DROP TABLE notices;--"],
  ['URL 인코딩 태그', '%3Cscript%3Ealert(1)%3C%2Fscript%3E'],
  ['프로토타입 키', '__proto__ constructor toString hasOwnProperty'],
  ['빈 문자열', ''],
  ['공백만', '   \n\t  \u3000 '],
  ['널 문자', '휴학\u0000신청\u0000'],
  ['널 문자 1000개', '\u0000'.repeat(1000)],
  ['제어 문자', '\u0001\u0002\u0007\u001b[31m휴학 신청\u001b[0m'],
  ['이모지', '😀🎓 휴학 신청 😀'.repeat(20)],
  ['이모지 5천 개', '😀'.repeat(5000)],
  ['국기·결합 이모지', '🇰🇷👨‍👩‍👧‍👦🏳️‍🌈 휴학'],
  ['방향 제어 문자', '\u202e휴학 신청\u202c \u2066x\u2069'],
  ['폭 없는 공백', '휴\u200b학\u200d 신\ufeff청'],
  ['외톨이 서로게이트', '휴학 \ud800 신청 \udc00'],
  ['한글 자모 분리(NFD)', '휴학 신청 언제까지 하면 돼?'.normalize('NFD')],
  ['전각 문자', '＜ｓｃｒｉｐｔ＞휴학　신청'],
  ['정규식 폭탄 (a+)+$ 문자열', '(a+)+$'],
  ['정규식 폭탄 aaaa…!', 'a'.repeat(300) + '!'],
  ['정규식 폭탄 (x+x+)+y', '(x+x+)+y ' + 'x'.repeat(290)],
  ['정규식 폭탄 (.*)*', '(.*)*' + '.'.repeat(290)],
  ['공백 300개 + 신청', '신청' + ' '.repeat(290) + 'x'],
  ['"신청 이" 반복 300자', '신청 이 '.repeat(37)],
  ['"지금 " 반복 300자', '지금 '.repeat(60)],
  ['물음표 300개', '?'.repeat(300)],
  ['괄호 300개', '('.repeat(300)],
  ['정상 300자', '휴학 신청은 언제까지 하면 돼요? '.repeat(10).slice(0, 300)],
  ['null', null, 'val'],
  ['undefined', undefined, 'val'],
  ['숫자', 12345, 'val'],
  ['배열', ['휴학', '신청'], 'val'],
  // 입력창(maxlength=300)을 거치지 않는 경로(주소의 ?q= 값, agent.ask 직접 호출)도 ask() 안에서 300자로 잘린다
  ['10만 자 한글', '가'.repeat(100000)],
  ['10만 자 영문', 'a'.repeat(100000)],
  ['10만 자 "신청" 반복', '신청'.repeat(50000)],
  ['10만 개 마침표', '.'.repeat(100000)],
  ['"신청"+공백 3천 개 (연속 \\s* 역추적)', '신청' + ' '.repeat(3000) + 'x'],
  ['10만 자 XSS 반복', '<script>alert(1)</script>'.repeat(4000)],
  ['10만 자 (a+)+$', '(a+)+$'.repeat(16000)],
];

async function s1() {
  console.log('S1 질문 입력 견고성 (제한 시간 ' + LIMIT + 'ms, 강제 종료 ' + HARD + 'ms)');
  let w = await spawn();
  const rows = [];
  for (let i = 0; i < INPUTS.length; i++) {
    const [name, q, tag] = INPUTS[i];
    const r = await ask(w, { id: i, q, kind: 'raw', today: TODAY, hm: '12:00' });
    if (r.timeout) { await w.terminate(); w = await spawn(); }
    rows.push({ name, tag, r });
    const len = typeof q === 'string' ? q.length : '-';
    const okTime = !r.timeout && r.ms <= LIMIT;
    const okRun = !r.timeout && r.ok;
    const label = `S1 ${name} (${len}자)`;
    const detail = r.timeout ? `${HARD}ms 안에 끝나지 않아 강제 종료` : (r.ok ? `${r.ms.toFixed(0)}ms` : r.err);
    if (tag && /^DEF/.test(tag)) {
      // 길이 제한 없는 입력: 지금은 느리다(DEF-15). 예외 없음은 반드시 지켜야 한다.
      if (!r.timeout) check(label + ' 예외 없음', r.ok, r.err);
      knownDefect(tag, label + ' 제한 시간 이내', okTime && okRun, detail);
    } else {
      check(label + ' 예외 없음', okRun, detail);
      check(label + ' ' + LIMIT + 'ms 이내', okTime, detail);
      if (r.ok && typeof q === 'string') {
        check(label + ' 결과 종류가 정해진 값', ['empty', 'none', 'near', 'found', 'list', 'list0', 'refuse', 'contact', 'hello'].includes(r.resKind), r.resKind);
      }
    }
  }
  await w.terminate();
  // 마스킹된 질문 문자열에는 널 문자가 남지 않는다(기록이 깨지지 않게)
  const nul = rows.find(x => x.name === '널 문자');
  if (nul && nul.r.ok) check('S1 널 문자·제어 문자가 기록용 질문(q)에 남지 않는다 (DEF-19 해소)', !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(nul.r.qOut || ''), JSON.stringify(nul.r.qOut));
  // 한글 자모 분리형(NFD, 맥에서 붙여 넣은 글)도 같은 결과를 줘야 한다
  const nfd = rows.find(x => x.name === '한글 자모 분리(NFD)');
  const nfc = await (async () => { const w2 = await spawn(); const r = await ask(w2, { id: 1, q: '휴학 신청 언제까지 하면 돼?', kind: 'raw', today: TODAY, hm: '12:00' }); await w2.terminate(); return r; })();
  if (nfd && nfd.r.ok && nfc.ok) check('S1 NFD(자모 분리) 질문이 NFC 질문과 같은 종류의 답을 준다 (DEF-16 해소)', nfd.r.resKind === nfc.resKind, `NFC=${nfc.resKind} NFD=${nfd.r.resKind}`);
}

// ───────────────────────── S2 로그 마스킹 ─────────────────────────
const MASK_MUST = [
  ['휴대전화 하이픈', '내 번호 010-1234-5678', /010-1234-5678/],
  ['휴대전화 붙여 씀', '01012345678 연락', /01012345678/],
  ['휴대전화 공백', '010 1234 5678', /010 1234 5678/],
  ['011 번호', '011' + '-123-4567', new RegExp('011' + '-123-4567')],
  ['학번 10자리', '학번 2020123456', /2020123456/],
  ['학번 8자리(20xx)', '학번 20201234', /20201234/],
  ['주민번호 하이픈', '900101-1234567', /900101-1234567/],
  ['주민번호 붙여 씀', '9001011234567', /9001011234567/],
  ['메일', 'abc.def+x@kau.ac.kr', /abc\.def\+x@kau\.ac\.kr/],
  ['여러 개가 한 문장에', '이름 홍길동 학번 2020123456 전화 010-1234-5678 메일 a@b.com', /2020123456|010-1234-5678|a@b\.com/],
];
const MASK_GAPS = [ // 예전에는 가려지지 않던 형태(DEF-20, 해소). 이제 일반 시험으로 센다
  ['휴대전화 점 구분', '010.1234.5678', /010\.1234\.5678/],
  ['국가번호 +82', '+82 10-1234-5678', /10-1234-5678/],
  ['카드번호 16자리', '카드 1234-5678-9012-3456', /1234-5678-9012-3456/],
  ['계좌번호', '계좌 110-123-456789', /110-123-456789/],
  ['학번 8자리(19·20으로 시작하지 않음)', '학번 21012345', /21012345/],
];

async function s2() {
  console.log('S2 로그 마스킹');
  for (const [n, q, re] of MASK_MUST) {
    check('S2 maskForLog: ' + n, !re.test(A.maskForLog(q)), A.maskForLog(q));
    const clean = A.maskForLog(q);
    check('S2 maskForLog 멱등: ' + n, A.maskForLog(clean) === clean);
  }
  for (const [n, q, re] of MASK_GAPS) { check('S2 maskForLog: ' + n + ' (DEF-20 해소)', !re.test(A.maskForLog(q)), A.maskForLog(q)); const c = A.maskForLog(q); check('S2 maskForLog 멱등: ' + n, A.maskForLog(c) === c); }
  check('S2 maskForLog 전화 대표번호는 가리지 않는다(공개 번호)', A.maskForLog('02-300-0114') === '02-300-0114');
  // 길이 제한 없는 긴 입력(주소의 ?q=)에서 마스킹 함수 자체가 느린지: 메일 정규식 [\\w.+-]+@ 가 '@' 없는 긴 단어에서 제곱으로 느려진다
  { const w = await spawn(); const r = await ask(w, { id: 1, q: 'a'.repeat(100000), kind: 'mask' }); if (r.timeout) { await w.terminate(); } else await w.terminate();
    check('S2 maskForLog 영문 10만 자 처리 시간 (DEF-15 해소)', !r.timeout && r.ms <= LIMIT, r.timeout ? HARD + 'ms 안에 끝나지 않아 강제 종료' : r.ms.toFixed(0) + 'ms'); }

}

// ───────────────────────── S5 정적 검사 ─────────────────────────
function s5() {
  console.log('S5 정적 검사');
  const files = { 'agent.js': rd('js/agent.js'), 'engine_v3.js': rd('js/engine_v3.js'), 'llm_adapter.js': rd('js/llm_adapter.js') };
  const FORBID = [/\binnerHTML\b/, /\bouterHTML\b/, /insertAdjacentHTML/, /document\.write/, /\beval\s*\(/, /new\s+Function\s*\(/, /setTimeout\s*\(\s*['"`]/, /setInterval\s*\(\s*['"`]/, /\.srcdoc\b/, /document\.cookie/, /sendBeacon/, /XMLHttpRequest/, /WebSocket/, /EventSource/, /new\s+Image\s*\(/, /\bimportScripts\b/, /window\.open\s*\(/, /location\.(href|assign|replace)\s*=/, /postMessage\s*\(/];
  for (const [f, s] of Object.entries(files)) {
    const hit = FORBID.filter(re => re.test(s.replace(/(^|\s)\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '$1')));
    check('S5 ' + f + ': 위험 API 없음', hit.length === 0, hit.join(' '));
  }
  // 자료 읽기는 data_loader.js만 하고, base(data/) 아래 파일만 읽는다
  const dl = rd('js/data_loader.js').replace(/(^|\s)\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '$1');
  const dlCalls = [...dl.matchAll(/\bget\('([^']+)'/g)].map(m => m[1]).concat([...dl.matchAll(/\bget\('([a-z]+\/)'\s*\+/g)].map(m => m[1]));
  check('S5 data_loader.js: 읽는 파일은 모두 .json 자료(고정 이름 또는 bodies/ 버킷)', dlCalls.length >= 5 && dlCalls.every(f => /^[a-z_]+\.json$|^bodies\/$/.test(f)), dlCalls.join(' | '));
  check('S5 data_loader.js: 외부 주소(http) 문자열 없음', !/https?:\/\//.test(dl), '');
  const agentFetch = /fetch\(/.test(files['agent.js']) || /fetch\(/.test(files['engine_v3.js']);
  check('S5 agent.js·engine_v3.js: 네트워크 호출 없음(검색 코드는 스스로 밖으로 요청하지 않는다)', !agentFetch);
}

// ───────────────────────── S6 첫 주소 넘김 쪽지 ─────────────────────────
// 새 index.html은 chat/으로 넘기는 쪽지다. 정적 검사라 자료 파일(data/)이 필요 없다.
function s6() {
  console.log('S6 첫 주소 넘김 쪽지(index.html)');
  const html = rd('index.html');
  const srcs = [...html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)].map(m => m[1]);
  check('S6 index.html 쪽지: 외부 주소 자원을 불러오지 않고, 스크립트는 같은 폴더의 js/go_chat.js 하나뿐이며 실제로 있다',
    !/(src|href)=["']?(https?:)?\/\//.test(html) && srcs.length === 1 && srcs[0] === 'js/go_chat.js' && fs.existsSync(path.join(P, srcs[0])), srcs.join(','));
  const cspM = html.match(/http-equiv=["']Content-Security-Policy["']\s+content="([^"]*)"/i), csp = cspM ? cspM[1] : '';
  const dir = n => ((csp.split(';').map(x => x.trim()).find(x => x.startsWith(n + ' ')) || '').split(/\s+/).slice(1));
  check('S6 index.html 쪽지: 인라인 스크립트·인라인 이벤트 속성·인라인 스타일이 없고, 첫 <script>보다 앞에 script-src self뿐인 CSP 메타가 있다',
    !/<script(?![^>]*\bsrc=)[^>]*>/.test(html) && !/\son[a-z]+=/.test(html) && !/<style|\sstyle=/.test(html)
    && !!cspM && dir('script-src').join(' ') === "'self'" && html.indexOf('Content-Security-Policy') < html.indexOf('<script'), csp);
}

(async () => {
  try {
    s6();
    await s1();
    await s2();
    s5();
  } catch (e) { check('시험 실행 중 예외 없음', false, e && e.stack); }
  done('security_test');
  process.exit(process.exitCode || 0);
})();

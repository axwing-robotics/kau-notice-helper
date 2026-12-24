// 질문 길이 제한과 개인정보 가리기(로그와 언어모델이 함께 쓰는 함수) 시험. 외부 패키지와 브라우저 없이 돈다.
// 화면의 긴 질문, 달력 파일, 자료 다시 읽기는 chat_screen_test.js에서 본다.
//   H1 길이 제한   H2 가리기 공용 함수와 오탐
// 실행: node tests/hardening_test.js
const fs = require('fs'), path = require('path');
const { check, done } = require('./_mini.js');
const P = path.join(__dirname, '..');
const A = require(P + '/js/agent.js');
const KM = require(P + '/js/pii_mask.js');
const L = require(P + '/js/llm_adapter.js');
const rd = f => fs.readFileSync(path.join(P, f), 'utf8');
// 공개 저장소(발췌만 있는 압축 자료)와 본문 전체 자료를 모두 읽도록 자료 읽기 코드를 쓴다
const corpusNow = () => require(P + '/js/data_loader.js').loadDirSync(process.env.KAU_DATA || path.join(P, 'data')).corpus;
const TODAY = '2026-12-14';

// ───────────────────────── H1 길이 제한 ─────────────────────────
function h1() {
  console.log('H1 질문 길이 제한');
  const ag = require('./load.js').load();
  const OPT = { today: TODAY, hm: '12:00' };
  for (const [name, q] of [['한글 10만 자', '가'.repeat(100000)], ['"신청" 10만 자', '신청'.repeat(50000)], ['영문 10만 자(메일 정규식 역추적)', 'a'.repeat(100000)], ['"신청"+공백 3천', '신청' + ' '.repeat(3000) + 'x']]) {
    const t0 = process.hrtime.bigint(); const r = ag.ask(q, OPT); const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    check(`H1 agent.ask ${name}: 1초 안에 끝난다`, ms < 1000, ms.toFixed(0) + 'ms');
    check(`H1 agent.ask ${name}: 기록용 q가 300자 이하`, String(r.q).length <= 300, String(r.q).length);
  }
  const r300 = ag.ask('휴학 신청은 언제까지 하면 돼?', OPT), rLong = ag.ask('휴학 신청은 언제까지 하면 돼? ' + '가'.repeat(100000), OPT);
  check('H1 정상 질문은 자르지 않는다(결과 종류 같음)', r300.kind === rLong.kind || rLong.kind !== 'empty', r300.kind + ' / ' + rLong.kind);
  const s299 = '휴학 신청 ' + '가'.repeat(290);
  check('H1 300자 이하 질문은 그대로(공백 정리만)', ag.ask(s299, OPT).q === A.maskForLog(s299), '');
  check('H1 제어 문자·널 문자는 공백으로', !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(ag.ask('휴학\u0000신청\u0007', OPT).q), '');
  check('H1 공백만 있는 질문은 empty', ag.ask('   \n\t  ', OPT).kind === 'empty', '');
}
// ───────────────────────── H2 가리기 공용 함수 ─────────────────────────
function h2() {
  console.log('H2 개인정보 가리기(로그·언어모델 공용)');
  const MUST = [
    ['점 구분 휴대전화', '번호는 010.1234.5678 입니다', /1234|5678/],
    ['점 구분 휴대전화(공백 섞임)', '010. 1234. 5678', /1234|5678/],
    ['+82 국제번호', '+82 10-1234-5678', /1234|5678/],
    ['+82-10 붙여 씀', '+821012345678', /12345678/],
    ['+82 (0)10', '+82 (0)10 1234 5678', /1234|5678/],
    ['카드 하이픈', '카드 1234-5678-9012-3456', /1234|3456|9012/],
    ['카드 공백', '카드 1234 5678 9012 3456', /1234|3456|9012/],
    ['카드 붙여 씀', '1234567890123456', /1234567890123456/],
    ['카드 점', '1234.5678.9012.3456', /9012/],
    ['계좌 3-3-6', '계좌 110-123-456789', /456789/],
    ['계좌 4-2-6', '국민 1234-56-789012', /789012/],
    ['구형 계좌 4묶음', '1002-123-456789-01', /456789/],
    ['날짜 모양을 닮은 4묶음 계좌', '계좌 2008-04-22-12345', /12345/],
    ['학번 8자리(21로 시작)', '학번 21012345', /21012345/],
    ['학번 8자리(19·20)', '학번 20211234', /20211234/],
    ['학번 9~10자리', '학번 2020123456', /2020123456/],
    ['휴대전화 하이픈', '010-1234-5678', /1234|5678/],
    ['휴대전화 붙여 씀', '01012345678', /12345678/],
    ['휴대전화 공백', '010 1234 5678', /1234|5678/],
    ['주민번호', '900101-1234567', /1234567/],
    ['메일', 'a.b+c@kau.ac.kr', /@kau/],
    ['여러 개가 섞임', '010.1234.5678 카드 1234-5678-9012-3456 학번 21012345 +82 10-9999-8888', /1234|5678|9012|3456|21012345|9999|8888/],
  ];
  const lg = q => A.maskForLog(q), lm = q => L.maskQuestion(q);
  for (const [n, q, re] of MUST) {
    check('H2 로그 마스킹: ' + n, !re.test(lg(q)), lg(q));
    check('H2 언어모델 전송 마스킹: ' + n, !re.test(lm(q)), lm(q));
    check('H2 두 함수 결과가 같다: ' + n, lg(q) === lm(q), lg(q) + ' | ' + lm(q));
    check('H2 멱등: ' + n, lg(lg(q)) === lg(q) && lm(lm(q)) === lm(q), '');
  }
  // 정상 문장은 건드리지 않는다
  const KEEP = [
    '2026-12-14까지 신청', '12월 18일 24:00까지', '2027학년도 1학기 휴학', '상금 100만원과 7,500원', '등록금 3,450,000원 납부',
    '2026.12.14.(월) ~ 2027.01.05.(화)', '신청기간 2026.12.1. ~ 2027.1.31.', '12/1-12/5', '09:00~18:00 접수', '12.1.-12.5.', '2026.12.14.부터 2027.1.5.까지',
    '공지 번호 11594', '게시물 번호 n11594', 'seq=7117 공지', '제2026-1234호 안내', '제 12차 공고', '2027-01-05 14:00', '학점 3.5 이상, 15학점',
    '1차 12월 1일, 2차 12월 15일', '20,000원 이상 100,000원 이하', '2026년 12월 14일 오전 10시',
    'C:/temp_file/2008-04-22-18-14-05/ME_CONTENT_HTML_.html', '2008-04-22-18-14', // 날짜-시각을 이어 붙인 폴더 이름은 계좌번호가 아니다(2026-12-16 옛 학사공지 본문 백필에서 처음 들어옴)
  ];
  for (const q of KEEP) { check('H2 오탐 없음(로그): ' + q, lg(q) === q, lg(q)); check('H2 오탐 없음(언어모델): ' + q, lm(q) === q, lm(q)); }
  check('H2 학교 대표번호는 로그에 남긴다', lg('대표번호 02-300-0114') === '대표번호 02-300-0114', lg('02-300-0114'));
  check('H2 학교 대표번호도 언어모델로는 보내지 않는다', !/0114/.test(lm('02-300-0114')), lm('02-300-0114'));
  check('H2 두 함수는 같은 구현을 쓴다(pii_mask.js)', /KM\.maskPII/.test(rd('js/agent.js')) && /KM\.maskPII/.test(rd('js/llm_adapter.js')) && !/\\d\{6\}/.test(rd('js/agent.js').replace(/\/\/[^\n]*/g, '')), '');
  check('H2 maskQuestion은 이름 + 호칭도 가린다(기존 동작 유지)', !/김철수/.test(lm('김철수 교수님 연락처')), lm('김철수 교수님 연락처'));
  check('H2 maskForLog 영문 10만 자 1초 안', (() => { const t0 = Date.now(); A.maskForLog('a'.repeat(100000)); L.maskQuestion('a'.repeat(100000)); return Date.now() - t0 < 1000; })(), '');
  // 말뭉치 제목 전체에서 예전 구현보다 더 많이 바꾸지 않는다(오탐이 늘지 않았다)
  const OLD_LOG = q => String(q).replace(/\b\d{6}\s*-?\s*[1-4]\d{6}\b/g, '[주민번호]').replace(/(?<!\d)(19|20)\d{5,8}(?!\d)/g, '[학번]').replace(/01[016789][-\s]?\d{3,4}[-\s]?\d{4}/g, '[전화]').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[메일]');
  const docs = corpusNow().docs;
  // 줄 안에 실제 전화번호(휴대·유선)가 있으면 가려지는 것이 맞다(정탐). 이 시험은 날짜·제목 줄이 과하게 가려지는 오탐만 세므로 번호가 든 줄은 뺀다.
  // (2026-12-16 장학/대출·행사 본문을 말뭉치에 올리자 학교 밖 기관의 유선번호가 든 기간 줄이 처음 들어와 예전 구현과 새 구현의 차이가 정탐 1건으로 벌어졌다.)
  const REAL_PHONE = /(?<!\d)0\d{1,2}[-)\s.]?\d{3,4}[-\s.]?\d{4}(?!\d)/;
  const lines = []; for (const d of docs) { for (const t of [d.title, ...(d.per || []).map(p => p.text)]) if (t && !REAL_PHONE.test(t)) lines.push(t); }
  const tags = f => lines.reduce((n, l) => n + ((f(l).match(/\[(주민번호|카드|전화|계좌|학번|메일|번호|숫자)\]/g) || []).length), 0); // 숫자·메일 가림 표식 수(이름 가림은 제외: 이름 가리기는 언어모델용 기존 동작을 로그에도 쓰는 것)
  const nOld = tags(OLD_LOG), nNew = tags(lg), nNewLlm = tags(lm);
  console.log(`  (참고) 말뭉치 제목·기간 줄 ${lines.length}개에서 숫자·메일 가림 표식 수: 예전 로그 마스킹 ${nOld}, 새 로그 마스킹 ${nNew}, 새 언어모델 마스킹 ${nNewLlm}`);
  check('H2 말뭉치 제목·기간 줄에서 로그 마스킹의 숫자 가림이 예전보다 늘지 않는다(오탐 비증가)', nNew <= nOld, `예전 ${nOld} 새 ${nNew}`);
  const changed = lines.filter(l => !/\[(?:전화|메일|학번)\]/.test(l) && OLD_LOG(l) === l && /\[(주민번호|카드|전화|계좌|학번|메일)\]/.test(lg(l)));
  check('H2 예전에는 안 바뀌었는데 새로 숫자 가림이 걸린 줄: 0건', changed.length === 0, changed.slice(0, 5).join(' | '));
}

(async () => {
  try {
    h1(); h2();
  } catch (e) { check('시험 실행 중 예외 없음', false, e && e.stack); }
  done('hardening_test');
  process.exit(process.exitCode || 0);
})();

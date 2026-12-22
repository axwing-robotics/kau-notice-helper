'use strict';
/* 새로 만든 자료로 질문 API가 답을 만드는지 본다(자료를 바꾸기 전 마지막 확인).
 * 답의 내용은 따지지 않고 꼴만 본다: answer는 글자열, sources는 배열, gen_time은 숫자.
 * 쓰는 법: KAU_DATA=<자료 폴더> KAU_CODE_DIR=<코드 폴더> node pipeline/smoke_api.js */
const path = require('path');
const core = require(path.join(__dirname, '..', 'mcp', 'kau_mcp_core.js'));
const QUESTIONS = ['수강신청 기간 알려줘', '지금 신청할 수 있는 장학금 알려줘', '휴학 신청 방법 알려줘'];
(async () => {
  for (const question of QUESTIONS) {
    const r = await core.answerQuestion({ question });
    const ok = r && typeof r.answer === 'string' && r.answer.trim() && Array.isArray(r.sources) && Number.isFinite(r.gen_time);
    if (!ok) { process.stderr.write('답 꼴이 맞지 않음\n'); process.exit(1); }
  }
  const h = await core.healthInfo();
  process.stdout.write(JSON.stringify({ ok: true, notices: h.notices, data_built: h.data_built }) + '\n');
  process.exit(0);
})().catch(e => { process.stderr.write(String((e && e.message) || e) + '\n'); process.exit(1); });

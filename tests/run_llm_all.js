// 언어모델 연결 관련 시험을 한 번에 돌린다(외부 호출 없음). 끝나면 종료 코드 0이면 모두 통과.
//   node tests/run_llm_all.js
const { spawnSync } = require('child_process'); const path = require('path');
const T = __dirname, W = path.join(T, '..', '..', 'worker');
const jobs = [['검증기(적대 사례)', path.join(T, 'llm_gate_test.js'), T], ['클라이언트·가리기·검색 보조', path.join(T, 'llm_client_test.js'), T], ['끝에서 끝까지(모의 서버 8787)', path.join(T, 'llm_e2e_test.js'), T], ['프록시', path.join(W, 'proxy_test.js'), W]];
let bad = 0;
for (const [name, file, cwd] of jobs) {
  const r = spawnSync(process.execPath, [file], { cwd, encoding: 'utf8', timeout: 180000 });
  const m = (r.stdout.match(/통과\s+(\d+)\s*\/\s*(\d+)/g) || []).pop() || '(결과 줄 없음)';
  console.log((r.status === 0 ? 'OK   ' : 'FAIL ') + name + ' : ' + m); if (r.status !== 0) { bad++; console.log((r.stdout + r.stderr).split('\n').filter(l => /^FAIL|Error/.test(l)).slice(0, 8).join('\n')); }
}
process.exitCode = bad ? 1 : 0;

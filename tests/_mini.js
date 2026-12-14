// 새 시험 파일 3종이 함께 쓰는 아주 작은 판정 도우미(외부 패키지 없음).
//   check(이름, 참거짓, 상세)       통과/실패를 센다
//   knownDefect(결함번호, 이름, 참거짓, 상세)  알려진 결함: 실패하면 xfail(통과로 집계), 뜻밖에 통과하면 xpass(결함이 고쳐졌을 수 있다는 알림)
//   done(제목)                      요약 한 줄을 찍고, 실패가 있으면 종료코드 1
const R = { pass: 0, fail: 0, xfail: 0, xpass: 0, notes: [] };
const VERBOSE = process.env.VERBOSE === '1';
function check(name, ok, detail) {
  if (ok) { R.pass++; if (VERBOSE) console.log('  ok    ' + name); }
  else { R.fail++; console.log('  FAIL  ' + name + (detail ? '\n        ' + String(detail).split('\n').join('\n        ') : '')); }
  return !!ok;
}
function knownDefect(id, name, ok, detail) {
  if (ok) { R.xpass++; console.log('  XPASS ' + id + ' ' + name + ' (결함이 고쳐졌을 수 있다. 알려진 결함 표시를 지워라)'); }
  else { R.xfail++; if (VERBOSE) console.log('  xfail ' + id + ' ' + name + (detail ? ' :: ' + detail : '')); R.notes.push(id + ' ' + name + (detail ? ' :: ' + detail : '')); }
  return !!ok;
}
function done(title) {
  console.log(`SUMMARY ${title} pass=${R.pass} fail=${R.fail} xfail=${R.xfail} xpass=${R.xpass}`);
  process.exitCode = R.fail ? 1 : 0;
}
module.exports = { R, check, knownDefect, done };

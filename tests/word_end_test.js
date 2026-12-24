/* 낱말 끝과 학기를 바르게 읽는지: node tests/word_end_test.js
 *  1) '평가, 비교과, 국가근로'의 끝 글자를 조사로 떼지 않는다. '학교가, 장학금과, 메일로'의 끝 글자는 뗀다
 *  2) 색인을 만드는 쪽(pipeline/build_public.py)도 같은 규칙을 쓴다
 *  3) '몇 퍼센트까지야'는 찾을 낱말로 보지 않는다
 *  4) 제목에 학기가 없으면 본문에 한 가지로만 적힌 학기를 쓴다
 */
'use strict';
const path = require('path');
const { execFileSync } = require('child_process');
const KS = require('../js/engine_v3.js');
const { bodyTerm } = require('../pipeline/clean/body_term.js');

let pass = 0;
let fail = 0;
const same = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++;
  else fail++;
  if (!ok) console.log('FAIL', name, '\n   나온 것', JSON.stringify(got), '\n   맞는 것', JSON.stringify(want));
};

// 끝의 '가'가 이름의 일부인 말과 조사인 말
const NOUN = ['평가', '참가', '추가', '국가', '작가', '휴가', '허가', '단가', '전문가', '성적평가', '상대평가', '강의평가', '봉사활동가'];
NOUN.push('비교과', '학기초과', '국가근로', '집중근로', '하이트진로', '릴레이', '에세이', '우리마을');
const PARTICLE = { 학교가: '학교', 동아리가: '동아리', 특허가: '특허', 제휴가: '제휴', 접수가: '접수', 평가가: '평가', 학점인가: '학점인' };
Object.assign(PARTICLE, { 장학금과: '장학금', 장학금이: '장학금', 학교로: '학교', 메일로: '메일', 이메일을: '이메일', 신청으로: '신청' });
const strip = w => w.replace(KS.JOSA, '');
for (const w of NOUN) same(w, strip(w), w);
for (const [w, want] of Object.entries(PARTICLE)) same(w, strip(w), want);

// 파이썬 쪽 규칙이 같은지 한 번에 견준다
const all = NOUN.concat(Object.keys(PARTICLE));
const py = [
  'import importlib.util, json, sys',
  's = importlib.util.spec_from_file_location("b", sys.argv[1])',
  'm = importlib.util.module_from_spec(s)',
  's.loader.exec_module(m)',
  'print(json.dumps([m.stem(w) for w in sys.argv[2:]]))',
].join('\n');
const file = path.join(__dirname, '../pipeline/build_public.py');
same('파이썬과 같은 규칙', JSON.parse(execFileSync('python3', ['-c', py, file, ...all], { encoding: 'utf8' })), all.map(strip));

// 질문에서 찾을 낱말
const doc = (id, title) => ({ id: 'n' + id, seq: id, title, date: '2026-03-03', board: '학사공지', body: '' });
const ix = KS.build([doc(1, '성적평가 방법 개선 안내'), doc(2, '추가 등록 안내'), doc(3, '학부생 창업동아리 신청 안내')], [], {});
const words = q => KS.understand(q, ix).words;
same('성적평가', words('성적평가 방법 알려줘'), ['성적평가']);
same('추가 등록', words('추가 등록 언제까지야?'), ['추가', '등록']);
same('몇 퍼센트까지야', words('A학점 비율이 몇 퍼센트까지야?'), ['a학점', '비율']);
same('몇 프로', words('상대평가 비율은 몇 프로야'), ['상대평가', '비율']);
same('프로그램은 그대로', words('비교과 프로그램 언제 시작해'), ['비교과', '프로그램', '시작']);
same('까지는 낱말이 아님', words('추가 등록 까지'), ['추가', '등록']);

// 본문에 적힌 학기
same('한 학기', bodyTerm('성적평가 방법 개선 안내', '아래와 같이 2026학년도 1학기부터 바뀝니다'), '2026-1');
same('제목에 해가 있음', bodyTerm('2026학년도 성적평가 안내', '2026학년도 1학기부터'), '');
same('제목에 학기가 있음', bodyTerm('1학기 성적평가 안내', '2026학년도 1학기부터'), '');
same('두 학기', bodyTerm('성적평가 안내', '2026학년도 1학기와 2026학년도 2학기에'), '');
same('다른 학년도가 함께', bodyTerm('후기 공모전 안내', '2024학년도 2학기부터 2025학년도 여름방학까지'), '');
same('학기 없음', bodyTerm('도서관 이용 안내', '평일 9시부터 22시까지'), '');

console.log(`SUMMARY word_end_test pass=${pass} fail=${fail} xfail=0 xpass=0`);
process.exit(fail ? 1 : 0);

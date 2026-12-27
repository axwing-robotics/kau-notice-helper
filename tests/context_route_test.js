'use strict';
// Test contextual turns with local examples only. Do not save a previous user question on the server.
const { check, done } = require('./_mini');
const { isFollowUp } = require('../chat/kau-bridge');
const { lessonContext } = require('../mcp/attachment_lookup');
const { openScreen } = require('./_screen');
const stub = { id: 'n81', title: '모형 탐구 교실', body: '기획서 및 활동기록서 제출', att: [{ n: 'Class F.pdf' }] };
const file = (g,n) => ({ name: `Class ${g}.pdf`, url: `https://kau.ac.kr/upfile/2033/03/04/${n}.pdf`, pages: [{page:1, lines:['1 3/8(Tue) Topic: Materials']}] });
const lesson = { id: stub.id, files: [file('F',1),file('D',2)] };
(async () => {
  for (const q of ['그런데 자료는 어디에 올려야 해요?', '어디에 서류를 내면 되나요?', '접수 방법은?', '활동기록서 분량은?', '이 공지 제출 기한은?', '그럼 F반 3월 8일 강의 주제는?'])
    check('주제 유지: ' + q, isFollowUp(q, stub));
  for (const q of ['교환학생 지원서 접수처는 어디야?', '새 로봇 특강은 어디서 신청해?', '다음 주 마감 공지 모아줘', '방학 봉사 신청 일정', '생활관 접수 서류는 어디에 내면 되나요?'])
    check('새 명사가 있을 때 전환: ' + q, !isFollowUp(q, stub));
  check('앞 공지 필요', !isFollowUp('어디에 접수해요?', null));
  const q='탐구 교실 2033년 3월 8일 수업 내용은?', ctx = lessonContext(q, lesson);
  check('날짜와 파일명에서 고른 분반만', !!ctx && ctx.month === 3 && ctx.day===8 && ctx.year===2033 && ctx.choices.join() === 'D,F' && !JSON.stringify(ctx).includes('탐구'));
  check('기간이 두 개이면 합치지 않음', !lessonContext('3월 8일과 3월 10일 주제', lesson));
  check('한 분반은 선택 불필요', !lessonContext(q, {id:stub.id,files:lesson.files.slice(0,1)}));
  const s=await openScreen(); const id=s.run('docAt(0).id');
  const run=(text,d=id)=>s.run(`completeLesson(${JSON.stringify(text)},${JSON.stringify({...ctx,id})},{id:${JSON.stringify(d)}})`);
  check('짧은 답에 날짜만 보완',run('F반이요')==='F반 2033년 3월 8일 수업 주제');
  check('다른 공지로 이동하면 유지하지 않음',run('D반','n0')==='D반');
  check('새 날짜 유지',run('D반 4월 1일은?')==='D반 4월 1일은?');
  check('새 주제 유지',run('D반 수강료는?')==='D반 수강료는?');
  const html=s.run(`searchResult({ids:[0],q:'수업 내용',answer:'분반을 선택해 주세요.',lesson:${JSON.stringify({...ctx,id})}})`);
  check('분반 선택 버튼',html.includes('data-act="try:F반"') && html.includes('data-act="try:D반"'));
  done('context_route_test');
})().catch(e=>{console.error(e.message);process.exitCode=1;});

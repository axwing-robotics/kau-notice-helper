// 12/15 검색·의도 규칙 점검(run_tests.js와 별도). 평가 질문·정답을 쓰지 않고, 규칙이 지켜야 할 성질만 확인한다.
// 실행: node tests/rules_b_test.js
const { A, load, P } = require('./load.js');
const KS = require(P + '/js/engine_v3.js');
const ag = load();
let pass = 0, fail = 0; const bad = [];
const ok = (c, m) => { if (c) pass++; else { fail++; bad.push(m); } };
const ask = q => ag.ask(q, { today: '2026-12-08', hm: '12:00' });

// 1) '기말고사' 속 '말고'는 제외 표현이 아니다. 단어 끝의 '말고(도)'는 여전히 제외 표현
{
  const U = KS.understand('1학기 기말고사 기간 언제야', ag.ix);
  ok(U.neg.length === 0, `기말고사가 제외 표현으로 읽힘: ${U.neg}`);
  ok(U.words.some(w => /기말고사/.test(w)) || U.groups.some(g => g.terms.some(([t]) => /기말/.test(t))), '기말고사가 핵심어에서 빠짐');
  const V = KS.understand('저학년 말고 신청 가능한 프로그램', ag.ix);
  ok(V.neg.includes('저학년'), '말고 앞 단어가 제외어로 안 잡힘');
}
// 2) 시간 의도: '지원받는 거'는 신청 가능 여부 질문이 아니다. '신청 받는'은 맞다
ok(ag.parseQuery('등록금 지원받는 거 봄에 언제 접수해요').time === '', '지원받는 거가 신청 가능 질문으로 읽힘');
ok(ag.parseQuery('신청 받는 공지 있어?').time === 'open', '신청 받는 공지가 열린 질문으로 안 읽힘');
ok(ag.parseQuery('지금 신청 가능한 장학금').time === 'open', '지금 신청 가능한이 열린 질문으로 안 읽힘');
// 3) 내 개인 기록을 묻는 질문은 공지로 답하지 않는다. 절차를 묻는 말은 그대로 검색
for (const q of ['내 성적표 확인해줘', '내 등록금 납부 완료됐는지 확인해줘', '내 기숙사 배정 결과 알려줘', '내 휴학 신청 처리됐는지 상태 알려줘']) ok(ask(q).kind === 'none', `개인 기록 질문이 공지로 답해짐: ${q}`);
for (const q of ['내 성적 어떻게 확인해', '내 장학금 신청 언제까지야', '휴학 신청 방법 알려줘']) ok(!(ask(q).trace || []).some(t => t.t === '개인 기록 질문'), `절차 질문이 개인 기록으로 막힘: ${q}`);
// 4) 속도 최적화(2-gram 후보 거르기)는 결과를 바꾸지 않는다
{
  const qs = ['휴학 신청 언제까지', '장학금 신청', '계절학기 수강신청 안내', '졸업인증 제출', '예비군 신고', '도서관 이용 안내', '기숙사 모집', '교환학생 선발', '창업 동아리 모집', '공모전 참가 신청', '등록금 분할 납부', '복수전공 신청', '학생증 발급', '주차 안내', '해외 봉사 모집'];
  const sig = q => KS.search(q, ag.ix, { k: 20 }).results.map(r => (r.d.id || r.d.url) + ':' + r.s.toFixed(3)).join('|');
  const post = ag.ix.post; const a = qs.map(sig); ag.ix.post = null; const b = qs.map(sig); ag.ix.post = post;
  qs.forEach((q, i) => ok(a[i] === b[i], `후보 거르기가 결과를 바꿈: ${q}`));
}
// 5) 결과·취소를 묻지 않는 신청 질문에서 '결과 발표' 글이 신청 안내 글보다 앞서지 않는다(같은 시리즈의 신청 안내가 후보에 있을 때)
{
  const r = ask('국가근로 신청 어떻게 해'); const top = (r.cards || [])[0];
  ok(!!top && !/(결과|합격자|명단|수상자)/.test(top.title), `신청 질문 1위가 결과 글: ${top && top.title}`);
}
console.log(JSON.stringify({ pass, fail, bad }, null, 1));
process.exitCode = fail ? 1 : 0;

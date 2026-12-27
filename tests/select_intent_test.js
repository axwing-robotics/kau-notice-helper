// 지어낸 공지의 최신판과 이전판, 신청과 수치 요건을 구별한다. 외부 데이터, 네트워크는 필요 없다.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { check, done } = require('./_mini.js');
function doc(seq, date, title, ...lines) {
  const body = lines.join('\n');
  return { id: 'n' + seq, seq, board: '학사공지', code: 's1201', date, title, body, hb: true, dept: '온누리센터', per: [], att: [],
    url: 'https://kau.ac.kr/kaulife/acdnoti.php?mode=read&seq=' + seq };
}
const docs = [
  doc(901, '2031-08-05', '2031-2학기 파랑새 천체관측 교실 참여자 모집',
    '1. 모집대상: 파랑새 천체관측 교실에 관심 있는 학부생 누구나', '2. 수업 장소: 소극장'),
  doc(902, '2031-11-30', '2031-동계 파랑새 천체관측 교실 참여자 모집',
    '1. 신청 대상:', '- 파랑새 천체관측 교실에 관심 있는 재학생', '- 실습에 4회 이상 참여 가능한 분', '2. 수업 장소: 과학관'),
  doc(903, '2031-11-16', '별빛대학 융합과정 실습 안내',
    '1. 대상: 별빛융합과정 실습 예정자', '2. 실습 요건: 전공 27학점 이상 수료자', '3. 문의: 온누리센터'),
  doc(904, '2031-12-04', '별빛대학 별빛융합과정 신청 안내',
    '1. 신청대상: 실습을 희망하는 별빛융합과정 재학생', '2. 신청 방법: 과학관에서 방문 신청', '3. 문의: 온누리센터'),
  doc(905, '2031-10-15', '2032년 3월 산학인증 심사 대상자 명단 공고',
    '1. 심사 기준', '- 산학인증 수료학점 71학점 이상 취득', '2. 협약기업 명단은 붙임 참조'),
  doc(906, '2031-12-10', '2032년 3월 수료확인서 제출 안내',
    '1. 제출 대상자: 산학인증 심사 대상자', '2. 제출 요건: 전공 42학점 이상', '3. 제출 방법: 직접 제출'),
  doc(907, '2032-01-04', '2032-1학기 파랑새 천체관측 교실 참여자 모집', '1. 모집대상: 대학원생', '2. 수업 장소: 도서관'),
  doc(908, '2031-11-22', '2031 은하발명공모전 참여자 모집',
    '1. 대상: 장애인 편의기기 발명에 관심 있는 재학생', '2. 참가 방법: 설계도를 첨부하여 제출'),
  doc(909, '2031-11-10', '해맞이 사진 공모전 최종 본선대회 관람 안내',
    '1. 본선 장소: 학술관 강당', '2. 참가 대상: 학부생'),
];
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kau-select-'));
  try {
    const put = (f, obj) => fs.writeFileSync(path.join(dir, f + '.json'), JSON.stringify(obj));
    put('corpus', { meta: { docs: docs.length, with_body: docs.length, built: '2032-01-05T10:00:00+09:00' }, docs });
    put('alias', {}); put('menus', []); put('contacts', []);
    process.env.KAU_DATA = dir; process.env.KAU_ASOF_SNAPSHOT = '0';
    const core = require('../mcp/kau_mcp_core.js');
    async function verify(tag, question, seq, words, date = '2031-12-23', excluded = []) {
      const r = await core.answerQuestion({ question, as_of: date, time: '10:00' });
      const ok = (r.sources[0] || '').endsWith('seq=' + seq) && words.every(w => r.answer.includes(w)) && !excluded.some(w => r.answer.includes(w));
      check(tag, ok, JSON.stringify(r.sources) + ' ' + r.answer.slice(0, 320));
    }
    await verify('학기 미지정: 같은 항목명이 있는 옛 글보다 최신 안내를 우선', '파랑새 천체관측 교실 모집대상이 누구야?', 902, ['4회 이상']);
    await verify('학기 명시: 그때의 기준을 유지', '2031학년도 2학기 파랑새 천체관측 교실 모집대상은?', 901, ['학부생']);
    await verify('당시 올라온 공지만 사용', '파랑새 천체관측 교실 모집대상이 누구야?', 901, ['학부생'], '2031-09-01');
    await verify('신청 안내에 없는 수치: 값과 주제가 같은 줄에 있는 쪽 선택', '별빛융합과정 실습 요건 학점', 903, ['27학점']);
    await verify('단위를 생략해도 항목명과 조건이 있는 공지를 선택', '별빛융합과정 실습 요건', 903, ['27학점']);
    await verify('절차 질문은 신청 공지 유지', '별빛융합과정 신청 방법은?', 904, ['방문']);
    await verify('수치가 있어도 항목이 다른 안내는 제외', '2032년 3월 산학인증 수료학점 기준', 905, ['71학점']);
    await verify('항목명 띄어쓰기 무관', '산학인증 수료 학점은?', 905, ['71학점']);
    await verify('행사 이름을 우선하고 다른 행사의 장소는 안내하지 않음', '은하발명공모전 본선 장소가 어디야?', 908, ['은하발명공모전'], undefined, ['학술관 강당']);
    await verify('장소가 명시된 행사는 원래대로 안내', '해맞이 사진 공모전 본선 장소가 어디야?', 909, ['학술관 강당']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  done('select_intent_test');
})().catch(e => { console.error(e); process.exitCode = 1; });

// 대회 공지에 묻는 말의 답 시험: 상금, 단계별 일정, 신청이 끝난 뒤 남은 일정
// - 지어낸 공지 몇 건으로 자료 폴더를 만들어 답 엔진 전체를 돌린다. 실제 공지 번호나 정답 문장을 쓰지 않는다.
// 실행: node tests/contest_answer_test.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { check, done } = require('./_mini.js');
const RD = require(path.join(__dirname, '..', 'js', 'reader.js'));
const A = require(path.join(__dirname, '..', 'js', 'agent.js'));

// 1) 상 이름 줄 읽기
{
  const run = lines => RD.prizeRun(lines), text = (lines, q) => { const r = run(lines); return r ? RD.prizeText(r, q || '상금 얼마야') : ''; };
  const T = ['4. 시상내역', '대상 : 시상 규모 1팀 / 팀당 상금 90만원', '최우수상 : 시상 규모 2팀 / 팀당 상금 각 40만원', '합계 : 시상 규모 총 3팀 / 총 170만원', '5. 문의'];
  check('상금: 상 이름 줄과 합계를 한 묶음으로', text(T) === '대상: 시상 규모 1팀, 팀당 상금 90만원 / 최우수상: 시상 규모 2팀, 팀당 상금 각 40만원 / 합계: 시상 규모 총 3팀, 총 170만원', text(T));
  check('상금: 짚은 상만 답한다', text(T, '최우수상은 얼마야') === '최우수상: 시상 규모 2팀, 팀당 상금 각 40만원', text(T, '최우수상은 얼마야'));
  check('상금: 대상 상금을 물으면 대상 줄', text(T, '대상 타면 얼마 줘') === '대상: 시상 규모 1팀, 팀당 상금 90만원', text(T, '대상 타면 얼마 줘'));
  const W = ['대상 : 본교 재학생 및 휴학생', '1등 : 1명 / 상장 및 장학금(60만원)', '2등 : 2명 / 상장 및 장학금(40만원)'];
  check('상금: 신청 대상을 적은 줄은 상이 아니다', run(W).rows.length === 2 && run(W).rows[0].name === '1등', JSON.stringify(run(W)));
  check('상금: 등수로 물어도 그 줄', text(W, '2등 하면 얼마야') === '2등: 2명, 상장 및 장학금(40만원)', text(W, '2등 하면 얼마야'));
  check('상금: 신청 대상뿐인 글에는 없다', run(['대상 : 본교 재학생', '우수 : 별도 안내', '문의 : 가나다팀']) === null);
  const S = ['총 시상금 : 900만원', '금상(1명) : 500만원', '※ 시상 규모는 변경될 수 있음', '은상(2명) : 각 200만원'];
  check('상금: 총액과 사이에 낀 알림 줄', text(S) === '총 시상금: 900만원 / 금상(1명): 500만원 / 은상(2명): 각 200만원 / ※ 시상 규모는 변경될 수 있음', text(S));
  const M = ['대상 : 1팀 / 100만원', '최우수상 : 1팀 / 50만원', '우수상 : 1팀 / 30만원', '장려상 : 1팀 / 30만원', '입선 : 1팀 / 30만원'];
  check('상금: 값이 같은 줄이 셋 이상이면 묶는다', /우수상 외 2개, 각각: 1팀, 30만원$/.test(text(M)), text(M));
}

// 2) 날짜 꼴: 끝나는 날의 해는 시작한 날과 다를 때만 적는다
{
  const t = (start, end, ref) => A.periodText({ start, end }, ref);
  check('기간 꼴: 해가 같으면 한 번만', t('2032-01-14', '2032-01-15', '2031-12-25') === '2032년 1월 14일(수) ~ 1월 15일(목)', t('2032-01-14', '2032-01-15', '2031-12-25'));
  check('기간 꼴: 해가 바뀌면 둘 다', t('2030-12-31', '2031-01-14', '2031-12-25') === '2030년 12월 31일(화) ~ 2031년 1월 14일(화)', t('2030-12-31', '2031-01-14', '2031-12-25'));
  check('기간 꼴: 올해면 적지 않는다', t('2031-03-03', '2031-03-07', '2031-03-01') === '3월 3일(월) ~ 3월 7일(금)', t('2031-03-03', '2031-03-07', '2031-03-01'));
}

// 3) 지어낸 공지로 답 엔진 전체를 돌린다
const per = (role, label, start, end, text, more) => Object.assign({ role, start, end, start_time: null, end_time: null, form: start && end && start !== end ? 'range' : start ? 'single' : 'deadline', text, label, year_inferred: false, src: 'body', conf: 'high', rel: null, open_end: false, lc: true, via: null }, more || {});
const doc = (seq, title, dept, date, lines, pers, board) => { const body = lines.join('\n'); return { id: 'n' + seq, board: board || '일반공지', code: 's1101', seq, title, dept, date, url: 'https://kau.ac.kr/kaulife/notice.php?code=s1101&page=&mode=read&seq=' + seq, hb: true, pin: false, body, bl: body.length, per: pers || [], roll: false, amend: false, att: [] }; };
const ROBOT = doc(90001, '2031 나래 로봇 만들기 대회 개최 안내', '창의융합센터', '2031-11-20', [
  '학생이 직접 만든 로봇을 겨루는 교내 대회를 다음과 같이 개최합니다.', '1. 추진일정', '사전신청 : 2031. 11. 20.(목) ~ 12. 10.(수) 23:59', '참가 신청서 1부 제출',
  '예선 제출 : 2032. 1. 9.(금) 23:59까지', '설계 보고서와 시연 영상 제출', '예선 결과발표 : 2032. 1. 15.(목)', '본선 제출 : 2032. 1. 30.(금) 23:59까지', '본선 및 시상 : 2032. 2. 4.(수)',
  '2. 참가대상 : 본교 학부 재학생', '3. 시상내역', '대상 : 시상 규모 1팀 / 팀당 상금 90만원', '최우수상 : 시상 규모 2팀 / 팀당 상금 각 40만원', '합계 : 시상 규모 총 3팀 / 총 170만원',
  '4. 문의처 : 창의융합센터 02-300-0000'], [
  per('apply', '사전신청', '2031-11-20', '2031-12-10', '사전신청 : 2031. 11. 20.(목) ~ 12. 10.(수) 23:59', { end_time: '23:59' }), per('apply', '예선 제출', null, '2032-01-09', '예선 제출 : 2032. 1. 9.(금) 23:59까지', { end_time: '23:59' }),
  per('result', '예선 결과발표', '2032-01-15', '2032-01-15', '예선 결과발표 : 2032. 1. 15.(목)'), per('apply', '본선 제출', null, '2032-01-30', '본선 제출 : 2032. 1. 30.(금) 23:59까지', { end_time: '23:59' }),
  per('event', '본선 및 시상', '2032-02-04', '2032-02-04', '본선 및 시상 : 2032. 2. 4.(수)')]);
const EXAM = doc(90002, '2031학년도 2학기 기말시험 시행 안내', '교무팀', '2031-11-28', ['기말시험을 다음과 같이 시행합니다.', '1. 시험기간 : 2031. 12. 8.(월) ~ 12. 12.(금)', '2. 시험시간', '주간 1교시 : 09:00 ~ 09:50', '주간 2교시 : 10:00 ~ 10:50', '3. 문의 : 교무팀 02-300-0000'],
  [per('event', '시험기간', '2031-12-08', '2031-12-12', '시험기간 : 2031. 12. 8.(월) ~ 12. 12.(금)')], '학사공지');
const ESSAY = doc(90003, '도서관 독후감 대회 안내', '학술정보팀', '2031-04-02', ['1. 접수기간 : 2031. 4. 1.(화) ~ 5. 16.(금)', '2. 제출내용 : 원고지 20~30매 분량', '3. 시상내역', '대상 : 인원 1명 / 상금 70만원', '우수상 : 인원 3명 / 상금 각 20만원', '4. 문의 : 학술정보팀 02-300-0000'],
  [per('apply', '접수기간', '2031-04-01', '2031-05-16', '접수기간 : 2031. 4. 1.(화) ~ 5. 16.(금)')]);
const OTHER = [['생활관 입사 신청 안내', '생활관', '2031-12-01', '신청기간 : 2031. 12. 1.(월) ~ 12. 5.(금)'], ['등록금 납부 안내', '재무팀', '2031-08-10', '납부기간 : 2031. 8. 25.(월) ~ 8. 29.(금)'], ['현장실습 참여 학생 모집', '현장실습지원센터', '2031-10-02', '모집기간 : 2031. 10. 2.(목) ~ 10. 10.(금)'], ['도서관 휴관 안내', '학술정보팀', '2031-12-20', '휴관일 : 2031. 12. 25.(목)']]
  .map(([t, dept, date, line], i) => doc(90010 + i, t, dept, date, [t, '1. ' + line, '2. 문의 : ' + dept + ' 02-300-0000'], []));

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kau-contest-'));
  const put = (f, x) => fs.writeFileSync(path.join(dir, f), JSON.stringify(x));
  const docs = [ROBOT, EXAM, ESSAY, ...OTHER];
  put('corpus.json', { meta: { built: '2031-12-25T09:00:00+09:00', docs: docs.length, with_body: docs.length }, docs });
  put('alias.json', {}); put('menus.json', []); put('contacts.json', []);
  process.env.KAU_DATA = dir; process.env.KAU_ASOF_SNAPSHOT = '0';
  try {
    const st = await require(path.join(__dirname, '..', 'mcp', 'kau_mcp_core.js')).ensureLoaded();
    const ask = async (q, today) => { const r = await st.KL.ask(q, { today: today || '2031-12-25', hm: '10:00' }); return { ids: (r.sourceIds || []).join(), text: String(r.answer || '').replace(/\s+/g, ' ') }; };
    const has = async (name, q, id, wants, nots, today) => { const r = await ask(q, today); check(name + ': ' + q, r.ids.split(',')[0] === id && wants.every(w => r.text.includes(w)) && (nots || []).every(w => !r.text.includes(w)), r.ids + ' ' + r.text.slice(0, 420)); };
    await has('상금', '로봇 만들기 대회 상금 얼마야', ROBOT.id, ['[시상 내역] 대상: 시상 규모 1팀, 팀당 상금 90만원 / 최우수상'], []);
    await has('상금', '로봇 만들기 대회 우승하면 얼마 받아', ROBOT.id, ['90만원'], []);
    await has('함께 물은 것도 답한다', '독후감 대회 대상 상금은 얼마고 원고지 몇 매 써야 해', ESSAY.id, ['상금 70만원', '20~30매'], []);
    await has('단계', '로봇 만들기 대회 예선 결과 언제 나와', ROBOT.id, ['1월 15일'], []);
    await has('발표와 제출을 구분', '로봇 만들기 대회 예선 발표일', ROBOT.id, ['1월 15일'], ['예선 제출: 2032년 1월 9일']);
    await has('단계', '로봇 만들기 대회 예선 제출 마감 언제야', ROBOT.id, ['1월 9일'], []);
    await has('단계', '로봇 만들기 대회 본선 언제야', ROBOT.id, ['2월 4일'], []);
    await has('남은 일정', '로봇 만들기 대회 지금 신청할 수 있어', ROBOT.id, ['신청이 마감됐어요', '[남은 일정] 예선 제출 2032년 1월 9일(금) 23:59까지 / 예선 결과발표 2032년 1월 15일(목)', '본선 및 시상 2032년 2월 4일(수)'], []);
    await has('지난 일정은 남은 일정이 아니다', '로봇 만들기 대회 지금 신청할 수 있어', ROBOT.id, ['[남은 일정] 본선 제출 1월 30일(금) 23:59까지'], ['예선 결과발표'], '2032-01-20');
    await has('시간 줄', '기말시험 2교시 몇 시야', EXAM.id, ['10:00'], []);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  done('contest_answer_test');
})().catch(e => { console.error(e); process.exit(1); });

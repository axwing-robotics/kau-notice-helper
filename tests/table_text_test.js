// 표를 옮긴 글 다듬기와 읽기 시험.
// - 되풀이된 표 머리글 줄 빼기(pipeline/clean/table_head.js)
// - 화면이 답 줄을 놓는 차례(chat/notice-text.js)
// 지어낸 짧은 글만 쓴다. 실행: node tests/table_text_test.js
'use strict';
const path = require('path');
const { check, done } = require('./_mini.js');
const { dropHeads } = require(path.join(__dirname, '..', 'pipeline', 'clean', 'table_head.js'));
const { answerRows } = require(path.join(__dirname, '..', 'chat', 'notice-text.js'));

const head = (name, lines, want) => {
  const got = dropHeads(lines.join('\n')).body;
  check('머리글: ' + name, got === want.join('\n'), got);
};
const rows = ['성장형 : 선발규모 6개팀 / 활동장학금 100만원', '도약형 : 선발규모 4개팀 / 활동장학금 200만원'];
head('아래 줄에 칸 이름이 있으면 뺀다', ['1. 선발규모', '구분 | 선발규모 | 활동장학금', ...rows], ['1. 선발규모', ...rows]);
head('이름만 보아도 뜻이 통하는 칸이면 뺀다', ['구분 | 일정 | 비고', '신청기간 : 9. 1.(화) ~ 9. 5.(토)'], ['신청기간 : 9. 1.(화) ~ 9. 5.(토)']);
head('칸 이름이 아래에 없으면 둔다', ['구분 | 신청기간', '신입생 : 9. 1.(화) ~ 9. 5.(토)'], ['구분 | 신청기간', '신입생 : 9. 1.(화) ~ 9. 5.(토)']);
head('날짜, 시각, 장소를 한 줄에 둔 표의 머리글은 둔다', ['일자 | 시간 | 장소', '9. 1.(화) | 10:00 | 강당'], ['일자 | 시간 | 장소', '9. 1.(화) | 10:00 | 강당']);
head('시각이 적힌 줄은 머리글이 아니다', ['10:00 | 공과대학', '문의 : 학과 사무실'], ['10:00 | 공과대학', '문의 : 학과 사무실']);

const first = (q, parts, title) => answerRows(q, parts.map(([tag, text]) => ({ tag, text })), true, '', title).rows[0] || {};
const lab = [['모집기간', '11월 23일(월) ~ 12월 10일(목) (마감 · 1일 지남)'], ['공지 내용', '1일차 12월 14일(월) : 강의동 106호']];
check('차례: 지금 되는지 물으면 신청 기간이 먼저', /12월 10일/.test(first('특강이 12월 14일부터라던데 지금 신청해도 돼?', lab, '특강 신청 안내').v), JSON.stringify(first('특강이 12월 14일부터라던데 지금 신청해도 돼?', lab, '특강 신청 안내')));
const off = [['공휴일 (노동절)', '5월 1일(금)'], ['보강기간', '6. 17.(수) ~ 6. 23.(화)'], ['공지 내용', '노동절 보강일은 6/22(월) 또는 6/23(화) 중에서 고른다']];
const top2 = answerRows('노동절에 쉰 수업은 언제 보충해?', off.map(([tag, text]) => ({ tag, text })), true, '', '보강기간 안내').rows.slice(0, 2).map(r => r.v).join(' / ');
check('차례: 이름표가 없는 줄도 질문 낱말이 들었으면 앞에 둔다', /6\/22/.test(top2), top2);

done('table_text_test');

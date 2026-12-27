/* 학과 사무실: 학교 학과 안내 페이지에서 직접 확인한 것만 적는다. 여기 없는 학과는 다른 부서 번호로 대신하지 않고 학과 홈페이지로 안내한다 */
'use strict';
const officeBook = [
  {
    unit: 'AI자율주행시스템공학과',
    office: '학과 행정실',
    room: '기계관 4층 428호',
    phone: '02-300-0258',
    url: 'http://college.kau.ac.kr/web/pages/gc78561h.do',
    source: '학과 행정실 안내',
  },
];

if (typeof module !== 'undefined' && module.exports) module.exports = officeBook;

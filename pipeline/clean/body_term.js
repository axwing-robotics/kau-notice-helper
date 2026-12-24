/* 제목에 없는 학기를 본문에서 읽기
 *
 * '성적평가 방법 개선 안내'처럼 제목에 해도 학기도 없는 공지는 "2026학년도 1학기 성적평가"로 물으면 그 학기의 글인지 알 수 없다.
 * 본문에 학기가 한 가지로만 적혀 있으면('2026학년도 1학기부터') 그 학기를 돌려준다. 다른 해나 다른 학기가 함께 적혀 있으면 정하지 않는다.
 */
'use strict';

const IN_TITLE = /20\d{2}|\d{2}\s*[-‐]\s*[12](?!\d)|[12]\s*학기|동계|하계|겨울|여름|\d{2}\s*(?:학년도|년도|년)|['’]\d{2}/;
const TERM = /(20\d{2})\s*(?:학년도|년도|년)\s*(?:제\s*)?([12])\s*학기/g;
const YEAR = /(20\d{2})\s*학년도/g;

/** 본문에 한 가지로만 적힌 학기('2026-1'). 정할 수 없으면 '' */
function bodyTerm(title, body) {
  if (IN_TITLE.test(String(title || ''))) return '';
  const text = String(body || '');
  const terms = new Set([...text.matchAll(TERM)].map(m => m[1] + '-' + m[2]));
  if (terms.size !== 1) return '';
  const [term] = terms;
  const sameYear = [...text.matchAll(YEAR)].every(m => m[1] === term.slice(0, 4));
  return sameYear ? term : '';
}

module.exports = { bodyTerm };

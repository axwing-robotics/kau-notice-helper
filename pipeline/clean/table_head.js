/* 되풀이된 표 머리글 줄 빼기
 *
 * 표를 줄로 옮기면(engine/table_lines.py) '구분 | 선발규모 | 활동장학금' 아래에 '성장형 : 선발규모 6개팀 / 활동장학금 100만원'이 온다.
 * 줄마다 칸 이름이 적혀 있으니 머리글은 읽는 사람에게 되풀이다. 신청 기간을 읽을 때는 머리글이 필요하므로 자료를 다 만든 뒤에 뺀다.
 * 칸 이름이 아래 줄에 적혀 있지 않은 머리글('구분 | 신청기간')은 그대로 둔다.
 */
'use strict';

// 행의 이름만 보아도 뜻이 통하는 칸 이름
const PLAIN =
  /^(?:.{0,6}구분|분류|항목|종류|부문|유형|단계|순위|등급|영역|분야|내용|연번|번호|순번|순서|no\.?|비고|참고|참고사항|유의사항|특이사항|기타|기타사항|설명|주요내용|세부내용|상세내용|교육내용|활동내용|안내사항|세부사항|일정|일자|날짜|일시|기간|시간)$/i;
const flat = s => s.replace(/\s+/g, '');
const cells = s => s.split(' | ').map(c => c.trim());
const isHead = s => s.includes(' | ') && s.length <= 200 && !/\d{1,2}\s*[.\/월:]\s*\d/.test(s) && cells(s).every(c => c && c.length <= 34);
const isRow = s => /^[^|]{1,80} :(?:\s|$)/.test(s);

function dropHeads(body) {
  const lines = String(body || '').split('\n');
  let dropped = 0;
  const kept = lines.filter((line, i) => {
    if (!isHead(line)) return true;
    let j = i + 1;
    while (j < lines.length && !lines[j].trim()) j++;
    if (j >= lines.length || !isRow(lines[j])) return true;
    const under = [];
    for (; j < lines.length && under.length < 40 && !isHead(lines[j]); j++) under.push(flat(lines[j]));
    const all = under.join('\n');
    const told = cells(line)
      .slice(1)
      .every(c => PLAIN.test(flat(c)) || all.includes(flat(c)));
    if (told) dropped++;
    return !told;
  });
  return { body: dropped ? kept.join('\n') : body, dropped };
}

module.exports = { dropHeads };

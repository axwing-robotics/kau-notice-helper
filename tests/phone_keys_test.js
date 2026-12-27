// 실행: node tests/phone_keys_test.js. 외부 패키지나 서버 없이 자판의 실제 편집 함수를 검사한다.
'use strict';
const { check, done } = require('./_mini');
const { edit, layouts, shifted } = require('../chat/phone-keys');

function editor(value = '', maxLength = 100) {
  const box = { value, maxLength, selectionStart: value.length, selectionEnd: value.length };
  let active = null;
  const press = key => {
    const change = edit(box, key, active);
    if (change) {
      const { from, end, text } = change;
      box.value = box.value.slice(0, from) + text + box.value.slice(end);
      box.selectionStart = box.selectionEnd = from + text.length;
      active = change.active;
    }
    return box.value;
  };
  return {
    box, press,
    commit() { active = null; },
    type(keys) {
      for (const key of keys) press(key);
      return box.value;
    },
  };
}
const plain = layouts.ko.join('');
check('두벌식 배열', plain === 'ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔㅁㄴㅇㄹㅎㅗㅓㅏㅣㅋㅌㅊㅍㅠㅜㅡ');
check('시프트 쌍자음과 모음', [...plain].map(c => shifted[c] || c).join('') === 'ㅃㅉㄸㄲㅆㅛㅕㅑㅒㅖㅁㄴㅇㄹㅎㅗㅓㅏㅣㅋㅌㅊㅍㅠㅜㅡ');
check('영문과 숫자', layouts.en.join('') === 'qwertyuiopasdfghjklzxcvbnm' && layouts.num[0] === '1234567890');
for (const [input, text] of [
  ['ㅎㅏㄴㄱㅡㄹ', '한글'], ['ㄲㅗㅊㅇㅣ', '꽃이'], ['ㄱㅗㅏㅈㅔ 123', '과제 123'], ['ㄱㅏㄴㅏ', '가나'],
  ['ㄱㅏㅂㅅㅣ', '갑시'], ['ㅇㅣㄹㄱㅓ', '일거'], ['ㅇㅣㄹㄱㅇㅓ', '읽어'], ['ㅂㅏㄹㄱㅏ', '발가'], ['ㅗㅏ', 'ㅘ'], ['ㄱㅏㄸㅏ', '가따'],
  ['ㅇㅗㅐ ㄷㅗㅐ', '왜 돼'], ['ㅇㅏㄴㄴㅕㅇ ABC', '안녕 ABC'], ['ㅎㅜㅣㅅㅜ', '휘수'],
]) check(input + ' 조합', editor().type(input) === text, editor().type(input));

// 초성 19개, 중성 21개, 종성 28개를 실제 두벌식 키 순서로 모두 만든다.
const vowels = 'ㅏ ㅐ ㅑ ㅒ ㅓ ㅔ ㅕ ㅖ ㅗ ㅗㅏ ㅗㅐ ㅗㅣ ㅛ ㅜ ㅜㅓ ㅜㅔ ㅜㅣ ㅠ ㅡ ㅡㅣ ㅣ'.split(' ');
const tails = ' ㄱ ㄲ ㄱㅅ ㄴ ㄴㅈ ㄴㅎ ㄷ ㄹ ㄹㄱ ㄹㅁ ㄹㅂ ㄹㅅ ㄹㅌ ㄹㅍ ㄹㅎ ㅁ ㅂ ㅂㅅ ㅅ ㅆ ㅇ ㅈ ㅊ ㅋ ㅌ ㅍ ㅎ'.split(' ');
let code = 0xac00;
const wrong = [], undo = [];
for (const a of 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ') {
  for (const b of vowels) for (const c of tails) {
    const keys = a + b + c, box = editor();
    const word = String.fromCharCode(code++);
    if (box.type(keys) !== word) wrong.push(word);
    for (let i = keys.length - 1; i >= 0; i--) {
      if (box.press('erase') !== editor().type(keys.slice(0, i))) undo.push(word);
    }
  }
}
check('완성형 11,172자 전체 조합', code === 0xd7a4 && !wrong.length, wrong.slice(0, 5));
check('복모음과 겹받침을 한 획씩 지우기', !undo.length, undo.slice(0, 5));
const select = editor('앞교체뒤');
select.box.selectionStart = 1;
select.box.selectionEnd = 3;
check('선택 영역을 새 한글로 교체', select.type('ㅈㅜㅇ') === '앞중뒤');
select.box.selectionStart = select.box.selectionEnd = 1;
check('커서를 옮기면 앞 글자를 바꾸지 않음', select.type('ㅏ') === '앞ㅏ중뒤');
const limit = editor('', 1);
check('최대 길이 안에서 조합 갱신 허용', limit.type('ㄱㅏㄴ') === '간');
check('최대 길이 초과 시 글자가 쪼개지지 않음', limit.press('ㅏ') === '간');
check('이미 제한에 닿아도 지울 수 있음', limit.press('erase') === '가');
const mixed = editor();
mixed.type('ㄱㅏㄴ');
mixed.commit();
check('물리 키보드로 확정한 글자를 다시 조합하지 않음', mixed.press('ㅏ') === '간ㅏ');
check('결합 문자 지우기', editor('AB\u0301').press('erase') === 'A');
check('빈 입력칸 지우기', editor().press('erase') === '');
const deleteSelection = editor('가나다라');
deleteSelection.box.selectionStart = 1;
deleteSelection.box.selectionEnd = 3;
check('선택한 범위만 지우기', deleteSelection.press('erase') === '가라');
done('phone_keys_test');

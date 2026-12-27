'use strict';
const assert = require('node:assert/strict');
const { titleSpelling } = require('../chat/kau-bridge.js');
function sample(ambiguous, direct) {
  const docs = [{ id: 'n3', title: 'NX Lantern Festival', date: '2031-03-02' }];
  const alias = { n3: 'NX Lantern Festival / NX 랜턴즈 접수', n4: 'NX Landing / NX 랜턴즈 모집' };
  if (ambiguous) docs.push({ id: 'n4', title: 'NX Landing', date: '2031-04-02' });
  if (direct) docs.push({ id: 'n5', title: '새 랜턴즈 전시', date: '2031-03-04' });
  return {corpus: {docs}, alias};
}
const data = sample();
const convert = (text, d = data, today = '2031-05-01') => titleSpelling(text, d, today);
assert.equal(convert('NX 랜턴즈 일정'), 'NX Lantern 일정');
assert.equal(convert('랜턴즈의 위치'), 'Lantern의 위치');
assert.equal(convert('ZT 랜턴즈 일정'), 'ZT 랜턴즈 일정');
assert.equal(convert('랜턴즈', data, '2031-01-01'), '랜턴즈');
assert.equal(convert('랜턴즈', sample(true)), '랜턴즈');
assert.equal(convert('랜턴즈', sample(false,true)), '랜턴즈');
assert.equal(convert('랜턴즈', sample(true), '2031-03-05'), 'Lantern');
assert.equal(convert('다른랜턴즈'), '다른랜턴즈');
assert.equal(convert('랜턴즈', null), '랜턴즈');
console.log('title spelling: 9 assertions passed');

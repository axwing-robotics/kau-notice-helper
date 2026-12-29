// 두 공지 비교 시험. 고르지 않은 공지를 미리 채우지 않고, 이름으로 찾거나 저장한 공지에서 골라 견주는가
// 실행: node tests/compare_pick_test.js
'use strict';
const { check, done } = require('./_mini');
const { openScreen } = require('./_screen');
const count = (html, part) => html.split(part).length - 1;

(async () => {
  const s = await openScreen({ search: '?asof=2026-12-24&hm=20:00' });
  const { run } = s;
  const picks = html => [...html.matchAll(/data-act="put:(\d+)"/g)].map(m => +m[1]);
  let html = await s.open('compare');
  check('빈 칸 두 개로 시작한다', count(html, 'data-act="seek"') === 2 && !/data-act="drop:|class="values"/.test(html));
  check(
    '저장한 공지가 없으면 찾아서 고르라고 알린다',
    s.text().includes('저장한 공지가 없어요') && html.includes('class="lookup pickfind"') && !picks(html).length,
  );

  const [a, b, c] = run('archive.filter(j => docAt(j).body).slice(0, 3)');
  run(`for (const j of [${a}, ${b}, ${c}]) saved.add(j)`);
  check('저장한 공지는 나중에 저장한 것부터', picks(s.html()).join() === [c, b, a].join() && s.text().includes('저장한 공지'));

  run(`pickWord = '신청'`);
  const found = run(`sortFind(filtered(archive, '신청'), 'new').slice(0, 20)`);
  check('이름으로 찾으면 최신순 열 건', picks(s.html()).join() === found.slice(0, 10).join() && /찾은 공지 [\d,]+건/.test(s.text()));
  await s.open('moreput');
  check('더 보기는 열 건씩', picks(s.html()).join() === found.join());
  run(`pickWord = '그런이름은없음'`);
  check('찾는 공지가 없으면 그렇게 알린다', !picks(s.html()).length && s.text().includes('찾지 못했어요'));

  html = await s.open('put:' + a);
  check('고르면 첫 칸이 차고 찾던 말은 비운다', html.includes('data-act="drop:0"') && count(html, 'data-act="seek"') === 1 && run('pickWord') === '');
  check('고른 공지는 목록에서 뺀다', picks(html).join() === [c, b].join());
  check('고른 공지의 이름을 줄이지 않는다', s.text(html).includes(run(`briefOf(docAt(${a}))`)));
  await s.open('put:' + a);
  check('같은 공지를 두 번 고르지 않는다', run('compare.join()') === a + ',-1');

  html = await s.open('put:' + b);
  check(
    '두 칸이 다 차면 나란히 보이고 고르는 목록은 걷는다',
    html.includes('class="values"') && !html.includes('pickfind') && html.includes('data-act="renew"'),
  );
  check('일부만 옮긴 글이라고 알린다', s.text().includes('공지의 일부만 옮긴 글이에요. 전체 내용은 학교 원문에서 확인하세요.'));
  await s.open('detail:' + a);
  await s.open('back');
  check('공지를 보고 돌아와도 고른 공지가 남는다', run('phase') === 'compare' && run('compare.join()') === a + ',' + b);

  html = await s.open('drop:0');
  check('빼면 그 칸만 빈다', run('compare.join()') === '-1,' + b && html.includes('data-act="drop:1"') && picks(html).includes(a));
  await s.open('put:' + c);
  check('다시 고르면 빈 칸에 들어간다', run('compare.join()') === c + ',' + b);
  html = await s.open('renew');
  check('다른 공지 비교하기는 두 칸을 비운다', run('compare.join()') === '-1,-1' && count(html, 'data-act="seek"') === 2);
  done('compare_pick_test');
})().catch(e => {
  console.error(e.stack);
  process.exitCode = 1;
});

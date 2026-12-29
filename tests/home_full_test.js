// 사이트로 열었을 때의 두 모습(휴대폰의 한 칸, 넓은 화면의 두 칸)을 로컬 자료로 확인한다. 학교 페이지에 띄운 창은 tab_state_test와 widget_test에서 본다.
'use strict';
const { check, done } = require('./_mini');
const { openScreen } = require('./_screen');

async function main() {
  const s = await openScreen();
  const studio = () => s.run(`$('#studio').innerHTML`);
  const head = () => s.run('head()');
  const acts = html => Array.from(html.matchAll(/data-act="([^"]+)"/g), m => m[1]);
  const single = () => !s.run('wide || tall') && /^<section class="widget( rising)?"/.test(studio());
  const checked = (screen, on) => screen.html().includes(`role="switch" aria-checked="${on}"`) && screen.text().includes('다크 모드');

  // ───────── 휴대폰 ─────────
  check('휴대폰은 화면을 가득 채운 한 칸으로 시작', single());
  check('휴대폰 머리에는 메뉴 하나, 창을 접거나 넓히는 단추 없음', acts(head()).join() === 'menu');
  check(
    '홈에 맞춤 상담, 비교, 비서 위임, 빈 기록 진입점',
    ['counsel', 'compare', 'handoff:-1', 'past'].every(a => acts(s.html()).includes(a)),
  );
  check('사이트에는 보고 있는 공지 줄이 없음', !s.text().includes('보고 있는 공지'));
  await s.open('hide');
  await s.open('enlarge');
  check('사이트로 연 화면은 접거나 넓힐 것이 없음', single());
  for (const a of ['past', 'counsel', 'compare', 'handoff:-1', 'fresh']) {
    await s.open(a);
    check('홈에서 ' + a + ' 열기', single() && s.run('phase') === (a === 'fresh' ? 'find' : a.split(':')[0]));
    await s.open('home');
  }
  const menu = await s.open('menu');
  const toggle = acts(menu).find(a => a.split(':')[0] === 'theme');
  check('메뉴에는 테마와 이용 안내만', acts(menu).length === 2 && toggle && acts(menu).includes('about'));
  check('메뉴 머리에는 이전 단추 하나만', acts(head()).join() === 'back');
  check('다크 모드 기본값 꺼짐', checked(s, false));
  await s.open(toggle);
  check('다크 모드를 켜면 메뉴를 유지하고 문서 테마 반영', checked(s, true) && s.run(`document.documentElement.dataset.theme === 'dark'`));
  const reopened = await openScreen({ kept: s.store });
  await reopened.open('menu');
  check('다시 열어도 다크 모드 유지', checked(reopened, true));
  await reopened.open(toggle);
  check('다시 끄면 밝은 화면 복원', checked(reopened, false) && reopened.run(`document.documentElement.dataset.theme === 'light'`));
  await s.open('about');
  check('이용 안내에 대화가 남는 기간은 창으로 열었을 때만', acts(head()).join() === 'back' && !s.text().includes('이 탭을 닫을 때까지만'));
  await s.open('home');

  // ───────── 넓은 화면 ─────────
  s.run('roomy.matches = true; render()');
  const nav = () => studio().slice(studio().indexOf('class="wnav"'), studio().indexOf('class="main"'));
  check(
    '넓은 화면은 위쪽 메뉴와 두 칸',
    s.run('wide') && /class="widget wide/.test(studio()) && /class="main"/.test(studio()) && /class="pane"/.test(studio()),
  );
  check(
    '위쪽 메뉴는 네 탭과 밝기, 이용 안내뿐',
    ['home', 'find', 'agenda', 'saved', 'about'].every(a => acts(nav()).includes(a)) && !acts(studio()).some(a => /^(?:hide|enlarge|menu)$/.test(a)),
    acts(nav()).join(),
  );
  await s.open('find');
  const row = acts(studio()).find(a => /^detail:/.test(a));
  await s.open(row);
  s.run('render()');
  check(
    '목록에서 고른 공지는 오른쪽 칸에 펼치고 목록은 그대로',
    s.run('phase') === 'detail' && s.run('wideSpots().main.phase') === 'find' && acts(studio()).filter(a => a === row).length >= 1,
  );
  s.run('roomy.matches = false; render()');
  check('창을 좁히면 보던 공지 한 칸으로', single() && s.run('phase') === 'detail');
  s.run('back()');
  check('뒤로 가면 찾기 목록', s.run('phase') === 'find');
  done('home_full_test');
}
main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

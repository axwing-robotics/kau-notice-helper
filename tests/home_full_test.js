// 독립 채팅과 홈페이지 예시의 동작을 로컬 자료로 확인한다. 실제 삽입 창은 widget_test에서 별도 확인한다.
'use strict';
const { check, done } = require('./_mini');
const { openScreen } = require('./_screen');

async function main() {
  const s = await openScreen();
  const studio = () => s.run(`$('#studio').innerHTML`);
  const overlay = () => s.run(`$('.overlay').innerHTML`);
  const head = () => s.run('head()');
  const acts = html => Array.from(html.matchAll(/data-act="([^"]+)"/g), m => m[1]);
  const full = () => !s.run('hidden || tall') && /class="widget /.test(overlay()) && !/class="(?:campus|bnav)"/.test(studio());
  check('휴대폰은 게시판 없이 한 개의 대화창으로 시작', full() && !studio().includes('pczoom'));
  check('휴대폰 헤더에 손잡이와 창 조작 없음', !head().includes('handle') && acts(head()).join() === 'menu');
  check('홈에 맞춤 상담, 비교, 비서 위임, 빈 기록 진입점', ['counsel', 'compare', 'handoff:-1', 'past'].every(a => acts(s.html()).includes(a)));
  await s.open('hide');
  await s.open('enlarge');
  check('휴대폰은 접거나 확대할 수 없음', full());
  for (const a of ['past', 'counsel', 'compare', 'handoff:-1', 'fresh']) {
    await s.open(a);
    check('홈에서 ' + a + ' 열기', full() && s.run('phase') === (a === 'fresh' ? 'find' : a.split(':')[0]));
    await s.open('home');
  }
  const menu = await s.open('menu');
  const toggle = acts(menu).find(a => a.split(':')[0] === 'theme');
  check('메뉴에는 테마와 이용 안내만', acts(menu).length === 2 && toggle && acts(menu).includes('about'));
  check('메뉴 헤더에는 이전 버튼 하나만', acts(head()).join() === 'back');
  const checked = (screen, on) => screen.html().includes(`role="switch" aria-checked="${on}"`) && screen.text().includes('다크 모드');
  check('다크 모드 기본값 꺼짐', checked(s, false));
  await s.open(toggle);
  check('다크 모드를 켜면 메뉴를 유지하고 문서 테마 반영', checked(s, true) && s.run(`document.documentElement.dataset.theme === 'dark'`));
  const reopened = await openScreen({ kept: s.store });
  await reopened.open('menu');
  check('다시 열어도 다크 모드 유지', checked(reopened, true));
  await reopened.open(toggle);
  check('다시 끄면 밝은 화면 복원', checked(reopened, false) && reopened.run(`document.documentElement.dataset.theme === 'light'`));
  await s.open('about');
  check('이용 안내에서도 휴대폰 창 조작 없음', full() && acts(head()).join() === 'back');
  await s.open('home');
  s.run('window.innerWidth = 1280');
  await s.open('pc');
  check('홈페이지 예시에는 게시판과 접기 단추 유지', studio().includes('class="campus"') && acts(head()).join() === 'menu,hide');
  await s.open('menu');
  check('창 넓게 보기는 팝업의 메뉴 안에', acts(s.html()).includes('enlarge') && acts(head()).join() === 'back,hide');
  await s.open('home');
  await s.open('enlarge');
  check('홈페이지 예시에서 확대', s.run('tall') && overlay().includes(' tall"'));
  await s.open('hide');
  check('홈페이지 예시에서 접기', s.run('hidden') && overlay().includes('class="launcher"'));
  await s.open('mobile');
  check('접은 팝업에서 휴대폰으로 전환해도 전체 화면', full() && !overlay().includes('launcher'));
  await s.open('pc');
  await s.open('hide');
  await s.open('hide');
  check('팝업 다시 열기', !s.run('hidden') && overlay().includes('class="widget '));
  done('home_full_test');
}
main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

/* 홈페이지에서 설치한 한 겹의 같은 출처 창만 받는다. 바깥 창에 질문·답·기록을 보내지 않는다. */
'use strict';
const kauPanel = (() => {
  if (!window.parent || window.parent === window) return null;
  const frame = window.frameElement;
  if (
    !frame ||
    window.parent !== window.top ||
    frame.ownerDocument.location.origin !== location.origin ||
    !frame.hasAttribute('data-kau-panel') ||
    location.search !== '?embed=1'
  ) {
    document.body.textContent = '이 페이지에서는 공지 도우미를 열 수 없어요.';
    return { blocked: true };
  }
  const root = document.documentElement;
  root.dataset.popup = 'on';
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = 'embed.css' + APP_VERSION;
  let styled = false,
    rendered = false;
  const announce = () => {
    if (styled && rendered) signal('ready');
  };
  css.addEventListener('load', () => {
    styled = true;
    announce();
  });
  document.head.append(css);
  const full = window.parent.matchMedia('(max-width: 540px), (max-height: 460px)');
  const fitWidth = () => root.toggleAttribute('data-popup-full', full.matches);
  full.addEventListener('change', fitWidth);
  fitWidth();
  const signal = name => frame.dispatchEvent(new Event('kau-panel-' + name));
  const close = () => signal('close');
  // Esc는 올라온 시트나 전체 화면부터 걷고, 걷을 것이 없을 때 창을 접는다. 한글 입력기에서 글자를 조합하는 중에는 받지 않는다.
  document.addEventListener(
    'keydown',
    e => {
      if (e.key !== 'Escape' || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      if (!panel.peel?.()) close();
    },
    true,
  );
  const panel = {
    // 학교 공지 글 위에 떠 있으면 그 공지 번호. 로더가 페이지 주소에서 읽어 적어 둔다.
    notice: /^n\d{1,7}$/.test(frame.dataset.notice) ? frame.dataset.notice : '',
    peel: null, // app.js가 넣는다
    close,
    ready: () => {
      if (rendered) return;
      rendered = true;
      announce();
    },
    size: wide => signal(wide ? 'wide' : 'normal'),
  };
  return panel;
})();

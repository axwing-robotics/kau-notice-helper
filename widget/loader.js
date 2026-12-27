/* 허가받은 홈페이지에 같은 출처로 설치한다. 이 스크립트 주소를 기준으로 chat/을 찾는다. */
(() => {
  'use strict';
  const script = document.currentScript;
  if (!script?.src || window.top !== window) return;
  const src = new URL(script.src);
  if (!/^https?:$/.test(src.protocol) || src.origin !== location.origin) return;
  const chatURL = new URL('../chat/', src);
  const cssURL = new URL('loader.css', src);
  cssURL.search = src.search;
  const hostID = 'kau-notice-popup';
  function install() {
    if (document.getElementById(hostID)) return;
    const element = (name, text) => {
      const el = document.createElement(name);
      if (text) el.textContent = text;
      return el;
    };
    function link() {
      const a = element('a', '공지 도우미를 새 탭에서 열기');
      a.href = chatURL.href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      return a;
    }
    const host = element('div');
    host.id = hostID;
    document.body.append(host);
    if (!host.attachShadow || !window.HTMLDialogElement?.prototype.showModal) {
      host.append(link());
      return;
    }
    const root = host.attachShadow({ mode: 'open' });
    const sheet = element('link');
    sheet.rel = 'stylesheet';
    sheet.href = cssURL.href;
    const launcher = element('button', '공지 도우미');
    launcher.type = 'button';
    launcher.setAttribute('aria-label', '공지 도우미 열기');
    launcher.setAttribute('aria-haspopup', 'dialog');
    launcher.setAttribute('aria-expanded', 'false');
    launcher.setAttribute('aria-controls', 'panel');
    const avatar = element('img');
    avatar.src = new URL('../assets/app_icon.svg', chatURL).href;
    avatar.alt = '';
    launcher.prepend(avatar);
    const panel = element('dialog');
    panel.id = 'panel';
    panel.setAttribute('aria-label', 'KAU 공지 도우미');
    const support = element('div');
    const status = element('p', '공지 도우미를 열고 있어요.');
    status.setAttribute('role', 'status');
    const dismiss = element('button', '닫기');
    dismiss.type = 'button';
    support.append(status, link(), dismiss);
    panel.append(support);
    sheet.addEventListener('load', () => root.append(launcher, panel), { once: true });
    sheet.addEventListener('error', () => root.append(link()), { once: true });
    root.append(sheet);

    let frame,
      timer,
      connected = false;
    // 모달 뒤의 홈페이지가 함께 움직이지 않도록 한다. 닫을 때 원래 가로·세로 속성과 우선순위를 돌려놓는다.
    const viewport = window.visualViewport;
    const scrollStyle = document.documentElement.style;
    let previous = null;
    function lock() {
      if (previous) return;
      previous = ['overflow-x', 'overflow-y'].map(k => [k, scrollStyle.getPropertyValue(k), scrollStyle.getPropertyPriority(k)]);
      for (const [key] of previous) scrollStyle.setProperty(key, 'hidden', 'important');
    }
    function unlock() {
      for (const [key, value, priority] of previous || []) {
        if (scrollStyle.getPropertyValue(key) === 'hidden' && scrollStyle.getPropertyPriority(key) === 'important') {
          if (value) scrollStyle.setProperty(key, value, priority);
          else scrollStyle.removeProperty(key);
        }
      }
      previous = null;
    }
    const resize = () => {
      if (!viewport || !panel.open || viewport.scale !== 1) return;
      // 모바일 자판이 창을 가리면 실제로 보이는 영역 안에 대화창을 둔다.
      panel.style.setProperty('--kau-h', Math.round(viewport.height) + 'px');
      panel.style.setProperty('--kau-b', Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + 'px');
    };
    const focusChat = () => {
      if (!panel.open || !connected) return;
      const doc = frame.contentDocument;
      if (!doc) return;
      const input = !window.matchMedia('(pointer: coarse)').matches && doc.querySelector('.talk input');
      (input || doc.querySelector('.widgethead button') || frame).focus({ preventScroll: true });
    };
    const close = () => {
      if (panel.open) panel.close();
    };
    function mount() {
      frame = element('iframe');
      frame.title = '공지 검색과 질문';
      frame.setAttribute('data-kau-panel', '');
      frame.referrerPolicy = 'no-referrer';
      frame.setAttribute('allow', "camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'");
      frame.hidden = true;
      frame.addEventListener('kau-panel-close', close);
      frame.addEventListener('kau-panel-wide', () => panel.classList.add('wide'));
      frame.addEventListener('kau-panel-normal', () => panel.classList.remove('wide'));
      frame.addEventListener('kau-panel-ready', () => {
        clearTimeout(timer);
        connected = true;
        frame.hidden = false;
        support.hidden = true;
        requestAnimationFrame(focusChat);
      });
      timer = setTimeout(() => {
        status.textContent = '이 페이지에서 도우미를 열지 못했어요.';
      }, 10000);
      frame.src = new URL('?embed=1', chatURL).href;
      panel.append(frame);
    }
    launcher.addEventListener('click', () => {
      if (panel.open) return;
      panel.showModal();
      lock();
      launcher.setAttribute('aria-expanded', 'true');
      viewport?.addEventListener('resize', resize);
      viewport?.addEventListener('scroll', resize);
      resize();
      if (!frame) mount();
      else focusChat();
    });
    dismiss.addEventListener('click', close);
    panel.addEventListener('click', e => {
      if (e.target === panel) close();
    });
    panel.addEventListener(
      'wheel',
      e => {
        if (e.target === panel) e.preventDefault();
      },
      { passive: false },
    );
    panel.addEventListener('close', () => {
      if (panel.open) return;
      unlock();
      viewport?.removeEventListener('resize', resize);
      viewport?.removeEventListener('scroll', resize);
      launcher.setAttribute('aria-expanded', 'false');
      launcher.focus({ preventScroll: true });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, { once: true });
  else install();
})();

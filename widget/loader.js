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
  // 창을 열어 둔 채 다른 페이지로 넘어가면 다음 페이지에서도 작은 창을 이어 연다. 이 탭에 남기는 것은 '열려 있음' 하나뿐이다.
  const OPEN = 'kau:notices:dock';
  function keepOpen(on) {
    try {
      if (on) sessionStorage.setItem(OPEN, '1');
      else sessionStorage.removeItem(OPEN);
    } catch {
      /* 저장소가 막혀 있으면 페이지마다 닫힌 채로 시작한다 */
    }
  }
  function wasOpen() {
    try {
      return sessionStorage.getItem(OPEN) === '1';
    } catch {
      return false;
    }
  }
  /** 도우미에서 고른 밝기. 창 안이 그려지기 전의 바탕색을 맞춰, 페이지를 옮길 때 흰색이 번쩍이지 않게 한다 */
  function isDark() {
    try {
      return localStorage.getItem('kau:notices:theme') === '"dark"';
    } catch {
      return false;
    }
  }
  /** 학교 공지 글을 읽는 페이지면 그 공지 번호(n과 숫자). 네 게시판의 글이 아니면 빈칸 */
  function reading() {
    const query = new URLSearchParams(location.search),
      seq = query.get('seq') || '';
    const board = /\/(?:notice|acdnoti|scholnoti|event)\.php$/.test(location.pathname) || /^s1[1-4]01$/.test(query.get('code') || '');
    return board && query.get('mode') === 'read' && /^\d{1,7}$/.test(seq) ? 'n' + seq : '';
  }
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
    sheet.addEventListener(
      'load',
      () => {
        root.append(launcher, panel);
        // 휴대폰에서는 창이 새 페이지를 통째로 가리므로 이어 열지 않는다. 다시 누르면 하던 대화가 나온다.
        if (wasOpen() && !phone.matches) open(true);
        // 뒤로 가기로 되살아난 페이지는 떠날 때 모습이다. 그사이 창을 닫거나 열었으면 그대로 맞춘다.
        window.addEventListener('pageshow', e => {
          if (!e.persisted || phone.matches) return;
          if (wasOpen()) open(true);
          else close();
        });
      },
      { once: true },
    );
    sheet.addEventListener('error', () => root.append(link()), { once: true });
    root.append(sheet);

    let frame,
      timer,
      full = false,
      quiet = false, // 앞 페이지에서 이어 연 창. 움직임을 주지 않고 초점도 뺏지 않는다
      connected = false;
    // 작은 창은 뒤 홈페이지를 그대로 쓸 수 있게 띄우고, 휴대폰과 전체 화면에서만 뒤를 잠근다.
    const phone = window.matchMedia('(max-width: 540px), (max-height: 460px)');
    function place() {
      const modal = full || phone.matches;
      panel.classList.toggle('wide', full);
      if (panel.open && panel.matches(':modal') !== modal) panel.close();
      if (!panel.open) modal ? panel.showModal() : panel.show();
      if (modal) lock();
      else unlock();
      launcher.hidden = true;
    }
    phone.addEventListener('change', () => panel.open && place());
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
      if (!panel.open || !connected || quiet) return;
      const doc = frame.contentDocument;
      if (!doc) return;
      const input = !window.matchMedia('(pointer: coarse)').matches && doc.querySelector('.talk input');
      (input || doc.querySelector('.widgethead button') || frame).focus({ preventScroll: true });
    };
    const close = () => {
      if (!panel.open) return;
      keepOpen(false); // 닫힘 알림은 조금 뒤에 온다. 닫자마자 페이지를 옮겨도 다시 열리지 않게 먼저 적는다
      panel.close();
    };
    function mount() {
      frame = element('iframe');
      frame.title = '공지 검색과 질문';
      frame.setAttribute('data-kau-panel', '');
      frame.dataset.notice = reading();
      frame.referrerPolicy = 'no-referrer';
      frame.setAttribute('allow', "camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'");
      frame.className = 'wait'; // 준비될 때까지 보이지 않게만 한다. 자리는 차지해야 읽던 곳으로 되돌릴 수 있다
      frame.addEventListener('kau-panel-close', close);
      const size = value => () => {
        if (full === value) return;
        full = value;
        quiet = false;
        if (!panel.open) return;
        place();
        requestAnimationFrame(focusChat);
      };
      frame.addEventListener('kau-panel-wide', size(true));
      frame.addEventListener('kau-panel-normal', size(false));
      frame.addEventListener('kau-panel-ready', () => {
        clearTimeout(timer);
        connected = true;
        frame.className = '';
        support.hidden = true;
        requestAnimationFrame(focusChat);
      });
      timer = setTimeout(() => {
        status.textContent = '이 페이지에서 도우미를 열지 못했어요.';
      }, 10000);
      frame.src = new URL('?embed=1', chatURL).href;
      panel.append(frame);
    }
    function open(again) {
      if (panel.open) return;
      const was = document.activeElement;
      quiet = again;
      panel.classList.toggle('again', again);
      panel.classList.toggle('dark', isDark());
      place();
      if (again) (root.activeElement || panel).blur();
      if (again && was !== document.body) was?.focus({ preventScroll: true });
      keepOpen(true);
      launcher.setAttribute('aria-expanded', 'true');
      viewport?.addEventListener('resize', resize);
      viewport?.addEventListener('scroll', resize);
      resize();
      if (!frame) mount();
      else focusChat();
    }
    launcher.addEventListener('click', () => open(false));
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
      keepOpen(false);
      unlock();
      viewport?.removeEventListener('resize', resize);
      viewport?.removeEventListener('scroll', resize);
      launcher.hidden = false;
      launcher.setAttribute('aria-expanded', 'false');
      launcher.focus({ preventScroll: true });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, { once: true });
  else install();
})();

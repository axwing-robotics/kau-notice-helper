/* PC 휴대폰 보기에서만 쓰는 자판. 실제 입력칸과 기존 폼이 값과 제출을 관리한다. */
'use strict';
(() => {
  const initial = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  const medial = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
  const final = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';
  const pairs = {
    ㅗㅏ: 'ㅘ',
    ㅗㅐ: 'ㅙ',
    ㅗㅣ: 'ㅚ',
    ㅜㅓ: 'ㅝ',
    ㅜㅔ: 'ㅞ',
    ㅜㅣ: 'ㅟ',
    ㅡㅣ: 'ㅢ',
    ㄱㅅ: 'ㄳ',
    ㄴㅈ: 'ㄵ',
    ㄴㅎ: 'ㄶ',
    ㄹㄱ: 'ㄺ',
    ㄹㅁ: 'ㄻ',
    ㄹㅂ: 'ㄼ',
    ㄹㅅ: 'ㄽ',
    ㄹㅌ: 'ㄾ',
    ㄹㅍ: 'ㄿ',
    ㄹㅎ: 'ㅀ',
    ㅂㅅ: 'ㅄ',
  };
  const parts = Object.fromEntries(Object.entries(pairs).map(([k, v]) => [v, k]));
  const syllable = (a, b, c = '') => String.fromCharCode(0xac00 + (initial.indexOf(a) * 21 + medial.indexOf(b)) * 28 + final.indexOf(c));

  // 직전 조합 글자 하나만 고친다. 두 글자가 되면 앞 글자는 확정한다.
  function combine(prev, key) {
    const erase = key === 'erase';
    const n = prev.charCodeAt(0) - 0xac00;
    if (!(n >= 0 && n < 11172)) {
      if (erase) return parts[prev]?.[0] || '';
      if (prev && initial.includes(prev) && medial.includes(key)) return syllable(prev, key);
      return (medial.includes(prev) && pairs[prev + key]) || prev + key;
    }
    const a = initial[Math.floor(n / 588)],
      b = medial[Math.floor(n / 28) % 21],
      c = n % 28 ? final[n % 28] : '';
    if (erase) {
      if (c) return syllable(a, b, parts[c]?.[0]);
      return parts[b] ? syllable(a, parts[b][0]) : a;
    }
    if (medial.includes(key)) {
      if (!c) return pairs[b + key] ? syllable(a, pairs[b + key]) : prev + key;
      const [stay, move] = parts[c] || ['', c];
      return syllable(a, b, stay) + syllable(move, key);
    }
    if (!c && final.indexOf(key) > 0) return syllable(a, b, key);
    return c && pairs[c + key] ? syllable(a, b, pairs[c + key]) : prev + key;
  }

  const segments = typeof Intl.Segmenter === 'function' && new Intl.Segmenter('ko');
  function edit(field, key, active) {
    const { value, selectionStart: start, selectionEnd: end, maxLength } = field;
    let from = start,
      text = key,
      composing = false;
    const erase = key === 'erase';
    const korean = initial.includes(key) || medial.includes(key);
    if (start === end && start > 0 && active === start && (erase || korean)) {
      text = combine(value[--from], key);
      composing = !!text;
    } else if (erase) {
      if (!end) return null;
      if (start === end) {
        const before = value.slice(0, start);
        from = segments ? segments.segment(before).containing(start - 1).index : start - Array.from(before).at(-1).length;
      }
      text = '';
    } else composing = korean;
    if (maxLength >= 0 && value.length - (end - from) + text.length > maxLength) return null;
    return { from, end, text, active: composing ? from + text.length : null };
  }

  const layouts = {
    ko: ['ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔ', 'ㅁㄴㅇㄹㅎㅗㅓㅏㅣ', 'ㅋㅌㅊㅍㅠㅜㅡ'],
    en: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'],
    num: ['1234567890', '-/:;()₩&@', '.,?!\'"%'],
    sym: ['[]{}#%^*+=', '_\\|~<>$€£', '.,?!\'"@'],
  };
  const shifted = { ㅂ: 'ㅃ', ㅈ: 'ㅉ', ㄷ: 'ㄸ', ㄱ: 'ㄲ', ㅅ: 'ㅆ', ㅐ: 'ㅒ', ㅔ: 'ㅖ' };
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined') module.exports = { edit, layouts, shifted };
    return;
  }
  if (window.top !== window || new URLSearchParams(location.search).has('embed')) return;
  const touch = matchMedia('(pointer: coarse)');
  const nativeKeyboard = () => touch.matches || navigator.maxTouchPoints > 0;
  const fields =
    '.lookup input, .talk input, .talk textarea, .searchBoard, input[type="search"], input[enterkeyhint="search"], [role="search"] input';
  const icons = {
    shift: 'M12 3 2 14h6v7h8v-7h6Z',
    erase: 'M9 5h12v14H9l-7-7Z M12 9l6 6m0-6-6 6',
    close: 'M3 3h18v12H3z M7 7h.2m3.1 0h.2m3.1 0h.2m3.1 0h.2M8 11h8m-7 8 3 3 3-3',
  };
  let field, screen, keyboard, observer, active, action;
  let language = 'ko',
    numbers = false,
    shift = false,
    ime = false,
    writing = false,
    pointer = false;

  function draw() {
    const previous = [...keyboard.querySelectorAll('button')].indexOf(document.activeElement);
    const layout = numbers ? (shift ? 'sym' : 'num') : language;
    keyboard.replaceChildren();
    let row;
    function button(key, label, kind = '') {
      const b = document.createElement('button');
      b.type = 'button';
      b.tabIndex = -1;
      b.dataset.key = key;
      b.className = kind;
      if (icons[key] && !(numbers && key === 'shift')) {
        b.setAttribute('aria-label', label);
        b.title = label;
        b.innerHTML = `<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[key]}"/></svg>`;
      } else b.textContent = label;
      if (key === 'shift') b.setAttribute('aria-pressed', String(shift));
      row.append(b);
    }
    for (let i = 0; i < 4; i++) {
      row = document.createElement('div');
      keyboard.append(row);
      if (i === 3) {
        button('numbers', numbers ? (language === 'ko' ? '가나다' : 'ABC') : '123', 'special');
        button('language', language === 'ko' ? 'ABC' : '한글', 'special');
        button(' ', '공백', 'space');
        button('.', '.');
        button('enter', action, 'enter');
        button('close', '키보드 닫기', 'special');
        break;
      }
      if (i === 2) button('shift', numbers ? (shift ? '123' : '#+=') : '시프트', 'special');
      for (const char of layouts[layout][i]) {
        const key = shift && !numbers ? shifted[char] || char.toUpperCase() : char;
        button(key, key);
      }
      if (i === 2) button('erase', '지우기', 'special');
    }
    const focus = keyboard.querySelectorAll('button')[Math.max(0, previous)];
    focus.tabIndex = 0;
    if (previous >= 0) focus.focus({ preventScroll: true });
  }

  function close() {
    if (!field) return;
    observer.disconnect();
    keyboard.remove();
    screen.classList.remove('has-phone-keys');
    const scroller = field.closest('.scroll');
    if (scroller && field.closest('.lookup') && (document.activeElement === field || document.activeElement === document.body)) {
      scroller.scrollTop = 0;
    }
    field = screen = keyboard = observer = active = null;
    numbers = shift = ime = pointer = false;
  }

  function open(target) {
    if (field === target || !target.matches?.(fields) || target.disabled || target.readOnly || target.selectionStart == null) return;
    const owner = target.closest('.phone .screen');
    if (!owner || target.closest('[inert], [hidden]') || nativeKeyboard()) return;
    close();
    field = target;
    screen = owner;
    action = target.matches('.talk *, [enterkeyhint="send"]') ? '전송' : target.form ? '검색' : '완료';
    keyboard = document.createElement('div');
    keyboard.className = 'phone-keys';
    keyboard.setAttribute('role', 'toolbar');
    keyboard.setAttribute('aria-label', '화면 키보드');
    keyboard.addEventListener('pointerdown', e => e.preventDefault());
    keyboard.addEventListener('click', e => {
      const button = e.target.closest('button');
      if (button && !ime) press(button.dataset.key);
    });
    draw();
    screen.classList.add('has-phone-keys');
    screen.append(keyboard);
    // 화면을 통째로 그릴 때 일부 브라우저는 사라진 입력칸의 blur를 보내지 않는다.
    observer = new MutationObserver(() => {
      if (field && (!field.isConnected || field.closest('[inert], [hidden]'))) close();
    });
    observer.observe(target.closest('#studio') || document.body, { childList: true, subtree: true });
    reveal();
  }

  // 축소된 모형의 화면 좌표를 스크롤 좌표로 되돌린다. 바깥 페이지는 움직이지 않는다.
  function reveal() {
    const scroller = field?.closest('.scroll, .campus');
    if (!scroller) return;
    const rect = scroller.getBoundingClientRect();
    if (!rect.height) return;
    const scale = scroller.offsetHeight / rect.height;
    const form = field.closest('.finder .lookup');
    if (!form) {
      scroller.scrollTop += (field.getBoundingClientRect().top - rect.top) * scale - 26;
      return;
    }
    scroller.scrollTop = 0;
    const result = scroller.querySelector('.resultItem')?.getBoundingClientRect();
    if (result && result.bottom > rect.bottom) {
      const summary = scroller.querySelector('.summarybar')?.getBoundingClientRect();
      const gap = form.offsetHeight + 6;
      const fits = summary && (result.bottom - summary.top) * scale + gap <= scroller.clientHeight;
      scroller.scrollTop = ((fits ? summary.top : result.top) - rect.top) * scale - gap;
    }
  }

  function press(key) {
    if (!field?.isConnected || field.disabled || field.readOnly) return close();
    if (key === 'close') {
      const target = field;
      close();
      target.blur();
      return;
    }
    if (key === 'shift') {
      shift = !shift;
      return draw();
    }
    if (key === 'language' || key === 'numbers') {
      active = null;
      shift = false;
      if (key === 'language') language = language === 'ko' ? 'en' : 'ko';
      numbers = key === 'numbers' && !numbers;
      return draw();
    }
    if (key === 'enter') {
      const target = field;
      active = null;
      if (target.form) {
        if (action === '전송' && !target.value.trim()) return target.focus({ preventScroll: true });
        target.form.requestSubmit();
      } else target.dispatchEvent(new Event('search', { bubbles: true }));
      if (field === target) {
        close();
        target.blur();
      }
      return;
    }
    const change = edit(field, key, active);
    if (!change) return;
    const { from, end, text } = change;
    const inputType = key === 'erase' ? 'deleteContentBackward' : 'insertText';
    const data = key === 'erase' ? null : text;
    const target = field;
    if (!target.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, cancelable: true, inputType, data })) || field !== target) return;
    target.setRangeText(text, from, end, 'end');
    active = change.active;
    writing = true;
    try {
      target.dispatchEvent(new InputEvent('input', { bubbles: true, inputType, data }));
    } finally {
      writing = false;
    }
    if (keyboard && shift && !numbers && key !== 'erase') {
      shift = false;
      draw();
    }
  }

  // 한 번의 Tab으로 접근한 뒤 방향키로 이동한다. 버튼 활성화는 기본 Enter/Space를 쓴다.
  function navigate(event) {
    const current = event.target;
    const rows = [...keyboard.children];
    const row = current.parentElement;
    const i = rows.indexOf(row),
      j = [...row.children].indexOf(current);
    let next;
    if (event.key === 'ArrowRight') next = current.nextElementSibling || rows[(i + 1) % rows.length].firstElementChild;
    if (event.key === 'ArrowLeft') next = current.previousElementSibling || rows.at(i - 1).lastElementChild;
    if (event.key === 'Home') next = row.firstElementChild;
    if (event.key === 'End') next = row.lastElementChild;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const dest = rows.at((i + (event.key === 'ArrowDown' ? 1 : -1)) % rows.length);
      next = dest.children[Math.floor(((j + 0.5) * dest.children.length) / row.children.length)];
    }
    if (!next) return;
    event.preventDefault();
    current.tabIndex = -1;
    next.tabIndex = 0;
    next.focus({ preventScroll: true });
  }

  function leaving() {
    const focus = document.activeElement;
    if (field && !pointer && focus !== field && !keyboard.contains(focus) && !field.form?.contains(focus)) close();
  }
  document.addEventListener('focusin', e => open(e.target));
  document.addEventListener('focusout', e => {
    if (field && !keyboard.contains(e.relatedTarget) && !field.form?.contains(e.relatedTarget)) queueMicrotask(leaving);
  });
  // 다른 단추를 누르는 도중에 높이가 바뀌면 click이 원래 단추에 도달하지 않는다.
  document.addEventListener(
    'pointerdown',
    e => {
      if (!field || keyboard.contains(e.target)) return;
      if (field === e.target) active = null;
      else pointer = true;
    },
    true,
  );
  const release = () => {
    pointer = false;
    leaving();
  };
  document.addEventListener('pointerup', () => {
    if (pointer) setTimeout(release, 0);
  });
  document.addEventListener('pointercancel', release);
  document.addEventListener('click', e => {
    if (keyboard?.contains(e.target)) return;
    release();
    if (e.target === document.activeElement) open(e.target);
  });
  document.addEventListener('input', e => {
    if (field === e.target && !writing) active = null;
  });
  document.addEventListener('compositionstart', e => {
    if (field === e.target) {
      active = null;
      ime = true;
    }
  });
  document.addEventListener('compositionend', e => {
    if (field === e.target) ime = false;
  });
  document.addEventListener(
    'keydown',
    e => {
      if (!field || e.defaultPrevented || e.ctrlKey || e.metaKey) return;
      if (ime || e.isComposing || e.keyCode === 229) {
        if (e.key === 'Escape') {
          // 일부 검색칸은 합성 이벤트 다음의 Esc를 전체 지우기로 처리한다.
          if (!e.isComposing && e.keyCode !== 229) e.preventDefault();
          e.stopPropagation();
        }
        return;
      }
      if (e.key === 'Escape' && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        field.focus({ preventScroll: true });
        close();
      } else if (keyboard.contains(e.target)) navigate(e);
      else if (e.altKey && e.key === 'ArrowDown') {
        e.preventDefault();
        keyboard.querySelector('[tabindex="0"]').focus({ preventScroll: true });
      } else if (e.key !== 'Tab') active = null;
    },
    true,
  );
  window.addEventListener('resize', () => {
    if (field) requestAnimationFrame(reveal);
  });
  touch.addEventListener('change', () => {
    if (nativeKeyboard()) close();
  });
})();

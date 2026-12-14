/* 언어모델 화면 연결(app.js와 분리한 파일). 브라우저·Node 공용.
 *  - makeController: 화면과 상관없는 결정 로직. 켜짐·꺼짐 저장, 호출할지 말지, 실패 이유를 콘솔에만 남기기. Node에서 시험한다.
 *  - after(): app.js가 답을 그린 직후 한 번 부른다. 켜져 있을 때만 모델을 부르고, 실패하면 아무것도 바꾸지 않는다(코드 문장 그대로).
 *  - 프록시 주소(window.KAU_LLM_ENDPOINT)가 없으면 스위치도 안 보이고 아무 일도 하지 않는다.
 * 화면에 넣는 글자는 모두 textContent로만 넣는다.
 */
(function (root) {
  'use strict';
  const KEY = 'kau_llm_on_v1';       // '0'이면 꺼짐, 없거나 '1'이면 켜짐(기본 켜짐)
  const LIST_KINDS = ['list', 'found']; // 답 문장을 다듬는 대상(가까운 공지·못 찾음은 다듬지 않는다)

  function makeController(o) {
    o = o || {};
    const adapter = o.adapter, storage = o.storage;
    const getClient = o.getClient || (() => null);
    const log = o.log || (() => {});
    // 검색어 바꾸기(못 찾은 질문): 실제 Kimi로 블라인드 못 찾음 20건을 재 보니 바꾼 뒤 1위 정답 11/19로, 기존 '제목이 비슷한 공지' 목록(15/20)보다 낮았다. 그래서 기본은 꺼 두고, 옵션 expand 가 true 일 때만 쓴다.
    const expandOn = () => (typeof o.expand === 'function' ? !!o.expand() : !!o.expand);
    const get = () => { try { return storage ? storage.getItem(KEY) : null; } catch (e) { return null; } };
    return {
      available: () => typeof getClient() === 'function',
      expandEnabled: () => expandOn(),
      isOn() { return get() !== '0'; },
      setOn(on) { try { if (storage) storage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* 저장소 사용 불가: 이번 화면에서만 */ } },
      active() { return this.available() && this.isOn(); },
      // 답 문장 다듬기. 대상이 아니거나 꺼져 있으면 모델을 부르지 않는다.
      async enhance(ans) {
        if (!this.active()) return { used: false, why: this.available() ? '꺼짐' : '미연결', skipped: true };
        if (!ans || !LIST_KINDS.includes(ans.kind) || !(ans.cards || []).length) return { used: false, why: '대상 아님', skipped: true };
        const r = await adapter.rewrite(ans, ans.q, getClient());
        if (!r.used) log('AI 문장을 쓰지 않고 코드 문장을 썼어요: ' + r.why);
        return r;
      },
      // 못 찾은 질문의 검색어 바꾸기
      async assist(ans, askFn, askOpt) {
        if (!expandOn()) return { used: false, why: '검색어 바꾸기 꺼짐(기본)', skipped: true };
        if (!this.active()) return { used: false, why: this.available() ? '꺼짐' : '미연결', skipped: true };
        if (!ans || ans.kind !== 'none') return { used: false, why: '대상 아님', skipped: true };
        const r = await adapter.searchAssist(ans, getClient(), askFn, { askOpt: askOpt || {} });
        if (!r.used) log('검색어 바꾸기를 쓰지 않았어요: ' + r.why);
        return r;
      },
    };
  }

  // ───────── 브라우저 화면 ─────────
  function dom() {
    const d = root.document;
    const h = (tag, attrs, ...kids) => {
      const el = d.createElement(tag);
      for (const k of Object.keys(attrs || {})) { const v = attrs[k]; if (v == null || v === false) continue; if (k === 'class') el.className = v; else if (k === 'text') el.textContent = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v); }
      for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : d.createTextNode(String(c)));
      return el;
    };
    return { d, h };
  }
  let CTRL = null;
  function ctrl() {
    if (CTRL) return CTRL;
    const w = root;
    CTRL = makeController({
      adapter: w.KauLLM,
      storage: (() => { try { return w.localStorage; } catch (e) { return null; } })(),
      getClient: () => { if (!w.KAU_LLM && typeof w.KAU_LLM_CONNECT === 'function') w.KAU_LLM_CONNECT(); return typeof w.KAU_LLM === 'function' ? w.KAU_LLM : null; },
      log: m => { try { console.info('[KAU LLM] ' + m); } catch (e) { /* 콘솔 없음 */ } },
      expand: () => w.KAU_LLM_EXPAND === true,   // 기본 꺼짐(config.js 설명 참조)
    });
    return CTRL;
  }
  const STYLE = '.llm-sw{display:inline-flex;align-items:center;gap:.4rem;white-space:nowrap}' +
    '.llm-sw .dot{width:.55rem;height:.55rem;border-radius:50%;border:2px solid var(--text-3);background:transparent;flex:none}' +
    '.llm-sw[aria-checked="true"]{border-color:var(--blue);background:var(--tint)}' +
    '.llm-sw[aria-checked="true"] .dot{background:var(--blue);border-color:var(--blue)}' +
    '.llm-ai{background:var(--tint);border:1px solid var(--line-strong);color:var(--text);margin:.2rem 0 .7rem;padding:.6rem .8rem;border-radius:8px;font-size:.92rem}' +
    '.llm-ai p{margin:0}.llm-ai .llm-tag{font-size:.78rem;font-weight:650;color:var(--blue-strong);margin-bottom:.15rem}.llm-ai .llm-body{color:var(--text)}' +
    '.llm-ai .src,.llm-pending{font-size:.76rem;color:var(--text-3);margin-top:.25rem}.llm-pending{margin:.1rem 0 .5rem}' +
    '@media (max-width:520px){.top-in{flex-wrap:wrap}.top-actions{flex-wrap:wrap}}';

  function mount() {
    const { d, h } = dom();
    const C = ctrl();
    if (!C.available()) return;           // 프록시 주소가 없으면 화면에 아무것도 더하지 않는다
    if (!d.getElementById('llm-ui-style')) d.head.append(h('style', { id: 'llm-ui-style', text: STYLE }));
    const bar = d.querySelector('.top-actions');
    if (bar && !d.getElementById('btnLlm')) {
      const label = h('span', { class: 'lbl' });
      const btn = h('button', { type: 'button', id: 'btnLlm', class: 'btn-quiet llm-sw', role: 'switch', 'aria-label': 'AI 문장 쓰기', title: 'AI가 답 문장을 다듬어요. 끄면 AI 서버로 아무것도 보내지 않아요.' }, h('span', { class: 'dot', 'aria-hidden': 'true' }), label);
      const paint = () => { const on = C.isOn(); btn.setAttribute('aria-checked', on ? 'true' : 'false'); label.textContent = 'AI 문장 ' + (on ? '켜짐' : '꺼짐'); };
      btn.addEventListener('click', () => { C.setOn(!C.isOn()); paint(); });
      paint(); bar.prepend(btn);
    }
    const fine = d.querySelector('.fine');
    if (fine && !d.getElementById('llmFine')) fine.append(' ', h('span', { id: 'llmFine', text: '위쪽 ‘AI 문장’이 켜져 있으면, 학번·전화번호·메일을 가린 질문과 공개 공지 발췌가 AI 서버(Moonshot AI의 Kimi API, 우리 팀 서버를 거침)로 전송돼요. 끄면 아무것도 보내지 않아요.' }));
  }

  // app.js가 답을 그린 직후 부른다. ctx = { r, el, ask(q, opt), render(r2) -> element, askOpt }
  function after(ctx) {
    try {
      const C = ctrl(); if (!C.active() || !ctx || !ctx.r || !ctx.el) return;
      const { h } = dom();
      const r = ctx.r, el = ctx.el;
      if (r.kind === 'none') {
        if (!C.expandEnabled()) return;   // 검색어 바꾸기는 기본 꺼짐
        const pend = h('p', { class: 'llm-pending', role: 'status', text: '다른 검색어로 다시 찾아보는 중이에요…' });
        el.prepend(pend);
        C.assist(r, ctx.ask, ctx.askOpt).then(o => {
          pend.remove();
          if (!o.used || !el.isConnected) return;
          const el2 = ctx.render(o.result);
          const note = h('div', { class: 'llm-ai', role: 'note' }, h('p', { class: 'llm-tag', text: 'AI가 검색어를 바꿔 다시 찾았어요' }),
            h('p', { class: 'llm-body', text: '처음 검색으로는 못 찾아서, AI가 질문을 ‘' + o.terms.join('’, ‘') + '’(으)로 바꿨고 그 검색어로 공지 목록을 다시 검색했어요. 처음 검색 결과도 맨 아래에 남겨 뒀어요.' }),
            h('p', { class: 'src', text: 'AI는 검색어만 만들었어요. 아래 공지는 학교 공지 목록에서 가져온 것이고, 질문과 맞는지 원문에서 꼭 확인해 주세요.' }));
          const first = el2.firstChild; if (first) el2.insertBefore(note, first); else el2.append(note);
          // 처음 검색 결과(못 찾음 답과 '제목이 조금 비슷한 공지')는 지우지 않고 접어서 남긴다: AI 검색어가 처음 결과보다 나은지는 보장되지 않는다.
          const parent = el.parentNode, next = el.nextSibling;
          const fb = el.querySelector('.fb'); if (fb) fb.remove();
          el2.append(h('details', { class: 'llm-orig' }, h('summary', { text: '처음 검색에서 나온 결과 보기' }), el)); // el이 parent에서 빠진다
          parent.insertBefore(el2, next);
        }).catch(() => { pend.remove(); });
        return;
      }
      if (!LIST_KINDS.includes(r.kind) || !(r.cards || []).length) return;
      const pend = h('p', { class: 'llm-pending', role: 'status', text: 'AI가 문장을 다듬는 중이에요…' });
      const items = el.querySelector('.items'); if (items) items.before(pend); else el.append(pend);
      C.enhance(r).then(o => {
        pend.remove();
        if (!o.used || !el.isConnected) return;
        const box = h('div', { class: 'llm-ai', role: 'note' }, h('p', { class: 'llm-tag', text: 'AI가 다듬은 문장' }), h('p', { class: 'llm-body', text: o.text }),
          h('p', { class: 'src', text: '날짜·숫자·링크는 아래 공지의 내용과 코드로 대조했어요. 기준은 아래 카드와 원문이에요.' }));
        const it = el.querySelector('.items'); if (it) it.before(box); else el.append(box);
      }).catch(() => { pend.remove(); });
    } catch (e) { try { console.info('[KAU LLM] 화면 연결 오류(코드 문장 사용): ' + (e && e.message)); } catch (e2) { /* 무시 */ } }
  }
  function statusNote() {
    const C = ctrl();
    if (!C.available()) return '답 문장은 코드가 공지 본문에서 읽은 값으로 조립해요. 언어모델(AI)은 지금 연결돼 있지 않아요.';
    return '답 문장은 코드가 공지 본문에서 읽은 값으로 조립해요. 위쪽 ‘AI 문장’이 켜져 있으면 AI는 답 문장을 다듬는 데만 쓰여요(검색 순위와 날짜는 건드리지 않아요). AI 문장은 날짜·숫자·링크·신청 상태를 코드로 대조해 통과한 것만 보여 주고, 켜고 끄는 건 위쪽 스위치로 해요.' + (C.isOn() ? '' : ' (지금은 꺼져 있어요)');
  }

  const api = { makeController, after, mount, statusNote, KEY };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    root.KauLLMUI = api;
    if (root.document) { if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', mount); else mount(); }
  }
})(typeof self !== 'undefined' ? self : this);

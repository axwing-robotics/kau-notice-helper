/* 자동 갱신 상태 표시(브라우저·Node 공용). 서버의 /refresh-status(JSON)에서 '마지막 확인' 시각만 읽어 화면에 덧붙인다.
 *  - 서버가 안 되거나 값이 이상하면 아무것도 바꾸지 않는다(기존 화면 그대로).
 *  - 받은 값은 형식(ISO 시각, 결과 코드)을 검사한 뒤 textContent로만 쓴다.
 *  - 마지막 '수집'은 새 글·수정 글이 반영된 시각이고, 마지막 '확인'은 학교 목록을 마지막으로 살펴본 시각이다.
 *    조용한 주말에는 수집 시각이 오래돼도 확인 시각이 최근이면 "오래됐다" 경고를 숨긴다.
 */
(function (root) {
  'use strict';
  const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/;
  const RESULT = /^[a-z_]{1,24}$/;
  const FRESH_HOURS = 3;
  let ST = null;

  function parse(j) {
    if (!j || typeof j !== 'object') return null;
    const o = {};
    for (const k of ['last_run', 'last_ok', 'last_publish']) if (typeof j[k] === 'string' && ISO.test(j[k]) && !isNaN(Date.parse(j[k]))) o[k] = j[k];
    if (typeof j.result === 'string' && RESULT.test(j.result)) o.result = j.result;
    return o.last_ok ? o : null;
  }
  const fmt = iso => new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  const hoursSince = (iso, now) => ((now == null ? Date.now() : now) - Date.parse(iso)) / 3.6e6;
  function isFresh(st, now) { return !!(st && st.last_ok && hoursSince(st.last_ok, now) >= -0.1 && hoursSince(st.last_ok, now) < FRESH_HOURS); }
  function modeText(st) {
    st = st || ST; if (!st || !st.last_ok) return '';
    return '30분마다 자동 갱신(매일 07~24시) · 마지막 확인 ' + fmt(st.last_ok) + (isFresh(st) ? '' : ' (최근 확인이 늦어지고 있어요)');
  }

  // #fresh 줄에 '마지막 확인'을 덧붙이고, 확인이 최근이면 '마지막 수집이 N시간 전' 경고를 지운다.
  function decorate(el) {
    try {
      if (!ST || !el || !root.document) return;
      if (el.querySelector && el.querySelector('.kau-chk')) return;
      const d = root.document;
      const b = d.createElement('b'); b.textContent = fmt(ST.last_ok);
      const sp = d.createElement('span'); sp.className = 'kau-chk'; sp.append(' · 마지막 확인 ', b);
      const stale = [...el.querySelectorAll('.stale')].filter(x => /^마지막 수집이/.test(x.textContent || ''));
      if (stale.length) { if (isFresh(ST)) { stale.forEach(x => x.remove()); el.append(sp); } else el.insertBefore(sp, stale[0]); }
      else el.append(sp);
    } catch (e) { /* 표시만 못 하고 넘어간다 */ }
  }

  function start(url) {
    try {
      if (!url || !root.fetch) return;
      const host = (root.location && root.location.hostname) || '';
      if (/^(127\.|localhost$|\[?::1\]?$)/.test(host)) return;        // 내 컴퓨터에서 열었을 때는 부르지 않는다
      const ctl = typeof AbortController === 'function' ? new AbortController() : null;
      const tm = setTimeout(() => { try { ctl && ctl.abort(); } catch (e) { /* 무시 */ } }, 4000);
      root.fetch(url, { method: 'GET', cache: 'no-store', credentials: 'omit', signal: ctl ? ctl.signal : undefined })
        .then(r => (r.ok ? r.json() : null)).then(j => {
          clearTimeout(tm); const st = parse(j); if (!st) return; ST = st; root.KAU_REFRESH = st;
          if (root.document) decorate(root.document.getElementById('fresh'));
        }).catch(() => { clearTimeout(tm); });
    } catch (e) { /* 무시 */ }
  }

  const api = { parse, fmt, isFresh, modeText, decorate, start, get state() { return ST; }, _set(s) { ST = s; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KauRefresh = api;
  if (root.document && root.KAU_REFRESH_STATUS_URL) start(root.KAU_REFRESH_STATUS_URL);
})(typeof window !== 'undefined' ? window : globalThis);

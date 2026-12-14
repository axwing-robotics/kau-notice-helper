// 서버에 올릴 때 설정하는 값.
// KAU_LLM_ENDPOINT: 언어모델 프록시(Cloudflare Worker) 주소. 비어 있으면 언어모델은 꺼지고 코드 문장만 쓴다.
//   예: 'https://kau-llm-proxy.<계정>.workers.dev/'  (배포 방법은 ../worker/README.md)
// 키는 브라우저에 두지 않는다. 키는 프록시(Worker)의 비밀값에만 있다.
window.KAU_LLM_ENDPOINT = '';
window.KAU_LLM = null;   // 자동 연결이 채운다: async (prompt) => string
(function () {
  // 로컬 시험용: 주소 끝에 ?llm=http://127.0.0.1:8787/ 를 붙이면 그 주소를 쓴다. 내 컴퓨터(loopback) 주소만 받는다.
  try {
    const q = new URLSearchParams(location.search).get('llm');
    if (q && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$|\?)/.test(q)) window.KAU_LLM_ENDPOINT = q;
  } catch (e) { /* 무시 */ }
  // 자동 연결: 엔드포인트가 있으면 window.KAU_LLM을 makeClient로 만든다(llm_adapter.js가 먼저 읽힌 뒤에 실행된다).
  function connect() {
    if (window.KAU_LLM || !window.KAU_LLM_ENDPOINT || !window.KauLLM) return;
    window.KAU_LLM = window.KauLLM.makeClient({ endpoint: window.KAU_LLM_ENDPOINT, timeoutMs: 7000, maxCallsPerSession: 30, minGapMs: 1500 });
  }
  window.KAU_LLM_CONNECT = connect;
  connect();
  if (!window.KAU_LLM) document.addEventListener('DOMContentLoaded', connect);
})();
// 빌드 스크립트(pipeline/build_public.py)가 붙인 줄: 데이터 모양
window.KAU_DATA_MODE = 'slim';

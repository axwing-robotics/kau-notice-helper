// 서버에 올릴 때 설정하는 값.
// KAU_LLM_ENDPOINT: 언어모델 프록시 주소(네이버 클라우드 서버, worker/kau_llm_proxy.py). 비어 있으면 언어모델은 꺼지고 코드 문장만 쓴다.
// 키는 브라우저와 저장소에 두지 않는다. 키는 프록시 서버의 환경변수에만 있고, 서버가 하루·누적 비용 상한을 직접 지킨다.
if (typeof window.KAU_LLM_ENDPOINT === 'undefined') window.KAU_LLM_ENDPOINT = 'https://kau.211-233-211-203.sslip.io/llm'; // 시험에서는 먼저 ''로 두면 꺼진 상태를 확인할 수 있다
// KAU_LLM_EXPAND: 못 찾은 질문의 검색어를 언어모델로 바꾸는 기능. 기본 꺼짐. 실제 Kimi로 블라인드 못 찾음 20건에서 재 보니 바꾼 뒤 1위 정답이 11/19로 기존 '제목이 비슷한 공지' 목록(15/20)보다 낮았다.
//   켜려면 이 파일에서 window.KAU_LLM_EXPAND = true 로 둔다.
if (typeof window.KAU_LLM_EXPAND === 'undefined') window.KAU_LLM_EXPAND = false;
// KAU_REFRESH_STATUS_URL: 자동 갱신 서버가 알려 주는 '마지막 확인' 시각 주소(없으면 표시만 생략). 로컬 주소에서는 부르지 않는다.
//   GitHub Pages 사본은 저장소 data/ 를 올리는 서버의 상태를 읽고, 팀 서버에서 연 화면은 그 서버가 만든 데이터를 보여 주므로 같은 서버의 상태를 읽는다.
if (typeof window.KAU_REFRESH_STATUS_URL === 'undefined') {
  window.KAU_REFRESH_STATUS_URL = (typeof location !== 'undefined' && location.protocol === 'https:' && !/\.github\.io$/.test(location.hostname))
    ? location.origin + '/refresh-status'
    : 'https://kau.211-233-211-203.sslip.io/refresh-status';
}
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
    window.KAU_LLM = window.KauLLM.makeClient({ endpoint: window.KAU_LLM_ENDPOINT, timeoutMs: 14000, maxCallsPerSession: 30, minGapMs: 1500 });
  }
  window.KAU_LLM_CONNECT = connect;
  connect();
  if (!window.KAU_LLM) document.addEventListener('DOMContentLoaded', connect);
})();
// 빌드 스크립트(pipeline/build_public.py)가 붙인 줄: 데이터 모양
window.KAU_DATA_MODE = 'slim';

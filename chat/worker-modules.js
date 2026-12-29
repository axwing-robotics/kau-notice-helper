// 같은 검색 파일을 한꺼번에 받고 선언한 순서대로 실행한다. 구형 브라우저는 worker.js의 importScripts를 사용한다.
import '../js/engine_v3.js?v=27';
import '../js/pii_mask.js?v=27';
import '../js/english.js?v=27';
import '../js/query_tools.js?v=27';
import '../js/agent.js?v=27';
import '../js/data_loader.js?v=27';
import '../js/reader.js?v=27';
import '../js/school_calendar.js?v=27';
import './kau-bridge.js?v=27';
import './worker.js?v=27';

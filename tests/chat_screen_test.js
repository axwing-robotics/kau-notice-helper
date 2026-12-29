// 대화 화면(chat/) 시험. 외부 패키지와 브라우저 없이 화면 스크립트를 그대로 돌린다(_screen.js).
//   C1 정적 검사: CSP, 바깥 주소, 위험한 API, 판 번호   C2 자료 읽기와 첫 화면   C3 나쁜 공지와 질문이 글자로만 나오는지
//   C4 달력 파일(.ics)에 줄이 끼어들지 않는지   C5 긴 질문   C6 자료를 못 읽었을 때와 다시 읽기   C7 글 나누기   C8 새 자료로 바꾸기
//   R 최근 검색(질문, 찾기 조건, 맞춤 상담 조건을 이 브라우저에 남기고 다시 찾기)   O 목록 차례 안내와 맞춤 상담 묶음, 화면 문구
// 실행: node tests/chat_screen_test.js   (KAU_DATA_SLIM=<공개 자료 폴더>로 다른 자료를 쓸 수 있다. VERBOSE=1이면 항목별 출력)
'use strict';
const fs = require('fs'), path = require('path');
const { check, done } = require('./_mini.js');
const { openScreen, P, SCREEN } = require('./_screen.js');
const N = require('../chat/notice-text.js');
const rd = f => fs.readFileSync(path.join(P, f), 'utf8');
const bare = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1');
const NOW = '?asof=2026-12-24&hm=20:00';

// ───────── C1 정적 검사 ─────────
function c1() {
  const styles = ['chat.css', 'panel.css'];
  const html = rd('chat/index.html'), css = styles.map(f => rd('chat/' + f)).join('\n'), font = rd('chat/assets/font/pretendard.css');
  const csp = (html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]*)"/) || [])[1] || '';
  const dir = n => (csp.split(';').map(x => x.trim()).find(x => x.startsWith(n + ' ')) || '').split(/\s+/).slice(1).join(' ');
  const scripts = [...html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)].map(m => m[1]), v = (html.match(/data-v="(\d+)"/) || [])[1];
  check('C1 CSP가 첫 스크립트보다 앞에 있고 기본값은 모두 막음', html.indexOf('Content-Security-Policy') < html.indexOf('<script') && dir('default-src') === "'none'", csp);
  check('C1 CSP: 스크립트, 모양, 글꼴, 작업자는 이 주소 것만', ['script-src', 'style-src', 'font-src', 'worker-src'].every(n => dir(n) === "'self'"), csp);
  check('C1 CSP: 연결은 이 주소와 우리 공지 서버뿐', dir('connect-src') === "'self' https://kau.13-209-92-75.sslip.io", dir('connect-src'));
  check('C1 CSP: 주소 기준과 양식 보내기를 막음', dir('base-uri') === "'none'" && dir('form-action') === "'none'", csp);
  check('C1 인라인 스크립트, 이벤트 속성, 모양 속성이 없다', !/<script(?![^>]*\bsrc=)/.test(html) && !/\son[a-z]+=/i.test(html) && !/<style|\sstyle=/.test(html));
  check('C1 바깥 주소에서 스크립트, 모양, 그림을 불러오지 않는다', !/<(?:script|link|img)[^>]*(?:src|href)="(?:https?:)?\/\//.test(html) && !/url\(\s*["']?(?:https?:)?\/\//.test(css + font) && !/@import/.test(css));
  check('C1 원문으로 나갈 때 이 화면 주소를 넘기지 않는다', /name="referrer"\s+content="no-referrer"/.test(html));
  check('C1 화면 스크립트가 차례대로 모두 있다', scripts.map(s => s.split('?')[0]).join() === SCREEN.join() && scripts.every(s => fs.existsSync(path.join(P, 'chat', s.split('?')[0]))), scripts.join(' '));
  check('C1 판 번호가 모두 같다', !!v && [...html.matchAll(/\?v=(\d+)"/g)].every(m => m[1] === v) && (html.match(/\?v=/g) || []).length === SCREEN.length + styles.length && styles.every(f => html.includes('href="' + f + '?v=' + v + '"')), v);
  check('C1 화면이 돌지 못할 때 보이는 안내가 있다', /class="fallback"/.test(html) && /https:\/\/www\.kau\.ac\.kr/.test(html));
  const modules = [...rd('chat/worker-modules.js').matchAll(/^import '([^']+)';$/gm)].map(m => m[1]);
  const imports = [...rd('chat/worker.js').matchAll(/'([.\/a-z_0-9-]+\.js)'/gi)].map(m => m[1]).concat('./worker.js');
  check('C1 검색 모듈과 구형 작업자의 순서와 버전, 실제 파일 일치', imports.length > 1 && modules.join() === imports.map(n => n + '?v=' + v).join() && imports.every(n => fs.existsSync(path.join(P,'chat',n))));
  check('C1 기다리는 동안 실패 문구를 먼저 보이지 않는다', html.includes('<noscript>화면을 열지 못했어요.') && scripts.every(src => html.includes('<script defer src="' + src + '"')));
  const BAD = [/insertAdjacentHTML/, /document\.write/, /\beval\s*\(/, /new\s+Function\s*\(/, /set(?:Timeout|Interval)\s*\(\s*['"`]/, /document\.cookie/, /sendBeacon/, /XMLHttpRequest/, /WebSocket/, /EventSource/, /srcdoc/];
  for (const f of SCREEN.concat('worker.js', 'worker-modules.js')) {
    const s = bare(rd('chat/' + f)), hit = BAD.filter(re => re.test(s));
    check('C1 ' + f + ': 위험한 API가 없다', !hit.length, hit.join(' '));
    if (f !== 'store.js' && f !== 'worker.js') check('C1 ' + f + ': 네트워크를 부르지 않는다', !/\bfetch\s*\(/.test(s));
  }
  check('C1 화면이 부르는 주소는 갱신 상태 하나뿐', (bare(rd('chat/store.js')).match(/\bfetch\s*\(([^,)]*)/g) || []).join() === 'fetch(STATUS_URL');
  check('C1 새 창 링크마다 noopener noreferrer', SCREEN.flatMap(f => rd('chat/' + f).match(/<a [^>]*target="_blank"[^>]*>/g) || []).every(t => /noopener/.test(t) && /noreferrer/.test(t)));
  check('C1 옛 주소의 검색 코드가 지금 것과 같다', rd('chat/kau-bridge.js') === rd('mahachat/kau-bridge.js'));
  const all = SCREEN.map(f => rd('chat/' + f)).join('\n');
  check('C1 공지 번호나 평가 예시 문장을 코드에 적어 두지 않았다', !/\bn1\d{4}\b|seq\s*[=:]\s*1\d{4}\b/.test(bare(all)) && !/공모전\s*알려|몇\s*학점까지\s*가능/.test(bare(all)));
}

// 화면 HTML에 우리가 만들지 않은 태그, 이벤트 속성, 바깥 주소가 있는지 본다
const TAGS = new Set('section,header,div,p,h1,h2,h3,span,b,small,strong,em,mark,button,svg,path,circle,rect,img,a,form,input,label,select,option,details,summary,ul,li,ol,dl,dt,dd,table,thead,tbody,tr,th,td,article,nav,aside,time,br,hr,i,progress,main,footer'.split(','));
function leaks(html) {
  const out = [];
  for (const m of html.matchAll(/<\/?([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/g)) {
    const tag = m[1].toLowerCase(), attr = m[2];
    if (!TAGS.has(tag)) out.push('<' + tag + '>');
    if (/\son[a-z]+\s*=/i.test(attr.replace(/"[^"]*"/g, '""'))) out.push('이벤트 속성 ' + attr.slice(0, 80));
    for (const [, k, u] of attr.matchAll(/\s(href|src)="([^"]*)"/g)) {
      const ok = k === 'src' ? /^(?:\.\.\/)?assets\/[\w./-]+$/.test(u) : /^https?:\/\/(?:[\w-]+\.)*kau\.ac\.kr\//i.test(u) || /^tel:\d+$/.test(u);
      if (!ok) out.push(k + '=' + u.slice(0, 80));
    }
    if (tag === 'img' && !/\ssrc="(?:\.\.\/)?assets\//.test(attr)) out.push('그림 ' + attr.slice(0, 80));
  }
  return out;
}

// ───────── C2, C3, C4 ─────────
async function screen() {
  const s = await openScreen({ search: NOW });
  check('C2 자료를 읽는다', s.run('loaded') === true && s.run('archive.length') > 5000, s.run('archive.length'));
  check('C2 자료는 data/ 아래 파일과 갱신 상태만 읽는다', s.fetched.every(u => /^\.\.\/(?:data\/[\w/-]+\.json|refresh-status)(?:\?|$)/.test(u)), s.fetched.join(' '));
  check('C2 첫 화면에 공지 건수가 보인다', new RegExp(s.run('archive.length').toLocaleString('ko-KR') + '건').test(s.text()), s.text().slice(0, 80));
  for (const a of ['agenda', 'find', 'saved', 'counsel', 'menu', 'about']) { const h = await s.open(a); check('C2 화면이 열린다: ' + a, (a === 'menu' ? /role="switch"/.test(h) && /다크 모드/.test(h) && /이용 안내/.test(h) && (h.match(/<button/g) || []).length === 2 : s.text(h).length > 20) && !/undefined|NaN|\[object/.test(s.text(h)), s.text(h).slice(0, 120)); }
  const before = s.fetched.length;
  await s.ask('휴학 신청은 언제까지 하면 돼?');
  check('C2 질문에 답하고 근거 공지를 단다', s.run('liveState.ids.length') > 0 && /근거/.test(s.text()), s.text().slice(0, 160));
  check('C2 질문이 주소에 실려 나가지 않는다', s.fetched.slice(before).every(u => /^\.\.\/(?:data\/bodies\/[\w-]+\.json|api\/chat$)/.test(u)), s.fetched.slice(before).join(' '));
  check('C2 질문은 팀 서버에만, 본문에 실어 보낸다', s.sent.length === 1 && s.sent[0].method === 'POST' && s.sent[0].url === '../api/chat' && JSON.parse(s.sent[0].body).question === '휴학 신청은 언제까지 하면 돼?', JSON.stringify(s.sent).slice(0, 200));
  await s.ask('복학 신청은 언제까지 하면 돼?');
  check('C2 서버가 답하지 못하면 이 기기에서 답하고, 한동안 서버에 다시 묻지 않는다', s.sent.length === 1 && s.run('liveState.ids.length') > 0, s.sent.length + ' ' + s.text().slice(0, 100));

  const X = '<img src=x onerror=alert(1)>', SC = '<script>alert(1)</script>';
  const evil = [
    { url: 'javascript:alert(1)', at: [{ n: X + '신청서.hwp', u: 'javascript:alert(2)' }] },
    { url: 'https://evil.example/login', at: [{ n: '신청서.hwp', u: 'https://kau.ac.kr.evil.example/a' }] },
    { url: 'https://kau.ac.kr/kaulife/notice.php?seq=1"onmouseover="alert(1)', at: [{ n: '"><svg onload=alert(1)>양식.pdf', u: 'https://kau.ac.kr/a"b' }] },
    { url: ' data:text/html,' + SC, at: [] },
  ];
  const keys = evil.map((e, i) => {
    s.run(`(() => { const k = docs.length, d = ${JSON.stringify({
      id: 'n999900' + i, title: `나쁜시험${i} ${X} 신청 안내`, name: `나쁜시험${i} ${X} 신청 안내`, board: '일반공지', date: '2026-12-20', dept: SC + '팀', url: e.url, state: 'open', start: '2026-12-20', end: '2026-12-31', tm: '18:00', beg: '09:00',
      periods: [[`1차 ${X} 신청`, '2026-12-20', '2026-12-25', null, null], ['2차 신청', '2026-12-26', '2026-12-31', null, null]], label: X, pic: 1, body: 1, stage: '신청 마감', norm: '나쁜시험' + i, at: e.at,
      quote: `신청기간: 2026.12.20. ~ 2026.12.31. ${X}\n신청방법: ${SC} 홈페이지에서 신청\n제출서류\n1) ${X} 신청서 1부\n2) 성적증명서 1부\n문의: ${X} 학생지원팀 02-300-0114`,
    })}; docs.push(d); byDoc.set(d.id, k); archive.unshift(k); saved.add(k); })()`);
    return s.run('docs.length') - 1;
  });
  const seen = [];
  for (const [i, k] of keys.entries()) for (const a of ['detail', 'context', 'prep', 'src', 'files', 'event', 'start', 'end']) { try { const h = await s.open(a + ':' + k); seen.push([a + ' 나쁜 공지 ' + i, h + s.run('head()')]); } catch (e) { /* 그런 화면이 없는 이름은 지나간다 */ } }
  for (const a of ['saved', 'compare', 'agenda', 'find']) { await s.open('home'); seen.push(['목록 ' + a, await s.open(a)]); }
  await s.open('compare'); for (const k of keys.slice(0, 2)) seen.push(['비교 ' + k, await s.open('put:' + k)]);
  check('C3 나쁜 공지 둘을 나란히 견준 화면', /class="values"/.test(s.html()) && /&lt;img src=x/.test(s.html()));
  s.run("pickWord = '\"><img src=x onerror=alert(1)>'"); await s.open('drop:0'); s.run("pickWord = '\"><img src=x onerror=alert(1)>'"); seen.push(['비교할 공지 찾기', s.html()]); await s.open('renew');
  s.run('roomy.matches = true'); // 넓은 화면은 두 칸을 함께 그린다
  for (const a of ['home', 'find', 'detail:' + keys[0], 'src:' + keys[0], 'agenda', 'saved']) { await s.open(a); s.run('render()'); seen.push(['두 칸 ' + a, s.run("$('#studio').innerHTML")]); }
  s.run('roomy.matches = false; render()');
  for (const q of [X, SC + ' 휴학 신청 언제까지야', '"><svg onload=alert(1)> 장학금', "' onfocus=alert(1) autofocus='"]) { await s.ask(q); seen.push(['질문 ' + q, s.html() + s.run('head() + entry()')]); }
  for (const [n, h] of seen) { const l = leaks(h); check('C3 글자로만 나온다: ' + n, !l.length, l.slice(0, 4).join(' | ')); }
  check('C3 나쁜 공지가 실제로 화면에 나왔다(시험이 비지 않았다)', seen.filter(([, h]) => /&lt;img src=x/.test(h)).length >= 12, seen.filter(([, h]) => /&lt;img src=x/.test(h)).length);
  await s.open('detail:' + keys[1]);
  check('C3 학교가 아닌 주소로는 원문 단추를 만들지 않는다', !/evil\.example/.test(s.html()), '');

  const LF = '\r\nBEGIN:VALARM\r\nACTION:DISPLAY\r\nEND:VALARM';
  for (const [i, over] of [{ name: '달력시험' + LF }, { name: '달력시험\u2028BEGIN:VALARM\u0085ACTION:AUDIO\u2029' }, { url: 'https://kau.ac.kr/kaulife/notice.php?seq=4' + LF }, { url: 'javascript:alert(1)', id: '../../evil;VALUE=URI' }].entries()) {
    s.run(`Object.assign(docs[${keys[0]}], ${JSON.stringify(Object.assign({ name: '달력시험', url: 'https://kau.ac.kr/kaulife/notice.php?seq=1', id: 'n9999000' }, over))}); calendarFile(${keys[0]})`);
    const ics = await s.blobs.at(-1).text(), lines = ics.split('\r\n');
    check('C4 달력 파일은 정해진 11줄뿐 #' + i, lines.length === 12 && !/[\r\n\u0085\u2028\u2029]/.test(ics.replace(/\r\n/g, '')) && lines.slice(0, -1).every(l => /^(?:BEGIN|VERSION|PRODID|UID|DTSTAMP|DTSTART|SUMMARY|URL|END)[:;]/.test(l)) && !lines.includes('BEGIN:VALARM'), ics);
    check('C4 달력 파일의 주소와 이름이 안전하다 #' + i, /\r\nURL:https:\/\/(?:www\.)?kau\.ac\.kr[^\r\n]*\r\n/.test(ics) && /\r\nUID:\w+-(?:end|start)-\d{8}@/.test(ics) && !/[\\/:*?"<>|\r\n]/.test(s.files.at(-1).name), ics + s.files.at(-1).name);
  }
}

// ───────── C5 긴 질문, C6 자료를 못 읽었을 때 ─────────
/** 답 한 덩이를 그린 글. 자료 없이 지어낸 답으로 본다 */
async function drawn() {
  const s = await openScreen({ search: '?asof=2026-12-24&hm=20:00' });
  const draw = (q, parts, per) => s.run(`answerHtml(${JSON.stringify(q)}, ${JSON.stringify(parts)}, true, '', ${JSON.stringify({ title: '나누어 내기 안내', periods: per, state: 'closed' })})`);
  const per = [['1회차 등록기간', '2026-08-24', '2026-08-28', null, null], ['2회차 등록기간', '2026-09-22', '2026-09-28', null, null], ['3회차 등록기간', '2026-10-21', '2026-10-23', null, null]];
  const three = '1회차: 2026. 8. 24.(월) ~ 2026. 8. 28.(금) / 2회차: 2026. 9. 22.(화) ~ 2026. 9. 28.(월) / 3회차: 2026. 10. 21.(수) ~ 2026. 10. 23.(금)';
  const count = (h, w) => h.split(w).length - 1;
  let h = draw('나누어 내기 언제야', [{ tag: '등록기간', text: three }, { tag: '신청 방법', text: '종합정보시스템에서 신청' }], per);
  check('S 회차별 기간을 두 번 보이지 않는다', ['1회차', '2회차', '3회차'].every(w => count(h, w) === 1), h);
  h = draw('나누어 내기 언제야', [{ tag: '신청 방법', text: '종합정보시스템에서 신청' }], per);
  check('S 답에 회차별 줄이 없으면 공지의 기간으로 보인다', ['1회차', '2회차', '3회차'].every(w => count(h, w) === 1), h);
  h = draw('반환 기준', [{ tag: '반환 기준', text: '30일까지: 6분의 5 반환 / 60일까지: 3분의 2 반환 / 90일까지: 2분의 1 반환' }], []);
  check('S 표에서 온 줄은 줄마다 띄운다', count(h, 'class="line"') === 3 && count(h, '</span>') === count(h, '<span'), h);
  check("S '3분의 2'는 두 줄로 갈라지지 않는다", h.includes('3분의\u00a02'), h);
  h = draw('반환 기준', [{ tag: '반환 기준', text: '개강 전까지 전액을 반환합니다. 자세한 기준은 재무팀에 문의하세요.' }], []);
  check('S 문장으로 적은 답은 그대로 둔다', count(h, 'class="line"') === 0, h);
}

async function edges() {
  const t0 = Date.now();
  const s = await openScreen({ search: NOW + '&q=' + encodeURIComponent('가'.repeat(100000)) });
  await s.until('!pending && liveState', 15000);
  check('C5 주소의 10만 자 질문은 350자까지만 쓰고 5초 안에 끝난다', s.run('liveState.q.length') <= 350 && Date.now() - t0 < 5000, s.run('liveState.q.length') + '자 ' + (Date.now() - t0) + 'ms');

  let down = true;
  const f = await openScreen({ search: NOW, grab: u => (down && /\/data\//.test(u) ? { ok: false, status: 503, body: '{}' } : null) });
  check('C6 자료를 못 읽으면 알려 주고 다시 읽는 단추를 준다', f.run('loadError') === true && /다시 불러오기/.test(f.html()), f.text().slice(0, 160));
  f.run("ask('휴학 신청은 언제까지 하면 돼?')");
  await f.until('!pending', 5000);
  check('C6 못 읽은 동안의 질문에는 못 읽었다고 답한다', /불러오지 못했어요/.test(f.text()), f.text().slice(0, 160));
  down = false;
  f.run("actionFor('reload')");
  check('C6 자료가 돌아오면 새로고침 없이 다시 읽는다', await f.until('loaded && !loadError', 15000), '');
  await f.ask('휴학 신청은 언제까지 하면 돼?');
  check('C6 다시 읽은 뒤에는 답한다', f.run('liveState.ids.length') > 0, f.text().slice(0, 160));

  // 갱신 시각이 바뀌면 새 자료를 읽고, 읽던 화면과 저장은 그대로 둔다
  let stamp = '2026-12-24T13:55:00+09:00';
  const n = await openScreen({ grab: u => (/refresh-status$/.test(u) ? { ok: true, status: 200, body: JSON.stringify({ last_ok: stamp, last_publish: stamp }) } : null) });
  await n.until('serverStatus');
  const id = n.run('docs[archive[3]].id');
  await n.open('detail:' + n.run('archive[3]'));
  n.run('saved.add(archive[3])');
  const at = n.fetched.filter(u => /corpus_index/.test(u)).length;
  await n.run('checkFresh()');
  check('C8 새 자료가 없으면 목록을 다시 받지 않는다', n.fetched.filter(u => /corpus_index/.test(u)).length === at, '');
  stamp = '2026-12-24T14:25:00+09:00';
  await n.run('checkFresh()');
  check('C8 새 자료가 나오면 목록을 다시 받고, 읽던 공지와 저장을 지킨다', n.fetched.filter(u => /corpus_index/.test(u)).length === at + 1 && n.run('docAt(notice).id') === id && n.run('saved.has(notice)') === true && n.run('phase') === 'detail', '');
}

// ───────── C7 글 나누기(공지 글을 항목으로) ─────────
function c7() {
  const rows = t => Object.fromEntries(N.noticeRows(t, { max: 14 }).rows.map(r => [r.k, r.v]));
  let r = rows('1. 신청기간 : 2027. 1. 4.(월) ~ 1. 8.(금) 17:00\n2. 신청대상 : 재학생\n3. 문의 : 가나다팀 02-300-0000');
  check('C7 이름표가 붙은 줄을 항목으로 나눈다', /1\. 4\./.test(r['기간']) && r['대상'] === '재학생' && /02-300-0000/.test(r['문의']), JSON.stringify(r));
  r = rows('3. 신청방법\n□ 제출서류\n1) 참가 신청서 1부\n2) 성적증명서 1부\n□ 신청방법\n1) 이메일로 제출(test@kau.ac.kr)');
  check('C7 소제목 아래 줄을 그 항목으로 묶는다', r['서류'] === '참가 신청서 1부\n성적증명서 1부' && /이메일로 제출/.test(r['방법']), JSON.stringify(r));
  r = rows('제출서류\n\n창업센터 212호에서 진행');
  check('C7 떨어진 줄은 소제목에 묶지 않는다', !r['서류'], JSON.stringify(r));
  const ans = (q, t, quote = '') => N.answerRows(q, N.splitAnswer(t), true, quote);
  check('C7 따옴표로 옮긴 줄 뒤에 괄호 말이 붙어도 닫는 따옴표만 남지 않는다', !/[“”]/.test(N.splitAnswer('[신청 방법] “4) 지원방법: 재단 홈페이지에서 확인 후 등기우편 접수” (홈페이지 메뉴: ‘항대생활 > 장학 및 대출’). [담당 부서] 학생지원팀').map(p => p.text).join(' ')), '');
  // 무엇을 물었는지 확실할 때만 그 항목이 없다고 말한다
  {
    const CUP = '‘나래 드론 경진대회 참가자 모집’ 공지에서 확인한 내용이에요. [신청방법] 온라인 신청서 제출 [신청기간] 12월 2일(화) ~ 1월 9일(금) (신청 중 · D-15) [참가대상] 학부 재학생 및 휴학생';
    const lost = q => { const x = N.answerRows(q, N.splitAnswer(CUP), true, '', '나래 드론 경진대회 참가자 모집'); return (x.missing || '') + '/' + (x.absent || '') + '/' + ((x.rows[0] || {}).k || ''); };
    check('C7 신청하는 곳을 물은 말은 방법을 물은 것이다', lost('나래 드론 경진대회 신청은 어디서 해?') === '//방법', lost('나래 드론 경진대회 신청은 어디서 해?'));
    check('C7 기간을 물은 말에 돈이 없다고 하지 않는다', lost('나래 드론 경진대회 신청 기간이 얼마나 돼?') === '//기간', lost('나래 드론 경진대회 신청 기간이 얼마나 돼?'));
    check('C7 기관을 물은 말에 장소가 없다고 하지 않는다', /^\/\//.test(lost('나래 드론 경진대회 주최 기관이 어디야?')), lost('나래 드론 경진대회 주최 기관이 어디야?'));
    check('C7 열리는 곳을 물었는데 없으면 없다고 한다', /^장소\/장소/.test(lost('나래 드론 경진대회 어디서 열려?')), lost('나래 드론 경진대회 어디서 열려?'));
    check('C7 참가비를 물었는데 없으면 없다고 한다', /^비용\/비용/.test(lost('나래 드론 경진대회 참가비 얼마야?')), lost('나래 드론 경진대회 참가비 얼마야?'));
  }
  let a = ans('몇 학점까지 들을 수 있어?', '‘가나다 안내’ 공지에서 확인한 내용이에요. [최대] 12학점 [그 밖의 내용] 신청기간: 1. 4.(월) ~ 1. 8.(금)', '최대 12학점\n\n단, 신입생 및 편입생,\n성적우수자는 15학점까지 신청 가능');
  check('C7 물은 값이 맨 앞에, 예외가 바로 뒤에 온다', a.rows[0].k === '학점' && /^최대 12학점\n단, 신입생 및 편입생, 성적우수자는 15학점까지 신청 가능$/.test(a.rows[0].v), JSON.stringify(a.rows));
  a = ans('서류는 뭐 내야 해?', '[신청기간] 1월 4일(월) ~ 1월 8일(금) [신청방법] 제출서류 / 참가 신청서 1부 / 성적증명서 1부');
  check('C7 답 조각 안의 소제목도 항목이 된다', a.rows[0].k === '서류' && a.rows[0].v === '참가 신청서 1부\n성적증명서 1부' && !/신청서/.test(a.rows.find(x => x.k === '기간').v), JSON.stringify(a.rows));
  a = ans('서류는 뭐 내야 해?', '[신청기간] 1월 4일(월) ~ 1월 8일(금)', '신청기간 : 2027. 1. 4. ~ 1. 8.');
  check('C7 물은 항목이 없으면 없다고 알린다', a.missing === '서류', JSON.stringify(a));
  // 학년이나 학번에 따라 다른 조건은 누구의 조건인지 빠지면 안 된다
  a = ans('누가 신청할 수 있어?', '[신청대상] 2학년 이동 신청대상: 1학년 수료자 / 3학년 이동 신청대상: 2학년 수료자 / 2031학번부터 이동 신청대상: 2학년은 구름공학과, 3학년은 모든 학과 / 휴학생 이동 신청: 복학 신청 뒤 가능');
  check('C7 학년과 학번마다 다른 조건을 나눠 적는다', /^2학년[^:\n]*: 1학년 수료자\n3학년[^:\n]*: 2학년 수료자\n2031학번부터[^:\n]*: 2학년은 구름공학과, 3학년은 모든 학과\n/.test(a.rows[0].v), JSON.stringify(a.rows));
  a = ans('편입생도 돼?', '[이동 신청 불가 대상] 편입생 [신청대상] 재학생');
  check('C7 안 되는 대상의 이름에 무엇이 안 되는지 적는다', a.rows.some(x => x.name === '신청 불가 대상' && x.v === '편입생'), JSON.stringify(a.rows));
  a = ans('본심 제출 서류 뭐야', '[본심 제출] 2027. 1. 10.(일) 23:59까지 보고서, 서약서 및 발표영상 제출 [결과발표] 2027. 1. 14.(목) [참고] 물으신 내용은 여기에 실린 공지 본문 일부에서는 찾지 못했어요. 원문에서 확인해 주세요.', '본심 제출 : 2027. 1. 10.(일) 23:59까지\n보고서, 서약서 및 발표영상 제출');
  // 단계를 물었는데 끝난 단계의 방법을 붙이지 않는다
  const steps = '가. 참가 신청\n신청방법 : 온라인 설문으로 신청\n\n나. 본선 제출\n제출방법 : 역량관리시스템으로 제출';
  let b = ans('예선 언제야', '[예선] 2027. 1. 10.(일)', steps);
  check('C7 물은 단계의 방법이 아니면 붙이지 않는다', !b.rows.some(x => x.k === '방법'), JSON.stringify(b.rows));
  b = ans('본선 제출 언제까지야', '[본선 제출] 2027. 1. 31.(일) 23:59까지', '나. 본선 제출\n제출방법 : 역량관리시스템으로 제출');
  check('C7 물은 단계의 방법은 붙인다', b.rows.some(x => x.k === '방법' && /역량관리/.test(x.v)), JSON.stringify(b.rows));
  // 같은 날짜를 문장과 줄로 두 번 말하지 않는다
  const say = ["12월 25일(금) 기준, ‘가나다 대회’ 공지에 적힌 예선 제출: 2027년 1월 10일(일) 23:59까지. 아직 마감 전이에요."];
  let line = [{ k: '방법', name: '제출 방법', v: '이메일' }, { k: '기간', name: '예선 제출', v: '2027. 1. 10.(일) 23:59까지\n보고서 제출' }];
  check('C7 문장과 줄의 날짜가 같으면 줄 하나로 합친다', N.mergeSaidDate(say, line) && say.length === 0 && line[0].name === '예선 제출' && line[0].v === '2027년 1월 10일(일) 23:59까지 (마감 전)\n보고서 제출' && line.length === 2, JSON.stringify(line));
  const past = ["12월 25일(금) 기준, ‘가나다 대회’ 공지에 적힌 시상식: 11월 3일(화). 이미 지났어요."];
  line = [];
  check('C7 줄이 없으면 문장을 줄로 옮기고 지난 날짜임을 남긴다', N.mergeSaidDate(past, line) && line[0].v === '11월 3일(화) (지남)', JSON.stringify(line));
  check('C7 낼 것을 늘어놓은 줄이 있으면 서류를 찾은 것이다', a.asked === 1 && !a.missing && !a.absent && /서약서/.test(a.rows[0].v), JSON.stringify(a));
  // 상금: 상 이름 줄은 한 항목으로 보이고, '대상'을 신청 대상으로 읽지 않는다
  b = ans('가나다 대회 상금 얼마야', '[시상 내역] 대상: 1팀, 상금 90만원 / 최우수상: 2팀, 상금 각 40만원 [그 밖의 내용] 대상 도서는 9월 1일부터 전시합니다. / 시상식: 11월 3일(화)', '대상 : 1팀 / 상금 90만원\n최우수상 : 2팀 / 상금 각 40만원\n\n시상식 : 11월 3일(화)');
  check('C7 상금 줄은 시상 내역 한 항목이다', b.rows[0].k === '혜택' && b.rows[0].name === '시상 내역' && b.rows[0].v.split('\n').length === 2 && b.asked === 1, JSON.stringify(b.rows));
  check('C7 상 이름과 문장 속 대상을 신청 대상으로 읽지 않는다', !b.rows.some(x => x.k === '대상'), JSON.stringify(b.rows));
  check('C7 시상식 날짜는 혜택이 아니다', !b.rows.some(x => x.k === '혜택' && /11월 3일/.test(x.v)), JSON.stringify(b.rows));
  b = ans('가나다 대회 상금 얼마야', '[공지 내용] 사전신청 후 출품하면 외식 상품권 1만원권 지급 [참고] 물으신 내용은 여기에 실린 공지 본문 일부에서는 찾지 못했어요. 원문에서 확인해 주세요.', '사전신청 후 출품하면 외식 상품권 1만원권 지급');
  check('C7 상금 대신 다른 혜택만 있으면 찾지 못했다고 알린다', b.asked === 0 && b.missing === '상금', JSON.stringify(b));
  // 답 줄의 차례: 물은 때가 맨 앞, 묻지 않은 단계(결과 발표, 납부)는 뒤
  const names = r => r.rows.map(x => x.name).join(',');
  a = ans('가나다 신청 기간이야?', "1월 5일(화) 기준, ‘가나다 안내’ 공지는 지금 신청할 수 있어요. [신청기간] 1월 4일(월) ~ 1월 8일(금) (신청 중 · D-3) [가나다 허가 결과 통보] 2027. 01. 20.(수) 예정 [등록금 납부 기간] 2027. 01. 25.(월) ~ 01. 26.(화) 예정");
  check('C7 신청 기간을 물으면 결과 통보나 납부 기간보다 신청 기간이 먼저다', a.rows[0].name === '신청 기간' && a.asked === 1, names(a) + ' ' + a.asked);
  a = ans('가나다 시험 언제야?', '[개인별 시험일정 확인] 2026. 5. 26.(화) OPEN 예정 [가나다 기간] 6월 9일(화) ~ 6월 15일(월)');
  check("C7 '확인' 날짜보다 시험 기간이 먼저다", /6월 9일/.test(a.rows[0].v), names(a));
  a = ans('아침밥 언제까지 해?', '[운영일] 9월 7일(월) ~ 9월 23일(수) [그 밖의 내용] 지원금이 줄어 2026년 2학기 아침밥을 축소 운영합니다. / 이용방법: 기존과 동일');
  check("C7 '운영일'처럼 이름표가 낯설어도 날짜로 시작하는 줄이 때의 답이다", a.rows[0].name === '운영일' && /9월 23일/.test(a.rows[0].v), names(a));
  a = ans('팀은 몇 명으로 짜?', '[신청대상] 본교 학생(재학생, 휴학생) [운영방법] 팀(현직자 1명, 팀원 3~6명) 구성하여 활동 진행');
  check('C7 사람 수를 물으면 이름표가 달라도 사람 수가 든 줄이 먼저다', /3~6명/.test(a.rows[0].v), names(a));
  a = ans('오늘(9월 2일) 바꾼 과목은 언제 반영돼?', '[구분] 9/1(화) 오전 변경 건 [내용] 9월 1일(화) 13:00', '9/1(화) 오전 변경 건\n9/1(화) 13시 경 반영 예정\n(예: 9/2(수)에 바꾼 과목은\n9/3(목) 새벽 중 반영됨)');
  check('C7 질문에 적은 날짜가 든 줄을 찾아 다음 줄까지 이어 보인다', /9\/2\(수\).*9\/3\(목\) 새벽/.test(a.rows[0].v), JSON.stringify(a.rows[0]));
  a = ans('추가 신청은 어떻게 해?', '[개설과목 확인] 메뉴위치: 포털 > 교과정보 > 강의시간표 [그 밖의 내용] 원하는 과목의 학과 사무실에 전화로 연락하여 신청 (온라인 신청 아님)');
  check("C7 신청하는 법을 물으면 다른 화면의 '메뉴 위치'가 아니라 신청하는 법이 먼저다", /전화로 연락하여 신청/.test(a.rows[0].v), JSON.stringify(a.rows[0]));
  a = ans('초과학기인데 돼?', '[학점교류 신청기한 및 방법] 신청기한: 2026. 11. 20.(금) 11:00까지 / 신청자격: 본교 재학생(초과학기생 제외) / 지원 방법: 온라인 신청');
  check('C7 이름표가 여럿 든 조각은 항목마다 나눈다', a.rows.some(x => /초과학기생 제외/.test(x.v)), JSON.stringify(a.rows));
  a = ans('신청 언제까지야', '[신청 기간] 2026. 12. 28(월) ~ 2027. 1. 6(수) 제출서류 신청원 1부 성적증명서(열람용) 1부');
  check("C7 쌍점 없이 붙은 '제출서류'도 항목으로 나눈다", a.rows.some(x => x.k === '서류' && /^신청원 1부/.test(x.v)), JSON.stringify(a.rows));
  a = ans('신청 언제야', '[입사신청] 11월 19일(목) ~ 11월 25일(수) [모집 일정] 구 분 [발표] 12월 2일(수)');
  check('C7 표 머리말만 남은 줄은 보이지 않는다', !a.rows.some(x => /^구\s*분$/.test(x.v)), JSON.stringify(a.rows));
  const p = N.roundPeriods([['1차 신청', '2027-01-04', '2027-01-08', null, null], ['2차 신청', '2027-02-01', '2027-02-05', null, null]]);
  check('C7 회차별 기간을 한 묶음으로', p && p.list.map(x => x.n).join() === '1,2', JSON.stringify(p));
  check('C7 회차가 하나면 묶지 않는다', N.roundPeriods([['1차 신청', '2027-01-04', '2027-01-08', null, null]]) === null);
  const A = require('../js/agent.js');
  const doc = (per, body) => ({ id: 'n1', title: '근로학생 모집', date: '2026-12-15', hb: true, body, per: [Object.assign({ role: 'apply', start: '2026-12-15', end: '2026-12-15', start_time: null, end_time: null, form: 'single', label: '', src: 'body', conf: 'high' }, per)] });
  const pick = d => { const x = A.statusAt(d, '2026-12-24', '12:00'); return x.state; };
  const listOnly = pick(doc({ until: '모집 시 마감' })), withBody = pick(doc({ text: '- 2026년 12월 15일 ~ 모집 시 마감' }, '- 2026년 12월 15일 ~ 모집 시 마감'));
  check("C7 '모집 시 마감'은 발췌를 받기 전과 뒤 모두 마감으로 보지 않는다", listOnly === withBody && listOnly === 'rolling', listOnly + ' ' + withBody);
}

// ───────── C9 서버에 물어 답하기 ─────────
async function served() {
  const core = require(path.join(P, 'mcp', 'kau_mcp_core.js'));
  const got = [];
  const server = async b => { got.push(b); const r = await core.answerQuestion({ question: b.question, as_of: b.as_of, time: b.time, prev: b.prev }); return { answer: r.answer, sources: r.sources, gen_time: r.gen_time, screen: r.screen }; };
  const s = await openScreen({ search: NOW, server });
  await s.ask('휴학 신청은 언제까지 하면 돼?');
  const ids = JSON.parse(s.run('JSON.stringify(liveState.ids.map(i => docs[i].id))'));
  check('C9 서버 답을 화면에 그리고 근거 공지를 단다', ids.length > 0 && /근거/.test(s.text()) && !/undefined|NaN|\[object/.test(s.text()), s.text().slice(0, 160));
  check('C9 멈춘 시계 화면은 그 시각을 함께 보낸다', got.length === 1 && got[0].as_of === '2026-12-24' && /^\d\d:\d\d$/.test(got[0].time) && got[0].screen === 1, JSON.stringify(got[0]));
  // 답이 공지 하나였으면 그 공지를 읽는 중이다. 첫 화면으로 돌아가지 않고 이어 묻는다
  const reading = s.run('linked() ? docAt(notice).id : ""');
  // 발췌에서 바로 찾는 항목(기간, 방법)은 화면이 그 자리에서 답한다. 그 밖의 말만 서버로 간다
  s.run("ask('주차는 어떻게 해?')"); await s.until('!pending', 20000);
  check('C9 이어 묻는 말에는 읽던 공지 번호를 함께 보낸다', got.length === 2 && !!reading && got[1].prev === reading, reading + ' ' + JSON.stringify(got[1]));
  const live = await openScreen({ server: async b => { got.push(b); return null; } });
  await live.ask('휴학 신청은 언제까지 하면 돼?');
  check('C9 보통 화면은 기준 시각을 보내지 않는다(서버 시계를 쓴다)', got.length === 3 && !('as_of' in got[2]) && !('time' in got[2]), JSON.stringify(got[2]));
  const bad = await openScreen({ search: NOW, server: async () => ({ answer: '모양이 다른 답' }) });
  await bad.ask('휴학 신청은 언제까지 하면 돼?');
  check('C9 서버 답의 모양이 다르면 이 기기에서 답한다', bad.run('liveState.ids.length') > 0 && !/모양이 다른 답/.test(bad.text()), bad.text().slice(0, 120));
}

// ───────── R 최근 검색, O 목록 차례 안내와 문구 ─────────
async function recent() {
  const KEY = 'kau:notices:recent';
  const s = await openScreen({ search: NOW });
  const list = t => JSON.parse(t.store.get(KEY) || '[]');
  const type = (t, word) => t.run(`document.querySelector('.lookup input').value = ${JSON.stringify(word)}`);
  check('R1 처음에는 기록이 비어 있어도 홈에서 최근 검색을 열 수 있다', s.run('searches.length') === 0 && /data-act="past"/.test(s.html()) && /최근 검색이 없어요/.test(s.run('pastView()')), s.text().slice(0, 120));
  s.run("actionFor('try:장학생')"); await s.until('!pending', 20000);
  check('R1 권하는 질문 단추는 남기지 않는다', list(s).length === 0, s.store.get(KEY));
  await s.ask('휴학 신청은 언제까지 하면 돼?');
  check('R1 직접 친 질문은 남긴다', list(s).length === 1 && list(s)[0].t === 'ask' && list(s)[0].q === '휴학 신청은 언제까지 하면 돼?', s.store.get(KEY));
  await s.ask('휴학 신청은 언제까지 하면 돼?');
  check('R1 같은 질문을 또 해도 한 번만 남는다', list(s).length === 1, s.store.get(KEY));

  // 찾기: 검색어가 같은 동안 조건을 바꾸면 한 기록을 갈아 끼운다
  s.run("actionFor('home')"); s.run("actionFor('find')");
  type(s, '장학'); s.run("actionFor('filters')"); s.run("changeFilter('status', 'open')");
  s.run("changeFilter('kind', '장학/대출공지')");
  check('R2 적용 전에는 아직 기록하지 않는다', list(s).every(e => e.t !== 'find'));
  s.run("actionFor('filterApply')");
  s.run("actionFor('sort:active')");
  const finds = () => list(s).filter(e => e.t === 'find');
  check('R2 찾기 조건은 고를 때마다 쌓지 않고 한 기록으로 남긴다', finds().length === 1 && finds()[0].w === '장학' && finds()[0].s === 'open' && finds()[0].b === '장학/대출공지' && finds()[0].o === 'active', s.store.get(KEY));
  type(s, '근로'); s.run('applyFilters()');
  check('R2 검색어를 바꾸면 새 기록이다', finds().length === 2 && finds()[0].w === '근로' && finds()[1].w === '장학', s.store.get(KEY));
  s.run("actionFor('clear')"); type(s, ''); s.run('applyFilters()');
  check('R2 조건이 하나도 없으면 남기지 않는다', finds().length === 2, s.store.get(KEY));

  // 맞춤 상담: 주제와 신분을 다 고르면 이름으로 남긴다
  s.run("actionFor('counsel')"); s.run("actionFor('advice:0')");
  const html = await s.open('choose:2');
  const topic = s.run('TOPICS[0][0]'), who = s.run('PEOPLE[2][0]');
  check('R3 맞춤 상담 조건을 이름으로 남긴다', list(s)[0].t === 'counsel' && list(s)[0].a === topic && list(s)[0].c === who, s.store.get(KEY));

  // O 맞춤 상담: 신청 중 → 신청 예정 순서, 대상에 따른 묶음, 되돌아가는 단추의 말
  check('O1 맞춤 상담에서 처음으로 돌아가는 단추는 초기화라고 적는다', /조건 초기화/.test(html) && !/다른 조건으로/.test(html), s.text(html).slice(-120));
  const now = s.run('counselList().now'), n = s.run('counselList().ids.length');
  const blocks = html.split('<h3 class="grouphead">'), order = b => [...b.matchAll(/class="st-(\w+)"/g)].map(m => (m[1] === 'open' ? 0 : 1));
  const rising = a => a.every((v, i) => !i || a[i - 1] <= v);
  check('O1 묶음 안의 공지는 신청 중이 먼저, 신청 예정이 다음이다', !now || blocks.every(b => rising(order(b))), blocks.map(b => order(b).join('')).join(' | '));
  check('O1 여러 건이면 어떤 차례인지 한 줄로 알린다', !now || n < 2 || /신청 중인 공지가 먼저 나와요\./.test(s.text(html)), s.text(html).slice(0, 160));
  check('O1 묶음 제목은 둘 이상으로 나뉠 때만 단다', blocks.length !== 2, blocks.length - 1);
  check('O1 조사는 받침에 맞춘다', s.run("josa('졸업 예정자', '은는') + josa('휴학생', '은는') + josa('졸업 예정자', '이가') + josa('휴학생', '이가')") === '졸업 예정자는휴학생은졸업 예정자가휴학생이', '');

  // 같은 브라우저에서 새로 열면 그대로 남아 있다
  const again = await openScreen({ search: NOW, kept: s.store });
  check('R4 새로 열어도 최근 검색이 남아 있다', again.run('searches.length') === 4 && /data-act="past"[^>]*>(?:<[^>]*>)*최근 검색/.test(again.html().replace(/<svg[\s\S]*?<\/svg>/g, '')), again.run('JSON.stringify(searches)'));
  again.run("actionFor('past')");
  const past = again.html();
  check('R4 최근 검색 쪽에 질문, 찾기, 상담이 모두 나온다', ['휴학 신청은 언제까지 하면 돼?', '근로', topic + ', ' + who, '공지 찾기', '맞춤 상담', '기록 지우기'].every(w => again.text(past).includes(w)) && (past.match(/data-act="replay:\d+"/g) || []).length === 4, again.text(past).slice(0, 260));
  const at = t => again.run(`searches.findIndex(e => e.t === ${JSON.stringify(t)})`);
  again.run(`actionFor('replay:' + searches.findIndex(e => e.t === 'find' && e.w === '장학'))`);
  check('R5 찾기 기록을 누르면 그때 조건으로 돌아간다', again.run('phase') === 'find' && again.run('[searchTerm, filterBoard, filterState, filterSort].join()') === '장학,장학/대출공지,open,active' && again.run('searches[0].w') === '장학', again.run('[phase, searchTerm, filterBoard, filterState, filterSort].join()'));
  again.run(`actionFor('replay:${at('counsel')}')`);
  check('R5 상담 기록을 누르면 그 주제와 신분으로 돌아간다', again.run('phase') === 'counsel' && again.run('advice') === 0 && again.run('choice') === 2, again.run('[phase, advice, choice].join()'));
  again.run(`actionFor('replay:${at('ask')}')`); await again.until('!pending && liveState', 20000);
  check('R5 질문 기록을 누르면 다시 묻는다', again.run('phase') === 'ask' && again.run('liveState.q') === '휴학 신청은 언제까지 하면 돼?' && again.run('liveState.ids.length') > 0, again.text().slice(0, 120));

  // 읽던 공지에 이어 물은 질문은 그 공지와 함께 남고, 다시 물을 때도 그 공지에 이어 묻는다
  const got = [];
  const linked = await openScreen({ search: NOW, server: async b => { got.push(b); return null; } });
  await linked.open('detail:0');
  const id = linked.run('docAt(0).id');
  linked.run("ask('주차는 어떻게 해?')"); await linked.until('!pending', 20000);
  check('R6 이어 물은 질문은 읽던 공지와 함께 남긴다', list(linked)[0].id === id && got.at(-1).prev === id, linked.store.get(KEY));
  const later = await openScreen({ search: NOW, kept: linked.store, server: async b => { got.push(b); return null; } });
  later.run("actionFor('past')");
  check('R6 최근 검색에 어느 공지에 물었는지 보인다', later.text().includes('질문 · ' + later.run('docAt(0).name')), later.text().slice(0, 160));
  later.run("actionFor('replay:0')"); await later.until('!pending && liveState', 20000);
  check('R6 다시 물을 때도 그 공지에 이어 묻는다', got.at(-1).prev === id && got.at(-1).question === '주차는 어떻게 해?', JSON.stringify(got.at(-1)));

  // 남은 값이 망가졌거나 누가 고쳐 놓았어도 꼴이 맞는 것만 읽고, 글자로만 보인다
  const X = '"><img src=x onerror=alert(1)>';
  const junk = new Map([[KEY, JSON.stringify([{ t: 'ask', q: X }, { t: 'ask', q: 'ㄱ'.repeat(5000) }, { t: 'find', w: X, b: '없는 게시판', s: 'x', o: 7, f: '20255', y: null }, { t: 'counsel', a: X, c: X }, { t: 'ask' }, { t: 'find' }, { t: 'zzz', q: 'a' }, null, 7, 'x', [1], { t: 'ask', q: 'ok', id: '../x' }])]]);
  const dirty = await openScreen({ search: NOW, kept: junk });
  check('R7 꼴이 다른 기록은 버리고 긴 글은 자른다', dirty.run('searches.length') === 5 && dirty.run('searches.every(e => (e.q || e.w || e.a).length <= 350)') && dirty.run('JSON.stringify(searches[2])') === JSON.stringify({ t: 'find', w: X, b: '전체', s: 'all', o: 'active', f: '', y: '' }) && dirty.run('searches[4].id') === undefined, dirty.run('JSON.stringify(searches).slice(0, 300)'));
  dirty.run("actionFor('past')");
  check('R7 남은 글은 글자로만 나온다', !leaks(dirty.html()).length && /&lt;img src=x/.test(dirty.html()), leaks(dirty.html()).slice(0, 3).join(' | '));
  dirty.run("actionFor('replay:3')");
  check('R7 지금 없는 주제의 상담 기록은 누르면 지운다', dirty.run('searches.length') === 4 && dirty.run('phase') === 'past', dirty.run('phase'));
  const broken = await openScreen({ search: NOW, kept: new Map([[KEY, '{"t":']]) });
  check('R7 읽을 수 없는 값이어도 화면이 열린다', broken.run('loaded') === true && broken.run('searches.length') === 0, '');
  dirty.run("actionFor('forget')");
  check('R8 기록 지우기를 누르면 화면과 브라우저에서 모두 지운다', dirty.run('searches.length') === 0 && !dirty.store.has(KEY) && /최근 검색이 없어요/.test(dirty.html()), dirty.text().slice(0, 100));
  const blocked = await openScreen({ search: NOW });
  blocked.run("localStorage.setItem = () => { throw new Error('막힘'); }");
  await blocked.ask('휴학 신청은 언제까지 하면 돼?');
  check('R8 브라우저에 남기지 못해도 답하고, 이 창에서는 기록이 보인다', blocked.run('liveState.ids.length') > 0 && blocked.run('searches.length') === 1, blocked.text().slice(0, 100));

  // O 찾기 화면과 대화 목록의 차례 안내
  const f = await openScreen({ search: NOW });
  f.run("actionFor('find')");
  check('O2 최신순이 기본이고 안내 문구가 중복되지 않는다', f.run("filterSort === 'new' && queryIndex().join() === archive.join()") && /마감 임박순/.test(f.html()) && !/신청 중 먼저|ordernote|최근에 올라온 공지부터/.test(f.html()), f.text().slice(0, 200));
  const told = ids => f.text(f.run(`orderNote(${JSON.stringify(ids)})`));
  const sorted = f.run('archive.slice().sort(byActive)'), rank = j => f.run(`stateOrder(docAt(${j}))`);
  const [a0, a1, a2] = [0, 1, 2].map(n => sorted.filter(j => rank(j) === n).slice(0, 2));
  if (a0.length === 2 && a1.length === 2 && a2.length === 2) {
    const got = [a0, a1, a0.concat(a1), a0.concat(a2), a1.concat(a2), a2].map(told);
    check('O2 차례 안내는 목록에 든 상태만 말한다', got[0] === '마감이 가까운 공지부터 보여요.' && got[1] === '신청이 먼저 열리는 공지부터 보여요.' && got[2] === '신청 중이 먼저, 신청 예정이 다음이에요.' && got[3] === '신청 중이 먼저, 나머지는 최신순이에요.' && got[4] === '신청 예정이 먼저, 나머지는 최신순이에요.' && got[5] === '최근에 올라온 공지부터 보여요.', got.join(' | '));
  }
  f.run("changeFilter('status', 'open')");
  f.run("actionFor('sort:active')");
  check('O2 신청 중 결과를 기한이 가까운 차례로 읽는다', f.run(`queryIndex().every((j,i,a) => isOpen(docAt(j)) && (!i || (docAt(a[i-1]).end || '9999') <= (docAt(j).end || '9999')))`) && !/ordernote/.test(f.html()), f.text().slice(0, 200));
  f.run("changeFilter('status', 'all')");
  f.run("actionFor('sort:new')");
  check('O2 최신순 복원과 정렬 선택 표시', f.run('queryIndex().join() === archive.join()') && /data-act="sort:new"[^>]*aria-pressed="true"/.test(f.html()) && !/ordernote|최근에 올라온 공지부터/.test(f.html()), f.text().slice(0, 200));
  await f.ask('장학생');
  check('O2 대화의 공지 목록에도 차례를 알린다', f.run('liveState.mode') !== 'list' || /class="ordernote"/.test(f.html()), f.text().slice(0, 160));
  const [o, c] = f.run("(() => { const a = archive.slice().sort(byActive); return [a.find(j => docAt(j).state === 'open'), a.find(j => stateOrder(docAt(j)) === 2)]; })()");
  const draw = ids => f.run(`searchResult({ q: '물음', ids: ${JSON.stringify(ids)}, limit: 8, parts: [] })`);
  if (o !== undefined && c !== undefined) {
    check('O2 상태가 섞인 답 목록은 차례를 알린다', /class="ordernote"/.test(draw([o, c])), f.text(draw([o, c])).slice(0, 120));
    check('O2 서버가 준 차례 그대로인 목록에는 붙이지 않는다', !/class="ordernote"/.test(draw([c, o])), f.text(draw([c, o])).slice(0, 120));
  }
  // 모두 신청 중인 답 목록은 마감이 가까운 공지부터. 올라온 차례를 물은 목록과 상태가 섞인 목록은 받은 차례 그대로 둔다
  const openOnes = f.run("archive.filter(j => docAt(j).state === 'open').sort(byActive).slice(0, 5)");
  if (openOnes.length > 2) {
    const back = openOnes.slice().reverse(), shown = (q, ids) => [...f.run(`searchResult({ q: ${JSON.stringify(q)}, ids: ${JSON.stringify(ids)}, limit: 8, parts: [] })`).matchAll(/data-act="detail:(\d+)"/g)].map(m => +m[1]).join();
    check('O2 신청 중인 공지만 든 답 목록은 마감이 가까운 순', shown('물음', back) === openOnes.join(), shown('물음', back));
    check('O2 올라온 차례를 물으면 받은 차례 그대로', shown('최근 올라온 공지', back) === back.join(), shown('최근 올라온 공지', back));
    if (c !== undefined) check('O2 상태가 섞이면 받은 차례 그대로', shown('물음', [c, ...back]) === [c, ...back].join(), shown('물음', [c, ...back]));
  }
  // 날짜로 좁혀 찾은 답: 한 건이어도 목록으로, 없으면 그 말 아래에 다른 날짜의 공지를 잇는다
  if (openOnes.length > 2) {
    const say = [{ tag: '', text: '[일정 안내] 이번 주(1월 2일~4일)에 마감되는 가온 공지는 찾지 못했어요.' }, { tag: '참고 목록', text: '다른 날짜에 마감되고 지금 신청할 수 있는 공지예요.' }, { tag: '1', text: '‘가온’ 신청 기간' }];
    const dated = r => f.run(`searchResult(${JSON.stringify({ q: '물음', limit: 8, parts: [], ...r })})`), [x, y] = openOnes, id = f.run(`docAt(${x}).id`);
    const none = dated({ ids: [], parts: say, also: { name: '다른 날짜에 마감되는 공지', ids: [y], days: {} } }), words = f.text(none);
    check('날짜 답이 없으면 그 말과 다른 날짜의 공지', words.includes('마감되는 가온 공지는 찾지 못했어요.') && words.includes('다른 날짜에 마감되는 공지') && none.includes(`detail:${y}`) && !/\[일정 안내\]|참고 목록|‘가온’/.test(words), words.slice(0, 200));
    const one = dated({ ids: [x], also: { name: '', ids: [], days: {} } });
    check('날짜로 찾은 공지는 한 건이어도 목록으로', f.text(one).includes('1건') && one.includes(`detail:${x}`) && !/srcbtn|grouphead/.test(one), f.text(one).slice(0, 160));
    const held = f.text(dated({ ids: [x, y], also: { name: '', ids: [], days: { [id]: ['2032-01-19', '2032-01-22', '본선'] } } }));
    check('열리는 때를 물은 목록은 그 날짜를 적는다', /본선 · (?:2032년 )?1월 19일 ~ 22일/.test(held), held.slice(0, 200));
    f.run(`globalThis.kept0 = recast({ notice: -1, liveState: { q: '물음', ids: [], also: { name: '다른', ids: [${y}], days: {} } } }, idOf)`);
    check('페이지를 옮겨도 다른 날짜의 공지가 이어진다', f.run(`recast(kept0, seatOf).liveState.also.ids.join()`) === String(y) && f.run('kept0.liveState.also.ids[0]') === f.run(`docAt(${y}).id`));
  }
  // O 발췌 문구
  const src = await f.open('src:0');
  check('O3 근거 화면의 아래 문구', !f.run('docAt(0).quote') || f.run('!!docAt(0).pic') || /공지의 일부만 옮긴 글이에요\. 전체 내용은 학교 원문에서 확인하세요\./.test(src), f.text(src).slice(-160));
  check('O3 옛 문구가 화면 코드에 남아 있지 않다', !/뽑은 발췌|다른 조건으로 보기|이전 대화|내 대화/.test(bare(SCREEN.map(x => rd('chat/' + x)).join('\n'))));
}

(async () => {
  try { c1(); c7(); await screen(); await served(); await drawn(); await edges(); await recent(); } catch (e) { check('시험 실행 중 예외 없음', false, e && e.stack); }
  done('chat_screen_test');
  process.exit(process.exitCode || 0);
})();

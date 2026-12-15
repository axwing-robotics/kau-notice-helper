// 자동 갱신 상태 표시(js/refresh_status.js) 시험: 값 검증, 최근 확인 판정, 화면 덧붙이기(가짜 DOM), 이상한 값 무시
const R = require('../js/refresh_status.js');
let pass = 0, fail = 0; const bad = [];
const ok = (name, cond) => { if (cond) pass++; else { fail++; bad.push(name); console.log('FAIL', name); } };
const good = { last_run: '2026-12-15T09:35:10+09:00', last_ok: '2026-12-15T09:35:10+09:00', last_publish: '2026-12-15T09:26:01+09:00', result: 'nochange', detail: '<script>alert(1)</script>' };
let p = R.parse(good);
ok('정상 값 파싱', p && p.last_ok === good.last_ok && p.result === 'nochange');
ok('detail(자유 문장)은 버린다', p && !('detail' in p));
ok('null/문자열/배열은 거절', R.parse(null) === null && R.parse('x') === null && R.parse([1]) === null);
ok('last_ok가 없으면 거절', R.parse({ last_run: good.last_run }) === null);
ok('이상한 시각 문자열 거절', R.parse({ last_ok: '어제 오후 3시' }) === null && R.parse({ last_ok: '2026-12-15 09:35' }) === null);
ok('result에 이상한 문자 거절(대문자·HTML)', !('result' in R.parse({ last_ok: good.last_ok, result: '<b>ok</b>' })));
const t0 = Date.parse('2026-12-15T10:00:00+09:00');
ok('25분 전 확인은 최근', R.isFresh(p, t0));
ok('4시간 전 확인은 최근이 아님', !R.isFresh(p, Date.parse('2026-12-15T13:40:00+09:00')));
ok('미래 시각(시계 오차 6분 이상)은 최근으로 보지 않음', !R.isFresh({ last_ok: '2026-12-15T11:00:00+09:00' }, t0));
ok('modeText에 시각과 30분 주기 포함', /30분마다 자동 갱신/.test(R.modeText(p)) && /마지막 확인/.test(R.modeText(p)));
ok('상태 없으면 modeText는 빈 문자열', R.modeText(null) === '' || (R._set(null), R.modeText() === ''));

// 가짜 DOM
function mk(tag) { const e = { tag, className: '', children: [], textContent: '', _text: '', append(...a) { for (const x of a) this.children.push(typeof x === 'string' ? { tag: '#text', textContent: x, className: '', remove() {} } : x); }, insertBefore(n, ref) { const i = this.children.indexOf(ref); this.children.splice(i < 0 ? this.children.length : i, 0, n); }, querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }, querySelectorAll(sel) { const c = sel.slice(1); const out = []; const walk = n => { for (const k of n.children || []) { if ((k.className || '').split(' ').includes(c)) out.push(k); walk(k); } }; walk(this); return out; }, remove() { if (this.parent) this.parent.children = this.parent.children.filter(x => x !== this); } }; return e; }
const doc = { createElement: mk };
globalThis.window = globalThis; globalThis.document = doc;
const fresh = mk('p'); const staleSpan = mk('span'); staleSpan.className = 'stale'; staleSpan.textContent = '마지막 수집이 2일 전이에요. 그 뒤에 올라온 공지는 빠졌을 수 있고'; staleSpan.parent = fresh; fresh.children.push(staleSpan);
const exam = mk('span'); exam.className = 'stale'; exam.textContent = '시험용: 기준일을 2026-12-14 14:00로 고정했어요.'; exam.parent = fresh; fresh.children.push(exam);
R._set({ last_ok: new Date(Date.now() - 20 * 60000).toISOString().replace(/\.\d+Z$/, '+00:00'), result: 'ok' });
R.decorate(fresh);
ok('최근 확인이면 "마지막 수집이 N일 전" 경고를 지운다', !fresh.children.includes(staleSpan));
ok('"시험용" 안내는 지우지 않는다', fresh.children.includes(exam));
ok('마지막 확인 줄이 붙는다', fresh.querySelector('.kau-chk') !== null);
const n1 = fresh.children.length; R.decorate(fresh);
ok('두 번 불러도 중복으로 붙지 않는다', fresh.children.length === n1);
// 확인이 오래됐으면 경고를 남기고 확인 시각만 앞에 붙인다
const f2 = mk('p'); const s2 = mk('span'); s2.className = 'stale'; s2.textContent = '마지막 수집이 2일 전이에요.'; s2.parent = f2; f2.children.push(s2);
R._set({ last_ok: '2026-12-10T09:00:00+09:00', result: 'ok' }); R.decorate(f2);
ok('확인도 오래됐으면 경고를 남긴다', f2.children.includes(s2) && f2.querySelector('.kau-chk') !== null);
// start: 로컬 주소에서는 요청하지 않는다
let called = 0; globalThis.fetch = () => { called++; return Promise.reject(new Error('x')); }; globalThis.location = { hostname: '127.0.0.1' };
R.start('https://example.invalid/refresh-status'); ok('loopback에서는 fetch를 부르지 않는다', called === 0);
globalThis.location = { hostname: 'axwing-robotics.github.io' }; R.start('https://example.invalid/refresh-status'); ok('공개 주소에서는 fetch를 부른다', called === 1);
console.log('SUMMARY refresh_status_test pass=' + pass + ' fail=' + fail + ' xfail=0 xpass=0');
process.exit(fail ? 1 : 0);

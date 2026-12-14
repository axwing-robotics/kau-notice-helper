// 시험용 작업 스레드: 에이전트를 한 번 읽어 두고, 받은 질문을 하나씩 처리해 걸린 시간을 돌려준다.
// 본 스레드는 제한 시간 안에 답이 없으면 이 스레드를 강제로 끝내고(terminate) 새로 띄운다(정규식 폭탄·무한 반복 방어 시험용).
const { parentPort } = require('worker_threads');
const { load, A } = require('./load.js');
const ag = load();
parentPort.postMessage({ ready: true });
parentPort.on('message', m => {
  const t0 = process.hrtime.bigint();
  let out;
  try {
    if (m.kind === 'mask') { const x = A.maskForLog(m.q); parentPort.postMessage({ id: m.id, ok: true, ms: Number(process.hrtime.bigint() - t0) / 1e6, len: x.length }); return; }
    const q = m.kind === 'throwing' ? { toString() { throw new Error('x'); } } : m.q;
    const r = ag.ask(q, { today: m.today || '2026-12-14', hm: m.hm || '12:00' });
    const s = JSON.stringify(r);
    out = { ok: true, resKind: r.kind, qOut: r.q, bytes: s.length, cards: (r.cards || []).length };
  } catch (e) { out = { ok: false, err: String(e && e.stack || e).slice(0, 300) }; }
  out.ms = Number(process.hrtime.bigint() - t0) / 1e6;
  out.id = m.id;
  parentPort.postMessage(out);
});

// OCR 연결 전후 비교: 말뭉치 두 개(전/후)에서 기준일의 상태 분포와 "새로 신청 중·예정이 된 공지"를 뽑는다.
// 사용: node tests/ocr_impact.js 전.json 후.json [기준일=2026-12-14] [연도=2026]
const fs = require('fs'), path = require('path');
const A = require(path.join(__dirname, '../js/agent.js'));
const [fa, fb, today = '2026-12-14', year = '2026'] = process.argv.slice(2);
const load = f => JSON.parse(fs.readFileSync(f, 'utf8')).docs.filter(d => d.hb);
const A0 = load(fa), B0 = load(fb);
const mapB = new Map(B0.map(d => [d.id, d]));
const dist = docs => { const c = {}; for (const d of docs) { const s = A.statusAt(d, today, '12:00').state; c[s] = (c[s] || 0) + 1; } return c; };
const inYear = docs => docs.filter(d => d.date.startsWith(year));
const out = { today, year, all: { before: dist(A0), after: dist(B0) }, year_docs: { before: dist(inYear(A0)), after: dist(inYear(B0)) } };
const rows = [];
for (const a of A0) {
  const b = mapB.get(a.id); if (!b) continue;
  const sa = A.statusAt(a, today, '12:00'), sb = A.statusAt(b, today, '12:00');
  if (sa.state !== sb.state || JSON.stringify(sa.period || null) !== JSON.stringify(sb.period || null)) {
    rows.push({ id: a.id, seq: a.seq, board: a.board, date: a.date, title: a.title, before: sa.state, after: sb.state, ocr: !!b.ocrtxt, ocrc: b.ocrc,
      period: sb.period ? { start: sb.period.start || null, end: sb.period.end || null, st: sb.period.start_time || null, et: sb.period.end_time || null, src: sb.period.src || null, label: sb.period.label || '' } : null });
  }
}
out.changed = rows.length;
out.new_open_upcoming = rows.filter(r => ['open', 'upcoming'].includes(r.after) && !['open', 'upcoming'].includes(r.before));
out.unknown_to_period = rows.filter(r => r.before === 'unknown' && r.after !== 'unknown');
out.rows = rows;
fs.writeFileSync(process.argv[6] || '/dev/stdout', JSON.stringify(out, null, 1));

// OCR 안전장치 점검(새 파일). node tests/ocr_check.js
// - OCR 글자에서 새로 생긴 신청·행사 구간은 periods[].src='ocr' 이고, 카드는 상태를 단정하지 않고 "이미지에서 읽음, 확인 필요"를 단다.
// - OCR 결과가 없는 공지에는 src='ocr' 가 없다(회귀 없음). 근거 줄은 본문(OCR 글자 포함)에 실제로 있어야 한다.
const { load } = require('./load.js');
const ag = load();
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const ocrDocs = ag.docs.filter(d => d.ocrtxt);
const tag = '이미지에서 읽음, 확인 필요';
ok(true, '');
console.log('OCR 글자가 붙은 공지', ocrDocs.length, '건, src=ocr 구간', ocrDocs.reduce((n, d) => n + (d.per || []).filter(p => p.src === 'ocr').length, 0), '개');
for (const d of ag.docs) {
  if (!d.ocrtxt) ok(!(d.per || []).some(p => p.src === 'ocr'), 'OCR 없는 공지에 src=ocr: ' + d.title);
  else ok(!d.ir, 'ir 와 OCR 이중 적용: ' + d.title);
}
for (const today of ['2026-03-10', '2026-06-01', '2026-09-20', '2026-12-14']) {
  for (const d of ocrDocs) {
    const st = ag.statusAt(d, today, '12:00');
    const c = ag.card(d, today, '12:00', {});
    if (st.period && st.period.src === 'ocr' && st.state !== 'unknown' && st.state !== 'na') {
      ok(c.status.label.endsWith(tag), `꼬리표 없음(${today}): ${d.title} / ${c.status.label}`);
      ok(c.flags.some(f => f.startsWith(tag)), `주의 문구 없음(${today}): ${d.title}`);
      ok(c.fromImage === true, '이미지 출처 표시 없음: ' + d.title);
      if (c.period && c.period.src) { const v = c.period.src.split(/[:：]/).slice(1).join(':') || c.period.src; ok(d.body.replace(/\s+/g, '').includes(v.replace(/\s+/g, '').slice(0, 8)), `근거 줄(날짜 부분)이 본문에 없음: ${d.title}`); } // 이름표는 앞 줄에서 가져올 수 있어 날짜 부분만 본다
    } else {
      ok(!c.status.label.includes(tag), `OCR 구간이 아닌데 꼬리표(${today}): ${d.title}`);
    }
  }
}
console.log(JSON.stringify({ pass, fail }));
process.exitCode = fail ? 1 : 0;

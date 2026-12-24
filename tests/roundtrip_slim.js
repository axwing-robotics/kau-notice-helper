// slim 데이터를 풀어서 원본 말뭉치와 견준다.
//  1) 제목·게시일·부서·링크·신청 구간·상태 계산 값이 원본과 같은가
//  2) 발췌의 모든 줄이 원본 본문에 그대로 있는 줄인가(요약·새로 쓴 문장이 없어야 한다)
//  3) 발췌가 본문에서 차지하는 비율(재배포 부담 지표)
// 사용: node roundtrip_slim.js <slim data 폴더> <원본 corpus.json>   (어긋나면 종료 코드 1)
'use strict';
const fs = require('fs'), path = require('path');
const KD = require('../js/data_loader.js');
const dir = path.resolve(process.argv[2] || path.join(__dirname, '..', 'data'));
const orig = JSON.parse(fs.readFileSync(path.resolve(process.argv[3] || path.join(__dirname, '..', 'data', 'corpus.json')), 'utf8'));
const got = KD.loadDirSync(dir).corpus;
const MOBILE = /(?<!\d)01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}(?!\d)/g, EMAIL = /[\w.+-]+@([\w-]+\.)+[A-Za-z]{2,}/g;
const mask = t => t.replace(MOBILE, '[전화]').replace(EMAIL, m => (/@([\w-]+\.)*kau\.ac\.kr$/i.test(m) && process.env.KAU_MASK_ALL_MAIL !== '1') ? m : '[메일]');
const strip = s => s.replace(/\s+/g, '');
const BUL = /^[\s\-\*○●◦▶▷■□◆◇※ㅇ❍·•ㆍ]+/; // agent.js가 줄 앞의 글머리표를 떼고 근거 문장을 만든다
const stripBody = b => b.split('\n').map(l => l.replace(BUL, '').trim()).filter(l => l.length >= 3).join('').replace(/\s+/g, ''); // 3글자 미만 줄은 agent가 버린다
const fullStrip = b => b.split('\n').map(l => l.replace(BUL, '').trim()).filter(Boolean).join('').replace(/\s+/g, ''); // 짧은 칸('1점')까지 남긴 본문
// 표 행 복원 줄: agent.js amountRows가 '한 칸씩 줄로 풀린 표'에서 금액 칸과 그 앞 두 칸을 공백으로 이은 줄(예: '금상 1점 1,000,000원', '계절수업 177,800원').
// 새로 쓴 글이 아니라 본문 칸을 순서대로 이은 것이므로, 낱말이 모두 본문에 같은 순서로 있고 320자 안에 모여 있을 때만 인정한다(금액이 든 줄만)
function derivedRow(ln, body) {
  const toks = ln.trim().split(/\s+/).map(strip).filter(Boolean);
  if (toks.length < 2 || toks.length > 8 || !/\d[\d,]*(?:만)?원/.test(toks.join(''))) return false;   // 금액 칸이 들어 있다('150만원(1회)', '300만 원', '150만원 상당'처럼 뒤에 짧은 글이 붙거나 '만 원'이 떨어져 있을 수 있다)
  let from = 0;
  for (;;) {
    const i0 = body.indexOf(toks[0], from); if (i0 < 0) return false;
    let pos = i0 + toks[0].length, ok = true;
    for (let k = 1; k < toks.length; k++) { const i = body.indexOf(toks[k], pos); if (i < 0) { ok = false; break; } pos = i + toks[k].length; }
    if (ok && pos - i0 <= 320) return true;   // 모든 낱말이 본문에 같은 순서로 있고, 첫 낱말부터 마지막 낱말까지가 320자 안(멀리 떨어진 글을 짜깁기하지 않음)
    from = i0 + 1;
  }
}
const bad = []; const note = (m) => { if (bad.length < 15) bad.push(m); };
let derived = 0;
if (got.docs.length !== orig.docs.length) note('문서 수 ' + got.docs.length + ' != ' + orig.docs.length);
let lines = 0, verbatim = 0, ratioSum = 0, nEx = 0, over50 = 0, over80 = 0, maxChars = 0, totEx = 0, totBody = 0, masked = 0, kwTok = 0;
const eqJ = (a, b) => JSON.stringify(a) === JSON.stringify(b);
for (let i = 0; i < orig.docs.length; i++) {
  const o = orig.docs[i], g = got.docs[i];
  for (const k of ['id', 'board', 'code', 'seq', 'url', 'title', 'dept', 'date', 'hb']) if (o[k] !== g[k]) note(`${o.id}.${k}: ${o[k]} != ${g[k]}`);
  if (!o.hb) continue;
  for (const k of ['pin', 'bl', 'roll', 'amend', 'img', 'ocr', 'ir', 'tm']) if (o[k] !== g[k]) note(`${o.id}.${k}: ${o[k]} != ${g[k]}`);
  if ((o.upd == null ? null : o.upd) !== g.upd) note(`${o.id}.upd`);
  if (o.per.length !== g.per.length) { note(`${o.id}.per 길이`); continue; }
  o.per.forEach((p, j) => {
    const q = g.per[j];
    for (const k of Object.keys(p)) if (k !== 'text' && !eqJ(k === 'label' && typeof p[k] === 'string' ? mask(p[k]) : p[k], q[k])) note(`${o.id}.per[${j}].${k}: ${JSON.stringify(p[k])} != ${JSON.stringify(q[k])}`);
    if (mask(p.text || '') !== q.text) note(`${o.id}.per[${j}].text`);
  });
  if (!eqJ(o.att, g.att)) note(`${o.id}.att`);
  // 발췌 점검
  const ob = stripBody(mask(o.body)), obFull = fullStrip(mask(o.body));
  const lineSet = new Set(mask(o.body).split('\n').map(l => strip(l.replace(BUL, ''))).filter(Boolean)); // 본문 줄 하나하나(3글자 미만인 표 칸 '7명'도 포함): 값이 적힌 줄은 줄 단위로 그대로 싣는다
  const kwl = []; const exl = [];
  for (const ln of g.body.split('\n')) { if (ln.indexOf(KD.FEFF) >= 0) { kwl.push(ln); continue; } if (ln.trim()) exl.push(ln); }
  const ptSet = new Set(o.per.map(p => strip(mask(p.text || '').replace(BUL, '')))); // 표 구조에서 만든 '이름표: 값' 구간 줄은 구간 추출기가 만든 원문 줄이다(카드의 날짜 근거로 이미 보여 주는 줄)
  let chars = 0;
  for (const ln of exl) { lines++; chars += ln.length + 1; const t = strip(ln).replace(/…$/, '').replace(/\[(?:메일|전화)\]$/, ''); if (ob.includes(t) || lineSet.has(t)   /* 발췌가 학교 메일 주소 한가운데서 잘리면 앞부분이 학교 메일 형태가 아니라 가려진다('…[메일]…'): 가려진 표지 앞까지만 견준다 */ || ptSet.has(strip(ln.replace(BUL, '')))) verbatim++; else if (derivedRow(ln.replace(/…$/, ''), obFull)) { verbatim++; derived++; } else note(`${o.id} 발췌 줄이 원문에 없음: ${ln.slice(0, 60)}`); }
  if (kwl.length) kwTok += kwl[0].split('|').filter(Boolean).length;
  const ex = exl.join('\n'); totEx += ex.length; totBody += o.body.length; if (ex.length > maxChars) maxChars = ex.length;
  if (o.body.length >= 100) { nEx++; const r = ex.length / o.body.length; ratioSum += r; if (r > 0.5) over50++; if (r > 0.8) over80++; }
  if (mask(o.body) !== o.body) masked++;
}
const res = { docs: orig.docs.length, with_body: orig.docs.filter(d => d.hb).length, mismatches: bad.length, excerpt_lines: lines, verbatim_lines: verbatim, derived_table_rows: derived,
  excerpt_chars_total: totEx, body_chars_total: totBody, excerpt_over_body: +(totEx / totBody).toFixed(3), max_excerpt_chars: maxChars,
  docs_body_ge100: nEx, avg_ratio: +(ratioSum / Math.max(1, nEx)).toFixed(3), docs_ratio_over_50pct: over50, docs_ratio_over_80pct: over80, docs_with_masked_contact: masked, kw_tokens_total: kwTok };
console.log('라운드트립 ' + JSON.stringify(res));
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }

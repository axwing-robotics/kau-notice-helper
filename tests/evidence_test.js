// 근거 줄 시험: 신청 방법·대상·문의처·상금을 물을 때 공지 본문의 '이름표 줄'(신청방법 : …, 참가대상 : …, 문의처 : …)과
// 표로 적힌 금액 행(대상 1팀 200만원)이 근거로 올라오고, 학교 홈페이지 주소만 늘어놓은 줄이 방법의 근거로 나가지 않는지 본다.
// 말뭉치 전체에서 규칙에 맞는 공지를 골라 같은 규칙으로 확인한다(특정 공지 제목·정답 문장을 쓰지 않는다).
// 실행: node tests/evidence_test.js
const { check, done } = require('./_mini.js');
const { load } = require('./load.js');
const ag = load();
const T = '2026-12-14';
const docs = ag.docs.filter(d => d.hb && d.body && d.body.length > 200);
const flat = s => String(s).replace(/[\s\-\*○●◦▶▷■□◆◇※ㅇ❍·•ㆍ…]/g, '');
const cardEv = (d, f, kws) => (ag.card(d, T, '12:00', { facets: f, kws: kws || [] }).evidence || []).map(e => e.text);
const lineOf = (d, re) => String(d.body).split('\n').map(s => s.trim()).find(s => re.test(s));

// 1. 모든 공지·모든 사실 종류: 줄 수·길이, 본문에서 온 글자만 쓰는지
let n = 0, bad = [];
for (let i = 0; i < docs.length; i += 7) {
  const d = docs[i], body = flat(d.body);
  for (const f of ['how', 'who', 'contact', 'benefit', 'where', 'when']) {
    const ev = cardEv(d, [f]); n++;
    if (ev.length > 3) bad.push(`${d.id} ${f}: ${ev.length}줄`);
    for (const t of ev) {
      if (t.length > 170) bad.push(`${d.id} ${f}: ${t.length}자`);
      // 표 행은 칸을 이어 붙인 것이라 칸마다 본문에 있는지 본다. 그 밖의 줄은 본문 글자 그대로(공백·글머리 제외)
      const parts = t.split(/\s+/).filter(x => x.length >= 2);
      const okAll = body.includes(flat(t)) || parts.every(p => body.includes(flat(p)));
      if (!okAll) bad.push(`${d.id} ${f}: 본문에 없는 말 "${t.slice(0, 40)}"`);
    }
  }
}
check(`근거 ${n}건: 3줄 이하, 170자 이하, 본문에서 온 글자만`, bad.length === 0, bad.slice(0, 5).join('\n'));

// 2. 이름표 줄이 있으면 그 줄이 근거로 올라온다
const LAB = [
  ['how', /^\s*(?:\d+\.\s*)?(?:신청|접수)\s*방법\s*[:：]\s*\S/, '신청방법'],
  ['contact', /^\s*(?:\d+\.\s*)?문의처?\s*[:：]\s*\S/, '문의'],
  ['who', /^\s*(?:\d+\.\s*)?(?:참가|지원|신청)\s*(?:대상|자격)\s*[:：]\s*\S/, '대상|자격'],
];
for (const [f, re, word] of LAB) {
  let tot = 0, hit = 0, miss = [];
  for (const d of docs) {
    const ln = lineOf(d, re); if (!ln) continue;
    if (ln.length > 150) continue;
    tot++;
    const ev = cardEv(d, [f]);
    if (ev.some(t => flat(t).includes(flat(ln).slice(0, 25)))) hit++; else if (miss.length < 3) miss.push(`${d.id} "${ln.slice(0, 40)}" -> ${ev.map(x => x.slice(0, 20)).join('|')}`);
  }
  check(`${f}: 이름표 줄(${word})이 있는 공지 ${tot}건 중 근거에 오른 비율 95% 이상 (${hit}/${tot})`, tot >= 20 && hit / tot >= 0.95, miss.join('\n'));
}

// 3. 금액 표: 금액 칸이 있는 공지는 상금·지원금을 물을 때 금액이 들어간 줄이 근거로 올라온다
{
  let tot = 0, hit = 0, miss = [];
  for (const d of docs) {
    const L = String(d.body).split('\n').map(s => s.trim()).filter(Boolean);
    // 칸 하나가 금액("200만원")뿐이고 앞 칸이 짧은 표 구조
    const cell = L.findIndex((s, i) => i >= 2 && s.length <= 14 && /\d\s*만\s*원/.test(s) && L[i - 1].length <= 12 && L[i - 2].length <= 12);
    if (cell < 0) continue;
    tot++;
    const ev = cardEv(d, ['benefit']);
    if (ev.some(t => /\d\s*(?:만\s*)?원/.test(t))) hit++; else if (miss.length < 3) miss.push(`${d.id} ${d.title.slice(0, 25)} -> ${ev.map(x => x.slice(0, 20)).join('|')}`);
  }
  check(`상금 표가 있는 공지 ${tot}건 중 금액 줄이 근거에 오른 비율 90% 이상 (${hit}/${tot})`, tot >= 5 && hit / tot >= 0.9, miss.join('\n'));
}

// 4. 방법의 근거로 '주소만 적힌 줄'(학교 홈페이지 목록)이 나가지 않는다: 신청방법 이름표 줄이 있는 공지에서
{
  let tot = 0, badN = 0, ex = [];
  for (const d of docs) {
    if (!lineOf(d, /^\s*(?:\d+\.\s*)?(?:신청|접수)\s*방법\s*[:：]\s*\S/)) continue;
    tot++;
    const ev = cardEv(d, ['how']);
    if (ev.some(t => /https?:\/\/\S+\s*$/.test(t) && !/(신청|접수|제출|방법|구글|폼|링크|양식)/.test(t))) { badN++; if (ex.length < 3) ex.push(d.id + ' ' + ev.join('|').slice(0, 60)); }
  }
  check(`신청방법 이름표가 있는 공지 ${tot}건: 주소만 적힌 줄이 방법 근거로 나간 건수 0 (실제 ${badN})`, tot >= 20 && badN === 0, ex.join('\n'));
}
done('evidence_test');

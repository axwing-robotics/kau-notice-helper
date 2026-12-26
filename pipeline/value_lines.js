// 값이 적힌 짧은 줄 뽑기(공개용 빌드 보조). 화면의 답 읽기 코드(js/reader.js)로 본문을 읽어,
// '최대 18학점', '팀당 1~5명', '수강료 27만원'처럼 학생이 값을 물을 때 답이 되는 줄을 원문 줄 그대로 찾는다.
// 발췌(slim)는 이 줄들을 신청 기간 줄 다음으로 먼저 담는다. 표가 한 칸씩 줄로 풀린 곳은 이름 줄과 값 줄을 함께 낸다.
// 함께 내는 것: 교내 일인지 교외 일인지(js/agent.js의 scopeOf). 발췌에는 대상 줄이 빠질 수 있어, 본문 전체를 보고 가른 값을 자료에 실어 화면도 그대로 쓴다.
// 사용: node value_lines.js <prototype 폴더> <corpus.json> > values.json
//   {lines: 공지 번호 → 묶음의 배열(묶음은 [{t: 줄, p: 본문 안 위치}]), scope: 공지 번호 → 'in' | 'out'}
'use strict';
const fs = require('fs'), path = require('path');
const proto = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const corpusPath = path.resolve(process.argv[3] || path.join(proto, 'data', 'corpus.json'));
const RD = require(path.join(proto, 'js', 'reader.js'));
const A = require(path.join(proto, 'js', 'agent.js'));
const corpus = JSON.parse(fs.readFileSync(corpusPath, 'utf8'));
const cs = s => String(s || '').replace(/\s+/g, '');
const R_LABEL = /최대|최소|한도|상한|하한|정원|인원|학점|수강료|참가비|응시료|등록비|횟수/;                 // 값을 약속하는 이름표
const R_MONEY_LABEL = /장학금|지원금|지원액|지원\s*금액|상금|시상금|시급|급여|활동비|교육비|회비|비용|금액|단가|응시료|참가비|수강료/;   // 돈을 말하는 이름표('유형1 장학금 : 400만원')
const R_MONEY = /\d[\d,.]*\s*(?:[천백십]?\s*만|천)?\s*원(?![가-힣])/;
const R_VAL = /\d[\d,.~\-]*\s*(?:학점|과목|명|인(?![가-힣])|팀|만\s*원|원|회|개월|개|시간)/;          // 단위가 붙은 숫자
const R_BOUND = /최대|최소|팀당|인당|학점당|이내|이하|이상|까지/;                                   // 값의 끝을 말하는 낱말
const R_BOUND_VAL = /\d[\d,.~\-]*\s*(?:학점|명|인(?![가-힣])|팀|만\s*원|원)/;                       // 끝을 말하는 줄에서 치는 단위
const R_CONT_END = /(?:[,，、]|\s및|\s또는)\s*$/;                                                  // 다음 줄로 이어지는 줄 끝
const R_BULLET = /^\s*(?:\d{1,2}\s*[.)]|[가-힣]\s*[.)]|[(（]\s*\d{1,2}\s*[)）]|[•○●▶▷※\-*·￭◦□■◇◆])\s*/;
const out = {};
for (const d of corpus.docs) {
  if (!d.hb || !d.body) continue;
  const body = String(d.body);
  const raw = []; let off = 0;
  for (const s of body.split('\n')) { const t = s.trim(); if (t) raw.push({ t, p: off + s.indexOf(t) }); off += s.length + 1; }
  const key = new Map(); raw.forEach((x, i) => { const k = cs(x.t); if (!key.has(k)) key.set(k, i); });
  let parsed; try { parsed = RD.parseBody(d, null); } catch (e) { continue; }
  const hit = [];                                                    // 한 묶음씩: 본문 줄 번호들
  const used = new Set();
  // 1) 이름표가 값을 약속하고 값에 단위 붙은 숫자가 있는 항목
  for (const it of parsed.items) {
    if (!(it.label && it.value)) continue;
    const plain = it.label.length <= 14 && it.value.length <= 44 && R_LABEL.test(it.label) && R_VAL.test(it.value);
    const money = it.label.length <= 24 && it.value.length <= 60 && R_MONEY_LABEL.test(it.label) && R_MONEY.test(it.value);
    if (!plain && !money) continue;
    const line = parsed.lines[it.i] || '';
    let idx = null;
    if (key.has(cs(line))) idx = [key.get(cs(line))];
    // 읽기 코드가 아랫줄을 이어 붙인 줄이면(단서, 물결표로 끊긴 줄) 이름표와 값이 함께 든 첫 줄을 찾는다
    else if (raw.some(x => cs(line).startsWith(cs(x.t)) && cs(x.t).includes(cs(it.label)) && cs(x.t).length > cs(it.label).length + 1)) idx = [raw.findIndex(x => cs(line).startsWith(cs(x.t)) && cs(x.t).includes(cs(it.label)) && cs(x.t).length > cs(it.label).length + 1)];
    else { const a = key.get(cs(it.label)), b = key.get(cs(it.value)); if (a != null && b != null && Math.abs(a - b) <= 8) idx = [a, b]; }
    if (idx) { hit.push(idx); for (const i of idx) used.add(i); }
  }
  // 2) 값의 끝을 말하는 짧은 줄(팀당 1~5명, 21학점까지). 글머리 번호('1. 학점교류')의 숫자는 값이 아니다
  raw.forEach((x, i) => {
    if (used.has(i) || x.t.length > 50) return;
    const t = x.t.replace(R_BULLET, '');
    if (!(R_BOUND_VAL.test(t) && R_BOUND.test(t))) return;
    // 앞줄이 쉼표나 '및'으로 끝나면 한 문장이 두 줄로 나뉜 것이다('… 신입생 및 편입생,' 다음 줄 '성적우수자는 21학점까지'). 함께 담는다
    const prev = i > 0 ? raw[i - 1] : null;
    if (prev && !used.has(i - 1) && prev.t.length <= 50 && R_CONT_END.test(prev.t) && !R_BULLET.test(x.t)) { hit.push([i - 1, i]); used.add(i - 1); }
    else hit.push([i]);
    used.add(i);
  });
  if (!hit.length) continue;
  hit.sort((x, y) => Math.min(...x) - Math.min(...y));               // 본문 순서. 묶음은 통째로 담거나 통째로 뺀다
  out[d.id] = hit.map(idx => idx.slice().sort((a, b) => a - b).map(i => ({ t: raw[i].t, p: raw[i].p })));
}
A.makeAgent({ corpus, alias: {}, menus: [], contacts: [], now: '2026-12-14' });   // 학교 부서 이름을 말뭉치에서 채운다(주최가 학교인지 볼 때 쓴다)
const scope = {};
for (const d of corpus.docs) if (d.hb) { const s = A.scopeOf(d); if (s) scope[d.id] = s; }
process.stdout.write(JSON.stringify({ lines: out, scope }));

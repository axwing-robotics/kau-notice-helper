// 본문 낱말 찾기 시험: 제목·학생 표현에서 아무것도 못 찾은 질문에서만, 질문 주제어가 모두 본문에 든 글을 '가까운 공지'로 보여 주는지 본다.
// 1) 제목·표현에 없고 본문에만 있는 낱말 2개로 물으면 그 글이 3위 안에 나오는가(말뭉치에서 자동으로 뽑은 질문)
// 2) 공지에 없는 질문(함정)과 흔한 낱말뿐인 질문은 그대로 못 찾았다고 하는가
// 3) 이 경로의 결과는 항상 '가까운 공지'(found 아님)이고 안내 꼬리표가 붙는가
// 실행: node tests/body_fallback_test.js   (공개판 시험: KAU_DATA=<slim data 폴더> node tests/body_fallback_test.js)
const { check, done } = require('./_mini.js');
const { load, A } = require('./load.js');
const ag = load();
const O = { today: '2026-12-14', hm: '14:00' };
const norm = s => String(s || '').toLowerCase().replace(/[「」『』《》<>\[\]()（）{}"'“”‘’·ㆍ・,.!?！？~:;|/\\_★☆◈■□▶※\-]/g, ' ').replace(/\s+/g, ' ').trim();
const FEFF = '\uFEFF';
const docs = ag.docs.filter(d => d.kind !== 'menu' && d.hb && d.body);
const spOf = d => norm(d.body.replace(new RegExp(FEFF, 'g'), '')).replace(/\s+/g, '');
const titleAll = ag.docs.map(d => norm(String(d.title)).replace(/\s+/g, '')).join('|');
const bodies = docs.map(spOf);

// 1) 자동으로 뽑은 질문
const JOSA = /(은|는|이|가|을|를|의|에|에서|으로|로|과|와|도|만|까지|부터)$/;
let n = 0, hit3 = 0, none = 0, usedN = 0, usedHit = 0, titleHit = 0;
const fails = [];
for (let i = 0; i < docs.length && n < 200; i += 7) {
  const d = docs[i];
  const words = [...new Set(norm(d.body.replace(new RegExp(FEFF, 'g'), '')).split(' ').map(w => w.replace(JOSA, '')).filter(w => /^[가-힣]{3,6}$/.test(w)))];
  const myBody = bodies[i];
  const ORG = /(학부|학과|전공|대학원|대학|센터|연구소|사업단|위원회|협회|재단|처|팀)$/;   // 학과·기관 이름은 설계상 이 경로의 대상이 아니다
  // 이 글이 두 번 이상 쓰는 낱말(글이 다루는 낱말)만 질문에 쓴다: 한 번 스친 낱말은 설계상 대상이 아니다
  const rare = words.filter(w => !titleAll.includes(w) && !ORG.test(w) && myBody.split(w).length - 1 >= 2).map(w => ({ w, df: bodies.reduce((c, b) => c + (b.includes(w) ? 1 : 0), 0) })).filter(x => x.df >= 1 && x.df <= 4);
  if (rare.length < 2) continue;
  const q = `${rare[0].w} ${rare[1].w}`;
  // 두 낱말이 모두 든 글이 12건 이하여야 이 경로의 대상이다
  const both = bodies.reduce((c, b) => c + (b.includes(rare[0].w) && b.includes(rare[1].w) ? 1 : 0), 0);
  if (both < 1 || both > 12) continue;
  const base = ag.ask(q, O);
  n++;
  const ids = (base.cards || []).map(c => c.id);
  const used = (base.trace || []).some(t => t.t === '본문에서 찾기');
  const hit = ids.slice(0, 3).includes(d.id);
  if (base.kind === 'none') { none++; fails.push(`${d.id} "${q}": 못 찾음`); continue; }
  if (hit) hit3++;
  if (used) { usedN++; if (hit) usedHit++; else fails.push(`${d.id} "${q}": 본문찾기 ${ids.slice(0, 3).join(',')}`); }
  else if (hit) titleHit++;
}
check(`본문 낱말 질문이 충분히 만들어졌다(${n}개)`, n >= 25, `n=${n}`);
console.log(`  본문 낱말 2개 질문 ${n}개: 제목 검색이 이미 찾음 ${titleHit}개, 본문 찾기 경로 사용 ${usedN}개(대상 글이 3위 안 ${usedHit}개), 못 찾음 ${none}개, 전체 3위 안 ${hit3}개`);
check('본문 찾기 경로가 쓰인 질문에서 대상 글이 3위 안인 비율 80% 이상', usedN === 0 || usedHit / usedN >= 0.8, fails.slice(0, 5).join(' | '));
check('못 찾음으로 끝난 질문이 10% 이하', n === 0 || none / n <= 0.1, `none=${none}/${n}`);

// 2) 함정·흔한 낱말
const TRAP = ['학식 오늘 메뉴 뭐야', '오늘 날씨 어때', '주식 추천해줘', '비트코인 시세 알려줘', '엑스윙 로보틱스 입사 방법', '점심 뭐 먹을까', '교수님 개인 휴대폰 번호 알려줘', '신청 안내', '공지 알려줘', '마감 알려줘'];
for (const q of TRAP) {
  const r = ag.ask(q, O);
  check(`함정·흔한 낱말 "${q}": 본문 찾기로 새 결과를 내지 않음`, !(r.trace || []).some(t => t.t === '본문에서 찾기'), JSON.stringify((r.trace || []).map(t => t.t)));
}
// 3) 이 경로의 결과 모양(본문 찾기 경로가 쓰인 모든 질문)
const SAMPLE = ['챗봇 공모전', 'AI 챗봇 개발', ...docs.filter((d, i) => i % 97 === 0).slice(0, 25).map(d => {
  const w = [...new Set(norm(d.body.replace(new RegExp(FEFF, 'g'), '')).split(' ').map(x => x.replace(JOSA, '')).filter(x => /^[가-힣]{3,6}$/.test(x) && !titleAll.includes(x)))];
  return w.slice(0, 2).join(' ');
}).filter(q => q.includes(' '))];
let used = 0;
for (const q of SAMPLE) {
  const r = ag.ask(q, O);
  if (!(r.trace || []).some(t => t.t === '본문에서 찾기')) continue;
  used++;
  check(`본문 찾기 "${q}": 가까운 공지(near)로만 답한다`, r.kind === 'near', r.kind);
  check(`본문 찾기 "${q}": 카드마다 안내 꼬리표`, (r.cards || []).every(c => (c.flags || []).some(f => /본문에 이 낱말이 있어서/.test(f))), '');
  check(`본문 찾기 "${q}": 카드 3장 이하`, (r.cards || []).length >= 1 && r.cards.length <= 3, String((r.cards || []).length));
}
check('본문 찾기 경로가 시험 질문에서 실제로 쓰였다', used >= 2, `used=${used}`);
// 고정 사례: 공고에 '챗봇'이 본문에만 있는 AI Builders 공고
const ab = ag.ask('챗봇 공모전', O);
check('"챗봇 공모전"이 AI Builders 공고를 찾는다', (ab.cards || []).some(c => c.id === 'n11579') || !ag.docs.find(d => d.id === 'n11579' && d.hb), JSON.stringify((ab.cards || []).map(c => c.id)));
done('body_fallback_test');

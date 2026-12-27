// 에이전트 전체 흐름(엔진 v3 + BM25 융합)으로 블라인드 180문항 재측정. 시간 조건 없는 질문 기준.
const fs=require('fs');const {A,load,P}=require('./load.js');const KS=require(P+'/js/engine_v3.js');
const S = require('path').resolve(process.env.KAU_SEARCH_DIR || require('path').join(__dirname, '..', 'eval_data')) + require('path').sep; // 평가용 질문·판정 폴더(공개 저장소에는 없음)
const requiredInputs = ['allq.json', 'kau_notices.json', 'menus.json', 'judge_all.json'];
const missingInputs = requiredInputs.filter(file => !fs.existsSync(S + file));
if (missingInputs.length) {
  console.error('선택 시험 건너뜀: 비공개 평가 자료가 필요합니다. KAU_SEARCH_DIR: ' + missingInputs.join(', '));
  process.exit(2);
}
const N=JSON.parse(fs.readFileSync(S+'kau_notices.json','utf8')),M=JSON.parse(fs.readFileSync(S+'menus.json','utf8'));
const Q=JSON.parse(fs.readFileSync(S+'allq.json','utf8')).filter(x=>/^blind[ABC]$/.test(x.set));const J=JSON.parse(fs.readFileSync(S+'judge_all.json','utf8'));
const idx=new Map();N.forEach((n,i)=>idx.set('n'+n.seq,i));M.forEach((m,i)=>idx.set('m'+m.url,N.length+i));
const ag=load(); const dm=new Map(ag.docs.map(d=>[d.id,d]));
const serG=g=>{const m=new Map();for(const [k,v] of Object.entries(g)){const n=N[+k];if(n){const key=KS.seriesKey(n.title);if(key.length>=6)m.set(key,Math.max(m.get(key)||0,v));}}return m};
const rows={};const tot={n:0,a1:0,a3:0,q:0,qok:0,q0:0,q0ok:0,q1:0,q1ok:0};
for(const x of Q){
  const r=ag.ask(x.q,{today:'2026-12-08',hm:'12:00'});
  const cards=(r.cards||[]).concat(r.near||[]);
  const ids=cards.map(c=>c.kind==='menu'?'m'+c.url:c.id);
  const g=J[x.qid]||{};const sm=serG(g);
  const gl=id=>{if(idx.has(id))return g[idx.get(id)]||0;const d=dm.get(id);if(!d)return 0;const key=KS.seriesKey(d.title);return key.length>=6?(sm.get(key)||0):0;};
  const ok1=ids.length&&gl(ids[0])===2, ok3=ids.slice(0,3).some(i=>gl(i)===2);
  tot.n++; if(ok1)tot.a1++; if(ok3)tot.a3++;
  const k=r.kind==='found'?'q':r.kind==='near'?'q0':'q1'; tot[k]++; if(ok1) tot[k+'ok']++;
}
console.log('180문항 에이전트 전체 흐름: @1',(100*tot.a1/tot.n).toFixed(1)+'%','@3',(100*tot.a3/tot.n).toFixed(1)+'%');
console.log('찾음',tot.q,'건 중 1위 정답',tot.qok,'('+(100*tot.qok/tot.q).toFixed(0)+'%) · 가까운 공지',tot.q0,'건 중',tot.q0ok,' · 못 찾음',tot.q1,'건 중 정답이 1위였던 것',tot.q1ok);

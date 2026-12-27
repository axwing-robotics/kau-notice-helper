const fs=require('fs'),path=require('path');
const S = require('path').resolve(process.env.KAU_SEARCH_DIR || require('path').join(__dirname, '..', 'eval_data')) + require('path').sep; // 평가용 자료 폴더(공개 저장소에는 없음)
const requiredInputs = ['allq.json', 'kau_notices.json', 'menus.json', 'judge_all.json'];
const missingInputs = requiredInputs.filter(file => !fs.existsSync(S + file));
if (missingInputs.length) {
  console.error('선택 시험 건너뜀: 비공개 평가 자료가 필요합니다. KAU_SEARCH_DIR: ' + missingInputs.join(', '));
  process.exit(2);
}
const P=path.join(__dirname,'..');
const KS=require(P+'/js/engine_v3.js');
const N=JSON.parse(fs.readFileSync(S+'kau_notices.json','utf8')), M=JSON.parse(fs.readFileSync(S+'menus.json','utf8'));
const Q=JSON.parse(fs.readFileSync(S+'allq.json','utf8')).filter(x=>/^blind[ABC]$/.test(x.set));
const J=JSON.parse(fs.readFileSync(S+'judge_all.json','utf8'));
const idx=new Map(); N.forEach((n,i)=>idx.set('n'+n.seq,i)); M.forEach((m,i)=>idx.set('m'+m.url,N.length+i));
const _D=require('./load.js').data(); const C=_D.corpus; const AL=_D.alias;
const docs=C.docs;
const ix=KS.build(docs,M,{now:'2026-12-08',alias:d=>AL['n'+d.seq]||''});
const sp=s=>s.replace(/\s+/g,'');
const STOPQ=/(알려\s*줘|알려줘요?|어떻게|어케|어디서|어디|뭐야|뭐예요|있어요?|있나요|해야\s*돼|하려면|하고\s*싶어|싶은데|싶어요?|궁금|언제|할\s*수|돼요|되나요|인가요|이야|인데|좀|혹시|나요|까요|세요)/g;
const bg=s=>{const t=sp(KS.norm(s));const o=[];for(let i=0;i<t.length-1;i++)o.push(t.slice(i,i+2));return o;};
// 문서: 제목 + 학생 표현 (+ 본문 앞부분 옵션)
const useBody=process.env.BODY==='1';
const items=docs.map(d=>({d,id:'n'+d.seq,txt:d.title+' '+(AL['n'+d.seq]||'')+(useBody&&d.hb?' '+d.body.slice(0,300):'')}));
for(const m of M) items.push({d:Object.assign({kind:'menu'},m),id:'m'+m.url,txt:m.title+' '+(m.path||'')});
const T=items.map(x=>bg(x.txt)); const df=new Map(); T.forEach(t=>new Set(t).forEach(g=>df.set(g,(df.get(g)||0)+1)));
const avg=T.reduce((a,t)=>a+t.length,0)/T.length, Nn=T.length;
const tfs=T.map(t=>{const m=new Map();t.forEach(g=>m.set(g,(m.get(g)||0)+1));return m});
function bm25(q,k=60){
  const qt=[...new Set(bg(q.replace(STOPQ,' ')))]; const sc=new Float64Array(Nn);
  for(const g of qt){const n=df.get(g)||0; if(!n)continue; const idf=Math.log(1+(Nn-n+.5)/(n+.5));
    for(let i=0;i<Nn;i++){const f=tfs[i].get(g); if(!f)continue; sc[i]+=idf*f*2.2/(f+1.2*(0.25+0.75*T[i].length/avg));}}
  const ord=[...sc.keys()].filter(i=>sc[i]>0).sort((a,b)=>sc[b]-sc[a]).slice(0,k); return ord.map(i=>items[i].id);
}
function rrf(lists,w,k=60){const s=new Map();lists.forEach((L,li)=>L.forEach((id,r)=>s.set(id,(s.get(id)||0)+w[li]/(k+r+1))));return [...s.entries()].sort((a,b)=>b[1]-a[1]).map(x=>x[0]);}
const J2=x=>J[x.qid]||{}; const gr=(g,id)=>{const i=idx.get(id);return i==null?0:(g[i]||0)};
const dm=new Map(items.map(x=>[x.id,x.d])); const sm=new Map(); // 시리즈 허용
const serG=g=>{const m=new Map();for(const [k,v] of Object.entries(g)){const n=N[+k];if(n){const key=KS.seriesKey(n.title);if(key.length>=6)m.set(key,Math.max(m.get(key)||0,v));}}return m};
function score(name,fn){let a1=0,a3=0;for(const x of Q){const ids=fn(x.q);const g=J2(x),sm2=serG(g);
  const gl=id=>{if(idx.has(id))return gr(g,id);const d=dm.get(id);if(!d||d.kind==='menu')return 0;const key=KS.seriesKey(d.title);return key.length>=6?(sm2.get(key)||0):0;};
  if(ids.length&&gl(ids[0])===2)a1++; if(ids.slice(0,3).some(i=>gl(i)===2))a3++;}
  console.log(name.padEnd(34),(100*a1/Q.length).toFixed(1)+'%',(100*a3/Q.length).toFixed(1)+'%');}
const v3=q=>KS.search(q,ix,{k:50,noMissHi:1,hiIdf:6}).results.map(y=>y.d.kind==='menu'?'m'+y.d.url:'n'+y.d.seq);
score('v3',v3);
score('BM25(2-gram)',q=>bm25(q));
for(const w of [[1,0.5],[1,1],[1,0.7],[1,0.3]]) score('RRF v3+BM25 w='+w.join(':'),q=>rrf([v3(q),bm25(q)],w));

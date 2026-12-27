// 블라인드 질문 180개(세트 A·B·C)를 새 말뭉치와 엔진으로 다시 돌려 점수를 낸다. 판정은 기존 judge_all.json(0/1/2) 그대로.
// 새 글(기존 판정에 없는 글)은 0점으로 셈 -> 보수적이다.
const fs=require('fs'),path=require('path');
const S = require('path').resolve(process.env.KAU_SEARCH_DIR || require('path').join(__dirname, '..', 'eval_data')) + require('path').sep; // 평가용 질문·판정 폴더(공개 저장소에는 없음)
const requiredInputs = ['allq.json', 'kau_notices.json', 'menus.json', 'judge_all.json'];
if (process.argv.includes('old')) requiredInputs.push('alias_map.json');
const missingInputs = requiredInputs.filter(file => !fs.existsSync(S + file));
if (missingInputs.length) {
  console.error('선택 시험 건너뜀: 비공개 평가 자료가 필요합니다. KAU_SEARCH_DIR: ' + missingInputs.join(', '));
  process.exit(2);
}
const P=path.join(__dirname,'..');
const KS=require(process.env.ENG||P+'/js/engine_v3.js');
const N=JSON.parse(fs.readFileSync(S+'kau_notices.json','utf8')), M=JSON.parse(fs.readFileSync(S+'menus.json','utf8'));
const Q=JSON.parse(fs.readFileSync(S+'allq.json','utf8')).filter(x=>/^blind[ABC]$/.test(x.set));
const J=JSON.parse(fs.readFileSync(S+'judge_all.json','utf8'));
const idx=new Map(); N.forEach((n,i)=>idx.set('n'+n.seq,i)); M.forEach((m,i)=>idx.set('m'+m.url,N.length+i));
const mode=process.argv[2]||'new';
let docs,alias;
if(mode==='old'){ docs=N; alias=JSON.parse(fs.readFileSync(S+'alias_map.json','utf8')); }
else { const D=require('./load.js').data(); docs=D.corpus.docs; alias=D.alias; } // KAU_DATA=<폴더>로 공개용 빌드를 가리킬 수 있다
const bodyAlias=process.env.BODYALIAS==='1';
const al=d=>{ let a=alias['n'+d.seq]||''; if(bodyAlias&&d.hb&&d.body) a+=' / '+d.body.slice(0,220).replace(/\n/g,' '); return a; };
const ix=KS.build(docs,M,{now:'2026-12-08',alias:al});
const sk=new Map(); // 판정이 있는 글의 시리즈 키 -> 질문별 판정 상속용
const sets={};
for(const x of Q){
  const r=KS.search(x.q,ix,{k:30,noMissHi:1,hiIdf:6});
  const ids=r.results.map(y=>y.d.kind==='menu'?'m'+y.d.url:'n'+y.d.seq);
  const g=J[x.qid]||{}; const gr=id=>{const i=idx.get(id); return i==null?0:(g[i]||0)};
  // 시리즈 허용: 기존 판정에 없는 새 글은 같은 시리즈의 판정된 글 중 최고 점수를 받는다(매년 반복 공지의 최신판을 틀렸다고 하지 않기 위해)
  const serG=g2=>{ const m=new Map(); for(const [k,v] of Object.entries(g2)){ const n=N[+k]; if(n){ const key=KS.seriesKey(n.title); if(key.length>=6) m.set(key,Math.max(m.get(key)||0,v)); } } return m; };
  const sm=serG(g); const dm=new Map(docs.map(d=>[d.kind==='menu'?'m'+d.url:'n'+d.seq,d]));
  const gl=id=>{ const v=gr(id); if(idx.has(id)) return v; const d=dm.get(id); if(!d||d.kind==='menu') return 0; const key=KS.seriesKey(d.title); return key.length>=6?(sm.get(key)||0):0; };
  const s=sets[x.set]||(sets[x.set]={n:0,a1:0,a3:0,l1:0,l3:0});
  s.n++; if(ids.length&&gr(ids[0])===2) s.a1++; if(ids.slice(0,3).some(i=>gr(i)===2)) s.a3++;
  if(ids.length&&gl(ids[0])===2) s.l1++; if(ids.slice(0,3).some(i=>gl(i)===2)) s.l3++;
}
let n=0,a1=0,a3=0,l1=0,l3=0;
for(const k of Object.keys(sets).sort()){const s=sets[k];n+=s.n;a1+=s.a1;a3+=s.a3;l1+=s.l1;l3+=s.l3;console.log(k,s.n,'@1',(100*s.a1/s.n).toFixed(0)+'%','@3',(100*s.a3/s.n).toFixed(0)+'%');}
console.log('시리즈 허용 합계',n,'@1',(100*l1/n).toFixed(1)+'%','@3',(100*l3/n).toFixed(1)+'%');
console.log('합계',n,'@1',(100*a1/n).toFixed(1)+'%','@3',(100*a3/n).toFixed(1)+'%',mode,bodyAlias?'+본문':'');

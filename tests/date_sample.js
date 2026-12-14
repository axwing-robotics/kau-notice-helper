// 날짜 추출 정확도 표본: 고정 시드로 신청형 글에서 '기간을 읽은 글' 40건과 '못 읽은 글' 20건을 뽑아 사람이(또는 AI가) 판정하도록 출력
const fs=require('fs');
const {load}=require('./load.js');
const ag=load();
const TODAY=process.argv[2]||'2026-12-14';
function rng(seed){let s=seed>>>0;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};}
const R=/(신청|접수|모집|지원|제출|공모|참가|응모|선발|등록|투표|경진)/;
const SEED=+(process.argv[4]||20261214);
const docs=ag.docs.filter(d=>d.hb&&(d.board==='일반공지'||d.board==='학사공지')&&d.date>='2026-01-01'&&R.test(d.title.replace(/지원\s*(실|팀|센터|처|과)/g,'')));
const withP=[],noP=[];
for(const d of docs){const c=ag.card(d,TODAY,'12:00');const st=c.status.state;(['open','upcoming','closed','noend'].includes(st)?withP:noP).push({d,c});}
function pick(a,n,seed){const r=rng(seed);const b=a.slice();for(let i=b.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[b[i],b[j]]=[b[j],b[i]];}return b.slice(0,n);}
const A=pick(withP,+(process.env.READN||40),SEED),B=pick(noP,20,SEED+1);
console.log('모집단: 기간 읽음',withP.length,'못 읽음',noP.length);
const out=[];
for(const [tag,arr] of [['READ',A],['MISS',B]]) arr.forEach(({d,c},i)=>{
  const lines=(d.body||'').split('\n').filter(l=>/(\d{1,2}\s*[.월\/]\s*\d{1,2}|20\d\d|~|까지|마감|기간|접수|신청)/.test(l)).slice(0,5).map(l=>l.trim().slice(0,100));
  out.push({tag,i,id:d.id,date:d.date,title:d.title.slice(0,70),state:c.status.state,period:c.period&&c.period.text,blen:(d.body||'').length,att:(d.att||[]).length,img:d.img||0,lines});
});
fs.writeFileSync(process.argv[3]||'/tmp/date_sample.json',JSON.stringify(out,null,1));
for(const o of out){console.log(`\n[${o.tag}${o.i}] ${o.id} ${o.date} ${o.title}\n  상태=${o.state} 기간=${o.period||'-'} 본문${o.blen}자 첨부${o.att} 이미지${o.img}`);for(const l of o.lines)console.log('   |',l);}

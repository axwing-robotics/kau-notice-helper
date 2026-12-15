/* 공지 제목의 회차와 질의의 시간 범위를 독립적으로 비교한다. 원문 ID나 답변 목록은 사용하지 않는다. */
(function (root) {
  'use strict';
  const KS = typeof module !== 'undefined' && module.exports ? require('./engine_v3.js') : root.KauSearch;
  const short = /(?<![\d./-])((?:19|20)\d\d|[0-3]\d)\s*[-‐‑–]\s*([12])(?!\d|[./-]\d|\s*월)\s*(?:학기)?/g;
  const yearRE = /(?<!\d)(?:((?:19|20)\d\d)(?!\d|\s*(?:원|명|만|점|시간|[./-]\d))\s*(?:학년도|년도|년)?|([0-3]\d)\s*(?:학년도|년도|년(?!생|간|차)))/g;
  const termRE = /(?:제\s*)?([12])\s*학기|봄\s*학기|가을\s*학기|[상하]\s*반기(?:분)?|동계|하계|겨울(?:\s*방학)?|여름(?:\s*방학)?/g;
  const nthRE = /(?:제\s*)?(?<!\d)(\d{1,3})\s*(차|회)(?!\s*(?:이상|이내|로|까지|례|씩|분|선|의|원|사|장|차))/g;
  const termOf = t => /상/.test(t) ? '상반기' : /하\s*반/.test(t) ? '하반기' : /동계|겨울/.test(t) ? '동계' : /하계|여름/.test(t) ? '하계' : /봄|1/.test(t) ? '1학기' : '2학기';
  const memo = new WeakMap();
  function parts(text, today) {
    const years = new Set(), terms = new Set(), rounds = new Set();
    let body = text.replace(short, (_, y, t) => `${y.length === 2 ? '20' : ''}${y}년 ${t}학기 `);
    if (today) body = body.replace(/재작년|작년|지난해|올해|금년|내년/g, w => (+today.slice(0,4) + (w === '재작년' ? -2 : /작년|지난해/.test(w) ? -1 : w === '내년' ? 1 : 0)) + '년 ');
    body = body.replace(yearRE, (_, y, yy) => { years.add(y || '20' + yy); return ' '; })
      .replace(termRE, t => { terms.add(termOf(t)); return ' '; })
      .replace(nthRE, (all,n,unit,at,str) => { if (!today || !/^\s*(때|에)?\s*.{0,6}(놓|못|안\s*했|탈락)/.test(str.slice(at+all.length))) rounds.add(+n + unit); return ' '; });
    return { years, terms, rounds, body: body.replace(/\s+/g, ' ').trim() };
  }
  function edition(q,today) {
    if (!/(?:\d{2}|학기|반기|[작내금]년|올해|지난해)/.test(q)) return null;
    const e=parts(q,today);
    if(e.years.size!==1 || e.terms.size>1 || e.rounds.size>1 || !/[가-힣a-z]{2}/i.test(e.body))return null;
    e.year=[...e.years][0]; e.term=[...e.terms][0]; e.round=[...e.rounds][0];
    e.label=[e.year+'년',e.term,e.round].filter(Boolean).join(' ');
    return e;
  }
  function details(d) { let p=memo.get(d); if(!p){p=parts(d.title);memo.set(d,p);}return p; }
  function fit(e,d) {
    const f=details(d); let s=f.years.has(e.year)?1:f.years.size?-1:(d.date||'').slice(0,4)===e.year?0.38:-0.6;
    if(e.term)s+=f.terms.has(e.term)?0.8:f.terms.size?-1.15:-0.1;
    if(e.round)s+=f.rounds.has(e.round)?0.7:f.rounds.size?-1:-0.15;
    return s;
  }
  function exact(e,d){const p=details(d);return p.years.has(e.year)&&(!e.term||p.terms.has(e.term))&&(!e.round||p.rounds.has(e.round));}
  // 날짜 자체가 주제어인 것처럼 비슷한 글을 올리지 않는다. 본문 주제 검색 점수를 먼저 얻고, 회차 가중치는 그 점수에만 곱한다.
  function promote(e,ix,ok,old,english) {
    const text=e.body.replace(/^(?:분|에는|에|의|는|은|때|년도)\s+/,'').replace(/(?:부터|까지|에는|에서|때)(?=\s|$)/g,' ');
    if(!text || !/([가-힣a-z]{2,})/i.test(text)) return null;
    const focus=text.replace(/(?:^|\s)(?:마감|언제|일까지|얼마|방법|일정|제출서류|자격|문의|금액|기한|어디서|서류|시급|기간|날짜|신청기간|접수기간|선발인원|지원금액|조건|신청방법)(?=\s|$)/g,' ').trim();
    const {U,res}=KS.rank(english && focus || text,ix);if (!res.length)return null;
    const k=U.groups.filter(g=>!g.aux&&!g.bonus&&g.src!=='intent'&&g.src!=='join'&&!/^(안내|방법|신청|접수|모집|대상|언제|기간|기한|서류|공지|확인|금액|관련|제출)$/.test(g.label));
    if(!k.length)return null;
    const candidates=[]; let best=0;
    const word=focus.replace(/\s+/g,'').toLowerCase();
    const tuition=/등록금(?:납부)?/.test(word)&&!/분할|장학|지원|대출|환불|반환|고지|감면/.test(word);
    const seasonal=/계절학기/.test(word)&&!/교류|타대|학점교환/.test(word);
    const acronym=(focus.match(/\b[A-Z]{2,7}\b/g)||[]);
    const mainTitle=d=>d.title.replace(/(?:[_]|\(\s*20\d\d[.\/-]).*$/,'');
    const specific=/(?:변경기간|반영시간|긴급|분할|가구원|지원사업|졸업예정|추가모집|이의신청|결과발표|대상자|학기초과자|신입생|편입생)/g;
    for(const x of res){const d=x.d;if(d.kind!=='notice'||!ok(d))continue;
      const strength=x.s/(0.45+0.55*d._fresh); if(strength<1.2)continue;
      const f=fit(e,d);const title=d._t;
      const matched=k.filter(g=>g.terms.some(([t])=>t.length>=2&&title.includes(t)));
      if (!matched.length) continue;
      const rare=Math.max(...matched.map(g=>Math.max(...g.terms.map(([t])=>title.includes(t)?ix.idf(t):0))));
      const anchors=(U.raw.match(/[가-힣a-z]{3,}/gi)||[]).filter(w=>!/^(?:어떻게|알려|신청서|신청자|접수처|가구원|마감|언제|공고|신청기간|제출|가능|안내|학생|금액|장학생|장학금|대학생)/.test(w));
      const literal=anchors.filter(w=>title.includes(w)).length;
      const secondary=/(?:변경|폐강|지연|취소|오류|반영시간|매뉴얼|긴급|삭제|철회|추가|연장|결과|오리엔테이션|유의사항|정정|분할|졸업예정|가구원)/g;
      const extra=(title.match(secondary)||[]).filter(w=>!U.raw.includes(w)).length;
      const baseTitle=mainTitle(d);
      if(acronym.some(a=>new RegExp('\\b'+a+'\\b','i').test(baseTitle)===false && new RegExp('\\b'+a,'i').test(baseTitle)))continue;
      const unexpected=(baseTitle.match(specific)||[]).filter(w=>!word.includes(w));
      const prior=(old[0]?.d.id===d.id && exact(e,d) && !english ? 1.42 : 1);
      const policy=prior*Math.pow(.65,Math.min(2,unexpected.length))*(seasonal&&/학점교류/.test(baseTitle)?.22:1)*(tuition&&/재학생.*등록기간/.test(baseTitle)?2.25:1);
      const raw=strength*policy*(1+0.035*Math.min(8,rare))*(english?(1+0.47*Math.min(literal,3))*Math.pow(.79,Math.min(extra,2)):1);best=Math.max(best,raw);
      const adj=raw*Math.exp(0.92*f);candidates.push({x,raw,f,adj});
    }
    const rank=candidates.filter(c=>c.raw>=best*.21 && c.f>=0.34).sort((a,b)=>b.adj-a.adj||b.x.d.date.localeCompare(a.x.d.date));
    if(!rank.length||rank[0].raw<best*.32)return null;
    const first=rank[0],d=first.x.d, p=details(d);
    if(!p.years.has(e.year)&&(!e.term||!p.terms.has(e.term)))return null;
    const seen=new Set(),results=[];
    for(const c of rank){if(c.adj<first.adj*.21||results.length>=6)break;
      if(seen.has(c.x.d.id))continue;seen.add(c.x.d.id);
      results.push({...c.x,history:(old.find(o=>o.d.id===c.x.d.id)||{}).history||[]});}
    return {results, exact:exact(e,d)};
  }
  const api={parts,edition,promote,fit,exact};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.KauQuery=api;
})(typeof window!=='undefined'?window:globalThis);

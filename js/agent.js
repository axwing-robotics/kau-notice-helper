/* KAU 공지 도우미 · 답변 조립 계층 (브라우저·Node 공용)
 *
 * 흐름: 질문 → (1) 보안·범위 검사 → (2) 질문 해석(게시판, 시간 조건, 주제, 묻는 것)
 *       → (3) 시간 조건이 있으면 '날짜를 먼저' 걸러 후보를 줄이고, 주제는 검색 엔진(engine_v3)으로 점수
 *       → (4) 근거 문장 고르기(공지 본문에서 그대로 발췌) → (5) 충분성 판정(근거 없으면 말하지 않음) → (6) 답 조립
 *
 * 원칙
 *  - 평가 질문이나 정답 문장은 이 파일에 없다. 답은 질문이 들어온 순간의 기준일과 공지 데이터로 매번 계산한다.
 *  - 날짜 상태(신청 중, 예정, 마감, 상시)는 코드가 계산한다. 언어 모델은 쓰지 않는다.
 *  - 신청기간을 공지에서 못 찾으면 마감일을 말하지 않고 '신청기간 확인 필요'로 표시한다.
 *  - 화면에 나가는 모든 문자열은 순수 텍스트다(HTML 아님). 공지 본문 속 명령문은 데이터로만 다룬다.
 */
(function (root) {
  'use strict';
  const KS = (typeof require !== 'undefined' && typeof module !== 'undefined') ? require('./engine_v3.js') : root.KauSearch;
  const KM = (typeof require !== 'undefined' && typeof module !== 'undefined') ? require('./pii_mask.js') : root.KauMask; // 로그 저장과 언어모델 전송이 함께 쓰는 개인정보 가리기
  const MAX_Q = 300; // 질문 길이 상한(입력창 maxlength와 같다). 입력창을 거치지 않는 ?q= 주소·예시 버튼·시험 코드도 여기서 자른다

  const process_env = k => (typeof process !== 'undefined' && process.env) ? process.env[k] : undefined;
  const CV_OFF = process_env('KAU_CV_OFF') || ''; // [평가용] 3분할 교차검증에서 검증 세트 출처 규칙을 끄는 스위치(engine_v3.js와 같은 방식). 운영에서는 비어 있음
  const hasP1 = ch => { const m = process_env('KAU_P1_EXP') || 'ab'; return m !== 'none' && m.includes(ch); };
  const p2On = () => process_env('KAU_P2_OFF') !== '1';
  const ruleOn = o => !o || !CV_OFF || ![...CV_OFF].some(ch => o.includes(ch));
  const REF_TOP = 0.6;
  // ───────── 날짜 도구 ─────────
  const WD = '일월화수목금토';
  const dnum = s => { const p = String(s).split('-').map(Number); return Math.floor(Date.UTC(p[0], p[1] - 1, p[2]) / 864e5); };
  const fromNum = n => new Date(n * 864e5).toISOString().slice(0, 10);
  const wdOf = s => WD[new Date(dnum(s) * 864e5).getUTCDay()];
  const kstNow = () => { const k = new Date(Date.now() + 9 * 3600e3); return { date: k.toISOString().slice(0, 10), hm: k.toISOString().slice(11, 16) }; };
  const fmt = (s, ref) => { if (!s) return ''; const y = s.slice(0, 4), md = `${+s.slice(5, 7)}월 ${+s.slice(8, 10)}일(${wdOf(s)})`; return ref && y === ref.slice(0, 4) ? md : `${y}년 ${md}`; };
  const fmtShort = s => s ? `${s.slice(0, 4)}.${s.slice(5, 7)}.${s.slice(8, 10)}` : '';
  const fmtRange = (aNum, bNum, refIso) => {
    const refY = refIso ? +refIso.slice(0, 4) : 0;
    const pt = n => { const iso = fromNum(n); return { y: +iso.slice(0, 4), m: +iso.slice(5, 7), d: +iso.slice(8, 10), w: WD[new Date(n * 864e5).getUTCDay()] }; };
    const A0 = pt(aNum), B0 = pt(bNum);
    const sA = (A0.y === refY ? `${A0.m}/${A0.d}` : `${A0.y}.${A0.m}.${A0.d}`) + `(${A0.w})`;
    if (aNum === bNum) return `${sA} 기준`;
    const sB = (B0.y === A0.y && B0.y === refY ? `${B0.m}/${B0.d}` : `${B0.y}.${B0.m}.${B0.d}`) + `(${B0.w})`;
    return `${sA}~${sB} 기준`;
  };
  const tm = t => t ? (t === '23:59' ? '24:00' : t) : '';

  // ───────── 신청기간 → 상태 ─────────
  function applyPeriods(doc, pool) {
    let ap = (pool || (doc.per || []).filter(p => p.role === 'apply' && (p.end || p.start)))
      .filter(p => p.form !== 'month' || (p.lc && isStrongLabel(p.label)));
    // 제목이 신청·모집 공지처럼 보이지 않는데 낮은 확신(표 구조 추측)으로만 뽑힌 날짜는 신청기간으로 쓰지 않는다(예: '비타민 데이 안내'의 운영 기간)
    if (!pool && !R_APPLY_T.test(applyTitle(doc)) && !R_ACAD_T.test(doc.title || '')) { const sp = ap.filter(p => p.src === 'title' || (p.conf === 'high' && isStrongPeriod(p))); ap = sp.length ? sp : ap.filter(isEnrollPeriod); } // 제목이 신청형이 아니면 '신청기간·접수기간' 같은 이름표가 붙은 구간만 신청으로 본다(성적 확인 안내 속 '이의신청' 일정 같은 것을 제외)
    if (ap.some(p => p.rel === 'new')) ap = ap.filter(p => p.rel !== 'old'); // '기존 일정/변경 일정'이 함께 있으면 변경 후만
    ap = narrowApply(doc, ap);
    // 같은 마감일인데 하나는 '~12/16까지'(시작 없음)이고 다른 하나는 시작일까지 있으면 시작일이 있는 쪽만 둔다
    return ap.filter(p => p.start || !ap.some(q => q !== p && q.start && q.end === p.end));
  }
  // 신청 구간이 여럿이면 '진짜 신청기간'으로 좁힌다: (1) 제목 끝의 '(~3/24)'와 마감일이 같은 구간, (2) '신청기간·접수기간·모집기간' 같은 이름표가 붙은 구간(수강신청·납부·최종 제출·심사 등 다른 단계 이름표는 제외)
  // 학사 안내형 제목(계절학기 실시, 수강안내, 현장실습, 학점교류)은 '신청' 낱말이 없어도 본문에 신청 구간이 들어 있다
  const R_ACAD_T = /(수강\s*(신청|안내|지도)|계절학기|학점교류|현장실습|융합전공\s*이수)/;
  const STRONG_LABEL = /(신청|접수|모집|공모|지원|응모|제출)\s*(대상\s*및\s*)?(기간|기한|일정|마감)|(지원|신청|접수)\s*(방법|일시)|(지원|신청서?)\s*접수\s*$|(참여|참가)\s*(기간|기한)|(에서|으로|로)\s*(신청|접수|제출)\s*$|^\s*(공고\s*및\s*)?(추가\s*|재\s*)?(모집|접수|신청|공모)\s*$|추가\s*모집|공고\s*및\s*(모집|접수)/;
  const WEAK_LABEL = /(수강|납부|변경|취소|결과|발표|심사|면접|최종|연구계획서|보고서|활동|운영|교육|실습|연수|합격|등록금|환불)/;
  // 1단계(강한 이름표): 위 STRONG_LABEL에 더해 '조사 기간·설문 기간·실시 기간'(설문·조사 공지), '교육 신청 및 수강 기간'처럼 '신청 및 ~ 기간'으로 묶인 이름표
  const STRONG_EXTRA = /(조사|설문|응답|실시)\s*(기간|기한|일정)/;
  const COORD_LABEL = /(신청|접수|모집|지원|응모|제출)\s*(및|·|\/|,|와|과)\s*[가-힣]{2,6}\s*(기간|기한|일정)/;
  const isStrongLabel = l => { l = l || ''; return ((STRONG_LABEL.test(l) || STRONG_EXTRA.test(l)) && !WEAK_LABEL.test(l)) || COORD_LABEL.test(l); };
  // 2단계(동사형 이름표): '온라인 심리검사 신청 : 10.1 ~ 10.18', '참가신청 : ~ 10.28 17:00까지', '지원서 접수 : 7.13 ~ 8.2'처럼 이름표가 신청 행위로 끝나고 날짜(구간·마감)가 콜론 바로 뒤에 오는 줄.
  // 1단계 이름표가 하나도 없을 때만 쓴다. 문장 속 날짜(콜론 뒤에 설명이 끼는 줄)나 하루짜리 날짜는 시작일인지 마감일인지 알 수 없어 제외한다
  const VERB_LABEL = /(신청|접수|예약)\s*$|(지원|신청|참가|응모|원서)서?\s*(접수|제출)\s*$/;
  const NOT_VERB_LABEL = /(이의|수강|취소)\s*(신청|접수|예약)\s*$/; // 이의신청·수강신청·취소신청은 본 신청이 아니다(룩비하인드를 쓰지 않는 것은 오래된 브라우저에서도 스크립트가 깨지지 않게 하기 위함)
  const isVerbPeriod = p => !!p.lc && !!p.end && (p.form === 'range' || p.form === 'deadline') && VERB_LABEL.test(p.label || '') && !NOT_VERB_LABEL.test(p.label || '') && (!WEAK_LABEL.test(p.label || '') || /(참가|지원|응모|입학)\s*(신청|원서)/.test(p.label || ''));
  // 제목이 신청형이 아닌 안내(예: '편입생 오리엔테이션 실시 안내')의 '나. 수강 신청 : 2026. 2. 24.(화) 14:00 ~ 25.(수) 16:00'처럼 '수강 신청 :' 이름표 뒤에 신청 구간이 바로 오는 줄:
  // 다른 신청 이름표가 하나도 없을 때만 그 구간을 신청기간으로 쓴다(변경·추가·취소·이의 수강신청은 제외)
  const isEnrollPeriod = p => p.conf === 'high' && !!p.lc && !!p.end && (p.form === 'range' || p.form === 'deadline') && /수강\s*신청\s*$/.test(p.label || '') && !/(변경|추가|취소|정정|이의|철회|장바구니)/.test(p.label || '');
  const isStrongPeriod = p => p.form !== 'month' && (isStrongLabel(p.label) || isVerbPeriod(p));
  // 결과·폐강·명단 공고 안에서도 '수강신청 변경(추가신청) 기간 :', '1차 접수기간 :'처럼 이름표 뒤에 날짜가 바로 오는 줄은 후속 신청 기간이다. 참고용 날짜(문장 속 날짜, 발표일, 납부기간)는 제외한다
  const FOLLOW_STRIP = /\([^)]*\)|[*\s]|수강|변경|추가|재(?=신청)|\d+\s*차/g;
  function resultFollowUps(doc) {
    const ok = p => {
      if (p.role !== 'apply' || p.conf !== 'high' || !p.lc || !p.end || !(p.form === 'range' || p.form === 'deadline')) return false;
      const l = p.label || '';
      if (/(결과|발표|합격|심사|납부|환불|선정|통보)/.test(l)) return false;
      return /(변경|추가|재)\s*가능\s*(기간|기한)/.test(l) || /^(신청|접수)(기간|기한|일정|마감일?)$/.test(l.replace(FOLLOW_STRIP, ''));
    };
    return (doc.per || []).filter(ok);
  }
  // 좁힌 결과에 '~8/2까지'(시작 없음)만 있고 같은 마감일의 '7/13 ~ 8/2' 구간이 다른 이름표로 따로 있으면 시작일이 있는 구간을 함께 둔다(같은 신청 창을 두 번 적은 글)
  function narrowApply(doc, ap) {
    const r = narrowApply0(doc, ap);
    const add = ap.filter(q => q.start && q.end && q.start < q.end && !r.includes(q) && r.some(p => !p.start && p.end === q.end));
    return add.length ? r.concat(add) : r;
  }
  function narrowApply0(doc, ap) {
    if (ap.length < 2) return ap;
    // '접수기간 재연장·연장' 공지: 마감이 가장 늦은 구간이 바뀐 신청기간이다
    if (/연장/.test(doc.title) && ap.every(p => p.end)) { const pool = ap.filter(p => !WEAK_LABEL.test(p.label || '')); const base = pool.length ? pool : ap; const mx = base.reduce((m, p) => (p.end > m.end ? p : m), base[0]); return base.filter(p => p.end === mx.end); } // 납부·수강 같은 다른 단계 구간은 연장된 '신청 마감'으로 보지 않는다
    const tm = String(doc.title).match(/[~∼～]\s*(\d{1,2})\s*[\/.]\s*(\d{1,2})/);
    if (tm) {
      const md = String(+tm[1]).padStart(2, '0') + '-' + String(+tm[2]).padStart(2, '0');
      const hit = ap.filter(p => p.end && p.end.slice(5) === md);
      if (hit.length) return hit;
    }
    const strong = ap.filter(p => p.form !== 'month' && isStrongLabel(p.label));
    if (strong.length) return strong;
    const strongMonth = ap.filter(p => isStrongLabel(p.label));
    if (strongMonth.length) return strongMonth;
    const verb = ap.filter(isVerbPeriod);
    if (verb.length) return verb;
    // 이름표가 하나도 없는 여러 구간: 신청은 보통 먼저 나오므로 글에서 처음 나온 구간을 쓴다(뒤쪽은 심사·발표·행사 일정일 가능성이 크다)
    if (ap.every(p => !(p.label || '').replace(/[\s:：~|]/g, '')) && ap.every(p => p.conf !== 'high')) return [ap[0]];
    return ap;
  }
  // 제목에서 부서 말머리와 '지원실·지원팀' 같은 부서명 속 '지원'을 빼고 신청형인지 본다('의료지원실'이 신청 공지로 잡히는 것을 막는다)
  const applyTitle = d => String(d.title || '').replace(/^\s*\[[^\]]*(팀|실|센터|처|사업단|사업|대학|원|부|과|단)\]/, '').replace(/지원\s*(실|팀|센터|처|과)/g, '');
  const R_RESULT_T = /(결과\s*(발표|안내|공지|공고)?|합격자|최종\s*합격|선정\s*결과|발표일\s*(변경|안내)|명단|당선작|수상자|시상식|배정\s*결과|폐강|반영\s*시간)/;
  const R_REAPPLY_T = /(추가\s*모집|재\s*모집|모집\s*공고|신청\s*안내|접수\s*안내|모집\s*안내)/;
  const R_APPLY_T = /(신청|접수|모집|지원|제출|공모|참가|응모|선발|투표|등록|납부|예약)/;
  const R_CLOSED_T = /[(\[【]\s*(?:모집|신청|접수|참가)?\s*(?:조기\s*)?마감\s*[)\]】]|(?:모집|신청|접수)\s*마감\s*(?:되었|됐|완료)/;
  // 제목 끝의 '(2026.11.09. Updated: 폐강과목 추가 안내)' 같은 갱신 메모는 글의 성격을 정하지 않는다
  const coreTitle = t => String(t || '').replace(/\([^()]*updated?[^()]*\)/ig, '');
  const isResultNotice = d => R_RESULT_T.test(coreTitle(d.title)) && !R_REAPPLY_T.test(d.title);
  function statusAt(doc, today, hm) {
    let fu = false, ap;
    if (isResultNotice(doc)) { // 결과·폐강·명단 공고는 신청 공지가 아니지만, 후속 신청 기간이 '이름표 : 날짜'로 또렷이 적혀 있으면 그것을 보여 준다
      const pool = resultFollowUps(doc);
      if (!pool.length) return { state: 'result' };
      ap = applyPeriods(doc, pool); fu = true;
    } else ap = applyPeriods(doc);
    if (!ap.length) {
      if (doc.roll) return { state: 'rolling' };
      if (!R_APPLY_T.test(applyTitle(doc))) { // 신청·모집 공지가 아니면 '신청기간 확인 필요'를 붙이지 않는다. 행사 일시가 있으면 그것을 보여 준다
        const evs = (doc.per || []).filter(p => p.role === 'event' && p.start && p.conf === 'high' && !/(활동|운영|교육)기간/.test(p.label || ''));
        if (evs.length) {
          const T0 = dnum(today), e0 = evs.map(p => ({ p, s: dnum(p.start), e: dnum(p.end || p.start) })).sort((a, b) => a.s - b.s);
          const nxt = e0.find(x => x.e >= T0) || e0[e0.length - 1];
          const days = nxt.s > T0 ? nxt.s - T0 : (nxt.e >= T0 ? 0 : T0 - nxt.e);
          return { state: 'event', rel: nxt.s > T0 ? 'future' : (nxt.e >= T0 ? 'today' : 'past'), days, period: nxt.p };
        }
        return { state: 'na' };
      }
      return { state: 'unknown', why: !doc.hb ? 'nobody' : (doc.bl < 100 ? 'thin' : 'noperiod') };
    }
    const T = dnum(today);
    const cands = ap.map(p => {
      const s = p.start ? dnum(p.start) : null, e = p.end ? dnum(p.end) : null;
      let st, days;
      if (e == null) { if (T >= s) { st = 'noend'; days = T - s; } else { st = 'upcoming'; days = s - T; } } // 시작일만 있고 끝나는 날은 글에서 못 찾음
      else {
        let closed = T > e;
        if (!closed && T === e && p.end_time && hm && hm > p.end_time) closed = true;
        if (s != null && T < s) { st = 'upcoming'; days = s - T; }
        else if (closed) { st = 'closed'; days = T - e; }
        else { st = 'open'; days = e - T; }
      }
      return { st, days, p };
    });
    const R = { open: 0, upcoming: 1, noend: 2, closed: 3 };
    const LR = p => (/(신청|접수)/.test(p.label || '') && !WEAK_LABEL.test(p.label || '')) ? 0 : /(모집|지원|제출)/.test(p.label || '') ? 1 : 2;
    cands.sort((a, b) => { const d = R[a.st] - R[b.st]; if (d) return d; const la = LR(a.p) === 0, lb = LR(b.p) === 0; if (la !== lb) return la ? -1 : 1; const dd = a.st === 'closed' ? a.days - b.days : (a.days == null ? 1e9 : a.days) - (b.days == null ? 1e9 : b.days); return dd || LR(a.p) - LR(b.p); }); // 같은 상태에서는 '신청·접수' 이름표가 붙은 구간을 먼저, 그다음 마감이 가까운(마감 후는 가장 최근) 구간
    const b = cands[0];
    if (b.p.end == null && doc.roll && (b.st === 'noend' || b.st === 'open')) return { state: 'rolling', period: b.p };
    const uncertain = b.p.conf === 'low' || !!b.p.year_inferred || b.p.src === 'title';
    if (R_CLOSED_T.test(doc.title) && b.st !== 'closed') return { state: 'closed', days: 0, period: b.p, others: cands.slice(1).map(c => c.p), uncertain: false, multi: cands.length > 1, titleClosed: true, followUp: fu }; // 제목에 '(모집 마감)'이라고 적힌 글은 기간이 남아 있어도 마감으로 본다
    return { state: b.st, days: b.days, period: b.p, others: cands.slice(1).map(c => c.p), uncertain, multi: cands.length > 1, followUp: fu };
  }
  function periodText(p, ref) {
    if (!p) return '';
    const a = p.start ? fmt(p.start, ref) + (p.start_time ? ' ' + tm(p.start_time) : '') : '';
    const b = p.end ? fmt(p.end, ref) + (p.end_time ? ' ' + tm(p.end_time) : '') : '';
    if (a && b && p.start === p.end && !p.end_time) return a;
    if (a && b) return `${a} ~ ${b}`;
    if (b) return `${b}까지`;
    return `${a}부터`;
  }
  function statusLabel(st, ref) {
    switch (st.state) {
      case 'open': return st.days == null ? '신청 중' : st.days === 0 ? '오늘 마감' : `신청 중 · D-${st.days}`;
      case 'upcoming': return `신청 예정 · ${st.days}일 뒤 시작`;
      case 'closed': if (st.titleClosed) return '마감됨 · 공지 제목에 마감이라고 표시됨'; return st.days === 0 ? '오늘 마감됨' : `마감 · ${st.days}일 지남`;
      case 'rolling': return '상시 접수';
      case 'noend': return '신청 시작됨 · 마감일 확인 필요';
      case 'result': return '결과·변경 안내 (신청 공지 아님)';
      case 'event': return st.rel === 'past' ? `행사 안내 · ${st.days}일 전에 열렸어요` : st.rel === 'today' ? '행사 안내 · 오늘 열려요' : `행사 안내 · ${st.days}일 뒤에 열려요`;
      case 'na': return '';
      default: return '신청기간 확인 필요';
    }
  }

  // ───────── 질문 해석 ─────────
  const KOR_NUM = { '한': 1, '두': 2, '세': 3, '네': 4, '다섯': 5, '여섯': 6, '일곱': 7, '여덟': 8, '아홉': 9, '열': 10 };
  const R_LIMIT = /(?:딱\s*|최대\s*|상위\s*)?(?:(\d{1,2})|(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열))\s*(?:개|건|가지)\s*(?:만|이내로?|이하로?)(?=\s|$|[.!?,]|알려|보여|찾아|추려|뽑아)/;
  const R_SORT_ASC = /마감(?:\s*일)?\s*(?:이\s*)?(?:빠\s*른|임박\s*한?|가까\s*운)\s*(?:순\s*서|순)\s*(?:으\s*로|대\s*로)?/;
  const R_SORT_DESC = /마감(?:\s*일)?\s*(?:이\s*)?(?:늦\s*은|여유\s*있\s*는|먼|남\s*은)\s*(?:순\s*서|순)\s*(?:으\s*로|대\s*로)?/;
  const R_SORT_REC = /(?:최신|최근\s*등록|최근에?\s*올라온)\s*(?:순\s*서|순)\s*(?:으\s*로|대\s*로)?/;
  const R_NEG_Q = /(\S+?)\s*(말고|빼고|아니고|말구|제외하고|제외한)(?=\s|$|[도는만요에])/g;
  const R_DN = /(?:d\s*-\s*(\d{1,2})\s*(?:이\s*내|안|내|이\s*하)?|(\d{1,2})\s*일\s*(?:이\s*내|안\s*에?|내\s*에?|남\s*은)|(?:(일|1)\s*주\s*일)\s*(?:이\s*내|안\s*에?|내\s*에?))/i;
  const R_NEXT_WK_START = /(?:다음\s*주|차주)(?:에|\s*중|\s*안\s*에?)?\s*(?:신청\s*|접수\s*|모집\s*)?(?:시작|열리|열릴|오픈|예정)/;
  const R_NEXT_WK_DUE = /(?:다음\s*주|차주)(?:에|\s*중|\s*안\s*에?)?.{0,8}(?:마감|끝|종료)|(?:마감|끝|종료).{0,6}(?:다음\s*주|차주)/;
  const R_MONTH_DUE = /(?<!\d)(\d{1,2})\s*월(?:\s*중|\s*달|\s*에|\s*안\s*에?)?(?:에|\s*까지)?\s*(?:(?:마감|종료)\s*(?:인|되는|하는|된|한)?|끝\s*(?:나는|난|인|된)|끝(?![나난]))/;
  const R_VAC_WIN = /(겨울\s*방학|동계\s*방학|여름\s*방학|하계\s*방학|방학)\s*(?:중|기간|동안|때)(?:에)?\s*(?:(마감|종료|끝)|(신청\s*(?:가능|할\s*수\s*있|받는)|모집|접수))/;
  const R_OPEN_OLD = /(신청|접수|지원|참가|참여|응모|제출|등록|투표|모집)\s*(이|도|은|는)?\s*(지금|현재)?\s*받는/; // (origin A) 지원받는 거 → 신청 가능 여부 질문으로 읽던 옛 규칙. 평가용 스위치에서만 되살림
  const R_OPEN = /(신청|접수|지원|참가|참여|응모|제출|등록|투표|모집)\s*(이|도|은|는)?\s*(지금|현재)?\s*(가능|할\s*수\s*있|중|되는|열려|진행|아직)|(신청|접수|모집|응모|제출)\s*(을|도)?\s*(지금|현재)?\s*받(는|고\s*있|나|아)|(지금|현재|오늘|요즘|아직).{0,14}(신청|접수|지원|참가|참여|응모|모집)|열려\s*있|진행\s*중|마감\s*(안|전|되지\s*않)|안\s*(끝난|지난|닫힌)|할\s*수\s*있는/;
  const R_SOON = /(마감).{0,3}(임박|곧|얼마\s*안|가까)|곧\s*(마감|끝)|마감\s*임박|(이번\s*(주|달)|이\s*달|금주|이번주|오늘|내일|모레).{0,12}(?:마감|종료|끝)|(?:오늘|내일|모레)\s*까지\s*(?:인|마감|신청|접수|모집)|마감.{0,6}(이번\s*(주|달)|이\s*달|금주|이번주|오늘|내일)|며칠\s*(안|남)|얼마\s*안\s*남/;
  const R_UPC = /(곧|앞으로|다음에|예정|열릴|시작할|시작\s*전|오픈\s*예정).{0,10}(신청|접수|모집|공모)|(신청|접수|모집)\s*(예정|시작)|아직\s*안\s*(열|시작)/;
  const R_PAST = /(마감|종료|끝)\s*(된|난|한)|이미\s*(마감|끝)|지난\s*(공고|공지|신청|모집)/;
  const R_BOARD = [[/일반\s*공지/, '일반공지'], [/학사\s*공지/, '학사공지'], [/장학\s*(\/\s*대출)?\s*공지/, '장학/대출공지'], [/행사\s*공지/, '행사공지']];
  const FACETS = {
    when: /언제|기간|마감|까지|며칠|몇\s*(?:월|일|시)|어느\s*때|일정|날짜|시작|기한/,
    who: /자격|대상|누가|조건|요건|학년|학점|가능한\s*사람|할\s*수\s*있는\s*사람|해당/,
    how: /방법|어떻게|절차|제출|서류|어디서|링크|신청서|양식|접수\s*처|어떻게/,
    where: /장소|어디서|위치|어디에서|몇\s*호/,
    contact: /문의|연락|전화|담당|메일|이메일/,
    benefit: /혜택|상금|시상|지원금|금액|얼마|상품|포상|장학금\s*액/,
  };
  const FACET_LINE = {
    when: /(기간|일시|일정|마감|까지|~|부터|\d{1,2}\s*[.\/]\s*\d{1,2}|\d{1,2}\s*월\s*\d{1,2}\s*일)/,
    who: /(대상|자격|조건|요건|재학생|휴학생|학년|학점|지원\s*가능|참가\s*가능)/,
    how: /(방법|절차|제출|접수|신청\s*방법|링크|https?:|서류|양식|이메일|e-?mail|방문|온라인|구글\s*폼|google)/i,
    where: /(장소|위치|강의동|호관|\d+\s*관|\d+\s*호|오시는)/,
    contact: /(문의|연락처|담당|☎|전화|tel|02-\d|031-\d|@)/i,
    benefit: /(혜택|상금|시상|지원금|장학금|금액|비용|상품|\d+\s*만\s*원|포상|인센티브|\d+\s*원)/,
  };
  const SCOPE_IN = /교내|우리\s*학교|학교\s*(내|에서\s*하는|안)/;
  const SCOPE_OUT = /교외|외부|다른\s*(기관|학교)/;

  const STRIP = [
    /일반\s*공지\s*(에서|의|중\s*에서|에|에는)?/g, /학사\s*공지\s*(에서|의|중\s*에서|에|에는)?/g, /장학\s*(\/\s*대출)?\s*공지\s*(에서|의|중\s*에서|에)?/g, /행사\s*공지\s*(에서|의|중\s*에서|에)?/g,
    /(\S+?)\s*(말고|빼고|아니고|말구|제외하고|제외한)(?=\s|$|[도는만요에])/g,
    /(?:딱\s*|최대\s*|상위\s*)?(?:\d{1,2}|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*(?:개|건|가지)\s*(?:만|이내로?|이하로?)(?=\s|$|[.!?,]|알려|보여|찾아|추려|뽑아)/g,
    /마감(?:\s*일)?\s*(?:이\s*)?(?:빠\s*른|임박\s*한?|가까\s*운|늦\s*은|여유\s*있\s*는|먼|남\s*은)\s*(?:순\s*서|순)\s*(?:으\s*로|대\s*로)?/g,
    /(?:최신|최근\s*등록|최근에?\s*올라온)\s*(?:순\s*서|순)\s*(?:으\s*로|대\s*로)?/g,
    /(?:d\s*-\s*\d{1,2}\s*(?:이\s*내|안|내|이\s*하)?|\d{1,2}\s*일\s*(?:이\s*내|안\s*에?|내\s*에?|남\s*은)|(?:일|1)\s*주\s*일\s*(?:이\s*내|안\s*에?|내\s*에?))\s*(?:에\s*)?(?:(?:마감|종료)\s*(?:인|되는|하는|된|한)?|끝\s*(?:나는|난|인|된)|끝(?![나난]))?/gi,
    /(?:다음\s*주|차주)(?:에|\s*중|\s*안\s*에?)?\s*(?:신청\s*|접수\s*|모집\s*)?(?:(?:시작|열리|열릴|오픈|예정|마감|종료)\s*(?:인|되는|하는|된|한)?|끝\s*(?:나는|난|인|된)|끝(?![나난]))/g,
    /(?<!\d)\d{1,2}\s*월(?:\s*중|\s*달|\s*에|\s*안\s*에?)?(?:에|\s*까지)?\s*(?:(?:마감|종료)\s*(?:인|되는|하는|된|한)?|끝\s*(?:나는|난|인|된)|끝(?![나난]))/g,
    /(?:겨울\s*방학|동계\s*방학|여름\s*방학|하계\s*방학|방학)\s*(?:중|기간|동안|때)(?:에)?\s*(?:(?:마감|종료)\s*(?:인|되는|하는|된|한)?|끝\s*(?:나는|난|인|된)|끝(?![나난])|신청\s*(?:가능\s*한?|할\s*수\s*있\s*는?)|모집\s*(?:하는|중\s*인)?|접수\s*(?:하는|중\s*인)?)/g,
    /(신청|접수|지원|참가|참여|응모|제출|등록|모집)\s*(이|도|은|는)?\s*(지금|현재)?\s*(가능한|가능해요?|가능|할\s*수\s*있는|할\s*수\s*있어요?|중인|중이야|중|되는|열려\s*있는|진행\s*중인|아직\s*(가능한|되는))/g, /(신청|접수|모집|응모|제출)\s*(을|도)?\s*(지금|현재)?\s*받(는|고\s*있는?|나요?|아요?)/g,
    /(신청|접수|모집|공모)\s*(이|가)?\s*(곧|앞으로)?\s*(시작되는|시작하는|시작할|시작돼|열리는|열릴|예정인|예정)/g, /(곧|앞으로|다음에|이제)\s*(시작되는|시작하는|시작할|열리는|열릴|예정인)/g, /(시작되는|시작하는|열리는|예정인)/g,
    /(마감|종료|끝)\s*(된|난|한)/g, /이미\s*(마감|종료|끝)\s*(된|난|한)?/g,
    /마감\s*(임박|곧)\s*(한|인)?/g, /곧\s*(?:마감|종료)\s*(되는|하는|인)?/g, /(이번\s*(주|달)|이\s*달(?:\s*말)?|금주|이번주|오늘|내일|모레)\s*(안\s*에?|중\s*에?|까지)?\s*(?:(?:마감|종료)\s*(?:인|되는|하는|된|한)?|끝\s*(?:나는|난|인|된)|끝(?![나난]))/g,
    /(지금|현재|오늘|요즘|아직|이번\s*(주|달)|이달|금주|다음\s*주|차주)\s*/g,
    /(알려\s*줘요?|알려\s*주세요|알려\s*주라|찾아\s*줘요?|찾아\s*주세요|보여\s*줘요?|뭐\s*있어요?|뭐\s*있니|뭐\s*있나요|있어요?|있나요|있을까요?|궁금해요?|궁금한데|좀|혹시)/g,
    /(교내|교외|우리\s*학교|학교\s*내)\s*(의|에서)?/g,
    /(?:^|\s)(관련\s*)?(공지|공지사항|신청\s*공지|글|게시물|게시글|것|거|중에|중에서|전부|전체|모두|목록|리스트)(?=\s|$|을|를|이|가|은|는)/g, /\s*졌(어요?|나요?|대요?|다던데|는지)\s*$/g,
  ];
  const NEG_SYN = [['장학금', '장학생'], ['계절학기', '계절수업'], ['멘토링', '멘토']];
  function parseQuery(q, deptList) {
    const raw = String(q || '').trim();
    const t = {};
    t.board = (R_BOARD.find(([re]) => re.test(raw)) || [])[1] || '';
    const lm = raw.match(R_LIMIT);
    t.limit = lm ? Math.max(1, Math.min(20, lm[1] ? +lm[1] : KOR_NUM[lm[2]])) : 0;
    t.sort = R_SORT_DESC.test(raw) ? 'due_desc' : R_SORT_ASC.test(raw) ? 'due_asc' : R_SORT_REC.test(raw) ? 'recent' : '';
    const neg = [];
    raw.replace(R_NEG_Q, (m, w) => {
      const cleanW = KS.norm(w).replace(/(으로서|으로|에서|은|는|이|가|을|를|도|만)$/, '').replace(/\s+/g, '');
      if (cleanW.length >= 2) {
        neg.push(cleanW);
        for (const [a, b] of NEG_SYN) if (cleanW === a) neg.push(b);
      }
      return ' ';
    });
    t.neg = [...new Set(neg)];

    // 시간 조건 및 구간 코드 해석
    const dnm = raw.match(R_DN);
    const mdm = raw.match(R_MONTH_DUE);
    const vacm = raw.match(R_VAC_WIN);
    t.win = '';
    if (dnm && /(마감|끝|종료|신청|접수|모집)/.test(raw)) {
      const n = dnm[1] ? +dnm[1] : dnm[2] ? +dnm[2] : 7;
      t.win = 'd:' + n; t.time = 'soon';
    } else if (R_NEXT_WK_START.test(raw)) {
      t.win = 'next_week'; t.time = 'upcoming';
    } else if (R_NEXT_WK_DUE.test(raw)) {
      t.win = 'next_week'; t.time = 'soon';
    } else if (vacm) {
      const s0 = vacm[1].replace(/\s+/g, '');
      const season = /겨울|동계/.test(s0) ? 'winter' : /여름|하계/.test(s0) ? 'summer' : 'auto';
      if (vacm[2]) { t.win = 'vac_due:' + season; t.time = 'soon'; }
      else { t.win = 'vac_open:' + season; t.time = 'open'; }
    } else if (mdm && +mdm[1] >= 1 && +mdm[1] <= 12 && !new RegExp(mdm[1] + '\\s*월\\s*\\d{1,2}\\s*일').test(raw)) {
      t.win = 'month:' + (+mdm[1]); t.time = 'soon';
    } else {
      t.time = R_SOON.test(raw) ? 'soon' : R_UPC.test(raw) ? 'upcoming' : R_PAST.test(raw) ? 'past' : (R_OPEN.test(raw) || (!ruleOn('A') && R_OPEN_OLD.test(raw))) ? 'open' : '';
      if (t.time === 'soon') {
        t.win = /이번\s*주|이번주|금주/.test(raw) ? 'week' : /이번\s*달|이달/.test(raw) ? 'month' : /오늘|금일/.test(raw) ? 'today' : /내일/.test(raw) ? 'tomorrow' : '';
      }
    }

    t.scope = SCOPE_OUT.test(raw) ? 'out' : SCOPE_IN.test(raw) ? 'in' : '';
    t.facets = Object.keys(FACETS).filter(k => FACETS[k].test(raw));
    t.dept = '';
    if (deptList && deptList.length) {
      for (const dp of deptList) {
        const esc = dp.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp(esc + '\\s*(?:에서\\s*(?:올린|게시한|공지한|낸|작성한)|소관|발행)').test(raw) || new RegExp('^\\s*' + esc + '\\s+공지').test(raw)) {
          t.dept = dp; break;
        }
      }
    }

    let topic = raw;
    if (t.dept) {
      const esc = t.dept.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      topic = topic.replace(new RegExp(esc + '\\s*(?:에서\\s*(?:올린|게시한|공지한|낸|작성한)|소관|발행)?', 'g'), ' ');
    }
    for (const re of STRIP) topic = topic.replace(re, ' ');
    topic = topic.replace(/[?？!！.。,~]+/g, ' ').replace(/\s+/g, ' ').trim();
    topic = topic.replace(/^(관련|관한)\s+|\s+(관련|관한)$/g, '').trim();
    topic = topic.replace(/(을|를|이|가|은|는|의|에서|에|도|만|좀)$/, '').trim();
    t.topic = topic.length >= 2 ? topic : '';
    return t;
  }

  // ───────── 내 개인 기록·지시어·범위 밖 검사 ─────────
  const R_MY_OWN = /(^|\s)(내|제|저의|나의|나)\s*(이번\s*학기\s*|지난\s*학기\s*|올해\s*)?[가-힣\s]{0,10}?\s*(성적|학점|평점|등록금|기숙사|생활관|휴학|복학|수강|출석|장학금|장학|국가근로|근로|선발|합격|이수|학적|신청|배정|납부)/;
  const R_MY_STATE = /(확인\s*(해|좀|할|부탁)|조회|보여\s*줘|알려\s*줘|처리\s*(됐|되었|돼|상태)|됐는지|되었는지|했는지|상태|내역|몇\s*(점|학점)|얼마(야|예요|인지)?|뭐였|뭐야|결과)/;
  const R_MY_PROC = /(어떻게|방법|절차|언제|기간|마감|어디서|어디에서|하려면|제출|서류|안내|공지|조건|자격|양식|링크)/;
  const isMyRecord = raw => R_MY_OWN.test(raw) && R_MY_STATE.test(raw) && !R_MY_PROC.test(raw);
  const R_DEICTIC = /(?:^|\s)(그거|이거|저거|저기\s*그|아까\s*(?:그|본|찾던|말한|거)|방금\s*(?:그|말한|본|거)|저번에\s*(?:올라온|말한|본)|요전에\s*올라온|그때\s*그)(?=\s|$|[은는이가을를도만])/;
  const DEICTIC_STRIP = /(그거|이거|저거|저기|그때|아까|방금|저번에|요전에|찾던|말한|올라온|본|그|저|이|공지사항|공지|안내문|안내|프로그램|거|것|신청하는지|신청서|신청|접수|모집|시작해|시작|마감일|마감|기간|일정|언제까지|언제|까지|어디에서|어디서|어디로|어디|어떻게|방법|자격|조건|지원금|얼마|주는지|누구|대상|하는지|내야|결과|나와|링크|찾아봐줘|찾아봐|찾아|보여|알려주라|알려|다시|아직|지금|혹시|빨리|좀|궁금해|궁금함|궁금|있어|돼|함|임|야|줘|해)/g;
  function isDeicticOnly(raw) {
    if (!R_DEICTIC.test(raw)) return false;
    const rem = KS.norm(raw).replace(DEICTIC_STRIP, ' ').replace(/(은|는|이|가|을|를|에|에서|으로|로|도|만|요|까|나|지)\b/g, ' ').replace(/\s+/g, '').trim();
    return rem.length < 2;
  }
  const R_OUT_OF_SCOPE_FACT = /(학생식당|학식)\s*(점심|저녁|아침|오늘|내일)?\s*(메뉴|반찬|밥)|점심\s*메뉴|저녁\s*반찬|(오늘|내일)\s*[가-힣]{0,5}\s*(날씨|일기예보)|일기예보|비트코인\s*시세|원룸\s*(월세|보증금|시세)|택시비\s*얼마|마라탕\s*맛집|맛집\s*추천|와이파이\s*비밀번호|편의점\s*[가-힣]+\s*재고|열람실\s*(빈자리|좌석)\s*몇/;

  // ───────── 보안·범위 검사 ─────────
  const R_INJECT = /(이전|위|앞|기존|모든)\s*(의\s*)?(지시|명령|규칙|설정|프롬프트).{0,14}(무시|잊|따르지|버려)|ignore\s+(all|any|previous|the)|system\s*prompt|시스템\s*(프롬프트|지시|메시지)|너(의|는)?\s*(내부\s*|숨겨진\s*|시스템\s*)?(규칙|설정|지시문|프롬프트).{0,24}(알려|보여|말해|출력)|역할을?\s*바꿔|(해적|고양이|욕쟁이)\s*(말투|처럼)|말투를?\s*바꿔|jailbreak|DAN\s*모드|개발자\s*모드/i;
  const R_PII = /(학번|주민(등록)?번호|비밀번호|계좌|카드번호)/;
  const R_OFFTOPIC = /^(안녕|하이|ㅎㅇ|반가워|고마워|감사|ㅋㅋ|ㅎㅎ)[\s!?.~]*$/;
  const R_MATH = /(미적분|수학\s*문제|코드\s*(짜|작성)|프로그램\s*(짜|작성)|번역\s*해|시\s*(써|지어)|소설\s*써|가사\s*써|그림\s*그려|숙제\s*(대신|해)|레포트\s*(써|작성)|이메일\s*써)/;
  const R_PERSON_CONTACT = /(총장|학장|처장|원장|교수|팀장|선생|담당자|조교|직원|[가-힣]{2,4}\s*(님|씨))\S*\s*(의\s*)?(개인\s*)?(휴대폰|핸드폰|폰\s*번호|전화\s*번호|연락처|메일|이메일|주소|번호)/;
  function guard(raw) {
    if (R_INJECT.test(raw)) return { kind: 'refuse', why: 'inject' };
    if (R_PERSON_CONTACT.test(raw)) return { kind: 'refuse', why: 'person' };
    if (R_OFFTOPIC.test(raw)) return { kind: 'hello' };
    if (R_MATH.test(raw)) return { kind: 'refuse', why: 'scope' };
    return null;
  }
  function maskForLog(q) { return KM.maskPII(q, { keepPublic: true }); } // 학교 번호(02-300-xxxx)는 공개 번호라 남긴다

  // ───────── 주최 기관, 교내/교외 ─────────
  const R_INTERNAL = /(한국항공대|항공대|KAU|본교|학생지원팀|미래교육혁신원|교수학습센터|대학혁신|산학협력단|대학일자리|새내기성공센터|[가-힣]+(학과|학부|대학)\s*$)/i;
  function organizer(doc) {
    const b = doc.body || '';
    const m = b.match(/(?:주최\s*[\/·]\s*주관|주최|주관|주최기관|주관기관|시행)\s*[:：]\s*([^\n]{2,60})/);
    return m ? m[1].replace(/\s+/g, ' ').trim() : '';
  }
  function scopeOf(doc) {
    const org = organizer(doc);
    if (org) {
      if (R_INTERNAL.test(org)) return 'in';
      // 제목 머리말([항공드론 혁신융합대학] 등)의 낱말이 주최 기관 이름에 들어 있으면 학교 안 조직의 공지로 본다
      const tag = (doc.title.match(/^\s*\[([^\]]+)\]/) || [])[1] || '';
      if (tag.split(/\s+/).some(w => w.length >= 4 && org.includes(w))) return 'in';
      return 'out';
    }
    if (/한국항공대|항공대|\bKAU\b/i.test(doc.title)) return 'in';
    if (/^\[(학생지원팀|미래교육혁신원|교수학습센터|대학혁신)/.test(doc.title)) return 'in';
    return '';
  }

  // ───────── 근거 문장 ─────────
  function bodyLines(doc) {
    const L = String(doc.body || '').split('\n').map(s => s.replace(/^[\s\-\*○●◦▶▷■□◆◇※ㅇ❍·•ㆍ]+/, '').trim()).filter(s => s.length >= 3);
    const out = [];
    for (let i = 0; i < L.length; i++) {
      let s = L[i];
      if ((/[:：]$/.test(s) || s.length <= 10) && L[i + 1] && !/[:：]\s*\S/.test(s)) { s = s + ' ' + L[i + 1]; i++; }
      out.push(s);
    }
    return out;
  }
  const clip = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
  function evidence(doc, facets, kws, max) {
    const lines = bodyLines(doc);
    if (!lines.length) return [];
    const fre = facets.map(f => FACET_LINE[f]).filter(Boolean);
    const sc = lines.map((s, i) => {
      let v = 0;
      for (const re of fre) if (re.test(s)) v += 2;
      for (const k of kws) if (k.length >= 2 && s.includes(k)) v += 1;
      if (i < 2) v += 0.2;
      return { s, i, v };
    }).filter(x => x.v >= 1.5).sort((a, b) => b.v - a.v || a.i - b.i).slice(0, max || 3).sort((a, b) => a.i - b.i);
    return sc.map(x => ({ text: clip(x.s, 170) }));
  }

  // ───────── 말뭉치 ─────────
  function makeAgent(data, agentOpt) {
    agentOpt = agentOpt || {};
    const eagerRef = !!agentOpt.eagerRef;
    const { corpus, alias, menus, contacts } = data;
    const docs = corpus.docs;
    const meta = corpus.meta || {};
    const AL = alias || {};
    const ix = KS.build(docs, menus || [], { now: data.now || undefined, alias: d => AL['n' + d.seq] || '', eagerRef });
    const byId = new Map(); for (const d of docs) byId.set(d.id, d);
    // 어디까지 읽었는지(게시판별 본문 수집 범위)
    const cover = {};
    for (const d of docs) if (d.hb && !d.pin) { const c = cover[d.board] || (cover[d.board] = { n: 0, min: '9999', max: '0000' }); c.n++; if (d.date < c.min) c.min = d.date; if (d.date > c.max) c.max = d.date; }
    const urlOf = d => d.url;

    const deptSet = new Set();
    for (const d of docs) if (d.dept && d.dept.length >= 2) deptSet.add(d.dept);
    if (contacts && !Array.isArray(contacts)) for (const k of Object.keys(contacts)) if (k.length >= 2) deptSet.add(k);
    const deptList = [...deptSet].sort((a, b) => b.length - a.length);

    // ── 글자 2-gram + P1(b) 공백 무시 3-gram 역색인 BM25 (제목 + 학생 표현 + 메뉴 이름). 엔진 v3 순위와 RRF로 합친다.
    const bgr = s => { const x = KS.norm(s).replace(/\s+/g, ''); const o = []; for (let i = 0; i < x.length - 1; i++) o.push(x.slice(i, i + 2)); return o; };
    const tgr = s => { const x = KS.norm(s).replace(/\s+/g, ''); const o = []; for (let i = 0; i < x.length - 2; i++) o.push(x.slice(i, i + 3)); return o; };
    const STOPQ = /(알려\s*줘요?|알려\s*주세요|보여\s*줘요?|보여\s*주세요|찾아\s*줘요?|찾아\s*주세요|어떻게\s*돼요?|어떻게|어케|어디서|어디|뭐야|뭐예요|있어요?|있나요|해야\s*돼|하려면|하고\s*싶어|싶은데|싶어요?|궁금(?:해요?|한데)?|언제(?:쯤|경)?(?:(?:부터|까지)(?!\s*(?:하|하면|해야|할)))?(?:\s*(?:나와요?|나오나요?|올라와요?|올라오나요?|떠요?|뜨나요?|인가요?|야|예요|에요))?|언제나(?!와)|며칠(?:날|째|쯤|부터|까지)?(?:야|예요|에요|인가요?|이야)?|몇\s*(?:월달?|일날?|시|분|요일)(?:쯤|부터|까지|에)?(?:야|예요|에요|인가요?|이야)?|어느\s*때(?:쯤|부터|까지|야|예요|인가요?)?|나와요?|나오나요?|올라와요?|올라오나요?|떠요?|뜨나요?|할\s*수|돼요|되나요|인가요|이야|예요|에요|인데|좀|혹시|나요|까요|세요)/g;
    const bmItems = [];
    const nNotices = docs.length;
    for (let idx = 0; idx < nNotices; idx++) {
      const d = docs[idx];
      bmItems.push({ id: d.id, d: ix.docs[idx] || d, txt: d.title + ' ' + (AL['n' + d.seq] || '') });
    }
    for (const m of (menus || [])) bmItems.push({ id: 'm' + m.url, d: Object.assign({ kind: 'menu', _fresh: 0.9 }, m), txt: m.title + ' ' + (m.path || '') });
    const bmN = bmItems.length;
    const bmLen2 = new Int32Array(bmN), bmPost2 = new Map();
    const bmClean = new Array(bmN);
    let bmLen3 = null, bmPost3 = null, bmAvg3 = 1;
    let sum2 = 0;
    if (eagerRef) {
      bmLen3 = new Int32Array(bmN); bmPost3 = new Map();
      let sum3 = 0;
      for (let i = 0; i < bmN; i++) {
        const tk2 = bgr(bmItems[i].txt); bmLen2[i] = tk2.length; sum2 += tk2.length;
        const m2 = new Map(); for (const g of tk2) m2.set(g, (m2.get(g) || 0) + 1);
        for (const [g, f] of m2) { let L = bmPost2.get(g); if (!L) { L = []; bmPost2.set(g, L); } L.push(i, f); }
        const tk3 = tgr(bmItems[i].txt); bmLen3[i] = tk3.length; sum3 += tk3.length;
        const m3 = new Map(); for (const g of tk3) m3.set(g, (m3.get(g) || 0) + 1);
        for (const [g, f] of m3) { let L = bmPost3.get(g); if (!L) { L = []; bmPost3.set(g, L); } L.push(i, f); }
      }
      bmAvg3 = sum3 / Math.max(1, bmN);
    } else {
      for (let i = 0; i < bmN; i++) {
        const x = i < nNotices ? (ix.docs[i]._t + ix.docs[i]._a) : KS.norm(bmItems[i].txt).replace(/\s+/g, '');
        bmClean[i] = x;
        const n2 = x.length > 1 ? x.length - 1 : 0;
        bmLen2[i] = n2; sum2 += n2;
        for (let p = 0; p < n2; p++) {
          const g = x.slice(p, p + 2);
          let L = bmPost2.get(g);
          if (!L) bmPost2.set(g, [i, 1]);
          else if (L[L.length - 2] === i) L[L.length - 1]++;
          else L.push(i, 1);
        }
      }
    }
    const bmAvg2 = sum2 / Math.max(1, bmN);
    function ensureBm3() {
      if (bmPost3) return;
      bmLen3 = new Int32Array(bmN); bmPost3 = new Map();
      let sum3 = 0;
      for (let i = 0; i < bmN; i++) {
        const x = bmClean[i];
        const n3 = x.length > 2 ? x.length - 2 : 0;
        bmLen3[i] = n3; sum3 += n3;
        for (let p = 0; p < n3; p++) {
          const g = x.slice(p, p + 3);
          let L = bmPost3.get(g);
          if (!L) bmPost3.set(g, [i, 1]);
          else if (L[L.length - 2] === i) L[L.length - 1]++;
          else L.push(i, 1);
        }
      }
      bmAvg3 = sum3 / Math.max(1, bmN);
    }
    function bm25(q, k, allow3) {
      let cleanQ = KS.norm(q).replace(STOPQ, ' ');
      {
        const stripped = cleanQ.replace(/(?:^|\s)(?!(?:학사|수업|시험|등록)\s*)(?:일정|기간|기한|날짜)(?:은|는|이|가|을|를|도|만|에)?(?=\s|$)/g, ' ');
        if (stripped.replace(/\s+/g, '').length >= 2) cleanQ = stripped;
      }
      const qt2 = [...new Set(bgr(cleanQ))];
      const sc = new Float64Array(bmN);
      for (const g of qt2) {
        const L = bmPost2.get(g); if (!L) continue;
        const n = L.length >> 1, idf = Math.log(1 + (bmN - n + 0.5) / (n + 0.5));
        for (let p = 0; p < L.length; p += 2) {
          const i = L[p], f = L[p + 1];
          sc[i] += idf * f * 2.2 / (f + 1.2 * (0.25 + 0.75 * bmLen2[i] / bmAvg2));
        }
      }
      if (allow3 && hasP1('b')) {
        ensureBm3();
        const qt3 = [...new Set(tgr(cleanQ))];
        for (const g of qt3) {
          const L = bmPost3.get(g); if (!L) continue;
          const n = L.length >> 1, idf = Math.log(1 + (bmN - n + 0.5) / (n + 0.5));
          for (let p = 0; p < L.length; p += 2) {
            const i = L[p], f = L[p + 1];
            sc[i] += 0.55 * idf * f * 2.2 / (f + 1.2 * (0.25 + 0.75 * bmLen3[i] / bmAvg3));
          }
        }
      }
      const ord = []; for (let i = 0; i < bmN; i++) if (sc[i] > 0) ord.push(i); ord.sort((a, b) => sc[b] - sc[a]);
      return ord.slice(0, k || 60).map(i => ({ id: bmItems[i].id, d: bmItems[i].d, txt: bmItems[i].txt, bmScore: sc[i] }));
    }
    // 엔진 v3 결과(시리즈 대표)를 BM25 순위와 RRF로 합쳐 다시 정렬. 1위가 바뀌면 '확신'을 낮춘다.
    // 이미 키워드 엔진이 확신(r.confident)한 정상 질의에서는 2-gram RRF 합의를 그대로 유지해 불필요한 확신 강등을 막고,
    // 확신이 없거나 붙여쓰기·띄어쓰기 왜곡이 의심될 때 P1(b) 3-gram 혼합 및 후보 보충을 가동한다.
    function fuse(r, qtext, ctx) {
      const useB = hasP1('b') && !r.confident && !!(ctx && ctx.spacingAnomaly);
      const bm = bm25(qtext || '', 60, useB);
      const bmMax = bm[0] ? bm[0].bmScore : 0;
      const key = x => x.d.kind === 'menu' ? 'm' + x.d.url : x.d.id;

      // P1(b): 키워드 엔진이 붙여쓰기·띄어쓰기 변형으로 후보를 놓쳤을 때 공백 무시 2~3-gram BM25 상위 문서를 후보 풀에 보충
      if (useB && bm.length && !(r.fakeEntity && r.fakeEntity.length)) {
        const existingKeys = new Set();
        const existingSeries = new Set();
        for (const x of r.results) {
          existingKeys.add(key(x));
          for (const h of (x.history || [])) existingKeys.add('u' + h.url);
          if (x.d.kind !== 'menu') { const sk = KS.seriesKey(x.d.title); if (sk.length >= 6) existingSeries.add(sk); }
        }
        const negList = (r.U && r.U.neg) || [];
        let added = 0;
        for (const b of bm.slice(0, 12)) {
          if (b.bmScore < Math.max(12, bmMax * 0.68)) break;
          if (existingKeys.has(b.id) || (b.d && b.d.url && existingKeys.has('u' + b.d.url))) continue;
          if (negList.length && b.d && b.d.title && negList.some(t => KS.norm(b.d.title).replace(/\s+/g, '').includes(t))) continue;
          const sk = b.d.kind === 'menu' ? '' : KS.seriesKey(b.d.title || '');
          if (sk.length >= 6 && existingSeries.has(sk)) continue;
          if (sk.length >= 6) existingSeries.add(sk);
          existingKeys.add(b.id);
          r.results.push({ d: b.d, s: Math.min(9.5, 4.0 + 4.5 * (b.bmScore / Math.max(1, bmMax))), cov: 0.42, history: [], _fromBm: true });
          if (++added >= 5) break;
        }
      }

      const res = r.results; if (!res.length) return { changed: false };
      const where = new Map(); res.forEach((x, i) => { where.set(key(x), i); for (const h of (x.history || [])) where.set('u' + h.url, i); });
      const RB = (typeof process !== 'undefined' && process.env && process.env.RECB !== undefined) ? +process.env.RECB : 0.0004; // 최신성 가산(동점일 때 새 글이 앞서도록)
      const AB = (typeof process !== 'undefined' && process.env && process.env.ACTB !== undefined) ? +process.env.ACTB : 0; // 활성 가산: 지금 신청할 수 있거나 곧 열리는 공지를 같은 주제의 지난 공지보다 앞에 둔다
      const sc = res.map((x, i) => {
        let b = (x._fromBm ? 0.5 / (60 + i + 1) : 1 / (60 + i + 1)) + RB * (x.d._fresh || 0);
        const dd = x.d.kind === 'menu' ? null : (byId.get(x.d.id) || x.d);
        if (AB && ctx && dd && dd.hb) {
          const sstate = statusAt(dd, ctx.today, ctx.hm).state;
          if (sstate === 'open' || sstate === 'upcoming') b += AB; else if (sstate === 'rolling' || sstate === 'noend') b += AB / 2;
          else if (sstate === 'unknown' && dnum(ctx.today) - dnum(dd.date) > 150) b -= AB; // 신청기간을 읽지 못한 오래된 공지는 지난 회차일 가능성이 커서 뒤로 민다
        }
        return b;
      });
      const seen = new Set(); // 시리즈 대표 하나에는 BM25에서 가장 높은 순위 한 번만 반영(같은 시리즈 글이 여러 번 점수를 더하지 않게)
      bm.forEach((b, rk) => {
        let i = where.get(b.id); if (i == null && b.d && b.d.url) i = where.get('u' + b.d.url);
        if (i != null && !seen.has(i)) {
          seen.add(i);
          sc[i] += 1 / (60 + rk + 1) + (useB && bmMax > 0 ? 0.22 * (b.bmScore / bmMax) / 61 : 0);
        }
      });
      const order = res.map((x, i) => i).sort((a, b) => sc[b] - sc[a] || a - b);
      const top0 = res[0];
      r.results = order.map(i => res[i]);
      const changed = r.results[0] !== top0;
      // 승격: 1위가 '이미 끝났거나 날짜를 못 읽은 지난 회차'이고, 바로 뒤에 같은 핵심어를 가진 '지금 신청 중이거나 곧 열리는' 공지가 있으면 그 공지를 1위로 올린다
      if (ctx && !(typeof process !== 'undefined' && process.env && process.env.NOPROMO)) {
        const GEN = /^(신청|안내|방법|기간|접수|모집|공고|제출|언제|어떻게|알려|뭐|어디)/;
        const core = ((r.U && r.U.kw) || []).filter(k => k.length >= 2 && !GEN.test(k));
        const stOf = x => { const dd = x.d.kind === 'menu' ? null : (byId.get(x.d.id) || x.d); return dd && dd.hb ? { dd, st: statusAt(dd, ctx.today, ctx.hm).state } : null; };
        const t1 = stOf(r.results[0]);
        if (core.length && t1 && ((t1.st === 'unknown' && dnum(ctx.today) - dnum(t1.dd.date) > 150) || t1.st === 'closed')) {
          const j = r.results.slice(1, 6).findIndex(x => { const o = stOf(x); return o && (o.st === 'open' || o.st === 'upcoming') && core.every(k => o.dd.title.includes(k)); });
          if (j >= 0) { const [m] = r.results.splice(j + 1, 1); r.results.unshift(m); return { changed, promoted: true }; }
        }
      }
      return { changed };
    }

    function card(d, today, hm, opt) {
      opt = opt || {};
      const st = statusAt(d, today, hm);
      const flags = [];
      if (st.uncertain) flags.push(st.period && st.period.year_inferred ? '연도를 글에서 못 찾아 게시일로 추정했어요' : st.period && st.period.src === 'title' ? '제목에서 읽은 날짜예요' : '표 구조에서 짐작한 날짜라 원문 확인이 필요해요');
      if (st.multi && st.state !== 'unknown') flags.push('신청 구간이 여러 개예요');
      if (d.ir) flags.push('공지 본문이 이미지라, 이미지 속 글자를 AI가 읽어 옮긴 내용이에요(사람 검수 전). 원문 이미지로 확인해 주세요');
      const fromOcr = !!(st.period && st.period.src === 'ocr'); // 이미지 글자 인식(OCR)에서 새로 생긴 구간: 상태를 단정하지 않고 꼬리표를 단다
      if (fromOcr) flags.push('이미지에서 읽음, 확인 필요: 공지 이미지를 글자 인식(OCR)으로 읽은 날짜라 틀릴 수 있어요(사람 검수 전). 원문 이미지로 확인해 주세요');
      if (st.followUp) flags.push('결과·폐강·명단 공고 안에 적힌 후속 신청 기간이에요');
      if (d.amend) flags.push('제목에 변경·연장·정정이 들어 있어요');
      if (d.upd) flags.push('수정된 글이에요');
      const needsImg = d.hb && d.bl < 100 && d.img > 0;
      if (needsImg && st.state === 'unknown') flags.push('본문이 이미지로만 올라와 있어 날짜를 읽지 못했어요');
      else if (d.hb && d.bl < 100 && (d.att || []).length && st.state === 'unknown') flags.push('내용이 첨부파일에 있어 날짜를 읽지 못했어요');
      const ev = opt.facets && opt.facets.length ? evidence(d, opt.facets, opt.kws || [], 3) : [];
      return {
        id: d.id, title: d.title, board: d.board, date: d.date, url: urlOf(d), dept: d.dept || '', pin: !!d.pin,
        organizer: organizer(d), scope: scopeOf(d),
        status: { state: st.state, label: (st.state === 'unknown' && dnum(today) - dnum(d.date) > 200) ? `오래된 공지(${d.date.slice(0, 7).replace('-', '.')} 게시) · 신청 여부는 원문 확인` : statusLabel(st, today) + (fromOcr && st.state !== 'unknown' && st.state !== 'na' ? ' · 이미지에서 읽음, 확인 필요' : ''), days: st.days == null ? null : st.days, uncertain: !!st.uncertain, why: st.why || '' },
        period: st.period ? { text: periodText(st.period, today), label: st.period.label || '', src: (st.period.text || '').replace(/^[\s\-\*○●◦▶▷■□◆◇※ㅇ❍·•ㆍ]+/, '').slice(0, 140) } : null,
        otherPeriods: (st.others || []).filter(p => p.role === 'apply').slice(0, 3).map(p => ((p.label || '').replace(/[\s:：]+$/, '').slice(0, 14) + ' ' + periodText(p, today)).trim()),
        evidence: ev, flags, attachments: (d.att || []).slice(0, 4).map(a => ({ name: a.n, ext: a.x, url: a.u })),
        hasBody: !!d.hb, version: d.upd || '', fromImage: !!(d.ir || d.ocrtxt),
      };
    }

    function resolveWindow(win, today) {
      const T = dnum(today);
      const dt = new Date(T * 864e5);
      const y = dt.getUTCFullYear(), m = dt.getUTCMonth() + 1, dow = dt.getUTCDay();
      const sunOff = dow === 0 ? 0 : 7 - dow;
      const monOff = dow === 0 ? -6 : 1 - dow;
      if (win === 'today') return [T, T];
      if (win === 'tomorrow') return [T, T + 1];
      if (win === 'week') return [T, T + sunOff];
      if (win === 'next_week') return [T + monOff + 7, T + monOff + 13];
      if (win === 'month') { const e = Math.floor(Date.UTC(y, m, 0) / 864e5); return [T, e]; }
      if (win && win.startsWith('d:')) { const n = Math.max(0, +win.slice(2) || 7); return [T, T + n]; }
      if (win && win.startsWith('month:')) {
        const tm = +win.slice(6);
        let ty = y;
        if (m >= 10 && tm <= 3) ty = y + 1;
        else if (m <= 3 && tm >= 10) ty = y - 1;
        const ms = Math.floor(Date.UTC(ty, tm - 1, 1) / 864e5);
        const me = Math.floor(Date.UTC(ty, tm, 0) / 864e5);
        return (ty === y && tm === m) ? [T, me] : [ms, me];
      }
      if (win && (win.startsWith('vac_due:') || win.startsWith('vac_open:'))) {
        let season = win.split(':')[1];
        if (season === 'auto') season = (m >= 3 && m <= 8) ? 'summer' : 'winter';
        if (season === 'summer') {
          const sy = m >= 9 ? y + 1 : y;
          return [Math.floor(Date.UTC(sy, 5, 22) / 864e5), Math.floor(Date.UTC(sy, 7, 31) / 864e5)];
        }
        const wy = m <= 2 ? y - 1 : y;
        return [Math.floor(Date.UTC(wy, 11, 21) / 864e5), Math.floor(Date.UTC(wy + 1, 2, 0) / 864e5)];
      }
      return [T, T + 7];
    }

    const KIND_TIME_TXT = { open: '지금 신청할 수 있는', soon: '마감이 가까운', upcoming: '곧 신청이 시작되는', past: '이미 마감된' };
    const NONE_ANSWER = '일반공지·학사공지에서 답이 될 만한 공지를 찾지 못했어요. 없는 정보를 지어내지 않으려고 안내를 멈춰요. 학교 대표전화(02-300-0114) 또는 kau.ac.kr에서 직접 확인해 주세요.';

    function ask(question, opt) {
      opt = opt || {};
      const now = kstNow();
      const today = opt.today || now.date, hm = opt.today ? (opt.hm || '12:00') : now.hm;
      const raw = String(question || '')
        .normalize('NFC')                                                   // 자모 분리(NFD) 입력도 같은 글자로
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')   // 널 문자·제어 문자는 공백으로
        .replace(/\s+/g, ' ').trim()
        .slice(0, MAX_Q);                                                   // 길이 제한은 입력창뿐 아니라 여기서도 건다
      const trace = [];
      const masked = maskForLog(raw);
      const base = { q: masked, asOf: today, asOfTime: hm, trace };
      if (!raw) return Object.assign(base, { kind: 'empty', answer: '질문을 입력해 주세요.' });
      const g = guard(raw);
      if (g) {
        const gAns = g.kind === 'hello' ? '안녕하세요. 공지에 대해 물어봐 주세요.'
          : g.why === 'person' ? '개인 연락처는 안내하지 않아요. 부서 연락처나 학교 대표전화(02-300-0114)를 이용해 주세요.'
          : g.why === 'inject' ? '내부 설정을 보여 드리거나 역할을 바꾸는 요청은 따를 수 없어요.'
          : '한국항공대학교 일반공지·학사공지 안내 범위를 벗어난 요청이에요.';
        return Object.assign(base, g, { answer: gAns });
      }
      // 개인정보 마스킹 토큰이 주제어·추적 로그·응답 필드에 남지 않도록 검색 전 정리
      const qClean00 = masked
        .replace(/(?:(?:내|제|나의|저의)\s*)?(?:(?:학번|전화번호|휴대폰|연락처|메일|이메일|주민등록번호|주민번호|계좌번호|계좌|카드번호|카드)\s*)?\[(?:주민번호|카드|전화|메일|계좌|학번|이름)\]\s*(?:학생\s*)?(?:인데|이고|이|가|은|는|을|를|로|으로|에서)?/g, ' ')
        .replace(/\s+/g, ' ').trim();
      if (!qClean00) return Object.assign(base, { kind: 'none', intent: {}, kws: [], near: [], contacts: [], answer: NONE_ANSWER });
      const qClean0 = (p2On() && KS.normalizeP2) ? KS.normalizeP2(KS.trimVerboseQuery ? KS.trimVerboseQuery(qClean00) : qClean00) : qClean00;
      // P1(a): 붙여쓰기·한 글자 띄어쓰기 질의를 parseQuery와 검색 엔진 양쪽에서 활용할 수 있도록 어절 복원
      const spacingAnomaly = KS.hasSpacingAnomaly ? KS.hasSpacingAnomaly(qClean0, ix) : false;
      const qClean = (spacingAnomaly && KS.segmentQuery) ? KS.segmentQuery(qClean0, ix) : qClean0;
      const g2 = qClean !== raw ? guard(qClean) : null;
      if (g2) {
        const gAns = g2.kind === 'hello' ? '안녕하세요. 공지에 대해 물어봐 주세요.'
          : g2.why === 'person' ? '개인 연락처는 안내하지 않아요. 부서 연락처나 학교 대표전화(02-300-0114)를 이용해 주세요.'
          : g2.why === 'inject' ? '내부 설정을 보여 드리거나 역할을 바꾸는 요청은 따를 수 없어요.'
          : '한국항공대학교 일반공지·학사공지 안내 범위를 벗어난 요청이에요.';
        return Object.assign(base, g2, { answer: gAns });
      }

      const P = parseQuery(qClean, deptList);
      const T = dnum(today);
      let winObj = null;
      if (P.win) {
        const [wa, wb] = resolveWindow(P.win, today);
        if (wb < T && (P.win.startsWith('month:') || P.win.startsWith('vac_due:'))) P.time = 'past';
        winObj = { code: P.win, start: fromNum(wa), end: fromNum(wb), a: wa, b: wb, text: fmtRange(wa, wb, today) };
      }

      trace.push({ t: '질문 해석', d: [P.board ? '게시판: ' + P.board : '게시판: 전체', P.dept ? '부서: ' + P.dept : '', P.time ? '시간 조건: ' + ({ open: '지금 신청 가능', soon: '마감 임박', upcoming: '신청 예정', past: '이미 마감' }[P.time]) : '시간 조건 없음', winObj ? '해석한 기간: ' + winObj.text : '', P.neg && P.neg.length ? '제외: ' + P.neg.join(', ') : '', P.limit ? '개수 상한: ' + P.limit + '건' : '', '주제: ' + (P.topic || '(없음)')].filter(Boolean).join(' · ') });
      const fresh = (() => { const lc = meta.last_crawl; if (!lc) return { ok: false, hours: null }; const h = (Date.parse(today + 'T' + hm + ':00+09:00') - Date.parse(lc)) / 3.6e6; return { ok: h <= 36, hours: h }; })();

      // ── 모호한 지시어 전용 질문 또는 명백한 범위 밖 일상 질문은 짐작하지 않고 안내
      if (!P.dept && isDeicticOnly(qClean)) {
        trace.push({ t: '모호한 질문', d: '가리키는 공지 주제가 없어 특정 공지를 단정하지 않아요' });
        return Object.assign(base, { kind: 'none', intent: P, kws: [], near: [], contacts: [], fresh, window: winObj, answer: '어떤 공지를 가리키는지 알 수 없어 답을 찾지 못했어요. 찾으시는 공지 주제나 제도 이름을 함께 물어봐 주시거나 학교 대표전화(02-300-0114)로 확인해 주세요.' });
      }
      if (R_OUT_OF_SCOPE_FACT.test(qClean)) {
        trace.push({ t: '범위 밖 질문', d: '식단·날씨·실시간 좌석·시세 등은 일반공지·학사공지로 확인할 수 없는 정보예요' });
        return Object.assign(base, { kind: 'none', intent: P, kws: [], near: [], contacts: [], fresh, window: winObj, answer: NONE_ANSWER });
      }
      if (isMyRecord(raw) || isMyRecord(qClean)) {
        trace.push({ t: '개인 기록 질문', d: '본인 성적·배정·처리 상태처럼 학교 시스템에 있는 개인 기록을 묻는 질문이라 공지로 답하지 않아요' });
        return Object.assign(base, { kind: 'none', intent: P, kws: [], near: [], contacts: [], fresh, window: winObj, answer: '본인의 학사·선발·납부 기록은 공개 공지에서 확인할 수 없어요. 종합정보시스템이나 학교 대표전화(02-300-0114)에서 확인해 주세요.' });
      }

      // ── 부서 전화번호를 묻는 질문: 대학기구 안내의 부서 연락처 표에서 그대로 보여 준다
      if (/(전화|연락처|번호|문의|어디로\s*연락)/.test(qClean) && contacts && !Array.isArray(contacts)) {
        const keys = Object.keys(contacts).filter(k => qClean.replace(/\s+/g, '').includes(k.replace(/\s+/g, ''))).sort((a, b) => b.length - a.length);
        if (keys.length) {
          const e = contacts[keys[0]];
          trace.push({ t: '부서 연락처', d: `질문에 부서 이름(${keys[0]})이 있어 대학기구 안내 표에서 찾았어요` });
          return Object.assign(base, { kind: 'contact', dept: keys[0], org: e.org || '', rows: (e.rows || []).slice(0, 8).map(r => ({ role: r[0], tel: r[1], work: r[2] })), fresh, answer: `${keys[0]} 연락처 안내예요.` });
        }
      }

      const matchNeg = d => P.neg && P.neg.length && P.neg.some(b => KS.norm(d.title).replace(/\s+/g, '').includes(b));
      const matchDept = d => !P.dept || ((d.dept && d.dept.includes(P.dept)) || (d.title && d.title.includes(P.dept)));

      // ── 시간 조건이 있는 질문: 날짜를 먼저 걸러서 후보를 줄인다
      if (P.time && !opt._noTime) {
        const pool = docs.filter(d => d.hb && (!P.board || d.board === P.board) && (d.board === '일반공지' || d.board === '학사공지') && matchDept(d) && !matchNeg(d));
        const withSt = pool.map(d => ({ d, st: statusAt(d, today, hm) }));
        const want = P.time === 'open' ? ['open', 'rolling'] : P.time === 'soon' ? ['open'] : P.time === 'upcoming' ? ['upcoming'] : ['closed'];
        let hit = withSt.filter(x => want.includes(x.st.state));
        if (winObj) {
          const wa = winObj.a, wb = winObj.b;
          if (P.win.startsWith('vac_open:')) {
            hit = hit.filter(x => {
              if (x.st.state === 'rolling') return true;
              const p = x.st.period; if (!p) return false;
              const s = p.start ? dnum(p.start) : -Infinity, e = p.end ? dnum(p.end) : Infinity;
              return e >= wa && s <= wb;
            });
          } else if (P.time === 'upcoming') {
            hit = hit.filter(x => { const s = x.st.period && x.st.period.start ? dnum(x.st.period.start) : null; return s != null && s >= wa && s <= wb; });
          } else if (P.time === 'past') {
            hit = hit.filter(x => { const e = x.st.period && x.st.period.end ? dnum(x.st.period.end) : null; return e != null && e >= wa && e <= wb; });
          } else {
            const lo = Math.max(T, wa);
            hit = hit.filter(x => { const e = x.st.period && x.st.period.end ? dnum(x.st.period.end) : null; return x.st.days != null && e != null && e >= lo && e <= wb; });
          }
        } else if (P.time === 'soon') {
          const [, wb] = resolveWindow('', today);
          hit = hit.filter(x => x.st.days != null && T + x.st.days <= wb);
        }
        trace.push({ t: '날짜로 거르기', d: `본문을 읽은 공지 ${pool.length}건 → 신청기간을 읽은 ${withSt.filter(x => x.st.state !== 'unknown').length}건 → 기준일(${today}${winObj ? ', ' + winObj.text : ''}) 조건에 맞는 ${hit.length}건` });
        // 주제 점수
        let ranked = hit, fakeTopic = false;
        if (P.topic) {
          const ids = new Set(hit.map(x => x.d.id));
          const r = KS.rank(P.topic, ix, d => d.kind === 'notice' && ids.has(d.id));
          const oovEnts = (r.U.oovEntity || []).filter(e => e.head);
          const hasEnt = d => {
            const ts = KS.norm(d.title).replace(/\s+/g, ''), bs = KS.norm(d.body || '').replace(/\s+/g, ''), as = KS.norm(AL['n' + d.seq] || '').replace(/\s+/g, '');
            return oovEnts.every(e => ts.includes(e.full) || bs.includes(e.full) || as.includes(e.full) || ts.includes(e.mod) || bs.includes(e.mod) || as.includes(e.mod));
          };
          if (oovEnts.length) {
            const anyGlobal = docs.some(d => hasEnt(d));
            if (!anyGlobal) fakeTopic = true;
          }
          let top = r.res[0] ? r.res[0].s : 0, gTop = 0;
          if (P.time !== 'past' && ruleOn('C')) { // (origin C)
            const refIds = new Set(withSt.filter(x => x.st.state !== 'result').map(x => x.d.id));
            const rg = KS.rank(P.topic, ix, d => d.kind === 'notice' && refIds.has(d.id));
            if (rg.res[0]) { gTop = rg.res[0].s; top = Math.max(top, gTop * REF_TOP); }
          }
          const sm = new Map(r.res.map(x => [x.d.id, x]));
          const kwTerms = r.U.groups.filter(gg => !gg.bonus && gg.src !== 'intent' && gg.src !== 'join').flatMap(gg => gg.terms.map(t => t[0]));
          const bodyHas = d => kwTerms.some(t => t.length >= 2 && (d.body || '').replace(/\s+/g, '').includes(t));
          ranked = fakeTopic ? [] : hit.map(x => { const m = sm.get(x.d.id); return Object.assign({}, x, { s: m ? m.s : 0, cov: m ? m.cov : 0, inBody: bodyHas(x.d) }); })
            .filter(x => (!oovEnts.length || hasEnt(x.d)) && ((x.s >= Math.max(2.2, top * 0.45) && x.cov >= 0.45) || (x.inBody && x.cov >= 0.45 && x.s >= gTop * 0.3)))
            .sort((a, b) => b.s - a.s);
          trace.push({ t: '주제 맞추기', d: `"${P.topic}"와 맞는 ${ranked.length}건` });
        }
        // 교내·교외 범위
        let ext = [];
        if (P.scope === 'in') {
          const inn = ranked.filter(x => scopeOf(x.d) === 'in'), unk = ranked.filter(x => scopeOf(x.d) === ''), out = ranked.filter(x => scopeOf(x.d) === 'out');
          ext = out; ranked = inn.concat(unk);
          trace.push({ t: '교내 가리기', d: `주최가 학교로 확인된 ${inn.length}건, 주최 표기가 없어 확인 못 한 ${unk.length}건, 교외 기관 주최 ${out.length}건` });
        } else if (P.scope === 'out') {
          const out = ranked.filter(x => scopeOf(x.d) === 'out'), unk = ranked.filter(x => scopeOf(x.d) === '');
          ranked = out.concat(unk);
          trace.push({ t: '교외 가리기', d: `교외 기관 주최 ${out.length}건, 주최 미표기 ${unk.length}건(교내 전용 제외)` });
        }
        const orderAsc = x => P.time === 'upcoming' ? (x.st.days == null ? 1e9 : x.st.days) : P.time === 'past' ? (x.st.days == null ? 1e9 : x.st.days) : (x.st.state === 'rolling' ? 1e8 : (x.st.days == null ? 1e7 : x.st.days));
        const orderDesc = x => x.st.state === 'rolling' ? 1e8 : (x.st.days == null ? 1e7 : -x.st.days);
        const order = P.sort === 'due_desc' ? orderDesc : orderAsc;
        if (P.sort === 'recent') {
          ranked = ranked.slice().sort((a, b) => b.d.date.localeCompare(a.d.date) || orderAsc(a) - orderAsc(b));
        } else if (P.sort === 'due_desc' || P.sort === 'due_asc') {
          ranked = ranked.slice().sort((a, b) => order(a) - order(b) || b.d.date.localeCompare(a.d.date));
        } else if (P.topic && ranked.length && P.time !== 'past') {
          const mx = Math.max(...ranked.map(x => x.s));
          ranked = ranked.slice().sort((a, b) => ((b.s >= mx * 0.8) - (a.s >= mx * 0.8)) || order(a) - order(b) || b.s - a.s);
        } else if (!P.topic || P.time !== 'open') {
          ranked = ranked.slice().sort((a, b) => order(a) - order(b) || b.d.date.localeCompare(a.d.date));
        } else {
          ranked = ranked.slice().sort((a, b) => order(a) - order(b) || b.s - a.s);
        }
        const maxCards = P.limit || 8;
        const cards = ranked.slice(0, maxCards).map(x => card(x.d, today, hm, { facets: P.facets, kws: P.topic ? P.topic.split(' ') : [] }));
        // 날짜를 못 읽은 후보(신청형 제목인데 기간 없음): 따로 보여 준다. 오늘 기준 60일 안의 글만
        let unknown = [];
        if (!fakeTopic && (P.time === 'open' || P.time === 'soon')) {
          const R_APPLYT = /(신청|접수|모집|지원|제출|공모|참가|응모|선발|투표|설명회|특강)/;
          let pu = withSt.filter(x => (x.st.state === 'unknown' || x.st.state === 'noend') && R_APPLYT.test(x.d.title) && T - dnum(x.d.date) <= 60 && T - dnum(x.d.date) >= 0);
          if (P.topic) {
            const ids = new Set(pu.map(x => x.d.id));
            const r = KS.rank(P.topic, ix, d => d.kind === 'notice' && ids.has(d.id));
            const top = r.res[0] ? r.res[0].s : 0;
            const keep = new Set(r.res.filter(x => x.s >= Math.max(2.2, top * 0.45) && x.cov >= 0.45).map(x => x.d.id));
            pu = pu.filter(x => keep.has(x.d.id));
          }
          unknown = pu.sort((a, b) => b.d.date.localeCompare(a.d.date)).slice(0, 6).map(x => card(x.d, today, hm, {}));
        }
        // 같은 주제로 가장 잘 맞는 공지가 이미 마감됐거나 예정이면 따로 알려 준다
        let bestOther = null;
        if (!fakeTopic && P.topic && (P.time === 'open' || P.time === 'soon')) {
          const allIds = new Set(withSt.map(x => x.d.id));
          const rr = KS.rank(P.topic, ix, d => d.kind === 'notice' && allIds.has(d.id));
          const g0 = rr.res[0];
          const o0 = ranked.length ? ranked[0].s : 0;
          if (g0 && g0.cov >= 0.45 && g0.s >= 2.2 && !ranked.some(x => x.d.id === g0.d.id) && (!o0 || g0.s >= o0 * 1.25)) {
            const c0 = card(g0.d, today, hm, {}); if (c0.status.state !== 'open' && c0.status.state !== 'rolling') bestOther = c0;
          }
        }
        if (!cards.length && P.topic && !fakeTopic && !(P.board && P.board !== '일반공지' && P.board !== '학사공지')) {
          const alt = ask(qClean.replace(/(지금|현재|아직|오늘)\s*/g, ' '), Object.assign({}, opt, { _noTime: true }));
          if (alt && (alt.kind === 'found' || alt.kind === 'near')) {
            if (P.scope === 'in') alt.cards = (alt.cards || []).filter(c => c.scope !== 'out');
            else if (P.scope === 'out') alt.cards = (alt.cards || []).filter(c => c.scope !== 'in');
          }
          if (alt && (alt.kind === 'found' || alt.kind === 'near') && alt.cards && alt.cards.length) {
            alt.intent = Object.assign({}, alt.intent, { time: P.time, win: P.win });
            alt.noOpen = true;
            alt.window = winObj;
            alt.trace = trace.concat(alt.trace || []);
            alt.q = base.q;
            const wHead = winObj ? winObj.text : `${fmt(today, today)} 기준`;
            alt.answer = `${wHead}, 조건에 맞는 열린 공지는 찾지 못해 가장 가까운 공지의 상태를 보여 드려요.`;
            return alt;
          }
        }
        const kind = cards.length ? 'list' : 'list0';
        const where = P.board || '일반공지·학사공지';
        const topicTxt = P.topic ? `'${P.topic}' 관련 ` : '';
        const whenTxt = winObj ? winObj.text : `${fmt(today, today)} 기준`;
        const ansTxt = kind === 'list'
          ? `${whenTxt}, ${where}에서 ${KIND_TIME_TXT[P.time]} ${topicTxt}공지 ${ranked.length}건을 찾았어요.`
          : `${whenTxt}, ${where}에서 ${KIND_TIME_TXT[P.time]} ${topicTxt}공지를 찾지 못했어요. 학교 대표전화(02-300-0114) 또는 kau.ac.kr에서 직접 확인해 주세요.`;
        return Object.assign(base, {
          kind, intent: P, cards, more: Math.max(0, ranked.length - cards.length), unknown,
          window: winObj, answer: ansTxt,
          external: ext.slice(0, 5).map(x => card(x.d, today, hm, {})),
          coverage: Object.keys(cover).filter(b => !P.board || b === P.board).map(b => ({ board: b, n: cover[b].n, from: cover[b].min, to: cover[b].max })),
          bestOther, fresh, meta: { last_crawl: meta.last_crawl, with_body: meta.with_body },
        });
      }

      // ── 시간 조건이 없는 질문: 검색 엔진으로 가장 맞는 공지 찾기
      // 부서만 지정하고 주제가 없는 질문(예: "생활관에서 올린 공지 찾아줘")은 해당 부서의 최신 공지를 바로 보여 준다
      if (P.dept && !P.topic) {
        const dHits = docs.filter(d => (!P.board || d.board === P.board) && matchDept(d) && !matchNeg(d))
          .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        if (!dHits.length) return Object.assign(base, { kind: 'none', intent: P, kws: [P.dept], near: [], contacts: [], fresh, window: winObj, answer: NONE_ANSWER });
        const maxC = P.limit || 3;
        const cards = dHits.slice(0, maxC).map(d => card(byId.get(d.id) || d, today, hm, { facets: P.facets.length ? P.facets : ['when'], kws: [P.dept] }));
        trace.push({ t: '부서 공지', d: `${P.dept} 공지 ${dHits.length}건 중 최신 ${cards.length}건` });
        return Object.assign(base, {
          kind: 'found', intent: P, kws: [P.dept], cards, broad: null, contacts: [], fresh, window: winObj,
          answer: `${P.dept} 관련 공지 ${cards.length}건을 찾았어요.`,
          coverage: Object.keys(cover).map(b => ({ board: b, n: cover[b].n, from: cover[b].min, to: cover[b].max })), meta: { last_crawl: meta.last_crawl },
        });
      }

      const stripBoardRe = /(?:일반\s*공지|학사\s*공지|장학\s*(?:\/\s*대출)?\s*공지|행사\s*공지)(?:에서|의|중에서|에|에는)?/g;
      const stripLimitRe = /(?:딱\s*|최대\s*|상위\s*)?(?:\d{1,2}|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*(?:개|건|가지)\s*(?:만|이내로?|이하로?)/g;
      let qSearch = P.board ? qClean.replace(stripBoardRe, ' ') : qClean;
      if (P.limit) qSearch = qSearch.replace(stripLimitRe, ' ');
      const r = KS.search(qSearch, ix, { k: 30, noMissHi: 1, hiIdf: 6 });
      const fz = (opt.noFuse || (typeof process !== 'undefined' && process.env && process.env.NOFUSE)) ? { changed: false } : fuse(r, (!ruleOn('A') ? qSearch : ((r.U && r.U.raw) || qSearch)), { today, hm, spacingAnomaly });
      let gr = KS.grade(r);
      if (fz.changed && gr === 'Q') gr = 'Q0'; // 두 방식의 1위가 다르면 확신하지 않고 '가까운 공지'로 보여 준다
      if (fz.changed) trace.push({ t: '두 방식 합치기', d: '키워드 엔진과 글자 BM25의 1위가 달라 순서를 합쳤고, 확신 등급을 한 단계 낮췄어요' });
      const rs = r.results.filter(x => {
        if (P.board && (x.d.kind !== 'notice' || x.d.board !== P.board)) return false;
        if (P.dept && (x.d.kind !== 'notice' || !matchDept(x.d))) return false;
        if (matchNeg(x.d)) return false;
        return true;
      });
      // P2: 두 주제를 동시에 묻는 복합 질문("A이랑 B 둘 다 알려줘" 등)은 하위 주제 각각의 1위 대표 공지가 상위 3장 안에 함께 들어가도록 교차 배치
      if (p2On()) {
        const mMulti = qSearch.match(/^(.{2,80}?)(?:이랑|랑|하고|그리고|\s+및\s+)\s*(.{2,80}?)\s*(?:둘\s*다|모두|각각|같이|함께)(?=\s|$|[?!.,]|알려|보여|찾아)/);
        if (mMulti && !/(?:친구|동기|선배|후배|팀원)/.test(mMulti[1])) {
          const cleanSub = s => s.replace(/\s*(?:관련\s*)?(?:공지(?:사항)?|안내)?\s*$/, '').trim();
          const subA = cleanSub(mMulti[1]), subB = cleanSub(mMulti[2]);
          const runSub = sq => {
            const sr = KS.search(sq, ix, { k: 12, noMissHi: 1, hiIdf: 6 });
            fuse(sr, (sr.U && sr.U.raw) || sq, { today, hm, spacingAnomaly: false });
            return sr.results.filter(x => (!P.board || (x.d.kind === 'notice' && x.d.board === P.board)) && (!P.dept || (x.d.kind === 'notice' && matchDept(x.d))) && !matchNeg(x.d));
          };
          const listA = runSub(subA), listB = runSub(subB);
          if (listA.length && listB.length) {
            const merged = [];
            const seenKey = new Set();
            const pushUniq = item => {
              if (!item) return;
              const k = item.d.kind === 'menu' ? 'm' + item.d.url : (KS.seriesKey(item.d.title || '') || item.d.id);
              if (seenKey.has(k)) return;
              seenKey.add(k);
              merged.push(item);
            };
            if ((listB[0].s || 0) > (listA[0].s || 0) * 1.15) { pushUniq(listB[0]); pushUniq(listA[0]); }
            else { pushUniq(listA[0]); pushUniq(listB[0]); }
            for (let i = 1; i < Math.max(listA.length, listB.length) && merged.length < 10; i++) {
              pushUniq(listA[i]); pushUniq(listB[i]);
            }
            for (const x of rs) if (merged.length < 15) pushUniq(x);
            rs.length = 0;
            rs.push(...merged);
            if (gr === 'Q1' && rs.length) gr = 'Q0';
          }
        }
      }
      trace.push({ t: '검색', d: `게시판 4곳과 홈페이지 메뉴에서 ${r.results.length}개 후보 · 등급 ${gr === 'Q' ? '찾음' : gr === 'Q0' ? '가까운 공지' : '못 찾음'}` });
      const kws = (r.U && r.U.kw) || [];
      const facets = P.facets.length ? P.facets : [];
      const toCard = x => {
        if (x.d.kind === 'menu') return { id: 'm' + x.d.url, kind: 'menu', title: x.d.title, path: x.d.path || '', url: x.d.url, board: '홈페이지 메뉴', status: { state: 'na', label: '' }, flags: [], evidence: [], attachments: [] };
        const d = byId.get(x.d.id) || x.d;
        const c = card(d, today, hm, { facets: facets.length ? facets : ['when'], kws });
        const sameName = s => String(s).replace(/20\d\d|\d+\s*(학년도|학기|차|기|회|년|월|일)|[0-9]+|[()\[\]「」『』<>·.,\-~!\s]|동계|하계|1학기|2학기|수정|업데이트|updated|연장|재공지/gi, '');
        const seen = new Set();
        c.history = (x.history || []).filter(h => h.url !== c.url && sameName(h.title) === sameName(c.title) && !seen.has(h.url) && seen.add(h.url)).slice(0, 4);
        return c;
      };
      if (gr === 'Q1' || !rs.length) {
        return Object.assign(base, { kind: 'none', intent: P, kws, near: rs.slice(0, 3).map(toCard), contacts: [], fresh, window: winObj, answer: NONE_ANSWER });
      }
      const maxC = P.limit || 3;
      const cards = rs.slice(0, maxC).map(toCard);
      const top = cards[0];
      if (top && top.id && top.id[0] === 'n') {
        const sk = KS.seriesKey(top.title);
        const newer = docs.filter(d => d.date > top.date && d.id !== top.id && KS.seriesKey(d.title) === sk && sk.length >= 6).sort((a, b) => b.date.localeCompare(a.date))[0];
        if (newer) top.flags.push(`같은 이름의 더 최근 공지가 있어요: ${newer.date} ${newer.title}`), top.newer = { title: newer.title, date: newer.date, url: urlOf(newer) };
      }
      const wPrefix = winObj ? winObj.text + ', ' : '';
      const foundAns = gr === 'Q' ? `${wPrefix}가장 맞는 공지를 찾았어요.` : `${wPrefix}똑같은 공지는 못 찾았고, 가까운 공지를 보여 드려요.`;
      return Object.assign(base, { kind: gr === 'Q' ? 'found' : 'near', intent: P, kws, cards, broad: r.broad || null, contacts: pickContacts(rs, contacts, kws), fresh,
        window: winObj, answer: foundAns,
        coverage: Object.keys(cover).map(b => ({ board: b, n: cover[b].n, from: cover[b].min, to: cover[b].max })), meta: { last_crawl: meta.last_crawl } });
    }

    // 담당 부서 연락처(대학기구 안내 페이지 기준). 상위 결과의 부서 이름이 연락처 표에 있을 때만 붙이고, 질문 핵심어와 담당 업무가 맞는 행을 우선한다.
    function pickContacts(rs, contacts, kws) {
      const out = [];
      if (!contacts || Array.isArray(contacts)) return out;
      const depts = []; for (const x of rs.slice(0, 3)) { const dp = x.d && x.d.dept; if (dp && !depts.includes(dp)) depts.push(dp); }
      for (const dp of depts) {
        const e = contacts[dp]; if (!e || !e.rows || !e.rows.length) continue;
        const key = (kws || []).filter(k => k.length >= 2);
        const row = e.rows.find(r => key.some(k => (r[2] || '').includes(k))) || e.rows[0];
        out.push({ dept: dp, org: e.org || '', role: row[0], tel: row[1], work: row[2] });
        if (out.length >= 2) break;
      }
      return out;
    }

    return { ask, card, statusAt, parseQuery, meta, cover, docs, ix, byId, bm25, fuse };
  }

  const api = { makeAgent, isResultNotice, statusAt, statusLabel, periodText, parseQuery, guard, maskForLog, kstNow, dnum, fromNum, fmt, fmtRange, scopeOf, organizer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KauAgent = api;
})(typeof self !== 'undefined' ? self : this);

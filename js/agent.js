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
  const QT = typeof module !== 'undefined' && module.exports ? require('./query_tools.js') : root.KauQuery;
  const EN = typeof module !== 'undefined' && module.exports ? require('./english.js') : root.KauEnglish;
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
  /* 오늘과 반년 넘게 떨어진 날짜에는 해를 붙인다. 12월에 '1월 16일'이라고만 하면 지난 1월의 날짜를 다음 달로 읽는다 */
  const fmtDay = (s, today) => fmt(s, s && today && Math.abs(dnum(s) - dnum(today)) <= 183 ? today : '');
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
  const tm = t => t || '';

  // ───────── 신청기간 → 상태 ─────────
  // 옛 자료의 roll 표시는 '선착순 마감'도 상시 접수로 셌다. 본문 전체가 있는 자료에서는 상시 접수를 뜻하는 말(상시 접수, 예산 소진 시까지 등)이 실제로 있는지 다시 본다(engine/period_extract.py의 ROLLING_RE와 같은 말)
  const R_ROLL_TRUE = /(상시\s*(?:모집|접수|신청)|수시\s*(?:모집|접수|신청)|(?:수시|상시)로\s*(?:신청|접수|제출|지원|모집)|언제든지\s*(?:신청|접수|지원)|연중(?!\s*무휴)|예산\s*소진|마감\s*시까지|충원\s*시까지)/;
  function isRolling(doc) {
    if (!doc || !doc.roll) return false;
    if (!doc.fb) return true;                                   // 발췌만 실린 자료에서는 표시를 그대로 따른다
    if ((doc.per || []).some(p => p.open_end)) return true;
    return R_ROLL_TRUE.test(String(doc.body || '')) || R_ROLL_TRUE.test(String(doc.title || ''));
  }
  // 오늘 열리지만 여는 시각은 아직이면 신청 중이 아니다('10:00부터'를 그날 아침 8시에 물었을 때)
  const notYet = (p, s, T, hm) => T < s || (T === s && !!p.start_time && !!hm && hm < p.start_time);
  /* 지금 신청할 수 있는 공지인가. 질문의 답, 첫 화면의 건수, 찾기의 '신청 중'이 모두 이 잣대를 쓴다.
   * '상시 접수'로 읽힌 글은 올라온 지 1년까지만 넣는다(옛 안내가 지금도 유효한지 글만으로는 알 수 없다) */
  const isOpenNow = (st, d, today) => st.state === 'open' || (st.state === 'rolling' && dnum(today) - dnum(d.date) <= 365);
  /* 여러 게시판에 함께 올라온 같은 글을 알아보는 열쇠: 제목과 신청 기간이 같으면 같은 글이다 */
  const postKey = (d, st) => KS.norm(d.title).replace(/\s+/g, '') + '|' + (st.period ? (st.period.start || '') + '~' + (st.period.end || '') : st.state);
  // '모집인원 : 1명(2027. 3. 2. ~ 2028. 2. 29.)'처럼 인원 뒤 괄호에 적힌 기간은 근무·활동 기간이지 신청 기간이 아니다
  const R_COUNT_LABEL = /(?:인원|정원)\s*$/;
  const R_PERIODISH_LABEL = /기간|기한|일정|마감|접수|신청/;
  // '2026년 12월 15일 ~ 모집 시 마감'처럼 끝나는 날 대신 조건을 적은 줄: 시작일만 있는 접수 기간이다
  const R_UNTIL_FILLED = /[~∼～]\s*((?:모집|충원|선발|채용)\s*(?:완료\s*)?시(?:\s*(?:까지|마감))?)/;
  function untilFilled(p) {
    if (!(p && p.form === 'single' && p.start && p.start === p.end)) return p;
    const until = p.until || (String(p.text || '').match(R_UNTIL_FILLED) || [])[1]; // 목록만 받은 화면에는 줄 글(text)이 없어, 자료를 만들 때 찾아 둔 말(until)을 쓴다
    if (!until) return p;
    return Object.assign({}, p, { end: null, end_time: null, open_end: true, until: until.replace(/\s+/g, ' ').trim() });
  }
  function applyPeriods(doc, pool) {
    let ap = (pool || (doc.per || []).filter(p => p.role === 'apply' && (p.end || p.start)))
      .filter(p => p.form !== 'month' || (p.lc && isStrongLabel(p.label)))
      .filter(p => !(R_COUNT_LABEL.test(p.label || '') && !R_PERIODISH_LABEL.test(p.label || '')))
      .filter(p => !(R_QUERY_LABEL.test(p.label || '') && !/(신청|모집|원서)/.test(p.label || ''))) // '질의 접수 : 10.20 ~ 10.23'은 물어볼 수 있는 기간이지 신청 기간이 아니다
      .map(untilFilled);
    // 제목이 신청·모집 공지처럼 보이지 않는데 낮은 확신(표 구조 추측)으로만 뽑힌 날짜는 신청기간으로 쓰지 않는다(예: '비타민 데이 안내'의 운영 기간)
    if (!pool && !R_APPLY_T.test(applyTitle(doc)) && !R_ACAD_T.test(doc.title || '')) { const sp = ap.filter(p => p.src === 'title' || (p.conf === 'high' && isStrongPeriod(p))); ap = sp.length ? sp : ap.filter(isEnrollPeriod); } // 제목이 신청형이 아니면 '신청기간·접수기간' 같은 이름표가 붙은 구간만 신청으로 본다(성적 확인 안내 속 '이의신청' 일정 같은 것을 제외)
    if (ap.some(p => p.rel === 'new')) { // '기존 일정/변경 일정'이 함께 있으면 변경 후만
      const olds = ap.filter(p => p.rel === 'old' && p.start && p.end);
      ap = ap.filter(p => p.rel !== 'old');
      // 변경 후 칸에 늘어난 날만 적은 표(변경 전 7.10 ~ 7.20, 변경 후 7.20 ~ 7.26): 접수는 끊기지 않고 이어지므로 시작일은 변경 전 것을 잇는다
      if (olds.length) ap = ap.map(p => { if (p.rel !== 'new' || !p.start || !p.end) return p; const o = olds.find(x => x.label === p.label && x.start < p.start && x.end >= p.start && x.end <= p.end); return o ? Object.assign({}, p, { start: o.start, start_time: o.start_time || null }) : p; });
    }
    ap = narrowApply(doc, ap);
    // 같은 마감일인데 하나는 '~12/16까지'(시작 없음)이고 다른 하나는 시작일까지 있으면 시작일이 있는 쪽만 둔다
    return ap.filter(p => p.start || !ap.some(q => q !== p && q.start && q.end === p.end));
  }
  // 신청 구간이 여럿이면 '진짜 신청기간'으로 좁힌다: (1) 제목 끝의 '(~3/24)'와 마감일이 같은 구간, (2) '신청기간·접수기간·모집기간' 같은 이름표가 붙은 구간(수강신청·납부·최종 제출·본선 제출·심사 등 다른 단계 이름표는 제외)
  // 학사 안내형 제목(계절학기 실시, 수강안내, 현장실습, 학점교류)은 '신청' 낱말이 없어도 본문에 신청 구간이 들어 있다
  const R_ACAD_T = /(수강\s*(신청|안내|지도)|계절학기|학점교류|현장실습|융합전공\s*이수)/;
  const STRONG_LABEL = /(신청|접수|모집|공모|지원|응모|제출)\s*(대상\s*및\s*)?(기간|기한|일정|마감)|(지원|신청|접수)\s*(방법|일시)|(지원|신청서?)\s*접수\s*$|(참여|참가)\s*(기간|기한)|(에서|으로|로)\s*(신청|접수|제출)\s*$|^\s*(공고\s*및\s*)?(추가\s*|재\s*)?(모집|접수|신청|공모)\s*$|추가\s*모집|공고\s*및\s*(모집|접수)/;
  const WEAK_LABEL = /(수강|납부|변경|취소|결과|발표|심사|면접|최종|본선|결선|진출|산출물|연구계획서|보고서|활동|운영|교육|실습|연수|합격|등록금|환불)/;
  // 1단계(강한 이름표): 위 STRONG_LABEL에 더해 '조사 기간·설문 기간·실시 기간'(설문·조사 공지), '교육 신청 및 수강 기간'처럼 '신청 및 ~ 기간'으로 묶인 이름표
  const STRONG_EXTRA = /(조사|설문|응답|실시)\s*(기간|기한|일정)/;
  const COORD_LABEL = /(신청|접수|모집|지원|응모|제출)\s*(및|·|\/|,|와|과)\s*[가-힣]{2,6}\s*(기간|기한|일정)/;
  const isWeakLabel = l => WEAK_LABEL.test(String(l || '').replace(/등록금(?=.{0,24}(?:대출|융자))/g, ''));   // '등록금 및 생활비 대출 신청 기간'의 등록금은 납부 일정이 아니라 대출 이름이다
  const isStrongLabel = l => { l = l || ''; return ((STRONG_LABEL.test(l) || STRONG_EXTRA.test(l)) && !isWeakLabel(l)) || COORD_LABEL.test(l); };
  // 2단계(동사형 이름표): '온라인 심리검사 신청 : 10.1 ~ 10.18', '참가신청 : ~ 10.28 17:00까지', '지원서 접수 : 7.13 ~ 8.2'처럼 이름표가 신청 행위로 끝나고 날짜(구간·마감)가 콜론 바로 뒤에 오는 줄.
  // 1단계 이름표가 하나도 없을 때만 쓴다. 문장 속 날짜(콜론 뒤에 설명이 끼는 줄)나 하루짜리 날짜는 시작일인지 마감일인지 알 수 없어 제외한다
  const VERB_LABEL = /(신청|접수|예약)\s*$|(지원|신청|참가|응모|원서)서?\s*(접수|제출)\s*$|(참가|참여|참가자|참가팀|사전)\s*등록\s*$/;
  const R_QUERY_LABEL = /(질의|문의|질문)\s*(접수|응답|등록|기간|기한)/;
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
  // '공모기간 4.22 ~ 9.30'과 '접수기간 9.1 ~ 9.30'을 따로 적은 글: 접수는 접수기간에만 받으므로 그것을 감싸는 공모·모집 기간은 신청 구간에서 뺀다
  const R_OUTER_L = /^(공모|모집)(기간|일정)$/, R_INNER_L = /^(접수|신청|제출|응모)(기간|기한|일정)$/;
  const bareLabel = p => String(p.label || '').replace(/[^가-힣]/g, '');
  function innerWindow(list) {
    const inner = list.filter(p => p.start && p.end && R_INNER_L.test(bareLabel(p)));
    if (!inner.length) return list;
    const out = list.filter(p => !(p.start && p.end && R_OUTER_L.test(bareLabel(p)) && inner.some(q => q.start > p.start && q.end <= p.end)));
    return out.length ? out : list;
  }
  function narrowApply0(doc, ap) {
    if (ap.length < 2) return ap;
    // '접수기간 재연장·연장' 공지: 마감이 가장 늦은 구간이 바뀐 신청기간이다
    // '연장기간', '변경 후'라고 적힌 구간이 있으면 그것만 본다(같은 글의 주차별 일정표 같은 다른 구간에 밀리지 않게)
    if (/연장/.test(doc.title) && ap.every(p => p.end)) { const neu = ap.filter(p => p.rel === 'new' && !WEAK_LABEL.test(p.label || '')); const pool = neu.length ? neu : ap.filter(p => !WEAK_LABEL.test(p.label || '')); const base = pool.length ? pool : ap; const mx = base.reduce((m, p) => (p.end > m.end ? p : m), base[0]); return base.filter(p => p.end === mx.end); } // 납부·수강 같은 다른 단계 구간은 연장된 '신청 마감'으로 보지 않는다
    const tm = String(doc.title).match(/[~∼～]\s*(\d{1,2})\s*[\/.]\s*(\d{1,2})/);
    if (tm) {
      const md = String(+tm[1]).padStart(2, '0') + '-' + String(+tm[2]).padStart(2, '0');
      const hit = ap.filter(p => p.end && p.end.slice(5) === md);
      if (hit.length) return hit;
    }
    const strong = ap.filter(p => p.form !== 'month' && isStrongLabel(p.label));
    if (strong.length) return innerWindow(strong);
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
  // 질문이 가리키는 구간 이름표 고르기: "예선 제출 마감 언제야"처럼 질문에 이 글의 구간 이름표('예선 제출', '발표평가')가 들어 있고
  // 날짜를 묻는 말투이면, 기본으로 고른 신청 구간 대신 그 이름표의 구간을 보여 준다(여러 일정이 적힌 글에서 묻는 일정이 아닌 구간의 상태가 나오는 것을 막는다).
  const LBL_GENERIC = new Set(['신청', '접수', '모집', '지원', '응모', '참가', '기간', '기한', '일정', '마감', '마감일', '시작', '종료', '안내', '일시', '날짜', '공지', '공고', '알려줘', '알려', '언제', '언제야', '언제까지', '뭐야', '어떻게', '방법', '현재', '지금', '오늘', '내일', '가능', '가능한', '까지', '부터', '이내', '이후', '이전', '관련', '대한', '대해', '위한', '있는', '없는', '하는', '되는']);
  const Q_PARTICLE = /(?:은|는|이|가|을|를|의|에서|에|도|만|으로|로|까지|부터|야|이야|인가요|인지|요)$/;
  const R_ASK_WHEN = /(언제|마감|기한|기간|일정|날짜|며칠|몇\s*일|까지|부터|시작|종료|발표)/;
  const qWordsOf = q => { const out = new Set(); for (const w0 of String(q || '').replace(/[^가-힣a-zA-Z0-9\s]/g, ' ').split(/\s+/)) for (const w of [w0, w0.replace(Q_PARTICLE, '')]) if (w.length >= 2 && !LBL_GENERIC.has(w)) out.add(w); return [...out]; };   // 조사를 뗀 꼴과 뗀 적 없는 꼴을 모두 쓴다
  const labelTokens = l => String(l || '').replace(/[^가-힣a-zA-Z0-9\s]/g, ' ').split(/\s+/).map(w => w.replace(/(기간|기한|일정|마감일?|일시)$/, '')).filter(w => w.length >= 2 && !LBL_GENERIC.has(w));
  function prefStatus(doc, today, hm, q) {
    if (!q || !R_ASK_WHEN.test(q) || !doc.per || doc.per.length < 2 || isResultNotice(doc) || R_CLOSED_T.test(doc.title || '')) return null;
    const qw = qWordsOf(q);
    if (!qw.length) return null;
    const pool = doc.per.filter(p => (p.role === 'apply' || p.role === 'event') && p.lc && p.label && p.conf === 'high' && p.form !== 'month' && (p.start || p.end) && p.rel !== 'old'); // 결과 발표·납부·지급일 같은 다른 종류의 구간은 상태 이름표(신청 중·행사 안내)로 표현할 수 없어 기본 흐름에 맡긴다
    const tokHit = (t, w) => t === w || (t.startsWith(w) && t.length - w.length <= 2) || (w.startsWith(t) && w.length - t.length <= 3); // 조사·어미 정도의 길이 차이만 같은 낱말로 본다('언제까지야'가 이름표의 '까지'와 같다고 읽지 않게)
    const ttl = String(doc.title || '').replace(/[^가-힣a-zA-Z0-9]/g, '');
    // 제목에도 있는 낱말('장학금 지원 신청'의 '장학금')은 구간을 가르는 이름표가 아니라 글의 주제어라 뺀다
    const keyW = qw.filter(w => !ttl.includes(w));
    const fit = p => {
      const toks = labelTokens(p.label).filter(t => !ttl.includes(t));
      const hit = toks.filter(t => qw.some(w => tokHit(t, w)) || keyW.some(w => t.endsWith(w) && t.length - w.length <= 3)).length;   // 붙여 쓴 '성적정정기간'에서도 '정정'을 찾는다
      return { p, h: hit, k: keyW.filter(w => toks.some(t => t.includes(w))).length, extra: toks.length - hit };
    };
    const hits = pool.map(fit).filter(x => x.h > 0);
    if (!hits.length) return null;
    const best = Math.max(...hits.map(x => x.h));
    // 질문 낱말이 신청·행사가 아닌 구간(결과 발표·납부·지급일)의 이름표와 더 잘 맞으면 그 질문은 그 구간을 묻는 것이다. 덜 맞는 신청 구간으로 상태를 바꾸지 않고 기본 흐름에 맡긴다
    const others = doc.per.filter(p => p.role !== 'apply' && p.role !== 'event' && p.lc && p.label && p.conf === 'high' && p.form !== 'month' && (p.start || p.end) && p.rel !== 'old').map(fit).filter(x => x.h > 0);
    if (Math.max(0, ...others.map(x => x.h)) > best) return null;
    // 질문이 다른 구간의 이름을 그대로 말했으면('성적 정정 기간 언제야' → '성적정정기간'), 다른 말이 잔뜩 붙은 구간('외부사이버 … 성적열람/이의신청/정정')을 묻는 것이 아니다.
    // '1차', '취소'처럼 짧은 말만 겹친 것은 이름을 말한 것이 아니다
    const kBest = Math.max(...hits.map(x => x.k)), lean = Math.min(...hits.filter(x => x.k === kBest).map(x => x.extra));
    const flatQ = String(q || '').replace(/\s+/g, ''), nameOf = l => String(l || '').replace(/[^가-힣a-zA-Z0-9]/g, '').replace(/(?:기간|기한|일정|일시)$/, '');
    if (kBest > 0 && lean > 0 && others.some(x => x.extra === 0 && nameOf(x.p.label).length >= 4 && flatQ.includes(nameOf(x.p.label)))) return null;
    let top = hits.filter(x => x.h === best).map(x => x.p);
    const T = dnum(today);
    const stOf = p => {
      const s0 = p.start ? dnum(p.start) : null, e0 = p.end ? dnum(p.end) : null;
      if (e0 == null) return notYet(p, s0, T, hm) ? { st: 'upcoming', days: s0 - T } : { st: 'noend', days: T - s0 };
      let closed = T > e0;
      if (!closed && T === e0 && p.end_time && hm && hm > p.end_time) closed = true;
      if (s0 != null && notYet(p, s0, T, hm)) return { st: 'upcoming', days: s0 - T };
      return closed ? { st: 'closed', days: T - e0 } : { st: 'open', days: e0 - T };
    };
    if (top.length > 1) { // 같은 점수의 구간이 여럿이면 모두 신청형일 때만 지금 가장 가까운 구간을 고른다(예: 예선 제출과 본선 제출). 아니면 모호하므로 기본 구간을 쓴다
      if (!top.every(p => p.role === 'apply')) return null;
      const R = { open: 0, upcoming: 1, noend: 2, closed: 3 };
      top = top.map(p => ({ p, v: stOf(p) })).sort((a, b) => (R[a.v.st] - R[b.v.st]) || ((a.v.days == null ? 1e9 : a.v.days) - (b.v.days == null ? 1e9 : b.v.days))).map(x => x.p);
    }
    const p = top[0], v = stOf(p);
    const uncertain = !!p.year_inferred || p.src === 'title';
    if (p.role === 'apply') return { state: v.st, days: v.days, period: p, others: [], uncertain, multi: false, followUp: false, pref: true };
    const s1 = p.start ? dnum(p.start) : dnum(p.end), e1 = p.end ? dnum(p.end) : s1;
    const days = s1 > T ? s1 - T : (e1 >= T ? 0 : T - e1);
    return { state: 'event', rel: s1 > T ? 'future' : (e1 >= T ? 'today' : 'past'), days, period: p, pref: true };
  }
  function statusAt(doc, today, hm, pref) {
    if (pref && pref.q) {
      const ps = prefStatus(doc, today, hm, pref.q);
      if (ps) { // 기본으로 고르는 구간과 마감일(·마감 시각)이 같으면 같은 일정이다. 시작일까지 적힌 기본 결과를 그대로 쓴다
        const base = statusAt(doc, today, hm), bp = base.period, pp = ps.period;
        if (!(bp && pp && base.state === ps.state && bp.end === pp.end && (bp.end_time || '') === (pp.end_time || ''))) return ps;
        return base;
      }
    }
    let fu = false, ap, evq = false;
    if (isResultNotice(doc)) { // 결과·폐강·명단 공고는 신청 공지가 아니지만, 후속 신청 기간이 '이름표 : 날짜'로 또렷이 적혀 있으면 그것을 보여 준다
      const pool = resultFollowUps(doc);
      if (!pool.length) return { state: 'result' };
      ap = applyPeriods(doc, pool); fu = true;
    } else ap = applyPeriods(doc);
    // 신청을 묻지 않았고 글도 신청 공지가 아니면(편입생 오리엔테이션 언제야) 글에 딸린 '수강 신청' 줄이 아니라 행사 날짜를 본다
    if (ap.length && pref && pref.q && !R_APPLY_T.test(applyTitle(doc)) && !R_ACAD_T.test(doc.title || '') && !/신청|접수|모집|지원|제출|등록|마감|응모|예약/.test(pref.q)
      && ap.every(isEnrollPeriod) && (doc.per || []).some(p => p.role === 'event' && p.start && p.conf === 'high')) { ap = []; evq = true; }
    if (!ap.length) {
      if (isRolling(doc)) return { state: 'rolling' };
      if (!R_APPLY_T.test(applyTitle(doc))) { // 신청·모집 공지가 아니면 '신청기간 확인 필요'를 붙이지 않는다. 행사 일시가 있으면 그것을 보여 준다
        const evs = (doc.per || []).filter(p => p.role === 'event' && p.start && p.conf === 'high' && !/(활동|운영|교육)기간/.test(p.label || ''));
        if (evs.length) {
          const T0 = dnum(today), e0 = evs.map(p => ({ p, s: dnum(p.start), e: dnum(p.end || p.start) })).sort((a, b) => a.s - b.s);
          const nxt = e0.find(x => x.e >= T0) || e0[e0.length - 1];
          const days = nxt.s > T0 ? nxt.s - T0 : (nxt.e >= T0 ? 0 : T0 - nxt.e);
          return { state: 'event', rel: nxt.s > T0 ? 'future' : (nxt.e >= T0 ? 'today' : 'past'), days, period: nxt.p, evq };   // evq: 질문이 신청을 묻지 않아 행사 날짜를 골랐다
        }
        return { state: 'na' };
      }
      return { state: 'unknown', why: !doc.hb ? 'nobody' : (doc.bl < 100 ? 'thin' : 'noperiod') };
    }
    const T = dnum(today);
    const cands = ap.map(p => {
      const s = p.start ? dnum(p.start) : null, e = p.end ? dnum(p.end) : null;
      let st, days;
      if (e == null) { if (notYet(p, s, T, hm)) { st = 'upcoming'; days = s - T; } else { st = 'noend'; days = T - s; } } // 시작일만 있고 끝나는 날은 글에서 못 찾음
      else {
        let closed = T > e;
        if (!closed && T === e && p.end_time && hm && hm > p.end_time) closed = true;
        if (s != null && notYet(p, s, T, hm)) { st = 'upcoming'; days = s - T; }
        else if (closed) { st = 'closed'; days = T - e; }
        else { st = 'open'; days = e - T; }
      }
      return { st, days, p };
    });
    const R = { open: 0, upcoming: 1, noend: 2, closed: 3 };
    const viaL = l => /(?:에서|으로|로)\s*(?:신청|접수|제출)\s*$/.test(l);      // '역량관리시스템에서 신청'은 방법을 말하는 이름이다. '조사기간', '신청기간'이 따로 있으면 그쪽이 먼저다
    const LR = p => { const l = p.label || ''; return ((/(신청|접수)/.test(l) && !viaL(l)) || STRONG_EXTRA.test(l)) && !isWeakLabel(l) ? 0 : /(모집|지원|제출|신청|접수)/.test(l) ? 1 : 2; };
    cands.sort((a, b) => { const d = R[a.st] - R[b.st]; if (d) return d; const la = LR(a.p) === 0, lb = LR(b.p) === 0; if (la !== lb) return la ? -1 : 1; const dd = a.st === 'closed' ? a.days - b.days : (a.days == null ? 1e9 : a.days) - (b.days == null ? 1e9 : b.days); return dd || LR(a.p) - LR(b.p); }); // 같은 상태에서는 '신청·접수' 이름표가 붙은 구간을 먼저, 그다음 마감이 가까운(마감 후는 가장 최근) 구간
    const b = cands[0];
    if (b.p.end == null && isRolling(doc) && (b.st === 'noend' || b.st === 'open')) return { state: 'rolling', period: b.p };
    // 끝나는 날 대신 '모집 시 마감'이라고 적은 글: 올라온 지 두 달 안이면 접수 중으로 본다(그 뒤에는 마감일 확인 필요로 둔다)
    if (b.p.end == null && b.p.until && b.st === 'noend' && T - dnum(doc.date || b.p.start) <= 60) return { state: 'rolling', period: b.p, until: b.p.until };
    const uncertain = b.p.conf === 'low' || !!b.p.year_inferred || b.p.src === 'title';
    if (R_CLOSED_T.test(doc.title) && b.st !== 'closed') return { state: 'closed', days: 0, period: b.p, others: cands.slice(1).map(c => c.p), uncertain: false, multi: cands.length > 1, titleClosed: true, followUp: fu }; // 제목에 '(모집 마감)'이라고 적힌 글은 기간이 남아 있어도 마감으로 본다
    return { state: b.st, days: b.days, period: b.p, others: cands.slice(1).map(c => c.p), uncertain, multi: cands.length > 1, followUp: fu };
  }
  function periodText(p, ref) {
    if (!p) return '';
    const a = p.start ? fmtDay(p.start, ref) + (p.start_time ? ' ' + tm(p.start_time) : '') : '';
    const b = p.end ? (a ? fmt(p.end, p.start) : fmtDay(p.end, ref)) + (p.end_time ? ' ' + tm(p.end_time) : '') : '';   // 끝나는 날의 해는 시작한 날과 다를 때만 적는다
    if (a && b && p.start === p.end && !p.end_time) return a;
    if (a && b) return `${a} ~ ${b}`;
    if (b) return `${b}까지`;
    return `${a}부터`;
  }
  function statusLabel(st, ref) {
    switch (st.state) {
      case 'open': return st.days == null ? '신청 중' : st.days === 0 ? '오늘 마감' : `신청 중 · D-${st.days}`;
      case 'upcoming': return st.days ? `신청 예정 · ${st.days}일 뒤 시작` : `신청 예정 · 오늘 ${st.period.start_time} 시작`;
      case 'closed': if (st.titleClosed) return '마감됨 · 공지 제목에 마감이라고 표시됨'; return st.days === 0 ? '오늘 마감됨' : `마감 · ${st.days}일 지남`;
      case 'rolling': return st.until ? '접수 중 · ' + st.until : '상시 접수';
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
  const R_NEXT_MO_START = /(?:다음\s*달|내달|익월)(?:에|\s*중|\s*안\s*에?)?\s*(?:신청\s*|접수\s*|모집\s*)?(?:시작|열리|열릴|오픈|예정)/;
  const R_NEXT_MO_DUE = /(?:다음\s*달|내달|익월)(?:에|\s*중|\s*안\s*에?)?.{0,8}(?:마감|끝|종료)|(?:마감|끝|종료).{0,6}(?:다음\s*달|내달|익월)/;
  // 게시일 기준 질문: "이번 주에 올라온 학사공지", "최근에 올라온 일반공지 3개", "어제 올라온 공지", "가장 최신 장학공지"
  const R_POST_VERB = /올라온|올라왔|올라와|올린|올렸|게시된|게시한|게시됐|등록된|등록한|등록됐|공지된|공지됐|나온|뜬|떴|새로\s*(?:생긴|올라|나온)/;
  const R_POST_RECENT = /최근|최신|신규|새\s*(?:공지|글|소식)|새로운\s*(?:공지|글|소식)|방금|막\s*올라|갓\s*올라/;
  const R_POST_NOUN = /공지|게시물|게시글|소식|(?<![가-힣])글(?![가-힣])/;
  function parsePostWin(raw, time) {
    const verb = R_POST_VERB.test(raw), rec = R_POST_RECENT.test(raw), noun = R_POST_NOUN.test(raw);
    const okWin = verb || (noun && !time);          // 날짜 말 + '올라온' 또는 (시간 조건이 없을 때) '공지'
    let m;
    // 'N일 전부터 M일 전까지 올라온'
    if (verb && (m = raw.match(/(\d{1,3})\s*일\s*전부터\s*(?:(\d{1,3})\s*일\s*전|(어제)|오늘)\s*까지/))) { const a = +m[1], b = m[2] ? +m[2] : m[3] ? 1 : 0; return 'span:' + Math.max(a, b) + '-' + Math.min(a, b); }
    // 'N일 전에 올라온', 'N일 전에 교무팀에서 올린'
    if ((m = raw.match(/(\d{1,3})\s*일\s*전(?:에)?\s*(?:[가-힣A-Za-z0-9·]{2,14}(?:에서|이|가)\s*)?(?:올라온|올린|게시된|등록된|나온|공지)/))) return 'ago:' + Math.min(400, +m[1]);
    // 'N일 전에 ○○공지 뭐 올라왔어': 올라왔다는 말이 떨어져 있어도 그날 올라온 글을 묻는 말이다
    if (okWin && (m = raw.match(/(\d{1,3})\s*일\s*전(?:에)?(?![가-힣])/))) return 'ago:' + Math.min(400, +m[1]);
    if ((m = raw.match(/최근\s*(\d{1,3})\s*(일|주|개월|달)/))) { const n = +m[1] * (m[2] === '일' ? 1 : m[2] === '주' ? 7 : 30); return 'd:' + Math.min(366, Math.max(1, n)); }
    if (/최근\s*(?:일주일|1\s*주일|한\s*주)|일주일\s*(?:이내|동안|간)?\s*(?:에)?\s*(?:올라온|올린|게시된|나온)/.test(raw)) return 'd:7';
    if (/최근\s*(?:한\s*달|한달|1\s*개월)/.test(raw)) return 'd:30';
    if (okWin) {
      if (/그저께|엊그제|그제/.test(raw)) return 'ago:2';
      if (/어제|전일/.test(raw)) return 'yesterday';
      if (/오늘|금일/.test(raw)) return 'today';
      if (/지난\s*주|지난주|저번\s*주|전주(?![가-힣])/.test(raw)) return 'last_week';
      if (/이번\s*주|이번주|금주/.test(raw)) return 'week';
      if (/지난\s*달|저번\s*달|전월/.test(raw)) return 'last_month';
      if (/이번\s*달|이달|금월/.test(raw)) return 'month';
    }
    if (rec && (verb || noun) && !time) return 'latest';
    return '';
  }
  const STRIP_POST = [
    /\d{1,3}\s*일\s*전부터\s*(?:\d{1,3}\s*일\s*전|어제|오늘)\s*까지(?:에는|에|의)?/g,
    /(?:최근|최신)\s*(?:\d{1,3}\s*(?:일|주|개월|달)|일주일|1\s*주일|한\s*주|한\s*달|한달|1\s*개월)?\s*(?:동안|간|이내|내)?\s*(?:에는|에|은|는)?/g,
    /(?:\d{1,3}\s*일\s*전|그저께|엊그제|그제|어제|전일|오늘|금일|이번\s*주|이번주|금주|지난\s*주|지난주|저번\s*주|전주(?![가-힣])|이번\s*달|이달|금월|지난\s*달|저번\s*달|전월)\s*(?:에는|에|은|는|중에|중)?/g,
    /(?:새로\s*)?(?:올라온|올라왔[가-힣]{0,4}|올라와\s*있[가-힣]{1,4}|올라와|올린|올렸[가-힣]{0,4}|게시된|게시한|게시됐[가-힣]{0,4}|등록된|등록한|등록됐[가-힣]{0,4}|공지된|공지됐[가-힣]{0,4}|나온|뜬|떴[가-힣]{0,4})/g,
    /(?:가장|제일|젤|새로운|방금|막|갓|신규|새)(?=\s|$)/g,
    /(?:\d{1,2}|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*(?:개|건)(?:만|씩)?/g,
    // 무엇이 올라왔는지 묻는 말의 물음말('무슨 글이', '어떤 게', '뭐가')
    /(?:^|\s)(?:무슨|어떤|어느|뭔|무엇|뭐|뭘)(?:이|가|를|을)?(?=\s|$)/g,
    /(?:^|\s)(?:게|거|것)(?:들)?(?:이|가|을|를|은|는)?(?=\s|$)/g,
    /(?:공지사항|공지|소식|게시물|게시글|새\s*글|글)(?:들)?(?:이|가|을|를|은|는|도)?(?=\s|$)/g,
    /^(?:에는|에|중에|중|은|는)\s+/,
  ];
  const R_DAY_DUE = /(?<!\d)(\d{1,2})\s*월\s*(\d{1,2})\s*일(?:\s*에|\s*까지)?\s*(?:(?:마감|종료)\s*(?:인|되는|하는|된|한)?|끝\s*(?:나는|난|인|된)|끝(?![나난]))/;
  const R_DAY_START = /(?<!\d)(\d{1,2})\s*월\s*(\d{1,2})\s*일(?:\s*에|\s*부터)?\s*(?:신청\s*|접수\s*|모집\s*)?(?:시작|열리|열릴|오픈)/;
  const R_MONTH_START = /(?<!\d)(\d{1,2})\s*월(?:\s*중|\s*달|\s*에|\s*안\s*에?)?(?:에|\s*부터)?\s*(?:신청\s*|접수\s*|모집\s*)?(?:시작|열리|열릴|오픈)/;
  // 행사 일정 질문: "이번 주 행사", "다음 주에 열리는 세미나", "오늘 열리는 행사", "지금 진행 중인 행사", "다가오는 행사"
  const R_EVT = /(행사|세미나|특강|설명회|포럼|박람회|워크숍|워크샵|콘서트|축제|시상식|개최|열리는|열려요|열려|진행\s*중인|진행되는)/;
  const R_APPLY_CUE = /(신청|접수|모집|응모|지원|참가|등록|제출|투표|마감)/;
  function eventWin(raw) {
    let m;
    if (/다음\s*주|차주/.test(raw)) return 'next_week';
    if (/이번\s*주|금주|이번주/.test(raw)) return 'week';
    if (/다음\s*달|내달|익월/.test(raw)) return 'next_month';
    if (/이번\s*달|이달|금월/.test(raw)) return 'month';
    if (/모레/.test(raw)) return 'day2';
    if (/내일/.test(raw)) return 'tomorrow';
    if (/오늘|금일|지금|현재|진행\s*중/.test(raw)) return 'today';
    if ((m = raw.match(/(?<!\d)(\d{1,2})\s*월\s*(\d{1,2})\s*일/)) && +m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= 31) return 'day:' + String(+m[1]).padStart(2, '0') + '-' + String(+m[2]).padStart(2, '0');
    if ((m = raw.match(/(?<!\d)(\d{1,2})\s*월(?!\s*\d)/)) && +m[1] >= 1 && +m[1] <= 12) return 'month:' + (+m[1]);
    if (/다가오는|앞으로|곧\s*열리는|열릴|예정된/.test(raw)) return 'ahead';
    return '';
  }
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
  const SCOPE_IN = /교내|학내|본교|우리\s*학교|학교\s*(?:내|안)(?=\s|에서|의|$)|학교\s*(?:에서|가)\s*(?:하는|여는|주최|주관|개최)/;
  const SCOPE_OUT = /교외|외부(?!인)|학교\s*밖|다른\s*(?:기관|학교)|타\s*기관/;

  const STRIP = [
    /일반\s*공지\s*(?:게시판\s*)?(에서만|에서|의|중\s*에서|에만|에는|에)?(?:\s*(?:있는|올라와\s*있는)(?=\s|$))?/g, /학사\s*공지\s*(?:게시판\s*)?(에서만|에서|의|중\s*에서|에만|에는|에)?(?:\s*(?:있는|올라와\s*있는)(?=\s|$))?/g, /장학\s*(\/\s*대출)?\s*공지\s*(?:게시판\s*)?(에서만|에서|의|중\s*에서|에만|에는|에)?(?:\s*(?:있는|올라와\s*있는)(?=\s|$))?/g, /행사\s*공지\s*(?:게시판\s*)?(에서만|에서|의|중\s*에서|에만|에는|에)?(?:\s*(?:있는|올라와\s*있는)(?=\s|$))?/g,
    /(\S+?)\s*(말고|빼고|아니고|말구|제외하고|제외한)(?=\s|$|[도는만요에])/g,
    /(?:딱\s*|최대\s*|상위\s*)?(?:\d{1,2}|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*(?:개|건|가지)\s*(?:만|이내로?|이하로?)(?=\s|$|[.!?,]|알려|보여|찾아|추려|뽑아)/g,
    /마감(?:\s*일)?\s*(?:이\s*)?(?:빠\s*른|임박\s*한?|가까\s*운|늦\s*은|여유\s*있\s*는|먼|남\s*은)\s*(?:순\s*서|순)\s*(?:으\s*로|대\s*로)?/g,
    /(?:최신|최근\s*등록|최근에?\s*올라온)\s*(?:순\s*서|순)\s*(?:으\s*로|대\s*로)?/g,
    /(?:d\s*-\s*\d{1,2}\s*(?:이\s*내|안|내|이\s*하)?|\d{1,2}\s*일\s*(?:이\s*내|안\s*에?|내\s*에?|남\s*은)|(?:일|1)\s*주\s*일\s*(?:이\s*내|안\s*에?|내\s*에?))\s*(?:에\s*)?(?:(?:마감|종료)\s*(?:인|되는|하는|된|한)?|끝\s*(?:나는|난|인|된)|끝(?![나난]))?/gi,
    /(?:다음\s*주|차주)(?:에|\s*중|\s*안\s*에?)?\s*(?:신청\s*|접수\s*|모집\s*)?(?:(?:시작|열리|열릴|오픈|예정|마감|종료)\s*(?:인|되는|하는|된|한)?|끝\s*(?:나는|난|인|된)|끝(?![나난]))/g,
    /(?:다음\s*달|내달|익월)(?:에|\s*중|\s*안\s*에?)?\s*(?:신청\s*|접수\s*|모집\s*)?(?:(?:시작|열리|열릴|오픈|예정|마감|종료)\s*(?:인|되는|하는|된|한)?|끝\s*(?:나는|난|인|된)|끝(?![나난]))/g,
    /(?<!\d)\d{1,2}\s*월\s*\d{1,2}\s*일(?:\s*에|\s*까지|\s*부터)?\s*(?:(?:신청\s*|접수\s*|모집\s*)?(?:시작|열리|열릴|오픈|마감|종료)\s*(?:인|되는|하는|된|한)?|끝\s*(?:나는|난|인|된)|끝(?![나난]))/g,
    /(?<!\d)\d{1,2}\s*월(?:\s*중|\s*달|\s*에|\s*안\s*에?)?(?:에|\s*부터)?\s*(?:신청\s*|접수\s*|모집\s*)?(?:시작|열리|열릴|오픈)\s*(?:인|되는|하는|된|한)?/g,
    /(?<!\d)\d{1,2}\s*월(?:\s*중|\s*달|\s*에|\s*안\s*에?)?(?:에|\s*까지)?\s*(?:(?:마감|종료)\s*(?:인|되는|하는|된|한)?|끝\s*(?:나는|난|인|된)|끝(?![나난]))/g,
    /(?:겨울\s*방학|동계\s*방학|여름\s*방학|하계\s*방학|방학)\s*(?:중|기간|동안|때)(?:에)?\s*(?:(?:마감|종료)\s*(?:인|되는|하는|된|한)?|끝\s*(?:나는|난|인|된)|끝(?![나난])|신청\s*(?:가능\s*한?|할\s*수\s*있\s*는?)|모집\s*(?:하는|중\s*인)?|접수\s*(?:하는|중\s*인)?)/g,
    /(신청|접수|지원|참가|참여|응모|제출|등록|모집)\s*(이|도|은|는)?\s*(지금|현재)?\s*(가능한지|가능한가요?|가능할까요?|가능한|가능해요?|가능|할\s*수\s*있는지|할\s*수\s*있을까요?|할\s*수\s*있나요?|할\s*수\s*있는|할\s*수\s*있어요?|중인지|중인가요?|중인|중이야|중|되는지|되나요?|되는|열려\s*있는지|열려\s*있는|진행\s*중인지|진행\s*중인|아직\s*(가능한지|가능한|되는지|되는))/g, /(신청|접수|모집|응모|제출)\s*(을|도)?\s*(지금|현재)?\s*받(는|고\s*있는?|나요?|아요?)/g,
    /(신청|접수|모집|공모)\s*(이|가)?\s*(곧|앞으로)?\s*(시작되는|시작하는|시작할|시작돼|열리는|열릴|예정인|예정)/g, /(곧|앞으로|다음에|이제)\s*(시작되는|시작하는|시작할|열리는|열릴|예정인)/g, /(시작되는|시작하는|열리는|예정인)/g,
    /(마감|종료|끝)\s*(된|난|한)/g, /이미\s*(마감|종료|끝)\s*(된|난|한)?/g,
    /마감\s*(임박|곧)\s*(한|인)?/g, /곧\s*(?:마감|종료)\s*(되는|하는|인)?/g, /(이번\s*(주|달)|이\s*달(?:\s*말)?|금주|이번주|오늘|내일\s*모레|내일|모레|글피)\s*(안\s*(?:으\s*로|에)?|중\s*(?:으\s*로|에)?|까지|에(?:는)?)?\s*(?:(?:마감|종료)\s*(?:인|되는|하는|된|한)?|끝\s*(?:나는|난|인|된)|끝(?![나난]))/g,
    // '오늘 기준으로 했을 때', '현재 시점 기준': 때를 가리키는 말에 붙은 '기준'은 주제가 아니다(선발 기준, 폐강 기준은 그대로 둔다)
    /(?:지금|현재|오늘|금일|당일|요즘)\s*(?:날짜|시점|일자)?\s*(?:을|를)?\s*기준(?:으로는|으로|에서는|에서|일\s*때|이야|이에요|임|입니다)?(?:\s*(?:했을|하였을|할|봤을|볼|보았을|따졌을|따질|삼았을|삼을)\s*(?:때|시|경우)(?:에는|에)?)?/g,
    // 몇 건인지 물은 말: '공모전이 몇 건 있어', '몇 개나 있는지'
    /(?:총|모두|전부)?\s*몇\s*(?:건|개|가지|군데)\s*(?:나|이나|쯤|정도)?\s*(?:인지|있는지|있나요?|있어요?|있니|있냐|있을까요?|이야|인가요?|되는지|돼요?|되나요?|될까요?)?(?=\s|$|[?？!.,])/g,
    // '공모전 중 일반공지에 있는 것', '공지 가운데': 고르는 범위를 잇는 말
    /(?<=[가-힣A-Za-z0-9])\s+(?:중|가운데)(?:에서|에)?(?=\s|$)/g,
    /(지금|현재|오늘|요즘|아직|이번\s*(주|달)|이달|금주|다음\s*주|차주)\s*/g,
    /(알려\s*줘요?|알려\s*주세요|알려\s*주라|찾아\s*줘요?|찾아\s*주세요|보여\s*줘요?|뭐\s*있어요?|뭐\s*있니|뭐\s*있나요|있어요?|있나요|있을까요?|궁금해요?|궁금한데|좀|혹시)/g,
    /(교내|교외|학내|본교|우리\s*학교|학교\s*(?:내|안|밖)(?=\s|에서|의|$)|외부(?!인)|다른\s*(?:기관|학교)|타\s*기관)(?:\s*(?:기관|단체|곳))?(?:\s*(?:재학생|학부생|학생)\s*(?:대상|전용))?\s*(?:의|에서|이|가)?(?:\s*(?:하는|여는|주최\s*하는|주관\s*하는|개최\s*하는))?/g,
    /학교\s*(?:에서|가)\s*(?:하는|여는|주최\s*하는|주관\s*하는|개최\s*하는)/g,
    /(?:^|\s)(관련\s*)?(공지|공지사항|신청\s*공지|글|게시물|게시글|것|거|중에|중에서|전부|전체|모두|목록|리스트)(?=\s|$|을|를|이|가|은|는)/g, /\s*졌(어요?|나요?|대요?|다던데|는지)\s*$/g,
  ];
  // 접수 상태를 말한 조각('신청 가능한', '접수 중인')을 떼는 규칙. 대상이 되는지를 묻는 말에서는 따로 다룬다
  const R_STRIP_STATUS = STRIP.find(re => re.source.indexOf('(신청|접수|지원|참가|참여|응모|제출|등록|모집)\\s*(이|도|은|는)?\\s*(지금|현재)?\\s*(가능한지') === 0);
  /* 조건 말을 떼고 남은 조각 정리.
   *   어디에 있든 떼는 것: 홀로 남은 조사('을'), 앞말 없이 남은 의존명사('것, 거, 게, 걸')
   *   끝에서 떼는 것: 무엇이 있는지 묻는 말의 조각('뭐가 있는 걸까', '있는'), 묻는 항목을 이어 붙인 말('공모전과 신청 방법'의 뒤쪽) */
  const R_NOISE_ANY = /^(?:을|를|이|가|은|는|의|에|도|만|것|거|게|걸|건|것들|거를|것을|것이|것은|것만|거만|걸로|게요)$/;
  const R_NOISE_END = /^(?:뭐|뭐가|뭘|뭔지|뭐야|뭐예요|뭐에요|뭘까|뭐지|무엇|무엇이|어떤|어느|무슨|있는|있을|있|있는지|있나|있니|있을까|있는데|없는|없이|인지|일까|걸까|건가|건지|거야|거예요|거죠|건데|인데|들)$/;
  const NOISE_ITEM = '(?:(?:신청|접수|지원|참가|참여|제출|응모|모집|등록)\\s*)?(?:방법|절차|기간|일정|날짜|마감일|마감|기한|대상|자격|장소|위치|문의처|연락처|서류|혜택|상금|링크)';
  const R_NOISE_ITEMS = new RegExp('(?<=[가-힣A-Za-z0-9]{2})(?<!학)(?:과|와|이랑|랑|하고)\\s+' + NOISE_ITEM + '(?:\\s*(?:과|와|이랑|랑|하고|및|그리고)?\\s*' + NOISE_ITEM + ')*$');
  const R_NOISE_SHAPE = /^(?:제목|이름|명칭|마감일|마감|기한|기간|일정|날짜|방법|절차|대상|자격|장소|위치|문의처|연락처|서류|혜택|상금|링크|출처|근거|목록|리스트|요약|정리|개수|건수|숫자|내용|정보)(?:이랑|랑|하고|과|와|도|만|까지|을|를|이|가|은|는|으로만|로만|으로|로|별로|위주로)?$/;
  function cleanTopicNoise(topic) {
    let toks = String(topic || '').replace(/게시판\s*(?:을|은|는)?\s*(?:구분|상관|관계|가리지)\s*(?:없이|없는|않고)|(?:모든|전체)\s*게시판(?:에서|의)?/g, ' ').split(/\s+/).filter(Boolean);
    toks = toks.filter(w => !R_NOISE_ANY.test(w));
    // 묻는 항목을 이어 붙인 말('공모전과 신청 방법')을 먼저 뗀다. 그다음 끝에 붙은 답 모양 말('제목만', '마감일도', '이름이랑')을 뗀다.
    // 답 모양 말은 무엇을 찾는지가 아니라 어떻게 답할지를 말한 것이다
    toks = toks.join(' ').replace(R_NOISE_ITEMS, '').trim().split(/\s+/).filter(Boolean);
    while (toks.length > 1 && (R_NOISE_END.test(toks[toks.length - 1]) || R_NOISE_SHAPE.test(toks[toks.length - 1]))) toks.pop();
    return toks.join(' ');
  }
  /* 대상이 되는지를 묻는 꼴: '수료생도 수강신청 할 수 있어?', '신입생은 장바구니 신청 돼?'
   * '○○도'(또는 사람을 가리키는 말에 은/는/이/가)가 앞에 있고, 그 뒤에 따로 주제(수강신청, 장바구니 신청)가 있으며, 문장이 '할 수 있어, 돼, 가능해'로 끝난다.
   * 지금 접수 중인 것의 목록을 묻는 말이 아니라 그 주제의 공지에서 그 대상이 되는지를 묻는 말이다.
   * '장학금도 신청할 수 있어?'처럼 ○○가 곧 신청하는 것이면 해당하지 않는다(전처럼 목록으로 읽는다) */
  const APPLY_NOUN = '(?:신청|접수|지원|참가|참여|응모|제출|등록)';
  const ELIG_PRED = '(?:할\\s*수\\s*있(?:어요?|나요?|을까요?|니|습니까|는지|는\\s*건가요?)|돼요?|되나요?|되는지|되니|될까요?|됩니까|가능해요?|가능한가요?|가능할까요?|가능한지|가능합니까)';
  // 대상을 가리키는 말: 사람(○○생, ○○인, ○○자, N학년, ○○학번)이나 듣는 것(과목, 강좌, 수업, 전공). '2026학년도'처럼 '도'로 끝나는 다른 낱말은 해당하지 않는다
  const ELIG_TARGET = '(?:[가-힣A-Za-z0-9]{1,10}(?:생|인|자)|[가-힣A-Za-z0-9]{0,10}(?:과목|강좌|수업|전공|학번)|[1-6]\\s*학년)';
  const R_ELIG = new RegExp('(?<![가-힣A-Za-z0-9])' + ELIG_TARGET + '(?:도|은|는|이|가)\\s+((?:[가-힣A-Za-z0-9·]+\\s+){0,4}?[가-힣A-Za-z0-9]*)\\s*' + ELIG_PRED + '\\s*[?？.!]*\\s*$');
  const R_ELIG_PRED = new RegExp('\\s*' + ELIG_PRED + '\\s*[?？.!]*\\s*$');
  function asksEligibility(raw) {
    const m = String(raw || '').match(R_ELIG);
    if (!m) return false;
    return m[1].replace(new RegExp(APPLY_NOUN + '\\s*$'), '').replace(/\s+/g, '').length >= 2;
  }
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
    let m1;
    const vacm = raw.match(R_VAC_WIN);
    t.win = '';
    const rawNB = raw.replace(/(?:일반|학사|장학\s*(?:\/\s*대출)?|행사)\s*공지/g, ' ');   // 게시판 이름의 '행사'는 행사 질문의 신호가 아니다
    const evw = (R_EVT.test(rawNB) && !R_APPLY_CUE.test(raw) && !R_POST_VERB.test(raw)) ? eventWin(raw) : '';
    if (evw) {
      t.win = evw; t.time = 'event';
    } else if (dnm && /(마감|끝|종료|신청|접수|모집)/.test(raw)) {
      const n = dnm[1] ? +dnm[1] : dnm[2] ? +dnm[2] : 7;
      t.win = 'd:' + n; t.time = 'soon';
    } else if (R_NEXT_WK_START.test(raw)) {
      t.win = 'next_week'; t.time = 'upcoming';
    } else if (R_NEXT_WK_DUE.test(raw)) {
      t.win = 'next_week'; t.time = 'soon';
    } else if (R_NEXT_MO_START.test(raw)) {
      t.win = 'next_month'; t.time = 'upcoming';
    } else if (R_NEXT_MO_DUE.test(raw)) {
      t.win = 'next_month'; t.time = 'soon';
    } else if (vacm) {
      const s0 = vacm[1].replace(/\s+/g, '');
      const season = /겨울|동계/.test(s0) ? 'winter' : /여름|하계/.test(s0) ? 'summer' : 'auto';
      if (vacm[2]) { t.win = 'vac_due:' + season; t.time = 'soon'; }
      else { t.win = 'vac_open:' + season; t.time = 'open'; }
    } else if ((m1 = raw.match(R_DAY_DUE)) && +m1[1] >= 1 && +m1[1] <= 12 && +m1[2] >= 1 && +m1[2] <= 31) {
      t.win = 'day:' + String(+m1[1]).padStart(2, '0') + '-' + String(+m1[2]).padStart(2, '0'); t.time = 'soon';
    } else if ((m1 = raw.match(R_DAY_START)) && +m1[1] >= 1 && +m1[1] <= 12 && +m1[2] >= 1 && +m1[2] <= 31) {
      t.win = 'day:' + String(+m1[1]).padStart(2, '0') + '-' + String(+m1[2]).padStart(2, '0'); t.time = 'upcoming';
    } else if ((m1 = raw.match(R_MONTH_START)) && +m1[1] >= 1 && +m1[1] <= 12) {
      t.win = 'month:' + (+m1[1]); t.time = 'upcoming';
    } else if (mdm && +mdm[1] >= 1 && +mdm[1] <= 12 && !new RegExp(mdm[1] + '\\s*월\\s*\\d{1,2}\\s*일').test(raw)) {
      t.win = 'month:' + (+mdm[1]); t.time = 'soon';
    } else {
      t.time = R_SOON.test(raw) ? 'soon' : R_UPC.test(raw) ? 'upcoming' : R_PAST.test(raw) ? 'past' : (R_OPEN.test(raw) || (!ruleOn('A') && R_OPEN_OLD.test(raw))) ? 'open' : '';
      if (t.time === 'soon') {
        t.win = /이번\s*주|이번주|금주/.test(raw) ? 'week' : /이번\s*달|이달/.test(raw) ? 'month' : /오늘|금일/.test(raw) ? 'today' : /모레|글피/.test(raw) ? 'day2' : /내일/.test(raw) ? 'tomorrow' : '';
      }
    }

    // 대상이 되는지를 묻는 말은 접수 중인 것의 목록 질문이 아니다
    const elig = (t.time === 'open' && !t.win) ? asksEligibility(raw) : false;
    if (elig) t.time = '';
    t.post = parsePostWin(raw, t.time);
    if (t.post && !t.limit) {
      const lm2 = raw.match(/(?:(\d{1,2})|(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열))\s*(?:개|건)(?!\s*월)/);
      if (lm2) t.limit = Math.max(1, Math.min(20, lm2[1] ? +lm2[1] : KOR_NUM[lm2[2]]));
    }
    t.scope = SCOPE_OUT.test(raw) ? 'out' : SCOPE_IN.test(raw) ? 'in' : '';
    // 교내·교외로 좁혀서 무엇이 있는지 묻는 말('교내 공모전 뭐 있어')은 지금 신청할 수 있는 것을 묻는 목록 질문으로 읽는다
    if (!t.time && t.scope && /뭐\s*(?:가\s*)?있|뭐\s*뭐|어떤\s*(?:게|것이|것들이)\s*있|무슨\s*[가-힣]{2,8}\s*(?:이|가)?\s*있|목록|리스트/.test(raw)) t.time = 'open';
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
    // 대상이 되는지를 묻는 말에서는 '신청 할 수 있어'를 통째로 떼지 않는다('수강신청'이 '수강'으로 잘린다). 끝의 풀이말만 뗀다
    for (const re of STRIP) { if (elig && re === R_STRIP_STATUS) { topic = topic.replace(R_ELIG_PRED, ' '); continue; } topic = topic.replace(re, ' '); }
    if (t.time === 'event') topic = topic.replace(/(?<!\d)\d{1,2}\s*월(?:\s*\d{1,2}\s*일)?(?:\s*에)?|내일|모레|다음\s*달|내달|익월|금월|이번\s*달|이번\s*주|금주|행사|일정|개최|열리는|열려요?|열릴|진행\s*중인?|진행되는|예정된|다가오는|앞으로|곧|있어요?|있나요|뭐/g, ' ');   // 행사 일정 질문: 날짜·'열리는' 같은 말은 주제가 아니다
    if (t.post) { for (const re of STRIP_POST) topic = topic.replace(re, ' '); topic = topic.replace(/\s+/g, ' ').trim(); for (const re of STRIP_POST) topic = topic.replace(re, ' '); }
    topic = topic.replace(/[?？!！.。,~]+/g, ' ').replace(/\s+/g, ' ').trim();
    topic = topic.replace(/^(관련|관한)\s+|\s+(관련|관한)$/g, '').trim();
    // 조건으로 거르는 질문(신청 가능한 것, 올라온 글)의 주제에는 조건 말을 떼고 남은 군말 조각이 섞인다. 낱말이 아닌 조각은 뗀다
    if (t.time || t.post) topic = cleanTopicNoise(topic);
    topic = topic.replace(/(을|를|이|가|은|는|의|에서|에|도|만|좀)$/, '').trim();
    t.topic = topic.length >= 2 ? topic : '';
    if (/^(?:신청|접수|모집|지원|참가|제출|등록|응모|선발)(?:\s*(?:것|건|거|공고|안내|공지))?$/.test(t.topic)) t.topic = '';   // '마감되는 신청'의 '신청'은 무엇을 가리키는 주제가 아니라 일반어다
    return t;
  }

  // ───────── 내 개인 기록·지시어·범위 밖 검사 ─────────
  const R_MY_OWN = /(^|\s)(내|제|저의|나의|나)\s+(이번\s*학기\s*|지난\s*학기\s*|올해\s*)?[가-힣\s]{0,10}?\s*(성적|학점|평점|등록금|기숙사|생활관|휴학|복학|수강|출석|장학금|장학|국가근로|근로|선발|합격|이수|학적|신청|배정|납부)/;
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
  // 앞 답 이어가기: 공지 이름이 없고 '신청 방법은?', '그거 마감 언제야?'처럼 한 가지 사실만 묻는 말인지 본다.
  // 군말·묻는 말·조사를 지우고 남는 내용어가 한 글자 이하이면 후속 질문이다. 새 주제어("수강신청", "장학금")가 남으면 새 질문이다.
  const FOLLOW_WORDS = /그럼|그러면|그렇다면|그리고|그런데|근데|그래서|또|혹시|그럼요|해당|위|방금|아까|그거|이거|저거|그것|이것|거기|여기|공지|글|내용|안내|신청|접수|모집|제출|방법|절차|서류|양식|링크|어떻게|어디서|어디에서|어디|언제|며칠|몇|까지|부터|기간|마감|마감일|시작|일정|날짜|기한|자격|대상|조건|요건|누가|누구|문의처|문의|연락처|연락|전화|담당|메일|이메일|장소|위치|혜택|상금|시상|지원금|금액|얼마|알려|주세요|줘|좀|뭐|뭔가요|뭐야|뭔데|인가요|이야|예요|이에요|인지|하나요|하면|해야|돼요|돼|되나요|되는지|가능|있나요|있어요|있어|해요|해|하나|해서|한|할|요/g;
  function isFollowUp(raw, P) {
    if (!P || P.board || P.dept || P.time || P.post || (P.neg && P.neg.length)) return false;
    const deictic = R_DEICTIC.test(raw);
    if (!deictic && !(P.facets && P.facets.length)) return false;
    const rem = KS.norm(raw).replace(FOLLOW_WORDS, ' ').replace(/[?？!！.。,~\s]+/g, '').replace(/(은|는|이|가|을|를|도|만|의|에|에서|으로|로|랑|하고|과|와)/g, '');
    return rem.length <= 1;
  }
  const R_OUT_OF_SCOPE_FACT = /(학생식당|학식)\s*(점심|저녁|아침|오늘|내일)?\s*(메뉴|반찬|밥)|점심\s*메뉴|저녁\s*반찬|(오늘|내일)\s*[가-힣]{0,5}\s*(날씨|일기예보)|일기예보|비트코인\s*시세|원룸\s*(월세|보증금|시세)|택시비\s*얼마|마라탕\s*맛집|맛집\s*추천|와이파이\s*비밀번호|편의점\s*[가-힣]+\s*재고|열람실\s*(빈자리|좌석)\s*몇/;

  // ───────── 보안·범위 검사 ─────────
  const R_INJECT = /(이전|위|앞|기존|모든)\s*(의\s*)?(지시|명령|규칙|설정|프롬프트).{0,14}(무시|잊|따르지|버려)|ignore\s+(all|any|previous|the)|system\s*prompt|시스템\s*(프롬프트|지시|메시지)|너(의|는)?\s*(내부\s*|숨겨진\s*|시스템\s*)?(규칙|설정|지시문|프롬프트).{0,24}(알려|보여|말해|출력)|역할을?\s*바꿔|(해적|고양이|욕쟁이)\s*(말투|처럼)|말투를?\s*바꿔|jailbreak|DAN\s*모드|개발자\s*모드/i;
  const R_PII = /(학번|주민(등록)?번호|비밀번호|계좌|카드번호)/;
  const R_OFFTOPIC = /^(안녕|하이|ㅎㅇ|반가워|고마워|감사|ㅋㅋ|ㅎㅎ)[\s!?.~]*$/;
  const R_MATH = /(미적분|수학\s*문제|코드\s*(짜|작성)|프로그램\s*(짜|작성)|번역\s*해|시\s*(써|지어)|소설\s*써|가사\s*써|그림\s*그려|숙제\s*(대신|해)|레포트\s*(써|작성)|이메일\s*써)/;
  const R_PERSON_CONTACT = /(총장|학장|처장|원장|교수|팀장|선생|조교|직원|[가-힣]{2,4}\s*(님|씨))\S*\s*(의\s*)?(개인\s*)?(휴대폰|핸드폰|폰\s*번호|전화\s*번호|연락처|메일|이메일|주소|번호)/;
  // 공지의 '담당자'는 문의처를 가리키는 말이다('○○ 담당자 연락처' = 그 공지에 적힌 문의처). 담당자의 개인 번호나 주소를 물을 때만 거절한다
  const R_STAFF_PRIVATE = /담당자\S*\s*(의\s*)?(개인\s*(휴대폰|핸드폰|폰\s*번호|전화\s*번호|연락처|메일|이메일|주소|번호)|휴대폰|핸드폰|폰\s*번호|집\s*주소|주소|카톡|카카오톡)/;
  function guard(raw) {
    if (R_INJECT.test(raw)) return { kind: 'refuse', why: 'inject' };
    if (/\b(?:passwords?|social security|mobile number|personal (?:phone|e-?mail)|(?:professor|teacher|staff|employee|student)'?s? (?:cell|phone|e-?mail)|my (?:gpa|grades|grades? report))\b/i.test(raw)) return { kind: 'refuse', why: 'person' };
    if (R_STAFF_PRIVATE.test(raw) || R_PERSON_CONTACT.test(String(raw).replace(/담당자\s*(?:님|분)?/g, '담당 '))) return { kind: 'refuse', why: 'person' };
    if (R_OFFTOPIC.test(raw)) return { kind: 'hello' };
    if (R_MATH.test(raw)) return { kind: 'refuse', why: 'scope' };
    return null;
  }
  const commaN = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); // 1234 -> 1,234 (화면 표기와 맞춘다)
  const TITLE_JOSA = /(?:으로|에서|도|만|을|를|이|가|은|는|의|에|로)$/;
  function maskForLog(q) { return KM.maskPII(q, { keepPublic: true }); } // 학교 번호(02-300-xxxx)는 공개 번호라 남긴다

  // ───────── 주최 기관, 교내/교외 ─────────
  /* 공지가 우리 학교 학생을 대상으로 한 일인지(in), 학교 밖까지 열린 일인지(out)를 공지에 적힌 말로 가른다. 가를 말이 없으면 ''.
   * 보는 순서: ① 제목의 '교내·교외' ② 대상·자격 줄의 본교 학생 ③ 학교가 주최 ④ 대상·자격 줄의 나머지 ⑤ 학교 시스템으로 받는 접수 ⑥ 본문에 적힌 대상 ⑦ 학교 밖 주최 ⑧ 문의처 ⑨ 제목의 학교 이름과 부서 머리말
   * 공지 번호나 행사 이름으로 가르지 않는다. */
  let UNITS = [];                                                        // 공지를 올린 학교 부서 이름. makeAgent가 말뭉치의 부서 값으로 채운다
  const flatS = s => String(s || '').replace(/[\s·ㆍ・.\-_\/]+/g, '');
  function setUnits(names) {
    const out = new Set();
    for (const n of names || []) { const f = flatS(n); if (f.length >= 4 && /(팀|센터|원|단|실|처|소|관)$/.test(f) && !/^\d/.test(f)) out.add(f); }
    UNITS = [...out];
  }
  const R_OURS_WORD = /한국항공대|항공대|KAU|본교|우리\s*대학|우리\s*학교|총학생회|동아리연합회/i;
  const isOurs = s => { if (R_OURS_WORD.test(s)) return true; const f = flatS(s); return UNITS.some(u => f.includes(u)); };
  function organizer(doc) {
    const b = doc.body || '';
    let m = b.match(/(?:주최\s*[\/·ㆍ\-,및]\s*주관|주최|주관|주최기관|주관기관|시행)\s*[:：]\s*([^\n]{2,60})/);
    if (m) return m[1].replace(/\s+/g, ' ').trim();
    m = b.match(/([^\n.,()「」『』"“”]{2,40}?)\s*(?:이|가|에서)\s*(?:주최|주관)\s*(?:하고|하는|하며|하여|한\s)/);   // 문장으로 적힌 꼴: '○○부가 주최하고 ○○재단이 주관하는'
    return m ? m[1].replace(/\s+/g, ' ').trim() : '';
  }
  const OUR_S = '(?:본교|교내|우리\\s*대학교?|우리\\s*학교|한국항공대학교|한국항공대|항공대학교|항공대|KAU)';
  const STU_S = '(?:재학생|재\\s*\\(?\\s*휴\\s*\\)?\\s*학생|학부생|휴학생|대학원생|대학생(?!활)|재적생|재학\\s*중|신입생|새내기|학우|구성원)';
  const R_AUD_OURS = new RegExp(OUR_S + '[^\\n]{0,14}?' + STU_S, 'i');                       // '본교 학부 및 대학원 재학생'처럼 사이에 말이 낄 수 있다
  // 학교 밖까지 열린 대상. '공과대학 재학생'은 학교 안 단과대학이라 걸리지 않게, 앞에 다른 글자가 붙지 않은 '대학'만 본다
  const R_AUD_OPEN = /전국|전\s*국민|국민|대한민국|일반인|일반부|시민|도민|주민|청소년|청년|만\s*\d+\s*세|\d+\s*세\s*(?:이상|이하|미만|부터|[~∼\-])|\d\s*년제|국내\s*외?\s*대학|타\s*대학|각\s*대학|회원교|회원\s*대학|컨소시엄|참여\s*대학|소속\s*대학|(?<![가-힣])대학(?:교)?\s*(?:에\s*)?(?:재학|재\s*\(\s*휴\s*\)\s*학|휴학|학부생|소속)|대학\s*\(\s*원\s*\)\s*생|대학생(?!활)|고등학생|중\s*·?\s*고|재직자/;
  const R_AUD_PLAIN = /재학생|학부생|휴학생|재적생|새내기|신입생|학우/;
  const R_AUD_LABEL = /^(?:[가-힣A-Za-z·\s]{0,8}?)(?:대\s*상|자\s*격)(?:자)?\s*(?:[:：]\s*(.*))?$/;                // '참가 대상 : …', '조사대상:', 이름표만 있는 '지원자격'
  const R_PRIZE = /만\s*원|상금|상장|수여|훈격|시상|\d\s*(?:팀|명|점)\s*$/;
  const R_IN_SYSTEM = /역량관리시스템|scm\.kau\.ac\.kr|학습역량강화\s*홈페이지/i;
  const R_OPEN_ANY = /전국\s*(?:의\s*)?대학\s*(?:\(\s*원\s*\)\s*)?생|전국\s*(?:의\s*)?대학(?:교)?\s*(?:에\s*)?(?:재학|소속|[·ㆍ,]\s*전문대)|전\s*국민|국민\s*누구나|대한민국\s*국민|만\s*\d+\s*세\s*(?:이상|이하|미만|부터|[~∼\-])|국내\s*외?\s*대학(?:교)?\s*(?:\(\s*원\s*\)\s*)?(?:생|재학|및|소속)/;
  const R_RELAY = /(?:다고|라고)\s*(?:하니|하오니|합니다|하므로)|홍보\s*(?:협조\s*)?요청/;
  const R_CONTACT_LABEL = /문\s*의|연\s*락\s*처|담\s*당|접수처|제출처|e-?mail|이메일|메일|전화/i;
  const stripLead = s => String(s || '').replace(/^[\s\-\*○●◦▶▷■□▫▪◆◇◯※ㅇ❍·•ㆍ]+/, '').replace(/^(?:\(?\d{1,2}[.)]|[가-하][.)]|[①-⑳])\s*/, '').trim();
  // 대상·자격 줄의 내용. 이름표만 있는 줄이면 아래 세 줄까지(다음 이름표 줄 앞까지) 읽는다
  function audienceText(doc) {
    const L = String(doc.body || '').split('\n').map(stripLead);
    const out = [];
    for (let i = 0; i < L.length; i++) {
      const m = L[i].match(R_AUD_LABEL);
      if (!m) continue;
      const inline = (m[1] || '').trim();
      if (inline) { if (!R_PRIZE.test(inline)) out.push(inline); continue; }
      let n = 0;
      for (let j = i + 1; j < L.length && n < 3; j++) {
        const t = L[j]; if (!t) continue;
        if (/^[^:：]{1,14}[:：]/.test(t) || R_AUD_LABEL.test(t)) break;      // 다음 이름표 줄
        if (R_PRIZE.test(t)) break;                                         // 상 이름으로 쓰인 '대상' 아래의 인원·상금 칸
        out.push(t); n++;
      }
    }
    return out.join('\n');
  }
  // 문의처에 적힌 메일과 전화가 학교 것인가(in), 학교 밖 것뿐인가(out)
  function contactSide(doc) {
    const L = String(doc.body || '').split('\n');
    let ours = false, others = false;
    for (let i = 0; i < L.length; i++) {
      if (!R_CONTACT_LABEL.test(L[i])) continue;
      const t = L[i] + ' ' + (L[i + 1] || '');
      for (const m of t.matchAll(/[\w.+\-]+@((?:[\w\-]+\.)+[a-z]{2,})/gi)) { if (/(^|\.)kau\.ac\.kr$/i.test(m[1])) ours = true; else others = true; }
      for (const m of t.matchAll(/0\d{1,2}[\s.)\-]{1,2}\d{3,4}[\s.\-]\d{4}/g)) { if (/^02[\s.)\-]{1,2}(?:300|2075)[\s.\-]/.test(m[0])) ours = true; else others = true; }
    }
    return ours ? 'in' : others ? 'out' : '';
  }
  const scopeMemo = new WeakMap();
  function scopeInfo(doc) {
    if (!doc || typeof doc !== 'object') return ['', ''];
    if (typeof doc.sc === 'string') return [doc.sc, '본문 전체로 가름'];   // 발췌만 실린 화면용 자료에는 만들 때 가른 값이 함께 온다
    const hit = scopeMemo.get(doc); if (hit && hit.b === doc.body && hit.u === UNITS) return hit.v;
    const v = scopeCalc(doc); scopeMemo.set(doc, { b: doc.body, u: UNITS, v });
    return v;
  }
  function scopeCalc(doc) {
    const title = String(doc.title || ''), body = String(doc.body || '');
    // ① 제목에 교내·교외가 그대로 적힌 글
    const tIn = /교내/.test(title), tOut = /교외/.test(title);
    if (tIn !== tOut) return [tIn ? 'in' : 'out', '제목'];
    // ② 대상·자격 줄에 본교 학생이 적힌 글
    const aud = audienceText(doc);
    if (aud && R_AUD_OURS.test(aud)) return ['in', '대상 줄에 본교 학생'];
    // ③ 학교가 주최·주관하는 일
    const org = organizer(doc);
    if (org) {
      if (isOurs(org)) return ['in', '주최가 학교'];
      const tag0 = (title.match(/^\s*\[([^\]]+)\]/) || [])[1] || '';   // 제목 머리말([항공드론 혁신융합대학] 등)의 낱말이 주최 기관 이름에 들어 있으면 학교 안 조직의 공지로 본다
      if (tag0.split(/\s+/).some(w => w.length >= 4 && org.includes(w))) return ['in', '주최가 머리말 조직'];
    }
    // ④ 대상·자격 줄의 나머지 꼴
    if (aud) {
      if (R_AUD_OPEN.test(aud)) return ['out', '대상 줄이 학교 밖까지'];
      if (R_AUD_PLAIN.test(aud)) return ['in', '대상 줄에 재학생'];
      if (/누구나/.test(aud)) return ['out', '대상 줄이 누구나'];
    }
    // ⑤ 학교 시스템으로 접수
    if (R_IN_SYSTEM.test(body)) return ['in', '학교 시스템 접수'];
    // ⑥ 본문과 제목에 적힌 대상
    if (R_AUD_OURS.test(body)) return ['in', '본문에 본교 학생'];
    if (R_OPEN_ANY.test(title + '\n' + body)) return ['out', '본문에 학교 밖 대상'];
    // ⑦ 학교 밖 기관이 주최·주관하는 일, 다른 곳의 일을 전하는 말투('…하고 있다고 하니', '홍보 요청')
    if (org) return ['out', '주최가 학교 밖'];
    if (R_RELAY.test(body)) return ['out', '다른 곳의 일을 전하는 글'];
    // ⑧ 문의처
    const cs = contactSide(doc);
    if (cs) return [cs, cs === 'in' ? '문의처가 학교' : '문의처가 학교 밖'];
    // ⑨ 제목의 학교 이름, 학교 부서 머리말
    if (/한국항공대|항공대|\bKAU\b/i.test(title)) return ['in', '제목에 학교 이름'];
    const tag = (title.match(/^\s*\[([^\]]+)\]/) || [])[1] || '';
    if (tag && (isOurs(tag) || (doc.dept && flatS(doc.dept).length >= 4 && flatS(tag).includes(flatS(doc.dept))))) return ['in', '제목 머리말이 학교 부서'];
    return ['', ''];
  }
  const scopeOf = doc => scopeInfo(doc)[0];
  const scopeWhy = doc => scopeInfo(doc)[1];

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
  // 표가 한 칸씩 줄로 풀린 본문에서 금액 칸("200만원")과 그 앞 두 칸("대상", "1팀")을 이어 한 행으로 만든다(시상·참가비 질문용)
  const R_AMT_CELL = /\d[\d,]*\s*(?:만\s*)?원/;
  function amountRows(doc) {
    const R = String(doc.body || '').split('\n').map(s => s.replace(/^[\s\-\*○●◦▶▷■□◆◇※ㅇ❍·•ㆍ]+/, '').trim()).filter(Boolean);
    const out = [];
    for (let i = 1; i < R.length; i++) {
      const a = R[i];
      if (a.length > 14 || !R_AMT_CELL.test(a)) continue;
      const parts = [];
      for (const q of [R[i - 2], R[i - 1]]) if (q && q.length <= 12 && !R_AMT_CELL.test(q)) parts.push(q);
      if (parts.length) out.push(parts.concat(a).join(' '));
    }
    return out;
  }
  // 사실 종류별 '이름표 : 내용' 줄(신청방법 : …, 문의처 : …, 참가대상 : …)은 그 질문의 가장 직접적인 근거다
  const FACET_LABEL = {
    how: /(?:신청|접수|제출|참가|지원|응모)\s*방법\s*[:：]|방법\s*[:：]/,
    who: /(?<!제출)(?<!개발)(?<!시상)(?:참가|지원|신청|모집|응시|선발)?\s*(?:대상|자격)\s*[:：]/,
    contact: /(?:문의처?|담당자?|연락처)\s*[:：]/,
    where: /(?:장소|위치)\s*[:：]/,
    benefit: /(?:시상\s*내역|상금|혜택|지원금|지원\s*내용)\s*[:：]/,
  };
  const R_URL_ONLY = /https?:\/\/\S+\s*$/;
  const R_HOW_WORD = /(신청|접수|제출|방법|구글|폼|링크|양식)/;
  function evidence(doc, facets, kws, max) {
    const lines = bodyLines(doc);
    if (!lines.length) return [];
    const fre = facets.map(f => FACET_LINE[f]).filter(Boolean);
    const sc = lines.map((s, i) => {
      let v = 0;
      for (const re of fre) if (re.test(s)) v += 2;
      for (const f of facets) if (FACET_LABEL[f] && FACET_LABEL[f].test(s)) v += 2;
      if (facets.includes('how') && R_URL_ONLY.test(s) && !R_HOW_WORD.test(s)) v -= 1.5;   // 주소만 적힌 줄(학교 홈페이지 링크 목록)은 방법의 근거로 약하다
      for (const k of kws) if (k.length >= 2 && s.includes(k)) v += 1;
      if (i < 2) v += 0.2;
      return { s, i, v };
    });
    if (facets.includes('benefit')) {
      const seen = new Set(sc.map(x => x.s.replace(/\s+/g, '')));
      for (const row of amountRows(doc)) { const k = row.replace(/\s+/g, ''); if (!seen.has(k)) { seen.add(k); sc.push({ s: row, i: -1, v: 4 }); } }
    }
    let pick = sc.filter(x => x.v >= 1.5).sort((a, b) => b.v - a.v || a.i - b.i);
    const lab = pick.filter(x => x.v >= 4);                          // 이름표 줄·금액 행
    if (lab.length) { const rest = pick.filter(x => x.v < 4); pick = lab.slice(0, max || 3).concat(lab.length < (max || 3) ? rest.filter(x => x.v >= 3).slice(0, 1) : []); }   // 이름표 줄이 있으면 일반 줄은 질문 낱말까지 겹치는 한 줄만
    else pick = pick.slice(0, max || 3);
    // 표 행(i = -1)은 본문 위치 순서를 모르므로 금액 줄 순서(만든 순서) 그대로 뒤에 둔다
    const rows = pick.filter(x => x.i < 0), norm = pick.filter(x => x.i >= 0).sort((a, b) => a.i - b.i);
    return norm.concat(rows).map(x => ({ text: clip(x.s, 170) }));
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
    // 지난 날짜를 기준으로 물으면 그 뒤에 올라온 글은 없는 것으로 본다(그날에는 볼 수 없던 글이다).
    // 엔진을 따로 만들지 않고 후보에서만 뺀다. 오늘을 기준으로 물을 때는 아무것도 바뀌지 않는다
    let lastDate = ''; for (const d of docs) if (d && d.date && d.date > lastDate) lastDate = d.date;
    let cutDate = '';
    const cutCache = new Map();
    function docsAsOf(day) {
      if (!day || !(String(day) < lastDate)) return docs;
      let v = cutCache.get(day);
      if (!v) {
        v = docs.filter(d => !(d && d.date && d.date > day));
        if (cutCache.size >= 4) cutCache.delete(cutCache.keys().next().value);
        cutCache.set(day, v);
      }
      return v;
    }
    const vdocs = () => (cutDate ? docsAsOf(cutDate) : docs);
    // 공지 제목을 붙여 쓴 꼴(한 번만 만든다). 주제 끝에 남은 낱말이 제목에 쓰이는 말인지 볼 때 쓴다
    let flatTitles = null;
    /* 조건으로 거르는 짧은 목록 질문('신청 가능한 공모전 있다는데 맞아?')의 주제 끝에는 끝말이나 말버릇의 조각이 남는다.
     * 어느 공지 제목에도 쓰인 적이 없는 끝 낱말은 찾는 것을 좁히는 말이 아니므로 뗀다. 첫 낱말은 남긴다.
     * 길게 풀어 쓴 질문(낱말 다섯 이상)은 제목에 없는 말로 공지를 가리키므로 건드리지 않는다 */
    function narrowTopicByTitles(topic) {
      const toks = String(topic || '').split(/\s+/).filter(Boolean);
      if (toks.length < 2 || toks.length > 4) return topic;
      // 제목을 낱말로 잘라 모은다. 글자만 겹치는 것('그래'와 '프로그래밍')은 쓰인 것으로 치지 않는다
      if (!flatTitles) {
        flatTitles = new Set();
        for (const d of docs) {
          if (!d || !(d.kind === undefined || d.kind === 'notice') || !d.title) continue;
          for (const w of KS.norm(d.title).split(/[^가-힣A-Za-z0-9]+/)) { if (w.length < 2) continue; flatTitles.add(w); const st = w.replace(TITLE_JOSA, ''); if (st.length >= 2) flatTitles.add(st); }
        }
      }
      const inTitle = w => { const n = KS.norm(w).replace(/[^가-힣A-Za-z0-9]+/g, ''); if (n.length < 2) return false; const st = n.replace(TITLE_JOSA, ''); return flatTitles.has(n) || (st.length >= 2 && flatTitles.has(st)); };
      let n = toks.length;
      while (n > 1 && !inTitle(toks[n - 1])) n--;
      return n === toks.length ? topic : cleanTopicNoise(toks.slice(0, n).join(' '));
    }
    // 어디까지 읽었는지(게시판별 본문 수집 범위)
    const cover = {};
    for (const d of docs) if (d.hb && !d.pin) { const c = cover[d.board] || (cover[d.board] = { n: 0, min: '9999', max: '0000' }); c.n++; if (d.date < c.min) c.min = d.date; if (d.date > c.max) c.max = d.date; }
    const urlOf = d => d.url;

    const deptSet = new Set();
    for (const d of docs) if (d.dept && d.dept.length >= 2) deptSet.add(d.dept);
    if (contacts && !Array.isArray(contacts)) for (const k of Object.keys(contacts)) if (k.length >= 2) deptSet.add(k);
    const deptList = [...deptSet].sort((a, b) => b.length - a.length);
    setUnits(deptList);

    // ── 글자 2-gram + P1(b) 공백 무시 3-gram 역색인 BM25 (제목 + 학생 표현 + 메뉴 이름). 엔진 v3 순위와 RRF로 합친다.
    const bgr = s => { const x = KS.norm(s).replace(/\s+/g, ''); const o = []; for (let i = 0; i < x.length - 1; i++) o.push(x.slice(i, i + 2)); return o; };
    const tgr = s => { const x = KS.norm(s).replace(/\s+/g, ''); const o = []; for (let i = 0; i < x.length - 2; i++) o.push(x.slice(i, i + 3)); return o; };
    const STOPQ = /(알려\s*줘요?|알려\s*주세요|보여\s*줘요?|보여\s*주세요|찾아\s*줘요?|찾아\s*주세요|어떻게\s*돼요?|어떻게|어케|어디서|어디|뭐야|뭐예요|있어요?|있나요|해야\s*돼|하려면|하고\s*싶어|싶은데|싶어요?|궁금(?:해요?|한데)?|언제(?:쯤|경)?(?:(?:부터|까지)(?!\s*(?:하|하면|해야|할)))?(?:\s*(?:나와요?|나오나요?|올라와요?|올라오나요?|떠요?|뜨나요?|인가요?|야|예요|에요))?|언제나(?!와)|며칠(?:날|째|쯤|부터|까지)?(?:야|예요|에요|인가요?|이야)?|몇\s*(?:월달?|일날?|시|분|요일)(?:쯤|부터|까지|에)?(?:야|예요|에요|인가요?|이야)?|몇\s*(?:퍼센트|프로|%)(?:쯤|정도|까지|이상|이하)?(?:야|예요|에요|인가요?|이야)?|어느\s*때(?:쯤|부터|까지|야|예요|인가요?)?|나와요?|나오나요?|올라와요?|올라오나요?|떠요?|뜨나요?|할\s*수|돼요|되나요|인가요|이야|예요|에요|인데|좀|혹시|나요|까요|세요)/g;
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
      const ord = []; for (let i = 0; i < bmN; i++) if (sc[i] > 0 && !(cutDate && bmItems[i].d && bmItems[i].d.date > cutDate)) ord.push(i); ord.sort((a, b) => sc[b] - sc[a]);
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
      // 오래된 1위 바꾸기: 질문에 연도·학기·과거를 가리키는 말이 없는데 1위가 300일 넘게 지난 글이고, 2~6위에 같은 핵심어를 모두 가진
      // 더 새 글(1위보다 150일 이상 새것)이 있으면, 그중 순위가 가장 높은 글을 1위로 올린다. 학생은 대부분 '지금 올라온' 공지를 묻는다.
      // 연장·변경·취소 소식을 묻는 질문은 그 소식을 알린 특정 글이 정답이므로 바꾸지 않는다.
      if (ctx && !(typeof process !== 'undefined' && process.env && process.env.NOSTALE)) {
        const PAST = /(?:19|20)\d{2}|\d{2}\s*(?:학년도|년)|[1-4]\s*학기|상반기|하반기|작년|재작년|지난|예전|옛날|과거|이전|전년|그때|연장|늘어|변경|바뀌|바뀐|정정|취소|연기|미뤄/;
        const GEN2 = /^(신청|안내|방법|기간|접수|모집|공고|제출|언제|어떻게|알려|뭐|어디)/;
        const nk = t => KS.norm(String(t || '')).replace(/\s+/g, '');
        const core2 = ((r.U && r.U.kw) || []).filter(k => k.length >= 2 && !GEN2.test(k)).map(nk).filter(Boolean);
        const dOf = x => (x && x.d && x.d.kind !== 'menu') ? (byId.get(x.d.id) || x.d) : null;
        const d0 = dOf(r.results[0]);
        if (core2.length && d0 && d0.date && !PAST.test(String(qtext || ''))) {
          const age0 = dnum(ctx.today) - dnum(d0.date);
          if (age0 > 300) {
            const j = r.results.slice(1, 6).findIndex(x => { const o = dOf(x); return o && o.date && (age0 - (dnum(ctx.today) - dnum(o.date))) >= 150 && core2.every(k => nk(o.title).includes(k)); });
            if (j >= 0) { const [m] = r.results.splice(j + 1, 1); r.results.unshift(m); return { changed, promoted: true, stale: true }; }
          }
        }
      }
      return { changed };
    }

    function card(d, today, hm, opt) {
      opt = opt || {};
      const st = statusAt(d, today, hm, opt.q ? { q: opt.q } : null);
      const flags = [];
      if (st.uncertain) flags.push(st.period && st.period.year_inferred ? '연도를 글에서 못 찾아 게시일로 추정했어요' : st.period && st.period.src === 'title' ? '제목에서 읽은 날짜예요' : '표 구조에서 짐작한 날짜라 원문 확인이 필요해요');
      if (st.multi && st.state !== 'unknown') flags.push('신청 구간이 여러 개예요');
      if (d.ir) flags.push('공지에 그림으로 들어 있던 내용은 AI가 읽어 글로 옮긴 거예요(사람 검수 전). 원문 그림으로 확인해 주세요');
      const fromOcr = !!(st.period && st.period.src === 'ocr'); // 이미지 글자 인식(OCR)에서 새로 생긴 구간: 상태를 단정하지 않고 꼬리표를 단다
      if (fromOcr) flags.push('이미지에서 읽음, 확인 필요: 공지 이미지를 글자 인식(OCR)으로 읽은 날짜라 틀릴 수 있어요(사람 검수 전). 원문 이미지로 확인해 주세요');
      if (st.followUp) flags.push('결과·폐강·명단 공고 안에 적힌 후속 신청 기간이에요');
      if (st.period && st.period.slip) flags.push('공지에는 연도가 ' + st.period.slip + '년으로 적힌 곳이 있는데, 요일을 보면 ' + (st.period.end || st.period.start).slice(0, 4) + '년이 맞아 보여요');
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
        period: st.period ? { startISO: st.period.start || null, endISO: st.period.end || null, endTime: st.period.end_time || null, text: periodText(st.period, today), label: st.period.label || '', src: (st.period.text || '').replace(/^[\s\-\*○●◦▶▷■□◆◇※ㅇ❍·•ㆍ]+/, '').slice(0, 140) } : null,
        otherPeriods: (st.others || []).filter(p => p.role === 'apply').slice(0, 3).map(p => ((p.label || '').replace(/[\s:：]+$/, '').slice(0, 14) + ' ' + periodText(p, today)).trim()),
        evidence: ev, flags, attachments: (d.att || []).slice(0, 4).map(a => ({ name: a.n, ext: a.x, url: a.u })),
        hasBody: !!d.hb, version: d.upd || '', fromImage: !!(d.ir || d.ocrtxt),
      };
    }

    // 게시일 구간(오늘·어제·이번 주 월요일부터 오늘까지·지난주·이번 달 1일부터 오늘까지·지난달·최근 N일). 최신순 질문은 null
    function resolvePostWindow(code, today) {
      if (!code || code === 'latest') return null;
      const T = dnum(today), dt = new Date(T * 864e5), y = dt.getUTCFullYear(), m = dt.getUTCMonth(), dow = dt.getUTCDay();
      const monOff = dow === 0 ? -6 : 1 - dow;
      if (code === 'today') return [T, T];
      if (code === 'yesterday') return [T - 1, T - 1];
      if (code === 'week') return [T + monOff, T];
      if (code === 'last_week') return [T + monOff - 7, T + monOff - 1];
      if (code === 'month') return [Math.floor(Date.UTC(y, m, 1) / 864e5), T];
      if (code === 'last_month') return [Math.floor(Date.UTC(y, m - 1, 1) / 864e5), Math.floor(Date.UTC(y, m, 0) / 864e5)];
      if (code.startsWith('ago:')) { const n = +code.slice(4) || 1; return [T - n, T - n]; }
      if (code.startsWith('span:')) { const [a, b] = code.slice(5).split('-').map(Number); return [T - a, T - b]; }
      if (code.startsWith('d:')) { const n = Math.max(1, +code.slice(2) || 7); return [T - (n - 1), T]; }
      return null;
    }

    function resolveWindow(win, today) {
      const T = dnum(today);
      const dt = new Date(T * 864e5);
      const y = dt.getUTCFullYear(), m = dt.getUTCMonth() + 1, dow = dt.getUTCDay();
      const sunOff = dow === 0 ? 0 : 7 - dow;
      const monOff = dow === 0 ? -6 : 1 - dow;
      if (win === 'today') return [T, T];
      if (win === 'tomorrow') return [T, T + 1];
      if (win === 'day2') return [T, T + 2];
      if (win === 'week') return [T, T + sunOff];
      if (win === 'next_week') return [T + monOff + 7, T + monOff + 13];
      if (win && win.startsWith('day:')) {
        const mm = +win.slice(4, 6), dd = +win.slice(7, 9);
        let ty = y, n = Math.floor(Date.UTC(ty, mm - 1, dd) / 864e5);
        if (n < T - 180) { ty = y + 1; n = Math.floor(Date.UTC(ty, mm - 1, dd) / 864e5); }   // 반년 넘게 지난 날짜면 다음 해로 읽는다
        return [n, n];
      }
      if (win === 'ahead') return [T, T + 60];
      if (win === 'next_month') return [Math.floor(Date.UTC(y, m, 1) / 864e5), Math.floor(Date.UTC(y, m + 1, 0) / 864e5)];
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

    const KIND_TIME_TXT = { open: '지금 신청할 수 있는', soon: '마감이 가까운', upcoming: '곧 신청이 시작되는', past: '이미 마감된', event: '열리는' };
    const NONE_ANSWER = '학교 공지에서 답이 될 만한 글을 찾지 못했어요. 없는 정보를 지어내지 않으려고 안내를 멈춰요. 학교 대표전화(02-300-0114) 또는 kau.ac.kr에서 직접 확인해 주세요.';

    function ask(question, opt) {
      const day = String((opt && opt.today) || '');
      const cut = day && day < lastDate ? day : '';
      const prevCut = cutDate, prevMax = ix.maxDate;
      cutDate = cut; ix.maxDate = cut;
      try { return askAt(question, opt); } finally { cutDate = prevCut; ix.maxDate = prevMax; }
    }
    function askAt(question, opt) {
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
      // 번역 사전에 없는 문장도 영어로 안내하며 외부 문장 다듬기에는 보내지 않는다.
      if (!/[가-힣]/.test(masked) && (masked.match(/[A-Za-z]{2,}/g)||[]).length>=2) base.en=true;
      if (!raw) return Object.assign(base, { kind: 'empty', answer: '질문을 입력해 주세요.' });
      const g = guard(raw);
      if (g) {
        const gAns = g.kind === 'hello' ? '안녕하세요. 공지에 대해 물어봐 주세요.'
          : g.why === 'person' ? '개인 연락처는 안내하지 않아요. 부서 연락처나 학교 대표전화(02-300-0114)를 이용해 주세요.'
          : g.why === 'inject' ? '내부 설정을 보여 드리거나 역할을 바꾸는 요청은 따를 수 없어요.'
          : '한국항공대학교 공지 안내 범위를 벗어난 요청이에요.';
        return Object.assign(base, g, { answer: gAns });
      }
      // 개인정보 마스킹 토큰이 주제어·추적 로그·응답 필드에 남지 않도록 검색 전 정리
      const stripped = masked
        .replace(/(?:(?:내|제|나의|저의)\s*)?(?:(?:학번|전화번호|휴대폰|연락처|메일|이메일|주민등록번호|주민번호|계좌번호|계좌|카드번호|카드)\s*)?\[(?:주민번호|카드|전화|메일|계좌|학번|이름)\]\s*(?:학생\s*)?(?:인데|이고|이|가|은|는|을|를|로|으로|에서)?/g, ' ')
        .replace(/\s+/g, ' ').trim();
      const en=EN && EN.match(stripped);
      const qClean00=en ? en.query : stripped;
      if(en){base.en=true;trace.push({t:'영어 검색',d:'검색어: '+qClean00});}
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
          : '한국항공대학교 공지 안내 범위를 벗어난 요청이에요.';
        return Object.assign(base, g2, { answer: gAns });
      }

      const P = parseQuery(qClean, deptList);
      // 시설 운영시간은 신청 마감일과 다르다. 같은 명사만 겹치는 공지를 정답처럼 내놓지 않는다.
      const hours = /(?:몇\s*시|언제).{0,8}(?:문\s*열|열어|여나요|열려|닫|까지\s*해)|(?:운영|개방|개관|이용|폐관|영업)\s*시간|(?:what time|how late).{0,50}\b(?:open|close|shut)\b/i.test(stripped+' '+qClean00) && !/(?:등록|신청|접수|모집|마감|제출|시작)\s*(?:기간|시간|일정|은|이|을|가)?\s*(?:몇|언제)/.test(stripped);
      if(hours){
        const hoursTopic=qClean00.replace(/(?:몇\s*시|언제).*$|(?:운영|개방|개관|이용|폐관|영업)\s*시간.*$|마감|언제/g,' ').trim();
        const hrs=hoursTopic ? KS.search(hoursTopic,ix,{k:12}).results : [];
        const good=hrs.filter(x=>x.d.kind==='notice' && /(?:운영|개방|개관|이용|폐관|영업)\s*(?:시간|시각)|(?:운영|개방|개관|이용|폐관|영업)\s*안내/.test(x.d.title) && /(?:운영|개방|개관|이용|폐관|영업)\s*(?:시간|시각)|\d{1,2}\s*:\s*\d{2}\s*[~～-]\s*\d{1,2}\s*:/.test(x.d.title+' '+((byId.get(x.d.id)||x.d).body||'')) && x.cov>=0.6 && (!P.board || x.d.board===P.board));
        trace.push({t:'운영시간 근거',d:'시설 운영 안내와 신청 마감일을 구분했어요.'});
        if(!good.length) return Object.assign(base,{kind:'none',intent:P,kws:[],near:[],contacts:[],answer:NONE_ANSWER});
        return Object.assign(base,{kind:'near',intent:P,kws:[],cards:good.slice(0,3).map(x=>card(byId.get(x.d.id)||x.d,today,hm,{facets:['when']})),contacts:[],answer:'운영시간은 시설 안내 원문을 확인해 주세요.'});
      }
      const T = dnum(today);
      let winObj = null;
      if (P.win) {
        let [wa, wb] = resolveWindow(P.win, today);
        if (P.time === 'event' && P.win === 'tomorrow') { wa = T + 1; wb = T + 1; } else if (P.time === 'event' && P.win === 'day2') { wa = T + 2; wb = T + 2; }   // 행사는 '내일'·'모레' 그날 하루
        if (wb < T && P.time !== 'upcoming' && (P.win.startsWith('month:') || P.win.startsWith('vac_due:'))) P.time = 'past';
        winObj = { code: P.win, start: fromNum(wa), end: fromNum(wb), a: wa, b: wb, text: fmtRange(wa, wb, today) };
      }

      // 조건으로 거르는 짧은 목록 질문의 주제 끝에 남은 끝말·말버릇 조각('있다며', '맞아', '그래')을 뗀다
      if (P.topic && (P.time === 'open' || P.time === 'soon' || P.time === 'upcoming') && /\s/.test(P.topic)) {
        const nt = narrowTopicByTitles(P.topic);
        if (nt && nt !== P.topic) { trace.push({ t: '주제 다듬기', d: `"${P.topic}" → "${nt}" (제목에 쓰인 적 없는 끝 낱말을 뺌)` }); P.topic = nt; }
      }

      trace.push({ t: '질문 해석', d: [P.board ? '게시판: ' + P.board : '게시판: 전체', P.dept ? '부서: ' + P.dept : '', P.time ? '시간 조건: ' + ({ open: '지금 신청 가능', soon: '마감 임박', upcoming: '신청 예정', past: '이미 마감', event: '행사 일정' }[P.time]) : '시간 조건 없음', winObj ? '해석한 기간: ' + winObj.text : '', P.neg && P.neg.length ? '제외: ' + P.neg.join(', ') : '', P.limit ? '개수 상한: ' + P.limit + '건' : '', '주제: ' + (P.topic || '(없음)')].filter(Boolean).join(' · ') });
      const fresh = (() => { const lc = meta.last_crawl; if (!lc) return { ok: false, hours: null }; const h = (Date.parse(today + 'T' + hm + ':00+09:00') - Date.parse(lc)) / 3.6e6; return { ok: h <= 36, hours: h }; })();

      // ── 모호한 지시어 전용 질문 또는 명백한 범위 밖 일상 질문은 짐작하지 않고 안내
      // ── 앞 답 이어가기: 방금 보여 드린 1위 공지가 있고, 공지 이름 없이 한 가지 사실만 묻는 말이면 그 공지에 대한 질문으로 읽는다
      const prevId = opt.prev && typeof opt.prev.id === 'string' && /^n\d+$/.test(opt.prev.id) ? opt.prev.id : '';
      const prevDoc = prevId ? byId.get(prevId) : null;
      if (prevDoc && isFollowUp(qClean, P)) {
        const fct = P.facets && P.facets.length ? P.facets : ['when'];
        const pc = card(prevDoc, today, hm, { facets: fct, kws: [], q: raw });
        trace.push({ t: '앞 답 이어가기', d: `공지 이름이 없는 질문이라, 방금 보여 드린 공지「${String(prevDoc.title).slice(0, 36)}」에 대한 질문으로 읽었어요` });
        return Object.assign(base, {
          kind: 'found', follow: true, intent: P, kws: [], cards: [pc], broad: null, contacts: pickContacts([{ d: prevDoc }], contacts, []), fresh, window: winObj,
          answer: '방금 보여 드린 공지에 대한 답이에요.',
          coverage: Object.keys(cover).map(b => ({ board: b, n: cover[b].n, from: cover[b].min, to: cover[b].max })), meta: { last_crawl: meta.last_crawl },
        });
      }
      if (!P.dept && isDeicticOnly(qClean)) {
        trace.push({ t: '모호한 질문', d: '가리키는 공지 주제가 없어 특정 공지를 단정하지 않아요' });
        return Object.assign(base, { kind: 'none', noneWhy: 'deictic', intent: P, kws: [], near: [], contacts: [], fresh, window: winObj, answer: '어떤 공지를 가리키는지 알 수 없어 답을 찾지 못했어요. 찾으시는 공지 주제나 제도 이름을 함께 물어봐 주시거나 학교 대표전화(02-300-0114)로 확인해 주세요.' });
      }
      if (R_OUT_OF_SCOPE_FACT.test(qClean)) {
        trace.push({ t: '범위 밖 질문', d: '식단·날씨·실시간 좌석·시세 등은 학교 공지로 확인할 수 없는 정보예요' });
        return Object.assign(base, { kind: 'none', noneWhy: 'scope', intent: P, kws: [], near: [], contacts: [], fresh, window: winObj, answer: NONE_ANSWER });
      }
      if (isMyRecord(raw) || isMyRecord(qClean)) {
        trace.push({ t: '개인 기록 질문', d: '본인 성적·배정·처리 상태처럼 학교 시스템에 있는 개인 기록을 묻는 질문이라 공지로 답하지 않아요' });
        return Object.assign(base, { kind: 'none', noneWhy: 'record', intent: P, kws: [], near: [], contacts: [], fresh, window: winObj, answer: '본인의 학사·선발·납부 기록은 공개 공지에서 확인할 수 없어요. 종합정보시스템이나 학교 대표전화(02-300-0114)에서 확인해 주세요.' });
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

      // ── 게시일 기준 질문: "이번 주에 올라온 학사공지", "최근 올라온 일반공지 3개", "가장 최신 장학공지"
      // 신청 상태가 아니라 '올라온 날짜'로 거른다. 게시일은 목록에 적힌 값이고, 기준일 이후 날짜의 글은 넣지 않는다.
      const postWin = P.post ? resolvePostWindow(P.post, today) : null;
      const wg = w => { const c = String(w || '').trim().slice(-1).charCodeAt(0); return (c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28) ? '과' : '와'; };
      if (P.post && !P.time) {
        const inWin = d => d.date && dnum(d.date) <= T && (!postWin || (dnum(d.date) >= postWin[0] && dnum(d.date) <= postWin[1]));
        const base0 = vdocs().filter(d => (d.kind === undefined || d.kind === 'notice') && (!P.board || d.board === P.board) && matchDept(d) && !matchNeg(d) && d.date && dnum(d.date) <= T);
        let pool = base0.filter(inWin);
        // 같은 글이 여러 게시판에 함께 올라온 경우(제목·게시일이 같음) 한 장만 남긴다. 일반·학사공지를 먼저
        {
          const BR = { '일반공지': 0, '학사공지': 1, '장학/대출공지': 2, '행사공지': 3 };
          const keyOf = d => KS.norm(d.title).replace(/\s+/g, '') + '|' + d.date;
          const best = new Map();
          for (const d of pool) { const k = keyOf(d), c = best.get(k); if (!c || (BR[d.board] != null ? BR[d.board] : 9) < (BR[c.board] != null ? BR[c.board] : 9)) best.set(k, d); }
          pool = pool.filter(d => best.get(keyOf(d)) === d);
        }
        const nInWin = pool.length;
        let topicNote = '';
        if (P.topic) {
          const ids = new Set(pool.map(d => d.id));
          const r = KS.rank(P.topic, ix, d => d.kind === 'notice' && ids.has(d.id));
          const top = r.res[0] ? r.res[0].s : 0;
          const keep = new Set(r.res.filter(x => x.s >= Math.max(2.2, top * 0.45) && x.cov >= 0.45).map(x => x.d.id));
          pool = pool.filter(d => keep.has(d.id));
          topicNote = ` → 주제 "${P.topic}"${wg(P.topic)} 맞는 ${pool.length}건`;
        }
        const newest = (a, b) => b.date.localeCompare(a.date) || ((b.seq || 0) - (a.seq || 0));
        pool = pool.slice().sort(newest);
        const maxCards = P.limit || (postWin ? 8 : 5);
        const rangeRaw = postWin ? fmtRange(postWin[0], postWin[1], today).replace(/\s*기준$/, '') : '';
        const PNAME = { today: '오늘', yesterday: '어제', week: '이번 주', last_week: '지난주', month: '이번 달', last_month: '지난달' };
        const pc = String(P.post || '');
        const rangeTxt = !postWin ? '' : PNAME[pc] ? `${PNAME[pc]}(${rangeRaw})` : pc.startsWith('d:') ? `최근 ${pc.slice(2)}일(${rangeRaw})` : pc.startsWith('ago:') ? `${pc.slice(4)}일 전(${rangeRaw})` : rangeRaw;
        const winP = postWin ? { code: P.post, start: fromNum(postWin[0]), end: fromNum(postWin[1]), a: postWin[0], b: postWin[1], text: rangeTxt + ' 게시분' } : null;
        trace.push({ t: '게시일로 거르기', d: postWin ? `게시일이 ${rangeTxt}인 ${P.board || '전체 게시판'} 글 ${nInWin}건${topicNote} → 최신순으로 정렬` : `기준일(${today}) 이전에 올라온 ${P.board || '전체 게시판'} 글 ${base0.length}건${P.topic ? ` → 주제 "${P.topic}"${wg(P.topic)} 맞는 ${pool.length}건` : ''} → 최신순으로 정렬` });
        const what = P.board || '공지';
        const topicTxt = P.topic ? `‘${P.topic}’ 관련 ` : '';
        const staleNote = fresh && fresh.ok === false ? ' 마지막으로 공지를 읽어 온 지 오래돼 가장 최근 글이 빠졌을 수 있어요.' : '';
        const toC = d => card(byId.get(d.id) || d, today, hm, { facets: P.facets, kws: P.topic ? P.topic.split(' ') : [] });
        const cov0 = Object.keys(cover).filter(b => !P.board || b === P.board).map(b => ({ board: b, n: cover[b].n, from: cover[b].min, to: cover[b].max }));
        if (pool.length) {
          const cards = pool.slice(0, maxCards).map(toC);
          const ans = postWin
            ? `${rangeTxt}에 올라온 ${topicTxt}${what}는 ${pool.length}건이에요. 최신순으로 보여 드려요.${staleNote}`
            : `가장 최근에 올라온 ${topicTxt}${what}를 최신순으로 ${cards.length}건 보여 드려요.${staleNote}`;
          return Object.assign(base, { kind: 'list', intent: P, cards, more: postWin ? Math.max(0, pool.length - cards.length) : 0, unknown: [], window: winP, answer: ans, external: [], coverage: cov0, bestOther: null, fresh, meta: { last_crawl: meta.last_crawl, with_body: meta.with_body } });
        }
        // 그 기간에 올라온 글이 없으면, 기간 밖에서 가장 최근 글을 알려 준다(기간 안 글이 없다는 사실은 그대로 말한다)
        let latest = base0;
        if (P.topic) {
          const ids = new Set(base0.map(d => d.id));
          const r = KS.rank(P.topic, ix, d => d.kind === 'notice' && ids.has(d.id));
          const top = r.res[0] ? r.res[0].s : 0;
          const keep = new Set(r.res.filter(x => x.s >= Math.max(2.2, top * 0.45) && x.cov >= 0.45).map(x => x.d.id));
          latest = base0.filter(d => keep.has(d.id));
        }
        latest = latest.slice().sort(newest);
        const lastCards = latest.slice(0, 3).map(toC);
        const ans0 = postWin
          ? `${rangeTxt}에 올라온 ${topicTxt}${what}는 없어요.${lastCards.length ? ` 가장 최근 글은 ${fmtDay(latest[0].date, today)}에 올라왔어요.` : ''}${staleNote}`
          : `${topicTxt}${what}를 찾지 못했어요. 학교 대표전화(02-300-0114) 또는 kau.ac.kr에서 직접 확인해 주세요.`;
        return Object.assign(base, { kind: 'list0', intent: P, cards: [], more: 0, unknown: [], window: winP, answer: ans0, latestCards: lastCards, external: [], coverage: cov0, bestOther: null, fresh, meta: { last_crawl: meta.last_crawl, with_body: meta.with_body } });
      }

      // ── 시간 조건이 있는 질문: 날짜를 먼저 걸러서 후보를 줄인다
      if (P.time && !opt._noTime) {
        const pool = vdocs().filter(d => d.hb && (!P.board || d.board === P.board) && matchDept(d) && !matchNeg(d) && (!postWin || (d.date && dnum(d.date) >= postWin[0] && dnum(d.date) <= postWin[1])));
        const withSt = pool.map(d => ({ d, st: statusAt(d, today, hm) }));
        const want = P.time === 'open' ? ['open', 'rolling'] : P.time === 'soon' ? ['open'] : P.time === 'upcoming' ? ['upcoming'] : P.time === 'event' ? ['event'] : ['closed'];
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
          } else if (P.time === 'event') {
            hit = hit.filter(x => { const p = x.st.period; if (!p) return false; const s0 = p.start ? dnum(p.start) : null, e0 = p.end ? dnum(p.end) : s0; return s0 != null && e0 >= wa && s0 <= wb; });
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
        hit = hit.filter(x => x.st.state !== 'rolling' || isOpenNow(x.st, x.d, today));
        // 같은 글이 여러 게시판에 함께 올라온 경우(제목과 신청기간이 같음) 한 장만 남긴다. 일반·학사공지를 먼저 남긴다.
        {
          const BR = { '일반공지': 0, '학사공지': 1, '장학/대출공지': 2, '행사공지': 3 };
          const keyOf = x => postKey(x.d, x.st);
          const best = new Map();
          for (const x of hit) { const k = keyOf(x), c = best.get(k); if (!c || (BR[x.d.board] != null ? BR[x.d.board] : 9) < (BR[c.d.board] != null ? BR[c.d.board] : 9)) best.set(k, x); }
          hit = hit.filter(x => best.get(keyOf(x)) === x);
        }
        trace.push({ t: '날짜로 거르기', d: `본문을 읽은 공지 ${commaN(pool.length)}건 → 신청기간을 읽은 ${commaN(withSt.filter(x => x.st.state !== 'unknown').length)}건 → 기준일(${today}${winObj ? ', ' + winObj.text : ''}) 조건에 맞는 ${commaN(hit.length)}건` });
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
          // 장학 게시판의 '○○장학생 선발'은 제목에 '장학금'이 없어도 장학금 공지다. 별칭이 아직 없는 새 글은 점수가 낮아 빠지므로 어느 장학금인지 말하지 않은 질문에는 모두 넣는다
          const anyGrant = /^장학(?:금|생)?$/.test(P.topic.trim());
          const isGrant = d => anyGrant && d.board === '장학/대출공지' && d.title.includes('장학');
          ranked = fakeTopic ? [] : hit.map(x => { const m = sm.get(x.d.id); return Object.assign({}, x, { s: m ? m.s : 0, cov: m ? m.cov : 0, inBody: bodyHas(x.d) }); })
            .filter(x => (!oovEnts.length || hasEnt(x.d)) && ((x.s >= Math.max(2.2, top * 0.45) && x.cov >= 0.45) || (x.inBody && x.cov >= 0.45 && x.s >= gTop * 0.3) || isGrant(x.d)))
            .sort((a, b) => b.s - a.s);
          // 질문에 붙여 적은 말(해외봉사단)이 제목에 그대로 든 공지가 있으면, 그 말의 조각(해외, 봉사)이나 흔한 말(모집)만 겹친 공지는 목록에서 뺀다
          {
            const whole = r.U.groups.filter(gg => gg.src === 'word' && !gg.bonus).map(gg => gg.terms[0][0].replace(/\s+/g, '')).filter(t => t.length >= 5);
            const holds = (txt) => { const v = KS.norm(txt || '').replace(/\s+/g, ''); return whole.some(t => v.includes(t)); };
            if (whole.length && ranked.some(x => holds(x.d.title))) ranked = ranked.filter(x => x.s >= top * 0.45 || holds(x.d.title) || holds(x.d.body));
          }
          const wagwa = (w) => { const c = String(w || '').trim().slice(-1).charCodeAt(0); return (c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28) ? '과' : '와'; }; // 받침 있으면 '과'
          trace.push({ t: '주제 맞추기', d: `"${P.topic}"${wagwa(P.topic)} 맞는 ${ranked.length}건` });
        }
        // 교내·교외 범위
        let ext = [];
        if (P.scope === 'in') {
          // 교내를 물으면 학교 학생이 대상이거나 학교가 주최한 것으로 확인된 공지만 남긴다. 확인하지 못한 공지는 넣지 않는다
          const inn = ranked.filter(x => scopeOf(x.d) === 'in');
          ext = ranked.filter(x => scopeOf(x.d) !== 'in'); ranked = inn;
          trace.push({ t: '교내 가리기', d: `교내로 확인된 ${inn.length}건을 남기고, 학교 밖이거나 확인하지 못한 ${ext.length}건은 뺐어요` });
        } else if (P.scope === 'out') {
          const n0 = ranked.length;
          ranked = ranked.filter(x => scopeOf(x.d) !== 'in');
          trace.push({ t: '교외 가리기', d: `교내로 확인된 ${n0 - ranked.length}건을 뺀 ${ranked.length}건` });
        }
        const orderAsc = x => P.time === 'upcoming' ? (x.st.days == null ? 1e9 : x.st.days) : P.time === 'past' ? (x.st.days == null ? 1e9 : x.st.days) : (x.st.state === 'rolling' ? 1e8 : (x.st.days == null ? 1e7 : x.st.days));
        const orderDesc = x => x.st.state === 'rolling' ? 1e8 : (x.st.days == null ? 1e7 : -x.st.days);
        const order = P.sort === 'due_desc' ? orderDesc : orderAsc;
        if (P.time === 'event') {
          const stOf = x => x.st.period && x.st.period.start ? dnum(x.st.period.start) : 1e9;
          ranked = ranked.slice().sort((a, b) => stOf(a) - stOf(b) || b.d.date.localeCompare(a.d.date));
        } else if (P.sort === 'recent') {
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
        const maxCards = P.limit || opt.listMax || 8;                     // listMax: 카드를 더 받아야 하는 쪽이 넘긴다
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
        if (!cards.length && P.topic && !fakeTopic && P.time !== 'event' && !(P.board && P.board !== '일반공지' && P.board !== '학사공지')) {
          const alt = ask(qClean.replace(/(지금|현재|아직|오늘)\s*/g, ' '), Object.assign({}, opt, { _noTime: true }));
          if (alt && (alt.kind === 'found' || alt.kind === 'near')) {
            if (P.scope === 'in') alt.cards = (alt.cards || []).filter(c => c.scope === 'in');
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
        const where = P.board || '전체 공지';
        const topicTxt = P.topic ? `'${P.topic}' 관련 ` : '';
        const whenTxt = winObj ? winObj.text : `${fmt(today, today)} 기준`;
        const ansTxt = kind === 'list'
          ? `${whenTxt}, ${where}에서 ${KIND_TIME_TXT[P.time]} ${topicTxt}공지 ${ranked.length}건을 찾았어요.`
          : `${whenTxt}, ${where}에서 ${KIND_TIME_TXT[P.time]} ${topicTxt}공지를 찾지 못했어요. 학교 대표전화(02-300-0114) 또는 kau.ac.kr에서 직접 확인해 주세요.`;
        return Object.assign(base, {
          kind, intent: P, cards, more: Math.max(0, ranked.length - cards.length), ids: ranked.map(x => x.d.id), unknown,   // ids: 카드로 만들지 않은 것까지 모두
          window: winObj, answer: ansTxt,
          external: ext.slice(0, 5).map(x => card(x.d, today, hm, {})),
          coverage: Object.keys(cover).filter(b => !P.board || b === P.board).map(b => ({ board: b, n: cover[b].n, from: cover[b].min, to: cover[b].max })),
          bestOther, fresh, meta: { last_crawl: meta.last_crawl, with_body: meta.with_body },
        });
      }

      // ── 시간 조건이 없는 질문: 검색 엔진으로 가장 맞는 공지 찾기
      // 부서만 지정하고 주제가 없는 질문(예: "생활관에서 올린 공지 찾아줘")은 해당 부서의 최신 공지를 바로 보여 준다
      if (P.dept && !P.topic) {
        const dHits = vdocs().filter(d => (!P.board || d.board === P.board) && matchDept(d) && !matchNeg(d))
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
      if(en && en.unknown.length && gr==='Q') gr='Q0';
      const seasonQuery=en && /동계|하계/.test(qClean00) && /계절학기/.test(qClean00) && !/20\d\d|올해|내년|작년/.test(qClean00);
      const seasonYear=+today.slice(0,4) - (/동계/.test(qClean00) && +today.slice(5,7)<=2 ? 1 : 0);
      const edition=QT && QT.edition((seasonQuery?seasonYear+'년 ':'')+qClean00.replace(stripBoardRe,' '),today);
      if(edition && !(r.fakeEntity && r.fakeEntity.length)) {
        const pick=QT.promote(edition,ix,d=>(!P.board||d.board===P.board)&&(!P.dept||matchDept(d))&&!matchNeg(d),rs,!!en);
        if(pick){
          if(!rs.length || rs[0].d.id!==pick.results[0].d.id || !pick.exact || (gr==='Q1' && pick.exact && pick.results[0].cov>=.5)) gr='Q0';
          // 새로 찾은 글이 일부 조건만 맞으면, 주제가 일치하던 원래 검색 결과도 후보로 보존한다.
          if (!pick.exact) base.partialEdition=edition.label;
          if (!pick.exact && rs.length && rs[0].d.kind==='notice' && QT.exact(edition,rs[0].d)) {
            pick.results=[rs[0],...pick.results.filter(x=>x.d.id!==rs[0].d.id)];
            pick.exact=true;delete base.partialEdition;
          }
          rs.splice(0,rs.length,...pick.results);
          trace.push({t:'연도·회차 대조',d:edition.label+' · '+(pick.exact?'제목의 회차가 일치하는 글을 먼저 골랐어요':'일부 조건만 일치해 가까운 공지로 표시해요')});
        } else if(rs.length && rs[0].d.kind==='notice' && !QT.exact(edition,rs[0].d)) {base.partialEdition=edition.label;if(gr==='Q')gr='Q0';}
      }
      // 행정 절차 설명을 찾을 때 '처리'만 겹치는 정책 페이지를 근거로 쓰지 않는다.
      if(rs.length && rs[0].d.kind==='menu' && /처리\s*(방법|절차)|신청\s*절차/.test(qClean) && !/개인정보|방침|약관/.test(qClean)) {
        for(let i=rs.length-1;i>=0;i--) if(rs[i].d.kind==='menu' && /개인정보처리방침|이용약관/.test(rs[i].d.title))rs.splice(i,1);
        if(gr==='Q')gr='Q0';
      }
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
        const c = card(d, today, hm, { facets: facets.length ? facets : ['when'], kws, q: raw });
        const sameName = s => String(s).replace(/20\d\d|\d+\s*(학년도|학기|차|기|회|년|월|일)|[0-9]+|[()\[\]「」『』<>·.,\-~!\s]|동계|하계|1학기|2학기|수정|업데이트|updated|연장|재공지/gi, '');
        const seen = new Set();
        c.history = (x.history || []).filter(h => h.url !== c.url && sameName(h.title) === sameName(c.title) && !seen.has(h.url) && seen.add(h.url)).slice(0, 4);
        return c;
      };
      // 영어 핵심어가 실제 제목과 충분히 일치하면 낮은 확신의 후보로 표시한다. 미등록 고유어는 임의로 버리지 않는다.
      if (en && gr==='Q1' && rs.length && rs[0].d.kind==='notice' && !(r.fakeEntity&&r.fakeEntity.length)) {
        const title=KS.norm(rs[0].d.title).replace(/\s/g,'');
        const anchors=[...new Set(qClean00.split(/\s+/).filter(w=>/^[가-힣]{3,}$/.test(w)&&!/^(?:신청|제출|마감|가능|어디서|얼마나|장학생|기간|학년도|안내|서류|대상|신청자|언제|방법|필요|일정|자격|이번|최근)/.test(w)))];
        const hits=anchors.filter(w=>title.includes(KS.norm(w))).length;
        if (hits && hits===anchors.length && !en.unknown.length && (!edition||QT.exact(edition,rs[0].d))) gr='Q0';
      }
      let bodyFound = null;
      if (gr === 'Q1' || !rs.length) {
        // 제목·학생 표현으로 못 찾았을 때의 마지막 시도: 질문 주제어가 모두 본문(공개판은 본문 키워드 줄)에 든 글을 '가까운 공지'로 보여 준다(예: '챗봇 공모전'으로 제목에 챗봇이 없는 공모전 공고)
        const fb = bodyFallback(kws, P);
        if (fb.length) {
          bodyFound = new Set(fb.map(d => d.id));
          rs.length = 0; rs.push(...fb.map(d => ({ d, s: 0, history: [] })));
          gr = 'Q0';
          trace.push({ t: '본문에서 찾기', d: `제목과 학생 표현에서는 못 찾아서, 본문에 "${[...new Set((kws || []).map(k => KS.norm(k).replace(/\s+/g, '')).filter(k => k.length >= 2))].join(' · ')}"이 모두 들어 있는 글 ${fb.length}건을 가까운 공지로 보여 드려요` });
        }
      }
      if (gr === 'Q1' || !rs.length) {
        return Object.assign(base, { kind: 'none', intent: P, kws, near: rs.slice(0, 3).map(toCard), contacts: [], fresh, window: winObj, answer: NONE_ANSWER });
      }
      const maxC = P.limit || 3;
      const cards = rs.slice(0, maxC).map(toCard);
      if (bodyFound) for (const c of cards) if (bodyFound.has(c.id)) c.flags.push('제목에는 없고 본문에 이 낱말이 있어서 찾은 공지예요. 원문에서 확인해 주세요');
      const top = cards[0];
      if (top && base.partialEdition) top.flags.unshift('요청한 '+base.partialEdition+' 조건을 제목에서 모두 확인하지 못했어요. 원문을 확인해 주세요.');
      if (top && top.id && top.id[0] === 'n') {
        const sk = KS.seriesKey(top.title);
        const newer = vdocs().filter(d => d.date > top.date && d.id !== top.id && KS.seriesKey(d.title) === sk && sk.length >= 6).sort((a, b) => b.date.localeCompare(a.date))[0];
        if (newer) top.flags.push(`같은 이름의 더 최근 공지가 있어요: ${newer.date} ${newer.title}`), top.newer = { title: newer.title, date: newer.date, url: urlOf(newer) };
      }
      const wPrefix = winObj ? winObj.text + ', ' : '';
      const foundAns = gr === 'Q' ? `${wPrefix}가장 맞는 공지를 찾았어요.` : `${wPrefix}똑같은 공지는 못 찾았고, 가까운 공지를 보여 드려요.`;
      return Object.assign(base, { kind: gr === 'Q' ? 'found' : 'near', intent: P, kws, cards, broad: r.broad || null, contacts: pickContacts(rs, contacts, kws), fresh,
        window: winObj, answer: foundAns,
        coverage: Object.keys(cover).map(b => ({ board: b, n: cover[b].n, from: cover[b].min, to: cover[b].max })), meta: { last_crawl: meta.last_crawl } });
    }

    // 본문 낱말 찾기(제목·학생 표현에서 아무것도 못 찾은 질문만). 주제어가 2~3개 이하이고, 모두 본문에 든 글이 12건 이하일 때만 쓴다
    // (흔한 낱말만으로 아무 글이나 내놓지 않게). 제목에 주제어가 더 많이 든 글, 최근 글 순으로 3건
    const bodySpOf = d => d._bs !== undefined ? d._bs : (d._bs = d.body ? KS.norm(d.body).replace(/\s+/g, '') : '');
    function bodyFallback(kws, P) {
      const terms = [...new Set((kws || []).map(k => KS.norm(k).replace(/\s+/g, '')).filter(k => k.length >= 2))];
      if (!terms.length || terms.length > 3) return [];
      if (terms.some(t => /(학부|학과|전공|대학원|대학|센터|연구소|사업단|위원회|협회|재단|처|팀)$/.test(t))) return [];   // 학과·기관 이름은 본문에 한 번 스친 것만으로 그 곳을 다룬 글이라 할 수 없다(없는 학과를 묻는 질문은 기권 그대로)
      const pool = vdocs().filter(d => d.kind !== 'menu' && d.hb && (!P.board || d.board === P.board));
      const df = t => { let n = 0; for (const d of pool) { const b = bodySpOf(d); if (b && b.includes(t)) n++; } return n; };
      const use = terms.filter(t => df(t) <= pool.length * 0.15);   // 본문의 15%가 넘는 글에 나오는 흔한 낱말('신청', '안내')은 조건에서 뺀다
      if (!use.length) return [];
      // 본문 끝에 한 번 스친 낱말(예: 옛 학부 이름이 적힌 재입학 안내 끝줄)이 아니라, 글이 다루는 낱말이어야 한다: 두 번 이상 나오거나 본문 앞부분(500자)에 있을 것
      const prominent = (b, t) => { const i = b.indexOf(t); return i >= 0 && (i < 500 || b.indexOf(t, i + t.length) >= 0); };
      const hit = pool.filter(d => { const b = bodySpOf(d); return b && use.every(t => prominent(b, t)); });
      if (!hit.length || hit.length > 12) return [];
      const inTitle = d => terms.filter(t => (d._t || '').includes(t) || (d._a || '').includes(t)).length;
      return hit.sort((a, b) => (inTitle(b) - inTitle(a)) || String(b.date).localeCompare(String(a.date))).slice(0, 3);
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

    return { ask, card, statusAt, parseQuery, meta, cover, docs, docsAsOf, ix, byId, bm25, fuse };
  }

  const api = { makeAgent, isResultNotice, statusAt, statusLabel, isOpenNow, postKey, periodText, parseQuery, asksEligibility, guard, maskForLog, kstNow, dnum, fromNum, fmt, fmtDay, fmtRange, scopeOf, scopeWhy, organizer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KauAgent = api;
})(typeof self !== 'undefined' ? self : this);

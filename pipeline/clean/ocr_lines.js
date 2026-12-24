// 이미지에서 잘못 읽은 글을 덜어 낸다. 글로 올라온 공지에 실제로 쓰인 글자 조합과 낱말을 배워 두고,
// 그림에서 읽은 줄에만 적용한다. 특정 공지 번호로 나누지 않는다.
const HR = /[가-힣]+/g,
  ONE = new Set([
    ...'본총각전및등첫단위이그제타현신구약월화수목금토일년분초중고대소남여팀명개인부회차층호실관동원점시때곳것수더또꼭매저내외상하좌우앞뒤즉예주참',
  ]);
const SURNAME = new Set([
  ...'김이박최정강조윤장임한오서신권황안송전홍유고문양손배백허남심노곽성차주우민류나진지엄채원천방공현함변염추도석선설마길연표명기반왕옥육인맹제모탁국',
]);
const LAT = /^(?:AI|IT|QR|PC|TV|OT|ID|UI|UX|VR|AR|XR|MR|KT|SK|LG|CJ|UN|EU|US|UK|LC|RC|PM|AM|HW|SW|NX|3D|2D|PPT|PDF|KAU|LMS|SMS|TEL|CEO|MOU|NCS|IR)$/i;
const ORG = /(?:과|팀|실|처|부|센터|재단|협회|위원회|대학|대학교|연구원|사업단|리조트|호텔|시스템)$/;
const NUMBERED = /^(?:\d{1,2}\s*[.)]\s*[가-힣]|[①-⑳]|[가-하]\s*\.\s*[가-힣])/;
const LABEL =
  /^(?:\d{1,2}\s*[.)]|[①-⑳]|[가-하]\s*\.|(?:신청|접수|모집|제출|납부|등록|교육|체험|행사|공모|응모|지원|참가|참여|활동|운영|선발|발표|문의|퀴즈|이벤트)?\s*(?:기간|대상|방법|서류|자격|장소|일시|일정|문의처|문의|혜택|시상|절차|내용|기한))/;
function learn(docs) {
  const bi = new Map(),
    word = new Map(),
    pre = new Map();
  const add = t => {
    for (const m of t.matchAll(HR)) {
      const w = m[0];
      word.set(w, (word.get(w) || 0) + 1);
      if (w.length > 2) {
        const p = w.slice(0, 2);
        pre.set(p, (pre.get(p) || 0) + 1);
      }
      for (let i = 1; i < w.length; i++) {
        const k = w.slice(i - 1, i + 1);
        bi.set(k, (bi.get(k) || 0) + 1);
      }
    }
  };
  // 제목과 첨부 이름은 사람이 친 글이라 그림 공지 것도 배운다
  for (const d of docs) {
    add(d.title);
    add((d.att || []).map(a => a.n || a[0] || '').join(' '));
    if (!d.ocr) add(d.body || '');
  }
  return { bi, word, pre, near: nearIndex(word) };
}
// 자모 하나만 잘못 읽힌 긴 낱말: 글로 올라온 공지에 한 번도 없는 네 글자 이상 낱말이, 자주 쓰는 낱말과 한 글자의 자모 하나만 다르고 그 글자가 끝 글자(조사)가 아닐 때만 바로잡는다
const jamo = c => {
  const x = c.charCodeAt(0) - 0xac00;
  return [Math.floor(x / 588), Math.floor((x % 588) / 28), x % 28];
};
function nearIndex(word) {
  const m = new Map();
  for (const [w, n] of word)
    if (n >= 20 && w.length >= 4)
      for (let i = 0; i < w.length - 1; i++) {
        const k = w.slice(0, i) + '*' + w.slice(i + 1);
        if (!m.has(k)) m.set(k, []);
        m.get(k).push([w, n]);
      }
  return m;
}
function typo(w, L) {
  const find = x => {
    let best = null;
    for (let i = 0; i < x.length - 1; i++)
      for (const [c, n] of L.near.get(x.slice(0, i) + '*' + x.slice(i + 1)) || []) {
        const a = jamo(x[i]),
          b = jamo(c[i]);
        if ((a[0] !== b[0]) + (a[1] !== b[1]) + (a[2] !== b[2]) === 1 && (!best || n > best[1])) best = [c, n];
      }
    return best;
  };
  if (w.length < 4 || L.word.has(w)) return w;
  const f = find(w);
  if (f) return f[0];
  if (w.length > 4 && !L.word.has(w.slice(0, 4)) && !(L.pre.get(w.slice(0, 2)) > 2)) {
    const p = find(w.slice(0, 4));
    if (p && p[1] >= 300) return p[0] + w.slice(4);
  }
  return w;
}
function wordKind(w, L) {
  if (w.length === 1) return ONE.has(w) ? 'ok' : 'weak';
  if ((L.word.get(w) || 0) >= (w.length === 2 ? 2 : 1)) return 'ok';
  if (w.length === 2) return (L.word.get(w) || 0) + (L.pre.get(w) || 0) >= 2 ? 'ok' : 'weak';
  if (ORG.test(w) && w.length >= 4) return 'ok';
  let r = 0;
  for (let i = 1; i < w.length; i++) {
    const f = L.bi.get(w.slice(i - 1, i + 1)) || 0;
    r += f === 0 ? 1 : f < 4 ? 0.6 : 0;
  }
  const q = r / (w.length - 1);
  if (w.length === 3) return q >= 0.95 && !SURNAME.has(w[0]) ? 'strong' : 'ok';
  return (q >= 0.5 || (w.length >= 6 && q >= 0.42)) && r >= 1.6 ? 'strong' : 'ok';
}
const known = (w, L) => (L.word.get(w) || 0) >= 1 || (L.pre.get(w.slice(0, 2)) || 0) >= 3;
function tokenKind(t, L) {
  if (/https?:|www\.|@[\w.]{3}|\.(?:com|kr|net|org)\b/i.test(t)) return 'ok';
  if (/[가-힣A-Za-z][ㄱ-ㅎㅏ-ㅣ]|[ㄱ-ㅎㅏ-ㅣ][가-힣A-Za-z]|\/[←→↑↓]|[←→↑↓]\//.test(t)) return 'strong';
  if (/\d(?![년월일시분초차회학점호층명원개기급권부주만천백억세살종편장])[가-힣]\d/.test(t)) return 'strong';
  if (/\)\d['’][A-Z]|^[가-힣]['’][가-힣]{2,}[A-Z]$/.test(t)) return 'strong';
  if (/[A-Z][가-힣][A-Z0-9]|[A-Z]['’][A-Z]|[가-힣][A-Z]{1,3}[가-힣]\d|[가-힣]\[[가-힣]\d/.test(t)) return 'strong';
  const lh = t.match(/^[^가-힣A-Za-z]*[A-Z]([가-힣]{1,3})[^가-힣A-Za-z]*$/);
  if (lh && !/^[인의는은이가를을로와과도에만및동관형급반조호등]$/.test(lh[1]) && (lh[1].length === 1 || !known(lh[1], L))) return 'strong';
  const hl = t.match(/^[^가-힣A-Za-z]*([가-힣]{2,})[A-Z][^가-힣A-Za-z]*$/);
  if (hl && !known(hl[1], L)) return 'strong';
  if (!/[가-힣A-Za-z]/.test(t) && /\(\)|[~.:]\.\d|\d[~.:]{2,}/.test(t)) return 'weak';
  if (/\d{2,}/.test(t) && !/[가-힣]{3,}/.test(t)) return 'ok';
  const hs = t.match(HR) || [];
  if (hs.length) {
    const k = hs.map(w => wordKind(w, L));
    if (k.includes('strong')) return 'strong';
    return k.every(x => x === 'weak') ? 'weak' : 'ok';
  }
  if (/[A-Za-z]/.test(t)) {
    const a = t.replace(/[^A-Za-z]/g, '');
    return a.length >= 3 || LAT.test(t.replace(/[^A-Za-z0-9]/g, '')) ? 'ok' : 'weak';
  }
  return /\d/.test(t) ? 'ok' : 'weak';
}
const syl = s => (s.match(/[가-힣]/g) || []).length;
const labelOnly = s =>
  /^(?:\d+\s*[.)]\s*)?(?:[가-힣]{2,4}\s*){0,2}(?:장소|일시|기간|대상|방법|문의|문의처|서류|자격|내용|일정|절차|혜택)\s*[:：]?$/.test(s.trim());
function line(s, L) {
  // 날짜 뒤 빈 괄호, 숫자 0이 '()'로 읽힌 덩어리, 날짜 사이 '='로 읽힌 물결표
  const raw0 = s;
  s = s
    .replace(/(일|\d\.)\(\)/g, '$1')
    .replace(/\([가-힣]?\|{1,2}[가-힣]?\)\s*/g, '')
    .replace(/(\d{1,2}\.\s?\d{1,2}\.?)\s*=\s*(?=\d{1,2}\.\s?\d{1,2})/g, '$1~')
    .replace(/\)\s+\)(?=\d)/g, ') ')
    .replace(/(^|[\s(])A(?=융합(?:대학|전공|학부))/g, '$1AI')
    .replace(/(^|\s)Al(?=\s[A-Z가-힣])/g, '$1AI');
  s = s
    .replace(/(^|\s)\S*\(\)\S*(?=\s|$)(?:\s+(?:\S*\(\)\S*|[^\s가-힣A-Za-z]{1,6}|[가-힣A-Za-z])(?=\s|$))*/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (s !== raw0 && labelOnly(s)) return '';
  // 줄 앞에 남은 기호 묶음과 뜻 없는 괄호
  s = s
    .replace(/^(?:(?:<{2,}|<(?=\s*[<>:;])|>+|[=_^`|\\←→↑↓]+|:(?=\s))\s*)+(?:[을를이가은는]\s)?\s*/, '')
    .replace(/^\([가-힣0-9]{2,8}\)\s*[:：]\s*(?=\d{1,2}\s*[.)])/, '')
    .replace(/\s(?:o\s){1,3}/g, ' ');
  // 앞머리에 홀로 남은 홑자모까지는 잘못 읽은 것으로 본다
  s = s
    .replace(/^.{0,18}?(?:^|[\s)])[ㄱ-ㅎㅏ-ㅣ](?=\s)(?:\s+[^\s가-힣\dA-Za-z(\[「○□■●]{1,2}(?=\s))?\s*(?=.{10})/, m =>
      /[ㅁㅇ]\s*$/.test(m) && m.trim().length === 1 ? m : '',
    )
    .replace(/^(?:으나|이나|으로|에서)\s*,?\s*(?=[가-힣])/, '');
  s = s
    .replace(/(^|\s)[ㅁㅇ](?=[가-힣])/g, '$1□ ')
    .replace(/(^|\s)[OQ](?=[가-힣]{1,2}(?:\s|[가-힣]))/g, '$1○ ')
    .replace(/^(?:[{(]|[a-zA-Z])\s+([가-힣])\s+/, (m, a) => (ONE.has(a) && a !== '음' ? m : ''));
  // 같은 말이 바로 이어 두 번 읽힌 것
  for (let i = 0; i < 4; i++) s = s.replace(/(^|\s)(\S.{2,40}?)\s+\2(?=\s|$|[,.])/g, '$1$2').replace(/(\S{5,}),?\s*\1/g, '$1');
  if (/[ㄱ-ㅎㅏ-ㅣ]/.test(s) && syl(s) < 3) return '';
  let tk = s.split(/\s+/).filter(Boolean),
    k = tk.map(t => tokenKind(t, L));
  if (k.includes('strong')) {
    // 뜻 없는 기호 묶음까지 섞인 줄은 통째로 뺀다
    if (/[‘’'"]\s*@|@[-/]|@\d(?!\w*\.)/.test(s)) return '';
    const del = k.map(x => x === 'strong');
    for (let ch = true; ch;) {
      ch = false;
      for (let i = 0; i < k.length; i++)
        if (!del[i] && k[i] === 'weak' && (del[i - 1] || del[i + 1])) {
          del[i] = true;
          ch = true;
        }
    }
    const a = del.indexOf(true),
      b = del.lastIndexOf(true),
      left = tk.slice(0, a).join(' '),
      right = tk.slice(b + 1).join(' ');
    if (a === 0) s = right;
    else if (b === tk.length - 1) s = left;
    else if (LABEL.test(right)) s = right;
    else if (syl(left) >= 10) s = left;
    else if ((a === b && tk[a].length <= 5) || (labelOnly(left) && /\d/.test(right))) s = left + ' ' + right.replace(/^\)\s*/, '');
    else s = '';
    if (labelOnly(s) || (syl(s) < 4 && !/\d{2,}-\d{3,}/.test(s))) return '';
    tk = s.split(/\s+/);
    k = tk.map(t => tokenKind(t, L));
  }
  // 줄 앞에 붙은 찌꺼기: 뒤에 번호나 항목 이름이 이어질 때만 뗀다
  let n = 0;
  while (n < tk.length && n < 5 && k[n] === 'weak' && !LABEL.test(tk.slice(n).join(' '))) n++;
  if (
    !n &&
    tk.length > 2 &&
    NUMBERED.test(tk.slice(1).join(' ')) &&
    !NUMBERED.test(s) &&
    !(tk[0].match(HR) || []).some(w => known(w, L)) &&
    /[가-힣]/.test(tk[0])
  )
    n = 1;
  if (n && (LABEL.test(tk.slice(n).join(' ')) || (/^[가-힣]{2}\W/.test(tk[0]) && !L.bi.get(tk[0].slice(0, 2))))) s = tk.slice(n).join(' ');
  s = s
    .replace(
      /^[({\[]\s*([가-힣]{1,3}|[A-Z]{1,2})\s*[)\]}]?\s*(?:[을를이의]\s*)?[-:>]*\s*(?=(?:\d{1,2}\s*[.)]\s*)?(?:신청|접수|제출|모집|문의|지원|참가))/,
      (m, w) => (/[가-힣]/.test(w) && (w.length === 1 ? ONE.has(w) : known(w, L)) ? m : ''),
    )
    .replace(/^[0OQ]\s?(?=(?:신청|접수|제출|모집|문의|지원|참가|이메일|전화|시험|추진|공동|이수)\S*)/, '○ ');
  s = s.replace(/^((?:문의처|문의|연락처)\s*[:：]?\s*)([가-힣]{2})\s+(?=0\d{1,2}[-)])/, (m, a, b) => ((L.word.get(b) || 0) < 2 ? a : m));
  return s.replace(HR, w => typo(w, L)).trim();
}
module.exports = { learn, line, wordKind, tokenKind };

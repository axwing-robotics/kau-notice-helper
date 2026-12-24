// 공지 글에서 깨져 보이는 글자를 바로잡는다. 뜻이 바뀌지 않는 것만 고친다.
const ENT = {
  lt: '<',
  gt: '>',
  quot: '"',
  amp: '&',
  apos: "'",
  nbsp: ' ',
  middot: '·',
  bull: '•',
  hellip: '…',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  rarr: '→',
  larr: '←',
  times: '×',
  deg: '°',
  copy: '©',
  reg: '®',
};
const decode = s => {
  for (let i = 0; i < 2; i++)
    s = s.replace(/&(?:#(\d{2,6})|#x([0-9a-f]{2,5})|([a-z]{2,8}));/gi, (m, d, h, n) =>
      d ? String.fromCodePoint(+d) : h ? String.fromCodePoint(parseInt(h, 16)) : (ENT[n.toLowerCase()] ?? m),
    );
  return s;
};
// 한컴·Wingdings 전용 기호 → 보통 글자
const PUA = {
  0xf06d: '○',
  0xf0e0: '→',
  0xf09e: '·',
  0xf09f: '•',
  0xf0a0: '·',
  0xf081: '①',
  0xf082: '②',
  0xf083: '③',
  0xf084: '④',
  0xf028: '☎',
  0xf0a7: '▪',
  0xf06c: '●',
  0xf06e: '■',
  0xf071: '□',
  0xf0d8: '▶',
  0xf0fc: '✓',
};
const SWAP = {
  '◯': '○',
  '⇒': '→',
  '►': '▶',
  '◦': '·',
  '˙': '·',
  '´': '’',
  '′': '’',
  '―': '-',
  '〔': '[',
  '〕': ']',
  '。': '. ',
  '℡': '☎',
  ᆞ: '·',
  ㆍ: '·',
  '‧': '·',
  '․': '·',
  '∙': '·',
  '⋅': '·',
  '\u0387': '·',
  '・': '·',
  '･': '·',
  '⦁': '•',
  '￭': '▪',
  '◼': '■',
  '◾': '▪',
  '▫': '▪',
  '◻': '□',
  '❑': '□',
  '❒': '□',
  '☐': '□',
  '▣': '■',
  '◈': '◆',
  '❍': '○',
  '◎': '○',
  '⊙': '○',
  '◑': '●',
  '∇': '▽',
  '✱': '*',
  '☞': '→',
  '☛': '→',
  '➜': '→',
  '➔': '→',
  '￫': '→',
  '⇨': '→',
  '☜': '←',
  '✔': '✓',
  '｢': '「',
  '｣': '」',
  'ⓛ': '①',
  '─': '-',
  '━': '-',
  '└': '-',
};
// UTF-8을 다른 글자표로 읽어 깨진 제목. 끊긴 자리의 공백은 원래 A0 바이트였던 것으로 본다.
function unmoji(s) {
  if (/[가-힣]/.test(s) || !/[\u00E0-\u00EF][\u0080-\u00BF]/.test(s)) return s;
  const b = [];
  let need = 0;
  for (const c of s) {
    let k = c.codePointAt(0);
    if (k > 255) return s;
    if (need && k === 32) k = 0xa0;
    if (need) need--;
    else if (k >= 0xe0 && k < 0xf0) need = 2;
    else if (k >= 0xc0 && k < 0xe0) need = 1;
    b.push(k);
  }
  const t = Buffer.from(b).toString('utf8');
  return t.includes('\uFFFD') ? s : t;
}
function chars(s) {
  s = unmoji(decode(String(s || '')));
  s = s.normalize('NFC');
  s = s.replace(/[\uE000-\uF8FF]|[\u{F0000}-\u{FFFFD}]/gu, c => {
    const k = c.codePointAt(0);
    if (PUA[k]) return PUA[k];
    if (k >= 0xf02b1 && k <= 0xf02b9) return k - 0xf02b0 + '.';
    return ' ';
  });
  s = s.replace(/[\uF900-\uFAFF\uFF01-\uFF5E\u2474-\u2487]/g, c => c.normalize('NFKC'));
  s = s
    .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000\t]/g, ' ')
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u00AD\u200B-\u200F\u2028-\u202E\u2060-\u2064\uFFFD]/g, '');
  s = s.replace(/./gu, c => SWAP[c] ?? c).replace(/[♣♧♠♤]+\s*/g, '');
  s = s.replace(/¤(?=t)/g, '&curren').replace(/^\s*\?+\s*(?=[가-힣A-Za-z0-9(])/gm, '· ');
  // 가운뎃점이 물음표로 바뀐 옛 공지(실직?폐업자). 묻는 말 뒤의 물음표는 그대로 둔다.
  s = s.replace(/([가-힣])\?(?=[가-힣])/g, (m, a) => (/[까요죠니나]/.test(a) ? m : a + '·'));
  // 글머리로 쓴 홑자음
  s = s
    .replace(/(^|[\s:：])ㅇ(?=\s|\()/gm, '$1○')
    .replace(/(^|[\s:：])ㅁ(?=\s|\()/gm, '$1□')
    .replace(/(^|\s)ㅇ(?=[가-힣])/gm, '$1○ ')
    .replace(/(^|\s)ㅁ(?=[가-힣])/gm, '$1□ ')
    .replace(/(?<=[\d)\]\s])\s?ㅣ\s?(?=[\sA-Za-z\d(\[가-힣])/g, ' | ');
  // 전화기 기호는 기기마다 그림 문자로 바뀌므로 글로 적는다
  s = s
    .replace(/((?:전화|tel|연락처|문의|문의처|전화번호|콜센터)\s*[).:：]?\s*)[☎☏]\s*[:：)]?\s*/gi, '$1')
    .replace(/[☎☏]\s*[:：)]?\s*(?=\(?\s*(?:국번|지역번호|\[전화|0?\d))/g, '전화 ')
    .replace(/[☎☏]\s*/g, '');
  return s.replace(/ {2,}/g, ' ');
}
module.exports = { chars, decode, unmoji };

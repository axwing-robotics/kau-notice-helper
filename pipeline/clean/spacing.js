// 글로 옮기며 띄어쓰기가 사라진 긴 줄을, 다른 공지에 실제로 쓰인 낱말로 나눈다. 기관 이름처럼 원래 긴 낱말은 건드리지 않는다.
const ONE = new Set([...'및중등후전내외시각본그이수자때더']);
module.exports = word => {
  let total = 0;
  for (const v of word.values()) total += v;
  const cost = w => {
    const n = word.get(w) || 0;
    if (w.length === 1) return ONE.has(w) && n >= 30 ? 6.5 - Math.log10(n) * 0.4 : Infinity;
    if (n < (w.length === 2 ? 6 : 3) || w.length > 9) return Infinity;
    return Math.log(total / n) + 1.2;
  };
  // 모르는 낱말은 한 번만, 조사나 어미로 끝날 때만 받아 준다
  const guess = w =>
    w.length >= 3 &&
    w.length <= 6 &&
    !/^(?:를|을|는|은|의|에|와|과|로|도|중|후|시|전|및|된|한|할)/.test(w) &&
    /(?:을|를|은|는|에|의|로|과|와|이|가|된|한|할|며|고|서|도|함|됨|음|자|시)$/.test(w)
      ? 17 + 3 * w.length
      : Infinity;
  const seg = (s, loose) => {
    const N = s.length,
      INF = Infinity,
      b = [Array(N + 1).fill(INF), Array(N + 1).fill(INF)],
      f = [[], []];
    b[0][0] = 0;
    for (let i = 1; i <= N; i++)
      for (let k = 1; k <= 9 && k <= i; k++) {
        const w = s.slice(i - k, i),
          c = cost(w);
        for (const u of [0, 1])
          if (b[u][i - k] + c < b[u][i]) {
            b[u][i] = b[u][i - k] + c;
            f[u][i] = [i - k, u];
          }
        if (loose && c === INF) {
          const g = guess(w);
          if (b[0][i - k] + g < b[1][i]) {
            b[1][i] = b[0][i - k] + g;
            f[1][i] = [i - k, 0];
          }
        }
      }
    let u = b[0][N] <= b[1][N] ? 0 : 1;
    if (!isFinite(b[u][N])) return null;
    const out = [];
    for (let i = N; i > 0;) {
      const [p, v] = f[u][i];
      out.unshift(s.slice(p, i));
      i = p;
      u = v;
    }
    return out;
  };
  return (line, picture) =>
    line.replace(picture ? /[가-힣]{9,}/g : /[가-힣]{20,}/g, s => {
      if ((word.get(s) || 0) >= 2) return s;
      const p = seg(s, s.length >= 14);
      if (!p || p.length < 3) return s;
      const ones = p.filter(x => x.length === 1);
      if (
        ones.length > p.length * 0.34 ||
        p.some(x => /^(?:으로|에서|에는|에게|까지|부터|함에|하여|에서는|되어|하는|되는)$/.test(x) || (x.length === 1 && !/[및중후등시전내]/.test(x)))
      )
        return s;
      return p
        .join(' ')
        .replace(/ ?교재 학생/g, '교 재학생')
        .replace(/그이 전 /g, '그 이전 ');
    });
};

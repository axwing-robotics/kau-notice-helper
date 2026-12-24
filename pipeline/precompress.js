// 화면이 받는 자료(JSON)를 미리 압축해 옆에 .br 파일로 둔다. 요청마다 서버가 다시 압축하지 않아 첫 화면이 빨라지고 서버 CPU도 아낀다.
// 사용: node pipeline/precompress.js <data 폴더>
//   첫 화면에서 모두가 받는 파일은 가장 촘촘하게, 필요할 때만 받는 bodies/는 빠르게 압축한다. 풀어서 원래 파일과 같은지 확인한 것만 남긴다.
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const K = zlib.constants, dir = process.argv[2];
if (!dir || !fs.existsSync(path.join(dir, 'corpus_index.json'))) { console.error('자료 폴더가 아닙니다: ' + dir); process.exit(2); }
let n = 0, raw = 0, small = 0;
const pack = (file, quality) => {
  const buf = fs.readFileSync(file);
  if (buf.length < 1024) return;
  const out = zlib.brotliCompressSync(buf, { params: { [K.BROTLI_PARAM_QUALITY]: quality, [K.BROTLI_PARAM_MODE]: K.BROTLI_MODE_TEXT, [K.BROTLI_PARAM_LGWIN]: 22, [K.BROTLI_PARAM_SIZE_HINT]: buf.length } });
  if (!zlib.brotliDecompressSync(out).equals(buf)) { console.error('압축 확인 실패: ' + file); process.exitCode = 1; return; }
  fs.writeFileSync(file + '.br', out);
  n++; raw += buf.length; small += out.length;
};
for (const f of fs.readdirSync(dir)) if (f.endsWith('.json')) pack(path.join(dir, f), 11);
const bodies = path.join(dir, 'bodies');
if (fs.existsSync(bodies)) for (const f of fs.readdirSync(bodies)) if (f.endsWith('.json')) pack(path.join(bodies, f), 7);
console.log(`미리 압축: 파일 ${n}개, ${(raw / 1e6).toFixed(2)}MB를 ${(small / 1e6).toFixed(2)}MB로`);

// corpus.json 필드별 용량(원본 바이트, gzip)과 코드에서 쓰이는 곳을 센다. 공개용 빌드 설계의 근거 자료.
// 사용: node pipeline/analyze_corpus_fields.js [prototype 폴더]
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const proto = path.resolve(process.argv[2] || path.join(__dirname, '..', 'prototype'));
const C = JSON.parse(fs.readFileSync(path.join(proto, 'data', 'corpus.json'), 'utf8'));
const js = ['agent.js', 'app.js', 'engine_v3.js', 'llm_adapter.js'].map(f => [f, fs.readFileSync(path.join(proto, 'js', f), 'utf8')]);
const keys = {}, sz = {};
for (const d of C.docs) for (const k of Object.keys(d)) { keys[k] = (keys[k] || 0) + 1; sz[k] = (sz[k] || 0) + Buffer.byteLength(JSON.stringify(d[k])) + k.length + 4; }
const rows = Object.keys(keys).map(k => {
  const arr = C.docs.filter(d => d[k] !== undefined).map(d => d[k]);
  const gz = zlib.gzipSync(Buffer.from(JSON.stringify(arr)), { level: 9 }).length;
  const re = new RegExp('(\\.|\\[\\\')' + k + '\\b|\\b' + k + '\\s*:|\\{\\s*[^}]*\\b' + k + '\\b');
  const used = js.filter(([f, s]) => new RegExp('\\.' + k + '\\b').test(s)).map(([f]) => f);
  return { k, n: keys[k], raw: sz[k], gz, used };
}).sort((a, b) => b.raw - a.raw);
const tot = Buffer.byteLength(fs.readFileSync(path.join(proto, 'data', 'corpus.json')));
const totgz = zlib.gzipSync(fs.readFileSync(path.join(proto, 'data', 'corpus.json')), { level: 9 }).length;
console.log('필드 | 건수 | 원본 바이트 | 비율 | gzip(필드별 배열) | js에서 읽는 파일');
for (const r of rows) console.log([r.k, r.n, r.raw, (100 * r.raw / tot).toFixed(1) + '%', r.gz, r.used.join(',') || '(없음)'].join(' | '));
console.log('합계', tot, 'gzip', totgz);

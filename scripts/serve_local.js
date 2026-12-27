'use strict';
// Local-only demo. Serve an explicit public allowlist, never the private KAU_DATA directory.
const fs = require('node:fs');
const path = require('node:path');
const root = fs.realpathSync(path.resolve(__dirname, '..'));
const mime = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8',
  svg: 'image/svg+xml',
  jpg: 'image/jpeg',
  png: 'image/png',
  woff2: 'font/woff2',
  woff: 'font/woff',
};
function serve(req, res, requestPath) {
  const host = String(req.headers.host || '').toLowerCase();
  if (!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(host) || (req.headers.origin && req.headers.origin !== 'http://' + host)) {
    res.writeHead(403);
    res.end();
    return true;
  }
  if (!['GET', 'HEAD'].includes(req.method)) return false;
  if (requestPath === '/refresh-status') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end('{}');
    return true;
  }
  if (/^\/(?:chat|agent|widget)$/.test(requestPath)) {
    res.writeHead(308, { Location: requestPath + '/' });
    res.end();
    return true;
  }
  const name = requestPath.replace(/\/$/, '/index.html');
  if (
    !/^\/(?:index\.html|(?:chat|agent|widget|assets|js)\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(?:html|js|css|svg|png|jpg|woff2?)|data\/(?:(?:alias|menus|contacts|changes|corpus_index)|bodies\/[a-zA-Z0-9_-]+)\.json)$/.test(
      name,
    )
  )
    return false;
  const type = mime[name.split('.').pop()];
  try {
    const filename = fs.realpathSync(root + name);
    if (filename !== root + name || !fs.statSync(filename).isFile()) return false;
    res.writeHead(200, {
      'Content-Type': type,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "frame-ancestors 'self'",
      'Referrer-Policy': 'no-referrer',
    });
    if (req.method === 'HEAD') res.end();
    else
      fs.createReadStream(filename)
        .on('error', () => res.destroy())
        .pipe(res);
    return true;
  } catch {
    return false;
  }
}
function start(port = 8795) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('올바른 포트 번호를 넣으세요.');
  return require('../mcp/server.js').runHttp(port, '127.0.0.1', serve);
}
if (require.main === module) {
  const server = start(Number(process.argv[2] || 8795));
  server.on('listening', () => console.log('http://127.0.0.1:' + server.address().port + '/chat/'));
}
module.exports = { start };

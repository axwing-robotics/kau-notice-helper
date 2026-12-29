'use strict';
const { once } = require('node:events');
const assert = require('node:assert/strict');
const server = require('../scripts/serve_local.js').start(0);
(async () => {
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  for (const u of [
    '/',
    '/chat/',
    '/chat/embed.css',
    '/chat/handoff.js',
    '/chat/worker-modules.js',
    '/chat/worker.js',
    '/chat/chat.css',
    '/chat/panel.css',
    '/widget/',
    '/widget/loader.js',
    '/widget/loader.css',
    '/widget/demo.js',
    '/widget/demo.css',
    '/widget/logo_kau.png',
    '/agent/',
    '/data/corpus_index.json',
    '/js/agent.js',
    '/assets/app_icon.svg',
  ]) {
    const r = await fetch(base + u, { method: 'HEAD' });
    assert.equal(r.status, 200, u);
    assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'self'/);
  }
  for (const u of [
    '/data/attachments.json',
    '/data/corpus.json',
    '/data/.env',
    '/scripts/serve_local.js',
    '/.git/config',
    '/data/%2e%2e/README.md',
    '/mcp/server.js',
  ]) {
    const r = await fetch(base + u);
    assert.equal(r.ok, false, u);
    await r.text();
  }
  const blocked = await fetch(base + '/api/chat', { headers: { origin: 'https://unrelated.invalid' } });
  assert.equal(blocked.status, 403);
  const r = await fetch(base + '/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ question: '공지 검색 방법을 알려주세요', screen: 1 }),
  });
  const data = await r.json();
  assert.equal(r.status, 200);
  assert.equal(typeof data.answer, 'string');
  assert.equal(data.answer, data.screen.answer);
  console.log('local server: public routes, private-file isolation and screen/API response OK');
})()
  .catch(e => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    server.close();
    server.closeAllConnections?.();
  });

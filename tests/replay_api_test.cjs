// scripts/rebuild_local.py의 합성 게시판만 사용한다. 서버는 루프백 임의 포트에 열고 종료한다.
'use strict';
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { runHttp } = require('../mcp/server.js');

async function verify() {
  assert(process.env.KAU_DATA, 'scripts/rebuild_local.py로 실행하세요.');
  const srv = runHttp(0, '127.0.0.1');
  try {
    await once(srv, 'listening');
    const base = `http://127.0.0.1:${srv.address().port}`;
    const health = await (await fetch(base + '/mcp/health')).json();
    assert.equal(health.notices, 2);
    const prompts = [
      ['별자리 관찰교실 신청 기간 알려줘', '701', '17:00'],
      ['푸른숲 현장실습 신청 기간 알려줘', '702', '16:00'],
    ];
    for (const [question, seq, end] of prompts) {
      const ask = async extra => {
        const r = await fetch(base + '/api/chat', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question, as_of: '2026-03-05', time: '12:00', ...extra }),
        });
        assert.equal(r.status, 200);
        return r.json();
      };
      const api = await ask({});
      assert.deepEqual(Object.keys(api).sort(), ['answer', 'gen_time', 'sources']);
      assert(Number.isInteger(api.gen_time) && api.gen_time >= 0);
      assert(api.answer.includes(end), api.answer);
      const source = new URL(api.sources[0]);
      assert.equal(source.hostname, 'sample.invalid');
      assert.equal(source.searchParams.get('seq'), seq);
      const widget = await ask({ screen: 1 });
      assert.equal(widget.answer, api.answer);
      assert.equal(widget.screen.answer, api.answer);
      assert.deepEqual(widget.sources, api.sources);
      assert.equal(widget.screen.ids[0], 'n' + seq);
    }
    console.log('HTTP 질문 2건: 시각, 출처, JSON 형식, 화면 요청과 동일한 답 확인');
  } finally {
    srv.close();
    srv.closeAllConnections?.();
  }
}
verify().catch(err => { console.error(err); process.exitCode = 1; });

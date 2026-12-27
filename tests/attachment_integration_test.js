'use strict';
// No stored live question, student data or site-specific ID. Exercise an in-memory notice and local index.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withEvidence } = require('../mcp/notice_evidence');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notice-evidence-'));
const old = process.env.KAU_ATTACHMENTS;
try {
  const id = 'n82',
    name = 'Syllabus Class D.pdf',
    url = 'https://kau.ac.kr/upfile/2023/02/01/abc.pdf';
  const d = { id, title: '연습용 언어탐구 워크숍', date: '2023-02-01', code: 's1201', att: [{ u: url, n: name }] };
  const st = { dir, data: { corpus: { meta: {} } }, agent: { byId: new Map([[id, d]]), card: x => x } };
  const raw = { kind: 'found', answer: '워크숍 접수 안내', cards: [d], sourceIds: [id] };
  const ask = (q = '언어탐구 워크숍 D반 3월 7일 수업 주제', date = '2023-03-14', r = raw) => withEvidence(st, q, { date, hm: '12:00' }, r);
  const file = (process.env.KAU_ATTACHMENTS = path.join(dir, 'local.json'));
  const save = (furl = url, title = d.title) =>
    fs.writeFileSync(
      file,
      JSON.stringify({
        version: 1,
        docs: [{ id, date: d.date, title, files: [{ name, url: furl, pages: [{ page: 2, lines: ['1 3/7(Tue) Topic: Local expressions'] }] }] }],
      }),
    );
  assert.equal(ask(), raw);
  save();
  assert.equal(ask().attachment.page, 2);
  assert.ok(ask().answer.includes('Local expressions'));
  assert.equal(ask(undefined, '2023-01-01'), raw);
  assert.equal(ask(undefined, undefined, { ...raw, kind: 'refuse' }).kind, 'refuse');
  assert.equal(ask('언어탐구 워크숍 D반 3월 8일 수업 주제').attachment, undefined);
  assert.equal(ask('언어탐구 워크숍 D반 첨부 전체 출력').attachment, undefined);
  save(url + 'x');
  assert.equal(ask(), raw);
  save(url, '다른 글');
  assert.equal(ask(), raw);
  fs.writeFileSync(file, '{bad');
  assert.equal(ask(), raw);
  console.log('attachment integration: 10 assertions passed');
} finally {
  if (old === undefined) delete process.env.KAU_ATTACHMENTS;
  else process.env.KAU_ATTACHMENTS = old;
  fs.rmSync(dir, { recursive: true, force: true });
}

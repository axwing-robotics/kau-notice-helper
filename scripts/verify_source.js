#!/usr/bin/env node
// Offline check of the release tree. No Git, package install, credentials or network needed to verify it.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = fs.realpathSync(path.resolve(__dirname, '..'));
const manifest = 'scripts/source.sha256';
const failures = [];
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const normal = name => name.normalize('NFC').split(path.sep).join('/');
const staticFile = name => !name.startsWith('data/') && name !== manifest;
function file(name) {
  if (!name || path.isAbsolute(name) || name.split(/[\\/]/).some(s => !s || s === '..' || s === '.')) throw new Error('파일 경로 오류');
  const full = path.join(root, name);
  if (normal(fs.realpathSync(full)) !== normal(full) || !fs.statSync(full).isFile()) throw new Error('일반 파일이 아님');
  return fs.readFileSync(full);
}
function json(name) {
  return JSON.parse(file(name).toString('utf8'));
}
function inventory() {
  // Regenerate only when explicitly requested by a maintainer in a clean release workspace.
  const result = require('node:child_process').execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' });
  return result.split('\0').filter(Boolean).map(normal).filter(staticFile).sort();
}
function check() {
  const files = new Set();
  for (const row of file(manifest).toString('utf8').trimEnd().split(/\r?\n/)) {
    const match = /^([0-9a-f]{64})  (.+)$/.exec(row);
    if (!match || !staticFile(match[2]) || files.has(match[2])) throw new Error('목록에 잘못되거나 중복된 파일이 있습니다.');
    const name = match[2];
    files.add(name);
    try {
      if (digest(file(name)) !== match[1]) failures.push('내용 변경: ' + name);
    } catch {
      failures.push('없거나 읽을 수 없음: ' + name);
    }
  }
  if (!files.size) throw new Error('빈 파일 목록');
  if (process.argv.includes('--tracked')) {
    for (const name of inventory()) if (!files.has(name)) failures.push('목록에서 누락: ' + name);
  }
  const ix = json('data/corpus_index.json');
  if (!ix.meta?.slim || !ix.n || ix.n !== ix.meta.docs || ix.n !== ix.cols.t.length || ix.meta.with_body !== ix.hb.length)
    failures.push('공지 목록과 본문 수가 맞지 않습니다.');
  for (const k of ['alias', 'changes', 'menus', 'contacts']) json('data/' + k + '.json');
  const ids = new Set();
  let length = 0;
  for (const [key, count] of Object.entries(ix.buckets)) {
    if (!/^[a-zA-Z0-9_-]+$/.test(key)) throw new Error('자료 조각 이름 오류');
    const name = 'data/bodies/' + key + '.json';
    try {
      const part = json(name);
      if (Object.keys(part).length !== count) failures.push('개수 불일치: ' + name);
      for (const [id, r] of Object.entries(part)) {
        if (ids.has(id)) failures.push('중복 공지: ' + id);
        ids.add(id);
        // Same UTF-16 measure as build_public.line_cost and tests/roundtrip_slim.
        // One extra empty separator marks two nonadjacent source lines; it carries no text.
        const x = r.x || '';
        if (/\n{3,}|^\n|\n$/.test(x)) failures.push('빈 줄 형식 오류: ' + id);
        length = Math.max(length, x.replace(/\n\n/g, '\n').length);
      }
    } catch {
      failures.push('손상 또는 누락: ' + name);
    }
  }
  if (ids.size !== ix.hb.length || length > 360) failures.push('본문 조각 수 또는 발췌 한도를 확인하세요.');
  if (!failures.length) {
    const docs = require('../js/data_loader.js').loadDirSync(path.join(root, 'data')).corpus.docs;
    if (docs.length !== ix.n || docs.some(d => ids.has(d.id) !== !!d.hb)) failures.push('제목과 본문 ID가 다릅니다.');
  }
  if (failures.length) throw new Error(failures.join('\n'));
  console.log(
    `고정 파일 ${files.size}개 일치, 공지 ${ix.n}건, 자료 조각 ${Object.keys(ix.buckets).length}개, 본문 항목 ${ids.size}건, 최장 본문 발췌 ${length}자`,
  );
}
try {
  if (process.argv.includes('--write')) {
    const files = inventory();
    if (!files.includes('scripts/verify_source.js') || !files.includes('README.md')) throw new Error('추적 대상 파일을 먼저 확인하세요.');
    const body = files.map(name => digest(file(name)) + '  ' + name).join('\n') + '\n';
    const dest = path.join(root, manifest);
    if (fs.existsSync(dest) && fs.lstatSync(dest).isSymbolicLink()) throw new Error('목록이 바로가기입니다.');
    fs.writeFileSync(dest, body);
  }
  check();
} catch (e) {
  console.error('소스 검사 실패: ' + e.message);
  process.exitCode = 1;
}

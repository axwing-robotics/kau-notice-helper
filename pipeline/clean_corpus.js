#!/usr/bin/env node
/* 말뭉치 글자 정리: engine/build_corpus.py가 만든 자료에서 깨져 보이는 글자를 바로잡는다.
 *
 * 하는 일(뜻이 바뀌지 않는 것만)
 *  1) 화면 코드 기호(&lt; 같은 것), 한컴 전용 기호, 풀린 한글, 보이지 않는 글자를 보통 글자로 바꾼다
 *  2) 한 사람을 가리키는 학번을 뺀다. 반 배정 범위(2018126001 ~ 2018126060)와 예시 번호(2026123456)는 그대로 둔다
 *  3) 본문에 섞여 들어온 화면 코드 줄을 뺀다
 *  4) 띄어쓰기가 사라진 긴 줄을 다른 공지에 실제로 쓰인 낱말로 나눈다
 *  5) 그림에서 기계로 읽은 글은, 글로 올라온 공지에서 배운 글자 조합과 견주어 잘못 읽힌 덩어리만 덜어 낸다
 *  6) 아래 줄마다 칸 이름이 적혀 있는 표 머리글 줄을 뺀다
 *  7) 제목에 해와 학기가 없는 공지는 본문에 적힌 학기를 tm에 적어 둔다
 * 공지 번호나 질문으로 나누는 규칙은 없다. 모든 공지에 같은 규칙을 쓴다.
 *
 * 쓰기: node pipeline/clean_corpus.js <자료 폴더>        (corpus.json 등을 그 자리에서 고친다)
 *       node pipeline/clean_corpus.js <자료 폴더> --dry  (바꾸지 않고 몇 곳을 고칠지만 보여 준다)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { chars } = require('./clean/chars.js');
const ocr = require('./clean/ocr_lines.js');
const makeSpacer = require('./clean/spacing.js');
const { dropHeads } = require('./clean/table_head.js');
const { bodyTerm } = require('./clean/body_term.js');

// 홈페이지 글에 섞여 들어온 화면 코드 줄
const CODE_LINE =
  /function\s*\w*\s*\([^)]*\)\s*\{|document\.(?:getElement|querySelector|write)|\b(?:let|var|const)\s+\w+\s*=\s*(?:null|new|document|\{)|addEventListener\(/;
// 열 자리 학번. 앞뒤에 물결표나 줄표가 붙은 범위는 뺀다
const STUDENT_ID = /(?<![\d./=&?_~∼-]|[~∼-]\s)(?:19[6-9]\d|20[0-3]\d)[0127]\d{5}(?!\d|\s*[~∼-])/g;
// 안내문에 적힌 예시 번호(2026123456, 2011000000)
const SAMPLE_ID = /12345|23456|(\d)\1{4}/;

function dropStudentId(line) {
  const hide = mark => line.replace(STUDENT_ID, no => (SAMPLE_ID.test(no) ? no : mark));
  const rest = hide('');
  if (rest === line) return line;
  // 번호 말고 남는 말이 거의 없는 줄(명단 한 줄)은 줄째 뺀다
  return rest.replace(/[|,·/\s]+/g, ' ').trim().length < 12 ? '' : hide('(학번 생략)');
}

/** 기계로 읽은 그림 글인지: 직접 옮긴 글(ir)은 사람이 읽은 것과 같게 다룬다 */
const machineRead = d => Boolean(d.ocr && !d.ir);

function cleanDocs(docs) {
  const learned = ocr.learn(docs.map(d => ({ title: d.title || '', att: d.att || [], ocr: d.ocr, body: d.body || '' })));
  const respace = makeSpacer(learned.word);
  const stat = { title: 0, label: 0, file: 0, line: 0, space: 0, code: 0, id: 0, noise: 0, drop: 0, head: 0, term: 0 };

  const cleanLine = (raw, noisy) => {
    if (CODE_LINE.test(raw)) {
      stat.code++;
      return '';
    }
    const own = dropStudentId(raw);
    if (own !== raw) stat.id++;
    const a = chars(own).trim();
    if (a !== own.trim()) stat.line++;
    let b = a;
    if (noisy && a) {
      b = ocr.line(a, learned);
      if (b !== a) stat[b ? 'noise' : 'drop']++;
    }
    const c = respace(b, noisy);
    if (c !== b) stat.space++;
    return c;
  };
  // span: 기계가 읽은 글의 [시작 줄, 끝난 다음 줄]. 나머지는 사람이 친 글이라 잡음으로 보지 않는다
  const cleanText = (text, noisy, span = [0, Infinity]) =>
    String(text || '')
      .split('\n')
      .map((l, i) => (l.trim() ? cleanLine(l, noisy && i >= span[0] && i < span[1]) : ''))
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/^\n+|\n+$/g, '');

  for (const d of docs) {
    const title = chars(d.title).trim();
    if (title && title !== d.title) {
      d.title = title;
      stat.title++;
    }
    if (!d.hb) continue;
    const read = machineRead(d);
    const told = dropHeads(cleanText(d.body, read, d.ocrat || undefined));
    d.body = told.body;
    stat.head += told.dropped;
    const term = bodyTerm(d.title, d.body);
    if (term) {
      d.tm = term;
      stat.term++;
    } else delete d.tm;
    for (const p of d.per || []) {
      const noisy = read && (!d.ocrat || p.src === 'ocr');
      if (p.label) {
        const label = noisy ? ocr.line(chars(p.label).trim(), learned) : chars(p.label).trim();
        if (label !== p.label) {
          p.label = label;
          stat.label++;
        }
      }
      if (p.text) p.text = cleanText(p.text, noisy);
    }
    delete d.ocrat; // 줄 수가 달라졌을 수 있어 남겨 두지 않는다
    for (const a of d.att || []) {
      const name = chars(a.n).trim();
      if (name && name !== a.n) {
        a.n = name;
        stat.file++;
      }
    }
  }
  return stat;
}

/** 메뉴·연락처·바뀐 글 목록: 주소(http…)만 두고 글자를 고친다 */
function cleanDeep(v) {
  if (typeof v === 'string') return /^https?:/.test(v) ? v : chars(v);
  if (Array.isArray(v)) return v.map(cleanDeep);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, cleanDeep(x)]));
  return v;
}

function main() {
  const dir = process.argv[2];
  const dry = process.argv.includes('--dry');
  if (!dir || !fs.existsSync(path.join(dir, 'corpus.json'))) {
    console.error('쓰기: node pipeline/clean_corpus.js <corpus.json이 있는 폴더> [--dry]');
    process.exit(2);
  }
  const file = name => path.join(dir, name);
  const save = (name, obj) => {
    fs.writeFileSync(file(name + '.tmp'), JSON.stringify(obj));
    fs.renameSync(file(name + '.tmp'), file(name));
  };
  const corpus = JSON.parse(fs.readFileSync(file('corpus.json'), 'utf8'));
  const before = corpus.docs.length;
  const stat = cleanDocs(corpus.docs);
  if (corpus.docs.length !== before) throw new Error('공지 수가 달라졌습니다');
  if (!dry) {
    save('corpus.json', corpus);
    for (const name of ['menus.json', 'contacts.json', 'changes.json'])
      if (fs.existsSync(file(name))) save(name, cleanDeep(JSON.parse(fs.readFileSync(file(name), 'utf8'))));
  }
  console.log('[글자 정리]', dry ? '(보기만)' : '', JSON.stringify(stat));
}

module.exports = { cleanDocs, cleanDeep, dropStudentId };
if (require.main === module) main();

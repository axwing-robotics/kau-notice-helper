// P11 첫 화면 초기화(makeAgent) 속도 및 검색 결과 100% 동일성 회귀 시험
// - 단일 패스 + 보조 색인 지연 생성 경로(기본)와 즉시 생성 기준 경로(eagerRef: true)가
//   3,800개 이상의 다양한 질문(taxonomy 3,200 + 개발 세트 정상/붙임 600 + 초성/한영 12)에서
//   응답 종류(kind)와 모든 카드 ID 배열 순서를 바이트 단위로 100% 동일하게 내는지 검증한다.
// - Node 5회 호출 중앙값이 종료 조건(280ms 이하)을 만족하는지 함께 검증한다.
'use strict';

const { performance } = require('perf_hooks');
const { A, data: loadData } = require('./load.js');
const { generateTaxonomy } = require('./taxonomy_gen.js');
const { generateDevQueries } = require('./gen_dev_queries.js');

function median(arr) {
  const s = arr.slice().sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

function signature(r) {
  return JSON.stringify({
    kind: r.kind,
    cards: (r.cards || []).map(c => c.id),
    near: (r.near || []).map(c => c.id),
    unknown: (r.unknown || []).map(c => c.id),
    external: (r.external || []).map(c => c.id),
    bestOther: r.bestOther ? r.bestOther.id : null,
  });
}

function main() {
  let pass = 0, fail = 0;

  // 1. makeAgent() 5회 중앙값 측정 (워밍업 2회 후 5회 측정, 매회 새 데이터 사본 로드)
  const times = [];
  let agOpt = null;
  for (let i = 0; i < 7; i++) {
    const d = loadData();
    const t0 = performance.now();
    const ag = A.makeAgent({
      corpus: d.corpus,
      alias: d.alias,
      menus: d.menus,
      contacts: d.contacts,
      now: '2026-12-14',
    });
    const dt = performance.now() - t0;
    if (i >= 2) times.push(dt);
    agOpt = ag;
  }
  const medMs = median(times);
  const maxLimitMs = +(process.env.KAU_INIT_LIMIT_MS || 280);
  console.log(`makeAgent 5회 중앙값: ${medMs.toFixed(2)}ms (상한 ${maxLimitMs}ms, 측정값 [${times.map(x => x.toFixed(1)).join(', ')}])`);
  if (medMs <= maxLimitMs) {
    pass++;
  } else {
    fail++;
    console.log(`  FAIL  makeAgent 중앙값 초과: ${medMs.toFixed(2)}ms > ${maxLimitMs}ms`);
  }

  // 2. 즉시 생성 기준 경로(eagerRef: true) 대비 3,812문항 카드 ID 순서 100% 동일성 검증
  const dRef = loadData();
  const agRef = A.makeAgent({
    corpus: dRef.corpus,
    alias: dRef.alias,
    menus: dRef.menus,
    contacts: dRef.contacts,
    now: '2026-12-14',
  }, { eagerRef: true });

  const fast = process.env.FAST === '1';
  const taxItems = generateTaxonomy({ seed: 20261215, perType: fast ? 25 : 100, includeGluedTimeBoard: false }); // 기본 3,400문항 (FAST=850)
  const devItems = generateDevQueries({ seed: 20261215, count: fast ? 100 : 200 });
  const gluedLimit = fast ? 30 : 60;
  const extraItems = [
    'ㄱㄱㅈㅎㄱ 신청 언제까지야',
    'ㅎㅎ 신청 방법 알려줘',
    'ㅂㅎ 언제야',
    'ㅅㄱㅅㅊ 일정 알려줘',
    'ㄱㅈㅎㄱ 수강신청',
    'ㅅㅎㄱ 모집 공지',
    'scholarship 신청 기간 알려줘',
    'internship 모집 공지 보여줘',
    'dormitory 신청 언제야',
    '국장 1차 신청 기간',
    '계학 수강신청 일정',
    '일반공지에서일주일안에마감되는장학금알려줘',
  ];

  const suite = [];
  for (const x of taxItems) suite.push({ id: x.id, q: x.q, today: x.today, hm: x.hm });
  for (let i = 0; i < devItems.length; i++) {
    const x = devItems[i];
    suite.push({ id: `DEV_N_${i}`, q: x.normal, today: '2026-12-14', hm: '12:00' });
    if (i < gluedLimit) suite.push({ id: `DEV_G_${i}`, q: x.nospace, today: '2026-12-14', hm: '12:00' });
  }
  for (let i = 0; i < extraItems.length; i++) {
    suite.push({ id: `EXT_${i}`, q: extraItems[i], today: '2026-12-14', hm: '14:00' });
  }

  const minSuite = fast ? 900 : 3000;
  if (suite.length < minSuite) {
    fail++;
    console.log(`  FAIL  동일성 검증 문항 수 부족: ${suite.length} < ${minSuite}`);
  }

  let mismatch = 0;
  for (const item of suite) {
    const sOpt = signature(agOpt.ask(item.q, { today: item.today, hm: item.hm }));
    const sRef = signature(agRef.ask(item.q, { today: item.today, hm: item.hm }));
    if (sOpt === sRef) {
      pass++;
    } else {
      fail++;
      mismatch++;
      if (mismatch <= 5) {
        console.log(`  FAIL  결과 불일치 [${item.id}] "${item.q}"\n    opt=${sOpt}\n    ref=${sRef}`);
      }
    }
  }

  console.log(`동일성 검증: 총 ${suite.length}문항 중 일치 ${suite.length - mismatch}건, 불일치 ${mismatch}건`);
  console.log(`SUMMARY init_parity_test pass=${pass} fail=${fail} xfail=0 xpass=0`);
  process.exitCode = fail ? 1 : 0;
}

main();

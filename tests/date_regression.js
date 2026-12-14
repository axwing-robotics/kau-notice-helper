// 날짜 읽기 회귀 시험: AI 2종이 독립으로 단 정답(개발 표본·새 표본)과 카드가 보여 주는 신청기간을 대조해 정확도 하한을 지킨다.
//   - 개발 표본 맞음률 >= 0.90, 새 표본 맞음률 >= 0.85
//   - 틀림(wrong) 0, 정답이 없는 공지에서 구간을 지어냄 0 (정답 none/unreadable/rolling인데 구간을 보인 경우)
// 대조는 labeling/compare_ai_labels.js를 그대로 쓴다(원본 폴더를 더럽히지 않으려고 임시 폴더에 복사해 실행).
// 실행: node tests/date_regression.js     (표를 자세히 보려면 VERBOSE=1)
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const { check, done, R } = require('./_mini.js');

const ROOT = path.join(__dirname, '..', '..');
const LAB = path.join(ROOT, 'labeling');
const SRC = path.join(LAB, 'ai_labels_20261215');
const FLOOR = { dev: 0.90, fresh: 0.85 };

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kau_date_reg_'));
try {
  fs.cpSync(SRC, tmp, { recursive: true });
  const rd = f => JSON.parse(fs.readFileSync(path.join(SRC, f), 'utf8'));
  // 개발 표본 5조각: 원 폴더에는 shard_1..5.json이 없어서 라벨 파일의 id로 date_label_items.json에서 다시 만든다.
  const items = JSON.parse(fs.readFileSync(path.join(LAB, 'date_label_items.json'), 'utf8')).items;
  const byId = new Map(items.map(x => [x.id, x]));
  let rebuilt = 0;
  for (const k of ['1', '2', '3', '4', '5']) {
    const ids = new Set([...rd('out_A_' + k + '.json'), ...rd('out_B_' + k + '.json')].map(x => x.id));
    const shard = [...ids].map(id => byId.get(id)).filter(Boolean);
    check('개발 조각 ' + k + ' 복원: 라벨의 모든 id가 항목 파일에 있다', shard.length === ids.size, `${shard.length}/${ids.size}`);
    fs.writeFileSync(path.join(tmp, 'shard_' + k + '.json'), JSON.stringify(shard)); rebuilt += shard.length;
  }
  fs.copyFileSync(path.join(SRC, 'shard_v1_items.json'), path.join(tmp, 'shard_v1.json'));

  function compare(env, adj) {
    const r = cp.spawnSync(process.execPath, [path.join(LAB, 'compare_ai_labels.js'), tmp, path.join(tmp, adj)], { env: Object.assign({}, process.env, env), encoding: 'utf8', timeout: 100000 });
    if (r.status !== 0) throw new Error('compare_ai_labels.js 실패: ' + (r.stderr || r.stdout).slice(0, 400));
    return JSON.parse(fs.readFileSync(path.join(tmp, env.TAGS ? 'compare_result_' + env.TAGS.replace(/,/g, '_') + '.json' : 'compare_result.json'), 'utf8'));
  }
  const dev = compare({}, 'adjudicated.json');
  const fresh = compare({ TAGS: 'v1' }, 'adjudicated_v1.json');

  function judge(label, r, floor) {
    const res = r.res, n = r.nGold, rate = n ? res.correct / n : 0;
    const invented = (res.fp || 0) + (res.unread_shown || 0) + (res.rolling_bad || 0);
    console.log(`  ${label}: 정답 구간이 있는 공지 ${n}건 중 맞음 ${res.correct} (${(rate * 100).toFixed(1)}%) · 부분 ${res.partial} · 틀림 ${res.wrong} · 놓침 ${res.miss} · 구간 지어냄 ${invented} (정답 없는 공지 ${(res.none_ok || 0) + (res.fp || 0)}건 + 읽을 수 없는 글 ${(res.unread_ok || 0) + (res.unread_shown || 0)}건 중)`);
    check(`${label} 맞음률 >= ${FLOOR[floor]}`, rate >= FLOOR[floor], `맞음 ${res.correct}/${n} = ${(rate * 100).toFixed(1)}%`);
    check(`${label} 틀림 0`, res.wrong === 0, `틀림 ${res.wrong}건: ` + JSON.stringify(r.bad.filter(b => b.r === 'wrong').slice(0, 5)));
    check(`${label} 정답 없는 공지에서 지어냄 0`, invented === 0, `fp ${res.fp} · unread_shown ${res.unread_shown} · rolling_bad ${res.rolling_bad}: ` + JSON.stringify(r.bad.filter(b => ['fp', 'unread_shown', 'rolling_bad'].includes(b.r)).slice(0, 5)));
    check(`${label} 정답표 규모 유지(표본이 줄지 않았다)`, n >= (floor === 'dev' ? 120 : 45), `nGold ${n}`);
  }
  judge('개발 표본', dev, 'dev');
  judge('새 표본', fresh, 'fresh');

  // 원 폴더에 저장된 결과와 크게 다르면 알린다(코드·말뭉치가 바뀐 신호). 판정에는 쓰지 않는다.
  for (const [label, r, f] of [['개발', dev, 'compare_result.json'], ['새', fresh, 'compare_result_v1.json']]) {
    const old = rd(f);
    const d = Object.keys(r.res).filter(k => (r.res[k] || 0) !== (old.res[k] || 0)).map(k => `${k} ${old.res[k] || 0}->${r.res[k] || 0}`);
    if (d.length) console.log(`  참고: ${label} 표본 결과가 저장된 compare_result와 다르다 (${d.join(', ')})`);
  }
  if (process.env.VERBOSE === '1') for (const b of dev.bad.concat(fresh.bad)) console.log('   문제', JSON.stringify(b));
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
done('date_regression');

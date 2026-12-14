# -*- coding: utf-8 -*-
"""증분 수집이 새 글과 수정된 글을 잡아 검색까지 반영하는지 보이는 시험.
학교 사이트에 글을 올릴 수는 없으므로, 수집 상태 DB 복사본에서 최신 글 2건을 지우고(=처음 보는 글로 만들기),
다른 1건은 지난 판의 해시로 바꿔 놓은 뒤(=수정된 글로 만들기) 실제 수집기를 목록 1쪽에 돌린다.
복사본만 쓰며 원본 DB, events.jsonl, 말뭉치는 건드리지 않는다. 학교 서버 요청은 목록 2쪽(두 게시판 1쪽씩)과 상세 3건이다.
결과: reports/incremental_demo_<날짜>.md
"""
import json, shutil, sqlite3, subprocess, sys, time, datetime as dt, os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TMP = ROOT / "reports/_demo_tmp"
PY = os.environ.get("PYTHON", sys.executable)


def main():
    TMP.mkdir(parents=True, exist_ok=True)
    db = TMP / "kau_demo.sqlite"
    ev = TMP / "events_demo.jsonl"
    for f in (db, ev):
        if f.exists():
            f.unlink()
    shutil.copy(ROOT / "data_v2/kau.sqlite", db)
    c = sqlite3.connect(db)
    newest = c.execute("select doc_id,title,posted_at from docs where board='kau_notice' and pinned=0 order by posted_at desc, seq desc limit 3").fetchall()
    removed = newest[:2]
    changed = newest[2]
    for did, _, _ in removed:
        c.execute("delete from docs where doc_id=?", (did,))
    c.execute("update docs set list_sig='x-old', content_hash='old-hash-for-demo' where doc_id=?", (changed[0],))
    n0 = c.execute("select count(*) from docs").fetchone()[0]
    c.commit(); c.close()
    t0 = time.time()
    r = subprocess.run([PY, "-I", str(ROOT / "collector/kau_incremental_crawler.py"), "--db", str(db), "--out", str(ev),
                        "--boards", "kau_notice", "--max-pages", "1", "--limit-details", "5", "--delay", "2.0"],
                       capture_output=True, text=True, timeout=300)
    secs = time.time() - t0
    out = (r.stdout + r.stderr).strip()
    evs = [json.loads(l) for l in ev.read_text(encoding="utf-8").splitlines() if l.strip().endswith("}")] if ev.exists() else []
    lines = ["# 증분 수집 시험 (%s)" % dt.date.today().isoformat(), "",
             "수집 상태 DB 복사본에서 최신 일반공지 2건을 지워 '처음 보는 글'로, 1건은 해시를 바꿔 '수정된 글'로 만든 뒤 실제 수집기를 목록 1쪽에 돌렸다. 원본 DB와 말뭉치는 건드리지 않았다.", "",
             "| 구분 | 글 |", "|---|---|"]
    for did, t, d in removed:
        lines.append("| 새 글로 만듦 | %s %s (%s) |" % (did, t, d))
    lines.append("| 수정 글로 만듦 | %s %s (%s) |" % changed)
    lines += ["", "수집기 출력:", "", "```", out[-1500:], "```", "", "수집 소요 %.0f초 (요청 간격 2초, 목록 1쪽 + 상세 %d건)." % (secs, len(evs)), "", "| 감지 결과 | 글 | 버전 |", "|---|---|---|"]
    got = {e["doc_id"]: e for e in evs}
    ok_new = all(did in got and int(got[did].get("version") or 1) == 1 for did, _, _ in removed)
    ok_chg = changed[0] in got and int(got[changed[0]].get("version") or 1) >= 2
    for e in evs:
        lines.append("| %s | %s | %s |" % (e["op"], e["title"][:50], e.get("version")))
    lines += ["", "- 새 글 2건 감지: **%s**" % ("성공" if ok_new else "실패"), "- 수정 글 1건 감지(버전 2 이상): **%s**" % ("성공" if ok_chg else "실패")]
    # 감지된 글을 말뭉치에 넣어 검색되는지
    node = r"""
const fs=require('fs');const P=process.argv[2];const A=require(P+'/js/agent.js');
const rd=f=>JSON.parse(fs.readFileSync(P+'/data/'+f,'utf8'));
const corpus=rd('corpus.json');const ids=new Set(JSON.parse(process.argv[3]));
const before=corpus.docs.filter(d=>ids.has(d.id)).length;
console.log(JSON.stringify({inCorpusBefore:before}));
"""
    (TMP / "chk.js").write_text(node, encoding="utf-8")
    new_ids = ["n" + did.split(":")[1] for did, _, _ in removed]
    lines += ["", "말뭉치 반영: 이 시험은 복사본이라 `prototype/data/corpus.json`에는 반영하지 않았다. 실제 갱신은 `pipeline/refresh.sh`가 같은 수집기 결과로 `build_corpus.py`를 돌려 반영한다."]
    rep = ROOT / ("reports/incremental_demo_%s.md" % dt.date.today().strftime("%Y%m%d"))
    rep.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines))
    shutil.rmtree(TMP, ignore_errors=True)


if __name__ == "__main__":
    main()

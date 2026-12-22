#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""dist 폴더의 전송 크기(gzip -c)와 '첫 질문까지' 전송량·모바일 3G 시간 추정.

  python3 pipeline/measure_transfer.py [--full dist_full] [--slim dist_slim] [--json out.json]

- 파일별 원본·gzip 크기: `gzip -c`(GitHub Pages가 텍스트를 gzip으로 보내는 것과 같은 방식)
- 첫 질문까지: 페이지가 처음 받는 파일(html, css, js, 이미지, config, 공통 데이터) + 첫 질문에 답하려고 받는 지연 로딩 파일.
  재는 화면은 예전 화면(classic.html)이다. 대화 화면(chat/)은 이 목록에 없다.
  지연 로딩 파일은 Node로 slim 에이전트를 '버킷 없음' 상태에서 시작해 시작 질문 4개와 대표 질문 6개를 각각 첫 질문으로 던져 실제로 받게 되는 버킷을 센다.
- 3G 시간은 모델 추정치다: 시간 = (연결 2 RTT + 요청 단계 수 x RTT) + 전송 바이트 x 8 / 대역폭.
  Fast 3G = 1.6 Mbps, RTT 150 ms (Lighthouse 모바일 모의 값) / Slow 3G = 400 kbps, RTT 400 ms.
"""
import argparse, gzip, json, subprocess, sys, os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STATIC = ["classic.html", "css/app.css", "js/engine_v3.js", "config.js", "js/agent.js", "js/llm_adapter.js", "js/data_loader.js", "js/app.js", "assets/app_icon.svg", "assets/favicon.png"]
COMMON_DATA = ["data/alias.json", "data/menus.json", "data/contacts.json", "data/changes.json"]
QUESTIONS = ["학사공지에서 지금 신청할 수 있는 것 알려줘", "일반공지에서 이번 주 마감인 것 알려줘", "휴학 신청은 언제까지 하면 돼?", "창업동아리 만들고 싶은데 어디서 신청해?",
             "수강신청 정정 기간 언제야", "장학금 신청 방법 알려줘", "교내 공모전 지금 신청 가능한 거", "졸업인증 제출 어떻게 해", "계절학기 신청 대상이 누구야", "기숙사 입사 신청 문의처"]
NET = {"Fast 3G (1.6 Mbps, RTT 150 ms)": (1.6e6, 0.15), "Slow 3G (400 kbps, RTT 400 ms)": (0.4e6, 0.40)}


def gz_size(p):
    return len(subprocess.run(["gzip", "-c", str(p)], capture_output=True).stdout)


def sizes(d):
    out = {}
    for p in sorted(Path(d).rglob("*")):
        if p.is_file():
            out[str(p.relative_to(d))] = (p.stat().st_size, gz_size(p))
    return out


def est(bytes_, waves, bw, rtt):
    return 2 * rtt + waves * rtt + bytes_ * 8 / bw


def lazy_buckets(slim_dir):
    """질문마다 '첫 질문' 상태에서 필요한 버킷 목록"""
    code = r"""
const path=require('path'),fs=require('fs');
const P=process.argv[1], D=process.argv[2];
const A=require(P+'/js/agent.js'), KD=require(P+'/js/data_loader.js');
const qs=JSON.parse(process.argv[3]);
(async()=>{
  const d=KD.loadDirSync(D,{bodies:false}); const st=d._store;
  const ag=A.makeAgent({corpus:d.corpus,alias:d.alias,menus:d.menus,contacts:d.contacts,now:'2026-12-14'});
  KD.attachLazy(ag,st,async f=>JSON.parse(fs.readFileSync(path.join(D,f.split('?')[0]),'utf8')),'x');
  const out=[];
  for(const q of qs){ KD.resetBuckets(st); const r=await ag.askLazy(q,{today:'2026-12-14',hm:'12:00'}); out.push({q,kind:r.kind,buckets:[...st.loaded]}); }
  console.log(JSON.stringify(out));
})();
"""
    proto = ROOT / "prototype" if (ROOT / "prototype").is_dir() else ROOT
    r = subprocess.run(["node", "-e", code, str(proto), str(Path(slim_dir) / "data"), json.dumps(QUESTIONS, ensure_ascii=False)], capture_output=True, text=True)
    if r.returncode != 0:
        print(r.stderr, file=sys.stderr)
        sys.exit(1)
    return json.loads(r.stdout)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--full", default=str(ROOT / "dist_full"))
    ap.add_argument("--slim", default=str(ROOT / "dist_slim"))
    ap.add_argument("--json", default="")
    a = ap.parse_args()
    F, S = sizes(a.full), sizes(a.slim)
    res = {"files": {"full": F, "slim": S}}
    # 첫 화면(질문 입력이 열릴 때까지)
    def first_screen(sz, data_files):
        names = [n for n in STATIC if n in sz] + [n for n in data_files if n in sz]
        return names, sum(sz[n][0] for n in names), sum(sz[n][1] for n in names)
    fn, fraw, fgz = first_screen(F, COMMON_DATA + ["data/corpus.json"])
    sn, sraw, sgz = first_screen(S, COMMON_DATA + ["data/corpus_index.json"])
    # 공정한 비교: full 쪽에서 data_loader.js(원본 프로토타입에는 없음)는 뺀다
    dl = F.get("js/data_loader.js", (0, 0))
    fraw_o, fgz_o = fraw - dl[0], fgz - dl[1]
    lazy = lazy_buckets(a.slim)
    rows = []
    for x in lazy:
        bgz = sum(S["data/bodies/%s.json" % b][1] for b in x["buckets"])
        braw = sum(S["data/bodies/%s.json" % b][0] for b in x["buckets"])
        rows.append({"q": x["q"], "kind": x["kind"], "buckets": x["buckets"], "bucket_raw": braw, "bucket_gz": bgz, "slim_first_answer_gz": sgz + bgz})
    avg_b = sum(r["bucket_gz"] for r in rows) / len(rows)
    mx_b = max(r["bucket_gz"] for r in rows)
    res.update({"first_screen": {"full": {"raw": fraw_o, "gz": fgz_o, "files": fn}, "slim": {"raw": sraw, "gz": sgz, "files": sn}},
                "questions": rows, "slim_first_answer_gz_avg": sgz + avg_b, "slim_first_answer_gz_max": sgz + mx_b,
                "reduction_first_screen": 1 - sgz / fgz_o, "reduction_first_answer_avg": 1 - (sgz + avg_b) / fgz_o, "reduction_first_answer_max": 1 - (sgz + mx_b) / fgz_o})
    t = {}
    for name, (bw, rtt) in NET.items():
        t[name] = {"full_ready": est(fgz_o, 3, bw, rtt), "slim_ready": est(sgz, 3, bw, rtt),
                   "full_first_answer": est(fgz_o, 3, bw, rtt), "slim_first_answer_avg": est(sgz + avg_b, 4, bw, rtt), "slim_first_answer_max": est(sgz + mx_b, 4, bw, rtt)}
    res["mobile_estimate"] = t
    # 요약 출력
    kb = lambda n: "%.1f KB" % (n / 1024)
    print("전체 파일 합계: full raw %s gz %s | slim raw %s gz %s" % (kb(sum(v[0] for v in F.values())), kb(sum(v[1] for v in F.values())), kb(sum(v[0] for v in S.values())), kb(sum(v[1] for v in S.values()))))
    print("첫 화면: full gz %s (raw %s) | slim gz %s (raw %s) -> %.1f%% 감소" % (kb(fgz_o), kb(fraw_o), kb(sgz), kb(sraw), 100 * res["reduction_first_screen"]))
    for r in rows:
        print("  첫 질문 %-40s %-6s 버킷 %d개 gz %s -> 첫 답까지 %s" % (r["q"][:22], r["kind"], len(r["buckets"]), kb(r["bucket_gz"]), kb(r["slim_first_answer_gz"])))
    print("첫 답까지 slim 평균 %s (%.1f%% 감소), 최대 %s (%.1f%% 감소)" % (kb(res["slim_first_answer_gz_avg"]), 100 * res["reduction_first_answer_avg"], kb(res["slim_first_answer_gz_max"]), 100 * res["reduction_first_answer_max"]))
    for k, v in t.items():
        print("%s: full %.1fs | slim 입력 가능 %.1fs, 첫 답 평균 %.1fs, 최대 %.1fs" % (k, v["full_ready"], v["slim_ready"], v["slim_first_answer_avg"], v["slim_first_answer_max"]))
    if a.json:
        Path(a.json).write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()

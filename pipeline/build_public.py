#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""GitHub Pages 공개용 정적 사이트 만들기.

입력: prototype/ (index.html, admin.html, css, js, assets, config.js) 와 prototype/data/corpus.json (engine/build_corpus.py 가 만든 말뭉치)
출력: dist_slim/ 또는 dist_full/  (그대로 저장소 루트나 Pages 폴더에 올리면 되는 정적 사이트)

  --mode full  corpus.json(공지 본문 포함)을 그대로 싣는다. 공개 저장소에 본문 전체가 재배포되는 형태.
  --mode slim  공지 본문 전체를 싣지 않는다.
       data/corpus_index.json   제목·게시일·부서·원문 링크·신청 구간(periods)·상태 계산 값·검색용 키워드(첫 화면에 필요)
       data/bodies/<버킷>.json  근거 인용용 짧은 발췌(공지당 최대 N자), 첨부 파일명·주소, 구간 원문 줄(답 카드를 그릴 때만 받는다)
     발췌는 agent.js 의 근거 고르기 코드를 그대로 돌려(evidence_oracle.js) 질문 종류별로 실제 뽑히는 줄을 우선으로 남긴다.
     그보다 먼저 값이 적힌 짧은 줄(최대 18학점, 팀당 1~5명)을 원문 줄 그대로 담는다(value_lines.js, 공지당 110자까지).
     검색용 키워드는 본문에서 뽑은 상위 어휘 몇 개(순서·문장 없음)라서 원문을 복원할 수 없다.

사용 예
  python3 pipeline/build_public.py --mode slim            # dist_slim/
  python3 pipeline/build_public.py --mode full            # dist_full/
  python3 pipeline/build_public.py --mode slim --excerpt-chars 300 --kw 16 --out /tmp/x
"""
import argparse, collections, hashlib, html, json, math, os, re, shutil, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE_URL = "https://kau.ac.kr/kaulife/"
FACETS = ("when", "who", "how", "where", "contact", "benefit")
SELECT_RR = int(os.environ.get("KAU_SELECT_RR", "1"))  # 질문 종류별로 먼저 담는 줄 수(순위). 기본 1
ORG_RE = re.compile(r"(?:주최\s*[/·]\s*주관|주최|주관|주최기관|주관기관|시행)\s*[:：]\s*([^\n]{2,60})")
# 공개 저장소에는 개인이 쓰는 휴대전화·개인 메일을 싣지 않는다(학교 대표·부서 유선번호와 학교 메일은 그대로 둔다)
MOBILE_RE = re.compile(r"(?<!\d)01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}(?!\d)")
EMAIL_RE = re.compile(r"[A-Za-z0-9_.+-]+@([A-Za-z0-9_-]+\.)+[A-Za-z]{2,}")  # 한글이 아닌 ASCII만(자바스크립트 시험과 같은 기준)
SCHOOL_MAIL = re.compile(r"@([\w-]+\.)*kau\.ac\.kr$", re.I)
ASCII_TOK = re.compile(r"[A-Za-z]{3,}")
HANGUL_TOK = re.compile(r"[가-힣]{2,}")


MASK_ALL_MAIL = bool(int(os.environ.get("KAU_MASK_ALL_MAIL", "0")))  # 1이면 학교 메일도 가린다(--mask-all-mail)


def mask_contacts(t):
    t = MOBILE_RE.sub("[전화]", t)
    return EMAIL_RE.sub(lambda m: m.group(0) if (SCHOOL_MAIL.search(m.group(0)) and not MASK_ALL_MAIL) else "[메일]", t)


def die(msg):
    print("오류:", msg, file=sys.stderr)
    sys.exit(2)


# ───────── 공통: 정적 파일 복사 ─────────
SITE_ITEMS = ("index.html", "admin.html", "css", "js", "assets", "config.js")


def copy_static(src, out):
    """사이트 파일만 복사한다(tests, data, README 등은 제외). src 는 prototype/ 이거나 저장소 루트 배치 둘 다 가능."""
    for name in SITE_ITEMS:
        p = src / name
        if p.is_dir():
            for q in sorted(p.rglob("*")):
                if q.is_file() and q.suffix not in (".bak", ".map") and not q.name.startswith(".") and "__pycache__" not in q.parts:
                    dst = out / q.relative_to(src)
                    dst.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(q, dst)
        elif p.is_file():
            shutil.copy2(p, out / name)


# ───────── slim: 키워드·발췌·버킷 ─────────
PARTICLES = sorted("에서는 에서의 에서도 으로는 으로도 으로의 에서 으로 에게 까지 부터 에는 에도 에의 이라 라는 라고 하는 하여 하고 하며 하면 합니다 입니다 됩니다 으며 이며 로서 로써 보다 처럼 마다 께서 의 을 를 은 는 이 가 에 도 로 와 과 만 및".split(), key=len, reverse=True)


def stem(t):
    """낱말 끝의 조사를 한 번 떼어 낸다. 떼어 낸 말은 원래 낱말의 앞부분이라, 본문에 실제로 있는 글자 덩어리만 남는다."""
    if HANGUL_TOK.fullmatch(t):
        for p in PARTICLES:
            if t.endswith(p) and len(t) - len(p) >= 2:
                return t[: -len(p)]
    return t


def tokens(body):
    return [stem(t) for t in HANGUL_TOK.findall(body)] + ASCII_TOK.findall(body)


def build_vocab(docs, alias):
    """학생이 물을 법한 말: 공지 제목과 학생 표현(alias)에 나오는 어휘(조사 뗀 꼴)"""
    v = set()
    for d in docs:
        v.update(stem(t) for t in HANGUL_TOK.findall(d["title"]))
    for t in alias.values():
        v.update(stem(x) for x in HANGUL_TOK.findall(t))
    return v


VOCAB_BOOST = float(os.environ.get("KAU_VOCAB_BOOST", "3"))


def pick_kw(docs, k, vocab):
    hb = [d for d in docs if d.get("hb") and d.get("body")]
    df = collections.Counter()
    tfs = {}
    for d in hb:
        tf = collections.Counter(tokens(mask_contacts(d["body"])))
        tfs[d["id"]] = tf
        df.update(tf.keys())
    n = len(hb)
    out = {}
    for d in hb:
        tf = tfs[d["id"]]
        cand = []
        for t, c in tf.items():
            if len(t) > 12 or df[t] < 2 or df[t] > 0.2 * n:
                continue
            boost = VOCAB_BOOST if (t in vocab or (len(t) > 2 and t[:-1] in vocab) or (len(t) > 3 and t[:-2] in vocab)) else 1.0
            cand.append((c * math.log(n / df[t]) * boost, t))
        cand.sort(key=lambda x: (-x[0], x[1]))
        sel = []
        for _, t in cand:
            if any(t in s for s in sel):  # 이미 고른 더 긴 낱말에 들어 있으면 중복
                continue
            sel.append(t)
            if len(sel) >= k:
                break
        out[d["id"]] = sel
    return out


def run_oracle(src, corpus_path):
    cmd = ["node", str(Path(__file__).resolve().parent / "evidence_oracle.js"), str(src), str(corpus_path)]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        die("evidence_oracle.js 실패: " + r.stderr[:500])
    for line in r.stderr.splitlines():
        if line.startswith("[oracle]"):
            print(line)
    return json.loads(r.stdout)


def run_values(src, corpus_path):
    """값이 적힌 짧은 줄(최대 18학점, 팀당 1~5명)을 화면의 답 읽기 코드로 찾는다. 실패하면 빈 결과로 넘어간다(발췌는 그대로 만들어진다)."""
    cmd = ["node", str(Path(__file__).resolve().parent / "value_lines.js"), str(src), str(corpus_path)]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        print("[values] 건너뜀: " + r.stderr[:200])
        return {}
    try:
        return json.loads(r.stdout)
    except ValueError:
        return {}


def pos_of(body, text):
    t = text.rstrip("…")
    for n in (24, 14, 8):
        i = body.find(t[:n])
        if i >= 0:
            return i
    return 10 ** 9


BULLET_HEAD = re.compile(r"^[\s\-\*○●◦▶▷■□◆◇※ㅇ❍·•ㆍ]+")  # js/agent.js가 근거 문장을 만들 때 떼는 글머리표와 같다
VALUE_BUDGET = int(os.environ.get("KAU_VALUE_BUDGET", "110"))  # 값이 적힌 줄에 쓰는 글자 수(공지당). 전체 예산 안에서 쓴다


_GAP_SKIP = re.compile(r"^[\-\*○●◦▶▷■□◆◇※ㅇ❍·•ㆍ|]+")


def adjacent_in(fbody, a, b):
    """발췌 줄 a 바로 다음에 b가 본문에서 이어지는가(공백과 글머리표는 무시). 잘린 줄('…') 뒤는 이어진 것으로 보지 않는다."""
    if a.endswith("…"):
        return False
    fa = re.sub(r"\s+", "", a)
    fb = re.sub(r"\s+", "", b.rstrip("…"))[:12]
    if len(fa) < 2 or len(fb) < 2:
        return False
    i = fbody.find(fa)
    while i >= 0:
        rest = _GAP_SKIP.sub("", fbody[i + len(fa): i + len(fa) + 40])
        if rest.startswith(fb):
            return True
        i = fbody.find(fa, i + 1)
    return False


def make_excerpt(d, cands, budget, values=None):
    """공지 한 건의 발췌: ①주최 줄(교내·교외 판정에 필요) ②신청·행사 구간 원문 줄 ③근거로 자주 뽑히는 줄 순서로, 예산(글자 수) 안에서."""
    body = mask_contacts(d["body"])
    lines, used, seen = [], 0, set()

    def add(t, force=False, pos=None):
        nonlocal used
        t = t.strip()
        key = re.sub(r"\s+", "", t)
        if not t or key in seen:
            return True
        if not force and used + len(t) + 1 > budget:
            return False
        seen.add(key)
        lines.append((pos_of(body, t) if pos is None else pos, t, len(lines), force))
        used += len(t) + 1
        return True

    m = ORG_RE.search(d["body"])
    org = mask_contacts(m.group(0)) if m else ""
    if org:
        add(org, force=True)
    c = cands.get(d["id"]) or {"all": [], "single": {}, "titled": {}, "periods": []}
    # 카드가 '날짜는 이 줄에서 읽었어요'로 보여 주는 구간 줄(기준일을 바꿔 가며 statusAt이 고르는 줄)을 먼저 담는다
    plines = list(c.get("periods") or [])
    if not plines:
        for p in sorted(d.get("per") or [], key=lambda p: 0 if p.get("role") == "apply" else 1):
            if p.get("text") and p["text"] not in plines:
                plines.append(p["text"])
    for t in plines[:3]:
        if not add(mask_contacts(t)):
            break
    def add_values():
        # 값이 적힌 짧은 줄(최대 18학점, 팀당 1~5명): 본문 순서로, 묶음(이름 줄과 값 줄)은 통째로. 정해 둔 글자 수까지만
        vused = 0
        for grp in (values or {}).get(d["id"]) or []:
            texts = [BULLET_HEAD.sub("", mask_contacts(x["t"])) for x in grp]  # 근거 문장과 같게 줄 앞 글머리표는 뗀다
            need = sum(len(t.strip()) + 1 for t in texts if re.sub(r"\s+", "", t) not in seen)
            if vused + need > VALUE_BUDGET or used + need > budget:
                continue
            for x, t in zip(grp, texts):
                add(t, pos=x["p"])
            vused += need

    add_values()  # 구간 줄 다음, 근거 줄보다 먼저(종류별 1위 줄 뒤에 담는 쪽보다 시험 문항에서 나았다)
    # 질문 종류(날짜·방법·대상·문의·장소·혜택)마다 1위 줄을 먼저 고르게 담고(rank0), 남는 예산은 여러 질문 조합에서 자주 뽑힌 줄 순서로 채운다
    order = ("when", "how", "who", "contact", "where", "benefit")
    rr = SELECT_RR
    for rank in range(rr):
        for src_key in ("single", "titled"):
            for f in order:
                ev = c[src_key].get(f) or []
                if rank < len(ev):
                    add(mask_contacts(ev[rank]))  # 예산이 모자라면 건너뛰고 다음 줄을 시도
    for x in c["all"]:
        add(mask_contacts(x["t"]))
    # 본문에서 떨어져 있던 줄 사이에는 빈 줄을 둔다. 읽는 쪽이 떨어진 줄을 한 항목으로 잇지 않게 하는 표시다.
    # 싣는 줄은 전과 같고(글자 수 예산은 줄의 글자로만 센다) 빈 줄만 더해진다
    fbody = re.sub(r"\s+", "", body)
    lines.sort(key=lambda x: x[0])
    out = []
    for k, row in enumerate(lines):
        if k and not adjacent_in(fbody, lines[k - 1][1], row[1]):
            out.append("")
        out.append(row[1])
    return "\n".join(out), org


def quarter_key(d, board_code):
    y, m = int(d["date"][:4]), int(d["date"][5:7])
    if (y, m) < (2022, 7):
        return "%s-old" % board_code
    return "%s-%dq%d" % (board_code, y, (m - 1) // 3 + 1)


def compact_per(p):
    o = {}
    for k, v in p.items():
        if k == "text":
            continue
        if v is None or v is False or v == "":
            continue
        if k == "label" and isinstance(v, str):
            v = mask_contacts(v)  # 구간 이름표가 서식 예시 줄(이름과 번호를 적어 보인 줄)에서 따온 경우에도 번호·메일은 싣지 않는다
        o[k] = v
    return o


def write_json(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def build_slim(corpus, alias, src, corpus_path, out, a):
    docs = corpus["docs"]
    boards, board_idx = [], {}
    php_of = {}
    for d in docs:
        m = re.match(re.escape(BASE_URL) + r"(\w+)\.php\?code=(s\d+)&page=&mode=read&seq=(\d+)$", d["url"])
        if m:
            php_of.setdefault(d["board"], (m.group(1), d["code"]))
    for d in docs:
        if d["board"] not in board_idx:
            php, code = php_of.get(d["board"], ("notice", d["code"]))
            board_idx[d["board"]] = len(boards)
            boards.append({"name": d["board"], "code": d["code"], "php": php})
    depts, dept_idx = [], {}
    cols = {"b": [], "seq": [], "t": [], "dp": [], "dt": []}
    ov, prev = {}, 0
    for i, d in enumerate(docs):
        bd = boards[board_idx[d["board"]]]
        cols["b"].append(board_idx[d["board"]])
        cols["seq"].append(d["seq"] - prev)
        prev = d["seq"]
        cols["t"].append(d["title"])
        dp = d.get("dept", "")
        if dp not in dept_idx:
            dept_idx[dp] = len(depts)
            depts.append(dp)
        cols["dp"].append(dept_idx[dp])
        cols["dt"].append(d["date"])
        exp_url = "%s%s.php?code=%s&page=&mode=read&seq=%d" % (BASE_URL, bd["php"], d["code"], d["seq"])
        o = {}
        if d["id"] != "n%d" % d["seq"]:
            o["id"] = d["id"]
        if d["code"] != bd["code"]:
            o["code"] = d["code"]
        if d["url"] != exp_url:
            o["url"] = d["url"]
        if o:
            ov[str(i)] = o

    vocab = build_vocab(docs, alias)
    kws = pick_kw(docs, a.kw, vocab) if a.kw > 0 else {}
    # 키워드는 사전(낱말 목록) + 공지별 사전 번호의 차이값으로 싣는다(전송 크기 절감). 자주 나오는 낱말이 작은 번호를 받는다.
    fq = collections.Counter(t for v in kws.values() for t in v)
    kwd = [t for t, _ in sorted(fq.items(), key=lambda x: (-x[1], x[0]))]
    kwi = {t: i for i, t in enumerate(kwd)}
    cands = run_oracle(src, corpus_path) if a.excerpt_chars > 0 else {}
    values = run_values(src, corpus_path) if a.excerpt_chars > 0 else {}
    pos = {d["id"]: i for i, d in enumerate(docs)}
    hb_rows, buckets, bucket_n = [], {}, collections.Counter()
    stats = collections.Counter()
    for d in docs:
        if not d.get("hb"):
            continue
        key = quarter_key(d, d["code"])
        budget = a.excerpt_chars
        if a.max_ratio > 0:
            budget = max(min(budget, a.min_chars), min(budget, int(len(d["body"]) * a.max_ratio)))
        ex, org = make_excerpt(d, cands, budget, values) if a.excerpt_chars > 0 else ("", "")
        if a.excerpt_chars <= 0:
            m = ORG_RE.search(d["body"])
            org = mask_contacts(m.group(0)) if m else ""
        row = {"i": pos[d["id"]], "bl": d["bl"], "k": key}
        for k in ("pin", "roll", "amend", "ocr", "ir"):
            if d.get(k):
                row[k] = True
        if d.get("ocrtxt"):
            row["ocrtxt"] = d["ocrtxt"]  # 텍스트 대신 판독 글자 수만 전달해 근거 출처를 보존
        if d.get("img"):
            row["img"] = d["img"]
        if d.get("upd") is not None:
            row["upd"] = d["upd"]
        if d.get("att"):
            row["na"] = len(d["att"])
        if d.get("per"):
            row["per"] = [compact_per(p) for p in d["per"]]
        if org:
            row["org"] = org
        if kws.get(d["id"]):
            idx_ = sorted(kwi[t] for t in kws[d["id"]])
            row["kw"] = [idx_[0]] + [idx_[j] - idx_[j - 1] for j in range(1, len(idx_))]
        hb_rows.append(row)
        b = {}
        if ex:
            b["x"] = ex
        if d.get("att"):
            b["at"] = [[x.get("n", ""), x.get("x", ""), x.get("u", "")] for x in d["att"]]
        pt = [mask_contacts(p.get("text") or "") for p in d.get("per") or []]
        if any(pt):
            b["pt"] = pt
        buckets.setdefault(key, {})[d["id"]] = b
        bucket_n[key] += 1
        stats["excerpt_chars"] += len(ex)
        stats["docs"] += 1
        stats["kw_tokens"] += len(kws.get(d["id"], []))
    meta = dict(corpus["meta"])
    meta["slim"] = {"excerpt_chars_max": a.excerpt_chars, "max_ratio": a.max_ratio, "kw_per_doc": a.kw, "bucket": "board-quarter", "bodies": "발췌만(본문 전체 아님)",
                    "avg_excerpt_chars": round(stats["excerpt_chars"] / max(1, stats["docs"]), 1), "avg_kw": round(stats["kw_tokens"] / max(1, stats["docs"]), 1)}
    ix = {"v": 1, "meta": meta, "base_url": BASE_URL, "boards": boards, "depts": depts, "n": len(docs), "cols": cols, "ov": ov,
          "kwd": kwd, "hb": hb_rows, "buckets": dict(sorted(bucket_n.items()))}
    data = out / "data"
    write_json(data / "corpus_index.json", ix)
    for k, v in buckets.items():
        write_json(data / "bodies" / (k + ".json"), v)
    return meta["slim"]


# ───────── 공개용 부가 파일 ─────────
def notice_items(mode, slim, built):
    n_slim = slim["excerpt_chars_max"] if slim else 0
    items = [
        ("출처", ["한국항공대학교 홈페이지(https://kau.ac.kr) 일반공지·학사공지(대회 예선 범위)와 장학/대출공지·행사공지 게시판의 공개 글. 본문을 읽은 글의 범위는 화면의 ‘수집 현황’에 나오고, 나머지 글은 제목만 색인했습니다.", "공지의 저작권은 한국항공대학교와 각 작성 부서에 있습니다. 이 사이트는 학교의 공식 서비스가 아니며, 학교가 내용을 보증하지 않습니다."]),
        ("실린 내용", (["공지 본문 전체를 싣지 않았습니다. 제목, 게시일, 부서, 원문 링크, 첨부 파일 이름과 링크, 글에서 읽어 낸 신청기간, 답을 보여 줄 때 인용하는 짧은 발췌(공지당 최대 %d자), 검색에 쓰는 낱말 목록만 있습니다." % n_slim,
                        "발췌는 수집한 글에서 뽑았습니다. 포스터나 첨부 첫 장에서 자동으로 읽은 글자와 날짜는 오인식할 수 있어 원문 확인이 필요합니다. 다만 표가 칸마다 줄로 풀려 있는 본문에서는 같은 행의 칸을 공백으로 이은 줄(예: 금상 1점 1,000,000원)이 들어 있을 수 있고, 이때도 원문에 있는 낱말만 같은 순서로 씁니다. 새로 쓴 문장은 없습니다(slim 빌드가 끝날 때 원문과 견주어 확인합니다).",
                        "모든 카드에 원문 링크가 있습니다. 전체 내용은 원문에서 확인해 주세요."] if mode == "slim" else
                       ["공지 본문(앞부분 최대 3,200자)이 데이터 파일에 그대로 들어 있습니다. 공개 저장소에 올리기 전에 slim 빌드로 줄이는 것을 권장합니다."])),
        ("개인정보", ["개인정보를 따로 수집하거나 새로 싣지 않습니다. 학번·주민등록번호 형태, 휴대전화 번호, 학교 밖 개인 메일 주소는 가려서 실었습니다." +
                      (" 학교 메일 주소도 가렸습니다." if MASK_ALL_MAIL else " 공지에 이미 공개된 담당 부서·담당자의 업무용 연락처(유선 전화번호, 학교 메일 주소)와 담당자 이름은 원문 그대로 남아 있을 수 있습니다."),
                      "검색은 브라우저에서 실행됩니다. AI 문장 기능을 켜면 개인정보 형식을 가린 질문과 공지 발췌가 팀 서버를 거쳐 Moonshot AI로 전송될 수 있습니다. 영어로 인식된 질문은 이 기능을 사용하지 않습니다."]),
        ("수집 방법", ["학교 홈페이지에는 일반공지·학사공지·장학/대출공지·행사공지 목록의 앞쪽 몇 쪽과 새 글·고쳐진 글의 상세 쪽만 요청합니다. 예전 글의 본문은 같은 방식으로 한 번 순서대로 읽어 두었습니다. 요청은 한 번에 1건씩, 요청 사이에 2초 이상 간격을 두고, 사용자 에이전트에 팀 이름과 목적을 밝힙니다.",
                    "서버에서 30분마다(매일 07~24시) 자동으로 새 글을 확인하며, 바뀐 것이 있고 시험을 모두 통과했을 때만 이 저장소의 data 폴더가 갱신됩니다. 화면 위쪽에 마지막 확인 시각이 표시됩니다.",
                    "팀 대표가 학교에 전화로 문의해 네 게시판의 공개 공지를 이 프로젝트에서 이용해도 된다는 구두 답변을 받았습니다. 서면 회신은 받지 못했고, 학교가 중단을 요청하면 바로 자동 갱신을 멈춥니다."]),
        ("정확도와 오류", ["신청기간과 신청 상태는 공지 글에서 프로그램이 읽은 값이라 틀릴 수 있습니다. 중요한 일정은 반드시 카드의 원문 링크에서 확인해 주세요.",
                          "마지막 수집 시각은 화면 위쪽에 표시됩니다. 그 뒤에 올라오거나 고쳐진 공지는 빠져 있을 수 있습니다."]),
        ("삭제·정정 요청", ["이 저장소의 Issues(이슈)에 글을 남겨 주세요. 해당 공지와 요청 내용을 적어 주시면 확인한 뒤 데이터에서 빼거나 고칩니다. 개인 연락처는 적지 않아도 됩니다."]),
        ("라이선스", ["코드는 MIT 라이선스입니다. 공지 내용(데이터)은 이 라이선스에 포함되지 않으며 원 저작권자에게 있습니다."]),
        ("데이터 생성", ["데이터 생성 시각: %s" % built]),
    ]
    return items


def write_notice(out, mode, slim, built):
    items = notice_items(mode, slim, built)
    md = ["# 데이터 안내 · KAU 공지 도우미", ""]
    for h, ps in items:
        md.append("## " + h)
        md.append("")
        for p in ps:
            md.append("- " + p)
        md.append("")
    (out / "DATA_NOTICE.md").write_text("\n".join(md), encoding="utf-8")
    body = "".join("<h2>%s</h2><ul>%s</ul>" % (html.escape(h), "".join("<li>%s</li>" % html.escape(p) for p in ps)) for h, ps in items)
    (out / "notice.html").write_text(
        '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
        '<title>데이터 안내 · KAU 공지 도우미</title><link rel="stylesheet" href="css/app.css">'
        '<style>main{max-width:780px;line-height:1.7}main h1{font-size:1.3rem}main h2{font-size:1.05rem;margin:1.4rem 0 .3rem}main li{margin:.3rem 0}</style></head>'
        '<body><main><h1>데이터 안내</h1>%s<p><a href="index.html">도우미로 돌아가기</a></p></main></body></html>' % body, encoding="utf-8")


def write_404(out, site_base):
    base_js = json.dumps(site_base)
    (out / "404.html").write_text(
        '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
        '<meta name="robots" content="noindex"><title>페이지를 찾을 수 없어요 · KAU 공지 도우미</title>'
        '<style>body{margin:0;font:17px/1.7 system-ui,-apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;color:#1c2430;background:#f6f8fb}'
        'main{max-width:560px;margin:0 auto;padding:4rem 1.2rem;text-align:center}h1{font-size:1.4rem;margin:0 0 .6rem}p{margin:.4rem 0;color:#4a5565}'
        'a.go{display:inline-block;margin-top:1.4rem;padding:.7rem 1.4rem;border-radius:12px;background:#12305a;color:#fff;text-decoration:none;font-weight:650}</style></head>'
        '<body><main><h1>찾으시는 페이지가 없어요</h1><p>주소가 바뀌었거나 잘못 입력됐을 수 있어요.</p><p>공지 도우미 처음 화면에서 다시 물어봐 주세요.</p>'
        '<a class="go" id="home" href="./">공지 도우미로 가기</a></main>'
        '<script>(function(){var b=%s;if(!b){var s=location.pathname.split("/")[1];b=(/\\.github\\.io$/.test(location.hostname)&&s)?"/"+s+"/":"/";}'
        'document.getElementById("home").setAttribute("href",b);})();</script></body></html>' % base_js, encoding="utf-8")


def patch_index(out, mode):
    p = out / "index.html"
    s = p.read_text(encoding="utf-8")
    foot = ('<p class="fine" id="srcnote">출처: 한국항공대학교 홈페이지(kau.ac.kr) 일반·학사·장학/대출·행사 공지. 학교 공식 서비스가 아니에요. '
            '날짜는 글에서 자동으로 읽은 값이라 틀릴 수 있으니 카드의 원문 링크로 확인해 주세요. <a href="notice.html">데이터 안내</a></p>')
    if 'id="srcnote"' not in s:
        s = s.replace("</main>", foot + "\n</main>", 1)
    if "js/data_loader.js" not in s:
        die("prototype/index.html에 js/data_loader.js 스크립트가 없습니다")
    p.write_text(s, encoding="utf-8")


def verify_slim(src, out, cpath):
    r = subprocess.run(["node", str((src / "tests" / "roundtrip_slim.js")), str(out / "data"), str(cpath)], capture_output=True, text=True)
    print(r.stdout.strip())
    if r.returncode != 0:
        print(r.stderr[:800], file=sys.stderr)
        die("라운드트립 검증 실패(slim 데이터가 원본 메타와 다름)")


def main():
    ap = argparse.ArgumentParser(description="KAU 공지 도우미 공개용 빌드")
    ap.add_argument("--mode", choices=("full", "slim"), required=True)
    ap.add_argument("--src", default=str(ROOT / "prototype" if (ROOT / "prototype").is_dir() else ROOT), help="입력 사이트 폴더(prototype/ 또는 저장소 루트)")
    ap.add_argument("--corpus", default="", help="말뭉치 파일(기본: <src>/data/corpus.json)")
    ap.add_argument("--out", default="", help="출력 폴더(기본: <루트>/dist_<mode>)")
    ap.add_argument("--excerpt-chars", type=int, default=360, help="slim: 공지당 발췌 최대 글자 수(600 이하)")
    ap.add_argument("--kw", type=int, default=16, help="slim: 공지당 검색용 키워드 수")
    ap.add_argument("--max-ratio", type=float, default=0.0, help="slim: 발췌가 본문 길이에서 차지할 수 있는 비율 상한(0이면 끔). 짧은 공지를 통째로 싣지 않으려는 장치")
    ap.add_argument("--min-chars", type=int, default=120, help="slim: 비율 상한을 쓸 때 발췌 최소 글자 수")
    ap.add_argument("--site-base", default="", help="404 홈 링크용 사이트 경로(예: /kau-notice-helper/). 비우면 주소에서 계산")
    ap.add_argument("--mask-all-mail", action="store_true", help="slim: 학교 메일(@kau.ac.kr)도 [메일]로 가린다(담당자 개인 메일 노출이 걱정될 때)")
    ap.add_argument("--no-verify", action="store_true")
    ap.add_argument("--data-only", action="store_true", help="화면 파일은 건드리지 않고 <out>/data 만 만든다(서버가 자기 화면용 데이터를 만들 때)")
    a = ap.parse_args()
    if a.mask_all_mail:
        global MASK_ALL_MAIL
        MASK_ALL_MAIL = True
        os.environ["KAU_MASK_ALL_MAIL"] = "1"
    if a.excerpt_chars > 600:
        die("--excerpt-chars 는 600 이하로 두세요(재배포 부담을 줄이려는 상한)")
    src = Path(a.src).resolve()
    cpath = Path(a.corpus).resolve() if a.corpus else src / "data" / "corpus.json"
    out = Path(a.out).resolve() if a.out else ROOT / ("dist_" + a.mode)
    if not cpath.exists():
        die("말뭉치가 없습니다: %s (engine/build_corpus.py 로 먼저 만드세요)" % cpath)
    for need in (("js",) if a.data_only else ("index.html", "admin.html", "css", "js", "assets", "config.js")):
        if not (src / need).exists():
            die("prototype에 %s 가 없습니다" % need)
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    if not a.data_only:
        copy_static(src, out)
    corpus = json.loads(cpath.read_text(encoding="utf-8"))
    # 별칭·메뉴·연락처 파일은 말뭉치와 같은 폴더에 있으면 그것을 쓴다(말뭉치를 다른 폴더에 만들었을 때)
    d = cpath.parent if (cpath.parent / "alias.json").exists() else src / "data"
    alias = json.loads((d / "alias.json").read_text(encoding="utf-8"))
    (out / "data").mkdir(exist_ok=True)
    for f in ("alias.json", "menus.json", "contacts.json", "changes.json"):
        if (d / f).exists():
            shutil.copy2(d / f, out / "data" / f)
    slim = None
    if a.mode == "full":
        shutil.copy2(cpath, out / "data" / "corpus.json")
    else:
        slim = build_slim(corpus, alias, src, cpath, out, a)
    if a.data_only:
        tot = sum(f.stat().st_size for f in (out / "data").rglob("*") if f.is_file())
        print("데이터만 만듦: %s (%s) 파일 %d개, %.2f MB" % (out / "data", a.mode, sum(1 for f in (out / "data").rglob("*") if f.is_file()), tot / 1e6))
        if slim:
            print("slim:", json.dumps(slim, ensure_ascii=False))
        if a.mode == "slim" and not a.no_verify:
            verify_slim(src, out, cpath)
        return
    cfg = (src / "config.js").read_text(encoding="utf-8").split("// 빌드 스크립트")[0].rstrip() + "\n// 빌드 스크립트(pipeline/build_public.py)가 붙인 줄: 데이터 모양\nwindow.KAU_DATA_MODE = '%s';\n" % a.mode
    (out / "config.js").write_text(cfg, encoding="utf-8")
    patch_index(out, a.mode)
    write_notice(out, a.mode, slim, corpus["meta"].get("built", ""))
    write_404(out, a.site_base)
    (out / "robots.txt").write_text("User-agent: *\nAllow: /\n", encoding="utf-8")
    (out / ".nojekyll").write_text("", encoding="utf-8")
    tot = sum(f.stat().st_size for f in out.rglob("*") if f.is_file())
    print("빌드 완료: %s (%s) 파일 %d개, %.2f MB" % (out, a.mode, sum(1 for f in out.rglob("*") if f.is_file()), tot / 1e6))
    if slim:
        print("slim:", json.dumps(slim, ensure_ascii=False))
    if a.mode == "slim" and not a.no_verify:
        verify_slim(src, out, cpath)


if __name__ == "__main__":
    main()

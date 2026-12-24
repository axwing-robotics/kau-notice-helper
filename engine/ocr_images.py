# -*- coding: utf-8 -*-
"""본문이 이미지뿐인 공지의 이미지 글자 읽기(OCR) 파이프라인. 새 파일(기존 날짜 로직은 건드리지 않는다).

단계(명령 하나씩, 앞 단계 결과 파일을 다음 단계가 읽는다)
  python3 engine/ocr_images.py targets            대상 공지·이미지 집계 -> ocr/targets.json
  python3 engine/ocr_images.py fetch [--limit N]  대상 이미지 내려받기(학교 서버: 한 번에 1개, 요청 간격 2초 이상) -> ocr/images/
  python3 engine/ocr_images.py ocr [--engine E]   OCR 실행 -> ocr/ocr_results.json
  python3 engine/ocr_images.py show DOC_ID        한 건의 OCR 결과와 period_extract 결과 보기

엔진(--engine)
  vision   macOS Vision(ko-KR+en-US). ocr/ocr_tile.swift 를 컴파일해 쓴다. 맥 로그인 세션에서만 동작한다
           (샌드박스 안에서는 Vision 요청이 전부 "Failed to create CVPixelBuffer"로 실패한다).
  rapid    RapidOCR(PP-OCR, onnxruntime) 한국어 인식 모델. 샌드박스 안에서도 돈다.
  easy     EasyOCR(ko+en). 같은 용도.

결과 파일 형식(ocr/ocr_results.json)
  {"_meta": {...}, "<doc_id>": {"images": [{"file": "상대경로", "text": "...", "conf": 0.0~1.0, "n": 줄 수, "w": 가로, "h": 세로}], "text": "이미지별 글자를 이어 붙인 것"}}
build_corpus.py 는 이 파일이 있을 때만 읽어 본문 뒤에 붙인다. 파일이 없으면 이전과 똑같이 동작한다.

학교 서버 접속 규칙(엄수): 이미지 파일만, 한 번에 한 개, 요청 사이 2초 이상, 아래 UA. 이미 받은 파일은 다시 받지 않는다.
"""
import argparse, hashlib, json, os, re, subprocess, sys, time, shutil, urllib.error, urllib.parse, urllib.request, datetime as dt
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "engine"))
import period_extract as pe  # noqa: E402  (정규화 함수 pe.norm만 쓴다)

EVENTS = ROOT / "data_v2/events.jsonl"
OCR_DIR = ROOT / "ocr"
IMG_DIR = OCR_DIR / "images"
TARGETS = OCR_DIR / "targets.json"
RESULTS = OCR_DIR / "ocr_results.json"
LIVE = os.environ.get("KAU_OCR_LIVE", "")   # 서버가 새 공지의 그림을 읽어 쌓는 파일(engine/read_pictures.py)
FETCH_LOG = OCR_DIR / "fetch_log.jsonl"
# 이미 받아 둔 파일(원본 작업 폴더)을 먼저 찾아 재사용한다. 읽기만 한다.
REUSE_DIRS = [ROOT.parents[2] / "artifacts/09_작업_v1/attach/assets", ROOT / "attach/assets"]
IMAGE_READS = [ROOT / "data/image_reads.json", ROOT.parents[2] / "artifacts/09_작업_v1/data/image_reads.json"]

UA = "KAU-AIBuilders-NoticeBot/0.2 (student team Xwing; https://github.com/axwing-robotics/kau-notice-helper)"
GAP_K = 10.0           # 줄 조립 기본값: 같은 줄이라도 이웃 상자와의 가로 간격이 글자 높이의 10배를 넘으면 줄을 나눈다(표의 이름표|값은 붙이고 2단 글만 나눔). 41장 날짜 평가는 none/0/1.5/3/6/10 모두 같고, 카드 근거 줄이 본문에 없는 건수는 gap 0:60 3:20 6:12 10:4 none:10 이라 10으로 정함
MIN_GAP = 2.5          # 요청 끝난 뒤 다음 요청까지 최소 간격(초). 규칙은 2초 이상
MAX_BYTES = 40 * 1024 * 1024
IMG_EXT = {"jpg", "jpeg", "png", "gif", "webp", "bmp"}
YEARS = ("2025", "2026")
SHORT = 30             # 본문이 이 글자 수 미만이면 "읽을 수 없는 공지"
# 학번·이름이 줄줄이 적힌 명단 이미지는 받지도 읽지도 않는다(collector/fetch_assets.py 의 '개인 명단' 규칙과 같은 취지)
PERSONAL_LIST = re.compile(r"(명단|합격자|미통과자|수상자|선정자|당선자|장학금\s*대상자|대상자\s*(명단|공고))")


def load_events():
    ev = {}
    for ln in EVENTS.read_text(encoding="utf-8").splitlines():
        ln = ln.strip()
        if not ln.endswith("}"):
            continue
        try:
            e = json.loads(ln)
        except Exception:
            continue
        ev[e["doc_id"]] = e
    return ev


def already_read():
    for p in IMAGE_READS:
        if p.exists():
            d = json.loads(p.read_text(encoding="utf-8"))
            return {k for k in d if not k.startswith("_")}
    return set()


def img_urls(e):
    return [u for u in (e.get("images") or []) if str(u).startswith("http")]


def is_target(e):
    """본문이 30자 미만이거나 needs_ocr 이면서 이미지 URL이 있는 공지."""
    body = pe.norm(e.get("body_text") or "").strip()
    return (len(body) < SHORT or bool(e.get("needs_ocr"))) and bool(img_urls(e))


def ext_of(url):
    m = re.search(r"\.([A-Za-z0-9]{2,5})(?:\?|$)", url)
    return (m.group(1).lower() if m else "")


def file_for(did, url):
    return IMG_DIR / did.replace(":", "_") / (hashlib.md5(url.encode()).hexdigest()[:10] + "." + (ext_of(url) or "bin"))


def cmd_targets(a):
    ev = load_events()
    read = already_read()
    allt = {}
    for did, e in ev.items():
        if is_target(e):
            allt[did] = e
    sel = {d: e for d, e in allt.items() if e["posted_at"][:4] in YEARS and d not in read}
    skipped = {d: e for d, e in sel.items() if PERSONAL_LIST.search(e["title"])}
    sel = {d: e for d, e in sel.items() if d not in skipped}
    by_year, by_board = {}, {}
    for d, e in allt.items():
        y = e["posted_at"][:4]
        by_year.setdefault(y, {"docs": 0, "imgs": 0, "already_read": 0})
        by_year[y]["docs"] += 1
        by_year[y]["imgs"] += len(img_urls(e))
        by_year[y]["already_read"] += d in read
    for d, e in sel.items():
        k = "%s/%s" % (e["posted_at"][:4], e["board"])
        by_board.setdefault(k, {"docs": 0, "imgs": 0})
        by_board[k]["docs"] += 1
        by_board[k]["imgs"] += len(img_urls(e))
    rows = [{"doc_id": d, "board": e["board"], "posted_at": e["posted_at"], "title": e["title"], "needs_ocr": bool(e.get("needs_ocr")),
             "body_len": len(pe.norm(e.get("body_text") or "").strip()), "images": img_urls(e)}
            for d, e in sorted(sel.items(), key=lambda kv: kv[1]["posted_at"], reverse=True)]
    out = {"built": dt.datetime.now().isoformat(timespec="seconds"), "rule": "본문<%d자 또는 needs_ocr, 이미지 URL 있음, 게시연도 %s, image_reads 15건 제외" % (SHORT, "/".join(YEARS)),
           "all_years": dict(sorted(by_year.items())), "selected_by_year_board": dict(sorted(by_board.items())),
           "selected_docs": len(rows), "selected_images": sum(len(r["images"]) for r in rows),
           "skipped_personal_list": [{"doc_id": d, "title": e["title"], "images": len(img_urls(e))} for d, e in skipped.items()], "targets": rows}
    # 이미 AI가 읽은 15건: 내려받지 않고 원본 작업 폴더의 파일을 복사해 OCR 품질 비교에만 쓴다
    out["read_docs"] = [{"doc_id": d, "board": ev[d]["board"], "posted_at": ev[d]["posted_at"], "title": ev[d]["title"], "images": img_urls(ev[d])}
                        for d in sorted(read) if d in ev]
    for r in out["read_docs"]:
        for u in r["images"]:
            fn = file_for(r["doc_id"], u)
            ru = find_reuse(r["doc_id"], u)
            if ru and not fn.exists():
                fn.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(ru, fn)
    OCR_DIR.mkdir(parents=True, exist_ok=True)
    TARGETS.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps({k: v for k, v in out.items() if k != "targets"}, ensure_ascii=False, indent=1))


def find_reuse(did, url):
    h = hashlib.md5(url.encode()).hexdigest()[:10]
    for base in REUSE_DIRS:
        d = base / did.replace(":", "_")
        if d.exists():
            for f in d.glob(h + ".*"):
                if f.stat().st_size > 0:
                    return f
    return None


def cmd_fetch(a):
    if not TARGETS.exists():
        cmd_targets(a)
    t = json.loads(TARGETS.read_text(encoding="utf-8"))
    todo = [(r["doc_id"], u) for r in t["targets"] for u in r["images"]]
    seen, uniq = set(), []
    for did, u in todo:  # 같은 URL은 한 번만
        if u not in seen:
            seen.add(u)
            uniq.append((did, u))
    uniq = uniq[: a.limit]
    n_req = n_reuse = n_skip = n_err = 0
    fails = 0
    t0 = time.time()
    last_end = 0.0
    log = FETCH_LOG.open("a", encoding="utf-8")
    for i, (did, url) in enumerate(uniq):
        fn = file_for(did, url)
        if fn.exists() and fn.stat().st_size > 0:
            n_skip += 1
            continue
        ru = find_reuse(did, url)
        if ru:
            fn.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ru, fn)
            n_reuse += 1
            log.write(json.dumps({"doc_id": did, "url": url, "status": "reuse", "bytes": fn.stat().st_size}, ensure_ascii=False) + "\n")
            continue
        if ext_of(url) not in IMG_EXT:
            log.write(json.dumps({"doc_id": did, "url": url, "status": "skip-not-image-ext"}, ensure_ascii=False) + "\n")
            continue
        wait = MIN_GAP - (time.time() - last_end)
        if wait > 0:
            time.sleep(wait)
        rec = {"doc_id": did, "url": url, "ts": dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).isoformat(timespec="seconds")}
        try:
            req = urllib.request.Request(urllib.parse.quote(url, safe=":/?=&%#"), headers={"User-Agent": UA, "Accept": "image/*"})
            with urllib.request.urlopen(req, timeout=40) as r:
                ctype = (r.headers.get("Content-Type") or "").lower()
                rec["http"] = r.status
                rec["ctype"] = ctype
                if not ctype.startswith("image/"):
                    rec["status"] = "skip-not-image"
                    data = b""
                else:
                    data = r.read(MAX_BYTES + 1)
                    if len(data) > MAX_BYTES:
                        rec["status"] = "skip-too-big"
                        data = b""
            if data:
                fn.parent.mkdir(parents=True, exist_ok=True)
                fn.write_bytes(data)
                rec.update({"status": "ok", "bytes": len(data), "file": str(fn.relative_to(ROOT))})
            fails = 0
        except urllib.error.HTTPError as ex:
            rec.update({"status": "error", "http": ex.code, "note": str(ex)[:100]})
            fails += 1
            if ex.code in (403, 429):  # 거절 신호: 즉시 멈춘다
                rec["note"] += " (거절 신호: 수집 중단)"
                n_err += 1
                n_req += 1
                last_end = time.time()
                log.write(json.dumps(rec, ensure_ascii=False) + "\n")
                log.flush()
                break
        except Exception as ex:
            rec.update({"status": "error", "note": str(ex)[:100]})
            fails += 1
        n_req += 1
        n_err += rec["status"] == "error"
        last_end = time.time()
        log.write(json.dumps(rec, ensure_ascii=False) + "\n")
        log.flush()
        if fails >= 3:
            print("연속 실패 3회: 중단")
            break
        if (i + 1) % 10 == 0:
            print("진행 %d/%d  요청 %d  경과 %.0fs" % (i + 1, len(uniq), n_req, time.time() - t0), flush=True)
    log.close()
    print(json.dumps({"unique_images": len(uniq), "requests": n_req, "reused": n_reuse, "already_have": n_skip, "errors": n_err, "elapsed_s": round(time.time() - t0)}, ensure_ascii=False))


# ---------------------------------------------------------------- OCR ----

def rows_to_text(boxes, gap_k=None):
    """boxes: [(text, conf, x_left, y_top, x_right, y_bottom)] 좌표는 이미지 픽셀(위가 0).
    같은 줄(세로 중심이 겹치는 것)끼리 묶어 왼쪽부터 이어 붙인다. '신청기간 : 12.1 ~ 12.15' 처럼 라벨과 값이 따로 잡혀도 한 줄로 합쳐진다.
    gap_k 가 있으면 같은 줄이라도 이웃 글상자와의 가로 간격이 gap_k x 글자 높이보다 넓으면 줄을 나눈다(2단 포스터에서 왼쪽 단 글이 오른쪽 단 날짜 줄 앞에 붙는 것을 막는다)."""
    items = sorted(boxes, key=lambda b: ((b[3] + b[5]) / 2, b[2]))
    rows = []
    for b in items:
        cy = (b[3] + b[5]) / 2
        h = max(1.0, b[5] - b[3])
        if rows and abs(cy - rows[-1]["cy"]) <= 0.55 * min(h, rows[-1]["h"]):
            r = rows[-1]
            r["items"].append(b)
            r["cy"] = (r["cy"] * (len(r["items"]) - 1) + cy) / len(r["items"])
            r["h"] = min(r["h"], h)
        else:
            rows.append({"cy": cy, "h": h, "items": [b]})
    lines = []
    for r in rows:
        its = sorted(r["items"], key=lambda b: b[2])
        segs = [[its[0]]]
        for b in its[1:]:
            prev = segs[-1][-1]
            if gap_k is not None and (b[2] - prev[4]) > gap_k * max(b[5] - b[3], prev[5] - prev[3]):
                segs.append([b])
            else:
                segs[-1].append(b)
        for seg in segs:
            lines.append(" ".join(b[0].strip() for b in seg if b[0].strip()))
    return "\n".join(l for l in lines if l.strip())


def dedupe_boxes(boxes):
    """타일 겹침 구간에서 같은 글자가 두 번 잡힌 것 제거: 공백을 뺀 글이 같고, 세로 위치가 글자 높이 안이며, 가로로 절반 넘게 겹치면 신뢰도 높은 쪽만 남긴다."""
    out = []
    for b in sorted(boxes, key=lambda b: -b[1]):
        kb = re.sub(r"\s+", "", b[0])
        dup = False
        for o in out:
            if re.sub(r"\s+", "", o[0]) != kb:
                continue
            h = max(b[5] - b[3], o[5] - o[3], 20)
            ov = min(b[4], o[4]) - max(b[2], o[2])
            if abs((b[3] + b[5]) / 2 - (o[3] + o[5]) / 2) <= h and ov > 0.5 * min(b[4] - b[2], o[4] - o[2]):
                dup = True
                break
        if not dup:
            out.append(b)
    return out


def tiles_for(w, h, tile_h=1800, overlap=240, max_w=2400):
    """큰 포스터 타일링: 가로가 max_w 보다 크면 축소하고, 세로가 tile_h 보다 길면 겹쳐 자른다.
    반환: (배율, [(y0, y1)...]) 좌표는 배율 적용 뒤 기준."""
    s = 1.0
    if w > max_w:
        s = max_w / float(w)
    elif w < 1100:
        s = min(2.0, 1100.0 / w)  # 작은 이미지는 확대
    H = int(round(h * s))
    if H <= tile_h * 1.25:
        return s, [(0, H)]
    ys, y = [], 0
    while y < H:
        y1 = min(H, y + tile_h)
        ys.append((y, y1))
        if y1 >= H:
            break
        y = y1 - overlap
    return s, ys


def ocr_engine_vision(files):
    """macOS Vision. ocr/ocr_tile.swift 를 컴파일한 바이너리를 쓴다. 타일링은 swift 쪽에서 한다."""
    binp = OCR_DIR / "ocr_tile_bin"
    src = OCR_DIR / "ocr_tile.swift"
    if not binp.exists() or binp.stat().st_mtime < src.stat().st_mtime:
        subprocess.run(["swiftc", "-O", str(src), "-o", str(binp)], check=True)
    res = {}
    for f in files:
        p = subprocess.run([str(binp), str(f)], capture_output=True, text=True, timeout=600)
        try:
            j = json.loads(p.stdout)[0]
        except Exception:
            res[f] = {"error": (p.stderr or p.stdout)[:200]}
            continue
        if j.get("error"):
            res[f] = {"error": j["error"]}
            continue
        W, H = j["w"], j["h"]
        boxes = [(l["t"], l["c"], l["x0"] * W, (1 - l["y1"]) * H, l["x1"] * W, (1 - l["y0"]) * H) for l in j["lines"]]
        res[f] = {"boxes": dedupe_boxes(boxes), "w": W, "h": H}
    return res


def flatten(im):
    """배경이 투명한 그림은 흰 바탕에 얹는다. 그냥 바꾸면 까만 바탕이 되어 글자가 묻힌다"""
    from PIL import Image
    if im.mode in ("RGBA", "LA", "PA") or (im.mode == "P" and "transparency" in im.info):
        im = im.convert("RGBA")
        bg = Image.new("RGBA", im.size, (255, 255, 255, 255))
        bg.alpha_composite(im)
        im = bg
    return im.convert("RGB")


_rapid = None


def ocr_engine_rapid(files, mode="tile"):
    """mode: raw=원본 그대로 한 번에, scale=가로 2400px로 줄이거나(작은 이미지는 확대) 한 번에, tile=scale 뒤 세로로 겹쳐 잘라 타일마다 인식(기본)."""
    global _rapid
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = None
    if _rapid is None:
        from rapidocr import RapidOCR, LangRec, OCRVersion, ModelType
        _rapid = RapidOCR(params={"Det.ocr_version": OCRVersion.PPOCRV5, "Det.model_type": ModelType.MOBILE,
                                  "Rec.lang_type": LangRec.KOREAN, "Rec.ocr_version": OCRVersion.PPOCRV5, "Rec.model_type": ModelType.MOBILE})
    res = {}
    for f in files:
        try:
            im = Image.open(f)
            try:
                im.seek(0)
            except Exception:
                pass
            im = flatten(im)
        except Exception as ex:
            res[f] = {"error": "load: %s" % ex}
            continue
        w0, h0 = im.size
        s, ys = tiles_for(w0, h0)
        if mode == "raw":
            s, ys = 1.0, [(0, h0)]
        elif mode == "scale":
            ys = [(0, int(round(h0 * s)))]
        if s != 1.0:
            im = im.resize((int(round(w0 * s)), int(round(h0 * s))), Image.LANCZOS)
        import numpy as np
        boxes = []
        for (y0, y1) in ys:
            crop = np.array(im.crop((0, y0, im.size[0], y1)))
            out = _rapid(crop)
            if out is None or out.boxes is None:
                continue
            for bx, tx, sc in zip(out.boxes, out.txts, out.scores):
                xs = [p[0] for p in bx]
                yv = [p[1] for p in bx]
                boxes.append((tx, float(sc), min(xs) / s, (min(yv) + y0) / s, max(xs) / s, (max(yv) + y0) / s))
        res[f] = {"boxes": dedupe_boxes(boxes), "w": w0, "h": h0}
    return res


def cmd_ocr(a):
    t = json.loads(TARGETS.read_text(encoding="utf-8"))
    ev_docs = {r["doc_id"]: r for r in t["targets"] + t.get("read_docs", [])}
    extra = []
    if a.docs:
        extra = a.docs.split(",")
    dest = Path(a.out) if a.out else RESULTS
    out = json.loads(dest.read_text(encoding="utf-8")) if (dest.exists() and not a.fresh) else {}
    meta = out.get("_meta", {})
    meta.update({"engine": a.engine, "built": dt.datetime.now().isoformat(timespec="seconds"), "mode": a.mode})
    out["_meta"] = meta
    dids = extra or list(ev_docs)
    if a.shard:
        k, m = [int(x) for x in a.shard.split("/")]
        dids = [d for i, d in enumerate(dids) if i % m == k]
    n = 0
    for did in dids:
        d = IMG_DIR / did.replace(":", "_")
        files = sorted(d.glob("*")) if d.exists() else []
        files = [f for f in files if f.suffix.lstrip(".").lower() in IMG_EXT]
        if not files:
            continue
        if did in out and not a.redo and out[did].get("engine") == a.engine:
            continue
        if a.engine == "vision":
            r = ocr_engine_vision(files)
        elif a.engine == "rapid":
            r = ocr_engine_rapid(files, mode=a.mode)
        else:
            raise SystemExit("엔진 없음: " + a.engine)
        imgs = []
        for f in files:
            x = r[f]
            if x.get("error"):
                imgs.append({"file": str(f.relative_to(ROOT)), "text": "", "conf": 0.0, "n": 0, "error": x["error"]})
                continue
            bx = x["boxes"]
            txt = rows_to_text(bx, a.gap)
            conf = round(sum(b[1] for b in bx) / len(bx), 3) if bx else 0.0
            imgs.append({"file": str(f.relative_to(ROOT)), "text": txt, "conf": conf, "n": len(bx), "w": x["w"], "h": x["h"],
                         "boxes": [[b[0], round(b[1], 2), int(b[2]), int(b[3]), int(b[4]), int(b[5])] for b in bx]})
        out[did] = {"engine": a.engine, "images": imgs, "text": "\n".join(i["text"] for i in imgs if i["text"]).strip()}
        n += 1
        dest.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
        print(did, len(imgs), "장", sum(i["n"] for i in imgs), "줄", flush=True)
    print("완료", n, "건 ->", dest)


def cmd_assemble(a):
    """ocr_boxes.json 의 글상자로 text 를 다시 만든다(OCR 재실행 없음). --gap 으로 줄 나누기 간격을 바꿔 본다."""
    res = json.loads(RESULTS.read_text(encoding="utf-8"))
    boxes = json.loads((OCR_DIR / "ocr_boxes.json").read_text(encoding="utf-8"))
    for did, rec in res.items():
        if did == "_meta":
            continue
        for im in rec["images"]:
            bx = boxes.get(im["file"])
            if bx:
                bx = dedupe_boxes([tuple(b) for b in bx])
                im["n"] = len(bx)
                im["text"] = rows_to_text(bx, a.gap)
        rec["text"] = "\n".join(i["text"] for i in rec["images"] if i["text"]).strip()
    res["_meta"]["gap"] = a.gap
    RESULTS.write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    print("재조립 gap=", a.gap)


def cmd_merge(a):
    """병렬로 나눠 돌린 조각(--shard, --out)을 ocr_results.json 하나로 합친다."""
    out = {}
    meta = {}
    for p in a.parts:
        d = json.loads(Path(p).read_text(encoding="utf-8"))
        meta = d.pop("_meta", meta)
        out.update(d)
    res = {"_meta": meta}
    res.update(dict(sorted(out.items())))
    boxes = {}  # 줄 좌표는 품질 점검용이라 결과 파일에서 빼 따로 둔다(ocr/ocr_boxes.json)
    for rec in res.values():
        if isinstance(rec, dict):
            for im in rec.get("images", []):
                if "boxes" in im:
                    boxes[im["file"]] = im.pop("boxes")
    (OCR_DIR / "ocr_boxes.json").write_text(json.dumps(boxes, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    RESULTS.write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    print("합침", len(out), "건 ->", RESULTS)


def cmd_show(a):
    out = json.loads(RESULTS.read_text(encoding="utf-8"))
    ev = load_events()
    e = ev[a.doc_id]
    base = dt.date.fromisoformat(e["posted_at"][:10])
    txt = out[a.doc_id]["text"]
    print(txt)
    print("----")
    r = pe.extract((pe.norm(e.get("body_text") or "") + "\n" + txt).strip(), base, e["title"])
    print(json.dumps(r["periods"], ensure_ascii=False, indent=1), r["rolling"])


# ------------------------------------------------- build_corpus 연결용 ----
MIN_IMG_CONF = 0.5   # 이미지 한 장의 평균 신뢰도가 이보다 낮으면 글자가 깨진 것으로 보고 본문에 붙이지 않는다


def load_results(path=None):
    """ocr/ocr_results.json 을 읽고, 서버가 새로 읽은 글(KAU_OCR_LIVE)이 있으면 얹는다. 파일이 없으면 {} (그러면 build_corpus 는 이전과 똑같이 동작한다)."""
    p = Path(path) if path else RESULTS
    d = json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}
    if not path and LIVE and Path(LIVE).exists():
        try:
            d.update(json.loads(Path(LIVE).read_text(encoding="utf-8")))
        except ValueError:
            print("(새로 읽은 그림 글 파일을 해석하지 못함: 빼고 만듦)", file=sys.stderr)
    return {k: v for k, v in d.items() if not k.startswith("_")}


def ocr_text(rec):
    """공지 한 건의 OCR 결과 레코드 -> (본문에 덧붙일 글, 평균 신뢰도). 쓸 글이 없으면 ("", 0.0)."""
    if not rec:
        return "", 0.0
    parts, cs = [], []
    for im in rec.get("images", []):
        if im.get("text") and im.get("conf", 0) >= MIN_IMG_CONF:
            parts.append(im["text"])
            cs.append(im["conf"])
    return "\n".join(parts).strip(), (round(sum(cs) / len(cs), 2) if cs else 0.0)


def _pkey(p):
    return (p.get("role"), p.get("start"), p.get("end"), p.get("start_time"), p.get("end_time"))


def tag_ocr_periods(r_with, r_without):
    """period_extract 결과 중 OCR 글자를 넣었을 때만 새로 생긴 구간에 src='ocr' 꼬리표를 단다.
    (이미 본문·제목에서 읽은 구간은 그대로 둔다.) 반환: 꼬리표를 단 구간 수."""
    seen = {_pkey(p) for p in (r_without or {}).get("periods", [])}
    n = 0
    for p in r_with.get("periods", []):
        if _pkey(p) not in seen:
            p["src"] = "ocr"
            n += 1
    return n


def main():
    ap = argparse.ArgumentParser()
    sp = ap.add_subparsers(dest="cmd", required=True)
    sp.add_parser("targets")
    f = sp.add_parser("fetch")
    f.add_argument("--limit", type=int, default=150)
    o = sp.add_parser("ocr")
    o.add_argument("--engine", default="vision", choices=["vision", "rapid"])
    o.add_argument("--docs", default="")
    o.add_argument("--redo", action="store_true")
    o.add_argument("--fresh", action="store_true")
    o.add_argument("--mode", default="tile", choices=["raw", "scale", "tile"], help="큰 포스터 처리: raw 원본 그대로, scale 줄이기·키우기만, tile 줄이기+겹쳐 자르기(기본)")
    o.add_argument("--gap", type=float, default=GAP_K, help="줄 나누기 간격(글자 높이 배수). 기본 GAP_K")
    o.add_argument("--shard", default="", help="k/m: 대상 공지를 m조각으로 나눠 k번째만(병렬 실행용)")
    o.add_argument("--out", default="", help="결과 조각 파일 경로(기본 ocr/ocr_results.json)")
    asm = sp.add_parser("assemble")
    asm.add_argument("--gap", type=float, default=GAP_K)
    mg = sp.add_parser("merge")
    mg.add_argument("parts", nargs="+")
    s = sp.add_parser("show")
    s.add_argument("doc_id")
    a = ap.parse_args()
    {"targets": cmd_targets, "fetch": cmd_fetch, "ocr": cmd_ocr, "merge": cmd_merge, "assemble": cmd_assemble, "show": cmd_show}[a.cmd](a)


if __name__ == "__main__":
    main()

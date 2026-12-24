# -*- coding: utf-8 -*-
"""새 공지의 그림 속 글자 읽기(서버용). 자동 갱신이 끝난 뒤 조금씩 읽어 두고, 읽은 글은 다음 갱신 때 말뭉치에 들어간다.

읽는 글      최근 60일 안에 올라왔거나 고쳐진 공지 가운데, 글이 400자 미만이고 그림이 있는데 아직 옮긴 글이 없는 것
읽지 않는 글  제목이나 내용이 명단인 것(이름과 학번이 찍힌 그림). 읽은 글도 남기지 않는다
그림 구하기   본문에 통째로 박힌 그림은 보관한 원본에서 꺼낸다. 주소로 걸린 그림만 학교 서버에서 한 번에 하나씩, 2초 넘게 쉬며 받는다
메모리       작은 서버에서 돌도록 그림을 80만 화소 이하 조각으로 나눠 읽는다. 큰 조각 하나를 한꺼번에 읽을 때의 4분의 1쯤 쓴다
되풀이 막기  읽기 전에 차례가 왔다는 표시부터 적는다. 읽다가 멈춘 글은 사이를 점점 벌려 네 번까지만 다시 한다

  python3 engine/read_pictures.py --raw data_v2/raw_html --out live.json [--max 3] [--seconds 240] [--days 60] [--offline] [--dry]

글자 인식 도구(rapidocr)가 없으면 아무 일도 하지 않고 끝낸다. 이 단계가 실패해도 갱신된 공지는 그대로 서비스된다.
"""
import argparse, datetime as dt, hashlib, io, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_corpus as bc       # noqa: E402
import embedded_images as em    # noqa: E402
import ocr_images as oi         # noqa: E402

AREA = 800_000          # 한 번에 읽는 조각의 화소 수
OVERLAP = 120           # 조각끼리 겹치는 높이. 글자 한 줄이 잘려도 다른 조각에 온전히 들어간다
MAX_W = 1600            # 이보다 넓은 그림은 줄인다
MAX_PICTURES = 8        # 공지 하나에서 읽는 그림 수
TRIES = 4               # 읽다가 멈춘 글을 다시 해 보는 횟수
REST = 3 * 3600         # 다시 하기까지 쉬는 시간(초). 한 번 멈출 때마다 이만큼씩 늘어난다
SKIP_TITLE = re.compile(r"명단|합격|선발자|수상|선정|당선|당첨|미통과|결과|장학금\s*대상자|대상자\s*(?:명단|공고)")
SURNAME = "김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민진지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용"
NAME_LINE = re.compile(r"(?<![가-힣])[%s][가-힣]{1,2}(?:\s*\|\s*|\s+)[가-힣A-Za-z]{2,}(?:학과|학부|전공|공학)(?![가-힣])|(?<![가-힣])[가-힣][*○O0]{1,2}[가-힣]?(?=\s|$)" % SURNAME)


def list_like(text):
    """이름이 줄줄이 적힌 그림인지"""
    return bc.personal_list_like(text) or sum(bool(NAME_LINE.search(x)) for x in text.split("\n")) >= 5


def engine():
    """글자 인식 도구를 띄운다. 스레드는 하나, 미리 잡아 두는 메모리는 없이"""
    from rapidocr import RapidOCR, LangRec, OCRVersion, ModelType
    return RapidOCR(params={
        "Det.ocr_version": OCRVersion.PPOCRV5, "Det.model_type": ModelType.MOBILE, "Det.limit_side_len": 320,
        "Rec.lang_type": LangRec.KOREAN, "Rec.ocr_version": OCRVersion.PPOCRV5, "Rec.model_type": ModelType.MOBILE, "Rec.rec_batch_num": 1,
        "Global.use_cls": False, "Global.log_level": "error",
        "EngineConfig.onnxruntime.intra_op_num_threads": 1, "EngineConfig.onnxruntime.inter_op_num_threads": 1,
        "EngineConfig.onnxruntime.enable_cpu_mem_arena": False})


def read_picture(run, data):
    """그림 자료 하나를 읽는다. 반환: {text, conf, n, w, h}"""
    import numpy as np
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = 60_000_000
    im = oi.flatten(Image.open(io.BytesIO(data)))
    w, h = im.size
    s = MAX_W / w if w > MAX_W else min(2.0, 1100 / w) if w < 1100 else 1.0
    if s != 1.0:
        im = im.resize((round(w * s), round(h * s)), Image.LANCZOS)
    W, H = im.size
    tall = max(400, AREA // W)
    boxes, y = [], 0
    while True:
        y1 = min(H, y + tall)
        out = run(np.asarray(im.crop((0, y, W, y1))))
        if out is not None and out.boxes is not None:
            for box, text, score in zip(out.boxes, out.txts, out.scores):
                xs, ys = [p[0] for p in box], [p[1] for p in box]
                top, bottom = min(ys), max(ys)
                if (top <= 2 and y > 0) or (bottom >= y1 - y - 2 and y1 < H):   # 조각 가장자리에서 잘린 줄: 이웃 조각에 온전한 것이 있다
                    continue
                boxes.append((text, float(score), min(xs) / s, (top + y) / s, max(xs) / s, (bottom + y) / s))
        if y1 >= H:
            break
        y = y1 - OVERLAP
    boxes = oi.dedupe_boxes(boxes)
    return {"text": oi.rows_to_text(boxes, oi.GAP_K), "conf": round(sum(b[1] for b in boxes) / len(boxes), 3) if boxes else 0.0,
            "n": len(boxes), "w": w, "h": h}


def linked(e):
    """주소로 걸린 그림. (이름, 주소)"""
    return [(hashlib.md5(u.encode()).hexdigest()[:10] + "." + oi.ext_of(u), u) for u in (e.get("images") or [])
            if str(u).startswith("http") and oi.ext_of(u) in oi.IMG_EXT]


def settled(rec, e):
    """더 손댈 것이 없는 공지인지: 이미 읽었거나, 여러 번 멈췄거나, 멈춘 지 얼마 안 된 글"""
    if not bc.same_pictures(rec, e) or {n for n, _ in linked(e)} - set(rec.get("files") or []):   # 그림을 바꾸거나 더 붙인 글은 다시 읽는다
        return False
    if "images" in rec or rec.get("tries", 0) >= TRIES:
        return True
    return (dt.datetime.now(dt.timezone.utc) - dt.datetime.fromisoformat(rec["at"])).total_seconds() < REST * rec.get("tries", 0)


def todo(events, img_reads, base, live, days, offline=False):
    """읽을 차례인 공지. 최근 것부터"""
    since = (dt.date.today() - dt.timedelta(days=days)).isoformat()
    out = []
    for did, e in events.items():
        if e.get("removed") or e.get("title_only") or SKIP_TITLE.search(e.get("title") or ""):
            continue
        fixed = (e.get("changed_at") or "")[:10] if int(e.get("version") or 1) > 1 else ""   # 옛 글을 처음 들인 날은 고친 날이 아니다
        if not (e.get("embedded") or linked(e)) or max(e["posted_at"][:10], fixed) < since:
            continue
        if offline and linked(e):
            continue
        body = bc.clean_body(e.get("body_text") or "")
        if len(body) >= 400 or bc.personal_list_like(body):
            continue
        if any(did in d and bc.same_pictures(d[did], e) for d in (img_reads, base)) or (did in live and settled(live[did], e)):
            continue
        out.append(e)
    return sorted(out, key=lambda e: e["posted_at"], reverse=True)


def download(url, wait=[0.0]):
    pause = 2.2 - (time.monotonic() - wait[0])
    if pause > 0:
        time.sleep(pause)
    try:
        req = urllib.request.Request(urllib.parse.quote(url, safe=":/?=&%#"), headers={"User-Agent": oi.UA, "Accept": "image/*"})
        with urllib.request.urlopen(req, timeout=40) as r:
            if not (r.headers.get("Content-Type") or "").lower().startswith("image/"):
                return b""
            data = r.read(12_000_001)
            return data if len(data) <= 12_000_000 else b""
    except urllib.error.HTTPError as ex:
        if ex.code in (404, 410):    # 그림 파일이 없는 글
            return b""
        raise
    finally:
        wait[0] = time.monotonic()


def pictures(e, raw):
    """공지에 든 그림을 (이름, 자료)로 하나씩 준다. 박힌 그림은 보관한 원본에서 꺼낸다"""
    if e.get("embedded"):
        f = Path(raw) / e["board"] / ("%s.html.gz" % e["seq"])
        html = em.read_raw(f)
        if em.signature(html) != e["embedded"]:
            raise FileNotFoundError("보관한 원본이 지금 글과 다름")
        for k, x in enumerate(em.extract(html)):
            if x["ext"] != "svg":
                yield "embedded_%d" % k, x["data"]
    for name, u in linked(e):
        yield name, download(u)


def save(out, live):
    part = out.with_suffix(".tmp")
    part.write_text(json.dumps(live, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(part, out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--max", type=int, default=3)
    ap.add_argument("--seconds", type=int, default=240)
    ap.add_argument("--days", type=int, default=60)
    ap.add_argument("--offline", action="store_true", help="학교 서버에서 받아야 하는 그림은 건너뛴다")
    ap.add_argument("--dry", action="store_true", help="읽을 공지만 보여 준다")
    a = ap.parse_args()
    t0 = time.monotonic()
    out = Path(a.out)
    load = lambda p: json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}
    live, base = load(out), oi.load_results(oi.RESULTS)
    wait = todo(bc.load_events(), load(bc.ROOT / "data/image_reads.json"), base, live, a.days, a.offline)
    print("읽을 그림 공지 %d건" % len(wait))
    if a.dry or not wait:
        for e in wait[:40]:
            print(" ", e["doc_id"], e["posted_at"][:10], (e.get("embedded") or "").split(":")[0] or "-", len(linked(e)), e["title"][:50])
        return
    try:
        run = engine()
    except ImportError as ex:
        print("그림 읽는 도구가 없어 건너뜀:", ex)
        return
    for e in wait[: a.max]:
        if time.monotonic() - t0 > a.seconds:
            print("시간을 다 써서 나머지는 다음에 읽음")
            break
        old = live.get(e["doc_id"]) or {}
        rec = {"engine": "rapid", "at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "sig": e.get("embedded") or "",
               "files": [n for n, _ in linked(e)], "tries": 1 + (old.get("tries", 0) if "images" not in old else 0)}
        live[e["doc_id"]] = rec
        save(out, live)                  # 읽다가 메모리가 모자라 꺼져도 몇 번째였는지 남는다
        got_all = []
        try:
            for name, data in pictures(e, a.raw):
                if len(got_all) >= MAX_PICTURES:
                    break
                try:
                    got = read_picture(run, data) if data else {"text": "", "conf": 0.0, "n": 0}
                except Exception as ex:  # 깨진 그림 한 장 때문에 나머지를 버리지 않는다
                    got = {"text": "", "conf": 0.0, "n": 0, "error": type(ex).__name__}
                got_all.append({"file": name, **got})
        except Exception as ex:          # 원본이 없거나 학교 서버가 답하지 않음: 쉬었다가 다시 한다
            print("  %s 읽지 못함(%s)" % (e["doc_id"], ex))
            continue
        text = "\n".join(i["text"] for i in got_all if i["text"])
        if list_like(text):              # 명단을 찍은 그림: 글을 남기지 않고 읽었다는 표시만 한다
            got_all = [{**i, "text": ""} for i in got_all]
            rec["list"] = 1
        rec["images"] = got_all
        save(out, live)
        print("  %s 그림 %d장 %d자%s" % (e["doc_id"], len(rec["images"]), len(text), ", 명단이라 글을 남기지 않음" if rec.get("list") else ""))


if __name__ == "__main__":
    main()

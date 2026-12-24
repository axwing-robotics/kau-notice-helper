# -*- coding: utf-8 -*-
"""학교 홈페이지 학사일정 표를 날짜 목록으로 옮긴다.

개강, 수강신청, 등록, 졸업식 같은 날짜는 공지보다 학사일정에 먼저 올라온다. 그래서 하루 한 번 이 표를 읽어 둔다.
표의 한 줄은 '날짜 | 일정 이름'이다: '2026. 2. 23(월) ~ 27(금) | 등록'
쓰는 법: python3 engine/school_calendar.py --out calendar.json [--html 저장해_둔_쪽.html] [--max-age 20]

- 요청은 한 번뿐이고, 읽은 지 --max-age 시간이 안 됐으면 요청하지 않는다.
- 쪽 모양이 바뀌었거나 줄 수가 크게 줄었으면 앞서 읽은 것을 그대로 둔다(끝값 1).
- 적힌 요일과 달력의 요일이 다른 줄은 표시해 둔다. 답할 때 그 사실을 알린다.
"""
import argparse, datetime as dt, html, json, os, re, sys, time
from pathlib import Path

URL = "https://kau.ac.kr/kaulife/schedule.php"
UA = "KAU-AIBuilders-NoticeBot/0.2 (student team Xwing; 2026 KAU AI Builders Challenge; low-rate, public pages only)"
KST = dt.timezone(dt.timedelta(hours=9))
WD = "월화수목금토일"
MIN_ROWS = 20

DATE = re.compile(
    r"^\s*(\d{4})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*\.?\s*(?:\(\s*([월화수목금토일])\s*\))?"
    r"(?:\s*[~∼～\-]\s*(?:(\d{4})\s*\.\s*)?(?:(\d{1,2})\s*\.\s*)?(\d{1,2})\s*\.?\s*(?:\(\s*([월화수목금토일])\s*\))?)?\s*$")


def cell(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]*>", " ", s))).strip()


def parse(page):
    """학사일정 표의 줄마다 [시작일, 끝일, 이름] 또는 요일이 어긋난 줄이면 [시작일, 끝일, 이름, 1]"""
    page = re.sub(r"<!--.*?-->", "", page, flags=re.S)
    rows, bad = [], 0
    for table in re.findall(r"<table\b.*?</table>", page, flags=re.S | re.I):
        cap = re.search(r"<caption\b[^>]*>(.*?)</caption>", table, flags=re.S | re.I)
        if not cap or "학사일정" not in cell(cap.group(1)):
            continue
        for tr in re.findall(r"<tr\b.*?</tr>", table, flags=re.S | re.I):
            tds = [cell(x) for x in re.findall(r"<td\b[^>]*>(.*?)</td>", tr, flags=re.S | re.I)]
            if len(tds) < 2 or not tds[0] or not tds[1]:
                continue
            m = DATE.match(tds[0])
            if not m:
                bad += 1
                continue
            y, mo, d, w, y2, mo2, d2, w2 = m.groups()
            try:
                a = dt.date(int(y), int(mo), int(d))
                b = dt.date(int(y2 or y), int(mo2 or mo), int(d2)) if d2 else a
                if b < a and not y2:                      # '12. 28 ~ 1. 5'처럼 해가 바뀌는 기간
                    b = dt.date(b.year + 1, b.month, b.day)
            except ValueError:
                bad += 1
                continue
            if b < a or (b - a).days > 200:
                bad += 1
                continue
            row = [a.isoformat(), b.isoformat(), tds[1][:60]]
            if (w and WD[a.weekday()] != w) or (w2 and WD[b.weekday()] != w2):
                row.append(1)
            if row not in rows:
                rows.append(row)
    rows.sort(key=lambda r: (r[0], r[1]))
    return rows, bad


def fetch():
    import httpx
    r = httpx.get(URL, timeout=30, follow_redirects=True, headers={"User-Agent": UA})
    r.raise_for_status()
    return r.text


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--html", default="")
    ap.add_argument("--max-age", type=float, default=20.0, help="이 시간(시간 단위) 안에 읽었으면 다시 읽지 않는다")
    a = ap.parse_args()
    out = Path(a.out)
    old = {}
    if out.exists():
        try:
            old = json.loads(out.read_text(encoding="utf-8"))
        except ValueError:
            old = {}
        if not a.html and old.get("rows") and time.time() - out.stat().st_mtime < a.max_age * 3600:
            print("학사일정: 읽은 지 얼마 안 돼 그대로 씀", len(old["rows"]), "줄")
            return 0
    try:
        rows, bad = parse(Path(a.html).read_text(encoding="utf-8") if a.html else fetch())
    except Exception as e:
        print("학사일정을 읽지 못함(앞 자료 유지):", type(e).__name__)
        return 1
    today = dt.datetime.now(KST).date()
    near = [r for r in rows if abs((dt.date.fromisoformat(r[0]) - today).days) <= 500]
    if len(near) < MIN_ROWS or bad > len(rows) // 4:
        print("학사일정 표 모양이 다름(앞 자료 유지): 읽은 줄", len(rows), "못 읽은 줄", bad)
        return 1
    doc = {"read": today.isoformat(), "url": URL, "rows": rows}
    tmp = out.with_name(out.name + ".tmp")
    tmp.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    if old.get("rows") == rows:                           # 내용이 그대로면 읽은 때만 새로 적는다(자료를 다시 만들지 않게 파일 내용은 두고 시각만 바꾼다)
        tmp.unlink()
        os.utime(out)
        print("학사일정 그대로", len(rows), "줄")
        return 0
    os.replace(tmp, out)
    print("학사일정 새로 읽음", len(rows), "줄, 못 읽은 줄", bad)
    return 0


if __name__ == "__main__":
    sys.exit(main())

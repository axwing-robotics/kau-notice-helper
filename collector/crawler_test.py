#!/usr/bin/env python3
"""수집기 시험: 학교 서버에 요청하지 않고 가짜 게시판으로 확인한다.
새 글, 본문만 고친 글, 내린 글, 다시 올린 글, 고정이 바뀐 글, 그림만 있는 글, 점검 중인 쪽을 차례로 겪게 한다.

  python3 collector/crawler_test.py
"""
import base64, json, os, struct, sys, tempfile, zlib
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import kau_incremental_crawler as kc  # noqa: E402

B = kc.BOARDS["kau_notice"]
fails = []
passed = 0


def ok(cond, what):
    global passed
    if cond:
        passed += 1
    else:
        fails.append(what)


def png(w, h, shade):
    """글이 들어 있을 만한 크기의 PNG 그림"""
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
    rows = b"".join(b"\0" + bytes((shade + x * y) % 251 for x in range(w)) for y in range(h))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 0, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")


PIC = {k: base64.b64encode(png(320, 200, k)).decode() for k in (1, 2)}


class School:
    """가짜 게시판. posts: {번호: dict(title, date, body, pinned, pic)}"""
    def __init__(self):
        self.posts, self.down, self.broken_list, self.asked, self.per_page = {}, False, False, [], 5

    def rows(self):
        return sorted(self.posts.items(), key=lambda kv: (not kv[1].get("pinned"), "" if kv[1].get("pinned") else -int(kv[1]["date"].replace("-", "")), -kv[0]))

    def page(self, n):
        if self.broken_list:
            return "<html><body>점검 중입니다</body></html>"
        part = self.rows()[(n - 1) * self.per_page: n * self.per_page]
        tr = "".join('<tr%s><td><a href="notice.php?code=s1101&mode=read&seq=%d"><h4>%s</h4></a></td><td>%s</td></tr>'
                     % (' class="emp"' if p.get("pinned") else "", seq, p["title"], p["date"]) for seq, p in part)
        return "<html><body><table>%s</table></body></html>" % tr

    def detail(self, seq):
        if self.down:
            return "<html><body>점검 중입니다</body></html>"
        p = self.posts.get(seq)
        if not p:
            return "<html><body><script>alert('삭제된 게시물입니다.');history.back();</script></body></html>"
        img = '<p><img src="data:image/png;base64,%s"></p>' % PIC[p["pic"]] if p.get("pic") else ""
        return ('<html><body><div class="view_header"><h4>%s</h4></div><ul class="view_info"><li class="date"><span>작성일</span>%s</li>'
                '<li class="writer"><span>작성자</span>교무팀</li></ul><div class="view_conts"><p>%s</p>%s</div></body></html>'
                % (p["title"], p["date"], p["body"], img))


class Reply:
    def __init__(self, text):
        self.text, self.content, self.status_code = text, text.encode("utf-8"), 200


school = School()
tmp = Path(tempfile.mkdtemp())


def fake_get(self, url):
    self.requests += 1
    if "mode=read" in url:
        seq = int(url.rsplit("seq=", 1)[1])
        school.asked.append(seq)
        return Reply(school.detail(seq))
    return Reply(school.page(int(url.rsplit("page=", 1)[1])))


kc.Crawler.get = fake_get


def run(recheck=0, max_pages=3, skip_personal=False, early_stop=True):
    out = tmp / "ev.jsonl"
    size = out.stat().st_size if out.exists() else 0
    c = kc.Crawler(str(tmp / "t.sqlite"), str(out), 0, None, False)
    c.raw_dir, c.skip_personal, c.recheck = str(tmp / "raw"), skip_personal, recheck
    school.asked = []
    st = c.crawl_board(B, max_pages, 40, early_stop=early_stop)
    c.out.close()
    with open(out, encoding="utf-8") as f:
        f.seek(size)
        ev = [json.loads(x) for x in f if x.strip()]
    return st, ev, c.db


def forget_checks(db):
    """확인한 때를 하루보다 오래된 것으로 돌려, 다음 실행이 다시 확인하게 한다"""
    db.execute("update docs set checked='2020-01-01T00:00:00+00:00'")
    db.commit()


for i in range(1, 9):
    school.posts[100 + i] = {"title": "공지 %d" % i, "date": "2026-12-%02d" % (i + 1), "body": "글 %d 본문이다. " % i * 10}
school.posts[108].update(body="", pic=1)

st, ev, db = run()
ok(st["new"] == 8 and len(ev) == 8, "처음 읽기: 새 글 8건")
e108 = next(e for e in ev if e["seq"] == 108)
ok(e108["embedded"].startswith("1:") and e108["needs_ocr"], "그림만 있는 글을 그림 공지로 알아본다")
ok(all(e["embedded"] == "" and not e["needs_ocr"] for e in ev if e["seq"] != 108), "그림 없는 글의 지문은 빈 글")
ok(all(e["changed_at"] and e["version"] == 1 for e in ev), "새 글의 판 번호는 1")

st, ev, db = run()
ok(not ev and not school.asked, "그대로면 상세를 부르지 않는다")

school.posts[106]["body"] = "본문만 고쳤다. " * 10
st, ev, db = run()
ok(not ev, "다시 확인을 끄면 본문만 고친 글은 모른다")
forget_checks(db)
got = []
for _ in range(4):
    st, ev, db = run(recheck=2)
    got += ev
    ok(len(school.asked) <= 2, "한 번에 두 건까지만 다시 읽는다")
ok([e["seq"] for e in got] == [106] and got[0]["version"] == 2 and "고쳤다" in got[0]["body_text"], "본문만 고친 글을 찾아 판 번호를 올린다")
seen = lambda: {r[0] for r in db.execute("select seq from docs where checked>'2026-01-01'")}
ok(seen() == set(range(104, 109)), "평소에는 첫 쪽에 있는 글을 차례로 확인한다")
forget_checks(db)
for _ in range(4):
    run(recheck=2, early_stop=False)
ok(seen() == set(range(101, 109)), "깊게 볼 때는 뒤쪽 글까지 차례로 확인한다")

school.posts[108]["pic"] = 2
forget_checks(db)
got = [e for _ in range(4) for e in run(recheck=2)[1]]
ok([e["seq"] for e in got] == [108] and got[0]["embedded"] != e108["embedded"], "그림을 바꿔 올리면 고친 글로 본다")

gone = school.posts.pop(107)
forget_checks(db)
st, ev, db = run()
ok([(e["op"], e["seq"], e.get("removed")) for e in ev] == [("remove", 107, True)] and st["removed"] == 1, "내린 글을 알아본다")
ok(school.asked == [107], "사라진 글만 확인한다")
st, ev, db = run()
ok(not ev and not school.asked, "내린 글을 다시 묻지 않는다")
school.posts[107] = gone
st, ev, db = run()
ok([(e["op"], e["seq"]) for e in ev] == [("upsert", 107)] and ev[0]["version"] == 2, "다시 올린 글을 되살린다")
ok(db.execute("select deleted from docs where seq=107").fetchone()[0] == 0, "되살린 글은 내린 글이 아니다")

school.posts.pop(106)
school.down = True
forget_checks(db)
st, ev, db = run()
ok(not ev and st["nobody"] == 1, "점검 중이면 글을 지우지 않는다")
st, ev, db = run()
ok(not school.asked, "점검 중이던 글을 바로 다시 묻지 않는다")
school.down = False
forget_checks(db)
st, ev, db = run()
ok([e["seq"] for e in ev if e.get("removed")] == [106], "점검이 끝나면 내린 글로 적는다")

school.broken_list = True
forget_checks(db)
st, ev, db = run()
ok(not ev and not school.asked, "목록을 못 읽으면 아무것도 지우지 않는다")
school.broken_list = False

school.posts.pop(101)  # 가장 오래된 글: 읽은 목록의 가장 오래된 날짜보다 앞이면 확인하지 않는다
forget_checks(db)
st, ev, db = run(max_pages=1)
ok(not ev and not school.asked, "읽은 쪽보다 오래된 글은 판단하지 않는다")

school.posts[103]["pinned"] = True
st, ev, db = run()
ok([(e["seq"], e["pinned"], e["version"]) for e in ev] == [(103, True, 1)], "고정으로 걸린 글은 판 번호를 그대로 두고 알린다")
ok(ev and ev[0]["changed_at"] < ev[0]["ts"] or (ev and ev[0]["changed_at"] == db.execute("select last_changed from docs where seq=103").fetchone()[0]), "고정만 바뀐 글의 고친 때는 그대로다")
school.posts[103]["pinned"] = False
st, ev, db = run()
ok([(e["seq"], e["pinned"]) for e in ev] == [(103, False)], "고정이 풀린 것도 알린다")

db.execute("update docs set payload='{}' where seq=104")  # 한꺼번에 들인 옛 글은 DB에 내용이 없다
db.commit()
school.posts[104]["pinned"] = True
st, ev, db = run()
ok([(e["seq"], e["pinned"], e["version"], bool(e["body_text"])) for e in ev] == [(104, True, 1, True)] and school.asked == [104], "내용을 적지 않은 옛 글은 상세를 다시 읽어 고정을 알린다")
st, ev, db = run()
ok(not ev and not school.asked, "고정을 맞춘 뒤에는 다시 읽지 않는다")
school.posts[104]["pinned"] = False
run()

school.down = True
school.posts[120] = {"title": "새 공지", "date": "2026-12-20", "body": "새 본문이다. " * 10}
st, ev, db = run()
ok(not ev and not db.execute("select 1 from docs where seq=120").fetchone(), "본문을 못 읽은 새 글은 적지 않는다")
school.down = False
st, ev, db = run()
ok([e["seq"] for e in ev] == [120] and ev[0]["version"] == 1, "다음 실행에서 새 글로 읽는다")

school.posts[121] = {"title": "장학생 선발자 명단", "date": "2026-12-21", "body": "이름"}
st, ev, db = run(skip_personal=True)
ok([e.get("title_only") for e in ev] == [True] and not school.asked, "명단 제목은 상세를 부르지 않는다")
school.posts.pop(121)
st, ev, db = run(skip_personal=True)
ok(not ev and not school.asked, "명단 글이 한 번 안 보였다고 바로 빼지 않는다")
st, ev, db = run(skip_personal=True)
ok([(e["seq"], e.get("removed")) for e in ev] == [(121, True)] and not school.asked, "두 번 이어 없으면 뺀다")

# 그림 지문을 적지 않던 때의 기록: 글이 그대로면 '고친 글'이 되지 않는다
row = db.execute("select payload from docs where seq=108").fetchone()
old = json.loads(row[0])
plain = kc.content_key({**old, "embedded": ""})[0]
old.pop("embedded")
old.pop("changed_at")
db.execute("update docs set content_hash=?, payload=?, last_changed='2026-12-10T00:00:00+00:00' where seq=108", (plain, json.dumps(old, ensure_ascii=False)))
db.commit()
forget_checks(db)
v = db.execute("select version from docs where seq=108").fetchone()[0]
got = [e for _ in range(5) for e in run(recheck=2)[1]]
ok([(e["seq"], e["version"], e["changed_at"]) for e in got] == [(108, v, "2026-12-10T00:00:00+00:00")] and got[0]["embedded"], "그림 지문만 새로 생긴 글은 판 번호와 고친 때를 그대로 둔다")

# 그림이 있던 자리: 그림 앞에 있는 글의 줄 수
big = "data:image/png;base64," + PIC[1]
d = kc.parse_detail_php('<div class="view_conts"><p>1. 일정</p><p><img src="%s"></p><p>2. 방법</p><p>신청서 <img src="/a.png">제출</p><img src="data:image/gif;base64,R0lG"></div>' % big, "https://kau.ac.kr/x")
ok(d["pictures_at"] == {"embedded": [1], "linked": [3]} and d["body_text"] == "1. 일정\n2. 방법\n신청서 제출", "그림이 있던 자리를 적는다: %s" % d["pictures_at"])

# 줄을 그어 지운 글은 읽지 않는다. 글 절반 넘게 그은 공지는 그대로 읽는다
long = "<p>%s</p>" % ("안내하는 글이다. " * 8)
d = kc.parse_detail_php('<div class="view_conts">%s<p>접수 : ~ <s>1월 26일(일)</s> 1월 30일(목)까지</p><p><span style="text-decoration: line-through">2월 3일</span> 2월 5일 발표</p></div>' % long, "https://kau.ac.kr/x")
ok("1월 26일" not in d["body_text"] and "2월 3일" not in d["body_text"] and "1월 30일(목)까지" in d["body_text"] and "2월 5일 발표" in d["body_text"], "취소선을 그은 옛 날짜를 뺀다: %s" % d["body_text"][-60:])
d = kc.parse_detail_php('<div class="view_conts"><s><p>9월 3일(수) 행사</p><p>장소 : 강당에서 열린다</p></s><p>취소</p></div>', "https://kau.ac.kr/x")
ok("9월 3일(수) 행사" in d["body_text"], "거의 다 그은 공지는 그대로 읽는다: %s" % d["body_text"])

# 표는 칸마다 흩지 않고 '이름 : 값' 줄로 옮긴다
d = kc.parse_detail_php('<div class="view_conts"><p>1. 선발규모</p><table><tr><td><p>구분</p></td><td><p>변경 전</p></td><td><p>변경 후</p></td></tr>'
                        '<tr><td><p>접수기간</p></td><td><p>9. 1.(화) ~ 9. 9.(수)</p></td><td><p>9. 20.(일)까지</p></td></tr></table><p>문의 : 교무팀</p></div>', "https://kau.ac.kr/x")
ok("접수기간 : 변경 전 9. 1.(화) ~ 9. 9.(수) / 변경 후 9. 20.(일)까지" in d["body_text"].split("\n"), "표를 줄로 옮긴다: %s" % d["body_text"])

# 보관한 원본으로 다시 읽기: 학교에 요청하지 않는다
c = kc.Crawler(str(tmp / "t.sqlite"), str(tmp / "ev.jsonl"), 0, None, False)
school.asked = []
c.db.execute("update docs set checked='2026-01-01T00:00:00+00:00', last_seen='2026-01-01T00:00:00+00:00'")
c.db.commit()
st = c.reread(B, tmp / "raw")
ok(st["changed"] == 0 and st["removed"] == 0 and not school.asked, "보관한 원본으로 다시 읽어도 달라지는 글이 없다: %s" % st)
when = c.db.execute("select distinct checked, last_seen from docs").fetchall()
ok(when == [("2026-01-01T00:00:00+00:00",) * 2], "보관한 원본을 다시 읽은 것은 학교에서 확인한 때로 적지 않는다: %s" % when)
c.db.execute("update docs set payload='{}'")  # 읽는 방식이 바뀌어 글을 새로 적을 때도 같다
st = c.reread(B, tmp / "raw")
when = c.db.execute("select distinct checked, last_seen from docs").fetchall()
ok(when == [("2026-01-01T00:00:00+00:00",) * 2] and not school.asked, "새로 적을 때도 확인한 때를 그대로 둔다: %s %s" % (st, when))

print("수집기 시험 통과 %d 실패 %d" % (passed, len(fails)))
for f in fails:
    print("  실패:", f)
sys.exit(1 if fails else 0)

#!/usr/bin/env python3
"""KAU 공지 증분 크롤러 스케치 (2026 KAU AI Builders Challenge, G2 수집 단계).

목표: 목록 페이지 -> 새/변경 글(seq) 감지 -> 상세 -> 첨부 -> 해시로 갱신 판단 -> 색인용 JSONL 이벤트 출력.
의존성: httpx, beautifulsoup4, lxml (표준 sqlite3 사용). 첨부 파싱은 parse_attachment() 에서 선택적으로 연결.

실측 근거 (2026-12-07):
- kau.ac.kr 일반공지(code=s1101)/학사공지(code=s1201), research.kau.ac.kr(info_011.php, code=s2101),
  kaunews.kau.ac.kr(/pages/news.php, code=s1101) 는 같은 PHP 게시판 계열:
  목록 <tr>(고정공지는 tr.emp 또는 span.mark '공지'), 상세 ?mode=read&seq=N,
  div.view_header h4 / .view_info .date .writer .views / li.attatch a[download] / div.view_conts
- 응답에 Last-Modified/ETag 없음 -> 조건부 요청 불가 -> 내용 해시로 변경 감지
- 학사공지 1페이지 20행이 전부 고정공지, 2페이지도 18행이 고정공지 -> "1페이지만 보기"로는 새 글을 놓침
- 목록의 번호 순서와 seq 순서가 다를 수 있음(예: 번호 2463=seq 11466, 번호 2462=seq 11525)
  -> "seq > 마지막 seq" 대신 "처음 보는 seq" 집합 비교 + 페이지 전체가 기지(旣知)일 때 중단
- 제목에 "(2026.11.09. Updated: …)" 식으로 수정 이력이 붙음 -> 목록 서명(제목+날짜+첨부여부) 변화로 재수집
- 제목은 그대로 두고 본문만 고치는 글이 있음 -> --recheck N: 읽은 목록에 있는 글 가운데 확인한 지 가장 오래된 N건을 다시 읽음
- 내린 글의 상세 쪽은 본문 자리(view_conts) 없이 "삭제된 게시물입니다."라고 답함 -> 목록에서 사라진 글을 확인해 자료에서 뺌
- 본문에 주소 없이 통째로 박힌 그림(data:image)이 많음 -> 그림 지문(embedded)을 적어, 글이 없어도 '그림 공지'로 알아보고 그림이 바뀌면 고쳐진 글로 봄

사용 예 (예의 바르게: 기본 1.5초 간격, 페이지/상세 수 제한):
  python -I kau_incremental_crawler.py --db kau.sqlite --out events.jsonl --boards kau_notice --max-pages 1 --limit-details 2
"""
from __future__ import annotations

import argparse
import dataclasses
import hashlib
import json
import re
import sqlite3
import sys
import time
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin

import httpx
from bs4 import BeautifulSoup, NavigableString, Comment

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "engine"))
try:
    from embedded_images import signature as picture_signature  # 본문에 박힌 그림의 지문("개수:값")
except ImportError:                                              # 그림 도구가 없어도 글 수집은 그대로 한다
    picture_signature = None
try:
    from table_lines import table_lines                          # 표를 '이름 : 값' 줄로 옮긴다
except ImportError:                                              # 없으면 칸마다 줄을 바꿔 읽는다
    table_lines = None

UA = "KAU-AIBuilders-NoticeBot/0.2 (student team Xwing; 2026 KAU AI Builders Challenge; low-rate, public pages only)"
ALLOWED_EXT = {"pdf", "hwp", "hwpx", "docx", "xlsx", "pptx", "zip", "png", "jpg", "jpeg"}
MAX_ATTACH_BYTES = 30 * 1024 * 1024


# ------------------------------------------------------------------ 사이트 어댑터
@dataclasses.dataclass
class Board:
    key: str            # 내부 ID (문서 ID 접두사)
    site: str
    list_url: str       # {page} 자리표시
    detail_url: str     # {seq} 자리표시 (정규 URL = 인용 링크)
    min_pages: int = 1  # 고정공지가 목록을 잠식하는 게시판은 최소 N페이지는 항상 확인
    kind: str = "php_board"


BOARDS = {
    "kau_notice": Board("kau_notice", "kau.ac.kr", "https://kau.ac.kr/kaulife/notice.php?code=s1101&page={page}",
                        "https://kau.ac.kr/kaulife/notice.php?code=s1101&page=&mode=read&seq={seq}"),
    "kau_acdnoti": Board("kau_acdnoti", "kau.ac.kr", "https://kau.ac.kr/kaulife/acdnoti.php?code=s1201&page={page}",
                         "https://kau.ac.kr/kaulife/acdnoti.php?code=s1201&page=&mode=read&seq={seq}", min_pages=2),
    # 장학/대출공지, 행사공지: 일반·학사공지와 같은 게시판 틀(2026-12-23 목록 주소 확인)
    "kau_scholnoti": Board("kau_scholnoti", "kau.ac.kr", "https://kau.ac.kr/kaulife/scholnoti.php?code=s1301&page={page}",
                           "https://kau.ac.kr/kaulife/scholnoti.php?code=s1301&page=&mode=read&seq={seq}"),
    "kau_event": Board("kau_event", "kau.ac.kr", "https://kau.ac.kr/kaulife/event.php?code=s1401&page={page}",
                       "https://kau.ac.kr/kaulife/event.php?code=s1401&page=&mode=read&seq={seq}"),
    "research_notice": Board("research_notice", "research.kau.ac.kr",
                             "https://research.kau.ac.kr/info/info_011.php?code=s2101&page={page}",
                             "https://research.kau.ac.kr/info/info_011.php?code=s2101&mode=read&seq={seq}"),
    # 사업공고 info_021.php 는 같은 구조로 추정 (code 값은 목록 링크에서 확인 후 기입)
    "kaunews_news": Board("kaunews_news", "kaunews.kau.ac.kr", "https://kaunews.kau.ac.kr/pages/news.php?code=s1101&page={page}",
                          "https://kaunews.kau.ac.kr/pages/news.php?code=s1101&mode=read&seq={seq}"),
    # scm/career(동일 플랫폼)는 카드형 목록: <div data-role="item"><a href="/ko/program/all/view/{id}">, <time datetime=...>
    "scm_program": Board("scm_program", "scm.kau.ac.kr", "https://scm.kau.ac.kr/ko/program/all?p={page}",
                         "https://scm.kau.ac.kr/ko/program/all/view/{seq}", kind="scm_cards"),
}


def norm_text(s: str) -> str:
    s = unicodedata.normalize("NFKC", s or "")
    return re.sub(r"\s+", " ", s).strip()


def sha(s: str) -> str:
    return hashlib.sha256(s.encode("utf-8")).hexdigest()[:32]


UPDATED_RE = re.compile(r"\((\d{4}\.\d{1,2}\.\d{1,2})\.?\s*Updated\s*:?([^)]*)\)", re.I)


SEQ_RE = re.compile(r"[?&]seq=(\d+)")

# 제목이 개인 명단을 알리는 글(합격자·선발자·수상자 명단 등). --skip-personal-titles 를 주면 이런 글은 상세 페이지를 요청하지 않고
# 목록에 보이는 제목·부서·날짜만 남긴다(title_only). 본문과 첨부는 읽지도 저장하지도 않는다.
PERSONAL_TITLE_RE = re.compile(r"명단|합격자|선발자|수상자|장학금\s*대상자")

GONE_RE = re.compile(r"삭제된\s*게시물")  # 학교가 내린 글의 상세 쪽이 띄우는 말
MISSING_CHECKS = 3                       # 목록에서 사라진 글을 확인하는 상세 요청 수(게시판마다, 한 번 실행에)
MISSING_AGAIN = 20 * 3600                # 목록에는 없지만 살아 있던 글을 다시 확인하기까지의 시간(초)


def parse_list_php(html: str, board: Board) -> list[dict]:
    """표형 목록(kau 일반/학사, research) + 카드형 목록(kaunews <li><a><h4>) 공용 파서."""
    soup = BeautifulSoup(html, "lxml")
    own = board.list_url.split("?")[0].rsplit("/", 1)[-1]  # 이 게시판의 파일 이름(notice.php 등)

    def own_link(a):  # 같은 쪽에 다른 게시판 글로 가는 링크가 섞여 있어도 이 게시판 글만 받는다
        return own in a.get("href", "") or "://" not in a.get("href", "")
    containers = [tr for tr in soup.select("table tr") if tr.find("a", href=SEQ_RE) and own_link(tr.find("a", href=SEQ_RE))]
    if not containers:  # kaunews 카드형
        containers = [a.parent for a in soup.find_all("a", href=SEQ_RE) if "mode=read" in a["href"]]
    rows, seen = [], set()
    for c in containers:
        a = c.find("a", href=SEQ_RE)
        seq = int(SEQ_RE.search(a["href"]).group(1))
        if seq in seen:
            continue
        seen.add(seq)
        pinned = "emp" in (c.get("class") or []) or any("공지" in m.get_text() for m in c.select("span.mark"))
        writer = c.select_one("li.writer")
        dept = norm_text(writer.get_text(" ")) if writer else None
        m = re.search(r"\d{4}-\d{2}-\d{2}", c.get_text(" "))
        date = m.group(0) if m else None
        has_attach = bool(c.select_one("img[alt*='첨부']"))
        # 제목: 앵커 안의 모바일용 부가정보(ul.post_info: 작성자·날짜·조회수)는 제거해야 조회수 변화로 서명이 바뀌지 않음
        h4 = a.find("h4")
        if h4:
            title = norm_text(h4.get_text(" "))
        else:
            for junk in a.select("ul.post_info, span.date, span.views"):
                junk.extract()
            title = norm_text(a.get_text(" "))
        upd = UPDATED_RE.search(title)
        rows.append({"seq": seq, "title": title, "dept": dept, "date": date, "pinned": pinned, "has_attach": has_attach,
                     "updated_note": upd.group(0) if upd else None,
                     # 목록 서명: 제목(Updated 포함)·날짜·첨부 유무 (조회수 제외) -> 바뀌면 상세 재수집
                     "list_sig": sha(f"{title}|{date}|{has_attach}")})
    return rows


def parse_list_scm(html: str, board: Board) -> list[dict]:
    soup = BeautifulSoup(html, "lxml")
    rows = []
    for item in soup.select("[data-role=item]"):
        a = item.find("a", href=re.compile(r"/view/\d+"))
        if not a:
            continue
        seq = int(re.search(r"/view/(\d+)", a["href"]).group(1))
        times = [t.get("datetime") for t in item.find_all("time")]
        title = norm_text((item.select_one(".title") or a).get_text(" "))
        dday = norm_text((item.select_one("label") or item).get_text(" "))[:20]
        rows.append({"seq": seq, "title": title, "date": times[0][:10] if times else None, "pinned": False,
                     "has_attach": False, "times": times, "dday": dday, "updated_note": None,
                     "list_sig": sha(f"{title}|{'|'.join(t or '' for t in times)}")})
    return rows


_BLOCK_TAGS = {"p", "div", "li", "tr", "ul", "ol", "table", "h1", "h2", "h3", "h4", "h5", "h6",
               "section", "article", "blockquote", "pre", "dl", "dt", "dd", "thead", "tbody"}
_CELL_TAGS = {"td", "th"}


def is_struck(el) -> bool:
    """가운데에 줄을 그은 글인지. 학교는 날짜를 고칠 때 옛 날짜에 줄을 긋고 새 날짜를 그 뒤에 적는다"""
    return el.name in ("s", "strike", "del") or bool(re.search(r"text-decoration[^;]*line-through", el.get("style") or "", re.I))


def extract_block_text(root, pics: list | None = None, tables: bool = False, struck: bool = True) -> str:
    """본문 텍스트 추출 v2 (2026-12-14).
    v0.2는 p/div/li/tr마다 get_text(" ")를 모아 (1) 중첩 블록 때문에 같은 문장이 두 번 들어가고
    (2) 글자 단위 span 사이마다 공백이 들어가 "2027 년", "( 금 )"처럼 날짜가 깨졌다.
    여기서는 트리를 한 번만 걷고, 인라인 태그 사이에는 공백을 넣지 않으며, 블록 경계에서만 줄을 바꾼다.
    표 칸은 " | "로 이어 붙인다.
    tables 를 켜면 표를 '이름 : 값' 줄로 옮긴다(engine/table_lines.py). 끄면 칸마다 있는 문단 때문에 칸 하나가 한 줄로 흩어진다.
    struck 를 끄면 줄을 그어 지운 글은 읽지 않는다('~ <s>1월 26일(일)</s> 1월 30일(목)').
    pics 를 주면 본문에 나온 차례대로 (그림 주소, 그 그림 앞에 있는 글의 줄 수)를 담는다. 그림에서 읽은 글을 제자리에 넣는 데 쓴다."""
    out: list[str] = []
    found: list[tuple[int, str]] = []

    def walk(node):
        for ch in node.children:
            if isinstance(ch, NavigableString):
                if isinstance(ch, Comment):
                    continue
                out.append(re.sub(r"[ \t\r\n\u00a0\u3000]+", " ", str(ch)).replace("\u200b", ""))
                continue
            name = (ch.name or "").lower()
            if name in ("script", "style") or not struck and is_struck(ch):
                continue
            if name == "img" and pics is not None and ch.get("src") is not None:
                found.append((len(out), ch["src"]))
            if name == "br":
                out.append("\n")
                continue
            if name == "table" and tables and table_lines:
                rows = table_lines(ch, lambda cell: extract_block_text(cell, struck=struck).split("\n"))
                if rows is not None:
                    out.append("\n" + "\n".join(rows) + "\n")
                    if pics is not None:
                        found.extend((len(out), im["src"]) for im in ch.find_all("img") if im.get("src") is not None)
                    continue
            if name in _CELL_TAGS:
                walk(ch)
                out.append(" | ")
                continue
            if name in _BLOCK_TAGS:
                out.append("\n")
                walk(ch)
                out.append("\n")
                continue
            walk(ch)

    def clean(text: str) -> list[str]:
        lines = []
        for ln in text.split("\n"):
            ln = re.sub(r"[ ]{2,}", " ", ln).strip()
            ln = re.sub(r"(\s*\|\s*)+$", "", ln).strip()
            if ln:
                lines.append(ln)
        return lines

    walk(root)
    for at, src in found:
        head, rest = "".join(out[:at]), "".join(out[at:]).split("\n", 1)[0]  # 글 한가운데 낀 그림은 그 줄이 끝난 뒤에 있는 것으로 본다
        pics.append((src, len(clean(head + rest))))
    return "\n".join(clean("".join(out)))



def parse_detail_php(html: str, url: str) -> dict:
    soup = BeautifulSoup(html, "lxml")
    head = soup.select_one("div.view_header")
    title = norm_text(head.h4.get_text(" ")) if head and head.h4 else ""

    def info(cls):
        el = soup.select_one(f".view_info .{cls}")
        if not el:
            return None
        sp = el.find("span")
        if sp:
            sp.extract()  # "작성일" 같은 라벨 제거
        return norm_text(el.get_text(" "))

    attachments = []
    # kau.ac.kr: ul.view_info li.attatch a[download] / research.kau.ac.kr: div.view_attatch a (파일명=앵커 텍스트)
    for a in soup.select(".view_info .attatch a[href], div.view_attatch a[href]"):  # 'attatch' 오타가 실제 클래스명
        href = urljoin(url, a["href"])
        name = a.get("download") or norm_text(a.get_text())
        ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
        attachments.append({"url": href, "name": name, "ext": ext})
    body = soup.select_one("div.view_conts")
    images, body_text, plain_text, pics, images_at, embedded_at = [], "", "", [], [], []
    if body:
        plain_text = extract_block_text(body)
        left = extract_block_text(body, struck=False)
        keep = len(left) * 2 < len(plain_text)            # 글 거의 전체에 줄을 그은 공지는 그대로 읽는다
        body_text = extract_block_text(body, pics, tables=True, struck=keep)
        for src, line in pics:
            if src.lstrip().startswith("data:"):  # 본문에 base64로 박힌 그림은 URL이 아니므로 저장하지 않는다(실측: 한 글이 33만 자). 자리만 적는다
                if len(src) >= 1500:              # 글머리표 같은 작은 그림은 뺀다(engine/embedded_images.py 의 MIN_CODE)
                    embedded_at.append(line)
                continue
            images.append(urljoin(url, src))
            images_at.append(line)
    embedded = picture_signature(html) if picture_signature else None
    return {"title": title, "posted_at": info("date"), "dept": info("writer"), "views": info("views"),
            "attachments": attachments, "images": images, "body_text": body_text,
            "plain_text": plain_text,     # 표를 옮기지 않은 글. 글이 고쳐졌는지는 이것으로 견준다(읽는 법을 고쳐도 '고친 글'이 되지 않게)
            "embedded": embedded,         # 본문에 통째로 박힌 그림의 지문. 없으면 빈 글, 도구가 없으면 None
            "pictures_at": {"embedded": embedded_at, "linked": images_at},  # 그림마다 그 앞에 있는 글의 줄 수
            "has_body": body is not None, "gone": body is None and bool(GONE_RE.search(html)),
            # 본문 텍스트가 거의 없고 이미지가 있으면 포스터 전용 글 -> OCR/비전 LLM 대상
            "needs_ocr": len(body_text) < 50 and bool(images or embedded)}


# ------------------------------------------------------------------ 저장소
SCHEMA = """
create table if not exists docs(
  doc_id text primary key, board text, seq integer, url text, title text, dept text, posted_at text,
  pinned integer, list_sig text, content_hash text, version integer default 1,
  first_seen text, last_seen text, last_changed text, deleted integer default 0, payload text);
create table if not exists attachments(
  doc_id text, url text, name text, ext text, sha256 text, bytes integer, parsed_chars integer,
  primary key(doc_id, url));
"""


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def age_seconds(ts) -> float:
    """적어 둔 시각에서 지금까지 지난 초. 적힌 것이 없으면 아주 큰 값"""
    try:
        return (datetime.now(timezone.utc) - datetime.fromisoformat(ts)).total_seconds()
    except (TypeError, ValueError):
        return 1e12


def content_key(d: dict) -> tuple[str, str]:
    """글이 고쳐졌는지 견주는 값 두 가지: (지금 쓰는 값, 그림 지문이 없던 때의 값). 박힌 그림이 없는 글은 둘이 같다"""
    parts = [d["title"], d.get("plain_text", d["body_text"]), json.dumps(d["attachments"], ensure_ascii=False, sort_keys=True), "|".join(d["images"])]
    old = sha("|".join(parts))
    return (sha("|".join(parts + [d["embedded"]])) if d.get("embedded") else old), old


class Crawler:
    def __init__(self, db: str, out: str, delay: float, attach_dir: str | None, dry: bool):
        self.db = sqlite3.connect(db)
        self.db.executescript(SCHEMA)
        cols = {r[1] for r in self.db.execute("pragma table_info(docs)")}
        if "checked" not in cols:  # 상세 쪽을 마지막으로 확인한 때(글이 그대로였어도 적는다)
            self.db.execute("alter table docs add column checked text")
        if "missing" not in cols:  # 목록에서 이어서 몇 번 안 보였는지(제목만 남긴 글에 쓴다)
            self.db.execute("alter table docs add column missing integer default 0")
        self.out = open(out, "a", encoding="utf-8")
        self.delay = delay
        self.attach_dir = Path(attach_dir) if attach_dir else None
        self.dry = dry
        self.http = httpx.Client(headers={"User-Agent": UA}, timeout=30, follow_redirects=True)
        self.requests = 0
        self._last = 0.0
        self.skip_personal = False  # --skip-personal-titles
        self.recheck = 0            # --recheck

    def get(self, url: str) -> httpx.Response:
        wait = self.delay - (time.monotonic() - self._last)
        if wait > 0:
            time.sleep(wait)
        for attempt in range(3):
            try:
                r = self.http.get(url)
                self.requests += 1
                self._last = time.monotonic()
                if r.status_code in (429, 503):
                    time.sleep(10 * (attempt + 1))
                    continue
                return r
            except httpx.HTTPError:
                time.sleep(5 * (attempt + 1))
        raise RuntimeError(f"failed: {url}")

    def known(self, doc_id: str):
        return self.db.execute("select list_sig, content_hash, version, last_changed, deleted, payload, title, posted_at, pinned from docs where doc_id=?", (doc_id,)).fetchone()

    def emit(self, op: str, doc: dict):
        self.out.write(json.dumps({"op": op, "ts": now(), **doc}, ensure_ascii=False) + "\n")

    def crawl_board(self, board: Board, max_pages: int, limit_details: int, start_page: int = 1, early_stop: bool = True) -> dict:
        stats = {"pages": 0, "new": 0, "changed": 0, "unchanged": 0, "details": 0, "title_only": 0, "removed": 0, "nobody": 0, "noted": 0}
        parse_list = parse_list_scm if board.kind == "scm_cards" else parse_list_php
        todo, listed = [], {}
        for page in range(start_page, max_pages + 1):
            rows = parse_list(self.get(board.list_url.format(page=page)).text, board)
            stats["pages"] += 1
            fresh_on_page = 0
            nonpinned_on_page = sum(not r["pinned"] for r in rows)
            for r in rows:
                doc_id = f"{board.key}:{r['seq']}"
                k = self.known(doc_id)
                listed.setdefault(r["seq"], r)
                if self.skip_personal and PERSONAL_TITLE_RE.search(r["title"] or ""):
                    if k is None or k[4] or k[0] != r["list_sig"]:
                        self.record_title_only(board, r, k, stats)
                    else:
                        stats["unchanged"] += 1
                        self.db.execute("update docs set last_seen=?, missing=0 where doc_id=?", (now(), doc_id))
                    continue
                if k and k[4]:  # 내렸다가 다시 올린 글: 처음 보는 글처럼 다시 읽는다
                    todo.append(("back", r))
                    fresh_on_page += not r["pinned"]
                    continue
                if k is None:
                    todo.append(("new", r))
                    fresh_on_page += not r["pinned"]
                elif k[0] != r["list_sig"]:
                    todo.append(("changed", r))
                    fresh_on_page += not r["pinned"]
                else:
                    stats["unchanged"] += 1
                    self.db.execute("update docs set last_seen=? where doc_id=?", (now(), doc_id))
            # 중단 조건: 고정공지가 아닌 행이 1개 이상 있고 그 행들이 전부 기지(旣知)인 페이지를 만나면 멈춤.
            # (학사공지·산학협력단처럼 고정공지만으로 1~2페이지가 채워지는 게시판은 자동으로 다음 페이지까지 진행)
            if early_stop and page >= board.min_pages and nonpinned_on_page > 0 and fresh_on_page == 0:
                break
            if not rows:
                break
        seen = set()
        for kind, r in todo:
            if r["seq"] in seen or stats["details"] >= limit_details:
                continue
            seen.add(r["seq"])
            self.fetch_detail(board, r, kind, stats)
        self.save()
        if start_page == 1 and board.kind == "php_board":
            self.sync_pins(board, listed, stats)
            self.check_missing(board, listed, stats)
            for r in self.stalest(board, listed, seen):  # 제목은 그대로인데 본문만 고친 글 찾기
                self.fetch_detail(board, r, "recheck", stats)
            self.save()
        return stats

    def save(self):
        """이벤트를 먼저 파일에 내려 적고 DB를 확정한다. 그 사이에 멈춰도 DB에만 있고 이벤트에는 없는 글이 생기지 않는다"""
        self.out.flush()
        self.db.commit()

    def sync_pins(self, board: Board, listed: dict, stats: dict):
        """고정 공지로 걸리거나 풀린 글을 맞춘다(목록 서명에는 고정 여부가 없다). 고정 글은 목록 맨 앞에 모여 있으므로,
        고정이 아닌 글까지 읽었으면 고정 글은 모두 본 것이다"""
        if all(r["pinned"] for r in listed.values()):
            return
        top = {seq for seq, r in listed.items() if r["pinned"]}
        asked = 0
        for seq, doc_id, changed, payload, pinned, title, posted in self.db.execute(
                "select seq, doc_id, last_changed, payload, pinned, title, posted_at from docs where board=? and deleted=0 and (pinned=1 or seq in (%s))"
                % (",".join(map(str, top)) or "0"), (board.key,)).fetchall():
            if bool(pinned) == (seq in top) or self.title_only(title, payload):
                continue
            doc = json.loads(payload or "{}")
            if not doc:  # 옛 글을 한꺼번에 들일 때는 내용을 이 DB에 적지 않았다: 상세를 다시 읽어 알린다
                if asked < MISSING_CHECKS:
                    asked += 1
                    self.fetch_detail(board, {"seq": seq, "title": title, "date": posted, "pinned": seq in top, "list_sig": None}, "pin", stats)
                continue
            doc.update({"pinned": seq in top, "changed_at": doc.get("changed_at") or changed})
            self.db.execute("update docs set pinned=?, payload=? where doc_id=?", (int(doc["pinned"]), json.dumps(doc, ensure_ascii=False), doc_id))
            self.emit("upsert", doc)
            stats["noted"] += 1

    def title_only(self, title: str, payload: str) -> bool:
        """상세를 부르지 않기로 한 글인지(명단류 제목)"""
        return bool(json.loads(payload or "{}").get("title_only") or (self.skip_personal and PERSONAL_TITLE_RE.search(title or "")))

    def stalest(self, board: Board, listed: dict, done: set) -> list[dict]:
        """목록에 보이는 글 가운데 상세를 확인한 지 가장 오래된 --recheck 건. 제목만 남긴 글과 방금 읽은 글은 뺀다"""
        rows = []
        for seq, r in listed.items():
            got = self.db.execute("select checked, last_changed, payload, title from docs where doc_id=? and deleted=0", (f"{board.key}:{seq}",)).fetchone()
            if got and seq not in done and not self.title_only(got[3], got[2]):
                rows.append((got[0] or got[1] or "", -seq, r))
        return [r for _, _, r in sorted(rows, key=lambda x: x[:2])[: self.recheck]]

    def check_missing(self, board: Board, listed: dict, stats: dict):
        """읽은 목록에 있어야 할 날짜인데 목록에 없는 글: 상세 쪽이 '삭제된 게시물'이라고 답하면 내린 글로 적는다"""
        dates = [r["date"] for r in listed.values() if r["date"] and not r["pinned"]]
        if not dates:
            return
        asked = 0
        for seq, doc_id, title, posted, checked, payload in self.db.execute(
                "select seq, doc_id, title, posted_at, checked, payload from docs where board=? and deleted=0 and posted_at>? order by posted_at desc",
                (board.key, min(dates))).fetchall():
            if seq in listed:
                continue
            if self.title_only(title, payload):  # 명단류 제목이라 상세를 부르지 않는 글: 두 번 이어 목록에 없으면 뺀다
                self.db.execute("update docs set missing=missing+1 where doc_id=?", (doc_id,))
                if self.db.execute("select missing from docs where doc_id=?", (doc_id,)).fetchone()[0] >= 2:
                    self.remove(board, seq, title, posted, stats)
                continue
            if asked >= MISSING_CHECKS or age_seconds(checked) < MISSING_AGAIN:
                continue
            asked += 1
            self.fetch_detail(board, {"seq": seq, "title": title, "date": posted, "pinned": None, "list_sig": None}, "missing", stats)

    def remove(self, board: Board, seq: int, title: str, posted: str, stats: dict):
        doc_id = f"{board.key}:{seq}"
        self.db.execute("update docs set deleted=1, checked=? where doc_id=?", (now(), doc_id))
        self.emit("remove", {"doc_id": doc_id, "board": board.key, "site": board.site, "seq": seq, "url": board.detail_url.format(seq=seq),
                             "title": title, "posted_at": posted, "removed": True})
        stats["removed"] += 1

    def record_title_only(self, board: Board, row: dict, k, stats: dict):
        """명단형 제목: 상세 페이지를 요청하지 않고 목록에 보이는 값(제목·부서·날짜)만 남긴다."""
        url = board.detail_url.format(seq=row["seq"])
        doc_id = f"{board.key}:{row['seq']}"
        version = (k[2] + 1) if k else 1
        content_hash = sha("title_only|" + (row["title"] or ""))
        doc = {"doc_id": doc_id, "board": board.key, "site": board.site, "seq": row["seq"], "url": url,
               "title": row["title"], "dept": row.get("dept"), "posted_at": row["date"],
               "pinned": row["pinned"], "updated_note": row.get("updated_note"), "version": version,
               "content_hash": content_hash, "needs_ocr": False, "images": [], "attachments": [], "body_text": "",
               "title_only": True, "changed_at": now()}
        if not row["date"]:
            return  # 날짜를 못 읽은 행은 남기지 않는다(다음 실행에서 다시 본다)
        self.db.execute(
            "insert into docs(doc_id,board,seq,url,title,dept,posted_at,pinned,list_sig,content_hash,version,first_seen,last_seen,last_changed,payload)"
            " values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) on conflict(doc_id) do update set title=excluded.title, dept=excluded.dept,"
            " posted_at=excluded.posted_at, pinned=excluded.pinned, list_sig=excluded.list_sig, content_hash=excluded.content_hash,"
            " version=excluded.version, last_seen=excluded.last_seen, last_changed=excluded.last_changed, payload=excluded.payload,"
            " deleted=0, missing=0",
            (doc_id, board.key, row["seq"], url, doc["title"], doc["dept"], doc["posted_at"], int(row["pinned"]), row["list_sig"],
             content_hash, version, now(), now(), now(), json.dumps(doc, ensure_ascii=False)))
        stats["title_only"] += 1
        self.emit("upsert", doc)

    def fetch_detail(self, board: Board, row: dict, kind: str, stats: dict):
        url = board.detail_url.format(seq=row["seq"])
        stats["details"] += 1
        if board.kind != "php_board":
            d = {"title": row["title"], "posted_at": row["date"], "dept": None, "attachments": [], "images": [], "embedded": "",
                 "body_text": "", "needs_ocr": False, "has_body": True}  # scm 상세 파서는 TODO(신청기간/운영기간/D-day/마일리지 필드화)
        else:
            resp = self.get(url)
            d = parse_detail_php(resp.text, url)
            if getattr(self, "raw_dir", None) and d["has_body"]:  # 파서를 고칠 때 학교 서버를 다시 부르지 않도록 원본 HTML을 gzip으로 보관
                import gzip
                rd = Path(self.raw_dir) / board.key
                rd.mkdir(parents=True, exist_ok=True)
                (rd / f"{row['seq']}.html.gz").write_bytes(gzip.compress(resp.content))
        self.store(board, row, kind, d, stats)

    def store(self, board: Board, row: dict, kind: str, d: dict, stats: dict):
        """읽은 상세를 앞에 적어 둔 것과 견주어 새 글, 고친 글, 내린 글, 그대로인 글로 나눈다"""
        doc_id = f"{board.key}:{row['seq']}"
        k = self.known(doc_id)
        seen = None if kind == "reread" else now()  # 보관한 원본을 다시 해석한 것은 학교에서 확인한 것이 아니다: 확인한 때를 그대로 둔다
        if not d["has_body"]:
            if k and not k[4] and d.get("gone"):
                self.remove(board, row["seq"], k[6], k[7], stats)
            else:  # 점검 중이거나 해석하지 못한 쪽: 적어 둔 글을 지우지도 덮어쓰지도 않는다
                self.db.execute("update docs set checked=coalesce(?,checked) where doc_id=?", (seen, doc_id))
                stats["nobody"] += 1
            return
        content_hash, plain_hash = content_key(d)
        pinned = bool(k and k[8]) if row["pinned"] is None else bool(row["pinned"])  # None: 목록에서 온 것이 아니라 고정 여부를 모름
        same = bool(k and not k[4] and k[1] in (content_hash, plain_hash))           # 글, 첨부, 그림이 적어 둔 것과 같다
        was = json.loads(k[5] or "{}").get("body_text", d.get("plain_text")) if k else None
        # 글은 그대로인데 그림 지문이나 고정 여부, 표를 읽은 줄만 새로 적을 것
        noted = same and (content_hash != k[1] or pinned != bool(k[8]) or d["body_text"] != was)
        if same and not noted:
            # 목록 서명만 바뀐 경우(조회수 등) -> 서명과 확인한 때만 갱신
            self.db.execute("update docs set list_sig=coalesce(?,list_sig), last_seen=coalesce(?,last_seen), checked=coalesce(?,checked) where doc_id=?",
                            (row["list_sig"], seen, seen, doc_id))
            stats["unchanged"] += 1
            return
        version = k[2] if noted else (k[2] + 1) if k else 1
        changed_at = k[3] if noted else now()
        note = UPDATED_RE.search(d["title"] or row["title"] or "")
        doc = {"doc_id": doc_id, "board": board.key, "site": board.site, "seq": row["seq"], "url": board.detail_url.format(seq=row["seq"]),
               "title": d["title"] or row["title"], "dept": d["dept"], "posted_at": d["posted_at"] or row["date"],
               "pinned": pinned, "updated_note": note.group(0) if note else None, "version": version, "changed_at": changed_at,
               "content_hash": content_hash, "needs_ocr": d["needs_ocr"], "images": d["images"], "embedded": d["embedded"],
               "pictures_at": d.get("pictures_at"),
               "attachments": d["attachments"], "body_text": d["body_text"]}
        if self.attach_dir and not self.dry:
            for att in d["attachments"]:
                self.fetch_attachment(doc_id, att)
        self.db.execute(
            "insert into docs(doc_id,board,seq,url,title,dept,posted_at,pinned,list_sig,content_hash,version,first_seen,last_seen,last_changed,payload,checked)"
            " values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) on conflict(doc_id) do update set title=excluded.title, dept=excluded.dept,"
            " posted_at=excluded.posted_at, pinned=excluded.pinned, list_sig=coalesce(excluded.list_sig,docs.list_sig), content_hash=excluded.content_hash,"
            " version=excluded.version, last_seen=coalesce(excluded.last_seen,docs.last_seen), last_changed=excluded.last_changed, payload=excluded.payload,"
            " checked=coalesce(excluded.checked,docs.checked), deleted=0",
            (doc_id, board.key, row["seq"], doc["url"], doc["title"], doc["dept"], doc["posted_at"], int(doc["pinned"]), row["list_sig"],
             content_hash, version, now(), seen, changed_at, json.dumps(doc, ensure_ascii=False), seen))
        stats["noted" if noted else "new" if not k else "changed"] += 1
        self.emit("upsert", doc)  # 색인기는 doc_id 로 기존 청크 삭제 후 재삽입(버전 교체)

    def reread(self, board: Board, folder: Path) -> dict:
        """보관해 둔 원본 HTML로 다시 해석한다(학교 서버에 요청하지 않는다). 파서를 고쳤을 때나 따로 받아 둔 원본을 들일 때 쓴다"""
        stats = {"changed": 0, "unchanged": 0, "removed": 0, "nobody": 0, "noted": 0, "new": 0, "title_only": 0}
        import gzip
        for seq, title, posted, payload in self.db.execute(
                "select seq, title, posted_at, payload from docs where board=? and deleted=0 order by seq", (board.key,)).fetchall():
            f = folder / board.key / f"{seq}.html.gz"
            if not f.exists() or json.loads(payload or "{}").get("title_only"):
                continue
            url = board.detail_url.format(seq=seq)
            d = parse_detail_php(gzip.decompress(f.read_bytes()).decode("utf-8", "replace"), url)
            self.store(board, {"seq": seq, "title": title, "date": posted, "pinned": None, "list_sig": None}, "reread", d, stats)
        self.save()
        return stats

    def fetch_attachment(self, doc_id: str, att: dict):
        if att["ext"] not in ALLOWED_EXT:
            return
        r = self.get(att["url"])
        data = r.content[: MAX_ATTACH_BYTES + 1]
        if len(data) > MAX_ATTACH_BYTES:
            return
        h = hashlib.sha256(data).hexdigest()
        # 다운로드 파일은 신뢰하지 않는 데이터: 해시 이름으로 별도 폴더에 저장, 실행 금지, 파서는 격리 프로세스(-I)에서
        p = self.attach_dir / f"{h[:16]}.{att['ext']}"
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)
        text = parse_attachment(str(p), att["ext"])
        self.db.execute("insert or replace into attachments values(?,?,?,?,?,?,?)",
                        (doc_id, att["url"], att["name"], att["ext"], h, len(data), len(text or "")))


def parse_attachment(path: str, ext: str) -> str:
    """첨부 파서 디스패처(권장 조합). 운영에서는 별도 워커/컨테이너에서 실행 권장."""
    try:
        if ext in ("hwp", "hwpx"):
            from hwp_hwpx_parser import ExtractOptions, Reader, TableStyle  # Apache-2.0, 순수 파이썬
            with Reader(path) as r:
                return r.extract_text(ExtractOptions(table_style=TableStyle.MARKDOWN))
        if ext == "pdf":
            import pdfplumber  # MIT (PyMuPDF 는 AGPL 이라 기본값에서 제외)
            with pdfplumber.open(path) as pdf:
                return "\n".join((pg.extract_text() or "") for pg in pdf.pages)
        if ext in ("docx", "xlsx", "pptx"):
            from markitdown import MarkItDown  # MIT
            return MarkItDown().convert(path).text_content
    except Exception as e:  # noqa: BLE001
        return f"[parse error: {type(e).__name__}]"
    return ""  # zip/png/jpg: zip 안전 해제(경로·용량·개수 제한) 후 재귀, 이미지는 OCR/비전 큐로


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", default="kau.sqlite")
    ap.add_argument("--out", default="events.jsonl")
    ap.add_argument("--boards", default="kau_notice,kau_acdnoti")
    ap.add_argument("--max-pages", type=int, default=5)
    ap.add_argument("--limit-details", type=int, default=50)
    ap.add_argument("--delay", type=float, default=1.5)
    ap.add_argument("--attach-dir", default=None)
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--start-page", type=int, default=1, help="백필: 이 쪽부터 시작")
    ap.add_argument("--no-early-stop", action="store_true", help="백필: 기지 글만 있는 쪽을 만나도 멈추지 않음")
    ap.add_argument("--raw-dir", default=None, help="상세 페이지 원본 HTML(gzip) 보관 폴더")
    ap.add_argument("--skip-personal-titles", action="store_true",
                    help="제목이 명단류(합격자·선발자·수상자 명단 등)인 글은 상세를 요청하지 않고 제목만 남김")
    ap.add_argument("--recheck", type=int, default=0, help="게시판마다 목록에 있는 글 가운데 확인한 지 가장 오래된 N건의 상세를 다시 읽음")
    ap.add_argument("--reread", default=None, help="이 폴더에 보관한 원본 HTML로 다시 해석하고 끝냄(학교 서버에 요청하지 않음)")
    a = ap.parse_args()
    c = Crawler(a.db, a.out, a.delay, a.attach_dir, a.dry_run)
    c.raw_dir = a.raw_dir
    c.skip_personal = a.skip_personal_titles
    c.recheck = a.recheck
    if a.reread:
        for key in a.boards.split(","):
            print(key, c.reread(BOARDS[key], Path(a.reread)), file=sys.stderr)
        return
    for key in a.boards.split(","):
        st = c.crawl_board(BOARDS[key], a.max_pages, a.limit_details, a.start_page, not a.no_early_stop)
        print(key, st, file=sys.stderr)
    print(f"total HTTP requests: {c.requests}", file=sys.stderr)


if __name__ == "__main__":
    main()

# -*- coding: utf-8 -*-
"""공지 본문에 든 표를 '이름 : 값' 줄로 옮긴다.

학교 공지의 표는 칸마다 문단이 들어 있어 글만 뽑으면 칸 하나가 한 줄로 흩어진다. 그러면 '변경 전 30%'와 '변경 후 40%', '2인실'과 '4인실' 값이
어느 칸의 것인지 알 수 없다. 여기서는 합친 칸을 되풀이해 채운 다음 표의 생김새에 맞춰 줄로 적는다. 칸에 적힌 글은 바꾸지 않는다.

  머리글                                     '구분 | 일정 | 비고'
  이름 칸 + 날짜 칸 하나                      '수강 신청기간 : 11. 10.(화) 10:00 ~ 11. 11.(수) 17:00', 나머지 칸은 다음 줄에
  이름 칸 + 값 칸 여럿                        '보증금 : 2인실 30,000원 / 4인실 30,000원'
  머리글과 값 한 줄뿐인 표                    '추가 신청기간 : …' 줄을 칸마다 하나씩
  날짜 칸 + 하는 일(일정, 내용)               '장학금 지원 신청 : ~2026. 12. 16.(수)'
  그 밖에 날짜나 시각으로 시작하는 표         '26.04.05(일) | 14:00-16:00 | 전자관 1층 로비'
  화살표로 이은 차례                          한 줄로 이어 적는다

틀로만 쓴 표(한 칸짜리), 표 안에 표가 든 것, 사람 이름이나 학번이 줄줄이 든 표는 손대지 않는다(None). 그런 표는 전처럼 칸마다 줄을 바꿔 읽는다.
시험: python3 tests/table_lines_test.py
"""
import re

R_ARROW = re.compile(r"^[→⇒➪➡▶►⇨➔➜▷>＞\-=\s]*$")
R_ARROW_SURE = re.compile(r"[→⇒➪➡▶►⇨➔➜▷]")
R_ARROW_ONLY = re.compile(r"^[\s→←↔↑↓⇄⇒⇐⇩⬇▶◀▼▲\-=]*$")
R_WHO = re.compile(r"^(?:신청\s*)?(?:학생|신청자|지원자|참여자|교수|지도교수|담당교수|대학|학교|부서|기업|기관|재단|학과|학부|[가-힣]{2,8}(?:팀|센터|처|실|원|단|과))$")   # 누가 하는지만 적은 칸
R_DOWN = re.compile(r"^[↓⇩⬇▼\s]+$")
R_NUM_HEAD = re.compile(r"^(?:연번|번호|순번|순서|no\.?|#)$", re.I)
R_CORNER = re.compile(r"^(?:.{0,6}구분|분류|항목|종류|부문|유형|단계|순위|등급|영역|분야|내용)$")
R_HEAD_WORD = re.compile(
    r"(?:(?<!\d)(?:주차|회차|차수|차시|교시|일차)|구분|분류|항목|종류|부문|유형|단계|순위|등급|영역|분야|일정|기간|일시|일자|날짜|시간|시각|장소|위치|내용|비고|방법|대상|금액|인원|정원|자격|요건|조건|기준|서류|서식|양식|목록"
    r"|번호|연번|순번|명|학점|배점|사항|주체|형태|횟수|담당|담당자|연락처|전화|이메일|상금|시상금|장학금|시급|훈격|시상|부상|비용|수강료|요금|대여료|등록금|교수|과목|강의실|수업방식|주제|학기|계|일|처"
    r"|프로그램|부서|업무|지역|국가|과정|소속|직책|수량|단가|합계|점수|비율|결과|여부|링크|주소|홈페이지|문의|문의처|종목|절차|명칭|작품|활동|계획|과제|직무|회사|기관|대학|학과|전공|변경전|변경후|규모|혜택|예정|발표|제출|접수|납부|신청|선발|심사|평가)(?:\([^)]*\))?\*?$")
R_NAME_HEAD = re.compile(r"(?:과목|강좌|강의|프로그램|행사|기관|기업|장학금?|시설|과정|서류|사업|대회|활동단|동아리|시상|상장|학교|대학|공사)명$")
R_NOTE_HEAD = re.compile(r"^(?:비고|참고|참고사항|유의사항|특이사항|기타|기타사항|설명)$")
R_TEXT_HEAD = re.compile(r"^(?:내용|주요내용|세부내용|상세내용|교육내용|활동내용|주요활동내용|안내사항|세부사항)$")
R_TASK_HEAD = re.compile(r"(?:내용|주제|행사|프로그램|일정|구분|활동|과정|업무|단계|절차|항목|행사명|교육명|강의명|특강명)$")
R_OLD_HEAD = re.compile(r"^(?:변경전|기존|당초|현행|종전|이전)")
R_NEW_HEAD = re.compile(r"^(?:변경|연장|수정|개정|조정)(?!전)")
R_VALUE = re.compile(
    r"^(?:(?:매년|매주|매월|매일|총|각|약|최대|최소|팀당|인당|1인당|월|주|일)\s*)?[~∼<'’‘\"(]?\s*(?:20)?\d[\d,.]*\s*(?:$|[.\-/~∼:%]|\d|년|월|일|시|분|원|만\s*원|천\s*원|억|명|인|팀|개|건|회|점|학점|시간|주|차|매|부|과목|문항|대|석|층|평|㎡|단위|\(|배|등(?!급|록))"
    r"|^[~∼]\s*\d|^(?:상시|미정|추후|별도|없음|면제|전액|해당\s*없음|-|–|X|O|○|●|좌동)$")
UNIT = r"(?:만\s*원|천\s*원|억\s*원|억|원|명|인|개\s*팀|팀|개월|개소|개|건|회|점|학점|시간|주|차|매|부|과목|문항|대|석|층|평|㎡|%|일|월|년|분|초|배|단위|곳|종|편|권|장)"
# 숫자와 단위만 적힌 칸. '2인실', '1학년', '1순위'는 이름이다
R_BARE = re.compile(r"^(?:(?:총|각|약|최대|최소|팀당|인당|1인당|월|주|일)\s*)?[~∼<'’]?\s*\d[\d,.]*\s*%s?(?:\s*[~∼\-/]\s*(?:인|명|팀|개|회|월|학기|년|\d[\d,.]*\s*%s?))*\s*(?:이내|이상|이하|미만|초과|내외|까지|예정|씩|정도)?\s*(?:\([^)]*\))?\*?$|^[-–XO○●]$" % (UNIT, UNIT))
R_DAY = re.compile(r"(?:20\d{2}|[’'‘]?\d{2})?\s*[.년]?\s*(?<!\d)(?:1[0-2]|0?[1-9])\s*(?:[.월]\s*(?:3[01]|[12]\d|0?[1-9])(?!\d)(?!\s*(?:%|원|명|점|학점|배))|/\s*(?:3[01]|[12]\d|0?[1-9])(?!\d)\s*(?=\(|~|∼|-|$|\d{1,2}:))|(?:1[0-2]|[1-9])\s*월\s*(?:초|중|말|상순|중순|하순)")
R_CLOCK = re.compile(r"\d{1,2}\s*:\s*\d{2}|\d{1,2}\s*시(?!간|행|설)")
R_TIME_START = re.compile(r"^[~∼’'‘]?\s*(?:20\d{2}|\d{1,2})\s*[./년월:]\s*\d{1,2}|^\d{1,2}\s*시(?!간|행)|^\d+\s*(?:일차|주차|교시)|^20\d{2}[.년]?\s*\d{1,2}월|^\d{1,2}월(?:\s|$)")
BULLETS = "○●◦◎▶▷►■□◆◇❍▪▸◼◾￭☞▣◈★☆※*＊·•ㆍ∙⊙✓✔–\\-"
R_BULLET = re.compile(r"^(?:[%s]|ㅇ\s|o\s|\(?\d{1,2}[.)](?!\d)|[가-하][.)]|[①-⑳])\s*" % BULLETS)
R_NTH = re.compile(r"^(?:제\s*)?\d{1,2}\s*(?:일차|주차|차시|교시|회차|차)$")
R_NTH_HEAD = re.compile(r"^(?:교시|주차|회차|차시|일차|차수)$")
R_BLANK = re.compile(r"^[-–—·.\s]*$")
R_STOP = re.compile(r"(?:니다|세요|바람|요망|[.!?])$")
R_CLOSED = re.compile(r"(?:니다|세요|바람|요망|[.!?]|불가|가능|예정|권장|있음|없음|[함됨임음것])[)）]?$")       # 말이 끝난 줄
R_OPEN = re.compile(r"(?:[,，、·~∼/(“‘]|에|를|을|은|는|의|와|및|또는|하며|하고|하여|하는|되며|되어|되는|위해|위한|대한|한|할|된|으로|에서|부터)$")    # 다음 줄로 이어지는 줄
R_PERSON_HEAD = re.compile(r"^(?:이름|성명|성함|학번|사번|학번/사번|수상자|선정자|합격자|당첨자|수상자명|학생명|생년월일)$")
R_MASKED = re.compile(r"[가-힣][*○O0]{1,2}[가-힣]?$|\d{2,6}\*{2,}\d*")
R_KNAME = re.compile(r"^[김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민진지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용][가-힣]{2}$")
R_STAFF_HEAD = re.compile(r"교수|강사|담당|연사|멘토|강연|위원|과목|학과|전공")
R_TITLE_NO = re.compile(r"^(?:\d{1,2}|[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩIVX]{1,4}|[가-하])\s*[.)]?$")
MAX_INLINE = 160      # 이름 뒤에 한 줄로 이어 적는 칸 글의 길이
MAX_FLOW = 130        # 차례 그림을 한 줄로 적는 길이
MAX_ROW = 300         # 값 칸이 여럿인 행을 한 줄로 적을 때의 길이


class Cell:
    __slots__ = ("lines", "th", "text")

    def __init__(self, lines, th=False):
        self.lines, self.th, self.text = lines, th, " ".join(x.strip() for x in lines if x.strip())


def key(s):
    return re.sub(r"\s+", "", s or "")


def span(cell, name):
    m = re.match(r"\s*(\d{1,3})", str(cell.get(name) or "1"))
    return max(1, min(60, int(m.group(1)))) if m else 1


def grid(table, read):
    """합친 칸을 되풀이해 채운 네모꼴 표. 같은 칸을 되풀이한 자리에는 같은 Cell 이 들어간다"""
    rows, hold = [], {}
    for tr in table.find_all("tr"):
        if tr.find_parent("table") is not table:
            continue
        row, col = {}, 0
        cells = [(Cell(read(c), c.name == "th"), span(c, "rowspan"), span(c, "colspan")) for c in tr.find_all(["td", "th"], recursive=False)]
        while cells or any(k >= col for k in hold):
            if col in hold:
                c, left = hold.pop(col)
                row[col] = c
                if left > 1:
                    hold[col] = (c, left - 1)
                col += 1
            elif cells:
                c, rs, cs = cells.pop(0)
                for _ in range(cs):
                    row[col] = c
                    if rs > 1:
                        hold[col] = (c, rs - 1)
                    col += 1
                    if col in hold and _ < cs - 1:
                        break
                # 방금 넣은 칸은 다음 줄부터 이어진다
            else:
                col += 1
        if row:
            rows.append(row)
    width = max((max(r) + 1 for r in rows), default=0)
    blank = Cell([])
    g = [[r.get(c, blank) for c in range(width)] for r in rows]
    # 아무 글도 없는 열과, 늘 왼쪽 칸과 합쳐져 있는 열은 뺀다
    keep = [c for c in range(width) if any(r[c].text for r in g) and not (c and all(r[c] is r[c - 1] for r in g))]
    g = [[r[c] for c in keep] for r in g]
    return [r for r in g if any(c.text for c in r)]


def join_year(g):
    """'2026 | 5.11(월)~5.15(금)'처럼 해만 적힌 열은 오른쪽 날짜 열에 잇는다"""
    for c in range(len(g[0]) - 1):
        rows = [r for r in g if r[c].text and r[c] is not r[c + 1]]
        years = [r for r in rows if re.fullmatch(r"20\d{2}\s*[.년]?", r[c].text)]
        if len(years) < 2 or len(rows) - len(years) > 1 or sum(is_day(r[c + 1].text) for r in years) < len(years) * 0.8:
            continue
        made, out = {}, []
        for r in g:
            x = r[c + 1]
            if any(r is y for y in years) and x.text and not re.match(r"[~∼]?\s*20\d{2}", x.text):
                k = (id(r[c]), id(x))
                if k not in made:
                    y = r[c].text.rstrip()
                    lines = [t for t in x.lines if t.strip()]
                    made[k] = Cell([y + (" " if y[-1] in ".년" else ". ") + lines[0].strip()] + lines[1:], x.th)
                x = made[k]
            elif not x.text:
                x = r[c]
            out.append(r[:c] + [x] + r[c + 2:])
        return out
    return g


def uniq(row):
    out = []
    for c in row:
        if c.text and not any(c is x for x in out):
            out.append(c)
    return out


def folded(cell):
    """칸의 글을 줄로. 칸 폭 때문에 넘어간 줄은 앞줄에 잇는다"""
    lines = [x.strip() for x in cell.lines if x.strip()]
    marked = [bool(R_BULLET.match(x)) for x in lines]
    if not any(marked) and len(cell.text) <= 90:
        return [cell.text]
    out = []
    for ln, m in zip(lines, marked):
        cont = out and not m and not R_CLOSED.search(out[-1]) and (R_OPEN.search(out[-1]) or re.match(r"[(（~∼]", ln) or (any(marked) and len(ln) <= 60 and not re.match(r"^[^:：]{1,16}[:：]", ln)))
        if cont:
            out[-1] += " " + ln
        else:
            out.append(ln)
    return out


def long_cell(cell):
    return len(cell.text) > MAX_INLINE or sum(bool(R_BULLET.match(x)) for x in cell.lines) > 1


def is_value(s):
    return bool(R_VALUE.match(s.strip()))


def bare_value(s):
    return bool(R_BARE.match(s.strip()))


def is_day(s):
    return bool(R_DAY.search(s))


def is_name(s, limit=34):
    s = s.strip()
    return bool(s) and len(s) <= limit and bool(re.search(r"[가-힣A-Za-z]", s)) and not bare_value(s) and not is_day(s) and not R_STOP.search(s)


def head_like(row, body):
    """머리글 줄인지"""
    cells, width = uniq(row), len(row)
    t = [c.text for c in cells]
    if len(cells) < 2 or any(len(x) > 34 or R_STOP.search(x) or bare_value(x) or is_day(x) or R_BULLET.match(x) for x in t):
        return False
    under = uniq(body[0]) if body else []
    if any(R_NOTE_HEAD.match(key(x)) for x in t):
        return True
    if all(is_name(x) for x in t) and len(under) >= 2 and (all(bare_value(c.text) or is_day(c.text) for c in under) or (len(body) == 1 and all(long_cell(c) for c in under))):
        return True                                       # 최소 | 최대 아래에 1과목 | 18학점
    words = sum(bool(R_HEAD_WORD.search(key(x))) for x in t)
    corner = bool(row[0].text) and bool(R_CORNER.match(key(row[0].text)) or R_NUM_HEAD.match(key(row[0].text)))
    if width == 2:
        titled = bool(R_HEAD_WORD.search(key(t[1]))) and max(map(len, t)) <= 10 and len(body) >= 2 and not any(R_HEAD_WORD.search(key(r[1].text)) for r in body)
        return words == 2 or titled or (corner and words >= 1) or (corner and all(c.th for c in cells))
    if corner or not row[0].text:
        return True
    if all(c.th for c in cells) and body and not all(c.th for c in under):
        return True
    return words * 2 >= len(t)


def split_head(g):
    """(머리글 줄 수, 열 이름)"""
    if len(g) < 2 or not head_like(g[0], g[1:]):
        return 0, None
    first, width, n = g[0], len(g[0]), 1
    # 첫 줄에 옆으로 합친 칸이 있고 아래로 합친 칸도 있으면, 아래로 합친 칸이 끝나는 줄까지 머리글이다
    if any(first[c] is first[c - 1] and first[c].text for c in range(1, width)):
        while n < min(3, len(g) - 1) and (not g[n][0].text or any(g[n][c] is first[c] and first[c].text for c in range(width))):
            fresh = [c for c in uniq(g[n]) if not any(c is x for x in first)]
            if not fresh or any(bare_value(c.text) and not re.search(r"\d\s*(?:인실|학년|차|학기)", c.text) or is_day(c.text) for c in fresh):
                break
            n += 1
    low = [key(g[n - 1][c].text) for c in range(width)]
    names = []
    for c in range(width):
        parts = []
        for r in range(n):
            t = g[r][c].text
            if t and t not in parts:
                parts.append(t)
        same = [d for d in range(width) if low[d] == low[c] and g[n - 1][d] is not g[n - 1][c]]
        names.append(g[n - 1][c].text if n > 1 and not same and low[c] else " ".join(parts))
    return n, names


def arrow_cols(g):
    return [c for c in range(len(g[0])) if all(R_ARROW.match(r[c].text) for r in g) and any(R_ARROW_SURE.search(r[c].text) for r in g)]


def flow(g):
    """화살표로 이은 차례 그림"""
    width = len(g[0])
    arrows = arrow_cols(g)
    if arrows and width - len(arrows) >= 2:
        steps = [uniq([r[c] for r in g]) for c in range(width) if c not in arrows]
        steps = [p for p in steps if not all(R_ARROW_ONLY.match(x.text) for x in p)]
        if len(steps) >= 2:
            line = " → ".join(" ".join(x.text for x in p) for p in steps)
            dated = sum(len(p) > 1 and is_name(p[0].text, 40) and any(is_day(x.text) and len(x.text) <= 60 for x in p[1:]) for p in steps)
            if len(line) <= MAX_FLOW and dated * 2 <= len(steps):
                return [line]                          # 단계마다 날짜가 있으면 짧아도 '1차 접수기간 : 11.6 ~ 11.29'처럼 줄을 나눈다
            out = []
            for p in steps:
                day = [x for x in p[1:] if is_day(x.text) and len(x.text) <= 60]
                day = [x for x in day if re.match(r"^\(?[~∼’'‘]?\s*\d", x.text)] or day      # '· 컨설팅(~9.30.)'보다 '8.20.(수)~10.31.(금)'
                k = 2 if R_WHO.match(p[0].text) and len(p) > 2 else 1            # 학생 | 비교과 활동 참여 | 2026. 1. 10 ~ 7. 10.
                name = " ".join(x.text for x in p[:k])
                if len(day) == 1 and is_name(name, 40) and not R_WHO.match(name) and day[0] not in p[:k]:
                    out += item(name, day[0])                      # 공고 및 접수 | · 신청 공고 · 신청 접수 | 9.15 ~ 10.13
                    for x in p[k:]:
                        out += folded(x) if x is not day[0] else []
                    continue
                rows = [y for x in p for y in folded(x)]
                if sum(map(len, rows)) <= MAX_FLOW and not any(R_BULLET.match(y) and not re.match(r"^[①-⑳]", y) for y in rows):
                    rows = [" ".join(rows)]
                out += [("→ " if out else "") + rows[0]] + rows[1:]
            return out
    # 위 칸에서 아래 칸으로 내려오는 화살표: 쉬는 날 ↓ 보강하는 날
    for i in range(1, len(g) - 1):
        cells = uniq(g[i])
        if len(cells) >= 2 and all(R_DOWN.match(c.text) for c in cells):
            out = []
            for c in range(width):
                a = " ".join(x.text for x in uniq([r[c] for r in g[:i]]))
                b = " ".join(x.text for x in uniq([r[c] for r in g[i + 1:]]))
                if a and b and not (R_VALUE.match(a) and a == b):
                    out.append(a + " → " + b)
            return out or None
    return None


def label_cols(names, body, cols):
    """행의 이름이 되는 열"""
    a = cols[0]
    t = [c.text for c in uniq([r[a] for r in body])]
    if not t:
        return []
    after = [r[cols[1]].text for r in body if r[cols[1]].text] if len(cols) > 1 else []
    nth = len(cols) == 2 or sum(is_day(x) for x in after) * 2 > len(after)          # '1주차 : 7/20~7/26'. 요일마다 칸이 있는 시간표는 아니다
    count = bool(R_NTH_HEAD.match(key(names[a])))
    timed = sum((bool(R_TIME_START.match(x)) or bare_value(x)) and not (nth and (R_NTH.match(x) or count and re.fullmatch(r"\d{1,2}", x))) for x in t) * 2 > len(t)
    if timed and not (names[a] and R_CORNER.match(key(names[a]))):
        return []
    if sum(len(x) <= 60 for x in t) * 3 < len(t) * 2:
        return []
    lab = [a]
    for b in cols[1:-1]:
        two = [r[b].text for r in body if r[b].text and r[b] is not r[a]]
        if not two:                                       # 이름 칸이 옆으로 합쳐져 있다
            lab.append(b)
            continue
        if sum(is_day(x) for x in two) * 2 > len(two):       # '구분 | 구분 | 구분' 아래의 '참가자접수 | 3.11 ~ 3.24 | 역량관리시스템'
            break
        same_head = bool(names[a]) and names[b] == names[a] and all(len(x) <= 44 for x in two)
        if same_head and R_CORNER.match(key(names[a])):
            lab.append(b)
            continue
        grouped = len(lab) == 1 and any(body[i][a] is body[i - 1][a] and body[i][b] is not body[i - 1][b] for i in range(1, len(body)))
        plain = sum(bool(R_TIME_START.match(x)) or bare_value(x) for x in two) * 3 <= len(two) and all(len(x) <= 44 for x in two)
        if not ((same_head or grouped) and plain):
            break
        lab.append(b)
        if not same_head:
            break
    return lab


def bare(s):
    return re.sub(r"^[%s]\s*(?=[가-힣A-Za-z(「<\[])" % BULLETS, "", s)


def label_of(r, lab, names=None):
    parts = []
    for c in lab:
        t = bare(r[c].text)
        if t and t not in parts:
            parts.append(t)
    s = " ".join(parts)
    if names and re.fullmatch(r"\d{1,2}|[ⅠⅡⅢⅣⅤ]", s) and names[lab[0]] and not R_NUM_HEAD.match(key(names[lab[0]])):
        s = s + key(names[lab[0]]) if R_NTH_HEAD.match(key(names[lab[0]])) else names[lab[0]] + " " + s     # 1교시, 순위 1
    return s


def item(name, cell):
    """'이름 : 값'. 긴 글이면 이름 줄 아래에 줄을 살려 적는다"""
    if not cell.text:
        return [name] if name else []
    if not name:
        return folded(cell)
    return [name + " : " + bare(cell.text)] if not long_cell(cell) else [name + " :"] + folded(cell)


def col_kind(name, cells):
    """열의 종류: day 날짜, num 수나 금액, note 덧붙임 말, long 긴 글, text 그 밖"""
    if not cells:
        return "text"
    if R_NOTE_HEAD.match(key(name)):
        return "note"
    n = len(cells)
    if sum(long_cell(c) for c in cells) * 2 > n:
        return "long"
    if sum(is_day(c.text) and len(c.text) <= 90 for c in cells) * 2 >= n:
        return "day"
    if sum(is_value(c.text) or bool(R_CLOCK.match(c.text)) for c in cells) * 2 >= n:
        return "num"
    return "note" if R_TEXT_HEAD.match(key(name)) else "text"


def sided(side, cell, known):
    """이름 칸과 날짜 칸의 줄이 하나씩 짝을 이루는지: 신입생(수시), 신입생(정시), 재학생 ↔ 날짜 셋"""
    a, b = [x.strip() for x in side.lines if x.strip()], [x.strip() for x in cell.lines if x.strip()]
    if len(a) != len(b) or len(a) < 2 or not all(is_name(x) and not x.startswith("(") for x in a) or any(re.match(r"[~∼(]", x) for x in b):
        return None
    if sum(bool(re.match(r"[~∼’'‘]?\s*\d", x)) and is_day(x) for x in b) < 2 and not (known and any(x in known for x in a)):
        return None
    return list(zip(a, b))


def people(g):
    """사람 이름이나 학번이 줄줄이 든 표인지(담당 교수처럼 맡은 사람을 적은 열은 뺀다)"""
    if any(R_MASKED.search(c.text) and len(c.text) <= 20 for r in g for c in r) or any(R_PERSON_HEAD.match(key(c.text)) for r in g[:2] for c in r):
        return True
    for c in range(len(g[0])):
        t = [key(r[c].text) for r in g[1:] if r[c].text]
        if sum(bool(R_KNAME.match(x)) for x in t) >= max(3, len(t) * 0.6) and not R_STAFF_HEAD.search(key(g[0][c].text)):
            return True
    return False


def day_time(names, row, cols):
    """'일자 | 시간' 두 칸은 '일시' 하나로 잇는다. 돌려주는 값: (일자 열, 시간 열) 또는 None"""
    for a, b in zip(cols, cols[1:]):
        x, y = row[a].text, row[b].text
        if re.fullmatch(r"일자|날짜", key(names[a])) and re.fullmatch(r"시간|시각", key(names[b])) and is_day(x) and R_CLOCK.match(y) and max(len(x), len(y)) <= 40 and row[a] is not row[b]:
            return a, b
    return None


def table_lines(table, read):
    """표를 줄로 옮긴다. read(칸)은 칸의 글을 줄 목록으로 돌려준다. 옮길 수 없는 표면 None"""
    if table.find("table"):
        return None
    g = grid(table, read)
    if not g:
        return []
    if max(len(uniq(r)) for r in g) <= 1:
        return None
    if people(g):
        return None
    g = join_year(g)
    a = arrow_cols(g)
    if len(a) == 1 and len(g) > 1 and len(g[0]) == 3 and sum(all(r[c].text for c in range(3) if c != a[0]) for r in g) > 1:
        g = [[x for c, x in enumerate(r) if c != a[0]] for r in g]       # 줄마다 '이것 → 저것'인 표는 두 칸짜리 표와 같다
    got = flow(g)
    if got:
        return got
    out = []
    while len(g) > 1 and len(uniq(g[0])) == 1 and len(uniq(g[1])) > 1:   # 표 위에 한 칸으로 합쳐 적은 제목
        out += folded(uniq(g[0])[0])
        g = g[1:]
    if len(g) == 1:
        cells = uniq(g[0])
        if len(cells) == 2 and R_TITLE_NO.match(cells[0].text) and len(cells[1].text) <= 40:
            return out + [cells[0].text.rstrip(".) ") + ". " + cells[1].text]
        if len(cells) == 2 and is_name(cells[0].text) and not R_BULLET.match(cells[0].text):
            return out + item(cells[0].text, cells[1])
        return None if not out else out + [x for c in cells for x in folded(c)]
    n, names = split_head(g)
    if not n and len(g[0]) > 2 and len(g) > 1 and all(R_HEAD_WORD.search(key(r[0].text)) for r in g) and not any(R_HEAD_WORD.search(key(c.text)) for c in uniq(g[0])[1:]):
        g = [list(x) for x in zip(*g)]                    # 이름이 첫 열에 있는 표(일시 | 프로그램명 | 장소가 아래로)는 돌려 놓고 읽는다
        n, names = 1, [c.text for c in g[0]]
    elif not n and len(g) == 2 and len(g[0]) > 2 and all(is_name(c.text) or not c.text for c in g[0]):
        n, names = 1, [c.text for c in g[0]]              # 이름 한 줄, 값 한 줄
    body, width = g[n:], len(g[0])
    if n:
        body = [r for r in body if [key(c.text) for c in r] != [key(x) for x in names]] or body   # 쪽이 넘어가며 되풀이된 머리글
    if names is None:
        if width != 2 and not all(is_name(r[0].text) or not r[0].text for r in body):
            return None if not out else out + [x for r in g for c in uniq(r) for x in folded(c)]
        names = [""] * width
    for k in range(1, width // 2 + 1):                    # 같은 머리글이 옆으로 되풀이되는 표(번호, 이름, 번호, 이름)는 아래로 잇는다
        near = lambda a, b: bool(a) and bool(b) and (a.startswith(b) or b.startswith(a))
        if n and k > 1 and width % k == 0 and all(near(key(names[i]), key(names[i % k])) for i in range(k, width)):
            body = [r[p:p + k] for p in range(0, width, k) for r in body if any(c.text for c in r[p:p + k])]
            names, width = names[:k], k
            break
    pairs = lambda c: bool(re.match(r"^[%s\s]*[^:：\d]{1,14}\s*[:：]\s*\S" % BULLETS, c.text)) and not R_CLOCK.match(c.text)
    if n and 2 <= width <= 4 and body and all(pairs(c) for c in body[0]) and len(uniq(body[0])) == width:
        for c in range(width):
            out.append(names[c])
            for cell in uniq([r[c] for r in body]):
                out += [x.strip() for x in cell.lines if x.strip()]
        return [x for x in out if x]
    cols = list(range(width))
    if n and width >= 2 and (R_NUM_HEAD.match(key(names[0])) or (not names[0] and all(re.fullmatch(r"\d{0,3}", r[0].text) for r in body))):
        cols = cols[1:]                                   # 번호 열은 이름도 값도 아니다
    head = " | ".join(dict.fromkeys(x for x in names if x))
    lab = label_cols(names, body, cols)
    # 첫 열이 번호이거나 같은 말이 되풀이되고 이름 열(교과목명, 장학명)이 따로 있으면 그 열을 행의 이름으로 삼는다
    for c in cols[1:] if n and len(cols) > 2 else []:
        t = [r[c].text for r in body if r[c].text]
        one = [r[cols[0]].text for r in body]
        if R_NAME_HEAD.search(key(names[c])) and t and len(set(t)) == len(t) == len(body) and all(is_name(x, 60) for x in t) and (not lab or len(set(one)) < len(one)):
            lab = [c]
            break
    vals = [c for c in cols if c not in lab]
    if n and not lab:
        first = body[0]
        below = body[1:]
        if len(cols) <= 8 and (not below or (len(below) <= 2 and len(cols) <= 5 and all(len(r[c].text) >= 20 or not r[c].text for r in below for c in cols))):
            # 머리글 아래에 값이 한 줄뿐인 표(그 아래에 설명이 더 있을 수 있다)
            if not below and len(cols) > 2 and all(re.fullmatch(r"[\d,.]+|-?", first[c].text) for c in cols):
                return out + [" / ".join(names[c] + " " + first[c].text for c in cols if first[c].text)]
            two = day_time(names, first, cols) if not below else None
            for c in cols:
                if two and c in two:
                    out += ["일시 : " + first[two[0]].text + " " + first[two[1]].text] if c == two[0] else []
                    continue
                out += item(names[c], first[c])
                for r in below:
                    out += folded(r[c])
            return out
        # 날짜 칸 다음에 하는 일이 적힌 표: 하는 일을 이름으로 삼는다
        own = [r for r in body if len(uniq(r)) > 1]       # 줄 전체를 합친 알림 줄은 빼고 본다
        if len(cols) >= 2 and R_TASK_HEAD.search(key(names[cols[1]])) and own and all(is_name(bare(r[cols[1]].text), 40) or not r[cols[1]].text for r in own):
            lab, vals = [cols[1]], [cols[0]] + cols[2:]
    if n and lab and len(body) == 1 and len(cols) > 1 and not R_CORNER.match(key(names[lab[0]])):
        for c in cols:                                    # 값이 한 줄뿐이고 첫 열도 값인 표(시설명 | 대여 기간 | 대여료)
            if body[0][c].text and not (c and body[0][c] is body[0][c - 1]):
                out += item(names[c], body[0][c])
        return out
    # '구분 | 변경 전 | 변경 후'에 날짜나 수가 적힌 표는 한 줄뿐이어도 '접수기간 : 변경 전 … / 변경 후 …'로 나란히 적는다
    moved = [c for c in vals if n and len(body) == 1 and (is_day(body[0][c].text) or is_value(body[0][c].text))]
    swap = any(R_OLD_HEAD.match(key(names[c])) for c in moved) and any(R_NEW_HEAD.match(key(names[c])) for c in moved)
    if n and lab and len(body) == 1 and len(vals) >= 2 and not swap:
        first = body[0]
        sorts = [col_kind(names[c], [first[c]] if first[c].text else []) for c in vals]
        if sorts.count("day") == 1 and all(k in ("day", "note", "long") or not first[c].text for k, c in zip(sorts, vals)):
            d = vals[sorts.index("day")]
            return out + item(label_of(first, lab), first[d]) + [x for c in vals if c != d and first[c] is not first[d] for x in folded(first[c])]
        if not all(re.fullmatch(r"[\d,.]+\s*[가-힣]{0,2}|-?", first[c].text) for c in vals):
            out.append(label_of(first, lab))
            for c in vals:
                if first[c].text:
                    out += item(names[c], first[c])
            return out
    if head:
        out.append(head)
    kinds = {c: col_kind(names[c], [x for x in uniq([r[c] for r in body])]) for c in vals}
    days = [c for c in vals if kinds[c] == "day"]
    schedule = len(days) == 1 and not any(kinds[c] == "num" for c in vals)
    known = set()
    if schedule and lab:
        for r in body:
            z = sided(r[lab[-1]], r[days[0]], None)
            known |= {a for a, _ in z} if z else set()
    before = last = None
    for r in body:
        cells = uniq(r)
        if len(cells) == 1 and len(cols) > 1 and not (lab and r[lab[0]].text and r[lab[-1]] is not r[cols[-1]]):
            out += folded(cells[0])                       # 줄 전체를 합친 칸
            before = r
            continue
        if not lab:
            line = " | ".join(c.text for c in uniq([r[c] for c in cols]))
            out += [line] if len(line) <= MAX_ROW else [x for c in cells for x in folded(c)]
            before = r
            continue
        name = label_of(r, lab, names if n else None)
        shown = lambda c: r[c].text and not (R_BLANK.match(r[c].text) and (R_NOTE_HEAD.match(key(names[c])) or kinds[c] in ("note", "long"))) and not (before and before[c] is r[c] and (kinds[c] in ("note", "long") or len(r[c].text) > 60))
        rest = [c for i, c in enumerate(vals) if shown(c) and not (i and r[c] is r[vals[i - 1]]) and not any(r[c] is r[x] for x in lab)]
        lone = len(vals) > 1 and len(rest) == 1 and sum(r[c] is r[rest[0]] for c in vals) > 1   # 여러 값 칸을 하나로 합쳤다
        before = r
        if schedule:
            d = days[0]
            z = sided(r[lab[-1]], r[d], known) if r[d].text else None
            if z:
                lead = label_of(r, lab[:-1])
                out += [(lead + " " + a).strip() + " : " + b for a, b in z]
            elif r[d].text and not (R_BLANK.match(r[d].text) and len(rest) > 1):
                out += item(name, r[d]) if name else [r[d].text]
            else:
                out.append(name + " :" if rest else name)
            for c in rest:
                if c != d and r[c] is not r[d]:
                    out += folded(r[c])
            continue
        main = [c for c in rest if kinds[c] not in ("note", "long") and not long_cell(r[c])]
        plain = not main and rest and rest[0] == vals[0] and not long_cell(r[rest[0]]) and not R_NOTE_HEAD.match(key(names[rest[0]]))
        if plain:                                         # '구분 | 내용 | 비고'에서 내용이 짧은 칸
            main = rest[:1]
        tail = [c for c in rest if c not in main]
        # 이름 칸 하나에 '1. … 2. …'처럼 줄마다 나뉜 값이 딸린 경우: 이름은 한 번만 적고 값을 그 아래에 줄로 적는다
        only = [c for c in vals if kinds[c] != "note"] or vals[:1]
        if name and len(only) == 1 and any(all(x[c] is r[c] for c in lab) for x in body if x is not r) and R_BULLET.match(r[only[0]].text):
            if not (last and all(last[c] is r[c] for c in lab)):
                out.append(name + " :")
            last = r
            for c in rest:
                out += folded(r[c])
            continue
        last = None
        if len(vals) == 1 or lone:
            out += item(name, r[rest[0]]) if rest else [name]
            continue
        if plain or len(main) == 1 and len([c for c in vals if kinds[c] != "note"]) == 1:
            line = bare(r[main[0]].text)                  # 값 열이 하나뿐이면 열 이름을 붙이지 않는다
        else:
            line = " / ".join(((names[c] + " ") if names[c] else "") + r[c].text for c in main)
        out.append(name + " : " + line if name and line else line or name + (" :" if tail and name else ""))
        for c in tail:
            if kinds[c] == "note" or not names[c] or len([v for v in vals if kinds[v] != "note"]) == 1:
                out += folded(r[c])
            else:
                lines = folded(r[c])
                mark = "○ " if lines[0].startswith("-") else "- "
                out += [mark + names[c] + " :"] + lines if long_cell(r[c]) else [mark + names[c] + " : " + r[c].text]
    return [x for x in out if x]

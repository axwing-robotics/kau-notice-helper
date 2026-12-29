# -*- coding: utf-8 -*-
"""공지 본문에서 신청기간·행사일시를 규칙으로 뽑는다. (서버 쪽 처리, 학교 공지 전용 규칙)

원칙
- 평가 질문이나 정답을 코드에 넣지 않는다. 입력은 공지 글 하나, 출력은 날짜 구조뿐이다.
- 글에 없는 날짜는 만들지 않는다. 연도가 없으면 게시일 기준으로 추정하고 year_inferred=True로 표시한다.
- 신청기간을 못 찾으면 period 목록이 비고, 화면은 "신청기간 확인 필요"로 나온다. 짐작하지 않는다.
- "지금 신청 가능한가"는 질문이 들어온 순간의 기준일로 비교한다(status_at). 추출 결과에 오늘 날짜는 박지 않는다.

출력 한 건(period)
  {role: apply|event|result|other, start: "YYYY-MM-DD"|None, end: "YYYY-MM-DD"|None,
   start_time: "HH:MM"|None, end_time: "HH:MM"|None, form: range|deadline|single|from|month,
   text: 근거 줄, label: 줄 앞 이름표, year_inferred: bool, src: body|attach|image}
"""
import re
import calendar
import datetime as dt

TRANS = str.maketrans({"ー": "~", "⁓": "~", "﹏": "~", "∼": "~", "〜": "~", "～": "~", "–": "-", "—": "-", "－": "-", "\u00a0": " ", "\u3000": " ",
                       "（": "(", "）": ")", "：": ":", "﻿": ""})
WD = "월화수목금토일"

# ---- 날짜 토큰 ----------------------------------------------------------------
NOT_DASHED = r"(?<![^)\s]-)"  # '(월)-7.19.(일)'처럼 요일 괄호 바로 뒤의 '-'는 범위 기호다. 그 밖의 '-' 뒤 숫자(전화번호·문서번호 조각)는 날짜의 시작이 아니다
P_FULL = r"(?<![\d])" + NOT_DASHED + r"(?P<y>20\d{2})\s*[.\-/년]\s*(?P<m>\d{1,2})\s*[.\-/월]\s*(?P<d>\d{1,2})(?!\d)\s*(?:일|\.)?"
P_FULL2 = r"(?<![\d])[\u2019\u2018'`]\s*(?P<yy>\d{2})\s*[.\-/년]\s*(?P<m6>\d{1,2})\s*[.\-/월]\s*(?P<d6>\d{1,2})(?!\d)\s*(?:일|\.)?"
P_YM = r"(?<![\d])" + NOT_DASHED + r"(?P<y2>20\d{2})\s*[.\-/년]\s*(?P<m2>\d{1,2})(?!\d)\s*(?:월|\.)?(?!\s*[.\-/]\s*\d)(?!\s*(?:학기|차|학년|회|기\b|주))"
P_MD_KO = r"(?<![\d.])(?P<m3>\d{1,2})\s*월\s*(?P<d3>\d{1,2})(?!\s*(?:주|째|번|개|명|회|차|학점|시간))\s*일?"
P_MD_DOT = r"(?<![\d./])" + NOT_DASHED + r"(?P<m4>\d{1,2})\s*[./]\s*(?P<d4>\d{1,2})\s*\.?(?![\d])"
P_DAY = r"(?<![\d.\-/월])(?P<d5>\d{1,2})\s*(?:일|\.)?\s*(?=\(\s*[월화수목금토일]\s*\))"
P_TIME = (r"(?P<ap>오전|오후)?\s*(?P<h>\d{1,2})\s*(?:시\s*(?P<mi>\d{1,2})\s*분?|:\s*(?P<mi2>\d{2})|시)(?!\s*간)"
          r"(?!\s*[.]\s*\d)")
P_MD_SP = r"(?:(?<=[~\u223c\uff5e])|(?<=[~\u223c\uff5e]\s))(?P<m7>\d{1,2})\s+(?P<d7>\d{1,2})\s*\.(?!\d)"  # "~ 3 19. (목)"처럼 월 뒤 점이 빠진 표기
P_YY_DOT = r"(?<![\d.\-/])(?P<yy2>2[5-8])\s*[./]\s*(?P<m8>\d{1,2})\s*[./]\s*(?P<d8>\d{1,2})(?!\d)\s*\.?"  # "26.9.1." 두 자리 연도(첫 숫자가 12보다 크므로 월·일과 헷갈리지 않음)
P_OP = r"(?P<op>~|부터|-(?=\s*(?:20\d{2}|\d{1,2}\s*[./월]|\d{1,2}\s*\()))"
P_DAY2 = r"(?:(?<=~)|(?<=~\s))(?P<d9>\d{1,2})\s*일(?!\s*[간째])"  # "12월 1일~5일"처럼 ~ 뒤에 일만 있는 끝 날짜
P_UNTIL = r"(?P<until>까지|마감)"
P_WD = r"\(\s*(?P<wd>[월화수목금토일])\s*\)"
TOK = re.compile("|".join(f"(?:{p})" for p in [P_YY_DOT, P_FULL, P_FULL2, P_YM, P_MD_KO, P_MD_SP, P_MD_DOT, P_DAY2, P_TIME, P_OP, P_UNTIL, P_WD, P_DAY]))

APPLY_RE = re.compile(r"(신청|접수|모집|지원|제출|등록|응모|납부|원서|예약|마감|기한|참가|참여|제안|공모|투표|선발|설문|응답)")
EVENT_RE = re.compile(r"(수업|강의|교육|활동|운영|연수|프로그램|행사|파견|실습|훈련|시험|일시(?!납|불|금|적)|일정|개최|점검|상담|보강|인정기간|개강|종강|방학|시상|설명회|특강|세미나|캠프|면접|발표회|전시|오리엔테이션|OT|기간 외|사용기간|이용기간|진행)")
RESULT_RE = re.compile(r"(합격자|결과\s*발표|결과\s*(?:안내|공지|공고)|발표일|발표\s*:|선발\s*결과|통보|안내일|명단)")
OPEN_END_RE = re.compile(r"(?:\s*\d{1,2}\s*(?::\d{2}|시(?:\s*\d{1,2}\s*분)?))?\s*(?:\(\s*[월화수목금토일]\s*\))?\s*(?:[~∼～\-]\s*(?:당해\s*연도|올해|금년|연중|상시|수시|예산|소진|선착순|별도|추후|충원)|[~∼～]\s*[^\d~]{0,30}?(?:마감\s*시|소진|선착순))")
TILDE_END_RE = re.compile(r"(?:\s*\d{1,2}\s*(?::\d{2}|시(?:\s*\d{1,2}\s*분)?))?\s*(?:\(\s*[월화수목금토일]\s*\))?\s*[~∼～]\s*(?:$|[:|]\s)")
ROLLING_RE = re.compile(r"(상시\s*(?:모집|접수|신청)|수시\s*(?:모집|접수|신청)|(?:수시|상시)로\s*(?:신청|접수|제출|지원|모집)|언제든지\s*(?:신청|접수|지원)|연중(?!\s*무휴)|예산\s*소진|마감\s*시까지|충원\s*시까지)")  # js/agent.js의 R_ROLL_TRUE와 같은 말만. 선착순 마감은 상시 접수가 아니다


def norm(s):
    s = (s or "").translate(TRANS)
    # "12.1.-12.5." "12/1-12/5"처럼 같은 줄에서 숫자 바로 뒤에 붙은 하이픈 범위를 ~로 바꾼다(')' 뒤 하이픈과 줄바꿈 건너뛰기는 제외: 라벨(…) - 날짜, 목록 줄을 잇는 오류 방지)
    s = re.sub(r"(?:(?<=\d\.)|(?<=\d일)|(?<=\d/\d)|(?<=\d/\d\d))[ \t]*-[ \t]*(?=(?:20\d{2}[ \t]*[.\-/년][ \t]*)?\d{1,2}[ \t]*[./월][ \t]*\d)", " ~ ", s)
    s = re.sub(r"[ \t]+", " ", s)
    return s


def _valid(y, m, d):
    try:
        return dt.date(y, m, d)
    except ValueError:
        return None


def _eom(y, m):
    return dt.date(y, m, calendar.monthrange(y, m)[1])


def _guess_year(m, d, base):
    """연도 없는 월일: 게시일 기준 앞뒤 1년 후보 중 게시일 30일 전 이후 가장 가까운 날."""
    best = None
    for y in (base.year, base.year + 1, base.year - 1):
        c = _valid(y, m, d)
        if c is None:
            continue
        if c >= base - dt.timedelta(days=45):
            if best is None or c < best:
                best = c
    if best is not None and (best - base).days > 200:
        return None
    return best


def _time(tok):
    h = int(tok["h"]); mi = int(tok["mi"] or tok["mi2"] or 0)
    ap = tok["ap"]
    if ap == "오후" and h < 12:
        h += 12
    if ap == "오전" and h == 12:
        h = 0
    if h == 24:
        return "23:59"
    if h > 24 or mi > 59:
        return None
    return "%02d:%02d" % (h, mi)


def _year_slip(d, w, base):
    """'2026. 1. 8.(금)'처럼 해가 바뀔 무렵 연도를 잘못 적은 날짜. 적힌 해로는 요일이 틀리고,
    한 해 뒤(또는 앞)로 보면 요일이 맞으면서 게시일과도 가까울 때만 그 해로 본다. 둘 중 하나라도 아니면 적힌 대로 둔다."""
    if WD[d.weekday()] == w:
        return None
    gap = (d - base).days
    for k, far in ((1, gap <= -180), (-1, gap >= 300)):
        c = _valid(d.year + k, d.month, d.day)
        if far and c and WD[c.weekday()] == w and -30 <= (c - base).days <= 200:
            return c
    return None


def _fix_year_slips(toks, base):
    """연도를 잘못 적은 날짜를 바로잡고, 적혀 있던 해를 slip 에 남긴다."""
    moved = {}
    dates = [(i, t) for i, t in enumerate(toks) if t["k"] == "date" and "d" in t]
    wd_of = {}
    for i, t in dates:
        nxt = toks[i + 1] if i + 1 < len(toks) else None
        if nxt is None or nxt["k"] != "wd" or nxt["pos"] - t["end"] > 2:
            continue
        wd_of[i] = nxt["w"]
        c = _year_slip(t["d"], nxt["w"], base)
        if c:
            moved[t["d"].year] = c.year
            t["slip"], t["d"] = t["d"].year, c
    if not moved:
        return
    for i, t in dates:  # 같은 줄에서 같은 해로 적었는데 요일이 없어 확인할 수 없던 날짜도 함께 옮긴다('2025.11.16 ~ 2025.11.27.(금)')
        if "slip" in t or i in wd_of or t["d"].year not in moved:
            continue
        c = _valid(moved[t["d"].year], t["d"].month, t["d"].day)
        if c and -60 <= (c - base).days <= 260:
            t["slip"], t["d"] = t["d"].year, c


def scan_line(line, base):
    """한 줄에서 날짜·시각 토큰을 순서대로 모아 구간·마감·단일 날짜로 묶는다."""
    toks = []
    for m in TOK.finditer(line):
        g = m.groupdict()
        pos = m.start()
        if g["y"]:
            d = _valid(int(g["y"]), int(g["m"]), int(g["d"]))
            if d:
                toks.append({"k": "date", "d": d, "inf": False, "pos": pos, "end": m.end(), "prec": "day"})
        elif g.get("yy2"):
            d = _valid(2000 + int(g["yy2"]), int(g["m8"]), int(g["d8"]))
            if d:
                toks.append({"k": "date", "d": d, "inf": False, "pos": pos, "end": m.end(), "prec": "day"})
        elif g.get("m7"):
            mo, da = int(g["m7"]), int(g["d7"])
            if 1 <= mo <= 12 and 1 <= da <= 31:
                toks.append({"k": "date", "md": (mo, da), "pos": pos, "end": m.end(), "prec": "day", "ko": True})
        elif g.get("yy"):
            d = _valid(2000 + int(g["yy"]), int(g["m6"]), int(g["d6"]))
            if d:
                toks.append({"k": "date", "d": d, "inf": False, "pos": pos, "end": m.end(), "prec": "day"})
        elif g["y2"]:
            y, mo = int(g["y2"]), int(g["m2"])
            _tx = line[pos:m.end()]
            if "-" in _tx and "월" not in _tx and not _tx.rstrip().endswith("."):
                continue  # '2022-2 영어학력평가'의 학기 표기는 연월이 아니다
            if 1 <= mo <= 12:
                toks.append({"k": "month", "d": dt.date(y, mo, 1), "inf": False, "pos": pos, "end": m.end(), "prec": "month"})
        elif g["m3"]:
            mo, da = int(g["m3"]), int(g["d3"])
            if 1 <= mo <= 12 and 1 <= da <= 31:
                toks.append({"k": "date", "md": (mo, da), "pos": pos, "end": m.end(), "prec": "day", "ko": True})
        elif g["m4"]:
            mo, da = int(g["m4"]), int(g["d4"])
            if "/" in m.group() and mo < da <= 6 and (re.search(r"(?:수업일수|수업일|수업|일수|학기|정원|등록금|수업료|수강료|총점|의)\s*$", line[:pos]) or re.match(r"\s*(?:선(?![가-힣])|경과)", line[m.end():])):
                continue  # '수업일수 1/3 경과 전'
            if 1 <= mo <= 12 and 1 <= da <= 31:
                toks.append({"k": "date", "md": (mo, da), "pos": pos, "end": m.end(), "prec": "day", "ko": False,
                             "dots": line[pos:m.end()].count(".") + line[pos:m.end()].count("/")})
        elif g["d5"]:
            da = int(g["d5"])
            if 1 <= da <= 31:
                toks.append({"k": "dayonly", "da": da, "pos": pos, "end": m.end()})
        elif g.get("d9"):
            da = int(g["d9"])
            if 1 <= da <= 31:
                toks.append({"k": "dayonly", "da": da, "pos": pos, "end": m.end()})
        elif g["h"]:
            t = _time(g)
            if t:
                toks.append({"k": "time", "t": t, "pos": pos, "end": m.end()})
        elif g["op"]:
            toks.append({"k": "op", "v": g["op"], "pos": pos, "end": m.end()})
        elif g["until"]:
            toks.append({"k": "until", "v": g["until"], "pos": pos, "end": m.end()})
        elif g["wd"]:
            toks.append({"k": "wd", "w": g["wd"], "pos": pos, "end": m.end()})
    # 연도 없는 MD 토큰 검증: 월 글자 있음 / 요일 괄호 뒤따름 / 점 두 개 / 범위 이웃
    out = []
    for i, t in enumerate(toks):
        if t["k"] == "date" and "md" in t:
            nxt = toks[i + 1] if i + 1 < len(toks) else None
            prv = toks[i - 1] if i > 0 else None
            has_wd = nxt is not None and nxt["k"] == "wd" and nxt["pos"] - t["end"] <= 2
            near_op = (nxt is not None and nxt["k"] == "op" and nxt["pos"] - t["end"] <= 3) or \
                      (prv is not None and prv["k"] == "op" and t["pos"] - prv["end"] <= 3)
            if not near_op:  # '5/21 10:00 ~ 5/22 17:00'처럼 날짜 뒤에 시각이 끼어 있는 범위
                jj = i + 1
                while jj < len(toks) and toks[jj]["k"] in ("time", "wd"):
                    jj += 1
                if jj > i + 1 and jj < len(toks) and toks[jj]["k"] == "op" and toks[jj]["pos"] - toks[jj - 1]["end"] <= 3:
                    near_op = True
            near_until = nxt is not None and nxt["k"] == "until" and nxt["pos"] - t["end"] <= 1  # '(11.25까지)'
            if not (t.get("ko") or has_wd or t.get("dots", 0) >= 2 or near_op or near_until):
                continue
        out.append(t)
    toks = out
    _fix_year_slips(toks, base)
    # 연도 채우기
    last_year = None
    last_inf = False
    for t in toks:
        if t["k"] == "date" and "d" in t:
            last_year = t["d"].year
            last_inf = False
        elif t["k"] == "date" and "md" in t:
            mo, da = t["md"]
            if last_year:
                d = _valid(last_year, mo, da)
                # 앞 날짜보다 이르면 해가 넘어간 것(12월 -> 1월)
                prev = [x for x in toks if x is not t and x["k"] == "date" and "d" in x and x["pos"] < t["pos"]]
                if prev and d and d < prev[-1]["d"] and (prev[-1]["d"] - d).days > (240 if " / " in line[prev[-1]["end"]:t["pos"]] else 120):
                    d = _valid(last_year + 1, mo, da)
                t["d"] = d
                t["inf"] = last_inf or False
            else:
                t["d"] = _guess_year(mo, da, base)
                t["inf"] = True
                if t["d"]:
                    last_year = t["d"].year
                    last_inf = True
            if t["d"] is None:
                t["bad"] = True
        elif t["k"] == "dayonly":
            prev = [x for x in toks if x["k"] in ("date", "month") and x["pos"] < t["pos"] and x.get("d")]
            if prev:
                p = prev[-1]["d"]
                d = _valid(p.year, p.month, t["da"])
                if d and d < p:  # 다음 달
                    ny, nm = (p.year + (p.month // 12), p.month % 12 + 1)
                    d = _valid(ny, nm, t["da"])
                t["d"] = d
                t["inf"] = prev[-1].get("inf", False)
    toks = [t for t in toks if not t.get("bad") and (t["k"] not in ("date", "dayonly") or t.get("d"))]
    return toks


def _group(toks, line):
    """토큰열을 항목(구간, 마감, 단일, 시작)으로 묶는다."""
    items = []
    pts = [t for t in toks if t["k"] in ("date", "month", "dayonly") and t.get("d")]
    used = set()
    i = 0
    n = len(toks)

    def times_after(idx, limit_pos):
        res = []
        j = idx + 1
        while j < n and toks[j]["k"] in ("time", "wd", "until"):
            if toks[j]["k"] == "time":
                res.append(toks[j]["t"])
            if toks[j]["k"] == "until":
                break
            j += 1
        return res

    idx = 0
    while idx < n:
        t = toks[idx]
        if t["k"] in ("date", "month", "dayonly") and t.get("d"):
            # 오른쪽으로 시각·요일 흡수
            j = idx + 1
            ts1 = []
            while j < n and toks[j]["k"] in ("wd", "time"):
                if toks[j]["k"] == "time":
                    ts1.append(toks[j]["t"])
                j += 1
            # 앞에 "~"가 붙은 날짜는 그 자체가 마감이다("~5/26 18:00 ■ 연장: ~5/28 11:00"를 한 구간으로 잇지 않는다)
            prev_tilde = idx > 0 and toks[idx - 1]["k"] == "op" and toks[idx - 1]["v"] == "~" and not re.search(r"[가-힣]", re.sub(r"\d{2,4}\s*년|오전|오후", "", line[toks[idx - 1]["end"]:t["pos"]]))
            # 범위 연산자?
            if (not prev_tilde) and j < n and toks[j]["k"] == "op" and toks[j]["v"] in ("~", "-") and j + 1 < n:
                k2 = j + 1
                ts_mid = []
                while k2 < n and toks[k2]["k"] in ("time",):
                    ts_mid.append(toks[k2]["t"]); k2 += 1
                if k2 < n and toks[k2]["k"] in ("date", "month", "dayonly") and toks[k2].get("d"):
                    e = toks[k2]
                    k3 = k2 + 1
                    ts2 = []
                    until = False
                    while k3 < n and toks[k3]["k"] in ("wd", "time", "until"):
                        if toks[k3]["k"] == "time":
                            ts2.append(toks[k3]["t"])
                        if toks[k3]["k"] == "until":
                            until = True
                        k3 += 1
                        # "~ 05. 10.(월) 09:00 ~ 16:00" : 날짜 구간 뒤에 오는 '매일 09:00~16:00' 시간 창. 끝 시각은 16:00이다
                        if (len(ts2) == 1 and k3 + 1 < n and toks[k3]["k"] == "op" and toks[k3]["v"] == "~" and toks[k3 + 1]["k"] == "time"):
                            ts1 = ts1 or [ts2[0]]
                            ts2 = [toks[k3 + 1]["t"]]
                            k3 += 2
                    items.append({"start": t, "end": e, "st": ts1[0] if ts1 else None,
                                  "et": (ts2[-1] if ts2 else None), "form": "range", "pos": t["pos"], "stop": toks[k3 - 1]["end"] if k3 > k2 + 1 else e["end"],
                                  "until": until})
                    idx = k3
                    continue
                if ts_mid and not (k2 < n and toks[k2]["k"] in ("date", "month", "dayonly")):
                    # "2026.10.19.(월) 10:00 ~ 16:00" 같은 하루 안의 시간 범위
                    items.append({"start": t, "end": t, "st": ts1[0] if ts1 else None, "et": ts_mid[-1], "form": "single",
                                  "pos": t["pos"], "stop": toks[k2 - 1]["end"], "until": False})
                    idx = k2
                    continue
                # "~ 12.20." 앞에 시작이 없는 "~"는 아래에서 마감으로 처리
            if j < n and toks[j]["k"] == "op" and toks[j]["v"] == "부터":
                # 'A부터 B까지'는 한 구간이다(바로 뒤에 날짜와 '까지'가 붙어 있을 때만 잇는다)
                k2 = j + 1
                ts_mid = []
                if k2 < n and toks[k2]["k"] == "op" and toks[k2]["v"] == "~" and toks[k2]["pos"] - toks[j]["end"] <= 2:
                    k2 += 1
                while k2 < n and toks[k2]["k"] == "time":
                    ts_mid.append(toks[k2]["t"]); k2 += 1
                if (k2 < n and toks[k2]["k"] in ("date", "month", "dayonly") and toks[k2].get("d") and toks[k2]["pos"] - toks[j]["end"] <= 8):
                    k3 = k2 + 1
                    ts2 = []
                    until = False
                    while k3 < n and toks[k3]["k"] in ("wd", "time", "until"):
                        if toks[k3]["k"] == "time":
                            ts2.append(toks[k3]["t"])
                        if toks[k3]["k"] == "until":
                            until = True
                        k3 += 1
                    if until:
                        items.append({"start": t, "end": toks[k2], "st": ts1[0] if ts1 else None, "et": ts2[-1] if ts2 else None, "form": "range",
                                      "pos": t["pos"], "stop": toks[k3 - 1]["end"], "until": True})
                        idx = k3
                        continue
                items.append({"start": t, "end": None, "st": ts1[0] if ts1 else None, "et": None, "form": "from", "pos": t["pos"],
                              "stop": toks[j]["end"], "until": False})
                idx = j + 1
                continue
            # 앞에 "~"가 붙은 단독 날짜는 마감
            prev_op = idx > 0 and toks[idx - 1]["k"] == "op" and toks[idx - 1]["v"] == "~" and not re.search(r"[가-힣]", re.sub(r"\d{2,4}\s*년|오전|오후", "", line[toks[idx - 1]["end"]:t["pos"]]))
            has_until = j < n and toks[j]["k"] == "until"
            if prev_op or has_until:
                items.append({"start": None, "end": t, "st": None, "et": ts1[-1] if ts1 else None, "form": "deadline", "pos": t["pos"],
                              "stop": toks[j]["end"] if has_until else t["end"], "until": True})
                idx = j + 1 if has_until else j
                continue
            # 날짜 + 시각 범위 (10:00~16:00)
            if len(ts1) >= 2:
                items.append({"start": t, "end": t, "st": ts1[0], "et": ts1[-1], "form": "single", "pos": t["pos"], "stop": t["end"], "until": False})
            else:
                items.append({"start": t, "end": t, "st": ts1[0] if ts1 else None, "et": None, "form": "single", "pos": t["pos"], "stop": t["end"], "until": False})
            idx = j
            continue
        idx += 1
    return items


def _role(label, line):
    lab = label or ""
    la = lab.strip()
    if re.search(r"(취소만|취소\s*가능|불가능)", line) and not re.search(r"(신청|접수)\s*(기간|기한)", la.replace(" ", "")):
        return "other"  # '1/4선까지 취소만 가능함' 같은 취소 안내는 신청 마감이 아니다
    if re.search(r"불가", la) and not re.search(r"(신청|접수)\s*(기간|기한)", la.replace(" ", "")) and not re.search(r"불가피", la):
        return "other"  # '수강신청 및 변경 불가: 3. 10.'처럼 이름표에 불가가 있으면 신청 구간이 아니다(신청기간 이름표 제외)
    if re.search(r"명단\s*(?:을\s*)?(?:제출|취합)", la) or re.match(r"^(?:\d\s*차\s*)?폐강", la) or re.search(r"(?:신청|접수)\s*준비$", la):
        return "other"
    if re.search(r"(?:신청|접수)\s*(?:내역\s*)?(?:확인|조회)$", la):
        return "other"  # '수강신청 확인 : 11. 25.부터 확인 가능'
    if re.search(r"(?:추첨|추가\s*발표|발표\s*예정)\s*(?:예정)?\s*(?:일정|일시|일자|일|시기)?$", la):
        return "result"  # '추첨예정일', '추가 발표 예정 일정'
    if re.search(r"(?:수업\s*(?:개시|일수)|개강|개시일?)\D{0,6}(?:\d/\d.{0,14})?(?:전|후|이전|이후|이내|경과)$|^수업\s*\d/\d.*(?:전|후|이전|이후|이내|경과)$", la):
        return "other"  # '수업일수 1/5 이전', '개강일 이전'은 돌려받는 금액이 갈리는 때다
    if RESULT_RE.search(la):
        return "result"
    if not re.search(r"접수(?!작)", la) and re.search(r"(?:신청자|지원자|응모자|선정자|접수작|응모작|신청서|제안서|지원서)[가-힣\d\s]{0,12}(?:심사|심의|평가|면접|발표|통보)\s*(?:기간|일정|일시|일)?\s*(?:\([^)]*\))?$", la):
        return "result"  # '신청자 융자대상 심사', '선정자 발표'는 신청을 받은 뒤의 단계다
    if re.search(r"(질의|문의|질문)\s*(접수|응답|등록|기간|기한)", la) and not re.search(r"(신청|모집|원서)", la):
        return "other"  # '질의 접수 : 10.20 ~ 10.23'은 물어볼 수 있는 기간이지 신청 기간이 아니다
    if re.search(r"(수강료|수업료|등록금|학비)\s*납부", la) and not re.search(r"(신청|접수)\s*(기간|기한)", la):
        return "other"  # 계절학기 '수강료 납부기간'은 수강신청 기간이 아니다
    if re.search(r"(반환|환불)\s*(기준|금액|비율|규정|사유)|등록금\s*처리", la + " " + re.split(r"[:：]", line, maxsplit=1)[0][:60]) and not re.search(r"(신청|접수)\s*(기간|기한)", la):
        return "other"  # '등록금 반환 기준(개시일 전일까지) : ~ 8. 31.'은 돌려받는 금액이 갈리는 날이지 신청 기간이 아니다
    if re.search(r"(오픈|활성화|배너)", la) and not re.search(r"(기간|기한)", la):
        return "other"  # '수강신청페이지 오픈'은 시스템 열림 안내
    if re.search(r"비고\s*$", la):
        return "other"  # '신청방법 비고 : 수업일수 4주선(3월 29일)까지 인터넷 신청 가능'은 방법에 딸린 조건이지 신청 기간이 아니다
    if re.search(r"(내역\s*검토|결과\s*확인|승인\s*확인|확정)", la) and not re.search(r"(신청|접수)\s*(기간|기한)", la):
        return "result"
    if re.search(r"(변경|추가|재)\s*가능\s*(기간|기한|일시)|수강\s*(?:신청\s*)?(?:변경|정정)\s*(?:기간|기한|일정)", la):
        return "apply"  # '변경 가능 기간'(수강신청 변경·추가신청이 가능한 기간)
    if re.search(r"수요\s*조사", la) and not re.search(r"(결과|발표)", la):
        return "apply"  # '참여자 수요조사 기간'
    # 이름표에 신청 계열 단어가 있으면 신청(교육 신청기간처럼 행사 단어와 섞여도 신청 우선). '학생지원팀' 같은 부서명 속 '지원'은 뺀다
    if re.search(r"(모집|입학|채용|사업|유학|취업|지원)\s*설명회", la) and not re.search(r"(신청|접수|예약|등록)", la):
        return "event"  # '모집 설명회'는 모집 기간이 아니라 여는 날이다
    if re.search(r"명단\s*(?:을\s*)?(?:제출|등록|입력|취합)|(?:정보|수납|성적|학적|마일리지|계좌|내역)\s*(?:정보\s*)?(?:등록|입력)", la) and not re.search(r"(신청|접수|모집)", la):
        return "other"  # 뽑힌 뒤에 내는 참여자 명단이나 학교가 하는 정보 등록
    la_k = re.sub(r"지원\s*(팀|실|센터|처|과|단|부)", "", la)
    # 낱말만 같은 것들: '공모전 공고'의 공모, '등록금 대출'의 등록, '지원자 중 15팀 선발'의 지원, '기업별 1회 지원'의 지원
    la_k = re.sub(r"공모전(?!\s*(?:기간|일정|기한|마감|신청|접수|참가|참여|응모|지원|모집|제출))", "", la_k)
    la_k = re.sub(r"등록금(?!\s*(?:납부|고지|신청))|분할\s*등록", "", la_k)
    la_k = re.sub(r"(?:지원|신청|응모|접수)자(?!\s*(?:모집|접수|등록))|(?:접수|응모|신청|지원|제출)작(?=\s*(?:심사|평가|발표|선정))", "", la_k)
    la_k = re.sub(r"(?:컨설팅|멘토링|교육비?|상담|비용|경비|장비|\d\s*회|\))\s*지원$", "", la_k)
    la_k = re.sub(r"지원\s*(조건|자격|대상|서류)", "", la_k) if not re.search(r"(기간|기한|일정|마감)", la_k) else la_k  # '지원자격·지원대상' 같은 조건 이름표 속 '지원'은 신청 신호가 아니다
    if re.search(r"(신청|접수|모집|지원|제출|등록|응모|납부|원서|예약|마감|기한|투표|제안|공모|설문|응답)", la_k):
        if not re.search(r"(신청|접수|모집|제출|등록|납부|원서|예약|마감|기한)", la_k):
            # 이름표의 신청 계열 낱말이 '공모전·지원사업·응모작' 같은 이름 속에만 있을 때: 행사 이름이나 심사 단계면 신청 구간이 아니다
            if re.search(r"(설명회|간담회|오리엔테이션|워크숍|워크샵|시상식|리허설|발대식|수료식)", la):
                return "event"  # '공모전 참가 예정자 설명회 실시'
            if re.search(r"심사\s*(기간|일정|일시|일)?$", la):
                return "result"  # '응모작 심사'
        # "모집 일정" "신청 일시" 등도 신청
        return "apply"
    if EVENT_RE.search(la):
        return "event"
    if re.search(r"(참가|참여)", la):
        # '참가팀 선발 공지', '참가팀 O.T 실시'처럼 참가자를 뽑은 뒤의 단계는 신청 구간이 아니다
        if re.search(r"(선발|선정|확정|심사|평가|발표|공지|통보)", la):
            return "result"
        if re.search(r"(O\.?T|오티|오리엔테이션|워크숍|워크샵|멘토링|점검|수행|실시)", la, re.I):
            return "event"
        return "apply"
    # 이름표가 없으면 줄 전체의 단어로
    line_k = re.sub(r"지원\s*(팀|실|센터|처|과|단|부)", "", line)  # 이름표가 없는 줄에서도 부서명 속 '지원'은 뺀다
    if re.search(r"(까지|마감)", line_k) and re.search(r"(신청|접수|제출|지원|등록|모집|응모)", line_k):
        return "apply"
    if EVENT_RE.search(line):
        return "event"
    return "other"


LABEL_PREFIX_RE = re.compile(
    r"^(?:"
    r"[\s\-\*○●◦▶▷■□◆◇※ㅇ❍·•ㆍ▫▪☞①-⑳]+"
    r"|\(\s*(?:\d{1,2}|[가나다라마바사아자차카타파하])\s*\)"
    r"|(?:\d{1,2}|[가나다라마바사아자차카타파하])\s*[.)]"
    r"|(?!(?:20\d{2}(?:\s*(?:학년도|년)|-[12]학기|\s+[가-힣])|2[2-9]-[12]학기|[1-9]\d?\s*(?:차|회|기|순위|단계|조|군|지망|학년|학기|번째|일차|주차|교시|인실)(?!\s*[.)])|\d{1,2}\s*(?:월\s*\d|/\s*\d)))\d+"
    r"|[.)]+(?=\s|$|[가-힣\d])"
    r"|\((?=[^)]*$)"
    r")+"
)


LEAD_DATES_RE = re.compile(r"^(?:\(\s*[월화수목금토일]\s*\)|\d+\s*(?:시|분|일|월|년)(?![가-힣])|까지|부터|[\d\s.:~\-/,)\[\]])+(?=[가-힣A-Za-z]{2})")
TRAIL_DATES_RE = re.compile(r"(?:\(\s*[월화수목금토일]\s*\)|\d+\s*(?:시|분|일|월|년)(?![가-힣])|(?:오전|오후)(?=\s*\d)|[\d\s.:~\-/,(])+$")


def _colons(line, pos):
    """pos 앞에서 이름표와 값을 가르는 쌍점의 자리들. '10:00'과 'https://'의 쌍점, 줄 맨 앞의 쌍점은 아니다"""
    first = re.search(r"[가-힣A-Za-z0-9]", line)
    return [i for i, ch in enumerate(line[:pos]) if ch in ":：" and first and i > first.start() and line[i + 1:i + 3] != "//" and not (line[i - 1].isdigit() and line[i + 1:i + 2].isdigit())]


def _last_words(s, n=24):
    """뒤에서 n자. 잘린 첫 낱말은 버린다"""
    t = s[-n:]
    return t[t.index(" ") + 1:] if len(s) > n and s[-n - 1] != " " and " " in t[:9] else t


def _label_of(line, pos):
    cut = _colons(line, pos)
    if cut:
        a = cut[-2] + 1 if len(cut) > 1 else 0
        lab = LEAD_DATES_RE.sub("", line[a:cut[-1]]) if a else line[:cut[-1]]
        lab = lab if not a and len(lab.strip()) <= 30 else _last_words(lab, 28)
    else:
        lab = line[:pos]
        if " | " in lab:
            lab = next((c for c in reversed([x.strip() for x in lab.split(" | ")]) if re.search(r"[가-힣A-Za-z0-9]", c)), "")
        short = TRAIL_DATES_RE.sub("", lab)
        lab = _last_words(short if re.search(r"[가-힣A-Za-z]{2}", short) else lab)
    inner = re.search(r"\(\s*([^()]{2,24})$", lab)
    if inner and COL_WHEN_RE.search(inner.group(1)) and not re.match(r"(?:서류\s*)?제출", inner.group(1)):
        lab = inner.group(1)                          # '버튼을 눌러 신청하기 (신청 기간: ~2/17'
    lab = LABEL_PREFIX_RE.sub("", lab.lstrip(" :：")).strip().lstrip("~").strip()
    lab = re.sub(r"\s*(?<![A-Za-z])(?:new|update)(?![A-Za-z])\s*", " ", lab, flags=re.I).strip()      # 바뀐 줄에 붙이는 표시
    if lab.startswith("(") and lab.endswith(")") and len(lab) > 2 and "(" not in lab[1:-1]:
        lab = LABEL_PREFIX_RE.sub("", lab[1:-1]).strip()
    return lab


# 표에서 옮겨 온 줄 '상담집중실시기간 : 학생신청기간 7. 29. ~ 8. 4. / 교수승인기간 7. 29. ~ 8. 5.'의 열 이름이 날짜의 뜻을 말하는 경우
COL_WHEN_RE = re.compile(r"(기간|기한|일시(?!납|불|금)|일정|일자|날짜|시기|마감|발표|접수|모집|신청|제출|납부|시작|종료|심사|면접|승인|개강|종강|예정일)")


def _column_of(line, pos, names):
    """이 날짜가 든 조각의 (행 이름, 열 이름). 표의 머리글에 있던 이름으로 시작하는 조각만 본다"""
    cut = _colons(line, pos)
    if not cut or not names:
        return None
    piece = re.sub(r"\s+", "", line[cut[-1] + 1:pos].rsplit(" / ", 1)[-1])
    got = max((n for n in names if n and piece.startswith(re.sub(r"\s+", "", n))), key=len, default=None)
    row = LABEL_PREFIX_RE.sub("", line[:cut[-1]]).strip()
    return (row, got.strip()) if got and row and len(row) <= 60 else None


AFTER_LABEL = re.compile(r"^\s*(?:\(\s*[월화수목금토일]\s*\))?\s*(?:까지|부터)?\s*(?:\([^)]{1,8}\))?\s*[:：]\s*((?:(?! / )[^:：|(\d]){2,30})")
WHEN_ROW = re.compile(r"^(?:(?:운영|진행|실시|활동|교육|행사|개최|시행)\s*)?(?:기간|일시|일정|일자|날짜|시기)$")
OTHER_ACT_RE = re.compile(r"(발표|심사|선정|통보|개강|종강|열람|조회|확인|공지|오픈|납부|환불|취소|시험|수업|교육|행사|개최|시상|면접|추첨|배정|입사|입주|지급|오리엔테이션)")
HEAD_STRIP = re.compile(r"^[\s\-\*○●◦▶▷■□◆◇※ㅇ❍·•ㆍ▫▪☞]*(?:\d{1,2}\s*[.)]\s*|[가-하]\s*[.)]\s*|[①-⑩]\s*|\(\d{1,2}\)\s*)?\s*")
HEAD_APPLY = re.compile(r"(신청|접수|모집|응모|공모|지원|제출|수요\s*조사|설문\s*조사|설문|조사|투표|예약)\s*(?:기간|기한|일정|마감|방법|안내|공고)?\s*(?:\([^)]*\))?\s*[:：]?\s*$")


def _heading_label(h):
    """날짜 없는 짧은 줄이 '신청·접수·모집·제출·수요조사' 같은 말로 끝나면 소제목으로 본다. 아니면 None."""
    s = HEAD_STRIP.sub("", (h or "").strip()).strip(" :：")
    if not (2 <= len(s) <= 30) or re.search(r"[.다요함음니]\s*$", s) or re.search(r"\d{1,2}\s*[./월]\s*\d", s):
        return None
    return s if HEAD_APPLY.search(s) else None


GENERIC_LABEL = re.compile(r"^(?:[,\d]*(?:순위|차|회|기|조|군|지망)(?:\(.*\))?|(?:기간|기한|일시|일자|날짜|시간|변경\s*일정|변경\s*후|연장\s*일정|연장\s*기간|연장|변경|정정|조정|~)?)$")
ENUM_LABEL = re.compile(r"^(?:[가-힣A-Za-z]{0,6}\d{1,2}(?:차|회|기|회차|단계|학기|부|조|주차|라운드)?|(?:상|하)반기|전기|후기|[1-4]분기)$")
OLD_RE = re.compile(r"(기존|변경\s*전|종전|당초)")
NEW_RE = re.compile(r"(변경\s*후|변경\s*일정|변경|연장|정정|조정|수정|신규)")
TITLE_APPLY_RE = re.compile(r"(신청|접수|모집|지원|제출|등록|응모|공모|참가|선발|예약)")


# ---- 공지 문서 구조 규칙(변경 전·후 표, '~까지 … 신청', 날짜 뒤 '접수 마감' 설명) ----
COL_OLD_RE = re.compile(r"^(?:변경\s*전|기존|종전|당초)(?:\s*(?:일정|기간|내용))?$")
COL_NEW_RE = re.compile(r"^(?:변경\s*후|변경|연장|정정|수정|조정)(?:\s*(?:일정|기간|내용))?$")
# '11.30(월) 까지 연구실 사전예약 후 방문', '12월 17일 23:45분까지 신청', '~까지 접수'처럼 '까지' 바로 뒤에 짧은 말을 건너 신청 행위가 오는 글(마감 날짜 뒤의 행위 말)
UNTIL_ACT_RE = re.compile(r"^\s*(?:[,)\]]\s*)?(?P<gap>[가-힣A-Za-z\[\]·\s]{0,14}?)(?P<pre>사전\s*)?(?P<act>신청|접수|예약|제출)(?!\s*(?:취소|변경|철회|포기|불가|마감\s*후|결과|내역|받았|받은|받아\s*왔|했|하였|하신|하셨|완료|마친))")
UNTIL_GAP_BAD = re.compile(r"(수강|납부|취소|환불|변경|정정|발표|결과|심사|불가|이의|등록)")
STRONG_APPLY_LABEL = re.compile(r"(신청|접수|모집|공모|지원|응모|제출)\s*(대상\s*및\s*)?(기간|기한|일정|마감)|(에서|으로|로)\s*(신청|접수|제출)\s*$")
STRONG_EXTRA_LABEL = re.compile(r"(조사|설문|응답|실시)\s*(기간|기한|일정)")
WEAK_APPLY_LABEL = re.compile(r"(수강|납부|변경|취소|결과|발표|심사|면접|최종|본선|결선|진출|산출물|연구계획서|보고서|활동|운영|교육|실습|연수|합격|등록금|환불)")
# 날짜 칸 다음 줄(설명 칸)이 '경진대회 신청서 접수 마감'처럼 그 날짜가 마감임을 말하는 경우
NEXT_DEADLINE_RE = re.compile(r"^[^\d\n]{0,24}?(?:신청서?|접수|제출|모집|응모|지원서?)\s*(?:서류\s*)?(?:접수\s*)?마감\s*[.)]?$")
SAME_DEADLINE_RE = re.compile(r"^\s*[)\]]?\s*[-:·,]?\s*[^\d\n]{0,16}?(?:신청서?|접수|제출|모집|응모|지원서?)\s*(?:서류\s*)?(?:접수\s*)?마감(?!\s*(?:후|이후|된|되))")


def _norm_apply_label(pre, act, form):
    """'~까지 신청' 유형에서 줄 앞 이름표가 신청 이름표가 아닐 때 쓰는 이름표(예: '신청 마감', '사전 예약 신청 기간')."""
    a = "예약 신청" if act == "예약" else act
    p = "사전 " if pre else ""
    return "%s%s %s" % (p, a, "기간" if form == "range" else "마감")


ARROW_ONLY = re.compile(r"^[\s→←↔↓↑⇒⇨➜➔➡⬇▶▷▼▽>]+$")
MOVE_ARROW = re.compile(r"→|⇒|⇨|➜|➔|➡|->|=>")
MOVE_LEFT = re.compile(r"^(?:[\s.,]|\(\s*(?:[월화수목금토일](?:요일)?|약?\s*\d+\s*(?:주|일|개월|시간|박)[^()]{0,6})\s*\)|\d{1,2}\s*:\s*\d{2}|까지)*$")
MOVE_RIGHT = re.compile(r"^(?:[\s‘'’\"“~]|변경\s*후?)*$")


def _moved(items, pc):
    """'시상식 : 3. 11.(목) → 3. 18.(목)'처럼 두 날짜가 화살표로 바로 이어지면 앞은 고치기 전 날짜다. 뒤의 날짜만 남긴다.
    '5. 5.(화) 어린이날 → 6. 18.(목)'처럼 사이에 다른 말이 있거나 화살표가 여럿이면(차례를 적은 줄) 그대로 둔다"""
    ar = [m.span() for m in MOVE_ARROW.finditer(pc)]
    if len(ar) != 1:
        return items
    a, b = ar[0]
    left = [it for it in items if isinstance(it.get("stop"), int) and it["stop"] <= a]
    right = [it for it in items if it["pos"] >= b]
    if not left or not right:
        return items
    old, new = left[-1], right[0]
    if not MOVE_LEFT.match(pc[old["stop"]:a]) or not MOVE_RIGHT.match(pc[b:new["pos"]]):
        return items
    day = lambda it: (it["end"] or it["start"] or {}).get("d")
    rest = [it for it in items if it is not old and it is not new]
    if pc[:a].count("(") > pc[:a].count(")") and any(day(it) == day(new) for it in left[:-1]):
        return rest  # '~ 7. 25.(7. 4. → 7. 25. 기간 연장)': 바뀐 날짜를 이미 앞에 적은 줄의 덧붙임이다
    if old["form"] == "range" and new["form"] in ("single", "deadline") and day(new) and old["start"]["d"] <= day(new):
        new = dict(old, end=new["end"] or new["start"], et=new["et"] or (new["st"] if new["form"] == "single" else None), stop=new["stop"])  # '1. 5. ~ 1. 12. → 1. 19.': 끝만 늦췄다
    return sorted(rest + [new], key=lambda it: it["pos"])


def _prep_lines(text):
    """표가 줄 단위로 풀린 경우 '2026. 8. 27(목) 10:00' 다음 줄의 '~ 8. 28(금)'을 앞 줄에 붙인다."""
    raw = [l.strip() for l in text.split("\n")]
    out = []
    for l in raw:
        if not l:
            continue
        if ARROW_ONLY.match(l):
            continue  # '1차 접수기간 → 2차 접수기간'처럼 표의 화살표만 있는 줄은 이름표·값 줄의 짝을 깨므로 버린다
        if out and l.startswith("~") and re.search(r"\d", out[-1]) and not re.search(r"~", out[-1]):
            out[-1] = out[-1] + " " + l
        elif out and re.search(r"[~\u223c\uff5e]\s*$", out[-1]) and re.match(r"^\(?\s*(?:20\d{2}\s*[.\-/년]|\d{1,2}\s*[./월]\s*\d)", l) and len(out[-1]) <= 60:
            out[-1] = out[-1] + " " + l  # '2023.5.31.(화)~' 줄 끝에서 끊긴 구간의 끝 날짜가 다음 줄에 있는 표
        elif out and re.match(r"^\(?\s*[월화수목금토일]\s*\)?\s*$", l):
            out[-1] = out[-1] + " " + l
        else:
            out.append(l)
    return out


_CT_HEAD0 = re.compile(r"^(?:구분|항목|내용|일정|단계|절차|구분\s*/\s*일정)$")
_CT_SAME = re.compile(r"^(?:변경\s*없음|변동\s*없음|동일|좌동|상동|해당\s*없음|미정|[-–])$")
_CT_DATE = re.compile(r"^[~∼～'’]?\s*(?:20\d{2}\s*[.\-/년]\s*\d|\d{1,2}\s*[./월]\s*\d)")


def _change_table(lines):
    """'구분 / 변경 전 / 변경 후' 머리글 다음에 '이름표, 바뀌기 전 값, 바뀐 뒤 값'이 석 줄씩 이어지는 풀린 표를
    '이름표 | 바뀌기 전 값 | 바뀐 뒤 값' 한 줄로 되돌린다(뒤 단계의 변경 전·후 칸 읽기가 그대로 쓰인다)."""
    out, i, n = [], 0, len(lines)
    sq = lambda x: re.sub(r"\s+", "", x.strip())
    while i < n:
        if i + 5 < n and _CT_HEAD0.match(sq(lines[i])):
            h1, h2 = lines[i + 1].strip(), lines[i + 2].strip()
            if (COL_OLD_RE.match(h1) and COL_NEW_RE.match(h2)) or (COL_NEW_RE.match(h1) and COL_OLD_RE.match(h2)):
                rows, j = [], i + 3
                while j + 2 < n:
                    lab, v1, v2 = lines[j].strip(), lines[j + 1].strip(), lines[j + 2].strip()
                    d1, d2 = bool(_CT_DATE.match(v1)) and len(v1) <= 60, bool(_CT_DATE.match(v2)) and len(v2) <= 60
                    if not (2 <= len(lab) <= 24) or _CT_DATE.match(lab) or " | " in lab or not (d1 or d2) or not ((d1 or _CT_SAME.match(v1)) and (d2 or _CT_SAME.match(v2))):
                        break
                    rows.append("%s | %s | %s" % (lab, v1, v2)); j += 3
                if rows:
                    out.append("%s | %s | %s" % (lines[i].strip(), h1, h2))
                    out.extend(rows)
                    i = j
                    continue
        out.append(lines[i]); i += 1
    return out


def _zip_columns(lines):
    """이름표 줄들이 먼저 나오고 값 줄들이 같은 개수만큼 이어지는 표(접수마감/서면평가/발표평가 ... 다음에 날짜들)를 '이름표: 값'으로 합친다."""
    def is_label(s):
        s = s.strip()
        s_nd = re.sub(r"^\d{1,2}\s*(?:차|단계|순위|회차)\s*", "", s)  # '1차 접수기간', '3차 마감일'의 차수 숫자는 날짜가 아니다
        return 2 <= len(s) <= 14 and not re.search(r"\d", s_nd) and not re.search(r"[.다요함음]$", s) and not s.startswith(("※", "*", "-"))
    def is_value(s):
        s = s.strip()
        # 날짜로 시작하는 줄만 값이다('2026'처럼 연도만 있는 줄이나 '17:00 이후' 같은 시각만 있는 줄은 값이 아니다)
        return len(s) <= 60 and re.match(r"^[~∼～'’]?\s*(?:20\d{2}\s*[.\-/년]\s*\d|\d{1,2}\s*[./월]\s*\d)", s)
    out, i, n = [], 0, len(lines)
    _lab = [is_label(x) for x in lines]  # 연속 이름표 길이를 뒤에서부터 한 번에 센다(줄 수의 제곱으로 느려지던 것을 선형으로)
    _run = [0] * (n + 1)
    for _i in range(n - 1, -1, -1):
        _run[_i] = _run[_i + 1] + 1 if _lab[_i] else 0
    while i < n:
        merged = False
        if _lab[i]:
            k = _run[i]
            if 2 <= k <= 8:
                j, vals = i + k, []
                while j < n and len(vals) < k and is_value(lines[j]):
                    vals.append(lines[j]); j += 1
                if len(vals) == k:
                    for a, b in zip(lines[i:i + k], vals):
                        out.append("%s: %s" % (a.strip(), b.strip()))
                    i, merged = j, True
        if not merged:
            out.append(lines[i]); i += 1
    return out


_KW = re.compile(r"(신청|접수|모집|제출|등록|납부|지원|기간|기한|일정|일시|마감|발표|결과|심사|취소|변경|상담|수업|개강|폐강|성적|오픈|평가|면접|교육|행사|시험)")
_DATE_HEAD = re.compile(r"^\s*[~\u223c\uff5e]?\s*(?:20\d{2}\s*[.\-/년]|['\u2019]?\d{2}\s*[./]\s*\d{1,2}\s*[./]|\d{1,2}\s*[./월]\s*\d{1,2})")
_BULLET = ("※", "*", "-", "◼", "◦", "▪", "ㆍ", "·", "•", "○", "●", "■", "□", "▶", "☞", "￭", "<", "[", "(")
_HDR_DATE = ("일정", "일시", "기간", "시기", "일자")
_HDR_LABEL = ("구분", "세부내용", "내용", "항목", "절차", "단계", "활동", "주요내용", "행사명")


def _date_only(s):
    s = s.strip()
    if len(s) > 60 or not _DATE_HEAD.match(s):
        return False
    rest = re.sub(r"[\d\s.:\-~\u223c\uff5e()/,]|[월화수목금토일]|오전|오후|시|분|까지|부터|이후|이전|예정|경", "", s)
    return len(rest) <= 2


def _labelish(s):
    s = s.strip()
    if not (2 <= len(s) <= 30) or s.startswith(_BULLET) or re.search(r"[.다요함음니]\s*$", s):
        return False
    if re.search(r"\d{1,2}\s*[./월]\s*\d", s) or _date_only(s):
        return False
    return bool(_KW.search(s))


def _hdr_key(s):
    s = s.strip()
    return re.sub(r"\s+", "", s) if len(s) <= 9 else s


_SECTION_HEAD = re.compile(r"^(?:[※■□◆◇○●▶☞]|\d{1,2}\s*[.)]\s*[가-힣]|[가-하]\s*[.)]\s*[가-힣]|-{5,})")


def _rowish(s):
    s = s.strip()
    if not (2 <= len(s) <= 40) or s.startswith(_BULLET) or re.search(r"[.다요함음니]\s*$", s):
        return False
    return not (re.search(r"\d{1,2}\s*[./월]\s*\d", s) or _date_only(s))


def _link_labels(lines):
    """표가 줄 단위로 풀려 '이름표 줄 다음 줄에 날짜'(또는 날짜 줄 다음 줄에 이름표) 순서로 나온 경우 한 줄 '이름표: 날짜'로 합친다.
    머리글에 '일정'이 '구분·세부내용'보다 앞서면 날짜가 먼저인 표로 본다."""
    out, i, n = [], 0, len(lines)
    date_first = False
    while i < n:
        ln = lines[i].strip()
        hk = _hdr_key(ln)
        # 머리글 묶음 탐지('일 정', '내 용'처럼 글자를 띄어 쓴 머리글도 같은 것으로 본다)
        if hk in _HDR_DATE or hk in _HDR_LABEL:
            j, hdr = i, []
            while j < n and (_hdr_key(lines[j]) in _HDR_DATE or _hdr_key(lines[j]) in _HDR_LABEL or _hdr_key(lines[j]) == "비고"):
                hdr.append(_hdr_key(lines[j])); j += 1
            if len(hdr) >= 2:
                di = min([k for k, h in enumerate(hdr) if h in _HDR_DATE] or [99])
                li = min([k for k, h in enumerate(hdr) if h in _HDR_LABEL] or [99])
                if di != 99 and li != 99:
                    date_first = di < li
                out.extend(lines[i:j]); i = j
                continue
        if _date_only(ln) and not date_first and out:
            lab = out[-1].strip()
            take = 0
            if re.match(r"^\(.{1,14}\)$", lab) and len(out) >= 2 and _labelish(out[-2]):
                lab = out[-2].strip() + " " + lab; take = 2
            elif _labelish(lab):
                take = 1
                prev = out[-2].strip() if len(out) >= 2 else ""
                if prev and ((re.search(r"(및|,|·|/|와|과)\s*$", prev) and _labelish(prev)) or
                             (len(prev) <= 8 and not re.search(r"\d", prev) and not prev.startswith(_BULLET) and not re.search(r"[.다요함음니]\s*$", prev) and re.fullmatch(r"(수강료|수업료|등록금|학비|[가-힣]{2,4})", prev))):
                    lab = prev + " " + lab; take = 2
            if take and "\n" not in lab:
                del out[-take:]
                out.append("%s: %s" % (lab.rstrip(" :："), ln))
                i += 1
                continue
        if date_first and not _date_only(ln) and (len(ln) > 60 or _SECTION_HEAD.match(ln)):
            date_first = False  # 표가 끝나고 새 문단이 시작됐다
        if _date_only(ln) and date_first and i + 1 < n:
            nxt = re.sub(r"^[ㆍ·•\-]\s*", "", lines[i + 1].strip())
            # 이름표 낱말이 없는 설명 줄('예선 진출팀 선발')도, 바로 다음 줄이 다시 날짜면 이 날짜의 설명이다(날짜와 설명이 번갈아 오는 표)
            if (_labelish(nxt) or (_rowish(nxt) and i + 2 < n and _date_only(lines[i + 2].strip()))) and not re.search(r"공고\s*$", nxt):
                out.append("%s: %s" % (nxt, ln))
                i += 2
                continue
        out.append(lines[i]); i += 1
    return out


def extract(body, base_date, title=""):
    """body: 본문 텍스트(줄바꿈 유지), base_date: 게시일(date). 반환: dict(periods, rolling, amend)"""
    text = norm(body)
    title_n = norm(title or "")
    title_apply = bool(TITLE_APPLY_RE.search(title_n))
    periods = []
    seen = set()
    lines = _link_labels(_zip_columns(_change_table(_prep_lines(text))))
    ctx = []  # 최근 이름표 후보 줄(날짜 없는 줄)
    prev_pc, prev_dated = None, False  # 바로 앞 줄과 그 줄에 날짜가 있었는지(날짜 없는 짧은 줄이 '소제목'이 될 수 있다)
    title_survey = bool(re.search(r"(설문|조사|수요|만족도|응답)", title_n))
    colhdr = None  # '구분 | 변경 전 | 변경 후' 같은 표 머리글의 칸 번호 -> 'old'|'new'
    colat = 0      # 그 머리글의 줄 번호
    arrow = None   # '공휴일 → 지정보강일' 머리글의 두 이름
    colhead = []   # 그 머리글의 칸 전부
    colnames = []  # 지금 읽는 표의 머리글 낱말들('구분 | 학생신청기간 | 교수승인기간')
    sec_row, sec_keep = None, None   # 그 소제목이 표에서 온 '접수기간 :' 줄이면 줄 번호와 이름. 그 행이 끝날 때까지 살아 있다
    sec_hd = None  # 가장 최근의 날짜 없는 줄이 신청 소제목('■접수기간')이면 그 이름. 날짜 줄이 이어지는 동안만 살아 있다
    for li, ln in enumerate(lines):
        line = ln
        next_ln = lines[li + 1].strip() if li + 1 < len(lines) else ""
        if len(line) > 400:
            pieces = re.split(r"(?<=[.다요음함])\s+(?=[가-힣A-Z0-9○●■□▶※])", line)
        else:
            pieces = [line]
        for pc in pieces:
            head_line = prev_pc if (prev_pc is not None and not prev_dated) else None
            if " | " in pc:
                _cells = [c.strip() for c in pc.split(" | ")]
                if not re.search(r"\d", pc) and any(COL_OLD_RE.match(c) for c in _cells[1:]) and any(COL_NEW_RE.match(c) for c in _cells[1:]):
                    colhdr = {i: ("old" if COL_OLD_RE.match(c) else "new") for i, c in enumerate(_cells) if i > 0 and (COL_OLD_RE.match(c) or COL_NEW_RE.match(c))}
                if len(pc) <= 200 and not any(t["k"] in ("date", "month") for t in scan_line(pc, base_date)):
                    colnames, colhead, colat = _cells[1:], _cells, li
            elif pc.strip():
                colhdr = None  # 표가 끝났다
            if not re.search(r"\d", pc):
                _ar = re.match(r"^([가-힣A-Za-z ]{2,14}) → ([가-힣A-Za-z ]{2,14})$", pc.strip())
                arrow = _ar.groups() if _ar else arrow if " → " in next_ln else None
                ctx.append(pc[:40]); ctx = ctx[-6:]
                prev_pc, prev_dated = pc, False
                sec_hd = _heading_label(pc)
                if sec_hd and re.search(r"\s:\s*$", pc):
                    sec_row, sec_keep = li, sec_hd
                elif sec_row is not None and (li - sec_row > 8 or re.search(r"\s:(?:\s|$)", pc) or re.match(r"^\s*(?:\d{1,2}|[가-하])\s*[.)]|^\s*[□■◆◇▶]", pc)):
                    sec_row = sec_keep = None         # 다음 행이나 다음 단락으로 넘어갔다
                sec_hd = sec_hd or sec_keep
                continue
            toks = scan_line(pc, base_date)
            if not toks:
                ctx.append(pc[:40]); ctx = ctx[-6:]
                prev_pc, prev_dated = pc, False
                sec_hd = _heading_label(pc)
                continue
            prev_pc, prev_dated = pc, any(t["k"] in ("date", "month", "dayonly") for t in toks)
            line_old = False
            for it in _moved(_group(toks, pc), pc):
                s = it["start"]["d"] if it["start"] else None
                e = it["end"]["d"] if it["end"] else None
                prec = (it["end"] or it["start"]).get("prec", "day")
                if it["end"] and it["end"]["k"] == "month":
                    e = _eom(e.year, e.month)
                if (s and not (2000 <= s.year <= 2040)) or (e and not (2000 <= e.year <= 2040)):
                    continue
                if s and e and e < s:
                    continue
                # "9.28 ~ 연중 상시" 처럼 끝이 열려 있는 구간: 시작만 있는 값으로 두고 상시 표시를 켠다
                rest = pc[it["stop"]:it["stop"] + 60] if isinstance(it.get("stop"), int) else ""
                if it["form"] == "single" and s and OPEN_END_RE.match(rest):
                    e = None; it = dict(it); it["form"] = "from"; it["end"] = None; open_end = True
                elif it["form"] == "single" and s and TILDE_END_RE.match(rest):
                    e = None; it = dict(it); it["form"] = "from"; it["end"] = None; open_end = False  # 시작만 있고 끝이 적혀 있지 않은 글(상시 접수로 보지는 않는다)
                else:
                    open_end = False
                label = _label_of(pc, it["pos"])
                lab_ns = re.sub(r"\s+", "", label)
                role = _role(lab_ns, pc)
                _bf = [t for t in toks if t["k"] in ("date", "month", "dayonly", "time", "until", "op", "wd") and t["end"] <= it["pos"]]
                if _bf and any(t["k"] in ("date", "dayonly") for t in _bf) and _colons(pc, it["pos"]):
                    _mid = re.sub(r"\([^()]*\)|\b\d차|^\s*(?:까지|부터|이후|이전|예정|경|쯤)", " ", pc[_bf[-1]["end"]:it["pos"]])
                    _mid = re.sub(r"^[\s)\].,;:·/~!]+|[\s(\[:~]+$", "", _mid)
                    if 3 <= len(_mid) <= 30 and OTHER_ACT_RE.search(_mid) and not re.search(r"(신청|접수|모집)", _mid):
                        label = _last_words(_mid)
                        lab_ns = re.sub(r"\s+", "", label)
                        role = _role(lab_ns, label)
                if role == "apply" and re.search(r"(?:포기|철회)(?:신청)?(?:기간|기한|일정|일시)?$", lab_ns) and not re.search(r"(포기|철회)", title_n):
                    role = "other"
                if role == "event" and not lab_ns and " | " in pc and len(pc.split(" | ")) == len(colhead) and li - colat <= 60:
                    # '일자 | 시간 | 장소' 표의 줄: '강의동 107호', '세미나실' 같은 장소 이름은 행사를 뜻하지 않는다
                    role = _role("", " | ".join(c for c, h in zip(pc.split(" | "), colhead) if not re.search(r"장소|위치|강의실|비고", h)))
                if re.search(r"[(\[<]\s*예\s*(?:시|를\s*들어)?\s*[:)\]>](?:[^()]|\([^()]*\))*$", pc[:it["pos"]]):
                    continue  # '(예: 9/2(수)에 진행된 변경건은 9/3(목) 새벽 중 반영됨)'의 날짜는 보기일 뿐이다
                conf = "high"
                rel = None
                via = None
                _aft = AFTER_LABEL.match(rest) if not lab_ns else None
                if _aft and re.search(r"[가-힣]{2}", _aft.group(1)):
                    # '26.3.4. ~ 3.27. : 신규 장학생 신청 접수', '10. 31.(목) : 경진대회 개최일'처럼 하는 일이 날짜 뒤에 적힌 줄
                    label = _aft.group(1).strip(" .,")
                    lab_ns = re.sub(r"\s+", "", label)
                    role, via = _role(lab_ns, label), "after"
                _col = _column_of(pc, it["pos"], colnames)
                _when = next((c for c in colnames if COL_WHEN_RE.search(c)), "") if li - colat <= 14 else ""
                if not _col and _when and ENUM_LABEL.match(lab_ns) and " : " in pc and not GENERIC_LABEL.match(re.sub(r"\s+", "", _when)):
                    label = label + " " + _when       # '구분 | 납부기간' 아래의 '1회차 : …'
                    lab_ns, role = re.sub(r"\s+", "", label), _role(re.sub(r"\s+", "", _when), _when)
                if arrow and pc.count(" → ") == 1:
                    _side = pc[:it["pos"]].count(" → ")
                    _who = re.sub(r"(?:\d{1,2}\s*월\s*\d{1,2}\s*일?|\d{1,2}\s*[./]\s*\d{1,2}\.?)|\(\s*[월화수목금토일]\s*\)|[~,]", " ", pc.split(" → ")[0])
                    _who = re.sub(r"\s+", " ", re.sub(r"(?<![A-Za-z])(?:new|update)(?![A-Za-z])", " ", _who, flags=re.I)).strip()
                    label = arrow[_side] + (" (" + _who + ")" if _who and len(_who) <= 18 else "")
                    lab_ns, role = re.sub(r"\s+", "", label), _role(re.sub(r"\s+", "", arrow[_side]), arrow[_side])
                if _col:
                    _row, _cn = re.sub(r"\s*\([^)]*\)\s*$", "", _col[0]), _col[1]
                    if COL_OLD_RE.match(_cn) or COL_NEW_RE.match(_cn):
                        label, lab_ns = _row, re.sub(r"\s+", "", _row)
                        role = _role(lab_ns, _row)
                        if role == "apply":
                            rel, via = ("old" if COL_OLD_RE.match(_cn) else "new"), "cols"
                    elif COL_WHEN_RE.search(_cn):
                        lab_ns = re.sub(r"\s+", "", _cn)
                        role = _role(lab_ns, _cn)
                        label = _row + " " + _cn if len(_row) + len(_cn) < 30 else _cn
                    elif WHEN_ROW.match(_row):
                        label = _cn + " " + _row if ENUM_LABEL.match(re.sub(r"\s+", "", _cn)) else _cn
                        lab_ns = re.sub(r"\s+", "", label)
                        role = _role(lab_ns, label)
                        if role == "other":
                            role = _role(re.sub(r"\s+", "", _row), _row)
                    elif len(_row) + len(_cn) < 30:
                        label = _row + " " + _cn
                        role = _role(re.sub(r"\s+", "", _row), _row)
                if colhdr and " | " in pc:
                    # 변경 전·후 표: '접수기간 | 2026.08.10.(월) ~ 2026.08.31.(월) | ~ 2026.09.09.(수)'처럼 칸마다 이름표는 첫 칸이고, 칸 번호가 머리글의 '변경 전/변경 후'를 정한다
                    _ci = pc[:it["pos"]].count(" | ")
                    _c0 = pc.split(" | ")[0].strip()
                    if _ci in colhdr and 2 <= len(_c0) <= 24:
                        _rc0 = _role(re.sub(r"\s+", "", _c0), _c0)
                        if _rc0 == "apply":
                            label, lab_ns, role, rel, via = _c0, re.sub(r"\s+", "", _c0), "apply", colhdr[_ci], "cols"
                        else:
                            label, lab_ns, role = _c0, re.sub(r"\s+", "", _c0), _rc0  # 신청 줄이 아닌 줄('응모작 심사', '결과발표')도 첫 칸이 이름표다
                if (role == "other" or (role == "event" and not ("(" in lab_ns and EVENT_RE.search(lab_ns)))) and head_line and GENERIC_LABEL.match(lab_ns) and it["form"] in ("range", "deadline"):
                    # '□ 2026 비전캐프 참여자 수요조사' 다음 줄의 '▫ 기 간 : ...', '8. 서류제출 마감' 다음 줄의 '□ 2025.09.07(일) 자정까지'처럼
                    # 이름표가 없거나 '기간'만 있는 날짜 줄은 바로 위의 짧은 소제목이 신청·접수·제출 계열이면 그 소제목을 이름표로 물려받는다
                    hd = _heading_label(head_line)
                    if hd:
                        _lab2 = (hd + " " + lab_ns).strip() if lab_ns else hd
                        _role2 = _role(re.sub(r"\s+", "", _lab2), pc)
                        if _role2 == "apply":
                            label, lab_ns, role, via = _lab2, re.sub(r"\s+", "", _lab2), "apply", "heading"
                if role == "other" and via is None and sec_hd and it["form"] in ("range", "deadline") and (ENUM_LABEL.match(lab_ns) or sec_row is not None and re.match(r"^\s*(?:[①-⑳]|\d{1,2}[.)]|[가-하][.)]|[-•·○●▪])", pc)):
                    # '■접수기간' 아래 '시즌1 : 8.12 ~ 9.22', '시즌2 : 9.1 ~ 9.22'처럼 갈래 이름만 붙은 날짜 줄들은 위 소제목의 구간이다
                    _lab3 = (sec_hd + " " + label).strip()
                    if _role(re.sub(r"\s+", "", _lab3), pc) == "apply":
                        label, lab_ns, role, via = _lab3, re.sub(r"\s+", "", _lab3), "apply", "heading"
                if role in ("other", "event") and it["form"] in ("range", "deadline") and (GENERIC_LABEL.match(lab_ns) or re.search(r"일정\s*계획|일정$|진행일정", lab_ns)) and isinstance(it.get("stop"), int):
                    # '일정 계획 : 10.28(수) ~ 11.18(수) 참가신청서 및 아이디어 제안서 접수 / 11.23(월) ~ 12.1(화) 서면심사'처럼 이름표가 날짜 뒤에 붙는 한 줄 일정:
                    # 날짜 바로 뒤 구(다음 날짜·'/'·'|'까지)가 '~ 접수·신청·모집'으로 끝나고 심사·발표·선정·결과·평가가 없으면 신청 기간이다
                    _nx = [t["pos"] for t in toks if t["k"] in ("date", "month", "dayonly") and t["pos"] >= it["stop"]]
                    _seg = pc[it["stop"]:(_nx[0] if _nx else len(pc))]
                    _seg = re.split(r"\s[/|]\s|;|\s→", _seg)[0].strip(" ,()")
                    if 2 <= len(_seg) <= 40 and re.search(r"(접수|신청|모집|응모|공모)(\s*기간)?$", _seg) and not re.search(r"(발표|심사|선정|결과|평가|합격|행사|후)", _seg):
                        role, via = "apply", "suffix"
                if role in ("other", "event") and title_survey and re.search(r"(설문|조사|응답|실시|참여)\s*(기간|기한|일정|일시)\s*$", lab_ns) and it["form"] in ("range", "deadline") and prec == "day" \
                        and not RESULT_RE.search(lab_ns):
                    role = "apply"  # 설문·조사·만족도 조사 공지의 '조사 기간'은 학생이 참여할 수 있는 기간이다(제목에 조사·설문이 있을 때만)
                if role in ("other", "event") and it["form"] == "from" and re.match(r"\s*[^\d\n~]{0,14}?(?:정기\s*|추가\s*|상시\s*)?(?:모집|접수|신청|지원|예약|응모)", pc[it["stop"]:it["stop"] + 30] if isinstance(it.get("stop"), int) else ""):
                    role = "apply"  # '오는 7월 27일(월)부터 정기 모집하오니'처럼 날짜 뒤에 바로 '부터 모집·접수·신청'이 붙은 시작일
                if role == "apply" and re.search(r"(설문|응답)", lab_ns) and not title_survey:
                    role = "other"  # 강의 뒤 설문 기간 같은 것은 신청기간이 아니다
                if OLD_RE.search(lab_ns) and title_apply and re.search(r"(일정|기간|기한|마감)", lab_ns):
                    role, rel = "apply", "old"
                elif NEW_RE.search(lab_ns) and title_apply and re.search(r"(일정|기간|기한|마감)", lab_ns) and not re.search(r"(?:신청|수강|전공|학적|학과|과목|시간표)\s*변경|변경\s*(?:신청|가능|및|사항|내역|건)", lab_ns):
                    role, rel = "apply", "new"
                elif (role == "other" or (role == "event" and not ("(" in lab_ns and EVENT_RE.search(lab_ns)))) and GENERIC_LABEL.match(lab_ns) and title_apply:
                    # 이름표가 없는 표 칸: 앞쪽 줄들에서 이름표를 찾고, 없으면 제목을 따른다(낮은 확신)
                    hit = None
                    for c in reversed(ctx):
                        cn = re.sub(r"\s+", "", c)
                        if RESULT_RE.search(cn):
                            hit = "result"; break
                        if re.search(r"(신청|접수|모집|지원|제출|등록|응모|납부|원서|예약|마감|기한)", cn):
                            hit = "apply"; break
                        if EVENT_RE.search(cn):
                            hit = "event"; break
                    if hit:
                        role = hit
                        conf = "mid"
                    elif it["form"] in ("range", "deadline", "from"):
                        role = "apply"; conf = "low"
                if role == "apply" and not re.search(r"(신청|접수|모집|응모)", lab_ns) and any(re.search(r"(결과\s*보고서|활동\s*보고서|최종\s*보고서|정산|증빙)", c) for c in ctx[-2:] + [lab_ns]):
                    role = "other"  # '○ 결과보고서 제출 - 제출기한 : 2027.1.8'처럼 활동이 끝난 뒤 내는 보고서·증빙 제출은 신청 구간이 아니다
                # 같은 줄에서 구간 뒤에 붙은 '수상발표(9.1.)' '심사 : 8.10' 같은 단독 날짜는 이름표가 신청기간이어도 신청이 아니다
                if it["form"] in ("single", "deadline") and re.search(r"(발표|심사|시상|수상|선정|합격|결과)\s*[\(\[:：]?\s*(?:예정)?\s*[\(\[]?\s*$", pc[max(0, it["pos"] - 12):it["pos"]]) \
                        and not re.search(r"(?:본선|결선|대회)(?:및|·|/|,)?(?:일정|심사|시상식?|발표/심사)?$", lab_ns):
                    role = "result"
                if prec == "month" and it["form"] in ("single", "from"):
                    continue  # '2027년 2월 졸업예정자' '2024년 5월부터 10월까지의 12주'처럼 월만 있는 값은 기간이 아니다
                _nb = re.match(r"\s*[:\)]?\s*([^\d~]{0,16})불가(?!피)", pc[it["stop"]:it["stop"] + 30] if isinstance(it.get("stop"), int) else "")
                if _nb and not re.search(r"(이후|이전|후에는?|초과|경과|마감|기한|지나|늦)", _nb.group(1)):
                    role = "other"  # ('18:00 이후 지원 불가', '*이후 제출 불가'처럼 마감 뒤에 못 낸다는 말은 신청 구간을 없애지 않는다)  # '9.4 17:00 ~ 9.7 10:00 : 수강신청/취소 불가'처럼 신청이 막히는 구간은 신청기간이 아니다
                _pre = pc[max(0, it["pos"] - 8):it["pos"]]
                if re.search(r"(기존|변경\s*전|종전|당초)\s*$", _pre) and re.search(r"(일정|기간|신청|접수|모집|마감)", pc):
                    role, rel, line_old = "apply", "old", True   # '기존 5/21 ~ 5/22에서 5/28 ~ 5/29로 변경'의 앞쪽
                elif line_old and re.search(r"(에서|→|->|⇒)\s*$", _pre):
                    role, rel = "apply", "new"                    # 같은 줄 뒤쪽이 변경 후 일정
                if it["form"] in ("from", "single") and re.search(r"(활성화|오픈|배너|페이지는)", pc):
                    role = "other"  # '수강신청 페이지는 2.2. 이후 활성화' 같은 시스템 열림 안내는 신청 시작이 아니다
                _stop = it["stop"] if isinstance(it.get("stop"), int) else None
                _lab0, _role0 = label, role
                if via is None and _stop is not None and it["end"] and it["form"] in ("deadline", "range") and (role in ("apply", "other") or (role == "event" and not EVENT_RE.search(lab_ns))) \
                        and pc[:_stop].rstrip().endswith("까지"):
                    # '~까지 신청/예약/접수': 마감 날짜 바로 뒤 '까지' 다음에 신청 행위가 오면 그 날짜는 신청 마감이다
                    _m = UNTIL_ACT_RE.match(pc[_stop:])
                    if _m and not UNTIL_GAP_BAD.search(_m.group("gap")) and not WEAK_APPLY_LABEL.search(lab_ns) and not STRONG_APPLY_LABEL.search(lab_ns) \
                            and not (role == "other" and re.search(r"(취소|불가)", pc)) and not RESULT_RE.search(lab_ns) \
                            and not re.search(r"(결과\s*보고서|활동\s*보고서|최종\s*보고서|보고서|정산|증빙)", pc + " ".join(ctx[-2:])):
                        role, via = "apply", "until_act"
                        label = _norm_apply_label(_m.group("pre"), _m.group("act"), it["form"])
                        lab_ns = re.sub(r"\s+", "", label)
                if via is None and role == "apply" and it["form"] == "single" and s and prec != "month" and not (it["st"] and it["et"]) and _stop is not None \
                        and not WEAK_APPLY_LABEL.search(lab_ns):
                    # '참가 신청 | 26. 09. 15 (화) | 경진대회 신청서 접수 마감': 같은 줄 뒤쪽이나 바로 다음 줄이 '신청서 접수 마감'이라고 설명하는 단일 날짜는 마감일이다
                    _tail = pc[_stop:]
                    _tail_rest = re.sub(r"\(\s*[월화수목금토일]\s*\)|\d{1,2}\s*:\s*\d{2}|오전|오후|[\s|:)\]]", "", _tail)  # 요일·시각만 남은 꼬리는 '줄 끝'으로 본다
                    if SAME_DEADLINE_RE.match(re.sub(r"^\s*(?:\(\s*[월화수목금토일]\s*\))?\s*(?:\d{1,2}\s*:\s*\d{2})?", "", _tail)) or (not _tail_rest and NEXT_DEADLINE_RE.match(next_ln) and not re.search(r"\d", next_ln)):
                        via = "desc_deadline"
                        et_out0 = it["st"]; it = dict(it); it["st"] = None; it["et"] = et_out0; it["form"] = "deadline"; it["end"] = it["start"]; it["start"] = None; s = None
                        if not STRONG_APPLY_LABEL.search(lab_ns):
                            _cand = label.strip(" :") + " 마감"
                            label = _cand if STRONG_APPLY_LABEL.search(_cand) else "신청 마감"
                            lab_ns = re.sub(r"\s+", "", label)
                form_out = ("month" if prec == "month" else it["form"])
                et_out = "23:59" if it["et"] == "00:00" and it["st"] and it["st"] > "00:00" and (not s or not e or s == e) else it["et"]
                if role == "apply" and it["form"] == "single" and s and prec != "month" and re.search(r"(마감|기한)", lab_ns) and not re.search(r"(기간|일정)", lab_ns) and not (it["st"] and it["et"]):
                    # '접수마감: 8/10(월) 23:59'처럼 마감 이름표가 붙은 단일 날짜는 시작일이 아니라 마감이다
                    et_out = it["st"]; it = dict(it); it["st"] = None; s = None; form_out = "deadline"
                if role == "apply" and it["form"] in ("single", "from") and conf != "high" and rel is None and not (it["st"] and it["et"]):
                    role = "other"
                key = (role, s, e, it["st"], it["et"])
                if key in seen:
                    continue
                seen.add(key)
                inf = bool((it["start"] or {}).get("inf") or (it["end"] or {}).get("inf"))
                periods.append({
                    "role": role, "start": s.isoformat() if s else None, "end": e.isoformat() if e else None,
                    "start_time": it["st"], "end_time": et_out, "form": form_out,
                    "text": pc[:200], "label": label[:30], "year_inferred": inf, "src": "body", "conf": conf, "rel": rel, "open_end": open_end,
                    "lc": bool(_col) or via == "after" or bool(re.search(r"[:：]\s*[~(\[]?\s*$", pc[:it["pos"]])), "via": via,
                    "_l0": _lab0[:30], "_r0": _role0})
                _slip = (it["end"] or {}).get("slip") or (it["start"] or {}).get("slip")
                if _slip:
                    periods[-1]["slip"] = _slip  # 공지에 적혀 있던 해. 답에 '공지에는 OOOO년으로 적혀 있다'고 밝힌다
            ctx.append(pc[:40]); ctx = ctx[-6:]
    # '~까지 신청'·'접수 마감' 설명으로 이름표를 새로 붙인 구간(via=until_act|desc_deadline)은, 같은 글에 이미 신청 이름표가 붙은 다른 구간이 있으면
    # 그 구간을 가리지 않도록 원래 이름표·역할로 되돌린다('수업일수 4주선(3월29일)까지 인터넷신청'이 '휴학 신청기간' 구간을 밀어내는 일을 막는다)
    def _strong(l):
        l = re.sub(r"\s+", "", l or "")
        return bool((STRONG_APPLY_LABEL.search(l) or STRONG_EXTRA_LABEL.search(l)) and not WEAK_APPLY_LABEL.search(l))
    _has_other_strong = any(p["role"] == "apply" and p.get("via") not in ("until_act", "desc_deadline") and _strong(p["label"]) for p in periods)
    for p in periods:
        if p.get("via") in ("until_act", "desc_deadline") and _has_other_strong:
            p["label"] = p["_l0"]
            if p["via"] == "until_act":
                p["role"] = p["_r0"]
    for p in periods:
        p.pop("_l0", None); p.pop("_r0", None)
    if any(p["role"] == "apply" and p["end"] and re.search(r"(신청|모집|접수)", p["label"]) for p in periods):
        for p in periods:
            if p["role"] == "apply" and re.match(r"^(?:(?:최종|추가|합격자)\s*)?등록\s*(?:기간|기한|일)", p["label"]) and not re.search(r"(신청|모집|접수)", p["label"]):
                p["role"] = "other"
    for p in periods:  # '모집공고 : 6. 11.'은 알린 날이다. 신청 구간이 따로 있으면 공고 기간도 신청이 아니다
        if p["role"] == "apply" and re.search(r"(공고|홍보)\s*(?:일|일자)?$", p["label"]) and not re.search(r"(신청|접수|제출)", p["label"]) \
                and (p["form"] in ("single", "from") or any(q is not p and q["role"] == "apply" and q["end"] for q in periods)):
            p["role"] = "other"
    if title_apply and not any(p["role"] == "apply" and p["form"] in ("range", "deadline") for p in periods):
        for p in periods:
            if p["role"] == "other" and p["form"] in ("range", "deadline") and re.search(r"공고\s*기간$", p["label"]):
                p["role"] = "apply"
    # 제목에 "(~12.20)" 같은 마감 표기
    if title_n:
        for it in _group(scan_line(title_n, base_date), title_n):
            if it["form"] == "deadline" and it["end"]:
                e = it["end"]["d"]
                key = ("apply", None, e, None, it["et"])
                if key not in seen and not any(p["role"] == "apply" and p["end"] == e.isoformat() for p in periods):
                    seen.add(key)
                    periods.append({"role": "apply", "start": None, "end": e.isoformat(), "start_time": None, "end_time": it["et"],
                                    "form": "deadline", "text": title_n[:120], "label": "제목", "year_inferred": bool(it["end"].get("inf")),
                                    "src": "title", "conf": "mid", "rel": None})
    def _roll(t):  # '상시 접수는 받지 않습니다'처럼 바로 뒤에 부정이 붙은 상시 문구는 상시로 보지 않는다
        for m in ROLLING_RE.finditer(t):
            if not re.search(r"(받지|하지|않|없|불가|아닙니다)", t[m.end():m.end() + 14]):
                return True
        return False
    rolling = bool(_roll(text) or _roll(title_n) or any(p.get("open_end") for p in periods))
    amend = bool(re.search(r"(연장|정정|변경|재공고|재안내|재모집|추가\s*모집|추가\s*접수|수정|연기|취소)", title_n))
    return {"periods": periods, "rolling": rolling, "amend": amend}


def best_apply(periods, base_date=None):
    """신청 구간 후보에서 대표 하나를 고른다(화면 표시용). 여러 회차는 별도 목록으로 모두 보존."""
    ap = [p for p in periods if p["role"] == "apply" and p["end"]]
    if not ap:
        return None
    # 구간(range)이 마감(deadline)보다 정보가 많다. 같은 끝날이면 구간 우선.
    ap.sort(key=lambda p: (p["form"] != "range", p["end"]))
    return ap


def status_at(periods, today, now_time=None, rolling=False):
    """기준일(today: date)과 신청 구간을 비교해 상태를 돌려준다. 코드가 계산하며 LLM은 관여하지 않는다."""
    ap = [p for p in periods if p["role"] == "apply" and (p["end"] or p["start"])]
    if not ap:
        return {"state": "rolling" if rolling else "unknown"}
    best = None
    for p in ap:
        s = dt.date.fromisoformat(p["start"]) if p["start"] else None
        e = dt.date.fromisoformat(p["end"]) if p["end"] else None
        if e is None and s is not None and p["form"] == "from":
            if today >= s:
                cand = ("open", p, None)
            else:
                cand = ("upcoming", p, (s - today).days)
        elif e is not None:
            end_closed = today > e
            if (not end_closed) and e == today and p["end_time"] and now_time and now_time > p["end_time"]:
                end_closed = True
            if s and today < s:
                cand = ("upcoming", p, (s - today).days)
            elif end_closed:
                cand = ("closed", p, (today - e).days)
            else:
                cand = ("open", p, (e - today).days)
        else:
            continue
        rank = {"open": 0, "upcoming": 1, "closed": 2}[cand[0]]
        if best is None or rank < best[0] or (rank == best[0] and cand[0] == "closed" and cand[2] < best[3]) or \
                (rank == best[0] and cand[0] != "closed" and (cand[2] or 0) < (best[3] or 0)):
            best = (rank, cand[0], cand[1], cand[2])
    if not best:
        return {"state": "unknown"}
    return {"state": best[1], "period": best[2], "days": best[3]}


if __name__ == "__main__":
    import sys, json
    demo = sys.stdin.read()
    r = extract(demo, dt.date.today())
    print(json.dumps(r, ensure_ascii=False, indent=1))

#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""공개용 데이터 만들기. 화면(브라우저)이 읽는 data/ 폴더를 말뭉치에서 만든다.

입력: 말뭉치 corpus.json (engine/build_corpus.py 가 만든 것. 공지 본문 전체가 들어 있어 공개하지 않는다)
출력: <out>/data
  corpus_index.json   제목·게시일·부서·원문 링크·신청 구간(periods)·상태 계산 값·검색용 키워드(첫 화면에 필요)
  bodies/<버킷>.json  근거 인용용 짧은 발췌(공지당 최대 N자), 첨부 파일명·주소, 구간 원문 줄(답을 보여 줄 때만 받는다)
공지 본문 전체는 싣지 않는다.
  발췌에는 신청 방법, 제출 서류, 문의처, 기간처럼 화면에 꼭 필요한 줄과 값이 적힌 짧은 줄(최대 18학점, 팀당 1~5명. value_lines.js)을 먼저 담고,
  남은 자리는 agent.js 의 근거 고르기 코드를 그대로 돌려(evidence_oracle.js) 질문 종류별로 실제 뽑히는 줄로 채운다. 모두 원문 줄 그대로다.
  검색용 키워드는 본문에서 뽑은 상위 어휘 몇 개(순서·문장 없음)라서 원문을 복원할 수 없다.

사용 예
  python3 pipeline/build_public.py --corpus /tmp/new/corpus.json --out /tmp/x
"""
import argparse, collections, hashlib, json, math, os, re, shutil, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE_URL = "https://kau.ac.kr/kaulife/"
FACETS = ("when", "who", "how", "where", "contact", "benefit")
SELECT_RR = int(os.environ.get("KAU_SELECT_RR", "1"))  # 질문 종류별로 먼저 담는 줄 수(순위). 기본 1
ORG_RE = re.compile(r"(?:주최\s*[/·]\s*주관|주최|주관|주최기관|주관기관|시행)\s*[:：]\s*([^\n]{2,60})")
UNTIL_FILLED_RE = re.compile(r"[~∼～]\s*((?:모집|충원|선발|채용)\s*(?:완료\s*)?시(?:\s*(?:까지|마감))?)")
# 공개 저장소에는 개인이 쓰는 휴대전화·개인 메일을 싣지 않는다(학교 대표·부서 유선번호와 학교 메일은 그대로 둔다)
MOBILE_RE = re.compile(r"(?<!\d)01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}(?!\d)")
EMAIL_RE = re.compile(r"[A-Za-z0-9_.+-]+@([A-Za-z0-9_-]+\.)+[A-Za-z]{2,}")  # 한글이 아닌 ASCII만(자바스크립트 시험과 같은 기준)
SCHOOL_MAIL = re.compile(r"@([\w-]+\.)*kau\.ac\.kr$", re.I)
# 학교가 가려서 올린 이름('홍*동')이 든 줄도 싣지 않는다. 앞 글자가 성씨일 때만 보므로 '내*외빈' 같은 말은 걸리지 않는다
MASKED_NAME = re.compile(r"(?<![가-힣])[%s]\*[가-힣]{1,2}(?![가-힣])" % "김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민진지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용")
ASCII_TOK = re.compile(r"[A-Za-z]{3,}")
HANGUL_TOK = re.compile(r"[가-힣]{2,}")


MASK_ALL_MAIL = bool(int(os.environ.get("KAU_MASK_ALL_MAIL", "0")))  # 1이면 학교 메일도 가린다(--mask-all-mail)


def mask_contacts(t):
    t = MOBILE_RE.sub("[전화]", t)
    return EMAIL_RE.sub(lambda m: m.group(0) if (SCHOOL_MAIL.search(m.group(0)) and not MASK_ALL_MAIL) else "[메일]", t)


def die(msg):
    print("오류:", msg, file=sys.stderr)
    sys.exit(2)


# ───────── 키워드·발췌·버킷 ─────────
PARTICLES = sorted("에서는 에서의 에서도 으로는 으로도 으로의 에서 으로 에게 까지 부터 에는 에도 에의 이라 라는 라고 하는 하여 하고 하며 하면 합니다 입니다 됩니다 으며 이며 로서 로써 보다 처럼 마다 께서 의 을 를 은 는 이 가 에 도 로 와 과 만 및".split(), key=len, reverse=True)


NOT_GA = re.compile(r"(?:추|(?<!제)휴|(?<!특)허|전문|단|원)가$")


def ends_as_noun(t):
    """낱말의 끝 글자가 조사처럼 보여도 이름의 일부인지. 앞 글자의 받침이 맞춤법과 다르면 조사가 아니다. js/engine_v3.js의 JOSA와 같은 규칙
    가: 받침 없는 글자 뒤(묻는 끝말 '학점인가'의 ㄴ 받침은 예외). 과·이: 받침 뒤. 로: 받침이 없거나 ㄹ 받침"""
    if len(t) < 2 or not HANGUL_TOK.fullmatch(t):
        return False
    final = (ord(t[-2]) - 0xAC00) % 28
    if t[-1] == "가":
        return final not in (0, 4) or bool(NOT_GA.search(t))
    if t[-1] in "과이":
        return final == 0
    if t[-1] == "로":
        return final not in (0, 8) and not t.endswith("으로")
    return t.endswith("마을")


def stem(t):
    """낱말 끝의 조사를 한 번 떼어 낸다. 떼어 낸 말은 원래 낱말의 앞부분이라, 본문에 실제로 있는 글자 덩어리만 남는다."""
    if HANGUL_TOK.fullmatch(t) and not ends_as_noun(t):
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
    """값이 적힌 짧은 줄(최대 18학점, 팀당 1~5명)을 화면의 답 읽기 코드로 찾고, 본문 전체로 교내·교외를 가른다. 반환: (줄, 교내·교외)
    실패하면 (빈 결과, None)으로 넘어간다. 발췌는 그대로 만들어지고 교내·교외는 화면이 발췌를 보고 가른다."""
    cmd = ["node", str(Path(__file__).resolve().parent / "value_lines.js"), str(src), str(corpus_path)]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        print("[values] 건너뜀: " + r.stderr[:200])
        return {}, None
    try:
        o = json.loads(r.stdout)
        return o["lines"], o["scope"]
    except (ValueError, KeyError):
        return {}, None


def line_cost(t):
    """브라우저의 문자열 길이 기준. 한 줄당 줄바꿈 하나만 세고, 문단 사이의 추가 빈 줄은 세지 않는다."""
    return len(t.encode("utf-16-le")) // 2 + 1


BULLET_HEAD = re.compile(r"^[\s\-\*○●◦▶▷■□◆◇※ㅇ❍·•ㆍ]+")  # js/agent.js가 근거 문장을 만들 때 떼는 글머리표와 같다
EXCERPT_MAX = 360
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


# 학생이 꼭 찾는 줄: 어떻게 내는지, 무엇을 내는지, 어디에 묻는지, 언제 어디서 하는지, 누가 되는지. (이름, 줄의 꼴, 앞에 오는 소제목의 꼴)
MUST = (
    ("how", re.compile(r"(?:이메일|e-?mail|메일|방문|우편|온라인|인터넷|홈페이지|시스템|포털|포탈|링크|구글\s?폼|QR|큐알).{0,24}(?:제출|접수|신청|지원|등록)|(?:신청|접수|제출|지원|참여|상담|예약)\s?방법\s*[:：]\s*\S{2}", re.I),
     re.compile(r"(?:방법|절차|제출처|접수처)\s*[)\]>]?\s*[:：]?")),
    ("docs", re.compile(r"(?:제출|구비|신청|지원|필요)\s?서류\s*[:：]\s*\S{2}"), re.compile(r"서류")),
    ("ask", re.compile(r"문\s?의.{0,60}(?:\d{3,4}\s?[-)]\s?\d{4}|[\w.]@)"), re.compile(r"문\s?의")),
    ("time", re.compile(r"(?:시\s?간|일\s?시)\s*[:：]\s*\D{0,16}\d"), re.compile(r"시\s?간|일\s?시")),
    ("where", re.compile(r"(?:장\s?소|위\s?치)\s*[:：]\s*\S{2}"), re.compile(r"장\s?소|위\s?치")),
    ("who", re.compile(r"(?:대\s?상(?:\s?자)?|자\s?격(?:\s?요건)?)\s*[:：]\s*\S{2}"), re.compile(r"대\s?상|자\s?격")),
)
MUST_LEN = 130  # 이보다 긴 줄은 담지 않는다
WHEN_LINE = re.compile(r"(?:기\s?간|일\s?시|일\s?정|마\s?감)\s*[:：]|\d{1,2}\s*[.월/]\s*\d{1,2}.{0,24}[~∼～]")  # 기간 줄에 붙은 '이메일 접수'는 방법이 아니다
DOCS_HEAD = re.compile(r"^[\s\-*○●◦▶▷■□◆◇※ㅇ❍·•ㆍ<\[(【\d.)가-하]*(?:제출|구비|신청|지원|필요)\s?서류(?:\s?(?:목록|안내))?\s*[>\])】]?\s*[:：]?\s*$")
DOCS_ITEM = re.compile(r"(?:서|본|표|증|부|류|자료|명부|이력|사진|양식|명단|안|통장|기획안)(?:\s*\d+\s*(?:부|매|통|장))?\s*(?:\([^)]{1,40}\))?\s*[.,]?$")


def is_must(name, rx, t):
    return bool(rx.search(t)) and not (name == "how" and WHEN_LINE.search(t) and "방법" not in t)


def docs_list(rows):
    """'제출서류' 소제목 바로 아래에 줄마다 하나씩 적힌 서류 이름들. 소제목과 함께 묶어 돌려준다"""
    for i, (p, t) in enumerate(rows):
        if not DOCS_HEAD.match(t):
            continue
        out = [(p, t)]
        for q, x in rows[i + 1: i + 9]:
            if len(x) > 60 or not DOCS_ITEM.search(x) or sum(len(y) for _, y in out) + len(x) > MUST_LEN:
                break
            out.append((q, x))
        if len(out) > 1:
            return out
    return []


COUNT_ONLY = re.compile(r"[:：]\s*(?:총\s*)?\d{1,2}\s*(?:종|가지|개|건|부)\s*$")  # '제출서류 : 5종'은 무엇을 내는지 알려 주지 않는다


def must_lines(body, have, owners, skip=()):
    """발췌(have)에 빠진 꼭 찾는 줄(MUST)을 본문에서 하나씩 고른다. 바로 앞이 짧은 소제목이면 함께 담아 무엇에 대한 줄인지 남긴다. skip의 줄은 보지 않는다.
    돌려주는 값은 [(본문에서의 자리, 줄), …] 묶음들. '신청서류'처럼 짧은 말은 본문 여러 곳에 있어 자리를 함께 넘긴다."""
    rows, at = [], 0
    for x in body.split("\n"):
        if x.strip():
            rows.append((at, x.strip()))
        at += len(x) + 1
    out = []
    for name, rx, head in MUST:
        if any(is_must(name, rx, t) for t in have):
            continue
        best = None
        for i, (p, t) in enumerate(rows):
            if len(t) > MUST_LEN or line_key(t) in skip or not is_must(name, rx, t) or (name == "docs" and COUNT_ONLY.search(t)) or owners.get(line_key(t), (0, "", False))[2]:
                continue
            before = [rows[i - 1]] if i and len(rows[i - 1][1]) <= 24 and head.search(rows[i - 1][1]) else []
            named = re.match(r"[^:：]{1,24}[:：]", t)                      # '문의처 : …'처럼 이름표로 적은 줄이 '문의사항은 …로 문의해 주시기 바랍니다'보다 먼저다
            rank = 0 if before or (named and head.search(named.group(0))) else 1 if head.search(t) else 2
            if best is None or rank < best[0]:
                best = (rank, before + [(p, t)])
        grp = best[1] if best else docs_list(rows) if name == "docs" else []
        if grp:
            out.append([(p, BULLET_HEAD.sub("", t)) for p, t in grp])  # 근거 문장과 같게 줄 앞 글머리표는 뗀다
    return out


# 알리는 말뿐인 줄('… 아래와 같이 안내하오니 많은 관심과 참여 바랍니다'). 답이 되는 줄을 다 담고 자리가 남을 때만 싣는다
GREET_RE = re.compile(r"(?:아래|다음)(?:와|과)?\s*같이|많은\s*(?:관심|참여|지원|신청|이용|성원)|감사(?:드립|합)니다|문의(?:\s?전화)?가\s*많|^안녕하(?:세요|십니까)")
GREET_END = re.compile(r"(?:니다|바랍니다|바람|오니|드리니|세요|십니까)\s*[.!,~]*$")
GREET_NOT = re.compile(r"홈페이지|시스템|이메일|e-?mail|포털|사이트|링크|방문|제출|사무실|호실|\d\s*호|반드시|불가|취소|변경", re.I)


def is_greeting(t):
    plain = re.sub(r"(?:20)?\d{2}\s*(?:학년도|년도?)|제?\s*\d+\s*(?:학기|회|차)", "", t)
    return len(t) >= 20 and not re.search(r"\d", plain) and bool(GREET_RE.search(t) and GREET_END.search(t)) and not GREET_NOT.search(t)


def bare_key(t):
    return re.sub(r"[^가-힣A-Za-z0-9]", "", t)


def same_title(t, title):
    """제목을 되풀이한 줄(제목은 목록 파일에 따로 싣는다). 날짜가 적힌 줄은 구간 줄로 쓰이므로 둔다"""
    k = bare_key(t)
    return len(k) >= 6 and k in title and not re.search(r"\d\s*[.월/]\s*\d", t)


T_ROW = re.compile(r"^[^:：|]{1,40} : (\S+) .* / ")               # 표에서 옮긴 줄: '성장형 : 선발규모 6개팀 / 활동장학금 100만원'
T_HOUR = re.compile(r"^\d{1,2}:\d{2}\s*[~∼\-–]\s*\d{1,2}:\d{2} \| ")   # '10:00~12:00 | 공과대학'
ROWS_MAX = 210  # 이보다 긴 표는 나란한 행을 함께 담지 않는다


def row_kind(t):
    m = T_ROW.match(t)
    return m.group(1) if m else "시각" if T_HOUR.match(t) else ""


def row_groups(body):
    """나란히 놓인 표의 행들(본문 자리, 줄). 행 하나만 실으면 나머지가 없는 것처럼 읽힌다"""
    out, cur, kind, at = [], [], "", 0
    for x in body.split("\n"):
        t = x.strip()
        if t:
            k = row_kind(t)
            if not k or k != kind:
                if len(cur) > 1:
                    out.append(cur)
                cur, kind = [], k
            if k:
                cur.append((at, t))
        at += len(x) + 1
    if len(cur) > 1:
        out.append(cur)
    return [g for g in out if sum(len(t) + 1 for _, t in g) <= ROWS_MAX]


ROW_UNIT = "회차|차시|차|교시|학기|학점|일차|주차|단계|순위|개월|학년|월|일|부|인|명|번|팀|급|회|주|년|시"
ROW_VARY = re.compile(r"[(（][^()（）]*[)）]|(?:(?:20\d{2}\s*[.년]\s*)?\d{1,2}\s*[.월/]\s*\d{1,2}\s*[.일]?|\d+\s*(?:" + ROW_UNIT + r")?\s*(?:부터|까지|이상|이하|미만|초과|이내)?)(?:\s*[~\-–∼])?")
ROW_NAME = re.compile(r"^([^:：|]{4,60}?)\s*[:：]\s+\S")
ROW_VALUE = re.compile(r"[:：].*(?:\d\s*(?:원|만|천|%|％|명|팀|학점|회|점|시간|분의)|\d:\d\d|\d\s*[.월/]\s*\d|전액|무료|없음|않음|불가)")
SIBS_MAX = 260  # 이보다 긴 묶음은 전처럼 줄마다 따로 본다


def name_groups(body):
    """이름이 같고 괄호 안이나 숫자만 다른 줄이 셋 이상 이어진 묶음('신청학점 3학점까지 등록금 산정', '신청학점 4학점부터 ~ 6학점까지 등록금 산정', …).
    줄마다 금액, 날짜, 인원 같은 값이 적힌 것만 본다. js/reader.js의 joinRows와 같은 규칙"""
    out, cur, key = [], [], ""
    for p, t in body_rows(body) + [(0, "")]:
        t = BULLET_HEAD.sub("", t)
        m = ROW_NAME.match(t)
        k = re.sub(r"\s+|#", "", ROW_VARY.sub("#", m.group(1))) if m else ""
        if not k or k != key:
            if len(cur) >= 3 and all(ROW_VALUE.search(x) for _, x in cur) and len({ROW_NAME.match(x).group(1) for _, x in cur}) == len(cur) and sum(len(x) + 1 for _, x in cur) <= SIBS_MAX:
                out.append(cur)
            cur, key = [], k if len(k) >= 2 and not re.match(r"문의|연락처|담당", k) else ""
        if key:
            cur.append((p, t))
    return out


MONEY_RE = re.compile(r"\d\s*(?:[천백십]?\s*만|천)?\s*원(?![가-힣])|\d{1,3}(?:,\d{3})+\s*원?")
PRIZE_ROW = re.compile(r"^[\s○●◦▶□■◆·•※*\-–>]*(?:[가-하]\s*[.)]\s*|\d{1,2}\s*[.)]\s*|[①-⑳]\s*)?"
                       r"(총\s*장\s*상|대\s*상|최\s*우\s*수\s*[상작]?|우\s*수\s*[상작]?|장\s*려\s*[상작]?|입\s*[선상]|가\s*작|금\s*상|은\s*상|동\s*상|특\s*별\s*상|인\s*기\s*상|[1-9]\s*[등위]상?)"
                       r"(?:\s*[(（][^)）]*[)）])?(?:\s*\d+\s*(?:명|팀|점|편|작품))?(?:\s*[(（][^)）]*[)）])?(?:\s*(?:상금|장학금|시상금))?\s*(?:[:：]|[-–]\s*(?=[\d각]))\s*\S")
PRIZE_COUNT = re.compile(r"\d+\s*(?:명|팀|점|편|작품)|상장|상금|부상|상품|장학금|훈격|트로피|메달|기념품")
PRIZE_WHO = re.compile(r"학생|재학|휴학|졸업|신입|편입|대학원|청년|청소년|시민|국민|교직원|이수한|누구나|[가-힣]{2}자(?![가-힣])")
PRIZE_TOTAL = re.compile(r"^(?:합\s*계|총\s*계|계)\s*[:：]\s*\S")
PRIZE_MAX = 190  # 상 이름 줄이 이보다 길면 싣지 않는다. 일부만 실으면 나머지 상이 없는 것처럼 읽힌다


def prize_group(body):
    """상 이름이 차례로 적힌 줄(대상 / 최우수상 / 우수상, 1등 / 2등)과 합계 줄. js/reader.js의 prizeRun과 같은 규칙"""
    rows, best = body_rows(body), []
    i = 0
    while i < len(rows):
        got, k, last = [], i, i
        while k < len(rows) and k - last <= 3:
            t = rows[k][1]
            m = PRIZE_ROW.match(t)
            name = re.sub(r"\s", "", m.group(1)) if m else ""
            if m and (MONEY_RE.search(t) or (PRIZE_COUNT.search(t) and not (name == "대상" and PRIZE_WHO.search(t)))):   # '대상 : 본교 재학생'은 상 이름 줄이 아니다
                got.append((rows[k], name))
                last = k + 1
            elif not got or not re.match(r"※|\*\s*(?!\S{0,6}상)", rows[k][1]):
                break
            k += 1
        if len({n for _, n in got}) >= 2 and any(MONEY_RE.search(r[1]) for r, _ in got) and len(got) > len(best):
            best = [r for r, _ in got]
            col = re.match(r"[가-힣]{2,8}(?=\s)", re.split(r"[:：]\s*", best[-1][1], maxsplit=1)[-1])
            for r in rows[last:last + 16]:                                  # 같은 표에 이어진 이름 다른 상(협회상, 특별 부문)과 합계 줄
                m = re.match(r"[^:：]{2,40}?\s*[:：]\s*(\S.*)$", r[1])
                if PRIZE_TOTAL.match(r[1]):
                    best.append(r)
                    break
                if not (m and col and m.group(1).startswith(col.group(0)) and " / " in m.group(1) and MONEY_RE.search(m.group(1))):
                    break
                best.append(r)
        i = max(last, i + 1)
    return best


FILL = bool(int(os.environ.get("KAU_FILL", "1")))
FACT_RE = re.compile(r"\d\s*(?:명|원|점|학점|시간|시|분|매|부|회|개월|년|학년|학기|층|호|%|％|배|팀|건|주|일|위안|달러|엔|유로)(?![가-힣]{3})|\d:\d\d|(?:증명서|확인서|신청서|계획서|추천서|동의서|사본|등본|초본|조서|성적표|보고서|서약서)")


SUB_HEAD = re.compile(r"^(?:[가-하]\s*[.)]|\d{1,2}\s*[.)]|[■□◆◇▶●<\[【])\s*[^:：|]{2,22}$")
MARK_KIND = ((re.compile(r"[가-하]\s*\."), "가."), (re.compile(r"[가-하]\s*\)"), "가)"), (re.compile(r"\d{1,2}\s*\."), "1."), (re.compile(r"\d{1,2}\s*\)"), "1)"))
OWN_LABEL = re.compile(r"^((?:제출|신청|접수|구비|지원|필요|응모)\s?(?:서류|방법|처|기간|기한|자료|대상)|장\s?소|일\s?시|대\s?상|방\s?법)\s*[:：]\s*\S")
ITEM_NO = re.compile(r"^(?:[①-⑳]|\d{1,2}\s*[.)]|[가-하]\s*[.)])\s*")
FULL_DATE = re.compile(r"(20\d\d)\s*[.년]\s*(\d{1,2})\s*[.월]\s*(\d{1,2})")
DOES = re.compile(r"제출|접수|신청|작성|응모")


def mark_kind(t):
    return next((k for rx, k in MARK_KIND if rx.match(t)), t[:1] if not t[:1].isalnum() else "")


def line_key(t):
    return re.sub(r"\s+", "", BULLET_HEAD.sub("", t))      # 글머리표만 다른 줄은 같은 줄이다


def body_rows(body):
    out, at = [], 0
    for x in body.split("\n"):
        if x.strip():
            out.append((at, x.strip()))
        at += len(x) + 1
    return out


def owned_lines(body, today):
    """같은 이름표가 묶음마다 따로 적힌 글(가. 사전신청의 제출서류, 나. 예선 제출의 제출서류)에서 줄 → (소제목 자리, 소제목, 그 묶음의 날짜가 모두 지났는가).
    소제목 없이 줄만 실으면 다른 묶음의 답으로 읽힌다. 이름표가 조금 달라도(신청방법과 제출방법) 한 묶음은 끝나고 한 묶음은 남았으면 같이 본다"""
    cur, by, kin, last = None, collections.defaultdict(list), collections.defaultdict(list), {}
    rows = body_rows(body)
    for i, (p, t) in enumerate(rows):
        m = OWN_LABEL.match(ITEM_NO.sub("", BULLET_HEAD.sub("", t)))
        if m:
            name = re.sub(r"\s", "", m.group(1))
            by[name].append((cur, t))
            kin[re.sub(r"^(?:제출|신청|접수|구비|지원|필요|응모)(?=.)", "", name).replace("처", "방법")].append((cur, t))
        elif SUB_HEAD.match(t) and i + 1 < len(rows) and mark_kind(rows[i + 1][1]) != mark_kind(t):   # 바로 뒤가 같은 꼴이면 소제목이 아니라 목록의 한 줄이다
            cur = (p, t)
        for x in FULL_DATE.findall(t):
            last[cur] = max(last.get(cur, ""), "%s-%02d-%02d" % (x[0], int(x[1]), int(x[2])))
    out = {}
    said = lambda t: re.sub(r"[\s.,()]+", "", re.split(r"[:：]", t, maxsplit=1)[1])
    for rows in by.values():
        n = collections.Counter(said(t) for _, t in rows)
        rows = [(h, t) for h, t in rows if n[said(t)] == 1]                       # 위에서 한 말을 표나 일정에서 되풀이한 줄은 어느 묶음의 것인지 밝힐 까닭이 없다
        if len({h for h, _ in rows}) < 2:
            continue
        for h, t in rows:
            if h:
                out[line_key(t)] = (h[0], BULLET_HEAD.sub("", h[1]), False)
    for rows in kin.values():
        live = any(h and today and last.get(h, "") >= today for h, _ in rows)      # 날짜가 아직 남은 묶음이 있을 때만 끝난 묶음을 가린다
        if live and any(h and "" < last.get(h, "") < today for h, _ in rows):
            for h, t in rows:
                if h and last.get(h):
                    out[line_key(t)] = (h[0], BULLET_HEAD.sub("", h[1]), last[h] < today)
    return out


def next_stage(d, body, today):
    """일정표에서 다음에 할 일의 행: 아직 안 지난 신청·제출 구간 줄과 바로 아래의 설명 칸('예선 제출 : …까지' 아래 '보고서와 발표영상 제출')"""
    if not today:
        return []
    rows = body_rows(body)
    for p in sorted((p for p in d.get("per") or [] if p.get("role") == "apply" and p.get("label") and (p.get("end") or "") >= today), key=lambda p: p["end"]):
        for (a, x), (b, y) in zip(rows, rows[1:]):
            if line_key(x) == line_key(mask_contacts(p.get("text") or "")):
                if 8 <= len(y) <= 60 and DOES.search(y) and not re.search(r"[:：|]|\d\s*[.월/]\s*\d", y) and not re.match(r"[-•·○●▪□■◦※*①-⑳]|\d{1,2}[.)]|[가-하][.)]", y):
                    return [(a, BULLET_HEAD.sub("", x)), (b, y)]
                break
    return []


WHO_HEAD = re.compile(r"(?:신청|지원|참여|참가|접수|모집|선발|제출|수강|교육|이용)?(?:대상자?|자격(?:요건|조건)?)[:：]?")
STUDENT = re.compile(r"재학|휴학|복학|신입|편입|졸업|수료|학생|학부생|대학원생|학년|학번|누구나")
CAPACITY = re.compile(r"(?:정원|인원|규모)[:：]?(?:총|약|각)?\d+(?:명|인|팀)")
PENDING = re.compile(r"미정|추후|별도\s*안내")
CREDIT_RULE = re.compile(r"요건|자격|기준|중복|이수학점|취득학점|졸업학점|총.{0,6}학점|학점(?:이상|이하|이내|미만|초과|필수)")


def condition_groups(body, owners, skip):
    """값 추출기가 놓칠 수 있는 이수 기준과, 소제목 아래 따로 쓴 지원 자격. 나란한 기준은 한 묶음으로 본다."""
    rows = body_rows(body)
    credits, who, run = [], [], []
    for i, (p, raw) in enumerate(rows):
        t = BULLET_HEAD.sub("", raw)
        key = line_key(t)
        if not key or len(t) > MUST_LEN or key in skip or owners.get(key, (0, "", False))[2]:
            run = []
            continue
        cap = not credits and re.search(r"(?:최대|한도|상한).{0,8}\d학점", key)
        exception = run and re.match(r"[(（]?(?:단|다만)[,，]", key)
        if (re.search(r"\d학점", key) and (CREDIT_RULE.search(key) or cap or exception)
                and not re.match(r"[(（]?(?:예시?|사례)[:：)]", key)):
            if not run:
                credits.append(run)
            run.append((p, t))
        else:
            run = []
        if not who and i and STUDENT.search(key):
            q, prev = rows[i - 1]
            head = BULLET_HEAD.sub("", prev)
            if WHO_HEAD.fullmatch(line_key(ITEM_NO.sub("", head))):
                who.append([(q, head), (p, t)])
                if i + 1 < len(rows):
                    a, nxt = rows[i + 1]
                    if (mark_kind(raw) and mark_kind(raw) == mark_kind(nxt) and len(nxt) <= MUST_LEN
                            and line_key(nxt) not in skip and re.search(r"이상|이하|가능|필수|충족", nxt)):
                        who.append([(a, BULLET_HEAD.sub("", nxt))])
    return [g for g in credits if sum(line_cost(x) for _, x in g) <= SIBS_MAX] + who


def make_excerpt(d, cands, budget, values=None, today=""):
    """공지 한 건의 발췌. 먼저 평소 순서로 담아 보고, 꼭 찾는 줄(MUST)이 빠졌으면 그 줄을 앞세워 같은 글자 수 안에서 다시 담는다."""
    body = mask_contacts(d["body"])
    stage = next_stage(d, body, today)
    stage = [stage] if stage else []
    got = pick_lines(d, cands, budget, values, stage, today)
    prizes = prize_group(body)
    prize = {line_key(t) for _, t in prizes}      # '대상 : 1팀, 상금 200만원'은 상 이름이다. 누가 되는지 적은 줄로 치지 않는다
    have = [t for t in got[0].split("\n") if line_key(t) not in prize]
    owners = owned_lines(body, today)
    more = must_lines(body, have, owners, prize)
    conditions = condition_groups(body, owners, prize)
    present = {line_key(t) for t in have}
    if not more and all(line_key(t) in present for g in conditions for _, t in g):
        return got
    sibs = {line_key(t) for g in name_groups(body) for _, t in g}
    keep = [[(None, t)] for t in have if line_key(t) in sibs or any(is_must(name, rx, t) for name, rx, _ in MUST)]  # 이미 담긴 줄은 밀려나지 않게 함께 앞세운다
    rows = [(p, BULLET_HEAD.sub("", t)) for p, t in prizes[:1]]
    required = keep + ([rows] if rows else []) + more
    if conditions:
        # 대상과 함께 뽑힌 모집 규모는 보존하고, 아직 미정인 항목은 확정된 정보 뒤로 보낸다.
        quota = next((t for t in have if CAPACITY.search(line_key(t))), None)
        if quota:
            conditions.append([(None, quota)])
        required.sort(key=lambda g: any(PENDING.search(t) and not FULL_DATE.search(t) for _, t in g))
    return pick_lines(d, cands, budget, values, stage + conditions + required, today)


PLAIN_HEAD = re.compile(r"(?:기타|유의|참고|주의|안내|협조|알림)\s*사항$|(?:^|[\s.)])(?:기타|비고|내용|다\s*음|아\s*래)\s*[-:]?$")  # 무엇에 대한 줄인지 알려 주지 않는 소제목


def joined_heads(body):
    """짧은 소제목 줄과 바로 다음 줄을 이어 붙인 꼴 → 원래 두 줄(본문 자리, 글). 그런 꼴이 본문에 한 줄로도 있으면 뺀다"""
    rows, at = [], 0
    for x in body.split("\n"):
        if x.strip():
            rows.append((at, BULLET_HEAD.sub("", x.strip()).strip()))
        at += len(x) + 1
    whole = {re.sub(r"\s+", "", t) for _, t in rows}
    out = {}
    for (p, a), (q, b) in zip(rows, rows[1:]):
        if 2 <= len(a) <= 24 and len(b) >= 2 and not re.search(r"[!?…,]$", a):
            k = re.sub(r"\s+", "", a + b)
            if k not in whole:
                out.setdefault(k, ((q, b),) if PLAIN_HEAD.search(a) else ((p, a), (q, b)))
    return out


def period_rows(rows, t):
    """표에서 이름과 날짜를 합쳐 만든 기간 후보를 이웃한 원문 행으로 되돌린다. 날짜가 먼저 오는 표도 있다."""
    parts = re.split(r"(?<!\d)[:：]|\s+\|\s+", t)
    if len(parts) < 2:
        return []
    label, dates = line_key(parts[0]), line_key("".join(parts[1:]))
    if not re.search(r"\d", dates):
        return []
    for i, (_, x) in enumerate(rows):
        value = line_key(x)
        if not value or not dates.startswith(value):
            continue
        j = i + 1
        while j < len(rows) and len(value) < len(dates) and dates.startswith(value):
            value += line_key(rows[j][1])
            j += 1
        if value == dates:
            for k in (i - 1, j):
                if 0 <= k < len(rows) and label.endswith(line_key(rows[k][1])):
                    return rows[min(k, i):max(k + 1, j)]
    return []


def pick_lines(d, cands, budget, values, first, today=""):
    """①주최 줄(교내·교외 판정에 필요) ②신청·행사 구간 원문 줄 ③빠지면 안 되는 줄(first) ④근거로 자주 뽑히는 줄 순서로, 예산(글자 수) 안에서."""
    body = mask_contacts(d["body"])
    budget = min(budget, EXCERPT_MAX)
    lines, used, seen, later = [], 0, set(), []
    raw = [(p, BULLET_HEAD.sub("", t)) for p, t in body_rows(body)]
    source = {}
    for p, t in raw:
        source.setdefault(line_key(t), (p, t))
    title = bare_key(d.get("title") or "")
    joined = joined_heads(body)
    tables = row_groups(body)
    owners = owned_lines(body, today)
    prize = [(p, BULLET_HEAD.sub("", t)) for p, t in prize_group(body)]
    prize_at = {line_key(t) for _, t in prize}
    sibs = {line_key(t): g for g in name_groups(body) for _, t in g}

    def prize_rest(extra=0):
        """아직 안 실은 상 이름 줄. 다 싣지 못하면 None"""
        rest = [(p, x) for p, x in prize if line_key(x) not in seen]
        need = sum(line_cost(x) for _, x in rest)
        return None if need > PRIZE_MAX or used + extra + need > budget else rest

    def add(t, force=False, pos=None):
        nonlocal used
        t = t.strip()
        key = line_key(t)
        if not key or key in seen or MASKED_NAME.search(t) or (not force and same_title(t, title)):
            return True
        pair = joined.get(key)
        if not pair and key not in source and t in periods:
            pair = period_rows(raw, t)
        if pair:  # 근거 문장은 '2. 교환 방법'과 다음 줄을 한 줄로 이어 준다. 원문처럼 소제목과 값을 따로 실어야 읽는 쪽이 이름표를 알아본다
            fresh = [(p, x) for p, x in pair if re.sub(r"\s+", "", x) not in seen and not same_title(x, title)]
            if any(line_key(x) in prize_at for _, x in fresh):
                fresh = [(p, x) for p, x in fresh if line_key(x) not in prize_at]
                rest = prize_rest(sum(line_cost(x) for _, x in fresh))
                if rest is None:
                    return False
                fresh += rest
            if used + sum(line_cost(x) for _, x in fresh) > budget:
                return False
            for p, x in fresh:
                add(x, True, p)
            return True
        # 후보는 합쳐지거나 잘릴 수 있다. 원문 한 줄을 복원할 수 있을 때만 담는다.
        if key not in source:
            prefix = t.rstrip("…").rstrip()
            if not prefix or (not t.endswith("…") and t != org and t not in periods):
                return False
            hits = [k for k, (_, x) in source.items() if x.startswith(prefix)]
            if len(hits) != 1:
                return False
            key = hits[0]
            if key in seen:
                return True
        original_pos, t = source[key]
        if pos is None:
            pos = original_pos
        if MASKED_NAME.search(t) or (not force and same_title(t, title)):
            return True
        if not force and later is not None and is_greeting(t):
            later.append((t, pos))
            return True
        if key in prize_at and not force:                   # 상 이름 줄은 모두 싣거나 하나도 싣지 않는다
            rest = prize_rest()
            if rest is None:
                return False
            for p, x in rest:
                add(x, True, p)
            return True
        if key in owners and not force:
            hp, ht, gone = owners[key]
            if gone and later is not None:                  # 끝난 묶음의 방법이나 서류는 남은 묶음의 것을 담고 자리가 남을 때만 싣는다
                later.append((t, pos))
                return True
            if line_key(ht) not in seen:                    # 어느 묶음의 것인지 소제목과 함께 싣는다
                if used + line_cost(ht) + line_cost(t) > budget:
                    return False
                add(ht, True, hp)
        if key in sibs and not force:                       # 한 표의 여러 행은 함께 싣는다. 자리가 없으면 싣지 않는다(일부만 실으면 나머지가 없는 것처럼 읽힌다). 날짜 줄은 하나라도 싣는다
            rest = [(p, x) for p, x in sibs[key] if line_key(x) not in seen]
            if used + sum(line_cost(x) for _, x in rest) <= budget:
                for p, x in rest:
                    add(x, True, p)
                return True
            if not FULL_DATE.search(t):
                return False
        cost = line_cost(t)
        if used + cost > budget:
            return False
        seen.add(key)
        lines.append((pos, t, len(lines), force))
        used += cost
        if row_kind(t):                                     # 같은 표의 나란한 행은 모두 들어갈 때 함께 싣는다
            grp = next((g for g in tables if any(x == t for _, x in g)), [])
            rest = [(p, x) for p, x in grp if re.sub(r"\s+", "", x) not in seen]
            if rest and used + sum(line_cost(x) for _, x in rest) <= budget:
                for p, x in rest:
                    add(x, True, p)
        return True

    m = ORG_RE.search(d["body"])
    org = mask_contacts(m.group(0)) if m else ""
    c = cands.get(d["id"]) or {"all": [], "single": {}, "titled": {}, "periods": []}
    # 카드가 '날짜는 이 줄에서 읽었어요'로 보여 주는 구간 줄(기준일을 바꿔 가며 statusAt이 고르는 줄)을 먼저 담는다
    plines = list(c.get("periods") or [])
    if not plines:
        for p in sorted(d.get("per") or [], key=lambda p: 0 if p.get("role") == "apply" else 1):
            if p.get("text") and p["text"] not in plines:
                plines.append(p["text"])
    periods = [BULLET_HEAD.sub("", mask_contacts(t)).strip() for t in plines[:3]]
    if org:
        add(org, force=True)
    for t in periods:
        add(t)
    def add_values():
        # 값이 적힌 짧은 줄(최대 18학점, 팀당 1~5명): 묶음(이름 줄과 값 줄)은 통째로, 정해 둔 글자 수까지만. '얼마'를 많이 물으므로 금액이 적힌 묶음을 먼저, 나머지는 본문 순서로
        vused = 0
        groups = (values or {}).get(d["id"]) or []
        for grp in sorted(groups, key=lambda g: 0 if any(MONEY_RE.search(x["t"]) for x in g) else 1):
            texts = [BULLET_HEAD.sub("", mask_contacts(x["t"])) for x in grp]  # 근거 문장과 같게 줄 앞 글머리표는 뗀다
            need = sum(line_cost(t.strip()) for t in texts if line_key(t) not in seen)
            if vused + need > VALUE_BUDGET or used + need > budget:
                continue
            for x, t in zip(grp, texts):
                add(t, pos=x["p"])
            vused += need

    for grp in first:
        if used + sum(line_cost(t) for _, t in grp if line_key(t) not in seen) <= budget:
            for p, t in grp:
                add(t, pos=p)
    if prize:
        add(prize[0][1], pos=prize[0][0])                    # 상금은 대회 공지에서 많이 묻는 값이다. 자리가 있으면 통째로 먼저 싣는다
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
    # 자리가 남으면 숫자나 서류 이름처럼 답이 되는 말이 적힌 줄을 본문 순서로 더 담는다
    if FILL and budget - used > 12:
        for t in (BULLET_HEAD.sub("", x).strip() for x in body.split("\n")):
            if 5 < len(t) <= 110 and FACT_RE.search(t):
                add(t)
        # 숫자가 없어도 '학생회관 학생식당 : 미운영'처럼 이름과 짧은 값으로 적은 줄은 답이 된다
        for t in (BULLET_HEAD.sub("", x).strip() for x in body.split("\n")):
            if PAIR_LINE.match(t) and not PAIR_SKIP.match(t):
                add(t)
    rest, later = later, None
    for t, p in rest:
        add(t, pos=p)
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


PAIR_LINE = re.compile(r"^[가-힣A-Za-z][^:：|]{1,27}[:：]\s*[^\s:：][^:：|]{0,39}$")
PAIR_SKIP = re.compile(r"^(?:목\s*적|취\s*지|배\s*경|붙\s*임|첨\s*부|별\s*첨|https?|참\s*고|비\s*고|기\s*타|(?:이\s*)?메\s*일|e-?mail|mail|연\s*락\s*처|전\s*화|휴\s*대|핸드폰|tel|담\s*당|성\s*명|이\s*름|pw|id|비밀\s*번호|아이디)|.*\[(?:메일|전화|휴대폰|번호)\]\s*$"
                       r"|[^:：]*(?:id|pw|아이디|비밀\s*번호|암호|인증\s*키)\s*[:：]"
                       r"|[^:：]+[:：]\s*(?:(?:총\s*)?\d+\s*(?:종|부|건|가지|매)|\[?\s*(?:붙임|첨부|별첨|별도|추후|하단|아래|상기|상세).*)$", re.I)   # 몇 종인지만 적었거나 다른 곳을 보라고만 한 줄은 답이 되지 않는다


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
    # '12월 15일 ~ 모집 시 마감'처럼 끝나는 날 대신 조건을 적은 줄. 목록 파일에는 줄 글을 싣지 않으므로 그 말만 남겨, 첫 화면에서도 마감으로 잘못 보이지 않게 한다(js/agent.js의 untilFilled와 같은 규칙)
    if p.get("form") == "single" and p.get("start") and p.get("start") == p.get("end"):
        m = UNTIL_FILLED_RE.search(p.get("text") or "")
        if m:
            o["until"] = re.sub(r"\s+", " ", m.group(1)).strip()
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
    values, scope = run_values(src, corpus_path) if a.excerpt_chars > 0 else ({}, None)
    pos = {d["id"]: i for i, d in enumerate(docs)}
    hb_rows, buckets, bucket_n = [], {}, collections.Counter()
    stats = collections.Counter()
    today = str((corpus.get("meta") or {}).get("built") or "")[:10]
    for d in docs:
        if not d.get("hb"):
            continue
        key = quarter_key(d, d["code"])
        budget = a.excerpt_chars
        if a.max_ratio > 0:
            budget = max(min(budget, a.min_chars), min(budget, int(len(d["body"]) * a.max_ratio)))
        ex, org = make_excerpt(d, cands, budget, values, today) if a.excerpt_chars > 0 else ("", "")
        if a.excerpt_chars <= 0:
            m = ORG_RE.search(d["body"])
            org = mask_contacts(m.group(0)) if m else ""
        row = {"i": pos[d["id"]], "bl": d["bl"], "k": key}
        for k in ("pin", "roll", "amend", "ocr", "ir"):
            if d.get(k):
                row[k] = True
        if d.get("tm"):
            row["tm"] = d["tm"]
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
        if scope and d["id"] in scope:
            row["sc"] = 1 if scope[d["id"]] == "in" else 2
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
    ix = {"v": 1, "sc": int(scope is not None), "meta": meta, "base_url": BASE_URL, "boards": boards, "depts": depts, "n": len(docs), "cols": cols, "ov": ov,
          "kwd": kwd, "hb": hb_rows, "buckets": dict(sorted(bucket_n.items()))}
    data = out / "data"
    write_json(data / "corpus_index.json", ix)
    for k, v in buckets.items():
        write_json(data / "bodies" / (k + ".json"), v)
    return meta["slim"]


def verify_slim(src, out, cpath):
    r = subprocess.run(["node", str((src / "tests" / "roundtrip_slim.js")), str(out / "data"), str(cpath)], capture_output=True, text=True)
    print(r.stdout.strip())
    if r.returncode != 0:
        print(r.stderr[:800], file=sys.stderr)
        die("라운드트립 검증 실패(slim 데이터가 원본 메타와 다름)")


def main():
    ap = argparse.ArgumentParser(description="KAU 공지 도우미 공개용 데이터 만들기")
    ap.add_argument("--src", default=str(ROOT / "prototype" if (ROOT / "prototype").is_dir() else ROOT), help="검색 코드(js/)가 있는 폴더. 기본은 저장소 루트")
    ap.add_argument("--corpus", default="", help="말뭉치 파일(기본: <src>/data/corpus.json)")
    ap.add_argument("--out", default="", help="출력 폴더(기본: <루트>/dist_slim). 이 아래 data/ 를 만든다")
    ap.add_argument("--excerpt-chars", type=int, default=EXCERPT_MAX, help="공지당 발췌 최대 글자 수(%d 이하)" % EXCERPT_MAX)
    ap.add_argument("--kw", type=int, default=16, help="공지당 검색용 키워드 수")
    ap.add_argument("--max-ratio", type=float, default=0.0, help="발췌가 본문 길이에서 차지할 수 있는 비율 상한(0이면 끔). 짧은 공지를 통째로 싣지 않으려는 장치")
    ap.add_argument("--min-chars", type=int, default=120, help="비율 상한을 쓸 때 발췌 최소 글자 수")
    ap.add_argument("--mask-all-mail", action="store_true", help="학교 메일(@kau.ac.kr)도 [메일]로 가린다(담당자 개인 메일 노출이 걱정될 때)")
    ap.add_argument("--no-verify", action="store_true")
    a = ap.parse_args()
    if a.mask_all_mail:
        global MASK_ALL_MAIL
        MASK_ALL_MAIL = True
        os.environ["KAU_MASK_ALL_MAIL"] = "1"
    if not 0 <= a.excerpt_chars <= EXCERPT_MAX:
        die("--excerpt-chars 는 0 이상 %d 이하로 두세요" % EXCERPT_MAX)
    src = Path(a.src).resolve()
    cpath = Path(a.corpus).resolve() if a.corpus else src / "data" / "corpus.json"
    out = Path(a.out).resolve() if a.out else ROOT / "dist_slim"
    if not cpath.exists():
        die("말뭉치가 없습니다: %s (engine/build_corpus.py 로 먼저 만드세요)" % cpath)
    if not (src / "js").is_dir():
        die("검색 코드가 없습니다: %s" % (src / "js"))
    if out.exists():
        shutil.rmtree(out)
    (out / "data").mkdir(parents=True)
    corpus = json.loads(cpath.read_text(encoding="utf-8"))
    # 별칭·메뉴·연락처 파일은 말뭉치와 같은 폴더에 있으면 그것을 쓴다(말뭉치를 다른 폴더에 만들었을 때)
    d = cpath.parent if (cpath.parent / "alias.json").exists() else src / "data"
    alias = json.loads((d / "alias.json").read_text(encoding="utf-8"))
    for f in ("alias.json", "menus.json", "contacts.json", "changes.json"):
        if (d / f).exists():
            shutil.copy2(d / f, out / "data" / f)
    slim = build_slim(corpus, alias, src, cpath, out, a)
    files = [f for f in (out / "data").rglob("*") if f.is_file()]
    print("공개용 데이터: %s 파일 %d개, %.2f MB" % (out / "data", len(files), sum(f.stat().st_size for f in files) / 1e6))
    print("slim:", json.dumps(slim, ensure_ascii=False))
    if not a.no_verify:
        verify_slim(src, out, cpath)


if __name__ == "__main__":
    main()

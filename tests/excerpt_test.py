#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""공개용 발췌 고르기(pipeline/build_public.py) 시험. 지어낸 공지만 쓴다.

  python3 tests/excerpt_test.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "pipeline"))
import build_public as bp  # noqa: E402

passed, fails = 0, []


def ok(name, cond, got):
    global passed
    if cond:
        passed += 1
    else:
        fails.append("%s\n     나온 것: %s" % (name, got))


def excerpt(title, body, budget=360, picked=(), periods=(), per=(), today=""):
    d = {"id": "n1", "title": title, "body": "\n".join(body), "per": list(per)}
    cands = {"n1": {"all": [{"t": t, "w": 1} for t in picked], "single": {}, "titled": {}, "periods": list(periods)}}
    return [x for x in bp.make_excerpt(d, cands, budget, {}, today)[0].split("\n") if x]


HELLO = "멘토링에 관심을 가져 주신 학생 여러분께 감사드리며 접수기간을 아래와 같이 연장하오니 많은 관심과 참여 바랍니다."
ROWS = ["성장형 : 선발규모 6개팀 / 활동장학금 100만원", "도약형 : 선발규모 4개팀 / 활동장학금 200만원"]
BODY = ["멘토링 접수기간 연장 안내", HELLO, "1. 선발규모", *ROWS, "신청방법 : 역량관리시스템 온라인 신청", "■ 접수기간 : 2026. 9. 1.(화) ~ 9. 20.(일)", "문의 : help@kau.ac.kr"]

x = excerpt("멘토링 접수기간 연장 안내", BODY, 180, [HELLO, ROWS[0]], ["■ 접수기간 : 2026. 9. 1.(화) ~ 9. 20.(일)"])
ok("표의 행은 함께 싣는다", ROWS[0] in x and ROWS[1] in x, x)
ok("알리는 말뿐인 줄은 자리가 없으면 뺀다", HELLO not in x, x)
ok("제목을 되풀이한 줄은 싣지 않는다", "멘토링 접수기간 연장 안내" not in x, x)
ok("구간 줄도 글머리표를 뗀다", "접수기간 : 2026. 9. 1.(화) ~ 9. 20.(일)" in x, x)
ok("메일만 적힌 문의처도 챙긴다", "문의 : help@kau.ac.kr" in x, x)
ok("신청 방법을 챙긴다", "신청방법 : 역량관리시스템 온라인 신청" in x, x)
x = excerpt("멘토링 접수기간 연장 안내", BODY, 360, [HELLO])
ok("자리가 남으면 알리는 말도 싣는다", HELLO in x, x)

big = ["%d조 : 정원 %d명 / 장소 강의동 %d호" % (i, i + 10, i + 100) for i in range(1, 21)]
x = excerpt("조 편성 안내", ["조 편성", *big], 360, [big[4]])
ok("긴 표는 행을 모두 끌어오지 않는다", big[4] in x and len(x) < 20, x)

hours = ["10:00~12:00 | 공과대학", "13:00~14:00 | 경영대학", "16:00~17:00 | 항공운항전공"]
x = excerpt("꾸러미 배부 안내", ["배부 시간", *hours], 200, [hours[0]])
ok("시각으로 나눈 줄도 함께 싣는다", all(h in x for h in hours), x)

# 단계마다 내는 것이 다른 글: 끝난 단계의 서류를 지금 낼 것으로 읽히게 싣지 않는다
STAGE = ["대회 안내문", "1. 일정", "참가 신청 : 2026. 9. 1.(화) ~ 9. 11.(금)", "지원서 1부 제출", "본심 제출 : 2026. 10. 9.(금) 18:00까지", "보고서와 발표 자료(3종) 제출",
         "가. 참가 신청", "제출서류 : 참가 지원서 1부", "제출방법 : 온라인 설문", "나. 본심 제출", "제출서류 : 3종", "제출방법 : 역량관리시스템에 올리기", "제출기한 : 2026. 10. 9.(금)",
         "궁금한 점은 help@kau.ac.kr 로 문의해 주시기 바랍니다.", "문의처 : 대회 운영팀 02-300-0000"]
PER = [{"role": "apply", "label": "참가 신청", "start": "2026-09-01", "end": "2026-09-11", "text": STAGE[2]}, {"role": "apply", "label": "본심 제출", "end": "2026-10-09", "text": STAGE[4]}]
STAGE.insert(9, "신청기한 : 2026. 9. 11.(금)")
DOCS, HOW = STAGE[7], STAGE[12]
x = excerpt("로봇 만들기 대회", STAGE, 170, [DOCS, HOW], [STAGE[2]], PER, "2026-09-20")
ok("다음에 할 일의 일정과 내는 것을 함께 싣는다", STAGE[4] in x and STAGE[5] in x, x)
ok("끝난 단계의 서류는 남은 단계 것 뒤로 물린다", DOCS not in x, x)
ok("묶음마다 다른 방법은 소제목과 함께 싣는다", HOW in x and x[x.index(HOW) - 1] == "나. 본심 제출", x)
ok("몇 종인지만 적은 줄은 서류로 치지 않는다", "제출서류 : 3종" not in x, x)
ok("이름표로 적은 문의처를 먼저 싣는다", STAGE[15] in x and STAGE[14] not in x, x)
x = excerpt("방학 중 식당 운영 안내", ["운영기간 : 2026. 12. 22.(화) ~ 2027. 2. 26.(금)", "학생회관 분식코너 : 미운영", "우주센터 식당 : 운영 (11:30 ~ 13:30)", "세부내용 : 붙임 참조", "담당자 : 홍길동"], 360, [], ["운영기간 : 2026. 12. 22.(화) ~ 2027. 2. 26.(금)"], (), "2026-12-25")
ok("숫자가 없어도 이름과 짧은 값으로 적은 줄을 싣는다", "학생회관 분식코너 : 미운영" in x, x)
ok("다른 곳을 보라고만 한 줄과 사람 이름은 싣지 않는다", not any("붙임" in t or "담당자" in t for t in x), x)
x = excerpt("로봇 만들기 대회", STAGE, 190, [DOCS, HOW], [STAGE[2]], PER, "2026-09-03")
ok("신청 기간에는 신청 서류를 싣는다", DOCS in x and STAGE[3] in x, x)
x = excerpt("위인전 읽기 특강", ["일시 : 2026.09.29.(화) 17:00~19:00", "장소 : 강의동 205호", "□ 특강 일정", "일시 : 2026.09.29(화) 17:00~19:00", "강의 : 100분"], 360, ["일시 : 2026.09.29(화) 17:00~19:00"], (), (), "2026-09-20")
ok("같은 값을 되풀이한 줄에는 소제목을 붙이지 않는다", "특강 일정" not in " ".join(x), x)

# 상 이름 줄은 모두 싣거나 하나도 싣지 않는다. 일부만 실으면 나머지 상이 없는 것처럼 읽힌다
PRIZE = ["시상내역", "대상 : 1팀 / 상금 90만원", "최우수상 : 2팀 / 상금 각 40만원", "우수상 : 3팀 / 상금 각 20만원"]
CONTEST = ["참가대상 : 본교 학부 재학생", "접수기간 : 2026. 9. 1.(화) ~ 9. 20.(일)", "신청방법 : 역량관리시스템 온라인 신청", *PRIZE, "문의 : help@kau.ac.kr"]
x = excerpt("로봇 만들기 대회", CONTEST, 360, [PRIZE[1]], [CONTEST[1]])
ok("상 이름 줄을 모두 싣는다", all(t in x for t in PRIZE[1:]), x)
x = excerpt("로봇 만들기 대회", CONTEST, 90, [PRIZE[1]], [CONTEST[1]])
ok("다 못 실으면 상 이름 줄은 하나도 싣지 않는다", not any(t in x for t in PRIZE[1:]), x)
LONG = ["대상 : 보험과 은행 분야에서 1팀 / 상금 90만원", *["%s : 보험과 은행 분야 1팀, 증권과 자산운용 분야 1팀, 경제 분야 1팀 / 상금 각 40만원" % n for n in ("최우수상", "우수상", "장려상")]]
x = excerpt("로봇 만들기 대회", ["접수기간 : 2026. 9. 1.(화) ~ 9. 20.(일)", "시상내역", *LONG, "문의 : help@kau.ac.kr"], 360, [LONG[0], "시상내역"], ["접수기간 : 2026. 9. 1.(화) ~ 9. 20.(일)"])
ok("상 이름 줄이 너무 길면 소제목과 이어진 줄도 싣지 않는다", not any(t in x for t in LONG), x)
ok("신청 대상을 적은 줄은 상 이름이 아니다", bp.prize_group("대상 : 본교 재학생\n우수 : 별도 안내") == [] and len(bp.prize_group("\n".join(["대상 : 본교 재학생 및 휴학생", "1등 : 1명 / 장학금 60만원", "2등 : 2명 / 장학금 40만원"]))) == 2, bp.prize_group("대상 : 본교 재학생 및 휴학생\n1등 : 1명 / 장학금 60만원\n2등 : 2명 / 장학금 40만원"))

# 이름이 같고 숫자만 다른 줄(한 표의 여러 행)도 모두 싣거나 하나도 싣지 않는다
FEES = ["신청학점 3학점까지 등록금 산정 : 등록금의 6분의 1", "신청학점 4학점부터 ~ 6학점까지 등록금 산정 : 등록금의 3분의 1", "신청학점 7학점부터 ~ 9학점까지 등록금 산정 : 등록금의 2분의 1", "신청학점 10학점이상 등록금 산정 : 등록금 전액"]
BILL = ["등록기간 : 2026. 9. 10.(목) ~ 9. 14.(월)", *FEES, "문의 : help@kau.ac.kr"]
x = excerpt("학점등록 안내", BILL, 360, [FEES[0], FEES[3]], [BILL[0]])
ok("한 표의 여러 행을 모두 싣는다", all(t in x for t in FEES), x)
x = excerpt("학점등록 안내", BILL, 110, [FEES[0], FEES[3]], [BILL[0]])
ok("다 못 실으면 하나도 싣지 않는다", not any(t in x for t in FEES), x)
ROUND = ["%d회차 등록기간 : 2026. %d. 24.(월) ~ 2026. %d. 28.(금)" % (k, 7 + k, 7 + k) for k in (1, 2, 3, 4)]
x = excerpt("분할납부 안내", [*ROUND, "문의 : help@kau.ac.kr"], 100, [ROUND[1]], [ROUND[1]])
ok("날짜가 적힌 줄은 하나라도 싣는다", ROUND[1] in x, x)
x = bp.name_groups("\n".join(["Step 1 : 녹음 파일 제출", "Step 2 : 녹음 파일 분석", "Step 3 : 상담 진행", "문의(본관) : 02-300-0001", "문의(별관) : 02-300-0002", "문의(기숙사) : 02-300-0003"]))
ok("값이 없는 줄이나 문의처는 표로 보지 않는다", x == [], x)

for t, want in [("재학생 여러분의 많은 관심과 참여 바랍니다. 자세한 내용은 다음과 같습니다.", True), ("신청서는 아래와 같이 역량관리시스템에서 제출하시기 바랍니다.", False),
                ("2026학년도 1학기 등록금 납부를 다음과 같이 안내하오니 참고 바랍니다.", True), ("9월 3일까지 아래와 같이 신청하시기 바랍니다.", False)]:
    ok("알리는 말인지: " + t, bp.is_greeting(t) is want, bp.is_greeting(t))

print("발췌 고르기 시험 통과 %d 실패 %d" % (passed, len(fails)))
for f in fails:
    print("  실패:", f)
sys.exit(1 if fails else 0)

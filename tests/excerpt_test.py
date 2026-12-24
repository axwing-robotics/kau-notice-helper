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


def excerpt(title, body, budget=360, picked=(), periods=()):
    d = {"id": "n1", "title": title, "body": "\n".join(body), "per": []}
    cands = {"n1": {"all": [{"t": t, "w": 1} for t in picked], "single": {}, "titled": {}, "periods": list(periods)}}
    return [x for x in bp.make_excerpt(d, cands, budget, {})[0].split("\n") if x]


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

for t, want in [("재학생 여러분의 많은 관심과 참여 바랍니다. 자세한 내용은 다음과 같습니다.", True), ("신청서는 아래와 같이 역량관리시스템에서 제출하시기 바랍니다.", False),
                ("2026학년도 1학기 등록금 납부를 다음과 같이 안내하오니 참고 바랍니다.", True), ("9월 3일까지 아래와 같이 신청하시기 바랍니다.", False)]:
    ok("알리는 말인지: " + t, bp.is_greeting(t) is want, bp.is_greeting(t))

print("발췌 고르기 시험 통과 %d 실패 %d" % (passed, len(fails)))
for f in fails:
    print("  실패:", f)
sys.exit(1 if fails else 0)

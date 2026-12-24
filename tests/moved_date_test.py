#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""화살표로 고친 날짜 읽기(engine/period_extract.py) 시험. 지어낸 공지만 쓴다.

  python3 tests/moved_date_test.py
"""
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "engine"))
import period_extract as pe  # noqa: E402

passed, fails = 0, []


def dates(line, title="가상 경진대회 안내", base=date(2026, 12, 1)):
    got = pe.extract(line, base, title)
    return sorted((p["start"], p["end"]) for p in (got["periods"] if isinstance(got, dict) else got))


def ok(name, line, want, **kw):
    global passed
    got = dates(line, **kw)
    if got == sorted(want):
        passed += 1
    else:
        fails.append("%s\n     나온 것: %s" % (name, got))


ok("하루를 옮긴 줄은 새 날만 읽는다", "현장 심사 및 시상식 : 2027. 3. 11.(목) → 2027. 3. 18.(목)", [("2027-03-18", "2027-03-18")])
ok("기간을 통째로 옮긴 줄은 새 기간만 읽는다", "결과물 평가 : 2027. 2. 24. ~ 3. 5. → 2027. 3. 3.(수) ~ 3. 11.(목)", [("2027-03-03", "2027-03-11")])
ok("몇 주인지 덧붙인 줄도 같다", "개발 기간 : 2027. 1. 25. ~ 2. 23.(약 4주) → 2027. 1. 22.(금) ~ 3. 2.(화)(약 5주)", [("2027-01-22", "2027-03-02")])
ok("마감만 늦춘 줄은 시작일과 새 마감을 잇는다", "접수기간 : 2026. 12. 7.(월) 09:00 ~ 2026. 12. 14.(월) -> 12. 21.(월) 17:00 까지", [("2026-12-07", "2026-12-21")])
ok("바뀐 마감을 이미 적은 줄의 덧붙임은 읽지 않는다", "신청기간 : 2026.12.01. ~ 2026.12.25.(12.4. → 12.25. 기간 연장)", [("2026-12-01", "2026-12-25")])
ok("쉬는 날과 보강일을 이은 줄은 둘 다 읽는다", "2027년 5월 5일(수) 어린이날 → 2027년 6월 18일(금) 보강", [("2027-05-05", "2027-05-05"), ("2027-06-18", "2027-06-18")])
ok("차례를 적은 줄은 그대로 둔다", "접수 2027. 1. 4. → 심사 2027. 1. 11. → 발표 2027. 1. 18.", [("2027-01-04", "2027-01-04"), ("2027-01-11", "2027-01-11"), ("2027-01-18", "2027-01-18")])
ok("화살표가 없는 줄은 달라지지 않는다", "접수기간 : 2026. 12. 7.(월) ~ 12. 14.(월)", [("2026-12-07", "2026-12-14")])

print("고친 날짜 읽기 시험 통과 %d 실패 %d" % (passed, len(fails)))
for f in fails:
    print("  실패:", f)
sys.exit(1 if fails else 0)

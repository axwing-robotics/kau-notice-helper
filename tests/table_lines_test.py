#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""표 옮기기(engine/table_lines.py) 시험. 지어낸 표만 쓴다. beautifulsoup4가 있어야 돈다.

  python3 tests/table_lines_test.py
"""
import sys
from pathlib import Path

from bs4 import BeautifulSoup

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "engine"))
from table_lines import table_lines  # noqa: E402

passed, fails = 0, []


def cell(c):
    return [x.strip() for x in c.get_text("\n").split("\n") if x.strip()]


def table(rows, head=False):
    """rows: 칸 글의 목록. 칸이 (글, 'rowspan', 2)이면 합친 칸"""
    out = []
    for i, r in enumerate(rows):
        tag = "th" if head and not i else "td"
        tds = []
        for c in r:
            text, attr = (c[0], ' %s="%d"' % c[1:]) if isinstance(c, tuple) else (c, "")
            tds.append("<%s%s>%s</%s>" % (tag, attr, text.replace("\n", "<br>"), tag))
        out.append("<tr>%s</tr>" % "".join(tds))
    return BeautifulSoup("<table>%s</table>" % "".join(out), "html.parser").table


def eq(name, rows, want, **kw):
    global passed
    got = table_lines(table(rows, **kw), cell)
    if got == want:
        passed += 1
    else:
        fails.append("%s\n     나온 것: %s\n     기대: %s" % (name, got, want))


eq("이름 칸과 날짜 칸, 비고",
   [["구분", "일정", "비고"], ["신청기간", "11. 10.(화) 10:00 ~ 11. 11.(수) 17:00", "선착순"], ["결과 발표", "11. 20.(금)", "-"]],
   ["구분 | 일정 | 비고", "신청기간 : 11. 10.(화) 10:00 ~ 11. 11.(수) 17:00", "선착순", "결과 발표 : 11. 20.(금)"])
eq("값 칸이 여럿이면 열 이름을 붙인다",
   [["구분", "선발규모", "활동장학금"], ["성장형", "6개팀", "100만원"], ["도약형", "4개팀", "200만원"]],
   ["구분 | 선발규모 | 활동장학금", "성장형 : 선발규모 6개팀 / 활동장학금 100만원", "도약형 : 선발규모 4개팀 / 활동장학금 200만원"])
eq("변경 전과 변경 후를 가른다",
   [["구분", "변경 전", "변경 후"], ["접수기간", "9. 1.(화) ~ 9. 9.(수)", "9. 20.(일)까지"], ["출석 비율", "30%", "40%"]],
   ["구분 | 변경 전 | 변경 후", "접수기간 : 변경 전 9. 1.(화) ~ 9. 9.(수) / 변경 후 9. 20.(일)까지", "출석 비율 : 변경 전 30% / 변경 후 40%"])
eq("한 줄뿐인 변경 표도 나란히 적는다", [["구분", "변경 전", "변경 후"], ["접수기간", "9. 1.(화) ~ 9. 9.(수)", "9. 20.(일)까지"]],
   ["구분 | 변경 전 | 변경 후", "접수기간 : 변경 전 9. 1.(화) ~ 9. 9.(수) / 변경 후 9. 20.(일)까지"])
eq("값이 한 줄뿐인 '일자 | 시간 | 장소'는 일시로 잇는다",
   [["일자", "시간", "장소"], ["26.08.19(수)", "05:00 - 08:00", "운동장"]],
   ["일시 : 26.08.19(수) 05:00 - 08:00", "장소 : 운동장"])
eq("여러 줄이면 날짜, 시각, 장소를 한 줄에 둔다",
   [["일자", "시간", "장소"], ["9. 1.(화)", "10:00 - 12:00", "강의동 106호"], ["9. 2.(수)", "13:00 - 15:00", "강의동 107호"]],
   ["일자 | 시간 | 장소", "9. 1.(화) | 10:00 - 12:00 | 강의동 106호", "9. 2.(수) | 13:00 - 15:00 | 강의동 107호"])
eq("아래로 합친 칸은 줄마다 되풀이한다",
   [["구분", "학과", "정원"], [("공과대학", "rowspan", 2), "기계공학과", "30명"], ["신소재공학과", "20명"]],
   ["구분 | 학과 | 정원", "공과대학 기계공학과 : 30명", "공과대학 신소재공학과 : 20명"])
eq("화살표로 이은 차례는 한 줄로", [["신청", "→", "심사", "→", "발표"]], ["신청 → 심사 → 발표"])
eq("한 칸짜리 틀은 손대지 않는다", [["행사 안내문"]], None)
eq("이름이 줄줄이 든 표는 옮기지 않는다", [["학번", "성명"], ["20261234", "가나다"], ["20265678", "라마바"]], None)

print("표 옮기기 시험 통과 %d 실패 %d" % (passed, len(fails)))
for f in fails:
    print("  실패:", f)
sys.exit(1 if fails else 0)

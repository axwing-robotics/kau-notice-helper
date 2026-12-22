#!/usr/bin/env bash
# 질문 API 데우기: 서비스가 막 떴거나 자료가 바뀐 뒤 첫 질문이 느리지 않게 미리 몇 번 불러 둔다. 답은 버린다.
API="${1:-http://127.0.0.1:8795}"
for i in $(seq 1 60); do
  curl -s -o /dev/null --max-time 5 "$API/mcp/health" && break
  sleep 0.5
done
ok=0
while IFS= read -r q; do
  [ -n "$q" ] || continue
  curl -s -o /dev/null --max-time 30 "$API/api/chat" -H 'Content-Type: application/json' \
    --data "$(python3 -c 'import json,sys; print(json.dumps({"question": sys.argv[1]}, ensure_ascii=False))' "$q")" && ok=$((ok + 1))
done <<'Q'
지금 신청할 수 있는 장학금 알려줘
수강신청 기간 언제야
휴학 신청 방법 알려줘
이번 주에 마감되는 공지 알려줘
졸업 요건 알려줘
생활관 신청 자격이 어떻게 돼
계절학기 수강료 얼마야
현재 신청 가능한 공모전 알려줘
학생증 재발급 문의처 알려줘
등록금 납부 기간과 방법 알려줘
일반공지에서 지금 신청할 수 있는 교내 행사 알려줘
학교 밖 기관이 여는 대회 중에 접수 중인 것 알려줘
학사공지에서 이번 달에 마감되는 것 알려줘
교무팀 전화번호 알려줘
Q
[ "$ok" -gt 0 ]

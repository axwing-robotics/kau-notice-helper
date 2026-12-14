# AI 2종 독립 라벨 (2026-12-15)

사람 라벨러 대신 서로 다른 모델 계열 2종이 같은 지침(`label_guide.md`)으로 서로 보지 않고 정답을 달았다.

- 라벨러 A: Claude Sonnet 5.5, 라벨러 B: GPT 6.1 Sol (각각 하위 에이전트로 실행)
- 개발 표본: `labeling/date_label_items.json` 300건 중 본문 30자 미만 61건(`auto_unreadable.json`)을 뺀 239건을 5조각으로 나눠 A·B가 모두 라벨(`out_A_1..5.json`, `out_B_1..5.json`)
- 새 표본: 개발 표본과 겹치지 않는 무작위 80건(`shard_v1_items.json`, 시드 51515)을 A·B가 라벨(`out_A_v1.json`, `out_B_v1.json`)
- 끝 날짜가 같으면 합의, 갈리면 "주된 신청 구간" 원칙으로 판정(`adjudicated.json`, `adjudicated_v1.json`). 신청이 아닌 단계(납부, 취소, 심사 자료 제출)는 정답에서 빼고, 신청인지 결과 공고인지 애매한 건은 `either`로 두어 점수에서 뺀다.
- 대조: `node labeling/compare_ai_labels.js <폴더> <판정 파일>`, 새 표본은 `TAGS=v1`을 앞에 붙인다.

한계: 두 라벨러 모두 AI이고 본문 글자만 봤다. 판정 원칙은 개발자 쪽이 정했다. 사람 검수를 거치지 않았다.

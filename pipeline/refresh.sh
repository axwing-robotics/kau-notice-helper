#!/usr/bin/env bash
# 일반 실행은 합성 게시판으로 재현한다. 실제 수집은 명시한 경우에만 수행한다.
# bash pipeline/refresh.sh --live --work-dir <저장소 밖에 새로 만들 폴더>
set -euo pipefail
cd "$(dirname "$0")/.."
exec "${PYTHON:-python3}" scripts/rebuild_local.py "$@"

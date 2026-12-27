#!/usr/bin/env bash
# Run on the existing private refresh host, after deploying one complete checkout.
set -euo pipefail
BASE=${KAU_BASE:-/opt/kau-refresh}
APP=$BASE/S/artifacts/app
CODE=${KAU_CODE:-/opt/kau/app}
[ -d "$APP" ] && [ -f "$CODE/mcp/notice_evidence.js" ] || { echo '운영 폴더와 전체 소스가 필요합니다.' >&2; exit 1; }
for dir in collector engine pipeline; do mkdir -p "$APP/$dir"; done
install -m 644 "$CODE"/collector/*.py "$APP/collector/"
install -m 644 "$CODE"/engine/*.py "$APP/engine/"
install -m 644 "$CODE"/pipeline/{index_attachments.py,smoke_api.js,pii_scan.py} "$APP/pipeline/"
install -m 755 "$CODE/pipeline/refresh_aws.sh" "$APP/pipeline/refresh_aws.sh"

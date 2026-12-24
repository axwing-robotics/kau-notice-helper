# 언어모델 프록시 (네이버 클라우드 서버 배포본)

구조: 브라우저(GitHub Pages) -> `https://kau.211-233-211-203.sslip.io/llm` (Caddy, 자동 HTTPS) -> `kau_llm_proxy.py`(127.0.0.1:8793, 키는 환경변수) -> Kimi API(kimi-k3.1-pro, 추론 끔: 약 3초).

`kau_llm_proxy.py`는 파이썬 표준 라이브러리만 쓴다. 이 폴더의 `llm_proxy.js`(Cloudflare Worker용)는 같은 규격의 대안 구현이다.

## 비용과 안전장치

- 서버가 직접 지킨다: 누적 4.5달러, 하루 1달러, IP당 분당 8회·하루 80회. 상한에 닿으면 503/429를 돌려주고 화면은 코드가 만든 문장으로 되돌아간다.
- 비용은 응답의 토큰 사용량으로 센다(입력 100만 토큰당 2달러, 출력 10달러 기준, 캐시 할인은 보수적으로 무시). 한 번 호출은 대략 0.004~0.01달러다.
- Kimi 쪽에서도 키를 이 서버 공인 IP(211.233.211.203/32)에서만 쓰도록 액세스 정책을 걸어 두었고, 잔액 알림을 11달러로 설정했다. 키가 새도 다른 곳에서는 쓸 수 없다.
- 비상 정지: 서버에서 `sudo touch /var/lib/kau-proxy/DISABLED` 하면 모든 호출이 503이다(지우면 재개).
- 상태 확인: `curl https://kau.211-233-211-203.sslip.io/health` (누적·오늘 사용액, 키는 나오지 않음).

## 개인정보

- 서버로 가는 것: 브라우저가 가린 질문(학번·전화·메일·주민번호 형태 제거)과 답 카드의 공개 공지 발췌뿐이다.
- 서버는 질문·공지 내용을 로그나 상태 파일에 쓰지 않는다. 호출 수와 토큰·금액 합계만 쓴다.
- 시스템 프롬프트는 서버가 정한다. 브라우저가 보낸 `system` 값은 무시한다.

## 배포 절차

1. `kauproxy` 계정과 폴더 만들기: `useradd --system --no-create-home --shell /usr/sbin/nologin kauproxy`, `/opt/kau-proxy`, `/var/lib/kau-proxy`(소유 kauproxy).
2. `kau_llm_proxy.py`를 `/opt/kau-proxy/`에, `deploy/env.example`을 `/etc/kau-proxy.env`로 복사해 키를 넣고 권한 600.
3. `deploy/kau-llm-proxy.service`를 `/etc/systemd/system/`에 두고 `systemctl enable --now kau-llm-proxy`.
4. `deploy/Caddyfile.snippet`을 Caddyfile에 덧붙이고 `caddy validate` 후 `systemctl reload caddy`.
5. 지금 화면은 이 프록시를 부르지 않는다. 다시 붙일 때 `js/llm_adapter.js`의 `makeClient({ endpoint })`에 위 주소를 넣는다.

시험: `python3 worker/kau_llm_proxy_test.py` (가짜 상류 서버로 12개 점검, 실제 API 호출 없음).

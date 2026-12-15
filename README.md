# KAU 공지 도우미

한국항공대학교 일반공지·학사공지를 읽고, 질문한 순간의 날짜로 "지금 신청할 수 있는지"를 계산해 원문 링크와 함께 답하는 웹 채팅입니다. 서버 없이 정적 파일(HTML, CSS, JS, JSON)만으로 동작합니다.

- 팀: 엑스윙
- 대표: 유진수
- 데이터 생성 시각: 2026-12-15T09:18:59+09:00 (한국 시간 기준 빌드 정보. 화면 위쪽에 마지막 수집 시각이 표시됩니다)

## 이 저장소에 있는 것

| 위치 | 내용 |
|---|---|
| `index.html`, `admin.html`, `css/`, `js/`, `assets/`, `config.js` | 사이트(저장소 루트가 GitHub Pages 루트) |
| `data/` | 공개용 데이터. 공지 본문 전체는 없고, 제목·게시일·부서·원문 링크·신청 구간·짧은 발췌·검색용 낱말만 있습니다 |
| `js/data_loader.js` | 데이터 불러오기. 첫 화면에는 `corpus_index.json`만 받고, 답 카드를 그릴 때 필요한 `bodies/<구간>.json`만 나중에 받습니다 |
| `engine/` | 공지에서 신청 구간을 읽는 코드(`period_extract.py`)와 말뭉치 만들기(`build_corpus.py`) |
| `pipeline/` | 공개용 빌드(`build_public.py`), 저장소 조립(`make_repo.sh`), 점검(`check_repo.sh`), 갱신(`refresh.sh`, 서버 자동 갱신 `refresh_server.sh`) |
| `tests/` | 시험 스크립트 |
| `labeling/`, `reports/` | 날짜 정답 라벨링 도구와 AI 라벨 결과 요약, 시험·정확도 보고서 |
| `DATA_NOTICE.md`, `notice.html` | 데이터 출처와 이용 안내 |

## 로컬에서 열어 보기

```
python3 -m http.server 8800
# 브라우저에서 http://127.0.0.1:8800/index.html
```

기준일을 고정하려면 주소 끝에 `?asof=2026-12-14&hm=23:30`을 붙입니다(시험용 표시가 뜹니다).

## 시험

```
node tests/run_tests.js | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).total))"   # 날짜 경계, 기준일 쓸어보기, 근거, 함정 질문, 보안
node tests/llm_gate_test.js                  # 언어모델 문장 검증기(모의 모델)
node tests/llm_e2e_test.js                   # 화면 흐름과 모의 프록시 연결
python3 worker/kau_llm_proxy_test.py         # 프록시(가짜 상류 서버)
node tests/roundtrip_slim.js data corpus.json  # 공개 데이터가 원본 말뭉치와 어긋나지 않는지(원본 corpus.json이 있을 때)
```

`tests/blind_eval*.js`는 질문 세트와 판정표(`eval_data/`, 비공개)가 있어야 돌아갑니다. 없으면 안내만 하고 멈춥니다.
시험 스크립트는 `KAU_DATA=<폴더>` 환경변수로 다른 데이터 폴더(예: `dist_full/data`)를 가리킬 수 있습니다.

## 다시 빌드하기(원본 말뭉치가 있는 환경)

```
python3 pipeline/build_public.py --mode slim      # dist_slim/ (공개 권장)
python3 pipeline/build_public.py --mode full      # dist_full/ (본문 포함, 공개 저장소에는 올리지 않는 것을 권장)
bash pipeline/make_repo.sh slim && bash pipeline/check_repo.sh   # 저장소 폴더 조립과 본문 유출 검사
```

## 데이터 출처와 저작권

- 공지의 출처는 한국항공대학교 홈페이지(https://kau.ac.kr)이며 저작권은 학교와 각 작성 부서에 있습니다. 이 저장소의 코드는 MIT 라이선스이고, 데이터는 그 라이선스에 포함되지 않습니다(`LICENSE` 참고).
- 모든 답 카드에 원문 링크가 붙습니다. 자세한 내용은 [DATA_NOTICE.md](DATA_NOTICE.md)를 보세요.
- 삭제·정정 요청은 이 저장소의 Issues에 남겨 주세요.

## 한계

- 신청기간과 신청 상태는 공지 글에서 프로그램이 읽은 값이라 틀릴 수 있습니다. 중요한 일정은 원문에서 확인해야 합니다.
- 본문을 읽은 공지는 일반공지 720건, 학사공지 720건(고정공지 포함)입니다. 나머지는 제목만 색인했고, 신청 상태를 계산하지 않습니다.
- 공개 데이터는 발췌만 담고 있어서, 질문이 본문 깊숙한 내용을 묻는 경우 근거 줄이 원문과 다를 수 있습니다. 그때는 원문 링크를 열어 확인해야 합니다.
- 언어모델(Kimi K3.1 Pro)은 서버 프록시()를 거쳐 답 문장 다듬기와 못 찾은 질문의 검색어 바꾸기에만 쓰고, 사실(날짜·상태·링크)은 코드가 공지에서 읽은 값만 화면에 나갑니다. 모델 문장이 근거와 다르면 버리고 코드 문장을 씁니다. 서버가 하루·누적 비용 상한을 지키며, 상한에 닿거나 서버가 꺼지면 코드 문장으로 동작합니다. 질문 세트와 채점은 AI가 만들었으며 학생이 직접 쓴 질문과 사람이 붙인 정답표는 아직 없습니다.
- 자동 갱신은 GitHub Actions가 아니라 별도 서버(systemd 타이머, [시작] 2026-12-15T09:29:50+09:00
pipeline/refresh_server.sh: line 41: /var/lib/kau-refresh/lock: No such file or directory
pipeline/refresh_server.sh: line 41: flock: command not found
이미 실행 중)가 30분마다 합니다. 학교에는 전화로 문의해 구두로 허용받았고 서면 회신은 없습니다. 서버가 멈추면 마지막 확인 시각이 화면에 오래된 채로 보입니다.

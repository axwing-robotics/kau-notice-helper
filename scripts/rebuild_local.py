#!/usr/bin/env python3
"""작은 독립 재현. 기본은 외부 통신 없이 가상 게시판 → 수집 → 말뭉치 → 발췌 → HTTP 시험.

실제 자료는 --live --work-dir <저장소 밖의 새 디렉터리>를 함께 줘야만 수집한다.
이 도구는 서버 갱신용 서비스, 과거 원본, 외부 계정이나 API 키에 의존하지 않는다.
"""
from __future__ import annotations

import argparse
import dataclasses
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
from urllib.parse import urlsplit

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'collector'))
try:
    import httpx
    import kau_incremental_crawler as kc
except ImportError as exc:
    raise SystemExit('수집기 의존성을 먼저 설치하세요: python3 -m pip install -r requirements-collector.txt') from exc

BOARD_KEYS = ('kau_notice', 'kau_acdnoti')
PAUSE = 2.1


def read_json(p: Path):
    return json.loads(p.read_text(encoding='utf-8'))


def write_json(p: Path, value):
    p.write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')


def prepare(work: Path) -> Path:
    """기존 엔진이 기대하는 상대 경로를 개인 작업 공간에만 만든다. 이전 데이터가 섞이지 않는다."""
    stage = work / 'stage'
    app = stage / 'artifacts' / 'app'
    engine = app / 'engine'
    engine.mkdir(parents=True)
    for f in (ROOT / 'engine').glob('*.py'):
        shutil.copyfile(f, engine / f.name)
    (app / 'data_v2').mkdir()
    search = stage / 'tmp' / 'search'
    search.mkdir(parents=True)
    for name, value in [('kau_notices', []), ('alias_map', {}), ('menus', []), ('dept_contacts', [])]:
        write_json(search / (name + '.json'), value)
    return app


class SampleCrawler(kc.Crawler):
    """목록과 상세는 문자열로만 공급한다. .invalid는 실제 학교 글과 혼동하지 않기 위한 도메인이다."""
    def get(self, url):
        self.requests += 1
        if url not in self.pages:
            raise RuntimeError('예상하지 않은 모의 요청')
        return httpx.Response(200, html=self.pages[url])

    def sample_board(self, key, seq, title, period):
        origin = kc.BOARDS[key]
        board = dataclasses.replace(origin, site='sample.invalid',
                                    list_url=origin.list_url.replace(origin.site, 'sample.invalid'),
                                    detail_url=origin.detail_url.replace(origin.site, 'sample.invalid'))
        url = board.detail_url.format(seq=seq)
        self.pages = {
            board.list_url.format(page=1): (
                f'<table><tr><td><a href="{url}"><h4>{title}</h4></a></td><td>2026-03-02</td></tr></table>'
            ),
            url: ('<div class="view_header"><h4>' + title + '</h4></div>'
                  '<ul class="view_info"><li class="date">2026-03-02</li><li class="writer">모의운영팀</li></ul>'
                  '<div class="view_conts"><p>수집 확인을 위해 만든 가상 공지입니다.</p>'
                  f'<p>신청기간: {period}</p><p>신청방법: 모의 신청서 제출</p>'
                  '<p>신청대상: 재학생</p><p>장소: 가상 실습실</p></div>')
        }
        return board


class SmallLiveCrawler(kc.Crawler):
    """명시적으로 선택한 두 공개 게시판만 순차 요청한다. 리디렉션과 재시도도 하지 않는다."""
    def get(self, url):
        u = urlsplit(url)
        if (u.scheme != 'https' or u.netloc != 'kau.ac.kr' or
                u.path not in ('/kaulife/notice.php', '/kaulife/acdnoti.php')):
            raise RuntimeError('허용된 학교 게시판 주소가 아닙니다.')
        if self.requests >= self.budget:
            raise RuntimeError('소규모 수집 한도에 도달했습니다.')
        time.sleep(PAUSE)  # 첫 요청과 게시판 사이에도 대기. 바로 앞 응답이 끝난 뒤부터 센다.
        self.requests += 1
        response = self.http.get(url, follow_redirects=False)
        response.raise_for_status()
        return response

    def record_title_only(self, board, row, known, stats):
        # 이 경로는 이력 자료가 필요 없으므로 명단성 공지는 제목도 보관하지 않는다.
        stats['title_only'] += 1

    def store(self, board, row, kind, d, stats):
        if kc.PERSONAL_TITLE_RE.search(d.get('title') or ''):
            stats['title_only'] += 1
            return
        super().store(board, row, kind, d, stats)


def collect(app: Path, args):
    state = app / 'data_v2'
    cls = SmallLiveCrawler if args.live else SampleCrawler
    crawler = cls(str(state / 'crawl.sqlite'), str(state / 'events.jsonl'), PAUSE, None, False)
    crawler.skip_personal = True
    try:
        if args.live:
            keys = BOARD_KEYS if args.board == 'both' else (args.board,)
            crawler.budget = len(keys) * (args.pages + args.details)
            for key in keys:
                stats = crawler.crawl_board(kc.BOARDS[key], args.pages, args.details)
                if not stats['new']:
                    raise RuntimeError(f'{key}: 상세를 한 건도 읽지 못했습니다. 새 빌드를 중단합니다.')
                print(f"{key}: 목록 {stats['pages']}쪽, 상세 {stats['details']}건, 신규 {stats['new']}건")
        else:
            for row in [('kau_notice', 701, '별자리 관찰교실 참가자 모집', '2026. 3. 3. 10:00 ~ 2026. 3. 8. 17:00'),
                        ('kau_acdnoti', 702, '푸른숲 현장실습 신청 안내', '2026. 3. 4. 09:00 ~ 2026. 3. 9. 16:00')]:
                b = crawler.sample_board(*row)
                first = crawler.crawl_board(b, 1, 1)
                prev = crawler.requests
                again = crawler.crawl_board(b, 1, 1)
                if (first['new'], again['unchanged'], crawler.requests - prev) != (1, 1, 1):
                    raise RuntimeError('신규 수집 또는 중복 상세 생략 시험 실패')
            print('모의 게시판 2곳: 새 글 2건, 같은 글 상세 재요청 0건, 학교 요청 0건')
    finally:
        crawler.http.close()
        crawler.db.close()
        crawler.out.close()


def build(work: Path, args):
    app = prepare(work)
    collect(app, args)
    full = work / 'private'
    slim = work / 'excerpt'
    env = {k: v for k, v in os.environ.items() if not k.startswith('KAU_')}
    env.update(KAU_CORPUS_OUT=str(full), KAU_DATA=str(full), KAU_CODE_DIR=str(ROOT), PYTHONDONTWRITEBYTECODE='1')

    def run(*cmd):
        # 상세 원문이나 로컬 경로가 오류 요약에 섞이지 않도록 하위 프로그램의 출력은 외부에 내보내지 않는다.
        result = subprocess.run(cmd, cwd=work, env=env, capture_output=True, text=True, encoding='utf-8', timeout=120)
        if result.returncode:
            raise RuntimeError(f'{Path(cmd[1]).name} 실행 실패. 종료 코드 {result.returncode}. 의존성·자료와 폴더 권한을 확인하세요.')
        return result.stdout.strip()

    run(sys.executable, app / 'engine' / 'build_corpus.py')
    path = full / 'corpus.json'
    corpus = read_json(path)
    if not corpus['docs'] or not any(d.get('body') for d in corpus['docs']):
        raise RuntimeError('읽은 본문이 없습니다. 공개용 변환을 중단합니다.')
    # 운영 스냅샷의 고정 설명을 소규모 입력과 혼동하지 않는다.
    corpus['meta']['titles_src'] = '공개 게시판 소규모 수집' if args.live else '오프라인 합성 게시판'
    write_json(path, corpus)
    run('node', ROOT / 'pipeline' / 'clean_corpus.js', full)
    run(sys.executable, ROOT / 'pipeline' / 'pii_scan.py', full, '--strict')
    run(sys.executable, ROOT / 'pipeline' / 'build_public.py', '--src', ROOT, '--corpus', path,
        '--out', slim, '--excerpt-chars', '360', '--mask-all-mail')
    run(sys.executable, ROOT / 'pipeline' / 'pii_scan.py', slim / 'data', '--strict')
    print(f"본문 {len(corpus['docs'])}건: 글자 정리, 발췌 변환, 원문 대조, 두 자료의 개인정보 형태 검사 통과")
    if not args.live:
        for data in (full, slim / 'data'):
            env['KAU_DATA'] = str(data)
            print(data.relative_to(work), run('node', ROOT / 'tests' / 'replay_api_test.cjs'))


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument('--live', action='store_true', help='공개 게시판만 소량으로 실제 수집')
    parser.add_argument('--work-dir', type=Path, help='저장소 밖의 존재하지 않는 새 폴더. 지정하지 않은 모의 시험은 자동 삭제')
    parser.add_argument('--board', choices=('both', *BOARD_KEYS), default='both')
    parser.add_argument('--pages', type=int, choices=range(1, 4), default=1, help='실수집 게시판별 최대 목록 쪽수')
    parser.add_argument('--details', type=int, choices=range(1, 6), default=2, help='실수집 게시판별 최대 상세 수')
    args = parser.parse_args()
    if args.live and args.work_dir is None:
        parser.error('--live는 --work-dir으로 비공개 출력 위치를 지정해야 합니다.')
    if not shutil.which('node'):
        parser.error('Node.js 18 이상이 필요합니다.')
    version = subprocess.check_output(['node', '-p', 'process.versions.node.split(".")[0]'], text=True)
    if int(version.strip()) < 18:
        parser.error('Node.js 18 이상이 필요합니다.')
    os.umask(0o077)
    if args.work_dir is None:
        with tempfile.TemporaryDirectory(prefix='kau-offline-') as scratch:
            build(Path(scratch), args)
        print('오프라인 재현 완료. 임시 자료를 지웠습니다.')
    else:
        dest = args.work_dir.expanduser().resolve()
        if args.work_dir.expanduser().is_symlink() or dest.is_relative_to(ROOT) or dest.exists() or not dest.parent.is_dir():
            parser.error('저장소 밖의 새 디렉터리 이름을 지정하세요. 상위 폴더는 먼저 만들어 주세요.')
        save_result(dest, args)


def save_result(dest: Path, args):
    # 모든 단계가 성공해야 지정한 새 이름으로 결과를 내놓는다. 원본 DB/이벤트는 남기지 않는다.
    with tempfile.TemporaryDirectory(prefix='kau-build-', dir=dest.parent) as temporary:
        work = Path(temporary)
        build(work, args)
        result = work / 'result'
        result.mkdir()
        for name in ('private', 'excerpt'):
            (work / name).rename(result / name)
        result.rename(dest)
    print('완료: private/는 로컬 질문용, excerpt/data/는 발췌 대조용입니다. 둘 다 공개하거나 제출하지 마세요.')


if __name__ == '__main__':
    try:
        main()
    except RuntimeError as exc:
        raise SystemExit(str(exc)) from None
    except Exception as exc:
        # 파서 예외의 원문, 개발 경로, 요청 주소를 터미널에 옮기지 않는다.
        raise SystemExit('재구성 중단: ' + type(exc).__name__) from None

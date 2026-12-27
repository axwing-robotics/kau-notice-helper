#!/usr/bin/env python3
"""실수집 옵션을 가짜 HTTP 응답과 시계로 검증한다. DNS 조회와 소켓 연결도 금지한다."""
import argparse
import contextlib
import io
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

import httpx

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import rebuild_local as r


class MockLive(unittest.TestCase):
    def setUp(self):
        self.guards = contextlib.ExitStack()
        self.addCleanup(self.guards.close)
        self.guards.enter_context(patch('socket.getaddrinfo', side_effect=AssertionError('DNS 요청 금지')))
        self.guards.enter_context(patch('socket.socket.connect', side_effect=AssertionError('연결 금지')))
        self.guards.enter_context(contextlib.redirect_stdout(io.StringIO()))
        self.guards.enter_context(contextlib.redirect_stderr(io.StringIO()))
        self.base = Path(self.guards.enter_context(tempfile.TemporaryDirectory()))
        self.out = self.base / 'out'
        self.opts = argparse.Namespace(live=True, board='both', pages=1, details=1)
        self.steps = []
        self.status = 200
        self.only_list = False
        self.private_detail = False
        self.guards.enter_context(patch.object(r.time, 'sleep', side_effect=lambda s: self.steps.append(s)))
        self.guards.enter_context(patch.object(httpx, 'Client', side_effect=self.client))

    client_class = httpx.Client

    def client(self, **kw):
        return self.client_class(transport=httpx.MockTransport(self.respond), trust_env=False, **kw)

    def respond(self, request):
        self.assertTrue(self.steps and isinstance(self.steps[-1], (float, int)))
        self.assertGreaterEqual(self.steps[-1], 2.1)
        u = request.url
        self.assertEqual((request.method, u.scheme, u.host), ('GET', 'https', 'kau.ac.kr'))
        self.assertIn(u.path, ['/kaulife/notice.php', '/kaulife/acdnoti.php'])
        key = '91' if u.path.endswith('/notice.php') else '92'
        self.steps.append(u.params.get('seq') or '목록')
        if self.status != 200:
            return httpx.Response(self.status, headers={'Location': 'https://blocked.invalid/'})
        title = '모의 게시판 글 ' + key
        if 'seq' not in u.params:
            def line(n, text):
                return f'<tr><td><a href="?mode=read&seq={n}"><h4>{text}</h4></a></td><td>2026-03-03</td></tr>'
            rows = line('90', '가상 명단')
            if not self.only_list:
                rows += line(key, title) + line('99', '한도 밖의 모의 글')
            return httpx.Response(200, html='<table>' + rows + '</table>')
        self.assertEqual(u.params['seq'], key)
        if self.private_detail:
            title = '상세에만 보이는 명단'
        return httpx.Response(200, html=(f'<div class="view_header"><h4>{title}</h4></div>'
                                        '<ul class="view_info"><li class="date">2026-03-03</li></ul>'
                                        '<div class="view_conts"><p>가상 글의 세부 안내입니다.</p>'
                                        '<p>참여 기간: 2026.3.5. ~ 2026.3.9.</p></div>'))

    def test_both_boards_and_cleanup(self):
        r.save_result(self.out, self.opts)
        self.assertEqual(self.steps[1::2], ['목록', '91', '목록', '92'])
        self.assertEqual(set(self.base.iterdir()), {self.out})
        self.assertEqual({p.name for p in self.out.iterdir()}, {'private', 'excerpt'})
        self.assertTrue((self.out / 'excerpt/data/corpus_index.json').is_file())
        docs = r.read_json(self.out / 'private/corpus.json')['docs']
        self.assertEqual({doc['seq'] for doc in docs}, {91, 92})
        for item in self.out.rglob('*'):
            if item.is_file():
                self.assertEqual(item.suffix, '.json')
                self.assertNotIn('명단', item.read_text(encoding='utf-8'))

    def test_personal_listing_skipped(self):
        self.only_list = True
        with self.assertRaises(RuntimeError):
            r.save_result(self.out, self.opts)
        self.assertEqual(self.steps[1::2], ['목록'])
        self.assertFalse(list(self.base.iterdir()))

    def test_unexpected_detail_title(self):
        self.private_detail = True
        with self.assertRaises(RuntimeError):
            r.save_result(self.out, self.opts)
        self.assertEqual(self.steps[1::2], ['목록', '91'])
        self.assertFalse(list(self.base.iterdir()))

    def test_redirect_or_busy_no_retries(self):
        for self.status in [302, 429, 503]:
            self.steps.clear()
            with self.assertRaises(httpx.HTTPStatusError):
                r.save_result(self.out, self.opts)
            self.assertEqual(self.steps[1::2], ['목록'])
            self.assertFalse(list(self.base.iterdir()))

    def test_endpoints_and_budget(self):
        c = r.SmallLiveCrawler(':memory:', str(self.base / 'test-output'), r.PAUSE, None, True)
        self.guards.callback(c.db.close)
        self.guards.callback(c.http.close)
        self.guards.callback(c.out.close)
        c.budget = 1
        url = r.kc.BOARDS['kau_notice'].list_url.format(page=1)
        for bad in [url.replace('https:', 'http:'), url.replace('kau.ac.kr', 'blocked.invalid'),
                    url.replace('notice.php', 'unlisted.php')]:
            with self.assertRaises(RuntimeError):
                c.get(bad)
        self.assertFalse(self.steps)
        c.get(url)
        with self.assertRaises(RuntimeError):
            c.get(url)
        self.assertEqual(self.steps[1::2], ['목록'])

    def test_cli_rejects_bad_inputs(self):
        before = os.umask(0o077)
        self.guards.callback(os.umask, before)
        for flags in [['--live'], ['--liv'], ['--work-dir', str(r.ROOT / 'not-a-result')],
                      ['--work-dir', str(self.base)], ['--pages', '4'], ['--details', '6'],
                      ['--board', 'other']]:
            with patch.object(sys, 'argv', ['rebuild_local.py', *flags]), self.assertRaises(SystemExit) as caught:
                r.main()
            self.assertEqual(caught.exception.code, 2)
        self.assertFalse(self.steps)


if __name__ == '__main__':
    unittest.main(verbosity=2)

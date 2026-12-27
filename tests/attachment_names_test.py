"""Check that privacy filtering still runs after the form revision is discarded."""
import sys
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'pipeline'))
from index_attachments import candidates, template_name


class RevisionTest(unittest.TestCase):
    def test_date(self):
        self.assertEqual(template_name('견학 신청서 20240229.hwp'), '견학 신청서.hwp')
        self.assertEqual(template_name('서식20240101.HWPX'), '서식.HWPX')
        self.assertEqual(template_name('지원서20240101.pdf'), '지원서.pdf')

    def test_private_and_invalid(self):
        url = 'https://kau.ac.kr/upfile/2024/03/01/a.hwp'
        for name in ['양식20230229.hwp', '신청서320240101.hwp', '참가자20240101.hwp',
                     '지원서 명단20240229.hwp', '지원서 20240000 20240229.hwp']:
            doc = dict(id='n82', title='견학 안내', hb=True, code='s1101', date='2024-03-01', att=[dict(n=name, u=url)])
            self.assertEqual(list(candidates([doc], '2024-01-01')), [])


if __name__ == '__main__':
    unittest.main()

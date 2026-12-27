#!/usr/bin/env python3
"""Reproduce a small private attachment index from public notice metadata."""
import argparse
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--ids', nargs='+', required=True, help='공지 n번호 1~5개')
    p.add_argument('--work-dir', type=Path, required=True)
    p.add_argument('--fetch', action='store_true', help='학교에서 실제 첨부 받기. 생략하면 캐시만 사용')
    a=p.parse_args()
    work=a.work_dir.expanduser().resolve()
    if work.is_relative_to(ROOT) or a.work_dir.is_symlink():
        p.error('저장소 밖의 비공개 경로를 사용하세요.')
    if not 1<=len(a.ids)<=5 or not all(re.fullmatch(r'n[0-9]{1,9}',s) for s in a.ids):
        p.error('n 뒤에 숫자를 붙인 공지 번호 1~5개가 필요합니다.')
    work.mkdir(mode=0o700, parents=True, exist_ok=True)
    code="""const d=require('./js/data_loader').loadDirSync('./data').corpus.docs;
const ids=new Set(process.argv.slice(1));
const docs=d.filter(x=>ids.has(x.id)&&['s1101','s1201'].includes(x.code)).map(({id,title,date,code,hb,att})=>({id,title,date,code,hb,att}));
process.stdout.write(JSON.stringify({docs}));"""
    data=subprocess.check_output(['node','-e',code,*a.ids],cwd=ROOT,timeout=30)
    if len(json.loads(data)['docs']) != len(set(a.ids)):
        p.error('일반·학사 공지 목록에 없는 번호입니다.')
    with tempfile.TemporaryDirectory(dir=work) as td:
        meta=Path(td)/'meta.json'
        meta.write_bytes(data)
        cmd=[sys.executable,str(ROOT/'pipeline/index_attachments.py'),'--corpus',str(meta),'--cache',str(work/'cache'),
             '--out',str(work/'attachments.json'),'--since','0001-01-01','--max-fetch','10']
        if a.fetch:cmd.append('--fetch')
        subprocess.run(cmd,check=True)
    if not json.loads((work/'attachments.json').read_text(encoding='utf-8'))['docs']:
        print('검색 가능한 첨부가 없습니다. 선택한 글, 캐시, --fetch 및 지원 형식을 확인하세요.',file=sys.stderr)
        return 2
    return 0

if __name__=='__main__':sys.exit(main())

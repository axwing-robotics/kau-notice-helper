#!/usr/bin/env python3
"""Build a PRIVATE attachment index alongside, never inside, the public site.

Only crawl public notice links from the two academic boards, sequentially. Each
parser runs in a short-lived process. No mail, form submissions or macros.
"""
import argparse
import collections
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import time
import urllib.request
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
LIMIT = 14 * 1024 * 1024
# No redirects, arbitrary hosts, userinfo, query strings or user-provided paths.
URL = re.compile(r'https://(?:www\.)?kau\.ac\.kr/upfile/\d{4}/\d\d/\d\d/[\w-]{1,110}\.(pdf|hwpx?)', re.ASCII | re.I)
SKIP = re.compile(r'명단|명부|선발자|합격자|수상자|대상자목록|배정결과|심사결과|선발결과|선정결과|배치표|배정표|연락망|근로자현황|개인별|학번별|입금내역|계좌목록|성적표|참가자목록|후보자등록')
UNSAFE = re.compile(r'\b\d{6}\s*[- ]\s*[1-8]\d{6}\b|(?:^|\D)(?:01[016789]|050\d)[\s.()-]*\d{3,4}[\s.()-]*\d{4}(?:\D|$)|(?<!\d)\d{8,}(?!\d)|\d{2,6}[- ]\d{2,6}[- ]\d{4,}|\S+@\S+|계좌번호|입금계좌|주민등록번호|[가-힣][*○◯〇●O][가-힣]|[가-힣]{1,3}[*○◯〇●]{2}|\b20\d\d\s*\*+|\b(?:ignore|disregard)\b.{0,24}\b(?:prompt|instruction|previous)|(?:지시|프롬프트).{0,24}무시|https?://',re.I)

def allowed(url):
    return bool(isinstance(url,str) and URL.fullmatch(url))

def template_name(name):
    # Keep all privacy checks. Discard a form's trailing revision date instead of publishing the digits.
    m=re.search(r'(?<!\d)(20\d{6})(?=\.(?:hwpx?|pdf)$)',name,re.I)
    if m and re.search(r'양식|서식|신청서|지원서',name):
        try: dt.datetime.strptime(m[1],'%Y%m%d')
        except ValueError: return name
        return name[:m.start()].rstrip()+name[m.end():]
    return name

def candidates(docs, since):
    for d in sorted(docs, key=lambda d:d.get('date',''), reverse=True):
        if d.get('code') not in ('s1101','s1201') or d.get('date','') < since: continue
        if not re.fullmatch(r'n\d{1,9}', d.get('id','')) or not d.get('hb'): continue
        if SKIP.search(re.sub(r'\s+', '', d['title'])): continue
        seen=set()
        for a in d.get('att') or []:
            name=' '.join(str(a.get('n') or '').split())[:110]; url=a.get('u')
            name=template_name(name)
            if not name or SKIP.search(re.sub(r'\s+', '',name)) or UNSAFE.search(name): continue
            if not allowed(url) or url in seen: continue
            seen.add(url)
            # The raw and parsed cache are private and keyed solely by the original URL.
            key=hashlib.sha256(url.encode()).hexdigest()
            yield d, name, url, key

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None

def write(path, content):
    with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as f:
        f.write(content); name=f.name
    os.replace(name,path)

def dump(path, data):
    write(path,json.dumps(data,ensure_ascii=False,separators=(',',':')).encode())

def fetch(url,path):
    if not allowed(url): raise ValueError('not a public campus attachment')
    opener=urllib.request.build_opener(NoRedirect)
    req=urllib.request.Request(url,headers={'User-Agent':'KAU-Notice-Helper/1.0 (student project; public documents only)','Accept-Encoding':'identity'})
    with opener.open(req,timeout=18) as r:
        if r.status!=200 or int(r.headers.get('Content-Length','0'))>LIMIT: raise ValueError('size/status')
        data=r.read(LIMIT+1)
    magic={'.pdf':b'%PDF-', '.hwp':bytes.fromhex('d0cf11e0a1b11ae1'), '.hwpx':b'PK\x03\x04'}
    if len(data)>LIMIT or not data.startswith(magic[path.suffix]):raise ValueError('unexpected data')
    write(path,data)

def parse(path):
    r=subprocess.run([sys.executable,str(Path(__file__).resolve()),'--read-one',str(path)],stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=23,check=True)
    return json.loads(r.stdout)

def read_one(path):
    import resource
    resource.setrlimit(resource.RLIMIT_CPU,(17,19))
    if sys.platform.startswith('linux'):
        resource.setrlimit(resource.RLIMIT_AS,(350*1024*1024,350*1024*1024))
    sys.path.insert(0,str(ROOT/'engine'))
    from attachment_text import extract
    pages=[]; chars=0
    for pg in extract(path)[:100]:
        lines=[]
        for line in pg['lines']:
            text=' '.join(str(line).split())
            if not text or len(text)>900 or UNSAFE.search(text):continue
            chars+=len(text)
            if chars>80000:break
            lines.append(text)
        if lines: pages.append({'page':pg.get('page'),'lines':lines})
        if chars>80000:break
    print(json.dumps(pages,ensure_ascii=False))

def during_refresh():
    now=dt.datetime.now(dt.timezone(dt.timedelta(hours=9)))
    # Local backfill pauses around the production crawler's two slots and the legacy sync.
    return now.hour>=7 and (now.minute%30 in (22,23,24,25,26,27,28,29,0,1,2,8,9,10,11,12))

def main(args):
    if args.read_one:
        read_one(args.read_one); return
    if not args.corpus or not args.cache: raise ValueError('--corpus and --cache required')
    cache=Path(args.cache).resolve(); out=Path(args.out).resolve() if args.out else cache/'attachments.json'
    for p in (cache,out):
        if p.is_relative_to(ROOT): raise ValueError('private data paths must be outside the repository')
    cache.mkdir(parents=True,exist_ok=True,mode=0o700);out.parent.mkdir(parents=True,exist_ok=True)
    corpus=json.loads(Path(args.corpus).read_text(encoding='utf8'))
    now=dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).date()
    since=args.since or (now-dt.timedelta(days=args.days)).isoformat()
    report=collections.Counter(); index={}; last=time.monotonic();started=last
    seed={}
    if args.seed and Path(args.seed).is_file():
        old=json.loads(Path(args.seed).read_text(encoding='utf8'))
        if old.get('version')==1:
            seed={(d['id'],f['url'],f['name']):f['pages'] for d in old['docs'] for f in d['files']}
    version='raw' if args.download_only else hashlib.sha256((ROOT/'engine'/'attachment_text.py').read_bytes()+Path(__file__).read_bytes()).hexdigest()[:14]
    for d,name,url,key in candidates(corpus['docs'],since):
        report['eligible']+=1
        ext=Path(urlsplit(url).path).suffix.lower()
        path=cache/(key+ext); parsed=cache/(key+'.'+version+'.json'); fail=cache/(key+'.failed')
        known=seed.get((d['id'],url,name))
        if known and not parsed.exists() and not args.download_only:
            # Keep the previously sanitized pages, not the source document.
            dump(parsed,known)
        if not parsed.exists():
            if fail.exists() and time.time()-fail.stat().st_mtime < 86400 and not args.retry:report['deferred']+=1;continue
            if not path.exists():
                if not args.fetch or report['requested']>=args.max_fetch or time.monotonic()-started>args.seconds: continue
                while args.polite_backfill and during_refresh() and time.monotonic()-started<args.seconds: time.sleep(5)
                if time.monotonic()-started>args.seconds:continue
                time.sleep(max(0,2.15-(time.monotonic()-last)))
                report['requested']+=1
                try:fetch(url,path);report['downloaded']+=1
                except Exception as e:
                    report['download_errors']+=1;write(fail,type(e).__name__.encode());continue
                finally:
                    last=time.monotonic()
                    if report['requested']%10==0:print(dict(report),flush=True)
            if args.download_only: continue
            if time.monotonic()-started>args.seconds:continue
            try:
                pages=parse(path)
                if not pages:raise ValueError('no text')
                dump(parsed,pages);report['parsed']+=1
            except Exception as e:
                report['parser_errors']+=1;write(fail,type(e).__name__.encode()); continue
        if args.download_only:continue
        try: pages=json.loads(parsed.read_text(encoding='utf8'))
        except (OSError,ValueError):report['cache_errors']+=1;continue
        if pages:
            entry=index.setdefault(d['id'],{k:d[k] for k in ('id','title','date')});entry.setdefault('files',[]).append({'name':name,'url':url,'pages':pages});report['indexed'+ext]+=1
    if not args.download_only:
        dump(out,{'version':1,'docs':list(index.values())});report['documents']=len(index)
    print(json.dumps(dict(report),ensure_ascii=False),flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for arg in ('corpus','cache','out','since','read-one','seed'):p.add_argument('--'+arg)
    for arg in ('fetch','polite-backfill','download-only','retry'):p.add_argument('--'+arg,action='store_true')
    p.add_argument('--max-fetch',type=int,default=5);p.add_argument('--days',type=int,default=365);p.add_argument('--seconds',type=int,default=150)
    main(p.parse_args())

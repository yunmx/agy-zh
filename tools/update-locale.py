#!/usr/bin/env python3
"""Antigravity-ZH: validate and atomically install a local JSON dictionary."""
import argparse, json, os, stat, tempfile, sys
from pathlib import Path
from datetime import datetime
LIMIT=4*1024*1024

def unique(pairs):
    result={}
    for k,v in pairs:
        if k in result: raise ValueError('重复词条：'+k)
        result[k]=v
    return result

def validate(data):
    if not isinstance(data,dict) or len(data)>10000: raise ValueError('需要 JSON 对象，最多 10000 条')
    for k,v in data.items():
        if not isinstance(k,str) or not k.strip() or len(k.encode('utf-16-le'))//2>4096 or k in ('__proto__','constructor','prototype') or not isinstance(v,str) or not v.strip() or len(v.encode('utf-16-le'))//2>8192 or any(ord(c)<32 and c not in '\t\r\n' or ord(c)==127 for c in k+v):
            raise ValueError('词条格式无效')
    return data

def read_regular(p):
    fd=os.open(p,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
    with os.fdopen(fd,'rb') as f:
        st=os.fstat(f.fileno())
        if not stat.S_ISREG(st.st_mode) or st.st_size>LIMIT: raise ValueError('词库必须为 4 MiB 以内的普通文件')
        b=f.read(LIMIT+1)
        if len(b)>LIMIT: raise ValueError('词库过大')
        return b

def load(b):
    return validate(json.loads(b.decode('utf-8'),object_pairs_hook=unique))

def serialize(data):
    b=(json.dumps(validate(data),ensure_ascii=False,indent=2,sort_keys=True)+'\n').encode('utf-8')
    if len(b)>LIMIT: raise ValueError('合并后词库过大')
    return b

def atomic_write(p,b):
    fd,tmp=tempfile.mkstemp(prefix='.zh-CN-',dir=p.parent)
    try:
        with os.fdopen(fd,'wb') as f:
            f.write(b); f.flush(); os.fsync(f.fileno())
        os.replace(tmp,p)
    finally:
        if os.path.exists(tmp): os.unlink(tmp)

def safe_directory(p):
    p.mkdir(mode=0o700,exist_ok=True)
    st=p.lstat()
    if not stat.S_ISDIR(st.st_mode) or st.st_uid!=os.getuid(): raise ValueError('词库目录不是当前用户拥有的普通目录：'+str(p))

def main():
    parser=argparse.ArgumentParser(description='更新 Antigravity-ZH 外置中文词库，不修改 App')
    parser.add_argument('source',type=Path,help='完整或增量 JSON 词库')
    modes=parser.add_mutually_exclusive_group()
    modes.add_argument('--merge',action='store_true',help='合并增量词条，保留其余外置词条')
    modes.add_argument('--init',action='store_true',help='仅在不存在时初始化，保留已有词库')
    parser.add_argument('--check',action='store_true',help='只校验输入，不写入')
    a=parser.parse_args()
    incoming=load(read_regular(a.source))
    if a.check: print(f'词库校验通过：{len(incoming)} 条');return
    if os.getuid()==0: raise ValueError('请使用普通用户执行，不要使用 sudo')
    if sys.platform!='darwin': raise ValueError('本工具仅用于 macOS')
    root=Path.home()/'Library'/'Application Support'/'Antigravity-ZH'
    root.parent.mkdir(parents=True,exist_ok=True)
    safe_directory(root); target=root/'locales';safe_directory(target);dest=target/'zh-CN.json'
    try: previous=read_regular(dest)
    except FileNotFoundError: previous=None
    if a.init and previous is not None:
        print('已有外置词库，保留不覆盖：'+str(dest));return
    data=({**load(previous),**incoming} if a.merge and previous is not None else incoming)
    payload=serialize(data)
    if previous is not None:
        backup=target/('zh-CN.backup-'+datetime.now().strftime('%Y%m%d-%H%M%S-%f')+'.json')
        atomic_write(backup,previous);print('旧词库备份：'+str(backup))
    atomic_write(dest,payload)
    print(f'词库更新成功：{len(data)} 条\n{dest}\n在中文版按 Command+Option+Shift+J，点击「重新加载词库」。')

if __name__=='__main__':
    try: main()
    except (ValueError,OSError,UnicodeError) as e:
        print('错误：'+str(e),file=sys.stderr);sys.exit(1)

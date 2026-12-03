"""One Python process, no Node build and no global package mutation."""
import argparse
import importlib.util
import os
from pathlib import Path
import subprocess
import sys
import socket
import json
import urllib.request
import threading
import webbrowser

ROOT=Path(__file__).resolve().parent
DEPS=ROOT/'.runtime/python-deps'
if DEPS.is_dir():sys.path.insert(0,str(DEPS))

def choose_server_port(requested):
    """Reuse an up-to-date local server; skip occupied or outdated ports."""
    from backend.version import source_build_id
    current=source_build_id()
    for port in range(requested,min(requested+20,65536)):
        with socket.socket(socket.AF_INET,socket.SOCK_STREAM) as sock:
            sock.settimeout(0.3)
            occupied=sock.connect_ex(('127.0.0.1',port))==0
        if not occupied:return port,False
        try:
            with urllib.request.urlopen(f'http://127.0.0.1:{port}/api/health',timeout=1) as response:
                health=json.load(response)
            if health.get('service')=='TripStep' and health.get('build_id')==current and not health.get('source_changed'):
                return port,True
        except Exception:
            pass
    raise RuntimeError('附近端口都已占用，请关闭不需要的程序或使用 --port 指定其他端口。')

def main():
    parser=argparse.ArgumentParser(description='TripStep local demo')
    parser.add_argument('--port',type=int,default=int(os.getenv('TRIPSTEP_PORT','8765')))
    parser.add_argument('--no-browser',action='store_true')
    args=parser.parse_args()
    if not (1<=args.port<=65535):parser.error('Port must be between 1 and 65535')
    missing=[m for m in ['fastapi','uvicorn','dotenv','openai','PIL','httpx','pypinyin','tzdata'] if not importlib.util.find_spec(m)]
    if missing:
        print('首次运行，正在为 TripStep 单独安装依赖……',flush=True)
        DEPS.mkdir(parents=True,exist_ok=True)
        subprocess.run([sys.executable,'-m','pip','install','--disable-pip-version-check','--target',str(DEPS),'-r',str(ROOT/'requirements.txt')],check=True)
        env=os.environ.copy();env['PYTHONPATH']=str(DEPS)+os.pathsep+env.get('PYTHONPATH','')
        raise SystemExit(subprocess.call([sys.executable,str(__file__),*sys.argv[1:]],env=env))
    try:port,existing=choose_server_port(args.port)
    except RuntimeError as error:
        print(str(error),flush=True);raise SystemExit(1)
    url=f'http://127.0.0.1:{port}'
    if port!=args.port:print(f'端口 {args.port} 已被其他程序或旧版 TripStep 占用，使用 {port}。',flush=True)
    if existing:
        print(f'TripStep 最新版已经运行：{url}',flush=True)
        if not args.no_browser:webbrowser.open(url)
        return
    print(f'TripStep: {url}\n请在实际商家或官方渠道完成下单和支付。Ctrl+C 停止服务。',flush=True)
    if not args.no_browser:threading.Timer(1.2,lambda:webbrowser.open(url)).start()
    import uvicorn
    uvicorn.run('backend.app:app',host='127.0.0.1',port=port,log_level='warning')

if __name__=='__main__':main()

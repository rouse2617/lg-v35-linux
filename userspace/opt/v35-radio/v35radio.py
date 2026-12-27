"""Local radio tests for a V35 on a dedicated USB link. Only aggregate telemetry leaves the worker."""
import contextlib,errno,json,math,os,signal,socket,threading,time,subprocess
from http.server import BaseHTTPRequestHandler,HTTPServer
from pathlib import Path
from time import monotonic as now
import modem,contactless as c
HOST='172.16.42.1'
ORIGIN='http://'+HOST+':8082'
PORT=8085
OUT=Path('/run/v35-lab/radio.json')
DUR={'gps':180,'nfc':15,'bt':20}
lock=threading.RLock()
halt=threading.Event()
cancel={k:threading.Event() for k in DUR}
state={k:{} for k in [*DUR,'lte']}
jobs={}
expiry={}
t0=now()
def update(key,patch,replace=False):
    with lock:
        if replace:state[key]={}
        state[key].update(patch)
        if key=='gps' and (patch.get('fix') is False or patch.get('running') is False):
            for name in ('east','north','unc','speed','vertical_unc'):state[key].pop(name,None)
        if 'sat' in patch:expiry['sat']=now()+4
        if 'fix' in patch:expiry['fix']=now()+4
        if key=='lte':expiry['lte']=now()+22
def test(k):
    def send(p):update(k,p)
    def stop():return cancel[k].is_set() or halt.is_set()
    try:
        if k=='gps':modem.gps(modem.services(),DUR[k],send,stop)
        elif k=='bt':
            send(c.hciinfo())
            c.passive(DUR[k],send,stop)
        elif k=='nfc':
            with c.Reader() as r:r.listen(DUR[k],send,stop)
    except Exception as e:
        err=str(e) if str(e) in ('requires-standalone','in-use','no-location-service','not-ready') else type(e).__name__
        send({'error':err})
    finally:send({'running':False,'armed':False,'finished':True})
def snapshot():
    with lock:
        d={k:v.copy() for k,v in state.items()}
        for k in DUR:
            until=d[k].pop('until',0)
            if d[k].get('running'):d[k]['remaining']=max(0,math.ceil(until-now()))
        if now()>expiry.get('sat',0) or not d['gps'].get('running'):d['gps'].pop('sat',None)
        if now()>expiry.get('fix',0) or not d['gps'].get('running'):d['gps']['fix']=False
        if not d['gps']['fix']:
            for name in ('east','north','unc','speed','vertical_unc'):d['gps'].pop(name,None)
        if now()>expiry.get('lte',0):d['lte']={}
        return d
def output():
    while not halt.is_set():
        try:
            p=OUT.with_suffix('.partial')
            p.write_text(json.dumps(snapshot(),separators=(',',':'),allow_nan=False))
            os.replace(p,OUT)
        except (OSError,ValueError):pass
        halt.wait(.5)
def traffic():
    before={}
    while not halt.is_set():
        for interface in ('wlan0','usb0'):
            root=Path('/sys/class/net')/interface
            try:
                active=(root/'operstate').read_text().strip()=='up'
                counters=[int((root/'statistics'/(d+'_bytes')).read_text()) for d in ('rx','tx')]
                t=now()
                v={'up':active}
                if interface in before:
                    t0,arr=before[interface]
                    for i,k in enumerate(('rx','tx')):
                        v[k]=round(max(0,counters[i]-arr[i])*8/1e6/(t-t0),3)
                before[interface]=(t,counters)
                if interface=='wlan0' and active:
                    with contextlib.suppress(Exception):v['rssi']=c.wifi()
                update(interface,v,True)
            except OSError:update(interface,{},True)
        halt.wait(1)
def monitor():
    i=0
    while not halt.is_set():
        try:update('lte',modem.radio(modem.services()),True)
        except Exception:pass
        if i%2==0:
            for k in ['bt','nfc']:
                if state[k].get('running'):continue
                try:
                    if k=='bt':
                        patch=dict(ready=False,initializing=False)
                        with contextlib.suppress(OSError,subprocess.SubprocessError):patch.update(c.hcistate())
                        with contextlib.suppress(OSError,subprocess.SubprocessError):patch.update(c.hciinfo())
                    else:
                        with c.Reader() as r:patch=r.state()
                    with lock:
                        if not state[k].get('running'):update(k,patch)
                except Exception:pass
        i+=1
        halt.wait(6)
class Action(BaseHTTPRequestHandler):
    def setup(self):
        super().setup();self.connection.settimeout(2)
    def log_message(self,*unused):pass
    def reply(self,status):
        self.send_response(status)
        self.send_header('Access-Control-Allow-Origin',ORIGIN)
        self.send_header('Access-Control-Allow-Methods','POST')
        self.send_header('Access-Control-Allow-Headers','X-V35-Lab')
        self.send_header('Access-Control-Max-Age','180')
        self.send_header('Content-Length','0')
        self.end_headers()
    def allowed(self):
        return self.client_address[0]=='172.16.42.2' and self.headers.get('Host')==f'{HOST}:{PORT}' and self.headers.get('Origin')==ORIGIN
    def do_OPTIONS(self):self.reply(204 if self.allowed() else 403)
    def do_POST(self):
        if not self.allowed() or self.headers.get('X-V35-Lab')!='radio':return self.reply(403)
        path=self.path.split('/')
        if len(path)!=3 or path[1] not in DUR or path[2] not in ('start','stop'):return self.reply(404)
        _,k,op=path
        with lock:
            if op=='stop':
                cancel[k].set()
            elif k not in jobs or not jobs[k].is_alive():
                cancel[k].clear()
                update(k,{'running':True,'until':now()+DUR[k]},True)
                jobs[k]=threading.Thread(target=test,args=(k,),daemon=True)
                jobs[k].start()
        self.reply(202)
if __name__=='__main__':
    signal.signal(signal.SIGTERM,lambda *_:halt.set())
    signal.signal(signal.SIGINT,lambda *_:halt.set())
    for f in (monitor,output,traffic):threading.Thread(target=f,daemon=True).start()
    while not halt.is_set():
        try:
            with HTTPServer((HOST,PORT),Action) as s:
                s.timeout=.5
                while not halt.is_set():s.handle_request()
        except OSError as exc:
            # Keep read-only telemetry alive if the dedicated USB link is absent.
            # Never fall back to listening on WLAN or a wildcard socket.
            if exc.errno!=errno.EADDRNOTAVAIL:raise
            halt.wait(3)
    for t in jobs.values():t.join(12)
    OUT.unlink(missing_ok=True)

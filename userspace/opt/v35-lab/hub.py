#!/usr/bin/python3
from ssc import Client,unpack_from
from pathlib import Path
import http.server as http,os,threading,select,time,socket,subprocess,math,json,urllib.request,traceback,contextlib
now=time.monotonic
cache={}
def put(k,v,life=2):
 cache[k]=(v, now()+life)
def job(f):
 def loop():
  while True:
   try:f()
   except Exception as e:print(f.__name__,str(e)[:120],flush=True)
   time.sleep(3)
 threading.Thread(target=loop,daemon=True).start()
def sensors():
 channels={}
 for k,hz in dict(mag=50,pressure=16,ambient_light=0,proximity=0,rotv=50).items():
  c=Client();uid=c.find(k)
  if not uid:continue
  if hz:c.start(uid,hz)
  else:c.ask(uid,514,b'')
  channels[c.s]=(k,c)
 last=now();sensorsAt={};prevP=None
 while now()-last<3:
  for s in select.select(list(channels),[],[],.5)[0]:
   k,c=channels[s]
   for _,m,t,b in c.poll(0):
    if m==769 and k=='proximity':put(k,b[1][0],86400)
    if m!=1025:continue
    a=[unpack_from('<f',v)[0] for v in b[1] if isinstance(v,bytes) and len(v)==4]
    if not a or not all(map(math.isfinite,a)):continue
    last=now()
    if k=='pressure':
     if not 300<a[0]<1100:continue
     prevP=a[0] if prevP is None else .91*prevP+.09*a[0]
     a=[round(prevP,4)]
    if k=='rotv' and len(a)==4:put('accuracy',b.get(2,[0])[0])
    put(k,a,86400 if k=='ambient_light' else 2)
    if k in sensorsAt and t>sensorsAt[k]:put(k+'Hz',round(19200000/(t-sensorsAt[k]),1))
    sensorsAt[k]=t
 for k in channels: k.close()
def laser():
 with subprocess.Popen(['./tof'],stdout=subprocess.PIPE) as p:
  for line in p.stdout:
   mm,status,signal,bg=map(int,line.split())
   put('tof',{'mm':mm if status==11 and 0<mm<2001 else None,'status':status,'signal':signal/128,'ambient':bg/128},.8)
def six():
 with urllib.request.urlopen('http://127.0.0.1:8081/live',timeout=4) as r:
  for line in r:
   if line.startswith(b'data: '):put('six',json.loads(line[6:]),.6)
def value(path,scale=1):
 try:return round(float(Path(path).read_text())/scale,2)
 except:return None
def devices():
 while True:
  path='/sys/class/power_supply/qcom-battery/'
  put('battery',[value(path+'capacity'),value(path+'voltage_now',1000000),value(path+'temp',10)],5)
  try:
   with urllib.request.urlopen('http://127.0.0.1:8080/status',timeout=1) as r:put('cam',json.load(r),3)
  except:pass
  for f in Path('/run/v35-lab').glob('*.json'):
   try:
    if time.time()-f.stat().st_mtime < 5:put(f.stem,json.loads(f.read_text()),3)
   except:pass
  time.sleep(.65)
def snap():
 t=now()
 return {k:v for k,(v,expiry) in cache.copy().items() if t<expiry}
class Web(http.BaseHTTPRequestHandler):
 def log_message(self,*a):pass
 def do_GET(self):
  key=self.path.split('?')[0]
  if key=='/':key='/index.html'
  if key not in ['/data','/live'] and (not key[1:].replace('-','').replace('.','').isalnum() or not Path('web'+key).is_file()):return self.send_error(404)
  self.send_response(200)
  mime={'js':'text/javascript','html':'text/html; charset=utf-8','css':'text/css','svg':'image/svg+xml','jpg':'image/jpeg','png':'image/png','/data':'application/json','/live':'text/event-stream'}
  self.send_header('Content-Type',mime.get(key.split('.')[-1],'application/octet-stream'))
  self.send_header('Cache-Control','no-store')
  self.end_headers()
  try:
   if key=='/data':return self.wfile.write(json.dumps(snap()).encode())
   if key!='/live':return self.wfile.write(Path('web'+key).read_bytes())
   self.connection.setsockopt(socket.IPPROTO_TCP,socket.TCP_NODELAY,1)
   self.connection.settimeout(2)
   while True:
    self.wfile.write(b'data: '+json.dumps(snap(),separators=(',',':')).encode()+b'\n\n')
    time.sleep(.025)
  except OSError:pass
if __name__=='__main__':
 s=http.ThreadingHTTPServer(('127.0.0.1',8082),Web)
 def usb():
  http.ThreadingHTTPServer(('172.16.42.1',8082),Web).serve_forever()
 job(usb)
 for f in [six,devices,sensors,laser]:job(f)
 s.serve_forever()

import ctypes as C, json, threading,os, time, urllib.request, subprocess, traceback, http.server as http, socket, collections, math, struct, io,sys
from pathlib import Path
import re,ipaddress,zipfile
from urllib.parse import urlsplit
now=time.monotonic
lib=C.CDLL('./v35map.so')
cfg=json.loads(Path('fit.json').read_text())
D=C.c_double;I=C.c_int;PD=C.POINTER(D)
lib.reset_engine.argtypes=[PD,PD]
lib.frame_step.argtypes=[C.c_char_p,I,I,D,D,PD,I]
lib.info.restype=C.c_char_p
lib.area_info.argtypes=[I];lib.area_info.restype=C.c_char_p
lib.area_blob.argtypes=[I,C.POINTER(I)];lib.area_blob.restype=C.c_void_p
lib.data_blob.argtypes=[I,C.POINTER(I),I,D,D]
lib.data_blob.restype=C.c_void_p
def arr(v):return (D*len(v))(*v)
lock=threading.RLock()
actions=threading.Lock()
displayCache={};session=int(time.time()*1000);fast=False;imuDelta=None;error='';running=paused=False;fps=ms=0.;sequence=0;tof=-1;temp=0;stamp=0
qbuf=collections.deque(maxlen=1050)
imuSource="waiting";imuHz=0.;sourceGaps=0
scene=''
EXPOSURE_BIAS_MS=17  # Assumed offset, not a measured sensor synchronisation error.
packet=struct.Struct("<Q10f")
preparing=False;pending=None;viewer=None;lastLink=0
def refresh_peer():
 # Wake the paired Mac's Wi-Fi neighbour cache only while this viewer is connected.
 global lastLink
 while True:
  time.sleep(2)
  peer=viewer
  if not peer or now()-peer[0]>16 or now()-lastLink<17:continue
  try:
   address,sport,server,port=peer[1].split()
   a=ipaddress.IPv4Address(address);b=ipaddress.IPv4Address(server)
   if port!='22' or not a.is_private or a.is_loopback or a.is_link_local or a.is_multicast or address.startswith('172.16.'):continue
   if not b.is_private or b.is_loopback or a.packed[:3]!=b.packed[:3]:continue
   expected=['%08X:0016'%int.from_bytes(b.packed,'little'),'%08X:%04X'%(int.from_bytes(a.packed,'little'),int(sport)),'01']
   if not any(line.split()[1:4]==expected for line in Path('/proc/net/tcp').read_text().splitlines()[1:]):continue
   lastLink=now()
   subprocess.run(['/usr/sbin/arping','-I','wlan0','-c','1','-w','1',str(a)],stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=2)
  except Exception:continue
def reset():
 global session,sequence,ms,fps,error,stamp,imuDelta,fast,scene
 with lock:
  if not lib.reset_engine(arr(cfg['h']),arr(cfg['g'])):raise RuntimeError('map init failed')
  session+=1;sequence=0;imuDelta=None;fast=False;scene='';ms=fps=stamp=0;error='';displayCache.clear()
def blob(kind):
 with lock:
  size=I();ptr=lib.data_blob(kind,C.byref(size),2 if paused else int(running),fps,tof)
  return C.string_at(ptr,size.value) if ptr and size.value else b''
def state():
 with lock:
  d=json.loads(lib.info())
  try:last=qbuf[-1]
  except IndexError:last=None
  if last and 0<=now()-last[0]<.2 and not d.get('keys'):
   d['imuPose']=[round(x,6) for x in last[1]]
  d.update(preparing=preparing,scene=scene,exposureBiasMs=EXPOSURE_BIAS_MS,fast=fast,imuDelta=imuDelta,imuSource=imuSource,imuHz=imuHz,imuBreaks=sourceGaps,session=session,seq=sequence,fps=round(fps,1),ms=round(ms,1),running=running,paused=paused,tof=tof,temp=temp,error=error,age=round(now()-stamp,2) if stamp else None,display=Path('/run/v35-map-display/return').exists(),iso=bool(lib.view_mode(0)))
  return d
def get(url,timeout=1):return urllib.request.urlopen('http://'+url,timeout=timeout)
def add_samples(data,stamp):
 global imuSource,imuHz,sourceGaps
 if len(data)!=8*packet.size:raise ValueError('Incomplete IMU packet')
 for row in packet.iter_unpack(data):
  t=row[0]*1e-9;q=row[1:5]
  if not -0.002<=stamp-t<=1.05 or not .98<sum(x*x for x in q)<1.02:raise ValueError('Unexpected IMU data')
  if qbuf:
   dt=t-qbuf[-1][0]
   if dt<=0:continue
   if dt>.0015:sourceGaps+=1
  qbuf.append((t,q))
 if len(qbuf)>=1000:
  imuHz=round(999/(qbuf[-1][0]-qbuf[-1000][0]),1)
 imuSource='samples'
def legacy_poses():
 global imuSource,imuHz
 shifts=collections.deque(maxlen=300)
 with get('127.0.0.1:8081/live',3) as r:
  for line in r:
   if line.startswith(b'data: '):
    t=now();q=json.loads(line[6:])
    if len(q)>=12 and all(math.isfinite(x) for x in q[:4]):
     ticks=q[11]/19200000.
     shifts.append(t-q[5]*.001-ticks)
     if abs(shifts[-1]-shifts[0])>.25:
      shifts.clear();qbuf.clear();continue
     qbuf.append((ticks+min(shifts),q[:4]))
     imuSource='preview'
     if len(qbuf)>=55:imuHz=round(54/(qbuf[-1][0]-qbuf[-55][0]),1)
def poses():
 global imuSource,imuHz
 while True:
  imuSource='waiting';imuHz=0.;qbuf.clear()
  try:
   try:
    with get('127.0.0.1:8081/samples.bin',3) as r:
     while True:add_samples(r.read(8*packet.size),now())
   except urllib.error.HTTPError as err:
    if err.code!=404:raise
    legacy_poses()
  except Exception:
   imuSource='waiting';imuHz=0.;qbuf.clear();time.sleep(.5)
def sensors():
 global tof,temp
 while True:
  try:
   with get('127.0.0.1:8082/data',1) as r:tof=(json.load(r).get('tof') or {}).get('mm') or -1
  except:tof=-1
  try:temp=int(Path('/sys/class/power_supply/qcom-battery/temp').read_text())/10
  except:pass
  time.sleep(.16 if running and not paused else 1.2)
def orientation(target):
 samples=list(qbuf)
 if not samples:return 0,[0,0,0,1],None
 t,q=min(samples,key=lambda a:abs(a[0]-target))
 delta=round((t-target)*1000,2)
 if abs(delta)>(3.5 if imuSource=='samples' else 40):return 0,[0,0,0,1],delta
 for i in range(len(samples)-1,0,-1):
  t1,b=samples[i];t0,a=samples[i-1]
  if t0<=target<=t1 and .0001<t1-t0<(.0021 if imuSource=='samples' else .042):
   v=(target-t0)/(t1-t0)
   if sum(x*y for x,y in zip(a,b))<0:b=[-x for x in b]
   q=[x*(1.-v)+y*v for x,y in zip(a,b)]
   norm=math.sqrt(sum(x*x for x in q));q=[u/norm for u in q]
   break
 return 1,q,delta
def scene_hint(raw,cut):
 # Subsample the actual uncompressed pair. Only a short hint leaves the phone.
 if cut!=582*436*3 or len(raw)!=cut+1164*872:return ''
 left=sorted(raw[:cut:2053]);right=sorted(raw[cut::2053])
 a,b=left[len(left)//10],left[len(left)*9//10]
 x,y=right[len(right)//10],right[len(right)*9//10]
 if b<34 and y<34:return 'dark'
 if b<27 and y>68:return 'rearDark'
 if y<24 and b>68:return 'wideDark'
 if a>224 and x>224:return 'bright'
 if b-a<16 and y-x<16:return 'plain'
 return ''
def worker():
 global sequence,ms,fps,error,paused,stamp,fast,imuDelta,scene
 prev=0;t0=now();n=0;probe=0;slowFrames=0
 while True:
  if not running or paused:
   t0=now();n=0;slowFrames=0;time.sleep(.06);continue
  if temp>=44:
   with lock:
    error='电池温度偏高，已暂停，请通风降温';paused=True;displayCache.clear()
   continue
  s=session;st=now()
  try:
   useFast=now()>probe
   if useFast:
    try:r=get('127.0.0.1:8080/fastpair?after='+str(round(prev*1e6)),.7)
    except (OSError,ValueError):
     probe=now()+12;useFast=False
   if not useFast:r=get('127.0.0.1:8080/pair',1.5)
   with r:
    ts=float(r.headers['X-Rear-Us'])*1e-6;tw=float(r.headers['X-Wide-Us'])*1e-6
    cut=int(r.headers['X-Rear-Bytes']);raw=r.read(7000001)
   if useFast and (cut!=582*436*3 or len(raw)!=cut+1164*872):probe=now()+15;continue
   fast=useFast
   if ts<=prev:
    if prev-ts>1.:prev=0
    if now()-stamp>1.5:raise ValueError('等待双摄恢复出帧')
    time.sleep(.012);continue
   if ts>now()+.5 or now()-ts>1.0: raise ValueError('相机时间戳异常')
   prev=ts
   target=ts-EXPOSURE_BIAS_MS*.001
   useIMU,quat,imuDelta=orientation(target)
   with lock:
    if s!=session or paused or not running:continue
    result=lib.frame_step(raw,len(raw),cut,ts,(tw-ts)*1000,arr(quat),useIMU)
    idle=bool(lib.slow_state())
    scene=scene_hint(raw,cut) if useFast and idle else ''
    if result:raise ValueError('图像解析失败')
    stamp=now();ms=(stamp-st)*1000;sequence+=1;n+=1;error=''
    if stamp-t0>=1:fps=n/(stamp-t0);t0=stamp;n=0
   slow=(temp>42 or (sequence>60 and sequence%5==0 and ms>120))
   slowFrames=slowFrames+1 if idle else 0
   delay=.28 if slowFrames>20 else .13 if slow else .068
   time.sleep(max(.002,delay-(now()-st)))
  except Exception as ex:
   if not error: print(str(ex),file=sys.stderr,flush=True)
   error='主摄或超广角没有更新画面，已暂停写入，等待双摄恢复';time.sleep(.3)
def cameras():
 # A stream that is listed in the status page can still be stalled.
 def counts():
  with get('127.0.0.1:8080/status',.65) as r:status=json.load(r)
  return tuple(int(status[name]['frames']) for name in ('rear','wide','front'))
 try:
  first=counts()
  for _ in range(3):
   time.sleep(.12)
   if all(b>a for a,b in zip(first,counts())):return True
 except Exception:pass
 return False
def prepare_camera():
 global preparing,pending,error
 try:
  res=subprocess.run(['/usr/sbin/systemctl','start','v35-scan-ready.service'],timeout=85)
  success=res.returncode==0 and cameras()
 except Exception:success=False
 with actions:
  a=pending;pending=None;preparing=False
  if not success and a:error='三路画面未全部更新，请先关掉相机预览后重试。若仍失败，请检查相机服务'
 if a and success:command(a,prepared=True)
def command(a,prepared=False):
 global paused,running,error,preparing,pending
 with actions:
  if a in ['start','resume','reset','show'] and temp>=44:return '电池温度偏高，请先降温'
  if a=='stop':pending=None;error=''
  if a=='hide' and pending=='show':pending='start'
  if a in ['start','resume','reset','show']:
   if preparing:return '正在启动后双摄'
   if not running and not prepared and not cameras():
    pending=a;preparing=True;error=''
    threading.Thread(target=prepare_camera,daemon=True).start()
    return ''
   if a=='reset':reset()
   if a!='show' or not running:running=True;paused=False;error=''
  elif a=='view':
   with lock:lib.view_mode(1)
  elif a=='pause' and running:paused=True
  elif a=='stop':paused=False;running=False
  elif a!='hide':return '当前不可用'
  with lock:displayCache.clear()
  if a in ('show','hide','stop'):
   op='start' if a=='show' else 'stop'
   subprocess.run(['systemctl','--no-block',op,'v35-map-display.service'],timeout=3)
  return ''
def ply(points):
 f=io.BytesIO();f.write(('ply\nformat ascii 1.0\ncomment V35 experimental map in meters, camera coordinates x right y down z forward\nelement vertex %d\nproperty float x\nproperty float y\nproperty float z\nproperty uchar red\nproperty uchar green\nproperty uchar blue\nend_header\n'%(len(points)//24)).encode())
 for x,y,z,r,g,b in struct.iter_unpack('<6f',points):f.write(('%.5f %.5f %.5f %d %d %d\n'%(x,y,z,round(255*r),round(255*g),round(255*b))).encode())
 return f.getvalue()
def csv_bytes(status):
 gaps=set(status.get('breaks',[]));seg=0
 f=io.StringIO();f.write('x_m,y_down_m,z_m,segment\n')
 for i,p in enumerate(status['path']):
  if i in gaps:seg+=1
  f.write(','.join(map(str,p+[seg]))+'\n')
 return f.getvalue().encode()
def area_zip(index):
 with lock:
  meta=lib.area_info(index)
  if not meta:return None
  n=I();ptr=lib.area_blob(index,C.byref(n))
  points=C.string_at(ptr,n.value) if ptr and n.value else b''
 f=io.BytesIO()
 with zipfile.ZipFile(f,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=1) as z:
  z.writestr('path.csv',csv_bytes(json.loads(meta)));z.writestr('map.ply',ply(points))
  z.writestr('state.json',meta)
 return f.getvalue()
hosts=['127.0.0.1','localhost','172.16.42.1']
origins=['http://%s:%s'%(h,p) for h in hosts for p in [8082,8083,18083]]
class Web(http.BaseHTTPRequestHandler):
 def log_message(self,*args):pass
 def handle_one_request(self):
  try:super().handle_one_request()
  except (BrokenPipeError,ConnectionResetError):self.close_connection=True
 def send(self,data,t='application/json',code=200):
  self.send_response(code)
  origin=self.headers.get('Origin')
  if origin in origins:self.send_header('Access-Control-Allow-Origin',origin)
  self.send_header('Access-Control-Allow-Methods','GET, POST, OPTIONS')
  self.send_header('Access-Control-Allow-Headers','Content-Type')
  self.send_header('Cache-Control','no-store')
  self.send_header('Connection','close');self.send_header('Content-Type',t)
  self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
 def allowed(self):
  return self.client_address[0] in ('172.16.42.2','172.16.42.1','127.0.0.1') and self.headers.get('Host','127.0.0.1').split(':')[0] in hosts and (not self.headers.get('Origin') or self.headers['Origin'] in origins)
 def do_OPTIONS(self):self.send(b'')
 def do_POST(self):
  if not self.allowed() or self.path!='/control' or self.headers.get_content_type()!='application/json':return self.send_error(403)
  try:
   n=int(self.headers.get('Content-Length',0))
   if not 0<n<512:raise ValueError()
   a=json.loads(self.rfile.read(n))['action']
   msg=command(a)
   self.send(json.dumps({'ok':not msg,'message':msg}).encode())
  except (ValueError,KeyError,TypeError):self.send_error(400)
 def do_GET(self):
  if not self.allowed():return self.send_error(403)
  url=urlsplit(self.path);key=url.path
  if key=='/state':
   global viewer
   marker=self.headers.get('X-V35-Viewer','')
   if self.client_address[0]=='127.0.0.1' and 8<len(marker)<96:viewer=(now(),marker)
   return self.send(json.dumps(state(),allow_nan=False).encode())
  old=re.fullmatch(r'/area/([0-9]{1,7})[.]zip',key)
  if old:
   data=area_zip(int(old.group(1)))
   return self.send(data,'application/zip') if data else self.send_error(404)
  if key=='/phone.jpg':
   k=3 if 'landscape=1' in url.query else 2
   with lock:
    if k not in displayCache or displayCache[k][0]!=sequence:displayCache[k]=(sequence,blob(k))
    image=displayCache[k][1]
   return self.send(image,'image/jpeg')
  if key in ('/frame.jpg','/thumb.jpg'):
   img=blob(4 if key=='/thumb.jpg' else 0);return self.send(img,'image/jpeg',200 if img else 204)
  if key=='/map.bin':return self.send(blob(1),'application/octet-stream')
  if key=='/map.ply':return self.send(ply(blob(1)),'application/octet-stream')
  if key=='/path.csv':return self.send(csv_bytes(state()),'text/csv')
  if key in ['/','/space.js','/style.css','/three.js']:
   f='scan.html' if key=='/' else key[1:];p=Path('/opt/v35-lab/web')/f
   if p.is_file():return self.send(p.read_bytes(),{'html':'text/html; charset=utf-8','js':'text/javascript','css':'text/css'}[p.suffix[1:]])
  self.send_error(404)
def serve(ip):
 while True:
  try:http.ThreadingHTTPServer((ip,8083),Web).serve_forever()
  except OSError:time.sleep(3)
if __name__=='__main__':
 reset()
 for f in (poses,sensors,refresh_peer,worker,lambda:serve('172.16.42.1')):threading.Thread(target=f,daemon=True).start()
 serve('127.0.0.1')

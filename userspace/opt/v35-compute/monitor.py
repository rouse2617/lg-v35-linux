from pathlib import Path
import os,json,time,socket,struct,subprocess
def txt(p):
 try:return Path(p).read_text().strip()
 except:return ''
def number(p,k=1):
 try:return round(float(txt(p))/k,1)
 except:return None
def temp(t):return number(t+'/temp',1e3)
temps={txt(p/'type'):str(p) for p in Path('/sys/class/thermal').glob('thermal_zone*')}
procs={txt(p/'name'):str(p) for p in Path('/sys/class/remoteproc').glob('remoteproc*')}
def endpoints():
 out={}
 for line in subprocess.check_output(["/usr/sbin/qrtr-lookup"],text=True,timeout=2).splitlines():
  a=line.split()
  if len(a)>4 and a[0]=='15' and a[2] in ('32','64','48'):out[int(a[2])]=(int(a[3]),int(a[4]))
 return out
def measure(node):
 if not node:return None
 try:
  with socket.socket(socket.AF_QIPCRTR,socket.SOCK_DGRAM) as s:
   s.settimeout(.065)
   buf=struct.pack('<BHHHBH4s',0,1,32,7,1,4,b'ping')
   t=time.monotonic_ns();s.sendto(buf,node);r,peer=s.recvfrom(64);dt=time.monotonic_ns()-t
   if peer==node and r[:5]==bytes((2,1,0,32,0)) and r[7:14]==bytes((2,4,0,0,0,0,0)) and r[14:21]==bytes((16,4,0))+b'pong':return round(dt/1e6,3)
 except OSError:pass
 return None
def echo(node):
 # QMI Test DATA_REQ / DATA_RESP v01, as in Linux samples/qmi/qmi_sample_client.c.
 # Only deterministic test bytes leave the host, never sensor or image data.
 if not node:return None
 try:
  payload=bytes(range(256))*4
  n=len(payload)
  query=struct.pack('<BHHHBHH',0,2,0x21,n+5,1,n+2,n)+payload
  expected=struct.pack('<BHHHBHHHBHH',2,2,0x21,n+12,2,4,0,0,16,n+2,n)+payload
  with socket.socket(socket.AF_QIPCRTR,socket.SOCK_DGRAM) as s:
   s.settimeout(.065)
   start=time.monotonic_ns();s.sendto(query,node);reply,addr=s.recvfrom(2048)
   elapsed=time.monotonic_ns()-start
   if addr==node and reply==expected:return round(elapsed/1e6,3)
 except OSError:pass
 return None
last={};when=0
ports={};lastdiscovery=-1e9;delays=[None]*3;lastcheck=0
echotime=None
def sample():
 global last,when,ports,lastdiscovery,delays,lastcheck,echotime
 t=time.monotonic()
 data={}
 for k,n in zip(('gpu','v0','v1','v2'),('gpu-irq','acb3000.camss_msm_vfe0','acb3000.camss_msm_vfe1','acb3000.camss_msm_vfe2')):
  for line in counts:
   if line.strip().endswith(n):
    total=0
    for word in line.split()[1:]:
     if not word.isdecimal():break
     total+=int(word)
    data[k]=total
 data2={k:round((v-last[k])/(t-when),1) for k,v in data.items() if k in last};last,when=data,t
 s={'mhz':number('/sys/class/devfreq/5000000.gpu/cur_freq',1e6),'gt':temp(temps.get('gpu-top-thermal','')),'dt':temp(temps.get('q6-hvx-thermal','')),'irq':data2,'dsp':[txt(procs.get(n,'')+'/state') for n in ('adsp','cdsp','slpi')],'ife':[number('/sys/kernel/debug/clk/cam_cc_ife_%s_clk/clk_rate'%i,1e6) for i in ('0','1','lite')]}
 if t-lastdiscovery>60:
  try:ports=endpoints()
  except Exception:ports={}
  lastdiscovery=t
 if t-lastcheck>2:
  delays=[measure(ports.get(n)) for n in [32,64,48]];lastcheck=t
  echotime=echo(ports.get(64)) if delays[1]!=None else None
 s['rtt']=delays
 s['echo']=echotime
 try:
  a=json.loads(txt('/run/v35-compute/frame.json')); s['renderer']=a['renderer'];s['check']=a['check']
  if t-a['time']<2:s['jobs']={k:a[k] for k in ('ms','src','edge','n','mode','backend') if k in a}
 except Exception:pass
 try:
  f=Path('/run/v35-lab/compute.part');f.write_text(json.dumps(s,separators=(',',':')));f.replace(f.with_suffix('.json'))
 except OSError:pass
while True:
 counts=txt('/proc/interrupts').splitlines()
 sample()
 time.sleep(.92)

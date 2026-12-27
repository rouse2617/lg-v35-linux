"""Only fixed transactions for identified components, no generic bus control."""
import os, math, time, subprocess, fcntl, threading, re, array, select
from pathlib import Path
from contextlib import contextmanager
BUS=12
vlock=threading.Lock()
def rd(address,register):
 if address==0x59 and register in [0,1,3,6,9]:part=[str(register)]
 elif address==0x61 and register in [6,0x4c,0x3c]:part=['0',str(register)]
 elif address==0x48 and register==64:part=['64']
 else:raise ValueError()
 if Path(f'/sys/bus/i2c/devices/12-{address:04x}/driver').exists():raise OSError()
 result=subprocess.run(['i2ctransfer','-y','12',f'w{len(part)}@0x{address:x}',*part,'r1'],capture_output=True,text=True,timeout=.7)
 if result.returncode!=0:raise OSError('unavailable')
 return int(result.stdout.strip(),16)
def probe_haptic():
 try:
  if rd(0x59,0)==0xf8:
   rev=rd(0x59,1)
   return f'已读出芯片 ID 0xF8，版本 0x{rev:02X}。'
 except (OSError,ValueError,subprocess.SubprocessError):pass
 return ''
def probe_receiver():
 try:
  firmware=rd(0x61,6)
  mode=rd(0x61,0x4c)
  setpoint=rd(0x61,0x3c)
  return {'mode':'Qi' if mode&32 else 'PMA' if mode&64 else '待机','fw':firmware,'setpoint':setpoint/10}
 except (OSError,ValueError,subprocess.SubprocessError):return {}
def haptic():
 # No reset, supply level, timing changes or unbounded writes. Keep hardware watchdog intact.
 if not vlock.acquire(False):return '正在测试'
 try:
  if not probe_haptic() or rd(0x59,6)&15 or rd(0x59,3)>0:return '马达忙或时序不符合预期'
  if int(Path('/sys/class/power_supply/qcom-battery/temp').read_text())>=450:return '电池温度偏高，已取消测试'
  # 240 samples (30 ms), 8 kHz, 20 percent signed full-scale.
  out=bytes(int(round(25*math.sin(math.pi*j/239)**2*math.sin(2*math.pi*4.5*j/240)))&255 for j in range(240))
  from ctypes import Structure,c_ushort,c_uint,POINTER,c_ubyte
  class Msg(Structure):_fields_=[('addr',c_ushort),('flags',c_ushort),('length',c_ushort),('p',POINTER(c_ubyte))]
  class Txn(Structure):_fields_=[('msg',POINTER(Msg)),('n',c_uint)]
  with open('/dev/i2c-12','r+b',buffering=0) as f:
   def transfer(msgs):
    t=Txn((Msg*len(msgs))(*msgs),len(msgs))
    if fcntl.ioctl(f,0x0707,t)!=len(msgs):raise OSError()
   def fifo(reg):
    tx=(c_ubyte*1)(reg);rx=(c_ubyte*1)()
    transfer([Msg(0x59,0,1,tx),Msg(0x59,1,1,rx)])
    return rx[0]
   start=time.monotonic()
   for j in range(0,len(out),30):
    while fifo(3)>38:
     if time.monotonic()-start>.09:raise OSError()
     time.sleep(.0007)
    buf=(c_ubyte*31)(4,*out[j:j+30])
    transfer([Msg(0x59,0,31,buf)])
    if fifo(9)!=30:return '芯片未确认全部采样'
   time.sleep(.03)
   return '已发送 30 ms 脉冲，队列已排空' if fifo(3)==0 else '芯片尚未确认排空'
 except Exception:return '未能完成测试'
 finally:vlock.release()
# LGE mixer_paths_tavil.xml, handset-dmic-endfire on the SDM845. No output changes.
routes=[
 ('ADC1 Volume','6'),('ADC3 Volume','6'),
 ('AMIC MUX7','ADC1'),('AMIC MUX8','ADC3'),('ADC MUX7','AMIC'),('ADC MUX8','AMIC'),
 ('CDC_IF TX7 MUX','DEC7'),('CDC_IF TX8 MUX','DEC8'),
 ('AIF1_CAP Mixer SLIM TX7','on'),('AIF1_CAP Mixer SLIM TX8','on'),
 ('MultiMedia1 Mixer SLIMBUS_0_TX','on')]
def mix(name,mode='cget',value=''):
 args=['amixer','-c','LGV35',mode,'name='+name]+([str(value)] if value!='' else [])
 return subprocess.run(args,check=True,timeout=1,capture_output=True,text=True).stdout
def audit():
 previous={}
 for name,val in routes:
  s=mix(name)
  tag=re.search(r': values=([a-z0-9]+)',s)
  if not tag:raise ValueError('mixer')
  previous[name]=tag.group(1)
  if re.search(r'type=ENUMERATED',s) and not ("'"+val+"'") in s:raise ValueError('mux '+name)
 return previous
@contextmanager
def microphone_route():
 if not Path('/proc/device-tree/sound/audio-routing').exists():raise ValueError('no routing')
 for f in Path('/proc/asound/card0').glob('pcm*c/sub*/status'):
  if f.read_text().strip()!='closed':raise ValueError('busy')
 previous=audit()
 changed=[]
 try:
  for name,val in routes:
   changed.append(name)
   mix(name,'cset',val)
  yield
 finally:
  for name in reversed(changed):
   try:mix(name,'cset',previous[name])
   except Exception:pass
def rms(data):
 pcm=array.array('h',data)
 levels=[]
 for ch in range(2):
  samples=pcm[ch::2];n=len(samples)
  power=max(0,sum(x*x for x in samples)/n-(sum(samples)/n)**2)
  levels.append(round(max(-96,10*math.log10(max(.01,power)/(32768**2))),1))
 return levels
def sound_meter(alive,publish):
 if not alive():return '已停止'
 result='已停止'
 with microphone_route():
  if not alive():return '已取消'
  # Local pipe only. Drop PCM immediately after reducing to the two levels.
  with subprocess.Popen(['arecord','-q','-D','hw:LGV35,0','-t','raw','-f','S16_LE','-r','48000','-c','2','-d','8'],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,bufsize=0) as p:
   try:
    start=time.monotonic();seen=0;heard=[False,False];data=bytearray()
    while alive() and time.monotonic()-start<8.1:
     if not select.select([p.stdout],[],[],.1)[0]:continue
     chunk=os.read(p.stdout.fileno(),16384)
     if not chunk:break
     data.extend(chunk)
     if len(data)>=15360:
      n=len(data)//4*4;levels=rms(data[:n]);del data[:n];seen+=1
      for i in range(2):heard[i]|=levels[i]>-88
      publish(levels)
    if not seen:result='无采样返回'
    elif not alive():result='已停止采集'
    elif all(heard):result='两路均检测到电平'
    elif any(heard):result='仅一路检测到电平'
    else:result='采集完成，未检测到有效电平'
   finally:
    if p.poll() is None:
     p.terminate()
     try:p.wait(timeout=.35)
     except subprocess.TimeoutExpired:p.kill()
 return result

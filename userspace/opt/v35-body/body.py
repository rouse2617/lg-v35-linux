#!/usr/bin/python3
"""V35 USB status and short user-initiated tests. Never log input, audio or images."""
import json, os, re, signal, subprocess, threading, time
from pathlib import Path
from http.server import ThreadingHTTPServer,BaseHTTPRequestHandler
import auxiliary as aux
now=time.monotonic
ORIGIN='http://172.16.42.1:8082'
RUN=Path('/run/v35-lab')
MAP=Path('/run/v35-map-display/return')
panel='/sys/class/backlight/ae94000.dsi.0/'
usb='/sys/class/power_supply/pmi8998-charger/'
fg='/sys/class/power_supply/qcom-battery/'
screen='/sys/class/drm/card0-DSI-1/'
def read(path):
 try:return Path(path).read_text().strip()
 except (OSError,ValueError):return ''
def number(path,d=1):
 try:return round(int(read(path))/d,3)
 except ValueError:return None
def bus():
 path=Path('/sys/bus/i2c/devices/i2c-12')
 return read(path/'name')=='Geni-I2C' and str((path/'of_node').resolve()).endswith('/geniqup@ac0000/i2c@a90000')
def has_audio():
 return (read('/proc/asound/card0/id')=='LGV35' and Path('/dev/snd/pcmC0D0c').exists())
def has_routes():
 p=Path('/proc/device-tree/sound/audio-routing')
 try:return p.read_bytes()==b'AMIC1\0MIC BIAS1\0AMIC3\0MIC BIAS3\0'
 except OSError:return False
def status():
 w=next((p for p in Path('/sys/class/power_supply').iterdir() if read(p/'type')=='Wireless'),None)
 return {
  'size':read('/sys/class/graphics/fb0/virtual_size'),
  'dpms':read(screen+'dpms'),'displayMap':MAP.exists(),
  'brightness':number(panel+'actual_brightness'),'max':number(panel+'max_brightness'),
  'touch':any(read(p)=='stmfts' for p in Path('/sys/class/input').glob('event*/device/name')),
  'card':has_audio(),'routes':has_routes() and mixer_ready,
  'codec':Path('/sys/bus/slimbus/devices/217:250:1:0/driver').exists(),
  'dac':Path('/sys/bus/i2c/devices/12-0048/driver').exists(),
  'qwire':number(w/'online') if w else None,'i2c':bus(),
  'usbv':number(usb+'voltage_now',1e6),'usba':number(usb+'current_now',1e6),
  'input':number(usb+'online'),'voltage':number(fg+'voltage_now',1e6),
  'currentRaw':number(fg+'current_now',1e6),'temp':number(fg+'temp',10),
  'capacity':number(fg+'capacity'),'health':read(usb+'health'),
  'usbtype':read(usb+'usb_type').partition('[')[2].partition(']')[0],
  'busStatus':read(usb+'status'),'gauge':read(fg+'status'),
  'backend':Path('/dev/tty0').exists() and Path('/dev/fb0').exists(),
  'drive':drive,'headphone':headphone,
 }
closing=threading.Event()
lock=threading.Lock()
process=None; live={}; last=0; laststart=-1e3; note=''
drive='';headphone='';mixer_ready=False
owner='';heartbeat=0;mic=None;mic_stop=False;mic_note='';levels=None
last_pulse=-100;last_qi=-100
def periodic():
 global drive,headphone,mixer_ready
 found=False;checked=False
 while not closing.is_set():
  try:
   b=status()
   if RUN.is_dir():
    stage=RUN/'.body.tmp'
    stage.write_text(json.dumps(b,allow_nan=False))
    os.replace(stage,RUN/'body.json')
   if b['i2c'] and not found:
    found=True
    drive=aux.probe_haptic()
    try:
     x=aux.rd(0x48,64)
     headphone=f'ES9218 地址可读，状态 0x{x:02X}。音频输出尚未验证。'
    except (OSError,ValueError,subprocess.SubprocessError):
     headphone='ES9218 无应答。未切换耳放供电，耳机输出尚未验证。'
   if not b['i2c']:found=False;drive='';headphone=''
   if b['card'] and has_routes() and not checked:
    checked=True
    try:mixer_ready=len(aux.audit())==len(aux.routes)
    except Exception:mixer_ready=False
   if not b['card']:checked=mixer_ready=False
  except (ValueError,OSError):pass
  closing.wait(.7)
def alive():
 return not closing.is_set() and now()-heartbeat<1.6
def watch_test():
 while not closing.wait(.18):
  with lock:
   if process and not alive():process.terminate()
def read_panel(p):
 global process,live,last,note
 try:
  for line in p.stdout:
   with lock:
    live=json.loads(line);last=now()
 finally:
  p.wait()
  with lock:
   process=None;live={};last=0
   note='已回到原屏幕' if p.returncode==0 else '未能切换测试屏，可能有其他应用占用触控'
def read_mic():
 global mic,levels,mic_note
 def publish(v):
  global levels
  with lock:levels=v
 result='麦克风测试未完成，请确认声卡空闲'
 try:result=aux.sound_meter(lambda:alive() and not mic_stop,publish)
 except Exception:pass
 finally:
  with lock:
   mic=None;levels=None;mic_note=result
def submit(action,sid):
 global process,laststart,note,owner,heartbeat,mic,mic_note,mic_stop,last_pulse,last_qi
 if not sid or closing.is_set():return 403,{}
 with lock:
  if (process or mic) and sid!=owner:return 409,{}
  if action in ('start','micOn'):
   if process or mic or now()-laststart<1:return 409,{}
   if owner!=sid:note=mic_note=''
   laststart=now();owner=sid;heartbeat=now()
   if action=='start':
    if MAP.exists():return 409,{}
    note='正在切换测试屏'
    process=subprocess.Popen(['./panel','--test'],stdout=subprocess.PIPE)
    threading.Thread(target=read_panel,args=(process,),daemon=True).start()
   else:
    if not (has_audio() and has_routes() and mixer_ready):return 409,{}
    mic_stop=False;mic_note='正在接通双麦'
    mic=threading.Thread(target=read_mic,daemon=True);mic.start()
  elif action=='stop':
   if process:process.terminate()
  elif action=='micOff':mic_stop=True
  elif action=='pulse':
   if not drive or not bus() or now()-last_pulse<5 or process or mic or MAP.exists():return 409,{}
   last_pulse=now()
  elif action=='checkQi':
   if not bus() or now()-last_qi<3:return 409,{}
   last_qi=now()
  else:return 400,{}
 if action=='pulse':return 200,{'note':aux.haptic()}
 if action=='checkQi':return 200,{'receiver':aux.probe_receiver()}
 return 200,{}
def snapshot(sid):
 global heartbeat
 with lock:
  mine=bool(sid and owner==sid)
  if mine and (process or mic):heartbeat=now()
  s=dict(running=bool(process and mine),mic=bool(mic and mine),busy=bool((mic or process) and not mine),
   displayMap=MAP.exists(),note=note if mine else '',micNote=mic_note if mine else '',
   motorWait=max(0,round(5-(now()-last_pulse),1)))
  if mine and mic:s.update(levels=levels)
  if mine and process and now()-last<.6:s.update(live)
  return s
class Body(BaseHTTPRequestHandler):
 def log_message(self,*args):pass
 def authorized(self):
  return self.client_address[0] in ('172.16.42.1','172.16.42.2') and self.headers.get('Host')=='172.16.42.1:8086' and self.headers.get('Origin')==ORIGIN
 def reply(self,code,data=None):
  self.send_response(code)
  if self.authorized():self.send_header('Access-Control-Allow-Origin',ORIGIN)
  self.send_header('Cache-Control','no-store')
  self.send_header('Content-Type','application/json')
  self.send_header('X-Content-Type-Options','nosniff')
  self.send_header('Connection','close')
  body=json.dumps(data or {}).encode()
  self.send_header('Content-Length',str(len(body)));self.end_headers()
  try:self.wfile.write(body)
  except OSError:pass
 def sid(self):
  m=re.fullmatch(r'/test/([a-f0-9]{32})',self.path)
  return m.group(1) if m else ''
 def do_POST(self):
  if not self.authorized():return self.reply(403)
  if not self.sid() or self.headers.get('Content-Type')!='text/plain':return self.reply(400)
  n=self.headers.get('Content-Length')
  if not n or n not in ('4','5','6','7','8','9'):return self.reply(400)
  a=self.rfile.read(int(n)).decode('ascii',errors='replace')
  self.reply(*submit(a,self.sid()))
 def do_GET(self):
  if not self.authorized() or (self.path!='/test' and not self.sid()):return self.reply(403)
  self.reply(200,snapshot(self.sid()))
class Server(ThreadingHTTPServer):
 def get_request(self):
  s,a=super().get_request()
  s.settimeout(3)
  return s,a
if __name__=='__main__':
 server=Server(('172.16.42.1',8086),Body)
 def terminate(*args):
  closing.set()
  threading.Thread(target=server.shutdown,daemon=True).start()
 signal.signal(signal.SIGTERM,terminate)
 threading.Thread(target=periodic,daemon=True).start()
 threading.Thread(target=watch_test,daemon=True).start()
 try:server.serve_forever(.2)
 finally:
  closing.set()
  with lock:
   p=process;m=mic
  if p:
   p.terminate()
   try:p.wait(timeout=1.5)
   except subprocess.TimeoutExpired:p.kill()
  if m:m.join(5)
  server.server_close()

"""V35 pose preview and a private, full-rate, same-phone orientation feed."""
import collections, http.server as h, os, socket, subprocess, threading, time
from pathlib import Path

changed=threading.Condition()
history=collections.deque(maxlen=64)
latest=None
BATCH_BYTES=8*48
start=time.monotonic()

def read():
 global latest
 with subprocess.Popen(['./pose','--burst'],stdout=subprocess.PIPE) as p:
  seq=0
  while True:
   line=p.stdout.readline(512)
   if not (line.startswith(b'[') and line.endswith(b']\n')):break
   payload=p.stdout.read(BATCH_BYTES)
   if len(payload)!=BATCH_BYTES:break
   with changed:
    seq+=1
    history.append((seq,payload))
    if seq%2==0:latest=time.monotonic(),seq,line
    changed.notify_all()
 os._exit(1)

class Web(h.BaseHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_GET(self):
  feed=self.path=='/samples.bin'
  if feed:
   if self.client_address[0]!='127.0.0.1' or self.server.server_address[0]!='127.0.0.1':
    return self.send_error(404)
   if self.headers.get('Host','').split(':')[0]!='127.0.0.1' or self.headers.get('Origin'):
    return self.send_error(403)
  mime={'/':'text/html; charset=utf-8','/three.js':'text/javascript','/live':'text/event-stream','/samples.bin':'application/octet-stream'}
  if self.path not in mime:return self.send_error(404)
  self.send_response(200)
  self.send_header('Cache-Control','no-store')
  self.send_header('Content-Type',mime[self.path])
  self.send_header('X-Content-Type-Options','nosniff')
  self.end_headers()
  try:
   if self.path in ('/','/three.js'):
    return self.wfile.write(Path('index.html' if self.path=='/' else 'three.js').read_bytes())
   self.connection.setsockopt(socket.IPPROTO_TCP,socket.TCP_NODELAY,1)
   self.connection.settimeout(2)
   seq=0
   while True:
    with changed:
     if feed:
      if not changed.wait_for(lambda:history and history[-1][0]>seq,3):return
      if not seq:seq=history[0][0]-1
      body=b''.join(p for n,p in history if n>seq)
      seq=history[-1][0]
     else:
      if not changed.wait_for(lambda:latest and latest[1]>seq,3):return
      _,seq,line=latest
      body=b'data: '+line+b'\n'
    self.wfile.write(body)
  except OSError:pass

def serve(ip):
 while True:
  try:
   with h.ThreadingHTTPServer((ip,8081),Web) as server:server.serve_forever()
  except OSError:time.sleep(3)

if __name__=='__main__':
 for ip in ('172.16.42.1','127.0.0.1'):
  threading.Thread(target=serve,args=(ip,),daemon=True).start()
 threading.Thread(target=read,daemon=True).start()
 while True:
  time.sleep(.5)
  if time.monotonic()-(latest[0] if latest else start)>(3 if latest else 6):os._exit(1)

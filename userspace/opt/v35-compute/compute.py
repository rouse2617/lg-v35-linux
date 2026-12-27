#!/usr/bin/python3
"""LG V35, USB-only graphics test endpoint. No images saved."""
import ctypes as C, threading, queue, urllib.request, json, time, sys
from urllib.parse import parse_qs, urlsplit
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from detector import Detector
root=Path('/run/v35-compute')
clock=time.monotonic
requests=queue.Queue(4)
def save(stats):
 t=root/'frame.part'
 public={k:v for k,v in stats.items() if k not in ('boxes','best')}
 t.write_text(json.dumps({**public,'time':clock()},separators=(',',':')))
 t.replace(root/'frame.json')
def gpufunc():
 g=C.CDLL('./libv35gpu.so')
 g.gpu_init.restype=g.gpu_error.restype=C.c_char_p
 name=g.gpu_init()
 if not name:raise RuntimeError(g.gpu_error())
 name=name.decode()
 stats=(C.c_double*4)()
 check=g.test(stats)
 if check:raise RuntimeError('GPU reference mismatch')
 return g,name,round(stats[0],3)
def worker():
 gpu,name,baseline=gpufunc()
 me={'renderer':name,'check':baseline,'valid':True,'n':0}
 save(me); print("GPU",me,flush=True)
 try:
  net=Detector()
  me['backend']=net.name
  print('NanoDet-m',net.name,flush=True)
 except Exception as err:
  print('NanoDet unavailable',err,flush=True)
  net=None
 pixels=(C.c_double*4)();out=C.create_string_buffer(2**21)
 while True:
  camera,mode,turn,threshold,ret=requests.get()
  try:
   if camera=='sample':
    frame=Path('models/retrievers.jpg').read_bytes()
   else:
    with urllib.request.urlopen('http://127.0.0.1:8080/snapshot/'+camera+'.jpg',timeout=1) as r:frame=r.read(2**22)
   if not frame.startswith(b'\xff\xd8') or not frame.endswith(b'\xff\xd9'):raise RuntimeError('Incomplete frame')
   me['n']+=1
   job={**me,'src':camera,'mode':mode,'turn':turn}
   if mode=='objects':
    if net is None:raise RuntimeError('Model unavailable')
    job.update(net.run(frame,turn,threshold))
    response=frame
   else:
    t=clock()
    n=gpu.edge(frame,len(frame),out,len(out),pixels)
    if n<=0:raise RuntimeError('GPU job failed %d'%n)
    job.update({'ms':round(pixels[0],3),'edge':round(pixels[3],3),'w':int(pixels[1]),'h':int(pixels[2]),'total':round((clock()-t)*1000,2)})
    response=out[:n] if mode=='edges' else frame
   save(job);ret.put((response,job))
  except Exception as err:ret.put((None,str(err)))
class Web(BaseHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_GET(self):
  if (self.headers.get('Host')!='172.16.42.1:8084' or self.headers.get('Origin')!='http://172.16.42.1:8082' or self.client_address[0]!='172.16.42.2'):
   return self.send_error(403)
  try:
   parts=urlsplit(self.path)
   path=parts.path.split('/')
   params=parse_qs(parts.query,max_num_fields=2)
   turn=int(params.get('turn',['0'])[0])
   score=int(params.get('score',['40'])[0])
   if turn not in range(4) or not 25<=score<=90:return self.send_error(400)
  except ValueError:return self.send_error(400)
  self.connection.settimeout(3)
  if len(path)!=3 or path[1] not in ('rear','wide','front','sample') or path[2] not in ('edges','objects','source'):return self.send_error(404)
  q=queue.Queue(1)
  try:
   requests.put_nowait((path[1],path[2],turn,score/100,q))
   img,meta=q.get(timeout=4)
   if not img:return self.send_error(503)
  except (queue.Empty,queue.Full):return self.send_error(503)
  self.send_response(200)
  self.send_header('Cache-Control','no-store')
  self.send_header('Access-Control-Allow-Origin','http://172.16.42.1:8082')
  self.send_header('Access-Control-Expose-Headers','X-Result')
  self.send_header('Content-Type','image/jpeg')
  self.send_header('Content-Length',str(len(img)))
  self.send_header('X-Result',json.dumps(meta,separators=(',',':')))
  self.end_headers()
  try:self.wfile.write(img)
  except OSError:pass
if __name__=='__main__':
 t=threading.Thread(target=worker,daemon=True);t.start()
 s=ThreadingHTTPServer(('172.16.42.1',8084),Web)
 s.timeout=1
 while t.is_alive():s.handle_request()
 sys.exit(1)

"""Low-bandwidth, local-only V35 scan viewer via an authenticated SSH command."""
import json,http.client,sys,struct,time,zlib,os
from itertools import islice
out=sys.stdout.buffer
sessionInfo=os.environ.get('SSH_CONNECTION','').strip()
commands={'show','hide','start','stop','pause','resume','reset','view'}
stamp=time.monotonic
def fetch(key,action=None):
 c=http.client.HTTPConnection('127.0.0.1',8083,timeout=3)
 try:
  c.request('POST' if action else 'GET',key,json.dumps({'action':action}).encode() if action else None,{'Content-Type':'application/json','X-V35-Viewer':sessionInfo})
  r=c.getresponse()
  if r.status>=300:raise IOError()
  return r.read()
 finally:c.close()
def mm(v):return min(32767,max(-32767,round(v*1000)))
def packcloud(b):
 stream=bytearray()
 for x,y,z,r,g,bl in islice(struct.iter_unpack('<6f',b),0,None,6):
  color=(round(31*r)<<11)|(round(63*g)<<5)|round(31*bl)
  stream+=struct.pack('<hhhH',mm(x),mm(y),mm(z),color)
 return bytes(stream)
def respond(data,extra=b''):
 meta=zlib.compress(json.dumps(data,separators=(',',':'),ensure_ascii=False).encode(),2)
 out.write(struct.pack('!HH',len(meta),len(extra))+meta);out.flush()
 if extra:
  time.sleep(.045);out.write(extra);out.flush()
def serve():
 sid=None;path=[];points=b'';cursor=0;rev=-1;nextmap=0;thumb=b'';frame=0;thumbAt=0;tick=0
 for line in sys.stdin.buffer:
  try:
   cmd=json.loads(line)
   if isinstance(cmd,str) and cmd in commands:
    respond(json.loads(fetch('/control',cmd)));continue
   if cmd=='ready':respond({'version':2});continue
   if cmd=='idle':fetch('/state');respond({'ok':True});continue
   if cmd not in ['poll','sync']:raise ValueError()
   d=json.loads(fetch('/state'))
   tick+=1;cur=stamp()
   if sid!=d['session'] or cmd=='sync':
    sid=d['session'];path=[];points=b'';cursor=0;rev=-1;nextmap=0;thumb=b'';frame=0;thumbAt=0
    d['clear']=True
   full=d.pop('path',[])
   if full[:len(path)]!=path:path=[];d['newp']=True
   if len(d.get('breaks',[]))>36:
    # Bit field avoids an unbounded control frame after many tracking gaps.
    flags=bytearray((len(full)+7)//8)
    for i in d.pop('breaks'):
     if i<len(full):flags[i//8]|=1<<(i%8)
    d['cuts']=flags.hex()
   if rev!=d['rev'] and cur>=nextmap:
    nxt=packcloud(fetch('/map.bin'))
    if not nxt.startswith(points[:cursor]):cursor=0;d['newc']=True
    points=nxt;rev=d['rev'];nextmap=cur+.26
   if not thumb and d['seq'] and cur>=thumbAt and frame!=d['seq']:
    thumb=fetch('/thumb.jpg');frame=d['seq'];thumbAt=cur+.58
   # Coordinates and the camera have priority over images. Never enqueue an entire PLY.
   extra=bytearray()
   rest=full[len(path):len(path)+52]
   for p in rest:extra+=struct.pack('<hhh',*(mm(a) for a in p))
   path+=rest;d['np']=len(rest)
   amount=0
   if cursor<len(points) and (not thumb or tick%3!=0):
    part=points[cursor:cursor+((880-len(extra))//8)*8]
    amount=len(part);extra+=part;cursor+=amount
   d['nb']=amount
   if thumb and len(extra)<500:
    size=880-len(extra);extra+=thumb[:size];thumb=thumb[size:]
    if not thumb:d['end']=frame
   d['pending']=(len(points)-cursor)//8
   respond(d,extra)
  except (BrokenPipeError,EOFError):return
  except Exception:respond({'ok':False,'message':'等待扫描进程恢复'})
if __name__=='__main__':serve()

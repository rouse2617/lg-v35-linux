import socket,struct,time,select,math,collections,sys,os
from struct import pack,unpack_from
def var(n):
 return bytes([(n&127)|128])+var(n>>7) if n>=128 else bytes([n])
def fields(data):
 d=collections.defaultdict(list);p=0
 def v():
  nonlocal p
  r=0
  for i in range(10):
   k=data[p];p+=1;r|=(k&127)<<(i*7)
   if k<128:return r
  raise ValueError()
 while p<len(data):
  t=v();wire=t&7
  if not wire: b=v()
  elif wire in (1,2,5):
   n=8 if wire==1 else 4 if wire==5 else v()
   b=data[p:p+n];p+=n
  else:raise ValueError(wire)
  d[t>>3].append(b)
 return d
def obj(i,b):return var(i*8+2)+var(len(b))+b
def fixed(i,n):return var(i*8+5)+pack('<I',n)
SUID=b'\x09'+b'\xab'*8+b'\x11'+b'\xab'*8
class Client:
 def __init__(self):
  self.s=socket.socket(socket.AF_QIPCRTR,socket.SOCK_DGRAM)
  self.tx=0
 def ask(self,uid,mid,body):
  b=obj(1,uid)+fixed(2,mid)+obj(3,b'\x08\x01\x10\0')+obj(4,obj(2,body))
  self.tx+=1
  self.s.sendto(pack('<BHHHBHBBHH',0,self.tx,32,len(b)+9,16,1,1,1,len(b)+2,len(b))+b,(9,12))
 def poll(self,wait=.8):
  if not select.select([self.s],[],[],wait)[0]:return
  d=self.s.recv(65536)
  if d[0]!=4:return
  pos=7
  while pos+3<=len(d):
   typ,n=unpack_from('<BH',d,pos);pos+=3
   if typ==2:
    f=fields(d[pos+2:pos+n])
    for ev in f[2]:
     m=fields(ev)
     yield f[1][0],unpack_from('<I',m[1][0])[0],unpack_from('<Q',m[2][0])[0],fields(m[3][0])
   pos+=n
 def get(self,uid,mid,data,response):
  self.ask(uid,mid,data)
  end=time.monotonic()+.6
  while time.monotonic()<end:
   for u,m,t,b in self.poll(.2):
    if m==response and u==uid:return b
  return {}
 def find(self,name):
  r=self.get(SUID,512,obj(1,name.encode())+b'\x10\x00\x18\x01',768)
  return r.get(2,[None])[0]
 def attrs(self,uid):
  out={}
  for attr in self.get(uid,1,b'\x10\x00',128).get(1,[]):
   a=fields(attr);k=a[1][0];out[k]=[]
   for x in fields(a[2][0])[1]:
    for tag,arr in fields(x).items():
     for z in arr:out[k].append(unpack_from('<f',z)[0] if tag==3 else z.decode(errors='ignore').strip('\0') if tag==2 else z if isinstance(z,int) else z.hex())
  return out
 def start(self,uid,hz):
  self.ask(uid,513,b'\x0d'+pack('<f',hz))
if __name__=='__main__':
 for name in sys.argv[1:]:
  c=Client();u=c.find(name)
  print(name,u and u.hex(),c.attrs(u) if u else '',flush=True)
  if u and name in ('pressure','mag','ambient_light','rotv','geomag_rv'):
   c.start(u,10)
   for i in range(4):
    for _,m,t,b in c.poll(.2): print(m,t,[unpack_from('<f',x)[0] for x in b[1] if type(x)==bytes and len(x)==4])
  c.s.close()

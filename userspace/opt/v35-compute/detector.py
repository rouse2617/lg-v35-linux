import ctypes as C,sys,atexit,os
class Box(C.Structure):
 _fields_=[(i,C.c_float) for i in ('x','y','r','b','score')]+[('kind',C.c_int)]
class Detector:
 def __init__(self,gpu=True):
  self.lib=C.CDLL('./libv35net.so')
  self.lib.init_detector.restype=C.c_char_p
  name=self.lib.init_detector(int(gpu))
  if not name:raise RuntimeError('no ncnn backend')
  self.name=name.decode()
  self.side=256 if os.getenv('V35_NET_SIZE')=='256' else 320
  self.lib.detector_close.restype=None
  atexit.register(self.lib.detector_close)
  self.box=(Box*20)()
  self.data=(C.c_double*5)()
 def run(self,frame,rotation=0,threshold=.4):
  n=self.lib.detect(frame,len(frame),rotation,C.c_float(threshold),self.box,20,self.data)
  if n<0:raise RuntimeError('inference error '+str(n))
  result=[]
  for b in self.box[:n]:
   result.append([b.kind,round(b.score,3),round(b.x,4),round(b.y,4),round(b.r,4),round(b.b,4)])
  ms,total,best,w,h=self.data
  return dict(det=self.name,side=self.side,ms=round(ms,2),total=round(total,2),best=round(best,4),boxes=result,width=int(w),height=int(h),turn=rotation)
if __name__=='__main__':
 import urllib.request,time
 start=time.monotonic();net=Detector(sys.argv[1]=='gpu');print(net.name,'initialize',time.monotonic()-start,flush=True)
 for path in sys.argv[2:]:
  frame=urllib.request.urlopen('http://127.0.0.1:8080/snapshot/'+path+'.jpg',timeout=2).read() if path in ('front','wide','rear') else open(path,'rb').read()
  for i in [0,1,2,3,0,0]:
   r=net.run(frame,i,.35);print(path,r,flush=True)

#!/usr/bin/python3
from detector import Detector
import math,statistics,json,time,sys
from pathlib import Path

def irq():
 try:
  line=next(l for l in Path('/proc/interrupts').read_text().splitlines() if l.strip().endswith('gpu-irq'))
  return sum(int(n) for n in line.split()[1:] if n.isdigit())
 except Exception:return 0
def stats(t):
 return {'p50':round(statistics.median(t),4),'p95':sorted(t)[math.ceil(.95*len(t))-1],'min':min(t),'max':max(t)}
if __name__=='__main__':
 init=time.monotonic()
 d=Detector(sys.argv[1]=='gpu')
 load=round((time.monotonic()-init)*1000,2)
 jpg=Path(sys.argv[2]).read_bytes()
 n=int(sys.argv[3]) if len(sys.argv)>3 else 40
 d.run(jpg);d.run(jpg)
 before=irq()
 res=[d.run(jpg) for _ in range(n)]
 after=irq()
 boxes=[b['boxes'] for b in res]
 conf=[b['best'] for b in res]
 print(json.dumps(dict(device=d.name,load_ms=load,irq=after-before,count=n,ms=stats([b['ms'] for b in res]),total=stats([b['total'] for b in res]),best=stats(conf),labels_drop=sum(1 for b in boxes if [i[0] for i in b[:2]]!=[16,1]),first=boxes[0]),separators=(',',':')))

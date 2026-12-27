"""Read-only QMI network telemetry + client-scoped GNSS session. No attach or data session commands."""
from struct import pack,unpack_from,calcsize
from time import monotonic,sleep
from pathlib import Path
import contextlib,subprocess,socket,select,math,signal
def services():
    r={}
    for line in subprocess.check_output(['qrtr-lookup'],text=True,timeout=3).splitlines():
        f=line.split()
        if len(f)>4 and f[0].isdigit() and f[3]=='0': r[int(f[0])]=(0,int(f[4]))
    return r
def tlv(typ,fmt,value):
    b=pack('<'+fmt,value)
    return pack('<BH',typ,len(b))+b
def unpack(fmt,b,off=0,default=None):
    return unpack_from('<'+fmt,b,off)[0] if b is not None and len(b)>=off+calcsize('<'+fmt) else default
class Q:
    def __init__(self,addr):
        self.addr=addr
        self.s=socket.socket(socket.AF_QIPCRTR,socket.SOCK_DGRAM)
        self.seq=0
        self.ind=[]
    def __enter__(self):return self
    def __exit__(self,*unused):self.s.close()
    def recv(self,timeout):
        if not select.select([self.s],[],[],max(timeout,0))[0]:return
        raw,addr=self.s.recvfrom(65535)
        if addr!=self.addr or len(raw)<7:return
        flag,seq,mid,n=unpack_from('<BHHH',raw)
        d={};p=7
        while p+3<=len(raw):
            k,l=unpack_from('<BH',raw,p);p+=3
            if p+l>len(raw):break
            d[k]=raw[p:p+l];p+=l
        return flag,seq,mid,d
    def call(self,mid,payload=b'',timeout=1.3):
        self.seq+=1
        self.s.sendto(pack('<BHHH',0,self.seq,mid,len(payload))+payload,self.addr)
        until=monotonic()+timeout
        while monotonic()<until:
            raw=self.recv(until-monotonic())
            if raw is None:continue
            flag,seq,cid,d=raw
            if flag==4:
                self.ind.append((cid,d))
            if flag==2 and seq==self.seq and mid==cid:
                if d.get(2)!=bytes(4):raise RuntimeError('QMI %#x status %s'%(cid,unpack('H',d.get(2),2)))
                return d
        raise TimeoutError('QMI %#x'%mid)
    def indication(self,wait=1.5):
        if self.ind:return self.ind.pop(0)
        f=self.recv(wait)
        if f and f[0]==4:return f[2:]
    def optional(self,mid):
        try:return self.call(mid)
        except (OSError,RuntimeError):return {}
def radio(ports):
    out={}
    if 2 in ports:
        with Q(ports[2]) as q:out['mode']=unpack('B',q.optional(0x2d).get(1))
    if 11 in ports:
        with Q(ports[11]) as q:
            uim=q.optional(0x2f).get(0x10)
            if uim and len(uim)>9 and uim[8]>0:out['sim']=uim[9]
    if 3 in ports:
        with Q(ports[3]) as q:
            reg=q.optional(0x24).get(1)
            if reg and len(reg)>=5:
                out.update(reg=reg[0],packet=reg[2],radios=list(reg[5:5+reg[4]]))
            lte=q.optional(0x4d).get(0x14)
            if lte:out['lte']=lte[0]
            info=q.optional(0x4f).get(0x14)
            if info and len(info)>=6:
                rssi,rsrq,rsrp,snr=unpack_from('<bbhh',info)
                if -125<=rssi<=-1:out['rssi']=rssi
                if -150<=rsrp<=-35:out['rsrp']=rsrp
                if -35<=rsrq<=0:out['rsrq']=rsrq
                if -300<=snr<=500:out['snr']=snr/10
            band=q.optional(0x31).get(1)
            if band and len(band)>=6 and band[0] and band[1]==8:
                out['band']=BAND.get(unpack('H',band,2))
    try:out['link']=Path('/sys/class/net/rmnet_ipa0/operstate').read_text().strip()
    except OSError:pass
    return out
def satellites(raw):
    if not raw:return []
    result=[]
    fmt='<IIHBIBfff'
    for j in range(raw[0]):
        off=1+j*calcsize(fmt)
        if off+calcsize(fmt)>len(raw):break
        flags,sy,prn,health,status,nav,el,az,cn=unpack_from(fmt,raw,off)
        result.append([sy if flags&1 else None,prn if flags&2 else None,status if flags&8 else None,
          round(el,1) if flags&32 and 0<=el<=90 else None,round(az,1) if flags&64 and 0<=az<=360 else None,round(cn,1) if flags&128 and 0<=cn<=80 else None])
    return result
def gps(ports,duration,send,halt=lambda:False):
    if 16 not in ports:raise RuntimeError('no-location-service')
    sid=tlv(1,'B',85)
    with Q(ports[16]) as q:
        q.call(0x4b)
        op=q.indication()
        mode=unpack('I',op[1].get(16)) if op and op[0]==0x4b else None
        send({'mode':mode})
        if mode!=4:raise RuntimeError('requires-standalone')
        q.call(0x21,tlv(1,'Q',0x183))
        q.call(0x22,sid+tlv(16,'I',1)+tlv(18,'I',1)+tlv(19,'I',1000))
        origin=None;end=monotonic()+duration
        send({'engine':1,'started':True})
        try:
            while monotonic()<end and not halt():
                event=q.indication(.75)
                if not event:continue
                mid,d=event
                if mid==0x2b:send({'engine':unpack('I',d.get(1))})
                elif mid==0x25:send({'sat':satellites(d.get(16))})
                elif mid==0x24 and unpack('B',d.get(2),default=85)==85:
                    code=unpack('I',d.get(1))
                    lat=unpack('d',d.get(16));lon=unpack('d',d.get(17))
                    fixed=code==0 and lat is not None and lon is not None and -90<=lat<=90 and -180<=lon<=180
                    pos={'code':code,'fix':fixed}
                    for name,key in [('unc',18),('speed',24),('vertical_unc',28)]:
                        f=unpack('f',d.get(key))
                        pos[name]=round(f,1) if fixed and f is not None and 0<=f<1e5 else None
                    if fixed:
                        if origin is None:origin=(lat,lon)
                        dy=math.radians(lat-origin[0])*6371000
                        dx=math.radians((lon-origin[1]+180)%360-180)*6371000*math.cos(math.radians(origin[0]))
                        pos.update(east=round(dx,1),north=round(dy,1))
                    send(pos)
                    if code in (2,3,4,5,6,7):break
        finally:
            with contextlib.suppress(RuntimeError,OSError):q.call(0x23,sid)
            send({'started':False,'engine':2,'fix':False})
BAND = {120: 1, 121: 2, 122: 3, 123: 4, 124: 5, 125: 6, 126: 7, 127: 8, 128: 9, 129: 10, 130: 11, 131: 12, 132: 13, 133: 14, 134: 17, 143: 18, 144: 19, 145: 20, 146: 21, 152: 23, 147: 24, 148: 25, 153: 26, 164: 27, 158: 28, 159: 29, 160: 30, 165: 31, 154: 32, 135: 33, 136: 34, 137: 35, 138: 36, 139: 37, 140: 38, 141: 39, 142: 40, 149: 41, 150: 42, 151: 43, 163: 46, 166: 47, 167: 48, 161: 66, 168: 71, 155: 125, 156: 126, 157: 127, 162: 250}

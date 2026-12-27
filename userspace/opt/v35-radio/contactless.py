"""Local-only NFC protocol presence and BLE signal meter. Never selects or reads an NFC tag."""
import socket,subprocess,select,contextlib,os,re,time,signal
from struct import pack,unpack_from
from time import monotonic
def attrs(b):
    a={};p=0
    while p+4<=len(b):
        n,k=unpack_from('=HH',b,p)
        if n<4 or p+n>len(b):break
        a[k&0x3fff]=b[p+4:p+n];p+=(n+3)&~3
    return a
def attr(k,v):
    if type(v)==int:v=pack('=I',v)
    return pack('=HH',4+len(v),k)+v+bytes((-len(v))%4)
def val(b):
    return int.from_bytes(b,'little')
class Reader:
    def __init__(self,name=b'nfc'):
        self.s=socket.socket(socket.AF_NETLINK,socket.SOCK_RAW,16)
        self.s.bind((0,0));self.s.settimeout(4);self.seq=0
        self.family=16
        family=self.cmd(3,attr(2,name+b'\x00'),reply=True)
        self.family=val(family[1])
        for b in attrs(family.get(7,b'')).values():
            if name==b'nfc' and attrs(b).get(1,b'').strip(b'\0')==b'events':
                self.s.setsockopt(270,1,pack('=I',val(attrs(b)[2])))
    def __enter__(self):return self
    def __exit__(self,*a):self.s.close()
    def cmd(self,code,payload=None,reply=False,dump=False):
        if payload is None:payload=attr(1,0)
        self.seq+=1
        flags=1|(0x300 if dump else 0 if reply else 4)
        self.s.sendto(pack('=IHHIIBBH',20+len(payload),self.family,flags,self.seq,0,code,1,0)+payload,(0,0))
        result=[]
        while True:
            b=self.s.recv(32768)
            while len(b)>=16:
                n,fam,fl,seq,pid=unpack_from('=IHHII',b)
                if n<16:return None
                raw=b[16:n];b=b[(n+3)&~3:]
                if seq!=self.seq:continue
                if fam==2:
                    err=unpack_from('=i',raw)[0]
                    if err:raise OSError(-err,os.strerror(-err))
                    return True
                if fam==3:return result
                if fam==self.family and len(raw)>=4:
                    out=attrs(raw[4:])
                    if dump:
                        if code==17:
                            station=attrs(out.get(21,b''))
                            sig=station.get(13,station.get(7))
                            if sig and len(sig)==1:result.append(unpack_from('b',sig)[0])
                        else:result.append(val(out.get(3,b'')))
                    else:return out
    def state(self):
        a=self.cmd(1,reply=True)
        return dict(powered=bool(val(a[12])),protocols=val(a[3]),rf=val(a.get(11,b'')))
    def listen(self,duration,send,halt=lambda:False):
        prev=self.state();power=False;poll=False
        try:
            if not prev['powered']:
                self.cmd(2);power=True
            snap=self.state()
            self.cmd(6,attr(1,0)+attr(13,snap['protocols']&0xde));poll=True
            send(dict(**snap,armed=True))
            end=monotonic()+duration
            while monotonic()<end and not halt():
                if not select.select([self.s],[],[],.25)[0]:continue
                b=self.s.recv(65535)
                if len(b)>20 and b[16]==9:
                    send(dict(found=True,targets=self.cmd(8,dump=True)))
                    break
        finally:
            if poll:
                with contextlib.suppress(OSError):self.cmd(7)
            if power:
                with contextlib.suppress(OSError):self.cmd(3)
            send(dict(**self.state(),armed=False))
def hcistate():
    b=subprocess.check_output(['hciconfig','hci0'],text=True,timeout=4,stderr=subprocess.DEVNULL)
    def read(pat):
        m=re.search(pat,b);return int(m[1]) if m else None
    return dict(powered='UP' in b.split(),initializing='INIT' in b.split(),rx=read('RX bytes:(\\d+)'),tx=read('TX bytes:(\\d+)'),events=read('events:(\\d+)'))
def hciinfo():
    info=subprocess.check_output(['btmgmt','--index','0','info'],timeout=4,text=True,stderr=subprocess.DEVNULL)
    m=re.search('version ([0-9]+) manufacturer ([0-9]+)',info)
    return dict(version=int(m[1]),vendor=int(m[2]),ready=True) if m else {'ready':False}
def settings():
    x=subprocess.check_output(['btmgmt','--index','0','info'],timeout=4,text=True,stderr=subprocess.DEVNULL)
    if 'current settings:' not in x:raise RuntimeError('not-ready')
    return set(x.split('current settings:',1)[1].splitlines()[0].split())
def mgmt(key,on):
    subprocess.run(['btmgmt','--index','0',key,'on' if on else 'off'],check=True,timeout=10,stderr=subprocess.DEVNULL,stdout=subprocess.DEVNULL)
def passive(duration,send,halt=lambda:False):
    old=settings()
    if 'powered' in old or old.intersection({'advertising','discoverable','connectable'}):raise RuntimeError('in-use')
    enable='le' not in old
    try:
        if enable:mgmt('le',True)
        mgmt('power',True)
        with socket.socket(socket.AF_BLUETOOTH,socket.SOCK_RAW,socket.BTPROTO_HCI) as sock:
            sock.bind((0,))
            sock.setsockopt(socket.SOL_HCI,socket.HCI_FILTER,pack('=IIIHxx',1<<4,(1<<14)|(1<<15),1<<30,0))
            sock.settimeout(1.5)
            def cmd(code,data):
                sock.send(pack('<BHB',1,code,len(data))+data)
                end=monotonic()+2
                while monotonic()<end:
                    b=sock.recv(512)
                    if len(b)>=7 and b[:2]==b'\x04\x0e' and unpack_from('<H',b,4)[0]==code:
                        if b[6]:raise RuntimeError('hci-cmd-%02x-%02x'%(code,b[6]))
                        return
                raise TimeoutError()
            cmd(0x2041,pack('<BBBBHH',0,0,1,0,0x40,0x20)) # passive, 40/20 ms
            cmd(0x2042,b'\x01'+bytes(5))
            try:
                send(dict(armed=True,powered=True))
                end=monotonic()+duration;nextsend=0;total=0;last=monotonic();bucket=[]
                while monotonic()<end and not halt():
                    if select.select([sock],[],[],.2)[0]:
                        event=sock.recv(512)
                        if len(event)>5 and event[:2]==b'\x04\x3e' and event[3]==2:
                            i=5
                            for _ in range(event[4]):
                                if i+9>=len(event):break
                                i+=9+event[i+8]
                                if i>=len(event):break
                                rssi=unpack_from('b',event,i)[0];i+=1
                                if -127<=rssi<=20:bucket.append(rssi)
                        if len(event)>5 and event[:2]==b'\x04\x3e' and event[3]==13:
                            i=5
                            for _ in range(event[4]):
                                if i+24>len(event):break
                                rssi=unpack_from('b',event,i+13)[0];i+=24+event[i+23]
                                if -127<=rssi<=20:bucket.append(rssi)
                    if monotonic()-last>.5:
                        total+=len(bucket)
                        send(dict(count=total,peak=max(bucket,default=None),average=round(sum(bucket)/len(bucket),1) if bucket else None,rate=round(len(bucket)/(monotonic()-last),1)))
                        bucket.clear();last=monotonic()
            finally:
                with contextlib.suppress(Exception):cmd(0x2042,bytes(6))
    finally:
        if 'powered' in settings():mgmt('power',False)
        if enable and 'le' in settings():mgmt('le',False)
        send(dict(**hcistate(),armed=False))

def wifi():
    with Reader(b'nl80211') as r:
        sig=r.cmd(17,attr(3,socket.if_nametoindex('wlan0')),dump=True)
        if sig and -127<=sig[0]<0:return sig[0]

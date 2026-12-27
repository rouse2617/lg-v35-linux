"""LG V35 camera launcher. 'check' is read-only. Other actions are systemd hooks."""
from pathlib import Path
from hashlib import sha256
from struct import unpack_from,pack


def require(condition, explanation):
    if not condition:
        raise ValueError(explanation)


def u32(*values):
    return pack('>'+str(len(values))+'I',*values)


def fdt(data):
    """Strict v17 FDT reader for the two known V16 data sources."""
    magic,total,pos,strings,_,version,_,_,nstr,nstruct=unpack_from('>10I',data)
    end=pos+nstruct
    require(magic==0xd00dfeed and total==len(data) and version==17 and
            40<=pos<end<=strings<=strings+nstr<=total,'bad FDT header')
    result={};stack=[]
    while pos<end:
        tag,=unpack_from('>I',data,pos);pos+=4
        if tag==1:
            i=data.index(b'\0',pos,end)
            node=data[pos:i].decode('ascii')
            require('/' not in node and bool(node)==bool(stack),'bad FDT node')
            stack.append(node);pos=(i+4)&~3
            path='/'.join(stack) or '/'
            require(path not in result,'duplicate FDT node')
            result[path]={}
        elif tag==2:
            require(bool(stack),'FDT stack underflow');stack.pop()
        elif tag==3:
            length,noff=unpack_from('>II',data,pos);pos+=8
            require(stack and noff<nstr and pos+length<=end,'bad FDT property')
            i=data.index(b'\0',strings+noff,strings+nstr)
            name=data[strings+noff:i].decode('ascii')
            require(name and '/' not in name,'bad FDT name')
            props=result['/'.join(stack) or '/']
            require(name not in props,'duplicate FDT property')
            props[name]=data[pos:pos+length]
            pos=(pos+length+3)&~3
        elif tag==4:continue
        elif tag==9:
            require(not stack and pos==end,'broken FDT structure')
            return result
        else:raise ValueError('bad FDT tag')
    raise ValueError('missing FDT end')


def fingerprint(tree,select):
    h=sha256()
    def write(b):
        h.update(u32(len(b)));h.update(b)
    for node in sorted(tree):
        if select(node):
            write(node.encode())
            for prop,value in sorted(tree[node].items()):
                write(prop.encode());write(value)
            write(b'')
    return h.hexdigest()

import fcntl
import json
import os
import re
import stat
import subprocess
import signal
import sys
import time
import http.client
from contextlib import contextmanager

BASE=Path('/opt/v35-tristart')
RUN=Path('/run/v35-tristart')
DT=Path('/sys/firmware/devicetree/base')
DEVICE='acb3000.camss'
DRIVER=Path('/sys/bus/platform/drivers/qcom-camss')
PLATFORM=Path('/sys/bus/platform/devices')/DEVICE
I2C=Path('/sys/bus/i2c/drivers')
WIDE='imx351 17-001a'
REAR='imx351 16-0010'
FRONT='hi846 0-0020'
CCI='soc@0/cci@ac4a000'
CAMSS='soc@0/camss@acb3000'
POWER='soc@0/spmi@c440000/pmic@0/gpio@c000'
TLMM='soc@0/pinctrl@3400000'
FPATH='soc@0/geniqup@8c0000/i2c@880000/camera@20'
RPATH=CCI+'/i2c-bus@0/camera@10'
WPATH=CCI+'/i2c-bus@1/camera@1a'
CSIPHY=CAMSS+'/ports/port@1'
UNIT=Path('/etc/systemd/system/v35-cam.service')
DROP=Path('/etc/systemd/system/v35-cam.service.d/zz-v35-tristart.conf')
OLD=Path('/run/systemd/system/v35-cam.service.d/tritest.conf')
DUAL=Path('/usr/local/bin/v35-dualcamd')
FW=Path('/lib/firmware/v35-wide.dtbo')
KERNEL='7.1.0-rc1-sdm845'
BUILD='#5 SMP PREEMPT Tue Dec 22 15:22:04 UTC 2026'
IMAGE_BYTES=28631040
IMAGE_SHA='3754cc187b807e9272a0d386ef7f2d759f876f82cafafe66ebaed35f30bb3e85'
DT_OFFSET=14113243
DT_LENGTH=113424
DT_SHA='a724b719e1fb3c018c98bdd208d404200125dd0c1068b1b73ea4f1ff6a660b70'
DT_NORMAL='2fe7ccb188bb20c7a411fef48768c1d59c894b595652b2a4dc3b3b08630f4576'
UNIT_SHA='28900aa8f0b89cf2e194eab7f6f1322cf6f8528b3935ae17ac9b99d747e3aa5b'
OLD_SHA='d77858f08f32896e7aa2c1388869999baa6f94b8ecb07496d5b39a1726f7f836'
DUAL_SHA='826b3a235c9bd4c89222fb94ca587c4d7377495f8454d337cb2fc3d0c000edcb'
TRI_SHA='53cf5f287725d299752840fc16815b29c0172146f1d345969127250bf06309f6'
KO_SHA='24b532a21df6e6adb0e07f19498a9149c6764a7d23586adea1696782867e4447'
FW_SHA='c49ad81b7a124ef8f5974515f883871d5e97d76f6d3b61afee33ff3934c3edfa'


def log(message):
    print('v35-tristart:',message,file=sys.stderr,flush=True)


def secure(path,directory=False):
    st=path.lstat()
    require((stat.S_ISDIR if directory else stat.S_ISREG)(st.st_mode)
            and st.st_uid==0 and st.st_mode&0o022==0,'unsafe '+str(path))


def check_file(path,digest,owned=True):
    if owned:secure(path)
    require(path.is_file() and not path.is_symlink() and sha256(path.read_bytes()).hexdigest()==digest,
            'file mismatch '+str(path))


def normal_hash(tree):
    # Bootloader changes /chosen (including memory addresses/seed) and DDR size.
    return fingerprint(tree,lambda p:p not in ('/chosen','/memory@80000000') and not p.startswith('/chosen/'))


def check_boot(image,live):
    require(len(image)==IMAGE_BYTES and sha256(image).hexdigest()==IMAGE_SHA,'active boot is not V16')
    dt=image[DT_OFFSET:DT_OFFSET+DT_LENGTH]
    require(sha256(dt).hexdigest()==DT_SHA and normal_hash(fdt(dt))==DT_NORMAL,'embedded DTB mismatch')
    require(normal_hash(fdt(live))==DT_NORMAL,'running DTB does not match V16')


def slot(text):
    values=[s.partition('=')[2] for s in text.split() if s.startswith('androidboot.slot_suffix=')]
    require(values in [['_a'],['_b']],'cannot determine a unique active slot')
    return values[0]


def check_props(root,node,props):
    for name,expected in props.items():
        path=root/node/name
        require(path.read_bytes()==expected,'live DT mismatch '+str(path))


def check_live(root):
    check_props(root,'',{'compatible':b'lg,judyp\0qcom,sdm845\0','model':b'LG V35 ThinQ\0'})
    checks={
      POWER:{'phandle':u32(0xfe),'compatible':b'qcom,pm8998-gpio\0qcom,spmi-gpio\0'},
      'soc@0/rsc@179c0000/regulators-1/bob':{'phandle':u32(0x109),'regulator-min-microvolt':u32(3312000),'regulator-max-microvolt':u32(3600000)},
      'pm8998-smps4-regulator':{'phandle':u32(0x5d),'compatible':b'regulator-fixed\0','regulator-name':b'vreg_s4a_1p8\0','regulator-min-microvolt':u32(1800000)},
      'soc@0/clock-controller@ad00000':{'phandle':u32(0x40),'compatible':b'qcom,sdm845-camcc\0'},
      TLMM:{'phandle':u32(0x44),'compatible':b'qcom,sdm845-pinctrl\0'},
      CCI:{'status':b'okay\0','power-domains':u32(0x40,5)},
      CCI+'/i2c-bus@1':{'reg':u32(1),'clock-frequency':u32(1000000)},
      CAMSS:{'status':b'okay\0','compatible':b'qcom,sdm845-camss\0'},
      CSIPHY:{'reg':u32(1)},
      RPATH:{'reg':u32(0x10),'compatible':b'sony,imx351\0','clocks':u32(0x40,66),'reset-gpios':u32(0x44,80,1)},
      FPATH:{'reg':u32(0x20),'compatible':b'hynix,hi846\0','clocks':u32(0x40,70),'reset-gpios':u32(0x44,9,1)}
    }
    for node,props in checks.items():check_props(root,node,props)


def live_platform():
    u=os.uname()
    require((u.sysname,u.machine,u.release,u.version)==('Linux','aarch64',KERNEL,BUILD),'uname mismatch')
    soc=Path('/sys/devices/soc0')
    require((soc/'soc_id').read_text().strip()=='321' and (soc/'machine').read_text().strip()=='SDM845','SoC mismatch')
    check_live(DT)
    suffix=slot(Path('/proc/cmdline').read_text())
    require(suffix==slot((DT/'chosen/bootargs').read_bytes().rstrip(b'\0').decode()),'active slot conflict')
    name='boot'+suffix
    part=(Path('/dev/disk/by-partlabel')/name).resolve(strict=True)
    require(part==Path('/dev')/dict(_a='sde11',_b='sde32')[suffix] and part.is_block_device(),'unexpected boot device')
    info=(Path('/sys/class/block')/part.name/'uevent').read_text().splitlines()
    require('PARTNAME='+name in info,'boot partition label mismatch')
    with part.open('rb') as fp: check_boot(fp.read(IMAGE_BYTES),Path('/sys/firmware/fdt').read_bytes())
    check_file(UNIT,UNIT_SHA)
    # Existing user-owned dualcamd stays exactly as installed.
    check_file(DUAL,DUAL_SHA,owned=False)
    return name


def firmware_ok(absent_ok=False):
    custom=Path('/sys/module/firmware_class/parameters/path').read_text().strip()
    require(custom in ('','/lib/firmware/postmarketos'),'unexpected firmware override')
    for folder in ([custom] if custom else [])+['/lib/firmware/updates/'+KERNEL,'/lib/firmware/updates','/lib/firmware/'+KERNEL]:
        path=Path(folder)/FW.name
        require(not os.path.lexists(path),'shadow firmware '+str(path))
    if not absent_ok or os.path.lexists(FW):check_file(FW,FW_SHA)


def verify_payload(path):
    secure(path,True)
    for name,digest in [('v35wide.ko',KO_SHA),('v35-tricam',TRI_SHA),('v35-wide.dtbo',FW_SHA)]:
        check_file(path/name,digest)
    require(os.access(path/'v35-tricam',os.X_OK),'tricam not executable')
    vermagic=command('/usr/sbin/modinfo','-F','vermagic',str(path/'v35wide.ko')).strip()
    require(vermagic==KERNEL+' SMP preempt mod_unload aarch64','module vermagic mismatch')


def command(*argv,timeout=4):
    res=subprocess.run(argv,capture_output=True,timeout=timeout,text=True,encoding='utf-8',errors='replace')
    require(res.returncode==0,argv[0]+' exited '+str(res.returncode)+' '+res.stderr[:180])
    return res.stdout


def check_devices(wide=False):
    pairs=[(I2C/'hi846/0-0020',FPATH),(I2C/'imx351/16-0010',RPATH),(DRIVER/DEVICE,CAMSS)]
    if wide:pairs.append((I2C/'imx351/17-001a',WPATH))
    for device,node in pairs:
        require((device/'of_node').resolve(strict=True)==DT/node,'binding mismatch '+str(device))
    require((PLATFORM/'driver').resolve(strict=True)==DRIVER,'CAMSS binding mismatch')


def check_overlay(root):
    we=WPATH+'/port/endpoint'
    ce=CSIPHY+'/endpoint'
    def ph(n):
        p=(root/n/'phandle').read_bytes()
        require(len(p)==4 and p!=u32(0),'bad overlay reference '+n)
        return p
    check_props(root,we,{'data-lanes':u32(1,2,3,4),'link-frequencies':u32(0,600000000),'remote-endpoint':ph(ce)})
    check_props(root,ce,{'bus-type':u32(4),'data-lanes':u32(0,1,2,3),'remote-endpoint':ph(we)})
    check_props(root,WPATH,{'reg':u32(0x1a),'compatible':b'sony,imx351\0','power-domains':u32(0x40,5),'clocks':u32(0x40,68),
                            'assigned-clock-rates':u32(24000000),'reset-gpios':u32(0x44,102,1),
                            'pinctrl-0':ph(TLMM+'/wide-mclk-state')+ph(TLMM+'/wide-reset-state')})
    for suffix,pin,voltage,supply in [('io',16,1800000,0x109),('a',15,2700000,0x109),('d',14,1200000,0x5d)]:
        reg='regulator-wide-'+suffix
        check_props(root,reg,{'gpio':u32(0xfe,pin,0),'regulator-min-microvolt':u32(voltage),'regulator-max-microvolt':u32(voltage),'vin-supply':u32(supply)})
        check_props(root,WPATH,{'vdd'+suffix+'-supply':ph(reg)})


def topology(text):
    require(re.search(r'^driver\s+qcom-camss$',text,re.M) and re.search(r'^bus info\s+platform:acb3000\.camss$',text,re.M),'unexpected media0')
    names=re.findall(r'^- entity \d+: (.*?) \(',text,re.M)
    wide=WIDE in text
    expected=[FRONT,REAR,'msm_csiphy0','msm_csiphy1','msm_csiphy2']
    for i in range(3):
        expected.extend(('msm_csid'+str(i),'msm_vfe%d_video0'%i,'msm_vfe%d_rdi0'%i))
    if wide:expected.append(WIDE)
    require(all(names.count(n)==1 for n in expected),'incomplete media entities')
    require(sorted(n for n in names if n.startswith(('imx351 ','hi846 ')))==sorted([FRONT,REAR]+([WIDE] if wide else [])),'unknown camera mapping')
    return wide


def graph():
    # tricam hard-codes /dev/media0 and udev indices 0..31.
    require(list(Path('/dev').glob('media[0-9]*'))==[Path('/dev/media0')],'ambiguous media graph')
    text=command('/usr/sbin/media-ctl','-d','/dev/media0','-p',timeout=2)
    wide=topology(text)
    required=[('video','msm_vfe%d_video0'%i) for i in range(3)]
    required.extend(('v4l-subdev',s) for s in ([FRONT,REAR,WIDE] if wide else [FRONT,REAR]))
    for kind,needle in required:
        nodes=[p.parent.name for p in Path('/sys/class/video4linux').glob(kind+'[0-9]*/name') if p.read_text().strip()==needle]
        require(len(nodes)==1 and int(nodes[0][len(kind):])<32 and (Path('/dev')/nodes[0]).is_char_device(),'missing '+needle)
    return wide


def wide_ready():
    check_devices(True)
    require(Path('/sys/module/v35wide/initstate').read_text().strip()=='live','module inactive')
    check_overlay(DT)
    require(graph(),'wide camera not present in media0')


def read_status():
    conn=http.client.HTTPConnection('127.0.0.1',8080,timeout=.5)
    try:
        conn.request('GET','/status')
        response=conn.getresponse()
        require(response.status==200,'status HTTP error')
        counters=json.loads(response.read(4096))
        return tuple(int(counters[key]['frames']) for key in ('front','rear','wide'))
    finally: conn.close()


def inspect():
    name=live_platform()
    firmware_ok()
    check_devices()
    triple=graph()
    if triple:wide_ready()
    print('LG V35 judyp · '+KERNEL+' · '+name+' V16 SHA256 OK · static DT + live phandles OK')
    if (BASE/'v35wide.ko').exists():
        verify_payload(BASE)
        print('Installed payload verified, mode', (BASE/'mode').read_text().strip())
    print('CAMSS 3 cameras already present; DO NOT REBIND' if triple else 'CAMSS dual only')
    if triple:
        try:
            a=read_status();time.sleep(.23);b=read_status()
            print('front/rear/wide counter deltas',tuple(y-x for x,y in zip(a,b)))
        except Exception:print('No live triple HTTP counters')


def poll(fn,seconds,description):
    deadline=time.monotonic()+seconds
    error='not ready'
    while True:
        try:
            value=fn()
            if value is not None:return value
        except (OSError,ValueError,subprocess.SubprocessError,http.client.HTTPException,KeyError) as exc:
            error=str(exc)
        if time.monotonic()>=deadline:raise RuntimeError(description+' ('+error+')')
        time.sleep(.15)


def note(key):
    path=RUN/key
    if not path.exists():return ''
    secure(path)
    return path.read_text().strip()


def record(key,value):
    path=RUN/key
    tmp=RUN/(key+'.new')
    tmp.write_text(value+'\n')
    tmp.replace(path)


def blank(key):
    (RUN/key).unlink(missing_ok=True)


@contextmanager
def locked():
    RUN.mkdir(mode=0o700,exist_ok=True)
    secure(RUN,True)
    with (RUN/'lock').open('a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        yield


def invocation():
    paths=Path('/proc/self/cgroup').read_text().splitlines()
    require(os.geteuid()==0 and any(p.endswith(('/v35-cam.service','/v35-cam.service/.control')) for p in paths),'only v35-cam.service may prepare CAMSS')
    ident=os.environ.get('INVOCATION_ID','')
    require(re.fullmatch('[a-f0-9]{32}',ident),'no systemd invocation id')
    return ident


def idle():
    require(Path('/sys/module/qcom_camss/refcnt').read_text().strip()=='0','CAMSS still referenced')
    # Also look for media and video fds opened by other software. No forced closes.
    for pid in Path('/proc').glob('[0-9]*'):
        try:
            for fd in (pid/'fd').iterdir():
                try:name=os.readlink(fd)
                except FileNotFoundError:continue
                require(not re.fullmatch(r'/dev/(video|v4l-subdev|media)\d+( \(deleted\))?',name),'camera device busy')
        except (FileNotFoundError,ProcessLookupError):continue


def graph_or_none():
    check_devices()
    return graph()


def check_pristine():
    require(Path('/proc/sys/kernel/modules_disabled').read_text().strip()=='0','modules disabled')
    nodes=[Path('/sys/module/v35wide'),Path('/sys/bus/i2c/devices/17-001a'),
           DT/WPATH,DT/CSIPHY/'endpoint',DT/POWER/'wide-power-state',DT/TLMM/'wide-reset-state',
           DT/TLMM/'wide-mclk-state',DT/'regulator-wide-a',DT/'regulator-wide-io',DT/'regulator-wide-d']
    require(not any(os.path.lexists(n) for n in nodes),'existing wide module or incomplete overlay')
    for base in [DT/(CCI+'/i2c-bus@1'),DT/CSIPHY]:
        require(not any(child.is_dir() for child in base.iterdir()),'occupied camera target '+str(base))


def has_driver():
    return os.path.lexists(PLATFORM/'driver')


def write_driver(op):
    require(op in ('bind','unbind'),'invalid driver operation')
    with (DRIVER/op).open('w') as fd:fd.write(DEVICE+'\n')


def newly_visible():
    # A late async probe can create a subdev during the previous media-ctl query.
    return any(WIDE in p.read_text() for p in Path('/sys/class/video4linux').glob('v4l-subdev*/name'))


def restore_driver(ident):
    # Recovery can only bind a currently orphaned platform device. Never unbind here.
    require(note('rebinding')==ident,'invalid CAMSS recovery marker')
    if not has_driver():
        require((PLATFORM/'of_node').resolve(strict=True)==DT/CAMSS,'CAMSS node changed')
        require(not os.path.lexists(DRIVER/DEVICE),'inconsistent CAMSS link')
        write_driver('bind')
    require((PLATFORM/'driver').resolve(strict=True)==DRIVER,'CAMSS not rebound')
    blank('rebinding')


def do_rebind(ident):
    # Hold termination until bind is attempted. ExecStopPost handles an interrupted pair.
    previous=signal.pthread_sigmask(signal.SIG_BLOCK,{signal.SIGINT,signal.SIGTERM,signal.SIGHUP})
    try:
        idle()
        if graph():return
        record('rebinding',ident)
        try:
            if newly_visible():return
            write_driver('unbind')
            time.sleep(.4)
        finally:restore_driver(ident)
    finally:signal.pthread_sigmask(signal.SIG_SETMASK,previous)


def detect_new_sensor():
    check_devices(True)
    check_overlay(DT)
    return True


def arm(ident,manual):
    # A power loss or kernel fault during an opt-in automatic probe must not create a boot loop.
    marker=BASE/'probe-pending'
    if os.path.lexists(marker):
        secure(marker)
        require(manual,'previous probe unconfirmed; only an explicit activation on a new boot may try again')
    staged=BASE/'probe-pending.new'
    if os.path.lexists(staged):
        secure(staged)
        staged.unlink()
    with staged.open('x') as stream:
        stream.write(ident+'\n')
        stream.flush()
        os.fsync(stream.fileno())
    staged.replace(marker)
    fd=os.open(BASE,os.O_RDONLY|os.O_DIRECTORY)
    try:os.fsync(fd)
    finally:os.close(fd)


def attach_once(ident,manual):
    require(not note('attempted'),'wide activation already attempted during this boot')
    check_pristine()
    check_devices()
    idle()
    require(not graph(),'unexpected wide camera')
    arm(ident,manual)
    record('attempted',ident)
    try:
        command('/usr/sbin/insmod',str(BASE/'v35wide.ko'),timeout=8)
        poll(detect_new_sensor,4,'wide sensor not bound')
        # It is possible for asynchronous probe to have already registered the third camera.
        if not graph():
            time.sleep(.4)
            do_rebind(ident)
        poll(lambda:(wide_ready(),True)[1],5,'triple media graph not ready')
    except BaseException:
        record('failed',ident)
        raise


def policy():
    path=BASE/'mode'
    secure(path)
    value=path.read_text().strip()
    require(value in ('manual','auto'),'unknown camera policy')
    return value


def prepare(ident):
    secure(BASE,True)
    # A stale trial with no verified counters means launch did not complete.
    previous=note('ready')
    if previous and previous!=note('healthy'):record('failed',previous)
    blank('ready')
    blank('healthy')
    request=note('request')
    blank('request')
    require(not note('failed') and not note('rebinding'),'activation locked after failure until next boot')
    name=live_platform()
    firmware_ok()
    verify_payload(BASE)
    mode=policy()
    manual=bool(request and 0<float(request)-time.monotonic()<=60)
    if poll(graph_or_none,5,'waiting for original cameras'):
        wide_ready()
        log(name+' wide camera already enumerated; reusing without rebind')
    elif mode=='auto' or manual:
        log(name+' starting one controlled wide activation')
        attach_once(ident,manual)
    else:
        log('manual mode; using original dual camera')
        return False
    record('ready',ident)
    return True


def confirm_exe(pid):
    require(Path('/proc',pid,'exe').resolve(strict=True)==BASE/'v35-tricam','tricam not started')


def health(ident):
    require(note('ready')==ident,'no matching launch')
    pid=os.environ.get('MAINPID') or command('/usr/sbin/systemctl','show','-p','MainPID','--value','v35-cam.service').strip()
    require(pid.isdigit() and int(pid)>1,'missing camera PID')
    def counters():
        confirm_exe(pid)
        return read_status()
    def advancing():
        a=counters()
        time.sleep(.24)
        b=counters()
        require(all(y>x>=0 for x,y in zip(a,b)),'stationary camera counter')
        return True
    try:poll(advancing,6,'three-camera self-test failed')
    except BaseException:
        record('failed',ident)
        raise
    record('healthy',ident)
    marker=BASE/'probe-pending'
    if marker.exists() and marker.read_text().strip()==ident:marker.unlink()
    log('all three capture counters advancing')


def stop(ident):
    if note('rebinding')==ident:
        record('failed',ident)
        live_platform()
        restore_driver(ident)
    if note('ready')==ident:
        if note('healthy')!=ident or os.environ.get('SERVICE_RESULT')!='success':
            record('failed',ident)
            log('triple failed; next start will use the original dual camera')
        blank('ready')
        blank('healthy')


def main():
    if sys.argv[1:]==['check']:
        inspect();return
    require(len(sys.argv)==2 and sys.argv[1] in ('prepare','health','stop'),'usage: tristart.py check')
    ident=invocation()
    with locked():
        if sys.argv[1]=='prepare':
            try:prepare(ident)
            except Exception as exc:
                # Restore immediately if bind failed once. No second unbind, no rmmod.
                if note('rebinding')==ident:
                    try:restore_driver(ident)
                    except Exception as recovery:log('CAMSS bind failed: '+str(recovery))
                log('safe dual fallback: '+str(exc))
        elif sys.argv[1]=='health':health(ident)
        else:stop(ident)


if __name__=='__main__' and sys.argv[0]!='-':
    try:main()
    except Exception as e:log(str(e));raise SystemExit(1)

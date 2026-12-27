"""Installation does not start, stop, restart or reconfigure any running camera."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
import tristart as t
from hashlib import sha256
import os
import stat
import tempfile
import time
import subprocess
import http.client
import json

HERE=Path(__file__).resolve().parent
UNIT_NAME='v35-cam.service'
SYSTEM='/usr/sbin/systemctl'
FILES={'tristart.py':0o644,'launch.sh':0o755,'manage.py':0o644,'v35wide.ko':0o644,
       'v35-tricam':0o755,'v35-wide.dtbo':0o644,'zz-v35-tristart.conf':0o644}


def system(*args,timeout=12):
    return t.command(SYSTEM,*args,timeout=timeout).strip()


def put(path,data,mode=0o644):
    t.secure(path.parent,True)
    if os.path.lexists(path):
        t.secure(path)
        if path.read_bytes()==data and stat.S_IMODE(path.stat().st_mode)==mode:return
    with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as f:
        f.write(data);f.flush();os.fchmod(f.fileno(),mode);os.fsync(f.fileno())
    try:os.replace(f.name,path)
    finally:Path(f.name).unlink(missing_ok=True)


def same(path,src):
    t.check_file(path,sha256(src.read_bytes()).hexdigest())


def inspect_overrides():
    names=system('show','-p','DropInPaths','--value',UNIT_NAME).split()
    for name in names:
        t.require(Path(name) in [t.OLD,t.DROP],'unrecognized camera override '+name)
    if os.path.lexists(t.OLD):t.check_file(t.OLD,t.OLD_SHA)
    if os.path.lexists(t.DROP):same(t.DROP,HERE/t.DROP.name)


def reload(target):
    system('daemon-reload',timeout=30)
    exe=system('show','-p','ExecStart','--value',UNIT_NAME)
    t.require(target in exe,'systemd did not select '+target)


def install(mode):
    t.require(mode in ('auto','manual'),'choose manual or auto')
    t.live_platform()
    t.firmware_ok(absent_ok=True)
    t.check_devices()
    if t.graph():t.wide_ready()
    inspect_overrides()
    t.secure(t.BASE.parent,True)
    if not t.BASE.exists():t.BASE.mkdir(mode=0o755)
    t.secure(t.BASE,True)
    for file in FILES:
        if os.path.lexists(t.BASE/file):same(t.BASE/file,HERE/file)
    for file,perms in FILES.items():put(t.BASE/file,(HERE/file).read_bytes(),perms)
    t.verify_payload(t.BASE)
    if not t.FW.exists():put(t.FW,(t.BASE/t.FW.name).read_bytes())
    t.firmware_ok()
    t.DROP.parent.mkdir(mode=0o755,exist_ok=True)
    prior=t.DROP.exists()
    previous=(t.BASE/'mode').read_bytes() if (t.BASE/'mode').exists() else b'manual\n'
    try:
        put(t.BASE/'mode',(mode+'\n').encode())
        put(t.DROP,(t.BASE/t.DROP.name).read_bytes())
        t.command('/usr/sbin/systemd-analyze','verify',str(t.UNIT),timeout=20)
        reload(str(t.BASE/'launch.sh')+' start')
    except BaseException:
        if not prior and t.DROP.exists():
            same(t.DROP,t.BASE/t.DROP.name)
            t.DROP.unlink()
        put(t.BASE/'mode',previous)
        system('daemon-reload',timeout=30)
        raise
    print('Installed mode',mode,'for the next service start. No camera was restarted.')


def idle_for_restart():
    # A scanner can be between requests, so check its session flag directly.
    c=http.client.HTTPConnection('127.0.0.1',8083,timeout=2)
    try:
        c.request('GET','/state')
        response=c.getresponse()
        t.require(response.status==200,'scanner state not readable')
        state=json.loads(response.read(262144))
        t.require(state.get('running') is False,'a scan is running or paused; leave cameras undisturbed')
    except ConnectionRefusedError:
        t.require(system('show','-p','ActiveState','--value','v35-space.service') in ('inactive','failed'),'scanner unavailable')
    finally:c.close()
    # Reject established camera HTTP sessions. Do not close any connections.
    for name in ('tcp','tcp6'):
        path=Path('/proc/net')/name
        if path.exists():
            for line in path.read_text().splitlines()[1:]:
                fields=line.split()
                if fields[3]=='01' and fields[1].endswith(':1F90'):
                    raise ValueError('an active camera HTTP client is connected')


def live_pid():
    value=system('show','-p','MainPID','--value',UNIT_NAME)
    if value.isdigit() and int(value)>1:return Path('/proc',value,'exe')
    return None


def activate():
    t.live_platform()
    t.firmware_ok()
    t.verify_payload(t.BASE)
    inspect_overrides()
    same(t.DROP,t.BASE/t.DROP.name)
    t.require(str(t.BASE/'launch.sh')+' start' in system('show','-p','ExecStart','--value',UNIT_NAME),'drop-in not loaded')
    if t.graph():
        t.wide_ready()
        pid=live_pid()
        if pid and sha256(pid.read_bytes()).hexdigest()==t.TRI_SHA:
            first=t.read_status();time.sleep(.26);second=t.read_status()
            if all(y>x for x,y in zip(first,second)):
                print('Matching tricam is already live. No restart or rebind.')
                return
    else:
        t.check_pristine()
        t.require(not t.note('attempted'),'manual activation already attempted this boot')
    t.require(not t.note('failed') and not t.note('rebinding'),'activation locked after a previous failure')
    idle_for_restart()
    with t.locked():t.record('request',str(time.monotonic()+60))
    try:system('restart',UNIT_NAME,timeout=65)
    finally:t.blank('request')
    pid=live_pid()
    t.require(pid and pid.resolve(strict=True)==t.BASE/'v35-tricam','activation fell back to original dual; check journalctl -u v35-cam')
    t.inspect()


def rollback(now):
    t.check_file(t.UNIT,t.UNIT_SHA)
    t.check_file(t.DUAL,t.DUAL_SHA,owned=False)
    inspect_overrides()
    if now:idle_for_restart()
    # Preserve the ephemeral override as a backup, so it cannot revive tricam after rollback.
    with t.locked():
        if t.OLD.exists():
            t.check_file(t.OLD,t.OLD_SHA)
            put(t.RUN/'tritest.conf.original',t.OLD.read_bytes(),0o600)
            t.OLD.unlink()
        if t.DROP.exists():
            same(t.DROP,HERE/t.DROP.name)
            t.DROP.unlink()
        t.blank('request')
    reload(str(t.DUAL))
    if now:
        system('restart',UNIT_NAME,timeout=110)
        pid=live_pid()
        t.require(pid and pid.resolve(strict=True)==t.DUAL,'original process was not started')
        print('Original dual camera started.')
    else:print('Original dual camera selected for the next service start. Running session untouched.')
    print('No camera module unloaded. No CAMSS rebind. Original binary and service preserved.')


def main():
    args=sys.argv[1:]
    t.require(os.geteuid()==0 and os.uname().machine=='aarch64','run on the V35 as root')
    if args in (['install'],['install','manual'],['install','auto']):
        install(args[1] if len(args)>1 else 'manual')
    elif args==['activate']:activate()
    elif args in (['rollback'],['rollback','--now']):rollback('--now' in args)
    elif args==['check']:t.inspect()
    else:raise ValueError('usage: manage.py install [manual|auto] | check | activate | rollback [--now]')


if __name__=='__main__':
    try:main()
    except Exception as e:t.log(str(e));raise SystemExit(1)

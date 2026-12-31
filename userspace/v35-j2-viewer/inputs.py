"""Local inputs for the V35 + Jiangxie viewer. No hardware write operations."""
import contextlib
import http.client
import ipaddress
import re
import socket
import subprocess
import sys
import threading
import time
from imu_sync import J2Decoder, now_ms, phone_line

USB_PHONE = '172.16.42.1'
WIFI_PHONE = '192.168.1.12'
DAP_CAR = '10.133.243.56'
J2_PORT = 1234
NETS = tuple(ipaddress.ip_network(s) for s in ('10.0.0.0/8','172.16.0.0/12','192.168.0.0/16'))


def private_ip(s):
    ip = ipaddress.IPv4Address(s)
    if not any(ip in net for net in NETS) or int(ip) % 256 in (0, 255):
        raise ValueError('请填写有效的局域网 IPv4 地址')
    return str(ip)


def interfaces():
    """Use physical LAN + USB only. Do not bind the web server to a VPN or WAN."""
    if sys.platform == 'darwin':
        spec = ['/sbin/ifconfig', '-a']
    else:
        spec = ['ip','-o','-4','addr','show','up']
    out = []
    try:
        raw = subprocess.check_output(spec, text=True, timeout=2, stderr=subprocess.DEVNULL)
        name = ''
        for line in raw.splitlines():
            if line[:1] and not line[0].isspace():
                name = line.split(':',1)[0] if sys.platform == 'darwin' else line.split()[1]
            if not re.fullmatch(r'(en|wl|eth|usb)[\.\w-]+', name):
                continue
            m = re.search(r'\binet (\d+\.\d+\.\d+\.\d+)(?: netmask |/)(\w+)', line)
            if not m:
                continue
            try:
                host = private_ip(m.group(1))
                mask = m.group(2)
                prefix = bin(int(mask,16)).count('1') if mask.startswith('0x') else int(mask)
                out.append(ipaddress.ip_interface(f'{host}/{prefix}'))
            except ValueError:
                continue
    except (OSError, subprocess.SubprocessError):
        pass
    return out


def candidates(channel, configured, networks):
    """No subnet scanning. Only known peers, explicitly set IPv4 or named mDNS."""
    used = set()

    def on_link(host):
        ip = ipaddress.ip_address(host)
        return ip not in {n.ip for n in networks} and any(
            ip in n.network and ip not in (n.network.network_address, n.network.broadcast_address)
            for n in networks)

    if configured != 'auto':
        if on_link(configured):
            yield configured
        return
    if channel == 'p':
        fixed, name = [USB_PHONE, WIFI_PHONE], 'lg-judyp.local'
    else:
        fixed, name = [DAP_CAR], 'dap.local'
    for host in fixed:
        if on_link(host):
            used.add(host)
            yield host
    if not networks:
        return
    try:
        for a in socket.getaddrinfo(name, None, socket.AF_INET, socket.SOCK_STREAM):
            host = a[4][0]
            if host not in used and on_link(host):
                used.add(host)
                yield host
    except OSError:
        pass


def other_reader(host, own_port=None):
    """Yield the single-client bridge when the native Mac console is connected."""
    if sys.platform != 'darwin':
        return False
    try:
        r = subprocess.run(['/usr/sbin/lsof','-nP','-a','-iTCP:1234','-sTCP:ESTABLISHED','-Fn'],
                           capture_output=True, text=True, timeout=1)
        dest = f'->{host}:{J2_PORT}'
        return any(line.startswith('n') and line.endswith(dest)
                   and (not own_port or not line.endswith(f':{own_port}'+dest))
                   for line in r.stdout.splitlines())
    except (OSError, subprocess.SubprocessError):
        return False


def read_j2(sock, sync, active, yield_to_other=lambda:False):
    """Only recv is called on the bridge socket. TCP payload from this side = 0."""
    parser = J2Decoder()
    last = checked = now_ms()
    while active():
        try:
            data = sock.recv(2048)
        except socket.timeout:
            if now_ms()-last > 1450:
                return 'silent'
            continue
        rx = now_ms()
        if not data:
            return 'closed'
        before = parser.corrupt
        frames = [frame for frame in parser.feed(data) if frame.get('keyframe', True)]
        sync.car(frames, rx, parser.corrupt-before)
        if frames:
            last = rx
        elif rx-last > 1450:
            return 'format'
        if rx-checked > 2400:
            checked = rx
            if yield_to_other():
                return 'busy'
    return 'idle'


def read_phone(host, port, sync, active, timeout=1.9):
    """Consume only a published SSE feed, using 8082/six on older images."""
    with contextlib.closing(http.client.HTTPConnection(host, port, timeout=timeout)) as client:
        client.request('GET','/live', headers={'Accept':'text/event-stream','Connection':'close'})
        with client.getresponse() as stream:
            if stream.status != 200 or stream.getheader('Content-Type','').split(';')[0] != 'text/event-stream':
                return 'format'
            last = now_ms()
            while active():
                line = stream.readline(65537)
                rx = now_ms()
                if not line or len(line) > 65536:
                    return 'closed'
                row = phone_line(line)
                if row and sync.phone(row, rx):
                    last = rx
                if rx-last > 1450:
                    return 'silent'
            return 'idle'


class Inputs:
    """One receiver per device shared by every browser, only while viewing."""
    def __init__(self, sync, phone='auto', car='auto'):
        self.sync, self.phone, self.car = sync, phone, car
        self.viewers = 0
        self.until = 0
        self.demand = threading.Condition()
        self.stopping = False
        self.networks = interfaces()
        self.lan = []

    def active(self):
        return not self.stopping and (self.viewers > 0 or time.monotonic() < self.until)

    @contextlib.contextmanager
    def viewing(self):
        with self.demand:
            self.viewers += 1
            self.demand.notify_all()
        try:
            yield
        finally:
            with self.demand:
                self.viewers -= 1
                self.until = time.monotonic() + 1.25
                self.demand.notify_all()

    def run(self, ch):
        target = self.phone if ch == 'p' else self.car
        while not self.stopping:
            if not self.active():
                self.sync.restart(ch)
                with self.demand:
                    self.demand.wait_for(lambda: self.active() or self.stopping)
                continue
            reason, source = 'network', ''
            for host in candidates(ch, target, self.networks):
                if not self.active():
                    break
                if ch == 'j' and other_reader(host):
                    reason, source = 'busy', f'{host}:{J2_PORT}'
                    break
                found = False
                for port in ([8081,8082] if ch == 'p' else [J2_PORT]):
                    if not self.active():
                        break
                    source = f'{host}:{port}'
                    self.sync.status(ch,'connecting',source)
                    n = self.sync.counts[ch]
                    try:
                        if ch == 'p':
                            reason = read_phone(host, port, self.sync, self.active)
                        else:
                            with socket.create_connection((host, J2_PORT), timeout=1.8) as s:
                                own = s.getsockname()[1]
                                s.settimeout(.28)
                                reason = read_j2(s, self.sync, self.active, lambda:other_reader(host, own))
                    except (OSError, http.client.HTTPException, ValueError):
                        reason = 'offline'
                    self.sync.restart(ch,reason,source)
                    if self.sync.counts[ch] > n:
                        found = True
                        break
                if found or reason == 'busy':
                    break
            self.sync.restart(ch,reason,source)
            with self.demand:
                self.demand.wait(1.7 if reason!='busy' else 3)

    def start(self):
        for key in ('p','j'):
            threading.Thread(target=self.run, args=(key,), daemon=True, name='imu-'+key).start()

    def stop(self):
        with self.demand:
            self.stopping = True
            self.demand.notify_all()

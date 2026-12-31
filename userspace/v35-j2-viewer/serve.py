#!/usr/bin/env python3
"""Read-only LAN/loopback display for V35 and the J2 bench firmware."""
import argparse
import contextlib
import http.server
import json
import socket
import sys
import threading
import time
import webbrowser
from pathlib import Path
from imu_sync import Sync
from inputs import Inputs, interfaces, private_ip

ROOT = Path(__file__).resolve().parent / 'web'
FILES = {'/':'index.html','/index.html':'index.html','/lab.css':'lab.css',
         '/three.js':'three.js','/rounded.js':'rounded.js','/scene.js':'scene.js','/view.js':'view.js',
         '/app.js':'app.js','/THREE-LICENSE':'THREE-LICENSE','/icon.svg':'icon.svg'}
MIMES = {'css':'text/css','js':'text/javascript','html':'text/html','svg':'image/svg+xml'}
CSP = ("default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; "
       "style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'none'")


def encode(obj):
    return json.dumps(obj, separators=(',',':'), allow_nan=False).encode()


class Page(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def setup(self):
        super().setup()
        self.connection.settimeout(4)
        self.connection.setsockopt(socket.IPPROTO_TCP,socket.TCP_NODELAY,1)

    def reply(self, kind, length=None):
        self.send_response(200)
        self.send_header('Content-Type',kind+'; charset=utf-8')
        if length is not None:
            self.send_header('Content-Length',str(length))
        self.send_header('Cache-Control','no-store')
        self.send_header('Cross-Origin-Resource-Policy','same-origin')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Content-Security-Policy',CSP)
        self.send_header('Connection','close')
        self.end_headers()

    def packet(self, last):
        h = self.server.hub
        snap = h.sync.snapshot(last)
        snap.update(lan=h.lan, protocol=1)
        return snap

    def stream(self):
        h = self.server.hub
        if not self.server.slots.acquire(False):
            return self.send_error(429)
        try:
            with h.viewing():
                self.reply('text/event-stream')
                self.wfile.write(b'retry: 1200\n\n')
                last = 0
                while not h.stopping and self.server.alive:
                    snap = self.packet(last)
                    if snap['pairs']:
                        last = snap['pairs'][-1]['id']
                    self.wfile.write(b'data: '+encode(snap)+b'\n\n')
                    time.sleep(.025 if snap['j'] or snap['p'] else .25)
        finally:
            self.server.slots.release()

    def do_HEAD(self):
        self.handle_route(True)

    def do_GET(self):
        self.handle_route(False)

    def handle_route(self, head):
        host,port = self.server.server_address[:2]
        valid = {f'{host}:{port}'}
        if host=='127.0.0.1':
            valid.add(f'localhost:{port}')
        if self.headers.get('Host','') not in valid:
            return self.send_error(403)
        key = self.path.split('?',1)[0]
        if key in ('/live','/state'):
            if (self.headers.get('Sec-Fetch-Site','same-origin') not in ('same-origin','none')
                    or self.headers.get('Origin','http://'+self.headers['Host']) != 'http://'+self.headers['Host']):
                return self.send_error(403)
        try:
            if key == '/live':
                if head:
                    return self.reply('text/event-stream')
                if 'text/event-stream' not in self.headers.get('Accept',''):
                    return self.send_error(406)
                return self.stream()
            if key == '/state':
                data,kind = encode(self.packet(0)),'application/json'
            elif key in FILES:
                f = ROOT / FILES[key]
                if not f.is_file():
                    return self.send_error(404)
                data,kind = f.read_bytes(), MIMES.get(f.suffix[1:],'text/plain')
            else:
                return self.send_error(404)
            self.reply(kind,len(data))
            if not head:
                self.wfile.write(data)
        except (OSError, TimeoutError):
            pass


class Web(http.server.ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True
    request_queue_size = 16

    def __init__(self, ip, port, hub):
        self.hub = hub
        self.alive = True
        self.slots = threading.BoundedSemaphore(12)
        super().__init__((ip,port),Page)

    def start(self):
        threading.Thread(target=self.serve_forever,args=(.1,),daemon=True).start()

    def close(self):
        self.alive = False
        self.shutdown()
        self.server_close()


def serve(hub, port=18087, lan=True, launch=False):
    local = Web('127.0.0.1', port, hub)
    hub.start()
    local.start()
    listeners = {}
    url = f'http://127.0.0.1:{port}/'
    print('双 IMU 姿态对比 · 只读', url, flush=True)
    print('仅在打开实时网页时读取 J2，关闭实时页面即可释放串口桥。按 Ctrl+C 停止。', flush=True)
    try:
        while True:
            hub.networks = interfaces()
            wanted = {str(n.ip) for n in hub.networks} if lan else set()
            for ip in set(listeners) - wanted:
                listeners.pop(ip).close()
            for ip in sorted(wanted - set(listeners)):
                try:
                    s = Web(ip, port, hub)
                    s.start()
                    listeners[ip] = s
                    print(f'局域网  http://{ip}:{port}/',flush=True)
                except OSError:
                    continue
            hub.lan = [f'http://{ip}:{port}/' for ip in sorted(listeners)]
            if launch:
                webbrowser.open(url)
                launch = False
            time.sleep(2.5)
    except KeyboardInterrupt:
        pass
    finally:
        hub.stop()
        local.close()
        for s in listeners.values():
            s.close()


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--phone',type=private_ip,help='V35 局域网地址，默认 USB / 已知 Wi-Fi / lg-judyp.local')
    p.add_argument('--car',type=private_ip,help='ESP32-C3 局域网地址，默认 DAP / dap.local')
    p.add_argument('--port',type=int,default=18087)
    p.add_argument('--local',action='store_true',help='只在这台 Mac 上显示')
    p.add_argument('--open',action='store_true',help='自动打开网页')
    a = p.parse_args()
    if not 1024 <= a.port <= 65535:
        p.error('端口范围 1024–65535')
    if a.car and a.phone == a.car:
        p.error('手机和车端地址必须不同')
    try:
        serve(Inputs(Sync(),a.phone or 'auto',a.car or 'auto'),a.port,not a.local,a.open)
    except OSError as exc:
        print('网页启动失败，请检查端口。',exc,file=sys.stderr)
        sys.exit(1)


if __name__ == '__main__':
    main()

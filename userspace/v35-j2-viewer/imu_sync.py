"""Read-only protocol decoding and alignment. All host times are monotonic ms.

J2 carries an optional STM32 clock. Host receive time is used to pair it with
the phone feed. The lower envelope of phone receive offsets estimates the
phone's clock origin.
"""
import collections
import json
import math
import struct
import threading
import time

CLOCK_HZ = 19200000
PAIR_WAIT = 120.0
MAX_SPAN = 75.0
MAX_NEAREST = 32.0
FRESH = 350.0
PAIR_FRESH = 210.0


def now_ms():
    return time.monotonic_ns() / 1_000_000


def crc8(data):
    v = 0
    for byte in data:
        v ^= byte
        for _ in range(8):
            v = ((v << 1) ^ (7 if v & 128 else 0)) & 255
    return v


class J2Decoder:
    """J2 telemetry only. No drive opcodes or transmit path."""
    def __init__(self):
        self.buf = bytearray()
        self.corrupt = 0
        self.skip_legacy = False

    def extended(self):
        payload = bytearray()
        offset = 1
        while len(payload) < 17:
            if offset == len(self.buf):
                return None
            byte = self.buf[offset]
            if byte in (0x5a, 0x5b):
                return offset, None
            offset += 1
            if byte == 0x5c:
                if offset == len(self.buf):
                    return None
                byte = self.buf[offset] ^ 0x20
                if byte not in (0x5a, 0x5b, 0x5c):
                    return offset, None
                offset += 1
            payload.append(byte)
        return offset, payload

    def feed(self, data):
        self.buf.extend(data)
        out = []
        while self.buf:
            if self.buf[0] == 0x5b:
                frame = self.extended()
                if frame is None:
                    break
                length, payload = frame
                del self.buf[:length]
                if payload is None or payload[0] > 3 or payload[1] > 3 or crc8(payload[:-1]) != payload[-1]:
                    self.corrupt += 1
                    self.skip_legacy = False
                    continue
                mode, flags, angle, left, right, gyro, sample_ms, zero_ack = struct.unpack_from(
                    '<BBhhhhIH', payload
                )
                self.skip_legacy = bool(flags & 2)
                out.append(dict(mode=mode, locked=bool(flags & 1), pitch=angle/100,
                                left=left/100, right=right/100, pitch_rate=gyro/10,
                                sample_ms=sample_ms, zero_ack=zero_ack, keyframe=self.skip_legacy))
                continue
            if self.buf[0] != 0x5a:
                del self.buf[0]
                continue
            if len(self.buf) < 10:
                break
            if self.buf[1] > 3 or self.buf[2] > 1 or crc8(self.buf[1:9]) != self.buf[9]:
                self.corrupt += 1
                del self.buf[0]
                continue
            mode, lock, angle, left, right = struct.unpack_from('<BBhhh', self.buf, 1)
            del self.buf[:10]
            if not self.skip_legacy:
                out.append(dict(mode=mode, locked=bool(lock), pitch=angle/100,
                                left=left/100, right=right/100))
            self.skip_legacy = False
        return out


def phone_line(line):
    """Read V35 pose SSE or the laboratory SSE. Drop all unrelated fields."""
    if not line.startswith(b'data:') or len(line) > 65536:
        return None
    try:
        row = json.loads(line[5:])
        if isinstance(row, dict):
            row = row.get('six')
        if not isinstance(row, list) or len(row) != 13 or not all(
                type(n) in (float, int) and math.isfinite(n) for n in row):
            return None
        mag = math.hypot(*row[:4])
        if not (.965 <= mag <= 1.035 and 0 < row[4] <= 3000 and
                0 <= row[5] < 150 and type(row[11]) is int and
                0 < row[11] < 2**53 and row[10] in (0, 1)):
            return None
        return dict(q=[n/mag for n in row[:4]], hz=row[4], lag=row[5],
                    bias=bool(row[10]), tick=row[11], gaps=row[9])
    except (ArithmeticError, ValueError, RecursionError, UnicodeError, TypeError):
        return None


def slerp(a, b, t):
    dot = sum(x*y for x, y in zip(a, b))
    if dot < 0:
        b = [-x for x in b]
        dot = -dot
    if dot > 0.9995:
        q = [x + (y-x)*t for x, y in zip(a, b)]
    else:
        theta = math.acos(dot)
        q = [(x*math.sin(theta*(1-t)) + y*math.sin(theta*t)) / math.sin(theta)
             for x, y in zip(a, b)]
    n = math.hypot(*q)
    return [v/n for v in q]


class PhoneClock:
    """Map SSC ticks into host time, rejecting duplicates and buffered bursts."""
    def __init__(self):
        self.offsets = collections.deque(maxlen=1000)
        self.tick = self.last_rx = self.origin = self.last_t = None

    def stamp(self, row, rx):
        tick = row['tick']
        if self.tick is not None and tick <= self.tick:
            return None
        tick_ms = tick / (CLOCK_HZ / 1000)
        offset = rx - tick_ms - row['lag']
        self.offsets.append((rx, offset))
        while self.offsets[0][0] < rx - 12000:
            self.offsets.popleft()
        best = min(v for _, v in self.offsets)
        # Immediate response to a better path, slow upward correction for drift.
        if self.origin is None:
            self.origin = best
        else:
            self.origin = min(best, self.origin + max(0, rx-self.last_rx)*0.00025)
        self.tick, self.last_rx = tick, rx
        t = tick_ms + self.origin
        if (self.last_t is not None and t <= self.last_t) or rx-t > PAIR_WAIT:
            return None
        self.last_t = t
        return t


class Sync:
    """Pair only bracketing phone samples. Never extrapolate across an outage."""
    def __init__(self):
        self.lock = threading.RLock()
        self.clock = PhoneClock()
        self.phones = collections.deque(maxlen=64)
        self.pending = collections.deque()
        self.events = collections.deque(maxlen=32)
        self.p = self.j = None
        self.conn = dict(p='idle', j='idle')
        self.src = dict(p='', j='')
        self.counts = dict(p=0, j=0, pairs=0, missed=0, crc=0, batch=0)
        self.epoch = 0
        self.last_j_rx = None

    def status(self, channel, state, endpoint=''):
        with self.lock:
            self.conn[channel] = state
            self.src[channel] = endpoint

    def restart(self, channel, state='idle', endpoint=''):
        with self.lock:
            self.status(channel, state, endpoint)
            if (self.p if channel == 'p' else self.j) is None:
                return
            if channel == 'p':
                self.clock = PhoneClock()
                self.phones.clear()
                self.p = None
            else:
                self.j = self.last_j_rx = None
            self.gap()

    def gap(self):
        self.epoch += 1
        self.counts['missed'] += len(self.pending)
        self.pending.clear()
        self.events.clear()

    def phone(self, row, rx):
        with self.lock:
            if self.p and (row['tick'] < self.p['tick'] - CLOCK_HZ or
                           rx-self.p['rx'] > 1500 and row['tick'] > self.p['tick']):
                self.restart('p', 'warming', self.src['p'])
            t = self.clock.stamp(row, rx)
            if t is None:
                return False
            if self.p and (t - self.p['t'] > MAX_SPAN or rx-self.p['rx'] > PAIR_WAIT):
                self.gap()
                self.phones.clear()
            self.conn['p'] = 'ok'
            self.counts['p'] += 1
            self.p = dict(row, t=t, rx=rx, seq=self.counts['p'])
            self.phones.append(self.p)
            self.match(rx)
            return True

    def car(self, frames, rx, errors=0):
        with self.lock:
            self.counts['crc'] += errors
            if not frames:
                return
            delta = None if self.last_j_rx is None else rx-self.last_j_rx
            self.last_j_rx = rx
            self.counts['j'] += len(frames)
            # A coalesced receive has no individual sample times. Show the last
            # actual frame, but never give it a manufactured timestamp for sync.
            burst = len(frames) != 1 or (delta is not None and not 20 <= delta <= 110)
            self.j = dict(frames[-1], rx=rx, t=rx, seq=self.counts['j'], burst=burst)
            self.conn['j'] = 'ok'
            if burst:
                self.gap()
                self.counts['batch'] += len(frames)
                self.counts['missed'] += len(frames)
                return
            self.pending.append(self.j)
            self.match(rx)

    def match(self, now):
        while self.pending:
            car = self.pending[0]
            t = car['t']
            if now-t > PAIR_WAIT:
                self.pending.popleft()
                self.counts['missed'] += 1
                continue
            if len(self.phones) < 2 or self.phones[-1]['t'] < t:
                break
            self.pending.popleft()
            upper = next(i for i, p in enumerate(self.phones) if p['t'] >= t)
            if upper == 0 and self.phones[0]['t'] == t:
                upper = 1
            if upper == 0:
                self.counts['missed'] += 1
                continue
            a, b = self.phones[upper-1], self.phones[upper]
            span = b['t'] - a['t']
            near = min((a['t']-t, b['t']-t), key=abs)
            if not (0 < span <= MAX_SPAN and abs(near) <= MAX_NEAREST):
                self.counts['missed'] += 1
                continue
            q = slerp(a['q'], b['q'], (t-a['t'])/span)
            self.counts['pairs'] += 1
            self.events.append(dict(id=self.counts['pairs'], t=t, q=q, j=car,
                                    dt=round(near, 3), span=round(span, 3),
                                    ticks=[a['tick'], b['tick']], ready=now))

    def snapshot(self, after=0, now=None):
        with self.lock:
            if now is None:
                now = now_ms()
            self.match(now)
            p = self.p if self.p and now-self.p['rx'] < FRESH and now-self.p['t'] < FRESH else None
            j = self.j if self.j and now-self.j['rx'] < FRESH else None
            events = ([e for e in self.events if e['id'] > after and now-e['t'] < FRESH]
                      if p and j else [])
            return dict(now=now, p=p, j=j, pairs=events, epoch=self.epoch,
                        status=dict(self.conn), source=dict(self.src), counts=dict(self.counts),
                        fresh=FRESH, pairFresh=PAIR_FRESH)

"""The sound of each place, made from noise and sine waves. No recordings.

python air.py [stage ...]   writes assets/stages/<id>/air.ogg and claps.ogg
"""
import os, sys, subprocess
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')) + '/assets/stages/'
R = 32000
T = 38
rng = np.random.default_rng(7)


def band(x, lo, hi, order=2):
    if lo <= 0:
        return sosfilt(butter(order, hi, 'low', fs=R, output='sos'), x)
    if hi >= R / 2 - 100:
        return sosfilt(butter(order, lo, 'high', fs=R, output='sos'), x)
    return sosfilt(butter(order, (lo, hi), 'band', fs=R, output='sos'), x)


def noise(n):
    return rng.standard_normal(n)


def slow(n, hz, lo, hi):
    """A lazy wander between lo and hi."""
    k = max(4, int(n / R * hz) + 3)
    p = rng.random(k)
    x = np.linspace(0, k - 1, n)
    i = np.minimum(x.astype(int), k - 2)
    f = x - i
    f = f * f * (3 - 2 * f)
    return lo + (hi - lo) * (p[i] * (1 - f) + p[i + 1] * f)


class Air:
    """Stereo, longer than the loop. The tail folds back onto the head."""

    def __init__(self):
        self.n = T * R
        self.b = np.zeros((self.n + 6 * R, 2))

    def add(self, x, at, gain=1.0, pan=0.0):
        i = int(at * R) % self.n
        x = x[:len(self.b) - i]
        a = (pan + 1) * np.pi / 4
        self.b[i:i + len(x), 0] += x * gain * np.cos(a)
        self.b[i:i + len(x), 1] += x * gain * np.sin(a)

    def bed(self, make, gain):
        """Two takes for width, crossfaded over the seam."""
        f = R * 3
        for c in range(2):
            x = make(self.n + f)
            w = np.linspace(0, 1, f)
            x[:f] = x[:f] * np.sqrt(w) + x[self.n:] * np.sqrt(1 - w)
            self.b[:self.n, c] += x[:self.n] * gain

    def room(self, seconds, wet, bright=3500):
        n = int(R * seconds)
        out = np.zeros_like(self.b)
        for c in range(2):
            h = band(noise(n) * np.exp(-6.5 * np.arange(n) / n), 200, bright)
            h /= np.sqrt((h ** 2).sum())
            out[:, c] = fftconvolve(self.b[:, c], h)[:len(self.b)]
        self.b = self.b + out * wet

    def done(self):
        x = self.b[:self.n].copy()
        x[:6 * R] += self.b[self.n:]
        return x


def env(n, a, d):
    t = np.arange(n) / R
    return np.minimum(1, t / a) * np.exp(-np.maximum(0, t - a) / d)


def chirp(f0, f1, dur, vib=0, depth=0, harm=0.12):
    n = int(dur * R)
    t = np.arange(n) / n
    f = f0 * (f1 / f0) ** t * (1 + depth * np.sin(2 * np.pi * vib * np.arange(n) / R))
    p = 2 * np.pi * np.cumsum(f) / R
    return (np.sin(p) + harm * np.sin(2 * p)) * np.sin(np.pi * t) ** 0.7


def seq(parts):
    """[(silence, sound), ...] one after another."""
    out = []
    for gap, x in parts:
        out += [np.zeros(int(gap * R)), x]
    return np.concatenate(out)


# ---- birds, each with its own phrase
def tit():
    """박새: a quick see-saw, two or three times."""
    f = rng.uniform(4300, 5000)
    p = []
    for _ in range(rng.integers(3, 6)):
        p += [(0.05, chirp(f, f * 0.98, 0.09)), (0.03, chirp(f * 0.74, f * 0.73, 0.12))]
    return seq(p)


def bulbul():
    """직박구리: loud, falling and squeaky."""
    f = rng.uniform(2500, 3100)
    return seq([(0, chirp(f * 0.8, f * 1.25, 0.12, 0, 0, .3)), (0.02, chirp(f * 1.3, f * 0.75, 0.24, 42, 0.03, .35))] * rng.integers(1, 3))


def dove():
    """멧비둘기: goo-goo, gu-gu."""
    f = rng.uniform(430, 480)
    a = chirp(f, f * 1.06, 0.34, 28, 0.02, .25)
    b = chirp(f * 1.12, f, 0.42, 24, 0.02, .25)
    c = chirp(f * 0.94, f * 0.96, 0.16, 0, 0, .2)
    return seq([(0, a), (0.1, b), (0.16, c), (0.09, c)] * 3)


def cuckoo():
    f = 590
    one = seq([(0, chirp(f * 1.02, f, 0.2, 0, 0, .1)), (0.12, chirp(f * 0.8, f * 0.79, 0.3, 0, 0, .1))])
    return seq([(0.9, one)] * 4)


def sparrow():
    f = rng.uniform(3000, 4200)
    return seq([(rng.uniform(0.08, 0.3), chirp(f * rng.uniform(.9, 1.1), f * rng.uniform(1.0, 1.35), rng.uniform(.05, .09), 0, 0, .4)) for _ in range(rng.integers(3, 9))])


def magpie():
    n = rng.integers(5, 10)
    return seq([(0.06, band(noise(int(R * 0.055)), 1700, 4200) * env(int(R * 0.055), 0.006, 0.02) * 0.7) for _ in range(n)])


def water(n, f0=700, f1=5200):
    """A thin stream into a stone basin: many small bubbles over a hiss."""
    x = band(noise(n), f0, f1) * 0.09 * slow(n, 3, 0.8, 1.1)
    for _ in range(int(n / R * 46)):
        d = int(rng.uniform(0.012, 0.05) * R)
        f = rng.uniform(420, 1700)
        t = np.arange(d) / R
        i = rng.integers(0, n - d)
        x[i:i + d] += np.sin(2 * np.pi * f * t * (1 + 3.5 * t)) * np.exp(-t * 95) * np.minimum(1, t * 900) * rng.uniform(0.04, 0.3)
    return x


def wind(n, lo=160, hi=1500, depth=(0.15, 1.0), hz=0.18):
    return band(noise(n), lo, hi, 1) * slow(n, hz, *depth)


def leaves(n):
    return band(noise(n), 2200, 9000, 1) * slow(n, 0.25, 0.02, 0.5) ** 2


def cicada(n):
    """매미: a rasp that swells and dies away."""
    t = np.arange(n) / R
    x = band(noise(n), 4200, 7200) * (0.35 + 0.65 * np.maximum(0, np.sin(2 * np.pi * 96 * t)) ** 2)
    return x * slow(n, 0.12, 0.05, 1) ** 1.6


def cricket(n):
    t = np.arange(n) / R
    x = np.zeros(n)
    for f, rate, ph in ((4350, 2.6, 0), (4720, 2.1, .4), (3980, 1.7, .7)):
        c = (t * rate + ph) % 1
        gate = (c < 0.42) * np.abs(np.sin(2 * np.pi * 34 * t))
        x += np.sin(2 * np.pi * f * t) * gate * slow(n, 0.2, 0.3, 1)
    return band(x, 2500, 9000)


def bell(f=1850, d=2.8):
    """풍경: a small bronze bell under the eaves."""
    n = int(R * d * 1.8)
    t = np.arange(n) / R
    x = sum(a * np.sin(2 * np.pi * f * k * t + k) * np.exp(-t / (d / (1 + 0.8 * i))) for i, (k, a) in enumerate(((1, 1), (2.41, .5), (4.18, .28), (5.9, .12))))
    return x * np.minimum(1, t * 1500) * (1 + 0.12 * np.sin(2 * np.pi * 5 * t))


def moktak(f=640):
    """목탁: a hollow wooden knock."""
    n = int(R * 0.22)
    t = np.arange(n) / R
    return (np.sin(2 * np.pi * f * t) * np.exp(-t * 38) + 0.45 * np.sin(2 * np.pi * f * 2.3 * t) * np.exp(-t * 80)) * np.minimum(1, t * 2500)


def voices(n, count=5, lo=200, hi=2600):
    """People a long way off: rhythm and pitch of talk, no words."""
    x = np.zeros(n)
    for _ in range(count):
        t = rng.uniform(0, 3)
        base = rng.uniform(120, 300)
        while t < n / R - 2:
            for _ in range(rng.integers(3, 9)):
                d = int(rng.uniform(0.09, 0.2) * R)
                f = base * rng.uniform(0.85, 1.35)
                k = np.arange(d) / R
                v = sum(np.sin(2 * np.pi * f * h * k * (1 + .05 * k)) / h for h in range(1, 12))
                f1 = rng.uniform(350, 850)
                v = band(v, f1, f1 * 2.4, 1) * np.sin(np.pi * np.arange(d) / d)
                i = int(t * R)
                if i + d < n:
                    x[i:i + d] += v * rng.uniform(0.5, 1)
                t += d / R * rng.uniform(0.9, 1.3)
            t += rng.uniform(0.8, 4.5)
    return band(x, lo, hi, 1)


def birds(air, make, count, gain, spread=0.9):
    for _ in range(count):
        g = gain * rng.uniform(0.35, 1)
        air.add(make(), rng.uniform(0, T), g, rng.uniform(-spread, spread))


def spring():
    a = Air()
    birds(a, tit, 9, 0.09)
    birds(a, bulbul, 7, 0.1)
    birds(a, cuckoo, 1, 0.07, 0.6)
    birds(a, dove, 2, 0.12, 0.7)
    birds(a, magpie, 2, 0.1)
    a.room(1.6, 0.55)
    a.bed(leaves, 0.05)
    a.bed(lambda n: wind(n, 140, 900), 0.05)
    w = water(a.n + 3 * R)
    a.add(w[:a.n], 0, 0.42, 0.35)
    return a


def temple():
    a = Air()
    for _ in range(9):
        t = rng.uniform(0, T)
        for _ in range(rng.integers(1, 4)):
            a.add(bell(rng.choice([1780, 1980, 2230])), t, rng.uniform(0.02, 0.06), rng.uniform(-0.7, 0.7))
            t += rng.uniform(0.2, 0.9)
    t = 4.0
    while t < 25:
        a.add(moktak(), t, 0.11, -0.25)
        t += 0.62
    birds(a, tit, 5, 0.05)
    birds(a, magpie, 3, 0.09)
    birds(a, dove, 2, 0.08, 0.7)
    a.room(2.4, 0.8)
    a.bed(leaves, 0.09)
    a.bed(lambda n: wind(n, 120, 800), 0.07)
    return a


def apartment():
    a = Air()
    a.add(voices(a.n, 4, 300, 3000), 0, 0.05, 0.55)
    for _ in range(3):
        d = int(R * 6)
        x = band(noise(d), 70, 900, 1) * np.sin(np.pi * np.arange(d) / d) ** 2
        a.add(x, rng.uniform(0, T), 0.12, rng.uniform(-1, 1))
    a.room(1.9, 0.9, 2400)
    a.bed(cricket, 0.028)
    a.bed(lambda n: band(noise(n), 45, 260, 1) * slow(n, 0.1, 0.6, 1), 0.09)
    a.bed(lambda n: wind(n, 200, 900), 0.02)
    return a


def welfare():
    a = Air()
    a.add(voices(a.n, 6), 0, 0.085, -0.5)
    birds(a, sparrow, 12, 0.07)
    birds(a, magpie, 2, 0.08)
    birds(a, dove, 1, 0.08, 0.7)
    a.room(0.9, 0.4)
    a.bed(cicada, 0.028)
    a.bed(leaves, 0.045)
    a.bed(lambda n: band(noise(n), 60, 400, 1) * slow(n, 0.1, 0.5, 1), 0.05)
    return a


def claps():
    """Four or five people, each at their own pace."""
    x = np.zeros((int(R * 2.1), 2))
    for i in range(5):
        t, gap, tone, pan = rng.uniform(0.02, 0.2), rng.uniform(0.17, 0.23), rng.uniform(900, 1900), rng.uniform(-0.8, 0.8)
        stop = rng.uniform(1.2, 1.8)
        while t < stop:
            n = int(R * 0.06)
            c = band(noise(n), tone * 0.7, tone * 2.6) * env(n, 0.0012, 0.0085) * rng.uniform(0.6, 1)
            k, a = int(t * R), (pan + 1) * np.pi / 4
            x[k:k + n, 0] += c * np.cos(a)
            x[k:k + n, 1] += c * np.sin(a)
            t += gap * rng.uniform(0.92, 1.08)
    return x


def write(x, path, peak, kbps):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    x = x / np.abs(x).max() * peak
    p = subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(R), '-ac', '2', '-i', '-', '-c:a', 'libopus', '-b:a', kbps, path],
                       input=x.astype(np.float32).tobytes())
    print(path.replace(ROOT, ''), 'rms %.1f dB' % (20 * np.log10(np.sqrt((x ** 2).mean()))), os.path.getsize(path) // 1024, 'KB', p.returncode)


if __name__ == '__main__':
    places = dict(spring=spring, temple=temple, apartment=apartment, welfare=welfare)
    for k in sys.argv[1:] or places:
        write(places[k]().done(), ROOT + k + '/air.ogg', 0.7, '80k')
    if len(sys.argv) < 2:
        write(claps(), ROOT + 'claps.ogg', 0.8, '64k')

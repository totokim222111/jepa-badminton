"""Cut the opening: rally, garden, cat, professor, title. 25 s, 1280 x 720, 24 fps.

    python tools/opening.py            # writes assets/opening.mp4
    python tools/opening.py still      # ignores generated clips

Each of the first three shots uses art-source/intro/<shot>.mp4 when it exists.
Otherwise the painted still is animated here. Requests for the stills are the
JSON files in the same folder. Needs numpy, scipy, soundfile, opencv, Pillow, FFmpeg.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import glob, json, math, subprocess as sp, sys
import cv2
import numpy as np
import soundfile as sf
from PIL import Image, ImageDraw, ImageFont
from scipy.signal import butter, sosfilt, resample_poly

root = Path('art-source/intro')
W, H, FPS, RATE = 1280, 720, 24, 48000
CUT = dict(rally=(0, 6.5), cat=(6.5, 12), professor=(12, 20), title=(20, 25))
LINE = 13.35
edit = json.loads((root / 'edit.json').read_text('utf8')) if (root / 'edit.json').exists() else {}
clips = {} if 'still' in sys.argv else {k: root / f'{k}.mp4' for k in ['rally', 'cat', 'professor'] if (root / f'{k}.mp4').exists()}
still = lambda k: cv2.imread(glob.glob(str(root / k / '*.png'))[0])
ease = lambda a, b, t: (lambda u: u * u * (3 - 2 * u))(min(1, max(0, (t - a) / (b - a))))

def shoot(img, x, y, zoom, tilt=0, shake=0):
    """Camera centred on (x, y) of a 1536 x 864 painting. zoom 1 shows all of it."""
    s = W / 1536 * zoom
    # Keep the whole frame, tilted corners and shake included, inside the painting.
    c, n = math.cos(math.radians(tilt)), abs(math.sin(math.radians(tilt)))
    half = min(768, (768 * c + 432 * n) / zoom + 2 * shake), min(432, (432 * c + 768 * n) / zoom + 2 * shake)
    x, y = min(1536 - half[0], max(half[0], x)), min(864 - half[1], max(half[1], y))
    if shake:
        j = np.random.default_rng(int(1e4 * shake)).uniform(-2, 2, 2) * shake; x, y = x + j[0], y + j[1]
    m = cv2.getRotationMatrix2D((x, y), tilt, s)
    m[:, 2] += W / 2 - x, H / 2 - y
    return cv2.warpAffine(img, m, (W, H), flags=cv2.INTER_CUBIC if s > .9 else cv2.INTER_AREA, borderMode=cv2.BORDER_REFLECT), m

def shuttle():
    """An inked shuttlecock, cork to the right."""
    im = Image.new('RGBA', (640, 400), (0, 0, 0, 0)); d = ImageDraw.Draw(im); ink = (30, 24, 40, 255)
    tips = [(60 + 34 * abs(k) ** 1.5 / 3, 200 + k * 47) for k in np.linspace(-3.4, 3.4, 7)]
    for i in [0, 6, 1, 5, 2, 4, 3]:
        x, y = tips[i]; c = (372, 200 + (i - 3) * 17)
        n = np.array([-(c[1] - y), c[0] - x]); n = n / np.linalg.norm(n) * 27
        d.polygon([(x + n[0], y + n[1]), (x - 26, y), (x - n[0], y - n[1]), (c[0], c[1] - 7), (c[0], c[1] + 7)], fill=(255, 252, 244, 255) if i % 2 else (238, 232, 236, 255), outline=ink, width=7)
        d.line([(x, y), c], fill=(170, 160, 175, 255), width=4)
    d.line([(262, 118), (262, 282)], fill=(90, 150, 90, 255), width=8)
    d.rectangle([366, 138, 404, 262], fill=(44, 112, 66, 255), outline=ink, width=7)
    d.pieslice([318, 136, 474, 264], -90, 90, fill=(255, 246, 228, 255), outline=ink, width=7)
    return cv2.cvtColor(np.array(im), cv2.COLOR_RGBA2BGRA).astype(np.float32)
bird = shuttle()
def place(frame, x, y, size, angle, blur=0):
    m = cv2.getRotationMatrix2D((300, 200), -angle, size / 440); m[:, 2] += x - 300, y - 200
    s = cv2.warpAffine(bird, m, (W, H), flags=cv2.INTER_AREA)
    if blur:
        k = np.zeros((31, 31), np.float32); a = math.radians(angle)
        cv2.line(k, (int(15 - blur * math.cos(a)), int(15 - blur * math.sin(a))), (15, 15), 1); s = cv2.filter2D(s, -1, k / k.sum())
    a = s[..., 3:] / 255
    return (frame * (1 - a) + s[..., :3] * np.minimum(1, a * 4) * a).clip(0, 255).astype(np.uint8) if not blur else (frame * (1 - a) + s[..., :3]).clip(0, 255).astype(np.uint8)
def rays(frame, x, y, amount, seed):
    """Ink speed lines towards a point."""
    r = np.random.default_rng(seed); layer = np.zeros((H, W), np.float32)
    for a in r.uniform(0, 2 * math.pi, 90):
        w, near = r.uniform(.004, .017), r.uniform(380, 620)
        p = [(x + 1700 * math.cos(a + k), y + 1700 * math.sin(a + k)) for k in (-w, w)] + [(x + near * math.cos(a), y + near * math.sin(a))]
        cv2.fillPoly(layer, [np.int32(p)], 1, cv2.LINE_AA)
    return (frame + (255 - frame) * (layer * amount)[..., None]).astype(np.uint8)
flash = lambda f, k: (f + (255 - f.astype(np.float32)) * min(1, max(0, k))).astype(np.uint8)
to = lambda m, x, y: tuple(m @ np.array([x, y, 1]))

art = {k: still(k) for k in ['rally', 'cat', 'professor', 'title']}
# Lift the painted shuttle out of the air so that ours can move.
mask = np.zeros(art['rally'].shape[:2], np.uint8); cv2.rectangle(mask, (1066, 20), (1130, 72), 255, -1)
art['rally'] = cv2.inpaint(art['rally'], mask, 7, cv2.INPAINT_TELEA)

def rally(t):
    img = art['rally']
    if t < 1.5:
        f, m = shoot(img, 330 + 40 * t, 470, 2.05 + .08 * t)
        if t < .5: u = t / .5; f = place(f, *to(m, 860 - 460 * u, 250 + 120 * u), 95, 165, 9)
        elif t < 1.1: u = (t - .5) / .6; f = place(f, *to(m, 400 + 620 * u, 370 - 330 * u), 95, -28, 9)
        return flash(f, .45 - abs(t - .5) * 9)
    if t < 3:
        u = (t - 1.5) / 1.5
        f, m = shoot(img, 1290, 235 + 20 * u, 2.15 + .55 * u * u, -2 * u)
        f = place(f, *to(m, 1130 + 150 * u, -60 + 150 * u * u), 80, 48)
        return rays(f, *to(m, 1290, 200), .75 * ease(2, 2.6, t), int(t * 12))
    if t < 3.17: return flash(shoot(img, 1290, 255, 2.7, -2)[0], 1 - (t - 3) * 3)
    u = (t - 3.17) / 1.25
    f, m = shoot(img, 768 - 330 * ease(3.5, 5.4, t), 432 - 60 * ease(3.5, 5.4, t), 1 + 1.35 * ease(3.6, 6.4, t), 0, max(0, 5 * (1 - u * 2)))
    if u < 1:
        x, y = 1380 - 966 * u, 70 - 170 * math.sin(math.pi * u) * .35 + 270 * u * u
        f = place(f, *to(m, x, y), (84 - 66 * u) * (1 + .3 * u), 178 - 24 * u, 12 if u < .6 else 5)
    return f

def cat(t):
    img, mouth = art['cat'], (948, 293)
    if t < 2.1:
        u = t / 2.1
        f, m = shoot(img, 700 + 110 * u, 420 - 40 * u, 1.12 + .14 * u)
        x, y = 540 + 330 * u, 600 - 1010 * u + 640 * u * u
        return place(f, *to(m, x, y), 16 + 88 * u, -72 + 92 * u, 5)
    if t < 3.3:
        u = (t - 2.1) / 1.2
        f, m = shoot(img, 985, 300, 2.3 + 1.0 * u * u)
        return rays(f, *to(m, 985, 285), .7 * u, int(t * 12))
    held = t - 3.5
    if held < 0:
        f, m = shoot(img, 960, 300, 2.2, 0, 3); x = (t - 3.3) / .2
        return flash(place(f, *to(m, mouth[0] - 260 * (1 - x), mouth[1] - 150 * (1 - x)), 190, 28, 12), x * .7)
    hop = 16 * abs(math.sin(held * 9)) * math.exp(-held * 3.2)
    f, m = shoot(img, 975 - 25 * held, 322 + hop, 2.15 - .13 * held)
    f = place(f, *to(m, mouth[0] - 25, mouth[1] + 15), 150, 338 + 3 * math.sin(held * 7))
    return flash(f, .8 - held * 5)

voice, vr = sf.read(root / edit.get('voice', 'line-123.wav'), always_2d=True); voice = voice.mean(1)
def loud(t):
    i = int((t - LINE) * vr); w = voice[max(0, i - 700):max(0, i + 1100)]
    return float(np.sqrt(np.mean(w ** 2))) if len(w) else 0.
peak = max(loud(LINE + k / 48) for k in range(int(len(voice) / vr * 48)))
arc = np.array([(598, 420), (606, 402), (622, 380), (642, 363), (664, 354), (686, 351), (704, 354), (718, 366), (726, 382), (728, 397)], np.float32)
def professor(t):
    img, open_ = art['professor'].copy(), min(1, loud(t + 12) / peak * 1.25)
    if open_ > .08:
        # The frown drops open: painted lip above, a new lower lip below.
        x = np.linspace(0, 1, len(arc)); low = arc + np.stack([0 * x, 12 + 62 * open_ * np.sin(math.pi * np.clip(x, .02, .98)) ** .6], 1).astype(np.float32)
        ring = np.int32(np.concatenate([arc, low[::-1]]) * 16)
        cv2.fillPoly(img, [ring], (38, 22, 86), cv2.LINE_AA, 4)
        tongue = np.int32(np.concatenate([low[2:8] - [0, 6], (low[2:8] - [0, 6 + 20 * open_])[::-1]]) * 16)
        cv2.fillPoly(img, [tongue], (92, 88, 206), cv2.LINE_AA, 4)
        cv2.polylines(img, [ring], True, (24, 18, 30), 4, cv2.LINE_AA, 4)
    sigh = math.exp(-((t - .75) / .35) ** 2)
    f, _ = shoot(img, 700 + 14 * t, 372 + 9 * sigh + 5 * open_, 1.16 + .035 * t, .8 * math.sin(t * .9))
    return flash(f, .25 - t * 3)

def title(t):
    f, _ = shoot(art['title'], 768, 432, 1 + 1.5 * math.exp(-t * 7) + .012 * t, 0, 14 * math.exp(-t * 6))
    f = flash(f, 1 - t * 4)
    return f if t < 4.6 else (f * max(0, 1 - (t - 4.6) / .38)).astype(np.uint8)

def movie(path, start, count, speed):
    """Frames of a generated clip, scaled up. `start` and `speed` live in edit.json."""
    raw = sp.run(['ffmpeg', '-v', 'error', '-ss', str(start), '-i', str(path), '-vf', f'setpts=PTS/{speed},fps={FPS},scale={W}:{H}:flags=lanczos,unsharp=5:5:0.5', '-frames:v', str(count), '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], capture_output=True, check=True).stdout
    f = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3)
    return lambda t: f[min(len(f) - 1, int(t * FPS + .5))]
shots = dict(rally=rally, cat=cat, professor=professor, title=title)
for k, path in clips.items():
    o = edit.get(k, {}); shots[k] = movie(path, o.get('start', 0), round((CUT[k][1] - CUT[k][0]) * FPS) + 1, o.get('speed', 1))

big, small = ImageFont.truetype('malgunbd.ttf', 45), ImageFont.truetype('malgunbd.ttf', 23)
def write(frame, text, y, font, stroke):
    im = Image.fromarray(frame[..., ::-1]); d = ImageDraw.Draw(im)
    d.text((W / 2, y), text, font=font, anchor='mm', fill='#fffcf3', stroke_width=stroke, stroke_fill='#120d0a')
    return np.array(im)[..., ::-1]
def draw(n):
    t = n / FPS; k = next(k for k, (a, b) in CUT.items() if a <= t < b)
    f = shots[k](t - CUT[k][0])
    if k == 'professor':
        f = write(f, '패러디입니다. 실제 인물의 모습이나 발언이 아닙니다.', 32, small, 3)
        if LINE - .05 < t < LINE + 1.45: f = write(f, '이런이런…', 650, big, 4)
        elif LINE + 1.45 < t < LINE + 5.9: f = write(f, '고양이도 못한 지능이, 이번엔 배드민턴이라니.', 650, big, 4)
    return f if t > .12 else (f * (t / .12)).astype(np.uint8)

# Sound. Music is the local YuE2 remake of the JEPA Table Tennis theme.
total = 25 * RATE; mix = np.zeros((total, 2)); db = lambda v: 10 ** (np.asarray(v) / 20)
def read(p):
    a, r = sf.read(p, always_2d=True); a = resample_poly(a, RATE, r, axis=0) if r != RATE else a
    return np.repeat(a, 2, 1) if a.shape[1] == 1 else a[:, :2]
def add(a, at, level, pan=0):
    i = int(at * RATE); m = min(len(a), total - i)
    if m > 0: mix[i:i + m] += a[:m] * db(level) * np.sqrt([1 - pan, 1 + pan])
court = read('src/audio/court.wav')
cues = json.loads(Path('src/audio/cues.js').read_text('utf8').split('cues = ')[1].rstrip().rstrip(';'))
def cue(name, i, at, level, pan=0):
    a, n = cues[name][i % len(cues[name])]; add(court[int(a * RATE):int((a + n) * RATE)], at, level, pan)
def sweep(at, dur, level, a, b):
    n = int(dur * RATE); x = np.random.default_rng(int(at * 99)).normal(0, .3, n); x = sosfilt(butter(2, [500, 3800], 'bandpass', fs=RATE, output='sos'), x) * np.sin(np.linspace(0, math.pi, n)) ** 2
    p = np.linspace(a, b, n); add(np.stack([x * np.sqrt(1 - p), x * np.sqrt(1 + p)], 1), at, level)
def bell(at, level, pan=0):
    q = np.arange(int(.5 * RATE)) / RATE; x = sum(np.sin(2 * np.pi * f * q) * g for f, g in [(3120, 1), (4311, .55), (6270, .3)]) * np.exp(-q / .09); add(np.stack([x, x], 1), at, level, pan)
time = np.arange(total) / RATE
music = read(root / 'music.wav')[:total]
mix += music * db(np.interp(time, [0, .1, 5.8, 6.6, 9.6, 9.95, 10.4, 11.8, 12.3, 13.2, 18.9, 19.6, 20, 24.4, 25], [-20, -5, -6, -10, -10, -24, -9, -10, -17, -21, -21, -14, -4, -5, -60]))[:, None]
for k, path in clips.items():
    # Generated clips bring their own effects.
    a, b = CUT[k]; o = edit.get(k, {})
    raw = sp.run(['ffmpeg', '-v', 'error', '-ss', str(o.get('start', 0)), '-i', str(path), '-af', f"atempo={o.get('speed', 1)}", '-t', str(b - a), '-f', 'f32le', '-ac', '2', '-ar', str(RATE), '-'], capture_output=True).stdout
    x = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(float)
    if len(x): add(x * np.minimum(1, np.minimum(np.arange(len(x)), np.arange(len(x))[::-1]) / 2000)[:, None], a, o.get('level', -8))
if 'rally' not in clips:
    cue('drive', 0, .5, -4, -.5); cue('clear', 0, 1.12, -9, .5); sweep(2.6, .45, -4, .6, .2); cue('smash', 1, 3, 1, .5); sweep(3.1, 1.2, -5, .7, -.8)
if 'cat' not in clips:
    sweep(6.6, 1.9, -11, -.7, .3); bell(8.7, -27, .2); sweep(9.75, .3, -5, -.6, 0); cue('drive', 2, 10, -9); bell(10.03, -20); bell(10.32, -26)
for name, i, at, level in edit.get('cues', []): cue(name, i, at, level)
sweep(19.7, .4, -5, -.6, .6); cue('smash', 0, 20, 0); q = np.arange(int(1.4 * RATE)) / RATE
boom = np.sin(2 * np.pi * (47 * q + 2.4 * (1 - np.exp(-q * 34)))) * np.exp(-q / .3); add(np.stack([boom, boom], 1), 20, -9)
v = sosfilt(butter(2, 70, 'highpass', fs=RATE, output='sos'), read(root / edit.get('voice', 'line-123.wav')), axis=0)
add(.6 * np.tanh(v / np.sqrt(np.mean(v[np.abs(v) > .01] ** 2)) * .25), LINE, -1)
mix = np.tanh(mix * 1.7); mix *= db(-2.4) / np.abs(mix).max(); sf.write('.cache/opening.wav', mix, RATE, subtype='PCM_24')

out = 'assets/opening.mp4'
enc = sp.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-i', '.cache/opening.wav', '-c:v', 'libx264', '-threads', '4', '-preset', 'medium', '-crf', '19', '-maxrate', '4500k', '-bufsize', '8M', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', '4.0', '-g', '48', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-metadata', 'title=JEPA Badminton', out], stdin=sp.PIPE)
with ThreadPoolExecutor(4) as pool:
    for a in range(0, 25 * FPS, 48):
        for f in pool.map(draw, range(a, min(25 * FPS, a + 48))): enc.stdin.write(np.ascontiguousarray(f).tobytes())
enc.stdin.close(); assert enc.wait() == 0
size = Path(out).stat().st_size; print(out, size, 'clips', list(clips)); assert size < 24e6

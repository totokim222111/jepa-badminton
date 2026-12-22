"""Cut the opening: the cat takes the shuttle, then the closing eye. 11.6 s, 1280 x 720, 24 fps.

    python tools/opening.py            # writes assets/opening.mp4
    python tools/opening.py try.mp4    # writes somewhere else

A trailer made elsewhere simply replaces assets/opening.mp4. Sources in art-source/intro:
cat.mp4 (painted from cat.json, then moved by a local video model), eye.mp4 (tools/eye.mjs),
tag.wav (Drama 3, registered voice jepa) and music.wav (YuE2). Needs numpy, scipy, soundfile, FFmpeg.
"""
from pathlib import Path
import subprocess as sp, sys
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt, resample_poly

root = Path('art-source/intro')
FPS, RATE = 24, 48000
# Frames. The shuttle's flight runs at double speed from FROM to LEAP, the leap itself as painted.
FROM, LEAP, END, EYE = 10, 70, 150, 168
CAT = (LEAP - FROM) // 2 + END - LEAP; leap = (LEAP - FROM) / 2 / FPS
eye, long = CAT / FPS, (CAT + EYE) / FPS
total = round(long * RATE); mix = np.zeros((total, 2)); db = lambda v: 10 ** (np.asarray(v) / 20)

def read(p):
    a, r = sf.read(p, always_2d=True); a = resample_poly(a, RATE, r, axis=0) if r != RATE else a
    return np.repeat(a, 2, 1) if a.shape[1] == 1 else a[:, :2]
def add(a, at, level):
    i = round(at * RATE); m = min(len(a), total - i); mix[i:i + m] += a[:m] * db(level)
def sweep(at, dur, level, a, b):
    n = round(dur * RATE); x = np.random.default_rng(round(at * 99)).normal(0, .3, n); x = sosfilt(butter(2, [500, 3800], 'bandpass', fs=RATE, output='sos'), x) * np.sin(np.linspace(0, np.pi, n)) ** 2
    p = np.linspace(a, b, n); add(np.stack([x * np.sqrt(1 - p), x * np.sqrt(1 + p)], 1), at, level)
def boom(at, level, tail):
    q = np.arange(round(6 * tail * RATE)) / RATE; x = np.sin(2 * np.pi * (47 * q + 2.6 * (1 - np.exp(-q * 34)))) * np.exp(-q / tail); add(np.stack([x, x], 1), at, level)

# The theme's finale lands on the eye.
time = np.arange(total) / RATE; music = read(root / 'music.wav')[round((19.5 - eye) * RATE):][:total]
mix += music * db(np.interp(time, [0, .2, leap - .15, leap + .05, leap + .4, leap + .8, eye - .4, eye, eye + .25, eye + 3.4, eye + 3.8, eye + 4.2, eye + 6.2, eye + 6.4, long], [-40, -11, -9, -30, -30, -10, -8, -4, -15, -16, -10, -16, -15, -6, -65]))[:, None]
raw = sp.run(['ffmpeg', '-v', 'error', '-ss', str(LEAP / FPS), '-i', root / 'cat.mp4', '-t', str(eye - leap), '-f', 'f32le', '-ac', '2', '-ar', str(RATE), '-'], capture_output=True, check=True).stdout
cat = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(float)
add(cat * np.minimum(1, np.minimum(np.arange(len(cat)), np.arange(len(cat))[::-1]) / 2000)[:, None], leap, 4)
sweep(.1, leap + .1, -6, -.7, .1)
sweep(eye - .38, .49, -10, -.6, .85); boom(eye - .02, -7, .22); sweep(eye + .11, .78, -20, .5, -.5)
sweep(eye + 3.63, .52, -14, -.6, .68); boom(eye + 3.98, -12, .3)

# One take, laid in as two sentences so that the second waits for the blink.
voice = sosfilt(butter(2, 66, 'highpass', fs=RATE, output='sos'), read(root / 'tag.wav'), axis=0)
voice = .6 * np.tanh(voice / np.sqrt(np.mean(voice[np.abs(voice) > .01] ** 2)) * .25)
step = RATE // 50; quiet = np.array([np.abs(voice[i:i + step]).max() < .02 for i in range(0, len(voice), step)])
runs = np.split(np.arange(len(quiet)), np.flatnonzero(np.diff(quiet)) + 1)
pause = max((r for r in runs if quiet[r[0]] and r[0] and r[-1] < len(quiet) - 1), key=len); cut = (pause[0] + pause[-1]) // 2 * step
first, second = voice[:cut], voice[cut:]
trim = lambda a: a[max(0, np.flatnonzero(np.abs(a[:, 0]) > .02)[0] - RATE // 50):]
add(trim(first), eye + .4, -1); add(trim(second), eye + 4.2, -1)
mix = np.tanh(mix * 1.6); mix *= db(-2) / np.abs(mix).max(); sf.write('.cache/opening.wav', mix, RATE, subtype='PCM_24')

out = next((a for a in sys.argv[1:] if a.endswith('.mp4')), 'assets/opening.mp4')
sp.run(['ffmpeg', '-v', 'error', '-y', '-i', root / 'cat.mp4', '-i', root / 'eye.mp4', '-i', '.cache/opening.wav', '-filter_complex',
        f"[0:v]fps={FPS},select='between(n,{FROM},{LEAP - 1})*mod(n+1,2)+between(n,{LEAP},{END - 1})',setpts=N/{FPS}/TB,scale=1280:720:flags=lanczos,unsharp=5:5:0.5,setsar=1,format=yuv420p,fade=in:st=0:d=0.15[a];[1:v]fps={FPS},trim=end_frame={EYE},setsar=1,format=yuv420p,fade=out:st={EYE / FPS - .22}:d=0.21[b];[a][b]concat=n=2[v]",
        '-map', '[v]', '-map', '2:a', '-c:v', 'libx264', '-threads', '4', '-preset', 'medium', '-crf', '18', '-maxrate', '5M', '-bufsize', '9M', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', '4.0', '-g', '48', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-metadata', 'title=JEPA Badminton', out], check=True)
print(out, Path(out).stat().st_size, 'voice', round(len(first) / RATE, 2), round(len(second) / RATE, 2)); assert Path(out).stat().st_size < 24e6

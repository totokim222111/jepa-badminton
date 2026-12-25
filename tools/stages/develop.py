"""Turns linear renders into finished pictures: haze, film curve, 8 bits."""
import os, sys, numpy as np
from PIL import Image

CACHE = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '.cache', 'stages')) + '/'


def load(name, *_):
    a = np.load(CACHE + name + '.npy').astype(np.float32)
    return np.nan_to_num(a[..., :3], posinf=60), a[..., 3], a[..., 4], a[..., 5]


# After Hable. The shoulder ends below white, so that the shuttle is always the
# brightest thing in the picture.
def film(rgb, exposure=1.0, white=6.0, top=0.88, lift=1.0, sat=1.0, tone=(1, 1, 1)):
    A, B, C, D, E, F = 0.22, 0.30, 0.10, 0.20, 0.01, 0.30

    def f(x):
        return (x * (A * x + C * B) + D * E) / (x * (A * x + B) + D * F) - E / F
    x = np.maximum(rgb, 0) * exposure * np.array(tone, np.float32)
    l = (x @ np.array([0.2126, 0.7152, 0.0722], np.float32))[..., None]
    x = np.maximum(l + (x - l) * sat, 0)
    y = np.clip(f(x * 2) / f(white * 2), 0, 1) ** lift * top
    return np.where(y <= 0.0031308, 12.92 * y, 1.055 * np.maximum(y, 1e-6) ** (1 / 2.4) - 0.055).astype(np.float32)


def haze(rgb, mist, colour, amount=1.0, curve=1.0):
    k = (np.clip(mist, 0, 1) ** curve * amount)[..., None]
    return rgb * (1 - k) + np.asarray(colour, np.float32) * k


def save(path, srgb, alpha=None, **kw):
    r = np.random.default_rng(1)
    d = (r.random(srgb.shape, dtype=np.float32) - r.random(srgb.shape, dtype=np.float32)) / 255
    a = np.clip((srgb + d) * 255 + 0.5, 0, 255).astype(np.uint8)
    if alpha is not None:
        a = np.concatenate([a, np.clip(alpha[..., None] * 255 + 0.5, 0, 255).astype(np.uint8)], -1)
    Image.fromarray(a).save(path, **kw)


if __name__ == '__main__':
    # develop.py name [exposure] [haze amount]: a quick look at one render.
    name = sys.argv[1]
    rgb, a, mist, _ = load(name)
    ex = float(sys.argv[2]) if len(sys.argv) > 2 else 1
    am = float(sys.argv[3]) if len(sys.argv) > 3 else 0
    if am:
        rgb = haze(rgb, np.where(mist > 0.995, 0, mist), (0.55, 0.62, 0.66), am)
    save(CACHE + name + '.jpg', film(rgb, ex), quality=88)
    print(name, rgb.shape, 'mean', rgb.mean((0, 1)).round(3))

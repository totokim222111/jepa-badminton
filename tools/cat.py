"""Sculpt the umpire: a sitting ginger cat with a red collar, after the one in
the opening (art-source/umpire/cat.json). Shapes are distance fields, the
markings are painted by position, so both can be changed by a number.

    python tools/cat.py   writes .cache/umpire/sculpt.glb
    node tools/umpire.mjs   writes assets/umpire/cat.glb
"""
import os
import numpy as np
import fast_simplification, trimesh
from PIL import Image
from scipy import ndimage
from skimage import measure

here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(here, '.cache', 'umpire')
os.makedirs(out, exist_ok=True)
A = np.array
# Metres. x forward, y up, z to the cat's right.

# ---- shapes
def ball(p, c, r):
    r = A(r) * np.ones(3)
    q = (p - A(c)) / r
    k = np.linalg.norm(q, axis=-1)
    return k * (k - 1) / np.maximum(np.linalg.norm(q / r, axis=-1), 1e-6)
def limb(p, a, b, ra, rb):
    a, b = A(a), A(b)
    t = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * (b - a), axis=-1) - (ra + (rb - ra) * t)
def join(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)
def cut(a, b, k):
    return -join(-a, b, k)
side = lambda p: np.stack([p[..., 0], p[..., 1], np.abs(p[..., 2])], -1)

curl = [(-0.17, 0.05, 0.03), (-0.2, 0.042, 0.11), (-0.14, 0.038, 0.19), (-0.03, 0.036, 0.225), (0.07, 0.036, 0.205), (0.135, 0.037, 0.165)]
girth = [0.034, 0.037, 0.038, 0.038, 0.036, 0.03]
def tail(p):
    best = np.full(p.shape[:-1], 9.0)
    along = np.zeros_like(best)
    for i in range(len(curl) - 1):
        a, b = A(curl[i]), A(curl[i + 1])
        t = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
        d = np.linalg.norm(p - a - t[..., None] * (b - a), axis=-1) - (girth[i] + (girth[i + 1] - girth[i]) * t)
        along = np.where(d < best, i + t, along)
        best = join(best, d, 0.012) if i else d
    return best, along / (len(curl) - 1)
face = (0.045, 0.487, 0)
def head(p):
    q = side(p)
    d = ball(p, face, (0.104, 0.092, 0.124))
    d = join(d, ball(q, (0.062, 0.452, 0.052), (0.08, 0.052, 0.084)), 0.03)
    ear = limb(q * [1.75, 1, 1], (0.02 * 1.75, 0.53, 0.075), (0.01 * 1.75, 0.622, 0.102), 0.05, 0.009) / 1.3
    ear = cut(ear, limb(q * [1.3, 1, 1], (0.062 * 1.3, 0.548, 0.077), (0.036 * 1.3, 0.612, 0.099), 0.036, 0.004) / 1.15, 0.006)
    d = join(d, ear, 0.014)
    d = join(d, ball(q, (0.137, 0.452, 0.021), (0.032, 0.025, 0.029)), 0.014)
    d = join(d, ball(p, (0.13, 0.43, 0), (0.026, 0.018, 0.024)), 0.012)
    return join(d, ball(p, (0.163, 0.473, 0), (0.012, 0.009, 0.014)), 0.005)
def body(p):
    q = side(p)
    d = ball(p, (-0.055, 0.125, 0), (0.15, 0.135, 0.15))
    d = join(d, limb(p, (-0.045, 0.17, 0), (0.025, 0.335, 0), 0.125, 0.084), 0.05)
    d = join(d, ball(p, (0.07, 0.265, 0), (0.062, 0.1, 0.078)), 0.04)
    d = join(d, limb(p, (0.02, 0.33, 0), (0.035, 0.43, 0), 0.082, 0.078), 0.03)
    d = join(d, ball(q, (0.005, 0.1, 0.118), (0.125, 0.1, 0.055)), 0.022)
    d = join(d, limb(q, (0.03, 0.03, 0.142), (0.13, 0.027, 0.147), 0.034, 0.031), 0.012)
    return join(d, foreleg(q), 0.012)
def foreleg(q):
    leg = limb(q, (0.075, 0.27, 0.062), (0.107, 0.05, 0.047), 0.049, 0.034)
    return join(leg, ball(q, (0.133, 0.03, 0.047), (0.052, 0.033, 0.038)), 0.014)
ring = (0.033, 0.377, 0)
def collar(p):
    q = p - A(ring)
    q = np.stack([q[..., 0], q[..., 1] + 0.16 * q[..., 0], q[..., 2]], -1)
    r = np.hypot(q[..., 0] / 1.02, q[..., 2]) - 0.0865
    return np.hypot(np.maximum(np.abs(r) - 0.003, 0), np.maximum(np.abs(q[..., 1]) - 0.0085, 0)) - 0.003
bell = (0.128, 0.342, 0)
parts = lambda p: [body(p), tail(p)[0], head(p), collar(p), ball(p, bell, 0.0195)]
def whole(p):
    b, t, h, c, g = parts(p)
    return np.minimum(np.minimum(join(join(b, t, 0.01), h, 0.012), c), g)

# ---- mesh
step, lo, hi = 0.003, A([-0.27, -0.02, -0.21]), A([0.22, 0.66, 0.29])
axes = [np.arange(a, b, step) for a, b in zip(lo, hi)]
grid = np.stack(np.meshgrid(*axes, indexing='ij'), -1)
field = np.concatenate([whole(g) for g in np.array_split(grid, 12)]).astype(np.float32)
verts, faces, _, _ = measure.marching_cubes(field, 0, spacing=(step,) * 3)
verts, faces = fast_simplification.simplify((verts + lo).astype(np.float32), faces[:, ::-1].astype(np.int32), target_count=int(os.environ.get('CAT', 6000)))
low = trimesh.Trimesh(verts, faces)
if low.volume < 0: low.invert()

# ---- unwrap: patches that face one way, laid flat and packed on shelves
N = 1024
ways = np.concatenate([np.eye(3), -np.eye(3)])
way = np.argmax(low.face_normals @ ways.T, 1)
near = low.face_adjacency
for _ in range(12):
    votes = 1.2 * (low.face_normals @ ways.T).clip(-0.2)
    for i, j in (near.T, near.T[::-1]):
        np.add.at(votes, (i, way[j]), 0.55)
    way = np.argmax(votes, 1)
same = near[way[near[:, 0]] == way[near[:, 1]]]
patch = trimesh.graph.connected_component_labels(same, len(low.faces))
flat = np.zeros((len(low.faces), 3, 2))
boxes = []
for k in range(patch.max() + 1):
    f = patch == k
    axis = way[f][0] % 3
    q = low.triangles[f][..., [i for i in range(3) if i != axis]]
    q = q - q.reshape(-1, 2).min(0)
    flat[f] = q
    boxes.append((*q.reshape(-1, 2).max(0), k))
boxes.sort(key=lambda b: -b[1])
def pack(scale, gap=5):
    X = Y = gap
    tall, spot = 0, {}
    for w, h, k in boxes:
        w, h = w * scale + gap, h * scale + gap
        if X + w > N: X, Y, tall = gap, Y + tall, 0
        if X + w > N or Y + h > N: return None
        spot[k] = (X, Y)
        X, tall = X + w, max(tall, h)
    return spot
small, big = 100, 6000
while big - small > 5:
    mid = (small + big) / 2
    small, big = (mid, big) if pack(mid) else (small, mid)
spot = pack(small)
uv = (flat * small + A([spot[k] for k in patch])[:, None]) / N
print(patch.max() + 1, 'patches', round(small / 1000, 2), 'pixels per mm')

# ---- where each texel lies on the cat
place, seen = np.zeros((N, N, 3)), np.zeros((N, N), bool)
for corner, tri in zip(uv * N, low.triangles):
    x0, y0 = np.floor(corner.min(0) - 1).astype(int).clip(0, N - 1)
    x1, y1 = np.ceil(corner.max(0) + 1).astype(int).clip(0, N - 1)
    X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
    a, b, c = corner
    det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
    if abs(det) < 1e-9: continue
    px, py = X + 0.5 - a[0], Y + 0.5 - a[1]
    u = (px * (c[1] - a[1]) - py * (c[0] - a[0])) / det
    v = (py * (b[0] - a[0]) - px * (b[1] - a[1])) / det
    ok = (u > -0.02) & (v > -0.02) & (u + v < 1.02)
    place[Y[ok], X[ok]] = tri[0] + u[ok, None] * (tri[1] - tri[0]) + v[ok, None] * (tri[2] - tri[0])
    seen[Y[ok], X[ok]] = True
p = place[seen]
look = lambda a, q: ndimage.map_coordinates(a, ((q - lo) / step).T, order=1, mode='nearest')
slope = np.stack([ndimage.gaussian_filter(g, 0.7) for g in np.gradient(field, step)], 0)
def normal(q):
    n = np.stack([look(g, q) for g in slope], -1)
    return n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)
for _ in range(2):
    p = p - normal(p) * look(field, p)[:, None]
n = normal(p)

# ---- paint
rng = np.random.default_rng(7)
noise_grid = ndimage.gaussian_filter(rng.standard_normal((64, 64, 64)), 1, mode='wrap')
noise_grid /= noise_grid.std()
noise = lambda q, f: ndimage.map_coordinates(noise_grid, (q * f % 64).T, order=1, mode='wrap')
ease = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
ink = lambda c: (A(c) / 255.0) ** 2.2
ginger, rust, cream, blush = ink([240, 140, 52]), ink([176, 74, 28]), ink([246, 238, 228]), ink([238, 150, 134])
x, y, z = p.T
s = np.abs(z)
fur = 0.0045 * noise(p, 260) + 0.006 * noise(p, 70)
b, t, h, c, g = [f(p) if callable(f) else f for f in parts(p)]
part = np.argmin(np.stack([b, t, h, c, g]), 0)
col = np.tile(ginger, (len(p), 1))
def lay(mask, tint):
    global col
    m = np.clip(mask, 0, 1)[:, None]
    col = col * (1 - m) + tint * m
def bars(u, width, taper):
    return ease(0.1, 0.5, np.sin(u) - 1 + 2 * width * taper)

# Body: bars that start at the spine and thin out towards the chest.
back = ease(0.115, -0.06, x + 0.25 * fur)
flank = bars(2 * np.pi * (y + 0.22 * x + fur) / 0.062, 0.62, 0.35 + 0.65 * back)
lay(flank * (part == 0) * ease(0.02, 0.05, y), rust)
arm = ease(0.006, 0.001, foreleg(side(p))) * ease(0.285, 0.235, y) * (part == 0)
lay(arm, ginger)
lay(arm * bars(2 * np.pi * (y + 0.1 * s + fur) / 0.056 + 0.6, 0.56, 1), rust)
# White: the chest, all four paws, the end of the tail.
bib = 1 - np.hypot((y - 0.30) / 0.115, s / (0.046 + 0.16 * np.clip(y - 0.24, 0, 0.12)))
lay(ease(-0.1, 0.1, bib + 8 * fur) * (n[:, 0] > 0.05) * (part == 0), cream)
lay(ease(0.074, 0.066, y + fur) * (x > 0.07) * (s < 0.1) * (part == 0), cream)
lay(ease(0.07, 0.062, y + fur) * (x > 0.03) * (s >= 0.1) * (part == 0), cream)
along = tail(p)[1]
lay((part == 1) * bars(2 * np.pi * (along * 6.2 + 9 * fur), 0.6, 1), rust)
lay((part == 1) * ease(0.86, 0.885, along + 1.5 * fur), cream)

# Head
top = part == 2
hy, front = y - face[1], ease(0.05, 0.075, x)
crown = bars(2 * np.pi * (z + fur) / 0.036 + np.pi / 2, 0.6, ease(0.026, 0.05, hy) * ease(0.085, 0.05, s))
lay(top * crown * (y < 0.585), rust)
cheek = bars(2 * np.pi * (hy - 0.35 * (s - 0.08) + fur) / 0.04 + 1.1, 0.6, ease(0.078, 0.105, s) * ease(0.105, 0.06, x))
lay(top * cheek * (hy < 0.045), rust)
muzzle = np.maximum(1 - np.hypot((y - 0.445) / 0.044, s / 0.077), 1 - np.hypot((y - 0.488) / 0.04, s / 0.017))
lay(top * ease(-0.06, 0.08, muzzle + 7 * fur) * front, cream)
lay(top * ease(0.424, 0.412, y + fur) * ease(0.02, 0.05, x) * ease(0.1, 0.08, s), cream)
# Inside of the ears.
inner = (n[:, 0] > 0.25) * ease(0.558, 0.57, y) * ease(0.052, 0.062, s) * ease(0.617, 0.609, y)
lay(top * inner, blush)

# Unimpressed eyes: a heavy lid that slopes down to the nose.
ez, ey = s - 0.054, y - 0.494
eye = np.hypot(ez / 0.0355, ey / 0.0265) - 1
lid = ey - (0.0085 + 0.30 * ez)
shape = np.maximum(eye * 0.028, lid)
on = top & (x > 0.07)
lay(on * ease(0.0062, 0.0048, shape), ink([38, 22, 18]))
lay(on * ease(0.0006, -0.0006, shape), ink([250, 247, 238]))
iris = np.hypot(ez + 0.002, ey - 0.0005)
inside = ease(0.0006, -0.0006, shape)
lay(on * inside * ease(0.0202, 0.019, iris), ink([28, 84, 36]))
lay(on * inside * ease(0.0182, 0.0165, iris), ink([84, 184, 62]))
lay(on * inside * ease(0.0105, 0.0093, iris), ink([14, 14, 16]))
spark = np.hypot(z - np.sign(z) * 0.054 + 0.0075, ey - 0.0045)
lay(on * inside * ease(0.005, 0.0038, spark), ink([255, 255, 255]))
# Nose and a flat mouth.
lay((x > 0.15) * ease(0.0165, 0.0145, np.abs(z) + 0.9 * np.abs(y - 0.4765)) * (y < 0.483) * top, ink([232, 122, 112]))
line = np.abs(y - (0.4505 - 0.0055 * np.cos(np.clip(s / 0.027, 0, 1) * np.pi) - 0.10 * s))
lay(top * front * ease(0.0026, 0.0012, line) * (s < 0.032), ink([120, 62, 46]))
lay(top * (x > 0.14) * ease(0.0018, 0.0008, np.abs(z)) * (y < 0.468) * (y > 0.445), ink([120, 62, 46]))

lay(part == 3, ink([196, 26, 34]))
lay(part == 4, ink([242, 188, 60]))
lay((part == 4) * (np.abs(y - bell[1] + 0.004) < 0.0022), ink([120, 78, 20]))

# Hair, and the shade where shapes meet.
hair = 1 + 0.045 * noise(p * [1, 0.45, 1], 420) + 0.03 * noise(p, 150)
col *= np.where((part < 3) & ~(on & (shape < 0.006)), hair, 1)[:, None]
shade = np.ones(len(p))
for d in (0.008, 0.018, 0.036, 0.06):
    shade -= 0.30 * np.clip(1 - look(field, p + n * d) / d, 0, 1.2)
col *= (0.42 + 0.58 * np.clip(shade, 0, 1))[:, None] ** [0.85, 1.0, 1.1]
col = np.clip(col, 0, 1) ** (1 / 2.2)

skin = np.zeros((N, N, 3))
skin[seen] = col
full = ndimage.distance_transform_edt(~seen, return_distances=False, return_indices=True)
skin = skin[full[0], full[1]][::-1]
image = Image.fromarray((skin * 255 + 0.5).astype(np.uint8))
image.save(os.path.join(out, 'sculpt.png'))

# One vertex for each corner of a chart.
corners = np.concatenate([low.triangles.reshape(-1, 3), uv.reshape(-1, 2)], 1)
uniq, back = np.unique(np.round(corners, 6), axis=0, return_inverse=True)
mesh = trimesh.Trimesh(uniq[:, :3], back.reshape(-1, 3), process=False, vertex_normals=normal(uniq[:, :3]))
mesh.visual = trimesh.visual.TextureVisuals(uv=uniq[:, 3:], material=trimesh.visual.material.PBRMaterial(baseColorTexture=image, metallicFactor=0, roughnessFactor=1))
mesh.export(os.path.join(out, 'sculpt.glb'), include_normals=True)
print(len(mesh.faces), 'triangles', len(uniq), 'vertices', 'height', round(float(np.ptp(uniq[:, 1])), 3), 'texture used', round(float(seen.mean()), 2))

"""Finished renders in, one folder for the game out: stage.glb and five KTX2.

python pack.py stage     (BASISU names the basisu program)
"""
import os, sys, json, struct, subprocess
import numpy as np, cv2
from scipy.ndimage import gaussian_filter, percentile_filter, zoom
from PIL import Image
import pygltflib as G
import develop as D
from looks import looks

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')) + '/'
CACHE = D.CACHE
EYE = np.array((0, -4.55, 1.6))
LOW = float(os.environ.get('LOW', -14))


def game(p):
    """Blender's axes to the game's."""
    p = np.asarray(p, np.float32)
    return np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1)


def glsl_step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def grid(nx, ny, keep=None):
    i = np.arange((nx - 1) * (ny - 1)).reshape(ny - 1, nx - 1)
    if keep is None:
        keep = np.ones_like(i, bool)
    y, x = np.nonzero(keep)
    a = y * nx + x
    return np.concatenate([np.stack([a, a + nx, a + 1], 1), np.stack([a + 1, a + nx, a + nx + 1], 1)]).astype(np.uint32)


def drop_unused(attrs, idx):
    used, inv = np.unique(idx, return_inverse=True)
    return {k: v[used] for k, v in attrs.items()}, inv.reshape(-1, 3)


# ------------------------------------------------------------------ the parts
def far(name, look):
    """The surroundings: a picture around the eye, pushed out to true depth."""
    rgb, _, mist, dist = D.load(name + '-far', True)
    h, w = dist.shape
    if look.get('haze'):
        c, amount, start, full = look['haze']
        k = glsl_step(start, full, dist) * amount
        k[dist > 900] = 0
        rgb = rgb + (np.array(c, np.float32) - rgb) * k[..., None]
    pic = D.film(rgb, **look['film'])
    # Rows: full sharpness up to 45 degrees, much less straight overhead.
    top, knee = 90.0, 45.0
    lat = lambda row: top - (row + 0.5) / h * (top - LOW)
    H = look.get('far_rows', 1536) * w // 8192
    low_part = int(round(h * (knee - LOW) / (top - LOW)))
    up_part = H - low_part
    if up_part > h - low_part:
        up_part, H = h - low_part, h
    pic = np.concatenate([cv2.resize(pic[:h - low_part], (w, up_part), interpolation=cv2.INTER_AREA), pic[h - low_part:]])
    H = pic.shape[0]

    def v_of(deg):
        d = np.asarray(deg, float)
        return np.where(d >= knee, (top - d) / (top - knee) * up_part, up_part + (knee - d) / (knee - LOW) * low_part) / H
    nu = 145
    lats = np.concatenate([np.linspace(LOW, 24, 22), np.linspace(24, 90, 11)[1:]])
    # Depth: whatever is nearest in each cell counts most. Blurred as 1/d.
    q = 1 / np.clip(np.where(dist > 900, 50, dist), 4, 50)
    small = cv2.resize(q, (nu - 1, 60), interpolation=cv2.INTER_AREA)
    sl = lat((np.arange(60) + 0.5) / 60 * h - 0.5)
    soft = gaussian_filter(small, (1.0, 0.8), mode=('nearest', 'wrap'))
    k = glsl_step(-9, -5, sl)[:, None]
    small = small * (1 - k) + soft * k
    P, S = [], []
    for la in lats:
        row = np.stack([np.interp(-la, -sl, small[:, j]) for j in range(nu - 1)])
        # Vertices sit between two columns of cells.
        row = (np.roll(row, 1) + row) / 2
        row = np.append(row, row[0])
        lon = np.linspace(-np.pi, np.pi, nu)
        d = 1 / row
        c = np.cos(np.radians(la))
        P.append(EYE + np.stack([np.sin(lon) * c, np.cos(lon) * c, np.full(nu, np.sin(np.radians(la)))], 1) * d[:, None])
        # Projective: the picture stays put for the eye however deep the relief.
        u, v = np.linspace(0, 1, nu), v_of(la)
        S.append(np.stack([u * d, v * d, d], 1))
    P, S = np.concatenate(P), np.concatenate(S).astype(np.float32)
    return pic, dict(POSITION=game(P), _st=S), grid(nu, len(lats))


def ground(name, look):
    if os.path.exists(CACHE + name + '-ground-light.npy'):
        light, paint = (np.load(CACHE + name + '-ground-' + k + '.npy').astype(np.float32) for k in ('light', 'paint'))
        rgb = cv2.resize(light, paint.shape[1::-1], interpolation=cv2.INTER_CUBIC) * paint
    else:
        rgb, *_ = D.load(name + '-ground')
    pic = D.film(rgb, **look['film'])
    z = np.load(CACHE + name + '-ground.npz')
    x, y, H = z['x'], z['y'], z['z']
    X, Y = np.meshgrid(x, y)
    P = np.stack([X, Y, H], -1).reshape(-1, 3)
    u, v = (X - x[0]) / (x[-1] - x[0]), (y[-1] - Y) / (y[-1] - y[0])
    rim = np.minimum.reduce([X - x[0], x[-1] - X, Y - y[0], y[-1] - Y])
    edge = glsl_step(0, 1.6, rim)
    return pic, dict(POSITION=game(P), TEXCOORD_0=np.stack([u, v], -1).reshape(-1, 2), _edge=edge.reshape(-1)), grid(len(x), len(y))[:, [0, 2, 1]]


def bleed(rgb, a):
    """Colour under the see-through parts, so that edges do not go dark."""
    out, w = rgb * a[..., None], a.copy()
    acc, wac = out.copy(), w.copy()
    s = 2
    while s < 64:
        acc += cv2.GaussianBlur(out, (0, 0), s) * 1e-2 / s
        wac += cv2.GaussianBlur(w, (0, 0), s) * 1e-2 / s
        s *= 2
    m = (out.sum((0, 1)) / max(w.sum(), 1e-6))
    return np.where(wac[..., None] > 1e-5, acc / np.maximum(wac, 1e-5)[..., None], m).astype(np.float32)


def shelves(sizes, W, H):
    """First fit by height. None if it does not fit."""
    at, x, y, row = [None] * len(sizes), 0, 0, 0
    for i in sorted(range(len(sizes)), key=lambda i: -sizes[i][1]):
        w, h = sizes[i]
        if w > W:
            return None
        if x + w > W:
            x, y, row = 0, y + row, 0
        if y + h > H:
            return None
        at[i] = (x, y)
        x, row = x + w, max(row, h)
    return at


def mid(name, look, size):
    cards = json.load(open(CACHE + name + '-cards.json'))
    pics = []
    for i, c in enumerate(cards):
        rgb, a, *_ = D.load(f'{name}-card{i}')
        a = np.clip(a, 0, 1)
        l, r, b, t = c['box']
        h, w = a.shape
        ys, xs = np.nonzero(a > 0.02)
        x0, x1, y0, y1 = max(0, xs.min() - 2), min(w, xs.max() + 3), max(0, ys.min() - 2), min(h, ys.max() + 3)
        rgb = rgb / np.maximum(a, 1e-3)[..., None]
        if look.get('haze'):
            col, amount, start, full = look['haze']
            rgb = rgb + (np.array(col, np.float32) - rgb) * (glsl_step(start, full, c['depth']) * amount)
        pic = D.film(rgb, **look['film'])[y0:y1, x0:x1]
        c['box'] = [l + (r - l) * x0 / w, l + (r - l) * x1 / w, t - (t - b) * y1 / h, t - (t - b) * y0 / h]
        pics.append((bleed(pic, a[y0:y1, x0:x1]), a[y0:y1, x0:x1]))
    k = 1.0
    while True:
        dims = [(int(np.ceil(a.shape[1] * k)) + 8, int(np.ceil(a.shape[0] * k)) + 8) for _, a in pics]
        at = shelves(dims, *size)
        if at:
            break
        k *= 0.985
    print('  cards at %.2f of their size' % k)
    W, H = size
    rgb, alpha = np.zeros((H, W, 3), np.float32), np.zeros((H, W), np.float32)
    P, U, E, I, n = [], [], [], [], 0
    for i in sorted(range(len(cards)), key=lambda i: -cards[i]['depth']):
        c, (p, a), (x, y), (w, h) = cards[i], pics[i], at[i], dims[i]
        w, h = w - 8, h - 8
        q = cv2.resize(np.dstack([p, a]), (w, h), interpolation=cv2.INTER_AREA)
        # Smaller pictures lose thin twigs. Give the cover back.
        q[..., 3] = np.clip(q[..., 3] * 1.08, 0, 1)
        big = cv2.copyMakeBorder(q[..., :3], 4, 4, 4, 4, cv2.BORDER_REPLICATE)
        rgb[y:y + h + 8, x:x + w + 8] = big
        alpha[y + 4:y + 4 + h, x + 4:x + 4 + w] = q[..., 3]
        l, r, b, t = c['box']
        nx, ny = 9, 13
        keep = np.array([[q[int(h * j / 12):max(int(h * (j + 1) / 12), 1) + 1, int(w * m / 8):int(w * (m + 1) / 8) + 1, 3].max() > 0.02 for m in range(8)] for j in range(12)])
        tx, tz = np.meshgrid(np.linspace(l, r, nx), np.linspace(t, b, ny))
        ca, sa, d = np.cos(c['turn']), np.sin(c['turn']), c['depth']
        pts = EYE + np.stack([(sa + tx * ca), (ca - tx * sa), tz], -1) * d
        uu, vv = np.meshgrid(np.linspace(x + 4, x + 4 + w, nx) / W, np.linspace(y + 4, y + 4 + h, ny) / H)
        up = np.clip((pts[..., 2] - pts[..., 2].min()) / np.ptp(pts[..., 2]), 0, 1)
        sway = 1.0 if 'tree' in c['name'] else c.get('sway', 0.0)
        A, idx = drop_unused(dict(p=pts.reshape(-1, 3), u=np.stack([uu, vv], -1).reshape(-1, 2), e=(up ** 1.6 * sway).reshape(-1)), grid(nx, ny, keep))
        P.append(game(A['p'])); U.append(A['u']); E.append(A['e']); I.append(idx + n)
        n += len(A['p'])
    return np.dstack([rgb, alpha]), dict(POSITION=np.concatenate(P), TEXCOORD_0=np.concatenate(U), _edge=np.concatenate(E)), np.concatenate(I)


def props(name, look):
    rgb, a, *_ = D.load(name + '-props')
    a = (a > 0.5).astype(np.float32)
    rgb = np.where(a[..., None] > 0, rgb, 0)
    soft = np.stack([cv2.bilateralFilter(np.log(rgb[..., c] + 0.01), 5, 0.12, 1.4) for c in range(3)], -1)
    pic = bleed(D.film(np.exp(soft) - 0.01, **look['film']), a)
    z = np.load(CACHE + name + '-props.npz')
    p, uv = game(z['co']), z['uv'].astype(np.float32)
    uv = np.stack([uv[:, 0], 1 - uv[:, 1]], 1)
    key = np.round(np.concatenate([p * 4096, uv * 8192], 1)).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    idx = inv.reshape(-1, 3)
    idx = idx[(idx[:, 0] != idx[:, 1]) & (idx[:, 1] != idx[:, 2]) & (idx[:, 0] != idx[:, 2])]
    return pic, dict(POSITION=p[first], TEXCOORD_0=uv[first]), idx


def glb_image(asset, want='baseColorTexture'):
    raw = open(CACHE + 'src/' + asset + '.glb', 'rb').read()
    n = struct.unpack('<I', raw[12:16])[0]
    j = json.loads(raw[20:20 + n])
    m = j['materials'][0]['pbrMetallicRoughness'][want]['index']
    t = j['textures'][m]
    t = t['source'] if 'source' in t else next(iter(t['extensions'].values()))['source']
    v = j['bufferViews'][j['images'][t]['bufferView']]
    at = 28 + n + v.get('byteOffset', 0)
    return cv2.imdecode(np.frombuffer(raw[at:at + v['byteLength']], np.uint8), cv2.IMREAD_COLOR)


def detail(asset, strength):
    im = cv2.cvtColor(cv2.resize(glb_image(asset), (1024, 1024), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
    big = gaussian_filter(im, 12, mode='wrap')
    d = im / np.maximum(big, 0.02)
    d = 1 + (d - d.mean()) * strength
    return np.repeat(np.clip(d * 0.5, 0, 1)[..., None], 3, -1).astype(np.float32)


# ------------------------------------------------------------------ the files
def write_glb(path, parts):
    g = G.GLTF2(asset=G.Asset(version='2.0', generator='tools/stages'))
    blob = b''
    g.scenes, g.scene = [G.Scene(nodes=list(range(len(parts))))], 0

    def push(a, kind, comp, target, lim=False):
        nonlocal blob
        a = np.ascontiguousarray(a)
        blob += b'\0' * (-len(blob) % 4)
        g.bufferViews.append(G.BufferView(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=target))
        blob += a.tobytes()
        g.accessors.append(G.Accessor(bufferView=len(g.bufferViews) - 1, componentType=comp, count=len(a), type=kind,
                                      **(dict(min=a.min(0).tolist(), max=a.max(0).tolist()) if lim else {})))
        return len(g.accessors) - 1
    for i, (name, attrs, idx) in enumerate(parts):
        at = {}
        for k, v in attrs.items():
            v = np.asarray(v, np.float32)
            at[k] = push(v, {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3'}[1 if v.ndim == 1 else v.shape[1]], 5126, 34962, k == 'POSITION')
        wide = len(attrs['POSITION']) > 65535
        ii = push(idx.reshape(-1).astype(np.uint32 if wide else np.uint16), 'SCALAR', 5125 if wide else 5123, 34963)
        g.meshes.append(G.Mesh(name=name, primitives=[G.Primitive(attributes=G.Attributes(**at), indices=ii)]))
        g.nodes.append(G.Node(name=name, mesh=i))
        print('  %-7s %6d triangles' % (name, len(idx)))
    g.buffers = [G.Buffer(byteLength=len(blob))]
    g.set_binary_blob(blob)
    g.save_binary(path)


def ktx(src, dst, *more):
    exe = os.environ.get('BASISU', 'basisu')
    r = subprocess.run([exe, '-file', src, '-ktx2', '-mipmap', '-mip_fast', '-ktx2_zstandard_level', '18', '-output_file', dst, *more], capture_output=True, text=True)
    if r.returncode or not os.path.exists(dst):
        sys.exit(r.stdout[-2000:] + r.stderr[-2000:])
    print('  %-12s %5.1f MB' % (os.path.basename(dst), os.path.getsize(dst) / 1e6))


def top_of(name, x, y):
    """How high the props reach at (x, y): where the umpire can sit."""
    a, b, c = np.load(CACHE + name + '-props.npz')['co'].astype(np.float64).reshape(-1, 3, 3).transpose(1, 0, 2)
    d = (b[:, 1] - c[:, 1]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 1] - c[:, 1])
    d[np.abs(d) < 1e-12] = np.inf
    u = ((b[:, 1] - c[:, 1]) * (x - c[:, 0]) + (c[:, 0] - b[:, 0]) * (y - c[:, 1])) / d
    v = ((c[:, 1] - a[:, 1]) * (x - c[:, 0]) + (a[:, 0] - c[:, 0]) * (y - c[:, 1])) / d
    on = np.isfinite(d) & (u >= 0) & (v >= 0) & (u + v <= 1)
    return float((u * a[:, 2] + v * b[:, 2] + (1 - u - v) * c[:, 2])[on].max())


def make(job):
    """One part: its picture compressed, its shape handed back."""
    name, k = job
    look = looks[name]
    v = {'far': lambda: far(name, look), 'ground': lambda: ground(name, look), 'props': lambda: props(name, look),
         'mid': lambda: mid(name, look, look.get('atlas', (4096, 4096))), 'detail': lambda: (detail(*look['detail']),)}[k]()
    p = v[0]
    h, w = (n // 4 * 4 for n in p.shape[:2])
    png = CACHE + f'pack/{name}-{k}.png'
    D.save(png, p[:h, :w, :3], p[:h, :w, 3] if p.shape[2] == 4 else None, compress_level=1)
    ktx(png, ROOT + f'assets/stages/{name}/{k}.ktx2', '-uastc', '-uastc_level', '1', '-uastc_rdo_l', str(look.get('rdo', 1.5)), '-max_threads', '8',
        *(['-linear'] if k == 'detail' else []))
    return k, v[1:]


if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    name = sys.argv[1]
    os.makedirs(ROOT + 'assets/stages/' + name, exist_ok=True)
    os.makedirs(CACHE + 'pack', exist_ok=True)
    with ProcessPoolExecutor(5) as pool:
        made = dict(pool.map(make, [(name, k) for k in ('far', 'ground', 'mid', 'props', 'detail')]))
    write_glb(ROOT + f'assets/stages/{name}/stage.glb', [(k, *made[k]) for k in ('far', 'ground', 'mid', 'props')])
    if 'perch' in looks[name]:
        print('  the perch is %.3f m high' % top_of(name, *looks[name]['perch']))

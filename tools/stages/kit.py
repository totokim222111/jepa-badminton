"""Shared by every outdoor stage. Runs inside Blender (5.2).

A stage is built at full quality from scans, lit by one sun and sky, and then
turned into a few pictures and light meshes that a Quest 2 can draw:

  far     everything beyond the clearing, seen from the player's eye, 360 degrees
  mid     trees and buildings at 7 to 25 m, one picture each, at true distance
  ground  the clearing from above, with every shadow already in it
  props   things the player can walk around, baked into one atlas

Blender axes: x right, y away from the player, z up. The game has z towards the
player, so a point (x, y, z) here is (x, z, -y) there.
"""
import bpy, math, os, random, sys, json
import numpy as np
from mathutils import Vector, Matrix, Euler, noise

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')).replace('\\', '/') + '/'
CACHE = ROOT + '.cache/stages/'
SRC = CACHE + 'src/'
EYE = Vector((0, -4.55, 1.6))
pi = math.pi


def reset(seed=7):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(seed)
    _parts.clear()
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    c = s.cycles
    c.device = 'GPU'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'OPTIX'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'OPTIX'
    c.use_denoising = True
    c.denoiser = 'OPENIMAGEDENOISE'
    c.max_bounces = 6
    c.diffuse_bounces = 3
    c.glossy_bounces = 2
    c.transmission_bounces = 4
    c.transparent_max_bounces = 24
    c.caustics_reflective = c.caustics_refractive = False
    c.sample_clamp_indirect = 6
    s.render.use_persistent_data = True
    s.view_settings.view_transform = 'Standard'
    s.unit_settings.system = 'METRIC'
    for k in ('far', 'mid', 'near', 'ground', 'source'):
        col = bpy.data.collections.new(k)
        s.collection.children.link(col)
    bpy.data.collections['source'].hide_render = True
    return s


# ---------------------------------------------------------------- scans
_parts = {}


def leafy(mat):
    """Leaves let the sun through. The scans do not say so."""
    if not mat or not mat.use_nodes or mat.get('leafy'):
        return
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not bsdf or not bsdf.inputs['Alpha'].is_linked:
        return
    mat['leafy'] = 1
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    col = bsdf.inputs['Base Color'].links[0].from_socket if bsdf.inputs['Base Color'].is_linked else None
    alpha = bsdf.inputs['Alpha'].links[0].from_socket
    trans = nt.nodes.new('ShaderNodeBsdfTranslucent')
    warm = nt.nodes.new('ShaderNodeMix')
    warm.data_type = 'RGBA'
    warm.blend_type = 'MULTIPLY'
    warm.inputs[0].default_value = 1
    if col:
        nt.links.new(col, warm.inputs[6])
    warm.inputs[7].default_value = (1.5, 1.65, 0.7, 1)
    nt.links.new(warm.outputs[2], trans.inputs['Color'])
    clear = nt.nodes.new('ShaderNodeBsdfTransparent')
    cut = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(alpha, cut.inputs[0])
    nt.links.new(clear.outputs[0], cut.inputs[1])
    nt.links.new(trans.outputs[0], cut.inputs[2])
    mix = nt.nodes.new('ShaderNodeMixShader')
    mix.inputs[0].default_value = 0.42
    nt.links.new(bsdf.outputs[0], mix.inputs[1])
    nt.links.new(cut.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])


def tint(mat, rgb, sat=1.0, val=1.0):
    """Multiply a scan's colour, for instance to turn leaves to autumn."""
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    sock = bsdf.inputs['Base Color']
    hsv = nt.nodes.new('ShaderNodeHueSaturation')
    hsv.inputs['Saturation'].default_value = sat
    hsv.inputs['Value'].default_value = val
    mul = nt.nodes.new('ShaderNodeMix')
    mul.data_type = 'RGBA'
    mul.blend_type = 'MULTIPLY'
    mul.inputs[0].default_value = 1
    mul.inputs[7].default_value = (*rgb, 1)
    if sock.is_linked:
        src = sock.links[0].from_socket
        users = [l.to_socket for l in src.links]
        nt.links.new(src, hsv.inputs['Color'])
        nt.links.new(hsv.outputs[0], mul.inputs[6])
        for u in users:
            if u.node != hsv:
                nt.links.new(mul.outputs[2], u)
    else:
        sock.default_value = [a * b * val for a, b in zip(sock.default_value[:3], rgb)] + [1]


def parts(asset, keep=None):
    """The meshes of one scan, each standing on its own origin."""
    if asset not in _parts:
        before = set(bpy.data.objects)
        path = next(SRC + p + asset + '.glb' for p in ('', 'ph_model_', 'kr_culture_', 'kr_dgk_') if os.path.exists(SRC + p + asset + '.glb'))
        bpy.ops.import_scene.gltf(filepath=path)
        new = [o for o in bpy.data.objects if o not in before]
        out = {}
        for o in new:
            if o.type != 'MESH':
                continue
            m = o.data.copy() if o.data.users > 1 else o.data
            m.transform(o.matrix_world)
            co = np.empty(len(m.vertices) * 3, np.float32)
            m.vertices.foreach_get('co', co)
            co = co.reshape(-1, 3)
            lo, hi = co.min(0), co.max(0)
            c = (lo + hi) / 2
            m.transform(Matrix.Translation((-c[0], -c[1], -lo[2])))
            m['size'] = [float(v) for v in hi - lo]
            for s in m.materials:
                leafy(s)
            out[o.name] = m
        for o in new:
            bpy.data.objects.remove(o)
        _parts[asset] = out
    d = _parts[asset]
    if keep is None:
        return list(d.values())
    if isinstance(keep, str):
        return [m for n, m in d.items() if keep in n]
    return [d[k] for k in keep]


def thicken(mesh, word, k):
    """The web copies of the big trees lost most of their twigs. Growing the
    ones that are left gives the crown its weight back."""
    m = mesh.copy()
    slot = [i for i, s in enumerate(m.materials) if word in s.name]
    n, nv = len(m.polygons), len(m.vertices)
    mi, ls = np.empty(n, np.int32), np.empty(n, np.int32)
    m.polygons.foreach_get('material_index', mi)
    m.polygons.foreach_get('loop_start', ls)
    lv = np.empty(len(m.loops), np.int32)
    m.loops.foreach_get('vertex_index', lv)
    f = np.stack([lv[ls], lv[ls + 1], lv[ls + 2]], 1)[np.isin(mi, slot)]
    lab = np.arange(nv)
    for _ in range(60):
        old = lab.copy()
        low = lab[f].min(1)
        for c in range(3):
            np.minimum.at(lab, f[:, c], low)
        if (old == lab).all():
            break
    co = np.empty(nv * 3, np.float32)
    m.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    used = np.unique(f)
    l = lab[used]
    cnt = np.bincount(l, minlength=nv)[l][:, None]
    mid = np.stack([np.bincount(l, co[used, c], nv)[l] for c in range(3)], 1) / cnt
    co[used] = mid + (co[used] - mid) * k
    m.vertices.foreach_set('co', co.ravel())
    m.update()
    return m


def patch(meshes, n, radius, seed=1, scale=(0.7, 1.4), lean=0.35):
    """Many small things joined into one, to be scattered as a unit."""
    r = random.Random(seed)
    V, F, M, mats = [], [], [], []
    for _ in range(n):
        a = r.choice(meshes)
        if a.materials[0] not in mats:
            mats.append(a.materials[0])
        q, d = r.random() * 2 * pi, radius * math.sqrt(r.random())
        w = Matrix.Translation((d * math.cos(q), d * math.sin(q), r.random() * 0.02)) @ Euler((r.gauss(0, lean), r.gauss(0, lean), r.random() * 6.28)).to_matrix().to_4x4() @ Matrix.Scale(r.uniform(*scale), 4)
        b = len(V)
        V += [tuple(w @ v.co) for v in a.vertices]
        F += [tuple(b + i for i in p.vertices) for p in a.polygons]
        M += [mats.index(a.materials[0])] * len(a.polygons)
    m = bpy.data.meshes.new('patch')
    m.from_pydata(V, [], F)
    for k in mats:
        m.materials.append(k)
    m.polygons.foreach_set('material_index', M)
    m.update()
    return m


def whole(asset, keep=None):
    """All parts of one scan as a single mesh, standing on the origin."""
    key = asset + '|whole|' + str(keep)
    if key not in _parts:
        path = next(SRC + p + asset + '.glb' for p in ('', 'ph_model_', 'kr_culture_', 'kr_dgk_') if os.path.exists(SRC + p + asset + '.glb'))
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=path)
        new = [o for o in bpy.data.objects if o not in before]
        ms = [o for o in new if o.type == 'MESH' and (not keep or keep in o.name)]
        bpy.ops.object.select_all(action='DESELECT')
        for o in ms:
            o.data.transform(o.matrix_world)
            w = o.matrix_world.copy()
            o.parent = None
            o.matrix_world = Matrix()
            o.select_set(True)
        bpy.context.view_layer.objects.active = ms[0]
        if len(ms) > 1:
            bpy.ops.object.join()
        m = bpy.context.view_layer.objects.active.data
        co = np.empty(len(m.vertices) * 3, np.float32)
        m.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        lo, hi = co.min(0), co.max(0)
        c = (lo + hi) / 2
        m.transform(Matrix.Translation((-c[0], -c[1], -lo[2])))
        m['size'] = [float(v) for v in hi - lo]
        for s in m.materials:
            leafy(s)
        m.use_fake_user = True
        for o in new:
            try:
                bpy.data.objects.remove(o)
            except ReferenceError:
                pass
        _parts[key] = {'': m}
    return _parts[key]['']


def put(mesh, x, y, z=0.0, turn=0.0, scale=1.0, layer='far', lean=(0, 0), name=None):
    o = bpy.data.objects.new(name or mesh.name, mesh)
    o.location = (x, y, z)
    o.rotation_euler = (lean[0], lean[1], turn)
    o.scale = (scale,) * 3 if isinstance(scale, (int, float)) else scale
    bpy.data.collections[layer].objects.link(o)
    return o


# ---------------------------------------------------------------- materials
def image_of(asset, kind='Base Color'):
    """The picture behind one channel of a material scan."""
    m = parts(asset)[0].materials[0]
    bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    sock = bsdf.inputs[kind]
    seen = [sock.links[0].from_node] if sock.is_linked else []
    while seen:
        n = seen.pop()
        if n.type == 'TEX_IMAGE':
            return n.image
        for i in n.inputs:
            if i.is_linked:
                seen.append(i.links[0].from_node)


def plain(name, rgb, rough=0.7, metal=0.0, emit=None, power=1.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF'] if 'Principled BSDF' in m.node_tree.nodes else next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = power
    return m


def hexc(h):
    h = h.lstrip('#')
    v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in v)


def surface(name, asset, metres=2.0, rgb=(1, 1, 1), sat=1.0, val=1.0, bump=0.6, dirt=0.35, rough=None):
    """A tiled scan laid out in world metres, with large soft stains over it."""
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    b = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    geo = N.new('ShaderNodeNewGeometry')
    sc = N.new('ShaderNodeVectorMath')
    sc.operation = 'SCALE'
    sc.inputs[3].default_value = 1 / metres
    L.new(geo.outputs['Position'], sc.inputs[0])

    def tex(img, noncolor=False):
        t = N.new('ShaderNodeTexImage')
        t.image = img
        t.projection = 'BOX'
        t.projection_blend = 0.25
        L.new(sc.outputs[0], t.inputs[0])
        return t
    col = tex(image_of(asset))
    hsv = N.new('ShaderNodeHueSaturation')
    hsv.inputs['Saturation'].default_value = sat
    hsv.inputs['Value'].default_value = val
    L.new(col.outputs[0], hsv.inputs['Color'])
    mul = N.new('ShaderNodeMix')
    mul.data_type, mul.blend_type = 'RGBA', 'MULTIPLY'
    mul.inputs[0].default_value = 1
    mul.inputs[7].default_value = (*rgb, 1)
    L.new(hsv.outputs[0], mul.inputs[6])
    # Stains a few metres across, and finer ones, hide the tiling.
    n1 = N.new('ShaderNodeTexNoise')
    n1.inputs['Scale'].default_value = 0.23
    n1.inputs['Detail'].default_value = 6
    L.new(geo.outputs['Position'], n1.inputs['Vector'])
    ramp = N.new('ShaderNodeMapRange')
    ramp.inputs['From Min'].default_value = 0.3
    ramp.inputs['From Max'].default_value = 0.7
    ramp.inputs['To Min'].default_value = 1 - dirt
    ramp.inputs['To Max'].default_value = 1 + dirt * 0.35
    L.new(n1.outputs[0], ramp.inputs['Value'])
    st = N.new('ShaderNodeVectorMath')
    st.operation = 'SCALE'
    L.new(mul.outputs[2], st.inputs[0])
    L.new(ramp.outputs[0], st.inputs[3])
    L.new(st.outputs[0], b.inputs['Base Color'])
    # The relief comes from the picture itself. Enough at this distance.
    bw = N.new('ShaderNodeRGBToBW')
    L.new(col.outputs[0], bw.inputs[0])
    bm = N.new('ShaderNodeBump')
    bm.inputs['Strength'].default_value = bump
    bm.inputs['Distance'].default_value = 0.02 * metres
    L.new(bw.outputs[0], bm.inputs['Height'])
    L.new(bm.outputs[0], b.inputs['Normal'])
    b.inputs['Roughness'].default_value = 0.9 if rough is None else rough
    return m


def recolour(mesh, mat):
    mesh.materials.clear()
    mesh.materials.append(mat)
    return mesh


# ---------------------------------------------------------------- shapes
def add(name, verts, faces, mat, layer='near', smooth=False, uvs=None):
    m = bpy.data.meshes.new(name)
    m.from_pydata([tuple(v) for v in verts], [], faces)
    m.validate()
    if mat:
        m.materials.append(mat)
    if uvs:
        uv = m.uv_layers.new(name='UVMap')
        for i, l in enumerate(m.loops):
            uv.data[i].uv = uvs[l.vertex_index]
    if smooth:
        m.shade_smooth()
    o = bpy.data.objects.new(name, m)
    bpy.data.collections[layer].objects.link(o)
    return o


def box(x, y, z, w, d, h, mat, layer='near', turn=0.0, name='box', lean=(0, 0), bevel=0.0):
    """Centred on x, y and standing on z."""
    v = [(sx * w / 2, sy * d / 2, sz * h) for sz in (0, 1) for sy in (-1, 1) for sx in (-1, 1)]
    f = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
    o = add(name, v, f, mat, layer)
    o.location = (x, y, z)
    o.rotation_euler = (lean[0], lean[1], turn)
    if bevel:
        b = o.modifiers.new('b', 'BEVEL')
        b.width = bevel
        b.segments = 1
    return o


def tube(points, r, mat, layer='near', sides=8, name='tube', caps=True, closed=False):
    """A pipe along a list of points."""
    P = [Vector(p) for p in points]
    n = len(P)
    V, F = [], []
    prev = None
    for i, p in enumerate(P):
        a = P[(i - 1) % n] if closed or i else p
        b = P[(i + 1) % n] if closed or i < n - 1 else p
        t = (b - a).normalized()
        if prev is None:
            prev = t.orthogonal().normalized()
        u = (prev - t * prev.dot(t)).normalized()
        prev = u
        w = t.cross(u)
        rr = r[i] if isinstance(r, (list, tuple)) else r
        for k in range(sides):
            q = 2 * pi * k / sides
            V.append(p + u * math.cos(q) * rr + w * math.sin(q) * rr)
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        for k in range(sides):
            l = (k + 1) % sides
            F.append((i * sides + k, i * sides + l, j * sides + l, j * sides + k))
    if caps and not closed:
        F.append(tuple(range(sides))[::-1])
        F.append(tuple((n - 1) * sides + k for k in range(sides)))
    return add(name, V, F, mat, layer, smooth=sides > 5)


def sheet(corners, mat, layer='near', name='sheet', nx=1, ny=1, bend=None):
    """A quad from four corners (bottom left, bottom right, top right, top left)
    with the whole picture on it. `bend(u, v)` moves points, for cloth."""
    a, b, c, d = [Vector(p) for p in corners]
    V, UV, F = [], [], []
    for j in range(ny + 1):
        for i in range(nx + 1):
            u, v = i / nx, j / ny
            p = (a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v
            if bend:
                p = p + Vector(bend(u, v))
            V.append(p)
            UV.append((u, v))
    for j in range(ny):
        for i in range(nx):
            k = j * (nx + 1) + i
            F.append((k, k + 1, k + nx + 2, k + nx + 1))
    return add(name, V, F, mat, layer, uvs=UV, smooth=nx + ny > 2)


def picture(name, path, rough=0.8, emit=0.0, alpha=False):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = bpy.data.images.load(path, check_existing=True)
    nt.links.new(t.outputs[0], b.inputs['Base Color'])
    if emit:
        nt.links.new(t.outputs[0], b.inputs['Emission Color'])
        b.inputs['Emission Strength'].default_value = emit
    if alpha:
        nt.links.new(t.outputs[1], b.inputs['Alpha'])
    b.inputs['Roughness'].default_value = rough
    return m


def terrain(height, mat, half=(90, 100), step=1.0, layer='ground', name='terrain', centre=(0, 10)):
    """A height field. Cells are small near the court and grow outwards."""
    def axis(h):
        out, x, s = [0.0], 0.0, step
        while x < h:
            if x > 26:
                s *= 1.09
            x += s
            out.append(min(x, h))
        return [-v for v in out[:0:-1]] + out
    xs, ys = axis(half[0]), axis(half[1])
    V = [(x + centre[0], y + centre[1], height(x + centre[0], y + centre[1])) for y in ys for x in xs]
    w = len(xs)
    F = [(j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i) for j in range(len(ys) - 1) for i in range(w - 1)]
    return add(name, V, F, mat, layer, smooth=True)


def scatter(n, meshes, where, height, layer='far', scale=(0.8, 1.2), seed=1, gap=0.0, lean=0.05, sink=0.0, taken=None):
    """Drop `n` copies where `where(x, y)` allows. Returns their places."""
    r = random.Random(seed)
    got = [] if taken is None else taken
    done, tries = 0, 0
    while done < n and tries < n * 60:
        tries += 1
        p = where(r)
        if p is None:
            continue
        x, y = p
        if gap and any((x - a) ** 2 + (y - b) ** 2 < gap * gap for a, b in got):
            continue
        got.append((x, y))
        put(r.choice(meshes), x, y, height(x, y) - sink, r.random() * 2 * pi, r.uniform(*scale), layer,
            (r.gauss(0, lean), r.gauss(0, lean)))
        done += 1
    return got


# ---------------------------------------------------------------- light
def sky(sun_height, sun_turn, strength=1.0, sun=1.0, size=0.545, dust=1.0, tint=(1, 1, 1), clouds=0.0, cloud_seed=0.0, cloud_col=(1, 1, 1), seen=(1, 1, 1)):
    """`sun_turn` in degrees: 0 is straight ahead of the player, 90 to the right.
    `seen` tones the sky down for the eye only. A white shuttle must stand out."""
    s = bpy.context.scene
    w = bpy.data.worlds.new('sky')
    s.world = w
    w.use_nodes = True
    nt = w.node_tree
    N, L = nt.nodes, nt.links
    bg = next(n for n in N if n.type == 'BACKGROUND')
    t = N.new('ShaderNodeTexSky')
    kinds = [e.identifier for e in t.bl_rna.properties['sky_type'].enum_items]
    t.sky_type = 'MULTIPLE_SCATTERING' if 'MULTIPLE_SCATTERING' in kinds else 'NISHITA'
    t.sun_disc = False
    t.sun_elevation = math.radians(sun_height)
    t.sun_rotation = math.radians(sun_turn)
    for k in ('aerosol_density', 'dust_density'):
        if hasattr(t, k):
            setattr(t, k, dust)
    mul = N.new('ShaderNodeMix')
    mul.data_type, mul.blend_type = 'RGBA', 'MULTIPLY'
    mul.inputs[0].default_value = 1
    mul.inputs[7].default_value = (*tint, 1)
    L.new(t.outputs[0], mul.inputs[6])
    last = mul.outputs[2]
    if clouds:
        co = N.new('ShaderNodeTexCoord')
        sep = N.new('ShaderNodeSeparateXYZ')
        L.new(co.outputs['Generated'], sep.inputs[0])
        # Project the view onto a flat layer high up, so clouds shrink towards the horizon.
        dz = N.new('ShaderNodeMath')
        dz.operation = 'ADD'
        dz.inputs[1].default_value = 0.12
        L.new(sep.outputs[2], dz.inputs[0])
        div = N.new('ShaderNodeVectorMath')
        div.operation = 'DIVIDE'
        cz = N.new('ShaderNodeCombineXYZ')
        for i in range(3):
            L.new(dz.outputs[0], cz.inputs[i])
        L.new(co.outputs['Generated'], div.inputs[0])
        L.new(cz.outputs[0], div.inputs[1])
        off = N.new('ShaderNodeVectorMath')
        off.operation = 'ADD'
        off.inputs[1].default_value = (cloud_seed, cloud_seed * 0.7, 0)
        L.new(div.outputs[0], off.inputs[0])
        n1 = N.new('ShaderNodeTexNoise')
        n1.inputs['Scale'].default_value = 0.85
        n1.inputs['Detail'].default_value = 9
        n1.inputs['Roughness'].default_value = 0.58
        n1.inputs['Distortion'].default_value = 0.25
        L.new(off.outputs[0], n1.inputs['Vector'])
        r = N.new('ShaderNodeMapRange')
        r.interpolation_type = 'SMOOTHSTEP'
        r.inputs['From Min'].default_value = 0.62 - 0.22 * clouds
        r.inputs['From Max'].default_value = 0.86 - 0.18 * clouds
        L.new(n1.outputs[0], r.inputs['Value'])
        fade = N.new('ShaderNodeMapRange')
        fade.inputs['From Min'].default_value = 0.0
        fade.inputs['From Max'].default_value = 0.22
        L.new(sep.outputs[2], fade.inputs['Value'])
        f = N.new('ShaderNodeMath')
        f.operation = 'MULTIPLY'
        L.new(r.outputs[0], f.inputs[0])
        L.new(fade.outputs[0], f.inputs[1])
        cm = N.new('ShaderNodeMix')
        cm.data_type = 'RGBA'
        L.new(f.outputs[0], cm.inputs[0])
        L.new(last, cm.inputs[6])
        cm.inputs[7].default_value = (*cloud_col, 1)
        last = cm.outputs[2]
    path = N.new('ShaderNodeLightPath')
    deep = N.new('ShaderNodeMix')
    deep.data_type, deep.blend_type = 'RGBA', 'MULTIPLY'
    deep.inputs[7].default_value = (*seen, 1)
    L.new(path.outputs['Is Camera Ray'], deep.inputs[0])
    L.new(last, deep.inputs[6])
    last = deep.outputs[2]
    L.new(last, bg.inputs['Color'])
    bg.inputs['Strength'].default_value = strength
    if sun:
        d = bpy.data.lights.new('sun', 'SUN')
        d.angle = math.radians(size)
        d.energy = sun
        o = bpy.data.objects.new('sun', d)
        a, e = math.radians(sun_turn), math.radians(sun_height)
        to = Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)))
        o.rotation_euler = to.to_track_quat('Z', 'Y').to_euler()
        s.collection.objects.link(o)
        return d
    return None


def lamp(kind, at, power, rgb=(1, 1, 1), size=0.1, aim=None, spread=None):
    d = bpy.data.lights.new(kind, kind)
    d.energy = power
    d.color = rgb
    if kind == 'AREA':
        d.size = size
    else:
        d.shadow_soft_size = size
    if spread and kind == 'SPOT':
        d.spot_size = math.radians(spread)
        d.spot_blend = 0.6
    o = bpy.data.objects.new(kind, d)
    o.location = at
    if aim:
        o.rotation_euler = (Vector(at) - Vector(aim)).to_track_quat('Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)
    return o


# ---------------------------------------------------------------- pictures
def show_only(names):
    """Everything still casts shadows and bounces light. Only these are seen."""
    for k in ('far', 'mid', 'near', 'ground'):
        for o in bpy.data.collections[k].objects:
            o.visible_camera = k in names


def _render(path, w, h, samples, passes=()):
    s = bpy.context.scene
    s.render.resolution_x, s.render.resolution_y = w, h
    s.render.resolution_percentage = 100
    s.cycles.samples = samples
    s.cycles.adaptive_threshold = 0.02
    v = s.view_layers[0]
    v.use_pass_mist = 'mist' in passes
    v.use_pass_z = 'depth' in passes
    v.use_pass_diffuse_color = 'colour' in passes
    im = s.render.image_settings
    if hasattr(im, 'media_type'):
        im.media_type = 'MULTI_LAYER_IMAGE'
    im.file_format = 'OPEN_EXR_MULTILAYER'
    im.color_depth = '16'
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return path


def read(path):
    """Linear RGBA and the mist, top row first."""
    import OpenImageIO as oiio
    f = oiio.ImageInput.open(path)
    out, k = {}, 0
    while f.seek_subimage(k, 0):
        sp = f.spec()
        px = f.read_image(k, 0, 0, sp.nchannels, 'float')
        for i, n in enumerate(sp.channelnames):
            full = (sp.getattribute('name') or '') + '.' + n
            for key in ('Combined.R', 'Combined.G', 'Combined.B', 'Combined.A', 'Mist', 'Depth'):
                if key in full or key in n:
                    out[key] = px[:, :, i]
        k += 1
    f.close()
    rgba = np.stack([out['Combined.' + c] for c in 'RGBA'], -1)
    return rgba, out.get('Mist'), next((v for k, v in out.items() if 'Depth' in k), None)


def paint(path):
    """The bare surface colour that a render was asked to keep."""
    import OpenImageIO as oiio
    f = oiio.ImageInput.open(path)
    out, k = {}, 0
    while f.seek_subimage(k, 0):
        sp = f.spec()
        px = f.read_image(k, 0, 0, sp.nchannels, 'float')
        for i, n in enumerate(sp.channelnames):
            full = (sp.getattribute('name') or '') + '.' + n
            if 'DiffCol' in full or 'Diffuse Color' in full:
                out[n[-1]] = px[:, :, i]
        k += 1
    f.close()
    return np.stack([out[c] for c in 'RGB'], -1)


def camera(kind='PERSP'):
    s = bpy.context.scene
    c = bpy.data.cameras.new('eye')
    c.type = kind
    c.clip_start, c.clip_end = 0.05, 2000
    o = bpy.data.objects.new('eye', c)
    o.location = EYE
    c.sensor_fit = 'HORIZONTAL'
    s.collection.objects.link(o)
    s.camera = o
    return o


LOW = -14.0


def panorama(name, width, samples, mist=(20, 260), low=LOW, high=90.0):
    """The full circle around the player's eye, from `low` to `high` degrees."""
    s = bpy.context.scene
    o = camera('PANO')
    c = o.data
    host = c if hasattr(c, 'panorama_type') else c.cycles
    host.panorama_type = 'EQUIRECTANGULAR'
    host.latitude_min, host.latitude_max = math.radians(low), math.radians(high)
    host.longitude_min, host.longitude_max = -pi, pi
    o.rotation_euler = (pi / 2, 0, 0)
    s.world.mist_settings.start = mist[0]
    s.world.mist_settings.depth = mist[1]
    s.world.mist_settings.falloff = 'LINEAR'
    s.render.film_transparent = False
    return _render(CACHE + name + '.exr', width, width // 4, samples, ('mist', 'depth'))


def view(name, w, h, samples, fov=78, turn=0.0, pitch=0.0, at=None):
    """An ordinary picture, for looking at the scene while it is being made."""
    s = bpy.context.scene
    o = camera()
    o.data.angle = math.radians(fov)
    if at:
        o.location = at
    o.rotation_euler = Euler((pi / 2 + math.radians(pitch), 0, -math.radians(turn)), 'XYZ')
    s.render.film_transparent = False
    return _render(CACHE + name + '.exr', w, h, samples, ('mist', 'depth'))


def keep(name):
    """Hand a render to develop.py, which has the film curve."""
    rgba, *more = read(CACHE + name + '.exr')
    a = np.concatenate([rgba] + [np.zeros_like(rgba[..., :1]) if m is None else np.minimum(m, 9999)[..., None] for m in more], -1)
    np.save(CACHE + name + '.npy', a.astype(np.float16))
    os.remove(CACHE + name + '.exr')

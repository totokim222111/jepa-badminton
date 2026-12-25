"""Things that stand around neighbourhood courts, from tubes and boxes."""
import sys
from kit import *

SIGN = CACHE + 'signs/'


def posts(steel, weight, half=3.057, h=1.55):
    """Net posts on weighted feet."""
    for s in (-1, 1):
        tube([(half * s, 0, 0.03), (half * s, 0, h)], 0.024, steel, 'near', 8, 'post')
        box((half + 0.22) * s, 0, 0, 0.62, 0.34, 0.035, steel, 'near')
        tube([(half * s, 0, 0.62), ((half + 0.45) * s, 0, 0.03)], 0.012, steel, 'near', 5)
        box((half + 0.36) * s, 0, 0.035, 0.34, 0.42, 0.15, weight, 'near', bevel=0.04)


def turned(x, y, t):
    c, s = math.cos(t), math.sin(t)
    return lambda a, b, z: (x + a * c - b * s, y + a * s + b * c, z)


def waist(x, y, t, a, b, rubber):
    """허리돌리기: three turning plates around a post with a ring to hold."""
    p = turned(x, y, t)
    tube([p(0, 0, 0), p(0, 0, 1.42)], 0.055, a, 'near', 10)
    n = 18
    tube([p(0.42 * math.cos(2 * pi * i / n), 0.42 * math.sin(2 * pi * i / n), 1.28) for i in range(n)], 0.02, b, 'near', 6, closed=True)
    for i in range(3):
        q = 2 * pi * i / 3 + 0.4
        tube([p(0, 0, 1.28), p(0.42 * math.cos(q), 0.42 * math.sin(q), 1.28)], 0.016, b, 'near', 6)
        cx, cy = 0.72 * math.cos(q), 0.72 * math.sin(q)
        tube([p(cx, cy, 0.05), p(cx, cy, 0.14)], 0.05, a, 'near', 8)
        tube([p(cx, cy, 0.14), p(cx, cy, 0.18)], 0.23, b, 'near', 16)
        tube([p(cx, cy, 0.18), p(cx, cy, 0.187)], 0.2, rubber, 'near', 16)
        tube([p(0, 0, 0.07), p(cx, cy, 0.07)], 0.028, a, 'near', 6)


def walker(x, y, t, a, b, rubber):
    """공중걷기: two swinging legs under a frame."""
    p = turned(x, y, t)
    for s in (-1, 1):
        tube([p(0.52 * s, -0.5, 0), p(0.52 * s, -0.12, 1.02), p(0.52 * s, 0.0, 1.32), p(0.52 * s, 0.12, 1.02), p(0.52 * s, 0.5, 0)], 0.032, a, 'near', 8)
    tube([p(-0.52, 0, 1.05), p(0.52, 0, 1.05)], 0.032, a, 'near', 8)
    tube([p(-0.52, 0, 1.32), p(0.52, 0, 1.32)], 0.024, b, 'near', 8)
    for s, d in ((-1, 0.26), (1, -0.22)):
        tube([p(0.2 * s, 0, 1.05), p(0.2 * s, d, 0.24)], 0.024, b, 'near', 6)
        box(*p(0.2 * s, d, 0.2), 0.16, 0.36, 0.035, rubber, 'near', t)


def bars(x, y, t, a, steel):
    """철봉, a low one and a high one."""
    p = turned(x, y, t)
    for u, h in ((-1.35, 1.55), (0, 2.15), (1.35, 2.15)):
        tube([p(u, 0, 0), p(u, 0, h)], 0.045, a, 'near', 8)
    tube([p(-1.35, 0, 1.48), p(0, 0, 1.48)], 0.017, steel, 'near', 7)
    tube([p(0, 0, 2.08), p(1.35, 0, 2.08)], 0.017, steel, 'near', 7)


def bench(x, y, t, layer='near'):
    """The street seating scan put back together."""
    wood = [m for m in parts('modular_street_seating') if 'timber' in m.materials[0].name]
    p = turned(x, y, t)
    seat = max((m for m in wood), key=lambda m: (m['size'][1], m['size'][0]))
    back = min((m for m in wood), key=lambda m: m['size'][1])
    legs = [m for m in parts('modular_street_seating') if 'supports' in m.materials[0].name]
    leg = min(legs, key=lambda m: len(m.polygons))
    for u in (-0.78, 0.78):
        put(leg, *p(u, 0, 0), t, 1, layer, name='bench')
    put(seat, *p(0, 0, 0.43), t, 1, layer, name='bench')
    put(back, *p(0, 0.32, 0.5), t, 1, layer, name='bench')


def hoops(x, y, layer='far'):
    """훌라후프 on a nail in a tree."""
    for i, c in enumerate(('#e2408a', '#2f9fd8', '#f0c02c')):
        n, r = 22, 0.42 + 0.03 * i
        m = plain('hoop' + c, hexc(c), 0.35)
        cx, cz = x + 0.05 * i, 1.62 - r
        tube([(cx + r * math.sin(2 * pi * k / n), y - 0.3 - 0.03 * i, cz + r * math.cos(2 * pi * k / n)) for k in range(n)], 0.012, m, layer, 6, closed=True)


def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def leaf(i, cols=('#7a4a20', '#94602a', '#5c3a1c', '#a87634', '#6b5a28')):
    i %= len(cols)
    v = [(0, -0.055, 0), (0.026, -0.015, 0.006), (0.02, 0.03, 0.004), (0, 0.06, 0.012), (-0.021, 0.028, 0.006), (-0.026, -0.018, 0.004)]
    m = bpy.data.meshes.new('leaf%d' % i)
    m.from_pydata(v, [], [(0, 1, 2, 3, 4, 5)])
    m.materials.append(plain('leaf ' + cols[i], hexc(cols[i]), 0.8))
    return m


def panel(at, w, h, path, turn=0.0, layer='far'):
    """A flat picture facing the player."""
    x, y, z = at
    c, s = math.cos(turn), math.sin(turn)
    q = [(x, y, z), (x + w * c, y + w * s, z), (x + w * c, y + w * s, z + h), (x, y, z + h)]
    return sheet(q, picture('p ' + os.path.basename(path), path), layer)


def hang(path, a, b, h, rope, layer='far'):
    """A banner tied between two points, sagging a little, with loose corners."""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    n = Vector((-d.y, d.x, 0))
    p, q = a + d * 0.5, b - d * 0.5
    o = sheet([p - Vector((0, 0, h)), q - Vector((0, 0, h)), q, p], picture('b ' + os.path.basename(path), path), layer, 'banner', 24, 4,
              lambda u, v: tuple(n * (0.05 * math.sin(u * 19 + v * 2) * (1.2 - v)) + Vector((0, 0, -0.16 * math.sin(pi * u)))))
    for e, f, z in ((a, p, 0), (b, q, 0), (a, p, h), (b, q, h)):
        tube([e - Vector((0, 0, z * 0.9)), f - Vector((0, 0, z))], 0.008, rope, layer, 5)
    return o


def autumn(meshes, word, colours, sat=0.25):
    """Copies of trees with their leaves turned."""
    out = []
    for i, c in enumerate(colours):
        for m in meshes:
            q = m.copy()
            for k, s in enumerate(q.materials):
                if word in s.name:
                    s = s.copy()
                    tint(s, c, sat, 1.0)
                    q.materials[k] = s
            out.append(q)
    return out


def pines():
    """The big pines, thick enough and not quite so dark."""
    out = [thicken(m, 'twig', 2.7) for m in parts('pine_tree_01')]
    for k in {k.name: k for m in out for k in m.materials if 'twig' in k.name}.values():
        tint(k, (1.9, 2.0, 1.55), 1.05)
    return out


def ground_mix(mat, asset, metres, rgb, name='wild', rect=None):
    """A second surface, painted in by an attribute on the terrain, or with a
    sharp edge inside `rect`, half its width and half its length."""
    nt = mat.node_tree
    L, N = nt.links, nt.nodes
    out = next(n for n in N if n.type == 'OUTPUT_MATERIAL')
    a = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    geo = next(n for n in N if n.type == 'NEW_GEOMETRY')
    sc = N.new('ShaderNodeVectorMath')
    sc.operation = 'SCALE'
    sc.inputs[3].default_value = 1 / metres
    L.new(geo.outputs['Position'], sc.inputs[0])
    t = N.new('ShaderNodeTexImage')
    t.image, t.projection, t.projection_blend = image_of(asset), 'BOX', 0.3
    L.new(sc.outputs[0], t.inputs[0])
    m = N.new('ShaderNodeMix')
    m.data_type, m.blend_type = 'RGBA', 'MULTIPLY'
    m.inputs[0].default_value = 1
    m.inputs[7].default_value = (*rgb, 1)
    L.new(t.outputs[0], m.inputs[6])
    b = N.new('ShaderNodeBsdfDiffuse')
    L.new(m.outputs[2], b.inputs[0])
    x = N.new('ShaderNodeMixShader')
    prev = out.inputs['Surface'].links[0].from_socket
    if rect:
        sep = N.new('ShaderNodeSeparateXYZ')
        L.new(geo.outputs['Position'], sep.inputs[0])
        last = None
        for i, half in enumerate(rect):
            a = N.new('ShaderNodeMath')
            a.operation = 'ABSOLUTE'
            L.new(sep.outputs[i], a.inputs[0])
            c = N.new('ShaderNodeMath')
            c.operation = 'LESS_THAN'
            c.inputs[1].default_value = half
            L.new(a.outputs[0], c.inputs[0])
            if last:
                m2 = N.new('ShaderNodeMath')
                m2.operation = 'MULTIPLY'
                L.new(last.outputs[0], m2.inputs[0])
                L.new(c.outputs[0], m2.inputs[1])
                c = m2
            last = c
        L.new(last.outputs[0], x.inputs[0])
    else:
        at = N.new('ShaderNodeAttribute')
        at.attribute_name = name
        L.new(at.outputs['Fac'], x.inputs[0])
    L.new(prev, x.inputs[1])
    L.new(b.outputs[0], x.inputs[2])
    L.new(x.outputs[0], out.inputs['Surface'])


def mark(land, fn, name='wild'):
    w = land.data.attributes.new(name, 'FLOAT', 'POINT')
    for i, v in enumerate(land.data.vertices):
        w.data[i].value = fn(v.co.x, v.co.y)


def matt(mesh, least=0.75):
    """A scan's own roughness and metal maps glitter. Old wood does not."""
    for m in mesh.materials:
        for b in [n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED']:
            for k, v in (('Metallic', 0.0), ('Roughness', least)):
                for l in list(b.inputs[k].links):
                    m.node_tree.links.remove(l)
                b.inputs[k].default_value = v
            b.inputs['Specular IOR Level'].default_value = 0.25
    return mesh


def group(name, before, extra=()):
    """What was added since `before` shares one picture."""
    for o in set(bpy.data.objects) - before | set(extra):
        o['group'] = name


def used(name):
    """Notes which scans this place is made of. credits.mjs turns it into CREDITS.txt."""
    import kit
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'used.json')
    d = json.load(open(path)) if os.path.exists(path) else {}
    d[name] = sorted({k.split('|')[0] for k in kit._parts})
    json.dump(dict(sorted(d.items())), open(path, 'w'), indent=1)


def run(name, build, height):
    """blender -b -P stage.py -- [quick] look | [ground cards far props] draft|final"""
    args = sys.argv[sys.argv.index('--') + 1:]
    build('quick' in args)
    used(name)
    if 'look' in args:
        show_only(('far', 'mid', 'near', 'ground'))
        for k, w, h, n, turn, pitch in (('front', 1280, 720, 48, 0, 3), ('left', 960, 540, 32, -75, 5), ('right', 960, 540, 32, 75, 5)):
            view(name + '-' + k, w, h, n, 92, turn, pitch)
            keep(name + '-' + k)
    for kind in ('draft', 'final'):
        if kind in args:
            import bake
            bake.bake(name, height, [a for a in args if a in ('ground', 'cards', 'far', 'props')], fine=kind == 'final')
    print('@done', flush=True)

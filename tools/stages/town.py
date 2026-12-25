"""Streets and houses: flats, poles and wires, play equipment, small things."""
from props import *


def bricks(name, rgb=('#8e3f2b', '#7a3324'), mortar='#8d857a', scale=1.0, rough=0.9):
    """Red brick in courses, in world metres, on walls of any direction."""
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    b = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    g = N.new('ShaderNodeNewGeometry')
    s = N.new('ShaderNodeSeparateXYZ')
    L.new(g.outputs['Position'], s.inputs[0])
    a = N.new('ShaderNodeMath')
    L.new(s.outputs[0], a.inputs[0])
    L.new(s.outputs[1], a.inputs[1])
    c = N.new('ShaderNodeCombineXYZ')
    L.new(a.outputs[0], c.inputs[0])
    L.new(s.outputs[2], c.inputs[1])
    t = N.new('ShaderNodeTexBrick')
    t.inputs['Color1'].default_value = (*hexc(rgb[0]), 1)
    t.inputs['Color2'].default_value = (*hexc(rgb[1]), 1)
    t.inputs['Mortar'].default_value = (*hexc(mortar), 1)
    t.inputs['Scale'].default_value = 1 / scale
    t.inputs['Mortar Size'].default_value = 0.006
    t.inputs['Brick Width'].default_value = 0.2
    t.inputs['Row Height'].default_value = 0.067
    L.new(c.outputs[0], t.inputs['Vector'])
    n = N.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = 0.7
    n.inputs['Detail'].default_value = 8
    L.new(g.outputs['Position'], n.inputs['Vector'])
    r = N.new('ShaderNodeMapRange')
    r.inputs['From Min'].default_value, r.inputs['From Max'].default_value = 0.3, 0.7
    r.inputs['To Min'].default_value, r.inputs['To Max'].default_value = 0.62, 1.2
    L.new(n.outputs[0], r.inputs['Value'])
    k = N.new('ShaderNodeVectorMath')
    k.operation = 'SCALE'
    L.new(t.outputs[0], k.inputs[0])
    L.new(r.outputs[0], k.inputs[3])
    L.new(k.outputs[0], b.inputs['Base Color'])
    bm = N.new('ShaderNodeBump')
    bm.invert = True
    bm.inputs['Strength'].default_value = 0.5
    bm.inputs['Distance'].default_value = 0.01
    L.new(t.outputs['Fac'], bm.inputs['Height'])
    L.new(bm.outputs[0], b.inputs['Normal'])
    b.inputs['Roughness'].default_value = rough
    return m


class Local:
    """Boxes and sheets in a building's own axes: x along the front, y into it."""

    def __init__(self, x, y, turn, layer='far'):
        self.o, self.t, self.layer = (x, y), turn, layer
        self.c, self.s = math.cos(turn), math.sin(turn)

    def at(self, a, b, z=0.0):
        return (self.o[0] + a * self.c - b * self.s, self.o[1] + a * self.s + b * self.c, z)

    def box(self, a, b, z, w, d, h, mat, **k):
        return box(*self.at(a, b, z), w, d, h, mat, self.layer, self.t, **k)

    def sheet(self, a0, a1, b, z0, z1, mat):
        return sheet([self.at(a0, b, z0), self.at(a1, b, z0), self.at(a1, b, z1), self.at(a0, b, z1)], mat, self.layer)

    def tube(self, pts, r, mat, sides=6):
        return tube([self.at(*p) for p in pts], r, mat, self.layer, sides)


def once(name, make):
    """Build one mesh, keep it, and hand it out for copies."""
    m = bpy.data.meshes.get(name)
    if not m:
        before = set(bpy.data.objects)
        make()
        new = [o for o in bpy.data.objects if o not in before]
        bpy.ops.object.select_all(action='DESELECT')
        for o in new:
            o.select_set(True)
        bpy.context.view_layer.objects.active = new[0]
        bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active
        o.data.transform(o.matrix_world)
        m = o.data
        m.name = name
        bpy.data.objects.remove(o)
    return m


def flats(x, y, turn, bays, floors, wall, trim, night=0.0, seed=1, number=None, stair_every=3):
    """An old block of flats. (x, y) is the middle of its front."""
    r = random.Random(seed)
    B = Local(x, y, turn)
    W, H = 3.7, 2.7
    wide, tall = bays * W, floors * H + 0.9
    alu = plain('window frame', hexc('#b9bcbd'), 0.4, 0.5)
    rail = plain('railing', hexc('#8d9498'), 0.5, 0.6)
    B.box(0, 5.4, 0, wide, 10.8, tall, wall)
    B.box(0, 5.4, tall, wide + 0.3, 11.1, 0.35, trim)
    glass = plain('dark glass', (0.02, 0.028, 0.035), 0.06)

    def frame():
        for z in (0.0, 1.62):
            box(0, -0.02, z, 3.2, 0.09, 0.055, alu, 'far')
        for a in (-1.6, -0.8, 0, 0.8, 1.6):
            box(a, -0.02, 0, 0.055, 0.09, 1.66, alu, 'far')
    fr = once('window set', frame)

    def bars():
        for z in (0.0, 0.62):
            box(0, -0.16, z, 3.2, 0.03, 0.03, rail, 'far')
        for i in range(23):
            box(-1.6 + i * 3.2 / 22, -0.16, 0, 0.014, 0.014, 0.62, rail, 'far')
    br = once('railing set', bars)
    ac = whole('exterior_aircon_unit', None) if False else parts('exterior_aircon_unit')[0]
    for i in range(bays):
        a = (i + 0.5 - bays / 2) * W
        stair = i % stair_every == stair_every - 1
        for f in range(floors):
            z = f * H + 0.62
            if stair:
                on = r.random() < night * 1.2
                for q in (-.45, .45):
                    m = plain('stair light', (.8, .85, .8), 0.5, 0, (.85, .95, .9), 0.45) if on else glass
                    B.sheet(a + q - .36, a + q + .36, -0.02, z + 1.15, z + 1.95, m)
                    B.box(a + q, -0.03, z + 1.1, 0.8, 0.05, 0.05, alu)
                    B.box(a + q, -0.03, z + 1.95, 0.8, 0.05, 0.05, alu)
                continue
            k = r.randrange(9) if r.random() < night else 9 + r.randrange(3)
            mat = picture('room%d' % k, SIGN + 'room%d.png' % k, 0.12, 0.8 if k < 9 else 0.25) if night else glass
            B.sheet(a - 1.6, a + 1.6, -0.012, z, z + 1.65, mat)
            px, py, pz = B.at(a, 0, z)
            put(fr, px, py, pz, turn, 1, 'far', name='frame')
            put(br, px, py, pz - 0.02, turn, 1, 'far', name='bars')
            if r.random() < 0.34:
                q = B.at(a + r.choice((-1.05, 1.05)), -0.44, z - 0.5)
                put(ac, *q, turn, 0.72, 'far', name='aircon')
        if not stair:
            # Old rain pipes and the thin floor lines.
            B.tube([(a + W / 2 - 0.12, -0.07, 0), (a + W / 2 - 0.12, -0.07, tall)], 0.045, trim)
        else:
            B.box(a, -0.9, 2.45, 2.7, 1.8, 0.16, trim)
            for q in (-1.2, 1.2):
                B.box(a + q, -1.65, 0, 0.18, 0.18, 2.45, trim)
            lit = plain('hall light', (1, .9, .7), 0.5, 0, (1, .84, .58), 0.9) if night else glass
            B.sheet(a - 0.95, a + 0.95, -0.02, 0.05, 2.2, lit)
            for q in (-.95, 0, .95):
                B.box(a + q, -0.03, 0.05, 0.05, 0.05, 2.15, alu)
    for f in range(1, floors + 1):
        B.box(0, -0.02, f * H + 0.36, wide, 0.1, 0.09, trim)
    for i in range(bays):
        if i % stair_every == stair_every - 1:
            B.box((i + 0.5 - bays / 2) * W, 5.0, tall + 0.3, 3.2, 4.2, 2.1, wall)
    if number:
        m = picture('no' + number, SIGN + 'no' + number + '.png', 0.8, 0.0, True)
        for sx in (-1, 1):
            e = sx * (wide / 2 + 0.03)
            q = [B.at(e, 5.4 + sx * -2.0, tall - 5.2), B.at(e, 5.4 + sx * 2.0, tall - 5.2), B.at(e, 5.4 + sx * 2.0, tall - 1.2), B.at(e, 5.4 + sx * -2.0, tall - 1.2)]
            sheet(q, m, 'far')
    return tall


def far_tower(x, y, turn, w, h, name, power):
    """A high-rise on the skyline: two pictures on a box."""
    B = Local(x, y, turn)
    m = bpy.data.materials.get(name)
    if not m:
        m = picture(name, SIGN + name + '-wall.png', 0.6)
        nt = m.node_tree
        b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(SIGN + name + '-light.png')
        nt.links.new(t.outputs[0], b.inputs['Emission Color'])
        b.inputs['Emission Strength'].default_value = power
    B.sheet(-w / 2, w / 2, 0, 0, h, m)
    side = plain('tower side', hexc('#868a94'), 0.8)
    B.box(0, 7.05, 0, w, 14, h, side)
    B.box(0, 7, h, w * .4, 7, 4, side)
    sheet([B.at(-w / 2 - .02, 14, 0), B.at(-w / 2 - .02, 0, 0), B.at(-w / 2 - .02, 0, h), B.at(-w / 2 - .02, 14, h)], side, 'far')


def utility_pole(x, y, turn, wires=(), h=11.5, layer='far'):
    """전봇대: concrete, steps, a transformer and too many wires."""
    con = surface('pole concrete', 'acg_concrete034', 1.2, (0.55, 0.54, 0.51), 0.3)
    dark = plain('pole iron', hexc('#4a4e50'), 0.6, 0.4)
    tube([(x, y, 0), (x, y, h / 2), (x, y, h)], [0.19, 0.155, 0.12], con, layer, 14)
    warn = plain('warn', hexc('#e2b81e'), 0.7)
    for i in range(4):
        tube([(x, y, 0.35 + i * 0.36), (x, y, 0.53 + i * 0.36)], 0.196, warn if i % 2 == 0 else dark, layer, 14)
    p = turned(x, y, turn)
    for z, w in ((h - 0.5, 2.2), (h - 1.5, 2.0), (h - 3.1, 1.2)):
        box(*p(0, 0, z), w, 0.08, 0.08, dark, layer, turn)
        for a in (-w / 2 + .1, 0, w / 2 - .1):
            tube([p(a, 0, z + .08), p(a, 0, z + .26)], 0.04, plain('insulator', hexc('#d8d2c4'), 0.3), layer, 8)
    tube([p(0.45, 0.12, h - 3.0), p(0.45, 0.12, h - 2.1)], 0.26, plain('transformer', hexc('#8f969a'), 0.5, 0.3), layer, 14)
    box(*p(-0.28, 0, h - 5.0), 0.34, 0.22, 0.5, plain('junction', hexc('#b9bcb8'), 0.6), layer, turn)
    for i in range(12):
        s = 1 if i % 2 else -1
        tube([p(0.12 * s, 0, 2.2 + i * 0.42), p(0.36 * s, 0, 2.2 + i * 0.42)], 0.011, dark, layer, 5)
    for a, z, to, sag in wires:
        wire(p(a, 0, h - z), to, sag, layer)


def wire(a, b, sag=0.6, layer='far', r=0.013):
    a, b = Vector(a), Vector(b)
    tube([a.lerp(b, i / 16) - Vector((0, 0, 4 * sag * (i / 16) * (1 - i / 16))) for i in range(17)], r, plain('wire', hexc('#1b1c1e'), 0.7), layer, 5)


def clothes_bin(x, y, turn=0.0, layer='near'):
    """헌옷수거함, dented and faithful."""
    g = plain('bin green', hexc('#1f7a47'), 0.5)
    d = plain('bin dark', hexc('#0f2318'), 0.6)
    p = turned(x, y, turn)
    box(*p(0, 0, 0.1), 0.92, 0.78, 1.42, g, layer, turn, bevel=0.03)
    box(*p(0, 0.02, 1.52), 1.0, 0.86, 0.06, g, layer, turn, bevel=0.02)
    for a in (-.38, .38):
        for b in (-.3, .3):
            box(*p(a, b, 0), 0.08, 0.08, 0.1, d, layer, turn)
    for t in (0, pi / 2):
        q = turned(x, y, turn + t)
        o = (0.392 if t == 0 else 0.462)
        box(*q(0, -o, 1.2), 0.6, 0.02, 0.2, d, layer, turn + t)
        box(*q(0, -o - 0.02, 1.2), 0.62, 0.025, 0.03, g, layer, turn + t)
        c = [q(-0.33, -o - 0.004, 0.42), q(0.33, -o - 0.004, 0.42), q(0.33, -o - 0.004, 1.1), q(-0.33, -o - 0.004, 1.1)]
        sheet(c, picture('clothes', SIGN + 'clothes.png', 0.5), layer)


def car(x, y, turn, rgb, layer='far'):
    m = whole('covered_car').copy()
    s = m.materials[0].copy()
    tint(s, rgb, 0.4, 1.0)
    m.materials[0] = s
    put(m, x, y, 0, turn, 1.02, layer, name='car')


def playground(x, y, turn=0.0, layer='far'):
    """조합놀이대: two towers, a roof, a slide, a bridge and a climbing arch."""
    p = turned(x, y, turn)
    red, yel, blu, grn = (plain('play ' + c, hexc(c), 0.4) for c in ('#d23a2c', '#e9b41f', '#2a72c4', '#2f9a55'))
    deck = plain('play deck', hexc('#6b7076'), 0.8)
    for cx, h in ((0, 1.35), (2.9, 1.0)):
        for a in (-.62, .62):
            for b in (-.62, .62):
                tube([p(cx + a, b, 0), p(cx + a, b, h + 1.65)], 0.055, yel, layer, 10)
        box(*p(cx, 0, h - 0.06), 1.3, 1.3, 0.07, deck, layer, turn)
        for b in (-.62, .62):
            for z in (0.35, 0.75):
                tube([p(cx - .62, b, h + z), p(cx + .62, b, h + z)], 0.022, blu, layer, 7)
        V = [p(cx + a, b, h + 1.6) for a, b in ((-.85, -.85), (.85, -.85), (.85, .85), (-.85, .85))] + [p(cx, 0, h + 2.35)]
        add('roof', V, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (3, 2, 1, 0)], red if cx == 0 else grn, layer)
    for i in range(7):
        box(*p(0.78 + i * 0.225, 0, 0.98 + 0.3 * abs(i - 3) / 3 * .4), 0.2, 1.0, 0.05, deck, layer, turn)
    for b in (-.5, .5):
        tube([p(.62, b, 2.0), p(2.28, b, 1.75)], 0.02, blu, layer, 7)
    path = [(-0.65, 1.33), (-1.1, 1.2), (-2.2, 0.55), (-2.8, 0.28), (-3.3, 0.24)]
    for b in (-.27, .27):
        tube([p(a, b, z + 0.13) for a, z in path], 0.03, blu, layer, 8)
    V = [p(a, b, z) for a, z in path for b in (-.27, .27)]
    add('slide', V, [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(len(path) - 1)], plain('slide steel', hexc('#c9ced2'), 0.25, 0.8), layer, True)
    for i in range(6):
        a = pi / 2 * i / 5
        tube([p(3.52 + 1.0 * math.sin(a), -.5, 1.0 * math.cos(a)), p(3.52 + 1.0 * math.sin(a), .5, 1.0 * math.cos(a))], 0.022, grn, layer, 7)
    for b in (-.5, .5):
        tube([p(3.52 + 1.0 * math.sin(pi / 2 * i / 8), b, 1.0 * math.cos(pi / 2 * i / 8)) for i in range(9)], 0.03, grn, layer, 8)


def swings(x, y, turn=0.0, layer='far'):
    p = turned(x, y, turn)
    red, chain, seat = plain('swing red', hexc('#c43a30'), 0.45), plain('chain', hexc('#777b7e'), 0.4, 0.8), plain('rubber', hexc('#26282a'), 0.8)
    for a in (-1.6, 1.6):
        for b in (-.9, .9):
            tube([p(a, b, 0), p(a, 0, 2.3)], 0.045, red, layer, 9)
    tube([p(-1.7, 0, 2.3), p(1.7, 0, 2.3)], 0.045, red, layer, 9)
    for a, lean in ((-.7, .1), (.7, -.05)):
        for q in (-.21, .21):
            tube([p(a + q, 0, 2.28), p(a + q, lean, 0.48)], 0.01, chain, layer, 5)
        box(*p(a, lean, 0.45), 0.5, 0.2, 0.035, seat, layer, turn)


def recycling(x, y, turn=0.0, layer='far'):
    """재활용 분리수거장: a shed roof, big sacks on frames and bins in a row."""
    p = turned(x, y, turn)
    post = plain('shed post', hexc('#5e6b74'), 0.5, 0.5)
    roof = plain('shed roof', hexc('#6fa0c4'), 0.35)
    for a in (-2.5, 0, 2.5):
        for b, h in ((-.9, 2.35), (.9, 2.1)):
            tube([p(a, b, 0), p(a, b, h)], 0.04, post, layer, 8)
    q = [p(-2.75, -1.15, 2.42), p(2.75, -1.15, 2.42), p(2.75, 1.15, 2.1), p(-2.75, 1.15, 2.1)]
    sheet(q, roof, layer)
    c = [p(-1.7, -1.17, 2.02), p(1.7, -1.17, 2.02), p(1.7, -1.17, 2.5), p(-1.7, -1.17, 2.5)]
    sheet(c, picture('recycle', SIGN + 'recycle.png'), layer)
    for i, c in enumerate(('#2b6cb8', '#d9a520', '#2f8f4f', '#c23c32')):
        a = -1.8 + i * 1.2
        m = plain('sack' + c, hexc(c), 0.85)
        box(*p(a, 0.1, 0.12), 0.86, 0.86, 1.05, m, layer, turn, bevel=0.09)
        for s in (-.45, .45):
            for t in (-.35, .55):
                tube([p(a + s, t, 0), p(a + s, t, 1.25)], 0.018, post, layer, 6)
    r = random.Random(3)
    bag = parts('trashbag')
    for i in range(5):
        put(r.choice(bag), *p(-3.2 - r.random() * 1.0, r.uniform(-.7, .7), 0), r.random() * 6, 1, layer, name='bag')
    crate = parts('plastic_crate_02')
    for i in range(3):
        put(crate[0], *p(3.1 + (i % 2) * .1, 0.2, i * 0.3), turn + r.gauss(0, .1), 1, layer, name='crate')


def window(B, a, z, w, h, frame, glass, panes=2, sill=None):
    """One window on the front of a building."""
    B.sheet(a - w / 2, a + w / 2, -0.015, z, z + h, glass)
    for q in (z - 0.03, z + h - 0.03):
        B.box(a, -0.03, q, w + 0.08, 0.08, 0.06, frame)
    for i in range(panes + 1):
        B.box(a - w / 2 + w * i / panes, -0.03, z, 0.055, 0.08, h, frame)
    if sill:
        B.box(a, -0.07, z - 0.12, w + 0.24, 0.16, 0.09, sill)


def villa(x, y, turn, w, floors, brick, seed=1):
    """다세대 빌라: brick, small windows, a water tank on the roof."""
    r = random.Random(seed)
    B = Local(x, y, turn)
    H, D = 2.85, 9.0
    tall = floors * H + 0.5
    con = surface('villa concrete', 'acg_concrete034', 1.6, (0.66, 0.65, 0.61), 0.3)
    alu = plain('villa frame', hexc('#e9e9e6'), 0.4)
    glass = plain('day glass', (0.03, 0.045, 0.055), 0.04)
    B.box(0, D / 2, 0, w, D, tall, brick)
    B.box(0, D / 2, tall, w + 0.25, D + 0.25, 0.22, con)
    for f in range(1, floors):
        B.box(0, D / 2, f * H + 0.2, w + 0.06, D + 0.06, 0.2, con)
    n = max(2, int(w / 3.1))
    for f in range(floors):
        for i in range(n):
            a = (i + 0.5 - n / 2) * w / n
            if f == 0 and i == n // 2:
                B.sheet(a - 0.8, a + 0.8, -0.02, 0, 2.2, glass)
                B.box(a, -0.5, 2.3, 2.2, 1.0, 0.14, con)
                continue
            window(B, a, f * H + 1.15, r.choice((1.5, 1.8, 2.1)), 1.35, alu, glass, 2, con)
            if r.random() < 0.3:
                put(parts('exterior_aircon_unit')[1], *B.at(a + 0.9, -0.3, f * H + 0.25), turn, 0.72, 'far', name='aircon')
    for side in (-1, 1):
        S = Local(*B.at(side * w / 2, D / 2 if side > 0 else D / 2)[:2], turn + side * pi / 2)
        for f in range(floors):
            for a in (-2.4, 1.8):
                window(S, a, f * H + 1.2, 1.2, 1.1, alu, glass, 2, con)
    B.tube([(w / 2 - 0.3, -0.08, 0), (w / 2 - 0.3, -0.08, tall)], 0.05, plain('villa pipe', hexc('#c9c6be'), 0.6))
    tank = plain('tank', hexc(r.choice(('#2f6fb4', '#d8b02c', '#2f6fb4'))), 0.5)
    q = (r.uniform(-w / 4, w / 4), D * .6)
    B.box(*q, tall + 0.2, 1.9, 1.9, 0.5, con)
    B.tube([(*q, tall + 0.7), (*q, tall + 2.0)], 0.82, tank, 18)
    B.box(-q[0] or 1, D * .5, tall + 0.2, 2.8, 3.0, 2.3, brick)


def pergola(x, y, turn=0.0, layer='far'):
    """등나무 쉼터: concrete posts, beams and a thick roof of leaves."""
    p = turned(x, y, turn)
    post = surface('pergola post', 'acg_concrete034', 0.9, (0.7, 0.68, 0.62), 0.3)
    wood = surface('pergola wood', 'acg_wood098', 1.4, (0.6, 0.46, 0.36), 0.8)
    for a in (-2.4, 2.4):
        for b in (-1.5, 1.5):
            box(*p(a, b, 0), 0.24, 0.24, 2.35, post, layer, turn, bevel=0.02)
    for b in (-1.5, 1.5):
        box(*p(0, b, 2.35), 5.9, 0.14, 0.2, wood, layer, turn)
    for i in range(12):
        box(*p(-2.75 + i * 0.5, 0, 2.55), 0.08, 3.9, 0.13, wood, layer, turn)
    r = random.Random(12)
    vine = parts('shrub_02')
    for i in range(150):
        a, b = r.uniform(-2.9, 2.9), r.uniform(-1.9, 1.9)
        k = r.uniform(0.4, 0.62)
        # Every third one hangs down between the beams.
        down = pi if i % 3 == 0 else 0
        put(r.choice(vine), *p(a, b, 2.72 if down else 2.58), r.random() * 6, (k, k, k * (.36 if down else .5)), layer, (down + r.gauss(0, .3), r.gauss(0, .3)), 'vine')
    for a, b in ((-2.4, -1.5), (2.4, 1.5)):
        tube([p(a + .16, b, 0), p(a + .2, b + .14, .8), p(a - .12, b + .16, 1.6), p(a + .1, b, 2.5)], [.07, .055, .05, .04], surface('bark', 'acg_wood095', .5, (.5, .42, .34)), layer, 8)


def low_deck(x, y, turn=0.0, layer='near', w=2.4, d=1.6):
    """평상: where everybody sits."""
    p = turned(x, y, turn)
    wood = surface('deck wood', 'acg_wood098', 1.1, (0.82, 0.64, 0.46), 0.85)
    for a in (-w / 2 + .12, w / 2 - .12):
        for b in (-d / 2 + .12, d / 2 - .12):
            box(*p(a, b, 0), 0.1, 0.1, 0.36, wood, layer, turn)
    n = int(w / 0.15)
    for i in range(n):
        box(*p(-w / 2 + (i + .5) * w / n, 0, 0.36), w / n - 0.012, d, 0.045, wood, layer, turn)
    for b in (-d / 2 + .04, d / 2 - .04):
        box(*p(0, b, 0.25), w - .1, 0.05, 0.11, wood, layer, turn)


def flagpole(x, y, h, path=None, rgb=None, layer='far', w=1.8):
    pole = plain('flag pole', hexc('#d9dcdd'), 0.25, 0.8)
    tube([(x, y, 0), (x, y, h)], [0.05, 0.035], pole, layer, 10)
    tube([(x, y, h), (x, y, h + 0.12)], 0.075, plain('gold', hexc('#c9a03a'), 0.3, 0.9), layer, 10)
    m = picture('flag ' + os.path.basename(path), path) if path else plain('flag' + rgb, hexc(rgb), 0.8)
    z, d = h - 0.1, w * 2 / 3
    e = Vector((0.93, -0.3, 0))
    a = Vector((x + 0.05, y, z))
    sheet([a - Vector((0, 0, d)), a + e * w - Vector((0, 0, d)), a + e * w, a], m, layer, 'flag', 24, 6,
          lambda u, v: (0.1 * u * math.sin(u * 9 + v), 0.14 * u * math.sin(u * 8.5 + v * 1.4 + x), -0.18 * u * u))


def vending(x, y, turn=0.0, layer='near'):
    p = turned(x, y, turn)
    red = plain('vending red', hexc('#c21a20'), 0.35)
    box(*p(0, 0, 0.06), 0.98, 0.76, 1.77, red, layer, turn, bevel=0.02)
    box(*p(0, 0, 0), 0.9, 0.7, 0.06, plain('vending foot', hexc('#1b1d20'), 0.8), layer, turn)
    c = [p(-0.47, -0.392, 0.09), p(0.47, -0.392, 0.09), p(0.47, -0.392, 1.8), p(-0.47, -0.392, 1.8)]
    sheet(c, picture('vending', SIGN + 'vending.png', 0.3), layer)


def fence(x0, y0, x1, y1, layer='far', h=1.2, rgb='#4f8f5c'):
    m = plain('fence' + rgb, hexc(rgb), 0.5, 0.2)
    a, b = Vector((x0, y0, 0)), Vector((x1, y1, 0))
    n = int((b - a).length / 2)
    for i in range(n + 1):
        q = a.lerp(b, i / n)
        tube([q, q + Vector((0, 0, h))], 0.03, m, layer, 6)
    for z in (0.15, h * .55, h - .05):
        tube([a + Vector((0, 0, z)), b + Vector((0, 0, z))], 0.017, m, layer, 5)
    for i in range(int((b - a).length / 0.14)):
        q = a.lerp(b, i * 0.14 / (b - a).length)
        tube([q + Vector((0, 0, .15)), q + Vector((0, 0, h - .05))], 0.006, m, layer, 3, caps=False)

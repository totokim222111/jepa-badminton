"""약수터: a clearing by a mountain spring, early in the morning."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

from props import *

STEP = (-4.6, -2.6)  # the log stairs through the wall


def height(x, y):
    """Up the mountain ahead and to the left, down to the valley on the right."""
    n = noise.noise(Vector((x * 0.09, y * 0.09, 3.1))) * 1.4 + noise.noise(Vector((x * 0.31, y * 0.31, 7.7))) * 0.35
    up = smooth(11.35, 11.6, y)
    if STEP[0] - 0.2 < x < STEP[1] + 0.2:
        up = smooth(11.0, 13.6, y)
    ahead = up * 1.25 + max(0, y - 12.5) ** 1.08 * 0.33
    left = max(0, -x - 9.5) ** 1.1 * 0.27
    right = -max(0, x - 10.5) ** 1.1 * 0.3 * (1 - smooth(8, 26, y))
    back = -max(0, -y - 14) * 0.12
    out = max(abs(x) - 8.5, y - 11.6, -y - 12.5, 0)
    tiny = noise.noise(Vector((x * 1.3, y * 1.3, 1.0))) * 0.012
    return ahead + left + right + back + n * smooth(0, 9, out) + tiny * smooth(3.3, 5, abs(x)) - 0.0


def build(quick=False):
    s = reset(11)
    steel = plain('steel', hexc('#9aa3a6'), 0.35, 0.9)
    green = plain('green paint', hexc('#2f7d4f'), 0.45)
    yellow = plain('yellow paint', hexc('#e3b02c'), 0.45)
    rubber = plain('rubber', hexc('#26282a'), 0.8)
    granite = surface('granite', 'acg_concrete034', 1.4, (0.72, 0.7, 0.66), 0.4, 1.0, 0.5, 0.4)
    wood = surface('wood', 'acg_wood095', 1.2, (0.62, 0.5, 0.4), 0.8, 0.9)
    moss = surface('moss wall', 'ph_tex_mossy_stone_wall', 1.9, (0.95, 0.95, 0.88), 0.95, 1.0, 1.2, 0.3)

    # Trodden granite sand where people play, leaf mould under the trees.
    soil = surface('soil', 'acg_ground107', 2.2, (0.9, 0.76, 0.55), 0.9, 0.98, 0.5, 0.36)
    mould = surface('mould', 'acg_ground111', 2.6, (0.36, 0.3, 0.2), 0.8, 0.75, 1.0, 0.5)
    nt = soil.node_tree
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    a = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    b = nt.nodes.new('ShaderNodeBsdfDiffuse')
    b.inputs[0].default_value = (0.052, 0.04, 0.022, 1)
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image, t.projection = image_of('acg_ground111'), 'BOX'
    sc = next(n for n in nt.nodes if n.type == 'VECT_MATH' and n.operation == 'SCALE')
    nt.links.new(sc.outputs[0], t.inputs[0])
    dark = nt.nodes.new('ShaderNodeMix')
    dark.data_type, dark.blend_type = 'RGBA', 'MULTIPLY'
    dark.inputs[0].default_value = 1
    dark.inputs[7].default_value = (0.3, 0.215, 0.13, 1)
    nt.links.new(t.outputs[0], dark.inputs[6])
    nt.links.new(dark.outputs[2], b.inputs[0])
    at = nt.nodes.new('ShaderNodeAttribute')
    at.attribute_name = 'wild'
    mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(at.outputs['Fac'], mix.inputs[0])
    nt.links.new(a.outputs[0], mix.inputs[1])
    nt.links.new(b.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])
    land = terrain(height, soil, (95, 100), 0.5)
    w = land.data.attributes.new('wild', 'FLOAT', 'POINT')

    def wild(x, y):
        path = abs(x - 6.5 - 0.25 * (-y - 9)) if y < -9 else 99
        d = max((abs(x) - 7.2) / 3.2, (y - 9.6) / 2.4, (-y - 10) / 3.5)
        d += noise.noise(Vector((x * 0.45, y * 0.45, 5))) * 0.55 + noise.noise(Vector((x * 1.7, y * 1.7, 9))) * 0.25
        return min(smooth(0, 1, d), smooth(0.9, 2.2, path + noise.noise(Vector((x * 0.6, y * 0.6, 2)))))
    for i, v in enumerate(land.data.vertices):
        w.data[i].value = wild(v.co.x, v.co.y)

    # ------------------------------------------------ the wall and the spring
    r = random.Random(3)
    rocks = parts('rock_moss_set_01') + parts('rock_moss_set_02')
    x = -10.5
    while x < 11:
        if not (STEP[0] - 0.4 < x < STEP[1] + 0.4 or 2.6 < x < 6.2):
            for row in range(3):
                m = r.choice(rocks)
                k = 0.5 + r.random() * 0.2
                put(m, x + r.uniform(-.15, .15), 11.35 + row * 0.28, -0.2 + row * 0.52, r.random() * 6.3, k, 'far', (r.gauss(0, .15), r.gauss(0, .15)))
        x += 0.72
    for _ in range(16):
        m = r.choice(rocks)
        a = r.uniform(-10, 10)
        put(m, a, 12.4 + r.random() * 2.5, height(a, 13) - 0.2, r.random() * 6.3, r.uniform(0.25, 0.7), 'far')
    # Log stairs up to the pavilion.
    for i in range(26):
        y = 11.2 + i * 0.52
        z = max(height(-3.6, y), i * 0.155)
        tube([(STEP[0], y, z), (STEP[1], y, z + 0.01)], 0.085, wood, 'far', 7)
        if i % 5 == 0:
            for sx in STEP:
                box(sx, y, z - 0.2, 0.1, 0.1, 1.2, wood, 'far')
    for sx in STEP:
        tube([(sx, 11.2 + i * 0.52, max(height(-3.6, 11.2 + i * 0.52), i * 0.155) + 0.92) for i in range(0, 26, 5)], 0.022, plain('rope', hexc('#c9b48a'), 0.9), 'far', 6)
    X = 4.4
    box(X, 11.75, 0, 3.4, 0.5, 1.75, moss, 'far')
    for sx in (-1, 1):
        box(X + sx * 1.5, 11.25, 0, 0.42, 0.9, 1.62, granite, 'far', bevel=0.03)
    box(X, 11.3, 1.62, 3.9, 1.35, 0.16, granite, 'far', bevel=0.03)
    for px, pw, pd, py in ((0, 2.3, 0.14, 10.62), (0, 2.3, 0.14, 11.42), (-1.08, 0.14, 0.8, 11.02), (1.08, 0.14, 0.8, 11.02)):
        box(X + px, py, 0, pw, pd, 0.58, granite, 'far', bevel=0.02)
    pool = plain('pool', (0.02, 0.035, 0.035), 0.03)
    box(X, 11.02, 0.05, 2.1, 0.7, 0.42, pool, 'far')
    tube([(X - 0.25, 11.55, 0.98), (X - 0.25, 11.12, 0.95), (X - 0.25, 11.07, 0.9)], 0.034, steel, 'far', 10)
    tube([(X + 0.35, 11.55, 0.98), (X + 0.35, 11.12, 0.95), (X + 0.35, 11.07, 0.9)], 0.034, steel, 'far', 10)
    stream = plain('stream', (0.85, 0.93, 0.95), 0.05)
    for dx in (-0.25, 0.35):
        tube([(X + dx, 11.06 - 0.03 * k, 0.9 - 0.075 * k * (1 + k * 0.1)) for k in range(6)], [0.02, .018, .016, .015, .014, .018], stream, 'far', 8)
    tube([(X - 1.25, 11.2, 1.36), (X + 1.25, 11.2, 1.36)], 0.012, steel, 'far', 6)
    for i, c in enumerate(['#d8322a', '#2a6fd0', '#f2f2ee', '#2aa05a', '#d8322a', '#e9c02e']):
        cx = X - 0.95 + i * 0.38
        ladle(cx, 11.16, 1.3, plain('ladle' + c, hexc(c), 0.35))
    box(X, 10.62, 1.86, 2.0, 0.09, 0.75, picture('sign spring', SIGN + 'spring.png'), 'far', name='plate')
    panel((X - 1.0, 10.565, 1.86), 2.0, 0.75, SIGN + 'spring.png')
    # Water quality board on two posts.
    for dx in (-0.36, 0.36):
        box(7.6 + dx, 10.9, 0, 0.06, 0.06, 1.9, steel, 'far')
    panel((7.6 - 0.42, 10.85, 0.85), 0.84, 1.05, SIGN + 'water.png')
    for dx in (-0.4, 0.4):
        box(-7.4 + dx, 10.4, 0, 0.07, 0.07, 1.9, wood, 'far')
    panel((-7.4 - 0.48, 10.35, 1.0), 0.96, 0.84, SIGN + 'rules.png')

    # ------------------------------------------------ up the hill
    pav = whole('kr_culture_00015487')
    put(pav, -8.6, 33, height(-8.6, 33) - 0.6, 0.4, 0.62, 'far', name='pavilion')

    # ------------------------------------------------ trees
    pine = pines()
    sap = [thicken(m, 'twig', 2.4) for m in parts('pine_sapling_medium')]
    red = whole('kr_culture_00021196')
    broad = parts('jacaranda_tree')
    seen = []

    def tree(m, x, y, k, turn, layer='mid', lean=(0, 0)):
        seen.append((x, y))
        return put(m, x, y, height(x, y) - 0.12, turn, k, layer, lean, name='tree')
    # Close ones, each with its own picture.
    first = tree(red, -6.2, 8.7, 1.7, 0.3)
    tree(red, 8.8, 7.2, 1.95, 2.0)
    tree(broad[0], -10.8, 1.4, 0.56, 1.1)
    tree(pine[1], 8.6, -1.4, 0.72, 4.0)
    tree(broad[0], 10.8, -7.4, 0.6, 2.9)
    tree(red, -8.8, -7.2, 1.8, 5.1)
    tree(pine[0], 0.8, -13.2, 0.7, 3.3)
    tree(broad[0], -7.5, -14.5, 0.62, 0.2)
    # The rest of the wood.
    big = [pine[0], pine[2], pine[1], broad[0], broad[0], broad[0], broad[0]]
    small = [pine[1], sap[0], sap[1], broad[0]]

    def ring(near, far):
        def where(r):
            a, d = r.random() * 2 * pi, near + (far - near) * r.random() ** 0.72
            x, y = d * math.sin(a), d * math.cos(a) - 4.5
            if max(abs(x) - 9.8, y - 13.2, -y - 14) < 0 or abs(x) > 90 or y > 100 or y < -80:
                return None
            if abs(x + 3.6) < 2.6 and 10 < y < 30 or (x + 8.6) ** 2 + (y - 33) ** 2 < 46:
                return None
            if abs(x - X) < 2.2 and y < 14:
                return None
            if y < -9 and abs(x - 6.5 - 0.25 * (-y - 9)) < 1.8:
                return None
            return x, y
        return where
    n = 0.4 if quick else 1
    scatter(int(80 * n), small, ring(14, 34), height, 'far', (0.45, 0.8), 21, 3.0, 0.03, 0.15, seen)
    scatter(int(34 * n), [red], ring(13, 40), height, 'far', (1.3, 2.3), 23, 3.0, 0.05, 0.1, seen)
    scatter(int(420 * n), big, ring(18, 105), height, 'far', (0.55, 1.0), 22, 3.6, 0.02, 0.2, seen)

    # ------------------------------------------------ undergrowth and litter
    fern, shrub, tuft = parts('fern_02'), parts('shrub_02'), parts('grass_medium_02')
    bush = parts('kr_culture_00021033', 'LOD1')

    def edge(near, far, bias=0.35):
        def where(r):
            a, d = r.random() * 2 * pi, near + (far - near) * r.random()
            x, y = d * math.sin(a), d * math.cos(a) - 2
            if wild(x, y) < bias + 0.4 * r.random() or 2.2 < x < 6.8 and 9.4 < y < 12.4 or STEP[0] - .3 < x < STEP[1] + .3 and y > 9:
                return None
            return x, y
        return where
    scatter(int(1500 * n), fern, edge(8, 34), height, 'far', (0.6, 1.3), 31, 0, 0.12)
    scatter(int(420 * n), shrub, edge(10, 38, 0.5), height, 'far', (0.3, 0.75), 32, 0, 0.1)
    scatter(int(130 * n), bush, edge(11, 34, 0.6), height, 'far', (0.6, 1.5), 33, 0, 0.1)
    scatter(int(5000 * n), tuft, edge(7.4, 28, 0.2), height, 'far', (0.6, 1.5), 34, 0, 0.15)
    leaves = [leaf(i) for i in range(5)]

    def fallen(r):
        x, y = r.gauss(0, 9), r.gauss(-1, 9)
        if abs(x) < 3.4 and abs(y) < 7.2 and r.random() < 0.94 or abs(x) > 24 or abs(y) > 24:
            return None
        return (x, y) if r.random() < 0.16 + wild(x, y) else None
    drift = [patch(leaves, 150, 0.8, i) for i in range(4)]
    scatter(int(2600 * n), drift, edge(8, 34, 0.3), lambda x, y: height(x, y) + 0.015, 'ground', (0.8, 1.5), 36, 0, 0.1)
    scatter(int(9000 * n), leaves, fallen, lambda x, y: height(x, y) + 0.012, 'ground', (0.7, 1.4), 35, 0, 0.35)
    for a, x, y, t in (('root_cluster_01', -9.0, 5.0, 1.0), ('tree_stump_01', 7.9, 3.4, 0.4)):
        put(whole(a), x, y, height(x, y) - 0.12, t, 0.75, 'far')

    # ------------------------------------------------ things people brought
    posts(steel, plain('sand bag', hexc('#3c4a3a'), 0.9))
    waist(-7.0, 3.6, 0.5, green, yellow, rubber)
    walker(-7.3, 0.6, pi / 2, green, yellow, rubber)
    bars(-7.6, -2.8, pi / 2, green, steel)
    bench(6.4, 1.9, -pi / 2)
    bench(6.4, -1.0, -pi / 2)
    clocked = set(bpy.data.objects)
    hoops(-6.2, 8.6, 'mid')
    panel((-6.42, 8.2, 2.25), 0.42, 0.42, SIGN + 'clock.png', 0.25, 'mid')
    for o in set(bpy.data.objects) - clocked | {first}:
        o['group'] = 'clock tree'
    boulder = parts('kr_culture_00021036', 'LOD1')[0]
    put(boulder, -4.62, 0.05, -0.1, 0.6, (0.52, 0.5, 0.6), 'near', name='perch')
    # Banners between the trees.
    rope = plain('cord', hexc('#d8d4c8'), 0.8)
    hang(SIGN + 'fire.png', (-6.0, 9.4, 3.75), (-0.6, 9.9, 3.8), 0.78, rope)
    clocked = set(bpy.data.objects)
    hang(SIGN + 'club.png', (8.75, 5.6, 2.35), (8.2, -0.4, 2.45), 0.86, rope, 'mid')
    for o in set(bpy.data.objects) - clocked:
        o['group'] = 'club'

    # ------------------------------------------------ light
    sky(38, 58, 0.55, 8.5, 0.6, 1.2, seen=(0.42, 0.5, 0.6))
    s.cycles.max_bounces = 7
    return dict(height=height)


def ladle(x, y, z, mat):
    V, F, n = [], [], 12
    for j in range(4):
        a = j / 3 * pi / 2
        for k in range(n):
            q = 2 * pi * k / n
            V.append((x + 0.085 * math.cos(q) * math.cos(a), y - 0.03 - 0.055 * math.sin(a), z - 0.24 + 0.085 * math.sin(q) * math.cos(a)))
    for j in range(3):
        for k in range(n):
            l = (k + 1) % n
            F.append((j * n + k, j * n + l, j * n + n + l, j * n + n + k))
    add('ladle', V, F, mat, 'far', True)
    tube([(x, y - 0.03, z - 0.16), (x, y - 0.03, z + 0.04)], 0.011, mat, 'far', 6)


if __name__ == '__main__':
    run('spring', build, height)

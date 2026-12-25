"""산사 앞마당: the yard of a mountain temple, late on an autumn afternoon."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from props import *

HALL = 28.5


def height(x, y):
    n = noise.noise(Vector((x * 0.08, y * 0.08, 6.1))) * 1.6
    out = max(abs(x) - 15.5, y - 41, -y - 16, 0)
    rise = max(0, abs(x) - 17) ** 1.1 * 0.36 + max(0, y - 42) ** 1.12 * 0.5
    tiny = noise.noise(Vector((x * 1.1, y * 1.1, 1.0))) * 0.01
    return rise + n * smooth(0, 9, out) + tiny * smooth(3.3, 5, abs(x))


def wild(x, y):
    d = max((abs(x) - 11.6) / 2.4, (y - 40) / 3, (-y - 13.6) / 2.4)
    return smooth(0, 1, d + noise.noise(Vector((x * 0.5, y * 0.5, 5))) * 0.6 + noise.noise(Vector((x * 1.9, y * 1.9, 9))) * 0.2)


def lotus(at, r, rgb, tagged=True, mats={}):
    """연등: a paper lantern with a lamp inside, a green cap and a tag."""
    x, y, z = at
    if rgb not in mats:
        m = bpy.data.materials.new('paper' + rgb)
        m.use_nodes = True
        b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        c = hexc(rgb)
        b.inputs['Base Color'].default_value = (*c, 1)
        b.inputs['Roughness'].default_value = 0.8
        b.inputs['Emission Color'].default_value = (*c, 1)
        b.inputs['Emission Strength'].default_value = 0.35
        mats[rgb] = m
    V, F, n, k = [], [], 16, 7
    for j in range(k):
        a = -pi / 2 + pi * (j + 0.35) / (k - 0.3)
        for i in range(n):
            q = 2 * pi * i / n
            f = r * (1 + 0.07 * (i % 2)) * math.cos(a) ** 0.8
            V.append((x + f * math.cos(q), y + f * math.sin(q), z + r * 0.92 * math.sin(a)))
    for j in range(k - 1):
        for i in range(n):
            l = (i + 1) % n
            F.append((j * n + i, j * n + l, j * n + n + l, j * n + n + i))
    add('lotus', V, F, mats[rgb], 'far', True)
    green = plain('lotus cap', hexc('#2f7a46'), 0.7)
    tube([(x, y, z + r * 0.84), (x, y, z + r * 1.0)], r * 0.42, green, 'far', 10)
    # No white tags where the shuttle flies.
    tag = plain('tag', hexc('#f4efe0'), 0.9) if tagged else green
    box(x, y, z - r * 2.1, r * 0.34, 0.004, r * 1.1, tag, 'far', random.uniform(-.6, .6))


def lanterns(a, b, n, rope, seed, sag=0.35, r=0.17, tagged=True):
    k = random.Random(seed)
    a, b = Vector(a), Vector(b)
    cols = ['#e8447c', '#f08a2c', '#f2c730', '#58a85a', '#4d86d8', '#ef6fa0', '#d8352c']
    at = lambda t: a.lerp(b, t) - Vector((0, 0, sag * 4 * t * (1 - t)))
    tube([at(i / 20) for i in range(21)], 0.009, rope, 'far', 5)
    for i in range(n):
        p = at((i + 0.5) / n)
        lotus((p.x, p.y, p.z - r * 1.3), r * k.uniform(0.95, 1.05), cols[(i + seed) % len(cols)], tagged)


def wall(x0, y0, x1, y1, stone, h=1.25):
    """기와담장: rubble and lime under a tiled cap."""
    a, b = Vector((x0, y0, 0)), Vector((x1, y1, 0))
    d = b - a
    t = math.atan2(d.y, d.x)
    n = max(1, round(d.length / 7.3))
    for i in range(n):
        c = a + d * ((i + 0.5) / n)
        box(c.x, c.y, -0.3, d.length / n, 0.52, h + 0.32, stone, 'far', t)
        o = put(whole('kr_culture_00014782'), c.x, c.y, h, t + pi / 2, 1, 'far', name='kiwa')
        o.scale = (0.82, d.length / n / 14.62, 0.72)


def build(quick=False):
    s = reset(5)
    steel = plain('steel', hexc('#8d8f8c'), 0.4, 0.9)
    granite = surface('granite', 'acg_concrete034', 1.3, (0.74, 0.71, 0.65), 0.35, 1.0, 0.6, 0.45)
    old = surface('old stone', 'acg_concrete047a', 0.9, (0.6, 0.57, 0.5), 0.35, 1.0, 1.0, 0.6)
    rubble = surface('rubble', 'ph_tex_plastered_stone_wall', 2.0, (1.0, 0.94, 0.84), 0.9, 1.35, 0.8, 0.2)
    wood = surface('dark wood', 'acg_wood095', 1.2, (0.4, 0.28, 0.2), 0.8, 0.8)

    # Swept sand, and a paved way up the middle beyond the court.
    sand = surface('sand', 'acg_ground107', 2.6, (0.84, 0.69, 0.5), 0.95, 1.15, 0.35, 0.28)
    ground_mix(sand, 'acg_ground111', 3.7, (0.1, 0.066, 0.036))
    land = terrain(height, sand, (95, 105), 0.5)
    mark(land, wild)
    r = random.Random(2)
    y = 8.6
    while y < HALL - 12.6:
        d = r.uniform(0.7, 1.0)
        x = -1.5
        while x < 1.45:
            w = min(r.uniform(0.6, 1.1), 1.5 - x)
            if w > 0.2:
                box(x + w / 2, y + d / 2, -0.05, w - 0.04, d - 0.04, 0.075, granite, 'ground', r.gauss(0, .01), bevel=0.02)
            x += w
        y += d

    # ------------------------------------------------ the main hall
    hall = matt(whole('kr_dgk_changgyeonggung_jeongjeon_15114545'))
    put(hall, 0, HALL, -0.33, 0, 1, 'far', name='hall')
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    e = Vector(EYE)
    hit = [bpy.context.scene.ray_cast(dg, e, (Vector((dx, HALL - 4.6, z)) - e).normalized())[1] for dx, z in ((-.7, 6.55), (.7, 6.55), (.7, 7.2), (-.7, 7.2))]
    front = min(p.y for p in hit)
    panel((-1.05, front - 0.16, 6.36), 2.1, 0.9, SIGN + 'hall.png')
    box(0, front - 0.13, 6.3, 2.3, 0.05, 1.02, plain('plate rim', hexc('#7c2a1c'), 0.6), 'far')
    print('@plate', [tuple(round(c, 2) for c in p) for p in hit])
    # 요사채 to the left, the gate behind the player.
    put(whole('kr_culture_00015495'), -20.5, 13.0, 0.0, 0, 0.8, 'far', name='dormitory')
    put(whole('kr_culture_00015488'), 0.5, -19.5, 0, pi, 1.0, 'far', name='gate')
    # Stone: two pagodas, flag pole supports, a lantern on the way up.
    for a, x, y, h, t in (('kr_culture_00021166', -7.4, 12.6, 4.6, 0.1), ('kr_culture_00021152', 7.6, 12.4, 3.9, 0.0)):
        m = recolour(whole(a).copy(), old)
        put(m, x, y, 0, t, h / m['size'][2] if 'size' in m else h / 40, 'mid', name='pagoda')
    m = recolour(whole('kr_culture_00021153').copy(), old)
    put(m, 9.4, -8.6, 0, 1.2, 2.6 / 33.35, 'far', name='supports')
    m = recolour(whole('kr_dgk_15165274').copy(), granite)
    put(m, -4.55, 0, -0.02, 0.4, 0.74, 'near', name='perch')
    m = recolour(whole('kr_dgk_15165274').copy(), old)
    put(m, 2.9, 13.4, 0, 0.2, 0.95, 'far', name='lantern')
    # Walls.
    for a in ((-12.6, -15.5, -12.6, 5.0), (12.8, -15.5, 12.8, 13.5), (-12.6, -15.5, -2.6, -16.0), (3.6, -16.0, 12.8, -15.5)):
        wall(*a, rubble)
    # Wash basin (돌확) with a bamboo spout, a notice, a broom's worth of life.
    tube([(-9.0, 5.6, 0), (-9.0, 5.6, 0.62)], 0.5, granite, 'near', 20)
    tube([(-9.0, 5.6, 0.6), (-9.0, 5.6, 0.632)], 0.4, plain('basin water', (0.02, 0.03, 0.03), 0.03), 'near', 20)
    bamboo = plain('bamboo', hexc('#a89a52'), 0.5)
    tube([(-9.9, 5.9, 0), (-9.9, 5.9, 1.05)], 0.045, bamboo, 'near', 8)
    tube([(-9.95, 5.92, 0.98), (-9.25, 5.68, 0.86)], 0.035, bamboo, 'near', 8)
    for dx in (-0.36, 0.36):
        box(7.0 + dx, 8.4, 0, 0.07, 0.07, 1.5, wood, 'far')
    panel((7.0 - 0.45, 8.35, 0.86), 0.9, 0.62, SIGN + 'quiet.png')
    posts(plain('old iron', hexc('#4a4f4c'), 0.5, 0.6), surface('foot stone', 'acg_concrete034', 0.8, (0.6, 0.57, 0.52), 0.3))
    # A long wooden bench by the right wall, shoes not included.
    for u in (-1.1, 0, 1.1):
        for v in (-.28, .28):
            box(9.3 + v, 1.4 + u, 0, 0.09, 0.09, 0.4, wood, 'near')
    for i in range(5):
        box(9.3 - 0.32 + i * 0.16, 1.4, 0.4, 0.145, 2.7, 0.045, wood, 'near')

    # ------------------------------------------------ lanterns on their lines
    rope = plain('line', hexc('#3a3632'), 0.8)
    pole = plain('pole', hexc('#5b4a38'), 0.7)
    for sx, x0, x1 in ((-1, -7.4, -9.6), (1, 7.4, 9.6)):
        ys = (-14, -5, 4, 13.5)
        for x in (x0, x1):
            for y in ys:
                tube([(x, y, 0), (x, y, 3.75)], 0.035, pole, 'far', 7)
            for i in range(3):
                lanterns((x, ys[i], 3.7), (x, ys[i + 1], 3.7), 11, rope, i * 3 + int(x))
    for i, y in enumerate((14.4,)):
        lanterns((-7.4, y, 4.5), (7.4, y, 4.5), 19, rope, i + 2, 0.5, tagged=False)
        for x in (-7.4, 7.4):
            tube([(x, y, 0), (x, y, 4.35)], 0.04, pole, 'far', 7)

    # ------------------------------------------------ trees
    pine = pines()
    red = whole('kr_culture_00021196')
    broad = parts('jacaranda_tree')
    leaves_of = 'leaves'
    maple = autumn(broad, leaves_of, [(3.4, 0.5, 0.2), (3.7, 1.15, 0.2), (3.7, 2.1, 0.28), (2.6, 0.32, 0.18)])
    seen = []

    def tree(m, x, y, k, turn, layer='mid'):
        seen.append((x, y))
        return put(m, x, y, height(x, y) - 0.1, turn, k, layer, name='tree')
    tree(maple[0], -10.6, 8.6, 0.5, 0.3)
    tree(maple[2], 11.4, 6.2, 0.56, 2.2)
    tree(maple[1], 11.6, -7.6, 0.44, 4.0)
    tree(maple[3], -10.6, -5.2, 0.5, 5.2)
    tree(red, -12.0, 1.5, 1.75, 1.0)
    tree(maple[2], -6.5, -14.0, 0.5, 1.0)
    n = 0.4 if quick else 1

    def ring(near, far):
        def where(r):
            a, d = r.random() * 2 * pi, near + (far - near) * r.random() ** 0.7
            x, y = d * math.sin(a), d * math.cos(a) + 4
            if abs(x) < 13.8 and -17.5 < y < 41 or abs(x) > 90 or y > 100 or y < -85:
                return None
            if x < 0 and abs(y - 14.5) < 11 and x > -26:
                return None
            if abs(x) < 4 and -40 < y < 0:
                return None
            return x, y
        return where
    scatter(int(120 * n), maple + maple[:2], ring(17, 50), height, 'far', (0.45, 0.8), 21, 3.4, 0.03, 0.15, seen)
    scatter(int(60 * n), [red], ring(16, 60), height, 'far', (1.4, 2.4), 23, 3.0, 0.05, 0.1, seen)
    scatter(int(1500 * n), maple + [pine[0], pine[2], pine[1]] * 2 + broad, ring(24, 112), height, 'far', (0.55, 1.0), 22, 2.7, 0.02, 0.2, seen)

    # ------------------------------------------------ what lies on the ground
    cols = ('#a8281a', '#c8481c', '#d8902a', '#8a2016', '#b8641e', '#e0b040')
    leaves = [leaf(i, cols) for i in range(6)]
    fern, shrub, bush = parts('fern_02'), parts('shrub_02'), parts('kr_culture_00021033', 'LOD1')

    def edge(near, far, least):
        def where(r):
            a, d = r.random() * 2 * pi, near + (far - near) * r.random()
            x, y = d * math.sin(a), d * math.cos(a)
            return (x, y) if wild(x, y) > least + 0.4 * r.random() and not (abs(x) < 3.5 and y < 0) else None
        return where
    scatter(int(260 * n), bush, edge(12, 40, 0.4), height, 'far', (0.6, 1.4), 33, 0, 0.1)
    scatter(int(500 * n), fern, edge(12, 36, 0.4), height, 'far', (0.6, 1.2), 31, 0, 0.12)
    drift = [patch(leaves, 150, 0.8, i) for i in range(4)]
    scatter(int(2200 * n), drift, edge(9, 36, 0.12), lambda x, y: height(x, y) + 0.015, 'ground', (0.8, 1.5), 36, 0, 0.1)

    def fallen(r):
        x, y = r.gauss(0, 10), r.gauss(0, 11)
        if abs(x) < 3.4 and abs(y) < 7.2 and r.random() < 0.95 or abs(x) > 24 or abs(y) > 26:
            return None
        # Swept towards the walls.
        return (x, y) if r.random() < 0.1 + 0.9 * smooth(6, 12, abs(x)) else None
    scatter(int(9000 * n), leaves, fallen, lambda x, y: height(x, y) + 0.012, 'ground', (0.8, 1.5), 35, 0, 0.35)

    # The sun is behind the player's right shoulder and lights the hall.
    sky(37, 132, 0.45, 9.0, 0.6, 2.0, (1.0, 0.97, 0.94), 0.4, 3.1, (2.6, 2.3, 2.0), (0.36, 0.44, 0.58))
    bpy.data.lights['sun'].color = (1.0, 0.8, 0.56)
    s.cycles.max_bounces = 7


if __name__ == '__main__':
    run('temple', build, height)

"""아파트 공터: the paved lot between old blocks of flats, just after sunset."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from town import *


def height(x, y):
    tiny = noise.noise(Vector((x * 0.9, y * 0.9, 1.0))) * 0.012 * smooth(3.3, 5, abs(x))
    return tiny


def tarmac(x, y):
    """Where the paving of the lot ends and the car park begins."""
    return 1.0 if abs(x) > 9.0 or y > 13.2 or y < -13.2 else 0.0


def build(quick=False):
    s = reset(9)
    r = random.Random(8)
    steel = plain('steel', hexc('#9aa0a4'), 0.35, 0.9)
    kerb = surface('kerb', 'acg_concrete034', 1.1, (0.62, 0.61, 0.58), 0.3, 1.0, 0.6, 0.4)
    paint_w = plain('road paint', hexc('#d6d4cc'), 0.7)
    wall = surface('flat wall', 'acg_concrete034', 5.0, (0.8, 0.72, 0.58), 0.5, 1.0, 0.3, 0.3)
    wall2 = surface('flat wall 2', 'acg_concrete034', 5.0, (0.78, 0.76, 0.72), 0.5, 1.0, 0.3, 0.3)
    trim = plain('flat trim', hexc('#8a5a48'), 0.8)

    paving = surface('paving', 'acg_pavingstones136', 1.6, (0.86, 0.8, 0.8), 0.55, 0.92, 0.5, 0.3)
    ground_mix(paving, 'acg_asphalt031', 2.4, (0.34, 0.35, 0.38))
    land = terrain(height, paving, (110, 120), 0.5)
    mark(land, tarmac)
    for x in (-9.0, 9.0):
        box(x, 0, -0.1, 0.16, 26.4, 0.2, kerb, 'ground', bevel=0.02)
    for a, b in ((-9.0, -1.6), (1.6, 9.0)):
        box((a + b) / 2, 13.2, -0.1, b - a, 0.16, 0.2, kerb, 'ground', bevel=0.02)
    box(0, -13.2, -0.1, 18, 0.16, 0.2, kerb, 'ground', bevel=0.02)
    # Stalls along the front block, one car asleep under its cover.
    for i in range(9):
        box(-10 + i * 2.5, 19.2, 0.012, 0.1, 5.0, 0.004, paint_w, 'far')
    for i, c in ((0, (.75, .78, .85)), (1, (.95, .92, .85)), (3, (.55, .6, .7)), (6, (1.0, .98, .95)), (7, (.7, .72, .74))):
        car(-8.75 + i * 2.5, 19.1, pi if i % 2 else 0, c)
    for i, c in ((0, (.9, .9, .92)), (2, (.6, .66, .78))):
        car(14.0 + (i == 2) * 0, -9.5 + i * 2.6, pi / 2, c)

    # ------------------------------------------------ the blocks
    night = 0.52
    flats(1.8, 25.5, 0, 12, 5, wall, trim, night, 3, '103')
    flats(-26, 9.0, -pi / 2 + pi, 10, 5, wall2, trim, night, 5, '104')
    flats(3, -33, pi, 12, 5, wall, trim, night, 7, '105')
    for x, y, t, w, h, k in ((-46, 118, 0.15, 48, 92, 1), (8, 135, 0.0, 34, 108, 2), (52, 112, -0.2, 46, 96, 1), (92, 88, -0.7, 40, 104, 2), (-98, 84, 0.8, 44, 98, 2), (112, 10, -pi / 2, 44, 92, 1)):
        far_tower(x, y, t, w, h, 'tower%d' % k, 0.42)

    # Shops and a school in between, and street trees, down to the horizon.
    for i in range(16):
        q, d = 2 * pi * (i + r.random() * .6) / 16, r.uniform(62, 80)
        bx, by = d * math.sin(q), 5 + d * math.cos(q)
        far_tower(bx, by, -q, r.uniform(22, 34), r.uniform(11, 19), 'tower3', 0.5)

    # ------------------------------------------------ the lot
    posts(steel, plain('water bag', hexc('#c9702a'), 0.55))
    clothes_bin(-4.62, 0.05, 0.0)
    recycling(-13.6, 6.2, pi / 2 * 0 + 0.0)
    playground(13.2, 6.0, -0.5)
    swings(15.4, 0.2, pi / 2 + 0.1)
    bench(7.9, 2.6, -pi / 2)
    bench(7.9, -0.6, -pi / 2)
    chair = whole('plastic_monobloc_chair_01')
    for x, y, t in ((-7.6, -2.6, 1.2), (-7.9, -3.7, 1.9), (-6.9, 3.9, 0.7)):
        put(chair, x, y, 0, t, 1, 'near', name='chair')
    put(parts('metal_trash_can')[0], 7.9, 4.6, 0, 0.3, 1, 'near', name='can')
    put(parts('water_manhole_cover')[0], -1.9, 9.6, 0.004, 0.3, 1, 'ground', name='manhole')
    put(parts('utility_box_01')[0], 8.4, 13.9, 0, pi, 1.2, 'far', name='box')
    utility_pole(-10.4, 13.9, 0.25, (
        (-1.0, .24, (-60, 46, 12.5), 1.3), (0, .24, (-60, 47, 12.5), 1.3), (1.0, .24, (-60, 48, 12.5), 1.3),
        (-1.0, .24, (40, 14.6, 11.4), 1.4), (0, .24, (40, 15.2, 11.4), 1.4), (1.0, .24, (40, 15.8, 11.4), 1.4),
        (-.5, 2.85, (13, 26.5, 9.0), 1.0), (.5, 2.85, (-16, 26.0, 8.0), .7), (0, 4.6, (-24, 12, 8.8), .8), (.2, 4.7, (3, 25.4, 6.4), .9)))
    rope = plain('cord', hexc('#d8d4c8'), 0.8)

    # ------------------------------------------------ green
    broad = parts('jacaranda_tree')
    red = whole('kr_culture_00021196')
    seen = []

    def tree(m, x, y, k, turn, layer='mid'):
        seen.append((x, y))
        # Trees stand in square pits with a kerb.
        for a, b, w, d in ((-.7, 0, .12, 1.5), (.7, 0, .12, 1.5), (0, -.7, 1.5, .12), (0, .7, 1.5, .12)):
            box(x + a, y + b, 0, w, d, 0.14, kerb, 'far')
        box(x, y, 0.0, 1.3, 1.3, 0.09, plain('pit soil', hexc('#3a2e22'), 1.0), 'far')
        return put(m, x, y, 0.0, turn, k, layer, name='tree')
    tree(broad[0], -8.6, 15.2, 0.46, 0.3)
    tree(broad[0], 8.2, 15.4, 0.42, 2.0)
    tree(broad[0], 10.6, 9.6, 0.4, 3.0)
    tree(red, -10.6, -2.2, 1.6, 1.0)
    tree(broad[0], 10.4, -5.4, 0.44, 4.2)
    tree(broad[0], -10.6, -9.6, 0.46, 5.0)
    tree(broad[0], 3.4, -15.2, 0.44, 1.0)
    hang(SIGN + 'notice.png', (-4.1, 12.9, 2.75), (4.1, 12.9, 2.75), 0.96, rope)
    for x in (-4.1, 4.1):
        tube([(x, 12.9, 0), (x, 12.9, 2.85)], 0.03, steel, 'far', 8)
    for x, y in ((-22, 15.5), (-19, -14), (-14, 30), (20, 21.5), (24, 8), (22, -14), (-20, -22), (14, -22), (30, 30), (-34, 34)):
        tree(broad[0] if r.random() < .7 else red, x, y, 0.5 if r.random() < .5 else 0.4, r.random() * 6, 'far')
    for i in range(70):
        q, d = r.random() * 2 * pi, r.uniform(40, 60)
        put(broad[0], d * math.sin(q), 5 + d * math.cos(q), 0, r.random() * 6, r.uniform(0.4, 0.62), 'far', name='street tree')
    bush = [recolour(m.copy(), m.materials[0]) for m in parts('kr_culture_00021033', 'LOD1')]
    for x0, y0, x1, y1 in ((-9.6, 22.6, 24, 22.6), (-9.5, -13.9, 9.5, -13.9), (9.8, -13, 9.8, -7), (18, -12, 18, 14), (-20.5, -8, -20.5, 26)):
        n = int(math.hypot(x1 - x0, y1 - y0) / 0.44)
        for i in range(n):
            t = (i + 0.5) / n
            x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
            put(r.choice(bush), x + r.gauss(0, .05), y + r.gauss(0, .05), -0.05, r.random() * 6, (0.62, 0.62, 0.55), 'far', name='hedge')
    leaves = [leaf(i, ('#8a6a2a', '#a8842f', '#6b4a22', '#54602a')) for i in range(4)]

    def fallen(r):
        x, y = r.uniform(-14, 14), r.uniform(-15, 17)
        return None if abs(x) < 3.6 and abs(y) < 7.2 and r.random() < 0.93 else (x, y)
    scatter(700, leaves, fallen, lambda x, y: height(x, y) + 0.014, 'ground', (0.7, 1.2), 35, 0, 0.35)

    # ------------------------------------------------ dusk
    sky(1.0, -52, 0.36, 0, 0.6, 1.6, (0.62, 0.74, 1.3), 0.5, 5.3, (1.3, 0.62, 0.55))
    lampm = whole('street_lamp_01')
    warm = (1.0, 0.72, 0.42)
    for i, (x, y, t) in enumerate(((-8.3, 9.8, pi / 2), (8.3, 9.4, -pi / 2), (8.4, -4.4, -pi / 2), (-8.4, -6.2, pi / 2))):
        put(lampm, x, y, 0, t, 1.2, 'far', name='lamp')
        q = turned(x, y, t)(0, 0, 0)
        d = 1 if x < 0 else -1
        lamp('SPOT', (x + d * 0.35, y, 4.75), 900, warm, 0.12, (x + d * 2.6, y * 0.7, 0), 150)
        lamp('POINT', (x + d * 0.35, y, 4.35), 110, warm, 0.1)
    for x, y in ((17, 16.4), (-16, 22), (19, -3), (-17, -12), (14, 40)):
        put(lampm, x, y, 0, 0, 1.2, 'far', name='lamp')
        lamp('POINT', (x, y - .3, 4.5), 420, warm, 0.12)
    # Entrance lights spill over the path in front of the block.
    for a in (-13.0, -1.9, 9.2, 20.3):
        lamp('POINT', (a + 1.8, 24.2, 2.2), 40, (1, .84, .6), 0.15)
    lamp('AREA', (-13.6, 6.2, 2.0), 60, (0.85, 0.95, 1.0), 1.6, (-13.6, 6.2, 0))
    s.cycles.max_bounces = 6


if __name__ == '__main__':
    run('apartment', build, height)

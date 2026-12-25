"""복지회관: the green court in front of a community centre, a bright afternoon."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from town import *


def height(x, y):
    d = math.hypot(x, y - 10)
    hill = smooth(75, 190, d) * (22 + 26 * noise.noise(Vector((x * 0.012, y * 0.012, 2.0))))
    return max(0, hill) + noise.noise(Vector((x * 0.9, y * 0.9, 1.0))) * 0.01 * smooth(3.3, 5, abs(x))


def yard(x, y):
    """Paving beyond the red run-off."""
    return 1.0 if abs(x) > 8.6 or y > 12.0 or y < -12.6 else 0.0


def road(x, y):
    return 1.0 if abs(x) > 16.4 or y < -15.0 or y > 33 else 0.0


def slope_green(x, y):
    return smooth(62, 72, math.hypot(x, y - 10) + 5 * noise.noise(Vector((x * .06, y * .06, 3))))


def build(quick=False):
    s = reset(4)
    r = random.Random(6)
    white = plain('white steel', hexc('#e4e5e2'), 0.4, 0.3)
    con = surface('concrete', 'acg_concrete034', 1.8, (0.74, 0.73, 0.69), 0.3, 1.0, 0.5, 0.35)
    red = bricks('red brick')
    red2 = bricks('brown brick', ('#85523a', '#6f4230'))
    red3 = bricks('buff brick', ('#a9764f', '#97663f'))
    alu = plain('alu', hexc('#d9dcdd'), 0.3, 0.6)
    glass = plain('day glass', (0.03, 0.045, 0.055), 0.04)
    navy = plain('navy board', hexc('#183a6b'), 0.5)

    base = surface('run-off', 'acg_asphalt031', 1.6, (0.62, 0.24, 0.17), 0.3, 1.25, 0.35, 0.2)
    ground_mix(base, 'acg_asphalt031', 1.6, (0.12, 0.33, 0.2), rect=(4.6, 8.6))
    ground_mix(base, 'acg_pavingstones136', 1.5, (0.62, 0.6, 0.62), 'yard')
    ground_mix(base, 'acg_asphalt031', 2.4, (0.2, 0.2, 0.205), 'road')
    ground_mix(base, 'acg_ground111', 3.7, (0.07, 0.085, 0.03), 'slope')
    land = terrain(height, base, (200, 200), 0.5 if not quick else 0.5)
    mark(land, yard, 'yard')
    mark(land, road, 'road')
    mark(land, slope_green, 'slope')
    for a in ((-8.6, -0.3, 0.14, 24.6), (8.6, -0.3, 0.14, 24.6)):
        box(a[0], a[1], -0.1, a[2], a[3], 0.17, con, 'ground', bevel=0.02)
    for y in (12.0, -12.6):
        box(0, y, -0.1, 17.3, 0.14, 0.17, con, 'ground', bevel=0.02)

    # ------------------------------------------------ the centre itself
    B = Local(2.0, 22.0, 0)
    H, W = 3.6, 36.0
    B.box(-11.5, 5, 0, 13, 10, 3 * H + 0.4, red)
    B.box(11.5, 5, 0, 13, 10, 3 * H + 0.4, red)
    B.box(0, 5.6, 0, 10, 9.6, 3 * H + 1.6, con)
    for a in (-11.5, 11.5):
        B.box(a, 5, 3 * H + 0.4, 13.3, 10.3, 0.3, con)
        for f in (1, 2):
            B.box(a, 5, f * H + 0.05, 13.08, 10.08, 0.28, con)
    B.box(0, 5.6, 3 * H + 1.6, 10.3, 9.9, 0.28, con)
    for side in (-11.5, 11.5):
        for f in range(3):
            for i in range(4):
                window(B, side + (i - 1.5) * 3.1, f * H + 1.0, 2.3, 1.75, alu, glass, 3, con)
    # Glass front with the stairs behind it.
    B.sheet(-4.2, 4.2, 0.78, 0.1, 3 * H - 0.4, glass)
    for i in range(9):
        B.box(-4.2 + i * 1.05, 0.74, 0.1, 0.07, 0.1, 3 * H - 0.5, alu)
    for z in (2.5, 3.55, 5.2, 7.1, 8.8, 3 * H - 0.45):
        B.box(0, 0.74, z, 8.5, 0.1, 0.08, alu)
    B.box(0, 0.7, 3 * H - 0.3, 9.2, 0.18, 1.5, navy)
    sheet([B.at(-4.4, 0.59, 3 * H - 0.12), B.at(4.4, 0.59, 3 * H - 0.12), B.at(4.4, 0.59, 3 * H + 0.98), B.at(-4.4, 0.59, 3 * H + 0.98)],
          picture('welfare', SIGN + 'welfare.png', 0.5, 0.0, True), 'far')
    B.box(0, -1.2, 3.1, 7.4, 4.0, 0.28, con)
    for a in (-3.3, 3.3):
        B.tube([(a, -2.9, 0), (a, -2.9, 3.1)], 0.17, white, 16)
    for i in range(3):
        B.box(0, -1.9 - i * 0.34 + 0.6, 0, 6.6, 3.6 - i * 0.02, 0.45 - i * 0.15, con)
    # The ramp, with a rail on either side.
    add('ramp', [B.at(3.4, -3.3, 0.45), B.at(3.4, -1.9, 0.45), B.at(10.4, -1.9, 0.02), B.at(10.4, -3.3, 0.02), B.at(3.4, -3.3, 0), B.at(10.4, -3.3, 0)],
        [(0, 3, 2, 1), (4, 5, 3, 0)], con, 'far')
    for b in (-3.3, -1.9):
        B.tube([(3.4, b, 1.35), (10.4, b, 0.92)], 0.022, alu)
        for i in range(6):
            a = 3.4 + i * 1.4
            z = 0.45 - 0.43 * i / 5
            B.tube([(a, b, z), (a, b, z + 0.9)], 0.018, alu)
    hang(SIGN + 'senior.png', (-15.6, 21.8, 7.05), (-3.4, 21.8, 7.05), 1.35, plain('cord', hexc('#d8d4c8'), 0.8))
    for x, t in ((-3.4, 1), (7.6, 2)):
        for i in range(2):
            put(whole('planter_pot_clay'), x + i * .5, 17.6, 0, i, 2.0, 'far', name='pot')
            put(parts('shrub_02')[0], x + i * .5, 17.6, 0.36, i * 2, 0.22, 'far', name='potted')

    # ------------------------------------------------ around the court
    posts(white, plain('water bag', hexc('#2a62b0'), 0.55))
    vending(-4.6, 0.02, pi / 4)
    pergola(-11.6, 6.6, pi / 2)
    low_deck(-11.6, 7.6, 0, 'far')
    low_deck(-7.5, 3.4, pi / 2 + 0.06)
    chair = whole('plastic_monobloc_chair_01')
    for x, y, t in ((-7.2, 0.6, 1.4), (-7.4, -0.5, 1.8), (-10.6, 4.4, 0.2), (7.3, -3.0, -1.4)):
        put(chair, x, y, 0, t, 1, 'near' if abs(x) < 8.5 else 'far', name='chair')
    put(whole('wooden_picnic_table'), 11.6, 4.0, 0, 0.1, 1, 'far', name='picnic')
    bench(7.8, 1.8, -pi / 2)
    bench(7.8, -1.0, -pi / 2)
    put(parts('metal_trash_can')[0], 7.8, 3.8, 0, 0.3, 1, 'near', name='can')
    flagpole(7.0, 14.6, 8.2, SIGN + 'flag.png')
    flagpole(9.2, 14.6, 7.4, None, '#2f8a4c')
    flagpole(4.8, 14.6, 7.4, None, '#2a62b0')
    box(7.0, 14.6, 0, 5.6, 1.0, 0.42, con, 'far', bevel=0.03)
    hang(SIGN + 'class.png', (-8.9, 12.7, 2.2), (-2.8, 12.7, 2.2), 0.86, plain('cord', hexc('#d8d4c8'), 0.8))
    for x in (-8.9, -2.8):
        tube([(x, 12.7, 0), (x, 12.7, 2.3)], 0.03, white, 'far', 8)
    for i, c in enumerate(((.85, .87, .92), (.95, .93, .86), (.62, .7, .82))):
        car(20.0 + i * 2.7, 16.6, pi * (i % 2), c)

    # The lane outside, with everybody's cars along it.
    for i, (x, y, t) in enumerate(((-19.4, -7.0, 0.0), (-19.3, 0.2, pi), (-19.5, 13.6, 0.0), (19.8, -8.6, 0.0), (19.6, 3.4, pi), (-6.0, -18.6, pi / 2), (4.0, -18.4, -pi / 2))):
        car(x, y, t, ((.85, .87, .92), (.6, .66, .78), (.95, .93, .86), (.5, .52, .58))[i % 4])
    line = plain('lane paint', hexc('#d9a92c'), 0.7)
    for x in (-24.0, 24.0):
        box(x, 0, 0.012, 0.12, 60, 0.004, line, 'far')
    box(0, -23, 0.012, 60, 0.12, 0.004, line, 'far')

    # ------------------------------------------------ green
    broad = parts('jacaranda_tree')
    red_pine = whole('kr_culture_00021196')
    seen = []

    def tree(m, x, y, k, turn, layer='mid'):
        seen.append((x, y))
        for a, b, w, d in ((-.7, 0, .12, 1.5), (.7, 0, .12, 1.5), (0, -.7, 1.5, .12), (0, .7, 1.5, .12)):
            box(x + a, y + b, 0, w, d, 0.16, con, 'far')
        box(x, y, 0.0, 1.3, 1.3, 0.1, plain('pit soil', hexc('#3a2e22'), 1.0), 'far')
        return put(m, x, y, 0.0, turn, k, layer, name='tree')
    tree(broad[0], -14.4, 14.4, 0.46, 0.3)
    tree(broad[0], 12.6, 9.0, 0.46, 2.0)
    tree(red_pine, 15.8, 13.0, 1.7, 3.0)
    tree(red_pine, -10.3, 0.4, 1.55, 1.0)
    tree(broad[0], 10.6, -4.4, 0.46, 4.2)
    tree(broad[0], -10.4, -8.2, 0.5, 5.0)
    tree(red_pine, 4.0, -14.6, 1.7, 1.0)
    for x, y in ((-14.0, 5), (-13.6, -5), (14.0, -9), (14.2, 0.6), (-26.0, 16.5), (28.5, 8.5), (-26.5, 1.8), (28.8, -6.8), (-2.5, -26.4), (13, -25.6), (-20, 40), (10, 42), (30, 26)):
        tree(broad[0] if r.random() < .6 else red_pine, x, y, 0.5 if r.random() < .5 else 0.45, r.random() * 6, 'far')
    bush = parts('kr_culture_00021033', 'LOD1')
    for x0, y0, x1, y1 in ((-12.5, 20.9, -4, 20.9), (13.6, 20.9, 19.5, 20.9), (-14.8, -12, -14.8, 16), (15.5, -12, 15.5, 11), (-9, -13.4, 9, -13.4)):
        n = int(math.hypot(x1 - x0, y1 - y0) / 0.44)
        for i in range(n):
            t = (i + 0.5) / n
            put(r.choice(bush), x0 + (x1 - x0) * t + r.gauss(0, .05), y0 + (y1 - y0) * t + r.gauss(0, .05), -0.05, r.random() * 6, (0.62, 0.62, 0.55), 'far', name='hedge')
    flower = parts('periwinkle_plant')
    for i in range(70):
        put(r.choice(flower), r.uniform(-8.3, -2), 13.5 + r.random() * .8, 0, r.random() * 6, r.uniform(1.0, 1.8), 'far', name='flower')

    # ------------------------------------------------ the neighbourhood
    fence(-15.6, -12, -15.6, 17)
    fence(-15.6, -14.4, 16.4, -14.4)
    fence(16.4, -14.4, 16.4, 11)
    kinds = (red, red2, red3)
    k = 0
    for x, y, t, w, f in ((-28, 24, 0.0, 12, 4), (-33, 9, pi / 2, 13, 3), (-32, -6, pi / 2, 12, 4), (-27, -26, pi, 13, 3), (-12, -30, pi, 14, 4), (5, -31, pi, 13, 3), (21, -29, pi, 13, 4),
                          (34, -14, -pi / 2, 13, 3), (35, 1, -pi / 2, 12, 4), (36, 16, -pi / 2, 12, 3), (32, 34, 0, 13, 4), (-42, 40, 0.1, 14, 4), (-16, 48, 0, 13, 5), (2, 52, 0, 15, 5), (20, 50, 0, 14, 5)):
        villa(x, y, t, w, f, kinds[k % 3], k)
        k += 1
    utility_pole(-17.2, 18.6, 0.2, (
        (-1.0, .24, (40, 19.5, 11.2), 1.3), (0, .24, (40, 20.0, 11.2), 1.3), (1.0, .24, (40, 20.5, 11.2), 1.3),
        (-1.0, .24, (-18.5, -40, 11.2), 1.5), (1.0, .24, (-16.8, -40, 11.2), 1.5), (.5, 2.85, (-9.5, 22, 9.0), .6), (-.5, 2.85, (-28, 24, 9.5), .6)))
    utility_pole(18.0, -16.4, 1.4, ((-1.0, .24, (19, 60, 11.2), 1.8), (1.0, .24, (20, 60, 11.2), 1.8), (0, 2.85, (-60, -18, 9), 1.5)))
    n = 0.3 if quick else 1

    def slope(r):
        a, d = r.random() * 2 * pi, r.uniform(78, 185)
        return d * math.sin(a), 10 + d * math.cos(a)
    scatter(int(1500 * n), [broad[0], broad[0], red_pine, pines()[1]], slope, height, 'far', (0.8, 1.3), 41, 0, 0.03, 0.4)

    # The sun over the left shoulder. The front of the centre is lit.
    sky(47, -132, 0.5, 9.0, 0.6, 1.3, (0.96, 0.99, 1.05), 0.95, 2.2, (3.4, 3.4, 3.5), (0.3, 0.4, 0.56))
    bpy.data.lights['sun'].color = (1.0, 0.93, 0.82)
    s.cycles.max_bounces = 6


if __name__ == '__main__':
    run('welfare', build, height)

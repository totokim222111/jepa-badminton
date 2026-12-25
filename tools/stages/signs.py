"""Banners, boards and painted numbers for the outdoor stages."""
import os, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter

OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '.cache', 'stages', 'signs')) + '/'
os.makedirs(OUT, exist_ok=True)
F = 'C:/Windows/Fonts/'
BOLD = next(F + f for f in ('NotoSansKR-Black.otf', 'NanumGothicExtraBold.ttf', 'malgunbd.ttf') if os.path.exists(F + f))
TEXT = F + 'malgunbd.ttf'
SERIF = next((F + f for f in ('batang.ttc', 'HANBatangB.ttf', 'gulim.ttc') if os.path.exists(F + f)), BOLD)


def font(size, path=BOLD):
    return ImageFont.truetype(path, size)


def fit(d, text, path, width, size):
    while d.textlength(text, font=font(size, path)) > width:
        size -= 2
    return font(size, path)


def worn(im, amount=10, seed=1):
    r = random.Random(seed)
    g = Image.effect_noise(im.size, 26).convert('L').filter(ImageFilter.GaussianBlur(1.2))
    big = Image.effect_noise((max(2, im.width // 48), max(2, im.height // 48)), 90).convert('L').resize(im.size, Image.BICUBIC)
    a = Image.blend(im, Image.merge('RGB', [g] * 3), amount / 200)
    return Image.composite(a, Image.blend(a, Image.new('RGB', im.size, '#4d4638'), 0.16), big)


def banner(name, w, h, bg, lines, edge=None):
    im = Image.new('RGB', (w, h), bg)
    d = ImageDraw.Draw(im)
    if edge:
        d.rectangle((0, 0, w, h * 0.07), fill=edge)
        d.rectangle((0, h * 0.93, w, h), fill=edge)
    for text, y, size, col, path in lines:
        f = fit(d, text, path, w * 0.92, int(h * size))
        d.text((w / 2, h * y), text, font=f, fill=col, anchor='mm')
    worn(im).save(OUT + name + '.png')


def board(name, w, h, bg, draw, amount=12):
    im = Image.new('RGB', (w, h), bg)
    draw(ImageDraw.Draw(im), im)
    worn(im, amount).save(OUT + name + '.png')


# 약수터
banner('fire', 1536, 224, '#d8231c', [('산 불 조 심', .5, .68, '#ffe94a', BOLD)], None)
banner('club', 1536, 224, '#f4f4ee', [('약수터 배드민턴회   신입 회원 모집   매일 새벽 5시 30분', .5, .42, '#134a9c', BOLD)], '#1b6fc2')


def spring(d, im):
    d.rectangle((18, 18, 1005, 365), outline='#f3ead2', width=8)
    d.text((512, 150), '약 수 터', font=font(170, SERIF), fill='#f6eed8', anchor='mm')
    d.text((512, 300), '해발 218 m   ·   정상까지 1.4 km', font=font(48, TEXT), fill='#e8dcb8', anchor='mm')


def water(d, im):
    d.rectangle((0, 0, 640, 120), fill='#1565b0')
    d.text((320, 60), '먹는물 공동시설 수질검사 결과', font=font(38, TEXT), fill='white', anchor='mm')
    rows = [('검사일', '12월 1일'), ('일반세균', '불검출'), ('총대장균군', '불검출'), ('질산성 질소', '1.2 mg/L'), ('탁도', '0.08 NTU')]
    for i, (a, b) in enumerate(rows):
        y = 180 + i * 84
        d.line((30, y + 42, 610, y + 42), fill='#9aa7b2', width=2)
        d.text((50, y), a, font=font(38, TEXT), fill='#1c2730', anchor='lm')
        d.text((590, y), b, font=font(38, TEXT), fill='#1c2730', anchor='rm')
    d.rounded_rectangle((120, 620, 520, 760), 24, fill='#1c8a3f')
    d.text((320, 690), '음용 적합', font=font(74), fill='white', anchor='mm')


def rules(d, im):
    d.text((320, 70), '운동기구 이용 안내', font=font(48, TEXT), fill='#fff', anchor='mm')
    for i, s in enumerate(['1. 준비 운동을 충분히 합시다', '2. 기구는 양보하며 씁시다', '3. 큰 소리로 야호 금지', '4. 쓰레기는 되가져갑시다', '5. 셔틀콕은 주워 갑시다']):
        d.text((50, 170 + i * 74), s, font=font(36, TEXT), fill='#eef6e6', anchor='lm')


def clock(d, im):
    d.ellipse((6, 6, 506, 506), fill='#23313d')
    d.ellipse((30, 30, 482, 482), fill='#f5f4ee')
    import math
    for i in range(1, 13):
        a = math.radians(i * 30 - 90)
        d.text((256 + 180 * math.cos(a), 256 + 180 * math.sin(a)), str(i), font=font(48, TEXT), fill='#1a1a1a', anchor='mm')
    for a, l, w in ((195, 110, 16), (180, 165, 10)):
        r = math.radians(a - 90)
        d.line((256, 256, 256 + l * math.cos(r), 256 + l * math.sin(r)), fill='#111', width=w)
    d.text((256, 340), '약수터회 기증', font=font(24, TEXT), fill='#2160a8', anchor='mm')


board('spring', 1024, 384, '#4a2f1b', spring, 22)
board('water', 640, 800, '#f7f8f6', water)
board('rules', 640, 560, '#2c6b3f', rules)
board('clock', 512, 512, '#000', clock, 4)

# 산사
def hall(d, im):
    d.rectangle((14, 14, 881, 369), outline='#b48a3c', width=12)
    d.text((448, 192), '殿雄大', font=font(236, SERIF), fill='#ecd9a0', anchor='mm')


def quiet(d, im):
    d.text((256, 110), '정 숙', font=font(110, SERIF), fill='#f4ead0', anchor='mm')
    d.text((256, 230), '스님들께서 수행 중입니다', font=font(34, TEXT), fill='#f0e4c4', anchor='mm')
    d.text((256, 290), '(배드민턴은 살살)', font=font(34, TEXT), fill='#f0e4c4', anchor='mm')


board('hall', 896, 384, '#15130f', hall, 14)
board('quiet', 512, 352, '#4c3520', quiet, 22)

# 아파트
def number(n):
    def go(d, im):
        d.text((256, 256), n, font=font(210), fill='#f2f0ea', anchor='mm')
    return go


for n in ('103', '104', '105'):
    im = Image.new('RGBA', (512, 512), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((256, 256), n, font=font(230), fill=(240, 238, 230, 255), anchor='mm')
    im.save(OUT + 'no' + n + '.png')


def clothes(d, im):
    d.text((256, 90), '헌 옷', font=font(120), fill='#fff', anchor='mm')
    d.text((256, 215), '수 거 함', font=font(100), fill='#fff', anchor='mm')
    d.text((256, 330), '의류 · 신발 · 가방 · 이불', font=font(36, TEXT), fill='#ffe871', anchor='mm')
    d.text((256, 385), '솜이불 · 베개는 넣지 마세요', font=font(30, TEXT), fill='#fff', anchor='mm')


board('clothes', 512, 448, '#1d7a45', clothes, 16)
banner('recycle', 1024, 160, '#1c6fb5', [('재 활 용  분 리 수 거 장', .5, .6, '#fff', BOLD)])
banner('notice', 1536, 224, '#e3b92c', [('경 축   103동 배드민턴 동호회   구청장배 3위 입상', .5, .46, '#8f1a14', BOLD)], '#8f1a14')

# 복지회관
def welfare(d, im):
    d.text((768, 96), '행복동 종합복지회관', font=font(140, BOLD), fill='#f3f3f0', anchor='mm')


im = Image.new('RGBA', (1536, 192), (0, 0, 0, 0))
welfare(ImageDraw.Draw(im), im)
im.save(OUT + 'welfare.png')
banner('senior', 1536, 224, '#ffffff', [('제12회 행복동 어르신 배드민턴 대회', .5, .5, '#1450a0', BOLD)], '#e23b2e')
banner('class', 1536, 224, '#fff3a8', [('노래교실 · 스마트폰교실 · 장구교실  수강생 모집', .5, .44, '#7a1fa0', BOLD)], '#ff8a1f')


def vending(d, im):
    d.rectangle((0, 0, 512, 170), fill='#b3141b')
    d.text((256, 85), '시원한 음료', font=font(76), fill='#fff', anchor='mm')
    cols = ['#d42a2a', '#1f7f3b', '#e8a413', '#1a56b0', '#7a3b1c', '#f0f0f0', '#23a0c0', '#d65a9a']
    r = random.Random(4)
    for row in range(3):
        y = 200 + row * 160
        d.rectangle((26, y, 486, y + 136), fill='#eaf2f6')
        for i in range(7):
            x = 44 + i * 63
            c = r.choice(cols)
            d.rounded_rectangle((x, y + 14, x + 42, y + 96), 8, fill=c)
            d.rectangle((x + 4, y + 40, x + 38, y + 62), fill='#ffffff')
            d.rectangle((x + 4, y + 106, x + 38, y + 124), fill='#1f8f4a')
    d.rectangle((26, 700, 330, 880), fill='#c9d2d8')
    d.rectangle((370, 700, 486, 880), fill='#2a2f35')
    d.rectangle((60, 912, 452, 1000), fill='#15181c')


board('vending', 512, 1024, '#c5161d', vending, 3)
print(sorted(os.listdir(OUT)), BOLD, SERIF)


# What shows through windows after dark, from behind sliding panes.
def room(i):
    import numpy as np
    r = np.random.default_rng(100 + i)
    W, H = 384, 224
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    lit = i < 9
    warm = [(1, .78, .5), (1, .86, .66), (.92, .97, 1), (1, .82, .56), (.95, .98, 1), (1, .9, .74), (.55, .68, 1), (1, .8, .52), (.96, 1, .96)][i % 9]
    base = np.zeros((H, W, 3), np.float32)
    lamp = W * r.uniform(.3, .7)
    glow = 0.35 + 0.75 * np.exp(-(((x - lamp) / 150) ** 2 + ((y - 22) / 90) ** 2))
    base += (glow * (1 - 0.35 * y / H))[..., None] * np.array(warm)
    # Furniture against the far wall, a picture, a plant on the balcony.
    for _ in range(r.integers(2, 5)):
        a, w, h = r.integers(10, W - 90), r.integers(30, 90), r.integers(40, 130)
        base[H - h:, a:a + w] *= r.uniform(.35, .8)
    a = r.integers(40, W - 90)
    base[60:100, a:a + 44] *= r.uniform(.5, .9)
    fold = 0.82 + 0.18 * np.sin(x / r.uniform(4, 7) + 2 * np.sin(y / 90))
    cols = [(1, .93, .8), (.86, .92, 1), (1, .8, .7), (.88, 1, .86), (.96, .96, .96)]
    for side in (0, 1):
        c = W * r.choice([0, 0.12, 0.22, 0.5])
        m = x < c if side == 0 else x > W - c
        base[m] = (base[m] * 0.25 + 0.42 * np.array(warm) * np.array(cols[r.integers(5)])) * fold[m][:, None]
    if not lit:
        base = base * 0.03 + np.array((.016, .02, .028))
    if i == 6:
        base *= 0.45
    # Four sliding panes: frames, and a faint sheen on every other one.
    for k in range(4):
        a = int(W * k / 4)
        base[:, a:a + W // 4] *= 1.0 if k % 2 else 0.9
    im = Image.fromarray((np.clip(base, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.1))
    im.save(OUT + 'room%d.png' % i)


for i in range(12):
    room(i)


def tower(name, cols, rows, seed, share):
    """A block of flats far away: walls in one picture, lights in another."""
    r = random.Random(seed)
    cw, ch = 34, 28
    W, H = cols * cw, rows * ch
    wall = Image.new('RGB', (W, H), '#8f939c')
    light = Image.new('RGB', (W, H), '#000')
    a, b = ImageDraw.Draw(wall), ImageDraw.Draw(light)
    for c in range(cols):
        stair = c % 5 == 2
        if stair:
            a.rectangle((c * cw, 0, c * cw + cw, H), fill='#6f747f')
        for k in range(rows):
            x, y = c * cw, k * ch
            a.line((x, y, x + cw, y), fill='#a7abb3', width=2)
            if stair:
                a.rectangle((x + 12, y + 8, x + 22, y + 18), fill='#1c222c')
                if r.random() < .3:
                    b.rectangle((x + 12, y + 8, x + 22, y + 18), fill='#c8d8e8')
                continue
            a.rectangle((x + 3, y + 6, x + cw - 4, y + 22), fill='#232a36')
            if r.random() < share:
                col = r.choice(['#ffc98a', '#ffd9a8', '#fff0d8', '#e8f0ff', '#ffbf78', '#ffe2b8'])
                f = r.uniform(.45, 1)
                col = tuple(int(int(col[i:i + 2], 16) * f) for i in (1, 3, 5))
                w = r.choice([cw - 4, cw - 4, cw // 2])
                b.rectangle((x + 3, y + 6, x + w, y + 22), fill=col)
            a.line((x + cw // 2, y + 6, x + cw // 2, y + 22), fill='#7a808a')
            b.line((x + cw // 2, y + 6, x + cw // 2, y + 22), fill='#000')
    wall.save(OUT + name + '-wall.png')
    light.save(OUT + name + '-light.png')


tower('tower1', 20, 29, 1, .5)
tower('tower2', 15, 35, 2, .46)
tower('tower3', 14, 5, 3, .55)


# 태극기, drawn to its official proportions.
def flag():
    import math
    W, H = 1080, 720
    im = Image.new('RGB', (W, H), 'white')
    d = ImageDraw.Draw(im)
    R = H / 4
    cx, cy = W / 2, H / 2
    t = math.atan2(2, 3)
    red, blue, black = '#cd2e3a', '#0047a0', '#000000'
    big = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    b = ImageDraw.Draw(big)
    deg = math.degrees(t)
    b.pieslice((cx - R, cy - R, cx + R, cy + R), 180 + deg, 360 + deg, fill=red)
    b.pieslice((cx - R, cy - R, cx + R, cy + R), deg, 180 + deg, fill=blue)
    ux, uy = math.cos(t), math.sin(t)
    for s, col in ((-1, red), (1, blue)):
        x, y = cx + s * ux * R / 2, cy + s * uy * R / 2
        b.ellipse((x - R / 2, y - R / 2, x + R / 2, y + R / 2), fill=col)
    im.paste(big, (0, 0), big)
    # Trigrams: 건 upper left, 감 upper right, 리 lower left, 곤 lower right.
    bar, gap, long = H / 24, H / 48, H / 4
    diag = math.hypot(W, H)
    for sx, sy, lines in ((-1, -1, (1, 1, 1)), (1, -1, (0, 1, 0)), (-1, 1, (1, 0, 1)), (1, 1, (0, 0, 0))):
        ang = math.atan2(sy * 2, sx * 3)
        dx, dy = math.cos(ang), math.sin(ang)
        px, py = -dy, dx
        for k, whole in enumerate(lines):
            # The first line of each trigram is the one nearest the centre.
            m = R + H / 8 + bar / 2 + k * (bar + gap)
            for a, c in (((-long / 2, long / 2),) if whole else ((-long / 2, -H / 96), (H / 96, long / 2))):
                q = [(cx + dx * (m + e) + px * f, cy + dy * (m + e) + py * f) for e, f in ((-bar / 2, a), (bar / 2, a), (bar / 2, c), (-bar / 2, c))]
                d.polygon(q, fill=black)
    im.save(OUT + 'flag.png')


flag()

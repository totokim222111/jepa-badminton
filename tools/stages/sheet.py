"""Everything that was packed for one stage, on one picture."""
import sys, os
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
W = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '.cache', 'stages')) + '/'
n = sys.argv[1]
f = Image.open(W + f'pack/{n}-far.png').convert('RGB')
h = int(1600 * f.height / f.width)
s = Image.new('RGB', (1600, h + 720), (255, 0, 255))
s.paste(f.resize((1600, h)), (0, 0))
x = 0
for k in ('ground', 'mid', 'props', 'detail'):
    i = Image.open(W + f'pack/{n}-{k}.png')
    i.thumbnail((700, 700))
    s.paste(i, (x, h + 10), i if i.mode == 'RGBA' else None)
    x += i.width + 8
s.save(W + f'{n}-pack.jpg', quality=88)

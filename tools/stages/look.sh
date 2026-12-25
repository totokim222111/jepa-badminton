#!/bin/sh
# look.sh stage quick|full [exposure] : three trial pictures of a stage in one
# sheet, .cache/stages/<stage>-look.jpg. BLENDER names the program.
cd "$(dirname "$0")"
"${BLENDER:-blender}" -b -P $1.py -- look $2 > ../../.cache/stages/$1.log 2>&1
grep -E "Error|error:|Traceback|line [0-9]+, in|@" ../../.cache/stages/$1.log | tail -12
for n in front left right; do python develop.py $1-$n ${3:-1} 0; done
python - $1 <<'PY'
import sys
from PIL import Image
D='../../.cache/stages/'
s=Image.new('RGB',(1280,720+360))
s.paste(Image.open(D+sys.argv[1]+'-front.jpg'),(0,0))
s.paste(Image.open(D+sys.argv[1]+'-left.jpg').resize((640,360)),(0,720))
s.paste(Image.open(D+sys.argv[1]+'-right.jpg').resize((640,360)),(640,720))
s.save(D+sys.argv[1]+'-look.jpg',quality=88)
PY

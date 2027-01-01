#!/bin/sh
cd /home/claude/gfx; pkill -STOP -f scripts/spr.py; pkill -STOP -x skyc
for k in golfer bdb; do ./bl/bin/python scripts/tailor.py $([ $k = bdb ] && echo noshot) $k 2>&1 | grep -v -E "^Fra|Saved|Time:|^$|Info" | tail -40 | cut -c1-200 & done; wait
pkill -CONT -f scripts/spr.py; pkill -CONT -x skyc
python3 -c "
from PIL import Image
s=Image.new('RGB',(480*4,700))
for i,c in enumerate('abcd'): s.paste(Image.open(f'/home/claude/gfx/out/t12_golfer_{c}.png'),(i*480,0))
s.save('/home/claude/gfx/out/t12.png')"

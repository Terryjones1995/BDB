#!/bin/sh
# look15.sh KIND keys(comma) [shirt] : bare shoulders (or with the shirt) from four sides
cd /home/claude/gfx; ./bl/bin/python scripts/t15.py $@ 2>&1 | grep -E "rror|File" | tail -5
python3 - $2 <<'P'
import sys
from PIL import Image
ks=sys.argv[1].split(','); S=Image.new('RGB',(1680,420*len(ks)))
for j,k in enumerate(ks):
    for i in range(4): S.paste(Image.open(f'/home/claude/gfx/out/t15_{k}_{i}.png').convert('RGB'),(i*420,j*420))
S.save('/home/claude/gfx/out/t15.png')
P

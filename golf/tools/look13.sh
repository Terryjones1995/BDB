#!/bin/sh
# look13.sh KIND keys...   renders plain skinning against settled cloth
cd /home/claude/gfx; K=$1; shift; pkill -STOP -x skyc; ./bl/bin/python scripts/t13.py $K $(echo $@ | tr ' ' ,) 2>&1 | grep -E "Error|error|File" | tail -5; pkill -CONT -x skyc
python3 - $@ <<'P'
import sys
from PIL import Image
ks=sys.argv[1:]; S=Image.new('RGB',(2000,640*len(ks)))
for j,k in enumerate(ks):
    for i,b in enumerate(['','b']): S.paste(Image.open(f'/home/claude/gfx/out/t13_{k}{b}.png').convert('RGB'),(i*1000,j*640))
S.save('/home/claude/gfx/out/t13.png')
P

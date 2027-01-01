#!/bin/sh
# every move of both golfers on one sheet
for w in 0 1; do WHO=$w T=250 ./run.sh c1.cjs 5 through:1.4,late:4,cheer:.3,cheer:.5,cheer:.7,cheer:3.1,sulk:1.2 | tail -2; WHO=$w CLUB=putter T=200 ./run.sh c1.cjs 5 pcheer:.5,psulk:1.2,wait:0 | tail -1; done; python3 - <<'P'
from PIL import Image
S=Image.new('RGB',(10*256,2*560))
for r,w in enumerate(('pl','bdb')):
    n=[f'c_{w}_iron_{a}' for a in('through_1.4','late_4','cheer_.3','cheer_.5','cheer_.7','cheer_3.1','sulk_1.2')]+[f'c_{w}_putter_{a}' for a in('pcheer_.5','psulk_1.2','wait_0')]
    for i,a in enumerate(n):
        im=Image.open(f'shots/{a}.png').convert('RGB').crop((150,60,560,860)); im=im.resize((287,560)); S.paste(im.crop((15,0,271,560)),(i*256,r*560))
S.save('shots/sheet1.png')
P

#!/bin/sh
# all the new trees at full size, then back to the skies
cd /home/claude/gfx
while pgrep -f "turf3.py ground" >/dev/null || pgrep -f "litter.py" >/dev/null; do sleep 4; done
for n in oak1 spruce1 birch1 maple1 pine1 oak2 ash1 spruce2 pine2 maple2 ash2 birch2 oak3 spruce3 pine3 bush1 bush2; do [ -f out/trees2/$n.json ] || nice -n 3 ./bl/bin/python scripts/spr2.py out/trees2 52 24 $n 2>&1 | grep "TREE\|rror" >> out/trees2.log; done
echo all done $(date +%T) >> out/trees2.log

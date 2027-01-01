#!/bin/sh
# dress both golfers, bake their moves, write the game files
cd /home/claude/gfx; ./golfers.sh > out/all.log 2>&1; for k in golfer bdb; do ./bl/bin/python scripts/clips.py $k 2>&1 | grep -E "frames|kept|raw|rror" >> out/all.log & done; wait; echo finished >> out/all.log

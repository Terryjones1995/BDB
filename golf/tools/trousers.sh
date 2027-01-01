#!/bin/sh
cd /home/claude/gfx; for k in golfer bdb; do ./bl/bin/python scripts/t16.py $k 2>&1 | grep -E "rror|trousers [0-9]" & done; wait; ./golfers.sh build | grep -E "verts|rror"; echo finished

#!/bin/sh
# redo only the swing cloth and collar from saved clothes, then rebuild
cd /home/claude/gfx; for k in golfer bdb; do ./bl/bin/python scripts/t14.py $k 2>&1 | grep -E "rror|swing cloth" & done; wait; ./golfers.sh build | grep -E "verts|rror"

#!/bin/sh
# dress both golfers again (unless "build" is given) and write the game files
cd /home/claude/gfx; [ "$1" = build ] || ./dress.sh | tee out/dress.log | grep -E "saved|rror"; pkill -STOP -x skyc
for k in golfer bdb; do ./bl/bin/python scripts/build.py $k 2>&1 | grep -v "^$" | tail -5 | cut -c1-300 & done; wait; pkill -CONT -x skyc; ls -la /home/claude/bdb/golf/assets | grep -E "golfer" | awk '{print $5,$9}'

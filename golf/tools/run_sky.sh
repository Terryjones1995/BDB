#!/bin/sh
# full-size skies, one after another
cd /home/claude/gfx
nice -n 10 ./scripts/skyd 4096 1280 0 2 2 23.4 40 out/skyG0.raw >/dev/null 2>&1; echo park $(date +%T) >> out/sky.log
nice -n 10 ./scripts/skyd 4096 1280 1 2 2 18.3 40 out/skyG1.raw >/dev/null 2>&1; echo pine $(date +%T) >> out/sky.log
nice -n 10 ./scripts/skyd 4096 1280 2 2 2 31.3 40 out/skyG2.raw >/dev/null 2>&1; echo coast $(date +%T) >> out/sky.log

#!/bin/sh
cd /home/claude/gfx
nice -n 5 ./scripts/skyc 4096 1280 0 2 .45 23.4 40 out/skyF0.raw && ./bl/bin/python scripts/pack.py sky out/skyF0.raw 4096 1280 out/sky-park.webp && echo done0
nice -n 5 ./scripts/skyc 4096 1280 1 2 .46 18.3 40 out/skyF1.raw && ./bl/bin/python scripts/pack.py sky out/skyF1.raw 4096 1280 out/sky-pine.webp && echo done1
nice -n 5 ./scripts/skyc 4096 1280 2 2 .45 31.3 40 out/skyF2.raw && ./bl/bin/python scripts/pack.py sky out/skyF2.raw 4096 1280 out/sky-coast.webp && echo done2

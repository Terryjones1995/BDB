#!/bin/sh
# the sky in layers: clouds that move on their own, and a still sky behind them for each theme
cd /home/claude/gfx
L(){ nice -n 4 ./scripts/sky3 "$@" > /dev/null 2>> out/sky3.err; }
LAYER=2 PART=near N=22 VTOP=.70 L 4096 896 0 2 2 23.4 40 out/c_near.raw; echo near $(date +%T) >> out/sky3.log
LAYER=2 PART=far VTOP=.30 L 4096 384 0 2 2 23.4 40 out/c_far.raw; echo far $(date +%T) >> out/sky3.log
LAYER=1 L 4096 1280 0 2 2 23.4 40 out/b_park.raw; echo park $(date +%T) >> out/sky3.log
LAYER=1 L 4096 1280 1 2 2 18.3 40 out/b_pine.raw; echo pine $(date +%T) >> out/sky3.log
LAYER=1 L 4096 1280 2 2 2 31.3 40 out/b_coast.raw; echo coast $(date +%T) >> out/sky3.log

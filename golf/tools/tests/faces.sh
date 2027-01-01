#!/bin/sh
# portraits of both golfers from three sides
for y in 0.35 1.6 3.0; do WHO=1 D=${D:-.95} YAW=$y T=120 ./run.sh f1.cjs 5 finish | tail -1 | cut -c1-200; cp shots/f_bdb_finish.png shots/z_$y.png; WHO=0 D=${D:-.95} YAW=$y T=120 ./run.sh f1.cjs 5 finish | tail -1 | cut -c1-200; cp shots/f_pl_finish.png shots/y_$y.png; done; python3 sheet.py shots/sheet2.png 3 640 520 .1,.1,.9,.9 z_0.35 z_1.6 z_3.0 y_0.35 y_1.6 y_3.0

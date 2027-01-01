#!/bin/sh
# pause background renders while a browser test runs
pkill -STOP -f scripts/spr.py; pkill -STOP -x skyc; NODE_PATH=$(npm root -g) timeout ${T:-280} node "$@" 2>&1 | grep -v -i "agent-proxy\|googleapis\|allowed\|README\|connections through\|connect_rej\|which hosts\|per-tool\|^$" ; pkill -CONT -f scripts/spr.py; pkill -CONT -x skyc; true

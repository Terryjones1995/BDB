#!/bin/sh
# save the work in progress to its own branch on GitHub, without touching main or the working copy
cd /home/claude/bdb || exit 1
rm -rf /tmp/wip && mkdir -p /tmp/wip/golf/tools && cp -r golf /tmp/wip/ && mkdir -p /tmp/wip/golf/tools && cp /home/claude/gfx/scripts/*.py /home/claude/gfx/scripts/*.c /home/claude/gfx/*.sh /tmp/wip/golf/tools/ 2>/dev/null; mkdir -p /tmp/wip/golf/tools/tests && cp /home/claude/golftest/*.cjs /home/claude/golftest/*.sh /home/claude/golftest/*.py /tmp/wip/golf/tools/tests/ 2>/dev/null
export GIT_INDEX_FILE=/tmp/wip.idx; rm -f $GIT_INDEX_FILE; git read-tree HEAD; GIT_WORK_TREE=/tmp/wip git --work-tree=/tmp/wip add -A golf; T=$(git write-tree); C=$(git -c user.name="Taylor Dunning" -c user.email="taylordunning3@gmail.com" commit-tree $T -p HEAD -m "WIP backup: BDB Golf graphics (not live)"); unset GIT_INDEX_FILE; git push -q -f origin $C:refs/heads/golf-graphics-wip 2>&1 | grep -v "repository moved\|remote:\|^To" ; echo "backed up $C"

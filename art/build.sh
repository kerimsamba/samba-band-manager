#!/bin/zsh
# Rebuilds the models with Blender, four jobs at a time. Name jobs to build only those, e.g. art/build.sh cast:a city:b
here=${0:A:h}
blender=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
logs=${ART_LOGS:-$here/../test-results/art}
mkdir -p $logs
if [[ $1 == --one ]]; then
  log=$logs/${2//:/-}.log
  if $blender -b --factory-startup -noaudio --python-exit-code 1 -P $here/build.py -- $2 > $log 2>&1; then
    grep PACKED $log
  else
    echo "FAILED $2"; grep -vE '^$' $log | tail -14; exit 1
  fi
  exit
fi
jobs=($@)
(( $#jobs )) || jobs=(cast:a cast:b cast:c cast:d cast:e lean:a lean:b lean:c lean:d lean:e crowd crowd:lean city:a city:b city:c city:a-lean city:b-lean city:c-lean textures)
print -l $jobs | xargs -P 4 -n 1 $here/build.sh --one

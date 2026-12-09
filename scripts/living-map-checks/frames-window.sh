#!/usr/bin/env bash
# Pull frames out of one stretch of a video at a fine step (to see every change of a
# few seconds). Names: f<second with 2 decimals>.jpg. START and END are whole seconds.
# Usage: bash scripts/living-map-checks/frames-window.sh <video> <outDir> <startSec> <endSec> <stepMs>
V="$1"; OUT="$2"; START="$3"; END="$4"; STEP="$5"
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FF="$(node "$DIR/ffbin.mjs" ffmpeg)"
mkdir -p "$OUT"
n=0
for ((ms = START * 1000; ms < END * 1000; ms += STEP)); do
  t="$(printf '%d.%03d' $((ms / 1000)) $((ms % 1000)))"
  "$FF" -y -loglevel 16 -ss "$t" -i "$V" -frames:v 1 -update 1 -q:v 3 "$OUT/f$(printf '%08.2f' "$t").jpg"
  n=$((n + 1))
done
echo "$n frames"

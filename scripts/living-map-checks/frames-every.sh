#!/usr/bin/env bash
# Pull one frame every N seconds out of a video (whole seconds).
# Names: f<second, 4 digits>.jpg. To check a video by eye: one frame every 2 seconds,
# join them into contact sheets (sheet.mjs) — every two neighbouring frames must differ.
# Usage: bash scripts/living-map-checks/frames-every.sh <video> <outDir> <everySeconds>
V="$1"; OUT="$2"; EVERY="$3"
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FF="$(node "$DIR/ffbin.mjs" ffmpeg)"
FP="$(node "$DIR/ffbin.mjs" ffprobe)"
mkdir -p "$OUT"
DUR="$(printf '%.0f' "$("$FP" -v error -show_entries format=duration -of csv=p=0 "$V")")"
echo "duration ${DUR}s"
n=0
for ((t = EVERY; t < DUR; t += EVERY)); do
  "$FF" -y -loglevel 16 -ss "$t" -i "$V" -frames:v 1 -update 1 -q:v 3 "$OUT/f$(printf '%04d' "$t").jpg"
  n=$((n + 1))
done
echo "$n frames"

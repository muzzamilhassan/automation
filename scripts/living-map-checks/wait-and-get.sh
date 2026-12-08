#!/usr/bin/env bash
# Wait for one GitHub Actions run of this repository, then save its log and download
# + unzip its artifact into <scratch>/<name>/unz (episode.mp4, episode.srt).
# The PAT stays inside scripts/gh-personal and the downloader's header file (never printed).
# Usage: bash scripts/living-map-checks/wait-and-get.sh <run-id> <name> [max-minutes=120]
set -u
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$DIR/../.." && pwd)"
SCRATCH="${ZCODE_SCRATCH:-$HOME/Documents/zcode-scratch}"
run="$1"; name="$2"; max="${3:-120}"
cd "$ROOT" || exit 1
out="$SCRATCH/$name"; mkdir -p "$out"
for i in $(seq 1 "$max"); do
  s=$(bash scripts/gh-personal run view "$run" --json status --jq .status 2>/dev/null | tr -d '\r')
  echo "$(date +%H:%M:%S) $run $s"
  [ "$s" = completed ] && break
  sleep 60
done
echo "conclusion: $(bash scripts/gh-personal run view "$run" --json conclusion --jq .conclusion | tr -d '\r')"
bash scripts/gh-personal run view "$run" --log > "$out/run.log" 2>&1; echo "log lines: $(wc -l < "$out/run.log")"
api="repos/muzzamilhassan/automation/actions/runs/$run/artifacts"
id=$(bash scripts/gh-personal api "$api" --jq .artifacts[0].id | tr -d '\r')
size=$(bash scripts/gh-personal api "$api" --jq .artifacts[0].size_in_bytes | tr -d '\r')
echo "artifact $id, $size bytes"
[ -n "$id" ] || { echo "no artifact (a failed run has none)"; exit 1; }
for i in 1 2 3 4 5 6; do
  bash "$DIR/artifact-parts.sh" "$id" "$out/sample.zip" "$size" 1500 8 && break
  echo "download not complete, trying again ($i)"
done
mkdir -p "$out/unz" && unzip -o -q "$out/sample.zip" -d "$out/unz"
ls -la "$out/unz"
echo "video: $out/unz/episode.mp4"

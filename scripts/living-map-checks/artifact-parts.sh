#!/usr/bin/env bash
# Download a GitHub Actions artifact zip as several byte-range parts in parallel —
# for lines where `gh run download` stalls. Every part keeps what it received
# (p<i>.part grows by appending), so a dropped connection only costs the retry.
# Run it again to continue an interrupted download.
# Exit 0 = complete, 2 = not yet (run again). The PAT comes from the repo's .env
# (GITHUB_PAT) through a header file that is deleted on exit — never printed.
# Usage: bash scripts/living-map-checks/artifact-parts.sh <artifact-id> <out.zip> <expected-bytes> <seconds-budget> <nparts>
set -u
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$DIR/../.." && pwd)"
TOKEN="$(grep -E 'GITHUB_PAT=' "$REPO_DIR/.env" 2>/dev/null | head -n1 | sed 's/^.*GITHUB_PAT=//' | tr -d '"' | tr -d '\r')"
[ -n "$TOKEN" ] || { echo "no token: GITHUB_PAT missing from $REPO_DIR/.env"; exit 1; }
id="$1"; out="$2"; want="$3"; budget="$4"; n="$5"
dir="$out.parts"; mkdir -p "$dir"
per=$(( (want + n - 1) / n ))
url="https://api.github.com/repos/muzzamilhassan/automation/actions/artifacts/$id/zip"
deadline=$(( $(date +%s) + budget ))
# the token goes to curl through a file, not the command line (other programs can read command lines)
HDR="$dir/.auth"; printf 'Authorization: Bearer %s\r\n' "$TOKEN" > "$HDR"; chmod 600 "$HDR"
trap 'rm -f "$HDR"' EXIT

fetch_part() {
  local i=$1 s=$2 e=$3 need=$(( $3 - $2 + 1 )) have left mt rc got code tmp f
  f="$dir/p$i"; tmp="$dir/p$i.tmp"
  while :; do
    [ -f "$f" ] && return 0
    have=0; [ -f "$f.part" ] && have=$(stat -c %s "$f.part")
    if [ "$have" -ge "$need" ]; then mv -f "$f.part" "$f"; echo "$(date +%H:%M:%S) part $i done ($need bytes)"; return 0; fi
    left=$(( deadline - $(date +%s) )); [ "$left" -lt 10 ] && return 2
    mt=$left; [ "$mt" -gt 900 ] && mt=900
    code=$(curl -sS -L -r "$(( s + have ))-$e" --connect-timeout 15 --speed-time 12 --speed-limit 1500 --max-time "$mt" \
      -H "@$HDR" -H "Accept: application/vnd.github+json" -o "$tmp" -w "%{http_code}" "$url" 2>/dev/null | tail -c 3)
    rc=$?; got=$(stat -c %s "$tmp" 2>/dev/null || echo 0)
    # keep only a real partial answer (206), or a full one for the very first byte of the file
    if [ "$got" -gt 0 ] && { [ "$code" = "206" ] || { [ "$code" = "200" ] && [ "$(( s + have ))" -eq 0 ]; }; }; then cat "$tmp" >> "$f.part"; fi
    rm -f "$tmp"
    have=$(stat -c %s "$f.part" 2>/dev/null || echo 0)
    echo "$(date +%H:%M:%S) part $i: curl $rc http $code, now $have of $need"
    [ "$have" -gt "$need" ] && { echo "part $i oversize"; return 1; }
    sleep 1
  done
}

t0=$(date +%s)
for ((i = 0; i < n; i++)); do
  s=$(( i * per )); e=$(( s + per - 1 )); [ "$e" -ge "$want" ] && e=$(( want - 1 ))
  fetch_part "$i" "$s" "$e" &
done
wait
missing=0
for ((i = 0; i < n; i++)); do [ -f "$dir/p$i" ] || missing=$(( missing + 1 )); done
if [ "$missing" -gt 0 ]; then echo "not yet: $missing of $n parts left after $(( $(date +%s) - t0 ))s"; exit 2; fi
# assemble by explicit name: a p* glob would also catch leftover .tmp pieces
: > "$out.new"
for ((i = 0; i < n; i++)); do cat "$dir/p$i" >> "$out.new"; done
got=$(stat -c %s "$out.new")
[ "$got" -eq "$want" ] || { echo "assembled $got, expected $want"; rm -f "$out.new"; exit 1; }
mv -f "$out.new" "$out"; rm -rf "$dir"
echo "complete: $out = $got bytes"

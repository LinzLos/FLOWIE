#!/bin/sh
# Proves the code checks give the same answer every time: runs flowie-check on one
# HTML file or live URL many times and compares the reports byte for byte. No model is used.
# The one thing left out of the comparison is the time of the run, which each report records.
#
# Usage:  scripts/prove_identical.sh <file.html or URL> [runs]     (default 20 runs)
# Needs a build first:  npm run build
# Exit 0 when every run wrote the same report.json and report.html, 1 otherwise.

set -eu
file="${1:?usage: scripts/prove_identical.sh <file.html or URL> [runs]}"
runs="${2:-20}"
cli="$(cd "$(dirname "$0")/.." && pwd)/dist/cli.js"
[ -f "$cli" ] || { echo "no build found: run npm run build first"; exit 1; }

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT INT TERM

i=1
while [ "$i" -le "$runs" ]; do
  # flowie-check exits 1 when a check fails; that is a result, not an error.
  node "$cli" "$file" --out "$work/$i" > "$work/$i.txt" || [ $? -eq 1 ]
  i=$((i + 1))
done

different=0
for name in report.json report.html; do
  kinds=$(for d in "$work"/*/; do
    sed -E -e 's/"timestamp": "[^"]*"/"timestamp": ""/' -e 's/<time datetime="[^"]*">[^<]*<\/time>/<time><\/time>/' "$d$name" | shasum -a 256
  done | sort -u | wc -l | tr -d ' ')
  echo "$name: $runs runs, $kinds distinct"
  [ "$kinds" -eq 1 ] || different=1
done
outputs=$(for t in "$work"/*.txt; do sed "s|$work/[0-9]*/||" "$t" | shasum -a 256; done | sort -u | wc -l | tr -d ' ')
echo "terminal output: $runs runs, $outputs distinct"
[ "$outputs" -eq 1 ] || different=1

if [ "$different" -eq 0 ]; then echo "identical apart from the time of the run: yes"; else echo "identical apart from the time of the run: NO"; fi
exit "$different"

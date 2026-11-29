#!/bin/bash
# Part 2 test stills with 3 parallel workers.  tools/stills_part2.sh <outdir> [times]   (default: middle of every shot)
OUT=$1; TIMES=$2; mkdir -p "$OUT"
if [ -z "$TIMES" ]; then TIMES=$(python3 -c "import json;t=json.load(open('parts/part-2/timeline.json'));print(','.join(f\"{(s['t0']+s['t1'])/2:.2f}\" for s in t['shots']))"); fi
IFS=',' read -ra A <<< "$TIMES"; G=("" "" "")
for i in "${!A[@]}"; do k=$((i % 3)); G[$k]="${G[$k]:+${G[$k]},}${A[$i]}"; done
for k in 0 1 2; do [ -n "${G[$k]}" ] && PAGE=film_part2.html TL=/parts/part-2/timeline.json node tools/film_render.js stills "${G[$k]}" "$OUT" > "$OUT/log$k.txt" 2>&1 & done; wait
grep -h "still t=" "$OUT"/log*.txt | sort -t= -k2 -n; grep -h "error\|Error" "$OUT"/log*.txt | sort | uniq | head -20

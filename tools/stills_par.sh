#!/bin/bash
# Render a still at the middle of every shot (or at given times) with 3 parallel workers.  tools/stills_par.sh <outdir> [times]
OUT=$1; TIMES=$2
if [ -z "$TIMES" ]; then TIMES=$(python3 -c "import json;t=json.load(open('parts/part-1/timeline.json'));print(','.join(f\"{(s['t0']+s['t1'])/2:.2f}\" for s in t['shots']))"); fi
IFS=',' read -ra A <<< "$TIMES"; G=("" "" "")
for i in "${!A[@]}"; do k=$((i % 3)); G[$k]="${G[$k]:+${G[$k]},}${A[$i]}"; done
for k in 0 1 2; do [ -n "${G[$k]}" ] && PAGE=film_part1.html node tools/film_render.js stills "${G[$k]}" "$OUT" > "$OUT/log$k.txt" 2>&1 & done; wait
grep -h "still t=" "$OUT"/log*.txt | sort -t= -k2 -n

#!/bin/bash
# Full render of Part 1 with 3 parallel workers (resumable: existing frames are skipped).  Run from the repo root.
N=$(python3 -c "import json,math;print(math.ceil(json.load(open('parts/part-1/timeline.json'))['total']*30))")
mkdir -p frames
B1=$((N/3)); B2=$((2*N/3))
FSTART=0 FEND=$B1 PAGE=film_part1.html node tools/film_render.js frames frames >> frames/w0.log 2>&1 &
FSTART=$B1 FEND=$B2 PAGE=film_part1.html node tools/film_render.js frames frames >> frames/w1.log 2>&1 &
FSTART=$B2 FEND=$N PAGE=film_part1.html node tools/film_render.js frames frames >> frames/w2.log 2>&1 &
wait; echo "done $(ls frames/*.png | wc -l)/$N"

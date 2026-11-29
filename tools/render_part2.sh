#!/bin/bash
# Full Part 2 render with 3 parallel workers (skips existing frames; relaunch to resume).  tools/render_part2.sh
cd "$(dirname "$0")/.."; OUT=parts/part-2/frames; mkdir -p $OUT
N=$(python3 -c "import json,math;print(math.ceil(json.load(open('parts/part-2/timeline.json'))['total']*30))"); C=$(( (N + 2) / 3 ))
for k in 0 1 2; do FSTART=$((k*C)) FEND=$(((k+1)*C)) PAGE=film_part2.html TL=/parts/part-2/timeline.json node tools/film_render.js frames $OUT > parts/part-2/render$k.log 2>&1 & done; wait
ls $OUT/*.png | wc -l

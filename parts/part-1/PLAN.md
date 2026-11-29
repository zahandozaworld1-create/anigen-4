# MONKEY KING — Part 1: Born from Stone — production plan

Brief: `prompts/part-1-born-from-stone.md`. Pipeline: Blender (`blender/build_monkey_part1.py`) -> three.js
(`web/film_part1.html|js`, engine/rig/fx copied from `reference/musashi/web/m1` into `web/film_part1_lib/`) -> edge-tts
phrase-by-phrase -> ffmpeg.

## Tasks
- [ ] 1. Assets: rigged Wukong (fur, tail chain, red scarf pendulums, face decals: grin/angry/sad/laugh), sage master,
       Dragon King rigs; statues (monkeys, heavenly soldiers, Jade Emperor, courtiers, horses); props (golden staff,
       stone egg + shell halves, peach, cloud board, bird/fish/tree forms, giant hand); sets (mountain+waterfall+cave,
       sea islands+temple, dragon palace, heaven). Verify: GLBs load in three.js without errors.
- [ ] 2. Narration: audition 4 voices, phrases with per-phrase rate/pauses, voice FX. Verify: total 55–70 s.
- [ ] 3. Timeline builder `parts/part-1/build_timeline.py` (shots anchored to phrases, one-word captions, cards).
- [ ] 4. Shots in `web/film_part1_shots.js`; test stills of every shot; fix framing & cards < 1080 px.
- [ ] 5. Music (drums, gongs, cymbals, pentatonic plucks) + SFX + mix (-14 LUFS).
- [ ] 6. Full render (3 workers, resumable), encode < 95 MB, review once, contact sheet, commit/push, notify.

## Checkpoints
- After 1–3: stills of title + 3 shots render cleanly.
- After 4: all-shot contact sheet reviewed.
- After 6: final MP4 checked once (length, A/V sync, captions).

## Risks
| Risk | Mitigation |
|---|---|
| SwiftShader render time (1800 frames) | merged/instanced meshes, 3 workers, resumable renderer |
| Container restart / 2 h cap | frames skipped on relaunch; commit production files early |
| Wukong drifting from Part 2's look | follow brief description exactly (golden-brown fur, amber eyes, red scarf, orange/brown clothes) |

# MUSASHI upgrades (reference)

The newest pipeline work from the MUSASHI project (branches `part-1` and `part-2` of zahandozaworld1-create/musashi1),
copied here so this project starts from the best version:

- `web/m1/` — Part 1's engine: `rig.js` (fluid, jointed characters with secondary motion on hair and cloth), `fxsys.js`
  (god rays, mist, particles, lighting/post effects), `engine.js` (renderer + post stack), `shots.js` (shot pattern).
- `web/film_part2.js` + `film_part2_shots.js` and `blender/build_musashi_part2.py` — Part 2's approach (Blender-built
  characters and sets, reflective water, candlelit interiors).
- `tools/tts_audition.py`, `tts_phrases.py`, `voice_fx.py` — natural-sounding trailer voice (audition, phrase-by-phrase,
  warmth/compression/room). Also copied into `tools/`. `music_musashi.py` / `sfx_musashi.py` show the music and SFX approach.

Build this project's own files from these (new characters, sets and music for this subject) — don't edit the reference copies.

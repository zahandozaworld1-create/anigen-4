# Production notes for Claude sessions (see PLAYBOOK.md for the project rules)

## What this is
A two-part vertical YouTube Shorts series (1080×1920, 30 fps, **55–70 s per part**) about the figure named in `prompts/` (chosen per PLAYBOOK.md),
made with a fully scripted pipeline: **Blender** (`bpy`) builds the models → **three.js** stages, animates, lights and
renders every frame in headless Chromium → **edge-tts** narration with word timings → **ffmpeg** assembles video + audio.
The pipeline was carried over from the "White Death" series (`tools/`, `web/film.*`, `blender/`), so read those files
first: the renderer, caption system, timeline builder (`parts/<part>/build_timeline.py` pattern), audio mix and parallel
frame renderer all work. The briefs are the two files in `prompts/`. The MUSASHI repo (zahandozaworld1-create/musashi1, branches part-1 and part-2) has the latest fluid-character and lighting work: reuse it.

## What changes from the White Death style (the user asked for all of these)
1. **Less blocky, more fluid characters.** Keep the friendly stylised look, but build characters from rounded, organic
   forms: capsule/tapered limbs with **elbow and knee joints** (two-segment arms and legs, or a skinned mesh on a Blender
   armature exported to glTF), a rounded head with a sculpted hair mass , hands with a thumb
   mitten, and **cloth that moves**: kimono sleeves, hakama and hair strands as secondary-motion pieces (spring/lag
   driven in three.js). Poses should bend naturally — follow-through, anticipation and easing on every action.
2. **Cinematic lighting ("shader-pack" look).** Soft shadows (VSM or PCSS-style, large shadow maps fitted per shot), GTAO
   ambient occlusion, **volumetric light shafts / god rays** through trees and mist, height fog and atmospheric
   perspective, bloom on highlights and sun flares, rim lighting on characters, warm/cool colour grading per scene,
   depth of field, vignette and film grain. Water (Part 2 beach) gets a reflective, animated surface. Use
   `RoomEnvironment` or a generated sky env map for image-based lighting so metals and lacquer read well.
3. **No Gen Z slang.** Narration uses the brief's text as written — serious, cinematic, historically grounded.
4. **Voice:** "a deep, clear male voice that is intense and dramatic. Fast but controlled pacing, punchy short lines and
   sharp pauses before the big moments. Powerful and cinematic, like an epic movie-trailer narrator, slowing down and
   calming for the final lines." Make it sound **less AI-generated**:
   - Audition `en-US-ChristopherNeural`, `en-US-GuyNeural`, `en-US-EricNeural` and `en-GB-RyanNeural` on one line; pick the
     deepest, least robotic one (Christopher is the likely pick). Keep pitch lowered (about −6 to −10 Hz).
   - Generate **phrase by phrase**, not one long block, and vary the rate per phrase (punchy lines faster, about +4 %; big
     reveals and the final lines slower, about −12 %). Insert real silences (0.3–1.2 s) for the brief's pauses.
   - Post-process the voice: gentle low-shelf warmth (+2 dB around 120 Hz), mild de-essing, light compression, a very short
     room reverb (wet ≤ 10 %) and loudness normalisation, then duck the music under it.
5. **Music/SFX:** taiko drums and shamisen-style plucks (synthesised, original — adapt `tools/music.py`), whoosh and
   sword-clash SFX on cuts, wind, waves (Part 2), crowd gasps, blossom swirls.

## Kept from the White Death style
- Title slam at the start ("<TITLE>: Part N"), one-word centred captions (Poppins 800, white with dark outline; key words in
  yellow `#ffd21f`), date/place chips ("MACEDON, 336 BC"), zoom punch + flash on cuts, cuts every 2–3 s in Part 1.
- Part 1 ends on a cliffhanger: the ending text, then a hard cut to black with a boom → "PART 2 SOON". Part 2 is the finale:
  memorial card then "Follow for more history".
- Original character designs only (no likeness of any manga, anime, film or game character), no real logos.
- Violence is **bloodless**: knock-downs, disarms, falls out of frame, a single decisive strike — never wounds or gore.
- Show a small "according to legend" tag on legendary claims where the brief marks them.

## Workflow (per part, on its own branch: `part-1` or `part-2`)
1. `npm install`, `pip install bpy edge-tts`, serve the repo root: `python3 -m http.server 8765 --bind 127.0.0.1 &`.
   OmniRoute (started by the session hook) and the agent-skills plugin are available in the background.
2. Put production files in `parts/part-N/`; copy `web/film.html`/`film.js` to `web/film_part<N>.*` and write that part's
   shots there; add models/sets in `blender/build_musashi_assets.py` (+ a part-specific file if needed).
3. Narration + word timings (edge-tts needs `SSL_CERT_FILE=/root/.ccr/ca-bundle.crt` and `proxy=$HTTPS_PROXY`, already in
   `tools/tts_*.py`), then the timeline (shots, captions, cards, voice placements). Keep the total 55–70 s.
4. Test stills of every shot and fix framing first (a 9:16 frame has a narrow horizontal view — keep subjects near the
   look-at line). Check that every text card fits inside 1080 px.
5. Render frames with 3 parallel workers (`tools/film_render.js`; it skips existing frames, so just relaunch it to resume).
   Background commands are capped at 2 h and containers can restart — relaunch and carry on; never start over.
6. Audio (music, SFX, voice processing, mix), then encode:
   `ffmpeg -framerate 30 -i frames/%05d.png -i audio/final_mix.wav -c:v libx264 -preset slow -crf 20 -maxrate 14M -bufsize 28M -pix_fmt yuv420p -c:a aac -b:a 192k -shortest -movflags +faststart part-N.mp4`
   Keep the MP4 under 95 MB (raise the CRF if needed).
7. Commit the MP4 and the production files to your branch (never `frames/` or big WAVs), push, send the MP4 to the user,
   and message the coordinating session (session_01V1Z33idhTpkwXGRUADBXba). No YouTube upload.

## Gotchas
- glTF export converts Blender (x, y, z) → three (x, z, −y): a model's Blender +Y axis ends up along three −Z.
- `page.setDefaultTimeout(0)` is required in Playwright (frames can exceed 30 s under load).
- Instanced or merged meshes keep draw calls down; SwiftShader (no GPU) renders at roughly 4–12 s per frame per worker.

## Session start checklist (user's standing rule)
Every session starts with its background tools active: **OmniRoute** (started by the session hook; check
`curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:20128/` and run `/usr/local/bin/omniroute-session-init` if it
is down), the **agent-skills** plugin (use its planning skill), and **graphify** (run `/graphify .` or
`graphify update .` on this repo first so the knowledge graph is available; if graphify is missing, install it with
`uv tool install graphifyy && graphify install`).

## Project-specific overrides
- Music, SFX, place chips and title text come from this project's briefs in `prompts/` (they replace the MUSASHI
  examples above, such as taiko/shamisen or "KYOTO, 1604").
- Start from `reference/musashi/` (jointed fluid rig, effects system, natural-voice tools) and build this project's own
  characters, sets and shots from it.

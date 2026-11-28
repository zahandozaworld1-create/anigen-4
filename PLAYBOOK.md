# Animated history Shorts — playbook

This repo is one project in an automated series. A project = **two vertical YouTube Shorts** (1080×1920, 30 fps,
55–70 s each) about one influential figure, made with **Blender + three.js only** (scripted pipeline in `tools/`, `web/`,
`blender/`, carried over from the earlier projects — White Death and MUSASHI).

## 1. Choosing the subject (done by the coordinating session)
- An influential life story told in two parts: rise → legacy (or turning point → ending).
- **Only real historical figures or public-domain legends/mythology** (e.g. Alexander the Great, Joan of Arc, Genghis Khan,
  Hannibal, Cleopatra, Odysseus, King Arthur, Sun Wukong). **Never copyrighted fictional characters** (no Dune, no Marvel,
  no anime/manga/game characters), even renamed.
- Not a subject already done: Simo Häyhä, Miyamoto Musashi, or the other project in this batch.

## 2. Writing the prompts (`prompts/part-1-*.md`, `prompts/part-2-*.md`)
Same structure as `musashi1/prompts/`: title, **Style**, **Main subject**, numbered **Scenes** (7–8, quick cuts every 2–3 s
in the action sections), **Ending text**, **Narration** (about 110–130 words with (pause)/(long pause) marks, punchy short
lines, historically grounded — flag legendary claims with an on-screen "according to legend" tag), plus a **voice style
prompt** (deep, cinematic narrator; calmer for the ending). Part 1 ends on a cliffhanger ("PART 2 SOON"); Part 2 is the
finale with a memorial/legacy card and "Follow for more history".

## 3. Production rules (each part's session follows `CLAUDE.md`)
- **Fast-paced and engaging**: title slam in the first second, a cut every 2–3 s, camera whips, slow-motion beats on the
  big moments, one-word centred captions with yellow key words, date/place chips, whoosh/impact SFX on cuts.
- **Fluid, flexible stylised characters** (rounded forms, elbows/knees, secondary motion on hair and cloth) and
  **cinematic lighting** (soft shadows, AO, god rays and mist, fog, bloom, rim light, grading, DOF, grain).
- **No slang.** Deep trailer-style edge-tts voice generated phrase by phrase with varied pacing and light processing so it
  sounds natural.
- Original character designs, no logos, violence bloodless (knock-downs, disarms, falls out of frame).
- Test stills of every shot before the full render; check each video once, then deliver — no repeated re-reviews.
- Deliver: MP4 (< 95 MB) committed to the part's branch, sent to the user, and a short message to the coordinating session.
  **No YouTube upload.**

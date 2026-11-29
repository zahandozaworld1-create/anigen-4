"""Sound design for MONKEY KING Part 1. Reuses the synth library of reference/musashi/tools/sfx_musashi.py (whoosh, clash,
thwack, boom, gasp, wind...) and adds a waterfall roar, monkey chatter, magic shimmer, cloud swooshes and stone cracks.
Usage: python3 tools/sfx_part1.py parts/part-1/timeline.json parts/part-1/audio/fx.wav"""
import sys, os, json, wave, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, "..", "reference", "musashi", "tools", "sfx_musashi.py")).read().split("GEN = {")[0]
exec(src)                    # defines SR, TL, OUT, T, N, rng, L, R, put, filters and the synth voices

S = {s["name"]: s["t0"] for s in TL["shots"]}; E = {s["name"]: s["t1"] for s in TL["shots"]}
def waterfall(d):
    t = tt(d); x = lp(noise(d), 1500) * 0.7 + bp(noise(d), 200, 600) * 0.6 + hp(noise(d), 4000) * 0.15
    return x * np.minimum(1, t / 0.3) * np.minimum(1, (d - t) / 0.3)
def chatter(d, n=10):
    out = np.zeros(int(SR * d))
    for k in range(int(d * n)):
        i = int(rng.uniform(0, d - 0.25) * SR); m = int(rng.uniform(0.06, 0.16) * SR); t = np.arange(m) / SR
        f = rng.uniform(900, 1800) * (1 + 0.6 * np.sin(np.pi * t / t[-1])); s = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * 0.3 + np.sin(2 * np.pi * np.cumsum(f) / SR)
        out[i:i + m] += bp(s, 700, 4000) * np.sin(np.pi * t / t[-1]) * rng.uniform(0.4, 1)
    return out
def shimmer(d=1.2):
    t = tt(d); s = sum(np.sin(2 * np.pi * f * t + k) * np.exp(-t * 3) * (0.5 + 0.5 * np.sin(2 * np.pi * (7 + k) * t)) for k, f in enumerate([2093, 2637, 3136, 3951, 4699]))
    return s * np.minimum(1, t / 0.05) * 0.4 + sweep_bp(noise(d), 3000, 9000, 1.6, 24) * np.exp(-t * 2) * 0.3
def crack(d=0.6):
    t = tt(d); out = np.zeros(len(t))
    for k in range(6):
        i = int(rng.uniform(0, 0.4) * SR); m = int(0.05 * SR); out[i:i + m] += bp(rng.normal(0, 1, m), 1500, 7000) * np.exp(-np.arange(m) / SR * 80)
    return out + lp(noise(d), 300) * np.exp(-t * 10) * 0.4
def poof(d=0.5):
    t = tt(d); return sweep_bp(noise(d), 4000, 600, 1.5, 24) * np.exp(-t * 6) + lp(noise(d), 250) * np.exp(-t * 18) * 0.6
def rumble(d):
    t = tt(d); return lp(noise(d), 120, 4) * 3 * np.minimum(1, t / 0.5) * np.minimum(1, (d - t) / 0.3)
def bubbles(d):
    out = np.zeros(int(SR * d))
    for k in range(int(d * 18)):
        i = int(rng.uniform(0, d - 0.1) * SR); m = int(0.06 * SR); t = np.arange(m) / SR; f = rng.uniform(400, 1200) * (1 + 3 * t)
        out[i:i + m] += np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 40)
    return out * 0.5 + lp(noise(d), 300) * 0.3
def bucket(d=0.6):
    t = tt(d); return np.tanh(2 * (np.sin(2 * np.pi * 240 * t) * np.exp(-t * 18) + bp(noise(d), 600, 3000) * np.exp(-t * 30)))

def cue(sig, at, g=1.0, pan=None):
    sig = sig / (np.abs(sig).max() + 1e-9); put(sig, at, float(rng.uniform(-0.3, 0.3)) if pan is None else pan, g)

for s in TL["shots"][1:]:                                     # whoosh on every cut
    if s["name"] != "black": cue(whoosh(0.4), s["t0"] - 0.18, 0.32)
cue(whoosh(0.6), 0.0, 0.6, -0.5); cue(clash(), 0.55, 0.6, 0); cue(boom(), 0.55, 0.9, 0); cue(shimmer(1.4), 0.6, 0.35)
cue(wind(S["burst"] - S["vista"]), S["vista"], 0.3); cue(waterfall(S["egg"] - S["vista"]), S["vista"], 0.12)
cue(crack(), S["egg"] + 0.6, 0.45); cue(crack(), S["egg"] + 1.4, 0.55); cue(shimmer(1.6), S["egg"] + 0.3, 0.3)
cue(boom(), S["burst"] + 0.1, 0.9, 0); cue(crack(0.8), S["burst"] + 0.1, 0.7); cue(petals(), S["burst"] + 0.2, 0.4)
cue(shimmer(1.2), S["eyes"], 0.5); cue(sweep_bp(noise(1.2), 300, 4000, 1.4, 24) * np.sin(np.pi * tt(1.2) / 1.2), S["eyes"], 0.5)
cue(gasp(), S["court"] + 0.1, 0.8)
cue(waterfall(E["leap"] - S["leap"]), S["leap"], 0.55); cue(chatter(E["leap"] - S["leap"], 14), S["leap"], 0.45)
cue(whoosh(0.7), S["leap"] + 0.5, 0.5); cue(thud(), S["leap"] + 1.25, 0.4)
cue(chatter(E["cave"] - S["cave"], 18), S["cave"], 0.5); cue(crowd(E["cave"] - S["cave"]), S["cave"], 0.3)
cue(wind(E["sad2"] - S["sad1"]), S["sad1"], 0.25)
cue(wind(E["raft"] - S["raft"]), S["raft"], 0.3); cue(rain(E["raft"] - S["raft"]) * 0.0 + lp(noise(E["raft"] - S["raft"]), 500), S["raft"], 0.3)   # sea wash
for k, x in enumerate([0.42, 1.05, 1.7, 2.3]): cue(poof(), S["transform"] + x - 0.04, 0.55); cue(shimmer(0.6), S["transform"] + x, 0.25)
cue(whoosh(0.9), S["somersault"] + 0.4, 0.8); cue(sweep_bp(noise(1.0), 2000, 300, 1.4, 24) * np.sin(np.pi * tt(1.0)), S["somersault"] + 0.5, 0.6)
cue(bubbles(E["shrink"] - S["palace"]), S["palace"], 0.3); cue(rumble(1.6), S["palace"] + 0.8, 0.6, 0); cue(gasp(), S["palace"] + 1.1, 0.4)
cue(shimmer(1.2), S["shrink"], 0.5); cue(shing(), S["shrink"] + 0.75, 0.4)
cue(rumble(E["grow"] - S["grow"]), S["grow"], 0.8, 0); cue(boom(), S["grow"] + 0.2, 0.7, 0); cue(sweep_bp(noise(2.4), 200, 3000, 1.4, 32) * np.sin(np.pi * tt(2.4) / 2.4), S["grow"], 0.5)
cue(shimmer(1.0), S["heaven"] + 0.3, 0.2)
cue(steps(1.5), S["stable"], 0.2); cue(chatter(0.4, 3), S["stable"] + 1.2, 0.15)
cue(thwack(), S["insult"] + 0.05, 0.6, 0); cue(bucket(), S["insult"] + 0.82, 0.7); cue(chatter(0.8, 12), S["insult"] + 0.1, 0.4)
cue(chatter(E["peach"] - S["peach"], 4), S["peach"], 0.25)
cue(thud(), S["sage"] + 0.42, 0.8, 0); cue(boom(), S["sage"] + 0.42, 0.6, 0); cue(wind(E["sage2"] - S["sage"]), S["sage"], 0.35)
cue(march(E["army"] - S["army"]), S["army"], 0.5); cue(battle(E["laugh"] - S["army"]), S["army"], 0.4)
for k in range(5): cue(thwack(), S["fight"] + 0.2 + k * 0.36, 0.75); cue(whoosh(0.3), S["fight"] + 0.05 + k * 0.36, 0.4)
cue(poof(), S["clones"] + 0.4, 0.7); cue(shimmer(0.9), S["clones"] + 0.45, 0.5); cue(chatter(1.4, 16), S["laugh"] - 0.3, 0.55)
cue(rumble(E["hand"] - S["hand"]), S["hand"], 0.45, 0); cue(shimmer(2.5), S["hand"] + 0.8, 0.3)
cue(boom(), S["black"], 1.0, 0); cue(thwack(), S["black"] + 0.45, 0.4, 0)
pk = max(np.abs(L).max(), np.abs(R).max()); L, R = L / pk * 0.95, R / pk * 0.95
with wave.open(OUT, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.stack([L, R], 1) * 32767).astype("<i2").tobytes())
print("wrote", OUT)

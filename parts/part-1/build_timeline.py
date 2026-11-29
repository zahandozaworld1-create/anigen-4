"""MONKEY KING Part 1 timeline: places the processed voice phrases, derives shot cuts from phrase/word timings,
one-word captions (key words in yellow), cards (title, novel tag, place chips, counter, name card, ending, black, part 2)
and music cue points.  Run inside parts/part-1:  python3 build_timeline.py  -> timeline.json"""
import json, re

N = json.load(open("narration.json")); W = json.load(open("words.json")); META = json.load(open("voice_meta.json"))
TITLE = 2.2
# extra breathing room (visual beats) after certain phrases, on top of the narration pauses
EXTRA = {"p02": 0.55, "p03": 0.9, "p05": 0.35, "p08": 0.9, "p10": 0.8, "p12": 0.25, "p13": 0.35, "p14": 0.3, "p15": 0.2, "p17": 1.5}
LEAD = 0.0                                                        # edge-tts leading silence is trimmed by the word offsets

t = TITLE; A, E, voice, words = {}, {}, [], []
for p in N["phrases"]:
    i = p["id"]; A[i] = t; E[i] = t + META[i]
    voice.append({"file": f"audio/v_{i}.wav", "at": round(t, 3), "id": i})
    for w0, w1, txt in W[i]: words.append([t + w0, t + w1, txt, i])
    t = E[i] + p["pause"] + EXTRA.get(i, 0.0)
END_TXT0 = A["p18"]
BLACK0 = E["p18"] + 1.7
TOTAL = round(BLACK0 + 2.7, 3)

def wd(pid, k):           # start of the k-th word of a phrase
    return words[[j for j, w in enumerate(words) if w[3] == pid][k]][0]

cuts = [  # (name, start)
    ("title", 0.0),
    ("vista", A["p01"]),
    ("egg", A["p02"]),
    ("burst", E["p02"] + 0.2),
    ("eyes", wd("p03", 3) + 0.25),
    ("court", E["p03"] + 0.55),
    ("leap", A["p04"]),
    ("cave", A["p05"]),
    ("sad1", A["p06"]),
    ("sad2", wd("p06", 4)),
    ("raft", A["p07"]),
    ("master", wd("p07", 6)),
    ("transform", A["p08"]),
    ("somersault", E["p08"] + 0.15),
    ("palace", A["p09"]),
    ("shrink", A["p10"]),
    ("grow", wd("p10", 4)),
    ("heaven", A["p11"]),
    ("stable", A["p12"] - 0.1),
    ("insult", A["p13"]),
    ("peach", A["p14"]),
    ("sage", A["p15"]),
    ("sage2", wd("p15", 5)),
    ("army", A["p16"]),
    ("fight", A["p17"]),
    ("clones", E["p17"] + 0.15),
    ("laugh", E["p17"] + 1.0),
    ("hand", A["p18"] - 0.15),
    ("black", BLACK0),
]
shots = [{"name": n, "t0": round(s, 3), "t1": round(cuts[k + 1][1] if k + 1 < len(cuts) else TOTAL, 3)} for k, (n, s) in enumerate(cuts)]
for s in shots:
    assert s["t1"] - s["t0"] > 0.45, s
shots[0]["ev"] = {"flash": 0.42, "slam": 0.55}

KEY = {"egg", "monkey", "waterfall", "king", "die", "master", "seventy-two", "transformations", "dragon", "staff", "mountain", "heaven",
       "horses", "insulted", "peaches", "immortality", "great", "sage", "army", "all", "buddha", "bet"}
caps = []
for k, (w0, w1, txt, pid) in enumerate(words):
    if pid == "p18": continue                                       # the ending line is shown as the end card instead
    clean = re.sub(r"[^\w'-]", "", txt)
    if not clean: continue
    nxt = words[k + 1][0] if k + 1 < len(words) and words[k + 1][3] == pid else w1 + 0.25
    caps.append({"t0": round(w0, 3), "t1": round(min(max(w1, w0 + 0.22), nxt, w0 + 0.9), 3), "text": clean.upper(),
                 "hl": clean.lower() in KEY, "tilt": [-2, 1.5, -1, 2, 0][k % 5]})

def sh(n): return next(s for s in shots if s["name"] == n)
cards = [
    {"kind": "title", "t0": 0.0, "t1": TITLE},
    {"kind": "novel", "t0": 0.25, "t1": sh("egg")["t1"]},
    {"kind": "chip", "t0": A["p01"] + 0.1, "t1": A["p02"] + 0.2, "text": "FLOWER-FRUIT MOUNTAIN"},
    {"kind": "chip", "t0": A["p07"] + 0.1, "t1": sh("raft")["t1"], "text": "ACROSS THE GREAT SEA"},
    {"kind": "counter", "t0": sh("transform")["t0"] + 0.1, "t1": sh("transform")["t1"], "from": 1, "to": 72},
    {"kind": "chip", "t0": sh("palace")["t0"] + 0.1, "t1": sh("palace")["t1"], "text": "THE DRAGON KING'S PALACE"},
    {"kind": "chip", "t0": sh("heaven")["t0"] + 0.1, "t1": sh("heaven")["t1"], "text": "THE HEAVENLY COURT"},
    {"kind": "name", "t0": sh("sage2")["t0"] + 0.05, "t1": sh("sage2")["t1"]},
    {"kind": "end", "t0": END_TXT0 + 0.1, "t1": BLACK0, "text": "Then the Buddha offered him a bet…"},
    {"kind": "black", "t0": BLACK0, "t1": TOTAL},
    {"kind": "part2", "t0": BLACK0 + 0.45, "t1": TOTAL},
]
# music sections + SFX cue points (consumed by tools/music_part1.py and tools/sfx_part1.py)
music = {"bpm": 112, "drop": [sh("burst")["t0"], sh("leap")["t0"], sh("somersault")["t0"], sh("grow")["t0"], sh("insult")["t0"], sh("army")["t0"], sh("fight")["t0"]],
         "calm": [[sh("sad1")["t0"], sh("raft")["t0"]], [sh("hand")["t0"], BLACK0]], "end": BLACK0, "title_slam": 0.55}
sfx = {"cuts": [s["t0"] for s in shots[1:]], **{s["name"]: s["t0"] for s in shots}}
tl = {"total": TOTAL, "shots": shots, "captions": caps, "cards": cards, "voice": voice, "music": music, "sfx": sfx}
json.dump(tl, open("timeline.json", "w"), indent=1)
print(f"total {TOTAL:.2f}s, {len(shots)} shots")
for s in shots: print(f"  {s['name']:11s} {s['t0']:6.2f} - {s['t1']:6.2f}  ({s['t1'] - s['t0']:.2f})")

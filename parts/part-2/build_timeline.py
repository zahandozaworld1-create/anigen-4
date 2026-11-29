"""MONKEY KING Part 2 timeline: voice placements, shots, one-word captions, cards, music sections and SFX cues.
Run inside parts/part-2:  python3 build_timeline.py   -> timeline.json"""
import json, re

meta = json.load(open("voice_meta.json")); words = json.load(open("words.json")); N = json.load(open("narration.json"))
gain = {p["id"]: p.get("gain", 1.0) for p in N["phrases"]}

# when each narration phrase starts (s)
VOICE = {"p01": 2.30, "p02": 4.35, "p03": 6.10, "p04": 8.10, "p05": 9.75, "p06": 12.15, "p07": 14.80, "p08": 17.00,
         "p09": 19.55, "p10": 21.10, "p11": 23.60, "p12": 27.45, "p13": 30.20, "p14": 36.55, "p15": 41.05, "p16": 43.25,
         "p17": 44.75, "p18": 45.90, "p19": 47.05, "p20": 48.75, "p21": 52.55, "p22": 55.05, "p23": 57.25}

SHOTS = [("title", 0.0, 2.2), ("buddha", 2.2, 4.6), ("palm", 4.6, 7.2), ("grin", 7.2, 9.6), ("leap", 9.6, 12.2),
         ("pillars", 12.2, 14.6), ("sign", 14.6, 17.2), ("back", 17.2, 19.2), ("reveal", 19.2, 21.0), ("finger", 21.0, 23.4),
         ("turn", 23.4, 25.6), ("slam", 25.6, 27.4), ("trapped", 27.4, 30.2), ("winter", 30.2, 31.8), ("spring", 31.8, 33.3),
         ("rain", 33.3, 34.8), ("bird", 34.8, 36.4), ("monk", 36.4, 38.6), ("free", 38.6, 41.0), ("walk", 41.0, 43.2),
         ("trials", 43.2, 44.6), ("demons", 44.6, 45.8), ("desert", 45.8, 46.9), ("river", 46.9, 48.4), ("patience", 48.4, 52.6),
         ("temple", 52.6, 55.2), ("named", 55.2, 57.6), ("peaks", 57.6, 61.4), ("black", 61.4, 63.6)]
TOTAL = SHOTS[-1][2]

KEY = {"buddha", "heaven", "laughs", "pillars", "name", "fingers", "mountain", "trapped", "five", "hundred", "years", "monk", "free",
       "west", "eighty-one", "trials", "demons", "deserts", "rivers", "patience", "great", "sage", "monkey", "king", "leap", "world"}
caps = []
for pid, at in VOICE.items():
    ws = words[pid]
    for i, (a, b, w) in enumerate(ws):
        t0 = at + a; t1 = at + (ws[i + 1][0] if i + 1 < len(ws) else b + 0.25)
        clean = re.sub(r"[^\w'\-]", "", w)
        if not clean: continue
        k = clean.lower().replace("'s", "")
        caps.append({"t0": round(t0, 3), "t1": round(min(t1, t0 + 0.9), 3), "text": clean.upper(), "hl": k in KEY,
                     "tilt": [-2, 1.5, -1, 2, 0, -1.5][len(caps) % 6]})
for i in range(len(caps) - 1):   # no overlaps
    caps[i]["t1"] = min(caps[i]["t1"], caps[i + 1]["t0"])

cards = [
    {"kind": "title", "t0": 0.0, "t1": 2.2},
    {"kind": "legend", "t0": 2.3, "t1": 5.6, "text": "FROM THE 16TH-CENTURY NOVEL JOURNEY TO THE WEST"},
    {"kind": "chip", "t0": 2.3, "t1": 4.6, "text": "THE EDGE OF HEAVEN"},
    {"kind": "chip", "t0": 27.5, "t1": 30.1, "text": "FIVE ELEMENTS MOUNTAIN"},
    {"kind": "counter", "t0": 30.2, "t1": 36.4, "label": "YEARS", "keys": [[30.25, 0], [31.8, 120], [33.3, 260], [34.8, 400], [36.0, 500]]},
    {"kind": "chip", "t0": 41.0, "t1": 43.2, "text": "THE ROAD WEST"},
    {"kind": "counter", "t0": 43.2, "t1": 48.4, "label": "TRIALS", "keys": [[43.25, 0], [44.5, 18], [45.7, 40], [46.8, 61], [48.0, 81]]},
    {"kind": "chip", "t0": 52.7, "t1": 55.1, "text": "VULTURE PEAK, THE WEST"},
    {"kind": "name", "t0": 55.4, "t1": 57.5, "a": "NAMED THE", "b": "VICTORIOUS FIGHTING BUDDHA"},
    {"kind": "end", "t0": 58.9, "t1": 61.4, "text": "Sun Wukong — the Monkey King. From Journey to the West, 16th century."},
    {"kind": "black", "t0": 61.4, "t1": TOTAL},
    {"kind": "next", "t0": 61.55, "t1": TOTAL, "html": "Follow for<br>more <span class=\"y\">legends</span>"},
]
caps = [c for c in caps if c["t0"] < 58.9]

voice = [{"id": p, "file": f"audio/v_{p}.wav", "at": at, "dur": meta[p], "gain": gain[p]} for p, at in VOICE.items()]
for a, b in zip(voice, voice[1:]):
    assert a["at"] + a["dur"] <= b["at"] + 0.05, (a["id"], a["at"] + a["dur"], b["at"])

music = [  # section name, start, end
    ["wager", 0.0, 9.6], ["leap", 9.6, 19.2], ["reveal", 19.2, 23.4], ["slam", 23.4, 27.4], ["years", 27.4, 36.4],
    ["free", 36.4, 41.0], ["journey", 41.0, 48.4], ["calm", 48.4, 55.2], ["swell", 55.2, 61.4], ["out", 61.4, TOTAL]]
sfx = []
for name, t0, t1 in SHOTS[1:]:
    if name not in ("black", "winter", "spring", "rain", "bird", "patience", "named", "peaks"): sfx.append(["whoosh", t0 - 0.12])
sfx += [["slam", 0.55], ["gong", 0.55], ["wind_high", 2.2], ["laugh", 8.2], ["somersault", 10.0], ["cloudrush", 10.4], ["somersault", 17.4],
        ["brush", 15.2], ["brush", 15.8], ["brush", 16.4], ["swell_hit", 19.3], ["rumble", 23.4], ["boom", 25.95], ["debris", 26.1], ["rumble", 26.0],
        ["bell", 30.25], ["wind_cold", 30.2], ["birds", 31.8], ["rain", 33.3], ["birds", 34.8], ["chirp", 35.4],
        ["paper", 37.6], ["burst", 38.85], ["boom_soft", 38.85], ["chime", 40.2], ["staff", 44.9], ["poof", 45.2],
        ["wind_hot", 45.8], ["water", 46.9], ["birds_eve", 48.4], ["doors", 52.8], ["choir", 53.4], ["bell", 55.3], ["wind_high", 57.6], ["boom", 61.4]]
json.dump({"total": TOTAL, "shots": [{"name": n, "t0": a, "t1": b} for n, a, b in SHOTS], "captions": caps, "cards": cards,
           "voice": voice, "music": music, "sfx": sfx}, open("timeline.json", "w"), indent=1)
print("total", TOTAL, "captions", len(caps), "voice end", voice[-1]["at"] + voice[-1]["dur"])

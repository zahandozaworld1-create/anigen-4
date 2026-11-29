"""Synthesised sound design for MONKEY KING Part 2: whooshes, somersaults, cloud rush, gongs, slams and booms, rumble and
debris, temple bell, wind (high/cold/hot), birdsong, rain, paper, rock burst, golden chime, staff thwack, demon poof,
river water, temple doors, choir shimmer, a cheeky monkey laugh. Reads timeline.json["sfx"] as [kind, time].
Usage: python3 tools/sfx_monkey2.py parts/part-2/timeline.json parts/part-2/audio/fx.wav"""
import sys, json, wave, numpy as np
from scipy.signal import butter, sosfilt

SR = 48000
TL = json.load(open(sys.argv[1])); OUT = sys.argv[2]; T = TL["total"]; N = int(SR * T)
rng = np.random.default_rng(1593); L = np.zeros(N); R = np.zeros(N)
def put(sig, at, pan=0.0, g=1.0):
    i = int(at * SR); a, b = max(0, i), min(N, i + len(sig))
    if a >= b: return
    s = sig[a - i:b - i] * g; L[a:b] += s * np.sqrt(0.5 * (1 - pan)); R[a:b] += s * np.sqrt(0.5 * (1 + pan))
bp = lambda x, lo, hi, o=2: sosfilt(butter(o, [lo, min(hi, SR / 2 - 200)], 'band', fs=SR, output='sos'), x)
lp = lambda x, f, o=2: sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
hp = lambda x, f, o=2: sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
tt = lambda d: np.arange(int(SR * d)) / SR
noise = lambda d: rng.normal(0, 1, int(SR * d))
def sweep_bp(x, f0, f1, q=1.4, blocks=48):
    out = np.zeros_like(x); n = len(x); bs = n // blocks + 1
    for k in range(blocks):
        a, b = k * bs, min(n, (k + 1) * bs)
        if a >= b: break
        f = f0 * (f1 / f0) ** (k / blocks); out[a:b] = bp(x, f / q, f * q)[a:b]
    return out
def fade(x, a=0.3, r=0.5):
    t = np.arange(len(x)) / SR; d = len(x) / SR; return x * np.minimum(1, t / a) * np.minimum(1, np.maximum(0, d - t) / r)

def whoosh(d=0.45, f0=300, f1=2400):
    t = tt(d); return sweep_bp(noise(d), f0, f1) * np.sin(np.pi * np.clip(t / d, 0, 1)) ** 2
def somersault():
    return np.concatenate([whoosh(0.28, 400, 2600), whoosh(0.28, 500, 3000), whoosh(0.4, 600, 1500)])
def cloudrush(d=1.6):
    t = tt(d); return sweep_bp(noise(d), 200, 1600, 1.6) * np.sin(np.pi * t / d) ** 1.5 + lp(noise(d), 150) * np.sin(np.pi * t / d) * 0.6
def gong(d=4.0, f0=120):
    t = tt(d); s = sum(np.sin(2 * np.pi * f0 * r * t + k) * np.exp(-t * (0.8 + 0.4 * k)) / (1 + 0.4 * k) for k, r in enumerate([1, 1.48, 2.03, 2.61, 3.3, 4.2]))
    return np.tanh(s * 0.9)
def boom(d=3.5):
    t = tt(d); f = 46 * (1 + 0.8 * np.exp(-t * 7)); sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.1)
    return np.tanh(1.3 * (sub + lp(noise(d), 400) * np.exp(-t * 14) * 1.2 + lp(noise(d), 180) * np.exp(-t * 1.4) * 0.6)) * 0.95
def slam():
    t = tt(1.4); return np.tanh(1.5 * (np.sin(2 * np.pi * 70 * t) * np.exp(-t * 6) + bp(noise(1.4), 300, 4000) * np.exp(-t * 18)))
def rumble(d=3.0):
    t = tt(d); return fade(lp(noise(d), 120, 4) * 4 * (0.7 + 0.3 * np.sin(2 * np.pi * 5 * t)), 0.4, 1.0)
def debris(d=2.5):
    out = np.zeros(int(SR * d))
    for k in range(40):
        i = int(rng.uniform(0, d - 0.2) ** 1.5 / d ** 0.5 * SR); n = int(0.12 * SR); t = np.arange(n) / SR
        out[i:i + n] += (bp(rng.normal(0, 1, n), rng.uniform(600, 2500), 6000) * np.exp(-t * 40) * rng.uniform(0.3, 1))[:len(out) - i]
    return out + lp(noise(d), 300) * np.exp(-tt(d) * 2) * 0.8
def bell(d=6.0, f0=196):
    t = tt(d); s = sum(a * np.sin(2 * np.pi * f0 * r * t) * np.exp(-t * dk) for r, a, dk in [(0.5, 0.6, 0.4), (1, 1, 0.6), (1.19, 0.5, 0.9), (1.5, 0.4, 1.0), (2.0, 0.35, 1.3), (2.51, 0.25, 1.7), (3.0, 0.2, 2.2)])
    beat = 1 + 0.15 * np.sin(2 * np.pi * 1.3 * t); strike = bp(noise(d), 800, 3000) * np.exp(-t * 40) * 0.3
    return s * beat * 0.5 + strike
def wind(d, lo=250, hi=900, k=0.6):
    t = tt(d); x = lp(noise(d), hi * 0.8); m = 0.6 + 0.4 * np.sin(2 * np.pi * 0.3 * t + 1) * np.sin(2 * np.pi * 0.11 * t)
    return fade((x * m + sweep_bp(noise(d), lo, hi, 1.8, 32) * 0.4) * k, 0.5, 0.8)
def chirp(d=0.5):
    out = np.zeros(int(SR * d))
    for k in range(3):
        n = int(0.09 * SR); t = np.arange(n) / SR; f = rng.uniform(2800, 4200) * (1 + 0.4 * np.sin(np.pi * t / 0.09))
        i = int(k * 0.13 * SR); out[i:i + n] += np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / 0.09)
    return out
def birds(d=1.6):
    out = np.zeros(int(SR * d))
    for k in range(int(d * 4)):
        c = chirp(0.45) * rng.uniform(0.3, 1); i = int(rng.uniform(0, d - 0.5) * SR); out[i:i + len(c)] += c
    return out
def rain(d=1.6):
    t = tt(d); x = hp(noise(d), 1500) * 0.35 + bp(noise(d), 400, 1200) * 0.25
    drops = np.zeros(len(t)); idx = rng.integers(0, len(t), int(d * 300)); drops[idx] = rng.uniform(-1, 1, len(idx))
    return fade(x + bp(drops, 2000, 7000) * 2, 0.1, 0.3)
def paper(d=0.6):
    t = tt(d); return bp(noise(d), 1500, 7000) * (0.5 + 0.5 * np.abs(np.sin(2 * np.pi * 9 * t))) * np.sin(np.pi * t / d)
def chime(d=2.6):
    t = tt(d); out = np.zeros(len(t))
    for k, f in enumerate([1568, 1976, 2349, 3136, 2637, 3951]):
        i = int(k * 0.06 * SR); s = np.sin(2 * np.pi * f * t[: len(t) - i]) * np.exp(-t[: len(t) - i] * 2.5) + 0.3 * np.sin(2 * np.pi * f * 2.76 * t[: len(t) - i]) * np.exp(-t[: len(t) - i] * 5)
        out[i:] += s / (1 + 0.2 * k)
    return out
def thwack(d=0.5):
    t = tt(d); return np.tanh(1.6 * (np.sin(2 * np.pi * 190 * t) * np.exp(-t * 26) + bp(noise(d), 800, 5000) * np.exp(-t * 55) * 1.2 + np.sin(2 * np.pi * 70 * t) * np.exp(-t * 12) * 0.8))
def poof(d=0.8):
    t = tt(d); return sweep_bp(noise(d), 2000, 300, 1.5) * np.exp(-t * 5) + chime(0.8)[:len(t)] * 0.15
def water(d=1.6):
    t = tt(d); x = bp(noise(d), 300, 2500) * (0.6 + 0.4 * np.sin(2 * np.pi * 3.1 * t) * np.sin(2 * np.pi * 1.7 * t))
    bl = np.zeros(len(t)); idx = rng.integers(0, len(t), int(d * 25)); bl[idx] = 1; bl = bp(bl, 600, 1800) * 3
    return fade(x + bl, 0.2, 0.4)
def doors(d=1.8):
    t = tt(d); f = 180 + 60 * np.sin(2 * np.pi * 0.7 * t); creak = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * (np.sin(2 * np.pi * 23 * t) > 0.3)
    return bp(creak.astype(float), 300, 2500) * np.sin(np.pi * t / d) * 0.6 + lp(noise(d), 200) * np.exp(-np.maximum(0, t - 1.3) * 9) * (t > 1.3) * 1.5
def choir(d=3.0):
    t = tt(d); s = np.zeros(len(t))
    for f in (587, 740, 880, 1175):
        for dt in (-0.004, 0.004): s += np.sin(2 * np.pi * f * (1 + dt) * t + rng.random() * 6)
    return fade(s * (1 + 0.2 * np.sin(2 * np.pi * 5 * t)) / 8, 1.2, 1.2)
def swell_hit(d=1.6):
    t = tt(d); return hp(noise(d), 3000) * np.exp(-t * 2) * 0.6 + boom(d) * 0.5
def laugh(d=1.3):
    """Cheeky monkey laugh: rapid 'hoo-hah' pulses with formants and rising/falling pitch."""
    out = np.zeros(int(SR * d))
    for k in range(7):
        n = int(0.12 * SR); t = np.arange(n) / SR; f0 = 380 + 120 * np.sin(k * 1.3) + 200 * (k % 2)
        src = np.sign(np.sin(2 * np.pi * f0 * (1 + 0.15 * t / 0.12) * t)) + rng.normal(0, 0.3, n)
        v = bp(src, 700, 1100) + 0.6 * bp(src, 1500, 2300) + 0.3 * bp(src, 2800, 3500)
        i = int(k * 0.15 * SR); out[i:i + n] += (v * np.sin(np.pi * t / 0.12) ** 0.7)[:len(out) - i]
    return out
GEN = {"whoosh": whoosh, "slam": slam, "gong": gong, "wind_high": lambda: wind(2.4, 500, 1600, 0.5), "laugh": laugh, "somersault": somersault,
       "cloudrush": cloudrush, "brush": lambda: whoosh(0.3, 1500, 5000), "swell_hit": swell_hit, "rumble": rumble, "boom": boom, "debris": debris,
       "bell": bell, "wind_cold": lambda: wind(1.8, 600, 2400, 0.7), "birds": birds, "rain": rain, "chirp": chirp, "paper": paper,
       "burst": lambda: debris(2.0) / 3 + boom(2.0) * 0.8, "boom_soft": lambda: boom(2.0) * 0.6,
       "chime": chime, "staff": thwack, "poof": poof, "wind_hot": lambda: wind(1.4, 200, 700, 0.8), "water": water, "birds_eve": lambda: birds(2.5),
       "doors": doors, "choir": choir}
LEVEL = {"whoosh": 0.45, "slam": 0.9, "gong": 0.55, "wind_high": 0.3, "laugh": 0.5, "somersault": 0.5, "cloudrush": 0.5, "brush": 0.3, "swell_hit": 0.6,
         "rumble": 0.6, "boom": 1.0, "debris": 0.55, "bell": 0.55, "wind_cold": 0.35, "birds": 0.3, "rain": 0.45, "chirp": 0.35, "paper": 0.35,
         "burst": 0.7, "boom_soft": 0.7, "chime": 0.45, "staff": 0.8, "poof": 0.55, "wind_hot": 0.35, "water": 0.4, "birds_eve": 0.25, "doors": 0.45, "choir": 0.3}
for kind, at in TL["sfx"]:
    s = np.asarray(GEN[kind](), dtype=float); s = s / (np.abs(s).max() + 1e-9)
    pan = 0.0 if kind in ("boom", "slam", "staff", "rumble", "bell", "gong") else float(rng.uniform(-0.35, 0.35))
    put(s, at, pan, LEVEL[kind])
pk = max(np.abs(L).max(), np.abs(R).max()); L, R = L / pk * 0.95, R / pk * 0.95
with wave.open(OUT, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.stack([L, R], 1) * 32767).astype("<i2").tobytes())
print("wrote", OUT, len(TL["sfx"]), "cues")

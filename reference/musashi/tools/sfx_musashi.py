"""Synthesised sound design for MUSASHI: whooshes, sword shing/clash, wooden thwacks, booms, crowd gasps, wind, rain,
thunder, fire, marching, battle roar, night ambience, counter ticks. Reads timeline.json["sfx"].
Usage: python3 tools/sfx_musashi.py parts/part-1/timeline.json parts/part-1/audio/fx.wav"""
import sys, json, wave, numpy as np
from scipy.signal import butter, sosfilt

SR = 48000
TL = json.load(open(sys.argv[1])); OUT = sys.argv[2]; T = TL["total"]; N = int(SR * T)
rng = np.random.default_rng(1604); L = np.zeros(N); R = np.zeros(N)
def put(sig, at, pan=0.0, g=1.0):
    i = int(at * SR); a, b = max(0, i), min(N, i + len(sig))
    if a >= b: return
    s = sig[a - i:b - i] * g; L[a:b] += s * np.sqrt(0.5 * (1 - pan)); R[a:b] += s * np.sqrt(0.5 * (1 + pan))
bp = lambda x, lo, hi, o=2: sosfilt(butter(o, [lo, hi], 'band', fs=SR, output='sos'), x)
lp = lambda x, f, o=2: sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
hp = lambda x, f, o=2: sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
tt = lambda d: np.arange(int(SR * d)) / SR
noise = lambda d: rng.normal(0, 1, int(SR * d))
def sweep_bp(x, f0, f1, q=1.4, blocks=48):
    out = np.zeros_like(x); n = len(x); bs = n // blocks + 1
    for k in range(blocks):
        a, b = k * bs, min(n, (k + 1) * bs)
        if a >= b: break
        f = f0 * (f1 / f0) ** (k / blocks); out[a:b] = bp(x, f / q, min(f * q, SR / 2 - 100))[a:b]
    return out
def env_ad(n, a, d): t = np.arange(n) / SR; return np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) * d)

def whoosh(d=0.45):
    x = noise(d); t = tt(d); e = np.sin(np.pi * np.clip(t / d, 0, 1)) ** 2
    return sweep_bp(x, 300, 2400) * e * 0.9
def shing(d=1.4):
    t = tt(d); s = sum(np.sin(2 * np.pi * f * t + k) * np.exp(-t * (2.2 + k * 0.9)) / (1 + k * 0.4) for k, f in enumerate([2350, 3170, 4410, 5980, 7300]))
    scrape = bp(noise(d), 3000, 9000) * np.exp(-t * 6) * np.minimum(1, t / 0.12) * 0.6
    return (s * 0.35 + scrape) * np.minimum(1, t / 0.08)
def clash(d=1.1):
    t = tt(d); s = sum(np.sin(2 * np.pi * f * t) * np.exp(-t * (6 + 3 * k)) for k, f in enumerate([1530, 2420, 3810, 5230, 6900]))
    hit = hp(noise(d), 1500) * np.exp(-t * 45)
    return np.tanh(1.5 * (0.35 * s + 0.8 * hit))
def thwack(d=0.5):
    t = tt(d); body = np.sin(2 * np.pi * 190 * t) * np.exp(-t * 26) + 0.6 * np.sin(2 * np.pi * 520 * t) * np.exp(-t * 40)
    crack = bp(noise(d), 800, 5000) * np.exp(-t * 55); low = np.sin(2 * np.pi * 70 * t) * np.exp(-t * 12)
    return np.tanh(1.6 * (body + crack * 1.2 + low * 0.8)) * 0.9
def boom(d=3.5):
    t = tt(d); f = 52 * (1 + 0.8 * np.exp(-t * 7)); sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.1)
    thump = lp(noise(d), 400) * np.exp(-t * 14) * 1.2; tail = lp(noise(d), 180) * np.exp(-t * 1.6) * 0.5
    return np.tanh(1.3 * (sub + thump + tail)) * 0.95
def taiko(d=2.5):
    t = tt(d); f = 60 * (1 + 0.5 * np.exp(-t * 15)); return np.tanh(1.3 * (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.5) + lp(noise(d), 900) * np.exp(-t * 35)))
def thud(d=0.8):
    t = tt(d); return np.tanh(1.5 * (np.sin(2 * np.pi * 62 * t) * np.exp(-t * 10) + lp(noise(d), 700) * np.exp(-t * 18) * 0.9 + bp(noise(d), 800, 3000) * np.exp(-t * 8) * 0.25 * (t > 0.03)))
def gasp(d=1.1):
    out = np.zeros(int(SR * d))
    for v in range(14):     # many voices, each a short breathy "hah" with a vowel formant
        dl = rng.uniform(0, 0.12); n = int(SR * rng.uniform(0.35, 0.6)); t = np.arange(n) / SR
        f1, f2 = rng.uniform(650, 850), rng.uniform(1100, 1500)
        x = rng.normal(0, 1, n); s = bp(x, f1 * 0.85, f1 * 1.15) + 0.7 * bp(x, f2 * 0.85, f2 * 1.15) + 0.3 * bp(x, 2400, 3200)
        e = np.minimum(1, t / 0.03) * np.exp(-t * 6); i = int(dl * SR); out[i:i + n] += (s * e)[: len(out) - i]
    return out / 6
def wind(d):
    x = lp(noise(d), 700); t = tt(d); m = 0.6 + 0.4 * np.sin(2 * np.pi * 0.23 * t + 1) * np.sin(2 * np.pi * 0.07 * t)
    gust = sweep_bp(noise(d), 250, 900, 1.8, 32) * 0.4
    e = np.minimum(1, t / 0.6) * np.minimum(1, (d - t) / 0.6); return (x * m + gust) * e * 0.6
def rain(d):
    t = tt(d); x = hp(noise(d), 1500) * 0.35 + bp(noise(d), 400, 1200) * 0.25
    drops = np.zeros(len(t)); idx = rng.integers(0, len(t), int(d * 300)); drops[idx] = rng.uniform(-1, 1, len(idx)); drops = bp(drops, 2000, 7000) * 2
    e = np.minimum(1, t / 0.15) * np.minimum(1, (d - t) / 0.3); return (x + drops) * e
def thunder(d=3.0):
    t = tt(d); x = lp(noise(d), 260, 4) * 3; crack = bp(noise(d), 500, 3000) * np.exp(-t * 10) * 0.8
    e = np.minimum(1, t / 0.05) * np.exp(-t * 0.9) * (0.7 + 0.3 * np.sin(2 * np.pi * 3 * t) ** 2); return np.tanh((x + crack) * e)
def fire(d):
    t = tt(d); roar = lp(noise(d), 300) * 0.5; c = np.zeros(len(t)); idx = rng.integers(0, len(t), int(d * 40)); c[idx] = rng.uniform(-1, 1, len(idx)) * 3
    c = bp(c, 1200, 6000); e = np.minimum(1, t / 0.2) * np.minimum(1, (d - t) / 0.3); return (roar + c) * e
def march(d):
    out = np.zeros(int(SR * d))
    for k in range(int(d * 4.5)):
        i = int((k / 4.5 + rng.uniform(0, 0.03)) * SR); n = int(0.18 * SR); t = np.arange(n) / SR
        s = lp(rng.normal(0, 1, n), 500) * np.exp(-t * 30) + bp(rng.normal(0, 1, n), 2500, 6000) * np.exp(-t * 20) * 0.25   # step + armour rattle
        out[i:i + n] += s[: max(0, len(out) - i)]
    t = tt(d); return out * np.minimum(1, t / 0.5) * np.minimum(1, (d - t) / 0.5) * 0.9
def crowd(d):
    out = np.zeros(int(SR * d)); t = tt(d)
    for v in range(10):
        f1 = rng.uniform(400, 800); m = 0.5 + 0.5 * np.sin(2 * np.pi * rng.uniform(2, 5) * t + rng.uniform(0, 6)) ** 2
        out += bp(noise(d), f1 * 0.8, f1 * 1.25) * m
    return out / 5 * np.minimum(1, t / 0.4) * np.minimum(1, (d - t) / 0.4)
def battle(d):
    t = tt(d); x = crowd(d) * 1.5 + lp(noise(d), 200) * 0.6
    for k in range(int(d * 3)): put_local = None
    e = np.minimum(1, t / 0.4) * np.minimum(1, (d - t) / 0.6); out = x * e
    for k in range(int(d * 2.5)):            # distant clashes
        c = clash(0.6) * rng.uniform(0.15, 0.35); i = rng.integers(0, max(1, len(out) - len(c))); out[i:i + len(c)] += lp(c, 3500)
    return out
def steps(d):
    out = np.zeros(int(SR * d))
    for k in range(int(d * 1.9)):
        i = int(k / 1.9 * SR); n = int(0.2 * SR); t = np.arange(n) / SR
        out[i:i + n] += (bp(rng.normal(0, 1, n), 1500, 6000) * np.exp(-t * 18) * 0.6 + lp(rng.normal(0, 1, n), 300) * np.exp(-t * 35))[: max(0, len(out) - i)]
    return out * 0.8
def night(d):
    t = tt(d); cr = np.zeros(len(t))
    for c in range(4):
        f = rng.uniform(4200, 5200); rate = rng.uniform(14, 20); ph = rng.uniform(0, 6)
        gate = (np.sin(2 * np.pi * rate * t + ph) > 0.3) * (np.sin(2 * np.pi * 0.6 * t + ph) > -0.2)
        cr += np.sin(2 * np.pi * f * t) * gate * 0.12
    return (cr + wind(d) * 0.4) * np.minimum(1, t / 0.4) * np.minimum(1, (d - t) / 0.4)
def tick_track(d, n=11):
    out = np.zeros(int(SR * d))
    for k in range(n):
        u = (k + 1) / (n + 1); i = int(d * (u * u * 0.4 + u * 0.6) * SR); m = int(0.04 * SR); t = np.arange(m) / SR
        out[i:i + m] += (np.sin(2 * np.pi * 1800 * t) * np.exp(-t * 120) + bp(rng.normal(0, 1, m), 3000, 8000) * np.exp(-t * 150) * 0.5)[: max(0, len(out) - i)]
    return out
def petals(d=1.6):
    t = tt(d); return sweep_bp(noise(d), 1500, 6000, 1.6, 32) * np.sin(np.pi * t / d) ** 2 * 0.5

GEN = {"whoosh": lambda e: whoosh(), "shing": lambda e: shing(), "clash": lambda e: clash(), "thwack": lambda e: thwack(), "boom": lambda e: boom(),
       "taiko": lambda e: taiko(), "thud": lambda e: thud(), "gasp": lambda e: gasp(), "wind": lambda e: wind(e["d"]), "rain": lambda e: rain(e["d"]),
       "thunder": lambda e: thunder(), "fire": lambda e: fire(e["d"]), "march": lambda e: march(e["d"]), "crowd": lambda e: crowd(e["d"]),
       "battle": lambda e: battle(e["d"]), "steps": lambda e: steps(e["d"]), "night": lambda e: night(e["d"]), "tick": lambda e: tick_track(e["d"]), "petals": lambda e: petals()}
LEVEL = {"whoosh": 0.5, "shing": 0.6, "clash": 0.7, "thwack": 0.9, "boom": 1.0, "taiko": 0.8, "thud": 0.7, "gasp": 0.8, "wind": 0.35, "rain": 0.45, "thunder": 0.7,
         "fire": 0.5, "march": 0.5, "crowd": 0.35, "battle": 0.55, "steps": 0.5, "night": 0.35, "tick": 0.45, "petals": 0.45}
for k, e in enumerate(TL["sfx"]):
    s = GEN[e["k"]](e); s = s / (np.abs(s).max() + 1e-9)
    pan = 0.0 if e["k"] in ("boom", "taiko", "thwack", "thud") else float(rng.uniform(-0.35, 0.35))
    put(s, e["t"], pan, LEVEL[e["k"]] * e.get("g", 1.0))
pk = max(np.abs(L).max(), np.abs(R).max()); L, R = L / pk * 0.95, R / pk * 0.95
with wave.open(OUT, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.stack([L, R], 1) * 32767).astype("<i2").tobytes())
print("wrote", OUT, len(TL["sfx"]), "cues")

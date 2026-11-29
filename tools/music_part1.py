"""Original score for MONKEY KING Part 1: synthesised fast drums (big tanggu drum + small drum), gongs, cymbal crashes,
a bright plucked pentatonic melody (zither/pipa-like Karplus-Strong) and a bamboo-flute line. Sections follow the shots.
Usage: python3 tools/music_part1.py parts/part-1/timeline.json parts/part-1/audio/music.wav"""
import sys, json, wave, numpy as np
from scipy.signal import butter, sosfilt

SR = 48000
TL = json.load(open(sys.argv[1])); OUT = sys.argv[2]; T = TL["total"]
N = int(SR * T); rng = np.random.default_rng(1592)
L = np.zeros(N); R = np.zeros(N)
S = {s["name"]: s["t0"] for s in TL["shots"]}; BLACK = S["black"]

def put(sig, at, pan=0.0, gain=1.0):
    i = int(at * SR)
    if i >= N or i + len(sig) <= 0: return
    a, b = max(0, i), min(N, i + len(sig)); s = sig[a - i:b - i] * gain
    L[a:b] += s * np.sqrt(0.5 * (1 - pan)); R[a:b] += s * np.sqrt(0.5 * (1 + pan))
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], 'band', fs=SR, output='sos'), x)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)

def bigdrum(amp=1.0, f0=62, dur=1.8):
    t = np.arange(int(SR * dur)) / SR; f = f0 * (1 + 0.6 * np.exp(-t * 18))
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 3.2) + 0.3 * np.sin(2 * np.pi * np.cumsum(f * 1.6) / SR) * np.exp(-t * 6)
    hit = lp(rng.normal(0, 1, len(t)), 1200) * np.exp(-t * 40)
    return amp * np.tanh(1.5 * (body + hit)) * 0.8
def smalldrum(amp=0.5):
    t = np.arange(int(SR * 0.2)) / SR
    return amp * (0.6 * np.sin(2 * np.pi * 330 * t * (1 + 0.15 * np.exp(-t * 50))) * np.exp(-t * 30) + 0.7 * bp(rng.normal(0, 1, len(t)), 1200, 5000) * np.exp(-t * 60))
def gong(amp=0.6, f0=110, dur=4.0):
    t = np.arange(int(SR * dur)) / SR; s = np.zeros_like(t)
    for k, r in enumerate([1, 1.48, 1.95, 2.52, 3.1, 3.9]):
        bend = 1 + 0.03 * (1 - np.exp(-t * 2)) * (1 if k == 0 else 0.5)          # the opera-gong upward pitch glide
        s += np.sin(2 * np.pi * np.cumsum(f0 * r * bend) / SR) * np.exp(-t * (0.8 + 0.5 * k)) / (1 + k * 0.5)
    hit = bp(rng.normal(0, 1, len(t)), 300, 3000) * np.exp(-t * 20) * 0.4
    return amp * np.tanh(s * 0.6 + hit)
def cymbal(amp=0.4, dur=2.2):
    t = np.arange(int(SR * dur)) / SR; x = hp(rng.normal(0, 1, len(t)), 3500)
    ring = sum(np.sin(2 * np.pi * f * t) for f in (3300, 4710, 6120, 7980)) * 0.08
    return amp * (x + ring) * np.exp(-t * 2.2) * np.minimum(1, t / 0.003)
def clap(amp=0.35):   # small cymbal pair (bo) on the off-beats
    t = np.arange(int(SR * 0.35)) / SR; return amp * hp(rng.normal(0, 1, len(t)), 5000) * np.exp(-t * 18)
def pluck(freq, dur=0.9, amp=0.3, bright=0.5):
    n = int(SR * dur); p = max(2, int(SR / freq)); y = np.zeros(n); y[:p] = rng.uniform(-1, 1, p)
    for s in range(p, n, p):
        e = min(s + p, n); seg = y[s - p:e - p]; y[s:e] = 0.996 * (bright * seg + (1 - bright) * 0.5 * (seg + np.roll(seg, -1)[:len(seg)]))
    t = np.arange(n) / SR; att = hp(rng.normal(0, 1, n), 3000) * np.exp(-t * 120) * 0.3
    return amp * (y + att) * np.minimum(1, (n - np.arange(n)) / (0.03 * SR))
def flute(freq, dur, amp=0.16, vib=5.5):
    t = np.arange(int(SR * dur)) / SR
    env = np.minimum(1, t / 0.08) * np.minimum(1, (dur - t) / 0.25) ** 1.2
    v = 1 + 0.008 * np.sin(2 * np.pi * vib * t) * np.minimum(1, t / 0.3)
    ph = 2 * np.pi * np.cumsum(freq * v) / SR
    buzz = bp(rng.normal(0, 1, len(t)), freq * 2, freq * 6) * 0.15                     # dimo membrane buzz
    return amp * env * (np.sin(ph) + 0.3 * np.sin(2 * ph) + 0.1 * np.sin(3 * ph) + buzz + bp(rng.normal(0, 1, len(t)), freq * 0.8, freq * 3) * 0.25)
def pad(notes, dur, amp=0.05, bright=1200):
    t = np.arange(int(SR * dur)) / SR; s = np.zeros_like(t)
    for f in notes:
        for d in (-0.07, 0, 0.07): s += 2 * ((f * 2 ** (d / 12) * t + rng.random()) % 1) - 1
    return amp * lp(s, bright) * np.minimum(1, t / 0.8) * np.minimum(1, (dur - t) / 0.8) / len(notes)

PENT = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86]       # D major pentatonic (gong mode)
def groove(t0, t1, bpm, inten=1.0, mel=None, oct=12):
    beat = 60 / bpm; k = 0; t = t0
    while t < t1 - 0.05:
        if k % 8 in (0, 3, 6): put(bigdrum(0.7 * inten, 60 if k % 8 else 56), t)
        put(smalldrum(0.18 * inten if k % 2 else 0.26 * inten), t, 0.3 if k % 2 else -0.3)
        if k % 4 == 2: put(clap(0.22 * inten), t, 0.4)
        if mel and k % 2 == 0: put(pluck(hz(PENT[mel[(k // 2) % len(mel)]] + oct - 12), 0.5, 0.2 * inten, 0.55), t, -0.25)
        t += beat / 2; k += 1

# ---- title: drum roll + gong slam
for k in range(16): put(smalldrum(0.1 + 0.02 * k), 0.02 + k * 0.03, 0.3 if k % 2 else -0.3)
put(gong(0.9, 98, 4.5), 0.55); put(cymbal(0.55), 0.55); put(bigdrum(1.0, 50, 2.5), 0.55)
for k in range(8): put(pluck(hz(PENT[[5, 6, 7, 8, 9, 8, 7, 9][k]]), 0.4, 0.2), 0.7 + k * 0.12, 0.2)
# ---- mountain intro: flute over a pad, light plucks; egg builds
put(pad([hz(50), hz(57)], S["burst"] - S["vista"] + 0.5, 0.05, 700), S["vista"])
t = S["vista"] + 0.2
for n, d in [(74, 0.5), (76, 0.25), (78, 0.7), (81, 0.5), (78, 0.4), (76, 1.2)]:
    put(flute(hz(n), d * 1.1, 0.12), t, 0.1); t += d
for k, tt in enumerate(np.arange(S["vista"], S["burst"] - 0.2, 0.42)): put(pluck(hz(PENT[[0, 2, 3, 2][k % 4]] + 12), 0.8, 0.14), tt, -0.2)
for j, tt in enumerate(np.arange(S["egg"] + 0.6, S["burst"], 0.16)): put(smalldrum(0.08 + 0.015 * j), tt, 0.2)
# ---- burst: gong + crash, then fast groove through the waterfall and crowning
put(gong(0.8, 104, 3.5), S["burst"]); put(cymbal(0.5), S["burst"]); put(bigdrum(1.0, 52, 2.2), S["burst"])
groove(S["burst"] + 0.3, S["sad1"], 126, 1.0, mel=[3, 4, 5, 4, 3, 2, 3, 0], oct=12)
put(cymbal(0.4), S["leap"]); put(cymbal(0.4), S["cave"]); put(gong(0.5, 120), S["cave"])
# ---- calm: kings die
put(pad([hz(50), hz(57), hz(62)], S["raft"] - S["sad1"] + 0.6, 0.06, 900), S["sad1"])
t = S["sad1"] + 0.3
for n, d in [(81, 1.0), (78, 0.6), (76, 1.2), (74, 1.6)]:
    put(flute(hz(n), d * 1.2, 0.13, vib=4.8), t, -0.1); t += d
# ---- journey + training: driving groove, building
groove(S["raft"], S["somersault"], 120, 0.9, mel=[0, 2, 3, 5, 3, 2, 4, 3])
for k in range(10): put(pluck(hz(PENT[k % 11] + 12), 0.3, 0.16), S["transform"] + k * 0.25, 0.3)
put(cymbal(0.5), S["somersault"]); put(gong(0.6, 110), S["somersault"])
for j in range(8): put(smalldrum(0.15 + 0.02 * j), S["somersault"] + 0.4 + j * 0.06, -0.2)
groove(S["palace"], S["heaven"], 132, 1.0, mel=[5, 4, 3, 4, 5, 7, 6, 5])
put(pad([hz(45), hz(52)], S["heaven"] - S["palace"], 0.05, 600), S["palace"])
put(gong(0.9, 92, 4.0), S["grow"]); put(cymbal(0.6), S["grow"]); put(bigdrum(1.0, 48, 2.5), S["grow"])
# ---- Heaven: cheeky, bouncy pluck tune; insult = gong hit; peaches = playful
groove(S["heaven"], S["insult"], 116, 0.7, mel=[7, 5, 6, 4, 5, 3, 4, 2])
put(gong(0.8, 130), S["insult"]); put(cymbal(0.5), S["insult"])
groove(S["insult"] + 0.4, S["sage"], 124, 0.85, mel=[3, 5, 7, 5, 6, 4, 5, 3])
# ---- Great Sage: big, regal hits
put(gong(1.0, 88, 4.5), S["sage"]); put(cymbal(0.6), S["sage"]); put(bigdrum(1.0, 46, 2.6), S["sage"])
put(pad([hz(50), hz(57), hz(62), hz(66)], S["army"] - S["sage"] + 0.3, 0.07, 1400), S["sage"])
t = S["sage2"]
for n, d in [(74, 0.4), (78, 0.4), (81, 0.8), (83, 0.4), (86, 1.2)]:
    put(flute(hz(n), d * 1.1, 0.15), t, 0.0); t += d
# ---- battle: fastest groove, crashes on hits
groove(S["army"], S["hand"], 144, 1.1, mel=[3, 5, 3, 7, 5, 8, 7, 5])
for k in ("army", "fight", "clones", "laugh"): put(cymbal(0.45), S[k])
# ---- the hand: everything drops to a low gong and a hush; final slow flute
put(gong(1.0, 70, 5.0), S["hand"]); put(pad([hz(38), hz(45), hz(50)], BLACK - S["hand"], 0.08, 500), S["hand"])
t = S["hand"] + 0.8
for n, d in [(69, 1.0), (71, 0.8), (66, 1.6)]:
    put(flute(hz(n), d * 1.2, 0.1, vib=4.5), t, 0.0); t += d

def reverb(x, dur=2.2, decay=2.8, mix=0.25):
    n = int(SR * dur); t = np.arange(n) / SR; ir = rng.normal(0, 1, n) * np.exp(-t * decay); ir[0] = 0; ir = lp(ir, 5500); ir /= np.sqrt((ir ** 2).sum())
    Lf = 1 << int(np.ceil(np.log2(len(x) + n))); w = np.fft.irfft(np.fft.rfft(x, Lf) * np.fft.rfft(ir, Lf), Lf)[:len(x)]
    return x + mix * w * 0.5
L, R = reverb(L), reverb(np.roll(R, 240))
cut = int(BLACK * SR); fade = int(0.02 * SR); L[cut - fade:cut] *= np.linspace(1, 0, fade); R[cut - fade:cut] *= np.linspace(1, 0, fade); L[cut:] = 0; R[cut:] = 0
pk = max(np.abs(L).max(), np.abs(R).max()); L, R = L / pk * 0.9, R / pk * 0.9
with wave.open(OUT, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.stack([L, R], 1) * 32767).astype("<i2").tobytes())
print("wrote", OUT, f"{T:.1f}s")

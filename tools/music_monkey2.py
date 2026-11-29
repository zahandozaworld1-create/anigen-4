"""Original score for MONKEY KING Part 2: a pentatonic theme (D major pentatonic) on plucked pipa/zheng-style strings and a
bamboo flute, war drums and gongs for the wager and the slam, a hushed drone for the 500 years, a driving journey groove,
and a warm orchestral swell (string + choir pads) for the ending. Sections follow timeline.json["music"].
Usage: python3 tools/music_monkey2.py parts/part-2/timeline.json parts/part-2/audio/music.wav"""
import sys, json, wave, numpy as np
from scipy.signal import butter, sosfilt

SR = 48000
TL = json.load(open(sys.argv[1])); OUT = sys.argv[2]; T = TL["total"]
SEC = {n: (a, b) for n, a, b in TL["music"]}
N = int(SR * T); rng = np.random.default_rng(1592)
L = np.zeros(N); R = np.zeros(N)

def put(sig, at, pan=0.0, gain=1.0):
    i = int(at * SR)
    if i >= N or i + len(sig) <= 0: return
    a, b = max(0, i), min(N, i + len(sig)); s = sig[a - i:b - i] * gain
    L[a:b] += s * np.sqrt(0.5 * (1 - pan)); R[a:b] += s * np.sqrt(0.5 * (1 + pan))
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], 'band', fs=SR, output='sos'), x)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)

def drum(amp=1.0, f0=60, dur=2.2):              # big war drum
    t = np.arange(int(SR * dur)) / SR; f = f0 * (1 + 0.5 * np.exp(-t * 16))
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.8) + 0.3 * np.sin(2 * np.pi * np.cumsum(f * 1.5) / SR) * np.exp(-t * 5)
    hit = lp(rng.normal(0, 1, len(t)), 1000) * np.exp(-t * 35)
    return amp * np.tanh(1.3 * (body + hit)) * 0.8
def small_drum(amp=0.4):
    t = np.arange(int(SR * 0.22)) / SR
    return amp * (0.6 * np.sin(2 * np.pi * 330 * t * (1 + 0.15 * np.exp(-t * 50))) * np.exp(-t * 30) + 0.6 * bp(rng.normal(0, 1, len(t)), 1200, 5000) * np.exp(-t * 60))
def gong(amp=0.6, f0=110, dur=5.0):
    t = np.arange(int(SR * dur)) / SR; s = np.zeros_like(t)
    for k, r in enumerate([1, 1.48, 2.03, 2.61, 3.3, 4.2, 5.4]):
        fk = f0 * r * (1 + 0.012 * np.exp(-t * 1.5)); s += np.sin(2 * np.pi * np.cumsum(fk) / SR + k) * np.exp(-t * (0.6 + 0.35 * k)) / (1 + 0.4 * k)
    swell = np.minimum(1, t / 0.06) * (1 + 0.6 * np.exp(-((t - 0.5) / 0.4) ** 2))
    return amp * np.tanh(s * swell * 0.8 + hp(rng.normal(0, 1, len(t)), 3000) * np.exp(-t * 3) * 0.08)
def cymbal(amp=0.3, dur=3.0, swell=False):
    t = np.arange(int(SR * dur)) / SR; x = hp(rng.normal(0, 1, len(t)), 4000)
    e = (t / dur) ** 2.2 if swell else np.exp(-t * 1.6)
    return amp * x * e
def pluck(freq, dur=1.3, amp=0.3, bright=0.55):
    """Karplus-Strong plucked silk string (pipa/zheng-like) with a quick tremolo-friendly attack and gentle bend."""
    n = int(SR * dur); p = max(2, int(SR / freq)); y = np.zeros(n); y[:p] = rng.uniform(-1, 1, p) * np.hanning(p) ** 0.3
    a = 0.5 + 0.49 * bright
    for s in range(p, n, p):
        e = min(s + p, n); seg = y[s - p:e - p]; y[s:e] = 0.996 * (a * seg + (1 - a) * np.roll(seg, 1)[:len(seg)])
    t = np.arange(n) / SR; ratio = 1 + 0.012 * np.exp(-t * 20); ti = np.clip(np.cumsum(ratio), 0, n - 1); y = np.interp(ti, np.arange(n), y)
    att = hp(rng.normal(0, 1, n), 3000) * np.exp(-t * 120) * 0.3
    return amp * (y + att) * np.minimum(1, (n - np.arange(n)) / (0.05 * SR))
def flute(freq, dur, amp=0.16, vib=5.0):
    t = np.arange(int(SR * dur)) / SR
    env = np.minimum(1, t / 0.12) * np.minimum(1, np.maximum(0, dur - t) / 0.3) ** 1.2
    v = 1 + 0.007 * np.sin(2 * np.pi * vib * t) * np.minimum(1, t / 0.4); ph = 2 * np.pi * np.cumsum(freq * v) / SR
    tone = np.sin(ph) + 0.22 * np.sin(2 * ph) + 0.1 * np.sin(3 * ph)
    breath = bp(rng.normal(0, 1, len(t)), freq * 0.8, min(freq * 3, 20000)) * 0.3
    membrane = np.tanh(3 * np.sin(2 * ph)) * 0.05                       # dizi membrane buzz
    return amp * env * (tone + breath + membrane)
def pad(notes, dur, amp=0.06, bright=1200, attack=1.2, release=1.5, choir=False):
    t = np.arange(int(SR * dur)) / SR; s = np.zeros_like(t)
    for f in notes:
        for d in (-0.1, -0.03, 0.04, 0.11):
            ff = f * 2 ** (d / 12); s += 2 * ((ff * t + rng.random()) % 1) - 1
    s = lp(s, bright)
    if choir: s = bp(s, 500, 900) * 1.6 + bp(s, 1000, 1500) * 0.9 + lp(s, 400) * 0.6     # "ah" formants
    env = np.minimum(1, t / attack) * np.minimum(1, np.maximum(0, dur - t) / release)
    return amp * s * env / len(notes)
def bass(freq, dur, amp=0.2):
    t = np.arange(int(SR * dur)) / SR
    return amp * lp(np.sin(2 * np.pi * freq * t) + 0.3 * np.sign(np.sin(2 * np.pi * freq * t)), 400) * np.minimum(1, t / 0.02) * np.exp(-t * 1.2)

SC = [50, 52, 54, 57, 59, 62, 64, 66, 69, 71, 74, 76, 78, 81]   # D major pentatonic
THEME = [(69, 0.5), (71, 0.5), (74, 1.0), (76, 0.5), (74, 0.5), (71, 0.75), (69, 1.25)]   # the series motif
def theme(at, speed=1.0, octave=12, amp=0.14, inst="flute", stop=1e9):
    t = at
    for n, d in THEME:
        dd = d / speed
        if t + 0.1 > stop: break
        if inst == "flute": put(flute(hz(n + octave), min(dd * 1.15, stop - t), amp), t, 0.1)
        else: put(pluck(hz(n + octave), 1.4, amp), t, -0.15); put(pluck(hz(n + octave), 0.9, amp * 0.35), t + 0.06, 0.2)
        t += dd
    return t

# ---- wager (title slam, the offer, the laugh): playful plucks + war drums
a, b = SEC["wager"]
for k in range(12): put(small_drum(0.12 + 0.03 * k), 0.02 + k * 0.04, -0.3 if k % 2 else 0.3)
put(drum(1.0, 52, 3.0), 0.52); put(gong(0.55, 98), 0.53); put(cymbal(0.25), 0.53, 0.3)
for k in range(8): put(pluck(hz(SC[5 + k % 4] + 12), 0.5, 0.14), 0.06 + k * 0.05, -0.2)
put(pad([hz(50), hz(57), hz(62)], b - 2.0 + 0.6, 0.05, 900), 2.0)
beat = 60 / 96; k = 0; tt = 2.2
riff = [5, 7, 8, 7, 5, 4, 5, 3]
while tt < b - 0.05:
    put(pluck(hz(SC[riff[k % 8]] + (12 if tt > 7.2 else 0)), 0.8, 0.13), tt, -0.25)
    if k % 4 == 0: put(drum(0.35, 64), tt)
    if k % 2 == 1: put(small_drum(0.07), tt, 0.35)
    tt += beat / 2; k += 1
theme(4.4, 1.2, 12, 0.1, "flute", stop=7.0)
# ---- leap (somersaults, pillars, the signature, the jump back): fast drums and running plucks
a, b = SEC["leap"]; beat = 60 / 128; k = 0; tt = a
while tt < b - 0.05:
    if k % 4 in (0, 3): put(drum(0.6, 58 + 4 * (k % 2)), tt, -0.15 if k % 2 else 0.15)
    put(small_drum(0.1 if k % 2 else 0.16), tt, 0.4 if k % 2 else -0.4)
    put(pluck(hz(SC[[5, 6, 7, 8, 9, 8, 7, 6][k % 8]] + 12), 0.45, 0.11), tt, -0.3)
    if k % 16 == 0: put(cymbal(0.12, 1.5), tt, 0.4)
    tt += beat / 2; k += 1
put(pad([hz(50), hz(57), hz(64)], b - a, 0.05, 1100), a)
theme(12.2, 1.3, 12, 0.12, "flute", stop=17.0)
# ---- reveal: everything drops to a suspended low drone; a rising string cluster
a, b = SEC["reveal"]
put(gong(0.5, 82, 5), a + 0.05); put(pad([hz(38), hz(45), hz(51)], b - a + 0.6, 0.09, 600, 0.3, 0.6), a)
put(pad([hz(62), hz(63), hz(69)], b - a, 0.05, 2400, 3.5, 0.3), a)
put(cymbal(0.35, b - a, swell=True), a)
# ---- slam: the hand turns, the mountain falls
a, b = SEC["slam"]
for j in range(10): put(drum(0.35 + 0.05 * j, 56), a + j * 0.2 * (1 - j / 25))
put(drum(1.0, 44, 3.5), 25.93); put(gong(0.8, 70, 6), 25.95); put(cymbal(0.4), 25.95, -0.3)
put(pad([hz(38), hz(45)], b - 25.9 + 1.5, 0.08, 400, 0.05, 1.5), 25.9)
# ---- 500 years: hushed drone, slow soft theme on the flute, sparse plucks
a, b = SEC["years"]
put(pad([hz(50), hz(57)], b - a + 1.0, 0.05, 500, 1.5, 1.2), a)
theme(30.4, 0.75, 12, 0.08, "flute", stop=36.2)
for j, tt in enumerate(np.arange(a + 0.6, b - 0.3, 1.6)): put(pluck(hz(SC[[5, 8, 7, 4][j % 4]]), 2.0, 0.07), tt, 0.25)
# ---- freed: rising plucks, drum swell, bright hit, the circlet chime is SFX
a, b = SEC["free"]
for j in range(14): put(pluck(hz(SC[3 + j % 10] + 12), 0.7, 0.06 + 0.006 * j), a + 0.6 + j * 0.13, -0.2 + 0.03 * j)
put(drum(0.9, 50, 3), 38.85); put(gong(0.4, 110, 4), 38.86); put(pad([hz(50), hz(57), hz(66)], b - 38.8 + 0.4, 0.06, 1500), 38.8)
# ---- journey: steady road groove (112 bpm) + the theme on plucks and flute + strings
a, b = SEC["journey"]; beat = 60 / 112; k = 0; tt = a
while tt < b - 0.05:
    if k % 4 == 0: put(drum(0.5, 60), tt)
    if k % 4 == 2: put(drum(0.3, 66), tt)
    put(small_drum(0.06 if k % 2 else 0.1), tt, 0.35)
    if k % 2 == 0: put(bass(hz([38, 38, 45, 43][(k // 8) % 4]), 0.6, 0.16), tt)
    tt += beat / 2; k += 1
put(pad([hz(50), hz(57), hz(62), hz(66)], b - a, 0.06, 1500), a)
theme(41.1, 1.15, 12, 0.11, "pluck"); theme(44.6, 1.15, 24, 0.09, "flute", stop=b)
# ---- calm (patience, the temple): soft arpeggios, warm pad, the theme slowed and softened
a, b = SEC["calm"]
put(pad([hz(50), hz(57), hz(62), hz(66)], b - a + 1.0, 0.055, 1200, 1.5, 1.5), a)
for j, tt in enumerate(np.arange(a + 0.2, b, 0.62)): put(pluck(hz(SC[[5, 8, 10, 8, 7, 8, 10, 12][j % 8]]), 2.2, 0.07), tt, 0.2 * np.sin(j))
theme(49.2, 0.7, 12, 0.08, "flute", stop=b)
# ---- swell: full warm orchestral swell, choir, theme in octaves, final chord rings into the black card
a, b = SEC["swell"]
put(pad([hz(50), hz(57), hz(62), hz(66), hz(69)], T - a, 0.11, 2200, 1.8, 2.5), a)
put(pad([hz(62), hz(66), hz(69), hz(74)], T - a, 0.07, 1800, 2.2, 2.5, choir=True), a + 0.2)
put(pad([hz(38)], T - a, 0.08, 300, 1.0, 2.5), a)
theme(a + 0.6, 0.85, 12, 0.13, "flute"); theme(a + 0.6, 0.85, 0, 0.08, "pluck")
put(cymbal(0.22, 2.2, swell=True), b - 2.2); put(drum(0.6, 46, 3.5), b); put(gong(0.4, 98, 5), b)
put(pad([hz(50), hz(57), hz(62), hz(66), hz(74)], T - b + 0.2, 0.09, 1800, 0.05, 2.0), b)

def reverb(x, dur=2.6, decay=2.4, mix=0.3):
    n = int(SR * dur); t = np.arange(n) / SR; ir = rng.normal(0, 1, n) * np.exp(-t * decay); ir[0] = 0; ir = lp(ir, 5000); ir /= np.sqrt((ir ** 2).sum())
    Lf = 1 << int(np.ceil(np.log2(len(x) + n))); w = np.fft.irfft(np.fft.rfft(x, Lf) * np.fft.rfft(ir, Lf), Lf)[:len(x)]
    return x + mix * w * 0.5
L, R = reverb(L), reverb(np.roll(R, 240))
fade = int(1.6 * SR); L[-fade:] *= np.linspace(1, 0, fade); R[-fade:] *= np.linspace(1, 0, fade)
pk = max(np.abs(L).max(), np.abs(R).max()); L, R = L / pk * 0.9, R / pk * 0.9
with wave.open(OUT, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.stack([L, R], 1) * 32767).astype("<i2").tobytes())
print("wrote", OUT, f"{T:.1f}s")

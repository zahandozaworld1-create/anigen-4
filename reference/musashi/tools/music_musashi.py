"""Original score for MUSASHI Part 1: synthesised taiko (odaiko + shime-daiko), shamisen-style plucks with a buzzing
'sawari' bridge, a breathy bamboo-flute line and low drones. Sections follow timeline.json["music"].
Usage: python3 tools/music_musashi.py parts/part-1/timeline.json parts/part-1/audio/music.wav"""
import sys, json, wave, numpy as np
from scipy.signal import butter, sosfilt

SR = 48000
TL = json.load(open(sys.argv[1])); OUT = sys.argv[2]; M = TL["music"]; T = TL["total"]
N = int(SR * T); rng = np.random.default_rng(1584)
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

def odaiko(amp=1.0, f0=58, dur=2.6):
    t = np.arange(int(SR * dur)) / SR; f = f0 * (1 + 0.55 * np.exp(-t * 16))
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.4) + 0.35 * np.sin(2 * np.pi * np.cumsum(f * 1.52) / SR) * np.exp(-t * 4)
    hit = lp(rng.normal(0, 1, len(t)), 900) * np.exp(-t * 35) * 0.9
    skin = bp(rng.normal(0, 1, len(t)), 150, 400) * np.exp(-t * 9) * 0.5
    return amp * np.tanh(1.4 * (body + hit + skin)) * 0.8
def shime(amp=0.5):
    t = np.arange(int(SR * 0.25)) / SR
    tone = np.sin(2 * np.pi * 420 * t * (1 + 0.1 * np.exp(-t * 60))) * np.exp(-t * 28)
    crack = bp(rng.normal(0, 1, len(t)), 1500, 6000) * np.exp(-t * 70)
    return amp * (0.7 * tone + 0.6 * crack)
def kane(amp=0.3):   # small hand gong accent
    t = np.arange(int(SR * 1.2)) / SR
    return amp * sum(np.sin(2 * np.pi * 1180 * r * t) * np.exp(-t * (4 + 3 * k)) / (k + 1) for k, r in enumerate([1, 2.71, 4.13, 5.6]))
def shamisen(freq, dur=1.2, amp=0.3, bend=0.6):
    """Karplus-Strong with a plectrum-bright attack, slight downward pitch bend and a buzzing 'sawari' fold."""
    n = int(SR * dur); p0 = SR / freq; out = np.zeros(n); buf = rng.uniform(-1, 1, int(p0) + 2)
    buf = np.convolve(buf, [0.7, 0.3], 'same'); idx = 0.0; L_ = len(buf)
    pos = 0; y = np.zeros(n)
    # simple fractional-delay KS via block processing with per-sample pitch bend applied afterwards by resampling
    p = int(p0); y[:p] = buf[:p]
    for s in range(p, n, p):
        e = min(s + p, n); seg = y[s - p:e - p]; y[s:e] = 0.994 * 0.5 * (seg + np.roll(seg, -1)[:len(seg)])
    t = np.arange(n) / SR; ratio = 1 + bend * 0.02 * np.exp(-t * 18)          # pitch drop just after the attack
    ti = np.cumsum(ratio); ti = np.clip(ti, 0, n - 1); y = np.interp(ti, np.arange(n), y)
    buzz = np.tanh(y * 3.5) * 0.35                                             # sawari
    att = hp(rng.normal(0, 1, n), 2500) * np.exp(-t * 90) * 0.4                # bachi click
    env = np.minimum(1, (n - np.arange(n)) / (0.04 * SR))
    return amp * (y + buzz + att) * env
def flute(freq, dur, amp=0.18, vib=5.2):
    t = np.arange(int(SR * dur)) / SR
    env = np.minimum(1, t / 0.18) * np.minimum(1, (dur - t) / 0.35) ** 1.2
    v = 1 + 0.006 * np.sin(2 * np.pi * vib * t) * np.minimum(1, t / 0.5)
    ph = 2 * np.pi * np.cumsum(freq * v) / SR
    tone = np.sin(ph) + 0.25 * np.sin(2 * ph) + 0.08 * np.sin(3 * ph)
    breath = bp(rng.normal(0, 1, len(t)), freq * 0.8, freq * 3) * 0.35
    chiff = bp(rng.normal(0, 1, len(t)), 1500, 5000) * np.exp(-t * 20) * 0.4
    return amp * env * (tone + breath + chiff)
def drone(notes, dur, amp=0.05, bright=900):
    t = np.arange(int(SR * dur)) / SR; s = np.zeros_like(t)
    for f in notes:
        for d in (-0.08, 0, 0.08):
            ff = f * 2 ** (d / 12); s += 2 * ((ff * t + rng.random()) % 1) - 1
    s = lp(s, bright); env = np.minimum(1, t / 1.5) * np.minimum(1, (dur - t) / 1.5)
    return amp * s * env / len(notes)

# miyako-bushi scale on E: E F A B C (MIDI)
SC = [52, 53, 57, 59, 60, 64, 65, 69, 71, 72, 76]
title_slam = 0.62
# ---- title: shime roll building, shamisen tremolo, odaiko slam
for k in range(14):
    put(shime(0.12 + 0.03 * k), 0.02 + k * 0.042 * (1 - k / 30), pan=(-0.3 if k % 2 else 0.3))
put(odaiko(1.0, 52, 3.0), title_slam); put(kane(0.25), title_slam + 0.02, 0.4)
for k in range(10): put(shamisen(hz(64 + (k % 2) * 12), 0.4, 0.12 + 0.02 * k), 0.08 + k * 0.05, -0.2)
put(shamisen(hz(52), 2.2, 0.45), title_slam + 0.01, -0.1); put(shamisen(hz(59), 2.0, 0.3), title_slam + 0.03, 0.2)
put(odaiko(0.6, 60), 1.55); put(odaiko(0.75, 56), 2.05)
# ---- intro (Japan, 1584 -> the boy): flute phrase over a low drone, sparse plucks
intro0, build = 2.5, M["build"]
put(drone([hz(40), hz(47)], build - intro0 + 1.0, 0.06, 500), intro0)
mel = [(64, 0.9), (65, 0.45), (69, 1.3), (71, 0.6), (69, 0.5), (65, 1.6), (64, 2.0)]
t = intro0 + 0.4
for n, d in mel:
    if t > build - 0.5: break
    put(flute(hz(n + 12), d * 1.25, 0.11), t, 0.15); t += d
for k, tt in enumerate(np.arange(intro0 + 0.2, build, 1.15)): put(shamisen(hz(SC[[0, 2, 1, 3][k % 4]]), 1.2, 0.18), tt, -0.25)
for tt in np.arange(intro0 + 1.1, build, 2.3): put(odaiko(0.35, 60), tt)
# ---- build -> battle: steady taiko groove + shamisen ostinato (100 bpm)
battle, kyoto, tension, drop, climax, calm, black = M["battle"], M["kyoto"], M["tension"], M["drop"], M["climax"], M["calm"], M["black"]
beat = 60 / 100
pattern_od = [1, 0, 0, 1, 0, 0, 1, 0]; pattern_sh = [0, 1, 1, 0, 1, 1, 0, 1]
riff = [0, 2, 3, 2, 4, 3, 2, 1]
k = 0; tt = build
while tt < battle:
    inten = (tt - build) / (battle - build)
    if pattern_od[k % 8]: put(odaiko(0.45 + 0.3 * inten, 58), tt)
    if pattern_sh[k % 8]: put(shime(0.1 + 0.12 * inten), tt, 0.35)
    if k % 2 == 0: put(shamisen(hz(SC[riff[(k // 2) % 8]] + (12 if inten > 0.6 else 0)), 0.6, 0.16 + 0.08 * inten), tt, -0.3)
    tt += beat / 2; k += 1
put(drone([hz(40), hz(47), hz(52)], battle - build + 0.5, 0.05, 700), build)
# ---- battle: driving 132 bpm taiko, rolls, kane accents, low drone
beat = 60 / 132; k = 0; tt = battle
while tt < kyoto - 0.1:
    if k % 4 in (0, 3): put(odaiko(0.85, 54 + 6 * (k % 2)), tt, (-0.2 if k % 2 else 0.2))
    put(shime(0.16 if k % 2 else 0.24), tt, 0.4 if k % 2 else -0.4)
    if k % 8 == 6: [put(shime(0.14), tt + j * beat / 4, 0.1) for j in range(4)]
    if k % 16 == 0: put(kane(0.2), tt, 0.5)
    if k % 2 == 0: put(shamisen(hz(SC[[0, 0, 3, 2, 0, 4, 3, 1][(k // 2) % 8]] + 12), 0.45, 0.2), tt, -0.35)
    tt += beat / 2; k += 1
put(drone([hz(40), hz(46), hz(52)], kyoto - battle + 0.5, 0.08, 900), battle)
# ---- Kyoto: poised, sparser groove; impacts are carried by the SFX
beat = 60 / 108; k = 0; tt = kyoto
while tt < tension - 0.2:
    if k % 8 in (0, 5): put(odaiko(0.55, 58), tt)
    if k % 2: put(shime(0.09), tt, 0.3)
    if k % 4 == 0: put(shamisen(hz(SC[[2, 3, 4, 3][(k // 4) % 4]] + 12), 0.9, 0.2), tt, -0.25)
    tt += beat / 2; k += 1
put(drone([hz(45), hz(52)], tension - kyoto + 0.5, 0.05, 600), kyoto)
# ---- ambush tension: heartbeat taiko accelerating, a rising drone, then a near-silent drop before the draw
put(drone([hz(40), hz(41), hz(47)], drop - tension + 0.6, 0.09, 600), tension)
tt, gap = tension + 0.1, 0.62
while tt < drop - 0.2:
    put(odaiko(0.45, 50), tt); put(odaiko(0.3, 50), tt + 0.18); tt += gap; gap *= 0.9
put(drone([hz(40)], climax - drop + 0.4, 0.035, 300), drop)
# ---- climax: two blades drawn, the spin, he walks away
put(odaiko(1.0, 50, 3.0), climax + 0.35); put(kane(0.3), climax + 0.36, -0.4)
for j in range(16): put(shime(0.08 + 0.012 * j), climax + 0.9 + j * 0.07, 0.3 if j % 2 else -0.3)
for j, tt in enumerate(np.arange(climax + 2.1, calm - 0.4, 0.23)): put(odaiko(0.6 + 0.02 * j, 56 if j % 2 else 50), tt)
put(drone([hz(40), hz(47), hz(52), hz(59)], calm - climax, 0.07, 1200), climax)
put(odaiko(1.0, 48, 3.2), calm - 0.05)
# ---- sunrise: calm flute melody, gentle plucks, warm pad; slowing; cut at black
put(drone([hz(45), hz(52), hz(57), hz(64)], black - calm + 0.2, 0.05, 1400), calm)
mel = [(69, 1.2), (71, 0.6), (72, 1.4), (71, 0.7), (69, 1.6), (65, 0.8), (64, 2.4), (69, 3.0)]
t = calm + 0.5
for n, d in mel:
    if t > black - 0.8: break
    put(flute(hz(n + 12), min(d * 1.3, black - t), 0.12, vib=4.8), t, -0.1); t += d
for k, tt in enumerate(np.arange(calm + 0.3, black - 0.5, 0.95 + 0.02 * np.arange(40)[:1][0])):
    put(shamisen(hz(SC[[2, 4, 7, 4, 2, 4, 5, 4][k % 8]]), 1.6, 0.11), tt + 0.03 * k, 0.25)
for tt in np.arange(calm + 2.0, black - 1.0, 3.0): put(odaiko(0.28, 56), tt)

# ---- room + master
def reverb(x, dur=2.4, decay=2.6, mix=0.28):
    n = int(SR * dur); t = np.arange(n) / SR; ir = rng.normal(0, 1, n) * np.exp(-t * decay); ir[0] = 0; ir = lp(ir, 5000); ir /= np.sqrt((ir ** 2).sum())
    Lf = 1 << int(np.ceil(np.log2(len(x) + n))); w = np.fft.irfft(np.fft.rfft(x, Lf) * np.fft.rfft(ir, Lf), Lf)[:len(x)]
    return x + mix * w * 0.5
L, R = reverb(L), reverb(np.roll(R, 240))
cut = int(black * SR); L[cut:] = 0; R[cut:] = 0
fade = int(0.02 * SR); L[cut - fade:cut] *= np.linspace(1, 0, fade); R[cut - fade:cut] *= np.linspace(1, 0, fade)
pk = max(np.abs(L).max(), np.abs(R).max()); L, R = L / pk * 0.9, R / pk * 0.9
st = np.stack([L, R], 1)
with wave.open(OUT, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((st * 32767).astype("<i2").tobytes())
print("wrote", OUT, f"{T:.1f}s")

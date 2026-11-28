"""Original score for 'The White Death: Part 1': kantele-style folk melody over a
string pad, turning ominous (drone + timpani) for the final stretch.
Usage: python3 music.py <total_seconds> <dark_from_seconds> <out.wav>"""
import sys, numpy as np

SR = 44100
T, DARK, OUT = float(sys.argv[1]), float(sys.argv[2]), sys.argv[3]
N = int(SR * T)
rng = np.random.default_rng(1905)
mix = np.zeros(N)

def hz(note):  # MIDI -> Hz
    return 440.0 * 2 ** ((note - 69) / 12)

def pluck(freq, dur, amp=0.35, bright=0.5):
    """Karplus-Strong plucked string, computed one period-block at a time."""
    p = max(2, int(SR / freq)); n = int(SR * dur)
    y = np.zeros(n + p + 1)
    y[:p] = rng.uniform(-1, 1, p)
    y[:p] = bright * y[:p] + (1 - bright) * np.convolve(y[:p], [0.5, 0.5], "same")
    decay = 0.996
    for s in range(p, n + p, p):
        e = min(s + p, n + p)
        seg = y[s - p:e - p]
        y[s:e] = decay * 0.5 * (seg + y[s - p + 1:e - p + 1])
    out = y[:n] * amp
    out[-int(0.05 * SR):] *= np.linspace(1, 0, int(0.05 * SR))
    return out

def pad(freqs, dur, amp=0.05):
    t = np.arange(int(SR * dur)) / SR
    s = np.zeros_like(t)
    for f in freqs:
        for det in (-0.12, 0.0, 0.12):
            ff = f * 2 ** (det / 12)
            s += np.sin(2 * np.pi * ff * t) + 0.3 * np.sin(4 * np.pi * ff * t) + 0.1 * np.sin(6 * np.pi * ff * t)
    env = np.minimum(1, t / 1.2) * np.minimum(1, (dur - t) / 1.2)
    return amp * s * env / len(freqs)

def timpani(amp=0.6):
    t = np.arange(int(SR * 2.2)) / SR
    f = 55 * (1 + 0.25 * np.exp(-t * 12))
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.2)
    hit = rng.normal(0, 1, len(t)) * np.exp(-t * 40) * 0.3
    return amp * (body + hit)

def put(sig, at):
    i = int(at * SR)
    if i >= N: return
    j = min(N, i + len(sig)); mix[i:j] += sig[: j - i]

# --- Folk section: D minor, 66 bpm --------------------------------------------
beat = 60 / 66
D, E, F, G, A, Bb, C = 62, 64, 65, 67, 69, 70, 72
melody = [  # (note, beats)
    (A, 1), (D + 12, 1), (C, 0.5), (Bb, 0.5), (A, 1), (G, 1), (F, 1), (G, 0.5), (A, 0.5), (D, 2),
    (F, 1), (G, 1), (A, 1), (C, 1), (Bb, 1), (A, 0.5), (G, 0.5), (A, 2),
    (A, 1), (D + 12, 1), (E + 12, 0.5), (D + 12, 0.5), (C, 1), (A, 1), (G, 1), (F, 0.5), (E, 0.5), (F, 2),
    (E, 1), (F, 1), (G, 1), (E, 1), (D, 3), (None, 1),
]
chords = [[50, 57, 62, 65], [46, 53, 58, 62], [41, 48, 53, 57], [48, 55, 60, 64],
          [50, 57, 62, 65], [43, 50, 55, 58], [45, 52, 57, 61], [50, 57, 62, 65]]
phrase_beats = sum(b for _, b in melody)  # 32 beats = 8 bars
t0, rep = 1.0, 0
while t0 < DARK - 2:
    t = t0
    for note, b in melody:
        if t >= DARK - 1: break
        if note is not None:
            put(pluck(hz(note), min(3.0, b * beat * 2.2), amp=0.30 if rep == 0 else 0.26), t)
            if rep >= 1 and b >= 1:  # soft octave-below drone pluck on the second pass
                put(pluck(hz(note - 12), b * beat * 2, amp=0.10, bright=0.2), t)
        t += b * beat
    for k, ch in enumerate(chords):
        ct = t0 + k * 4 * beat
        if ct < DARK - 1:
            put(pad([hz(n) for n in ch], min(4 * beat + 1.2, DARK - ct + 1.5), amp=0.045 + 0.015 * rep), ct)
    t0 += phrase_beats * beat; rep += 1

# --- Dark section: low drone + accelerating timpani ---------------------------
dl = T - DARK
t = np.arange(int(SR * dl)) / SR
swell = np.minimum(1, t / (dl * 0.7)) * np.minimum(1, (dl - t) / 2.5)
drone = sum(np.sin(2 * np.pi * hz(n) * t + k) for k, n in enumerate([38, 45, 50, 51]))  # D, A, D, Eb (dissonant)
drone += 0.4 * np.sin(2 * np.pi * hz(26) * t)
put(0.07 * drone * swell, DARK)
hits, gap, h = [], 2.4, DARK + 0.5
while h < T - 3.0:
    hits.append(h); gap = max(0.9, gap * 0.85); h += gap
for k, h in enumerate(hits):
    put(timpani(0.25 + 0.45 * k / max(1, len(hits) - 1)), h)
put(timpani(0.9), T - 3.2)  # final hit under the end card

# --- Reverb (FFT convolution with decaying noise) + master ---------------------
ir_t = np.arange(int(SR * 2.0)) / SR
ir = rng.normal(0, 1, len(ir_t)) * np.exp(-ir_t * 3.2); ir[0] = 0; ir /= np.abs(ir).sum() / 6
L = 1 << int(np.ceil(np.log2(N + len(ir))))
wet = np.fft.irfft(np.fft.rfft(mix, L) * np.fft.rfft(ir, L), L)[:N]
out = 0.75 * mix + 0.35 * wet
out[-int(SR * 2):] *= np.linspace(1, 0, int(SR * 2))
out /= np.max(np.abs(out)) / 0.89
st = np.stack([out, np.roll(out, 300)], 1)  # slight stereo width
import wave
with wave.open(OUT, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((st * 32767).astype("<i2").tobytes())
print(f"wrote {OUT}: {T:.1f}s, dark from {DARK:.1f}s")

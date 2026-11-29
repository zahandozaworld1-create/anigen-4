"""Post-process narration phrases so they sound less synthetic.
Chain per phrase: high-pass 70 Hz -> low-shelf warmth +2 dB @120 Hz -> gentle presence dip -> de-esser -> light compression
-> very short convolution 'room' (wet 8 %) -> level-match (active RMS) -> trim trailing silence.
Run inside a part folder: python3 ../../tools/voice_fx.py   -> audio/v_<id>.wav (48 kHz mono) + voice_meta.json"""
import json, subprocess, wave, numpy as np
SR = 48000
N = json.load(open("narration.json"))
# short room impulse response (~0.32 s, early reflections + dense decaying tail)
rng = np.random.default_rng(7); n = int(0.32 * SR); t = np.arange(n) / SR
ir = rng.normal(0, 1, n) * np.exp(-t * 19) * (t > 0.004)
for d, g in ((0.011, 0.5), (0.017, 0.35), (0.023, 0.28), (0.031, 0.2)): ir[int(d * SR)] += g * 4
ir[0] = 1.0; ir /= np.abs(ir).sum() / 2.5
with wave.open("audio/room_ir.wav", "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((ir / np.abs(ir).max() * 32000).astype("<i2").tobytes())
chain = ("[0:a]aresample=48000,aformat=channel_layouts=mono,highpass=f=70,bass=g=2:f=120:w=0.7,"
         "equalizer=f=3200:t=q:w=1.2:g=-1.5,deesser=i=0.45:m=0.5:f=0.5,"
         "acompressor=threshold=-21dB:ratio=3:attack=6:release=90:makeup=2.5,asplit[d][r];"
         "[r][1:a]afir=dry=0:wet=10[w];[d][w]amix=inputs=2:weights='1 0.085':normalize=0[o]")
meta = {}
for p in N["phrases"]:
    i = p["id"]; tmp = f"audio/tmp_{i}.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", f"audio/raw_{i}.mp3", "-i", "audio/room_ir.wav", "-filter_complex", chain,
                    "-map", "[o]", "-ar", str(SR), "-ac", "1", tmp], check=True)
    with wave.open(tmp) as w: x = np.frombuffer(w.readframes(w.getnframes()), "<i2").astype(float) / 32768
    env = np.convolve(np.abs(x), np.ones(480) / 480, "same"); act = env > 0.02
    rms = np.sqrt((x[act] ** 2).mean()); x *= 0.16 / rms
    last = np.nonzero(env > 0.006)[0][-1]; end = min(len(x), last + int(0.12 * SR)); x = x[:end]
    x[-int(0.04 * SR):] *= np.linspace(1, 0, int(0.04 * SR))
    x = np.clip(x, -0.98, 0.98)
    with wave.open(f"audio/v_{i}.wav", "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32767).astype("<i2").tobytes())
    meta[i] = round(len(x) / SR, 3); subprocess.run(["rm", tmp])
json.dump(meta, open("voice_meta.json", "w"), indent=1)
tot = sum(meta.values()) + sum(p["pause"] for p in N["phrases"])
print(meta); print("speech+pauses total %.2f s" % tot)

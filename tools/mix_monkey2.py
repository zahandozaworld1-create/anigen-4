"""Final mix for MONKEY KING Part 2 (from the MUSASHI mix; adds per-phrase gain).  Run inside the part folder:  python3 ../../tools/mix_musashi.py
voice phrases (already processed by voice_fx.py) placed at their timeline times -> music ducked under the voice with a
sidechain compressor -> SFX -> loudness normalised to -14 LUFS / -1.2 dBTP.  Writes audio/final_mix.wav."""
import json, subprocess
TL = json.load(open("timeline.json")); T = TL["total"]
ins, parts = [], []
for i, v in enumerate(TL["voice"]):
    ins += ["-i", v["file"]]; ms = int(v["at"] * 1000)
    parts.append(f"[{i}:a]aresample=48000,aformat=channel_layouts=stereo,adelay={ms}|{ms},volume={v.get('gain', 1.0)}[v{i}]")
n = len(TL["voice"])
ins += ["-i", "audio/music.wav", "-i", "audio/fx.wav"]
fc = ";".join(parts) + ";" + "".join(f"[v{i}]" for i in range(n)) + f"amix=inputs={n}:normalize=0,apad=whole_dur={T},volume=1.0[voice];"
fc += "[voice]asplit[vk][vm];"
fc += f"[{n}:a]aresample=48000,volume=0.42,apad=whole_dur={T}[mus];"
fc += "[mus][vk]sidechaincompress=threshold=0.025:ratio=6:attack=25:release=450:makeup=1[duck];"
fc += f"[{n + 1}:a]aresample=48000,volume=0.62,apad=whole_dur={T}[fx];"
fc += f"[vm][duck][fx]amix=inputs=3:normalize=0,atrim=0:{T},loudnorm=I=-14:TP=-1.2:LRA=11[out]"
subprocess.run(["ffmpeg", "-v", "error", "-y", *ins, "-filter_complex", fc, "-map", "[out]", "-ar", "48000", "audio/final_mix.wav"], check=True)
print("wrote audio/final_mix.wav", T, "s")

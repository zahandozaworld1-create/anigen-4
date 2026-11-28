"""Mix a part's narration, music bed, beat and sound effects.  Run inside a part folder:  python3 ../../tools/mix.py"""
import json, subprocess
TL = json.load(open("timeline.json")); T = TL["total"]
ins, parts = [], []
for i, v in enumerate(TL["voice"]):
    ins += ["-i", v["file"]]; ms = int(v["at"] * 1000)
    parts.append(f"[{i}:a]aresample=48000,aformat=channel_layouts=stereo,adelay={ms}|{ms}[v{i}]")
n = len(TL["voice"])
ins += ["-i", "audio/music.wav", "-i", "audio/beat.wav", "-i", "audio/fx.wav"]
fc = ";".join(parts) + ";" + "".join(f"[v{i}]" for i in range(n)) + f"amix=inputs={n}:normalize=0,apad=whole_dur={T}[voice];"
fc += f"[{n}:a]aresample=48000,volume=0.5,apad=whole_dur={T}[mus];[{n+1}:a]volume=0.32,apad=whole_dur={T}[bt];"
fc += "[mus][bt]amix=inputs=2:normalize=0[bed];[voice]asplit[vk][vm];"
fc += "[bed][vk]sidechaincompress=threshold=0.03:ratio=5:attack=30:release=500[duck];"
fc += f"[{n+2}:a]volume=0.85,apad=whole_dur={T}[fx];"
fc += f"[vm][duck][fx]amix=inputs=3:normalize=0,atrim=0:{T},loudnorm=I=-14:TP=-1.2:LRA=11[out]"
subprocess.run(["ffmpeg", "-v", "error", "-y", *ins, "-filter_complex", fc, "-map", "[out]", "-ar", "48000", "audio/final_mix.wav"], check=True)
print("wrote audio/final_mix.wav", T, "s")

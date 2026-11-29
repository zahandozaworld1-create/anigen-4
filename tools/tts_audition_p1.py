"""Audition candidate edge-tts voices on one Part 1 line.  python3 tools/tts_audition_p1.py <outdir>"""
import asyncio, os, sys, edge_tts
os.environ.setdefault("SSL_CERT_FILE", "/root/.ccr/ca-bundle.crt")
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
LINE = "On a mountain at the edge of the world, a stone egg cracks open. Out climbs a monkey."
VOICES = ["en-US-ChristopherNeural", "en-US-GuyNeural", "en-US-EricNeural", "en-GB-RyanNeural"]
async def main():
    for v in VOICES:
        c = edge_tts.Communicate(LINE, v, rate="-2%", pitch="-8Hz", proxy=os.environ.get("HTTPS_PROXY"))
        await c.save(f"{OUT}/{v}.mp3"); print("ok", v)
asyncio.run(main())

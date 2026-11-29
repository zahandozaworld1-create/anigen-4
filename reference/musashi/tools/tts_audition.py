"""Audition candidate edge-tts voices on one line.  python3 tools/tts_audition.py <outdir>"""
import asyncio, os, sys, edge_tts
os.environ.setdefault("SSL_CERT_FILE", "/root/.ccr/ca-bundle.crt")
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
LINE = "Then they ambush him. Dozens against one. He draws two swords... and walks away."
VOICES = ["en-US-ChristopherNeural", "en-US-GuyNeural", "en-US-EricNeural", "en-GB-RyanNeural"]
async def main():
    for v in VOICES:
        c = edge_tts.Communicate(LINE, v, rate="-4%", pitch="-8Hz", proxy=os.environ.get("HTTPS_PROXY"))
        await c.save(f"{OUT}/{v}.mp3"); print("ok", v)
asyncio.run(main())

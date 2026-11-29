"""Generate narration phrase by phrase with per-phrase rate + word timings.
Run inside a part folder:  python3 ../../tools/tts_phrases.py   (reads narration.json, writes audio/raw_<id>.mp3 + words.json)"""
import asyncio, json, os, edge_tts
os.environ.setdefault("SSL_CERT_FILE", "/root/.ccr/ca-bundle.crt")
N = json.load(open("narration.json")); os.makedirs("audio", exist_ok=True)
async def one(p):
    for attempt in range(4):
        try:
            c = edge_tts.Communicate(p["text"], N["voice"], rate=p["rate"], pitch=N["pitch"], boundary="WordBoundary",
                                     proxy=os.environ.get("HTTPS_PROXY"))
            words = []
            with open(f"audio/raw_{p['id']}.mp3", "wb") as f:
                async for ch in c.stream():
                    if ch["type"] == "audio": f.write(ch["data"])
                    elif ch["type"] == "WordBoundary":
                        words.append([round(ch["offset"] / 1e7, 3), round((ch["offset"] + ch["duration"]) / 1e7, 3), ch["text"]])
            return words
        except Exception as e:
            print("retry", p["id"], e); await asyncio.sleep(2 + attempt * 3)
    raise SystemExit("tts failed " + p["id"])
async def main():
    out = {}
    for p in N["phrases"]:
        out[p["id"]] = await one(p); print(p["id"], [w[2] for w in out[p["id"]]])
    json.dump(out, open("words.json", "w"), indent=1)
asyncio.run(main())

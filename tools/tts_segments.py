import asyncio, json, os, edge_tts
segs = json.load(open("segments.json"))
async def one(i, s):
    c = edge_tts.Communicate(s["tts"], "en-US-AndrewNeural", rate="+4%", boundary="WordBoundary",
                             proxy=os.environ.get("HTTPS_PROXY"))
    words = []
    with open(f"audio/seg{i}.mp3", "wb") as f:
        async for ch in c.stream():
            if ch["type"] == "audio": f.write(ch["data"])
            elif ch["type"] == "WordBoundary":
                words.append([round(ch["offset"] / 1e7, 3), round((ch["offset"] + ch["duration"]) / 1e7, 3), ch["text"]])
    s["words"] = words
async def main():
    for i, s in enumerate(segs): await one(i, s)
    json.dump(segs, open("segments_timed.json", "w"), indent=1, ensure_ascii=False)
asyncio.run(main())

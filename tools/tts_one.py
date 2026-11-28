import asyncio, json, os, sys, edge_tts
i = int(sys.argv[1]); segs = json.load(open("segments_timed.json")); s = segs[i]
async def main():
    c = edge_tts.Communicate(s["tts"], "en-US-AndrewNeural", rate="-2%", pitch="-3Hz", boundary="WordBoundary", proxy=os.environ.get("HTTPS_PROXY"))
    words = []
    with open(f"audio/seg{i}.mp3", "wb") as f:
        async for ch in c.stream():
            if ch["type"] == "audio": f.write(ch["data"])
            elif ch["type"] == "WordBoundary": words.append([round(ch["offset"]/1e7,3), round((ch["offset"]+ch["duration"])/1e7,3), ch["text"]])
    s["words"] = words; json.dump(segs, open("segments_timed.json", "w"), indent=1, ensure_ascii=False)
    print([w[2] for w in words])
asyncio.run(main())

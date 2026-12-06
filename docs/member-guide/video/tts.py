import certifi, os, asyncio, sys, subprocess, json
certifi.where = lambda: os.path.expanduser("~/.ccr/ca-bundle.crt")
import edge_tts
sys.path.insert(0, "/tmp/vid")
from script import L
async def one(i, text):
    out = f"/tmp/vid/voice/{i:03d}.mp3"
    if os.path.exists(out) and os.path.getsize(out) > 1000: return
    for attempt in range(4):
        try:
            await edge_tts.Communicate(text, "bn-BD-NabanitaNeural", rate="-4%").save(out); return
        except Exception as e:
            print("retry", i, e); await asyncio.sleep(3)
async def main():
    for i, l in enumerate(L): await one(i, l["say"])
    durs = {}
    for i in range(len(L)):
        d = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f"/tmp/vid/voice/{i:03d}.mp3"]))
        durs[i] = d
    json.dump(durs, open("/tmp/vid/voice/durs.json", "w"))
    print("total speech", round(sum(durs.values()), 1), "s")
asyncio.run(main())

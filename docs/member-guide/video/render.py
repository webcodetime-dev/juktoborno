"""One MP4 per chapter (stills with crossfades inside), joined with the concat demuxer, then the voice."""
import json, os, subprocess, sys
sys.path.insert(0, "/tmp/vid")
from script import L, CH

FPS, XF = 30, 0.35
durs = {int(k): v for k, v in json.load(open("/tmp/vid/voice/durs.json")).items()}
os.makedirs("/tmp/vid/parts", exist_ok=True)

# frames per line: speech + a short pause (longer before a new chapter and at the very end)
n = []
for i, ln in enumerate(L):
    pause = 0.55
    if i + 1 < len(L) and L[i + 1]["ch"] != ln["ch"]: pause = 1.0
    if i == len(L) - 1: pause = 2.2
    if i == 0: pause = 0.9
    n.append(round((durs[i] + pause) * FPS))
lead = round(0.6 * FPS)  # silence before the first word, while the title fades in
n[0] += lead

def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode: print(r.stderr[-1500:]); raise SystemExit(1)

ENC = ["-c:v", "libx264", "-crf", "19", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-r", str(FPS)]
parts = []
for ci, (cid, _, _) in enumerate(CH):
    idx = [i for i, ln in enumerate(L) if ln["ch"] == cid]
    out = f"/tmp/vid/parts/{ci:02d}_{cid}.mp4"
    parts.append(out)
    if os.path.exists(out) and "--all" not in sys.argv: continue
    inputs, filt = [], []
    total = sum(n[i] for i in idx) / FPS
    for k, i in enumerate(idx):
        length = n[i] / FPS + (XF if k < len(idx) - 1 else 0)
        inputs += ["-framerate", str(FPS), "-i", f"/tmp/vid/frames/{i:03d}.jpg"]
        filt.append(f"[{k}:v]format=yuv420p,loop=-1:1,trim=duration={length:.4f},setpts=PTS-STARTPTS,fps={FPS}[v{k}]")
    cur, acc = "v0", 0.0
    for k in range(1, len(idx)):
        acc += n[idx[k - 1]] / FPS
        filt.append(f"[{cur}][v{k}]xfade=transition=fade:duration={XF}:offset={acc:.4f}[x{k}]")
        cur = f"x{k}"
    if cid == "intro": filt.append(f"[{cur}]fade=t=in:st=0:d=0.8[fi]"); cur = "fi"
    if cid == "outro": filt.append(f"[{cur}]fade=t=out:st={total-1.2:.3f}:d=1.2[fo]"); cur = "fo"
    tmp = out.replace(".mp4", ".tmp.mp4")
    run(["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", ";".join(filt), "-map", f"[{cur}]", "-t", f"{total:.4f}", *ENC, tmp])
    os.replace(tmp, out)
    print("chapter", cid, round(total, 1), "s")

# voice: each line padded to exactly its frames
SR = 48000
lst = []
for i in range(len(L)):
    w = f"/tmp/vid/voice/{i:03d}.wav"
    samples = n[i] * SR // FPS
    pre = f"adelay={lead*1000//FPS}|{lead*1000//FPS}," if i == 0 else ""
    run(["ffmpeg", "-y", "-v", "error", "-i", f"/tmp/vid/voice/{i:03d}.mp3", "-af", f"{pre}aresample={SR},apad,atrim=end_sample={samples}", "-ac", "1", "-ar", str(SR), w])
    lst.append(f"file '{w}'")
open("/tmp/vid/voice/list.txt", "w").write("\n".join(lst))
run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", "/tmp/vid/voice/list.txt", "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", str(SR), "/tmp/vid/voice/all.wav"])

open("/tmp/vid/parts/list.txt", "w").write("\n".join(f"file '{p}'" for p in parts))
run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", "/tmp/vid/parts/list.txt", "-c", "copy", "/tmp/vid/video_only.mp4"])
tmp = "/tmp/vid/out.tmp.mp4"
run(["ffmpeg", "-y", "-v", "error", "-i", "/tmp/vid/video_only.mp4", "-i", "/tmp/vid/voice/all.wav", "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", tmp])
os.replace(tmp, "/tmp/vid/JuktoBorno-member-app-guide.mp4")
print("frames", sum(n), "=", round(sum(n) / FPS, 1), "s")

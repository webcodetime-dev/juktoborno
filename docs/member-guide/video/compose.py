"""Draws one 1920x1080 frame per narration line (JPEG), from scr/*.jpg and script.py."""
import asyncio, json, sys, html
sys.path.insert(0, "/tmp/vid")
from script import L, CH
from playwright.async_api import async_playwright

F = "/home/claude/juktoborno/apps/node_modules"
BOX = json.load(open("/tmp/vid/scr/boxes.json"))
BOX["app_points"]["top"] = [16, 182, 358, 146]
BOX["app_profile"]["photo"] = [16, 66, 358, 150]
OUT = "/tmp/vid/frames"

CSS = f"""
@font-face{{font-family:AB;src:url(file://{F}/@fontsource-variable/anek-bangla/files/anek-bangla-bengali-wght-normal.woff2) format('woff2');font-weight:100 900;unicode-range:U+0951-0952,U+0964-0965,U+0980-09FE,U+200C-200D,U+25CC}}
@font-face{{font-family:AB;src:url(file://{F}/@fontsource-variable/anek-bangla/files/anek-bangla-latin-wght-normal.woff2) format('woff2');font-weight:100 900}}
@font-face{{font-family:GL;src:url(file://{F}/@fontsource/galada/files/galada-bengali-400-normal.woff2) format('woff2')}}
*{{box-sizing:border-box;margin:0;padding:0}}
html,body{{width:1920px;height:1080px;overflow:hidden;background:#0b0b0a;color:#f4eee0;font-family:AB,sans-serif;-webkit-font-smoothing:antialiased}}
.bg{{position:absolute;inset:0;background:radial-gradient(900px 700px at 1440px 540px,rgba(242,194,48,.13),transparent 70%),radial-gradient(700px 500px at 200px 1000px,rgba(242,194,48,.05),transparent 70%)}}
.brand{{position:absolute;left:120px;top:72px;display:flex;align-items:center;gap:16px;font-size:24px;color:#a89f8c;font-weight:500}}
.brand img{{width:48px;height:48px;border-radius:12px}}
.chap{{position:absolute;left:120px;top:250px;display:flex;align-items:center;gap:16px;font-size:30px;font-weight:600;color:#f2c230}}
.chap b{{width:52px;height:52px;border-radius:50%;background:#f2c230;color:#14120c;display:grid;place-items:center;font-size:28px}}
.head{{position:absolute;left:120px;top:340px;width:860px;font-size:72px;line-height:1.18;font-weight:700;letter-spacing:-.5px}}
.sub{{position:absolute;left:120px;width:860px;font-size:38px;line-height:1.55;color:#d4ccba;font-weight:450}}
.prog{{position:absolute;left:120px;bottom:84px;display:flex;gap:10px;align-items:center}}
.prog i{{width:44px;height:6px;border-radius:3px;background:#2e2b24}}
.prog i.on{{background:#f2c230}} .prog i.done{{background:#6b5a22}}
.phone{{position:absolute;border-radius:62px;background:#1a1a1a;padding:13px;box-shadow:0 40px 90px rgba(0,0,0,.7),inset 0 0 0 2px #333}}
.screen{{position:relative;width:390px;height:844px;border-radius:50px;overflow:hidden;transform-origin:0 0;background:#000}}
.screen img.s{{position:absolute;inset:0;width:390px;height:844px}}
.island{{position:absolute;top:11px;left:50%;width:110px;height:32px;margin-left:-55px;border-radius:16px;background:#000;z-index:4}}
.punch{{position:absolute;top:14px;left:50%;width:14px;height:14px;margin-left:-7px;border-radius:50%;background:#000;z-index:4;box-shadow:0 0 0 2px #111}}
.hl{{position:absolute;border:3.5px solid #f2c230;border-radius:14px;box-shadow:0 0 0 5px rgba(242,194,48,.25),0 0 24px rgba(242,194,48,.55);z-index:3}}
.tap{{position:absolute;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(255,255,255,.32);box-shadow:0 0 0 10px rgba(255,255,255,.13),0 0 0 22px rgba(255,255,255,.06);z-index:5}}
svg.dim{{position:absolute;inset:0;z-index:2}}
.label{{position:absolute;font-size:30px;font-weight:600;text-align:center;color:#f4eee0}}
.label small{{display:block;font-size:22px;color:#a89f8c;font-weight:500}}
.verdict{{position:absolute;padding:12px 24px;border-radius:30px;font-size:28px;font-weight:700;z-index:6;white-space:nowrap}}
.card{{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}}
.card img{{width:200px;height:200px;border-radius:44px;box-shadow:0 30px 80px rgba(242,194,48,.25)}}
.word{{font-family:GL;font-size:120px;color:#f2c230;line-height:1.1;margin-top:26px}}
.card h1{{font-size:62px;font-weight:700;margin-top:6px}}
.card .lead{{font-size:30px;color:#a89f8c;margin-top:14px}}
.chs{{display:grid;grid-template-columns:repeat(2,560px);gap:22px 40px;margin-top:20px;text-align:left}}
.chs div{{display:flex;gap:20px;align-items:center;font-size:36px;font-weight:600;padding:22px 26px;border-radius:22px;background:#17150f;border:1px solid #2e2b24}}
.chs b{{width:54px;height:54px;flex:none;border-radius:50%;background:#f2c230;color:#14120c;display:grid;place-items:center;font-size:28px}}
.cardsub{{position:absolute;left:260px;right:260px;bottom:90px;text-align:center;font-size:36px;line-height:1.5;color:#d4ccba}}
"""

def phone_html(screen, x, y, scale, hls, kind, dim_on=True):
    w, h = 390 * scale, 844 * scale
    parts = [f'<div class="phone" style="left:{x}px;top:{y}px;width:{w+26}px;height:{h+26}px;border-radius:{62*scale}px">',
             f'<div class="screen" style="transform:scale({scale});border-radius:50px">',
             f'<img class="s" src="file:///tmp/vid/scr/{screen}.jpg">',
             '<div class="island"></div>' if kind == "ios" else '<div class="punch"></div>']
    boxes = [BOX[screen][k] for k in hls if k in BOX.get(screen, {})]
    pad = 6
    if boxes and dim_on:
        rects = "".join(f'<rect x="{bx-pad}" y="{by-pad}" width="{bw+2*pad}" height="{bh+2*pad}" rx="14" fill="black"/>' for bx, by, bw, bh in boxes)
        parts.append(f'<svg class="dim" width="390" height="844"><defs><mask id="m"><rect width="390" height="844" fill="white"/>{rects}</mask></defs><rect width="390" height="844" fill="rgba(0,0,0,.5)" mask="url(#m)"/></svg>')
    for bx, by, bw, bh in boxes:
        parts.append(f'<div class="hl" style="left:{bx-pad}px;top:{by-pad}px;width:{bw+2*pad}px;height:{bh+2*pad}px"></div>')
    if len(boxes) == 1 and boxes[0][2] * boxes[0][3] < 330 * 75:
        bx, by, bw, bh = boxes[0]
        parts.append(f'<div class="tap" style="left:{bx+bw/2}px;top:{by+bh/2}px"></div>')
    parts.append('</div></div>')
    return "".join(parts)

def frame_html(i, ln):
    ch_ids = [c[0] for c in CH if c[1]]
    e = html.escape
    body = ['<div class="bg"></div>']
    if ln["kind"] == "card":
        c = ln["extra"]["card"]
        if c == "title":
            body.append('<div class="card"><img src="file:///tmp/vid/drawn/icon.png"><div class="word">যুক্তবর্ণ</div><h1>মেম্বার অ্যাপ গাইড</h1><div class="lead">ইনস্টল · নোটিফিকেশন · অ্যাপের কোথায় কী</div></div>')
        elif c == "chapters":
            items = "".join(f'<div><b>{n}</b>{e(t)}</div>' for (_, n, t) in CH if n)
            body.append(f'<div class="card" style="justify-content:flex-start;padding-top:150px"><h1 style="font-size:56px">এই ভিডিওতে যা থাকছে</h1><div class="chs">{items}</div></div>')
        else:
            body.append('<div class="card" style="padding-bottom:120px"><img src="file:///tmp/vid/drawn/icon.png"><div class="word">যুক্তবর্ণ সংঘ</div><div class="lead" style="font-size:34px;color:#d4ccba">প্রশ্ন থাকলে জিজ্ঞেস করুন ‘যুক্তবর্ণ পরিবার’ গ্রুপে</div></div>')
        if c != "chapters":
            body.append(f'<div class="cardsub">{e(ln["sub"])}</div>')
        return "".join(body)
    chap = next(c for c in CH if c[0] == ln["ch"])
    body.append('<div class="brand"><img src="file:///tmp/vid/drawn/icon.png">যুক্তবর্ণ সংঘ · মেম্বার অ্যাপ গাইড</div>')
    body.append(f'<div class="chap"><b>{chap[1]}</b>{e(chap[2])}</div>')
    body.append(f'<div class="head" id="head">{e(ln["head"])}</div>')
    body.append(f'<div class="sub" id="sub">{e(ln["sub"])}</div>')
    k = ch_ids.index(ln["ch"])
    body.append('<div class="prog">' + "".join(f'<i class="{"on" if j == k else "done" if j < k else ""}"></i>' for j in range(len(ch_ids))) + '</div>')
    if ln["kind"] == "split":
        f = ln["extra"].get("focus")
        sc = 0.86
        for side, scr, x, url, name in [("left", "web_home", 1060, "juktoborno.org", "সবার জন্য ওয়েবসাইট"), ("right", "app_home", 1490, "app.juktoborno.org", "মেম্বার অ্যাপ")]:
            op = 1 if (not f or f == side) else .28
            body.append(f'<div style="opacity:{op}">' + phone_html(scr, x, 160, sc, [], "and") + f'<div class="label" style="left:{x-40}px;top:66px;width:{390*sc+106}px">{url}<small>{name}</small></div></div>')
        if ln["extra"].get("verdict"):
            body.append(f'<div class="verdict" style="left:1550px;top:930px;background:#1f7a46;color:#e9ffef">✓ এটাই ইনস্টল করুন</div>')
            body.append(f'<div class="verdict" style="left:1150px;top:930px;background:#3a1d1a;color:#ffb4a8">ইনস্টল নয়</div>')
        return "".join(body)
    sc = 1.04
    body.append(phone_html(ln["screen"], 1240, 540 - (844 * sc + 26) / 2, sc, ln["hl"], ln["phone"]))
    return "".join(body)

async def main(only=None):
    import os
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await (await b.new_context(viewport={"width": 1920, "height": 1080})).new_page()
        for i, ln in enumerate(L):
            if only and i not in only: continue
            open("/tmp/vid/f.html", "w").write(f'<!doctype html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body>{frame_html(i, ln)}</body></html>')
            await pg.goto("file:///tmp/vid/f.html"); await pg.wait_for_timeout(250)
            # put the subtitle under the heading, whatever the heading's height
            await pg.evaluate("""() => { const h = document.getElementById('head'), s = document.getElementById('sub');
              if (h && s) s.style.top = (h.offsetTop + h.offsetHeight + 36) + 'px'; }""")
            await pg.screenshot(path=f"{OUT}/{i:03d}.jpg", type="jpeg", quality=92)
        await b.close()
    print(len(L), "frames")

asyncio.run(main([int(x) for x in sys.argv[1:]] or None))

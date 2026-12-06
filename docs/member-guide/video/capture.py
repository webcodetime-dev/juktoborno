"""Phone screens for the member guide video (390x844 CSS px at 2x), plus the boxes to highlight.
App screens use the made-up demo data from the PDF guide; no real member data."""
import asyncio, json, re, sys
sys.path.insert(0, "/tmp/vid")
import demo_data as D
from playwright.async_api import async_playwright

OUT = "/tmp/vid/scr"
APP = "http://localhost:4175"
boxes = {}
DEVICES = [[{"kind": "fcm", "label": "Xiaomi Redmi Note 12", "last_ok_at": None}]]

def body_for(url, method):
    if "/rpc/push_public_config" in url: return {"vapid": "BLxmH1i1ZB_XBSnc3aF2xXn0PBVNL4UFILYttwt6V3aQtxfbjDJoUFSPTFIkh2gEXFJmwukp2UGGq2Jy_WlDioE", "android": None}
    if "/rpc/send_test_push" in url: return 1
    if "/rpc/my_last_test_push" in url: return {"status": "sent", "result": "android:ok"}
    if "/rpc/register_push_device" in url or "/rpc/unregister_push_device" in url: return None
    if "/push_devices" in url: return DEVICES[0]
    return D.body_for(url, method)

async def route_ctx(ctx):
    async def h(route):
        r = route.request
        if r.method == "HEAD":
            await route.fulfill(status=200, headers={"content-range": "0-0/1"}, body=""); return
        body = body_for(r.url, r.method)
        accept = r.headers.get("accept", "")
        if "vnd.pgrst.object" in accept and isinstance(body, list): body = body[0] if body else None
        if "vnd.pgrst.object" not in accept and isinstance(body, dict) and "/rest/v1/" in r.url and "/rpc/" not in r.url: body = [body]
        await route.fulfill(status=200, content_type="application/json", body=json.dumps(body))
    await ctx.route(re.compile(r".*onvvdaoovcprojjhsvgj\.supabase\.co/(rest|auth|storage|functions).*"), h)
    await ctx.route(re.compile(r".*supabase\.co/realtime.*"), lambda r: r.abort())

async def grab(page, name, sels):
    boxes[name] = {}
    for k, sel in sels.items():
        try:
            bb = await page.locator(sel).first.bounding_box(timeout=2000)
            if bb: boxes[name][k] = [round(bb["x"]), round(bb["y"]), round(bb["width"]), round(bb["height"])]
            else: print("nobox", name, k)
        except Exception:
            print("miss", name, k)

async def shot(page, name, sels=None):
    await page.screenshot(path=f"{OUT}/{name}.jpg", type="jpeg", quality=92)
    await grab(page, name, sels or {})

INIT = "localStorage.setItem('jb-lang','bn'); localStorage.setItem('jb-theme','dark'); localStorage.setItem('jb-nudge-hide', String(Date.now()+9e9));"
SESSION = f"localStorage.setItem('jb-app-auth', {json.dumps(json.dumps(D.session))});"

APP_SHOTS = [
    ("home", "/", {"stats": ".grid3", "points": ".grid3 .stat >> nth=0", "mytasks": ".card:has-text('আপনার টাস্ক')", "notices": ".card:has-text('নোটিস')", "bell": ".notif-btn"}),
    ("chat", "/chat", {"group": ".chat-list .item >> nth=0"}),
    ("conv", f"/chat/{D.G}", {"composer": ".composer"}),
    ("tasks", "/tasks", {"first": ".list .item >> nth=0"}),
    ("task", "/tasks/t1", {"submit": "button:has-text('রিভিউয়ের')", "points": "text=অনুমোদন হলে পয়েন্ট"}),
    ("fund", "/fund", {"pay": ".fund-hero .btn", "due": ".card:has-text('পরিশোধ করতে হবে')"}),
    ("more", "/more", {"nset": "a:has-text('নোটিফিকেশন সেটিং')", "list": ".card.list", "tab": ".tabbar a >> nth=4"}),
    ("notices", "/notices", {"first": ".card >> nth=0"}),
    ("meetings", "/meetings", {"first": ".card >> nth=0"}),
    ("points", "/points", {"top": ".rank-1", "timeline": ".card:has-text('আপনার টাইমলাইন')"}),
    ("duties", "/duties", {"own": ".list .item >> nth=0"}),
    ("profile", "/profile", {"photo": "text=ছবি বদলান"}),
    ("notifications", "/notifications", {"first": ".item >> nth=0"}),
]

async def app_screens(b):
    ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, color_scheme="dark")
    await ctx.add_init_script(SESSION + INIT)
    await route_ctx(ctx)
    pg = await ctx.new_page()
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    for name, path, sels in APP_SHOTS:
        await pg.goto(APP + path); await pg.wait_for_timeout(1700)
        if name == "fund": await pg.add_style_tag(content=".fund-hero .money, .fund-hero p { filter: blur(9px); }")
        await shot(pg, f"app_{name}", sels)
    # notification settings inside the Android app (Xiaomi, battery saver still on)
    await pg.goto(APP + "/notification-settings?jbapp=2&fcm=DEMO_TOKEN_0123456789abcdef&dev=Xiaomi%20Redmi%20Note%2012&np=1&bo=0")
    await pg.wait_for_timeout(1800)
    await shot(pg, "nset_android", {"battery": "a:has-text('Allow দিন')", "auto": ".push-check >> nth=3", "test": "button:has-text('টেস্ট')", "checks": ".card >> nth=0"})
    DEVICES[0] = [{"kind": "fcm", "label": "Xiaomi Redmi Note 12", "last_ok_at": D.iso(D.now)}]
    await pg.click("button:has-text('টেস্ট')"); await pg.wait_for_timeout(2600)
    await pg.evaluate("document.querySelectorAll('.toast').forEach(t=>t.remove())")
    await shot(pg, "nset_android_test", {"result": ".note-good", "test": "button:has-text('টেস্ট')"})
    print("app errors:", errs)
    await ctx.close()

IPHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
async def iphone_screens(b):
    for name, perm in [("nset_iphone", "default"), ("nset_iphone_on", "granted")]:
        DEVICES[0] = [] if perm == "default" else [{"kind": "web", "label": "iPhone · Safari (app)", "last_ok_at": None}]
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, color_scheme="dark", user_agent=IPHONE_UA)
        fake_sub = "" if perm == "default" else "Object.defineProperty(navigator.serviceWorker,'getRegistration',{value:async()=>({pushManager:{getSubscription:async()=>({endpoint:'https://web.push.apple.com/x'})}})});"
        await ctx.add_init_script(SESSION + INIT + f"Object.defineProperty(navigator,'standalone',{{get:()=>true}}); Object.defineProperty(Notification,'permission',{{get:()=>'{perm}'}});" + fake_sub)
        await route_ctx(ctx)
        pg = await ctx.new_page()
        await pg.goto(APP + "/notification-settings"); await pg.wait_for_timeout(1800)
        await shot(pg, name, {"on": "button:has-text('নোটিফিকেশন চালু করুন')", "status": ".push-check >> nth=0", "test": "button:has-text('টেস্ট')"})
        await ctx.close()

async def login_screen(b):
    ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, color_scheme="dark")
    await ctx.add_init_script(INIT)
    pg = await ctx.new_page()
    await pg.goto(APP + "/"); await pg.wait_for_timeout(1500)
    await shot(pg, "app_login", {"google": "button:has-text('Google')", "email": "input[type=email]", "password": "input[type=password]", "login": "button:has-text('লগইন')", "forgot": "text=পাসওয়ার্ড ভুলে গেছেন"})
    await ctx.close()

async def website(b):
    ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, color_scheme="dark")
    await ctx.add_init_script("localStorage.setItem('jb-lang','bn');")
    pg = await ctx.new_page()
    await pg.goto("https://juktoborno.org/", wait_until="networkidle"); await pg.wait_for_timeout(7000)
    await shot(pg, "web_home", {"menu": "header button[aria-label]"})
    await pg.click("header button[aria-label]"); await pg.wait_for_timeout(1200)
    await shot(pg, "web_menu", {"settings": "a.drawer-settings"})
    await pg.goto("https://juktoborno.org/settings", wait_until="networkidle"); await pg.wait_for_timeout(1800)
    await shot(pg, "web_settings", {"login": ".set-row >> nth=0"})
    await pg.goto("https://juktoborno.org/login", wait_until="networkidle"); await pg.wait_for_timeout(1800)
    await shot(pg, "web_login", {"form": "form"})
    await ctx.close()

async def drawn(b):
    ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    pg = await ctx.new_page()
    for name in ["ios_safari", "ios_menu", "ios_share", "ios_add", "ios_home", "and_download", "and_unknown", "and_install", "and_perm", "lock", "test_banner"]:
        await pg.goto(f"file:///tmp/vid/drawn/{name}.html"); await pg.wait_for_timeout(500)
        ids = await pg.evaluate("[...document.querySelectorAll('[id]')].map(e=>e.id)")
        await shot(pg, name, {i: f"#{i}" for i in ids})
    await ctx.close()

async def main(parts):
    async with async_playwright() as p:
        b = await p.chromium.launch()
        try: boxes.update(json.load(open(f"{OUT}/boxes.json")))
        except Exception: pass
        if "app" in parts: await app_screens(b); await iphone_screens(b); await login_screen(b)
        if "web" in parts: await website(b)
        if "drawn" in parts: await drawn(b)
        json.dump(boxes, open(f"{OUT}/boxes.json", "w"), ensure_ascii=False, indent=1)
        await b.close()

asyncio.run(main(sys.argv[1:] or ["app", "web"]))

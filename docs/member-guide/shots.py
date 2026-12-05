"""Screenshots of the member app with example (made-up) data, for the member guide PDF.
No real member data is shown: names, numbers and messages below are invented."""
import asyncio, json, time, base64, re, sys
from datetime import datetime, timedelta, timezone
from playwright.async_api import async_playwright

OUT = "/tmp/guide_shots"
APP = "http://localhost:4175"
def b64(d): return base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip("=")
exp = int(time.time()) + 36000
ME = "00000000-0000-4000-8000-000000000001"
jwt = b64({"alg": "HS256", "typ": "JWT"}) + "." + b64({"sub": ME, "exp": exp, "role": "authenticated", "email": "rafi.example@gmail.com"}) + ".sig"
session = {"access_token": jwt, "token_type": "bearer", "expires_in": 36000, "expires_at": exp, "refresh_token": "r",
           "user": {"id": ME, "aud": "authenticated", "role": "authenticated", "email": "rafi.example@gmail.com", "app_metadata": {}, "user_metadata": {}, "created_at": "2026-12-01T00:00:00Z"}}
now = datetime.now(timezone.utc)
iso = lambda d: d.isoformat().replace("+00:00", "Z")

profile = {"id": ME, "email": "rafi.example@gmail.com", "full_name": "রাফি আহমেদ", "slug": "rafi-ahmed", "position": "Photographer", "bio": "", "phone": "01700000000",
           "public_email": "", "address": "", "blood_group": "B+", "avatar_url": None, "landscape_image": None, "facebook_url": "", "instagram_url": "", "whatsapp_url": "",
           "member_id": "JBOPM23", "membership_date": "2026-12-05", "profile_public": True, "show_phone": True, "bn": {"position": "ফটোগ্রাফার"}, "display_order": 100}
people = [("u2", "তানভীর হাসান", "Organizing Secretary", 38, 21), ("u3", "সাদিয়া ইসলাম", "Writer", 31, 18), (ME, "রাফি আহমেদ", "Photographer", 24, 12),
          ("u4", "নাঈম উদ্দিন", "Editor", 19, 11), ("u5", "ফারিহা রহমান", "Video Editor", 12, 9), ("u6", "আরিফ হোসেন", "Finance Secretary", 7, 6)]
directory = [{"id": u, "full_name": n, "avatar_url": None, "position": p, "member_id": f"JBOPM{10+i}", "roles": ["principal_member"]} for i, (u, n, p, _, _) in enumerate(people)]
board = [{"member_id": u, "full_name": n, "avatar_url": None, "total_points": pts, "events_count": ev} for (u, n, p, pts, ev) in people]
G = "11111111-1111-4111-8111-111111111111"
inbox = [{"conversation_id": G, "type": "group", "title": "যুক্তবর্ণ পরিবার", "avatar_url": None, "last_message_at": iso(now - timedelta(minutes=4)), "last_body": "কালকের প্রোগ্রামে সবাই সময়মতো চলে আসবেন 🙏", "unread": 3, "other_user": None}]
msgs = [
    {"id": "m1", "conversation_id": G, "sender_id": "u2", "body": "সবাইকে স্বাগতম জানাই আমাদের নতুন ফটোগ্রাফার রাফিকে! 🎉", "attachments": [], "reply_to": None, "created_at": iso(now - timedelta(minutes=40)), "edited_at": None, "deleted_at": None},
    {"id": "m2", "conversation_id": G, "sender_id": "u3", "body": "স্বাগতম রাফি ভাই! কিছু লাগলে এখানে জিজ্ঞেস করবেন।", "attachments": [], "reply_to": None, "created_at": iso(now - timedelta(minutes=34)), "edited_at": None, "deleted_at": None},
    {"id": "m3", "conversation_id": G, "sender_id": ME, "body": "ধন্যবাদ সবাইকে 😊 কালকের প্রোগ্রাম কয়টায়?", "attachments": [], "reply_to": None, "created_at": iso(now - timedelta(minutes=20)), "edited_at": None, "deleted_at": None},
    {"id": "m4", "conversation_id": G, "sender_id": "u2", "body": "সকাল ৯টায়। কালকের প্রোগ্রামে সবাই সময়মতো চলে আসবেন 🙏", "attachments": [], "reply_to": None, "created_at": iso(now - timedelta(minutes=4)), "edited_at": None, "deleted_at": None},
]
EVERY = "All principal members"
duties = [
    {"id": "d1", "position": "Photographer", "category": "offline", "title": "প্রত্যেকটা প্রোগ্রামে উপস্থিত থেকে পুরো প্রোগ্রামের ছবি আর ভিডিও ক্লিপ নিতে হবে।", "bn": {}, "penalty_points": -4, "group_order": 1},
    {"id": "d2", "position": "Photographer", "category": "online", "title": "প্রোগ্রামের ছবিগুলো এডিটর আর গ্রুপে দিতে হবে।", "bn": {}, "penalty_points": -2, "group_order": 2},
    {"id": "d3", "position": "Photographer", "category": "online", "title": "ভিডিও ক্লিপগুলো ভিডিও এডিটর আর গ্রুপে দিতে হবে।", "bn": {}, "penalty_points": -3, "group_order": 3},
    {"id": "d4", "position": EVERY, "category": "offline", "title": "সংঘের মিটিংয়ে উপস্থিত থাকলে (+2) আর না থাকলে (−2) পয়েন্ট।", "bn": {}, "penalty_points": 2, "group_order": 4},
    {"id": "d5", "position": EVERY, "category": "online", "title": "ফেসবুক পোস্টে রিয়েক্ট আর কমেন্ট করলে (+1), না করলে (−1)।", "bn": {}, "penalty_points": 1, "group_order": 5},
    {"id": "d6", "position": EVERY, "category": "offline", "title": "সংঘের যেকোনো প্রোগ্রামে উপস্থিত হলে (+1), না হলে (−1)।", "bn": {}, "penalty_points": 1, "group_order": 6},
    {"id": "d7", "position": EVERY, "category": "online", "title": "মাসিক ফান্ড সময়মতো দিলে (+1), না দিলে (−1)।", "bn": {}, "penalty_points": 1, "group_order": 7},
]
tasks = [
    {"id": "t1", "title": "শীতবস্ত্র বিতরণের ছবিগুলো গ্রুপে দিন", "description": "প্রোগ্রামের সেরা ২০টা ছবি বাছাই করে গ্রুপে আর এডিটরকে পাঠান।", "due_at": iso(now + timedelta(days=2)), "points": 10, "late_points": -5, "status": "in_progress", "review_note": "", "created_at": iso(now - timedelta(days=1)), "assigned_to": ME},
    {"id": "t2", "title": "প্রোগ্রামের ভিডিও ক্লিপ ভিডিও এডিটরকে দিন", "description": "", "due_at": iso(now + timedelta(days=3)), "points": 10, "late_points": -5, "status": "todo", "review_note": "", "created_at": iso(now - timedelta(hours=5)), "assigned_to": ME},
    {"id": "t3", "title": "মিটিংয়ের গ্রুপ ছবি তুলুন", "description": "", "due_at": iso(now - timedelta(days=4)), "points": 5, "late_points": -5, "status": "approved", "review_note": "", "created_at": iso(now - timedelta(days=6)), "assigned_to": ME},
]
dues = [{"id": "du1", "category_name": "মাসিক ফান্ড", "amount": 100, "reason": "ডিসেম্বর ২০২৬", "deadline": iso(now + timedelta(days=10)), "status": "pending", "member_id": ME, "created_at": iso(now)}]
notices = [
    {"id": "n1", "title": "শীতবস্ত্র বিতরণ: শনিবার সকাল ৯টা", "body": "সবাই আইডি কার্ড সাথে আনবেন। দেরিতে আসলে জরিমানা।", "image_url": None, "priority": "high", "pinned": True, "publish_at": iso(now - timedelta(hours=6)), "expires_at": None},
    {"id": "n2", "title": "মাসিক মিটিং এই শুক্রবার", "body": "আলোচনা: শীতের প্রোগ্রামের বাজেট।", "image_url": None, "priority": "normal", "pinned": False, "publish_at": iso(now - timedelta(days=1)), "expires_at": None},
]
meetings = [{"id": "mt1", "title": "মাসিক মিটিং", "description": "শীতের প্রোগ্রামের বাজেট আর দায়িত্ব ভাগ।", "location": "সংঘের অফিস, কাজির দেউড়ি", "starts_at": iso(now + timedelta(days=3, hours=4)), "image_url": ""}]
rating = [
    {"id": "r1", "member_id": ME, "points": 2, "reason": "মিটিংয়ে উপস্থিত", "occurred_at": iso(now - timedelta(days=1))},
    {"id": "r2", "member_id": ME, "points": 5, "reason": "টাস্ক: মিটিংয়ের গ্রুপ ছবি তুলুন", "occurred_at": iso(now - timedelta(days=3))},
    {"id": "r3", "member_id": ME, "points": -1, "reason": "ফেসবুক পোস্টে কমেন্ট করেননি", "occurred_at": iso(now - timedelta(days=4))},
    {"id": "r4", "member_id": ME, "points": 1, "reason": "প্রোগ্রামে উপস্থিত", "occurred_at": iso(now - timedelta(days=6))},
]
notifs = [{"id": "nf1", "user_id": ME, "title": "নতুন টাস্ক", "message": "শীতবস্ত্র বিতরণের ছবিগুলো গ্রুপে দিন", "type": "info", "category": "task", "read": False, "created_at": iso(now - timedelta(hours=5))}]
months = [{"id": "mf1", "year": 2026, "month": 12, "amount": 100, "status": "pending"}]

def body_for(url, method):
    if "/auth/v1/user" in url: return session["user"]
    if "/rpc/get_principal_leaderboard" in url: return board
    if "/rpc/get_inbox" in url: return inbox
    if "/rpc/get_member_directory" in url: return directory
    if "/rpc/my_dm_access" in url: return False
    if "/rpc/can_post" in url: return True
    if "/rpc/get_fund_summary" in url: return [{"balance": 48250, "received": 91300, "spent": 43050}]
    if "/rpc/" in url: return []
    if "/user_roles" in url: return [{"role": "principal_member"}]
    if "/profiles" in url: return profile
    if "/conversations" in url: return {"id": G, "type": "group", "title": "যুক্তবর্ণ পরিবার", "description": "সব প্রিন্সিপাল মেম্বারের গ্রুপ।", "only_admins_post": False}
    if "/conversation_members" in url: return [{"user_id": u, "role": "member"} for (u, *_r) in people]
    if "/messages" in url: return list(reversed(msgs))
    if "/principal_duties" in url: return duties
    if "/tasks" in url:
        if "id=eq.t1" in url: return tasks[0]
        if "status=in" in url: return [t for t in tasks if t["status"] != "approved"]
        return tasks
    if "/task_submissions" in url: return []
    if "/member_dues" in url: return dues
    if "/notices" in url: return notices
    if "/meetings" in url: return meetings
    if "/meeting_attendance" in url or "/meeting_opinions" in url: return []
    if "/rating_events" in url: return rating
    if "/notifications" in url: return notifs
    if "/monthly_funds" in url: return months
    if "/fund_invoices" in url or "/due_payments" in url: return []
    if "/fund_expenses" in url: return [{"id": "e1", "name": "শীতবস্ত্র (১২০টি কম্বল)", "amount": 36000, "expense_date": "2026-12-01"}, {"id": "e2", "name": "মিটিংয়ের নাস্তা", "amount": 450, "expense_date": "2026-11-28"}]
    if "/site_content" in url: return [{"key": "settings.bkash", "en": "01727197357", "bn": ""}]
    return []

SEL = {
 "home": {"points": ".grid3 .stat >> nth=0", "tasks": ".grid3 .stat >> nth=1", "owe": ".grid3 .stat >> nth=2", "mytasks": ".card:has-text('আপনার টাস্ক')", "notices": ".card:has-text('নোটিস')", "tabbar": ".tabbar"},
 "chat": {"group": ".chat-list .item >> nth=0", "unread": ".unread", "search": ".search", "tab": ".tabbar a >> nth=1"},
 "conv": {"head": "text=যুক্তবর্ণ পরিবার", "mine": "text=ধন্যবাদ সবাইকে", "other": "text=সবাইকে স্বাগতম জানাই", "composer": ".composer"},
 "tasks": {"tabs": ".tabs", "first": ".list .item >> nth=0", "tab": ".tabbar a >> nth=2"},
 "task": {"points": "text=অনুমোদন হলে পয়েন্ট", "late": "text=দেরি হলে", "note": "textarea", "submit": "button:has-text('রিভিউয়ের')"},
 "fund": {"hero": ".fund-hero", "paybtn": ".fund-hero .btn", "due": ".card:has-text('পরিশোধ করতে হবে')", "months": ".card:has-text('মাসিক ফান্ডের হিসাব')", "tab": ".tabbar a >> nth=3"},
 "more": {"notices": "a:has-text('নোটিস')", "meetings": "a:has-text('মিটিং')", "points": "a:has-text('পয়েন্ট ও লিডারবোর্ড')", "duties": "a:has-text('আমার দায়িত্ব')", "profile": "a:has-text('আমার প্রোফাইল')", "tab": ".tabbar a >> nth=4"},
 "duties": {"own": ".list .item >> nth=0", "ownbadge": ".list .item >> nth=0 >> .badge", "every": ".list .item >> nth=3", "everybadge": ".list .item >> nth=3 >> .badge"},
 "points": {"tabs": ".tabs", "first": ".rank-1", "me": ".me-row", "timeline": ".card:has-text('আপনার টাইমলাইন')"},
 "notices": {"first": ".card >> nth=0"},
 "meetings": {"first": ".item >> nth=0"},
 "profile": {"photo": "text=ছবি বদলান", "info": ".card:has-text('আপনার তথ্য')"},
 "login": {"google": "button:has-text('Google')", "email": "input[type=email]", "password": "input[type=password]", "login": "button:has-text('লগইন')"},
}

async def main(only=None):
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, color_scheme="dark")
        await ctx.add_init_script(f"localStorage.setItem('jb-app-auth', {json.dumps(json.dumps(session))}); localStorage.setItem('jb-lang','bn'); localStorage.setItem('jb-theme','dark');")
        async def h(route):
            r = route.request
            if r.method == "HEAD":
                await route.fulfill(status=200, headers={"content-range": "0-0/1"}, body=""); return
            body = body_for(r.url, r.method)
            accept = r.headers.get("accept", "")
            if "vnd.pgrst.object" in accept and isinstance(body, list): body = body[0] if body else None
            if "vnd.pgrst.object" not in accept and isinstance(body, dict) and "/rest/v1/" in r.url and "/rpc/" not in r.url: body = [body]
            await route.fulfill(status=200, content_type="application/json", body=json.dumps(body))
        await ctx.route(re.compile(r".*onvvdaoovcprojjhsvgj\.supabase\.co/(rest|auth|storage).*"), h)
        await ctx.route(re.compile(r".*supabase\.co/realtime.*"), lambda r: r.abort())
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        shots = [("home", "/"), ("chat", "/chat"), ("conv", f"/chat/{G}"), ("tasks", "/tasks"), ("task", "/tasks/t1"), ("fund", "/fund"),
                 ("more", "/more"), ("duties", "/duties"), ("points", "/points"), ("notices", "/notices"), ("meetings", "/meetings"), ("profile", "/profile")]
        boxes = {}
        async def grab(name, sels, page):
            boxes[name] = {}
            for k, sel in sels.items():
                try:
                    bb = await page.locator(sel).first.bounding_box(timeout=1500)
                    if bb: boxes[name][k] = [round(bb["x"]), round(bb["y"]), round(bb["width"]), round(bb["height"])]
                except Exception as e:
                    print("miss", name, k)
        for name, path in shots:
            if only and name not in only: continue
            await pg.goto(APP + path); await pg.wait_for_timeout(1800)
            if name == "fund":
                await pg.add_style_tag(content=".fund-hero .money, .fund-hero p { filter: blur(9px); }")
            await pg.screenshot(path=f"{OUT}/app_{name}.png")
            await grab(name, SEL.get(name, {}), pg)
        # login screen without a session
        ctx2 = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, color_scheme="dark")
        await ctx2.add_init_script("localStorage.setItem('jb-lang','bn'); localStorage.setItem('jb-theme','dark');")
        pg2 = await ctx2.new_page()
        await pg2.goto(APP + "/"); await pg2.wait_for_timeout(1500)
        await pg2.screenshot(path=f"{OUT}/app_login.png")
        await grab("login", SEL["login"], pg2)
        json.dump(boxes, open(f"{OUT}/boxes.json", "w"), ensure_ascii=False, indent=1)
        print("errors:", errs)
        await b.close()

asyncio.run(main(sys.argv[1:] or None))

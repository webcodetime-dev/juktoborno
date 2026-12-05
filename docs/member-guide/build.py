"""Builds the comic-style member guide (member-guide.pdf) from the screenshots in img/.
Phone-shaped pages (1080 x 1920) so it reads well on a phone from WhatsApp."""
import json, html

B = json.load(open("/tmp/guide_shots/boxes.json"))
# items the locator could not pick (hidden side menu matched first), measured from the screenshot
B["more"].update({"notices": [35, 182, 320, 48], "meetings": [35, 230, 320, 48], "duties": [35, 326, 320, 48]})
B["web_menu"] = {"settings": [80, 500, 300, 46]}
B["web_settings"] = {"login": [18, 360, 354, 130]}
B["web_idcard"] = {}

BN = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")
def bn(n): return str(n).translate(BN)
def esc(s): return html.escape(s, quote=False)

def phone(img, x, y, w, marks, key):
    """marks: list of (number, box_key or [x,y,w,h], side) ; side = where the number sits: 'tl','tr','l','r'."""
    s = w / 390
    h = 844 * s
    out = [f'<div class="phone" style="left:{x}px;top:{y}px;width:{w + 32}px;height:{h + 32:.0f}px"><img src="img/{img}.jpg" style="width:{w}px;height:{h:.0f}px">']
    for n, ref, side in marks:
        bx = B[key][ref] if isinstance(ref, str) else ref
        l, t, ww, hh = [v * s for v in bx]
        pad = 6
        out.append(f'<div class="hl" style="left:{16 + l - pad:.0f}px;top:{16 + t - pad:.0f}px;width:{ww + 2 * pad:.0f}px;height:{hh + 2 * pad:.0f}px"></div>')
        mx = {"tl": 16 + l - 30, "tr": 16 + l + ww - 30, "l": 16 + l - 52, "r": 16 + l + ww - 10}[side]
        my = 16 + t - 30 if side in ("tl", "tr") else 16 + t + hh / 2 - 32
        out.append(f'<div class="mk" style="left:{mx:.0f}px;top:{my:.0f}px">{bn(n)}</div>')
    out.append("</div>")
    return "".join(out)

def bubble(n, text, x, y, w, tail="l", tone=""):
    return f'<div class="bub {tone} tail-{tail}" style="left:{x}px;top:{y}px;width:{w}px"><b>{bn(n)}</b><span>{text}</span></div>'

def head(step, title, sub):
    st = f'<div class="step">ধাপ {bn(step)}</div>' if step else ""
    return f'<header class="hd">{st}<h1>{title}</h1><p>{sub}</p></header>'

def tip(text, icon="💡"):
    return f'<div class="tip"><i>{icon}</i><span>{text}</span></div>'

def page(body, cls=""):
    return f'<section class="pg {cls}">{body}</section>'

pages = []

# ---------- cover ----------
contents = [("🔑", "লগইন"), ("🏠", "হোম"), ("💬", "চ্যাট"), ("📋", "আমার দায়িত্ব"), ("⭐", "সবার দায়িত্ব"),
            ("🏆", "পয়েন্ট ও পুরস্কার"), ("✅", "টাস্ক"), ("৳", "ফান্ড"), ("📢", "নোটিস ও মিটিং"), ("🪪", "প্রোফাইল ও আইডি")]
tiles = "".join(f'<div class="ct"><i>{ic}</i><b>{bn(i + 1)}</b><span>{t}</span></div>' for i, (ic, t) in enumerate(contents))
pages.append(page(f'''
  <div class="cover-top"><div class="burst"><span>স্বাগতম!</span></div></div>
  <img class="cover-logo" src="img/logo-full.webp">
  <h1 class="cover-h">নতুন মেম্বার গাইড</h1>
  <p class="cover-sub">যুক্তবর্ণ সংঘের মেম্বার অ্যাপ আর ওয়েবসাইটে কোথায় কী আছে, ছবিতে ছবিতে দেখে নিন।</p>
  <div class="ct-grid">{tiles}</div>
  <p class="cover-note">ছবিগুলো উদাহরণ। নাম আর সংখ্যাগুলো বানানো।</p>
''', "cover"))

# ---------- 1. login from the website ----------
pages.append(page(
    head(1, "লগইন কোথা থেকে?", "juktoborno.org খুলুন, তারপর মেনু থেকে সেটিংস।")
    + phone("web_menu", 60, 400, 400, [(1, "settings", "r")], "web_menu")
    + phone("web_settings", 588, 400, 400, [(2, "login", "tr")], "web_settings")
    + '<div class="arrow" style="left:478px;top:820px">➜</div>'
    + bubble(1, "☰ মেনু খুলে <b>সেটিংস</b>-এ চাপুন", 60, 1350, 432, "t")
    + bubble(2, "<b>মেম্বার লগইন</b>-এ চাপুন, অ্যাপ খুলে যাবে", 588, 1350, 432, "t")
    + tip("সরাসরিও যেতে পারেন: <b>app.juktoborno.org</b>")
))

# ---------- 2. login screen ----------
pages.append(page(
    head(2, "লগইন করুন", "ফর্মে যে Gmail দিয়েছিলেন, সেটা দিয়েই।")
    + phone("app_login", 60, 380, 540, [(1, "google", "tr"), (2, [51, 474, 288, 132], "tr"), (3, "login", "tr")], "login")
    + bubble(1, "এক চাপে: <b>Google দিয়ে চালিয়ে যান</b>, তারপর আপনার Gmail বাছুন", 660, 760, 380)
    + bubble(2, "অথবা ফর্মে দেওয়া <b>Gmail আর পাসওয়ার্ড</b> লিখুন", 660, 1060, 380)
    + bubble(3, "<b>লগইন</b> চাপলেই ভেতরে", 660, 1330, 380)
    + tip("ফোনের ব্রাউজারে মেনু <b>⋮</b> থেকে <b>Add to Home screen</b> চাপুন। অ্যাপের মতো খুলবে।", "📱")
))

# ---------- 3. home ----------
pages.append(page(
    head(3, "হোম: এক নজরে সব", "লগইন করলে প্রথমে এটা দেখবেন।")
    + phone("app_home", 480, 380, 540, [(1, "points", "tl"), (2, "tasks", "tl"), (3, "owe", "tr"), (4, "notices", "tl"), (5, "tabbar", "tl")], "home")
    + bubble(1, "আপনার <b>পয়েন্ট</b> আর লিডারবোর্ডে কত নম্বরে", 40, 600, 400, "r")
    + bubble(2, "কয়টা <b>টাস্ক</b> বাকি", 40, 830, 400, "r")
    + bubble(3, "কত টাকা <b>বকেয়া</b>", 40, 1000, 400, "r")
    + bubble(4, "নতুন <b>নোটিস</b>, জরুরিগুলো উপরে", 40, 1180, 400, "r")
    + bubble(5, "নিচের বার: হোম, চ্যাট, টাস্ক, ফান্ড, <b>আরও</b>", 40, 1400, 400, "r")
    + tip("লাল সংখ্যা মানে নতুন কিছু এসেছে, দেখে নিন।", "🔴")
))

# ---------- 4. chat ----------
pages.append(page(
    head(4, "চ্যাট: সবাই এক গ্রুপে", "অনুমোদনের পরেই আপনি <b>যুক্তবর্ণ পরিবার</b> গ্রুপে।")
    + phone("app_chat", 60, 380, 440, [(1, "group", "tl"), (2, "unread", "tr")], "chat")
    + phone("app_conv", 548, 380, 440, [(3, "other", "tr"), (4, "composer", "tl")], "conv")
    + bubble(1, "<b>যুক্তবর্ণ পরিবার</b>: সব মেম্বার এখানে", 60, 1400, 460, "t")
    + bubble(2, "নতুন মেসেজের সংখ্যা", 60, 1600, 460, "t")
    + bubble(3, "সবাই কথা বলতে পারেন", 560, 1400, 460, "t")
    + bubble(4, "লিখে পাঠান, ছবি বা ফাইলও দিতে পারবেন", 560, 1600, 460, "t")
))

# ---------- 5. my duties ----------
pages.append(page(
    head(5, "আমার দায়িত্ব", "আপনার পদের কাজগুলো এখানে লেখা।")
    + phone("app_more", 60, 380, 440, [(1, "duties", "tr")], "more")
    + phone("app_duties", 548, 380, 440, [(2, "own", "tl"), (3, "ownbadge", "tr"), (4, "every", "tl")], "duties")
    + bubble(1, "<b>আরও › আমার দায়িত্ব</b>", 60, 1400, 460, "t")
    + bubble(2, "উপরে আপনার পদের দায়িত্ব", 560, 1400, 460, "t")
    + bubble(3, "<b class='neg'>−৪</b> মানে না করলে ৪ পয়েন্ট কাটা", 60, 1590, 460, "t")
    + bubble(4, "নিচে <b>সবার দায়িত্ব</b>, প্রত্যেকের জন্য", 560, 1590, 460, "t")
))

# ---------- 6. everyone's duties ----------
every = [("👥", "মিটিংয়ে উপস্থিত", "+২", "−২"), ("🚩", "প্রোগ্রামে উপস্থিত", "+১", "−১"), ("👍", "ফেসবুক পোস্টে রিয়েক্ট + কমেন্ট", "+১", "−১"),
         ("📸", "ইনস্টাগ্রামে রিয়েক্ট-কমেন্ট, WhatsApp চ্যানেলে রিয়েক্ট", "+১", "−১"), ("🔔", "গ্রুপের নোটিশে রিয়েক্ট", "+১", "−১"),
         ("🗳️", "@All পোল বা প্রশ্নে মতামত", "+১", "−১"), ("📚", "স্পেশাল দায়িত্ব: বই কালেক্ট, সদস্য বাড়ানো", "+১", "−১"), ("৳", "মাসিক ফান্ড সময়মতো", "+১", "−১")]
cells = "".join(f'<div class="ev"><i>{ic}</i><span>{t}</span><div class="pm"><b class="p">{p}</b><b class="m">{m}</b></div></div>' for ic, t, p, m in every)
pages.append(page(
    head(6, "সবার দায়িত্ব", "পদ যা-ই হোক, এগুলো প্রত্যেকের। করলে <b class='pos'>+</b>, না করলে <b class='neg'>−</b>।")
    + f'<div class="ev-grid">{cells}</div>'
    + '<div class="warn-row"><div class="warn"><b>−৩</b><span>মিটিংয়ে নিয়ম ভাঙলে<br><small>মোবাইল, আলাদা কথা, অভদ্রতা</small></span></div>'
      '<div class="warn"><b>৫০৳</b><span>দেরিতে আসলে জরিমানা<br><small>মিটিং বা প্রোগ্রামে</small></span></div></div>'
))

# ---------- 7. points ----------
pages.append(page(
    head(7, "পয়েন্ট আর লিডারবোর্ড", "আরও › পয়েন্ট ও লিডারবোর্ড")
    + phone("app_points", 480, 380, 540, [(1, "tabs", "tl"), (2, "first", "tl"), (3, "me", "tl"), (4, "timeline", "tl")], "points")
    + bubble(1, "<b>এই মাস</b> বা <b>সব সময়</b>", 40, 470, 400, "r")
    + bubble(2, "সবার উপরে যিনি", 40, 640, 400, "r")
    + bubble(3, "আপনি এখানে, হলুদ সারিতে", 40, 800, 400, "r")
    + bubble(4, "কোন কাজে কত পয়েন্ট পেলেন বা হারালেন", 40, 1180, 400, "r")
    + '<div class="burst big" style="left:40px;top:1440px"><span>প্রথম হলে<br>পুরস্কার!</span></div>'
    + '<p class="burst-note" style="left:450px;top:1640px">যার রেটিং সবচেয়ে বেশি, সংঘের পক্ষ থেকে তাকে প্রাইজ মানি দেওয়া হয়।</p>'
))

# ---------- 8. tasks ----------
pages.append(page(
    head(8, "টাস্ক", "কেউ কাজ দিলে এখানে আসবে, নোটিফিকেশনও পাবেন।")
    + phone("app_tasks", 60, 380, 440, [(1, "first", "tl")], "tasks")
    + phone("app_task", 548, 380, 440, [(2, [35, 232, 320, 53], "tr"), (3, "submit", "tl")], "task")
    + bubble(1, "চাপলে কাজের বিস্তারিত", 60, 1400, 460, "t")
    + bubble(2, "সময়মতো করলে <b class='pos'>+১০</b>, দেরি হলে <b class='neg'>−৫</b>", 560, 1400, 460, "t")
    + bubble(3, "কাজ শেষে নোট বা লিংক দিয়ে <b>জমা দিন</b>", 560, 1610, 460, "t")
))

# ---------- 9. fund ----------
pages.append(page(
    head(9, "ফান্ড", "নিচের বারে <b>ফান্ড</b>। কত দিলেন, কত বাকি, সব হিসাব এখানে।")
    + phone("app_fund", 480, 380, 540, [(1, "hero", "tl"), (2, "due", "tl"), (3, "months", "tl")], "fund")
    + bubble(1, "সংঘের মোট ফান্ড, সবাই দেখতে পারেন", 40, 470, 400, "r")
    + bubble(2, "বকেয়া এখানে, <b>পরিশোধ</b> চেপে দিন", 40, 820, 400, "r")
    + bubble(3, "কোন মাস দিলেন, কোন মাস বাকি", 40, 1060, 400, "r")
    + '<div class="money"><div><b>১০০৳</b><span>মাসিক ফান্ড</span></div><div><b>২০৳</b><span>প্রতি মিটিং ফি</span></div><div><b>৫০৳</b><span>দেরির জরিমানা</span></div></div>'
))

# ---------- 10. notices, meetings ----------
pages.append(page(
    head(10, "নোটিস আর মিটিং", "আরও › নোটিস, আরও › মিটিং")
    + phone("app_notices", 60, 380, 440, [(1, "first", "tl")], "notices")
    + phone("app_meetings", 548, 380, 440, [(2, "first", "tl")], "meetings")
    + bubble(1, "সংঘের ঘোষণা। 📌 মানে জরুরি", 60, 1400, 460, "t")
    + bubble(2, "কবে, কোথায় মিটিং। চাপলে উপস্থিতি জানাবেন", 560, 1400, 460, "t")
    + tip("মিটিংয়ে উপস্থিত থাকলে <b>+২</b>, না থাকলে <b>−২</b>। আইডি কার্ড সাথে আনবেন।", "🗓️")
))

# ---------- 11. profile ----------
pages.append(page(
    head(11, "আপনার প্রোফাইল", "ওয়েবসাইটে আপনার নিজের পেজ আর আইডি কার্ড।")
    + phone("app_profile", 60, 380, 440, [(1, "photo", "tr")], "profile")
    + '<div class="idwrap" style="left:540px;top:470px"><img src="img/web_idcard.jpg"></div>'
    + bubble(1, "আরও › আমার প্রোফাইল: ছবি আর তথ্য বদলান", 60, 1400, 460, "t")
    + bubble(2, "আপনার <b>আইডি কার্ড</b>। QR স্ক্যান করলে প্রোফাইল খুলবে", 540, 760, 480, "t")
    + bubble(3, "juktoborno.org › প্রিন্সিপাল মেম্বার-এ সবার কার্ড", 540, 1010, 480, "t")
))

# ---------- end ----------
pages.append(page('''
  <h1 class="end-h">মনে রাখুন</h1>
  <div class="rules">
    <div class="rule"><b>১</b><span>দেওয়া দায়িত্ব ঠিকমতো করবেন। না পারলে আগেই জানাবেন।</span></div>
    <div class="rule"><b>২</b><span>মাসিক ফান্ড ১০০ টাকা, সময়মতো।</span></div>
    <div class="rule"><b>৩</b><span>যুক্তবর্ণ সংঘ একটা পরিবার। পরিবারের মতো থাকবেন।</span></div>
  </div>
  <div class="ask"><i>💬</i><div><b>কিছু না বুঝলে?</b><span>মেম্বার অ্যাপের চ্যাটে <b>যুক্তবর্ণ পরিবার</b> গ্রুপে মেসেজ করুন। সবাই সাহায্য করবে।</span></div></div>
  <img class="end-logo" src="img/logo-small.webp">
  <p class="end-bye">যুক্তবর্ণ পরিবারে স্বাগতম!</p>
''', "end"))

CSS = open("/tmp/guide_shots/comic.css").read()
doc = f'''<!doctype html><html lang="bn"><head><meta charset="utf-8"><style>{CSS}</style></head><body>{"".join(pages)}</body></html>'''
open("/tmp/guide_shots/guide.html", "w").write(doc)
print(len(pages), "pages")

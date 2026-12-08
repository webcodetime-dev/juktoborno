import type { ReactNode } from "react";
import { A, useAuth, useData, usePath, usePrefs, type Role } from "@shared/core";
import { LoginScreen, ResetPassword } from "@shared/login";
import { Avatar, Card, Loading } from "@shared/ui";
import { Icon } from "@shared/icons";
import { supabase } from "@shared/supabase";
import logo from "@shared/assets/logo-small.webp";
import { taka } from "./kit";
import { Applications, Members } from "./members";
import { Invites } from "./invites";
import { PushAdmin } from "./push";
import { TeamsAdmin } from "./teams";
import { DutiesAdmin, PhotoStripAdmin, Posts, Programs, SiteSettings, SiteText, Stories } from "./content";
import { Finance } from "./finance";
import { APP, AppRules, Groups, MeetingsAdmin, NoticesAdmin, Notify, PointsAdmin, TasksAdmin } from "./org";

const OFFICERS: Role[] = ["admin", "finance_secretary", "deputy_finance_secretary", "writer", "dos", "it_web_secretary"];
const FIN: Role[] = ["finance_secretary", "deputy_finance_secretary"];

interface Page { path: string; icon: string; en: string; bn: string; roles: Role[]; view: () => ReactNode; group: string }
const PAGES: Page[] = [
  { path: "/", icon: "home", en: "Overview", bn: "সারসংক্ষেপ", roles: OFFICERS, view: () => <Dashboard />, group: "" },
  { path: "/members", icon: "user", en: "Members", bn: "সদস্য", roles: ["admin"], view: () => <Members />, group: "people" },
  { path: "/invites", icon: "send", en: "Invite links", bn: "ইনভাইট লিংক", roles: ["admin"], view: () => <Invites />, group: "people" },
  { path: "/requests", icon: "list", en: "Requests & messages", bn: "আবেদন ও মেসেজ", roles: ["admin"], view: () => <Applications />, group: "people" },
  { path: "/groups", icon: "group", en: "Chat & messages", bn: "চ্যাট ও মেসেজ", roles: ["admin"], view: () => <Groups />, group: "people" },
  { path: "/notify", icon: "bell", en: "Send notification", bn: "নোটিফিকেশন পাঠান", roles: ["dos", "it_web_secretary", ...FIN], view: () => <Notify />, group: "people" },
  { path: "/push", icon: "bell", en: "Phone notifications", bn: "ফোনে নোটিফিকেশন", roles: ["admin"], view: () => <PushAdmin />, group: "people" },
  { path: "/tasks", icon: "tasks", en: "Tasks", bn: "টাস্ক", roles: ["it_web_secretary"], view: () => <TasksAdmin />, group: "work" },
  { path: "/points", icon: "trophy", en: "Points", bn: "পয়েন্ট", roles: ["it_web_secretary"], view: () => <PointsAdmin />, group: "work" },
  { path: "/notices", icon: "megaphone", en: "Notices", bn: "নোটিস", roles: ["dos"], view: () => <NoticesAdmin />, group: "work" },
  { path: "/meetings", icon: "calendar", en: "Meetings", bn: "মিটিং", roles: ["dos"], view: () => <MeetingsAdmin />, group: "work" },
  { path: "/teams", icon: "group", en: "Teams", bn: "দল", roles: ["admin"], view: () => <TeamsAdmin />, group: "work" },
  { path: "/duties", icon: "shield", en: "Duties", bn: "দায়িত্ব", roles: ["admin"], view: () => <DutiesAdmin />, group: "work" },
  { path: "/finance", icon: "wallet", en: "Finance", bn: "অর্থ", roles: FIN, view: () => <Finance />, group: "money" },
  { path: "/site-text", icon: "edit", en: "Website text", bn: "ওয়েবসাইটের লেখা", roles: ["it_web_secretary"], view: () => <SiteText />, group: "site" },
  { path: "/programs", icon: "image", en: "Programs", bn: "প্রোগ্রাম", roles: ["writer"], view: () => <Programs />, group: "site" },
  { path: "/posts", icon: "megaphone", en: "Updates & popup", bn: "আপডেট ও পপআপ", roles: ["writer"], view: () => <Posts />, group: "site" },
  { path: "/photos", icon: "image", en: "Home photo strip", bn: "হোমের ছবির সারি", roles: ["it_web_secretary"], view: () => <PhotoStripAdmin />, group: "site" },
  { path: "/stories", icon: "list", en: "Home stories", bn: "হোমের গল্প", roles: ["dos"], view: () => <Stories />, group: "site" },
  { path: "/site-settings", icon: "globe", en: "Payment & contact info", bn: "পেমেন্ট ও যোগাযোগ তথ্য", roles: ["it_web_secretary"], view: () => <SiteSettings />, group: "site" },
  { path: "/rules", icon: "settings", en: "Fund & task rules", bn: "ফান্ড ও টাস্কের নিয়ম", roles: [], view: () => <AppRules />, group: "money" },
];
const GROUPS: [string, string, string][] = [["people", "People", "মানুষ"], ["work", "Work", "কাজ"], ["money", "Money", "টাকা"], ["site", "Website", "ওয়েবসাইট"]];

export default function App() {
  const { ready, session, has } = useAuth();
  const { L } = usePrefs();
  const path = usePath();
  if (path === "/reset") return <ResetPassword />;
  if (!ready) return <Loading />;
  if (!session) return <LoginScreen title={L("Admin panel", "অ্যাডমিন প্যানেল")} />;
  if (!has(...OFFICERS)) return <NoAccess />;
  return <Shell path={path} />;
}

function NoAccess() {
  const { L } = usePrefs();
  const { signOut, session } = useAuth();
  return (
    <div className="auth">
      <div className="auth-card">
        <img className="auth-logo" src={logo} alt="" />
        <h1>{L("No admin access", "অ্যাডমিন অ্যাক্সেস নেই")}</h1>
        <p className="muted">{L(`${session?.user.email} is not an admin or officer. Ask the president to give you a role, or use the member app.`, `${session?.user.email} অ্যাডমিন বা কর্মকর্তা নন। সভাপতিকে রোল দিতে বলুন, অথবা মেম্বার অ্যাপ ব্যবহার করুন।`)}</p>
        <a className="btn btn-gold btn-block" href={APP}>{L("Open the member app", "মেম্বার অ্যাপ খুলুন")}</a>
        <button className="btn btn-ghost btn-block" onClick={signOut}>{L("Log out", "লগআউট")}</button>
      </div>
    </div>
  );
}

function Shell({ path }: { path: string }) {
  const { L, theme, setTheme, lang, setLang } = usePrefs();
  const { profile, has, signOut } = useAuth();
  const allowed = PAGES.filter((p) => p.path === "/" || has(...(p.roles.length ? p.roles : (["admin"] as Role[]))));
  const page = path === "/menu" ? null : allowed.find((p) => p.path === path) ?? (PAGES.some((p) => p.path === path) ? "denied" : undefined);
  const on = (to: string) => path === to;
  const tabs = [allowed[0], ...["/members", "/tasks", "/finance"].map((t) => allowed.find((p) => p.path === t)).filter(Boolean)].slice(0, 4) as Page[];

  const settings = (
    <div className="prefs">
      <div className="pill-row" role="group" aria-label={L("Theme", "থিম")}>
        {([["light", "sun", L("Light", "লাইট")], ["dark", "moon", L("Dark", "ডার্ক")], ["system", "settings", L("Auto", "অটো")]] as const).map(([k, ic, l]) => <button key={k} className="chip" aria-pressed={theme === k} onClick={() => setTheme(k)}><Icon name={ic} size={14} /> {l}</button>)}
      </div>
      <div className="pill-row" role="group" aria-label="Language">
        <button className="chip" aria-pressed={lang === "en"} onClick={() => setLang("en")}>English</button>
        <button className="chip" aria-pressed={lang === "bn"} onClick={() => setLang("bn")}>বাংলা</button>
      </div>
    </div>
  );

  const nav = (
    <>
      <A to="/" className={on("/") ? "on" : ""}><Icon name="home" />{L("Overview", "সারসংক্ষেপ")}</A>
      {GROUPS.map(([g, en, bn]) => {
        const items = allowed.filter((p) => p.group === g);
        if (!items.length) return null;
        return (
          <div key={g} className="nav-group">
            <span className="side-sep">{L(en, bn)}</span>
            {items.map((p) => <A key={p.path} to={p.path} className={on(p.path) ? "on" : ""}><Icon name={p.icon} />{L(p.en, p.bn)}</A>)}
          </div>
        );
      })}
    </>
  );

  return (
    <div className="shell">
      <aside className="side">
        <A to="/" className="side-logo"><img src={logo} alt="" /><span><strong>Jukto Borno</strong><small>{L("Admin panel", "অ্যাডমিন প্যানেল")}</small></span></A>
        <nav>{nav}</nav>
        <div className="side-foot">
          {settings}
          <div className="side-user">
            <Avatar name={profile?.full_name ?? ""} src={profile?.avatar_url} size={36} />
            <span className="item-main"><span className="item-title">{profile?.full_name}</span><span className="item-sub">{profile?.position || profile?.email}</span></span>
            <button className="icon-btn" onClick={signOut} title={L("Log out", "লগআউট")}><Icon name="logout" /></button>
          </div>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <h1>{path === "/menu" ? L("Menu", "মেনু") : page && page !== "denied" ? L(page.en, page.bn) : L("Admin", "অ্যাডমিন")}</h1>
          <a className="btn btn-ghost btn-sm hide-sm" href="https://juktoborno.org" target="_blank" rel="noopener"><Icon name="external" size={16} />{L("Website", "ওয়েবসাইট")}</a>
          <a className="btn btn-ghost btn-sm hide-sm" href={APP} target="_blank" rel="noopener"><Icon name="external" size={16} />{L("Member app", "মেম্বার অ্যাপ")}</a>
        </header>
        {path === "/menu" ? (
          <div className="stack">
            <nav className="menu-nav">{nav}</nav>
            <Card title={L("Display", "প্রদর্শন")}>{settings}</Card>
            <div className="pill-row">
              <a className="btn btn-ghost" href="https://juktoborno.org" target="_blank" rel="noopener">{L("Website", "ওয়েবসাইট")}</a>
              <a className="btn btn-ghost" href={APP} target="_blank" rel="noopener">{L("Member app", "মেম্বার অ্যাপ")}</a>
              <button className="btn btn-danger" onClick={signOut}><Icon name="logout" size={16} />{L("Log out", "লগআউট")}</button>
            </div>
          </div>
        ) : page === "denied" ? <p className="empty">{L("Your role does not include this section.", "এই অংশটি আপনার রোলের মধ্যে নেই।")}</p>
          : page ? page.view() : <p className="empty">{L("Page not found.", "পেজটি পাওয়া যায়নি।")}</p>}
      </div>
      <nav className="tabbar" aria-label="Main">
        {tabs.map((p) => <A key={p.path} to={p.path} className={on(p.path) ? "on" : ""}><Icon name={p.icon} size={22} />{L(p.en, p.bn).split(" ")[0]}</A>)}
        <A to="/menu" className={on("/menu") ? "on" : ""}><Icon name="grid" size={22} />{L("Menu", "মেনু")}</A>
      </nav>
    </div>
  );
}

/* ---------- Overview ---------- */

function Dashboard() {
  const { L } = usePrefs();
  const { profile, has } = useAuth();
  const res = useData(async () => {
    const base = (t: string) => supabase.from(t).select("*", { count: "exact", head: true });
    type Q = ReturnType<typeof base>;
    const count = async (table: string, f: (q: Q) => Q) => { const { count: n } = await f(base(table)); return n ?? 0; };
    const isAdmin = has("admin"), fin = has(...FIN), it = has("it_web_secretary");
    const [pendingRoles, join, vol, msgs, don, due, inv, tasks, fund] = await Promise.all([
      isAdmin ? supabase.from("user_roles").select("user_id,role") : Promise.resolve({ data: [] as { user_id: string; role: string }[] }),
      isAdmin ? count("join_applications", (q) => q.eq("status", "pending")) : 0,
      isAdmin ? count("volunteer_requests", (q) => q.eq("status", "pending")) : 0,
      isAdmin ? count("contact_messages", (q) => q.eq("status", "new")) : 0,
      fin ? count("donations", (q) => q.eq("status", "pending")) : 0,
      fin ? count("due_payments", (q) => q.eq("status", "pending")) : 0,
      fin ? count("fund_invoices", (q) => q.eq("status", "pending")) : 0,
      isAdmin || it ? count("tasks", (q) => q.eq("status", "submitted")) : 0,
      supabase.rpc("get_fund_summary"),
    ]);
    const roles = (pendingRoles.data ?? []) as { user_id: string; role: string }[];
    const users = new Set(roles.map((r) => r.user_id));
    const waiting = Array.from(users).filter((u) => !roles.some((r) => r.user_id === u && r.role !== "pending")).length;
    const members = Array.from(users).filter((u) => roles.some((r) => r.user_id === u && r.role === "principal_member")).length;
    const f = (Array.isArray(fund.data) ? fund.data[0] : fund.data) as { balance: number; received: number; spent: number } | null;
    return { waiting, members, join, vol, msgs, pay: don + due + inv, tasks, fund: f };
  }, []);
  const d = res.data;
  const todo: [number, string, string, string, Role[]][] = d ? [
    [d.waiting, "/members", "New accounts waiting for approval", "অনুমোদনের অপেক্ষায় নতুন অ্যাকাউন্ট", ["admin"]],
    [d.pay, "/finance", "Payments to approve", "অনুমোদনের অপেক্ষায় পেমেন্ট", FIN],
    [d.tasks, "/tasks", "Tasks waiting for review", "রিভিউয়ের অপেক্ষায় টাস্ক", ["it_web_secretary"]],
    [d.join, "/requests", "Join applications", "যোগদানের আবেদন", ["admin"]],
    [d.vol, "/requests", "Volunteer requests", "স্বেচ্ছাসেবকের আবেদন", ["admin"]],
    [d.msgs, "/requests", "New messages from the website", "ওয়েবসাইট থেকে নতুন মেসেজ", ["admin"]],
  ] : [];
  const open = todo.filter(([n, , , , r]) => n > 0 && has(...r));
  const hour = new Date().getHours();
  return (
    <div className="stack">
      <section className="hello">
        <span className="art">{L("যুক্তবর্ণ", "যুক্তবর্ণ")}</span>
        <h1>{hour < 12 ? L("Good morning", "শুভ সকাল") : hour < 17 ? L("Good afternoon", "শুভ দুপুর") : L("Good evening", "শুভ সন্ধ্যা")}, {profile?.full_name?.split(" ").slice(-1)[0] ?? ""}</h1>
        <p className="muted">{res.loading ? L("Checking what needs you…", "কী কী দেখতে হবে দেখছি…") : open.length ? L(`${open.reduce((s, x) => s + x[0], 0)} things need your attention.`, `${open.reduce((s, x) => s + x[0], 0)}টি বিষয় আপনার দেখা দরকার।`) : L("Nothing is waiting for you.", "আপনার জন্য কিছু অপেক্ষায় নেই।")}</p>
      </section>
      {d?.fund && (
        <div className="grid4">
          <div className="stat stat-hero"><span>{L("Fund balance", "ফান্ড ব্যালান্স")}</span><strong>{taka(d.fund.balance)}</strong></div>
          <div className="stat"><span>{L("Received", "মোট প্রাপ্তি")}</span><strong>{taka(d.fund.received)}</strong></div>
          <div className="stat"><span>{L("Spent", "মোট খরচ")}</span><strong>{taka(d.fund.spent)}</strong></div>
          {has("admin") && <div className="stat"><span>{L("Principal members", "প্রিন্সিপাল মেম্বার")}</span><strong>{d.members}</strong></div>}
        </div>
      )}
      {open.length > 0 && (
        <Card title={L("Needs you", "আপনার দেখা দরকার")}>
          <div className="list">
            {open.map(([n, to, en, bn]) => <A key={en} to={to} className="item"><span className="count">{n}</span><span className="item-main"><span className="item-title">{L(en, bn)}</span></span><Icon name="back" className="flip" size={18} /></A>)}
          </div>
        </Card>
      )}
      {has("admin") && <StorageMeter />}
      <Card title={L("Shortcuts", "শর্টকাট")}>
        <div className="shortcuts">
          {PAGES.filter((p) => p.path !== "/" && has(...(p.roles.length ? p.roles : (["admin"] as Role[])))).map((p) => (
            <A key={p.path} to={p.path} className="shortcut"><Icon name={p.icon} size={22} /><span>{L(p.en, p.bn)}</span></A>
          ))}
        </div>
      </Card>
    </div>
  );
}

/* ---------- Storage meter: database, Supabase files, chat files on R2 ---------- */

const MB = 1024 * 1024;
const size = (b: number) => (b >= 1024 * MB ? `${(b / 1024 / MB).toFixed(2)} GB` : `${(b / MB).toFixed(b < 10 * MB ? 1 : 0)} MB`);

function StorageMeter() {
  const { L } = usePrefs();
  const res = useData(async () => {
    const { data, error } = await supabase.rpc("get_storage_usage");
    if (error) throw new Error(error.message);
    const u = (Array.isArray(data) ? data[0] : data) as { db_bytes: number; files_bytes: number; messages: number; chat_files: number };
    let r2: { bytes: number; files: number } | null = null;
    try {
      const t = (await supabase.auth.getSession()).data.session?.access_token;
      const r = await fetch("https://files.juktoborno.org/usage", { headers: { Authorization: `Bearer ${t}` } });
      if (r.ok) r2 = await r.json();
    } catch { /* file server not reachable */ }
    return { u, r2 };
  }, []);
  const rows: [string, string, number, number, string][] = res.data ? [
    [L("Database (messages, members, everything written)", "ডাটাবেস (মেসেজ, সদস্য, সব লেখা)"), "db", Number(res.data.u.db_bytes), 500 * MB, L(`${res.data.u.messages} messages`, `${res.data.u.messages}টি মেসেজ`)],
    [L("Photos on the website and profiles", "ওয়েবসাইট আর প্রোফাইলের ছবি"), "files", Number(res.data.u.files_bytes), 1024 * MB, ""],
    ...(res.data.r2 ? [[L("Chat photos and files (kept 6 months)", "চ্যাটের ছবি ও ফাইল (৬ মাস থাকে)"), "r2", res.data.r2.bytes, 10 * 1024 * MB, L(`${res.data.r2.files} files`, `${res.data.r2.files}টি ফাইল`)] as [string, string, number, number, string]] : []),
  ] : [];
  return (
    <Card title={L("Storage (free plan)", "স্টোরেজ (ফ্রি প্ল্যান)")}>
      {res.loading ? <Loading /> : res.error ? <p className="muted small">{L("Could not read storage use.", "স্টোরেজের হিসাব পড়া যায়নি।")}</p> : (
        <div className="meters">
          {rows.map(([label, k, used, limit, note]) => {
            const pct = Math.min(100, (used / limit) * 100);
            return (
              <div key={k} className={`meter ${pct >= 80 ? "is-high" : ""}`}>
                <div className="meter-top"><span>{label}</span><strong>{size(used)} / {size(limit)}</strong></div>
                <div className="meter-bar" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${Math.max(pct, 0.5)}%` }} /></div>
                <div className="meter-sub">{note}{pct >= 80 && <strong> · {L("Almost full", "প্রায় ভরে গেছে")}</strong>}</div>
              </div>
            );
          })}
          {!res.data?.r2 && <p className="muted small">{L("Chat file storage is not connected yet.", "চ্যাট ফাইলের স্টোরেজ এখনো যুক্ত হয়নি।")}</p>}
        </div>
      )}
    </Card>
  );
}

import type { ReactNode } from "react";
import { A, useAuth, usePath, usePrefs } from "@shared/core";
import { LoginScreen, PendingScreen, ResetPassword } from "@shared/login";
import { Avatar, Loading } from "@shared/ui";
import { Icon } from "@shared/icons";
import logo from "@shared/assets/logo-small.webp";
import { Conversation, Inbox, useUnread } from "./chat";
import { NotificationSettings, usePushSync } from "./notify";
import { Teams } from "./teams";
import { Duties, Fund, Home, Meetings, More, Notices, Notifications, Points, Profile, TaskDetail, Tasks, useUnreadNotifs } from "./pages";

export default function App() {
  const { ready, session, roles } = useAuth();
  const { L } = usePrefs();
  const path = usePath();
  if (path === "/reset") return <ResetPassword />;
  if (!ready) return <Loading />;
  if (!session) return <LoginScreen title={L("Member app", "মেম্বার অ্যাপ")} />;
  if (!roles.length || roles.every((r) => r === "pending")) return <PendingScreen />;
  return <Shell path={path} />;
}

function Shell({ path }: { path: string }) {
  const { L } = usePrefs();
  const { profile } = useAuth();
  const unread = useUnread();
  const notifs = useUnreadNotifs();
  usePushSync();
  const seg = path.split("/").filter(Boolean);

  let title = L("Home", "হোম"), view: ReactNode, back: string | null = null, bare = false;
  switch (seg[0]) {
    case undefined: view = <Home />; break;
    case "chat":
      if (seg[1]) { view = <Conversation id={seg[1]} />; bare = true; }
      else { title = L("Chat", "চ্যাট"); view = <Inbox />; }
      break;
    case "tasks":
      title = L("Tasks", "টাস্ক");
      if (seg[1]) { view = <TaskDetail id={seg[1]} />; back = "/tasks"; } else view = <Tasks />;
      break;
    case "fund": title = L("Fund", "ফান্ড"); view = <Fund />; break;
    case "notices": title = L("Notices", "নোটিস"); view = <Notices />; back = "/more"; break;
    case "meetings": title = L("Meetings", "মিটিং"); view = <Meetings />; back = "/more"; break;
    case "points": title = L("Points", "পয়েন্ট"); view = <Points />; back = "/more"; break;
    case "duties": title = L("My duties", "আমার দায়িত্ব"); view = <Duties />; back = "/more"; break;
    case "teams": title = L("Teams", "দলসমূহ"); view = <Teams />; back = "/more"; break;
    case "notifications": title = L("Notifications", "নোটিফিকেশন"); view = <Notifications />; back = "/more"; break;
    case "notification-settings": title = L("Notification settings", "নোটিফিকেশন সেটিং"); view = <NotificationSettings />; back = "/more"; break;
    case "profile": title = L("My profile", "আমার প্রোফাইল"); view = <Profile />; back = "/more"; break;
    case "more": title = L("More", "আরও"); view = <More />; break;
    default: view = <p className="empty">{L("Page not found.", "পেজটি পাওয়া যায়নি।")}</p>;
  }

  const tabs: [string, string, string, number?][] = [
    ["/", "home", L("Home", "হোম")],
    ["/chat", "chat", L("Chat", "চ্যাট"), unread],
    ["/tasks", "tasks", L("Tasks", "টাস্ক")],
    ["/fund", "wallet", L("Fund", "ফান্ড")],
    ["/more", "grid", L("More", "আরও"), notifs],
  ];
  const sideExtra: [string, string, string, number?][] = [
    ["/notices", "megaphone", L("Notices", "নোটিস")],
    ["/meetings", "calendar", L("Meetings", "মিটিং")],
    ["/points", "trophy", L("Points", "পয়েন্ট")],
    ["/duties", "list", L("My duties", "আমার দায়িত্ব")],
    ["/teams", "group", L("Teams", "দলসমূহ")],
    ["/notifications", "bell", L("Notifications", "নোটিফিকেশন"), notifs],
  ];
  const on = (to: string) => (to === "/" ? path === "/" : path === to || path.startsWith(to + "/"));

  return (
    <div className="shell">
      <aside className="side">
        <A to="/" className="side-logo"><img src={logo} alt="" /><span><strong>Jukto Borno</strong><small>{L("Member app", "মেম্বার অ্যাপ")}</small></span></A>
        <nav>
          {tabs.slice(0, 4).map(([to, ic, l, n]) => <A key={to} to={to} className={on(to) ? "on" : ""}><Icon name={ic} />{l}{!!n && <span className="dot">{n}</span>}</A>)}
          <span className="side-sep">{L("Organization", "সংগঠন")}</span>
          {sideExtra.map(([to, ic, l, n]) => <A key={to} to={to} className={on(to) ? "on" : ""}><Icon name={ic} />{l}{!!n && <span className="dot">{n}</span>}</A>)}
        </nav>
        <A to="/more" className="side-user"><Avatar name={profile?.full_name ?? ""} src={profile?.avatar_url} size={36} /><span className="item-main"><span className="item-title">{profile?.full_name}</span><span className="item-sub">{L("Settings", "সেটিংস")}</span></span></A>
      </aside>
      <div className="main">
        {!bare && (
          <header className="topbar">
            {back && <A to={back} className="icon-btn" title={L("Back", "ফিরে যান")}><Icon name="back" /></A>}
            <h1>{title}</h1>
            <A to="/notifications" className="icon-btn notif-btn" title={L("Notifications", "নোটিফিকেশন")}><Icon name="bell" />{notifs > 0 && <span className="dot">{notifs}</span>}</A>
          </header>
        )}
        {view}
      </div>
      <nav className="tabbar" aria-label="Main">
        {tabs.map(([to, ic, l, n]) => <A key={to} to={to} className={on(to) ? "on" : ""}><Icon name={ic} size={22} />{l}{!!n && <span className="dot">{n}</span>}</A>)}
      </nav>
    </div>
  );
}

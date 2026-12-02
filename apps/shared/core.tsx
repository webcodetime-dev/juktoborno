import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import type { Lang } from "./types";

/* ---------- Preferences: theme + language ---------- */

export type ThemePref = "system" | "light" | "dark";
interface Prefs { theme: ThemePref; lang: Lang; setTheme: (t: ThemePref) => void; setLang: (l: Lang) => void; L: (en: string, bn: string) => string }
const PrefsCtx = createContext<Prefs | null>(null);

const read = (k: string, d: string) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemePref>(() => read("jb-theme", "system") as ThemePref);
  const [lang, setLangState] = useState<Lang>(() => (read("jb-lang", "en") === "bn" ? "bn" : "en"));
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const t = theme === "system" ? (mq.matches ? "dark" : "light") : theme;
      document.documentElement.dataset.theme = t;
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "dark" ? "#0b0b0a" : "#f5f4f0");
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme]);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const value = useMemo<Prefs>(() => ({
    theme, lang,
    setTheme: (t) => { setThemeState(t); write("jb-theme", t); },
    setLang: (l) => { setLangState(l); write("jb-lang", l); },
    L: (en, bn) => (lang === "bn" ? bn : en),
  }), [theme, lang]);
  return <PrefsCtx.Provider value={value}>{children}</PrefsCtx.Provider>;
}
export function usePrefs() {
  const c = useContext(PrefsCtx);
  if (!c) throw new Error("PrefsProvider missing");
  return c;
}

/* ---------- Auth: session, profile, roles ---------- */

export interface Profile {
  id: string; email: string; full_name: string; slug: string | null; position: string; bio: string; phone: string;
  public_email: string; address: string; blood_group: string; avatar_url: string | null; landscape_image: string | null;
  facebook_url: string; instagram_url: string; whatsapp_url: string; member_id: string | null; membership_date: string | null;
  profile_public: boolean; show_phone: boolean; bn: Record<string, unknown>;
}
export type Role = "admin" | "principal_member" | "exclusive_member" | "general_member" | "pending" | "finance_secretary" | "deputy_finance_secretary" | "writer" | "dos" | "it_web_secretary";

interface Auth {
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
  roles: Role[];
  has: (...r: Role[]) => boolean;
  isStaff: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}
const AuthCtx = createContext<Auth | null>(null);
const STAFF: Role[] = ["admin", "principal_member", "finance_secretary", "deputy_finance_secretary", "writer", "dos", "it_web_secretary"];

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);

  const load = useCallback(async (s: Session | null) => {
    setSession(s);
    if (!s) { setProfile(null); setRoles([]); setReady(true); return; }
    const [p, r] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", s.user.id).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", s.user.id),
    ]);
    setProfile((p.data as Profile) ?? null);
    setRoles(((r.data ?? []) as { role: Role }[]).map((x) => x.role));
    setReady(true);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => load(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((evt, s) => {
      if (evt === "SIGNED_IN" || evt === "SIGNED_OUT" || evt === "USER_UPDATED") void load(s);
      else setSession(s);
    });
    return () => sub.subscription.unsubscribe();
  }, [load]);

  const value = useMemo<Auth>(() => ({
    ready, session, profile, roles,
    has: (...r) => roles.includes("admin") || r.some((x) => roles.includes(x)),
    isStaff: roles.some((r) => STAFF.includes(r)),
    refresh: () => load(session),
    signOut: async () => { await supabase.auth.signOut(); },
  }), [ready, session, profile, roles, load]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
export function useAuth() {
  const c = useContext(AuthCtx);
  if (!c) throw new Error("AuthProvider missing");
  return c;
}

/* ---------- Router: real paths, history API ---------- */

const NAV = "jb:nav";
export function navigate(path: string, replace = false) {
  if (replace) history.replaceState(null, "", path); else history.pushState(null, "", path);
  window.dispatchEvent(new Event(NAV));
}
export function usePath() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const on = () => setPath(location.pathname);
    window.addEventListener("popstate", on);
    window.addEventListener(NAV, on);
    return () => { window.removeEventListener("popstate", on); window.removeEventListener(NAV, on); };
  }, []);
  return path;
}
export function A({ to, className, children, onClick, title }: { to: string; className?: string; children: ReactNode; onClick?: () => void; title?: string }) {
  return (
    <a href={to} className={className} title={title} aria-current={location.pathname === to ? "page" : undefined}
      onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); onClick?.(); navigate(to); }}>
      {children}
    </a>
  );
}

/* ---------- Data hook ---------- */

export function useData<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    fn().then((data) => alive && setState({ data, error: null, loading: false }), (e: Error) => alive && setState({ data: null, error: e.message, loading: false }));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}

/* ---------- Toasts ---------- */

const ToastCtx = createContext<(msg: string, kind?: "ok" | "bad") => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; msg: string; kind: string }[]>([]);
  const push = useCallback((msg: string, kind: "ok" | "bad" = "ok") => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, msg, kind }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 3200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">{items.map((t) => <div key={t.id} className={`toast toast-${t.kind}`}>{t.msg}</div>)}</div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

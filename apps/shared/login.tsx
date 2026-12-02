import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "./supabase";
import { useAuth, usePrefs } from "./core";
import { Field } from "./ui";
import logo from "./assets/logo-full.webp";
import logoSmall from "./assets/logo-small.webp";

/** True once Google sign-in is switched on for the project (Supabase › Authentication › Providers › Google). */
export function useGoogleEnabled() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const url = import.meta.env.VITE_SUPABASE_URL as string, key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;
    fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } }).then((r) => r.json()).then((s) => setOn(!!s?.external?.google)).catch(() => {});
  }, []);
  return on;
}

/** Error text Supabase puts in the address after a failed Google sign-in, if any (and clears it from the address bar). */
function oauthError() {
  const h = new URLSearchParams(location.hash.slice(1)), q = new URLSearchParams(location.search);
  const e = h.get("error_description") || q.get("error_description");
  if (e) history.replaceState(null, "", location.pathname);
  return e;
}

export function GoogleButton({ label, redirectTo }: { label: string; redirectTo?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className="btn btn-google btn-block" disabled={busy} onClick={async () => {
      setBusy(true);
      const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: redirectTo ?? location.origin + "/", queryParams: { prompt: "select_account" } } });
      if (error) setBusy(false);
    }}>
      <GoogleG />{label}
    </button>
  );
}

function GoogleG() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export function LoginScreen({ title }: { title: string }) {
  const { L, lang, setLang } = usePrefs();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(() => { const e = oauthError(); return e ? { ok: false, text: e } : null; });
  const google = useGoogleEnabled();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setMsg({ ok: false, text: L("Email or password is incorrect.", "ইমেইল বা পাসওয়ার্ড ভুল।") });
    setBusy(false);
  };
  const reset = async () => {
    if (!email) { setMsg({ ok: false, text: L("Type your email first.", "আগে ইমেইল লিখুন।") }); return; }
    await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin + "/reset" });
    setMsg({ ok: true, text: L("If this email has an account, a reset link is on its way.", "এই ইমেইলে অ্যাকাউন্ট থাকলে রিসেট লিংক পাঠানো হয়েছে।") });
  };

  return (
    <main className="auth">
      <div className="auth-art" aria-hidden="true"><img src={logo} alt="" /></div>
      <form className="auth-card" onSubmit={submit}>
        <img className="auth-logo" src={logoSmall} alt="" />
        <div className="auth-top">
          <h1>{title}</h1>
          <button type="button" className="chip" onClick={() => setLang(lang === "en" ? "bn" : "en")}>{lang === "en" ? "বাংলা" : "English"}</button>
        </div>
        <p className="muted">{L("Log in with the account you made on juktoborno.org.", "juktoborno.org-এ খোলা অ্যাকাউন্ট দিয়ে লগইন করুন।")}</p>
        {google && <><GoogleButton label={L("Continue with Google", "Google দিয়ে চালিয়ে যান")} /><div className="or"><span>{L("or with email", "অথবা ইমেইল দিয়ে")}</span></div></>}
        <Field label={L("Email", "ইমেইল")}><input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label={L("Password", "পাসওয়ার্ড")}><input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <button className="btn btn-gold btn-block" disabled={busy}>{busy ? L("Logging in…", "লগইন হচ্ছে…") : L("Log in", "লগইন")}</button>
        {msg && <p className={`note ${msg.ok ? "note-good" : "note-bad"}`} role="status">{msg.text}</p>}
        <div className="auth-links">
          <button type="button" className="linkbtn" onClick={reset}>{L("Forgot password?", "পাসওয়ার্ড ভুলে গেছেন?")}</button>
          <a href="https://juktoborno.org/login" className="linkbtn">{L("Create an account", "অ্যাকাউন্ট খুলুন")}</a>
        </div>
      </form>
    </main>
  );
}

export function ResetPassword() {
  const { L } = usePrefs();
  const [pw, setPw] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.auth.updateUser({ password: pw });
    setDone(error ? error.message : L("Password changed.", "পাসওয়ার্ড বদলানো হয়েছে।"));
  };
  return (
    <main className="auth">
      <form className="auth-card" onSubmit={submit}>
        <h1>{L("Set a new password", "নতুন পাসওয়ার্ড দিন")}</h1>
        <Field label={L("New password", "নতুন পাসওয়ার্ড")}><input type="password" minLength={8} required value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></Field>
        <button className="btn btn-gold btn-block">{L("Save password", "পাসওয়ার্ড সেভ করুন")}</button>
        {done && <p className="note" role="status">{done} <a href="/">{L("Continue", "এগিয়ে যান")}</a></p>}
      </form>
    </main>
  );
}

export function PendingScreen({ text }: { text?: string }) {
  const { L } = usePrefs();
  const { profile, signOut } = useAuth();
  return (
    <main className="auth">
      <div className="auth-card">
        <h1>{L("Waiting for approval", "অনুমোদনের অপেক্ষায়")}</h1>
        <p>{text ?? L(`Hi ${profile?.full_name || ""}, an admin needs to approve your membership before you can use the app.`, `${profile?.full_name || ""}, অ্যাপ ব্যবহারের আগে একজন অ্যাডমিনকে আপনার সদস্যপদ অনুমোদন করতে হবে।`)}</p>
        <button className="btn btn-ghost" onClick={signOut}>{L("Log out", "লগআউট")}</button>
      </div>
    </main>
  );
}

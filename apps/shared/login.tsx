import { useState, type FormEvent } from "react";
import { supabase } from "./supabase";
import { useAuth, usePrefs } from "./core";
import { Field } from "./ui";
import logo from "./assets/logo-full.webp";
import logoSmall from "./assets/logo-small.webp";

export function LoginScreen({ title }: { title: string }) {
  const { L, lang, setLang } = usePrefs();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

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

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Cropper, { type Area, type Point } from "react-easy-crop";
import { supabase } from "./lib/supabase";
import { useI18n } from "./i18n";
import { toBnDigits } from "./lib/format";
import logoSmall from "./assets/logo-small.webp";
import "./invite.css";

/* New principal member form, opened from a private link made in the admin panel:
   juktoborno.org/invite/<token>. Photos are cropped here, uploaded into the link's own folder,
   and the form goes to the `member-invite` edge function, which makes the member-app login. */

const SB_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SB_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

type Kind = "cover" | "avatar";
type Mode = "online" | "offline" | "both";
interface Form {
  full_name: string; full_name_bn: string; date_of_birth: string; blood_group: string; phone: string; address: string;
  facebook_url: string; instagram_url: string; active_mode: Mode | ""; email: string;
  avatar_url: string; landscape_image: string; followed_facebook: boolean; followed_instagram: boolean; agreed_rules: boolean;
}
const EMPTY: Form = {
  full_name: "", full_name_bn: "", date_of_birth: "", blood_group: "", phone: "", address: "", facebook_url: "", instagram_url: "",
  active_mode: "", email: "", avatar_url: "", landscape_image: "", followed_facebook: false, followed_instagram: false, agreed_rules: false,
};
interface Invite { state: "open" | "submitted" | "expired" | "closed"; label: string; position: string; position_bn: string }

const SHAPE: Record<Kind, { aspect: number; w: number; field: "landscape_image" | "avatar_url" }> = {
  cover: { aspect: 2, w: 1600, field: "landscape_image" },
  avatar: { aspect: 3 / 4, w: 900, field: "avatar_url" },
};
const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const STEP_OF: Record<string, number> = {
  avatar: 0, cover: 0, name: 1, dob: 1, blood: 1, phone: 1, address: 1, facebook: 1, instagram: 1, active: 1,
  email: 2, email_taken: 2, password: 2, password2: 2, account: 2, follow: 3, rules: 3,
};

/* ---------- small helpers ---------- */
const digits = (s: string) => s.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d))).replace(/\D/g, "");
function cleanPhone(s: string) {
  let d = digits(s);
  if (/^8801[3-9]\d{8}$/.test(d)) d = d.slice(2);
  return d;
}
function cleanFacebook(s: string) {
  const v = s.trim();
  if (!v) return "";
  if (/^@?[A-Za-z0-9.]{3,}$/.test(v) && !v.includes("facebook")) return `https://www.facebook.com/${v.replace(/^@/, "")}`;
  const u = v.replace(/^(https?:\/\/)?/i, "https://").replace(/^https:\/\/(m\.|mobile\.|web\.)?(facebook|fb)\.com/i, "https://www.facebook.com");
  return u;
}
function cleanInstagram(s: string) {
  const v = s.trim();
  if (!v) return "";
  if (/^@?[A-Za-z0-9._]{1,30}$/.test(v) && !v.includes("instagram")) return `https://www.instagram.com/${v.replace(/^@/, "")}`;
  return v.replace(/^(https?:\/\/)?(www\.)?instagram\.com/i, "https://www.instagram.com");
}
const isFacebook = (u: string) => /^https:\/\/([a-z0-9-]+\.)?(facebook\.com|fb\.com)\/\S+$/i.test(u);
const isInstagram = (u: string) => /^https:\/\/(www\.)?instagram\.com\/\S+$/i.test(u);
const isGmail = (e: string) => /^[a-z0-9._%+-]+@(gmail|googlemail)\.com$/i.test(e.trim());
function ageOf(iso: string) {
  const d = new Date(iso + "T00:00:00");
  if (isNaN(+d)) return -1;
  const n = new Date();
  let a = n.getFullYear() - d.getFullYear();
  if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--;
  return a;
}
function strength(p: string) {
  if (!p) return 0;
  let s = p.length >= 8 ? 1 : 0;
  if (p.length >= 12) s++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
  if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) s++;
  return Math.min(Math.max(s, p.length >= 8 ? 1 : 0), 4);
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error("decode"));
    i.src = src;
  });
}
async function cropToBlob(src: string, area: Area, rotation: number, kind: Kind) {
  const img = await loadImage(src);
  const { aspect, w } = SHAPE[kind];
  const outW = Math.round(Math.min(w, area.width)), outH = Math.round(outW / aspect);
  const rad = (rotation * Math.PI) / 180;
  const sin = Math.abs(Math.sin(rad)), cos = Math.abs(Math.cos(rad));
  const bw = img.naturalWidth * cos + img.naturalHeight * sin, bh = img.naturalWidth * sin + img.naturalHeight * cos;
  const c = document.createElement("canvas");
  c.width = outW; c.height = outH;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, outW, outH);
  ctx.scale(outW / area.width, outH / area.height);
  ctx.translate(-area.x, -area.y);
  ctx.translate(bw / 2, bh / 2);
  ctx.rotate(rad);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  const as = (type: string, q: number) => new Promise<Blob | null>((r) => c.toBlob(r, type, q));
  const webp = await as("image/webp", 0.86);
  if (webp && webp.type === "image/webp") return webp;
  const jpg = await as("image/jpeg", 0.88);
  if (!jpg) throw new Error("encode");
  return jpg;
}

/* ---------- the page ---------- */
export default function InvitePage({ token }: { token: string }) {
  const { lang, setLang, settings } = useI18n();
  const L = (en: string, bn: string) => (lang === "bn" ? bn : en);
  const n = (v: string | number) => (lang === "bn" ? toBnDigits(v) : String(v));
  const draftKey = `jb-invite-${token}`;

  const [invite, setInvite] = useState<Invite | null | "missing" | "error">(null);
  const [f, setF] = useState<Form>(() => {
    try { const s = localStorage.getItem(draftKey); if (s) return { ...EMPTY, ...JSON.parse(s).f }; } catch { /* no draft */ }
    return EMPTY;
  });
  const [step, setStep] = useState(() => {
    try { const s = localStorage.getItem(draftKey); if (s) return Math.min(3, Number(JSON.parse(s).step) || 0); } catch { /* no draft */ }
    return 0;
  });
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<"created" | "existing" | null>(null);
  const [failed, setFailed] = useState("");
  const [crop, setCrop] = useState<{ kind: Kind; src: string } | null>(null);
  const [originals, setOriginals] = useState<Partial<Record<Kind, string>>>({});
  const [uploading, setUploading] = useState<Kind | null>(null);
  const [opened, setOpened] = useState({ fb: false, ig: false });
  const formTop = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const pickKind = useRef<Kind>("avatar");

  const set = (p: Partial<Form>) => { setF((o) => ({ ...o, ...p })); setErrs((e) => { const c = { ...e }; for (const k of Object.keys(p)) delete c[FIELD_ERR[k] ?? k]; if ("email" in p) { delete c.email_taken; delete c.account; } return c; }); };

  useEffect(() => {
    const m = document.createElement("meta");
    m.name = "robots"; m.content = "noindex,nofollow";
    document.head.appendChild(m);
    document.title = "Join Jukto Borno · যুক্তবর্ণ সংঘ";
    return () => m.remove();
  }, []);

  useEffect(() => {
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) { setInvite("missing"); return; }
    supabase.rpc("get_member_invite", { _token: token }).then(({ data, error }) => {
      if (error) setInvite("error");
      else if (!data?.length) setInvite("missing");
      else setInvite(data[0] as Invite);
    });
  }, [token]);

  useEffect(() => {
    if (done) return;
    try { localStorage.setItem(draftKey, JSON.stringify({ f, step })); } catch { /* storage full */ }
  }, [f, step, done, draftKey]);

  /* ---- photos ---- */
  const choose = (kind: Kind) => { pickKind.current = kind; picker.current?.click(); };
  const onPicked = async (file: File | undefined) => {
    if (!file) return;
    const kind = pickKind.current;
    const src = URL.createObjectURL(file);
    try {
      await loadImage(src);
      setOriginals((o) => ({ ...o, [kind]: src }));
      setCrop({ kind, src });
    } catch {
      URL.revokeObjectURL(src);
      setErrs((e) => ({ ...e, [kind]: L("This photo could not be opened. Please choose a JPG or PNG photo.", "এই ছবিটা খোলা যাচ্ছে না। JPG বা PNG ছবি দিন।") }));
    }
  };
  const [local, setLocal] = useState<Partial<Record<Kind, string>>>({});
  const saveCrop = async (kind: Kind, src: string, area: Area, rotation: number) => {
    setCrop(null);
    setUploading(kind);
    try {
      const blob = await cropToBlob(src, area, rotation, kind);
      setLocal((o) => ({ ...o, [kind]: URL.createObjectURL(blob) }));
      const ext = blob.type === "image/webp" ? "webp" : "jpg";
      const path = `${token}/${kind}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await supabase.storage.from("applications").upload(path, blob, { contentType: blob.type, upsert: false, cacheControl: "31536000" });
      if (error) throw error;
      const url = supabase.storage.from("applications").getPublicUrl(path).data.publicUrl;
      set({ [SHAPE[kind].field]: url } as Partial<Form>);
    } catch {
      setLocal((o) => ({ ...o, [kind]: undefined }));
      setErrs((e) => ({ ...e, [kind]: L("Upload failed. Check your internet and try again.", "আপলোড হয়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।") }));
    }
    setUploading(null);
  };
  const coverSrc = local.cover || f.landscape_image;
  const avatarSrc = local.avatar || f.avatar_url;

  /* ---- checks ---- */
  const check = (s: number): Record<string, string> => {
    const e: Record<string, string> = {};
    if (s === 0) {
      if (!f.landscape_image) e.cover = L("Add a cover photo.", "একটা কভার ছবি দিন।");
      if (!f.avatar_url) e.avatar = L("Add your profile photo.", "আপনার প্রোফাইল ছবি দিন।");
    }
    if (s === 1) {
      if (f.full_name.trim().length < 2) e.name = L("Write your full name.", "আপনার পুরো নাম লিখুন।");
      const a = ageOf(f.date_of_birth);
      if (!f.date_of_birth) e.dob = L("Pick your date of birth.", "জন্ম তারিখ দিন।");
      else if (a < 8 || a > 90) e.dob = L("This date does not look right.", "তারিখটা ঠিক মনে হচ্ছে না।");
      if (!f.blood_group) e.blood = L("Pick your blood group.", "রক্তের গ্রুপ বেছে নিন।");
      if (!/^01[3-9]\d{8}$/.test(cleanPhone(f.phone))) e.phone = L("Write an 11-digit mobile number, like 01712345678.", "১১ সংখ্যার মোবাইল নাম্বার লিখুন, যেমন 01712345678।");
      if (f.address.trim().length < 5) e.address = L("Write your full address.", "পুরো ঠিকানা লিখুন।");
      if (!isFacebook(cleanFacebook(f.facebook_url))) e.facebook = L("Paste the link to your Facebook profile.", "আপনার ফেসবুক প্রোফাইলের লিংক দিন।");
      if (f.instagram_url.trim() && !isInstagram(cleanInstagram(f.instagram_url))) e.instagram = L("This is not an Instagram link.", "এটা ইনস্টাগ্রামের লিংক নয়।");
      if (!f.active_mode) e.active = L("Pick where you will mostly be active.", "কোথায় বেশি সক্রিয় থাকবেন বেছে নিন।");
    }
    if (s === 2) {
      if (!isGmail(f.email)) e.email = L("Write a Gmail address, like name@gmail.com.", "একটা Gmail ঠিকানা লিখুন, যেমন name@gmail.com।");
      if (pw.length < 8) e.password = L("Use at least 8 characters.", "অন্তত ৮ অক্ষরের পাসওয়ার্ড দিন।");
      else if (pw !== pw2) e.password2 = L("The two passwords do not match.", "দুটো পাসওয়ার্ড মিলছে না।");
    }
    if (s === 3) {
      if (!f.followed_facebook || !f.followed_instagram) e.follow = L("Follow both pages and tick them.", "দুটো পেইজ ফলো করে টিক দিন।");
      if (!f.agreed_rules) e.rules = L("Tick to agree to the rules.", "নিয়মগুলো মেনে চলবেন, টিক দিন।");
    }
    return e;
  };
  const go = (to: number) => {
    setStep(to);
    requestAnimationFrame(() => formTop.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }));
  };
  const next = () => {
    const e = check(step);
    setErrs(e);
    if (Object.keys(e).length) { focusFirstError(); return; }
    if (step < 3) go(step + 1); else submit();
  };

  const submit = async () => {
    for (let s = 0; s < 3; s++) { const e = check(s); if (Object.keys(e).length) { setErrs(e); go(s); return; } }
    setBusy(true); setFailed("");
    const data = {
      ...f,
      full_name: f.full_name.trim(), full_name_bn: f.full_name_bn.trim(), address: f.address.trim(),
      phone: cleanPhone(f.phone), facebook_url: cleanFacebook(f.facebook_url), instagram_url: cleanInstagram(f.instagram_url),
      email: f.email.trim().toLowerCase(),
    };
    try {
      const r = await fetch(`${SB_URL}/functions/v1/member-invite`, {
        method: "POST", headers: { "Content-Type": "application/json", apikey: SB_KEY },
        body: JSON.stringify({ token, data, password: pw }),
      });
      const out = await r.json().catch(() => ({}));
      if (r.ok && out.ok) {
        setDone(out.account === "existing" ? "existing" : "created");
        try { localStorage.removeItem(draftKey); } catch { /* fine */ }
        window.scrollTo({ top: 0 });
      } else {
        const code = String(out.error ?? "");
        const msg = SERVER_ERR(code, L);
        if (code in STEP_OF) { setErrs({ [code]: msg }); go(STEP_OF[code]); }
        else setFailed(msg);
      }
    } catch {
      setFailed(L("Could not send. Check your internet and press Submit again.", "পাঠানো যায়নি। ইন্টারনেট দেখে আবার জমা দিন চাপুন।"));
    }
    setBusy(false);
  };

  /* ---- screens ---- */
  const top = (
    <header className="iv-top">
      <a href="/" className="iv-brand"><img src={logoSmall} alt="" width={36} height={36} /><span>Jukto Borno <small lang="bn">যুক্তবর্ণ সংঘ</small></span></a>
      <button type="button" className="iv-lang" onClick={() => setLang(lang === "bn" ? "en" : "bn")}>{lang === "bn" ? "English" : "বাংলা"}</button>
    </header>
  );

  if (invite === null) return <div className="iv">{top}<div className="iv-center"><span className="iv-spin" aria-label={L("Loading", "লোড হচ্ছে")} /></div></div>;
  if (invite === "missing" || invite === "error" || invite.state !== "open") {
    const st = typeof invite === "string" ? invite : invite.state;
    const [h, p] =
      st === "submitted" ? [L("This form is already submitted", "এই ফর্মটা জমা হয়ে গেছে"), L("Our team will verify your details and send you the details on WhatsApp.", "আমাদের টিম আপনার তথ্য ভেরিফাই করে WhatsApp-এ Details পাঠাবে।")]
      : st === "expired" ? [L("This link has expired", "লিংকের মেয়াদ শেষ"), L("Ask the person who sent it for a new link.", "যিনি লিংক পাঠিয়েছেন তাঁর কাছে নতুন লিংক চেয়ে নিন।")]
      : st === "error" ? [L("Could not open the form", "ফর্মটা খোলা যাচ্ছে না"), L("Check your internet and reload this page.", "ইন্টারনেট দেখে পেজটা আবার লোড করুন।")]
      : [L("This link does not work", "লিংকটা কাজ করছে না"), L("It may be closed or copied wrongly. Ask the person who sent it for the full link.", "লিংকটা বন্ধ হতে পারে বা ভুলভাবে কপি হয়েছে। যিনি পাঠিয়েছেন তাঁর কাছে পুরো লিংকটা চেয়ে নিন।")];
    return <div className="iv">{top}<div className="iv-center iv-msg"><div><h1>{h}</h1><p>{p}</p></div></div></div>;
  }

  if (done) {
    return (
      <div className="iv">
        {top}
        <main className="iv-done">
          <div className="iv-done-card">
            <div className="iv-done-mark" aria-hidden="true"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24" /><path d="M15 27l7 7 15-16" /></svg></div>
            {avatarSrc && <img className="iv-done-av" src={avatarSrc} alt="" />}
            <h1>{L("Your details are submitted", "আপনার তথ্য সাবমিট হয়েছে")}</h1>
            <p className="iv-done-lead">{L("Our team will verify your details soon, and then the details will be sent to you on WhatsApp.", "আমাদের টিম শীঘ্রই আপনার তথ্য ভেরিফাই করবে, তারপর আপনাকে WhatsApp-এ Details পাঠানো হবে।")}</p>
            <p className="iv-done-note">{done === "existing"
              ? L(`${f.email} already had an account. After approval, log in to the member app with it as before.`, `${f.email} দিয়ে আগে থেকেই একটা অ্যাকাউন্ট আছে। অনুমোদনের পর আগের মতোই সেটা দিয়ে মেম্বার অ্যাপে লগইন করবেন।`)
              : L(`After approval, log in to the member app with ${f.email} and the password you chose.`, `অনুমোদনের পর ${f.email} আর আপনার দেওয়া পাসওয়ার্ড দিয়ে মেম্বার অ্যাপে লগইন করবেন।`)}</p>
          </div>
        </main>
      </div>
    );
  }

  const position = lang === "bn" ? invite.position_bn || invite.position : invite.position || invite.position_bn;
  const name = (lang === "bn" && f.full_name_bn.trim()) || f.full_name.trim();
  const steps: [string, string][] = [[L("Photos", "ছবি"), "photos"], [L("About you", "আপনার তথ্য"), "about"], [L("Login", "লগইন"), "login"], [L("Follow & rules", "ফলো ও নিয়ম"), "rules"]];
  const age = ageOf(f.date_of_birth);
  const st = strength(pw);
  const maxDob = new Date(Date.now() - 8 * 365.25 * 864e5).toISOString().slice(0, 10);

  return (
    <div className="iv">
      {top}
      <input ref={picker} type="file" accept="image/*" hidden onChange={(e) => { onPicked(e.target.files?.[0]); e.target.value = ""; }} />
      <section className={`iv-hello ${step > 0 ? "is-later" : ""}`}>
        <h1><span lang="bn" className="iv-art">স্বাগতম</span>{invite.label && <span className="iv-who">{invite.label}</span>}</h1>
        <a className="iv-guide" href={`/guide?i=${token}`}>{L("New to Jukto Borno? Read the 3-minute guide first", "আগে ৩ মিনিটের গাইডটা পড়ে নিন: আমরা কী করি, আপনার কাজ, নিয়ম")}</a>
        <p>{L("Fill in these details to join the Jukto Borno family as a principal member. It takes about five minutes, and what you type is kept on this phone until you submit.", "প্রিন্সিপাল মেম্বার হিসেবে যুক্তবর্ণ পরিবারে যুক্ত হতে এই তথ্যগুলো দিন। মোটামুটি পাঁচ মিনিট লাগবে। জমা দেওয়ার আগ পর্যন্ত যা লিখবেন তা এই ফোনেই থেকে যাবে।")}</p>
      </section>

      <div className="iv-layout">
        {/* live profile card: tap the cover or the photo to change it */}
        <aside className={`iv-card ${step > 0 ? "is-compact" : ""}`} aria-label={L("Your profile card", "আপনার প্রোফাইল কার্ড")}>
          <button type="button" className={`iv-cover ${coverSrc ? "has" : ""} ${errs.cover ? "bad" : ""}`} onClick={() => coverSrc && originals.cover ? setCrop({ kind: "cover", src: originals.cover }) : choose("cover")}
            style={coverSrc ? { backgroundImage: `url(${coverSrc})` } : undefined} aria-label={L("Cover photo", "কভার ছবি")}>
            {!coverSrc && <span className="iv-add"><CameraIcon />{L("Add cover photo", "কভার ছবি দিন")}</span>}
            {uploading === "cover" && <span className="iv-busy"><span className="iv-spin" /></span>}
          </button>
          <button type="button" className={`iv-av ${avatarSrc ? "has" : ""} ${errs.avatar ? "bad" : ""}`} onClick={() => avatarSrc && originals.avatar ? setCrop({ kind: "avatar", src: originals.avatar }) : choose("avatar")} aria-label={L("Profile photo", "প্রোফাইল ছবি")}>
            {avatarSrc ? <img src={avatarSrc} alt="" /> : <span className="iv-add"><CameraIcon /><small>{L("Photo", "ছবি")}</small></span>}
            {uploading === "avatar" && <span className="iv-busy"><span className="iv-spin" /></span>}
          </button>
          <div className="iv-card-id">
            <strong className={name ? "" : "iv-ph"}>{name || L("Your name", "আপনার নাম")}</strong>
            <span>{position || L("Principal member", "প্রিন্সিপাল মেম্বার")}</span>
          </div>
        </aside>

        <div className="iv-form" ref={formTop}>
          <ol className="iv-steps" aria-label={L("Steps", "ধাপ")}>
            {steps.map(([label], i) => (
              <li key={i} className={i === step ? "on" : i < step ? "past" : ""} aria-current={i === step ? "step" : undefined}>
                <button type="button" disabled={i > step} onClick={() => i < step && go(i)}><span><b>{n(i + 1)}</b>{label}</span></button>
              </li>
            ))}
          </ol>

          {step === 0 && (
            <div className="iv-panel">
              <h2>{L("Your photos", "আপনার ছবি")}</h2>
              <p className="iv-sub">{L("These show on your profile on juktoborno.org and on your member card.", "এগুলো juktoborno.org-এ আপনার প্রোফাইলে আর মেম্বার কার্ডে দেখা যাবে।")}</p>
              <PhotoRow title={L("Cover photo", "কভার ছবি")} hint={L("A wide photo: a place, an event or anything you like.", "চওড়া একটা ছবি: কোনো জায়গা, প্রোগ্রাম বা আপনার পছন্দের কিছু।")}
                src={coverSrc} wide busy={uploading === "cover"} err={errs.cover} L={L}
                onPick={() => choose("cover")} onAdjust={originals.cover ? () => setCrop({ kind: "cover", src: originals.cover! }) : undefined} />
              <PhotoRow title={L("Profile photo", "প্রোফাইল ছবি")} hint={L("A clear photo of you from the front, face in the middle.", "সামনে থেকে তোলা আপনার পরিষ্কার ছবি, মুখটা মাঝখানে।")}
                src={avatarSrc} busy={uploading === "avatar"} err={errs.avatar} L={L}
                onPick={() => choose("avatar")} onAdjust={originals.avatar ? () => setCrop({ kind: "avatar", src: originals.avatar! }) : undefined} />
            </div>
          )}

          {step === 1 && (
            <div className="iv-panel">
              <h2>{L("About you", "আপনার তথ্য")}</h2>
              <Q id="name" label={L("Name", "নাম")} err={errs.name}>
                <input id="iv-name" autoComplete="name" value={f.full_name} onChange={(e) => set({ full_name: e.target.value })} placeholder={L("Full name in English", "ইংরেজিতে পুরো নাম")} />
              </Q>
              <Q id="name_bn" label={L("Name in Bangla", "বাংলায় নাম")} hint={L("Optional. Shown when the website is in Bangla.", "ঐচ্ছিক। ওয়েবসাইট বাংলায় থাকলে এটা দেখাবে।")}>
                <input id="iv-name_bn" lang="bn" value={f.full_name_bn} onChange={(e) => set({ full_name_bn: e.target.value })} placeholder="যেমন: মোহাম্মদ ইমরান" />
              </Q>
              <div className="iv-two">
                <Q id="dob" label={L("Date of birth", "জন্ম তারিখ")} err={errs.dob} hint={age >= 8 && age <= 90 ? L(`${age} years old`, `${n(age)} বছর`) : undefined}>
                  <input id="iv-dob" type="date" max={maxDob} min="1940-01-01" value={f.date_of_birth} onChange={(e) => set({ date_of_birth: e.target.value })} />
                </Q>
                <Q id="phone" label={L("Mobile number", "মোবাইল নাম্বার")} err={errs.phone} hint={L("Your WhatsApp number, if you can. It shows on your profile.", "সম্ভব হলে WhatsApp নাম্বার দিন। এটা আপনার প্রোফাইলে দেখা যাবে।")}>
                  <div className="iv-prefix"><span>+88</span><input id="iv-phone" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={16} value={f.phone} onChange={(e) => set({ phone: e.target.value })} onBlur={() => f.phone && set({ phone: cleanPhone(f.phone) })} placeholder="01XXXXXXXXX" /></div>
                </Q>
              </div>
              <Q id="blood" label={L("Blood group", "রক্তের গ্রুপ")} err={errs.blood} group>
                <div className="iv-chips" role="radiogroup" aria-labelledby="iv-blood-l">
                  {BLOOD.map((b) => <button key={b} type="button" role="radio" aria-checked={f.blood_group === b} className={f.blood_group === b ? "on" : ""} onClick={() => set({ blood_group: b })}>{b}</button>)}
                </div>
              </Q>
              <Q id="address" label={L("Full address", "বিস্তারিত ঠিকানা")} err={errs.address} hint={L("It shows on your profile.", "এটা আপনার প্রোফাইলে দেখা যাবে।")}>
                <textarea id="iv-address" rows={3} autoComplete="street-address" value={f.address} onChange={(e) => set({ address: e.target.value })} placeholder={L("House, road, area, thana, district", "বাসা, রোড, এলাকা, থানা, জেলা")} />
              </Q>
              <Q id="facebook" label={L("Facebook profile link", "ফেসবুক প্রোফাইল লিংক")} err={errs.facebook} hint={L("Open your profile in Facebook, tap ··· › Copy link, and paste it here.", "ফেসবুকে নিজের প্রোফাইল খুলে ··· › Copy link চেপে এখানে পেস্ট করুন।")}>
                <input id="iv-facebook" type="url" inputMode="url" autoCapitalize="off" value={f.facebook_url} onChange={(e) => set({ facebook_url: e.target.value })} onBlur={() => f.facebook_url && set({ facebook_url: cleanFacebook(f.facebook_url) })} placeholder="https://www.facebook.com/…" />
              </Q>
              <Q id="instagram" label={L("Instagram profile link", "ইনস্টাগ্রাম প্রোফাইল লিংক")} err={errs.instagram} hint={L("Leave empty if you do not use Instagram. A username like @name works too.", "ইনস্টাগ্রাম না থাকলে খালি রাখুন। @name এভাবে ইউজারনেম দিলেও হবে।")}>
                <input id="iv-instagram" type="url" inputMode="url" autoCapitalize="off" value={f.instagram_url} onChange={(e) => set({ instagram_url: e.target.value })} onBlur={() => f.instagram_url && set({ instagram_url: cleanInstagram(f.instagram_url) })} placeholder="https://www.instagram.com/…" />
              </Q>
              <Q id="active" label={L("Where will you mostly be active?", "কোথায় বেশি সক্রিয় থাকবেন?")} err={errs.active} group>
                <div className="iv-modes" role="radiogroup" aria-labelledby="iv-active-l">
                  {([["online", L("Online", "অনলাইন"), L("Social media, the app and online work", "ফেসবুক, অ্যাপ আর অনলাইনের কাজে")],
                     ["offline", L("Offline", "অফলাইন"), L("Programs and work on the ground", "মাঠের প্রোগ্রাম আর সরাসরি কাজে")],
                     ["both", L("Both", "দুটোই"), L("Online and on the ground", "অনলাইন আর মাঠ, দুই জায়গাতেই")]] as [Mode, string, string][]).map(([k, t, d]) => (
                    <button key={k} type="button" role="radio" aria-checked={f.active_mode === k} className={f.active_mode === k ? "on" : ""} onClick={() => set({ active_mode: k })}>
                      <ModeIcon mode={k} /><strong>{t}</strong><small>{d}</small>
                    </button>
                  ))}
                </div>
              </Q>
            </div>
          )}

          {step === 2 && (
            <div className="iv-panel">
              <h2>{L("Your login", "আপনার লগইন")}</h2>
              <p className="iv-sub">{L("You will use this Gmail and password to log in to the Jukto Borno member app. Nobody at Jukto Borno can see your password.", "এই Gmail আর পাসওয়ার্ড দিয়ে যুক্তবর্ণের মেম্বার অ্যাপে লগইন করবেন। যুক্তবর্ণের কেউ আপনার পাসওয়ার্ড দেখতে পারবে না।")}</p>
              <Q id="email" label={L("Active Gmail address", "সচল Gmail ঠিকানা")} err={errs.email || errs.email_taken || errs.account}>
                <div className="iv-okfield">
                  <input id="iv-email" type="email" inputMode="email" autoComplete="email" autoCapitalize="off" value={f.email} onChange={(e) => set({ email: e.target.value })} placeholder="name@gmail.com" />
                  {isGmail(f.email) && <span className="iv-ok" aria-hidden="true">✓</span>}
                </div>
              </Q>
              <Q id="password" label={L("Password", "পাসওয়ার্ড")} err={errs.password}>
                <div className="iv-pw">
                  <input id="iv-password" type={showPw ? "text" : "password"} autoComplete="new-password" value={pw} onChange={(e) => { setPw(e.target.value); setErrs((x) => { const c = { ...x }; delete c.password; return c; }); }} placeholder={L("At least 8 characters", "অন্তত ৮ অক্ষর")} />
                  <button type="button" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? L("Hide password", "পাসওয়ার্ড লুকান") : L("Show password", "পাসওয়ার্ড দেখুন")}>{showPw ? <EyeOff /> : <Eye />}</button>
                </div>
                {pw && (
                  <div className={`iv-meter s${st}`} aria-live="polite">
                    <i /><i /><i /><i />
                    <span>{[L("Too short", "খুব ছোট"), L("OK", "চলবে"), L("Good", "ভালো"), L("Strong", "শক্ত"), L("Very strong", "খুব শক্ত")][st]}</span>
                  </div>
                )}
              </Q>
              <Q id="password2" label={L("Type the password again", "পাসওয়ার্ডটা আবার লিখুন")} err={errs.password2}>
                <input id="iv-password2" type={showPw ? "text" : "password"} autoComplete="new-password" value={pw2} onChange={(e) => { setPw2(e.target.value); setErrs((x) => { const c = { ...x }; delete c.password2; return c; }); }} />
              </Q>
            </div>
          )}

          {step === 3 && (
            <div className="iv-panel">
              <h2>{L("Follow our pages", "আমাদের পেইজগুলো ফলো করুন")}</h2>
              <div className="iv-follow">
                <FollowRow name={L("Jukto Borno on Facebook", "যুক্তবর্ণের ফেসবুক পেইজ")} href={settings.facebook} icon="fb"
                  opened={opened.fb} done={f.followed_facebook} L={L}
                  onOpen={() => setOpened((o) => ({ ...o, fb: true }))} onDone={(v) => set({ followed_facebook: v })} />
                <FollowRow name={L("Jukto Borno on Instagram", "যুক্তবর্ণের ইনস্টাগ্রাম পেইজ")} href={settings.instagram} icon="ig"
                  opened={opened.ig} done={f.followed_instagram} L={L}
                  onOpen={() => setOpened((o) => ({ ...o, ig: true }))} onDone={(v) => set({ followed_instagram: v })} />
              </div>
              {errs.follow && <p className="iv-err" id="iv-follow-e" role="alert">{errs.follow}</p>}

              <h2 className="iv-h2-gap">{L("Rules", "নিয়ম")}</h2>
              <ol className="iv-rules">
                <li>{L("Carry out the duties you are given properly. If for any reason you cannot, let us know.", "আপনাকে দেওয়া দায়িত্ব ঠিক মতো পালন করতে হবে। যদি কোনো কারণে পালন করতে না পারেন সেই ব্যাপারে আমাদের কে জানাতে হবে।")}</li>
                <li>{L("The monthly fund is 100 taka. (This money is used for all our programs and for the growth of the organization.)", "মাসিক ফান্ড ১০০ টাকা। (এই টাকা দিয়ে আমাদের সকল প্রোগ্রাম এবং সংঘের উন্নয়নের কাজে ব্যবহার করা হবে।)")}</li>
                <li>{L("Jukto Borno Sangha is a family. Stay with us the way you stay with your own family.", "যুক্তবর্ণ সংঘ একটা পরিবার। যেভাবে পরিবারের সদস্যদের সাথে থাকেন একইভাবে আমাদের সাথে থাকবেন।")}</li>
              </ol>
              <label className={`iv-check iv-agree ${errs.rules ? "bad" : ""}`} id="iv-rules">
                <input type="checkbox" checked={f.agreed_rules} onChange={(e) => set({ agreed_rules: e.target.checked })} />
                <span className="box" aria-hidden="true" />
                <span>{L("I have read the rules and will follow them.", "আমি নিয়মগুলো পড়েছি এবং মেনে চলবো।")}</span>
              </label>
              {errs.rules && <p className="iv-err" role="alert">{errs.rules}</p>}
            </div>
          )}

          {failed && <p className="iv-fail" role="alert">{failed}</p>}
          <div className="iv-nav">
            {step > 0 && <button type="button" className="btn btn-line" onClick={() => go(step - 1)} disabled={busy}>{L("Back", "পেছনে")}</button>}
            <button type="button" className="btn btn-gold iv-next" onClick={next} disabled={busy || uploading !== null}>
              {busy ? <><span className="iv-spin sm" />{L("Submitting…", "জমা হচ্ছে…")}</> : step < 3 ? L("Next", "পরের ধাপ") : L("Submit", "জমা দিন")}
            </button>
          </div>
        </div>
      </div>

      {crop && <CropSheet kind={crop.kind} src={crop.src} L={L} onCancel={() => setCrop(null)} onPickOther={() => { setCrop(null); choose(crop.kind); }}
        onDone={(area, rot) => saveCrop(crop.kind, crop.src, area, rot)} />}
    </div>
  );
}

const FIELD_ERR: Record<string, string> = {
  full_name: "name", date_of_birth: "dob", blood_group: "blood", active_mode: "active", facebook_url: "facebook", instagram_url: "instagram",
  landscape_image: "cover", avatar_url: "avatar", followed_facebook: "follow", followed_instagram: "follow", agreed_rules: "rules",
};

function SERVER_ERR(code: string, L: (en: string, bn: string) => string) {
  const m: Record<string, [string, string]> = {
    email_taken: ["This Gmail is already used by a member. Use another Gmail, or tell the person who sent the link.", "এই Gmail দিয়ে আগেই একজন মেম্বার আছেন। অন্য Gmail দিন, অথবা যিনি লিংক পাঠিয়েছেন তাঁকে জানান।"],
    password: ["Choose a stronger password: at least 8 characters, with letters and numbers.", "আরেকটু শক্ত পাসওয়ার্ড দিন: অন্তত ৮ অক্ষর, অক্ষর আর সংখ্যা মিলিয়ে।"],
    account: ["The login could not be made with this Gmail. Check it and try again.", "এই Gmail দিয়ে লগইন বানানো গেল না। ঠিকানাটা দেখে আবার চেষ্টা করুন।"],
    link: ["This link can no longer be used. Ask for a new link.", "এই লিংকটা আর ব্যবহার করা যাবে না। নতুন লিংক চেয়ে নিন।"],
    email: ["Write a Gmail address, like name@gmail.com.", "একটা Gmail ঠিকানা লিখুন, যেমন name@gmail.com।"],
    phone: ["Write an 11-digit mobile number, like 01712345678.", "১১ সংখ্যার মোবাইল নাম্বার লিখুন, যেমন 01712345678।"],
    facebook: ["Paste the link to your Facebook profile.", "আপনার ফেসবুক প্রোফাইলের লিংক দিন।"],
    instagram: ["This is not an Instagram link.", "এটা ইনস্টাগ্রামের লিংক নয়।"],
    avatar: ["Add your profile photo again.", "প্রোফাইল ছবিটা আবার দিন।"],
    cover: ["Add the cover photo again.", "কভার ছবিটা আবার দিন।"],
  };
  const x = m[code];
  return x ? L(x[0], x[1]) : L("Something is not right. Check the form and try again.", "কিছু একটা ঠিক নেই। ফর্মটা দেখে আবার চেষ্টা করুন।");
}

function focusFirstError() {
  requestAnimationFrame(() => {
    const el = document.querySelector<HTMLElement>(".iv-q.bad input, .iv-q.bad textarea, .iv-q.bad button, .iv-photo.bad button, .iv-agree.bad input, .iv-err");
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
    if (el && el.tagName !== "P") el.focus({ preventScroll: true });
  });
}

/* ---------- pieces ---------- */
function Q({ id, label, hint, err, children, group }: { id: string; label: string; hint?: string; err?: string; children: ReactNode; group?: boolean }) {
  return (
    <div className={`iv-q ${err ? "bad" : ""}`}>
      {group ? <span className="iv-label" id={`iv-${id}-l`}>{label}</span> : <label className="iv-label" htmlFor={`iv-${id}`}>{label}</label>}
      {children}
      {err ? <p className="iv-err" role="alert">{err}</p> : hint ? <p className="iv-hint">{hint}</p> : null}
    </div>
  );
}

function PhotoRow({ title, hint, src, wide, busy, err, onPick, onAdjust, L }: {
  title: string; hint: string; src: string; wide?: boolean; busy: boolean; err?: string; onPick: () => void; onAdjust?: () => void; L: (en: string, bn: string) => string;
}) {
  return (
    <div className={`iv-photo ${err ? "bad" : ""}`}>
      <button type="button" className={`iv-thumb ${wide ? "wide" : ""}`} onClick={src && onAdjust ? onAdjust : onPick} aria-label={title}>
        {src ? <img src={src} alt="" /> : <CameraIcon />}
        {busy && <span className="iv-busy"><span className="iv-spin" /></span>}
      </button>
      <div className="iv-photo-txt">
        <strong>{title}</strong>
        <p>{busy ? L("Uploading…", "আপলোড হচ্ছে…") : hint}</p>
        <div className="iv-photo-acts">
          <button type="button" className="btn btn-sm btn-gold" onClick={onPick} disabled={busy}>{src ? L("Change", "বদলান") : L("Choose photo", "ছবি বাছুন")}</button>
          {src && onAdjust && <button type="button" className="btn btn-sm btn-line" onClick={onAdjust} disabled={busy}>{L("Adjust", "ঠিক করুন")}</button>}
        </div>
        {err && <p className="iv-err" role="alert">{err}</p>}
      </div>
    </div>
  );
}

function FollowRow({ name, href, icon, opened, done, onOpen, onDone, L }: {
  name: string; href: string; icon: "fb" | "ig"; opened: boolean; done: boolean; onOpen: () => void; onDone: (v: boolean) => void; L: (en: string, bn: string) => string;
}) {
  return (
    <div className={`iv-fol ${done ? "done" : ""}`}>
      <span className={`iv-fol-ic ${icon}`} aria-hidden="true">{icon === "fb" ? <FbIcon /> : <IgIcon />}</span>
      <span className="iv-fol-name">{name}</span>
      <a className="btn btn-sm btn-line" href={href || "#"} target="_blank" rel="noopener noreferrer" onClick={onOpen}>{L("Open page", "পেইজ খুলুন")}</a>
      <label className="iv-check">
        <input type="checkbox" checked={done} onChange={(e) => onDone(e.target.checked)} />
        <span className="box" aria-hidden="true" />
        <span>{opened || done ? L("I followed it", "ফলো করেছি") : L("Already following", "আগেই ফলো করা আছে")}</span>
      </label>
    </div>
  );
}

function CropSheet({ kind, src, onDone, onCancel, onPickOther, L }: {
  kind: Kind; src: string; onDone: (a: Area, rotation: number) => void; onCancel: () => void; onPickOther: () => void; L: (en: string, bn: string) => string;
}) {
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [area, setArea] = useState<Area | null>(null);
  const small = useMemo(() => !!area && area.width < (kind === "cover" ? 700 : 360), [area, kind]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    addEventListener("keydown", k);
    const o = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { removeEventListener("keydown", k); document.body.style.overflow = o; };
  }, [onCancel]);

  return (
    <div className="iv-sheet" role="dialog" aria-modal="true" aria-label={kind === "cover" ? L("Crop cover photo", "কভার ছবি কাটুন") : L("Crop profile photo", "প্রোফাইল ছবি কাটুন")}>
      <div className="iv-sheet-top">
        <button type="button" className="iv-x" onClick={onCancel}>{L("Cancel", "বাতিল")}</button>
        <strong>{kind === "cover" ? L("Cover photo", "কভার ছবি") : L("Profile photo", "প্রোফাইল ছবি")}</strong>
        <button type="button" className="iv-x" onClick={onPickOther}>{L("Other photo", "অন্য ছবি")}</button>
      </div>
      <div className={`iv-stage ${kind === "avatar" ? "is-avatar" : ""}`}>
        <Cropper image={src} crop={crop} zoom={zoom} rotation={rotation} aspect={SHAPE[kind].aspect} minZoom={1} maxZoom={4} zoomSpeed={0.25}
          showGrid objectFit="contain" restrictPosition
          onCropChange={setCrop} onZoomChange={setZoom} onRotationChange={setRotation}
          onCropComplete={(_, px) => setArea(px)} />
      </div>
      <div className="iv-tools">
        <p className="iv-tip">{kind === "avatar"
          ? L("Drag to move, pinch to zoom. Keep your face inside the circle: that part shows on the member cards.", "টেনে সরান, দুই আঙুলে ছোট-বড় করুন। মুখটা বৃত্তের ভেতরে রাখুন: মেম্বার কার্ডে এই অংশটাই দেখা যাবে।")
          : L("Drag to move, pinch to zoom. The whole frame shows at the top of your profile.", "টেনে সরান, দুই আঙুলে ছোট-বড় করুন। পুরো ফ্রেমটা আপনার প্রোফাইলের উপরে দেখা যাবে।")}</p>
        <div className="iv-zoom">
          <button type="button" onClick={() => setZoom((z) => Math.max(1, +(z - 0.25).toFixed(2)))} aria-label={L("Zoom out", "ছোট করুন")}>−</button>
          <input type="range" min={1} max={4} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} aria-label={L("Zoom", "জুম")} />
          <button type="button" onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))} aria-label={L("Zoom in", "বড় করুন")}>+</button>
          <button type="button" className="iv-rot" onClick={() => setRotation((r) => (r + 90) % 360)} aria-label={L("Turn 90°", "৯০° ঘোরান")}><RotateIcon /></button>
        </div>
        {small && <p className="iv-warn">{L("This photo is small, so it may look blurry. A bigger photo will look better.", "ছবিটা ছোট, তাই ঝাপসা দেখাতে পারে। বড় ছবি দিলে ভালো দেখাবে।")}</p>}
        <button type="button" className="btn btn-gold iv-use" disabled={!area} onClick={() => area && onDone(area, rotation)}>{L("Use this photo", "এই ছবিটা নিন")}</button>
      </div>
    </div>
  );
}

/* ---------- icons ---------- */
const CameraIcon = () => <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.6" /></svg>;
const RotateIcon = () => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 1-2.3-5.6L20 8" /><path d="M20 3v5h-5" /></svg>;
const Eye = () => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>;
const EyeOff = () => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7c1.7 0 3.2-.5 4.5-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2" /></svg>;
const FbIcon = () => <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M13.5 22v-8h2.7l.4-3.2h-3.1V8.8c0-.9.3-1.5 1.6-1.5h1.7V4.4c-.3 0-1.3-.1-2.5-.1-2.5 0-4.1 1.5-4.1 4.2v2.3H7.4V14h2.8v8z" /></svg>;
const IgIcon = () => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.3" cy="6.7" r="1" fill="currentColor" stroke="none" /></svg>;
function ModeIcon({ mode }: { mode: Mode }) {
  if (mode === "online") return <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2.5" /><path d="M10.5 18.5h3" /></svg>;
  if (mode === "offline") return <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="8" cy="7" r="2.6" /><circle cx="16.5" cy="7.5" r="2.2" /><path d="M3 20c.6-3.6 2.6-5.6 5-5.6s4.4 2 5 5.6M13.6 14.6c.9-.7 1.9-1 2.9-1 2 0 3.6 1.7 4.1 4.9" /></svg>;
  return <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3z" /></svg>;
}

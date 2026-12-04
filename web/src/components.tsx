import { useEffect, useMemo, useState, type ReactNode } from "react";
import qrcode from "qrcode-generator";
import { createPortal } from "react-dom";
import { useI18n } from "./i18n";
import { Link } from "./router";
import { DEMO } from "./lib/supabase";
import type { Kind } from "./lib/types";

export const KIND_WORD: Record<Kind, string> = { winter: "শীত", flood: "বন্যা", ramadan: "রমজান", other: "সেবা" };
import logoSmall from "./assets/logo-small.webp";

export function Header({ page }: { page: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const main: [string, string][] = [
    ["home", t.nav.home],
    ["about", t.nav.about],
    ["programs", t.nav.programs],
    ["members", t.nav.members],
    ["upcoming", t.nav.upcoming],
    ["contact", t.nav.contact],
  ];
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [open]);
  useEffect(() => { setOpen(false); setHidden(false); }, [page]);
  // Hide the bar while scrolling down, bring it back as soon as the visitor scrolls up
  useEffect(() => {
    let last = window.scrollY, ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const y = Math.max(0, window.scrollY);
        const d = y - last;
        if (y < 80) setHidden(false);
        else if (d > 6) setHidden(true);
        else if (d < -6) setHidden(false);
        if (Math.abs(d) > 6 || y < 80) last = y;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const isActive = (k: string) => page === k || (k === "programs" && page === "program") || (k === "members" && page === "member") || (k === "contact" && page === "join") || (k === "settings" && (page === "login" || page === "verify"));
  return (
    <header className={`hdr${hidden && !open ? " hdr-hidden" : ""}`}>
      {DEMO && <p className="sample">{t.sample}</p>}
      <div className="hdr-main wrap">
        <Link to="home" className="hdr-logo">
          <img src={logoSmall} alt={t.org} width={76} height={97} />
          <span className="hdr-word" aria-hidden="true">JUKTO BORNO ORG</span>
        </Link>
        <nav className="hdr-nav" aria-label="Main">
          {main.map(([k, l]) => (
            <Link key={k} to={k} className={isActive(k) ? "on" : ""}>{l}</Link>
          ))}
        </nav>
        <Link to="settings" className={`hdr-settings${isActive("settings") ? " on" : ""}`}><GearIcon />{t.nav.settings}</Link>
        <Link to="donate" className="btn btn-gold hdr-donate">{t.nav.donate}</Link>
        <button className="hdr-menu" aria-expanded={open} aria-label={t.nav.menu} onClick={() => setOpen(true)}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
        </button>
      </div>
      {createPortal(
        <div className={`drawer-wrap${open ? " is-open" : ""}`} inert={!open}>
          <div className="drawer-back" onClick={() => setOpen(false)} />
          <aside className="drawer" role="dialog" aria-modal="true" aria-label={t.nav.menu}>
            <div className="drawer-top">
              <Link to="home" className="drawer-logo" onClick={() => setOpen(false)}><img src={logoSmall} alt={t.org} width={48} height={61} /></Link>
              <button className="drawer-close" onClick={() => setOpen(false)} aria-label={t.nav.close}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </div>
            <nav className="drawer-nav" aria-label="Main">
              {main.map(([k, l]) => (
                <Link key={k} to={k} onClick={() => setOpen(false)} className={isActive(k) ? "on" : ""}>{l}</Link>
              ))}
              <Link to="settings" onClick={() => setOpen(false)} className={`drawer-settings${isActive("settings") ? " on" : ""}`}><GearIcon />{t.nav.settings}</Link>
            </nav>
            <Link to="donate" className="btn btn-gold drawer-donate" onClick={() => setOpen(false)}>{t.nav.donate}</Link>
          </aside>
        </div>,
        document.body,
      )}
    </header>
  );
}

export function GearIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  );
}

export function LangSwitch() {
  const { lang, setLang } = useI18n();
  return (
    <div className="lang-switch" role="group" aria-label="Language">
      <button aria-pressed={lang === "en"} onClick={() => setLang("en")}>EN</button>
      <button aria-pressed={lang === "bn"} onClick={() => setLang("bn")} lang="bn">বাংলা</button>
    </div>
  );
}

export function Footer() {
  const { t, num, settings, lang } = useI18n();
  return (
    <footer className="ftr">
      <div className="wrap ftr-grid">
        <div className="ftr-brand">
          <img src={logoSmall} alt={t.org} width={110} height={141} />
          <p>{t.footer.tagline}</p>
        </div>
        <div>
          <h4>{t.footer.explore}</h4>
          <ul>
            {(["about", "programs", "members", "upcoming", "contact"] as const).map((k) => (
              <li key={k}><Link to={k}>{t.nav[k]}</Link></li>
            ))}
          </ul>
        </div>
        <div>
          <h4>{t.footer.get}</h4>
          <ul>
            {(["donate", "join", "login", "verify", "settings"] as const).map((k) => (
              <li key={k}><Link to={k}>{t.nav[k]}</Link></li>
            ))}
          </ul>
        </div>
        <div>
          <h4>{t.footer.lang}</h4>
          <LangSwitch />
          <ul className="ftr-social">
            {([["Facebook", settings.facebook], ["Instagram", settings.instagram], ["YouTube", settings.youtube], ["WhatsApp", settings.whatsapp], ["LinkedIn", settings.linkedin]] as const)
              .filter(([, u]) => u)
              .map(([l, u]) => <li key={l}><a href={u} target="_blank" rel="noopener noreferrer">{l}</a></li>)}
          </ul>
        </div>
      </div>
      <div className="wrap ftr-base-row"><p className="ftr-base">© {num(new Date().getFullYear())} {t.org}</p><p className="ftr-base ftr-legal"><Link to="privacy">{lang === "bn" ? "গোপনীয়তা নীতি" : "Privacy policy"}</Link><Link to="terms">{lang === "bn" ? "ব্যবহারের শর্ত" : "Terms of service"}</Link></p></div>
    </footer>
  );
}

export function PageHead({ title, lead, ghost, crumb }: { title: string; lead?: string; ghost: string; crumb?: ReactNode }) {
  return (
    <section className="phead">
      <span className="ghost" lang="bn" aria-hidden="true">{ghost}</span>
      <div className="wrap phead-in">
        {crumb && <div className="crumb">{crumb}</div>}
        <h1>{title}</h1>
        {lead && <p className="lead">{lead}</p>}
      </div>
    </section>
  );
}

export function Cover({ kind, className = "", label, src, alt }: { kind: Kind; className?: string; label?: string; src?: string | null; alt?: string }) {
  return (
    <div className={`cover cover-${kind} ${src ? "cover-photo" : ""} ${className}`} role="img" aria-label={alt ?? label ?? KIND_WORD[kind]}>
      {src ? <img src={src} alt="" loading="lazy" /> : <span className="cover-word" lang="bn" aria-hidden="true">{KIND_WORD[kind]}</span>}
      {label && <span className="cover-label">{label}</span>}
    </div>
  );
}

export function Portrait({ mono, size = "md" }: { mono: string; size?: "md" | "lg" }) {
  return (
    <span className={`portrait portrait-${size}`} aria-hidden="true">
      <span lang="bn">{mono}</span>
    </span>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function Sent({ text }: { text: string }) {
  return <p className="sent" role="status">{text}</p>;
}

/* Portrait photo frame. Shows the member's photo when there is one, a quiet silhouette otherwise. */
export function Frame({ src, alt, mono, className = "" }: { src?: string; alt: string; mono: string; className?: string }) {
  return (
    <div className={`frame ${className}`}>
      {src ? (
        <img src={src} alt={alt} />
      ) : (
        <svg viewBox="0 0 300 400" role="img" aria-label={alt} preserveAspectRatio="xMidYMax slice">
          <defs>
            <radialGradient id="fr-bg" cx="50%" cy="30%" r="80%">
              <stop offset="0" stopColor="#2a2412" />
              <stop offset="1" stopColor="#0a0906" />
            </radialGradient>
            <linearGradient id="fr-body" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#3a3218" />
              <stop offset="1" stopColor="#15120a" />
            </linearGradient>
          </defs>
          <rect width="300" height="400" fill="url(#fr-bg)" />
          <circle cx="150" cy="158" r="62" fill="url(#fr-body)" />
          <path d="M28 400c0-92 54-150 122-150s122 58 122 150z" fill="url(#fr-body)" />
          <text x="22" y="56" className="frame-mono" lang="bn">{mono}</text>
        </svg>
      )}
    </div>
  );
}

/** Public address of a member's profile; QR codes always point at the live site. */
export const profileUrl = (slug: string) => `https://juktoborno.org/members/${encodeURIComponent(slug)}`;

/** A QR code drawn as SVG (black on a white quiet zone), scannable from a screen or print. */
/** Members page: a small black card with the logo that flips over to show the profile QR code.
    Sits inside the card's link, so it stops the tap from opening the profile. */
export function QrFlip({ value, label }: { value: string; label: string }) {
  const { t } = useI18n();
  const [state, setState] = useState<"front" | "back" | "front-again">("front");
  const on = state === "back";
  const toggle = (e: { preventDefault(): void; stopPropagation(): void }) => {
    e.preventDefault(); e.stopPropagation();
    setState(on ? "front-again" : "back");
  };
  return (
    <span role="button" tabIndex={0} aria-pressed={on} aria-label={on ? t.members.hideQr : t.members.showQr}
      className={`qrflip is-${state}`} onClick={toggle}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") toggle(e); }}>
      <span className="qrflip-in">
        <span className="qrflip-face qrflip-front"><img src={logoSmall} alt="" /></span>
        <span className="qrflip-face qrflip-back"><QR value={value} label={label} /></span>
      </span>
    </span>
  );
}

export function SocialIcon({ name }: { name: "whatsapp" | "facebook" | "instagram" }) {
  if (name === "whatsapp") return <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 2.2a9.7 9.7 0 0 0-8.3 14.8L2.3 21.8l4.9-1.3A9.8 9.8 0 1 0 12 2.2zm0 17.8a8 8 0 0 1-4.1-1.1l-.3-.2-2.9.8.8-2.8-.2-.3A8.1 8.1 0 1 1 12 20zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.6 6.6 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.4-.2z" /></svg>;
  if (name === "facebook") return <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M13.5 22v-8h2.7l.4-3.2h-3.1V8.8c0-.9.3-1.5 1.6-1.5h1.7V4.4c-.3 0-1.3-.1-2.5-.1-2.5 0-4.1 1.5-4.1 4.2v2.3H7.4V14h2.8v8z" /></svg>;
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.3" cy="6.7" r="1" fill="currentColor" stroke="none" /></svg>;
}

export function QR({ value, label, className = "" }: { value: string; label: string; className?: string }) {
  const { n, d } = useMemo(() => {
    const q = qrcode(0, "M");
    q.addData(value);
    q.make();
    const n = q.getModuleCount();
    let d = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
    return { n, d };
  }, [value]);
  return (
    <svg className={`qrsvg ${className}`} viewBox={`-2 -2 ${n + 4} ${n + 4}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect x={-2} y={-2} width={n + 4} height={n + 4} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  );
}

export function MemberCard({ name, role, id, since, mono, photo, qr }: { name: string; role: string; id: string; since: string; mono: string; photo?: string | null; qr?: string }) {
  const { t } = useI18n();
  return (
    <div className="idcard" aria-label={`${t.members.card}: ${name}, ${id}`}>
      <div className="idcard-top">
        <img src={logoSmall} alt="" width={44} height={56} />
        <span>
          <strong>{t.org}</strong>
          <small>{t.members.cardType}</small>
        </span>
      </div>
      <div className="idcard-mid">
        <Frame src={photo ?? undefined} alt={name} mono={mono} className="idcard-photo" />
        <div>
          <span className="idcard-name">{name}</span>
          <span className="idcard-role">{role}</span>
          <span className="idcard-id">{id}</span>
        </div>
      </div>
      <div className="idcard-foot">
        <span>{since && <>{t.members.since} {since}</>}</span>
        {qr ? <QR value={qr} label={t.members.share} className="idcard-qr" /> : <span className="idcard-qr" aria-hidden="true" />}
      </div>
    </div>
  );
}

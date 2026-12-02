import { useEffect, type ReactNode } from "react";
import { Icon } from "./icons";
import { usePrefs } from "./core";

export function Avatar({ name, src, size = 40 }: { name: string; src?: string | null; size?: number }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => Array.from(w)[0] ?? "").join("").toUpperCase() || "?";
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {src ? <img src={src} alt="" loading="lazy" /> : initials}
    </span>
  );
}

export function Card({ title, action, children, className = "" }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && <header className="card-head">{title && <h2>{title}</h2>}{action}</header>}
      {children}
    </section>
  );
}

export function Empty({ icon = "list", text, action }: { icon?: string; text: string; action?: ReactNode }) {
  return <div className="empty"><Icon name={icon} size={28} /><p>{text}</p>{action}</div>;
}

export function Loading() {
  const { L } = usePrefs();
  return <div className="loading" role="status"><span className="spin" />{L("Loading…", "লোড হচ্ছে…")}</div>;
}

export function Failed({ onRetry }: { onRetry?: () => void }) {
  const { L } = usePrefs();
  return (
    <div className="empty bad" role="alert">
      <p>{L("Could not load this. Check your connection.", "লোড করা যায়নি। ইন্টারনেট সংযোগ দেখুন।")}</p>
      {onRetry && <button className="btn btn-ghost" onClick={onRetry}>{L("Try again", "আবার চেষ্টা করুন")}</button>}
    </div>
  );
}

export function Badge({ tone = "plain", children }: { tone?: "plain" | "gold" | "good" | "bad" | "warn"; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="field"><span className="field-label">{label}</span>{children}{hint && <span className="field-hint">{hint}</span>}</label>;
}

export function Sheet({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="sheet-back" onClick={onClose}>
      <div className={`sheet ${wide ? "sheet-wide" : ""}`} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header className="sheet-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" /></button></header>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: [T, string][] }) {
  return (
    <div className="tabs" role="tablist">
      {items.map(([v, l]) => <button key={v} role="tab" aria-selected={value === v} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  );
}

/** Resize an image file in the browser before upload (keeps storage and data use low). */
export async function shrinkImage(file: File, max = 1280, quality = 0.82): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob((b) => res(b ?? file), "image/webp", quality));
}

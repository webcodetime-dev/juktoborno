import type { Lang } from "./types";

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
export const toBnDigits = (v: string | number) => String(v).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);

/** Read a field in the current language: Bangla from row.bn when present, otherwise the main (English) value. */
export function pick<T extends { bn?: Record<string, unknown> }>(row: T, field: keyof T & string, lang: Lang): string {
  if (lang === "bn") {
    const v = row.bn?.[field];
    if (typeof v === "string" && v.trim()) return v;
  }
  const base = row[field];
  return typeof base === "string" ? base : base == null ? "" : String(base);
}

export function fmtDate(iso: string | null | undefined, lang: Lang, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? iso + "T00:00:00" : iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-GB", opts).format(d);
}

export function fmtNum(n: number, lang: Lang) {
  const s = Math.round(n).toLocaleString("en-IN");
  return lang === "bn" ? toBnDigits(s) : s;
}

export const fmtMoney = (n: number, lang: Lang) => "৳ " + fmtNum(n, lang);

export function relTime(iso: string, lang: Lang) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(lang === "bn" ? "bn-BD" : "en", { numeric: "auto" });
  if (diff < 3600) return rtf.format(-Math.max(1, Math.round(diff / 60)), "minute");
  if (diff < 86400) return rtf.format(-Math.round(diff / 3600), "hour");
  return rtf.format(-Math.round(diff / 86400), "day");
}

export const paragraphs = (s: string) => s.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

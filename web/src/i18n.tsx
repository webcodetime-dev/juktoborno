import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { toBnDigits } from "./lib/format";
import { api } from "./lib/api";
type Bi = { en: string; bn: string };

export type Lang = "en" | "bn";

import { en, bn, defaultSettings, type Dict, type Settings } from "./text";
export { defaultSettings };
export type { Settings };

export { toBnDigits };




// eslint-disable-next-line @typescript-eslint/no-explicit-any
function setPath(obj: any, path: string[], value: string) {
  let o = obj;
  for (let i = 0; i < path.length - 1; i++) {
    if (o[path[i]] == null || typeof o[path[i]] !== "object") return;
    o = o[path[i]];
  }
  const last = path[path.length - 1];
  if (!(last in o)) return;
  if (Array.isArray(o[last])) {
    try { const v = JSON.parse(value); if (Array.isArray(v)) o[last] = v; } catch { /* ignore bad list */ }
  } else if (typeof o[last] === "string") o[last] = value;
}

interface Ctx {
  lang: Lang;
  t: Dict;
  settings: Settings;
  setLang: (l: Lang) => void;
  num: (v: string | number) => string;
  money: (n: number) => string;
  b: (v: Bi) => string;
}
const I18nContext = createContext<Ctx | null>(null);

function readStoredLang(): Lang {
  try {
    const v = localStorage.getItem("jb-lang");
    if (!v && location.pathname.startsWith("/invite/")) return "bn"; // invite forms open in Bangla
    return v === "bn" ? "bn" : "en";
  } catch {
    return "en";
  }
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readStoredLang);
  const [merged, setMerged] = useState<{ en: Dict; bn: Dict; settings: Settings }>({ en, bn, settings: defaultSettings });
  useEffect(() => {
    api.content().then((rows) => {
      const e = structuredClone(en), b2 = structuredClone(bn), st = { ...defaultSettings };
      for (const r of rows) {
        const path = r.key.split(".");
        if (path[0] === "settings") {
          if (path[1] in st && r.en) st[path[1] as keyof Settings] = r.en;
          continue;
        }
        if (r.en) setPath(e, path, r.en);
        if (r.bn || r.en) setPath(b2, path, r.bn || r.en);
      }
      setMerged({ en: e, bn: b2, settings: st });
    }).catch(() => { /* keep built-in text */ });
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const setLang = (l: Lang) => {
    setLangState(l);
    try { localStorage.setItem("jb-lang", l); } catch { /* storage unavailable */ }
  };
  const num = (v: string | number) => (lang === "bn" ? toBnDigits(v) : String(v));
  const money = (n: number) => "৳ " + num(Math.round(n).toLocaleString("en-IN"));
  const b = (v: Bi) => v[lang];
  return <I18nContext.Provider value={{ lang, t: merged[lang], settings: merged.settings, setLang, num, money, b }}>{children}</I18nContext.Provider>;
}

/** Built-in English and Bangla text: the admin app lists these keys and saves overrides to site_content. */
export const defaultText = { en, bn };

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n outside provider");
  return ctx;
}

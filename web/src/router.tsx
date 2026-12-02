import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { DEMO } from "./lib/supabase";

// Routes are written as short names: "programs", "program-<slug>", "member-<slug>", "story-<id>".
// The live site uses real paths (/programs/<slug>); the design preview uses #names.
const DETAIL: Record<string, string> = { program: "programs", member: "members", story: "stories" };
const PATH_ALIAS: Record<string, string> = { posts: "updates" };

export function hrefFor(to: string) {
  if (DEMO) return `#${to}`;
  if (to === "home") return "/";
  for (const [k, base] of Object.entries(DETAIL)) if (to.startsWith(k + "-")) return `/${base}/${encodeURIComponent(to.slice(k.length + 1))}`;
  return "/" + (PATH_ALIAS[to] ?? to);
}

export function readRoute(): { page: string; slug: string } {
  if (DEMO) {
    const raw = decodeURIComponent(location.hash.replace(/^#/, "")) || "home";
    for (const k of Object.keys(DETAIL)) if (raw.startsWith(k + "-")) return { page: k, slug: raw.slice(k.length + 1) };
    return { page: raw, slug: "" };
  }
  const parts = location.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  if (parts.length === 0) return { page: "home", slug: "" };
  const detail = Object.entries(DETAIL).find(([, base]) => base === parts[0]);
  if (detail && parts[1]) return { page: detail[0], slug: parts[1] };
  const alias = Object.entries(PATH_ALIAS).find(([, p]) => p === parts[0]);
  return { page: alias ? alias[0] : parts[0], slug: "" };
}

const EVT = "jb:navigate";
export function navigate(to: string) {
  if (DEMO) { location.hash = to; return; }
  history.pushState(null, "", hrefFor(to));
  window.dispatchEvent(new Event(EVT));
}

export function useRoute() {
  const [route, setRoute] = useState(readRoute);
  useEffect(() => {
    const on = () => {
      setRoute(readRoute());
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    };
    window.addEventListener(DEMO ? "hashchange" : "popstate", on);
    window.addEventListener(EVT, on);
    return () => {
      window.removeEventListener(DEMO ? "hashchange" : "popstate", on);
      window.removeEventListener(EVT, on);
    };
  }, []);
  return route;
}

export function Link({ to, className, children, onClick }: { to: string; className?: string; children: ReactNode; onClick?: (e: MouseEvent) => void }) {
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (DEMO || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    navigate(to);
  };
  return <a href={hrefFor(to)} className={className} onClick={handle}>{children}</a>;
}

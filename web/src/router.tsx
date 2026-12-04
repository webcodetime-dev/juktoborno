import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { DEMO } from "./lib/supabase";

// Routes are written as short names: "programs", "program-<slug>", "member-<slug>", "story-<id>".
// The live site uses real paths (/programs/<slug>); the design preview uses #names.
const DETAIL: Record<string, string> = { program: "programs", member: "members", story: "stories", invite: "invite" };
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

/* Scroll memory: each history entry remembers how far down the page was, so going
   back (back button, swipe or gesture) returns to the same spot instead of the top
   or the footer. Pages fill in as their data loads, so the restore waits for the
   page to grow tall enough (up to a few seconds). */
if (typeof history !== "undefined" && "scrollRestoration" in history) history.scrollRestoration = "manual";
function rememberScroll() {
  if (DEMO || restoring()) return;
  try { history.replaceState({ ...(history.state ?? {}), y: Math.round(window.scrollY) }, ""); } catch { /* rate limited */ }
}
let saveTimer = 0;
if (typeof window !== "undefined") {
  window.addEventListener("scroll", () => {
    if (saveTimer) return;
    saveTimer = window.setTimeout(() => { saveTimer = 0; rememberScroll(); }, 250);
  }, { passive: true });
  window.addEventListener("pagehide", rememberScroll);
}
let restoreRun = 0;
const restoring = () => document.documentElement.style.overflowAnchor === "none";
function restoreScroll(y: number) {
  const run = ++restoreRun;
  const root = document.documentElement;
  const until = performance.now() + 5000;
  let lastH = -1, stableSince = performance.now();
  root.style.overflowAnchor = "none"; // the browser must not shift us while sections load
  const done = () => { if (run === restoreRun) root.style.overflowAnchor = ""; };
  const tryIt = () => {
    if (run !== restoreRun) { root.style.overflowAnchor = ""; return; }
    const h = root.scrollHeight;
    if (h !== lastH) { lastH = h; stableSince = performance.now(); }
    window.scrollTo({ top: Math.min(y, Math.max(0, h - window.innerHeight)), behavior: "instant" as ScrollBehavior });
    // keep holding the spot until the page has stopped growing for a moment
    const settled = h - window.innerHeight >= y && performance.now() - stableSince > 450;
    if (settled || performance.now() > until) { done(); return; }
    requestAnimationFrame(tryIt);
  };
  requestAnimationFrame(tryIt);
  // stop as soon as the visitor scrolls on their own
  const cancel = () => { if (run === restoreRun) { restoreRun++; root.style.overflowAnchor = ""; } };
  window.addEventListener("wheel", cancel, { once: true, passive: true });
  window.addEventListener("touchstart", cancel, { once: true, passive: true });
  window.addEventListener("keydown", cancel, { once: true });
}

export function navigate(to: string) {
  if (DEMO) { location.hash = to; return; }
  clearTimeout(saveTimer); saveTimer = 0;
  rememberScroll();
  history.pushState({ y: 0 }, "", hrefFor(to));
  window.dispatchEvent(new Event(EVT));
}

export function useRoute() {
  const [route, setRoute] = useState(readRoute);
  useEffect(() => {
    const on = () => {
      restoreRun++;
      setRoute(readRoute());
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    };
    const onPop = () => {
      setRoute(readRoute());
      const y = Number((history.state as { y?: number } | null)?.y) || 0;
      if (y > 0) restoreScroll(y);
      else { restoreRun++; window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior }); }
    };
    // first load (also a reload): come back to where this entry was left
    const first = Number((history.state as { y?: number } | null)?.y) || 0;
    if (!DEMO && first > 0) restoreScroll(first);
    window.addEventListener(DEMO ? "hashchange" : "popstate", DEMO ? on : onPop);
    window.addEventListener(EVT, on);
    return () => {
      window.removeEventListener(DEMO ? "hashchange" : "popstate", DEMO ? on : onPop);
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

import { useEffect, useState, type ReactNode, type MouseEvent } from "react";

// Preview router: plain #names (e.g. #programs, #program-flood-relief-2026).
// The production build switches to real paths (/programs/flood-relief-2026).
export function readRoute() {
  const raw = decodeURIComponent(location.hash.replace(/^#/, "")) || "home";
  for (const prefix of ["program-", "member-"]) {
    if (raw.startsWith(prefix)) return { page: prefix.slice(0, -1), slug: raw.slice(prefix.length) };
  }
  return { page: raw, slug: "" };
}

export function useRoute() {
  const [route, setRoute] = useState(readRoute);
  useEffect(() => {
    const on = () => {
      setRoute(readRoute());
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

export function Link({ to, className, children, onClick }: { to: string; className?: string; children: ReactNode; onClick?: (e: MouseEvent) => void }) {
  return (
    <a href={`#${to}`} className={className} onClick={onClick}>
      {children}
    </a>
  );
}

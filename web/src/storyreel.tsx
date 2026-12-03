/*
  "Our story" reel on the home page (after the president's sketch): the story
  pictures sit in one row, the one in the middle large and the ones beside it
  smaller and cut off by the screen edge. The row drifts slowly on its own and
  loops; it can be dragged with a mouse or finger, or scrolled sideways with a
  trackpad. Tapping a picture opens that story. Stories are managed in the admin
  app (Website → Home stories).
*/
import { useEffect, useRef, useState } from "react";
import { useI18n } from "./i18n";
import { pick } from "./lib/format";
import { hrefFor, navigate } from "./router";
import type { Story } from "./lib/types";

const SPEED = 30; // px per second while drifting

export function StoryReel({ stories }: { stories: Story[] }) {
  const { lang } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLAnchorElement | null)[]>([]);
  const [w, setW] = useState(0);
  const dragged = useRef(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setW(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = stories.length;
  const cw = w ? Math.round(Math.min(600, w < 700 ? w * 0.74 : w * 0.44)) : 0; // middle card width
  const ch = Math.round(cw * 0.625);
  const step = Math.round(cw * 0.94);
  // repeat the stories until the loop is wider than the screen plus a card on each side
  const reps = n && step ? Math.max(1, Math.ceil((w + 3 * step) / (n * step))) : 1;
  const items = Array.from({ length: n * reps }, (_, i) => stories[i % n]);
  const total = items.length * step;

  useEffect(() => {
    const el = box.current;
    if (!el || !cw || !n) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let off = 0, vel = still ? 0 : SPEED;
    const target = still ? 0 : SPEED;
    let dragging = false, lastX = 0, lastT = 0, moved = 0, visible = true, raf = 0, prev = performance.now();
    const center = w / 2;
    const paint = () => {
      cards.current.forEach((c, j) => {
        if (!c) return;
        // card centre, wrapped into [-step, total - step); card 0 starts in the middle
        const x = ((((j * step - off + center + step) % total) + total) % total) - step;
        const d = Math.min(1.4, Math.abs(x - center) / step);
        const s = 1 - 0.22 * Math.min(1, d);
        c.style.transform = `translate3d(${(x - cw / 2).toFixed(1)}px,0,0) scale(${s.toFixed(4)})`;
        c.style.zIndex = String(100 - Math.round(d * 10));
        (c.firstElementChild as HTMLElement).style.opacity = (1 - 0.35 * Math.min(1, d)).toFixed(3);
      });
    };
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      if (!dragging) { vel += (target - vel) * Math.min(1, dt * 2.2); off += vel * dt; }
      paint();
      raf = visible ? requestAnimationFrame(loop) : 0;
    };
    const start = () => { if (!raf) { prev = performance.now(); raf = requestAnimationFrame(loop); } };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); });
    io.observe(el);
    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      dragging = true; moved = 0; dragged.current = false; lastX = e.clientX; lastT = performance.now(); vel = 0;
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      const now = performance.now(), dx = e.clientX - lastX;
      off -= dx; moved += Math.abs(dx);
      if (moved > 6 && !dragged.current) { dragged.current = true; el.setPointerCapture(e.pointerId); el.classList.add("grabbing"); }
      vel = vel * 0.6 + (-dx / Math.max(1, now - lastT)) * 1000 * 0.4;
      lastX = e.clientX; lastT = now;
      paint();
    };
    const up = () => {
      if (!dragging) return;
      dragging = false; el.classList.remove("grabbing");
      vel = Math.max(-2400, Math.min(2400, vel));
    };
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault(); off += e.deltaX; vel = 0;
    };
    const noDrag = (e: Event) => e.preventDefault();
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("dragstart", noDrag);
    paint();
    start();
    return () => {
      cancelAnimationFrame(raf); io.disconnect();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("dragstart", noDrag);
    };
  }, [w, cw, step, total, n]);

  return (
    <div className="sreel" ref={box} style={{ height: ch ? ch + 8 : undefined }}>
      {cw > 0 && items.map((s, j) => (
        <a
          key={`${s.id}-${j}`}
          ref={(el) => { cards.current[j] = el; }}
          href={hrefFor(`story-${s.id}`)}
          className="sreel-card"
          style={{ width: cw, height: ch }}
          aria-label={pick(s, "title", lang)}
          tabIndex={j < n ? 0 : -1}
          aria-hidden={j < n ? undefined : true}
          draggable={false}
          onClick={(e) => {
            e.preventDefault();
            if (dragged.current) return;
            navigate(`story-${s.id}`);
          }}
        >
          <span className="sreel-img">{s.image_url ? <img src={s.image_url} alt="" loading="lazy" draggable={false} /> : <span className="sreel-blank">{pick(s, "title", lang)}</span>}</span>
        </a>
      ))}
    </div>
  );
}

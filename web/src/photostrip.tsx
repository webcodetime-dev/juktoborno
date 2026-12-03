/*
  Home page photo strip: two rows of event photos cut into panels by straight and
  slanted lines (after the president's sketch). Lines that cross both rows are
  slanted; between them one row gets an extra straight cut, alternating top and
  bottom. The strip drifts slowly on its own and loops forever; it can be dragged
  with a mouse or finger, or scrolled sideways with a trackpad.
  Photos come from the admin app (site_content key "photos.strip"); until any are
  added there, the covers and galleries of completed programs are used.
*/
import { useEffect, useMemo, useRef, useState } from "react";
import { api, useLoad } from "./lib/api";

interface Cut { xt: number; xb: number; row: 0 | 1 | 2 } // row 2 = crosses both rows
interface Tile { x0: number; x1: number; row: 0 | 1; pts: string; img: number }

const SPEED = 38; // px per second while drifting

// small deterministic random, so the pattern is the same on every visit
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/** One repeating block of the strip, in units of the row height (h = 1). */
function makeBlock(intervals: number) {
  const r = rng(7);
  const cuts: Cut[] = [];
  const slants = [0.95, -0.35, 0.4, -0.55, 0.25, -0.8, 0.5, -0.3];
  let x = 0;
  for (let i = 0; i < intervals; i++) {
    const s = slants[i % slants.length] * (0.85 + r() * 0.3);
    cuts.push({ xt: x + Math.max(0, s), xb: x + Math.max(0, -s), row: 2 });
    const span = 2.5 + r() * 0.9;
    const mid = x + span * (0.42 + r() * 0.2) + Math.abs(s) / 2;
    cuts.push({ xt: mid, xb: mid, row: i % 2 === 0 ? 1 : 0 });
    x += span + Math.abs(s);
  }
  return { cuts, width: x };
}

function tilesFor(cuts: Cut[], width: number, h: number, gap: number, photos: number): Tile[] {
  const H = 2 * h + gap; // full band height
  const xAt = (c: Cut, y: number) => (c.row === 2 ? c.xt + (c.xb - c.xt) * (y / H) : c.xt);
  const tiles: Tile[] = [];
  let n = 0;
  for (const row of [0, 1] as const) {
    const y0 = row === 0 ? 0 : h + gap;
    const y1 = y0 + h;
    const mine = cuts.filter((c) => c.row === 2 || c.row === row);
    const next = mine[0]; // every block starts with a cut through both rows
    const all = [...mine, { ...next, xt: next.xt + width, xb: next.xb + width }];
    for (let i = 0; i < all.length - 1; i++) {
      const a = all[i], b = all[i + 1];
      const lt = xAt(a, y0) + gap / 2, lb = xAt(a, y1) + gap / 2;
      const rt = xAt(b, y0) - gap / 2, rb = xAt(b, y1) - gap / 2;
      const x0 = Math.min(lt, lb), x1 = Math.max(rt, rb);
      const p = (x: number, y: number) => `${(x - x0).toFixed(1)}px ${y}px`;
      tiles.push({ x0, x1, row, pts: `polygon(${p(lt, 0)}, ${p(rt, 0)}, ${p(rb, h)}, ${p(lb, h)})`, img: 0 });
    }
  }
  // number panels left to right across both rows so neighbours differ
  tiles.sort((a, b) => a.x0 - b.x0).forEach((t) => (t.img = n++ % Math.max(1, photos)));
  return tiles;
}

export function PhotoStrip() {
  const photos = useLoad(api.photoStrip);
  // the demo copy shows empty panels until photos are added, so the layout can be judged
  const DEMO_EMPTY = import.meta.env.VITE_INTRO_ALWAYS === "1";
  const real = photos.data ?? [];
  const list = real.length || !DEMO_EMPTY || !photos.data ? real : ["", "", "", "", "", ""];
  const box = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [dims, setDims] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      setDims({ w, h: Math.round(Math.min(220, Math.max(112, w * 0.15))) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [list.length > 0]);

  const gap = 6;
  const layout = useMemo(() => {
    if (!dims.w || !list.length) return null;
    const h = dims.h;
    // enough panels for every photo, and a block at least as wide as the screen
    const need = Math.max(Math.ceil(list.length / 3), Math.ceil(dims.w / (3.3 * h)) + 1, 3);
    const b = makeBlock(need);
    const cuts = b.cuts.map((c) => ({ ...c, xt: c.xt * h, xb: c.xb * h }));
    const width = b.width * h;
    return { h, width, tiles: tilesFor(cuts, width, h, gap, list.length) };
  }, [dims, list.length]);

  // motion: drift, drag with inertia, sideways wheel
  useEffect(() => {
    const el = box.current, tr = track.current;
    if (!el || !tr || !layout) return;
    const W = layout.width;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let off = 0, vel = still ? 0 : SPEED, target = still ? 0 : SPEED;
    let dragging = false, lastX = 0, lastT = 0, moved = 0, visible = true, raf = 0, prev = performance.now();
    const paint = () => { tr.style.transform = `translate3d(${-(((off % W) + W) % W)}px,0,0)`; };
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      if (!dragging) {
        vel += (target - vel) * Math.min(1, dt * 2.2); // ease back to the drift speed
        off += vel * dt;
      }
      paint();
      raf = visible ? requestAnimationFrame(loop) : 0;
    };
    const start = () => { if (!raf) { prev = performance.now(); raf = requestAnimationFrame(loop); } };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); });
    io.observe(el);

    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      dragging = true; moved = 0; lastX = e.clientX; lastT = performance.now(); vel = 0;
      el.setPointerCapture(e.pointerId);
      el.classList.add("grabbing");
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      const now = performance.now();
      const dx = e.clientX - lastX;
      off -= dx; moved += Math.abs(dx);
      const inst = -dx / Math.max(1, now - lastT) * 1000;
      vel = vel * 0.6 + inst * 0.4;
      lastX = e.clientX; lastT = now;
      paint();
    };
    const up = () => {
      if (!dragging) return;
      dragging = false;
      el.classList.remove("grabbing");
      vel = Math.max(-2400, Math.min(2400, vel));
    };
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; // vertical wheel scrolls the page
      e.preventDefault();
      off += e.deltaX; vel = 0;
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    const noDrag = (e: Event) => e.preventDefault();
    el.addEventListener("dragstart", noDrag);
    start();
    return () => {
      cancelAnimationFrame(raf); io.disconnect();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("dragstart", noDrag);
      void moved;
    };
  }, [layout]);

  if (photos.data && !list.length) return null;
  const copies = layout ? Math.ceil(dims.w / layout.width) + 1 : 0;
  return (
    <section className="pstrip" aria-label="Photos from our programs">
      <div className="pstrip-box" ref={box} style={layout ? { height: 2 * layout.h + gap } : undefined}>
        <div className="pstrip-track" ref={track}>
          {layout && Array.from({ length: copies }, (_, k) =>
            layout.tiles.map((t, i) => (
              <div key={`${k}-${i}`} className="pstrip-tile" style={{ left: k * layout.width + t.x0, top: t.row ? layout.h + gap : 0, width: t.x1 - t.x0, height: layout.h, clipPath: t.pts }}>
                {list[t.img] ? <img src={list[t.img]} alt="" loading="lazy" decoding="async" draggable={false} /> : <span className={`pstrip-empty e${t.img % 3}`} />}
              </div>
            )),
          )}
        </div>
        {layout && <div className="pstrip-label" style={{ height: layout.h, width: Math.round(layout.h * 0.95) }} lang="bn">ছবি</div>}
      </div>
    </section>
  );
}

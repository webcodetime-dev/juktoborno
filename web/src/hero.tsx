/*
  Home hero with the logo built from its own layers (src/assets/hero, cut from
  logo-full.webp by scripts/hero-layers.py). After the opening title sequence
  (intro.ts) it plays once:
    the hero is logo-yellow sky over black ground with the letter tree in the middle
    → the boy runs in along the ground carrying the flag → he plants it beside the tree → the yellow shrinks into
    the sun shape and leaves the name below → the logo glides to its place →
    the title types in, the subtitle follows word by word, the buttons rise.
  Without the intro (later visits, reduced motion) the hero is simply static.
*/
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useI18n } from "./i18n";
import { Link } from "./router";
import sunImg from "./assets/hero/sun.webp";
import sunFillImg from "./assets/hero/sunfill.webp";
import treeImg from "./assets/hero/tree.webp";
import flagImg from "./assets/hero/flag.webp";
import boyUpImg from "./assets/hero/boy-up.webp";
import legAImg from "./assets/hero/leg-a.webp";
import legBImg from "./assets/hero/leg-b.webp";
import textImg from "./assets/hero/text.webp";

declare global {
  interface Window { __jbHero?: "pending" | "go" | "done" }
}

// geometry of the source art (907 × 1160)
const SUN_X = 0.4958; // sun centre, fraction of width
const SUN_Y = 0.3798; // fraction of height
const SUN_SAFE_R = 290 / 907; // smallest centre→edge distance, fraction of width
const FLAG_LEFT = 440 / 907; // left edge of the flag + boy group
const LIFT = 0.024; // how high the pole is carried above the ground, fraction of height
const HIP_A = "55.73% 70.52%"; // leg pivots (hips), from the source art
const HIP_B = "57.11% 70.52%";
const FEET = "56.4% 73.8%"; // where the boy stands; he leans forward around this point while running

type Phase = "static" | "pre" | "run" | "done";

function graphemes(s: string): string[] {
  const Seg = (Intl as unknown as { Segmenter?: new (l: string, o: { granularity: string }) => { segment(s: string): Iterable<{ segment: string }> } }).Segmenter;
  if (Seg) return [...new Seg("bn", { granularity: "grapheme" }).segment(s)].map((x) => x.segment);
  return Array.from(s);
}

/** Text revealed from the start; the hidden rest keeps the final line breaks in place. */
function Typed({ text, shown, caret }: { text: string; shown: string | null; caret: boolean }) {
  if (shown === null) return <>{text}</>;
  return (
    <>
      <span aria-hidden="true">{shown}</span>
      {caret && <i className="ty-caret" aria-hidden="true" />}
      <span className="ty-rest" aria-hidden="true">{text.slice(shown.length)}</span>
      <span className="sr-only">{text}</span>
    </>
  );
}

export function Hero() {
  const { t } = useI18n();
  const [phase, setPhase] = useState<Phase>(() => (typeof window !== "undefined" && (window.__jbHero === "pending" || window.__jbHero === "go") ? "pre" : "static"));
  const [title, setTitle] = useState<string | null>(phase === "static" ? null : "");
  const [lead, setLead] = useState<string | null>(phase === "static" ? null : "");
  const [caret, setCaret] = useState<"" | "title" | "lead">("");
  const hero = useRef<HTMLElement>(null);
  const logo = useRef<HTMLDivElement>(null);
  const stack = useRef<HTMLDivElement>(null);
  const sun = useRef<HTMLDivElement>(null);
  const sunFill = useRef<HTMLImageElement>(null);
  const text = useRef<HTMLImageElement>(null);
  const walker = useRef<HTMLDivElement>(null);
  const bobber = useRef<HTMLDivElement>(null);
  const flag = useRef<HTMLImageElement>(null);
  const legA = useRef<HTMLImageElement>(null);
  const legB = useRef<HTMLImageElement>(null);
  const glow = useRef<HTMLSpanElement>(null);
  const btns = useRef<HTMLDivElement>(null);
  const geo = useRef({ dx: 0, dy: 0, s: 1, walk: 0, lift: 0, bob: 0 });

  // Measure and pose the opening frame: logo centred, yellow covering the hero, boy off to the right
  const pose = () => {
    const h = hero.current, l = logo.current, st = stack.current;
    if (!h || !l || !st || !sun.current || !walker.current || !flag.current) return;
    l.style.transform = "";
    const hr = h.getBoundingClientRect();
    const sr = st.getBoundingClientRect();
    const visBottom = Math.min(hr.bottom, Math.max(hr.top + 200, innerHeight));
    const dx = hr.left + hr.width / 2 - (sr.left + sr.width / 2);
    const dy = (hr.top + visBottom) / 2 - (sr.top + sr.height / 2);
    const cx = sr.left + dx + sr.width * SUN_X;
    const cy = sr.top + dy + sr.height * SUN_Y;
    const far = Math.max(...[[hr.left, hr.top], [hr.right, hr.top], [hr.left, hr.bottom], [hr.right, hr.bottom]].map(([x, y]) => Math.hypot(x - cx, y - cy)));
    const s = (far / (SUN_SAFE_R * sr.width)) * 1.04;
    const walk = hr.right - (sr.left + dx + sr.width * FLAG_LEFT) + 12;
    const lift = sr.height * LIFT;
    geo.current = { dx, dy, s, walk, lift, bob: Math.max(1.5, sr.height * 0.0035) };
    l.style.transform = `translate(${dx}px,${dy}px)`;
    sun.current.style.transform = `scale(${s})`;
    walker.current.style.transform = `translateX(${walk}px)`;
    flag.current.style.transform = `translateY(${-lift}px)`;
  };

  useLayoutEffect(() => {
    if (phase !== "pre") return;
    pose();
    const onResize = () => pose();
    addEventListener("resize", onResize);
    return () => removeEventListener("resize", onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => {
    if (phase !== "pre") return;
    const start = () => setPhase("run");
    if (window.__jbHero === "go") { start(); return; }
    addEventListener("jb:intro-done", start, { once: true });
    return () => removeEventListener("jb:intro-done", start);
  }, [phase]);

  useEffect(() => {
    if (phase !== "run") return;
    const g = geo.current;
    const anims: Animation[] = [];
    const timers: number[] = [];
    let stopped = false;
    const A = (el: Element | null, k: Keyframe[], o: KeyframeAnimationOptions) => { if (!el) return; const a = el.animate(k, { fill: "both", ...o }); anims.push(a); return a; };
    const at = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms));
    const smooth = "cubic-bezier(.65,0,.25,1)";

    // 1. the boy runs in along the ground with the flag (0.4s → 2.4s)
    const W0 = 400, WALK = 2000, P = 360, SETTLE = 0.72;
    A(walker.current, [{ transform: `translateX(${g.walk}px)` }, { transform: "translateX(0)" }], { duration: WALK, delay: W0, easing: "cubic-bezier(.33,.45,.4,1)" });
    const legK: Keyframe[] = [], legK2: Keyframe[] = [], bodyK: Keyframe[] = [];
    const N = Math.ceil((WALK / P) * 16);
    for (let i = 0; i <= N; i++) {
      const tm = (i / N) * WALK, f = i / N;
      const env = f < SETTLE ? 1 : Math.max(0, 1 - (f - SETTLE) / (1 - SETTLE)) ** 1.5;
      const ph = (2 * Math.PI * tm) / P;
      const ang = 30 * env * Math.sin(ph);
      legK.push({ transform: `rotate(${ang}deg)`, offset: f });
      legK2.push({ transform: `rotate(${-ang}deg)`, offset: f });
      bodyK.push({ transform: `translateY(${-g.bob * 2.2 * env * Math.abs(Math.cos(ph))}px) rotate(${-5 * env}deg)`, offset: f });
    }
    A(legA.current, legK, { duration: WALK, delay: W0 });
    A(legB.current, legK2, { duration: WALK, delay: W0 });
    A(bobber.current, bodyK, { duration: WALK, delay: W0 });
    // 2. he plants the flag beside the tree (2.75s → 3.3s)
    A(flag.current, [{ transform: `translateY(${-g.lift}px)` }, { transform: "translateY(0)" }], { duration: 550, delay: W0 + WALK + 150, easing: "cubic-bezier(.5,0,.3,1)" });
    // 3. the yellow shrinks into the sun shape, the name stays below (3.6s → 5.0s)
    const CUT = W0 + WALK + 950;
    const SHRINK = 1400;
    A(sun.current, [{ transform: `scale(${g.s})` }, { transform: "scale(1)" }], { duration: SHRINK, delay: CUT, easing: "cubic-bezier(.7,0,.22,1)" });
    A(sunFill.current, [{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: SHRINK, delay: CUT });
    A(text.current, [{ opacity: 1, clipPath: "inset(0 50% 0 50%)" }, { opacity: 1, clipPath: "inset(0 0% 0 0%)" }], { duration: 800, delay: CUT + SHRINK * 0.55, easing: "cubic-bezier(.45,0,.2,1)" });
    // 4. the logo glides to its place (5.1s → 6.2s)
    const MOVE = CUT + 1500;
    A(logo.current, [{ transform: `translate(${g.dx}px,${g.dy}px)` }, { transform: "translate(0,0)" }], { duration: 1100, delay: MOVE, easing: smooth });
    A(glow.current, [{ opacity: 0 }, { opacity: 1 }], { duration: 1200, delay: MOVE + 700, easing: "ease-out" });
    // 5. the title types in, the subtitle follows word by word, the buttons rise
    const TYPE = MOVE + 850;
    const tChars = graphemes(t.home.title);
    const lWords = t.home.body.split(/(\s+)/);
    at(TYPE, () => {
      setCaret("title");
      let i = 0;
      const step = () => {
        if (stopped) return;
        i++;
        setTitle(tChars.slice(0, i).join(""));
        if (i < tChars.length) timers.push(window.setTimeout(step, 42));
        else timers.push(window.setTimeout(() => {
          setCaret("lead");
          let w = 0;
          const wstep = () => {
            if (stopped) return;
            w += 2; // a word plus the space after it
            setLead(lWords.slice(0, w).join(""));
            if (w < lWords.length) timers.push(window.setTimeout(wstep, 36));
            else {
              setCaret("");
              const bs = btns.current ? [...btns.current.children] : [];
              bs.forEach((b, k) => A(b, [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: 700, delay: 120 + k * 140, easing: "cubic-bezier(.2,.7,.2,1)" }));
              timers.push(window.setTimeout(finish, 120 + bs.length * 140 + 750));
            }
          };
          wstep();
        }, 220));
      };
      step();
    });

    function finish() {
      if (stopped) return;
      stopped = true;
      timers.splice(0).forEach(clearTimeout);
      anims.splice(0).forEach((a) => a.cancel());
      for (const el of [logo.current, sun.current, walker.current, bobber.current, flag.current, legA.current, legB.current]) if (el) el.style.transform = "";
      window.__jbHero = "done";
      setTitle(null); setLead(null); setCaret("");
      setPhase("done");
    }
    // a tap on the hero skips to the end
    const h = hero.current;
    h?.addEventListener("pointerdown", finish);
    return () => { h?.removeEventListener("pointerdown", finish); if (!stopped) { stopped = true; timers.forEach(clearTimeout); anims.forEach((a) => a.cancel()); } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  return (
    <section className="hero" ref={hero} data-phase={phase}>
      <div className="wrap hero-in">
        <div className="hero-logo" ref={logo}>
          <span className="sunglow" ref={glow} aria-hidden="true" />
          <div className="lg" ref={stack} role="img" aria-label={t.org}>
            <div ref={sun} className="lg-suns" style={{ transformOrigin: `${SUN_X * 100}% ${SUN_Y * 100}%` }}>
              <img className="lg-sun" src={sunImg} alt="" width={907} height={1160} />
              <img ref={sunFill} className="lg-sunfill" src={sunFillImg} alt="" width={907} height={1160} />
            </div>
            <div className="lg-ground" aria-hidden="true" />
            <img ref={text} className="lg-text" src={textImg} alt="" width={907} height={1160} />
            <img className="lg-tree" src={treeImg} alt="" width={907} height={1160} />
            <div className="lg-walker" ref={walker}>
              <div className="lg-bob" ref={bobber} style={{ transformOrigin: FEET }}>
                <img ref={flag} className="lg-flag" src={flagImg} alt="" width={907} height={1160} />
                <img ref={legA} className="lg-leg" src={legAImg} alt="" width={907} height={1160} style={{ transformOrigin: HIP_A }} />
                <img ref={legB} className="lg-leg" src={legBImg} alt="" width={907} height={1160} style={{ transformOrigin: HIP_B }} />
                <img className="lg-boy" src={boyUpImg} alt="" width={907} height={1160} />
              </div>
            </div>
          </div>
        </div>
        <div className="hero-copy">
          <h1><Typed text={t.home.title} shown={title} caret={caret === "title"} /></h1>
          <p className="lead"><Typed text={t.home.body} shown={lead} caret={caret === "lead"} /></p>
          <div className="btns" ref={btns}>
            <Link to="donate" className="btn btn-gold">{t.home.donate}</Link>
            <Link to="join" className="btn btn-line">{t.home.join}</Link>
          </div>
        </div>
      </div>
    </section>
  );
}

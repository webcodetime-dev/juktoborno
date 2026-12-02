/*
  Opening title sequence, after the one on Mohammad Emran's portfolio:
  a gold dot drops and bounces, a stem grows out of it ("!"), the stem tips
  over, the dot rolls to the end and JUKTO BORNO ORG tumbles in letter by
  letter. Then the letters flip away, the curtain fades and the home page
  rises in. Plays once per visit (per tab), only on the home page.
*/

const KEY = "jb-intro-seen";
const ALWAYS = import.meta.env.VITE_INTRO_ALWAYS === "1";

function shouldPlay() {
  try {
    if (!ALWAYS && sessionStorage.getItem(KEY)) return false;
  } catch { /* storage blocked: still play */ }
  const path = location.pathname.replace(/\/+$/, "");
  const hash = location.hash.replace(/^#/, "");
  if (path !== "" || (hash && hash !== "home")) return false;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  return typeof Element.prototype.animate === "function";
}

export function startIntro() {
  if (!shouldPlay()) return;
  try { sessionStorage.setItem(KEY, "1"); } catch { /* ignore */ }

  const root = document.documentElement;
  root.classList.add("jb-intro");
  window.__jbHero = "pending"; // the home hero plays its own sequence after this one

  const veil = document.createElement("div");
  veil.className = "jbi-veil";
  veil.setAttribute("aria-hidden", "true");

  const nm = document.createElement("div");
  nm.className = "jbi-name";
  nm.setAttribute("aria-hidden", "true");
  const lines = innerWidth < 640 ? ["JUKTO", "BORNO", "ORG"] : ["JUKTO BORNO", "ORG"];
  nm.innerHTML =
    lines
      .map((ln, i) => {
        const chars = [...ln].map((c) => (c === " " ? '<span class="sp"></span>' : `<span class="ch">${c}</span>`)).join("");
        return `<span class="ln">${chars}${i === lines.length - 1 ? '<span class="dot"></span>' : ""}</span>`;
      })
      .join("") + '<span class="stem"></span>';

  const skip = document.createElement("button");
  skip.type = "button";
  skip.className = "jbi-skip";
  skip.textContent = "Skip";

  document.body.append(veil, nm, skip);

  const dot = nm.querySelector<HTMLElement>(".dot")!;
  const stem = nm.querySelector<HTMLElement>(".stem")!;
  const chs = [...nm.querySelectorAll<HTMLElement>(".ch")];
  const timers: number[] = [];
  const anims: Animation[] = [];
  const at = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms));
  const A = (el: Element, k: Keyframe[], o: KeyframeAnimationOptions) => {
    const a = el.animate(k, o);
    anims.push(a);
    return a;
  };
  let done = false;

  function reveal() {
    root.classList.remove("jb-intro");
    root.classList.add("jb-reveal");
    window.__jbHero = "go";
    dispatchEvent(new Event("jb:intro-done"));
    window.setTimeout(() => root.classList.remove("jb-reveal"), 2400);
  }

  function finish() {
    if (done) return;
    done = true;
    timers.splice(0).forEach(clearTimeout);
    anims.splice(0).forEach((a) => a.cancel());
    veil.remove();
    nm.remove();
    skip.remove();
    removeEventListener("keydown", onKey);
  }

  // Skip: quick fade, then the normal page reveal
  function skipNow() {
    if (done) return;
    timers.splice(0).forEach(clearTimeout);
    for (const el of [veil, nm, skip]) el.animate([{ opacity: getComputedStyle(el).opacity }, { opacity: 0 }], { duration: 280, fill: "forwards" });
    reveal();
    window.setTimeout(finish, 300);
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" || e.key === "Enter" || e.key === " ") skipNow();
  };
  skip.addEventListener("click", skipNow);
  veil.addEventListener("click", skipNow);
  addEventListener("keydown", onKey);

  function run() {
    if (done) return;
    chs.forEach((c) => (c.style.opacity = "0"));
    stem.style.opacity = "0";
    const nr = nm.getBoundingClientRect();
    nm.style.transform = `translate(${(innerWidth - nr.width) / 2}px,${(innerHeight - nr.height) / 2}px)`;
    const fs = parseFloat(getComputedStyle(nm).fontSize);
    stem.style.left = dot.offsetLeft + dot.offsetWidth / 2 - 0.075 * fs + "px";
    stem.style.top = dot.offsetTop - 0.66 * fs + "px";
    const dr = dot.getBoundingClientRect();
    const cdx = innerWidth / 2 - (dr.left + dr.width / 2);
    const cdy = innerHeight / 2 - (dr.top + dr.height / 2) + fs * 0.2;
    const tf = (x: number, y: number) => `translate(${x}px,${y}px)`;
    const fall = "cubic-bezier(.55,0,1,.45)";
    const land = "cubic-bezier(0,.55,.45,1)";
    dot.style.opacity = "1";

    // 1. the dot drops into the middle and bounces
    A(dot, [
      { transform: tf(cdx, cdy - innerHeight * 0.5), easing: fall },
      { transform: tf(cdx, cdy), offset: 0.42, easing: land },
      { transform: tf(cdx, cdy - fs * 0.55), offset: 0.62, easing: fall },
      { transform: tf(cdx, cdy), offset: 0.8, easing: land },
      { transform: tf(cdx, cdy - fs * 0.14), offset: 0.9, easing: fall },
      { transform: tf(cdx, cdy) },
    ], { duration: 1100, delay: 300, fill: "both" });

    // 2. a stem grows out of it: "!"
    at(1450, () => {
      stem.style.opacity = "1";
      A(stem, [{ transform: `${tf(cdx, cdy)} scaleY(0)` }, { transform: `${tf(cdx, cdy)} scaleY(1)` }], { duration: 260, easing: "cubic-bezier(.2,1.5,.4,1)", fill: "both" });
    });

    // 3. the stem tips over, the dot rolls to the end, the name tumbles in
    at(1900, () => {
      A(stem, [
        { transform: `${tf(cdx, cdy)} rotate(0)`, opacity: 1 },
        { transform: `${tf(cdx + fs * 0.35, cdy - fs * 0.05)} rotate(78deg)`, opacity: 1, offset: 0.45 },
        { transform: `${tf(cdx * 0.4, cdy + fs * 1.2)} rotate(200deg)`, opacity: 0 },
      ], { duration: 900, easing: "cubic-bezier(.4,0,.6,1)", fill: "both" });
      A(dot, [{ transform: tf(cdx, cdy) }, { transform: tf(cdx * 0.5, cdy * 0.5 - fs * 0.45), offset: 0.5 }, { transform: "none" }], { duration: 1100, delay: 400, easing: "cubic-bezier(.45,0,.2,1)", fill: "both" });
      chs.forEach((c, i) => {
        const s = i * 37 + 3;
        const r = (k: number) => (((Math.sin(s * k) * 43758.5453) % 1) + 1) % 1;
        c.style.opacity = "1";
        A(c, [
          { transform: `translate(${(r(1) - 0.5) * 1.4 * fs}px,${-(0.5 + r(2)) * fs}px) rotate(${(r(3) - 0.5) * 160}deg) rotateX(75deg)`, opacity: 0 },
          { opacity: 1, offset: 0.25 },
          { transform: "none", opacity: 1 },
        ], { duration: 760, delay: 120 + i * 62, easing: "cubic-bezier(.2,1.25,.4,1)", fill: "both" });
      });
    });

    // 4. hold, then the letters flip away one by one and the curtain lifts
    const out = 2020 + chs.length * 62 + 1500;
    at(out, () => {
      chs.forEach((c, i) => A(c, [{ transform: "none", opacity: 1 }, { transform: "rotateX(90deg) translateY(-.1em)", opacity: 0 }], { duration: 340, delay: i * 40, easing: "cubic-bezier(.5,0,.75,0)", fill: "forwards" }));
      A(dot, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(.2)" }], { duration: 320, delay: chs.length * 40, fill: "forwards" });
      A(skip, [{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: "forwards" });
    });
    // 5. the home page rises in under the fading curtain
    const lift = out + chs.length * 40 + 260;
    at(lift, () => {
      A(veil, [{ opacity: 1 }, { opacity: 0 }], { duration: 900, easing: "ease", fill: "forwards" });
      reveal();
    });
    at(lift + 950, finish);
  }

  // Wait for the display font so the letters measure right (but never long)
  const fontReady = document.fonts?.load ? document.fonts.load('800 100px "Anek Latin Variable"', "JUKTOBRNG") : Promise.resolve();
  Promise.race([fontReady, new Promise((r) => setTimeout(r, 1200))]).then(() => requestAnimationFrame(run));
}

import "@fontsource-variable/figtree";
import "@fontsource-variable/fraunces/opsz.css";
import "./style.css";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import "./afterhear-device"; // registers <afterhear-device>
import type { AfterhearDevice } from "./afterhear-device";
import { Recorder, pattern, type Lights, type Pattern } from "./recorder";
import { mountRing } from "./ring";
import { mountTimeline } from "./timeline";
import { FIRMWARE, LIGHTS } from "./data";

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
if (reduce) document.documentElement.classList.add("reduce");
const $ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => root.querySelector<T>(s)!;
const $$ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => [...root.querySelectorAll<T>(s)];

const device = $<AfterhearDevice>("afterhear-device");
device.addEventListener("nowebgl", () => document.documentElement.classList.add("no-webgl"));
const rec = new Recorder();

// ---- the lights: the recorder's own, or the row of the legend that was pressed ----------
let shown: { pattern: Pattern; since: number } | null = null;
let on = false; // the device is together and listens
const DARK: Lights = { ring: new Array(12).fill(0), clip: 0, radio: 0 };
function lightsNow(): Lights {
  if (!on) return DARK;
  if (shown) {
    const s = (performance.now() - shown.since) / 1000;
    if (s < 9) return pattern(shown.pattern, s, rec.now());
    shown = null;
    markLegend(null);
  }
  return rec.lights();
}
device.lights = lightsNow;
if (import.meta.env.DEV) Object.assign(window, { rec, device });

if (!reduce) {
  const lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, anchors: true });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}

// ---- the stage: the device goes together as you scroll, then it listens ----------------
if (reduce) {
  device.progress = 1;
  on = true;
} else {
  ScrollTrigger.create({
    trigger: "#stage",
    start: "top top",
    end: "bottom bottom",
    onUpdate: (st) => {
      device.progress = st.progress;
      on = st.progress > 0.9;
    },
  });
  const tl = gsap.timeline({ scrollTrigger: { trigger: "#stage", start: "top top", end: "bottom bottom", scrub: true } });
  tl.to(".hero-copy", { autoAlpha: 0, y: -24, duration: 0.07, ease: "power1.in" }, 0.03)
    .fromTo(".note-on", { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.05 }, 0.8)
    .to(".note-on", { autoAlpha: 0, duration: 0.04 }, 0.96)
    .set({}, {}, 1);
}
ScrollTrigger.create({
  trigger: "#features",
  start: "top bottom",
  end: "top 30%",
  onUpdate: (st) => (device.shift = st.progress),
});
ScrollTrigger.create({
  trigger: "#film",
  start: "top 85%",
  end: "top 25%",
  onUpdate: (st) => (device.style.opacity = String(Math.max(0, 1 - st.progress))),
});

// each section turns the device to the part it talks about
let current: HTMLElement | null = null;
const io = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const el = e.target as HTMLElement;
      if (el === current) continue;
      current?.removeAttribute("aria-current");
      current = el;
      el.setAttribute("aria-current", "true");
      device.view = el.dataset.view ?? "idea";
      if (el.id !== "lights" && shown) {
        shown = null;
        markLegend(null);
      }
    }
  },
  { rootMargin: "-40% 0px -50% 0px" },
);
$$(".feature").forEach((el) => io.observe(el));
ScrollTrigger.create({ trigger: "#features", start: "top 60%", onLeaveBack: () => ((device.view = "hero"), (current = null)) });

// ---- the demo: the strip of sound, the ring and KEEP ------------------------------------
const drawStrip = mountTimeline($<HTMLCanvasElement>(".tl"), rec);
const showDemoRing = mountRing($("[data-ring=demo]"));
const showLegendRing = mountRing($("[data-ring=legend]"), { extras: true });
const status = $("#demo .status");
const mirror = $("[data-mirror]");
const count = $(".count");
const takes = $(".takes");
const keepBtns = $$<HTMLButtonElement>(".keep-btn");
const secs = (s: number) => `${s.toFixed(1)} s`;

function statusText() {
  const open = rec.takes[rec.takes.length - 1];
  if (rec.state === "take") return rec.closing ? "Post-roll. The take ends by itself." : "Keeping. Press KEEP again to end the take.";
  if (rec.state === "ending") return `Writing take ${open.n} to the card.`;
  return "Listening. Nothing is saved.";
}
function renderTakes() {
  takes.replaceChildren(
    ...[...rec.takes].reverse().filter((k) => k.end !== null).map((k) => {
      const li = document.createElement("li");
      const before = k.press - k.start, after = Math.max(0, k.end! - k.press);
      const name = document.createElement("span");
      name.className = "name";
      name.textContent = k.name;
      const len = document.createElement("span");
      len.className = "len";
      len.textContent = `${secs(k.end! - k.start)}: ${secs(Math.min(before, k.end! - k.start))} before the press, ${secs(after)} after`;
      li.append(name, len);
      return li;
    }),
  );
}
function onChange() {
  const text = statusText();
  if (status.textContent !== text) status.textContent = mirror.textContent = text;
  keepBtns.forEach((b) => b.classList.toggle("on", rec.state === "take"));
  renderTakes();
}
rec.addEventListener("change", onChange);
onChange();
keepBtns.forEach((b) =>
  b.addEventListener("click", () => {
    on = true;
    shown = null;
    markLegend(null);
    device.press();
    rec.keep();
  }),
);

$$<HTMLButtonElement>("[data-pre]").forEach((b) =>
  b.addEventListener("click", () => {
    rec.preroll = Number(b.dataset.pre);
    $$("[data-pre]").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
  }),
);
$$<HTMLButtonElement>("[data-post]").forEach((b) =>
  b.addEventListener("click", () => {
    rec.postroll = Number(b.dataset.post);
    $$("[data-post]").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
  }),
);
$<HTMLInputElement>("[data-past-only]").addEventListener("change", (e) => (rec.pastOnly = (e.target as HTMLInputElement).checked));

// ---- the legend of the lights ----------------------------------------------------------
const legend = $("#legend");
for (const row of LIGHTS) {
  const li = document.createElement("li");
  const b = document.createElement("button");
  b.type = "button";
  b.dataset.pattern = row.pattern;
  b.setAttribute("aria-pressed", "false");
  const sw = document.createElement("span");
  sw.className = "sw";
  sw.style.color = row.pattern === "clip" ? "var(--red)" : "var(--amber)";
  sw.style.background = "currentColor";
  const text = document.createElement("span");
  text.textContent = row.text;
  b.append(sw, text);
  b.addEventListener("click", () => {
    on = true;
    shown = { pattern: row.pattern, since: performance.now() };
    markLegend(row.pattern);
  });
  li.appendChild(b);
  legend.appendChild(li);
}
function markLegend(p: Pattern | null) {
  $$<HTMLButtonElement>("#legend button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.pattern === p)));
}

// ---- the firmware list ------------------------------------------------------------------
const fw = $("#fw");
for (const g of FIRMWARE) {
  const sec = document.createElement("section");
  const h = document.createElement("h3");
  h.textContent = g.group;
  const ul = document.createElement("ul");
  for (const f of g.items) {
    const li = document.createElement("li");
    const what = document.createElement("span");
    what.className = "what";
    what.textContent = f.what;
    const state = document.createElement("span");
    state.className = f.tested ? "state tested" : "state";
    state.textContent = f.tested ? "written, tested on a computer" : "written";
    const how = document.createElement("span");
    how.className = "how";
    how.textContent = f.how;
    li.append(what, state, how);
    ul.appendChild(li);
  }
  sec.append(h, ul);
  fw.appendChild(sec);
}

// ---- one clock for the small drawings: they run only while they are on the screen -------
const seen = new Set<Element>();
const watch = new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target))));
const strip = $(".tl-host"), demoRing = $("[data-ring=demo]"), legendRing = $("[data-ring=legend]");
[strip, demoRing, legendRing].forEach((e) => watch.observe(e));
let lastCount = "";
function tick() {
  requestAnimationFrame(tick);
  if (document.hidden) return;
  rec.tick();
  if (seen.has(strip)) drawStrip();
  if (seen.has(demoRing)) {
    showDemoRing(shown ? rec.lights() : on ? lightsNow() : rec.lights());
    const open = rec.takes[rec.takes.length - 1];
    const t = rec.now();
    const text = rec.state === "take" && open ? `${secs(open.press - open.start)} of the past, ${secs(t - open.press)} since the press` : `${Math.round(rec.fill(t))} s of the past in memory`;
    if (text !== lastCount) count.textContent = lastCount = text;
  }
  if (seen.has(legendRing)) showLegendRing(shown ? lightsNow() : rec.lights());
}
if (reduce) {
  // no running strip: draw it once, and again after each press
  drawStrip();
  const once = () => (drawStrip(), showDemoRing(rec.lights()), showLegendRing(shown ? lightsNow() : rec.lights()));
  rec.addEventListener("change", once);
  legend.addEventListener("click", once);
  setInterval(() => (rec.tick(), once()), 1000);
  once();
} else requestAnimationFrame(tick);

// ---- the film: muted while it is on the screen, sound only on a press ----------------------
const film = $<HTMLVideoElement>("#film-video");
const playBtn = $<HTMLButtonElement>("[data-film-play]");
const soundBtn = $<HTMLButtonElement>("[data-film-sound]");
let filmInView = false, filmStopped = reduce; // a press of Pause wins over the scroll
const showFilm = () => {
  playBtn.textContent = film.paused ? "Play" : "Pause";
  playBtn.setAttribute("aria-pressed", String(!film.paused));
  soundBtn.textContent = film.muted ? "Sound on" : "Sound off";
  soundBtn.setAttribute("aria-pressed", String(!film.muted));
};
const playFilm = () => film.play().catch(() => showFilm());
["play", "pause", "volumechange"].forEach((e) => film.addEventListener(e, showFilm));
new IntersectionObserver(
  ([e]) => {
    filmInView = e.isIntersecting;
    if (!filmInView) film.pause();
    else if (!filmStopped) playFilm();
  },
  { threshold: 0.4 },
).observe(film);
function togglePlay() {
  filmStopped = !film.paused;
  if (filmStopped) film.pause();
  else playFilm();
}
playBtn.addEventListener("click", togglePlay);
film.addEventListener("click", togglePlay);
soundBtn.addEventListener("click", () => {
  film.muted = !film.muted;
  if (!film.muted && film.paused) {
    filmStopped = false;
    playFilm();
  }
});
showFilm();

import "./style.css";
import type { AfterhearDevice } from "./afterhear-device";
import { Recorder, pattern, type Lights, type Pattern } from "./recorder";
import { mountRing } from "./ring";
import { mountTimeline } from "./timeline";
import { LIGHTS } from "./data";
import { Scroller } from "./scroll";
import { mountFilm } from "./film";

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const root = document.documentElement;
if (reduce) root.classList.add("reduce");
const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)!;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const scroller = new Scroller();
const rec = new Recorder();

// ---- the lights: the recorder's own, or the row of the legend that was pressed -------------
let shown: { pattern: Pattern; since: number } | null = null;
let on = reduce; // the device is together and listens
const DARK: Lights = { ring: new Array(12).fill(0), clip: 0, radio: 0 };
// while the note about the lights shows, the ring runs a take, so the lights can be seen
const lightsNow = (): Lights =>
  !on ? DARK : (active as HTMLElement | null)?.dataset.view === "lights" ? pattern("take", performance.now() / 1000, rec.now()) : rec.lights();

// ---- the device: a still first, the 3D model after the first paint ------------------------
const el = $("afterhear-device");
let device: AfterhearDevice | null = null;
const state = { progress: reduce ? 1 : 0, view: reduce ? "case" : "hero", shift: 0 };
let loading = false;
function loadDevice() {
  if (loading) return;
  loading = true;
  import("./afterhear-device").then(async () => {
    device = el as AfterhearDevice;
    el.addEventListener("nowebgl", () => root.classList.add("no-webgl"));
    device.lights = lightsNow;
    device.progress = state.progress;
    device.view = state.view;
    device.shift = state.shift;
    measureRoom();
    await device.ready;
    root.classList.add("device-ready");
    if (import.meta.env.DEV) Object.assign(window, { rec, device });
  });
}
const kick = () => loadDevice();
for (const ev of ["scroll", "pointerdown", "touchstart", "keydown"]) addEventListener(ev, kick, { once: true, passive: true });
// a phone waits for the first touch or scroll (or 6 s), so the first screen costs no 3D at all
const later = matchMedia("(pointer: coarse), (max-width: 959px)").matches ? 6000 : 300;
addEventListener("load", () => setTimeout(() => ("requestIdleCallback" in window ? requestIdleCallback(kick, { timeout: 1500 }) : kick()), later));
// on a phone the device sits in the room above the words: above the hero words first, then above
// the tallest note. Measured on resize, given to the device as the top and bottom of that room.
function measureRoom() {
  if (!device || wide.matches) return;
  const head = 64;
  const heroTop = hero.offsetTop; // both measured in the sticky stage, which starts at the top like the canvas
  const noteTop = Math.min(...notes.map((n) => n.offsetTop));
  device.room = { hero: [head, heroTop - 8], notes: [head, noteTop - 36] };
}
addEventListener("resize", () => requestAnimationFrame(measureRoom));
document.fonts?.ready.then(() => measureRoom());
function setDevice<K extends keyof typeof state>(k: K, v: (typeof state)[K]) {
  if (state[k] === v) return;
  state[k] = v;
  if (device) (device as unknown as Record<string, unknown>)[k] = v;
}

// smooth wheel scrolling on a desktop; a phone keeps its own scroll
if (!reduce && matchMedia("(pointer: fine)").matches)
  import("lenis").then(({ default: Lenis }) => {
    const lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 0.9, anchors: true });
    const raf = (t: number) => (lenis.raf(t), requestAnimationFrame(raf));
    requestAnimationFrame(raf);
  });

// ---- the stage: the device goes together, then each note turns it to its part -------------
const stage = $("#stage");
const sticky = $(".stage-sticky");
const hero = $(".hero-copy");
const notes = $$<HTMLElement>(".note");
const leader = $<SVGSVGElement>(".leader");
const dot = $<SVGCircleElement>(".led", leader);
const wide = matchMedia("(min-width: 960px)");
const ASM = 0.3; // the part of the stage in which the device goes together
const N0 = 0.33, N1 = 0.985; // the notes share the rest
const span = (N1 - N0) / notes.length;
const vis = new Map<HTMLElement, number>();
function setVis(e: HTMLElement, v: number) {
  v = Math.round(v * 100) / 100;
  if (vis.get(e) === v) return;
  vis.set(e, v);
  e.style.opacity = String(v);
  e.style.visibility = v > 0 ? "visible" : "hidden";
}
let active: HTMLElement | null = null;

if (!reduce) {
  scroller.on(stage, (p) => {
    setDevice("progress", clamp(p / ASM));
    setDevice("shift", clamp((p - 0.24) / 0.08));
    on = p > ASM * 0.9;
    setVis(hero, 1 - clamp((p - 0.01) / 0.04));
    sticky.style.setProperty("--scrim", wide.matches ? String(clamp((p - 0.28) / 0.05)) : "1");
    active = null;
    notes.forEach((n, i) => {
      const a = N0 + i * span, f = span * 0.22;
      setVis(n, clamp(Math.min((p - a) / f, (a + span - p) / f)));
      if (p >= a && p < a + span) active = n;
    });
    setDevice("view", (active as HTMLElement | null)?.dataset.view ?? (p < N0 ? "hero" : "case"));
  });
  // past the stage, the device and its still scroll away with it
  const still = $(".hero-still");
  const after = () => {
    const over = scrollY - (stage.offsetTop + stage.offsetHeight - innerHeight);
    const t = over > 0 ? `translate3d(0, ${-over}px, 0)` : "";
    for (const e of [el, still]) if (e.style.transform !== t) e.style.transform = t;
    const gone = over > innerHeight ? "0" : "";
    if (el.style.opacity !== gone) el.style.opacity = gone;
  };
  addEventListener("scroll", after, { passive: true });
  after();
  // the leader: a hair line with one elbow, from the note to a lit point on its part. On a phone it
  // drops from the part to a rule over the note; on a wide screen it runs across to the note's side.
  const poly = $<SVGPolylineElement>("polyline", leader);
  const halo = $<SVGCircleElement>(".halo", leader);
  const drawLeader = () => {
    requestAnimationFrame(drawLeader);
    const n = active;
    const v = n ? (vis.get(n) ?? 0) : 0;
    const a = n && device && v > 0 && n.dataset.anchor ? device.anchor({ part: n.dataset.anchor, at: n.dataset.at!.split(",").map(Number) as [number, number, number] }) : null;
    const o = a ? String(Math.round(v * 100) / 100) : "0";
    if (leader.style.opacity !== o) leader.style.opacity = o;
    if (!a) return;
    const r = n!.getBoundingClientRect();
    const f = (x: number) => x.toFixed(1);
    let pts: number[][];
    if (wide.matches) {
      const x = r.left - 28, y = r.top + 22;
      pts = [[a.x, a.y], [x, a.y], [x, y], [r.left - 10, y]];
    } else {
      const y = r.top - 18;
      pts = [[a.x, a.y], [a.x, y], [r.left, y]];
    }
    poly.setAttribute("points", pts.map((p) => p.map(f).join(",")).join(" "));
    for (const c of [dot, halo]) (c.setAttribute("cx", f(a.x)), c.setAttribute("cy", f(a.y)));
  };
  requestAnimationFrame(drawLeader);
}

// ---- the specifications: closed to one line per group on a phone, open on a wide screen ----------
if (wide.matches) $$<HTMLDetailsElement>("#specs details").forEach((d) => (d.open = true));

// ---- the film -----------------------------------------------------------------------------------
mountFilm(scroller, reduce);

// ---- try KEEP: the strip of sound, the ring and the key --------------------------------------
const drawStrip = mountTimeline($<HTMLCanvasElement>(".tl"), rec);
const showDemoRing = mountRing($("[data-ring=demo]"));
const showLegendRing = mountRing($("[data-ring=legend]"), { extras: true });
const status = $("#demo .status");
const count = $(".count");
const takes = $(".takes");
const keepBtn = $<HTMLButtonElement>(".keep-btn");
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
  if (status.textContent !== text) status.textContent = text;
  keepBtn.classList.toggle("on", rec.state === "take");
  renderTakes();
}
rec.addEventListener("change", onChange);
onChange();
keepBtn.addEventListener("click", () => {
  shown = null;
  markLegend(null);
  device?.press();
  rec.keep();
});

// ---- the legend of the lights ----------------------------------------------------------------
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
    shown = { pattern: row.pattern, since: performance.now() };
    markLegend(row.pattern);
  });
  li.appendChild(b);
  legend.appendChild(li);
}
function markLegend(p: Pattern | null) {
  $$<HTMLButtonElement>("#legend button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.pattern === p)));
}
function legendLights(): Lights {
  if (shown) {
    const s = (performance.now() - shown.since) / 1000;
    if (s < 9) return pattern(shown.pattern, s, rec.now());
    shown = null;
    markLegend(null);
  }
  return rec.lights();
}

// ---- one clock for the small drawings: they run only while they are on the screen -----------
const seen = new Set<Element>();
const watch = new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target))));
const strip = $(".tl"), demoRing = $("[data-ring=demo]"), legendRing = $("[data-ring=legend]");
[strip, demoRing, legendRing].forEach((e) => watch.observe(e));
let lastCount = "";
function tick() {
  requestAnimationFrame(tick);
  if (document.hidden) return;
  rec.tick();
  if (seen.has(strip)) drawStrip();
  if (seen.has(demoRing)) {
    showDemoRing(rec.lights());
    const open = rec.takes[rec.takes.length - 1];
    const t = rec.now();
    const text = rec.state === "take" && open ? `${secs(open.press - open.start)} of the past, ${secs(t - open.press)} since the press` : `${Math.round(rec.fill(t))} s of the past in memory`;
    if (text !== lastCount) count.textContent = lastCount = text;
  }
  if (seen.has(legendRing)) showLegendRing(legendLights());
}
if (reduce) {
  // no running strip: draw it once a second, and after each press
  const once = () => (drawStrip(), showDemoRing(rec.lights()), showLegendRing(legendLights()));
  rec.addEventListener("change", once);
  legend.addEventListener("click", once);
  setInterval(() => (rec.tick(), once()), 1000);
  once();
} else requestAnimationFrame(tick);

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

// ---- the lights of the device on the stage -----------------------------------------------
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

// ---- try KEEP: the strip of sound, the key in its ring, the takes --------------------------
const drawStrip = mountTimeline($<HTMLCanvasElement>(".tl"), rec);
const showDemoRing = mountRing($("[data-ring=demo]"), { cap: false });
const showLegendRing = mountRing($("[data-ring=legend]"), { extras: true });
const stateName = $(".state-name");
const stateWord = $("span", stateName);
const stateLine = $(".state-line");
const live = $("#demo-live");
const takes = $(".takes");
const takesN = $(".takes-n");
const empty = $(".takes-empty");
const keyBtn = $<HTMLButtonElement>(".key");
const secs = (s: number) => `${s.toFixed(1)} s`;

// a short tap you can feel: vibrate where there is one (Android); on an iPhone (iOS 18 and
// later) the tap of a switch's label gives the system haptic
let tapSwitch: HTMLLabelElement | null = null;
function buzz() {
  if ("vibrate" in navigator) return void navigator.vibrate(12);
  if (!tapSwitch) {
    tapSwitch = document.createElement("label");
    tapSwitch.className = "vh";
    tapSwitch.setAttribute("aria-hidden", "true");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("switch", "");
    input.tabIndex = -1;
    tapSwitch.append(input);
    $(".key-wrap").append(tapSwitch); // beside the key, so its focus never scrolls the page
  }
  tapSwitch.click();
  keyBtn.focus({ preventScroll: true });
}

let lastWord = "", lastLine = "", lastTakes = "";
function word() {
  if (rec.state === "take") return rec.closing ? "Ending" : "Keeping";
  if (rec.state === "ending") return "Saving";
  return "Listening";
}
function line(t: number) {
  const open = rec.takes[rec.takes.length - 1];
  if (rec.state === "take" && open) return `<b>${secs(open.press - open.start)}</b> of the past, <b>${secs(t - open.press)}</b> since. Press again to end.`;
  if (rec.state === "ending" && open) return `Take ${open.n} goes to the card.`;
  return `The last <b>${Math.round(rec.fill(t))} s</b> are in memory. Nothing is saved.`;
}
function takeRow(k: (typeof rec.takes)[number], t: number) {
  const end = k.end ?? t;
  const total = end - k.start, before = k.press - k.start, after = Math.max(0, end - k.press);
  const li = document.createElement("li");
  if (k.end === null) li.className = "open";
  li.innerHTML = `<span class="t-name">Take ${k.n}</span><span class="t-len">${secs(total)}</span><span class="t-meta">${secs(before)} before the press, ${secs(after)} after</span><span class="t-bar" aria-hidden="true"><i class="past" style="width:${(100 * before) / total}%"></i><i class="after" style="width:${(100 * after) / total}%"></i></span>`;
  return li;
}
// the list: rebuilt only when what it shows changes (a running take, ten times a second)
function renderTakes(t = rec.now()) {
  const list = [...rec.takes].reverse();
  const sig = list.map((k) => `${k.n}:${(k.end ?? t).toFixed(1)}${k.end === null ? "o" : ""}`).join();
  if (sig === lastTakes) return;
  const added = list.length && !lastTakes.startsWith(`${list[0].n}:`);
  lastTakes = sig;
  const rows = list.map((k) => takeRow(k, t));
  if (!added) rows.forEach((r) => (r.style.animation = "none"));
  takes.replaceChildren(...rows);
  empty.hidden = list.length > 0;
  const done = rec.takes.filter((k) => k.end !== null).length;
  takesN.textContent = done ? `${done}` : "";
}
function renderState(t = rec.now()) {
  const w = word();
  if (w !== lastWord) {
    lastWord = w;
    stateWord.textContent = w;
    stateName.classList.toggle("on", rec.state === "take");
    keyBtn.classList.toggle("on", rec.state === "take");
    keyBtn.setAttribute("aria-pressed", String(rec.state === "take"));
  }
  const l = line(t);
  if (l !== lastLine) stateLine.innerHTML = lastLine = l;
}
function announce() {
  const open = rec.takes[rec.takes.length - 1];
  if (rec.state === "listening") return; // the saved take stays the last thing said
  live.textContent =
    rec.state === "take" ? `Keeping. The take holds the ${Math.round(open.press - open.start)} seconds before the press and goes on until you press KEEP again.`
    : rec.state === "ending" ? `Take ${open.n} saved, ${secs(open.end! - open.start)}.`
    : "Listening.";
}
rec.addEventListener("change", () => (renderState(), renderTakes(), announce()));
renderState();
renderTakes();
keyBtn.addEventListener("pointerdown", () => keyBtn.classList.add("down"));
for (const ev of ["pointerup", "pointercancel", "pointerleave"]) keyBtn.addEventListener(ev, () => keyBtn.classList.remove("down"));
let touch = false;
keyBtn.addEventListener("pointerdown", (e) => (touch = e.pointerType === "touch"));
keyBtn.addEventListener("click", () => {
  if (touch) buzz();
  keyBtn.classList.remove("hit");
  void keyBtn.offsetWidth; // start the ripple again
  keyBtn.classList.add("hit");
  device?.press();
  rec.keep();
});

// ---- the legend of the lights: one ring, one line, a row of states ---------------------------
const legend = $("#legend");
const lightText = $(".light-text");
let shown: { pattern: Pattern; since: number } = { pattern: "take", since: performance.now() };
for (const row of LIGHTS) {
  const li = document.createElement("li");
  const b = document.createElement("button");
  b.type = "button";
  b.dataset.pattern = row.pattern;
  if (row.pattern === "clip" || row.pattern === "radio") {
    const sw = document.createElement("span");
    sw.className = "sw";
    sw.style.color = row.pattern === "clip" ? "var(--red)" : "var(--radio)";
    b.append(sw);
  }
  b.append(row.label);
  b.addEventListener("click", () => pick(row.pattern));
  li.appendChild(b);
  legend.appendChild(li);
}
function pick(p: Pattern) {
  shown = { pattern: p, since: performance.now() };
  $$<HTMLButtonElement>("#legend button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.pattern === p)));
  lightText.textContent = LIGHTS.find((r) => r.pattern === p)!.text;
}
pick("take");
const legendLights = (): Lights => pattern(shown.pattern, (performance.now() - shown.since) / 1000, rec.now());

// ---- one clock for the small drawings: they run only while they are on the screen -----------
const seen = new Set<Element>();
const watch = new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target))));
const strip = $(".tl"), demoRing = $("[data-ring=demo]"), legendRing = $("[data-ring=legend]");
[strip, demoRing, legendRing, $(".takes-box")].forEach((e) => watch.observe(e));
function tick() {
  requestAnimationFrame(tick);
  if (document.hidden) return;
  rec.tick();
  if (seen.has(strip)) drawStrip();
  if (seen.has(demoRing)) (showDemoRing(rec.lights()), renderState());
  if (seen.has($(".takes-box")) && rec.state === "take") renderTakes();
  if (seen.has(legendRing)) showLegendRing(legendLights());
}
if (reduce) {
  // no running strip: draw it once a second, and after each press
  const once = () => (drawStrip(), showDemoRing(rec.lights()), showLegendRing(legendLights()), renderState(), renderTakes());
  rec.addEventListener("change", once);
  legend.addEventListener("click", once);
  setInterval(() => (rec.tick(), once()), 1000);
  once();
} else requestAnimationFrame(tick);

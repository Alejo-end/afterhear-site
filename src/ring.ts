// The ring of twelve lights round the KEEP key, as a small drawing. Each lit light is drawn as
// an LED seen through the frosted top: a pale core in a soft violet glow. mountRing(host) returns
// the function that shows a set of lights.
import { LEDS, type Lights } from "./recorder";

const NS = "http://www.w3.org/2000/svg";
const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};
let ids = 0;

export function mountRing(host: HTMLElement, opts: { cap?: boolean } = {}) {
  const id = `ledglow${++ids}`;
  const svg = el("svg", { viewBox: "-22 -22 44 44", class: "ring-svg", "aria-hidden": "true" });
  // the glow: the LED colour, fading out through the nylon
  const defs = el("defs", {});
  const grad = el("radialGradient", { id });
  for (const [o, a] of [["0", 0.75], ["0.4", 0.38], ["1", 0]] as const) {
    const s = el("stop", { offset: o, "stop-opacity": a });
    s.style.stopColor = "var(--led)";
    grad.append(s);
  }
  defs.append(grad);
  svg.append(defs, el("circle", { r: 19.6, class: "seat" }));
  if (opts.cap !== false) svg.append(el("circle", { r: 11.6, class: "cap" }));
  const light = (x: number, y: number, r: number) => {
    svg.append(el("circle", { cx: x, cy: y, r, class: "led-off" }));
    const g = el("g", { opacity: 0 });
    g.append(el("circle", { cx: x, cy: y, r: r * 2.4, fill: `url(#${id})` }));
    g.append(el("circle", { cx: x, cy: y, r: r * 0.72, class: "led" }));
    svg.append(g);
    return g;
  };
  const dots: SVGElement[] = [];
  for (let i = 0; i < LEDS; i++) {
    const a = (i / LEDS) * Math.PI * 2;
    dots.push(light(Math.sin(a) * 16, -Math.cos(a) * 16, 1.9));
  }
  host.appendChild(svg);
  let last = "";
  return (l: Lights) => {
    const sig = l.ring.map((v) => Math.round(v * 20)).join();
    if (sig === last) return;
    last = sig;
    for (let i = 0; i < LEDS; i++) dots[i].setAttribute("opacity", Math.pow(l.ring[i], 0.6).toFixed(2));
  };
}

// The ring of twelve lights round the KEEP key, with CLIP and RADIO beside it, as a small
// drawing. mountRing(host) returns the function that shows a set of lights on it.
import { LEDS, type Lights } from "./recorder";

const NS = "http://www.w3.org/2000/svg";
const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};

export function mountRing(host: HTMLElement, opts: { extras?: boolean } = {}) {
  const extras = opts.extras ?? false;
  const svg = el("svg", { viewBox: extras ? "-22 -22 62 44" : "-22 -22 44 44", class: "ring-svg", "aria-hidden": "true" });
  svg.append(el("circle", { r: 19.6, class: "seat" }), el("circle", { r: 11.6, class: "cap" }));
  const dots: SVGElement[] = [];
  for (let i = 0; i < LEDS; i++) {
    const a = (i / LEDS) * Math.PI * 2;
    const x = Math.sin(a) * 16, y = -Math.cos(a) * 16;
    svg.append(el("circle", { cx: x, cy: y, r: 1.9, class: "led-off" }));
    const d = el("circle", { cx: x, cy: y, r: 1.9, class: "led", opacity: 0 });
    svg.append(d);
    dots.push(d);
  }
  let clip: SVGElement | null = null, radio: SVGElement | null = null;
  if (extras) {
    for (const [name, y] of [["CLIP", -5], ["RADIO", 5]] as const) {
      svg.append(el("circle", { cx: 26, cy: y, r: 1.5, class: "led-off" }));
      const d = el("circle", { cx: 26, cy: y, r: 1.5, class: name === "CLIP" ? "led clip" : "led", opacity: 0 });
      const t = el("text", { x: 29.4, y: y + 1.2 });
      t.textContent = name;
      svg.append(d, t);
      if (name === "CLIP") clip = d;
      else radio = d;
    }
  }
  host.appendChild(svg);
  let last = "";
  return (l: Lights) => {
    const sig = l.ring.map((v) => Math.round(v * 20)).join() + l.clip + l.radio;
    if (sig === last) return;
    last = sig;
    for (let i = 0; i < LEDS; i++) dots[i].setAttribute("opacity", Math.pow(l.ring[i], 0.6).toFixed(2));
    clip?.setAttribute("opacity", String(l.clip));
    radio?.setAttribute("opacity", String(l.radio));
  };
}

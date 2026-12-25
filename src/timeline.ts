// The strip of sound in the demo: time runs to the left, the right edge is now. The last 25
// seconds are the ring of the past. Older sound is gone. Sound inside a take is amber.
import { RING_S, level, type Recorder } from "./recorder";

const SPAN = 31; // seconds across the strip
const STEP = 0.125; // one bar of sound

export function mountTimeline(canvas: HTMLCanvasElement, rec: Recorder) {
  const c = canvas.getContext("2d")!;
  const css = getComputedStyle(document.documentElement);
  const col = (n: string) => css.getPropertyValue(n).trim();
  const INK = col("--ink-2"), GOLD = col("--amber"), MUTE = col("--mute"), FAINT = col("--faint"), AMBER = col("--amber");
  let w = 0, h = 0, dpr = 1;
  const size = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  };
  new ResizeObserver(() => (size(), draw())).observe(canvas);

  function draw() {
    if (!w) return;
    const t = rec.now();
    rec.tick(t);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    const pad = 12, base = h - 30, mid = (base + 8) / 2, amp = (base - 16) / 2;
    const px = (w - pad * 2) / SPAN;
    const x = (time: number) => w - pad - (t - time) * px;
    const fill = rec.fill(t);

    // the part of the ring that a take would hold now
    const pre = Math.min(rec.preroll, fill);
    if (rec.state === "listening") {
      c.fillStyle = "rgba(243, 154, 30, 0.08)";
      c.fillRect(x(t - pre), 8, pre * px, base - 8);
    }
    // the sound
    const first = Math.floor((t - SPAN) / STEP) * STEP;
    const bw = Math.max(1, px * STEP - 1.2);
    for (let s = first; s <= t; s += STEP) {
      const xx = x(s);
      if (xx < pad - 2) continue;
      const age = t - s;
      const kept = rec.takes.some((k) => s >= k.start && s <= (k.end ?? t));
      const v = Math.max(0.03, level(s)) * amp;
      if (kept) {
        c.globalAlpha = 1;
        c.fillStyle = GOLD;
      } else if (age <= fill) {
        c.globalAlpha = 0.9;
        c.fillStyle = INK;
      } else {
        c.globalAlpha = Math.max(0, 0.3 * (1 - (age - fill) / (SPAN - RING_S)));
        c.fillStyle = MUTE;
      }
      c.fillRect(xx - bw / 2, mid - v, bw, v * 2);
    }
    c.globalAlpha = 1;
    // each KEEP press
    c.font = `600 10px ${css.getPropertyValue("--sans")}`;
    c.textBaseline = "top";
    for (const k of rec.takes) {
      const xx = x(k.press);
      if (xx < pad) continue;
      c.fillStyle = AMBER;
      c.fillRect(xx - 0.75, 6, 1.5, base - 6);
      c.textAlign = xx > w - 46 ? "right" : "left";
      c.fillText("KEEP", xx + (xx > w - 46 ? -5 : 5), 6);
    }
    // the ring of the past, as a rule under the sound
    c.fillStyle = FAINT;
    c.fillRect(pad, base + 7, w - pad * 2, 1);
    c.fillStyle = GOLD;
    c.fillRect(x(t - fill), base + 6, fill * px, 2);
    c.fillRect(x(t - fill), base + 2, 1.5, 9);
    c.fillRect(w - pad - 1.5, base + 2, 1.5, 9);
    c.fillStyle = MUTE;
    c.font = `500 11px ${css.getPropertyValue("--sans")}`;
    c.textAlign = "left";
    c.fillText(`${Math.round(fill)} s ago`, x(t - fill), base + 15);
    c.textAlign = "right";
    c.fillText("now", w - pad, base + 15);
    if (x(t - fill) - pad > 64) {
      c.textAlign = "left";
      c.fillStyle = FAINT;
      c.fillText("gone", pad, base + 15);
    }
  }
  size();
  return draw;
}

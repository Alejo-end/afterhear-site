// The strip of sound in the demo: time runs to the left, the right edge is now. The band on the
// right is the memory, the last 25 seconds. Older sound fades away. Kept sound is in the accent.
// Drawn at the screen's own pixel density, the bars in three batches (old, memory, kept).
import { level, type Recorder } from "./recorder";

const SPAN = 32; // seconds across the strip
const STEP = 0.125; // one bar of sound

export function mountTimeline(canvas: HTMLCanvasElement, rec: Recorder) {
  const c = canvas.getContext("2d")!;
  let col: Record<string, string> = {};
  let font = "";
  const read = () => {
    const css = getComputedStyle(document.documentElement);
    const v = (n: string) => css.getPropertyValue(n).trim();
    col = { ink: v("--ink-2"), mute: v("--mute"), faint: v("--faint"), accent: v("--accent"), mem: v("--mem"), rule: v("--rule-2") };
    font = getComputedStyle(canvas).fontFamily;
  };
  read();
  // the style sheet can come after this script (WebKit runs modules early): read again once it is there
  addEventListener("load", () => (read(), draw()));
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => (read(), draw()));
  let w = 0, h = 0, dpr = 1;
  const size = () => {
    dpr = Math.min(devicePixelRatio || 1, 3);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  };
  new ResizeObserver(() => (size(), draw())).observe(canvas);
  const snap = (v: number) => Math.round(v * dpr) / dpr;

  function draw() {
    if (!w) return;
    if (!col.faint) read();
    if (!col.faint) return; // no style yet: an empty colour would throw in addColorStop
    const t = rec.now();
    rec.tick(t);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    const top = 20, base = h - 30, mid = (top + base) / 2, amp = (base - top) / 2 - 2;
    const px = w / SPAN;
    const x = (time: number) => w - (t - time) * px;
    const fill = rec.fill(t);
    const memX = x(t - fill);

    // the memory: a quiet band over the last 25 s
    c.fillStyle = col.mem;
    c.beginPath();
    c.roundRect(snap(memX), top - 6, w - snap(memX), base - top + 12, 8);
    c.fill();
    // each take as a band in the accent
    c.save();
    c.globalAlpha = 0.1;
    c.fillStyle = col.accent;
    for (const k of rec.takes) {
      const a = Math.max(0, x(k.start)), b = x(k.end ?? t);
      if (b <= 0) continue;
      c.beginPath();
      c.roundRect(snap(a), top - 6, Math.max(2, snap(b) - snap(a)), base - top + 12, 6);
      c.fill();
    }
    c.restore();

    // the sound, in three batches
    const old = new Path2D(), mem = new Path2D(), kept = new Path2D();
    const first = Math.floor((t - SPAN) / STEP) * STEP;
    const bw = Math.max(1, snap(px * STEP * 0.62));
    for (let s = first; s <= t; s += STEP) {
      const xx = snap(x(s) - bw / 2);
      if (xx < -bw) continue;
      const v = Math.max(1, snap(Math.max(0.035, level(s)) * amp));
      const p = rec.takes.some((k) => s >= k.start && s <= (k.end ?? t)) ? kept : t - s <= fill ? mem : old;
      p.rect(xx, snap(mid - v), bw, v * 2);
    }
    // old sound fades out to the left: one gradient, no per bar alpha
    const g = c.createLinearGradient(0, 0, memX, 0);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, col.faint);
    c.fillStyle = g;
    c.globalAlpha = 0.55;
    c.fill(old);
    c.globalAlpha = 1;
    c.fillStyle = col.ink;
    c.fill(mem);
    c.fillStyle = col.accent;
    c.fill(kept);

    // each KEEP press: a hair line with a dot and its name
    c.font = `600 10px ${font}`;
    c.textBaseline = "middle";
    for (const k of rec.takes) {
      const xx = snap(x(k.press));
      if (xx < 0) continue;
      c.fillStyle = col.accent;
      c.fillRect(xx - 0.5, 8, 1, base - 2);
      c.beginPath();
      c.arc(xx, 8, 3, 0, Math.PI * 2);
      c.fill();
      const right = xx > w - 44;
      c.textAlign = right ? "right" : "left";
      c.fillText("KEEP", xx + (right ? -7 : 7), 8.5);
    }

    // the scale, one row: gone | the last 25 s | now
    const ly = base + 18;
    c.font = `500 11px ${font}`;
    c.textBaseline = "middle";
    const nowW = c.measureText("now").width;
    const end = w - nowW - 8, m0 = snap(memX);
    c.fillStyle = col.mute;
    c.textAlign = "right";
    c.fillText("now", w, ly);
    const label = `the last ${Math.round(fill)} s`;
    const lw = c.measureText(label).width + 16;
    const cx = (m0 + end) / 2;
    c.fillStyle = col.rule;
    c.fillRect(m0, ly - 4, 1, 8);
    c.fillRect(m0, ly, Math.max(0, cx - lw / 2 - m0), 1);
    c.fillRect(cx + lw / 2, ly, Math.max(0, end - cx - lw / 2), 1);
    c.fillRect(end, ly - 4, 1, 8);
    c.fillStyle = col.mute;
    c.textAlign = "center";
    c.fillText(label, cx, ly);
    if (m0 > 56) {
      c.textAlign = "left";
      c.fillStyle = col.faint;
      c.fillText("gone", 0, ly);
    }
  }
  size();
  return draw;
}

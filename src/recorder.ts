// The "Try KEEP" demo: a toy recorder for the page. It keeps the last 25 seconds of a made up
// sound. KEEP starts a take with that past in it, a second press ends it. The page records nothing.
//
// Time is in seconds since the demo started. The sound is a quiet floor with a louder event every
// few seconds, the same every time for the same moment.

export const RING_S = 25; // seconds of the past in memory
export const LEDS = 12;
export type State = "listening" | "take" | "ending";
export type Take = { n: number; start: number; press: number; end: number | null };
export type Lights = { ring: number[] };
export type Pattern = "listening" | "take" | "ending" | "refused";

const SAVE_S = 1.2; // how long "Saving" shows after a take ends

const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** The level of the made up sound at time t, 0 to 1. */
export function level(t: number): number {
  if (t < 0) return 0;
  const floor = 0.05 + 0.03 * hash(Math.floor(t * 20));
  // one event starts in each slot of 2.6 s, some slots stay quiet
  let ev = 0;
  for (const k of [Math.floor(t / 2.6), Math.floor(t / 2.6) - 1]) {
    if (k < 0 || hash(k * 3.1) < 0.3) continue;
    const at = k * 2.6 + hash(k * 7.7) * 1.8;
    const len = 0.25 + hash(k * 5.3) * 1.5;
    const amp = 0.3 + hash(k * 9.1) * 0.65;
    const u = (t - at) / len;
    if (u < 0 || u > 1) continue;
    const env = Math.min(1, u * 14) * Math.pow(1 - u, 1.6);
    ev = Math.max(ev, amp * env * (0.72 + 0.28 * hash(Math.floor(t * 31))));
  }
  return Math.min(1, floor + ev);
}

export class Recorder extends EventTarget {
  state: State = "listening";
  takes: Take[] = [];
  private t0 = performance.now();
  private count = 0;
  private endAt = 0; // when the open take stops
  private doneAt = 0; // when it is saved
  private flashAt = -10;
  private refusedAt = -10;

  /** Seconds since the demo started. It starts with a full memory. */
  now() {
    return (performance.now() - this.t0) / 1000 + RING_S;
  }
  /** Seconds of the past in memory now. */
  fill(t = this.now()) {
    return Math.min(RING_S, t);
  }
  private get open(): Take | null {
    const last = this.takes[this.takes.length - 1];
    return last && last.end === null ? last : null;
  }

  /** The KEEP key. */
  keep() {
    const t = this.now();
    this.tick(t);
    if (this.state === "ending") {
      this.refusedAt = t; // busy: the last take is still saving
    } else if (this.state === "listening") {
      const take: Take = { n: ++this.count, start: t - this.fill(t), press: t, end: null };
      this.takes.push(take);
      if (this.takes.length > 6) this.takes.shift();
      this.state = "take";
      this.endAt = Infinity;
      this.flashAt = t;
    } else if (this.endAt === Infinity) {
      // the second press ends the take
      this.endAt = t;
      this.tick(t);
    }
    this.dispatchEvent(new Event("change"));
  }

  /** Moves the state on. Call it before you read the state. */
  tick(t = this.now()) {
    const open = this.open;
    if (this.state === "take" && open && t >= this.endAt) {
      open.end = this.endAt;
      this.state = "ending";
      this.doneAt = this.endAt + SAVE_S;
      this.dispatchEvent(new Event("change"));
    }
    if (this.state === "ending" && t >= this.doneAt) {
      this.state = "listening";
      this.dispatchEvent(new Event("change"));
    }
  }
  /** True while a take is ending after the second press. */
  get closing() {
    return this.state === "take" && this.endAt !== Infinity;
  }
  /** What the ring shows now. */
  lights(t = this.now()): Lights {
    this.tick(t);
    if (t - this.refusedAt < 0.6) return pattern("refused", t - this.refusedAt, t);
    if (this.state === "take") {
      const l = pattern("take", t, t);
      if (t - this.flashAt < 0.12) l.ring.fill(1);
      return l;
    }
    if (this.state === "ending") return pattern("ending", t, t);
    return pattern("listening", t, t);
  }
}

/** One look of the ring. s: seconds since it began, t: the sound's clock. */
export function pattern(name: Pattern, s: number, t = s): Lights {
  const r: number[] = new Array(LEDS).fill(0);
  switch (name) {
    case "listening": // a short dim blink now and then
      if (s % 2 < 0.05) r[0] = 0.45;
      break;
    case "take": { // the whole ring glows, the level on top
      const n = bar(t);
      for (let i = 0; i < LEDS; i++) r[i] = i < n ? 1 : 0.22;
      break;
    }
    case "ending": // a dot runs around the dim ring
      r.fill(0.1);
      r[Math.floor(s * 14) % LEDS] = 1;
      break;
    case "refused": // a fast flash of the whole ring
      r.fill(Math.floor(s * 12) % 2 === 0 ? 1 : 0);
      break;
  }
  return { ring: r };
}

// the level as a count of lights on the ring
function bar(t: number) {
  const v = Math.max(level(t), level(t - 0.05), level(t - 0.1));
  const db = 20 * Math.log10(Math.max(v, 1e-4));
  return Math.max(1, Math.min(LEDS, Math.round(LEDS + db / 2.5)));
}

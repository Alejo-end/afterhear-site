// A small model of what the Afterhear firmware does with sound and with its lights. It is
// not the firmware: it follows the rules in the firmware's README (the ring of the past,
// KEEP, pre-roll, post-roll, "past only", and the table of lights), so the page can show them.
//
// Time is in seconds since the model started. The sound is made up: a quiet floor with a
// louder event every few seconds, the same every time for the same moment.

export const RING_S = 25; // the ring holds 25 s at 48 kHz (24.995 s exactly)
export const LEDS = 12;
export type State = "listening" | "take" | "ending";
export type Take = { n: number; start: number; press: number; end: number | null; name: string };
export type Lights = { ring: number[]; clip: number; radio: number };
export type Pattern =
  | "listening" | "filling" | "low" | "level" | "take" | "marker" | "ending" | "refused"
  | "clock" | "battery" | "charging" | "menu" | "disk" | "clip" | "radio";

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

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

export class Recorder extends EventTarget {
  preroll = RING_S; // seconds of the past in a take
  postroll = 0; // seconds a take goes on after the press that ends it
  pastOnly = false; // KEEP saves the past up to 0.3 s before the press and nothing after
  state: State = "listening";
  takes: Take[] = [];
  private t0 = performance.now();
  private bornAt = new Date();
  private count = 0;
  private endAt = 0; // when the open take stops recording
  private doneAt = 0; // when the card has it
  private flashAt = -10;
  private refusedAt = -10;

  /** Seconds since the model started. It starts with a full ring: the device was on. */
  now() {
    return (performance.now() - this.t0) / 1000 + RING_S;
  }
  /** Seconds of the past that the ring holds now. */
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
      this.refusedAt = t; // busy: the card still writes the last take
    } else if (this.state === "listening") {
      const past = Math.min(this.preroll, this.fill(t));
      const d = new Date(this.bornAt.getTime() + (t - RING_S) * 1000);
      const name = `AH_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}_K${pad(++this.count, 4)}.wav`;
      const take: Take = { n: this.count, start: t - past, press: t, end: null, name };
      this.takes.push(take);
      if (this.takes.length > 6) this.takes.shift();
      if (this.pastOnly) {
        take.end = Math.max(take.start, t - 0.3);
        this.state = "ending";
        this.doneAt = t + 1.2;
      } else {
        this.state = "take";
        this.endAt = Infinity;
      }
      this.flashAt = t;
    } else if (this.endAt === Infinity) {
      // the second press: the take ends now, or after the post-roll
      this.endAt = t + this.postroll;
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
      this.doneAt = this.endAt + 1.2;
      this.dispatchEvent(new Event("change"));
    }
    if (this.state === "ending" && t >= this.doneAt) {
      this.state = "listening";
      this.dispatchEvent(new Event("change"));
    }
  }
  /** True while a second press was made and the post-roll runs. */
  get closing() {
    return this.state === "take" && this.endAt !== Infinity;
  }
  /** What the ring shows for the model's own state. */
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

const off = (): Lights => ({ ring: new Array(LEDS).fill(0), clip: 0, radio: 0 });

/** One row of the firmware's table of lights. s: seconds since the pattern began, t: the sound's clock. */
export function pattern(name: Pattern, s: number, t = s): Lights {
  const l = off();
  const r = l.ring;
  switch (name) {
    case "listening": // one dim LED for 50 ms every 2 s
      if (s % 2 < 0.05) r[0] = 0.45;
      break;
    case "filling": // while the ring of the past fills after start, the LED walks once around
      if (s % 2 < 0.05) r[Math.floor((s % (2 * LEDS)) / 2) % LEDS] = 0.45;
      break;
    case "low": // the same at 6 o'clock, two blinks
      if (s % 2 < 0.05 || (s % 2 > 0.2 && s % 2 < 0.25)) r[6] = 0.45;
      break;
    case "level": { // one bar around the ring
      const n = bar(t);
      for (let i = 0; i < LEDS; i++) r[i] = i < n ? 0.8 : 0;
      break;
    }
    case "take": { // the whole ring glows, the level on top
      const n = bar(t);
      for (let i = 0; i < LEDS; i++) r[i] = i < n ? 1 : 0.22;
      break;
    }
    case "marker": // a short bright flash of the whole ring
      r.fill(s % 2 < 0.12 ? 1 : 0.22);
      break;
    case "ending": { // a dot runs around the dim ring
      r.fill(0.1);
      r[Math.floor(s * 14) % LEDS] = 1;
      break;
    }
    case "refused": // a fast flash of the whole ring
      r.fill(Math.floor(s * 12) % 2 === 0 ? 1 : 0);
      break;
    case "clock": // every second LED, moving
      for (let i = 0; i < LEDS; i++) r[i] = (i + Math.floor(s * 3)) % 2 === 0 ? 0.6 : 0;
      break;
    case "battery": // the ring filled to the charge
      for (let i = 0; i < LEDS; i++) r[i] = i < 8 ? 0.7 : 0;
      break;
    case "charging": // the last LED breathes
      for (let i = 0; i < LEDS; i++) r[i] = i < 7 ? 0.7 : 0;
      r[7] = 0.15 + 0.55 * (0.5 - 0.5 * Math.cos(s * 2.4));
      break;
    case "menu": // 12, 3, 6 and 9 o'clock, the selected one bright and blinking
      r[0] = r[3] = r[6] = r[9] = 0.25;
      r[3] = Math.floor(s * 3) % 2 === 0 ? 1 : 0.25;
      break;
    case "disk": { // two LEDs opposite each other, moving slowly
      const i = Math.floor(s * 1.5) % LEDS;
      r[i] = r[(i + 6) % LEDS] = 0.7;
      break;
    }
    case "clip": { // a mic is at its own limit, here during a take
      const n = bar(t);
      for (let i = 0; i < LEDS; i++) r[i] = i < n ? 1 : 0.22;
      l.clip = 1;
      break;
    }
    case "radio":
      if (s % 2 < 0.05) r[0] = 0.45;
      l.radio = 1;
      break;
  }
  return l;
}

// the level as a count of LEDs. The firmware steps 5 dB per LED over a real mic's range; the
// made up sound has a small range, so the page steps 2.5 dB to keep the bar alive
function bar(t: number) {
  const v = Math.max(level(t), level(t - 0.05), level(t - 0.1));
  const db = 20 * Math.log10(Math.max(v, 1e-4));
  return Math.max(1, Math.min(LEDS, Math.round(LEDS + db / 2.5)));
}

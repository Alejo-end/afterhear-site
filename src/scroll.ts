// One loop for everything that follows the scroll. Each watched element reports its progress: 0 when
// its top reaches the top of the screen, 1 when its bottom reaches the bottom (the run of a sticky
// child). Positions are measured on resize only, so a frame reads scrollY and nothing else.
type Watch = { el: HTMLElement; top: number; run: number; last: number; fn: (p: number) => void };

export class Scroller {
  private list: Watch[] = [];
  private y = -1;
  constructor() {
    const measure = () => {
      const sy = scrollY;
      for (const w of this.list) {
        const r = w.el.getBoundingClientRect();
        w.top = r.top + sy;
        w.run = Math.max(1, r.height - innerHeight);
      }
      this.y = -1;
    };
    new ResizeObserver(measure).observe(document.body);
    addEventListener("resize", measure);
    document.fonts?.ready.then(measure);
    const loop = () => {
      requestAnimationFrame(loop);
      const y = scrollY;
      if (y === this.y) return;
      this.y = y;
      for (const w of this.list) {
        const p = Math.min(1, Math.max(0, (y - w.top) / w.run));
        if (p !== w.last) w.fn((w.last = p));
      }
    };
    requestAnimationFrame(loop);
    this.measure = measure;
  }
  measure: () => void;
  /** call fn with the progress of el whenever it changes */
  on(el: HTMLElement, fn: (p: number) => void) {
    this.list.push({ el, top: 0, run: 1, last: -1, fn });
    this.measure();
  }
}

// The film, moved by the scroll. A sticky stage holds a window onto the film: a canvas that draws single
// frames (tools/film.mjs makes them). A video that the scroll seeks is slow and unsteady on iOS Safari; a
// frame that is in memory draws at once. The frames come in passes (every 16th, then every 8th, and so
// on), so the whole film can be scrubbed early and grows sharper as the rest arrives. Until a frame is
// there, the nearest one that is shows, softened.
//
// The scroll is shared out by motion: each frame gets a little, and a frame that differs from the one
// before gets more (frames.json). The caption of the chapter shows under the window, one at a time.
// "Watch with sound" opens the whole film. With reduced motion the section shows one still per chapter.
import CFG from "./film.json";
import MAP from "../media/film/frames.json";
import type { Scroller } from "./scroll";

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)!;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const N = MAP.count;
const KEEP = 10; // decoded frames kept in memory (600 x 800 x 4 bytes each)

// where each frame starts on the scroll, 0..1
const at: number[] = [0];
for (let i = 1; i < N; i++) at.push(at[i - 1] + 1 + 0.12 * MAP.diff[i]);
for (let i = 0; i < N; i++) at[i] /= at[N - 1];
function frameAt(p: number) {
  let lo = 0, hi = N - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (at[mid] <= p) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}
const chapterAt = (frame: number) => {
  const t = CFG.start + frame / CFG.fps;
  let k = 0;
  CFG.chapters.forEach((ch, i) => t >= ch.from && (k = i));
  return k;
};

export function mountFilm(scroller: Scroller, reduce: boolean) {
  const section = $("#film");
  const scroll = $(".film-scroll", section);
  const win = $(".film-window", section);
  const canvas = $<HTMLCanvasElement>(".film-canvas", section);
  const caps = $<HTMLOListElement>(".film-captions", section);
  const dots = $<HTMLOListElement>(".film-dots", section);
  const loadBar = $(".film-load i", section);

  const items = CFG.chapters.map((ch) => {
    const li = document.createElement("li");
    li.textContent = ch.text;
    caps.append(li);
    const d = document.createElement("li");
    dots.append(d);
    return { li, d };
  });
  let chapter = -1;
  const showChapter = (k: number) => {
    if (k === chapter) return;
    chapter = k;
    items.forEach((it, i) => {
      it.li.classList.toggle("on", i === k);
      it.d.classList.toggle("on", i === k);
      it.d.classList.toggle("past", i < k);
    });
  };
  showChapter(0);

  const media = import("./film-media");
  media.then(({ LINEAR }) => mountLinear(section, LINEAR));

  if (reduce) {
    const list = $<HTMLOListElement>(".film-stills", section);
    list.hidden = false;
    media.then(({ FRAMES }) =>
      CFG.chapters.forEach((ch) => {
        const mid = Math.round(((ch.from + ch.to) / 2 - CFG.start) * CFG.fps);
        const li = document.createElement("li");
        li.innerHTML = `<figure><img alt="" loading="lazy" decoding="async" width="${MAP.size[0]}" height="${MAP.size[1]}"><figcaption></figcaption></figure>`;
        li.querySelector("img")!.src = FRAMES[clamp(mid, 0, N - 1)];
        li.querySelector("figcaption")!.textContent = ch.text;
        list.append(li);
      }),
    );
    return;
  }

  // the length of the scroll: CFG.screens screens of film, and one for the stage itself
  scroll.style.height = `${(CFG.screens + 1) * 100}svh`;

  // ---- the frames: fetched as files, decoded when needed, a few kept --------------------------------
  const blobs: (Blob | null)[] = new Array(N).fill(null);
  const cache = new Map<number, ImageBitmap | HTMLImageElement>();
  let got = 0;
  async function fetchAll(urls: string[]) {
    // passes: every 16th frame, then every 8th, 4th, 2nd, then the rest
    const order: number[] = [];
    const seen = new Set<number>();
    for (const step of [16, 8, 4, 2, 1])
      for (let i = 0; i < N; i += step) if (!seen.has(i)) (seen.add(i), order.push(i));
    let next = 0;
    const worker = async () => {
      while (next < order.length) {
        const i = order[next++];
        try {
          const r = await fetch(urls[i]);
          blobs[i] = await r.blob();
        } catch {
          continue;
        }
        loadBar.style.transform = `scaleX(${(++got / N).toFixed(3)})`;
        if (got === N) win.classList.add("loaded");
        show();
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
  }
  async function decode(i: number) {
    const hit = cache.get(i);
    if (hit) {
      cache.delete(i); // to the end: the most recently used
      cache.set(i, hit);
      return hit;
    }
    const b = blobs[i]!;
    let img: ImageBitmap | HTMLImageElement;
    if ("createImageBitmap" in window) img = await createImageBitmap(b);
    else {
      const el = new Image();
      el.src = URL.createObjectURL(b);
      await el.decode();
      img = el;
    }
    cache.set(i, img);
    while (cache.size > KEEP) {
      const [old, oldImg] = cache.entries().next().value!;
      cache.delete(old);
      if ("close" in oldImg) oldImg.close();
    }
    return img;
  }
  const nearest = (i: number) => {
    for (let d = 0; d < N; d++) {
      if (i - d >= 0 && blobs[i - d]) return i - d;
      if (i + d < N && blobs[i + d]) return i + d;
    }
    return -1;
  };

  // ---- drawing: one decode at a time, and the newest wish wins ----------------------------------------
  const ctx = canvas.getContext("2d")!;
  let want = 0, drawn = -1, busy = false, dir = 1;
  const size = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (!w || (canvas.width === w && canvas.height === h)) return;
    canvas.width = w;
    canvas.height = h;
    const d = drawn;
    drawn = -1;
    if (d >= 0) show();
  };
  new ResizeObserver(size).observe(canvas);
  function paint(img: ImageBitmap | HTMLImageElement) {
    // cover the window, whatever its shape
    const iw = img.width, ih = img.height, cw = canvas.width, ch = canvas.height;
    const s = Math.max(cw / iw, ch / ih);
    const w = iw * s, h = ih * s;
    ctx.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
  }
  async function show() {
    if (busy) return;
    const j = nearest(want);
    if (j < 0) return;
    if (j !== drawn) {
      busy = true;
      try {
        const img = await decode(j);
        paint(img);
        drawn = j;
        win.classList.add("ready");
        win.classList.toggle("soft", Math.abs(j - want) > 6);
      } catch {
        blobs[j] = null; // a broken file: forget it, a neighbour will do
      }
      busy = false;
      if (nearest(want) !== drawn) return show();
    } else win.classList.toggle("soft", Math.abs(j - want) > 6);
    // while the thumb rests, decode the next frames on the way
    for (const k of [want + dir, want + 2 * dir]) if (k >= 0 && k < N && blobs[k] && !cache.has(k)) {
      busy = true;
      await decode(k).catch(() => {});
      busy = false;
      if (nearest(want) !== drawn) return show();
    }
  }

  // start fetching when the film is two screens away
  let started = false;
  new IntersectionObserver(
    ([e]) => {
      if (!e.isIntersecting || started) return;
      started = true;
      import("./film-media").then(({ FRAMES }) => fetchAll(FRAMES));
    },
    { rootMargin: "200% 0px 200% 0px" },
  ).observe(section);

  // for the page tests: how close the drawn frame follows the scroll
  if (location.search.includes("filmdebug")) Object.assign(window, { __film: () => ({ want, drawn, got, n: N }) });

  scroller.on(scroll, (p) => {
    const f = frameAt(clamp(p * 1.05)); // the last frame holds a moment before the page goes on
    if (f !== want) dir = f > want ? 1 : -1;
    want = f;
    showChapter(chapterAt(f));
    show();
  });
}

// the whole film with sound, in a dialog, loaded only when asked for
function mountLinear(section: HTMLElement, LINEAR: { src: string; poster: string }) {
  const dlg = $<HTMLDialogElement>(".film-dialog", section);
  const v = $<HTMLVideoElement>("video", dlg);
  for (const b of section.querySelectorAll<HTMLButtonElement>(".film-sound"))
    b.addEventListener("click", () => {
      if (!v.src) {
        v.poster = LINEAR.poster;
        v.src = LINEAR.src;
      }
      dlg.showModal();
      v.muted = false;
      v.play().catch(() => {});
    });
  dlg.addEventListener("close", () => v.pause());
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg) dlg.close();
  });
}

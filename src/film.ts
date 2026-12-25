// The film, moved by the scroll. A sticky stage holds a muted video that was cut for seeking (a key
// frame every 8 frames). The scroll sets the time; the captions of src/film.json fade in and out with
// it. Phones get the 9:16 cut, wide screens the 16:9 cut. The video is fetched whole when the section
// comes near, so a seek never waits for the network. "Play with sound" opens the whole film.
// With reduced motion the section shows one still for each caption instead.
import { CFG, FIRST, LINEAR, SCROLL, STILLS, type Orient } from "./film-media";
import type { Scroller } from "./scroll";

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)!;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const FADE = 0.45; // seconds of film for a caption to fade

export function mountFilm(scroller: Scroller, reduce: boolean) {
  const section = $("#film");
  const scroll = $(".film-scroll", section);
  const video = $<HTMLVideoElement>(".film-video", section);
  const first = $<HTMLPictureElement>(".film-first", section);
  const caps = $<HTMLOListElement>(".film-captions", section);
  const rail = $(".film-rail i", section);
  const load = $(".film-load", section);
  const loadBar = $("i", load);
  const dur = CFG.end - CFG.start;
  const orient = (): Orient => (innerWidth / innerHeight < 0.9 ? "portrait" : "landscape");

  mountLinear(section);

  if (reduce) {
    const list = $<HTMLOListElement>(".film-stills", section);
    list.hidden = false;
    CFG.chapters.forEach((ch, i) => {
      const li = document.createElement("li");
      li.innerHTML = `<figure><picture>
        <source media="(orientation: portrait)" type="image/avif" srcset="${STILLS[i].portrait.avif}">
        <source media="(orientation: portrait)" type="image/webp" srcset="${STILLS[i].portrait.webp}">
        <source type="image/avif" srcset="${STILLS[i].landscape.avif}">
        <img src="${STILLS[i].landscape.webp}" alt="" loading="lazy" decoding="async"></picture>
        <figcaption></figcaption></figure>`;
      li.querySelector("figcaption")!.textContent = ch.text;
      list.append(li);
    });
    return;
  }

  // until the video has come, a still: the first frame, then the still of the chapter that the
  // scroll has reached, in the orientation of the screen
  const [ap, wp, al] = [...first.querySelectorAll("source")];
  const img = $<HTMLImageElement>("img", first);
  img.loading = "lazy";
  let stillAt = -2;
  const showStill = (i: number) => {
    if (i === stillAt) return;
    stillAt = i;
    const s = i < 0 ? FIRST : STILLS[i];
    ap.srcset = s.portrait.avif;
    wp.srcset = s.portrait.webp;
    al.srcset = s.landscape.avif;
    img.src = s.landscape.webp;
  };
  showStill(-1);

  // the length of the scroll: screensPerSecond screens for each second of film, and one to leave
  scroll.style.height = `${(dur * CFG.screensPerSecond + 1) * 100}svh`;

  // captions and the marks of the chapters on the rail
  const items = CFG.chapters.map((ch) => {
    const li = document.createElement("li");
    li.textContent = ch.text;
    caps.append(li);
    const tick = document.createElement("b");
    tick.style.left = `${((ch.from - CFG.start) / dur) * 100}%`;
    rail.parentElement!.append(tick);
    return { ...ch, li, shown: -1 };
  });

  // which file: AV1 where the browser says it plays it smoothly and power efficiently, else H.264
  let chosen = "";
  async function source(o: Orient) {
    const s = SCROLL[o];
    try {
      const [w, h] = o === "portrait" ? [900, 1600] : [1600, 900];
      const r = await navigator.mediaCapabilities?.decodingInfo({
        type: "file",
        video: { contentType: 'video/mp4; codecs="av01.0.05M.08"', width: w, height: h, bitrate: 1_000_000, framerate: CFG.fps },
      });
      if (r?.supported && r.smooth && r.powerEfficient) return s.av1;
    } catch {
      /* ask no more: H.264 */
    }
    return s.h264;
  }
  let loading: AbortController | null = null;
  async function fetchFilm() {
    const url = await source(orient());
    if (url === chosen) return;
    chosen = url;
    loading?.abort();
    loading = new AbortController();
    load.classList.remove("done");
    video.classList.remove("ready");
    try {
      const res = await fetch(url, { signal: loading.signal });
      const total = Number(res.headers.get("content-length")) || 0;
      const reader = res.body!.getReader();
      const parts: Uint8Array[] = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        got += value.length;
        if (total) loadBar.style.transform = `scaleX(${got / total})`;
      }
      if (video.src.startsWith("blob:")) URL.revokeObjectURL(video.src);
      video.src = URL.createObjectURL(new Blob(parts as BlobPart[], { type: "video/mp4" }));
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      video.src = url; // stream it, seeking will be slower
    }
    video.addEventListener("loadeddata", () => {
      video.classList.add("ready");
      load.classList.add("done");
      seek();
    }, { once: true });
    video.preload = "auto";
    video.load();
  }

  // start fetching when the film is a screen and a half away
  new IntersectionObserver(
    ([e]) => {
      if (e.isIntersecting) fetchFilm();
    },
    { rootMargin: "150% 0px 150% 0px" },
  ).observe(section);
  let lastOrient = orient();
  addEventListener("resize", () => {
    if (orient() !== lastOrient && chosen) {
      lastOrient = orient();
      fetchFilm();
    }
  });

  // the time follows the scroll; one seek at a time, and the newest wins
  let want = -1, seeking = false, shownT = -1;
  const seek = () => {
    if (seeking || !video.classList.contains("ready")) return;
    const t = Math.min(want, video.duration - 0.05 || want);
    if (Math.abs(video.currentTime - t) < 0.5 / CFG.fps) return;
    seeking = true;
    video.currentTime = t;
  };
  video.addEventListener("seeked", () => {
    seeking = false;
    seek();
  });

  scroller.on(scroll, (p) => {
    const t = clamp(p * 1.06) * dur; // the end holds for a moment before the page goes on
    if (t !== shownT) {
      shownT = t;
      rail.style.transform = `scaleX(${(t / dur).toFixed(4)})`;
      const ft = CFG.start + t;
      for (const it of items) {
        const k = clamp(Math.min((ft - it.from) / FADE, (it.to - ft) / FADE));
        const q = Math.round(k * 100) / 100;
        if (q !== it.shown) {
          it.shown = q;
          it.li.style.opacity = String(q);
          it.li.style.transform = `translateY(${(1 - q) * 8}px)`;
        }
      }
    }
    want = t;
    if (!video.classList.contains("ready")) {
      const ft = CFG.start + t;
      let i = -1;
      CFG.chapters.forEach((ch, k) => ft >= ch.from - FADE && (i = k));
      showStill(ft < 1 ? -1 : i);
    }
    seek();
  });
}

// the whole film with sound, in a dialog, loaded only when asked for
function mountLinear(section: HTMLElement) {
  const dlg = $<HTMLDialogElement>(".film-dialog", section);
  const v = $<HTMLVideoElement>("video", dlg);
  for (const b of section.querySelectorAll<HTMLButtonElement>(".film-sound"))
    b.addEventListener("click", () => {
      if (!v.src) {
        v.poster = LINEAR.poster.webp;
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

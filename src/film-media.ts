// The media files of the film section (made by tools/film.mjs). Vite gives each a hashed name, so
// a new render never meets an old copy in a cache. Swap the film: run tools/film.mjs, then build.
import CFG from "./film.json";

import pAv1 from "../media/film/scroll-portrait.av1.mp4?url";
import pH264 from "../media/film/scroll-portrait.h264.mp4?url";
import lAv1 from "../media/film/scroll-landscape.av1.mp4?url";
import lH264 from "../media/film/scroll-landscape.h264.mp4?url";
import pFirstAvif from "../media/film/first-portrait.avif?url";
import pFirstWebp from "../media/film/first-portrait.webp?url";
import lFirstAvif from "../media/film/first-landscape.avif?url";
import lFirstWebp from "../media/film/first-landscape.webp?url";
import linearSrc from "../media/film/linear.mp4?url";
import linearAvif from "../media/film/linear-poster.avif?url";
import linearWebp from "../media/film/linear-poster.webp?url";

export type Orient = "portrait" | "landscape";
export const SCROLL: Record<Orient, { av1: string; h264: string }> = {
  portrait: { av1: pAv1, h264: pH264 },
  landscape: { av1: lAv1, h264: lH264 },
};
export const FIRST: Record<Orient, { avif: string; webp: string }> = {
  portrait: { avif: pFirstAvif, webp: pFirstWebp },
  landscape: { avif: lFirstAvif, webp: lFirstWebp },
};
// one still for each chapter, in the order of film.json
const STILLS_P = import.meta.glob("../media/film/still-*-portrait.*", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const STILLS_L = import.meta.glob("../media/film/still-*-landscape.*", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const pick = (all: Record<string, string>, n: number, ext: string) =>
  Object.entries(all).find(([k]) => k.includes(`still-${n}-`) && k.endsWith(ext))?.[1] ?? "";
export const STILLS = CFG.chapters.map((_, i) => ({
  portrait: { avif: pick(STILLS_P, i + 1, ".avif"), webp: pick(STILLS_P, i + 1, ".webp") },
  landscape: { avif: pick(STILLS_L, i + 1, ".avif"), webp: pick(STILLS_L, i + 1, ".webp") },
}));
export const LINEAR = { src: linearSrc, poster: { avif: linearAvif, webp: linearWebp } };
export { CFG };

// The media of the film section (made by tools/film.mjs). Vite gives each file a hashed name, so a new
// render never meets an old copy in a cache. Swap the film: run tools/film.mjs, then build.
import CFG from "./film.json";
import MAP from "../media/film/frames.json";
import linearSrc from "../media/film/linear.mp4?url";
import linearPoster from "../media/film/linear-poster.webp?url";

const ALL = import.meta.glob("../media/film/frames/*.webp", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
/** the frames of the scroll film, in order */
export const FRAMES = Object.keys(ALL).sort().map((k) => ALL[k]);
export const LINEAR = { src: linearSrc, poster: linearPoster };
export { CFG, MAP };

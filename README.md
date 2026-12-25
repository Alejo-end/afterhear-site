# afterhear-site

The website of Afterhear, a pocket field recorder that records the past. It listens all
the time into a memory of 25 seconds. You press KEEP after the sound, and the sound is saved.

Afterhear is in development. No board is built and the firmware has not run on hardware.
The page says so where it matters.

Live at https://alejo-end.github.io/afterhear-site/.

## Run it

```
npm install
npm run dev        # http://localhost:5173
npm run build      # the static site in dist/
```

## The page

Written for a phone first (390 x 844), then for tablets and desktops. Light and dark follow
the system.

1. The stage: the device in 3D goes together as you scroll, then six notes turn it to the
   part they talk about, with a hair line from the note to the part.
2. The film, moved by the scroll, with captions. "Play with sound" opens the whole film.
3. Try KEEP: the strip of the memory, the ring and the key, and the table of the lights.
4. The specifications, "Not for sale yet", the credits.

## The parts

- `src/main.ts`: the page. `src/scroll.ts`: one loop for everything that follows the scroll.
- `src/afterhear-device.ts`: `<afterhear-device>`, the device in three.js. It is loaded after
  the first paint (on a phone after the first touch or scroll). Until then the page shows a
  still of it (`media/hero/`).
- `src/materials.ts`: what each part of the model is made of and with which layer it moves.
  The rules match the part names of the GLB, the first match wins. A new part needs a line.
- `src/film.ts`, `src/film.json`, `src/film-media.ts`: the scroll film (see below).
- `src/recorder.ts`: a small model of the firmware's rules. The sound is made up. The page
  records nothing. `src/timeline.ts`: the strip. `src/ring.ts`: the ring. `src/data.ts`: the
  rows of the light table.
- `src/fonts.css` and `src/fonts/`: the faces, in one place. `src/brand/wordmark.svg`: the
  wordmark, in one file (see below).

## Change the wordmark or the faces

- Wordmark: replace `src/brand/wordmark.svg` with one `<svg>` that has a `viewBox` and paths
  in `currentColor`. The build puts it into the page once as the symbol `wm`, and every place
  that shows the name uses it. The placeholder is Fraunces at the board settings (opsz 9,
  wght 560, SOFT 100, WONK 0, tracking 0.02 em), as outlines.
- Faces: put the subset woff2 in `src/fonts/` and its licence in `public/fonts/`, then change
  the `@font-face` rules, the metric matched fallbacks and the two variables `--font-display`
  and `--font-text` in `src/fonts.css`. The build preloads every woff2 it finds.

## The scroll film, and how to swap in a new render

The film section plays a muted cut of the demo film that was made for seeking: H.264 and AV1,
15 frames a second, a key frame every 8 frames, no sound. Phones get the 9:16 cut, wide
screens the 16:9 cut. When the section is a screen and a half away, the page fetches the whole
file. So a seek never waits for the network. Until it is there, the page shows a still of the
chapter. With reduced motion the section shows one still for each caption.

To use a new render of the film (for example the one with the revision E case):

1. Check the times in `src/film.json`: `start` and `end` (the part of the film that the scroll
   plays), `fps`, `screensPerSecond` (how long the scroll is) and the `from` and `to` of each
   caption. Captions sit at the top on a phone and on the left on a desktop, away from the
   film's own words.
2. `node tools/film.mjs <folder of the renders> kallio`. It reads
   `afterhear-demo-kallio-9x16.mp4`, `-16x9.mp4`, `-web.mp4` and `-poster.png` and writes
   everything into `media/film/`: the scroll cuts, the stills, the whole film for "Play with
   sound" and its poster. Needs ffmpeg (libx264, libsvtav1), cwebp and avifenc.
3. `npm run build`. The files get new hashed names, so no cache shows the old film.

`media/film/` is not in git, so a new render does not grow the history by 40 MB. After a fresh
clone, run step 2 before the first build. The live copy is on the `gh-pages` branch.

## Where the other assets come from

- `public/model/afterhear.glb` is built from the CAD project, which is not public, by a
  local script kept out of this repository (`tools/private/`, git ignored). It runs
  kicad-cli for the board and its parts, and FreeCAD for the printed case. Then
  `tools/board-tex.mjs` makes the two faces of the board as textures, and
  `tools/assemble.mjs` joins it all (glTF-Transform: meshopt and WebP textures). The page asks for it with a hash of the file,
  so a new model is never hidden by a cache.
- After a new model, make the still again: `npm run build`, `npx vite preview --port 4173`,
  then `node tools/hero-still.mjs http://localhost:4173/` (needs Playwright), and build again.
- `public/img/share.jpg` (link previews) comes from `tools/images.mjs`.

## Deploy

`tools/deploy.sh` builds the site with `BASE=/afterhear-site/` and pushes `dist/` to the
`gh-pages` branch, which GitHub Pages serves.

## Credits

A project of the Digital Fabrication course in the New Media master. Board in KiCad, case
in FreeCAD. The page uses three.js and Lenis.

- Map: National Land Survey of Finland, Elevation model 2 m, CC BY 4.0.
- Birdsong: Oona Räisänen, Wikimedia Commons, public domain (blackbird, house sparrows,
  hooded crow).
- Images rendered from the KiCad and FreeCAD models. Code written with AI assistance.
- Type: Fraunces and Figtree, both SIL Open Font License 1.1. The licences are in
  `public/fonts/`.

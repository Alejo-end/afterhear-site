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

## The parts

- `src/afterhear-device.ts`: `<afterhear-device>`, the device in three.js. Set `progress`
  (0 apart, 1 together), `view` (a name from `VIEWS`), `shift` (0 centred, 1 beside the
  words) and `lights` (a function that gives the brightness of each LED), and call `press`
  for the KEEP key. A view can fade layers of the device and take it apart again.
- `src/recorder.ts`: a small model of the firmware's rules: the ring of the past, KEEP,
  pre-roll, post-roll, "past only" and the table of lights. The sound is made up. The page
  records nothing.
- `src/timeline.ts`: the strip of sound in the demo. `src/ring.ts`: the ring of twelve
  lights as a drawing.
- `src/data.ts`: the list of firmware features and the rows of the light legend.

## Where the assets come from

- `public/model/afterhear.glb` is built from the CAD project, which is not public, by a
  local script kept out of this repository (`tools/private/`, git ignored). It runs
  kicad-cli for the board and its parts, FreeCAD for the printed case, then
  `tools/board-tex.mjs` (the two faces of the board as textures, from KiCad's own layer
  plots) and `tools/assemble.mjs` (glTF-Transform, meshopt).
- The board is revision C (`kicad_revc/` of the CAD project), with the contour lines of
  Kallio, Helsinki, as its art. Set `BOARD_DIR` to build from another board folder.
- `public/img/` are KiCad's renders of the board and the poster of the film, prepared with
  `tools/images.mjs` from the CAD project folder.
- `public/film/afterhear-kallio.mp4` is the web cut of the demo film (`docs/demo-video/`
  of the CAD project). It plays muted while it is on the screen; sound comes on a press.
- Relief in the board art and the film: National Land Survey of Finland, CC BY 4.0.

## Deploy

`tools/deploy.sh` builds the site with `BASE=/afterhear-site/` and pushes `dist/` to the
`gh-pages` branch, which GitHub Pages serves.

## Credits

A project of the Digital Fabrication course in the New Media master. Board in KiCad, case
in FreeCAD. Page built with three.js, GSAP and Lenis, set in Fraunces and Figtree. The
structure and the motion follow the H2H site.

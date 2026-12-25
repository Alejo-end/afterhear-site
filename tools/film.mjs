// Makes the media of the film section from the renders of the demo film.
//
//   node tools/film.mjs <film dir> [place]
//
// <film dir> holds afterhear-demo-<place>-9x16.mp4, -16x9.mp4, -web.mp4 and -poster.png (the output of
// make_demo.py). place defaults to kallio. Times come from src/film.json. Needs ffmpeg, cwebp and avifenc.
//
// Writes media/film/:
//   scroll-{portrait,landscape}.{h264,av1}.mp4  no sound, film.json fps, a key frame every 8 frames, so a
//                                               scroll can seek to any frame quickly
//   first-{portrait,landscape}.{avif,webp}      the first frame, shown until the scroll film has loaded
//   still-<n>-{portrait,landscape}.{avif,webp}  one frame in the middle of each chapter (reduced motion)
//   linear.mp4, linear-poster.{avif,webp}       the whole film with sound, for "Play with sound"
// The page imports these names in src/film-media.ts, and Vite gives them hashed names.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [DIR, PLACE = 'kallio'] = process.argv.slice(2);
if (!DIR) throw new Error('usage: film.mjs <film dir> [place]');
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'media/film');
const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/film.json'), 'utf8'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'afterhear-film-'));
fs.mkdirSync(OUT, { recursive: true });
const src = (cut) => path.join(DIR, `afterhear-demo-${PLACE}-${cut}`);
const run = (cmd, args) => execFileSync(cmd, args, { stdio: ['ignore', 'ignore', 'inherit'] });
const ff = (args) => run('ffmpeg', ['-v', 'error', '-y', ...args]);

// portrait for phones, landscape for wide screens. Sizes: the H.264 cut is what every browser can
// seek; the AV1 cut has more pixels for the same bytes, for browsers that decode it smoothly.
const CUTS = {
  portrait: { file: src('9x16.mp4'), h264: [720, 1280, 30], av1: [900, 1600, 40] },
  landscape: { file: src('16x9.mp4'), h264: [1280, 720, 29], av1: [1600, 900, 39] },
};
const span = ['-ss', String(CFG.start), '-t', String(CFG.end - CFG.start)];
for (const [name, c] of Object.entries(CUTS)) {
  const vf = (w, h) => `fps=${CFG.fps},hqdn3d=2:2:3:3,scale=${w}:${h}:flags=lanczos,format=yuv420p`;
  const [w, h, crf] = c.h264;
  ff([...span, '-i', c.file, '-an', '-vf', vf(w, h), '-c:v', 'libx264', '-preset', 'slow', '-tune', 'film', '-crf', String(crf),
    '-g', '8', '-keyint_min', '8', '-sc_threshold', '0', '-bf', '0', '-movflags', '+faststart', path.join(OUT, `scroll-${name}.h264.mp4`)]);
  const [aw, ah, acrf] = c.av1;
  ff([...span, '-i', c.file, '-an', '-vf', vf(aw, ah), '-c:v', 'libsvtav1', '-preset', '5', '-crf', String(acrf), '-g', '8',
    '-svtav1-params', 'scd=0:pred-struct=1', '-movflags', '+faststart', path.join(OUT, `scroll-${name}.av1.mp4`)]);
  // a still: a PNG from ffmpeg, then AVIF and WebP
  const still = (t, base, width) => {
    const png = path.join(TMP, `${base}.png`);
    ff(['-ss', String(t), '-i', c.file, '-frames:v', '1', '-vf', `scale=${width}:-2:flags=lanczos`, png]);
    run('avifenc', ['-q', '62', '-s', '6', png, path.join(OUT, `${base}.avif`)]);
    run('cwebp', ['-quiet', '-q', '78', png, '-o', path.join(OUT, `${base}.webp`)]);
  };
  const width = name === 'portrait' ? 720 : 1280;
  still(CFG.start + 0.05, `first-${name}`, width);
  CFG.chapters.forEach((ch, i) => still((ch.from + ch.to) / 2, `still-${i + 1}-${name}`, width));
  console.log(name);
}
fs.copyFileSync(src('web.mp4'), path.join(OUT, 'linear.mp4'));
run('avifenc', ['-q', '62', '-s', '6', src('poster.png'), path.join(OUT, 'linear-poster.avif')]);
run('cwebp', ['-quiet', '-q', '80', '-resize', '1280', '0', src('poster.png'), '-o', path.join(OUT, 'linear-poster.webp')]);
fs.rmSync(TMP, { recursive: true });
for (const f of fs.readdirSync(OUT).sort()) console.log(f.padEnd(36), (fs.statSync(path.join(OUT, f)).size / 1e6).toFixed(2), 'MB');

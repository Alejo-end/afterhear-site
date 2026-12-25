// Makes the media of the film section from the renders of the demo film.
//
//   node tools/film.mjs <film dir> [place]
//
// <film dir> holds afterhear-demo-<place>-9x16.mp4, -web.mp4 and -poster.png (the output of make_demo.py).
// place defaults to kallio. Times and the crop come from src/film.json. Needs ffmpeg and cwebp.
//
// Writes media/film/:
//   frames/NNN.webp    the scroll film as single frames: film.json fps, cropped from the 9:16 cut to the
//                      window of the page (crop), size and quality from film.json. A canvas draws them,
//                      so a scroll never waits for a video seek (slow and unsteady on iOS Safari).
//   frames.json        for each frame, how much it differs from the one before. The page gives the
//                      scroll to the frames in that measure, so a still stretch of film takes little
//                      scroll and a moving one takes more.
//   linear.mp4, linear-poster.webp   the whole film with sound, for "Watch with sound"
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
const src = (cut) => path.join(DIR, `afterhear-demo-${PLACE}-${cut}`);
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ['ignore', 'ignore', 'inherit'], ...opts });
const ff = (args) => run('ffmpeg', ['-v', 'error', '-y', ...args]);

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'frames'), { recursive: true });

// the crop: a part of the 9:16 frame, in fractions of its width and height
const [cx, cy, cw, ch] = CFG.crop;
const [W, H] = CFG.size;
const crop = `crop=iw*${cw}:ih*${ch}:iw*${cx}:ih*${cy}`;
const span = ['-ss', String(CFG.start), '-t', String(CFG.end - CFG.start)];
ff([...span, '-i', src('9x16.mp4'), '-an', '-vf', `fps=${CFG.fps},${crop},scale=${W}:${H}:flags=lanczos`, path.join(TMP, '%03d.png')]);
const pngs = fs.readdirSync(TMP).filter((f) => f.endsWith('.png')).sort();
pngs.forEach((f, i) =>
  run('cwebp', ['-quiet', '-q', String(CFG.quality), '-m', '6', path.join(TMP, f), '-o', path.join(OUT, 'frames', `${String(i).padStart(3, '0')}.webp`)]),
);

// how much each frame differs from the one before: the mean difference of a 24 x 32 grey copy
const small = execFileSync('ffmpeg', ['-v', 'error', '-i', path.join(TMP, '%03d.png'), '-vf', 'scale=24:32:flags=area,format=gray', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 26 });
const px = 24 * 32;
const diff = [0];
for (let i = 1; i < pngs.length; i++) {
  let s = 0;
  for (let k = 0; k < px; k++) s += Math.abs(small[i * px + k] - small[(i - 1) * px + k]);
  diff.push(+(s / px).toFixed(2));
}
fs.writeFileSync(path.join(OUT, 'frames.json'), JSON.stringify({ count: pngs.length, size: [W, H], diff }));

fs.copyFileSync(src('web.mp4'), path.join(OUT, 'linear.mp4'));
run('cwebp', ['-quiet', '-q', '80', '-resize', '1280', '0', src('poster.png'), '-o', path.join(OUT, 'linear-poster.webp')]);
fs.rmSync(TMP, { recursive: true });
const kb = (d) => fs.readdirSync(d).reduce((s, f) => s + fs.statSync(path.join(d, f)).size, 0) / 1024;
console.log(`frames: ${pngs.length}, ${(kb(path.join(OUT, 'frames')) / 1024).toFixed(2)} MB`);
for (const f of ['linear.mp4', 'linear-poster.webp']) console.log(f.padEnd(20), (fs.statSync(path.join(OUT, f)).size / 1e6).toFixed(2), 'MB');

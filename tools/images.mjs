// Makes the picture that link previews show: the still of the device (tools/hero-still.mjs) and the
// wordmark (src/brand/wordmark.svg) on the nylon ground of the page. Run it after tools/hero-still.mjs,
// from this repository: it reads its files next to tools/, so a copy elsewhere (tools/work/npm) does not find them.
//
//   node tools/images.mjs
//
// Needs ImageMagick (magick) with SVG support.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'afterhear-share-'));
const svg = fs.readFileSync(path.join(ROOT, 'src/brand/wordmark.svg'), 'utf8').replace(/currentColor/g, '#222327');
fs.writeFileSync(path.join(TMP, 'wm.svg'), svg);
const m = (args) => execFileSync('magick', args, { stdio: 'inherit' });
m(['-background', 'none', '-density', '300', path.join(TMP, 'wm.svg'), '-resize', '430x', path.join(TMP, 'wm.png')]);
// the device: the portrait still, cropped to the device and set on the left
m([path.join(ROOT, 'media/hero/hero-portrait.webp'), '-trim', '+repage', '-resize', 'x560', path.join(TMP, 'dev.png')]);
m(['-size', '1200x630', 'xc:#e9e5de',
  path.join(TMP, 'dev.png'), '-gravity', 'west', '-geometry', '+150+0', '-composite',
  path.join(TMP, 'wm.png'), '-gravity', 'east', '-geometry', '+110+0', '-composite',
  '-quality', '86', path.join(ROOT, 'public/img/share.jpg')]);
fs.rmSync(TMP, { recursive: true });
console.log('public/img/share.jpg');

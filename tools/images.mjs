// Prepares the pictures of the page from KiCad's own board renders.
//
//   node images.mjs <render dir> <out dir>
//
// <render dir> holds top.png and bottom.png (the board as ordered) and the art directions
// that were tried. The two faces become a WebP at 1400 px and at 700 px, the tried directions
// at 700 px only.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const [SRC, OUT] = process.argv.slice(2);
if (!SRC || !OUT) throw new Error('usage: images.mjs <render dir> <out dir>');
fs.mkdirSync(OUT, { recursive: true });
const PICS = {
  art: 'bottom.png',
  parts: 'top.png',
  'dir-topo': 'art2-direction-topo-bottom.png',
  'dir-mycelium': 'art2-direction-mycelium-bottom.png',
  'dir-first': 'bottom.png.before-art2',
};
for (const [name, file] of Object.entries(PICS)) {
  const src = path.join(SRC, file);
  for (const w of name.startsWith('dir-') ? [700] : [1400, 700]) {
    const out = path.join(OUT, w === 1400 ? `${name}.webp` : `${name}-700.webp`);
    await sharp(src).resize(w).webp({ quality: 84 }).toFile(out);
  }
  console.log(name);
}
// the picture that link previews show: the art side on the page's black
await sharp(path.join(SRC, 'bottom.png')).resize(560).toBuffer().then((b) =>
  sharp({ create: { width: 1200, height: 630, channels: 3, background: '#0b0a09' } }).composite([{ input: b, gravity: 'centre' }]).jpeg({ quality: 86 }).toFile(path.join(OUT, 'share.jpg')));

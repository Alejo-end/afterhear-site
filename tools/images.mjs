// Prepares the pictures of the page from KiCad's own board renders.
//
//   node images.mjs <project dir> <out dir>
//
// <project dir> is the Afterhear CAD project. The two faces of the board (revision C, the
// Kallio art) become a WebP at 1400 px and at 700 px, the art of earlier boards and the
// directions that were tried at 700 px only. The demo film's poster becomes a JPEG.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const [SRC, OUT] = process.argv.slice(2);
if (!SRC || !OUT) throw new Error('usage: images.mjs <project dir> <out dir>');
fs.mkdirSync(OUT, { recursive: true });
const PICS = {
  art: 'kicad_revc/art-topo/kallio-final/bottom.png',
  parts: 'kicad_revc/art-topo/kallio-final/top.png',
  'dir-rings': 'kicad_revc/render/art2-direction-rings-bottom.png',
  'dir-mycelium': 'kicad_revc/render/art2-direction-mycelium-bottom.png',
  'dir-first': 'kicad/render/bottom.png.before-art2',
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
await sharp(path.join(SRC, PICS.art)).resize(560).toBuffer().then((b) =>
  sharp({ create: { width: 1200, height: 630, channels: 3, background: '#0b0a09' } }).composite([{ input: b, gravity: 'centre' }]).jpeg({ quality: 86 }).toFile(path.join(OUT, 'share.jpg')));

// the poster of the demo film, at the width of the web cut
await sharp(path.join(SRC, 'docs/demo-video/afterhear-demo-kallio-poster.png')).resize(1280).jpeg({ quality: 84, mozjpeg: true }).toFile(path.join(OUT, 'film-poster.jpg'));

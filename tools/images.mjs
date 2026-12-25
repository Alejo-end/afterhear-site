// Prepares the picture that link previews show, from KiCad's render of the art side of the board.
//
//   node images.mjs <project dir> <out dir>
//
// <project dir> is the Afterhear CAD project. The film's pictures come from tools/film.mjs, the
// still of the device from tools/hero-still.mjs.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const [SRC, OUT] = process.argv.slice(2);
if (!SRC || !OUT) throw new Error('usage: images.mjs <project dir> <out dir>');
fs.mkdirSync(OUT, { recursive: true });
const PICS = { art: 'kicad_revc/art-topo/kallio-final/bottom.png' };
// the picture that link previews show: the art side on the page's black
await sharp(path.join(SRC, PICS.art)).resize(560).toBuffer().then((b) =>
  sharp({ create: { width: 1200, height: 630, channels: 3, background: '#0b0a09' } }).composite([{ input: b, gravity: 'centre' }]).jpeg({ quality: 86 }).toFile(path.join(OUT, 'share.jpg')));


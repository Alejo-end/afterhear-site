// Paints the two faces of the Afterhear board as textures, from KiCad's own layer plots.
//
//   node board-tex.mjs <svg dir> <out dir>
//
// <svg dir> holds one SVG per layer, as written by
//   kicad-cli pcb export svg --mode-single --page-size-mode 2 --black-and-white --drill-shape-opt 0
// named board-<layer>.svg (F.Cu, F.Mask, F.Silkscreen, B.Cu, B.Mask, B.Silkscreen). Page size
// mode 2 makes each page the board's own box, so pixel (0, 0) is the corner of the outline.
//
// The board is black solder mask with white print and ENIG gold, so each pixel is:
//   print                          white ink
//   mask opening over copper       gold
//   mask opening, no copper        bare FR4
//   copper under the mask          a little lighter than the mask: the copper stands up
//   mask                           black
// Writes board-<F|B>.png (colour) and board-<F|B>-mr.png (glTF metal/roughness: gold is
// metal and smoother than the mask).
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const [SRC, OUT] = process.argv.slice(2);
if (!SRC || !OUT) throw new Error('usage: board-tex.mjs <svg dir> <out dir>');
fs.mkdirSync(OUT, { recursive: true });

const SIZE = Number(process.env.TEX || 2048);
const INK = [238, 236, 230];
const GOLD = [232, 188, 98];
const FR4 = [58, 52, 38];
const RAISED = [27, 25, 22];
const MASK = [13, 13, 13];
// glTF metal/roughness: G = roughness, B = metalness
const MR = { ink: [0, 160, 0], gold: [0, 96, 165], fr4: [0, 170, 0], raised: [0, 104, 0], mask: [0, 118, 0] };

async function alpha(file, w, h) {
  if (!fs.existsSync(file)) throw new Error(`${file}: missing`);
  // the page in pixels: librsvg then draws it at 72 dpi, one SVG pixel per texture pixel
  const svg = fs.readFileSync(file, 'utf8').replace(/width="[\d.]+mm" height="[\d.]+mm"/, `width="${w}" height="${h}"`);
  const { data, info } = await sharp(Buffer.from(svg), { limitInputPixels: false, unlimited: true })
    .ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
  if (info.width !== w || info.height !== h) throw new Error(`${file}: ${info.width}x${info.height}, wanted ${w}x${h}`);
  return data;
}

const mix = (a, b, t) => a + (b - a) * t;
for (const side of ['F', 'B']) {
  const w = SIZE, h = SIZE;
  const [cu, mask, silk] = await Promise.all(['Cu', 'Mask', 'Silkscreen'].map((l) => alpha(path.join(SRC, `board-${side}.${l}.svg`), w, h)));
  const rgb = Buffer.alloc(w * h * 3), mr = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const c = cu[i] / 255, o = mask[i] / 255;
    const s = (silk[i] / 255) * (1 - o); // the fab cuts the print away from every mask opening
    for (let k = 0; k < 3; k++) {
      const base = mix(mix(MASK[k], RAISED[k], c), mix(FR4[k], GOLD[k], c), o);
      const mBase = mix(mix(MR.mask[k], MR.raised[k], c), mix(MR.fr4[k], MR.gold[k], c), o);
      rgb[i * 3 + k] = Math.round(mix(base, INK[k], s));
      mr[i * 3 + k] = Math.round(mix(mBase, MR.ink[k], s));
    }
  }
  const raw = { raw: { width: w, height: h, channels: 3 } };
  await sharp(rgb, raw).png().toFile(path.join(OUT, `board-${side}.png`));
  await sharp(mr, raw).resize(w / 4, h / 4).png().toFile(path.join(OUT, `board-${side}-mr.png`));
  console.log(`board-${side}: ${w} x ${h} px`);
}

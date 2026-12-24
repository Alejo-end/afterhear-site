// Builds the web model of Afterhear: the KiCad board with its two faces as textures, its
// parts, and the printed case, in one GLB.
//
//   node assemble.mjs <work dir> <out.glb> <parts.json>
//
// <work dir> holds what the private build script made:
//   kicad/body.glb     kicad-cli pcb export glb --board-only: the bare board
//   kicad/parts.glb    kicad-cli pcb export glb --no-board-body: the parts
//   tex/board-<F|B>.png, -mr.png   the board's faces, from board-tex.mjs
//   case/*.stl, case/parts.json    the case parts in the case's CAD frame (export_case.py)
//
// Frames. kicad-cli writes metres, y up, x along the board and z = KiCad y (down the page),
// with the origin at the board's top left corner (--user-origin). That is the frame of the
// GLB, with y = 0 on the board's underside. The case is in mm, z up, y = 78 - (case y), and
// the board's corner sits at case (3, 3), 15.1 mm over the table. So a case point (x, y, z)
// is the GLB point (x - 3, z - 15.1, 75 - y) / 1000.
//
// What it does:
//  1. The bare board is rebuilt as three primitives: the part side with its texture, the art
//     side with its texture, and the edge with the hole walls.
//  2. The parts keep KiCad's colours, lose their names and join into one mesh per material
//     under one node, "Parts".
//  3. The case parts come in as named nodes without normals: the page computes creased normals.
//  4. Each node's origin goes to the centre of its box, so a part can turn on its own centre.
//  5. Quantize, meshopt, WebP textures.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, join, weld, quantize, reorder, textureCompress, simplify } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [WORK, OUT, PARTS] = process.argv.slice(2);
if (!WORK || !OUT || !PARTS) throw new Error('usage: assemble.mjs <work dir> <out.glb> <parts.json>');

const BOARD = 72;                      // mm, square
const CASE_AT = [3, 15.1, 75];         // see Frames

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

// ---- the parts ----------------------------------------------------------------
const doc = await io.read(path.join(WORK, 'kicad/parts.glb'));
const root = doc.getRoot();
const scene = root.listScenes()[0];
const [partsNode] = scene.listChildren();
partsNode.setName('Parts');
const buffer = root.listBuffers()[0];
// every mesh straight under Parts, its transform baked into fresh vertex data (KiCad's model
// nodes nest rotations and scales; a decomposed matrix with a shear would come out wrong)
const meshNodes = [];
partsNode.traverse((n) => n !== partsNode && n.getMesh() && meshNodes.push([n, n.getWorldMatrix()]));
for (const [n, m] of meshNodes) {
  const a = [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]];
  const det = a[0] * (a[4] * a[8] - a[5] * a[7]) - a[3] * (a[1] * a[8] - a[2] * a[7]) + a[6] * (a[1] * a[5] - a[2] * a[4]);
  const inv = [
    (a[4] * a[8] - a[5] * a[7]) / det, (a[2] * a[7] - a[1] * a[8]) / det, (a[1] * a[5] - a[2] * a[4]) / det,
    (a[5] * a[6] - a[3] * a[8]) / det, (a[0] * a[8] - a[2] * a[6]) / det, (a[2] * a[3] - a[0] * a[5]) / det,
    (a[3] * a[7] - a[4] * a[6]) / det, (a[1] * a[6] - a[0] * a[7]) / det, (a[0] * a[4] - a[1] * a[3]) / det,
  ];
  const mesh = doc.createMesh('');
  for (const p of n.getMesh().listPrimitives()) {
    const q = doc.createPrimitive().setMaterial(p.getMaterial()).setMode(p.getMode());
    const idx = p.getIndices();
    if (idx) q.setIndices(doc.createAccessor().setType('SCALAR').setArray(idx.getArray().slice()).setBuffer(buffer));
    const pos = p.getAttribute('POSITION'), nor = p.getAttribute('NORMAL');
    const P = new Float32Array(pos.getCount() * 3), N = nor ? new Float32Array(nor.getCount() * 3) : null, v = [0, 0, 0];
    for (let i = 0; i < pos.getCount(); i++) {
      pos.getElement(i, v);
      for (let k = 0; k < 3; k++) P[i * 3 + k] = m[k] * v[0] + m[4 + k] * v[1] + m[8 + k] * v[2] + m[12 + k];
      if (N) {
        nor.getElement(i, v);
        const w = [0, 1, 2].map((k) => inv[k * 3] * v[0] + inv[k * 3 + 1] * v[1] + inv[k * 3 + 2] * v[2]);
        const l = Math.hypot(...w) || 1;
        for (let k = 0; k < 3; k++) N[i * 3 + k] = w[k] / l;
      }
    }
    q.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(P).setBuffer(buffer));
    if (N) q.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(N).setBuffer(buffer));
    if (det < 0) {
      const I = q.getIndices();
      if (I) { const arr = I.getArray(); for (let i = 0; i < arr.length; i += 3) { const t = arr[i + 1]; arr[i + 1] = arr[i + 2]; arr[i + 2] = t; } }
    }
    mesh.addPrimitive(q);
  }
  partsNode.addChild(doc.createNode('').setMesh(mesh));
}
for (const [n] of meshNodes) n.dispose();
for (const n of [...partsNode.listChildren()]) if (!n.getMesh()) n.dispose();
for (const m of root.listMaterials()) m.setName('');

// ---- helpers ---------------------------------------------------------------
function addMesh(positions, { uvs = null, normals = null, material = null } = {}) {
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(positions)).setBuffer(buffer));
  if (normals) prim.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(normals)).setBuffer(buffer));
  if (uvs) prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(new Float32Array(uvs)).setBuffer(buffer));
  if (material) prim.setMaterial(material);
  return prim;
}
function nodeWith(name, prims) {
  const mesh = doc.createMesh(name);
  for (const p of prims) mesh.addPrimitive(p);
  const node = doc.createNode(name).setMesh(mesh);
  scene.addChild(node);
  return node;
}
function triangles(src) {
  const out = [];
  for (const n of src.getRoot().listNodes()) {
    const mesh = n.getMesh();
    if (!mesh) continue;
    const m = n.getWorldMatrix();
    for (const p of mesh.listPrimitives()) {
      const pos = p.getAttribute('POSITION');
      const idx = p.getIndices();
      const count = idx ? idx.getCount() : pos.getCount();
      const v = [0, 0, 0];
      for (let i = 0; i < count; i++) {
        pos.getElement(idx ? idx.getScalar(i) : i, v);
        out.push(
          m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12],
          m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13],
          m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14],
        );
      }
    }
  }
  return out;
}
const texture = (file) => doc.createTexture(path.basename(file)).setImage(fs.readFileSync(file)).setMimeType('image/png');

// ---- the bare board ------------------------------------------------------------
{
  const tris = triangles(await io.read(path.join(WORK, 'kicad/body.glb'))); // metres
  let yMin = Infinity, yMax = -Infinity;
  for (let i = 1; i < tris.length; i += 3) { yMin = Math.min(yMin, tris[i]); yMax = Math.max(yMax, tris[i]); }
  const face = { F: [[], []], B: [[], []], E: [[], []] };
  for (let i = 0; i < tris.length; i += 9) {
    const a = tris.slice(i, i + 3), b = tris.slice(i + 3, i + 6), c = tris.slice(i + 6, i + 9);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    const kind = ny > 0.99 ? 'F' : ny < -0.99 ? 'B' : 'E';
    for (const p of [a, b, c]) {
      if (kind === 'E') { face.E[0].push(...p); face.E[1].push(nx, ny, nz); }
      else { face[kind][0].push(...p); face[kind][1].push((p[0] * 1000) / BOARD, (p[2] * 1000) / BOARD); }
    }
  }
  const prims = [];
  for (const side of ['F', 'B']) {
    const mat = doc.createMaterial(`Board_${side}`)
      .setBaseColorTexture(texture(path.join(WORK, `tex/board-${side}.png`)))
      .setMetallicRoughnessTexture(texture(path.join(WORK, `tex/board-${side}-mr.png`)))
      .setMetallicFactor(1).setRoughnessFactor(1);
    const normals = [];
    for (let k = 0; k < face[side][0].length / 3; k++) normals.push(0, side === 'F' ? 1 : -1, 0);
    prims.push(addMesh(face[side][0], { uvs: face[side][1], normals, material: mat }));
  }
  const edgeMat = doc.createMaterial('Board_edge').setBaseColorFactor([0.09, 0.08, 0.06, 1]).setRoughnessFactor(0.8).setMetallicFactor(0);
  prims.push(addMesh(face.E[0], { normals: face.E[1], material: edgeMat }));
  nodeWith('Board', prims);
  console.log(`board: ${tris.length / 9} triangles, ${((yMax - yMin) * 1000).toFixed(2)} mm thick`);
}

// ---- the case parts -------------------------------------------------------------
function readStl(file) {
  const b = fs.readFileSync(file);
  const n = b.readUInt32LE(80);
  if (84 + n * 50 !== b.length) throw new Error(`${file}: not a binary STL`);
  const pos = new Float32Array(n * 9);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      const o = 84 + i * 50 + 12 + k * 12;
      const x = b.readFloatLE(o), y = b.readFloatLE(o + 4), z = b.readFloatLE(o + 8);
      pos.set([(x - CASE_AT[0]) / 1000, (z - CASE_AT[1]) / 1000, (CASE_AT[2] - y) / 1000], i * 9 + k * 3);
    }
  }
  return pos;
}
const caseParts = JSON.parse(fs.readFileSync(path.join(WORK, 'case/parts.json'), 'utf8'));
const caseMat = doc.createMaterial('Case').setBaseColorFactor([0.8, 0.8, 0.78, 1]).setRoughnessFactor(0.7).setMetallicFactor(0);
for (const p of caseParts) nodeWith(p.name, [addMesh(readStl(path.join(WORK, `case/${p.name}.stl`)), { material: caseMat })]);

// ---- join the parts, centre each node --------------------------------------------
await doc.transform(dedup(), join({ keepNamed: true }), weld(), prune());
// the parts are small: a 0603 does not need every fillet of its STEP model
await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: 0.4, error: 0.0008, lockBorder: false }));
const parts = [];
for (const node of scene.listChildren()) {
  const name = node.getName();
  const prims = [];
  node.traverse((n) => n.getMesh() && prims.push([n, n.getMesh()]));
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const [n, mesh] of prims) {
    const m = n.getWorldMatrix();
    for (const p of mesh.listPrimitives()) {
      const pos = p.getAttribute('POSITION'), v = [0, 0, 0];
      for (let i = 0; i < pos.getCount(); i++) {
        pos.getElement(i, v);
        const w = [0, 1, 2].map((k) => m[k] * v[0] + m[4 + k] * v[1] + m[8 + k] * v[2] + m[12 + k]);
        for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], w[k]); hi[k] = Math.max(hi[k], w[k]); }
      }
    }
  }
  const c = lo.map((l, k) => (l + hi[k]) / 2);
  const t = node.getTranslation();
  if (prims.length === 1 && prims[0][0] === node) {
    for (const p of node.getMesh().listPrimitives()) {
      const pos = p.getAttribute('POSITION'), v = [0, 0, 0];
      const arr = new Float32Array(pos.getCount() * 3);
      for (let i = 0; i < pos.getCount(); i++) {
        pos.getElement(i, v);
        arr.set([v[0] + t[0] - c[0], v[1] + t[1] - c[1], v[2] + t[2] - c[2]], i * 3);
      }
      p.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(arr).setBuffer(buffer));
    }
    node.setTranslation(c);
  }
  let tris = 0;
  for (const [, mesh] of prims) for (const p of mesh.listPrimitives()) tris += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
  parts.push({ name, tris: Math.round(tris), min: lo.map((x) => +(x * 1000).toFixed(3)), max: hi.map((x) => +(x * 1000).toFixed(3)) });
}
scene.setName('scene');

if (process.env.DEBUG_GLB) await io.write(process.env.DEBUG_GLB, doc);
// ---- compress -------------------------------------------------------------------
await doc.transform(
  prune(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 86 }),
  reorder({ encoder: MeshoptEncoder }),
  quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14 }),
);
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
fs.mkdirSync(path.dirname(OUT), { recursive: true });
await io.write(OUT, doc);
fs.writeFileSync(PARTS, JSON.stringify(parts, null, 1) + '\n');
const kb = (fs.statSync(OUT).size / 1024).toFixed(0);
console.log(`${OUT}: ${kb} KB, ${parts.length} parts, ${parts.reduce((a, p) => a + p.tris, 0)} triangles`);
for (const p of parts) console.log(`  ${p.name.padEnd(16)} ${String(p.tris).padStart(6)}  [${p.min.join(', ')}] .. [${p.max.join(', ')}]`);

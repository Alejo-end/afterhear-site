// <afterhear-device>: Afterhear in 3D, driven by a few numbers.
//
//   device.progress = 0..1   0 apart, then it goes together layer by layer
//   device.view = name       turns and frames the device for one section (VIEWS below)
//   device.shift = 0..1      slides it into the left half (desktop) or the top (phone)
//   device.lights = fn       how bright each light of the ring is now
//   device.press()           the KEEP key goes down
//   device.anchor(a)         where a point of a part is on the screen, for the captions
//   device.room = {hero, notes}  on a phone: the top and bottom (CSS px) of the room for the device,
//                            above the hero words and above the notes. It is framed inside it.
//
// What each part is made of and how it moves with the others: src/materials.ts.
// The model (public/model/afterhear.glb) is in the board's frame: metres, x along the board
// from the door wall, y up from the board's underside, z towards the front. It comes apart
// the way it is built: the base with the cell in its cradle and the cradle lid, the board,
// the light ring and the key, the shell with the two mics on its side walls, the port frame
// with the door, the knob, and the four screws from below.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { LEDS, type Lights } from "./recorder";
import { FINISHES, ruleFor, type Finish, type Layer } from "./materials";
import { modelBytes, yieldToMain } from "./model";

/** A point on a part: fractions of its box in the model frame (0 0 0 the low corner, 1 1 1 the high). */
export type Anchor = { part: string; at: [number, number, number] };
// how far each layer stands from its place while the device is apart, in mm: up, and for the
// door also out of its wall
const APART: Record<Layer, [number, number]> = {
  screws: [0, -20], base: [0, 0], cell: [0, 16], lid: [0, 28], board: [0, 44],
  bits: [0, 60], shell: [0, 82], mics: [0, 82], door: [-18, 82], knob: [0, 98],
};
// together: one layer at a time, from the base up, then the screws from below
const ORDER: Layer[] = ["cell", "lid", "board", "bits", "shell", "door", "knob", "screws"];
const HIDDEN = /^Oled/; // parts the page leaves out of the model
const PRESS = 0.5; // mm the KEEP key goes down
const RING_R = 16; // the radius of the ring of lights round the KEEP key
const C: [number, number, number] = [36, -2, 36]; // the middle of the device, mm

export type View = {
  tilt: number; yaw: number; zoom: number; focus: [number, number, number];
  open?: number; // 0 together, 1 apart again
  fade?: Partial<Record<Layer, number>>; // layers that step back, 0 gone
};
// tilt turns the top toward you (pi/2: straight down onto the top face, negative: from below),
// yaw turns it on the table (0: the front wall faces you, +pi/2: the door wall, -pi/2: the
// right wall with the power slider). focus is a point in mm.
const INSIDE = { shell: 0, mics: 0, door: 0, knob: 0, bits: 0 };
export const VIEWS: Record<string, View> = {
  hero: { tilt: 0.62, yaw: -0.5, zoom: 1, focus: C },
  idea: { tilt: 0.95, yaw: -0.25, zoom: 1.02, focus: C },
  keep: { tilt: 1.28, yaw: 0, zoom: 1.08, focus: [36, 8, 36] },
  roll: { tilt: 1.15, yaw: 0.35, zoom: 1.5, focus: [36, 10, 36] },
  mics: { tilt: 0.6, yaw: Math.PI - 0.38, zoom: 1.0, focus: [36, 0, 30], fade: { shell: 0.22, door: 0.22, bits: 0.5, knob: 0.4 } },
  paths: { tilt: 1.25, yaw: -0.5, zoom: 2.1, focus: [56, 2, 36], fade: INSIDE },
  board: { tilt: 1.02, yaw: 0.3, zoom: 1.12, focus: [36, 2, 36], fade: INSIDE },
  art: { tilt: -1.12, yaw: Math.PI + 0.25, zoom: 1.3, focus: [36, 0, 36], fade: { ...INSIDE, base: 0, cell: 0, lid: 0, screws: 0 } },
  power: { tilt: 0.36, yaw: 0.6, zoom: 1, focus: C, open: 1 },
  case: { tilt: 0.42, yaw: 0.95, zoom: 1.02, focus: C },
  lights: { tilt: 1.2, yaw: 0, zoom: 1.35, focus: [36, 10, 36] },
  screen: { tilt: 1.0, yaw: -0.15, zoom: 1.3, focus: [36, 8, 50] },
  spin: { tilt: 0.5, yaw: -0.5, zoom: 0.86, focus: C },
};

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const span = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const land = (t: number) => 1 - Math.pow(1 - easeInOut(t), 1.6);
const P_ASM: [number, number] = [0.04, 0.72];
const P_TURN: [number, number] = [0.55, 0.92];

const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _e = new THREE.Euler();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);

// The grain of sintered nylon, as a small tile that repeats: a bump and roughness map. Made once.
let grainTex: THREE.CanvasTexture | null = null;
function grain() {
  if (grainTex) return grainTex;
  const n = 256;
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(n, n);
  // white noise, softened once so the grain reads as powder and not as pixels; it wraps at the edges
  const raw = new Float32Array(n * n).map(() => Math.random());
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let v = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) v += raw[((y + dy + n) % n) * n + ((x + dx + n) % n)] * (dx || dy ? 1 : 2);
      const g = Math.round(205 + (v / 10 - 0.5) * 90); // around a roughness of 0.8
      const i = (y * n + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = g;
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  grainTex = new THREE.CanvasTexture(c);
  grainTex.wrapS = grainTex.wrapT = THREE.RepeatWrapping;
  grainTex.anisotropy = 4;
  return grainTex;
}
// UVs for a part without them: each triangle takes the plane its face looks along, 1 UV per 6 mm
function boxUV(g: THREE.BufferGeometry) {
  const pos = g.getAttribute("position");
  if (g.getAttribute("uv") || g.index) return;
  const uv = new Float32Array(pos.count * 2);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nrm = new THREE.Vector3();
  const k = 1000 / 6; // the model is in metres
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    nrm.subVectors(c, b).cross(b.clone().sub(a));
    const ax = Math.abs(nrm.x), ay = Math.abs(nrm.y), az = Math.abs(nrm.z);
    for (let j = 0; j < 3; j++) {
      const v = j === 0 ? a : j === 1 ? b : c;
      const [u, w] = ax >= ay && ax >= az ? [v.z, v.y] : ay >= az ? [v.x, v.z] : [v.x, v.y];
      uv[(i + j) * 2] = u * k;
      uv[(i + j) * 2 + 1] = w * k;
    }
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

type Part = {
  obj: THREE.Object3D; // a pivot group at the part's centre
  name: string;
  layer: Layer;
  home: THREE.Vector3;
  lo: number;
  hi: number;
  spin: number; // turns about its own axis while apart (screws, knob)
  window: [number, number];
  mats: THREE.Material[];
  meshes: THREE.Mesh[]; // cast a shadow while the part is solid
  box: THREE.Box3; // in mm, the model frame, together
};

export class AfterhearDevice extends HTMLElement {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(26, 1, 1, 5000);
  private pivot = new THREE.Group();
  private model = new THREE.Group();
  private parts: Part[] = [];
  private glow: THREE.MeshBasicMaterial[] = [];
  private ringMat: THREE.MeshPhysicalMaterial | null = null;
  private key!: THREE.DirectionalLight;
  private _progress = 0;
  private _shift = 0;
  private shiftNow = 0;
  private viewNow: View = { ...VIEWS.hero, focus: [...VIEWS.hero.focus] };
  private viewTarget: View = VIEWS.hero;
  private openNow = 0;
  private fadeNow: Record<Layer, number> = { screws: 1, base: 1, cell: 1, lid: 1, board: 1, bits: 1, shell: 1, mics: 1, door: 1, knob: 1 };
  private pressNow = 0;
  private pressTarget = 0;
  private pointer = new THREE.Vector2();
  private pointerNow = new THREE.Vector2();
  private visible = true;
  private dirty = true;
  private t0 = performance.now();
  private rAssembled = 60;
  private portrait = false;
  private lightSig = 0;
  private _room: { hero: [number, number]; notes: [number, number] } | null = null;
  lights: (() => Lights) | null = null;
  ready: Promise<void>;
  private resolveReady!: () => void;

  constructor() {
    super();
    this.ready = new Promise((r) => (this.resolveReady = r));
  }

  set progress(v: number) {
    const p = clamp(v);
    if (p !== this._progress) {
      this._progress = p;
      this.dirty = true;
    }
  }
  get progress() {
    return this._progress;
  }
  set shift(v: number) {
    this._shift = clamp(v);
    this.dirty = true;
  }
  set view(name: string) {
    this.viewTarget = VIEWS[name] ?? VIEWS.idea;
    this.dirty = true;
  }
  set room(r: { hero: [number, number]; notes: [number, number] } | null) {
    this._room = r;
    this.dirty = true;
  }
  press() {
    this.pressTarget = 1;
    this.dirty = true;
    setTimeout(() => ((this.pressTarget = 0), (this.dirty = true)), 140);
  }

  connectedCallback() {
    if (this.renderer) return;
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    this.appendChild(canvas);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      this.classList.add("no-webgl");
      this.dispatchEvent(new Event("nowebgl"));
      return;
    }
    this.renderer = renderer;
    const touch = matchMedia("(pointer: coarse)").matches;
    renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.75 : 2));
    // the neutral curve keeps the white nylon white and its shading readable; ACES flattened it
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 0.92;
    // the key light casts soft shadows: under the knob, into the ring round KEEP, in the type
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);

    this.scene.environmentIntensity = 0.62;
    const key = (this.key = new THREE.DirectionalLight(0xfff4e6, 2.2));
    key.position.set(-160, 260, 220);
    key.castShadow = true;
    const sc = key.shadow.camera;
    sc.left = sc.bottom = -110;
    sc.right = sc.top = 110;
    sc.near = 150;
    sc.far = 650;
    key.shadow.mapSize.setScalar(touch ? 1024 : 2048);
    key.shadow.radius = 3;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.25;
    const rim = new THREE.DirectionalLight(0xffd9a0, 1.2);
    rim.position.set(240, 60, -260);
    const fill = new THREE.HemisphereLight(0xb0aaa0, 0x0a0908, 0.4);
    this.scene.add(key, rim, fill, this.pivot);
    this.pivot.add(this.model);

    new ResizeObserver(() => this.resize()).observe(this);
    new IntersectionObserver(([e]) => (this.visible = e.isIntersecting)).observe(this);
    addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      this.pointer.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
    });
    this.load().catch((err) => {
      console.error(err);
      this.classList.add("no-webgl");
      this.dispatchEvent(new Event("nowebgl"));
    });
    const loop = () => {
      requestAnimationFrame(loop);
      if (this.visible && this.style.opacity !== "0") this.frame();
    };
    requestAnimationFrame(loop);
  }

  private async load() {
    // the setup runs in short steps with a pause between them, so a scroll on a phone stays smooth
    const bytes = modelBytes();
    await yieldToMain();
    const pmrem = new THREE.PMREMGenerator(this.renderer!);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    await yieldToMain();
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.parseAsync(await bytes, "");
    await yieldToMain();
    const scene = gltf.scene;
    scene.scale.setScalar(1000); // metres to mm
    this.pivot.quaternion.identity();
    this.pivot.position.set(0, 0, 0);
    this.model.position.set(0, 0, 0);
    this.model.add(scene);
    this.pivot.updateMatrixWorld(true);

    // each part hangs from a pivot at its own centre, in mm in the model frame
    const windows = new Map<Layer, [number, number]>();
    ORDER.forEach((l, k) => windows.set(l, [k / ORDER.length, Math.min(1, (k + 1.4) / ORDER.length)]));
    for (const obj of [...scene.children]) {
      const name = obj.name;
      // parts the page does not show
      if (HIDDEN.test(name)) {
        scene.remove(obj);
        continue;
      }
      const layer = ruleFor(name).layer;
      await yieldToMain();
      const mats = this.material(obj);
      const meshes: THREE.Mesh[] = [];
      obj.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = m.receiveShadow = true;
        meshes.push(m);
      });
      const box = new THREE.Box3().setFromObject(obj);
      const pivot = new THREE.Group();
      pivot.name = name;
      box.getCenter(pivot.position);
      this.model.add(pivot);
      pivot.updateMatrixWorld(true);
      pivot.attach(obj);
      this.parts.push({
        obj: pivot, name, layer, mats, meshes, box,
        home: pivot.position.clone(),
        lo: box.min.y, hi: box.max.y,
        spin: /^Knob/.test(name) ? Math.PI * 1.5 : 0,
        window: windows.get(layer === "mics" ? "shell" : layer) ?? [0, 0],
      });
    }
    this.model.remove(scene);
    this.addGlow();
    this.addShadow();
    this.rAssembled = 58; // half the diagonal of the 78 mm case, and a little air

    try {
      await this.renderer!.compileAsync(this.scene, this.camera);
    } catch {
      /* a frame compiles anything left */
    }
    // send the textures to the GPU one at a time, not all in the first frame
    const maps = new Set<THREE.Texture>();
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m) for (const t of [m.map, m.metalnessMap, m.roughnessMap]) if (t) maps.add(t);
    });
    for (const t of maps) {
      await yieldToMain();
      this.renderer!.initTexture(t);
    }
    await yieldToMain();
    this.dirty = true;
    this.frame();
    requestAnimationFrame(() => this.classList.add("ready"));
    this.resolveReady();
  }

  // The case parts come without normals and with one grey: the page gives each the finish that
  // src/materials.ts names. The board and its parts keep what KiCad and the texture painter gave them.
  private material(obj: THREE.Object3D): THREE.Material[] {
    const name = obj.name;
    const f = ruleFor(name).finish;
    const spec = f ? (FINISHES[f] as Finish) : null;
    const pick = spec
      ? () => {
          const m = new THREE.MeshPhysicalMaterial({
            color: spec.color, roughness: spec.roughness, metalness: spec.metalness ?? 0,
            clearcoat: spec.clearcoat ?? 0, clearcoatRoughness: spec.clearcoatRoughness ?? 0,
            sheen: spec.sheen ?? 0, sheenRoughness: 0.8, sheenColor: new THREE.Color(spec.sheenColor ?? 0xffffff),
            emissive: new THREE.Color(spec.emissive ?? 0), emissiveIntensity: spec.emissiveIntensity ?? 0,
          });
          if (spec.grain) {
            // sintered powder: a fine grain in the surface and in its roughness
            const g = grain();
            m.bumpMap = g;
            m.bumpScale = spec.grain;
            m.roughnessMap = g;
          }
          m.userData.opacity = spec.opacity ?? 1;
          if (m.userData.opacity < 1) (m.transparent = true), (m.opacity = m.userData.opacity), (m.depthWrite = false);
          if (f === "ring" && /^Ring/.test(name)) this.ringMat = m;
          return m;
        }
      : null;
    const out: THREE.Material[] = [];
    obj.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const g = mesh.geometry as THREE.BufferGeometry;
      if (!g.getAttribute("normal")) mesh.geometry = toCreasedNormals(g, THREE.MathUtils.degToRad(34));
      if (spec?.grain) boxUV(mesh.geometry as THREE.BufferGeometry);
      if (pick) mesh.material = pick();
      if (spec?.opacity) mesh.renderOrder = 4; // see through parts last
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mm of mats) {
        const s = mm as THREE.MeshStandardMaterial;
        if (s.map) {
          s.map.anisotropy = 8;
          s.envMapIntensity = 0.85;
        }
        mm.userData.opacity ??= 1;
        out.push(mm);
      }
    });
    return out;
  }

  /** where a point of a part is on the screen now, in CSS pixels of this element, or null */
  anchor(a: Anchor): { x: number; y: number } | null {
    const part = this.parts.find((p) => p.name === a.part);
    if (!part || !part.obj.visible) return null;
    const b = part.box;
    const v = new THREE.Vector3(
      b.min.x + (b.max.x - b.min.x) * a.at[0] - part.home.x,
      b.min.y + (b.max.y - b.min.y) * a.at[1] - part.home.y,
      b.min.z + (b.max.z - b.min.z) * a.at[2] - part.home.z,
    );
    part.obj.localToWorld(v).project(this.camera);
    if (v.z > 1) return null;
    return { x: ((v.x + 1) / 2) * this.clientWidth, y: ((1 - v.y) / 2) * this.clientHeight };
  }

  // a soft shadow under the base, so the white case sits on the white page instead of floating.
  // It belongs to the base: it moves and fades with it.
  private addShadow() {
    const base = this.parts.find((p) => p.layer === "base" && /^Base/.test(p.name));
    if (!base) return;
    const g = document.createElement("canvas");
    g.width = g.height = 128;
    const c = g.getContext("2d")!;
    const grad = c.createRadialGradient(64, 64, 8, 64, 64, 64);
    grad.addColorStop(0, "rgba(20,18,16,0.55)");
    grad.addColorStop(0.45, "rgba(20,18,16,0.28)");
    grad.addColorStop(1, "rgba(20,18,16,0)");
    c.fillStyle = grad;
    c.fillRect(0, 0, 128, 128);
    const m = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(g), transparent: true, depthWrite: false, toneMapped: false });
    m.userData.opacity = 0.7;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(118, 118), m);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(C[0] - base.home.x, base.lo - 0.4 - base.home.y, C[2] - base.home.z);
    plane.renderOrder = -1;
    base.obj.add(plane);
    base.mats.push(m);
  }

  // a soft halo over each light of the ring, on the frosted light ring
  private addGlow() {
    const g = document.createElement("canvas");
    g.width = g.height = 128;
    const c = g.getContext("2d")!;
    const grad = c.createRadialGradient(64, 64, 3, 64, 64, 64);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.3, "rgba(255,255,255,0.75)");
    grad.addColorStop(0.6, "rgba(255,255,255,0.22)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = grad;
    c.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(g);
    const ring = this.parts.find((p) => p.name === "Ring");
    const add = (host: Part | undefined, x: number, y: number, z: number, size: number, color = 0xd394f4) => {
      // laid over, not added: on a light case an added glow would only go white
      const m = new THREE.MeshBasicMaterial({ map: tex, color, opacity: 0, transparent: true, depthWrite: false, toneMapped: false });
      this.glow.push(m);
      if (!host) return;
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(size, size), m);
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(x - host.home.x, y - host.home.y, z - host.home.z);
      plane.renderOrder = 3;
      host.obj.add(plane);
    };
    // light 0 at 12 o'clock (the rear), then clockwise as you look down on the top
    for (let i = 0; i < LEDS; i++) {
      const a = (i / LEDS) * Math.PI * 2;
      add(ring, 36 + Math.sin(a) * RING_R, 10.96, 36 - Math.cos(a) * RING_R, 7.4);
    }
  }

  private resize() {
    if (!this.renderer) return;
    const w = this.clientWidth || innerWidth;
    const h = this.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.portrait = w / h < 1;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
    this.frame();
  }

  private frame() {
    if (!this.renderer) return;
    const now = performance.now();
    const t = (now - this.t0) / 1000;
    const p = this._progress;
    const turn = easeInOut(span(p, ...P_TURN));

    // ease the view, the key and the fades toward their targets
    const k = 0.075;
    const v = this.viewNow, tv = this.viewTarget;
    let moving = false;
    const ease = (a: number, b: number, kk = k) => {
      const d = b - a;
      if (Math.abs(d) > 1e-4) moving = true;
      return a + d * kk;
    };
    v.tilt = ease(v.tilt, tv.tilt);
    v.yaw = ease(v.yaw, tv.yaw);
    v.zoom = ease(v.zoom, tv.zoom);
    for (let i = 0; i < 3; i++) v.focus[i] = ease(v.focus[i], tv.focus[i]);
    this.pressNow = ease(this.pressNow, this.pressTarget, 0.45);
    this.shiftNow = ease(this.shiftNow, this._shift, 0.08);
    this.openNow = ease(this.openNow, (tv.open ?? 0) * turn, 0.09);
    // a section may take the device apart again
    const asm = Math.min(span(p, ...P_ASM), 1 - this.openNow);

    // parts: fly home in their windows
    let lowNow = Infinity, highNow = -Infinity;
    for (const part of this.parts) {
      const [w0, w1] = part.window;
      const [ox, oy] = APART[part.layer];
      const kk = ox || oy ? land(span(asm, w0, w1)) : 1;
      const apart = 1 - kk;
      part.obj.position.copy(part.home);
      part.obj.position.x += ox * apart * apart;
      part.obj.position.y += oy * apart;
      lowNow = Math.min(lowNow, part.lo + oy * apart);
      highNow = Math.max(highNow, part.hi + oy * apart);
      if (part.name === "Key") part.obj.position.y -= this.pressNow * PRESS;
      part.obj.rotation.y = part.spin * apart * apart;
      // layers that step back for this section
      const f = (this.fadeNow[part.layer] = ease(this.fadeNow[part.layer], 1 + ((tv.fade?.[part.layer] ?? 1) - 1) * turn, 0.09));
      const gone = f < 0.02;
      if (part.obj.visible === gone) part.obj.visible = !gone;
      const solid = f > 0.9;
      if (part.meshes[0] && part.meshes[0].castShadow !== solid) for (const m of part.meshes) m.castShadow = solid;
      for (const m of part.mats) {
        const base = m.userData.opacity as number;
        const see = f < 0.995 || base < 1;
        if (m.transparent !== see) {
          m.transparent = see;
          m.depthWrite = !see;
          m.needsUpdate = true;
        }
        m.opacity = f * base;
      }
    }
    if (!this.parts.length) lowNow = highNow = 0;

    // the stack: centred on the focus point once together, on its own middle while apart
    const apartK = 1 - asm;
    const fx = v.focus[0], fz = v.focus[2];
    const fy = v.focus[1] * (1 - apartK) + ((lowNow + highNow) / 2) * apartK;
    const stackR = Math.max(this.rAssembled, (highNow - lowNow) / 2 + 14);

    // orientation: hero while apart, turning to the section's view
    const idle = 1 - span(p, 0, 0.3);
    this.pointerNow.lerp(this.pointer, 0.05);
    if (this.pointerNow.distanceTo(this.pointer) > 0.0005) moving = true;
    const heroTilt = VIEWS.hero.tilt, heroYaw = VIEWS.hero.yaw;
    const tilt = heroTilt + (v.tilt - heroTilt) * turn;
    const yawSpin = this.viewTarget === VIEWS.spin ? t * 0.25 : 0;
    const yaw = heroYaw + (v.yaw - heroYaw) * turn + yawSpin;
    if (yawSpin) moving = true;
    const drift = _q2.setFromEuler(
      _e.set(Math.sin(t * 0.35) * 0.05 * idle + this.pointerNow.y * 0.05, Math.sin(t * 0.22) * 0.12 * idle + this.pointerNow.x * 0.08, 0),
    );
    this.pivot.quaternion.setFromAxisAngle(X, tilt).multiply(_q.setFromAxisAngle(Y, yaw)).premultiply(drift);
    this.model.position.set(-fx, -fy, -fz);
    this.pivot.position.y = Math.sin(t * 0.6) * 1.2 * idle;

    // the room for the device. A phone frames it between a top and a bottom: above the hero words,
    // then the whole screen while it goes together, then above the notes. A wide screen keeps the
    // full height and moves it sideways instead.
    const w = this.renderer.domElement.width;
    const h = this.renderer.domElement.height;
    const heroRoom = 1 - easeInOut(clamp(span(p, ...P_ASM) * 1.5));
    const s = this.shiftNow;
    let vFit = THREE.MathUtils.degToRad(this.camera.fov), offY = 0;
    const vFov = vFit;
    if (this.portrait) {
      const ch = this.clientHeight || innerHeight;
      const r = this._room ?? { hero: [64, ch * 0.5], notes: [64, ch * 0.62] };
      const full = [64, ch - 24];
      const mix = (a: number[], b: number[], t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const [t0, t1] = mix(mix(full, r.hero, heroRoom), r.notes, s);
      vFit = 2 * Math.atan(Math.tan(vFov / 2) * clamp((t1 - t0) / ch, 0.2, 1));
      offY = h * (0.5 - (t0 + t1) / 2 / ch);
    }

    // camera: fit the stack, then come in by the view's zoom
    const fitAspect = this.camera.aspect * (this.portrait ? 1 : 1 - 0.5 * this.shiftNow);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * fitAspect);
    const room = this.portrait ? 1.08 : 1.22;
    // a phone shows the whole device above the words: half the zoom
    const zoom = 1 + (v.zoom - 1) * turn * (this.portrait ? 0.5 : 1);
    const dist = ((stackR * room) / Math.sin(Math.min(vFit, hFov) / 2)) / zoom;
    this.camera.position.set(0, 0, dist);
    this.camera.lookAt(0, 0, 0);

    // a wide screen: room for the words to the right in the hero, the left half in the sections
    const offX = this.portrait ? 0 : w * 0.25 * s - w * 0.14 * heroRoom * (1 - s);
    if (Math.abs(offX) > 0.5 || Math.abs(offY) > 0.5) this.camera.setViewOffset(w, h, offX, offY, w, h);
    else this.camera.clearViewOffset();

    // looking straight onto the light top face, the room and the key light would wash it out
    const onto = span(Math.abs(tilt), 0.6, 1.57);
    this.scene.environmentIntensity = 0.62 - 0.3 * onto;
    this.key.intensity = 2.2 - 1.1 * onto;

    // the lights of the ring, purple
    const l = this.lights?.();
    const bitsSeen = this.fadeNow.bits;
    let lit = 0;
    if (l) {
      for (let i = 0; i < LEDS; i++) {
        if (this.glow[i]) this.glow[i].opacity = 0.8 * Math.pow(l.ring[i], 0.7) * bitsSeen; // kept soft: a glow through the nylon
        lit += l.ring[i];
      }
      if (this.ringMat) this.ringMat.emissiveIntensity = 0.04 + 0.3 * Math.min(1, lit / LEDS);
    }
    // draw again only when a light changed
    let sig = 0;
    if (l) for (let i = 0; i < LEDS; i++) sig = sig * 31 + Math.round(l.ring[i] * 24);
    if (sig !== this.lightSig) moving = true;
    this.lightSig = sig;
    if (!(moving || idle > 0 || this.dirty)) return;
    this.dirty = false;
    this.renderer.render(this.scene, this.camera);
  }
}

customElements.define("afterhear-device", AfterhearDevice);

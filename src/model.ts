// The model of the device. A small screen gets the copy with smaller board textures
// (public/model/afterhear-1k.glb), a large one the full copy. The page starts the download as soon
// as it asks for the 3D, at the same time as the three.js code, so neither waits for the other.
const pr = Math.min(devicePixelRatio, matchMedia("(pointer: coarse)").matches ? 1.75 : 2);
const small = innerWidth * pr <= 1100;
export const MODEL_URL = `${import.meta.env.BASE_URL}model/${small ? "afterhear-1k" : "afterhear"}.glb?v=${small ? __GLB_1K_VERSION__ : __GLB_VERSION__}`;

let bytes: Promise<ArrayBuffer> | null = null;
export const modelBytes = () =>
  (bytes ??= fetch(MODEL_URL).then((r) => {
    if (!r.ok) throw new Error(`${MODEL_URL}: ${r.status}`);
    return r.arrayBuffer();
  }));

/** gives the main thread back for a moment, so a long setup does not hold up the scroll */
export const yieldToMain = (): Promise<void> => {
  const s = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  return s?.yield ? s.yield() : new Promise((r) => setTimeout(r, 0));
};

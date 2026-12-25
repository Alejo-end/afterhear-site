// What each part of the model is made of, and with which layer it moves. The rules are read from the
// top: the first rule whose pattern matches the part's name wins. A part that no rule names keeps the
// material of the GLB (the board and its parts, textured by KiCad). A new part in the GLB needs only
// a line here.
//
// The Sculpted case (revision E): shell, port frame, door, base, cradle lid and the three keys in warm
// white SLS nylon, matte. The knob and the power slider in a slightly cooler white ASA. A smoked
// acrylic lens over the display, and the display lit with the level trace. Every case part comes
// with one "Case" material in the GLB, so the finish is chosen by the part's name. Colors are sRGB
// (the CAD values are linear: nylon 0.885 0.868 0.832, ASA 0.925 0.922 0.905, lens 0.012 0.013 0.015).

export type Layer = "screws" | "base" | "cell" | "lid" | "board" | "bits" | "shell" | "mics" | "door" | "knob";

export type Finish = {
  color: number;
  roughness: number;
  metalness?: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  sheen?: number;
  opacity?: number; // under 1: see through, like the lens
  emissive?: number;
  emissiveIntensity?: number;
};

export const FINISHES = {
  nylon: { color: 0xf2f0eb, roughness: 0.88, sheen: 0.3 }, // warm white, sintered, matte
  asa: { color: 0xf6f6f4, roughness: 0.58 }, // a little cooler and smoother than the nylon
  lens: { color: 0x1d1e21, roughness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.08, opacity: 0.6 }, // smoked acrylic, the display shows through
  oled: { color: 0x060606, roughness: 0.35 }, // the glass of the display; the trace is drawn over it
  ring: { color: 0xf1ecdf, roughness: 0.42, emissive: 0xc890f5, emissiveIntensity: 0 }, // frosted light ring, lit violet from below
  dark: { color: 0x1a1a1c, roughness: 0.6 },
  steel: { color: 0x8d8d90, roughness: 0.34, metalness: 0.9 },
  brass: { color: 0xc9a25a, roughness: 0.32, metalness: 0.95 },
  cell: { color: 0x9a9da3, roughness: 0.36, metalness: 0.75 },
  module: { color: 0xa9a9a6, roughness: 0.38, metalness: 0.85 },
  mic: { color: 0xa98fd6, roughness: 0.4, metalness: 0.4, emissive: 0x7a55c0, emissiveIntensity: 0.5 }, // lit in the accent, so the eye finds them
} satisfies Record<string, Finish>;
export type FinishName = keyof typeof FINISHES;

export type Rule = { match: RegExp; layer?: Layer; finish?: FinishName };
export const RULES: Rule[] = [
  { match: /^Screws/, layer: "screws", finish: "steel" },
  { match: /^(Base|Feet|Tripod)/, layer: "base" },
  { match: /^Base/, finish: "nylon" },
  { match: /^Feet/, finish: "dark" },
  { match: /^Tripod/, finish: "brass" },
  { match: /^Cell/, layer: "cell", finish: "cell" },
  { match: /^Lid/, layer: "lid", finish: "nylon" },
  { match: /^Key/, layer: "bits", finish: "nylon" }, // KEEP, and MARK and MODE (Key_mark, Key_mode)
  { match: /^(Ring|Gain_pipe)/, layer: "bits", finish: "ring" },
  { match: /^(Mic_gaskets|Vents)/, layer: "mics", finish: "dark" },
  { match: /^Mics/, layer: "mics", finish: "mic" },
  { match: /^Pwr_slider/, layer: "shell", finish: "asa" },
  { match: /^Lens/, layer: "shell", finish: "nylon" }, // no display for now: an older model's window is closed in nylon
  { match: /^Oled/, layer: "shell", finish: "oled" },
  { match: /^Shell/, layer: "shell", finish: "nylon" },
  { match: /^(Inserts)/, layer: "shell", finish: "brass" },
  { match: /^(Magnets_shell)/, layer: "shell", finish: "steel" },
  { match: /^(Frame|Door)/, layer: "door", finish: "nylon" },
  { match: /^(Pin|Magnets_door)/, layer: "door", finish: "steel" },
  { match: /^Knob/, layer: "knob", finish: "asa" },
  { match: /^Jack/, finish: "steel" },
  { match: /^(Mic_cables|Keep_switch|Pwr_switch|Card)/, finish: "dark" },
  { match: /^(Xiao|Encoder)/, finish: "module" },
];

/** The layer and the finish of a part, from the first rules that give each. */
export function ruleFor(name: string): { layer: Layer; finish: FinishName | null } {
  let layer: Layer | undefined, finish: FinishName | undefined;
  for (const r of RULES) {
    if (!r.match.test(name)) continue;
    layer ??= r.layer;
    finish ??= r.finish;
    if (layer && finish) break;
  }
  return { layer: layer ?? "board", finish: finish ?? null };
}

/** The lit area of the display, in mm in the model frame: its middle and its size along x and z. */
export const DISPLAY = { centre: [35.8, 9.67, 63.9] as const, size: [22.38, 5.58] as const };

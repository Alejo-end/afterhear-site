// What each part of the model is made of, and with which layer it moves. The rules are read from the
// top: the first rule whose pattern matches the part's name wins. A part that no rule names keeps the
// material of the GLB (the board and its parts, textured by KiCad). A new part in the GLB needs only
// a line here.
//
// The Sculpted case (revision E): shell, port frame, door, base, cradle lid and the KEEP key in warm
// white SLS nylon, matte. MARK, MODE, the knob and the power slider in a slightly cooler white ASA. A
// smoked grey acrylic lens over the display, and the display lit with the level trace.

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
  nylon: { color: 0xeee8dc, roughness: 0.88, sheen: 0.3 }, // warm white, sintered, matte
  asa: { color: 0xe6e8e7, roughness: 0.58 }, // a little cooler and smoother than the nylon
  lens: { color: 0x2b2c2e, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.04, opacity: 0.55 }, // smoked grey acrylic
  oled: { color: 0x060606, roughness: 0.35 }, // the glass of the display; the trace is drawn over it
  ring: { color: 0xf1ecdf, roughness: 0.42, emissive: 0xffa826, emissiveIntensity: 0 }, // frosted light ring
  dark: { color: 0x1a1a1c, roughness: 0.6 },
  steel: { color: 0x8d8d90, roughness: 0.34, metalness: 0.9 },
  brass: { color: 0xc9a25a, roughness: 0.32, metalness: 0.95 },
  cell: { color: 0x9a9da3, roughness: 0.36, metalness: 0.75 },
  module: { color: 0xa9a9a6, roughness: 0.38, metalness: 0.85 },
  mic: { color: 0xd9ae5a, roughness: 0.4, metalness: 0.6, emissive: 0xd9ae5a, emissiveIntensity: 0.55 },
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
  { match: /^(Key_mark|Key_mode)/, layer: "bits", finish: "asa" },
  { match: /^Key/, layer: "bits", finish: "nylon" }, // the KEEP key
  { match: /^(Ring|Gain_pipe)/, layer: "bits", finish: "ring" },
  { match: /^(Mic_gaskets|Vents)/, layer: "mics", finish: "dark" },
  { match: /^Mics/, layer: "mics", finish: "mic" },
  { match: /^Pwr_slider/, layer: "shell", finish: "asa" },
  { match: /^Lens/, layer: "shell", finish: "lens" },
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

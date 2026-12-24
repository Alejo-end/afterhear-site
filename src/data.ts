// The rows of the firmware's table of lights that the page can show.
import type { Pattern } from "./recorder";
export const LIGHTS: { pattern: Pattern; text: string }[] = [
  { pattern: "listening", text: "Listening. One dim light every 2 s." },
  { pattern: "take", text: "A take runs. The whole ring glows, the level on top." },
  { pattern: "marker", text: "Marker set. A short bright flash." },
  { pattern: "ending", text: "The take ends. A dot runs around. Wait before power off." },
  { pattern: "refused", text: "KEEP refused: no card, card full or busy." },
  { pattern: "battery", text: "Battery. The ring fills to the charge." },
  { pattern: "charging", text: "Charging. The last light breathes." },
  { pattern: "clip", text: "CLIP, red. A mic is at its limit. Move away from the sound." },
  { pattern: "radio", text: "RADIO, amber. The radio is on." },
];

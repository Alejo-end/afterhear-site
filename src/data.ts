// The rows of the firmware's table of lights that the page can show.
import type { Pattern } from "./recorder";
export const LIGHTS: { pattern: Pattern; label: string; text: string }[] = [
  { pattern: "listening", label: "Listening", text: "One dim light every 2 s. Nothing is saved." },
  { pattern: "take", label: "Take", text: "A take runs. The whole ring glows, the level on top." },
  { pattern: "marker", label: "Marker", text: "Marker set. One short, bright flash." },
  { pattern: "ending", label: "Ending", text: "The take ends. A dot runs round. Wait before power off." },
  { pattern: "refused", label: "Refused", text: "KEEP refused: no card, card full or busy." },
  { pattern: "battery", label: "Battery", text: "The ring fills to the charge." },
  { pattern: "charging", label: "Charging", text: "The last light breathes." },
  { pattern: "clip", label: "CLIP", text: "CLIP, red. A mic is at its limit. Move away from the sound." },
  { pattern: "radio", label: "RADIO", text: "RADIO, purple. The radio is on." },
];

// What the firmware (revision C) holds, from its feature table. Only features that are
// written are here. "host tested" means that a test runs the same code on a computer. No
// feature has run on a board.
export type Feature = { what: string; how: string; tested: boolean };
export const FIRMWARE: { group: string; items: Feature[] }[] = [
  {
    group: "recording",
    items: [
      { what: "Ring of the past", how: "24 bit stereo in the module's PSRAM, 25 s at 48 kHz.", tested: true },
      { what: "Pre-roll and post-roll", how: "The past in a take from 0 to 25 s. Up to 60 s after the press that ends it.", tested: true },
      { what: "Past only takes", how: "One press keeps the past and nothing after it.", tested: true },
      { what: "Level trigger", how: "A sound above a set level starts a take with its past.", tested: true },
      { what: "Sound diary", how: "Keeps a slice of sound at a set interval.", tested: true },
      { what: "Markers", how: "A push on the encoder during a take sets a cue point. Up to 31 per file.", tested: true },
      { what: "Two paths joined", how: "The LO and the HI path of each mic become one signal, with calibration.", tested: true },
      { what: "Low cut and limiter", how: "Low cut from 40 to 240 Hz. A limiter for 24 and 16 bit files and for headphones.", tested: true },
      { what: "Stereo tools", how: "Channel swap, trim for each channel, width, and a wider bass for mics that sit close.", tested: true },
    ],
  },
  {
    group: "card and files",
    items: [
      { what: "32 bit float files", how: "The default. 24 bit and 16 bit files with gain, limiter and dither.", tested: true },
      { what: "Broadcast data", how: "The clock time in each file, with project, scene and take names.", tested: true },
      { what: "Takes over 4 GB", how: "On exFAT the file header changes to RF64 by itself.", tested: true },
      { what: "exFAT and FAT32", how: "On FAT32 a long take goes on in a second file.", tested: true },
      { what: "Safe against a power cut", how: "The header is on the card before the first sound. An open take is repaired at the next start.", tested: true },
      { what: "Card full", how: "The take ends by itself and the file is whole.", tested: true },
      { what: "Settings on the card", how: "A text file on the card sets every option.", tested: true },
    ],
  },
  {
    group: "controls and lights",
    items: [
      { what: "KEEP", how: "The moment of the press is stored with the sound.", tested: false },
      { what: "Level on the ring", how: "For 5 s after a touch, or always.", tested: true },
      { what: "Listening light", how: "Others can see that the device listens. Dark mode is a choice that the user must make.", tested: true },
      { what: "CLIP light", how: "Shows that a mic is at its own limit.", tested: true },
      { what: "Battery on the ring", how: "A push on the encoder shows the charge.", tested: true },
      { what: "Self test", how: "Twelve fault codes on the ring at start.", tested: false },
      { what: "Headphone monitor", how: "Live sound with volume on the encoder.", tested: false },
    ],
  },
  {
    group: "power and connections",
    items: [
      { what: "Cell cutoff", how: "A safe stop on a low cell, and a higher limit in the cold.", tested: true },
      { what: "Charge rules", how: "The charger rests when the board is too hot.", tested: true },
      { what: "Watchdog", how: "After 20 s without progress the device starts again and repairs the open take.", tested: false },
      { what: "Own Wi-Fi network", how: "One password per device, made at the first start. The radio is off unless you turn it on.", tested: false },
      { what: "No take with the radio on", how: "KEEP turns the radio off first, so radio noise stays out of the mics.", tested: false },
      { what: "Settings in flash", how: "Written only when a setting changes.", tested: true },
    ],
  },
];

// The rows of the firmware's table of lights that the page can show.
import type { Pattern } from "./recorder";
export const LIGHTS: { pattern: Pattern; text: string }[] = [
  { pattern: "listening", text: "Listening. One dim light every 2 s." },
  { pattern: "filling", text: "The memory fills after start. The light walks once around." },
  { pattern: "level", text: "Level, for 5 s after a touch." },
  { pattern: "take", text: "A take runs. The whole ring glows, the level on top." },
  { pattern: "marker", text: "Marker set. A short bright flash." },
  { pattern: "ending", text: "The take ends. A dot runs around. Wait before power off." },
  { pattern: "refused", text: "KEEP refused: no card, card full or busy." },
  { pattern: "battery", text: "Battery. The ring fills to the charge." },
  { pattern: "charging", text: "Charging. The last light breathes." },
  { pattern: "menu", text: "Mode menu. Four places, the chosen one blinks." },
  { pattern: "clock", text: "The clock is not set." },
  { pattern: "low", text: "Listening with a low cell. Two blinks at 6 o'clock." },
  { pattern: "disk", text: "USB disk mode. Two lights move slowly." },
  { pattern: "clip", text: "CLIP, red. A mic is at its limit. Move away from the sound." },
  { pattern: "radio", text: "RADIO, amber. The radio is on." },
];

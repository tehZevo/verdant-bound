import { RAMPS, type RampName } from './fxlight';

/** The item icons' shared palette: one character per colour in a glyph grid
 *  (see itemicons.ts). '.' and unknown characters are transparent. Tints are
 *  deep enough to read on the icons' white tile. */
export const PAL: Record<string, string> = {
  o: '#0d1424', // glyph outline
  x: '#7d8b9e', // steel shaft
  a: '#2fb4f5', // cyan glow
  A: '#1c6fb8', // deep cyan
  g: '#f2b31c', // gold
  G: '#a8741a', // dark gold
  w: '#c8944a', // wood
  W: '#8a5f2a', // dark wood
  L: '#b08550', // rope tan
  e: '#3fcf6a', // green
  E: '#2fa85f', // dark green
  r: '#ff9f6b', // orange
  R: '#e0552f', // red
  p: '#a77af5', // violet
  s: '#f2d0a9', // skin (boot cuff)
  b: '#7a5232', // boot leather
  y: '#f5c800', Y: '#b88a00', // Talon Dive yellow
  P: '#9b5cff', D: '#4a2390', // Crystal Tide / Trefoil Tempest purple
  k: '#f55cc4', // Trefoil Tempest pink
  i: '#62c6f2', I: '#2a8fd0', // Skyward Assault light blue
  n: '#ff5a4a', // Cyclone Sweep red highlight
  t: '#5ff0c8', T: '#1f9a8a', // Wind Arrows teal
};

/** A skill or status icon: its 10x10 rows and the palette they're painted in
 *  (see icons.ts). '.' and characters missing from the palette are transparent. */
export type IconGlyph = { pal: Record<string, string>; rows: string[] };

/** Materials that have no effect to take their colours from, in five tones
 *  each like a ramp's: outline, shade, mid, light, highlight. */
const MATERIALS = {
  wood: ['#3a200c', '#6e4618', '#a8732e', '#d6a35a', '#f2d29a'],
  steel: ['#1e2632', '#4c5a6c', '#7d8b9e', '#b4c0ce', '#e4ecf4'],
  leather: ['#2e1a0c', '#5a3618', '#8a5a2c', '#b88250', '#e0b484'],
  shadow: ['#0e0818', '#241a3a', '#3e3260', '#5e5288', '#8c82b4'],
};
export type Material = RampName | keyof typeof MATERIALS;

/** How much darker an outline is than its ramp's darkest stop. */
const OUTLINE = 0.55;

const hex = (c: number[]): string => '#' + c.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('');

/** The five tones an icon paints a colour in, darkest first: outline, shade,
 *  mid, light and highlight. A skill's colours are its effect's own ramp
 *  (fxlight.ts), stops 0-3, under an outline that is the ramp's darkest stop
 *  deepened; the ramp's last stop is white, which would vanish on the tile. */
export function tones(m: Material): string[] {
  if (m in MATERIALS) return MATERIALS[m as keyof typeof MATERIALS];
  const stops = RAMPS[m as RampName].slice(0, 4).map(([, c]) => c.slice(5, -1).split(',').map(Number).slice(0, 3));
  return [stops[0].map((n) => n * OUTLINE), ...stops].map(hex);
}

/** Palette entries for one colour: `chars` names its tones darkest first
 *  (outline, shade, mid, light, highlight), e.g. hue('red', '12345'). */
export function hue(m: Material, chars: string): Record<string, string> {
  const t = tones(m);
  return Object.fromEntries([...chars].map((ch, i) => [ch, t[i]]));
}

/** White, for a glint on a shape's lit (top-left) side. */
export const GLINT: Record<string, string> = { w: '#ffffff' };

/** The skill icons' palette: one character per colour in a glyph grid
 *  (see icons.ts). '.' and unknown characters are transparent. Tints are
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
  // skill colours: each attack reads by its hue (effects use the same, fxsprites.ts)
  y: '#f5c800', Y: '#b88a00', // Talon Dive yellow
  P: '#9b5cff', D: '#4a2390', // Crystal Tide / Trefoil Tempest purple
  k: '#f55cc4', // Trefoil Tempest pink
  i: '#62c6f2', I: '#2a8fd0', // Skyward Assault light blue
  n: '#ff5a4a', // Cyclone Sweep red highlight
  t: '#5ff0c8', T: '#1f9a8a', // Wind Arrows teal
};

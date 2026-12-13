import { fillRect, newGrid, type Grid } from './grid';

/* ============================================================
   MOB SHOT ART (#889)
   What the enemies' real attacks put in the air (mobattack.ts): the
   Bee's sting, a dart drawn facing right (turned along its flight when
   drawn); the Poison Frog's glob of spit, wobbling in two frames; and a
   puff of the Toadstool's spores, two frames, a cloud of them drawn
   over its dome.
   Baked to PNG with the rest of the scenery (artsheets.ts: mobshot/sting,
   mobshot/spit/<frame>, mobshot/spores/<frame>).
   ============================================================ */

const STING = [
  '.oo....',
  'oyyYkkk',
  '.oo....',
];
const STING_PAL = { o: '#2a2010', y: '#f0c030', Y: '#b88a18', k: '#1a1010' };

const SPIT = [[
  '.ooo.',
  'olgGo',
  'ogggo',
  'oGgGo',
  '.ooo.',
], [
  '......',
  '.oooo.',
  'olggGo',
  'oGggGo',
  '.oooo.',
  '......',
]];
const SPIT_PAL = { o: '#1a3a10', l: '#e8ffb0', g: '#8ad040', G: '#4a8a20' };

const SPORES = [[
  '..ppp....',
  '.pPPPp.s.',
  'pPPsPPp..',
  'pPPPPPp.s',
  '.pPPPp...',
  '..ppp..s.',
], [
  '...ppp...',
  '.spPPPp..',
  '.pPPPsPp.',
  '.pPPPPPp.',
  's.pPPPp..',
  '...ppp.s.',
]];
const SPORES_PAL = { p: '#c8a8d8a0', P: '#e8d0f0c0', s: '#f8f0a0' };

/** Rows of palette keys as pixels ('.' clear). */
function paint(rows: string[], pal: Record<string, string>): Grid {
  const g = newGrid(Math.max(...rows.map((r) => r.length)), rows.length);
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (pal[ch]) fillRect(g, x, y, 1, 1, pal[ch]); }));
  return g;
}

/** Frames of the spit's wobble and the spores' drift. */
export const SPIT_FRAMES = SPIT.length, SPORE_FRAMES = SPORES.length;

export const stingGrid = (): Grid => paint(STING, STING_PAL);
export const spitGrid = (f: number): Grid => paint(SPIT[f], SPIT_PAL);
export const sporesGrid = (f: number): Grid => paint(SPORES[f], SPORES_PAL);

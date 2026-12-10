import { fillRect, newGrid, type Grid } from './grid';
import type { Powder } from './types';

/* ============================================================
   POWDER ART (#821)
   The three powders' inventory icons: one heap with rounded bottom
   corners, in the powder's colour, and over it the glint that names it -
   a crossed spark for Might, a ring for Ward, scattered twinkles for Grace.
   Bare 10x10 glyphs, like every item icon (#1316).
   Baked to PNG with the rest of the scenery (artsheets.ts: powder/<kind>).
     o outline   h powder highlight   l powder   L powder shade   s glint
   ============================================================ */

const HEAP = [
  '...oooo...',
  '..ohhllo..',
  '.ohlllllo.',
  'ohllllllLo',
  '.olllLLLo.',
  '..oooooo..',
];

/** The four rows over the heap: each powder's glint. */
const GLINT: Record<Powder, string[]> = {
  might: ['......s.s.', '.......s..', '......s.s.', '..........'],
  ward: ['......sss.', '......s.s.', '......sss.', '..........'],
  grace: ['.s......s.', '....s.....', '.......s..', '..s.......'],
};

const PAL: Record<Powder, Record<string, string>> = {
  might: { h: '#ffa07a', l: '#d83a2a', L: '#8a1e1a', s: '#fff0c0' },
  ward: { h: '#a8d0ff', l: '#3f74d8', L: '#22418a', s: '#e8f4ff' },
  grace: { h: '#fff3a8', l: '#f2b31c', L: '#a8741a', s: '#ffffff' },
};

/** A powder's icon as pixels. */
export function powderGrid(kind: Powder): Grid {
  const pal: Record<string, string> = { o: '#0d1424', ...PAL[kind] };
  const g = newGrid(10, 10);
  [...GLINT[kind], ...HEAP].forEach((r, y) => [...r].forEach((ch, x) => { if (pal[ch]) fillRect(g, x, y, 1, 1, pal[ch]); }));
  return g;
}

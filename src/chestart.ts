import { fillRect, newGrid, type Grid } from './grid';

/* ============================================================
   CHEST ART
   The treasure chest a hunting floor sometimes holds (#1767): a
   wooden box with two gold bands and a gold lock, shut; open, its
   lid tips back, showing its dark inside, over a heap of glinting
   gold. Both share the body's rows, bottom-aligned, so it doesn't
   jump when it opens.
   Baked to PNG with the rest of the scenery (artsheets.ts: chest/*).
     o outline   h lid highlight   w wood   W wood shade
     g gold band G gold shade      y lock   k keyhole
     d inside    Y treasure glint
   ============================================================ */

const CLOSED = [
  '.oooooooooooooo.',
  'ohhhghhhhhhghhho',
  'owwwgwwwwwwgwwwo',
  'oWWWgWWWWWWgWWWo',
  'oGGGGGyyyyGGGGGo',
  'owwwgwykkywgwwwo',
  'owwwgwyGGywgwwwo',
  'owwwgwwwwwwgwwwo',
  'oWWWgWWWWWWgWWWo',
  'oWWWGWWWWWWGWWWo',
  'oooooooooooooooo',
];

const OPEN = [
  '..oooooooooooo..',
  '..oWgWWWWWWgWo..',
  '..odgddddddgdo..',
  '.oddddddddddddo.',
  'odyYdyydYyddydyo',
  'oyYyyyYyyYyyyYyo',
  'oGGGGGGGGGGGGGGo',
  'owwwgwwwwwwgwwwo',
  'owwwgwwwwwwgwwwo',
  'owwwgwwwwwwgwwwo',
  'oWWWgWWWWWWgWWWo',
  'oWWWGWWWWWWGWWWo',
  'oooooooooooooooo',
];

const PAL: Record<string, string> = {
  o: '#2a1608',
  h: '#c08a50',
  w: '#a0663a',
  W: '#7a4a26',
  g: '#e8c050',
  G: '#b08a30',
  y: '#f0d878',
  k: '#2a1608',
  d: '#3a2010',
  Y: '#fff0a0',
};

/** The chest as pixels, shut or open. */
export function chestGrid(open: boolean): Grid {
  const rows = open ? OPEN : CLOSED;
  const g = newGrid(rows[0].length, rows.length);
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (PAL[ch]) fillRect(g, x, y, 1, 1, PAL[ch]); }));
  return g;
}

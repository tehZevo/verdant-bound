import { fillRect, newGrid, type Grid } from './grid';

/* ============================================================
   HATS
   The hats a town stylist sells (look.hat: 0 is none, then these
   in order). A hat is its own layer over the head, drawn at the head's
   anchor (layered.ts), so the sprite needs no copy per hat. Each is
   authored facing right: `left` and `top` place its first column and
   row in head pixels; never above head row -5, so it stays on the
   stacking canvas in every pose. Baked to PNG with the rest of the
   scenery (artsheets.ts: hat/<n>).
   Seen from behind (the climb), a hat shows its `back` view, centred
   over the back of the head: hat/<n>/back. A hat that looks the same
   from behind leaves it out and shows its front.
   ============================================================ */

/** A hat's look from one side: its rows, and where its top-left sits in head pixels. */
export interface HatView { rows: string[]; left: number; top: number }
export interface HatDef extends HatView { name: string; price: number; pal: Record<string, string>; back?: HatView }

const OUT = '#1b2235';

export const HATS: HatDef[] = [
  { name: 'STRAW HAT', price: 500, pal: { y: '#e8c870', Y: '#c8a048', r: '#c8443a' }, left: -3, top: -1, rows: [
    '........oooooooo......',
    '.......oyyyyyyyyo.....',
    '......oYyyyyyyyyyo....',
    '......orrrrrrrrrro....',
    '...ooYyyyyyyyyyyyyoo..',
    '.ooyyyyyyyyyyyyyyyyyyo',
    'oYYyyyyyyyyyyyyyyyyyyo',
    '.ooooooooooooooooooooo',
  ], back: { left: -2, top: -1, rows: [ // the brim even on both sides
    '.......oooooooo.......',
    '......oyyyyyyyyo......',
    '.....oYyyyyyyyyyo.....',
    '.....orrrrrrrrrro.....',
    '..ooYyyyyyyyyyyyyyoo..',
    '.oyyyyyyyyyyyyyyyyyyo.',
    'oYyyyyyyyyyyyyyyyyyyyo',
    '.oooooooooooooooooooo.',
  ] } },
  { name: 'CAP', price: 1500, pal: { b: '#3a6ad0', B: '#284a98', w: '#ffffff' }, left: 2, top: -1, rows: [
    '....oooooooo......',
    '..oobbbwbbbboo....',
    '.oBbbbbbbbbbbbo...',
    'oBbbbbbbbbbbbbbo..',
    'oBbbbbbbbbbbbbbo..',
    'oooooooooooooBBBBo',
    '.............oooo.',
  ], back: { left: 1, top: -1, rows: [ // the bill hidden in front, the strap over the gap at the back
    '....oooooooo....',
    '..oobbbwwbbboo..',
    '.oBbbbbbbbbbbbo.',
    'oBbbbbbbbbbbbbbo',
    'oBbbbo....obbbbo',
    'ooooooBBBBoooooo',
  ] } },
  { name: 'TOP HAT', price: 4000, pal: { k: '#2a2d3a', K: '#45495a', r: '#a8303a' }, left: 2, top: -5, rows: [
    '...oooooooo...',
    '...oKkkkkko...',
    '...oKkkkkko...',
    '...oKkkkkko...',
    '...oKkkkkko...',
    '...orrrrrro...',
    '...oKkkkkko...',
    '.ooKkkkkkkkoo.',
    'oKkkkkkkkkkkko',
    '.oooooooooooo.',
  ] },
  { name: 'WIZARD HAT', price: 10000, pal: { b: '#4a4ab8', B: '#34348a', y: '#ffd166' }, left: -1, top: -5, rows: [
    '.oo................',
    'obbo...............',
    '.oBbo..............',
    '..oBbo.............',
    '...oBbbo...........',
    '...oBbbybo.........',
    '..oBbbbbbbbo.......',
    '..oBbbbbbbybbo.....',
    '.oBbbbbbbbbbbbbo...',
    'oyyyyyyyyyyyyyyyyyo',
    '.ooooooooooooooooo.',
  ] },
  { name: 'CROWN', price: 25000, pal: { y: '#ffd166', Y: '#c9952f', r: '#e0405a', b: '#5ab0ff' }, left: 1, top: -2, rows: [
    '..o.....o.....o.',
    '.oyo...oyo...oyo',
    '.oyyo.oyyyo.oyyo',
    '.oyyyyyyyyyyyyyo',
    '.oyrryyybyyyrryo',
    '.oYYYYYYYYYYYYYo',
    '.ooooooooooooooo',
  ] },
];

/** Hat `n` (1 = the first in HATS) as pixels, from behind with `back`. */
export function hatGrid(n: number, back = false): Grid {
  const h = HATS[n - 1], { rows } = hatView(h, back), all: Record<string, string> = { o: OUT, ...h.pal };
  const g = newGrid(rows[0].length, rows.length);
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (all[ch]) fillRect(g, x, y, 1, 1, all[ch]); }));
  return g;
}

/** A hat's view from the front, or from behind (its front if it has no back view). */
export const hatView = (h: HatDef, back: boolean): HatView => (back && h.back ? h.back : h);

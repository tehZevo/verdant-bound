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
export interface HatDef extends HatView {
  name: string; price: number; pal: Record<string, string>; back?: HatView;
  /** Only this body is offered it (look.body: 0 hers, 1 his); absent: everyone. */
  body?: number;
  /** An event hat (#1677): bought at Santa's shop for snowflakes, never from
   *  a stylist — its price here is 0, so once bought it costs nothing to put on. */
  event?: boolean;
  /** Pixels to lift it on her body (look.body 0), where her hair sits higher. */
  herLift?: number;
}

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
  // The head coverings (#1478): hers only. Modest cloth coverings drawn
  // over her hair, tied at the nape, so the climb shows the knot.
  { name: 'HEADBAND', price: 400, body: 0, pal: { f: '#7f9c7a', F: '#5e7a5a' }, left: -3, top: -2, rows: [
    '........ooooooo.....',
    '......oofFffFffoo...',
    '....ooFffFffFffFfo..',
    '..ooffFffFffFffFffo.',
    'oofFffFffFffFffFffFo',
    '.ooooooooooooooooooo',
  ], back: { left: 0, top: 0, rows: [
    '.....oooooooo.....',
    '...oofFffFffFoo...',
    '..oFffFffFffFffo..',
    '.ofFffFffFffFffFo.',
    'offFffFffFffFffFfo',
    'oooooooooooooooooo',
  ] } },
  { name: 'KERCHIEF', price: 600, body: 0, pal: { f: '#6a8cb8', F: '#4e6c94', h: '#8eaad0' }, left: -5, top: -2, rows: [
    '..........ooooooo......',
    '........oohhhhhhhoo....',
    '......oofffffffffffo...',
    '....ooffffffffffffffo..',
    '..oofffffffffffffffffo.',
    '...offfffffffffffffffo.',
    '..offfffffffffffffffffo',
    '..offfffffffffooooooooo',
    '.offfffffffooo.........',
    '.offffffooo............',
    'offffooo...............',
    'oFFFo..................',
    '.oFo...................',
    '.oFFo..................',
    '..oo...................',
  ], back: { left: -1, top: -1, rows: [
    '.......oooooo......',
    '.....ooffffffoo....',
    '...ooffffffffffo...',
    '..offfffffffffffo..',
    '.offfffffffffffffo.',
    'offfffffffffffffffo',
    'offfffffffffffffffo',
    '.oooffffffffffffooo',
    '....ooffffffffoo...',
    '......oofffooo.....',
    '........oFo........',
    '.......oFFFo.......',
    '........oFo........',
    '........oFo........',
    '........oFo........',
    '.........o.........',
  ] } },
  { name: 'SCARF', price: 800, body: 0, pal: { f: '#e8996e', F: '#c0714a', h: '#f6c39a' }, left: -5, top: -2, rows: [
    '..........ooooooo......',
    '........oohhhhhhhoo....',
    '......oofffffffffffo...',
    '....ooffffffffffffffo..',
    '..oofffffffffffffffffo.',
    '...offfffffffffffffffo.',
    '..offfffffffffffffffffo',
    '..offfffffffffooooooooo',
    '.offfffffffooo.........',
    '.offffffooo............',
    'offffooo...............',
    'oFFFo..................',
    'oFFFo..................',
    'oFFFo..................',
    'oFFFo..................',
    'oFFFo..................',
    'oFFFo..................',
    'oFFoo..................',
    'oFo....................',
    'ooo....................',
  ], back: { left: -1, top: -1, rows: [
    '.......oooooo......',
    '.....ooffffffoo....',
    '...ooffffffffffo...',
    '..offfffffffffffo..',
    '.offfffffffffffffo.',
    'offfffffffffffffffo',
    'offfffffffffffffffo',
    '.oooffffffffffffooo',
    '....ooffffffffoo...',
    '......oofffooo.....',
    '........oFo........',
    '.......oFFFo.......',
    '.......oFFFFo......',
    '.......oFFFFo......',
    '.......oFFFFo......',
    '.......oFFFFo......',
    '.......oFFFFo......',
    '.......oFFooo......',
    '.......oFo.........',
    '.......ooo.........',
  ] } },
  // The jolly hat (#1677): a Santa hat — a red cone with a flopped tip and a
  // white pom, over a white fur brim. Santa's shop sells it for snowflakes,
  // not a stylist (see event): its price here is 0, so once bought it is
  // yours to put on for nothing, any time of year.
  { name: 'JOLLY HAT', price: 0, event: true, pal: { r: '#d8303a', R: '#a02028', w: '#ffffff', W: '#d8e0ec' }, left: -8, top: -3, herLift: 1, rows: [
    '........ooooooo..........',
    '......oorrrrrrroo........',
    '....oorrrrrrrrrrroo......',
    '...orrRRooorrrrrrrro.....',
    '.orrRRo...orrrrrrrrro....',
    '.oRRo.....orrrrrrrrrrro..',
    'oooooo...orrrrrrrrrrrrro.',
    'owwwwwo.oowwwwwwwwwwwwwoo',
    'owwwwwwoowwwwwwwwwwwwwwwo',
    'oWwwwwWo.oWWwwwwwwwwwWWWo',
    '.oWWWWo..ooooooooooooooo.',
    '..oooo...................',
  ], back: { left: -2, top: -3, rows: [ // the tip hangs down the back, its pom over the brim
    '.......ooooooo.......',
    '.....oorrrrrrroo.....',
    '....orrrrrrrrrrro....',
    '...orrrrrrrrrrrrro...',
    '..orrrrrRRRrrrrrrro..',
    '..orrrrRRRRRrrrrrro..',
    '..orrrroooooorrrrro..',
    '.oowwwowwwwwowwwwwoo.',
    '.owwwwowwwwwowwwwwwo.',
    '.oWWwwoWwwwWowwwwWWo.',
    '.ooooooWWWWWoooooooo.',
    '.......ooooo.........',
  ] } },
];

/** The event hat's number in HATS (1-based, as look.hat; 0: there is none). */
export const EVENT_HAT = HATS.findIndex((h) => h.event) + 1;

/** Hat `n` (1 = the first in HATS) as pixels, from behind with `back`. */
export function hatGrid(n: number, back = false): Grid {
  const h = HATS[n - 1], { rows } = hatView(h, back), all: Record<string, string> = { o: OUT, ...h.pal };
  const g = newGrid(rows[0].length, rows.length);
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (all[ch]) fillRect(g, x, y, 1, 1, all[ch]); }));
  return g;
}

/** A hat's view from the front, or from behind (its front if it has no back view). */
export const hatView = (h: HatDef, back: boolean): HatView => (back && h.back ? h.back : h);

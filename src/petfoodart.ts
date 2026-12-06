import { fillRect, newGrid, type Grid } from './grid';

/* ============================================================
   PET FOOD ART (#1130)
   The pet food item: a bone-shaped biscuit, a 10x10 glyph on the 12x12
   tile every item icon shares (#910), like the misc bag (miscart.ts).
   And the keeper's food bowl: a blue dish heaped with kibble, set on
   the ground by the pet keeper so the stall shows what it sells.
   Baked to PNG with the rest of the scenery (artsheets.ts: misc/petfood,
   misc/petbowl).
     o outline   h biscuit highlight   b biscuit   B biscuit shade
     k kibble    K kibble shade        d dish highlight   e dish   E dish shade
   ============================================================ */

/** The tile the icon sits in, frame included. */
export const FOOD_TILE = 12;

const BONE = [
  '..........',
  '..........',
  '.oo....oo.',
  'ohhoooohho',
  'ohhhhhhhbo',
  'obbbbbbbBo',
  'obBoooobBo',
  '.oo....oo.',
  '..........',
  '..........',
];

const BOWL = [
  '....oooo....',
  '..ookkKkoo..',
  '.okKkkkKkko.',
  'oooooooooooo',
  'odddddddddeo',
  '.oeeeeeeeEo.',
  '..oEEEEEEo..',
  '...oooooo...',
];

const PAL: Record<string, string> = {
  o: '#0d1424',
  h: '#f2dcae',
  b: '#d9b77e',
  B: '#a9824f',
  k: '#b8743a',
  K: '#7e4a22',
  d: '#9ec8ff',
  e: '#5f8fe0',
  E: '#3f62a8',
};

/** Paint rows of palette letters into a grid at (dx, dy). */
function paintRows(g: Grid, rows: string[], dx: number, dy: number): void {
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (PAL[ch]) fillRect(g, x + dx, y + dy, 1, 1, PAL[ch]); }));
}

/** The pet food icon: the shared frame with the biscuit on top, or the bare
 *  10x10 glyph when `bare`. */
export function petFoodGrid(bare = false): Grid {
  const size = bare ? BONE[0].length : FOOD_TILE;
  const g = newGrid(size, size);
  if (!bare) {
    // the frame: a 1px border with its corners cut, a white tile inside
    for (let r = 0; r < FOOD_TILE; r++) {
      const corner = r === 0 || r === FOOD_TILE - 1 ? 1 : 0;
      fillRect(g, corner, r, FOOD_TILE - 2 * corner, 1, '#000');
    }
    fillRect(g, 1, 1, FOOD_TILE - 2, FOOD_TILE - 2, '#fff');
  }
  const pad = bare ? 0 : (FOOD_TILE - BONE[0].length) / 2;
  paintRows(g, BONE, pad, pad);
  return g;
}

/** The keeper's food bowl, standing on the ground (its bottom row is the floor). */
export function petBowlGrid(): Grid {
  const g = newGrid(BOWL[0].length, BOWL.length);
  paintRows(g, BOWL, 0, 0);
  return g;
}

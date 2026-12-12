import { ctx } from './canvas';

/* ============================================================
   MAP ICONS (#1558)
   The MAP page's markers, drawn a pixel at a time like the tiny font:
   each full town its own 9x9 picture, every rest stop one small tent
   and every area one small pair of crossed swords. A letter is a
   colour (MAP_INK), a dot is clear.
   ============================================================ */

/** The icons' colours, by letter. */
const MAP_INK: Record<string, string> = {
  k: '#050a14', // outline, doorways
  g: '#ffd166', G: '#b8902a', // gold
  w: '#eaf2ff', // sail, highlight
  b: '#6aa8e8', B: '#3a6ab0', // water, steel
  s: '#e8d090', // sand, thatch
  n: '#a8784a', N: '#5e3e24', // wood
  e: '#6ac86a', E: '#3a8a3a', // leaves, moss
  y: '#a8a4b0', Y: '#6a6670', // stone
  r: '#e05a5a', // a banner
  p: '#8a6ad8', // slate roof
  l: '#fff4c0', // lit window
};

type Icon = readonly string[];

/** Each full town's own icon, by town id. */
export const TOWN_ICONS: Record<string, Icon> = {
  // a shipwreck on the beach
  driftwood: ['....n....', '....nw...', '....nww..', '....nwww.', 'kNnnnnnNk', '.kNNNNNk.', 'bbbsssbbb', 'bsssssssb', '.sssssss.'],
  // an anchor
  saltwick: ['...bbb...', '...b.b...', '...bbb...', '..bbbbb..', '....b....', '....b....', 'b...b...b', '.b..b..b.', '..bbbbb..'],
  // a thatched hut among the reeds
  reedmouth: ['N...s...N', 'e..sss..e', 'e.sssss.e', 'esssssssN', 'e.nnnnn.e', 'e.nNlNn.e', 'e.nNkNn.e', 'bbbbbbbbb', '.bbbbbbb.'],
  // a mossy stone gate
  mossgate: ['eEeeeeeEe', 'yyyyyyyyy', 'yyYkkkYyy', 'yykkkkkyy', 'yEkkkkkyy', 'yykkkkkEy', 'yykkkkkyy', 'Eykkkkkye', 'yykkkkkyy'],
  // a keep flying its banner
  banneret: ['....krr..', '....kr...', 'y.y.k.y.y', 'yyyyyyyyy', 'yyYyyyYyy', 'yyyyyyyyy', 'yyyykyyyy', 'yyykkkyyy', 'YYYkkkYYY'],
  // a manor of two gables, its windows lit
  hollowmere: ['..p...p..', '.ppp.ppp.', 'ppppppppp', '.YYYYYYY.', '.YlYYYlY.', '.YYYYYYY.', '.YlYkYlY.', '.YYYkYYY.', '.YYYkYYY.'],
  // the abbey's bell
  bellcourt: ['....k....', '...ggg...', '..ggggg..', '..gwggg..', '..gwggg..', '.ggggggg.', 'ggggggggg', 'GGGGGGGGG', '....G....'],
};

/** A rest stop: a small tent. */
export const REST_ICON: Icon = ['..g..', '.ggg.', '.gkg.', 'ggkgg', 'gkkkg'];
/** An area: a pair of crossed swords. */
export const PATH_ICON: Icon = ['w...w', '.w.w.', '..w..', '.w.w.', 'n...n'];

/** Draw an icon centred on (x, y), outlined in the dark ink so it reads on
 *  the trail behind it. */
export function drawIcon(icon: Icon, x: number, y: number): void {
  const w = icon[0].length, h = icon.length, x0 = Math.round(x - (w - 1) / 2), y0 = Math.round(y - (h - 1) / 2);
  ctx.fillStyle = MAP_INK.k;
  icon.forEach((row, iy) => [...row].forEach((ch, ix) => {
    if (ch !== '.') ctx.fillRect(x0 + ix - 1, y0 + iy - 1, 3, 3);
  }));
  icon.forEach((row, iy) => [...row].forEach((ch, ix) => {
    if (ch === '.') return;
    ctx.fillStyle = MAP_INK[ch];
    ctx.fillRect(x0 + ix, y0 + iy, 1, 1);
  }));
}

/* ============================================================
   DECOR KIT
   The primitives every town and room decor painter shares: the paint
   callback, the town palette, the common colours, and the small shapes
   (a roof, a lit window) the buildings are made of.
   ============================================================ */

export type DecorPaint = (x: number, y: number, col: string, w?: number, h?: number) => void;

export interface TownPal { roof: string; roofDk: string; wall: string; wallDk: string; cloth: string; cloth2: string }

/** A piece's paint routine: draw it onto `p` with a town palette `c` at frame `f`. */
export type Decor = (p: DecorPaint, c: TownPal, f: number) => void;

export const OUT = '#2a2018', WOOD = '#8a5e3a', WOOD_DK = '#5e3e24', STONE = '#9a96a0', STONE_DK = '#6a6670', GLASS = '#ffd98a', GLOW = '#fff4c0';
export const ASH = ['#6a6e7c'], MORTAR = '#2a2c34', ASH_LT = '#a8acb8', ASH_MD = '#8a8e9c', ASH_DK = '#4e5262';
export const IRON = '#3a3e48', IRON_LT = '#6a6e78', GOLD = '#e8c050', GOLD_DK = '#a8801c';

/** A sloped roof from (x0, y0) `w` wide and `h` tall, overhanging by a pixel. */
export function roof(p: DecorPaint, x0: number, y0: number, w: number, h: number, c: TownPal): void {
  for (let y = 0; y < h; y++) {
    const inset = Math.round(((h - 1 - y) / h) * (w / 2 - 3));
    p(x0 + inset, y0 + y, y === h - 1 ? c.roofDk : c.roof, w - inset * 2, 1);
    p(x0 + inset, y0 + y, OUT, 1, 1); p(x0 + w - inset - 1, y0 + y, OUT, 1, 1);
    if (y % 3 === 2 && y < h - 1) p(x0 + inset + 2, y0 + y, c.roofDk, w - inset * 2 - 4, 1); // shingle rows
  }
}
/** A lit window with a cross frame. */
export function window(p: DecorPaint, x: number, y: number, c: TownPal): void {
  p(x - 1, y - 1, c.wallDk, 8, 8); p(x, y, GLASS, 6, 6); p(x + 1, y + 1, GLOW, 2, 2); p(x + 3, y, c.wallDk, 1, 6); p(x, y + 3, c.wallDk, 6, 1);
}

import type { DecorKind } from './types';
import { BRICKS, SEAM } from './tilesets/frontier';

/* ============================================================
   TOWN DECOR
   Buildings and street furniture for towns: houses, a tower, lamps,
   benches, crates, barrels, flower boxes, a well, signposts, the shop's
   awning, fences. Painted in code like props.ts, each on its own
   canvas (DECOR_SIZE) whose bottom edge is the ground, centred on x.
   Each town gets a palette by its area id (roofs, cloth, walls), so
   towns differ from one another. Purely visual: nothing collides.
   A few pieces move (DECOR_FRAMES): lamps flicker, flower heads sway,
   the awning's scalloped edge ripples, signs creak on their posts, and
   chimneys smoke (SMOKE, drawn over the house). Those are drawn live
   each frame (see drawDecorLive) instead of into the floor's static layer.
   ============================================================ */

export type DecorPaint = (x: number, y: number, col: string, w?: number, h?: number) => void;

export const DECOR_SIZE: Record<DecorKind, { w: number; h: number }> = {
  house: { w: 56, h: 46 }, tower: { w: 30, h: 64 }, lamp: { w: 14, h: 30 }, bench: { w: 22, h: 14 },
  crate: { w: 12, h: 12 }, barrel: { w: 10, h: 12 }, flowers: { w: 16, h: 9 }, well: { w: 24, h: 28 },
  sign: { w: 14, h: 18 }, awning: { w: 28, h: 30 }, fence: { w: 32, h: 10 },
};
/** Frames of each piece's ambient animation (1: still), and its frame rate. */
export const DECOR_FRAMES: Record<DecorKind, number> = {
  house: 1, tower: 1, lamp: 4, bench: 1, crate: 1, barrel: 1, flowers: 4, well: 1, sign: 4, awning: 4, fence: 1,
};
export const DECOR_FPS = 4;
/** Chimney smoke over a house: its frames, size, and where it sits on the house (its bottom-left). */
export const SMOKE = { frames: 8, w: 12, h: 22, x: 37, y: 2, fps: 5 };

/** Big pieces stand behind the town's levels; the rest stand in front of them (but behind people). */
export const BACK_DECOR: ReadonlySet<DecorKind> = new Set(['house', 'tower', 'well']);

export interface TownPal { roof: string; roofDk: string; wall: string; wallDk: string; cloth: string; cloth2: string }
/** Town palettes, picked by area id. */
export const TOWN_PALS: TownPal[] = [
  { roof: '#c8503a', roofDk: '#8a3424', wall: '#f0e2c4', wallDk: '#c8b48e', cloth: '#e85a4a', cloth2: '#f8f0e0' },
  { roof: '#3a6ab0', roofDk: '#24447a', wall: '#f4ecd8', wallDk: '#cabd9c', cloth: '#4a8ae8', cloth2: '#ffffff' },
  { roof: '#4a8a3a', roofDk: '#2e5e24', wall: '#e8dcc0', wallDk: '#b8a684', cloth: '#5aa84a', cloth2: '#f0e8c0' },
  { roof: '#8a4a9a', roofDk: '#5a2e66', wall: '#ece0e8', wallDk: '#bca8b8', cloth: '#b46ad0', cloth2: '#fff0fa' },
  { roof: '#b8862a', roofDk: '#7e5a18', wall: '#f2e6cc', wallDk: '#c4b08a', cloth: '#f0c040', cloth2: '#8a3424' },
  { roof: '#5a6070', roofDk: '#3a3e4a', wall: '#d8d4cc', wallDk: '#a8a49c', cloth: '#c84040', cloth2: '#e8e8e8' },
  { roof: '#2a8a8a', roofDk: '#1a5a5a', wall: '#f0ead8', wallDk: '#c4bca4', cloth: '#3ac0b0', cloth2: '#fff4d0' },
];
export const townPal = (areaId: number): TownPal => TOWN_PALS[areaId % TOWN_PALS.length];

const OUT = '#2a2018', WOOD = '#8a5e3a', WOOD_DK = '#5e3e24', STONE = '#9a96a0', STONE_DK = '#6a6670', GLASS = '#ffd98a', GLOW = '#fff4c0';

/** A sloped roof from (x0, y0) `w` wide and `h` tall, overhanging by a pixel. */
function roof(p: DecorPaint, x0: number, y0: number, w: number, h: number, c: TownPal): void {
  for (let y = 0; y < h; y++) {
    const inset = Math.round(((h - 1 - y) / h) * (w / 2 - 3));
    p(x0 + inset, y0 + y, y === h - 1 ? c.roofDk : c.roof, w - inset * 2, 1);
    p(x0 + inset, y0 + y, OUT, 1, 1); p(x0 + w - inset - 1, y0 + y, OUT, 1, 1);
    if (y % 3 === 2 && y < h - 1) p(x0 + inset + 2, y0 + y, c.roofDk, w - inset * 2 - 4, 1); // shingle rows
  }
}
/** A lit window with a cross frame. */
function window(p: DecorPaint, x: number, y: number, c: TownPal): void {
  p(x - 1, y - 1, c.wallDk, 8, 8); p(x, y, GLASS, 6, 6); p(x + 1, y + 1, GLOW, 2, 2); p(x + 3, y, c.wallDk, 1, 6); p(x, y + 3, c.wallDk, 6, 1);
}

/** A piece's paint routine: draw it onto `p` with a town palette `c` at frame `f`. */
type Decor = (p: DecorPaint, c: TownPal, f: number) => void;

const paintHouse: Decor = (p, c) => {
  const { w, h } = DECOR_SIZE.house, wy = h - 26;
  p(40, 2, STONE_DK, 6, 12); p(41, 1, STONE, 4, 2); p(41, 5, STONE, 2, 1); p(43, 8, STONE, 2, 1); // chimney bricks
  p(4, wy, OUT, 48, 26); p(5, wy, c.wall, 46, 26); p(5, h - 3, c.wallDk, 46, 3);
  // plaster texture: a few scuffs and a shadow under the eaves
  p(5, wy, c.wallDk, 46, 1);
  for (const [x, y] of [[8, 6], [20, 17], [45, 9], [33, 4], [23, 7], [46, 19]]) p(x, wy + y, c.wallDk, 2, 1);
  for (const x of [5, 27, 50]) p(x, wy, WOOD_DK, 1, 26); // timber frame
  p(5, wy + 11, WOOD_DK, 46, 1);
  for (let x = 6; x < 27; x += 5) p(x, wy + 12, WOOD, 1, 1); // pegs in the beam
  p(29, h - 16, WOOD_DK, 14, 1); // the lintel
  roof(p, 0, 4, w, wy - 3, c);
  p(30, h - 15, OUT, 12, 15); p(31, h - 14, WOOD, 10, 14); p(36, h - 14, WOOD_DK, 1, 14); p(39, h - 8, GLASS, 1, 1); // door
  window(p, 11, wy + 3, c); window(p, 11, wy + 15, c);
};

const paintTower: Decor = (p, c) => {
  const { h } = DECOR_SIZE.tower, wy = 18;
  p(4, wy, OUT, 22, h - wy); p(5, wy, STONE, 20, h - wy);
  for (let y = wy + 4; y < h; y += 6) for (let x = 5 + ((y / 6) % 2) * 4; x < 25; x += 8) p(x, y, STONE_DK, 5, 1); // courses
  for (let y = 0; y < 18; y++) { const half = Math.round((y + 1) * 13 / 18); p(15 - half, y + 1, y === 17 ? c.roofDk : c.roof, half * 2, 1); p(15 - half, y + 1, OUT); p(14 + half, y + 1, OUT); }
  p(14, 0, OUT, 2, 2); p(16, 0, c.cloth, 4, 2); // a pennant
  window(p, 12, wy + 6, c); window(p, 12, wy + 24, c);
  p(11, h - 12, OUT, 8, 12); p(12, h - 11, WOOD, 6, 11);
};

const paintLamp: Decor = (p, _c, f) => {
  const { h } = DECOR_SIZE.lamp, x = 3, top = 2;
  p(x + 3, top + 8, OUT, 2, h - top - 8); p(x + 1, h - 2, OUT, 6, 2); p(x + 4, top + 9, '#4a4650', 1, h - top - 12); // post, with a glint
  p(x + 2, top + 8, OUT, 4, 1); // the bracket
  // the flame breathes: a hot core that grows and shrinks, and stray halo pixels around the head
  const core = [4, 3, 4, 2][f], halo = [[-2, 2], [9, 4], [-1, 6], [8, 1], [4, -2], [10, 6], [-2, 4], [3, -2]];
  p(x, top, OUT, 8, 8); p(x + 1, top + 1, GLASS, 6, 6);
  p(x + 4 - Math.ceil(core / 2), top + 4 - Math.ceil(core / 2), GLOW, core, core);
  p(x, top - 1, OUT, 8, 1); p(x + 2, top - 2, OUT, 4, 1); // the cap
  halo.forEach(([hx, hy], i) => { if ((i + f) % 3 === 0) p(x + hx, top + hy, GLASS, 1, 1); });
};

/** A park bench you can sit on: a slatted back on two posts, a plank seat
 *  whose top edge is BENCH_SEAT (8px) above the ground, and two legs. */
const paintBench: Decor = (p) => {
  p(1, 0, OUT, 20, 6); p(2, 1, WOOD, 18, 1); p(2, 3, WOOD, 18, 1); // the back: two rails
  p(2, 2, WOOD_DK, 18, 1); p(2, 4, WOOD_DK, 18, 1);
  p(0, 6, OUT, 22, 4); p(1, 7, '#a87a4e', 20, 1); p(1, 8, WOOD, 20, 1); // the seat, lit along its top
  p(2, 10, OUT, 3, 4); p(17, 10, OUT, 3, 4); p(3, 10, WOOD_DK, 1, 3); p(18, 10, WOOD_DK, 1, 3); // legs
};

const paintCrate: Decor = (p) => {
  p(0, 0, OUT, 12, 12); p(1, 1, WOOD, 10, 10); p(1, 1, '#a87a4e', 10, 1);
  for (let i = 0; i < 10; i++) p(1 + i, 1 + i, WOOD_DK); // a brace
  p(1, 6, WOOD_DK, 10, 1); // plank seam
  for (const [x, y] of [[2, 2], [9, 2], [2, 9], [9, 9]]) p(x, y, '#3a3e48'); // nails
};

const paintBarrel: Decor = (p) => {
  for (let y = 0; y < 12; y++) { const bulge = y > 1 && y < 10 ? 0 : 1; p(bulge, y, y === 2 || y === 9 ? '#3a3e48' : WOOD, 10 - bulge * 2, 1); }
  p(0, 0, OUT, 10, 1); p(2, 3, '#a87a4e', 1, 6); p(7, 3, WOOD_DK, 1, 6); // highlight and shade
  p(3, 2, '#6a6e78'); p(3, 9, '#6a6e78'); // hoop glints
};

const paintFlowers: Decor = (p, c, f) => {
  p(0, 4, OUT, 16, 5); p(1, 5, WOOD, 14, 3); p(1, 7, WOOD_DK, 14, 1);
  // heads nod in a breeze, each a beat behind the last
  ([[1, c.cloth], [5, '#ffd040'], [9, c.cloth2], [12, c.cloth]] as const).forEach(([x, col], i) => {
    const sway = [0, 1, 0, -1][(f + i) % 4];
    p(x + 1, 2, '#4a8a3a', 1, 2); p(x + 1 + sway, 0, col, 3, 2); p(x + 2 + sway, 0, '#ffffff', 1, 1);
  });
  p(3, 3, '#4a8a3a', 1, 1); p(11, 3, '#4a8a3a', 1, 1); // leaves
};

const paintWell: Decor = (p, c) => {
  const { h } = DECOR_SIZE.well;
  p(2, h - 10, OUT, 20, 10); p(3, h - 9, STONE, 18, 9); p(3, h - 9, '#c8c4cc', 18, 1);
  for (let x = 4; x < 20; x += 5) p(x, h - 5, STONE_DK, 3, 1);
  p(4, 8, WOOD_DK, 2, h - 18); p(18, 8, WOOD_DK, 2, h - 18); p(4, 12, WOOD_DK, 16, 1); // posts and crossbar
  p(11, 13, '#c8c4cc', 1, 4); p(10, 17, WOOD, 4, 3); // the bucket
  roof(p, 0, 0, 24, 9, c);
};

const paintSign: Decor = (p, c, f) => {
  const { h } = DECOR_SIZE.sign, d = [0, 0, 1, 0][f]; // creaks over a pixel now and then
  p(6, 6, WOOD_DK, 2, h - 6); p(7, 6, WOOD, 1, h - 6);
  p(0 + d, 0, OUT, 13, 8); p(1 + d, 1, WOOD, 11, 6); p(1 + d, 6, WOOD_DK, 11, 1); p(2 + d, 1, '#a87a4e', 9, 1);
  p(5 + d, 2, c.cloth2 === '#ffffff' ? '#f4ecd8' : c.cloth2, 4, 1); p(6 + d, 3, c.cloth2, 2, 2); p(4 + d, 4, c.cloth2, 5, 1); p(5 + d, 5, c.cloth2, 3, 1); // an arrow, down
};

const paintAwning: Decor = (p, c, f) => {
  const { h } = DECOR_SIZE.awning;
  p(1, 6, WOOD_DK, 2, h - 6); p(25, 6, WOOD_DK, 2, h - 6);
  for (let x = 0; x < 28; x++) {
    const col = Math.floor(x / 4) % 2 ? c.cloth2 : c.cloth;
    p(x, 0, col, 1, 6);
    // the scalloped edge ripples: a wave running along it
    const lift = Math.floor(x / 4) % 4 === f ? 1 : 0;
    if (x % 4 < 3) p(x, 6, col, 1, (x % 4 === 1 ? 2 : 1) - lift);
  }
  p(0, 0, OUT, 28, 1);
  p(3, h - 10, OUT, 22, 2); p(4, h - 10, WOOD, 20, 1); // the counter
};

const paintFence: Decor = (p) => {
  for (let x = 1; x < 32; x += 6) { p(x, 1, WOOD, 3, 9); p(x + 1, 0, WOOD, 1, 1); }
  p(0, 3, WOOD_DK, 32, 2); p(0, 7, WOOD_DK, 32, 1);
};

export const DECOR: Record<DecorKind, Decor> = {
  house: paintHouse, tower: paintTower, lamp: paintLamp, bench: paintBench, crate: paintCrate,
  barrel: paintBarrel, flowers: paintFlowers, well: paintWell, sign: paintSign, awning: paintAwning, fence: paintFence,
};

/* ---- The toy town's pieces (#693): a town whose look is Toy Block Towers
   builds its houses, tower and stalls from the area's plastic bricks, in the
   bricks' own colours rather than a town palette. Each stands in for the
   palette piece of its kind, at the same size and frame count. ---- */

/** A wall of staggered plastic bricks (8x4, each row offset half a brick), each
 *  brick's colour picked by its place from `cols` (indices into BRICKS). */
function brickWall(p: DecorPaint, x0: number, y0: number, w: number, h: number, cols: readonly number[], seed = 0): void {
  p(x0, y0, SEAM, w, h);
  for (let row = 0; row * 4 < h; row++) {
    const y = y0 + row * 4, off = row % 2 ? 4 : 0;
    for (let bx = -off, k = 0; bx < w; bx += 8, k++) {
      const [lit, plastic, shade] = BRICKS[cols[(k * 3 + row * 5 + seed) % cols.length]];
      const x = x0 + Math.max(0, bx), bw = Math.min(bx + 7, w) - Math.max(0, bx), bh = Math.min(3, y0 + h - y);
      if (bw <= 0 || bh <= 0) continue;
      p(x, y, plastic, bw, bh); p(x, y, lit, bw, 1);
      if (bh === 3) p(x, y + 2, shade, bw, 1);
    }
  }
}
/** A row of studs along the top of a brick, `w` wide, standing on y. */
function studs(p: DecorPaint, x0: number, y: number, w: number, col: number): void {
  const [lit, plastic] = BRICKS[col];
  for (let x = x0 + 1; x + 3 <= x0 + w; x += 4) { p(x, y - 2, SEAM, 3, 2); p(x, y - 2, lit, 2, 1); p(x, y - 1, plastic, 2, 1); }
}
/** A toy window: a moulded white frame round a lit pane, a cross bar, a red sill. */
function toyWindow(p: DecorPaint, x: number, y: number): void {
  p(x - 1, y - 1, SEAM, 9, 9); p(x, y, '#ffffff', 7, 7);
  p(x + 1, y + 1, GLASS, 5, 5); p(x + 1, y + 1, GLOW, 2, 2); p(x + 3, y + 1, '#ffffff', 1, 5); p(x + 1, y + 3, '#ffffff', 5, 1);
  p(x - 1, y + 7, BRICKS[0][1], 9, 1); p(x - 1, y + 7, BRICKS[0][0], 9, 1); p(x - 1, y + 8, BRICKS[0][2], 9, 1);
}

/** A brick house: walls of blue, yellow and green bricks, a red roof stepping
 *  in brick by brick with studs on every step, a brick chimney (where the
 *  smoke comes out), two toy windows and a round-knobbed blue door. */
const paintBrickHouse: Decor = (p) => {
  const { h } = DECOR_SIZE.house, wy = h - 24;
  brickWall(p, 40, 4, 7, 12, [1]); studs(p, 40, 4, 7, 1); // the chimney, yellow against the red roof
  // the roof: four red courses, each stepping in 4px a side
  for (let k = 0; k < 4; k++) {
    const x = 4 + k * 4, w = 48 - k * 8, y = wy - (k + 1) * 4;
    brickWall(p, x, y, w, 4, [0], k); studs(p, x, y, w, 0);
  }
  brickWall(p, 4, wy, 48, 24, [2, 1, 3, 2], 1);
  p(4, wy, SEAM, 48, 1);
  toyWindow(p, 9, wy + 4); toyWindow(p, 9, wy + 15);
  // the door: a blue moulded panel with a yellow knob
  p(30, h - 15, SEAM, 12, 15); p(31, h - 14, BRICKS[2][1], 10, 14); p(31, h - 14, BRICKS[2][0], 10, 1);
  p(32, h - 12, BRICKS[2][2], 3, 5); p(37, h - 12, BRICKS[2][2], 3, 5); p(38, h - 7, BRICKS[1][0], 2, 2);
  p(29, h - 1, '#ffffff', 14, 1); // the step
};

/** The clock tower: a tall stack of bricks with a big white clock face near
 *  the top, studded battlements, a yellow ball on
 *  a candy-striped spire, and a door at its foot. */
const paintClockTower: Decor = (p) => {
  const { h } = DECOR_SIZE.tower, wy = 14;
  for (let i = 0; i < 6; i++) p(14, 2 + i, i % 3 === 0 ? BRICKS[0][1] : '#ffffff', 2, 1); // the spire
  p(13, 0, BRICKS[1][1], 4, 3); p(13, 0, BRICKS[1][0], 2, 1); // its ball
  brickWall(p, 7, 8, 16, 6, [1], 0); studs(p, 7, 8, 16, 1); // the cap
  brickWall(p, 3, wy, 24, h - wy, [0, 2, 3, 1], 2); studs(p, 3, wy, 24, 0);
  // the clock: a white dial in a yellow rim, hour dots, two hands
  const cx = 15, cy = wy + 12;
  for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) {
    const d = x * x + y * y;
    if (d <= 49) p(cx + x, cy + y, d > 36 ? BRICKS[1][1] : d > 30 ? BRICKS[1][2] : '#fff8e8');
  }
  for (const [x, y] of [[0, -5], [5, 0], [0, 5], [-5, 0]]) p(cx + x, cy + y, SEAM);
  p(cx, cy - 4, SEAM, 1, 4); p(cx + 1, cy - 1, SEAM, 3, 1); p(cx + 1, cy - 2, SEAM, 1, 1); // the hands
  p(cx, cy, BRICKS[0][1]); // the pin
  toyWindow(p, 12, wy + 26);
  p(10, h - 12, SEAM, 10, 12); p(11, h - 11, BRICKS[0][1], 8, 11); p(11, h - 11, BRICKS[0][0], 8, 1); p(16, h - 6, BRICKS[1][0], 1, 1);
};

/** A toy-shop stall: candy-striped poles under a red-and-yellow awning whose
 *  scalloped edge ripples, a brick counter with a ball and a letter block on it. */
const paintToyStall: Decor = (p, _c, f) => {
  const { h } = DECOR_SIZE.awning;
  for (const x of [1, 25]) for (let y = 6; y < h; y++) p(x, y, (y >> 1) % 2 ? BRICKS[0][1] : '#ffffff', 2, 1);
  for (let x = 0; x < 28; x++) {
    const [lit, plastic] = BRICKS[Math.floor(x / 4) % 2 ? 1 : 0];
    p(x, 1, plastic, 1, 5); p(x, 1, lit, 1, 1);
    const lift = Math.floor(x / 4) % 4 === f ? 1 : 0;
    if (x % 4 < 3) p(x, 6, plastic, 1, (x % 4 === 1 ? 2 : 1) - lift);
  }
  p(0, 0, SEAM, 28, 1);
  brickWall(p, 3, h - 10, 22, 4, [2, 3], 0); studs(p, 3, h - 10, 22, 2); // the counter
  p(6, h - 15, SEAM, 5, 5); p(7, h - 14, BRICKS[1][1], 3, 3); p(7, h - 14, '#ffffff'); // a ball
  p(17, h - 17, SEAM, 7, 7); p(18, h - 16, BRICKS[3][1], 5, 5); p(18, h - 16, BRICKS[3][0], 5, 1); p(20, h - 15, '#ffffff', 1, 3); p(19, h - 14, '#ffffff', 3, 1); // a block with a +
};

/** Town styles: a set of themed pieces standing in for the palette ones. */
export type TownStyle = 'toy';
export const STYLE_DECOR: Record<TownStyle, Partial<Record<DecorKind, Decor>>> = {
  toy: { house: paintBrickHouse, tower: paintClockTower, awning: paintToyStall },
};
/** The style a town takes from its look (the area it wears), if any. */
export const AREA_STYLE: Record<string, TownStyle> = { 'Toy Block Towers': 'toy' };

/** The baked art key of a decoration's frame in a town of palette `pal` and style `style`. */
export const decorKey = (kind: DecorKind, pal: number, style: TownStyle | undefined, f: number): string =>
  style && STYLE_DECOR[style][kind] ? `decor/${style}/${kind}/${f}` : `decor/${kind}/${pal}/${f}`;

/** Paint a styled piece's frame `f` (it ignores the town palette). */
export function paintStyled(style: TownStyle, kind: DecorKind, p: DecorPaint, f = 0): void {
  STYLE_DECOR[style][kind]!(p, TOWN_PALS[0], f);
}

/** Paint one decoration's frame `f` (mirrored if `flip`) with a town's palette. */
export function paintDecor(kind: DecorKind, c: TownPal, p: DecorPaint, flip = false, f = 0): void {
  const W = DECOR_SIZE[kind].w;
  DECOR[kind](flip ? (x, y, col, w = 1, h = 1) => p(W - x - w, y, col, w, h) : p, c, f);
}

/** Chimney smoke, frame f: grey puffs rising from the bottom and thinning out (a dither, no alpha). */
export function paintSmoke(p: DecorPaint, f: number): void {
  const { w, h, frames } = SMOKE;
  for (let k = 0; k < 3; k++) {
    const age = ((f + k * (frames / 3)) % frames) / frames; // 0 just out of the chimney .. 1 gone
    const y = Math.round(h - 3 - age * (h - 4)), x = Math.round(3 + age * 4 + Math.sin(age * 5 + k) * 1.5), r = 1 + Math.round(age * 2);
    const col = age < 0.4 ? '#c8c4cc' : age < 0.7 ? '#a8a4ac' : '#8a8690';
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r + 1) continue;
      if (age > 0.6 && (x + dx + y + dy + f) % 2) continue; // thinning out
      if (x + dx >= 0 && x + dx < w && y + dy >= 0) p(x + dx, y + dy, col);
    }
  }
}

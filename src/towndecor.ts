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
  banner: { w: 12, h: 30 }, statue: { w: 18, h: 36 },
  fountain: { w: 40, h: 24 }, brazier: { w: 10, h: 22 }, hedge: { w: 20, h: 20 },
  cypress: { w: 20, h: 40 }, dais: { w: 64, h: 17 }, wreck: { w: 208, h: 150 },
};
/** Frames of each piece's ambient animation (1: still), and its frame rate. */
export const DECOR_FRAMES: Record<DecorKind, number> = {
  house: 1, tower: 1, lamp: 4, bench: 1, crate: 1, barrel: 1, flowers: 4, well: 1, sign: 4, awning: 4, fence: 1,
  banner: 4, statue: 1, fountain: 4, brazier: 4, hedge: 1, cypress: 1, dais: 1, wreck: 1,
};
export const DECOR_FPS = 4;
/** Chimney smoke over a house: its frames, size, and where it sits on the house (its bottom-left). */
export const SMOKE = { frames: 8, w: 12, h: 22, x: 37, y: 2, fps: 5 };

/** Big pieces stand behind the town's levels; the rest stand in front of them (but behind people). */
export const BACK_DECOR: ReadonlySet<DecorKind> = new Set(['house', 'tower', 'well', 'statue']);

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

/** The lamp's glowing pixels alone — its glass, flame core and halo, nothing
 *  else — as the night's emissive layer (see EMISSIVE below). */
const paintLampEm: (p: DecorPaint, f: number) => void = (p, f) => {
  const x = 3, top = 2;
  const core = [4, 3, 4, 2][f], halo = [[-2, 2], [9, 4], [-1, 6], [8, 1], [4, -2], [10, 6], [-2, 4], [3, -2]];
  p(x + 1, top + 1, GLASS, 6, 6);
  p(x + 4 - Math.ceil(core / 2), top + 4 - Math.ceil(core / 2), GLOW, core, core);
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


/* ---- Castle pieces: heraldic banners in the town's cloth, knight statues,
   a fountain, braziers and clipped hedges. Stone in the Old Keep's greys,
   so they sit on its masonry. ---- */

const ASH = ['#6a6e7c'], MORTAR = '#2a2c34', ASH_LT = '#a8acb8', ASH_MD = '#8a8e9c', ASH_DK = '#4e5262';
const IRON = '#3a3e48', IRON_LT = '#6a6e78', GOLD = '#e8c050', GOLD_DK = '#a8801c';

/** A tiny crown, the town's emblem, 5x4 at (x, y). */
function crown(p: DecorPaint, x: number, y: number, col: string): void {
  p(x, y + 1, col, 5, 3); p(x, y, col); p(x + 2, y, col); p(x + 4, y, col); p(x + 1, y + 3, GOLD_DK, 3, 1);
}

/** A heraldic banner on a gold rod: the town's cloth with a pale border and a
 *  crown, its swallowtail stirring in the breeze. */
const paintBanner: Decor = (p, c, f) => {
  const { h } = DECOR_SIZE.banner;
  p(0, 0, GOLD_DK, 12, 2); p(0, 0, GOLD, 12, 1); p(0, 0, OUT); p(11, 0, OUT);
  const sway = [0, 1, 1, 0][f];
  for (let y = 2; y < h - 2; y++) {
    const dx = y > h * 0.55 ? sway : 0;
    p(1 + dx, y, OUT, 10, 1); p(2 + dx, y, c.cloth, 8, 1);
    p(2 + dx, y, c.cloth2, 1, 1); p(9 + dx, y, c.cloth2, 1, 1);
  }
  p(2, 3, c.cloth2, 8, 1);
  crown(p, 4, 8, GOLD);
  p(4, 14, c.cloth2, 4, 1); p(5, 15, c.cloth2, 2, 2); // a little chevron under it
  // the swallowtail: two points, the notch between them
  const tx = 1 + sway;
  p(tx, h - 2, OUT, 4, 1); p(tx + 6, h - 2, OUT, 4, 1); p(tx + 1, h - 2, c.cloth, 2, 1); p(tx + 7, h - 2, c.cloth, 2, 1);
  p(tx + 1, h - 1, OUT, 2, 1); p(tx + 7, h - 1, OUT, 2, 1);
  p(tx + 4, h - 4, OUT, 2, 2);
};

/** A knight in stone on a plinth: helm, cloak and shield, his sword point-down before him. */
const paintStatue: Decor = (p) => {
  const { h } = DECOR_SIZE.statue;
  // the plinth
  p(1, h - 9, OUT, 16, 9); p(2, h - 8, ASH[0], 14, 7); p(2, h - 8, ASH_LT, 14, 1); p(2, h - 2, ASH_DK, 14, 1);
  p(5, h - 6, ASH_DK, 8, 2); // a carved panel
  p(0, h - 9, OUT, 18, 1);
  // the knight
  const S = '#b8bcc6', SM = '#9498a6', SD = '#6e7282';
  p(6, 1, OUT, 6, 7); p(7, 2, S, 4, 5); p(7, 4, SD, 4, 1); p(9, 0, SM, 1, 2); // the helm, its visor slit, a crest
  p(4, 8, OUT, 10, 15); p(5, 9, SM, 8, 13); p(5, 9, S, 3, 12); // body and cloak
  p(3, 10, OUT, 4, 8); p(3, 11, SD, 3, 6); p(4, 12, S, 1, 3); // the shield on his left
  p(9, 8, SD, 1, 15); p(8, 13, SD, 3, 1); // the sword: blade down the front, crossguard at his hands
  p(10, 12, S, 2, 2);
  p(5, 22, OUT, 3, 5); p(10, 22, OUT, 3, 5); p(6, 22, SM, 1, 4); p(11, 22, SM, 1, 4); // legs
  p(4, 3, '#5a7a4a', 1, 1); p(13, 18, '#5a7a4a', 1, 2); // a little moss
};

/** A fountain: a round stone basin, a column with a bowl up top, water arcing
 *  down from it into a rippling pool. */
const paintFountain: Decor = (p, _c, f) => {
  const { w, h } = DECOR_SIZE.fountain, W1 = '#5a9ae0', W2 = '#9ad0ff', FOAM = '#e8f6ff';
  // the pool, with ripples running out
  p(3, h - 11, W1, w - 6, 3);
  for (let x = 4; x < w - 4; x++) if ((x + f * 2) % 7 === 0) p(x, h - 11, W2, 2, 1);
  // the basin
  p(0, h - 9, OUT, w, 9); p(1, h - 8, ASH[0], w - 2, 7); p(1, h - 8, ASH_LT, w - 2, 1); p(1, h - 2, ASH_DK, w - 2, 1);
  for (let x = 6; x < w - 2; x += 8) p(x, h - 7, MORTAR, 1, 5);
  // the column and its bowl
  p(18, 6, OUT, 4, h - 15); p(19, 6, ASH_MD, 2, h - 15);
  p(12, 4, OUT, 16, 4); p(13, 5, ASH_LT, 14, 2); p(14, 7, OUT, 12, 1);
  p(19, 1, W2, 2, 3); p(19, 0, FOAM, 2, 1); // the jet
  // two arcs of water falling from the bowl's lips, droplets moving down them
  for (const side of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const x = 20 + side * (8 + Math.round(i * 0.7)), y = 5 + Math.round(i * i * 0.08) + i;
      const lit = (i + f) % 4 === 0;
      if (y < h - 10) p(side < 0 ? x - 1 : x, y, lit ? FOAM : i % 2 ? W1 : W2, 1, 1);
    }
  }
  // splashes where they land
  for (const x of [10, 29]) p(x + [0, 1, 0, -1][f], h - 12, FOAM, 2, 1);
};

/** An iron brazier on a tripod, its fire flickering. */
const paintBrazier: Decor = (p, _c, f) => {
  const { h } = DECOR_SIZE.brazier;
  p(4, 11, OUT, 2, h - 11); p(1, h - 2, OUT, 8, 2); p(2, h - 4, IRON, 1, 2); p(7, h - 4, IRON, 1, 2); // the stand
  p(0, 9, OUT, 10, 4); p(1, 10, IRON, 8, 2); p(1, 10, IRON_LT, 8, 1); // the bowl
  // the fire: a body of orange, a yellow core, tongues that change each frame
  const tongues = [[2, 5, 7], [4, 7, 3], [3, 6, 5], [5, 4, 6]][f];
  p(1, 6, '#e85a14', 8, 3);
  tongues.forEach((t, i) => { const x = 2 + i * 2; p(x, t, '#ff8a2a', 2, 9 - t); });
  p(3, 7 - (f % 2), '#ffd040', 4, 2 + (f % 2)); p(4, 8, '#fff4c0', 2, 1);
  if (f % 2) p(5, 1, '#ffb040'); else p(3, 2, '#ffb040'); // a spark
};

/** The brazier's fire alone — body, tongues, core and spark, but not its iron
 *  stand and bowl — as the night's emissive layer (see EMISSIVE below). */
const paintBrazierEm: (p: DecorPaint, f: number) => void = (p, f) => {
  const tongues = [[2, 5, 7], [4, 7, 3], [3, 6, 5], [5, 4, 6]][f];
  p(1, 6, '#e85a14', 8, 3);
  tongues.forEach((t, i) => { const x = 2 + i * 2; p(x, t, '#ff8a2a', 2, 9 - t); });
  p(3, 7 - (f % 2), '#ffd040', 4, 2 + (f % 2)); p(4, 8, '#fff4c0', 2, 1);
  if (f % 2) p(5, 1, '#ffb040'); else p(3, 2, '#ffb040'); // a spark
};

/** A clipped topiary ball in a terracotta pot. */
const paintHedge: Decor = (p) => {
  const { h } = DECOR_SIZE.hedge, G1 = '#2e5e24', G2 = '#4a8a3a', G3 = '#6ab04a';
  p(5, h - 6, OUT, 10, 6); p(6, h - 5, '#b8603a', 8, 4); p(6, h - 5, '#d8805a', 8, 1); p(4, h - 6, OUT, 12, 1); // the pot
  p(9, h - 8, WOOD_DK, 2, 2); // its stem
  const cx = 10, cy = 7, r = 7;
  for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) {
    const d = x * x + y * y;
    if (d > (r + 1) * (r + 1)) continue;
    const col = d > r * r ? OUT : x + y < -5 ? G3 : x + y > 4 ? G1 : G2;
    p(cx + x, cy + y, (x * 7 + y * 3) % 5 === 0 && col === G2 ? G3 : col);
  }
};

/** The hedge's tall sister: a clipped cypress, a pointed oval twice its height,
 *  in the same terracotta pot. */
const paintCypress: Decor = (p) => {
  const { h } = DECOR_SIZE.cypress, G1 = '#2a5420', G2 = '#447e34', G3 = '#64a646';
  p(5, h - 6, OUT, 10, 6); p(6, h - 5, '#b8603a', 8, 4); p(6, h - 5, '#d8805a', 8, 1); p(4, h - 6, OUT, 12, 1); // the pot
  p(9, h - 8, WOOD_DK, 2, 2); // its stem
  const top = 1, bot = h - 8, cx = 10;
  for (let y = top; y < bot; y++) {
    const t = (y - top) / (bot - top);               // 0 at the tip, 1 at the foot
    const r = Math.round(8 * Math.sqrt(Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08))) * (0.35 + 0.65 * t ** 0.5));
    for (let x = -r; x < r; x++) {
      const edge = x === -r || x === r - 1 || y === top || y === bot - 1;
      const band = (y + (x & 1)) % 6 === 0;           // the clipped tiers
      const col = edge ? OUT : x < -r / 3 ? G3 : x > r / 3 ? G1 : band ? G1 : G2;
      p(cx + x, y, col);
    }
  }
};

/** The dais (#1547): a low stone platform a tile high that a town's warp and
 *  its arrivals share (a rest's way down instead of the warp). Dressed blocks
 *  in two staggered courses under a lit capstone lip, a little moss in the
 *  seams. It stands over the plinth tiles you walk on, a pixel proud of them
 *  on top so the lip reads. */
/** The dais's own stone: darker and colder than the town's ash, a little
 *  violet, near-black mortar; faint runes cut in the blocks. */
const DAIS = { lip: '#706a84', face: '#4c4760', body: '#3a3549', dark: '#272331', mortar: '#15131b', rune: '#6c4f9a', moss: '#3f5238' };
const paintDais: Decor = (p) => {
  const { w, h } = DECOR_SIZE.dais, top = 1;
  // the outline, its top corners worn round (in 3px, then 1px, then square)
  // and its top edge chipped here and there (a chip drops the edge a pixel)
  const CHIPS = [13, 14, 38, 51];
  for (let x = 3; x < w - 3; x++) if (!CHIPS.includes(x)) p(x, top, OUT, 1, 1);
  p(1, top + 1, OUT, 2, 1); p(w - 3, top + 1, OUT, 2, 1);
  p(0, top + 2, OUT, w, h - top - 2);
  // the capstone: a dim lip following the worn edge, then its shaded face
  p(3, top + 1, DAIS.lip, w - 6, 1);
  p(1, top + 2, DAIS.face, w - 2, 2); p(1, top + 2, DAIS.lip, 2, 1); p(w - 3, top + 2, DAIS.lip, 2, 1);
  for (const x of CHIPS) p(x, top + 1, OUT, 1, 1), p(x, top + 2, DAIS.lip, 1, 1);
  p(1, top + 4, DAIS.dark, w - 2, 1);
  for (let x = 17; x < w - 1; x += 16) p(x, top + 2, DAIS.mortar, 1, 2); // the capstone's joints
  // two courses of blocks, staggered, mortar between
  const course = (y: number, hgt: number, off: number): void => {
    p(1, y, DAIS.body, w - 2, hgt);
    p(1, y, DAIS.face, w - 2, 1); // each block's top edge
    for (let x = off; x < w - 1; x += 12) p(x, y, DAIS.mortar, 1, hgt);
  };
  course(top + 5, 5, 6);
  p(1, top + 10, DAIS.mortar, w - 2, 1);
  course(top + 11, 4, 12);
  p(1, h - 1, DAIS.dark, w - 2, 1); // its foot in shadow
  // faint runes cut in the upper course, one block in two
  for (const x of [10, 34, 58]) { p(x, top + 7, DAIS.rune, 1, 2); p(x + 1, top + 7, DAIS.rune, 1, 1); p(x + 2, top + 8, DAIS.rune, 1, 1); }
  for (const [x, y] of [[4, top + 10], [27, top + 15], [51, top + 10]]) p(x, y, DAIS.moss, 2, 1); // dark moss in the seams
};

/** The shipwreck (#1304): a broken hull half sunk in the sand, its stern
 *  stepping up rib by rib on the west, its deck tilting down to the beach on
 *  the east, the mast snapped and leaning west with the crow's nest at its
 *  tip. Painted over bare tiles (see WRECK in townfloor.ts): the hull's
 *  surface here follows those tiles' tops exactly, column by column. */
const HULL = { out: '#2e2118', dk: '#4a3322', md: '#6b4a30', lt: '#8a6440', hole: '#1c140e', sail: '#d8cfb4', sailDk: '#aa9f84', weed: '#4f6b3c' };
/** The hull's surface over the sand at x (px from the wreck's west end), or
 *  0 where there is no hull: column heights 1,2,3,3,3,3, a 2:1 slope 3 to 2,
 *  2, a 2:1 slope 2 to 1, 1 (the profile WRECK.hull spells). */
export function wreckTop(x: number): number {
  const c = x >> 4, f = x & 15;
  if (c < 1 || c > 12) return 0;
  if (c <= 6) return Math.min(c, 3) * 16;
  if (c === 7) return 48 - (f >> 1);
  if (c === 8) return 40 - (f >> 1);
  if (c === 9) return 32;
  if (c === 10) return 32 - (f >> 1);
  if (c === 11) return 24 - (f >> 1);
  return 16;
}
const paintWreck: Decor = (p) => {
  const { w, h } = DECOR_SIZE.wreck, W = HULL;
  const y = (above: number): number => h - above; // a height over the sand to a row
  /** A small fixed hash, so the weathering is the same every bake. */
  const hash = (a: number, b: number): number => ((a * 73856093) ^ (b * 19349663)) >>> 0;

  // --- the stern, broken off: bare ribs curving up out of the sand, loose
  // planks laid across them for the steps (columns 1 and 2)
  const rib = (x0: number, top: number): void => {
    for (let r = y(top) + 3; r < h; r++) {
      const bend = Math.round(((h - r) / top) ** 2 * 5); // curving inboard as it rises
      p(x0 + bend - 1, r, W.out, 4, 1); p(x0 + bend, r, W.md, 2, 1); p(x0 + bend, r, W.lt, 1, 1);
    }
  };
  rib(17, 16); rib(26, 16); rib(35, 32); rib(43, 32);
  const plank = (x0: number, x1: number, top: number): void => {
    p(x0, y(top), W.out, x1 - x0, 4); p(x0 + 1, y(top) + 1, W.lt, x1 - x0 - 2, 1); p(x0 + 1, y(top) + 2, W.md, x1 - x0 - 2, 1);
  };
  plank(15, 33, 16); plank(31, 49, 32);
  p(15, y(16) + 4, W.out, 2, 3); p(47, y(32) + 4, W.out, 2, 2); // splintered plank ends

  // --- the hull, from column 3 east: its side planks run with the deck's
  // line (the hull lies tilted, its bow down in the sand), the gunwale on top
  const X0 = 48;
  /** Where each plank row breaks off on the west (a jagged end, not a cut). */
  const breakAt = (row: number): number => row < 1 ? X0 : X0 + [0, 3, 7, 4, 10, 14, 9, 16, 12, 18, 15, 20][row % 12];
  /** The belly: how far the hull's bottom stands off the sand at x. It
   *  curves up toward the broken stern (props under it), buried amidships. */
  const belly = (x: number): number => (x < 112 ? Math.round(22 * ((112 - x) / 64) ** 1.6) : 0);
  /** The raked bow: each height over the sand ends further east the higher it is. */
  const bowEnd = (above: number): number => w - 6 - Math.round((16 - Math.min(above, 16)) * 0.5);
  // props under the lifted belly
  rib(58, 20); rib(72, 12);
  for (let x = X0; x < w - 5; x++) {
    const top = wreckTop(x);
    for (let r = y(top); r < y(belly(x)); r++) {
      const d = r - y(top), row = Math.floor((d - 3) / 4);
      if (d >= 3 && x < breakAt(row + 1)) continue; // broken away: the ribs show behind
      if (x >= bowEnd(h - r)) continue; // past the bow's rake
      let col: string;
      if (d === 0 || r === y(belly(x)) - 1 && belly(x) > 0 || x === bowEnd(h - r) - 1) col = W.out;
      else if (d < 3) col = d === 1 ? W.lt : W.md; // the gunwale
      else if ((d - 3) % 4 === 3) col = W.dk; // the seam under each plank
      else {
        const butt = (x + row * 11) % 37 === 0; // the planks' butt joints, staggered
        const tone = hash(Math.floor((x + row * 11) / 37), row) % 5;
        col = butt ? W.dk : tone === 0 ? W.lt : tone === 1 ? W.dk : W.md;
      }
      p(x, r, col, 1, 1);
    }
  }
  // the broken west end's outline along each plank's splintered tip
  for (let row = 0; row < 12; row++) {
    const r0 = y(48) + 3 + row * 4;
    if (r0 >= h) break;
    p(breakAt(row + 1) - 1, r0, W.out, 1, 4);
  }
  // a frame standing proud at the break, the hull's last rib
  rib(X0 - 1, 48);
  // the bow: a stem post up the rake, standing a little proud of the deck
  for (let r = y(28); r < h; r++) {
    const above = h - r, x = above > 16 ? bowEnd(16) + Math.round((above - 16) * 0.3) : bowEnd(above);
    p(x - 2, r, W.out, 5, 1); p(x - 1, r, W.md, 3, 1); p(x - 1, r, W.lt, 1, 1);
  }
  // stove in amidships: a dark hole, a rib across it
  const hx = 92, hy = y(36);
  for (let r = 0; r < 14; r++) {
    const half = Math.round(Math.sqrt(Math.max(0, 49 - (r - 7) ** 2)) * 1.4) + (hash(r, 3) % 3);
    p(hx - half, hy + r, W.hole, half * 2, 1);
  }
  p(hx - 1, hy - 1, W.dk, 3, 16); p(hx, hy - 1, W.md, 1, 16);
  // sand drifted against the hull, and weed along it
  const SAND = ['#e9cf94', '#d9b97a'];
  for (let x = 14; x < w; x++) {
    const drift = 2 + Math.round(2 * Math.sin(x / 9) + (hash(x, 1) % 2));
    p(x, h - drift, SAND[0], 1, drift); p(x, h - drift, SAND[1], 1, 1);
  }
  for (const x of [22, 70, 118, 151, 183]) p(x, h - 5, W.weed, 3, 1), p(x + 1, h - 6, W.weed, 1, 1);
  // the deck's broken rail: a few posts along the flat, one beam fallen
  for (const x of [58, 66, 98]) p(x, y(48) - 6, W.out, 2, 6), p(x, y(48) - 6, W.lt, 1, 5);
  p(76, y(48) - 2, W.md, 10, 1); p(76, y(48) - 3, W.out, 10, 1);

  // --- the mast: from the deck at x 72 leaning west to the crow's nest over
  // the first two columns, snapped a little above it
  const foot = [73, y(48)], tip = [10, y(146)];
  for (let i = 0; i <= 160; i++) {
    const t = i / 160, mx = Math.round(foot[0] + (tip[0] - foot[0]) * t), my = Math.round(foot[1] + (tip[1] - foot[1]) * t);
    p(mx - 1, my, W.out, 4, 1); p(mx, my, W.md, 2, 1); p(mx, my, W.lt, 1, 1);
  }
  p(8, y(146) - 1, W.lt, 2, 1); p(11, y(147), W.out, 1, 2); // the splintered tip
  // a yard across it with the torn sail hanging off it
  const yx = 44, yy = y(88);
  p(yx - 14, yy, W.out, 30, 3); p(yx - 13, yy + 1, W.md, 28, 1);
  for (let r = 0; r < 26; r++) {
    const span = Math.max(0, 22 - r - (r % 5 === 3 ? 3 : 0));
    if (span) p(yx - 10, yy + 3 + r, r % 6 === 5 ? W.sailDk : W.sail, span, 1);
  }
  p(yx - 10, yy + 3, W.sailDk, 1, 20); p(yx + 2, yy + 18, W.sailDk, 4, 1);
  // the crow's nest: a tub a tile deep under the perch's top (the bare tiles
  // over the first two columns), its rim the line you stand on
  const nest = y(128);
  for (let r = 0; r < 16; r++) {
    const inset = Math.floor(r / 4); // a tub, narrowing to its foot
    p(inset, nest + r, W.out, 32 - 2 * inset, 1);
    if (r > 0 && r < 15) p(inset + 1, nest + r, r === 1 ? W.lt : r === 2 || r === 11 ? W.dk : W.md, 30 - 2 * inset, 1);
  }
  for (const x of [8, 16, 24]) p(x, nest + 3, W.dk, 1, 8); // its staves
  p(15, nest + 16, W.out, 3, 3); // the mast stub through its foot
};

export const DECOR: Record<DecorKind, Decor> = {
  house: paintHouse, tower: paintTower, lamp: paintLamp, bench: paintBench, crate: paintCrate,
  barrel: paintBarrel, flowers: paintFlowers, well: paintWell, sign: paintSign, awning: paintAwning, fence: paintFence,
  banner: paintBanner, statue: paintStatue, fountain: paintFountain, brazier: paintBrazier, hedge: paintHedge,
  cypress: paintCypress, dais: paintDais, wreck: paintWreck,
};

/* ---- Emissive pixels: the day/night cycle's light mask ----
   A piece that glows in the dark (a lamp, a fire) also has a painter that
   draws only its glowing pixels; those bake as `decor/em/<kind>/<frame>`
   (artsheets.ts's ART_GEN, via `npm run bake`). At night render draws them
   back over the world's tint so the lights stay bright while everything
   else dims (see daynight.ts). The glow colours are fixed rather than the
   town's palette, so one set serves every town. */
export const EMISSIVE: Partial<Record<DecorKind, (p: DecorPaint, f: number) => void>> = {
  lamp: paintLampEm, brazier: paintBrazierEm,
};

/** The art key of a piece's emissive frame (see above). */
export const decorEmKey = (kind: DecorKind, f: number): string => `decor/em/${kind}/${f}`;

/** Which frame of a piece's ambient animation it is at time `t` (seconds):
 *  each piece flickers on its own phase, keyed to where it stands. */
export const decorFrame = (kind: DecorKind, x: number, t: number): number =>
  (Math.floor(t * DECOR_FPS) + Math.abs(Math.round(x * 0.13))) % DECOR_FRAMES[kind];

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

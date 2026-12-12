import type { DecorKind } from './types';
import { ASH, ASH_DK, ASH_LT, ASH_MD, GLASS, GLOW, GOLD, GOLD_DK, IRON, IRON_LT, MORTAR, OUT, roof, STONE, STONE_DK, window, WOOD, WOOD_DK, type Decor, type DecorPaint, type TownPal } from './decorkit';
import { ROOM_ART, ROOM_DECOR_SIZE } from './roomart';
export type { DecorPaint, TownPal } from './decorkit';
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


export const DECOR_SIZE: Record<DecorKind, { w: number; h: number }> = {
  house: { w: 56, h: 46 }, tower: { w: 30, h: 64 }, lamp: { w: 14, h: 30 }, bench: { w: 22, h: 14 },
  crate: { w: 12, h: 12 }, barrel: { w: 10, h: 12 }, flowers: { w: 16, h: 9 }, well: { w: 24, h: 28 },
  sign: { w: 14, h: 18 }, awning: { w: 28, h: 30 }, fence: { w: 32, h: 10 },
  banner: { w: 12, h: 30 }, statue: { w: 18, h: 36 },
  fountain: { w: 40, h: 24 }, brazier: { w: 10, h: 22 }, hedge: { w: 20, h: 20 },
  cypress: { w: 20, h: 40 }, dais: { w: 64, h: 17 }, wreck: { w: 224, h: 130 }, xmastree: { w: 28, h: 40 },
  giftBig: { w: 28, h: 22 }, giftSmall: { w: 14, h: 12 }, smithy: { w: 48, h: 40 },
  ...ROOM_DECOR_SIZE,
};
/** Frames of each piece's ambient animation (1: still), and its frame rate. */
export const DECOR_FRAMES: Record<DecorKind, number> = {
  house: 1, tower: 1, lamp: 4, bench: 1, crate: 1, barrel: 1, flowers: 4, well: 1, sign: 4, awning: 4, fence: 1,
  banner: 4, statue: 1, fountain: 4, brazier: 4, hedge: 1, cypress: 1, dais: 1, wreck: 1, xmastree: 4,
  giftBig: 1, giftSmall: 1, smithy: 4,
  ...Object.fromEntries(Object.keys(ROOM_DECOR_SIZE).map((k) => [k, ROOM_ART[k as keyof typeof ROOM_ART].frames ?? 1])),
} as Record<DecorKind, number>;
export const DECOR_FPS = 4;
/** Chimney smoke over a house: its frames, size, and where it sits on the house (its bottom-left). */
export const SMOKE = { frames: 8, w: 12, h: 22, x: 37, y: 2, fps: 5 };

/** Big pieces stand behind the town's levels; the rest stand in front of them (but behind people). */
export const BACK_DECOR: ReadonlySet<DecorKind> = new Set(['house', 'tower', 'well', 'statue', 'smithy',
  ...Object.entries(ROOM_ART).filter(([, a]) => a.back).map(([k]) => k as DecorKind)]);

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
/** Jollyville's Christmas tree (#1580): three tiers of fir stepping out to a
 *  wide skirt, a gold star on top, baubles, and a string of lights that
 *  twinkle through red, gold and blue; two wrapped presents at its foot. */
const paintXmasTree: Decor = (p, _c, f) => {
  const { w, h } = DECOR_SIZE.xmastree, cx = w / 2;
  const FIR = '#2a7a3a', FIR_D = '#1a5a2a', FIR_L = '#4aa84a';
  p(cx - 2, h - 10, OUT, 4, 10); p(cx - 1, h - 10, '#6a4a2a', 2, 9); // the trunk, reaching up under the lowest tier
  // the tiers, top to bottom: [top row, rows, half-width at the top, at the bottom]
  const tiers: [number, number, number, number][] = [[5, 9, 1, 6], [11, 10, 3, 9], [18, 12, 5, 12]];
  for (const [top, rows, w0, w1] of tiers) {
    for (let r = 0; r < rows; r++) {
      const half = Math.round(w0 + (w1 - w0) * r / (rows - 1));
      p(cx - half - 1, top + r, OUT, 2 * half + 2, 1);
      p(cx - half, top + r, r === rows - 1 ? FIR_D : FIR, 2 * half, 1);
      p(cx - half, top + r, FIR_L, 1, 1); // the light down its left edge
    }
    p(cx - w1 - 1, top + rows, OUT, 2 * w1 + 2, 1); // the tier's underside
  }
  // the star
  p(cx - 1, 1, '#ffd84a', 2, 4); p(cx - 3, 2, '#ffd84a', 6, 2); p(cx - 1, 0, OUT, 2, 1); p(cx, 2, '#fff8c0');
  // baubles (still) and lights (twinkling)
  for (const [x, y, c] of [[-3, 14, '#d8303a'], [4, 19, '#4a8ae8'], [-6, 25, '#ffd84a'], [6, 27, '#d8303a'], [0, 23, '#c8c8e0']] as const)
    p(cx + x, y, c, 2, 2);
  const HUES = ['#ff5a5a', '#ffe070', '#7ab8ff'];
  [[1, 8], [-2, 11], [2, 13], [-4, 17], [1, 17], [5, 21], [-2, 20], [-8, 24], [3, 26], [-4, 28], [9, 29], [-10, 29]]
    .forEach(([x, y], i) => p(cx + x, y, HUES[(i + f) % 3], 1, 1));
  // presents
  p(1, h - 7, OUT, 9, 7); p(2, h - 6, '#d8303a', 7, 6); p(5, h - 6, '#ffd84a', 1, 6); p(2, h - 4, '#ffd84a', 7, 1);
  p(w - 9, h - 5, OUT, 8, 5); p(w - 8, h - 4, '#4a8ae8', 6, 4); p(w - 6, h - 4, '#f4f0e8', 1, 4);
};

/** A big wrapped present (#1580): red paper, a gold ribbon and bow, snow
 *  drifted along its lid. Stands on the ground in Jollyville's square. */
const paintGiftBig: Decor = (p) => {
  const { w, h } = DECOR_SIZE.giftBig, cx = Math.floor(w / 2), y0 = h - 15;
  p(cx - 11, y0 - 1, OUT, 22, 16); // the outline
  p(cx - 10, y0, '#d8303a', 20, 14); // the box
  p(cx + 8, y0, '#a02030', 2, 14); // its shaded side
  p(cx - 10, y0, '#f06070', 18, 1); // the lit top edge
  p(cx - 10, y0 + 6, '#ffd84a', 20, 2); // the ribbon across
  p(cx - 1, y0, '#ffd84a', 2, 14); // the ribbon down
  p(cx - 5, y0 - 3, OUT, 5, 3); p(cx + 1, y0 - 3, OUT, 5, 3); // the bow's outline
  p(cx - 4, y0 - 2, '#ffd84a', 3, 2); p(cx + 2, y0 - 2, '#ffd84a', 3, 2); // its loops
  p(cx - 1, y0 - 2, '#c89828', 2, 2); // its knot
  p(cx - 10, y0 - 1, '#f4f8fd', 20, 1); // snow along the lid
};

/** A small wrapped present (#1580): icy blue with a white ribbon — the big
 *  one's little sibling, in the other festive colour. */
const paintGiftSmall: Decor = (p) => {
  const { w, h } = DECOR_SIZE.giftSmall, cx = Math.floor(w / 2), y0 = h - 8;
  p(cx - 6, y0 - 1, OUT, 12, 9); // the outline
  p(cx - 5, y0, '#4a8ae8', 10, 7); // the box
  p(cx + 4, y0, '#2a5aa8', 1, 7); // its shaded side
  p(cx - 5, y0, '#7ab8ff', 9, 1); // the lit top edge
  p(cx - 5, y0 + 3, '#f4f8fd', 10, 1); // the ribbon across
  p(cx - 1, y0, '#f4f8fd', 2, 7); // the ribbon down
  p(cx - 3, y0 - 2, '#f4f8fd', 2, 2); p(cx + 1, y0 - 2, '#f4f8fd', 2, 2); // a little bow
};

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

/* The dais under snow (#1580): Jollyville's warp stands on the same worn
   stone, cold blue in the winter light, with snow drifted over its cap,
   piled in its seams and banked against its foot. */
const SNOWY = { lip: '#b8c8dc', face: '#7a8aa4', body: '#5c6c88', dark: '#42506a', mortar: '#303c52', rune: '#6aa0e0', drift: '#f4f8fd', driftSh: '#ccdaea' };
const paintSnowDais: Decor = (p) => {
  const { w, h } = DECOR_SIZE.dais, top = 1;
  const CHIPS = [13, 14, 38, 51];
  for (let x = 3; x < w - 3; x++) if (!CHIPS.includes(x)) p(x, top, OUT, 1, 1);
  p(1, top + 1, OUT, 2, 1); p(w - 3, top + 1, OUT, 2, 1);
  p(0, top + 2, OUT, w, h - top - 2);
  p(3, top + 1, SNOWY.lip, w - 6, 1);
  p(1, top + 2, SNOWY.face, w - 2, 2); p(1, top + 2, SNOWY.lip, 2, 1); p(w - 3, top + 2, SNOWY.lip, 2, 1);
  for (const x of CHIPS) p(x, top + 1, OUT, 1, 1), p(x, top + 2, SNOWY.lip, 1, 1);
  p(1, top + 4, SNOWY.dark, w - 2, 1);
  for (let x = 17; x < w - 1; x += 16) p(x, top + 2, SNOWY.mortar, 1, 2); // the capstone's joints
  const course = (y: number, hgt: number, off: number): void => {
    p(1, y, SNOWY.body, w - 2, hgt);
    p(1, y, SNOWY.face, w - 2, 1); // each block's top edge
    for (let x = off; x < w - 1; x += 12) p(x, y, SNOWY.mortar, 1, hgt);
  };
  course(top + 5, 5, 6);
  p(1, top + 10, SNOWY.mortar, w - 2, 1);
  course(top + 11, 4, 12);
  p(1, h - 1, SNOWY.dark, w - 2, 1); // its foot in shadow
  // the runes, cut in ice-blue now
  for (const x of [10, 34, 58]) { p(x, top + 7, SNOWY.rune, 1, 2); p(x + 1, top + 7, SNOWY.rune, 1, 1); p(x + 2, top + 8, SNOWY.rune, 1, 1); }
  // snow drifted over the cap: an uneven white band, deeper in places
  for (let x = 2; x < w - 2; x++) {
    const d = 1 + (x % 7 < 2 ? 1 : 0) + ((x * 5) % 11 < 2 ? 1 : 0);
    p(x, top - 1, '#ffffff', 1, 1);
    p(x, top, SNOWY.drift, 1, d);
    if ((x * 3) % 13 < 2) p(x, top + 1 + d, SNOWY.driftSh, 1, 1); // the shadow under a clump
  }
  // snow piled in the capstone's joints and along the courses' seams
  for (const x of [16, 32, 48]) p(x, top + 1, SNOWY.drift, 3, 2);
  for (const x of [5, 17, 29, 41, 53]) p(x, top + 9, SNOWY.drift, 3, 2);
  // a drift banked against its foot
  for (let x = 0; x < w; x++) {
    const d = (x % 11 < 4 ? 1 : 0) + ((x * 7) % 9 < 2 ? 1 : 0);
    if (d) { p(x, h - 1 - d, SNOWY.drift, 1, d + 1); p(x, h - 1 - d, '#ffffff', 1, 1); }
  }
};

/** The shipwreck (#1304): not a whole ship but its pieces, washed up on the
 *  beach. West to east: the mast standing in the sand with its crow's nest
 *  (a rope down from it), the stern broken off and stepping up rib by rib,
 *  barrels and an anchor, and the bow lying tilted, its deck sloping up from
 *  the sand to the stem. Painted over bare tiles (see WRECK in
 *  townfloor.ts): the surfaces here follow those tiles' tops column by column. */
const HULL = { out: '#2e2118', dk: '#4a3322', md: '#6b4a30', lt: '#8a6440', hole: '#1c140e', sail: '#d8cfb4', sailDk: '#aa9f84', weed: '#4f6b3c', iron: '#3c4048', ironLt: '#6a707a' };
/** The wreck's surface over the sand at x (px from its west end), or 0 where
 *  there is none: the stern's steps 1, 2, 3 tiles (columns 2-4), the bow's
 *  1, a 2:1 rise, 2, a 2:1 rise, 3 (columns 7-13; WRECK's profiles). */
export function wreckTop(x: number): number {
  const c = x >> 4, f = x & 15;
  if (c >= 2 && c <= 4) return (c - 1) * 16;
  if (c === 7) return 16;
  if (c === 8) return 16 + (f >> 1);
  if (c === 9) return 24 + (f >> 1);
  if (c === 10) return 32;
  if (c === 11) return 32 + (f >> 1);
  if (c === 12) return 40 + (f >> 1);
  if (c === 13) return 48;
  return 0;
}
const paintWreck: Decor = (p) => {
  const { w, h } = DECOR_SIZE.wreck, W = HULL;
  const y = (above: number): number => h - above; // a height over the sand to a row
  /** A small fixed hash, so the weathering is the same every bake. */
  const hash = (a: number, b: number): number => ((a * 73856093) ^ (b * 19349663)) >>> 0;
  /** A rib or post: 2px of wood from the sand up to `top`, bending `bend`px as it rises. */
  const rib = (x0: number, top: number, bend: number): void => {
    for (let r = y(top); r < h; r++) {
      const dx = Math.round(((h - r) / top) ** 2 * bend);
      p(x0 + dx - 1, r, W.out, 4, 1); p(x0 + dx, r, W.md, 2, 1); p(x0 + dx, r, W.lt, 1, 1);
    }
  };
  /** Planking between x0 and x1 under the surface, running with it; rows
   *  broken away on the side `broken` (-1 west, 1 east) end jagged. */
  const planks = (x0: number, x1: number, broken: -1 | 0 | 1, seed: number): void => {
    const jag = (row: number): number => [0, 2, 5, 3, 7, 4, 9, 6][row % 8] + (hash(row, seed) % 2);
    for (let x = x0; x < x1; x++) {
      const top = wreckTop(x);
      for (let r = y(top); r < h; r++) {
        const d = r - y(top), row = Math.floor((d - 3) / 4);
        if (d >= 3 && broken === -1 && x < x0 + jag(row)) continue;
        if (d >= 3 && broken === 1 && x >= x1 - jag(row)) continue;
        let col: string;
        if (d === 0) col = W.out;
        else if (d < 3) col = d === 1 ? W.lt : W.md; // the gunwale
        else if ((d - 3) % 4 === 3) col = W.dk; // the seam under each plank
        else {
          const tone = hash(Math.floor((x + row * 11) / 29), row + seed) % 5;
          col = (x + row * 11) % 29 === 0 ? W.dk : tone === 0 ? W.lt : tone === 1 ? W.dk : W.md;
        }
        p(x, r, col, 1, 1);
      }
    }
  };

  // --- the mast, standing in the sand, the crow's nest at its top (columns
  // 0-1, 7 tiles up), snapped just over it; a yard with the torn sail east
  const nest = y(112), mx = 15;
  for (let r = nest - 14; r < h; r++) {
    p(mx - 2, r, W.out, 5, 1); p(mx - 1, r, W.md, 3, 1); p(mx - 1, r, W.lt, 1, 1);
  }
  p(mx + 1, nest - 15, W.out, 2, 1); p(mx + 3, nest - 13, W.out, 1, 2); // the splintered tip
  const yy = y(76);
  p(mx - 4, yy, W.out, 30, 3); p(mx - 3, yy + 1, W.md, 28, 1);
  for (let r = 0; r < 24; r++) {
    const span = Math.max(0, 20 - r - (r % 5 === 3 ? 3 : 0));
    if (span) p(mx + 4, yy + 3 + r, r % 6 === 5 ? W.sailDk : W.sail, span, 1);
  }
  p(mx + 4, yy + 3, W.sailDk, 1, 18);
  for (let r = 0; r < 16; r++) {
    const inset = Math.floor(r / 4); // a tub, narrowing to its foot
    p(inset, nest + r, W.out, 32 - 2 * inset, 1);
    if (r > 0 && r < 15) p(inset + 1, nest + r, r === 1 ? W.lt : r === 2 || r === 11 ? W.dk : W.md, 30 - 2 * inset, 1);
  }
  for (const x of [8, 16, 24]) p(x, nest + 3, W.dk, 1, 8); // its staves

  // --- the stern (columns 2-4): its transom on the west, the steps its broken
  // decks, the east side torn open with the ribs showing
  rib(76, 30, -3); rib(70, 40, -2);
  planks(32, 80, 1, 1);
  p(32, y(16), W.out, 1, 16); // the transom's edge
  for (let x = 32; x < 80; x += 16) p(x, y(wreckTop(x)), W.out, 1, 4); // each step's riser
  p(38, y(10), W.hole, 4, 3); p(37, y(9), W.hole, 1, 1); // a scupper

  // --- between: a barrel on its side, one upright, an anchor in the sand, planks
  const barrel = (bx: number, by: number, bw: number, bh: number): void => {
    p(bx, by, W.out, bw, bh); p(bx + 1, by + 1, W.md, bw - 2, bh - 2); p(bx + 1, by + 1, W.lt, bw - 2, 1);
    p(bx + 1, by + 2, W.iron, bw - 2, 1); p(bx + 1, by + bh - 3, W.iron, bw - 2, 1);
  };
  barrel(82, h - 13, 10, 12); barrel(93, h - 9, 13, 9);
  const ax = 99; // the anchor: a shank leaning out of the sand, one fluke up, its ring
  for (let r = 0; r < 18; r++) p(ax + Math.round(r / 4), h - 20 + r, W.iron, 2, 1);
  p(ax - 3, h - 22, W.iron, 8, 2); p(ax - 4, h - 23, W.ironLt, 2, 1);
  p(ax + 4, h - 6, W.iron, 6, 2); p(ax + 9, h - 9, W.iron, 2, 3);
  p(80, h - 3, W.dk, 14, 2); p(80, h - 3, W.out, 14, 1);

  // --- the bow (columns 7-13), lying tilted: torn off on the west, its deck
  // sloping up to the stem, a hole stove in its side
  rib(115, 22, 2);
  planks(112, 224, -1, 2);
  for (let r = y(64); r < y(46); r++) { // the stem, standing proud of the deck at the east tip
    const dx = Math.round(((y(46) - r) / 18) ** 2 * 3);
    p(w - 6 + dx - 2, r, W.out, 5, 1); p(w - 6 + dx - 1, r, W.md, 3, 1); p(w - 6 + dx - 1, r, W.lt, 1, 1);
  }
  p(w - 1, y(48), W.out, 1, 48);
  const hx = 172, hy = y(30);
  for (let r = 0; r < 11; r++) {
    const half = Math.round(Math.sqrt(Math.max(0, 30 - (r - 5) ** 2)) * 1.3) + (hash(r, 3) % 2);
    p(hx - half, hy + r, W.hole, half * 2, 1);
  }
  p(hx, hy - 1, W.dk, 2, 13);
  for (const x of [136, 160]) p(x, y(wreckTop(x)) - 5, W.out, 2, 5), p(x, y(wreckTop(x)) - 5, W.lt, 1, 4); // rail stubs

  // sand drifted against every piece, and weed in it
  const SAND = ['#e9cf94', '#d9b97a'];
  for (let x = 0; x < w; x++) {
    const drift = 1 + Math.round(1.5 + 1.5 * Math.sin(x / 7) + (hash(x, 1) % 2));
    p(x, h - drift, SAND[0], 1, drift); p(x, h - drift, SAND[1], 1, 1);
  }
  for (const x of [26, 58, 120, 150, 196]) p(x, h - 4, W.weed, 3, 1), p(x + 1, h - 5, W.weed, 1, 1);
};

/** The smithy's forge fire, frame f: a bed of coals, tongues of flame that
 *  change each frame, a yellow-white heart, and a spark. Drawn inside the
 *  forge's mouth, and alone as the night's emissive layer (see EMISSIVE). */
const paintForgeFire: (p: DecorPaint, f: number) => void = (p, f) => {
  p(8, 31, '#a8300c', 10, 3); p(9, 33, '#e85a14', 8, 1); // the coal bed, hottest on top
  const tongues = [[25, 28, 26, 29, 27], [27, 25, 28, 26, 28], [26, 27, 25, 28, 26], [28, 26, 27, 25, 29]][f];
  tongues.forEach((t, i) => { p(8 + i * 2, t, '#e85a14', 2, 31 - t); p(8 + i * 2, t + 1, '#ff8a2a', 1, 30 - t); });
  p(11, 29 - (f % 2), '#ffd040', 4, 2 + (f % 2)); p(12, 30, '#fff4c0', 2, 1);
  p(f % 2 ? 15 : 10, 24 + (f >> 1), '#ffb040'); // a spark
};

/** The smithy (#1502), the blacksmith's workshop: a stone forge on the left,
 *  its fire flickering in an arched mouth under a sooty chimney; an open
 *  timber workshop on the right, hammers and tongs hung on its back wall, a
 *  sign with an anvil hanging from its beam; an anvil out front. The roof
 *  takes the town's palette. Low enough (40px) to stand under a deck. */
const paintSmithy: Decor = (p, c, f) => {
  const { w, h } = DECOR_SIZE.smithy, wy = 11, SOOT = '#3a3640', DARK = '#2e241c', BOARD = '#3c2e22';
  p(5, 0, OUT, 9, 12); p(6, 1, STONE_DK, 7, 11); p(6, 1, STONE, 7, 1); p(6, 4, STONE, 3, 1); p(10, 7, STONE, 3, 1); // the chimney
  p(2, wy, OUT, 44, h - wy);
  // the forge: dressed stone, blackened round its mouth
  p(3, wy, STONE, 20, h - wy);
  for (let y = wy + 3, k = 0; y < h; y += 5, k++) for (let x = 3 + (k % 2) * 3; x < 23; x += 7) p(x, y, STONE_DK, 4, 1);
  p(5, 20, SOOT, 16, 3); p(6, 19, SOOT, 14, 1);
  // the mouth: an arch, the fire inside, a ledge of hearthstone under it
  p(6, 24, OUT, 14, 12); p(7, 22, OUT, 12, 2); p(9, 21, OUT, 8, 1);
  p(8, 23, DARK, 10, 12); p(7, 25, DARK, 12, 10);
  paintForgeFire(p, f);
  p(5, 35, OUT, 16, 3); p(6, 35, STONE, 14, 1); p(6, 36, STONE_DK, 14, 1);
  // the workshop: a dark back wall of boards, hung with tools
  p(24, wy, BOARD, 21, h - wy);
  for (let x = 27; x < 45; x += 5) p(x, wy, DARK, 1, h - wy);
  for (const x of [27, 30]) { p(x, 17, WOOD, 1, 7); p(x - 1, 16, IRON, 3, 2); p(x - 1, 16, IRON_LT, 3, 1); } // hammers
  p(32, 16, IRON, 1, 9); p(34, 16, IRON, 1, 9); p(33, 17, IRON, 1, 1); p(32, 16, IRON_LT, 3, 1); // tongs
  p(40, 30, WOOD_DK, 5, 9); p(40, 31, IRON, 5, 1); p(40, 36, IRON, 5, 1); p(41, 30, '#4a7ab0', 3, 1); // a quench barrel
  // timber posts and the beam over the opening
  p(23, wy, WOOD_DK, 2, h - wy); p(44, wy, WOOD_DK, 2, h - wy); p(23, wy, WOOD, 1, h - wy);
  p(23, wy + 1, WOOD, 23, 1); p(23, wy + 2, WOOD_DK, 23, 1);
  roof(p, 0, 2, w, 10, c);
  // the sign, hung from the beam on two chains: an anvil on a board
  p(37, 14, IRON, 1, 2); p(42, 14, IRON, 1, 2);
  p(36, 16, OUT, 9, 7); p(37, 17, WOOD, 7, 5); p(37, 17, '#a87a4e', 7, 1);
  p(37, 18, IRON, 6, 1); p(40, 19, IRON, 2, 1); p(39, 20, IRON, 4, 1); // an anvil, its horn to the left
  // the anvil out front, on a stump
  p(29, 31, OUT, 11, 4); p(30, 32, IRON, 9, 2); p(30, 32, IRON_LT, 9, 1); p(27, 32, OUT, 3, 2); p(28, 32, IRON, 2, 1); // face and horn
  p(32, 35, OUT, 5, 2); p(33, 35, IRON, 3, 1);
  p(30, 37, OUT, 9, 3); p(31, 37, WOOD, 7, 2); p(31, 37, '#a87a4e', 7, 1);
};

export const DECOR: Record<DecorKind, Decor> = {
  house: paintHouse, tower: paintTower, lamp: paintLamp, bench: paintBench, crate: paintCrate,
  barrel: paintBarrel, flowers: paintFlowers, well: paintWell, sign: paintSign, awning: paintAwning, fence: paintFence,
  banner: paintBanner, statue: paintStatue, fountain: paintFountain, brazier: paintBrazier, hedge: paintHedge,
  cypress: paintCypress, dais: paintDais, wreck: paintWreck, xmastree: paintXmasTree,
  giftBig: paintGiftBig, giftSmall: paintGiftSmall, smithy: paintSmithy,
  ...Object.fromEntries(Object.entries(ROOM_ART).map(([k, a]) => [k, a.paint])),
} as Record<DecorKind, Decor>;

/* ---- Emissive pixels: the day/night cycle's light mask ----
   A piece that glows in the dark (a lamp, a fire) also has a painter that
   draws only its glowing pixels; those bake as `decor/em/<kind>/<frame>`
   (artsheets.ts's ART_GEN, via `npm run bake`). At night render draws them
   back over the world's tint so the lights stay bright while everything
   else dims (see daynight.ts). The glow colours are fixed rather than the
   town's palette, so one set serves every town. */
export const EMISSIVE: Partial<Record<DecorKind, (p: DecorPaint, f: number) => void>> = {
  lamp: paintLampEm, brazier: paintBrazierEm, smithy: paintForgeFire,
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
export type TownStyle = 'toy' | 'xmas';
export const STYLE_DECOR: Record<TownStyle, Partial<Record<DecorKind, Decor>>> = {
  toy: { house: paintBrickHouse, tower: paintClockTower, awning: paintToyStall },
  xmas: { dais: paintSnowDais },
};
/** The style a town takes from its look (the area it wears), if any. */
export const AREA_STYLE: Record<string, TownStyle> = { 'Toy Block Towers': 'toy', Jollyville: 'xmas' };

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

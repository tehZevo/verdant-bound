import { TILE } from './config';
import { chance, intIn, pick, type Rng } from './rng';
import { NB } from './nb';
import type { Platform, SlopeRun } from './types';

/* Platform shapes: the per-column profile DSL a floor's blocks are built
   from, the continuous ground terrain a climb floor's slab carries
   (groundShape), and the autotile mask each tile is drawn by. */

/** A slope tile's place in its slope: rising right (dir 1) or left (-1),
 *  over `run` tiles, `part` counted from the low end. */
interface SlopeTop { dir: 1 | -1; run: SlopeRun; part: number; }
/** What tops a column: nothing (a flat column) or one part of a slope. */
type Top = 'flat' | SlopeTop;

function tileFor(top: Top, x: number, y: number): Platform {
  const t: Platform = { x, y, w: TILE, h: TILE };
  if (top === 'flat') return t;
  return { ...t, slope: true, dir: top.dir, run: top.run, part: top.part };
}

/** A platform shape: a solid, contiguous block of tiles described by a
 *  per-column profile. Each column is `level` solid tiles tall, plus one slope
 *  tile on top when the column is part of a slope. */
export interface Shape { tiles: Platform[]; w: number; baseY: number; baseX: number; }
/** One column of a shape: `level` solid tiles, topped by `top`. */
interface Col { level: number; top: Top; }

/**
 * A shape's profile, read left to right, one character per step:
 *   '2'-'4'  a flat column that many tiles tall
 *   'U'      a 2:1 slope up: two columns (lower + upper half), rising one tile
 *   'D'      a 2:1 slope down: two columns, falling one tile
 *   'u'      a 4:1 slope up: four columns, rising one tile
 *   'd'      a 4:1 slope down: four columns, falling one tile
 * Every slope rises from and falls into a flat column, never at an edge
 * (spec: specs/platforms), and both ends of the profile hold two or more
 * flat columns with the topmost row peaking in two or more, so every summit
 * row carries a pair of flat tiles and a climb always tops off one with a
 * flat tile beside it (#1672). '22U3U44D33' is: 2, 2 tall, up, 3, up, 4, 4,
 * down, 3, 3.
 */
type Profile = string;

const PROFILES: Record<string, Profile> = {
  flat:   '333333',
  low:    '222222',
  tall:   '444444',
  stair:  '22U3U44',    // two rises
  ledge:  '22U333',    // one rise
  hill:   '22U33D22',   // up, flat top, down
  mesa:   '33U444D33',  // taller hill
  bump:   '33U44D33',   // small hill on a thick slab
  valley: '44D33U44',   // down, flat dip, up
  dip:    '33D2U33',    // small dip in a slab
  waves:  '22U3D2U33',  // rolling: up, down, up
  tiers:  '22U3U44D33', // climb two, step back down
  shelf:  '2222U33',    // long low run, then a step
  ramp:   '22u33',     // one gentle rise
  swell:  '22u33d22',   // gentle hill
  mound:  '33u44d33',   // gentle hill on a thick slab
  wedge:  '22u3u44',    // a long ramp rising two tiles
  brow:   '22u3U44',    // a gentle rise, then a steep one
  butte:    '22u3U44D33', // a gentle rise, a steep one, a thick top, then a drop
  terrace:  '22U3U44D33', // two rises to a thick top, then a drop
};
export const SHAPES = Object.keys(PROFILES);

/** Hand-placed profiles, kept out of SHAPES so climb floors never pick them
 *  for their blocks: `perch` is a town's training-dummy ledge against the
 *  wall, `step` the one-tile hop up to its ladder, `plinth` the warp
 *  pedestal's low block. `safe2`/`safe3` are a climb floor's safe platform
 *  against the right wall (see floor.ts), 2 or 3 tiles high, reached by a
 *  one-tile hop and a ramp per tile above it. */
const FIXED_PROFILES: Record<string, Profile> = {
  perch: '333', step: '1', plinth: '1',
  safe2: '1U2222', safe3: '1U2U333',
  // the castle town's decks (townfloor.ts buildCastle), never over 2 tall:
  // a ramp up onto a 2-tall deck, a humped bridge
  rampart: '1U2222', hump: '1u2d1',
};

/** Each slope token: which way it rises (1 up to the right, -1 down) and its run. */
const SLOPE_TOKENS: Record<string, { dir: 1 | -1; run: SlopeRun }> = {
  U: { dir: 1, run: 2 }, D: { dir: -1, run: 2 },
  u: { dir: 1, run: 4 }, d: { dir: -1, run: 4 },
};

/** The columns of one slope standing on `level` solid tiles, left to right. */
function slopeCols(dir: 1 | -1, run: SlopeRun, level: number): Col[] {
  const cols: Col[] = [];
  for (let part = 0; part < run; part++) cols.push({ level, top: { dir, run, part } });
  if (dir === -1) cols.reverse(); // a fall starts at its high end
  return cols;
}

/** Expand a profile into its columns. */
function parseProfile(p: Profile): Col[] {
  const cols: Col[] = [];
  let level = Number(p[0]);
  for (const ch of p) {
    const slope = SLOPE_TOKENS[ch];
    if (!slope) { level = Number(ch); cols.push({ level, top: 'flat' }); continue; }
    if (slope.dir === -1) level--;
    cols.push(...slopeCols(slope.dir, slope.run, level));
    if (slope.dir === 1) level++;
  }
  return cols;
}

/** Each token read the other way round: a rise becomes a fall of the same run. */
const MIRRORED: Record<string, string> = { U: 'D', D: 'U', u: 'd', d: 'u' };

/** The same profile read right to left: rises become falls and vice versa.
 *  Each slope token mirrors whole, so its columns stay in order. */
const mirrorProfile = (p: Profile): Profile =>
  [...p].reverse().map((c) => MIRRORED[c] ?? c).join('');

/** Duplicate random flat columns until there are `width`, so slopes keep their flat landings. */
function widen(cols: Col[], width: number, rng: Rng): void {
  while (cols.length < width) {
    const flats = cols.map((c, i) => (c.top === 'flat' ? i : -1)).filter((i) => i >= 0);
    const i = pick(rng, flats);
    cols.splice(i, 0, { ...cols[i] });
  }
}

/** Lay the columns out as tiles from (x, baseY), the top of the bottom row. */
function columnTiles(cols: Col[], x: number, baseY: number): Platform[] {
  const T = TILE, tiles: Platform[] = [];
  cols.forEach((c, i) => {
    const cx = x + i * T;
    // Only the column's top tile gets a grass cap; the tiles under it are dirt.
    const cells = c.level + (c.top === 'flat' ? 0 : 1);
    for (let t = 0; t < c.level; t++) {
      const tile = tileFor('flat', cx, baseY - t * T);
      if (t < cells - 1) tile.inner = true;
      tiles.push(tile);
    }
    if (c.top !== 'flat') tiles.push(tileFor(c.top, cx, baseY - c.level * T));
  });
  return tiles;
}

/** Each NB bit and the neighbour (in tiles) it stands for. */
const NEIGHBOURS: [bit: number, dx: number, dy: number][] = [
  [NB.N, 0, -1], [NB.E, 1, 0], [NB.S, 0, 1], [NB.W, -1, 0],
  [NB.NE, 1, -1], [NB.SE, 1, 1], [NB.SW, -1, 1], [NB.NW, -1, -1],
];

/** Autotile: set each flat tile's `nb` to the NB bits of its solid neighbours
 *  (slope tiles count), so tileset.ts draws borders only on exposed sides,
 *  with rounded corners. The neighbours are the platform's own tiles only: a
 *  platform never looks at another platform to decide its own edges, so
 *  platforms keep their own outlines and overlaps are resolved by drawing
 *  order alone — one platform simply sits behind the other (#1515 review). */
function autotile(tiles: Platform[]): void {
  const at = new Set(tiles.map((t) => `${t.x},${t.y}`));
  for (const t of tiles) {
    if (t.slope) continue;
    t.nb = NEIGHBOURS.reduce((nb, [bit, dx, dy]) => (at.has(`${t.x + dx * TILE},${t.y + dy * TILE}`) ? nb | bit : nb), 0);
  }
}

/** Build a solid block from a named profile, anchored at (x, baseY) = the top
 *  of its bottom row, `width` tiles wide (6-10; see widen), optionally
 *  mirrored. `rng` picks which flat columns widen it. */
export function makeShape(kind: string, x: number, baseY: number, width: number, mirror: boolean, rng: Rng): Shape {
  // a kind that is itself a profile ('1122211': a stack of steps) is used as written
  const prof = PROFILES[kind] ?? FIXED_PROFILES[kind] ?? (/^[1-4UDud]+$/.test(kind) ? kind : PROFILES.flat);
  const cols = parseProfile(mirror ? mirrorProfile(prof) : prof);
  widen(cols, width, rng);
  const tiles = columnTiles(cols, x, baseY);
  autotile(tiles);
  return { tiles, w: cols.length * TILE, baseY, baseX: x };
}

/* ---- the continuous ground terrain of a climb floor ---- */

/** The same columns read right to left: every slope rises and falls the other
 *  way round, its parts keeping their place from the low end. */
function mirrorCols(cols: Col[]): Col[] {
  return [...cols].reverse().map((c) =>
    c.top === 'flat' ? c : { ...c, top: { dir: (c.top.dir === 1 ? -1 : 1) as 1 | -1, run: c.top.run, part: c.top.part } });
}

/** One floor's ground terrain (#1517): a full-width continuous surface, built
 *  exactly the way blocks are — flat stretches joined by the engine's own
 *  slopes. The ground has no gaps and no sudden height differences: every
 *  change of level is a slope (2:1 or 4:1), and every slope starts and ends
 *  on a flat column. A floor's ground may be flat end to end — the undulation
 *  is optional. The first `pocket` columns — against the wall the safe
 *  platform stands against (mirrored by `mirror`) — stay flat at level 1, so
 *  the safe platform's foot and the way back down keep their flat ground.
 *  A level is how many tiles of ground a column carries over the slab's
 *  surface: level 1 is flush with it. `baseY` is the top of the bottom row —
 *  the slab's own surface, so the terrain's bottom row covers the slab's top
 *  row and the slab's grass line never shows (see floor.ts). The tiles carry
 *  no `ground` flag — the caller sets it. */
export function groundShape(width: number, baseY: number, pocket: number, mirror: boolean, rng: Rng): Shape {
  let cols = groundCols(width, pocket, rng);
  if (mirror) cols = mirrorCols(cols);
  const tiles = columnTiles(cols, 0, baseY);
  autotile(tiles);
  // The bottom row lies inside the ground slab's body — the slab fills beneath
  // and beside it, as its own top row did before the terrain existed — so it
  // carries no bottom or side borders and no roots hanging into the slab.
  for (const t of tiles) if (t.y === baseY) t.nb = (t.nb ?? 0) | NB.S | NB.W | NB.E;
  return { tiles, w: cols.length * TILE, baseY, baseX: 0 };
}

/** One floor's ground terrain as columns (see groundShape for the rules).
 *  Levels are 1-3 tiles of ground over the slab's surface; a level-1 column
 *  is flush with it. The pocket stays flat at level 1; the rest stays flat
 *  end to end, or rolls a hill or a plateau, a mesa (two rises to a higher
 *  top), or a valley between two hills. Every slope keeps flat columns on
 *  either side, and no two slopes meet without one between. */
function groundCols(width: number, pocket: number, rng: Rng): Col[] {
  for (;;) {
    const cols: Col[] = [];
    let level = 1;
    const flat = (n: number): void => { for (let i = 0; i < n; i++) cols.push({ level, top: 'flat' }); };
    const rise = (s: SlopeRun): void => { cols.push(...slopeCols(1, s, level)); level++; };
    const fall = (s: SlopeRun): void => { level--; cols.push(...slopeCols(-1, s, level)); };
    const slopeRun = (): SlopeRun => (chance(rng, 0.5) ? 2 : 4);
    for (let i = 0; i < pocket; i++) cols.push({ level: 1, top: 'flat' });
    const span = width - pocket;
    if (chance(rng, 0.3)) { flat(span); return cols; } // flat end to end
    // The flats keep their room, or the roll starts over.
    const roll = rng();
    if (roll < 0.25) {
      // a mesa: two rises to a three-tile-high top, then back down
      const r1 = slopeRun(), r2 = slopeRun(), r3 = slopeRun(), r4 = slopeRun();
      const f0 = intIn(rng, 2, 3), fm = intIn(rng, 1, 2), ft = intIn(rng, 2, 4), fb = intIn(rng, 1, 2);
      const rest = span - r1 - r2 - r3 - r4 - f0 - fm - ft - fb;
      if (rest < 2) continue;
      flat(f0); rise(r1); flat(fm); rise(r3); flat(ft); fall(r2); flat(fb); fall(r4); flat(rest);
      return cols;
    }
    if (roll < 0.5) {
      // a valley between two hills: up, down into the dip, up, down
      const r1 = slopeRun(), r2 = slopeRun(), r3 = slopeRun(), r4 = slopeRun();
      const f0 = intIn(rng, 2, 3), f1 = intIn(rng, 3, 5), f2 = intIn(rng, 3, 5), f3 = intIn(rng, 3, 5);
      const rest = span - r1 - r2 - r3 - r4 - f0 - f1 - f2 - f3;
      if (rest < 2) continue;
      flat(f0); rise(r1); flat(f1); fall(r2); flat(f2); rise(r3); flat(f3); fall(r4); flat(rest);
      return cols;
    }
    // a hill or a plateau: up onto the top, back down
    const r1 = slopeRun(), r2 = slopeRun();
    const f0 = intIn(rng, 2, 4), f2 = intIn(rng, 2, 4);
    const f1 = span - r1 - r2 - f0 - f2;
    if (f1 < 3) continue;
    flat(f0); rise(r1); flat(f1); fall(r2); flat(f2);
    return cols;
  }
}

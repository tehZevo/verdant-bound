import { TILE } from './config';
import { chance, intIn, pick, type Rng } from './rng';
import { NB } from './nb';
import type { Platform, SlopeRun } from './types';

/* Platform shapes: the per-column profile DSL a floor's blocks are built
   from, the varied ground line a climb floor's slab carries (groundRun),
   and the autotile mask each tile is drawn by. */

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
 * (spec: specs/platforms). '2U3U4D3' is: 2 tall, up, 3, up, 4, down, 3.
 */
type Profile = string;

const PROFILES: Record<string, Profile> = {
  flat:   '333333',
  low:    '222222',
  tall:   '444444',
  stair:  '2U3U4',     // two rises
  ledge:  '22U333',    // one rise
  hill:   '2U33D2',    // up, flat top, down
  mesa:   '3U444D3',   // taller hill
  bump:   '33U4D33',   // small hill on a thick slab
  valley: '4D33U4',    // down, flat dip, up
  dip:    '33D2U33',   // small dip in a slab
  waves:  '2U3D2U3',   // rolling: up, down, up
  tiers:  '2U3U4D3',   // climb two, step back down
  shelf:  '2222U3',    // long low run, then a step
  ramp:   '22u33',     // one gentle rise
  swell:  '2u33d2',    // gentle hill
  mound:  '3u4d3',     // gentle hill on a thick slab
  wedge:  '2u3u4',     // a long ramp rising two tiles
  brow:   '2u3U4',     // a gentle rise, then a steep one
  butte:    '2u3U44D33', // a gentle rise, a steep one, a thick top, then a drop
  terrace:  '2U3U44D33', // two rises to a thick top, then a drop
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
 *  with rounded corners. */
function autotile(tiles: Platform[]): void {
  const at = new Set(tiles.map((t) => `${t.x},${t.y}`));
  for (const t of tiles) {
    if (t.slope) continue;
    t.nb = NEIGHBOURS.reduce((nb, [bit, dx, dy]) => (at.has(`${t.x + dx * TILE},${t.y + dy * TILE}`) ? nb | bit : nb), 0);
  }
}

/** Re-autotile a built floor against the union of every platform's tiles
 *  (#1515). A block sunk into the one below (#1464) overlaps it, and the
 *  autotile each shape ran at build time knows only its own tiles — so the
 *  buried tiles keep stale borders cutting across the other's body. Run once
 *  the floor is placed, borders land only on genuinely exposed sides. The
 *  ground slab is one wide platform drawn with its own pattern (see
 *  floorlayer.ts's eachTile), so it stays out of the neighbour set and the
 *  varied ground line keeps its undergrowth. */
export function autotileAll(platforms: Platform[]): void {
  autotile(platforms.filter((t) => t.w <= TILE));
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

/* ---- the varied ground line of a climb floor ---- */

/** The varied ground line of a climb floor: the slab keeps its full width
 *  underneath, and this lays the floor's varied ground over its middle —
 *  flat stretches joined by the engine's own slopes, built exactly the way
 *  blocks are. Every slope keeps a flat column on either side, and no two
 *  slopes are chained — a flat run separates them. A plain floor is one flat
 *  stretch one to three tiles over the slab; a hump rises over a two-tile
 *  plateau; a dip falls back to the slab between two one-tile stretches. A
 *  hump or a dip starts and ends a tile over the slab, so its ends are
 *  one-tile steps, never walls (a plain stretch above one tile ends square).
 *  `baseY` is the top of the bottom row (one tile over the slab's top; see
 *  floor.ts). The tiles carry no `ground` flag — the caller sets it. */
export function groundRun(x: number, width: number, baseY: number, rng: Rng): Shape {
  const cols = groundCols(width, rng);
  const tiles = columnTiles(cols, x, baseY);
  autotile(tiles);
  return { tiles, w: cols.length * TILE, baseY, baseX: x };
}

/** One floor's ground run as columns (see groundRun for the rules). Levels
 *  are tiles over the slab; a level-0 column is the slab itself. */
function groundCols(width: number, rng: Rng): Col[] {
  for (;;) {
    const cols: Col[] = [];
    let level = 1; // the run always starts and ends a tile over the slab
    const flat = (n: number): void => { for (let i = 0; i < n; i++) cols.push({ level, top: 'flat' }); };
    const slope = (up: boolean, run: SlopeRun): void => {
      if (!up) level--;
      cols.push(...slopeCols(up ? 1 : -1, run, level));
      if (up) level++;
    };
    if (chance(rng, 0.4)) {
      level = intIn(rng, 1, 3); // a plain flat run
      flat(width);
    } else {
      const r1 = chance(rng, 0.5) ? 2 : 4, r2 = chance(rng, 0.5) ? 2 : 4;
      const f0 = intIn(rng, 3, 6), f2 = intIn(rng, 3, 6);
      const f1 = width - r1 - r2 - f0 - f2;
      if (f1 < 3) continue; // the flats keep their room; roll again
      flat(f0);
      if (chance(rng, 0.5)) { slope(true, r1); flat(f1); slope(false, r2); } // a hump
      else { slope(false, r1); flat(f1); slope(true, r2); }                  // a dip
      flat(f2);
    }
    return cols;
  }
}

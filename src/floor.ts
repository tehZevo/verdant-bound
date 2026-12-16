import { AREA_MOB_CAP, AREA_MOBS, FLOOR_SIZES, GENERAL_MOBS, MOB_BY_NAME, MOB_TYPES, NIGHT_TABLES, P, WORLD, TILE, type FloorSize } from './config';
import { isNight } from './daynight';
import { enterHour, net, roomId } from './net';
import { areaOf, isTown, mobLevel, nextPlace, pathById, placeKey, placeName, placeWithFloor, START_TOWN, type LayoutMix, type Path, type Place } from './world';
import { chance, hashStr, intIn, pick, range, seeded } from './rng';
import { surfaceYAt } from './surface';
import { makeShape, groundShape, SHAPES, type Shape } from './floorshape';
import { groundSlab, SKY_MARGIN, trim } from './floorframe';
import { roomFloor } from './roomfloor';
import { townFloor } from './townfloor';
import { climbBox, overlaps, portalBox } from './overlap';
import type { Climbable, Floor, MobType, Platform, Portal, Spawn } from './types';

/* Floor generation: the enemies a floor fields, its layout, and the seeded
   climb of blocks, ropes and ladders (towns: townfloor.ts; block shapes:
   floorshape.ts; the shared frame and trim: floorframe.ts). */

/** The enemies an area can field (at most AREA_MOB_CAP of them): the roster its
 *  name keys in AREA_MOBS, or the general pool (GENERAL_MOBS) for areas without
 *  one yet. An area with a night table fields that roster when the clock says
 *  night (#1298); a table that does not resolve to a fieldable pair leaves the
 *  area's own roster standing. */
export function areaMobs(area: string): MobType[] {
  const night = isNight() ? NIGHT_TABLES[area] : undefined;
  if (night) {
    const nocturnal = MOB_TYPES.filter((m) => night.includes(m.n));
    if (nocturnal.length >= 2) return nocturnal.slice(0, AREA_MOB_CAP);
  }
  const resolve = (names: string[]): MobType[] =>
    names.map((n) => MOB_BY_NAME[n]).filter((m): m is MobType => m !== undefined);
  const own = resolve(AREA_MOBS[area] ?? []);
  return (own.length >= 2 ? own : resolve(GENERAL_MOBS)).slice(0, AREA_MOB_CAP);
}

/** A floor's enemy types: a straddling pair, plus a third on about half of
 *  them. The area's mobs (sorted by level) are walked as overlapping pairs —
 *  mob 1 with 2, then 3 with 4, and so on — spread evenly over the path's
 *  floors, so the pairing climbs as you do. The last pair starts one short of
 *  the top of the pool so it has both of its mobs; the floor's own seed rolls
 *  a third from the rest of the set, which is what keeps a 6-mob area from
 *  showing the same four on every floor. Every floor, the border ones too,
 *  fields only its own area's mobs. */
export function floorMobs(place: { path: string; floor: number }, rng: () => number = Math.random): string[] {
  const pool = areaMobs(areaOf(place)).slice().sort((a, b) => a.lvl - b.lvl);
  const last = pool.length - 1;
  const path = pathById(place.path);
  const floors = path?.floors ?? pool.length;
  // how far up the path this floor is, 0..1 (a one-floor path is the whole way)
  const up = floors > 1 ? Math.min((place.floor - 1) / (floors - 1), 1) : 1;
  const i = Math.min(Math.floor(up * Math.max(last - 1, 0)), last);
  const types = [pool[i].n, pool[Math.min(i + 1, last)].n];
  const spare = pool.filter((m) => !types.includes(m.n));
  if (spare.length && chance(rng, 0.5)) types.push(pick(rng, spare).n);
  return types;
}

/** Enemies in a platform's group, by its walkable tiles: 4 on the
 *  shortest tops (6 tiles or fewer), one more per 2 tiles, up to 8. */
export const groupSize = (tiles: number): number => Math.max(5, Math.min(10, 5 + Math.floor((tiles - 6) / 2)));

/** Floor layouts (each floor rolls one from its own seeded stream, so the
 *  classic layout of a floor doesn't shift):
 *  - stack: 4 wide blocks, each placed near the one below (the classic climb);
 *  - zigzag: 4 blocks that switch sides, a switchback up the screen;
 *  - open: 3 long, low blocks spanning most of the map, with more enemies
 *    roaming the ground.
 *  Any block may be placed sunk into the one below it, so the two read as one
 *  platform (see generateFloor, #1464). */
export const LAYOUTS = {
  stack:  { weight: 5, count: 4, minW: 14, maxW: 26, shapes: SHAPES },
  zigzag: { weight: 3, count: 4, minW: 14, maxW: 20, shapes: ['flat', 'low', 'ledge', 'hill', 'shelf', 'dip', 'waves', 'ramp', 'brow', 'butte', 'terrace'] },
  open:   { weight: 2, count: 3, minW: 20, maxW: 26, shapes: ['low', 'flat', 'shelf', 'waves', 'dip', 'hill', 'ramp', 'swell', 'butte', 'terrace'] },
};
export type Layout = keyof typeof LAYOUTS;

/** Roll a layout by a path's own mix of them (LAYOUTS' weights when it has none). */
export function pickLayout(seed: () => number, mix?: LayoutMix): Layout {
  const ks = Object.keys(LAYOUTS) as Layout[];
  const w = (k: Layout): number => (mix ? mix[k] ?? 0 : LAYOUTS[k].weight);
  let r = seed() * ks.reduce((a, k) => a + w(k), 0);
  for (const k of ks) { r -= w(k); if (r < 0) return k; }
  return ks.find((k) => w(k) > 0) ?? 'stack';
}

/** Layout weight tilts by floor size (#1694): tall floors lean toward the
 *  vertical layouts and the climb, wide floors toward horizontal traversal;
 *  square floors keep their mixes. A layout a path leaves out never rolls,
 *  and no weight falls below zero — the tilts only shift emphasis between
 *  the layouts a path fields. Starting values, tuned in play. */
const SIZE_TILTS: Record<FloorSize, Partial<Record<Layout, number>>> = {
  tall: { stack: 2, zigzag: 2, open: -1 },
  square: {},
  wide: { stack: -1, zigzag: -1, open: 2 },
};

/** A path's layout mix for its floors' size: the path's own mix (LAYOUTS'
 *  weights when it declares none) with its size's tilt added. */
export function tiltedMix(p: Path | undefined, size: FloorSize): LayoutMix {
  const tilt = SIZE_TILTS[size];
  const mix: LayoutMix = p?.layouts ?? Object.fromEntries(
    (Object.keys(LAYOUTS) as Layout[]).map((k) => [k, LAYOUTS[k].weight]));
  const out: LayoutMix = {};
  for (const k of Object.keys(mix) as Layout[]) out[k] = Math.max(0, (mix[k] ?? 0) + (tilt[k] ?? 0));
  return out;
}

/** How many blocks a layout fields on a floor: its count scaled with the
 *  floor's height (#1694), so a tall floor climbs higher and a wide floor a
 *  shorter climb; a square floor fields the layout's own count. */
const climbCount = (layout: Layout, genH: number): number =>
  Math.max(2, Math.round(LAYOUTS[layout].count * genH / FLOOR_SIZES.square.h));

/** A floor's climb as it is built: the blocks placed so far (the ground
 *  first) and the ropes and ladders hung between them. */
interface Climb { ground: Platform; platforms: Platform[]; ropes: Climbable[]; ladders: Climbable[] }

/** Summit to the next block's base (+0-1 tile): 2-3 tiles of headroom. */
const STEP = 3 * TILE;

/* ---- where a climb can hang ---- */

// A rope must hang where the player can reach it: the player's centre is
// clamped a body half-width from the map edges and a grab reaches
// 6.5px, so the outermost tile column on each side is out of reach.
const reachable = (t: Platform, dx: number): boolean => t.x + dx >= TILE && t.x + dx + 2 * TILE <= WORLD.w;

/** Tiles that sit inside their own group — a tile of the group directly above
 *  them: the body of a column, never a surface a climb lands on. A covered top
 *  (a mass sunk into the one below, #1464) is covered by another group, so it
 *  stays a landing surface (#1668). The check reads per tile, not per position:
 *  a merged mass puts two groups' tiles on one position, and one group's body
 *  there must not swallow the other group's top (#1668). */
const groupBody = new WeakMap<Climb, { n: number; set: Set<Platform> }>();
function bodyTiles(c: Climb): Set<Platform> {
  const hit = groupBody.get(c);
  if (hit && hit.n === c.platforms.length) return hit.set;
  const at = new Set<string>();
  for (const t of c.platforms) at.add(`${t.x},${t.y}|${groupKey(t)}`);
  const set = new Set<Platform>();
  for (const t of c.platforms)
    if (at.has(`${t.x},${t.y - TILE}|${groupKey(t)}`)) set.add(t);
  groupBody.set(c, { n: c.platforms.length, set });
  return set;
}

/** The surface a climb hanging at cx from height y lands on: the first top
 *  below it (an earlier, lower block or the ground), even when that top is
 *  covered by a mass sunk into it (#1464): a rope expands to the platform
 *  immediately beneath's top edge whatever overlaps it (#1668). Only the
 *  bodies inside a column (tiles of their own group above) are not surfaces. */
function landingAt(c: Climb, cx: number, y: number): { p: Platform; y: number } {
  const body = bodyTiles(c);
  let best: Platform = c.ground, bestY = c.ground.y;
  for (const p of c.platforms) {
    if (cx < p.x || cx >= p.x + p.w) continue;
    if (body.has(p)) continue;
    const sy = surfaceYAt(p, cx);
    if (sy > y && sy < bestY) { best = p; bestY = sy; }
  }
  return { p: best, y: bestY };
}

// Never stack climbs: a column where this one's foot would meet (or
// overlap) the top of a climb further down reads as one long rope.
const stacked = (c: Climb, cx: number, y: number): boolean => [...c.ropes, ...c.ladders].some((r) =>
  Math.abs(r.x - cx) < TILE && landingAt(c, cx, y).y >= r.y1 - 1);

/** Whether a climb can hang from top tile t, shifted dx along. */
const hangs = (c: Climb, t: Platform, dx: number): boolean => reachable(t, dx) && !stacked(c, t.x + dx + TILE / 2, t.y);

/* ---- the steps of building a floor ---- */

/** A floor portal's width and height. */
const PORTAL_W = 40, PORTAL_H = 56;

/** Whether a portal standing at (x, y) would overlap a rope or ladder (see
 *  overlap.ts): one hanging from the surface there, one whose foot ends a
 *  pixel above it, or one running past the portal's height. */
const coversClimb = (x: number, y: number, climbs: Climbable[]): boolean =>
  climbs.some((c) => overlaps(climbBox(c), portalBox({ x, y, w: PORTAL_W, h: PORTAL_H })));

/** The x-range of the contiguous run of summit tiles tile `s` belongs to, so a
 *  portal standing on it can be kept fully on the platform (#1408). */
const runSpan = (summit: Platform[], s: Platform): [number, number] => {
  const xs = new Set(summit.map((t) => t.x));
  let lo = s.x, hi = s.x + TILE;
  while (xs.has(lo - TILE)) lo -= TILE;
  while (xs.has(hi)) hi += TILE;
  return [lo, hi];
};

/** Whether the portal fits fully on the run of summit tiles tile `s` stands on. */
const portalFits = (summit: Platform[], s: Platform): boolean => {
  const [lo, hi] = runSpan(summit, s);
  const c = s.x + s.w / 2;
  return c - PORTAL_W / 2 >= lo && c + PORTAL_W / 2 <= hi;
};

/** Whether the summit tiles `summit` (shifted by dx) leave room for the exit
 *  portal beside a climb hanging from tile `t` (whose real column is
 *  t.x + dx): the climb's tile must be one hangClimb can stand on — a
 *  same-row neighbour beside it, as the `beside` filter requires — and some
 *  on-screen summit tile the portal can stand on fully within the
 *  platform's top (#1408) without covering the climb or one already hung
 *  there — a lifted climb can top out on this block's summit row (#1464). */
const portalRoom = (summit: Platform[], t: Platform, dx: number, climbs: Climbable[]): boolean => {
  const on = summit.filter((s) => s.x + dx >= 0 && s.x + dx + TILE <= WORLD.w)
    .map((s) => ({ ...s, x: s.x + dx }));
  const cx = t.x + dx;
  return on.some((n) => n.x !== cx && Math.abs(n.x - cx) === TILE)
    && on.some((s) => portalFits(on, s) && Math.abs(s.x - cx) >= PORTAL_W / 2 + TILE / 2
      && !coversClimb(s.x + s.w / 2, s.y, climbs));
};

/* ---- platform tops never share a tile (#1515) ---- */

/** Group a floor's tiles into the platforms they make: block tiles by their
 *  block id, the wide ground slab as one, the ground terrain's tiles as one,
 *  and any other ungrouped tiles — the safe platform — as one. */
export function platformGroups(platforms: Platform[]): Platform[][] {
  const groups = new Map<string, Platform[]>();
  for (const t of platforms) {
    let g = groups.get(groupKey(t));
    if (!g) groups.set(groupKey(t), (g = []));
    g.push(t);
  }
  return [...groups.values()];
}

/** The group a tile belongs to: its block, or the ground slab, the ground
 *  terrain or the free-standing safe platform. */
const groupKey = (t: Platform): string =>
  t.block !== undefined ? `b${t.block}` : t.ground ? (t.w > TILE ? 'slab' : 'terrain') : 'free';

/** A tile position as a map key: the grid is whole tiles, negative x included. */
export const tileKey = (x: number, y: number): number =>
  ((x + 8 * TILE) / TILE) * 512 + (y + 8 * TILE) / TILE;

/** Whether the shape's top row, placed at cx, touches or shares a tile with
 *  anything already placed (#1643). Two top edges must never intersect (#1515:
 *  a top tile landing on or beside another's would join the two platforms' top
 *  edges into a single unbroken line), and a top edge must never land in or
 *  against another mass's body — a top edge drawn across a wall is what reads
 *  as overlapping platform sets. A mass sinking into the one below (#1464)
 *  puts its body into the lower's top, not its top into the lower's body, so
 *  the sanctioned merge stays clear of both rules. */
function topsTouch(tops: Map<number, Set<number>>, body: Set<number>, shape: Shape, minY: number, cx: number): boolean {
  const xs = tops.get(minY);
  for (const t of shape.tiles) {
    if (t.y !== minY) continue;
    const x = t.x + cx;
    if (xs && (xs.has(x) || xs.has(x - TILE) || xs.has(x + TILE))) return true;
    if ([0, -TILE, TILE].some((dx) => [0, -TILE, TILE].some((dy) => body.has(tileKey(x + dx, t.y + dy))))) return true;
  }
  return false;
}

/** A mass's top and bottom in one tile column. */
type Column = { top: number; bot: number };

/** The placed blocks per tile column: where each block's tiles are, its top
 *  and bottom there (#1643). Columns are the grid the interlock check reads. */
const columnBodies = (groups: Platform[][]): Map<number, Column[]> => {
  const cols = new Map<number, Column[]>();
  for (const g of groups) {
    const per = new Map<number, Column>();
    for (const t of g) {
      const e = per.get(t.x);
      if (!e) per.set(t.x, { top: t.y, bot: t.y + t.h });
      else { e.top = Math.min(e.top, t.y); e.bot = Math.max(e.bot, t.y + t.h); }
    }
    for (const [x, e] of per) {
      const list = cols.get(x) ?? [];
      list.push(e);
      cols.set(x, list);
    }
  }
  return cols;
};

/** Whether a shape placed at cx interlocks with the placed blocks instead of
 *  merging into them (#1643): in any tile column the two share, the upper mass
 *  may sink into the lower's top by the sanctioned merge and no further — 3
 *  tiles (#1464) — and a lower block placed "tall" may rise 2 tiles into the
 *  one above; deeper, the two read as overlapping platform sets rather than
 *  one extending into the other. Columns sharing only their top line are one
 *  surface, not an interlock. */
function bodiesClash(cols: Map<number, Column[]>, shape: Shape, cx: number): boolean {
  const per = new Map<number, Column>();
  for (const t of shape.tiles) {
    const e = per.get(t.x);
    if (!e) per.set(t.x, { top: t.y, bot: t.y + t.h });
    else { e.top = Math.min(e.top, t.y); e.bot = Math.max(e.bot, t.y + t.h); }
  }
  for (const [x, mine] of per) {
    for (const e of cols.get(cx + x) ?? []) {
      if (mine.top < e.top ? mine.bot - e.top > 3 * TILE
        : e.top < mine.top && e.bot - mine.top > 2 * TILE) return true;
    }
  }
  return false;
}

/** Pick a shape and place it at a reachable x near `prev`, at height `y`
 *  (block i of the layout, of `count` blocks); the last block's summit also
 *  carries the exit portal. */
function placePlatform(rng: () => number, c: Climb, layout: Layout, i: number, y: number, prev: Platform, count: number): { shape: Shape; x: number; minY: number } {
  const L = LAYOUTS[layout];
  // the placed platforms' top rows and bodies, for the top-edge touch check
  // (#1515, #1643); nothing joins c.platforms while this runs, so read once
  const tops = new Map<number, Set<number>>();
  const body = new Set<number>();
  for (const g of platformGroups(c.platforms)) {
    const minY = Math.min(...g.map((t) => t.y));
    let xs = tops.get(minY);
    if (!xs) tops.set(minY, (xs = new Set()));
    for (const t of g) {
      if (t.y === minY) xs.add(t.x);
      else body.add(tileKey(t.x, t.y));
    }
  }
  // the blocks already placed, per tile column, for the body clash check (#1643)
  const cols = columnBodies(platformGroups(c.platforms)
    .filter((g) => g.some((t) => t.block !== undefined)));
  let tries = 0;
  for (;;) {
    tries++;
    const kind = pick(rng, L.shapes);
    const width = intIn(rng, L.minW, L.maxW); // stack: 14-26 tiles wide (the map is 40)
    const shape = makeShape(kind, 0, y, width, chance(rng, 0.5), rng);
    // The walkable summit: flat tiles on the block's highest row (slope
    // tiles share that row's y but their surface is lower).
    const minY = shape.tiles.reduce((m, t) => Math.min(m, t.y), Infinity);
    const summit = shape.tiles.filter((t) => t.y === minY && !t.slope);
    // Place x near the previous platform. Blocks 12+ tiles wide may run off
    // either side of the map (by up to EDGE tiles) as long as 6+ columns
    // stay on screen; narrower blocks stay fully on screen. Either way a
    // summit tile must be reachable for the rope. Pick the valid position
    // nearest a random target; if none exists, try another shape.
    const EDGE = width >= 12 ? 4 * TILE : 0;
    // the last block's summit also holds the exit portal, clear of its climb
    const last = i === count - 1;
    const climbable = (cx: number): boolean => summit.some((t) => hangs(c, t, cx) && (!last || portalRoom(summit, t, cx, [...c.ropes, ...c.ladders])));
    // zigzag: hug alternate sides of the map; otherwise near the last block
    const target = layout === 'zigzag'
      ? (i % 2 ? WORLD.w - shape.w - range(rng, 0, 2) * TILE : range(rng, 0, 2) * TILE)
      : prev.x + range(rng, -160, 160);
    // #1643: the shape's top edge must touch no tile already placed, and the
    // masses must not interlock past the sanctioned merge. After 64 shape tries
    // without a clear spot — a purely two-tall shape sunk onto a full-width top
    // can leave none — the guard yields, so placement always terminates.
    const guard = tries <= 64;
    // The block's top stays SKY_MARGIN under the world's top, so the exit
    // portal and the sky above it are never cut off (#1694: short floors
    // leave less room up there). Once the guard yields, a floor with no room
    // left places the best spot it can rather than spin on shapes that
    // would never fit.
    const skyFits = minY >= SKY_MARGIN;
    let best: number | null = null;
    let tight: number | null = null;
    for (let cx = -EDGE; cx <= WORLD.w - shape.w + EDGE; cx += TILE) {
      const visible = Math.min(cx + shape.w, WORLD.w) - Math.max(cx, 0);
      if (visible < 6 * TILE || !climbable(cx)
        || (guard && (topsTouch(tops, body, shape, minY, cx) || bodiesClash(cols, shape, cx)))) continue;
      if (!skyFits) {
        if (tight === null || Math.abs(cx - target) < Math.abs(tight - target)) tight = cx;
        continue;
      }
      if (best === null || Math.abs(cx - target) < Math.abs(best - target)) best = cx;
    }
    if (best !== null) return { shape, x: best, minY };
    if (tight !== null && !guard) return { shape, x: tight, minY };
  }
}

/** A block placed over the one below sinks into it (#1464): the two read as
 *  one platform. Every tile of the block below that the new block covers
 *  belongs to the merged mass — mark those inner, so physics, spawn spots and
 *  the minimap read it as one platform (the covering block's own top tiles
 *  are the walkable surface). A climb whose top tile was covered has its top
 *  lifted to the mass's surface over that column, so the player still
 *  dismounts onto a surface; spawn spots the mass swallowed are dropped (the
 *  block above fields its own group on the merged surface). */
function buryAndLift(c: Climb, spawns: Spawn[]): void {
  // the latest block over each tile position
  const lastAt = new Map<string, number>();
  for (const t of c.platforms) if (t.block !== undefined) {
    const k = `${t.x},${t.y}`;
    lastAt.set(k, Math.max(lastAt.get(k) ?? 0, t.block));
  }
  for (const t of c.platforms) {
    if (t.block === undefined || t.inner) continue;
    if ((lastAt.get(`${t.x},${t.y}`) ?? 0) > t.block) t.inner = true;
  }
  // A tile with another mass's tile directly above it is covered too (#1668):
  // a block sunk into the one below over an adjacent column still roofs a
  // summit tile here without sharing its position, and the player cannot stand
  // under it — mark it inner, so the climb whose top it roofs is lifted to the
  // covering mass's surface like any other buried top.
  const at = new Set(c.platforms.map((p) => `${p.x},${p.y}`));
  for (const t of c.platforms) {
    if (t.block === undefined || t.inner) continue;
    if (at.has(`${t.x},${t.y - TILE}`)) t.inner = true;
  }
  // a climb whose top tile is now covered: lift its top to the covering
  // mass's surface over that column — the nearest non-inner, flat tile above
  // the buried top, on the tile grid, where the player dismounts onto a real
  // tile (a flush cover leaves the climb as it is: the covering tile sits at
  // its top already). A column whose mass tops out on a slope takes the climb
  // at the nearest column of that mass whose top is flat: a rope ties off on
  // a slope's edge and reads as spawned on the ramp (#1668).
  const colAt = (x: number, y: number): Platform[] =>
    c.platforms.filter((p) => p.block !== undefined && p.y === y && p.x <= x && x < p.x + TILE);
  const flatTop = (x: number, y: number): number | null => {
    const flat = (yy: number): boolean => {
      const col = colAt(x, yy);
      // a flat top means a non-inner flat tile: an inner flat tile at the row
      // is the body of the mass below a slope top, not a surface to land on
      return col.length > 0 && col.some((p) => !p.inner && !p.slope);
    };
    // walk up through the bodies to the first surface row
    let yy = y;
    while (colAt(x, yy).length && colAt(x, yy).every((p) => p.inner)) yy -= TILE;
    if (flat(yy)) return yy;
    // No flat top at or above the buried top: the covering mass sank deep into
    // the one below and its flat top lies beneath the buried row — walk down
    // through the bodies to the mass's surface over the column (#1668),
    // stopping at the first row that is not all body or at air.
    yy = y + TILE;
    while (colAt(x, yy).length && colAt(x, yy).every((p) => p.inner)) yy += TILE;
    return flat(yy) ? yy : null;
  };
  for (const r of [...c.ropes, ...c.ladders]) {
    if (!c.platforms.some((p) => p.block !== undefined && p.inner && p.x <= r.x && r.x < p.x + TILE && p.y === r.y1)) continue;
    const flat = flatTop(r.x, r.y1);
    if (flat !== null) { r.y1 = flat; continue; }
    // this column's mass tops out on a slope: hang the climb from the nearest
    // column of it whose top is flat
    for (const d of [TILE, -TILE, 2 * TILE, -2 * TILE, 3 * TILE, -3 * TILE]) {
      const shifted = flatTop(r.x + d, r.y1);
      if (shifted !== null) { r.x += d; r.y1 = shifted; break; }
    }
  }
  // (#1668) a climb's foot reaches the top edge of the platform immediately
  // beneath it, settled once every block is placed: a mass placed after the
  // climb is the platform beneath it even when it covers the climb's landing,
  // and a rope still stops its seeded ROPE_GAP short of the surface.
  for (const r of c.ropes) {
    const foot = landingAt(c, r.x, r.y1).y;
    r.y2 = Math.max(r.y1 + TILE, foot - (r.gap ?? 0));
  }
  for (const r of c.ladders) r.y2 = landingAt(c, r.x, r.y1).y;
  for (let i = spawns.length - 1; i >= 0; i--) {
    const sp = spawns[i];
    if (!sp.spots) continue; // the ground zone: no spots of its own
    const spots = sp.spots;
    const kept = spots.filter((s) =>
      !c.platforms.some((t) => t.block === sp.block && t.inner && t.x === s.x - TILE / 2 && t.y === s.y));
    if (!kept.length) { spawns.splice(i, 1); continue; }
    if (kept.length === spots.length) continue;
    sp.spots = kept;
    sp.cap = groupSize(kept.length);
    const xs = kept.map((s) => s.x);
    sp.minX = Math.min(...xs); sp.maxX = Math.max(...xs);
  }
}

/** Hang a rope/ladder from a summit tile of this block, down to the surface
 *  below (a ladder reaches it; a rope stops P.ROPE_GAP short, so you jump to
 *  grab it).
 *  Keep to the tiles `roomy` accepts (when given and any do), and
 *  among those prefer columns that land on a flat tile so the bottom is easy
 *  to catch. Returns the chosen summit tile (the block's "top"). */
function hangClimb(rng: () => number, c: Climb, tops: Platform[], blk: number, roomy?: (t: Platform) => boolean): Platform {
  const landing = (t: Platform) => landingAt(c, t.x + TILE / 2, t.y);
  const spacious = roomy ? tops.filter(roomy) : [];
  const from = spacious.length ? spacious : tops;
  const flatLanding = from.filter((t) => !landing(t).p.slope);
  const top = pick(rng, flatLanding.length ? flatLanding : from);
  // a rope's foot hangs a seeded 0-1 tiles above the surface it reaches, but
  // never shorter than a tile of rope
  const rope = chance(rng, 0.5);
  const gap = intIn(rng, P.ROPE_GAP[0], P.ROPE_GAP[1]);
  const foot = landing(top).y;
  const y2 = rope ? Math.max(top.y + TILE, foot - gap) : foot;
  const climb: Climbable = { x: top.x + TILE / 2, y1: top.y, y2, blk, ...(rope ? { gap } : {}) };
  if (rope) c.ropes.push(climb); else c.ladders.push(climb);
  return top;
}

/** A platform fields one of the floor's enemies, or two of them, never more. */
const zoneTypes = (mrng: () => number, types: readonly string[]): string[] => {
  const pool = [...new Set(types)];
  return pool.length < 2 || mrng() < 0.5 ? [pick(mrng, pool)] : pool.slice(0, 2);
};

/** Most platforms hold a group: 4 enemies on the shortest tops, up to 8 on
 *  the longest, spread over the on-screen flat top tiles (block i). The
 *  enemy types draw from the floor's own enemy stream, mrng. */
function spawnGroup(rng: () => number, mrng: () => number, shape: Shape, top: Platform, i: number, types: readonly string[]): Spawn | null {
  if (!chance(rng, 0.85)) return null;
  const spots = shape.tiles
    .filter((t) => !t.inner && !t.slope && t.x >= 0 && t.x + TILE <= WORLD.w)
    .map((t) => ({ x: t.x + TILE / 2, y: t.y }));
  if (!spots.length) return null;
  const xs = spots.map((s) => s.x);
  return {
    x: Math.round(top.x + top.w / 2), y: top.y, types: zoneTypes(mrng, types), spots,
    cap: groupSize(spots.length), minX: Math.min(...xs), maxX: Math.max(...xs), block: i + 1,
  };
}

/** The ground slab's mob budget: the same width-based count a platform's
 *  group uses (see `groupSize`), capped at the widest layout's ground so the
 *  floor's base doesn't out-field the blocks above it. */
export const GROUND_CAP = 7;
export const groundSize = (): number =>
  Math.min(GROUND_CAP, groupSize(Math.floor((WORLD.w - 48) / TILE)));

/* The continuous ground terrain (#1517): one full-width surface over the
   slab — see groundShape in floorshape.ts. The terrain's own tiles are the
   ground; the slab underneath is the floor's reference ground (its top row
   the terrain's bottom row covers). */

/** The ground surface at a column: the topmost ground platform over it (the
 *  slab or the terrain), or null. */
export function groundTopAt(grounds: Platform[], col: number): Platform | null {
  let best: Platform | null = null;
  for (const p of grounds) if (col >= p.x && col < p.x + p.w && (!best || p.y < best.y)) best = p;
  return best;
}

/** The surface of a flat ground column (#1651): the topmost ground over x,
 *  flat with flat columns at the same level either side of it — room for a
 *  body to stand and patrol on — or null. The rule groundSpawn picks its
 *  spots by, which a boss's summons now spawn on too (#1651). */
export function flatGroundTop(grounds: Platform[], x: number): number | null {
  const top = groundTopAt(grounds, x);
  if (!top || top.slope) return null;
  const l = groundTopAt(grounds, x - TILE), r = groundTopAt(grounds, x + TILE);
  if (!l || !r || l.slope || r.slope || l.y !== top.y || r.y !== top.y) return null;
  return top.y;
}

/** The ground is one zone holding up to `cap` enemies of its one or two
 *  types, between `lo` and `hi` (the whole width, or the stretch the safe
 *  platform leaves free). Its spots read the ground terrain (#1517): a
 *  spot is a column whose ground is flat with flat columns at the same level
 *  either side of it — room for a body to stand and patrol on — so no mob
 *  spawns on a slope or at the lip of raised ground. */
function groundSpawn(ground: Platform, runs: Platform[], types: readonly string[], avoid?: { x: number; w: number }, cap = groundSize()): Spawn {
  const lo = 0, hi = WORLD.w;
  const grounds = [ground, ...runs];
  const spots: { x: number; y: number }[] = [];
  for (let x = lo + 48; x <= hi - 48; x += TILE) {
    if (avoid && x >= avoid.x && x <= avoid.x + avoid.w) continue;
    const y = flatGroundTop(grounds, x);
    if (y !== null) spots.push({ x, y });
  }
  return { x: (lo + hi) / 2, y: ground.y, types: [...new Set(types)].slice(0, 2), spots, cap, minX: lo + 24, maxX: hi - 24 };
}

/** The safe platform: a solid block on the ground against one wall, 2 or 3
 *  tiles high, that you arrive on and that carries the way back down. */
interface SafePlatform { tiles: Platform[]; tops: Platform[]; x: number; w: number }

/** Raise the safe platform against a random wall, rising from a one-tile hop
 *  at its foot up ramps to its flat top. */
function raiseSafePlatform(rng: () => number, ground: Platform): SafePlatform {
  const tall = chance(rng, 0.5), left = chance(rng, 0.5);
  const shape = makeShape(tall ? 'safe3' : 'safe2', 0, ground.y - TILE, 0, left, rng);
  const w = shape.w, x = left ? 0 : WORLD.w - w;
  for (const t of shape.tiles) t.x += x;
  const topY = Math.min(...shape.tiles.map((t) => t.y));
  return { tiles: shape.tiles, tops: shape.tiles.filter((t) => t.y === topY && !t.slope), x, w };
}

/** Where the way back down stands when no spot on the safe platform is
 *  clear: on the ground a tile past the platform's foot, on its side of the
 *  floor, stepping on toward the middle until it clears any climb landing
 *  there (#1245). */
export function groundBackX(safe: { x: number; w: number }, covered: (x: number) => boolean): number {
  const left = safe.x === 0, out = left ? 1 : -1;
  let x = left ? safe.w + TILE + PORTAL_W / 2 : safe.x - TILE - PORTAL_W / 2;
  while (covered(x) && (left ? x < WORLD.w / 2 : x > WORLD.w / 2)) x += out * TILE;
  return x;
}

/** The exit portal on the summit's walkable top (`tops`, the highest block's
 *  summit tiles; `top`, the tile its climb ends on), at a random spot along
 *  it (not always the middle) so the top of the climb varies; and the way
 *  back down to the town below, on the safe platform near its wall (or, if a
 *  climb lands everywhere there, on the ground at the far end — on ground
 *  flat across its whole footprint, since the terrain rolls). Neither
 *  stands over a rope or ladder, and the exit portal stands fully on the
 *  platform's top (#1408). */
function floorPortals(rng: () => number, place: { path: string; floor: number }, ground: Platform, runs: Platform[], tops: Platform[], top: Platform, climbs: Climbable[], safePlatform: SafePlatform): Portal[] {
  const centre = (t: Platform): number => t.x + t.w / 2;
  const clear = tops.filter((t) => !coversClimb(centre(t), t.y, climbs));
  // the portal stands fully on the platform: on an end tile or a narrow summit
  // it would hang off the platform's end (#1408); the last block is placed with
  // room for it (see placePlatform), so this only degrades on odd floors
  const fits = clear.filter((t) => portalFits(tops, t));
  const landingSpots = fits.length ? fits : clear.length ? clear : [top];
  const landing = landingSpots[Math.floor(rng() * landingSpots.length)];
  const portal: Portal = { x: centre(landing), y: landing.y, w: PORTAL_W, h: PORTAL_H, to: nextPlace(place) };
  // every portal says where it goes; a town portal leads into an area, so it
  // also gives the level of the fields you're stepping into. Between floors of
  // one area the floor number already says how far up you are
  portal.label = isTown(portal.to)
    ? `${placeWithFloor(portal.to)} · ${mobLevel(portal.to)}+`
    : placeWithFloor(portal.to);
  // The way down: the town below in the layout, the start town of the path
  // this floor lies on — a fixed destination, whichever way you climbed here
  // (#1312). It asks before it sends you; failing a clear spot on the safe
  // platform, it stands on the ground beside its foot.
  const below = pathById(place.path)?.from[0] ?? START_TOWN;
  // Failing a clear spot on the safe platform, the way down stands on the
  // ground beside its foot — on ground flat across the portal's whole
  // footprint, standing on that surface: the terrain rolls (#1517), so
  // raised ground or a slope is not a spot for it.
  const grounds = [ground, ...runs];
  const flatGround = (x: number): number | null => {
    let y: number | null = null;
    for (const dx of [-PORTAL_W / 2 + 4, 0, PORTAL_W / 2 - 4]) {
      const top = groundTopAt(grounds, Math.floor((x + dx) / TILE) * TILE);
      if (!top || top.slope) return null;
      if (y === null) y = top.y; else if (y !== top.y) return null;
    }
    return y;
  };
  let backX = groundBackX(safePlatform, (x) => {
    const y = flatGround(x);
    return y === null || coversClimb(x, y, climbs);
  });
  // The terrain can carry the way down past its flat pocket onto a slope
  // (#1517): walk it back toward the safe platform — the ground is flat
  // across its pocket — until it stands on flat ground again.
  const towardWall = safePlatform.x === 0 ? -1 : 1;
  while (flatGround(backX) === null) backX += towardWall * TILE;
  let backY = flatGround(backX) ?? ground.y;
  // on the safe platform: as near its wall as it stands clear of a climb landing there
  const wall = safePlatform.x === 0 ? 0 : WORLD.w;
  const spots = safePlatform.tops.map((t) => t.x + t.w / 2).filter((x) => x - PORTAL_W / 2 >= 0 && x + PORTAL_W / 2 <= WORLD.w);
  const onSafe = spots.filter((x) => !coversClimb(x, safePlatform.tops[0].y, climbs)).sort((a, b) => Math.abs(a - wall) - Math.abs(b - wall))[0];
  if (onSafe !== undefined) { backX = onSafe; backY = safePlatform.tops[0].y; }
  const back: Portal = { x: backX, y: backY, w: PORTAL_W, h: PORTAL_H, to: { town: below }, down: true, label: placeName({ town: below }) };
  return [portal, back];
}

/** The exit portal stands on the last block's summit beside that block's climb
 *  (#1408). A climb an earlier block hung can be lifted onto this summit by
 *  buryAndLift when the last block is sunk into the one below (#1464), and it
 *  then crowds the portal's spot. The last block fields a climb of its own, so
 *  a lifted climb topping out here is redundant for reaching the summit — drop
 *  the lifted climbs that crowd the portal's room, until the last block's climb
 *  can hang with the portal's room in view: portalRoom then guarantees a spot
 *  the portal fits into and stands clear of every climb, at least a portal
 *  half-width plus a climb's half-width from the climb's column, which keeps
 *  clear whatever the climb's foot does (see floorPortals). Runs before the
 *  last block's own climb is hung (see generateFloor), so that climb is picked
 *  with the portal's room in view too. `hang` is the array the last block's
 *  climb is picked from (its tops), `summit` the block's full walkable top
 *  row — what the portal stands on. */
function freePortalSpot(c: Climb, hang: Platform[], summit: Platform[], lastBlock: number): void {
  if (!hang.length || !summit.length) return;
  const climbs = (): Climbable[] => [...c.ropes, ...c.ladders];
  const room = (): boolean => hang.some((t) => portalRoom(summit, t, 0, climbs()));
  if (room()) return;
  for (;;) {
    // a climb hung for an earlier block (blk < lastBlock) that now tops out on
    // this summit (y1 at the summit row) crowds the portal's spot: drop it —
    // the last block fields a climb of its own, and a lifted climb topping out
    // here is redundant for reaching the summit
    const crowding = climbs().find(
      (r) => r.blk !== undefined && r.blk < lastBlock && r.y1 === summit[0].y);
    if (!crowding) return;
    const at = c.ropes.indexOf(crowding);
    if (at >= 0) c.ropes.splice(at, 1);
    else { const lad = c.ladders.indexOf(crowding); if (lad >= 0) c.ladders.splice(lad, 1); }
    if (room()) return;
  }
}

/**
 * Build a single tile-based floor: a ground slab at the bottom and
 * a layout's platforms (see LAYOUTS) of varying shape/size/thickness scattered up the map, each
 * connected to the next by a rope/ladder that runs from the top surface of the
 * lower platform to the top surface of the upper one. Enemies stand on the
 * ground and on platforms; a portal on the summit leads to the next floor.
 * The stage after every area's 10th floor is a town instead: a designed layout (see townFloor).
 */
export function generateFloor(place: Place): Floor {
  // the room's hour is part of the seed, so each hour's rooms are laid out
  // afresh; it is fixed here, on entering, so the room we join has the same one
  enterHour(placeKey(place));
  const seedId = roomId(placeKey(place), net.channel, net.code);
  // One stream per floor, seeded from the room name (its hour included) so every
  // player in a channel gets the same layout. Everything below draws from it
  // in a fixed order: that order is part of the layout.
  const rng = seeded(hashStr(seedId));
  if (isTown(place) && place.room) return trim(roomFloor({ ...place, room: place.room }));
  if (isTown(place)) return trim(townFloor(place.town, rng, place.ward));
  // Floors are built at their path's size (#1694): a tall floor narrow and
  // long, a wide floor broad and short, square the 40×40 floor.
  const path = pathById(place.path);
  const dims = FLOOR_SIZES[path?.size ?? 'square'];
  WORLD.w = dims.w; // the floor before may have been another size's (#1538, #1694)
  const ground = groundSlab(dims.h);
  const mrng = seeded(hashStr(seedId + '-mobs'));
  const pair = floorMobs(place, mrng);
  const c: Climb = { ground, platforms: [ground], ropes: [], ladders: [] };
  const spawns: Spawn[] = [];
  // The safe platform goes up first, on its own stream so it never changes the
  // rest of the layout's rolls, and the first block sits a step over its top.
  const safePlatform = raiseSafePlatform(seeded(hashStr(seedId + '-safe')), ground);
  // The ground terrain (#1517): one continuous, full-width surface — every
  // change of level a slope — with a flat pocket under the safe platform and
  // the way back down, on its own stream so it never changes the layout's
  // rolls. Its bottom row is the slab's own surface, so the terrain's tiles
  // cover the slab's grass line; the slab stays as the ground the floor
  // stands on (and the ground every system reads by, see ground() in tests).
  const terrain = groundShape(
    WORLD.w / TILE, ground.y, safePlatform.w / TILE + 8, safePlatform.x !== 0,
    seeded(hashStr(seedId + '-ground')),
  );
  for (const t of terrain.tiles) t.ground = true;
  c.platforms.push(...terrain.tiles, ...safePlatform.tiles);
  const layout = pickLayout(seeded(hashStr(seedId + '-layout')), tiltedMix(path, path?.size ?? 'square'));

  let prev: Platform = ground;
  let y = safePlatform.tops[0].y - STEP;
  let summitTop: Platform = ground;
  // the highest block's full walkable top row (not just the tile the climb
  // ends on) — the exit portal picks a spot along it so the climb's finish varies
  let summitTops: Platform[] = [ground];
  // The climb scales with the floor's height (#1694): a tall floor climbs
  // higher, a wide floor a shorter climb.
  const count = climbCount(layout, dims.h);
  for (let i = 0; i < count; i++) {
    const { shape, x, minY } = placePlatform(rng, c, layout, i, y, prev, count);
    shape.tiles.forEach((t) => { t.x += x; t.block = i + 1; c.platforms.push(t); });
    // A block placed over the one below sank into it: merge the two (see
    // buryAndLift) before anything reads the surfaces again.
    if (i > 0) buryAndLift(c, spawns);
    // The walkable summit: flat tiles on the block's highest row (slope tiles
    // share that row's y but their surface is lower). A climb prefers a tile
    // with a flat neighbour beside it, so the top doesn't drop you on the
    // platform's end tile; a one-tile-wide top leaves the one tile as the only
    // choice.
    const beside = (t: Platform): boolean =>
      shape.tiles.some((n) => n !== t && n.y === t.y && !n.slope && !n.inner && Math.abs(n.x - t.x) === TILE);
    // A block sunk whole into the one below has every summit tile covered: it
    // is part of that block's mass, and its climb is redundant — the next
    // block's climb lands beneath the mass anyway. (The fallback is the
    // should-never-happen case of a summit no climb can hang from.)
    const summit = shape.tiles.filter((t) => t.y === minY && !t.slope && !t.inner && t.x >= 0 && t.x + TILE <= WORLD.w);
    // The tiles this block's climb can hang from: flat summit tiles with a
    // flat neighbour beside them (so the top doesn't drop you on the
    // platform's end tile), else any flat tile, else the whole summit.
    const climbTops = (): Platform[] => {
      const flat = shape.tiles.filter((t) => t.y === minY && !t.slope && !t.inner && hangs(c, t, 0));
      const sided = flat.filter(beside);
      return sided.length ? sided : flat.length ? flat : summit;
    };
    let tops = climbTops();
    // A climb lifted onto this summit by buryAndLift can crowd the exit
    // portal's spot; drop the redundant ones before this summit's own climb
    // is chosen, so the climb is picked with the portal's room in view
    // (#1408, see freePortalSpot and floorPortals).
    if (i === count - 1) {
      freePortalSpot(c, tops, summit, i + 1);
      // A dropped lifted climb frees the tile it topped out on: re-read the
      // candidates, so the block's own climb can hang clear of the portal's
      // spot instead of being forced onto a tile that leaves it none.
      tops = climbTops();
    }
    if (tops.length) {
      // the summit's climb leaves room beside it for the exit portal
      const roomy = i === count - 1 ? (t: Platform) => portalRoom(summit, t, 0, [...c.ropes, ...c.ladders]) : undefined;
      const top = hangClimb(rng, c, tops, i + 1, roomy);
      const group = spawnGroup(rng, mrng, shape, top, i, pair);
      if (group) spawns.push(group);
      prev = top;
      summitTop = top;
    } else {
      prev = summit[0] ?? prev;
    }
    summitTops = summit; // this block's walkable summit tiles (the last block's win)
    // The next block sits a fixed gap above this one's summit (not its base),
    // so a tall block doesn't squeeze the gap above it and every gap matches
    // the ground-to-first one — or it is placed as "tall": sunk one or two
    // tiles into the block below, so the two read as one platform (#1464).
    // Stays on the 16px grid.
    //
    // (#1832) Platform overlap is disallowed for now: the "tall" sink is
    // commented out until overlapping masses stop breaking climbs — Sunlit
    // Shore 1's upper level was unreachable from the ground. The handling
    // (#1668) stays for when the sink returns. The chance roll still runs so
    // the seeded streams downstream are unchanged; every block clears the one
    // below by a full step.
    // y = chance(rng, 0.25)
    //   ? minY + TILE * intIn(rng, 1, 2)
    //   : minY - STEP - TILE * intIn(rng, 0, 1);
    chance(rng, 0.25);
    y = minY - STEP - TILE * intIn(rng, 0, 1);
  }
  // No whole-floor re-autotile (#1515 review): each platform autotiles
  // against its own tiles at build time and keeps its own outline, so an
  // overlap is resolved by drawing order alone. Draw back to front — the
  // slab, then the blocks highest-first so a sunken block's lower end sits
  // behind the block below's top edge, then the ground terrain so its
  // surface cuts any block that runs into a raised stretch (#1643), and the
  // safe platform last so anything sunk into it hides behind its top edge: no
  // platform's top edge ever cuts across another platform's body.
  const blocks = c.platforms.splice(1 + terrain.tiles.length + safePlatform.tiles.length);
  const safe = c.platforms.splice(1 + terrain.tiles.length);
  const terrainTiles = c.platforms.splice(1);
  c.platforms.push(...blocks.reverse(), ...terrainTiles, ...safe);
  // the ground's enemies patrol the whole ground, past the safe platform's
  // foot, but never appear on its tiles (#1245); they can't climb onto it
  // (standsOn in mobai.ts), so its height keeps you safe up there
  spawns.push(groundSpawn(ground, terrain.tiles, pair, safePlatform));
  const portals = floorPortals(rng, place, ground, terrain.tiles, summitTops, summitTop, [...c.ropes, ...c.ladders], safePlatform);

  return trim({
    place, platforms: c.platforms, ropes: c.ropes, ladders: c.ladders, spawns, portal: portals[0], portals,
    town: false, w: WORLD.w, h: dims.h, layout, arrive: safePlatform.tops,
  }, dims.h);
}

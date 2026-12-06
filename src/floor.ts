import { AREA_MOB_CAP, MOB_TYPES, WORLD, TILE } from './config';
import { net, roomId } from './net';
import { areaOf, isTown, lastTown, mobLevel, nextPlace, pathById, pathsInto, seamFrom, seamInto, placeKey, placeName, placeWithFloor, type LayoutMix, type Path, type Place } from './world';
import { chance, hashStr, intIn, pick, range, seeded } from './rng';
import { surfaceYAt } from './surface';
import { rollMods } from './floormods';
import { makeShape, SHAPES, type Shape } from './floorshape';
import { GEN_H, groundSlab, trim } from './floorframe';
import { townFloor } from './townfloor';
import { climbBox, overlaps, portalBox } from './overlap';
import type { Climbable, Floor, MobType, Platform, Portal, Spawn } from './types';

/* Floor generation: the enemies a floor fields, its layout, and the seeded
   climb of blocks, ropes and ladders (towns: townfloor.ts; block shapes:
   floorshape.ts; the shared frame and trim: floorframe.ts). */

/** The enemies an area can field (at most AREA_MOB_CAP of them), or the general
 *  pool for areas without one yet. */
export function areaMobs(area: string): MobType[] {
  const own = MOB_TYPES.filter((m) => m.areas?.includes(area));
  return (own.length >= 2 ? own : MOB_TYPES.filter((m) => (!m.areas || m.areas.includes('*'))))
    .slice(0, AREA_MOB_CAP);
}

/** A floor's enemy types: a straddling pair, plus a third on about half of
 *  them. The area's mobs (sorted by level) are walked as overlapping pairs —
 *  mob 1 with 2, then 3 with 4, and so on — spread evenly over the path's
 *  floors, so the pairing climbs as you do. The last pair starts one short of
 *  the top of the pool so it has both of its mobs; the floor's own seed rolls
 *  a third from the rest of the set, which is what keeps a 6-mob area from
 *  showing the same four on every floor. On a border floor — one of the
 *  path's first or last `SPILL_FLOORS`, in an area of at least
 *  `SPILL_MIN_FLOORS` floors — the last type is a neighbour's, so areas lead
 *  into each other (see spillPaths). */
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
  // A border floor's last type is a neighbour's, so areas lead into each other
  // instead of ending at a hard border; the rest of the floor is its own, and
  // it still reads as itself.
  const spill = spillPaths(path, place.floor, floors).filter((m) => !types.includes(m.n));
  if (spill.length) {
    const own = pool.find((m) => m.n === types[types.length - 1])!;
    const near = spill.reduce((a, b) => (Math.abs(b.lvl - own.lvl) < Math.abs(a.lvl - own.lvl) ? b : a));
    types[types.length - 1] = near.n;
  }
  return types;
}

/** How many floors at each end of a path field a neighbour's mob. */
export const SPILL_FLOORS = 1;

/** Stopgap: areas shorter than this field no neighbour's mob at all — at two or
 *  three floors the border spill would cover most or all of the area, and it
 *  reads as a hand-off instead of a place. Revisit once the pacing settles. */
export const SPILL_MIN_FLOORS = 4;

/** The neighbour mobs a border floor spills from, read from the graph so
 *  rerouting the map needs no spillover edits. Below: the path a no-stop seam
 *  leads into (`seamFrom`), or the paths leading into its start town. Above:
 *  the paths whose last floor leads into this one's first (`seamInto`), or the
 *  paths out of its end town. A side with no neighbour — the first path, a dead
 *  end — spills from nothing. Mobs keep their row's level, so the spill fields
 *  the neighbour mob nearest the floor's own strongest: a woods mob on a shore
 *  floor is shore strength. */
function spillPaths(path: Path | undefined, floor: number, floors: number): MobType[] {
  if (!path || floors < SPILL_MIN_FLOORS) return [];
  const below = seamFrom(path) ? [seamFrom(path)!] : pathsInto(path.from[0]);
  const above = seamInto(path);
  const sides = [
    ...(floor <= SPILL_FLOORS ? below : []),
    ...(floor > floors - SPILL_FLOORS ? above : []),
  ];
  const seen = new Map<string, MobType>();
  for (const q of sides) for (const m of areaMobs(q.name)) seen.set(m.n, m);
  return [...seen.values()];
}

/** Enemies in a platform's group, by its walkable tiles: 4 on the
 *  shortest tops (6 tiles or fewer), one more per 2 tiles, up to 8. */
export const groupSize = (tiles: number): number => Math.max(5, Math.min(10, 5 + Math.floor((tiles - 6) / 2)));

/** Floor layouts (each floor rolls one from its own seeded stream, so the
 *  classic layout of a floor doesn't shift):
 *  - stack: 4 wide blocks, each placed near the one below (the classic climb);
 *  - zigzag: 4 blocks that switch sides, a switchback up the screen;
 *  - open: 3 long, low blocks spanning most of the map, with more enemies
 *    roaming the ground. */
export const LAYOUTS = {
  stack:  { weight: 5, count: 4, minW: 12, maxW: 24, shapes: SHAPES },
  zigzag: { weight: 3, count: 4, minW: 14, maxW: 18, shapes: ['flat', 'low', 'ledge', 'hill', 'shelf', 'dip', 'waves', 'ramp', 'brow'] },
  open:   { weight: 2, count: 3, minW: 20, maxW: 24, shapes: ['low', 'flat', 'shelf', 'waves', 'dip', 'hill', 'ramp', 'swell'] },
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

/** The surface a climb hanging at cx from height y lands on: the first
 *  walkable top below it (an earlier, lower block or the ground). */
function landingAt(c: Climb, cx: number, y: number): { p: Platform; y: number } {
  let best: Platform = c.ground, bestY = c.ground.y;
  for (const p of c.platforms) {
    if (p.inner || cx < p.x || cx >= p.x + p.w) continue;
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

/** Whether a portal on tile `a` would cover a climb hanging from tile `b`. */
const portalCovers = (a: Platform, b: Platform): boolean => Math.abs(a.x - b.x) < PORTAL_W / 2 + TILE / 2;

/** Whether the summit tiles `summit` (shifted by dx) leave room for the exit
 *  portal beside a climb hanging from tile `t`: some on-screen one it can stand
 *  on without covering the climb. */
const portalRoom = (summit: Platform[], t: Platform, dx = 0): boolean =>
  summit.some((s) => s.x + dx >= 0 && s.x + dx + TILE <= WORLD.w && !portalCovers(s, t));

/** Pick a shape and place it at a reachable x near `prev`, at height `y`
 *  (block i of the layout). */
function placePlatform(rng: () => number, c: Climb, layout: Layout, i: number, y: number, prev: Platform): { shape: Shape; x: number; minY: number } {
  const L = LAYOUTS[layout];
  for (;;) {
    const kind = pick(rng, L.shapes);
    const width = intIn(rng, L.minW, L.maxW); // stack: 12-24 tiles wide (the map is 20)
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
    const last = i === L.count - 1;
    const climbable = (cx: number): boolean => summit.some((t) => hangs(c, t, cx) && (!last || portalRoom(summit, t, cx)));
    // zigzag: hug alternate sides of the map; otherwise near the last block
    const target = layout === 'zigzag'
      ? (i % 2 ? WORLD.w - shape.w - range(rng, 0, 2) * TILE : range(rng, 0, 2) * TILE)
      : prev.x + range(rng, -160, 160);
    let best: number | null = null;
    for (let cx = -EDGE; cx <= WORLD.w - shape.w + EDGE; cx += TILE) {
      const visible = Math.min(cx + shape.w, WORLD.w) - Math.max(cx, 0);
      if (visible < 6 * TILE || !climbable(cx)) continue;
      if (best === null || Math.abs(cx - target) < Math.abs(best - target)) best = cx;
    }
    if (best !== null) return { shape, x: best, minY };
  }
}

/** Hang a rope/ladder from a summit tile of this block, down to the surface
 *  below (one pixel short of it, so its foot reads as lying on the ground).
 *  Keep to the tiles `roomy` accepts (when given and any do), and
 *  among those prefer columns that land on a flat tile so the bottom is easy
 *  to catch. Returns the chosen summit tile (the block's "top"). */
function hangClimb(rng: () => number, c: Climb, tops: Platform[], roomy?: (t: Platform) => boolean): Platform {
  const landing = (t: Platform) => landingAt(c, t.x + TILE / 2, t.y);
  const spacious = roomy ? tops.filter(roomy) : [];
  const from = spacious.length ? spacious : tops;
  const flatLanding = from.filter((t) => !landing(t).p.slope);
  const top = pick(rng, flatLanding.length ? flatLanding : from);
  // a rope's foot sits a pixel above the surface it hangs to, so it reads as
  // lying on the ground rather than sunk into the tile
  const rope = chance(rng, 0.5);
  const climb: Climbable = { x: top.x + TILE / 2, y1: top.y, y2: landing(top).y - (rope ? 1 : 0) };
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

/** The ground slab is one zone holding up to `cap` enemies of its one or two
 *  types, between `lo` and `hi` (the whole width, or the stretch the safe
 *  platform leaves free). */
function groundSpawn(ground: Platform, types: readonly string[], avoid?: { x: number; w: number }, cap = groundSize()): Spawn {
  const lo = 0, hi = WORLD.w;
  const spots: { x: number; y: number }[] = [];
  for (let x = lo + 48; x <= hi - 48; x += TILE) {
    if (!avoid || x < avoid.x || x > avoid.x + avoid.w) spots.push({ x, y: ground.y });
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
 *  climb lands everywhere there, on the ground at the far end). Neither
 *  stands over a rope or ladder. */
function floorPortals(rng: () => number, place: Place, ground: Platform, tops: Platform[], top: Platform, climbs: Climbable[], safePlatform: SafePlatform): Portal[] {
  const centre = (t: Platform): number => t.x + t.w / 2;
  const clear = tops.filter((t) => !coversClimb(centre(t), t.y, climbs));
  // the last block is placed with room for it (see placePlatform)
  const landing = clear.length ? clear[Math.floor(rng() * clear.length)] : top;
  const portal: Portal = { x: centre(landing), y: landing.y, w: PORTAL_W, h: PORTAL_H, to: nextPlace(place) };
  // every portal says where it goes; a town portal leads into an area, so it
  // also gives the level of the fields you're stepping into. Between floors of
  // one area the floor number already says how far up you are
  portal.label = isTown(portal.to)
    ? `${placeWithFloor(portal.to)} · ${mobLevel(portal.to)}+`
    : placeWithFloor(portal.to);
  // it takes you to the town below and asks before it sends you; failing a
  // clear spot on the safe platform, it stands on the ground beside its foot
  let backX = groundBackX(safePlatform, (x) => coversClimb(x, ground.y, climbs)), backY = ground.y;
  // on the safe platform: as near its wall as it stands clear of a climb landing there
  const wall = safePlatform.x === 0 ? 0 : WORLD.w;
  const spots = safePlatform.tops.map((t) => t.x + t.w / 2).filter((x) => x - PORTAL_W / 2 >= 0 && x + PORTAL_W / 2 <= WORLD.w);
  const onSafe = spots.filter((x) => !coversClimb(x, safePlatform.tops[0].y, climbs)).sort((a, b) => Math.abs(a - wall) - Math.abs(b - wall))[0];
  if (onSafe !== undefined) { backX = onSafe; backY = safePlatform.tops[0].y; }
  const back: Portal = { x: backX, y: backY, w: PORTAL_W, h: PORTAL_H, to: { town: lastTown(place) }, down: true, red: true, label: placeName({ town: lastTown(place) }) };
  return [portal, back];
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
  // the room's hour is part of the seed, so each hour's rooms are laid out afresh
  const seedId = roomId(placeKey(place), net.channel, net.code);
  // One stream per floor, seeded from the room name (its hour included) so every
  // player in a channel gets the same layout. Everything below draws from it
  // in a fixed order: that order is part of the layout.
  const rng = seeded(hashStr(seedId));
  if (isTown(place)) return trim(townFloor(place.town, rng));
  const ground = groundSlab();
  const mrng = seeded(hashStr(seedId + '-mobs'));
  const pair = floorMobs(place, mrng);
  const c: Climb = { ground, platforms: [ground], ropes: [], ladders: [] };
  const spawns: Spawn[] = [];
  const layout = pickLayout(seeded(hashStr(seedId + '-layout')), pathById(place.path)?.layouts);

  // The safe platform goes up first, on its own stream so it never changes the
  // rest of the layout's rolls, and the first block sits a step over its top.
  const safePlatform = raiseSafePlatform(seeded(hashStr(seedId + '-safe')), ground);
  c.platforms.push(...safePlatform.tiles);
  let prev: Platform = ground;
  let y = safePlatform.tops[0].y - STEP;
  let summitTop: Platform = ground;
  // the highest block's full walkable top row (not just the tile the climb
  // ends on) — the exit portal picks a spot along it so the climb's finish varies
  let summitTops: Platform[] = [ground];
  const count = LAYOUTS[layout].count;
  for (let i = 0; i < count; i++) {
    const { shape, x, minY } = placePlatform(rng, c, layout, i, y, prev);
    shape.tiles.forEach((t) => { t.x += x; t.block = i + 1; c.platforms.push(t); });
    // The walkable summit: flat tiles on the block's highest row (slope tiles
    // share that row's y but their surface is lower). A climb prefers a tile
    // with a flat neighbour beside it, so the top doesn't drop you on the
    // platform's end tile; a one-tile-wide top leaves the one tile as the only
    // choice.
    const flat = shape.tiles.filter((t) => t.y === minY && !t.slope && hangs(c, t, 0));
    const beside = (t: Platform): boolean =>
      shape.tiles.some((n) => n !== t && n.y === t.y && !n.slope && Math.abs(n.x - t.x) === TILE);
    const sided = flat.filter(beside);
    const tops = sided.length ? sided : flat;
    const summit = shape.tiles.filter((t) => t.y === minY && !t.slope && t.x >= 0 && t.x + TILE <= WORLD.w);
    // the summit's climb leaves room beside it for the exit portal
    const roomy = i === count - 1 ? (t: Platform) => portalRoom(summit, t) : undefined;
    const top = hangClimb(rng, c, tops, roomy);
    const group = spawnGroup(rng, mrng, shape, top, i, pair);
    if (group) spawns.push(group);
    prev = top;
    summitTop = top;
    summitTops = summit; // this block's walkable summit tiles (the last block's win)
    // the next block sits a fixed gap above this one's summit (not its base), so
    // a tall block doesn't squeeze the gap above it and every gap matches the
    // ground-to-first one
    y = minY - STEP - TILE * intIn(rng, 0, 1); // stays on the 16px grid
  }
  // the ground's enemies patrol the whole ground, past the safe platform's
  // foot, but never appear on its tiles (#1245); they can't climb onto it
  // (standsOn in mobai.ts), so its height keeps you safe up there
  spawns.push(groundSpawn(ground, pair, safePlatform));
  const portals = floorPortals(rng, place, ground, summitTops, summitTop, [...c.ropes, ...c.ladders], safePlatform);

  // its own stream, so rolling a modifier never changes the layout
  const mods = rollMods(areaOf(place), seeded(hashStr(seedId + '-mods')));
  return trim({
    place, platforms: c.platforms, ropes: c.ropes, ladders: c.ladders, spawns, portal: portals[0], portals,
    town: false, h: GEN_H, layout, ...(mods.length ? { mods } : {}), arrive: safePlatform.tops,
  });
}

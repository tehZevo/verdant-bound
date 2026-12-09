import { AREA_MOB_CAP, MOB_TYPES, NIGHT_TABLES, P, WORLD, TILE } from './config';
import { isNight } from './daynight';
import { enterHour, net, roomId } from './net';
import { areaOf, isTown, mobLevel, nextPlace, pathById, placeKey, placeName, placeWithFloor, START_TOWN, type LayoutMix, type Place } from './world';
import { chance, hashStr, intIn, pick, range, seeded } from './rng';
import { surfaceYAt } from './surface';
import { rollMods } from './floormods';
import { makeShape, groundRun, SHAPES, type Shape } from './floorshape';
import { GEN_H, groundSlab, trim } from './floorframe';
import { townFloor } from './townfloor';
import { climbBox, overlaps, portalBox } from './overlap';
import type { Climbable, Floor, MobType, Platform, Portal, Spawn } from './types';

/* Floor generation: the enemies a floor fields, its layout, and the seeded
   climb of blocks, ropes and ladders (towns: townfloor.ts; block shapes:
   floorshape.ts; the shared frame and trim: floorframe.ts). */

/** The enemies an area can field (at most AREA_MOB_CAP of them), or the general
 *  pool for areas without one yet. An area with a night table fields that
 *  roster when the clock says night (#1298); a table that does not resolve to
 *  a fieldable pair leaves the area's own roster standing. */
export function areaMobs(area: string): MobType[] {
  const night = isNight() ? NIGHT_TABLES[area] : undefined;
  if (night) {
    const nocturnal = MOB_TYPES.filter((m) => night.includes(m.n));
    if (nocturnal.length >= 2) return nocturnal.slice(0, AREA_MOB_CAP);
  }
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
 *  platform's top (#1408) without covering the climb. */
const portalRoom = (summit: Platform[], t: Platform, dx = 0): boolean => {
  const on = summit.filter((s) => s.x + dx >= 0 && s.x + dx + TILE <= WORLD.w)
    .map((s) => ({ ...s, x: s.x + dx }));
  const cx = t.x + dx;
  return on.some((n) => n.x !== cx && Math.abs(n.x - cx) === TILE)
    && on.some((s) => portalFits(on, s) && Math.abs(s.x - cx) >= PORTAL_W / 2 + TILE / 2);
};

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
 *  below (a ladder reaches it; a rope stops P.ROPE_GAP short, so you jump to
 *  grab it).
 *  Keep to the tiles `roomy` accepts (when given and any do), and
 *  among those prefer columns that land on a flat tile so the bottom is easy
 *  to catch. Returns the chosen summit tile (the block's "top"). */
function hangClimb(rng: () => number, c: Climb, tops: Platform[], roomy?: (t: Platform) => boolean): Platform {
  const landing = (t: Platform) => landingAt(c, t.x + TILE / 2, t.y);
  const spacious = roomy ? tops.filter(roomy) : [];
  const from = spacious.length ? spacious : tops;
  const flatLanding = from.filter((t) => !landing(t).p.slope);
  const top = pick(rng, flatLanding.length ? flatLanding : from);
  // a rope's foot hangs a seeded 0-1 tiles above the surface it reaches, but
  // never shorter than a tile of rope
  const rope = chance(rng, 0.5);
  const foot = landing(top).y;
  const y2 = rope ? Math.max(top.y + TILE, foot - intIn(rng, P.ROPE_GAP[0], P.ROPE_GAP[1])) : foot;
  const climb: Climbable = { x: top.x + TILE / 2, y1: top.y, y2 };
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

/* The varied ground line (#1077): the slab keeps its full width under it,
   and a run of flat stretches and slopes covers its middle. The outermost
   columns at each wall stay flat slab — the safe platform's footprint
   reaches nine tiles in — and the run's ends are one-tile steps. */
const GROUND_EDGE = 9 * TILE;

/** The ground surface at a column: the topmost ground platform over it (the
 *  slab or a stretch of the varied ground run), or null. */
function groundTopAt(grounds: Platform[], col: number): Platform | null {
  let best: Platform | null = null;
  for (const p of grounds) if (col >= p.x && col < p.x + p.w && (!best || p.y < best.y)) best = p;
  return best;
}

/** The ground is one zone holding up to `cap` enemies of its one or two
 *  types, between `lo` and `hi` (the whole width, or the stretch the safe
 *  platform leaves free). Its spots read the varied ground line (#1077): a
 *  spot is a column whose ground is flat with flat columns at the same level
 *  either side of it — room for a body to stand and patrol on — so no mob
 *  spawns on a slope or at the lip of a raised stretch. */
function groundSpawn(ground: Platform, runs: Platform[], types: readonly string[], avoid?: { x: number; w: number }, cap = groundSize()): Spawn {
  const lo = 0, hi = WORLD.w;
  const grounds = [ground, ...runs];
  const spots: { x: number; y: number }[] = [];
  for (let x = lo + 48; x <= hi - 48; x += TILE) {
    if (avoid && x >= avoid.x && x <= avoid.x + avoid.w) continue;
    const top = groundTopAt(grounds, x);
    if (!top || top.slope) continue;
    const l = groundTopAt(grounds, x - TILE), r = groundTopAt(grounds, x + TILE);
    if (!l || !r || l.slope || r.slope || l.y !== top.y || r.y !== top.y) continue;
    spots.push({ x, y: top.y });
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
 *  flat across its whole footprint, since the ground line varies). Neither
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
  // footprint, standing on that surface: the ground line varies (#1077), so
  // a raised stretch or a slope is not a spot for it.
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
  let backY = flatGround(backX) ?? ground.y;
  // on the safe platform: as near its wall as it stands clear of a climb landing there
  const wall = safePlatform.x === 0 ? 0 : WORLD.w;
  const spots = safePlatform.tops.map((t) => t.x + t.w / 2).filter((x) => x - PORTAL_W / 2 >= 0 && x + PORTAL_W / 2 <= WORLD.w);
  const onSafe = spots.filter((x) => !coversClimb(x, safePlatform.tops[0].y, climbs)).sort((a, b) => Math.abs(a - wall) - Math.abs(b - wall))[0];
  if (onSafe !== undefined) { backX = onSafe; backY = safePlatform.tops[0].y; }
  const back: Portal = { x: backX, y: backY, w: PORTAL_W, h: PORTAL_H, to: { town: below }, down: true, label: placeName({ town: below }) };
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
  // the room's hour is part of the seed, so each hour's rooms are laid out
  // afresh; it is fixed here, on entering, so the room we join has the same one
  enterHour(placeKey(place));
  const seedId = roomId(placeKey(place), net.channel, net.code);
  // One stream per floor, seeded from the room name (its hour included) so every
  // player in a channel gets the same layout. Everything below draws from it
  // in a fixed order: that order is part of the layout.
  const rng = seeded(hashStr(seedId));
  if (isTown(place)) return trim(townFloor(place.town, rng, place.ward));
  const ground = groundSlab();
  const mrng = seeded(hashStr(seedId + '-mobs'));
  const pair = floorMobs(place, mrng);
  const c: Climb = { ground, platforms: [ground], ropes: [], ladders: [] };
  const spawns: Spawn[] = [];
  // The ground line varies from floor to floor (#1077): a run of flat
  // stretches and slopes over the slab's middle, on its own stream so it
  // never changes the layout's rolls. The walls stay flat slab for the safe
  // platform and arrivals.
  const run = groundRun(GROUND_EDGE, (WORLD.w - 2 * GROUND_EDGE) / TILE, ground.y - TILE, seeded(hashStr(seedId + '-ground')));
  for (const t of run.tiles) t.ground = true;
  c.platforms.push(...run.tiles);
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
  spawns.push(groundSpawn(ground, run.tiles, pair, safePlatform));
  const portals = floorPortals(rng, place, ground, run.tiles, summitTops, summitTop, [...c.ropes, ...c.ladders], safePlatform);

  // its own stream, so rolling a modifier never changes the layout
  const mods = rollMods(areaOf(place), seeded(hashStr(seedId + '-mods')));
  return trim({
    place, platforms: c.platforms, ropes: c.ropes, ladders: c.ladders, spawns, portal: portals[0], portals,
    town: false, h: GEN_H, layout, ...(mods.length ? { mods } : {}), arrive: safePlatform.tops,
  });
}

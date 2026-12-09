import { NPC_R } from './economy';
import { WORLD, TILE } from './config';
import { pathsFrom, pathsInto, placeName, sageJob, townById, townIndex, type Place } from './world';
import { sageName } from './npcart';
import type { Rng } from './rng';
import { makeShape } from './floorshape';
import { GEN_H, groundSlab } from './floorframe';
import type { Climbable, Decor, DecorKind, Floor, Npc, Platform, Portal } from './types';

/* Towns: the designed (not random) floors between each area's climbs. */

/** Town layouts, picked by the town's index in TOWNS (so each town is always the same): see townFloor. */
export const TOWN_PLANS = ['plaza', 'loft', 'market', 'terrace', 'rest'] as const;
/** A castle town's wards each have their own plan (see buildCastle). */
export type CastlePlan = 'castle-gate' | 'castle-market' | 'castle-keep';
export type TownPlan = typeof TOWN_PLANS[number] | CastlePlan;
/** A town marked as a rest gets the small plan; a town of wards, its ward's
 *  castle plan; the rest cycle by map order. */
export const townPlanFor = (town: string, ward?: string): TownPlan =>
  townById(town).wards ? `castle-${ward ?? 'gate'}` as CastlePlan
  : townById(town).rest ? 'rest' : TOWN_PLANS[townIndex(town) % (TOWN_PLANS.length - 1)];

/**
 * A town (the stop after each area's floors, see world.ts): a designed
 * layout, not random, and no enemies. Ways up stand at the ends of the
 * ground (left and right where the path forks, the left end alone where it
 * doesn't, none at the top of a branch); the way down to the town below
 * stands up on the highest level in a full town, and on the ground where the
 * warp pedestal stands in a rest (the first town has none). Players arrive on
 * the ground in the middle. The layout is one of TOWN_PLANS, by area id:
 *  - plaza: two decks over the ground (a balcony over the west one), the way down on the east one;
 *  - loft: the two decks, plus a loft over the west deck's right side holding the way down;
 *  - market: two stall decks either side, a bridge between them up top;
 *  - terrace: two terraces stepping up to the right, and a ledge off to the right;
 *  - rest: a deck, a terrace and a bridge, and a shopkeeper (see buildRest).
 * Every town has at least two decks just over the ground with its people
 * spread across them, at heights a tile apart. Every level has two or three
 * tiles of headroom under the next one up. Houses,
 * lamps, benches and the like (decor) are drawn behind; they never collide
 * (benches can be sat on: see benchAt in chairs.ts).
 */
/** The pieces a town plan is built from: the ground height `G`, tile size `T`,
 *  and the helpers that place a level, climb, NPC and decoration. */
interface TownKit {
  G: number; T: number;
  level: (col: number, w: number, storey: 1 | 2, lift?: number) => { x: number; top: number; w: number };
  at: (col: number) => number;
  ladder: (col: number, top: number, bottom: number) => void;
  rope: (col: number, top: number, bottom: number) => void;
  npc: (kind: Npc['kind'], x: number, y: number) => void;
  deco: (kind: DecorKind, x: number, y: number, flip?: boolean) => void;
  /** A shaped block from column `col`, the top of its bottom row at `base`
   *  (`width` tiles: more than the profile's columns widens its flats). Its
   *  surface varies by column, so `topAt` gives the one to stand things on. */
  shaped: (col: number, kind: string, base: number, width: number, mirror?: boolean) => { top: number; topAt: (col: number) => number };
  /** A portal on the ground to another of the town's wards (no ward: the main square). */
  gate: (x: number, ward?: string) => void;
}

/** Lay out one town plan's decks, climbs, NPCs and decor, returning where its
 *  way down to the town below sits. */
/** Where a plan puts its way down, and its ways up if not along the ground. */
type PlanDoors = { x: number; y: number; ups?: { x: number; y: number }[] };

function buildPlan(plan: TownPlan, k: TownKit): PlanDoors {
  if (plan === 'rest') return buildRest(k);
  if (plan.startsWith('castle-')) return buildCastle(plan as CastlePlan, k);
  const { G, T, level, at, ladder, rope, npc, deco } = k;
  if (plan === 'plaza' || plan === 'loft') {
    // two decks over the ground, the east one a tile higher: the west deck
    // (columns 8-15, ladder left, rope right) holds the shop, the east one
    // (columns 21-28) the sage, in the town that has one
    const west = level(8, 8, 1);
    ladder(8, west.top, G); rope(15, west.top, G);
    npc('shop', at(9) + 4, west.top);
    deco('awning', at(9) + 4, west.top); deco('flowers', at(13), west.top);
    // the loft plan's loft goes over the west deck's right side (built second, so it's level 2)
    let loftTop = 0;
    if (plan === 'loft') {
      const loft = level(11, 5, 2);
      ladder(11, loft.top, west.top);
      deco('lamp', at(15) + 4, loft.top);
      loftTop = loft.top;
    }
    const east = level(21, 8, 1, 1);
    ladder(21, east.top, G); rope(28, east.top, G);
    npc('sage', at(22) + 6, east.top);
    deco('flowers', at(26), east.top);
    npc('board', at(5) + T / 2, G); npc('stylist', at(30) - T / 2, G); npc('pets', at(18), G);
    deco('house', at(18) + T / 2, G); deco('lamp', at(6) - T / 2, G); deco('lamp', at(31) + T / 2, G);
    deco('bench', at(24), G); deco('crate', at(12) + 4, G);
    npc('chairs', at(13), west.top);
    if (plan === 'loft') return { x: at(14), y: loftTop };
    // the plaza's own 2nd storey: a balcony over the west deck's left columns,
    // and the way down on the east deck between its ladder and rope
    const balcony = level(8, 5, 2);
    ladder(8, balcony.top, west.top);
    deco('lamp', at(12) - 4, balcony.top); deco('flowers', at(9) + 4, balcony.top);
    return { x: at(24) + T / 2, y: east.top };
  }
  if (plan === 'market') {
    // two stall decks (shop and sage left, the right a tile higher), a bridge
    // between them holding the way down
    const left = level(8, 8, 1), right = level(24, 8, 1, 1), bridge = level(15, 10, 2, 1);
    ladder(8, left.top, G); rope(25, right.top, G);
    ladder(15, bridge.top, left.top); rope(24, bridge.top, right.top);
    npc('shop', at(10) + 4, left.top); npc('sage', at(13), left.top);
    npc('board', at(10) + T / 2, G); npc('stylist', at(30), G); npc('pets', at(27) + 2, right.top);
    deco('awning', at(10) + 4, left.top); deco('awning', at(30) - 4, right.top, true);
    deco('crate', at(13) - 4, left.top); deco('barrel', at(27) + 4, right.top);
    deco('lamp', at(17) + 4, bridge.top); deco('lamp', at(23) - 4, bridge.top);
    npc('chairs', at(22), G);
    deco('well', at(19) + T / 2, G); deco('house', at(10) + 4, left.top); deco('house', at(30) - 4, right.top, true);
    deco('flowers', at(16) - 2, G); deco('flowers', at(26) + 2, G); deco('bench', at(6), G);
    return { x: at(19) + T / 2, y: bridge.top };
  }
  // terraces stepping up to the right: a low one on the left, a high one over
  // its right end, and a ledge a tile higher off to the right
  const low = level(6, 12, 1), high = level(14, 12, 2), ledge = level(27, 5, 1, 1);
  ladder(6, low.top, G); rope(15, high.top, low.top); rope(25, high.top, G); ladder(31, ledge.top, G);
  npc('shop', at(7) + 4, low.top);
  npc('board', at(7) + 4, G); npc('stylist', at(13), G); npc('pets', at(28) + 4, ledge.top); npc('sage', at(18), high.top); // clear of the way down at column 22
  deco('awning', at(7) + 4, low.top); deco('flowers', at(24) - 2, high.top); deco('flowers', at(30), ledge.top);
  deco('well', at(22) + T / 2, high.top); deco('house', at(10), low.top);
  npc('chairs', at(22) + 4, G);
  deco('lamp', at(20), G); deco('bench', at(23) + 4, G); deco('fence', at(30) - 4, G); deco('flowers', at(12) - 4, low.top);
  return { x: at(22), y: high.top };
}


/** The castle town's wards, each a blue portal at either end of the ground
 *  (the left at x 32, the right at x 544, where a town's ways up stand). They
 *  loop: going right runs square, market, keep, square...; going left, back.
 *  - gate (the main square): the quest board and the stylist, the warp
 *    pedestal, a fountain and a knight statue;
 *  - market: the shop and the chair merchant on stall terraces, a humped
 *    bridge of lanterns over them;
 *  - keep: a brick arch over a statue on a two-step dais, ramparts either side
 *    with a lookout on each, a wall walk over it all, pets in the courtyard.
 *  Blocks are 1 or 2 tiles tall, never 3, and stack straight onto one another
 *  as steps and tiers; some are shaped (a ramp, a humped bridge).
 *  None has a way up or down: the town is reached by warp (and the dev menu). */
function buildCastle(plan: CastlePlan, k: TownKit): PlanDoors {
  const { G, T, at, ladder, rope, npc, deco, gate, shaped } = k;
  const WEST = 2 * T, EAST = WORLD.w - 6 * T;
  // the wards loop: each one's east portal leads on to the next, its west one
  // back to the one before (the square, the market, the keep, the square...)
  const LOOP = [undefined, 'market', 'keep'], i = LOOP.indexOf(plan === 'castle-gate' ? undefined : plan.slice(7));
  gate(WEST, LOOP[(i + 2) % 3]); gate(EAST, LOOP[(i + 1) % 3]);
  /** A flat slab 1 or 2 tiles tall, `w` wide from `col`, its top at `top`.
   *  Slabs may sit straight on one another (a stack of steps). */
  const slab = (col: number, w: number, top: number, h: 1 | 2) => shaped(col, h === 1 ? 'step' : 'low', top + (h - 1) * T, w);
  /** The top of a slab `n` tiles over the ground. */
  const up = (n: number): number => G - n * T;
  if (plan === 'castle-gate') {
    // west: two steps up from the square, a long guard deck over them with a
    // lookout stacked on it
    shaped(4, '111' + '2'.repeat(4) + '111', up(1), 10); // cols 4-13: long steps, one block
    const deck = slab(4, 10, up(6), 2), look = slab(5, 4, up(7), 1);
    ladder(13, deck.top, up(1));
    // the middle is the square (the warp pedestal finds its clear ground there);
    // east: a deck ramping down to a hop at its east end (written out, so the
    // slope stays there: cols 23-28 flat, 29-30 the slope, 31 the hop), the
    // house standing straight on it, a long walkway high over it
    const east = shaped(23, '222222D1', up(3), 9), walk = slab(23, 10, up(9), 1);
    ladder(31, east.topAt(31), G); ladder(28, walk.top, east.topAt(28));
    npc('stylist', at(14) + 4, G); npc('board', at(24), east.topAt(24)); npc('sage', at(26) + 4, east.topAt(26));
    deco('banner', at(8), up(2)); deco('flowers', at(11), up(1));
    deco('brazier', at(8) - 2, look.top);
    deco('house', at(25) + 8, east.topAt(25));
    deco('brazier', at(24), walk.top); deco('banner', at(26), walk.top);
    deco('fountain', at(16) + 8, G); deco('hedge', at(5), up(1));
    deco('statue', at(22), G); deco('bench', at(27), G);
    // the gates hold the ground's ends, so the ways up stand up high: out
    // through the walls from the guard deck, up toward the sky from the
    // walkway; the way down stands on the lookout
    return { x: at(6) + 8, y: look.top, ups: [{ x: at(10) + 4, y: deck.top }, { x: at(30) + 6, y: walk.top }] };
  }
  if (plan === 'castle-market') {
    // Room to breathe: the shop's terrace on the west, the chair merchant's on
    // the east, open ground with a well between, and a long bridge over it all
    // that humps in the middle. Profiles written out (no widening), so every
    // piece below stands on a flat column, never a slope.
    // the terraces' steps are 3 columns long, so the houses sit on a level, not a stair
    shaped(4, '111' + '2'.repeat(7) + '111', up(1), 13);  // cols 4-16: top 7-13
    shaped(20, '111' + '2'.repeat(6) + '111', up(1), 12); // cols 20-31: top 23-28
    shaped(9, '111u2222d111', up(6), 18);                 // cols 9-26: flat 9-11, 16-19, 24-26
    ladder(11, up(6), up(2)); rope(26, up(6), up(2));
    npc('shop', at(12) + 4, up(2)); npc('chairs', at(27) + 4, up(2));
    deco('house', at(8) + 4, up(2)); deco('awning', at(12) + 4, up(2)); deco('flowers', at(15), up(1));
    deco('house', at(24) + 4, up(2), true); deco('awning', at(27) + 4, up(2), true); deco('crate', at(30), up(1));
    deco('lamp', at(9), up(6)); deco('banner', at(17) + 8, up(7)); deco('lamp', at(25) - 2, up(6));
    deco('well', at(18), G);
    return { x: 0, y: G };
  }
  // the court: a brick arch and a statue on a two-step dais; ramparts either
  // side, each with a lookout on it; a long wall walk over it all
  const dais = { top: up(2) };
  shaped(12, '111' + '2'.repeat(11) + '111', up(1), 17);
  // a brick arch on the dais, of the floor's own blocks: two pillars (each two
  // 2-tall blocks stacked) under a long lintel, the statue standing beneath it
  for (const c of [16, 23]) { shaped(c, '22', up(3), 2); shaped(c, '22', up(5), 2); }
  shaped(15, '1'.repeat(11), up(7), 11);
  rope(18, up(7), dais.top);
  deco('statue', at(20) + 8, dais.top);
  deco('brazier', at(15), up(7)); deco('brazier', at(25), up(7)); deco('banner', at(20), up(7));
  const lw = slab(4, 7, up(6), 2), rw = slab(29, 7, up(6), 2), lt = slab(5, 4, up(7), 1), rt = slab(31, 4, up(7), 1);
  const walk = slab(4, 32, up(11), 1);
  ladder(10, lw.top, G); ladder(30, rw.top, G); ladder(6, walk.top, lt.top); ladder(33, walk.top, rt.top);
  deco('statue', at(13), up(1)); deco('statue', at(27), up(1));
  deco('brazier', at(15) - 4, dais.top); deco('brazier', at(25) + 4, dais.top);
  deco('banner', at(9) + 2, lw.top); deco('banner', at(29) - 2, rw.top);
  deco('brazier', at(5) + 4, lt.top); deco('brazier', at(34), rt.top);
  for (const c of [11, 15, 25, 29]) deco('banner', at(c), walk.top);
  for (const c of [13, 27]) deco('brazier', at(c), walk.top);
  deco('cypress', at(5) + 8, G); deco('cypress', at(36), G);
  npc('pets', at(7), G); // the royal kennels, in the open under the west rampart
  return { x: 0, y: G };
}

/** A rest: half the art of a town. A deck with a ladder and the shopkeeper, a
 *  terrace to its right, and a bridge between them up top. It keeps two
 *  services, the shop and the quest board: no sage, stylist or chair
 *  merchant. The ways up stand on the ground below, and so does the town's
 *  one way down, on the clear ground where a full town's warp pedestal
 *  would stand (#1310 — the rest has no pedestal, no warp). */
function buildRest(k: TownKit): { x: number; y: number } {
  const { G, T, level, at, ladder, rope, npc, deco } = k;
  const deck = level(7, 8, 1);
  ladder(7, deck.top, G);
  npc('shop', at(11) + 4, deck.top);
  npc('board', at(11), G);
  const terrace = level(21, 8, 1);
  rope(28, terrace.top, G);
  const bridge = level(13, 7, 2);
  ladder(13, bridge.top, deck.top); rope(19, bridge.top, G);
  deco('house', at(10) + T / 2, deck.top); deco('lamp', at(24), terrace.top);
  deco('flowers', at(15) - 2, bridge.top); deco('bench', at(17), G);
  return { x: at(16) + T / 2, y: bridge.top };
}

/** The ground x a town's *i*th way up stands on: the first at the left end of
 *  the ground, the last at the right, any in between stepping back from the
 *  right end. Scales past the two doors the old two-element table allowed. */
const doorX = (i: number): number =>
  (i === 0 ? 2 * TILE : WORLD.w - 6 * TILE) - Math.max(0, i - 1) * 44;

/** The chair merchant keeps shop in every third town, starting from the second. */
export const hasChairs = (town: string): boolean => townIndex(town) % 3 === 1;

/** Columns across the world, and the training dummy's perch against the right wall. */
const COLS = WORLD.w / TILE, PERCH_W = 3;

export function townFloor(town: string, rng: Rng, ward?: string): Floor {
  const ground = groundSlab(), G = ground.y, T = TILE;
  const plan = townPlanFor(town, ward), castle = plan.startsWith('castle-');
  const P = (x: number, y: number, to: Place, label: string): Portal => ({ x, y, w: 40, h: 56, to, label });
  const main = !ward; // a castle town's other wards have no ways up or down
  const platforms: Platform[] = [ground], ladders: Climbable[] = [], ropes: Climbable[] = [];
  let blockId = 0;
  const npcs: Npc[] = [], decor: Decor[] = [];
  /** A level: a 3-tile block `w` tiles wide from column `col`, on storey 1 (over the
   *  ground) or 2 (over storey 1), each with two tiles of headroom under it, or
   *  three when lifted a tile (so the decks' heights vary a little). */
  const level = (col: number, w: number, storey: 1 | 2, lift = 0): { x: number; top: number; w: number } => {
    const sh = makeShape('flat', col * T, G - (3 + (storey - 1) * 5 + lift) * T, w, false, rng), id = ++blockId;
    sh.tiles.forEach((t) => { t.block = id; });
    platforms.push(...sh.tiles);
    return { x: col * T, top: Math.min(...sh.tiles.map((t) => t.y)), w: w * T };
  };
  const at = (col: number): number => col * T + T / 2; // the middle of a column
  const ladder = (col: number, top: number, bottom: number): void => { ladders.push({ x: at(col), y1: top, y2: bottom }); };
  const rope = (col: number, top: number, bottom: number): void => { ropes.push({ x: at(col), y1: top, y2: bottom }); };
  const npc = (kind: Npc['kind'], x: number, y: number): void => {
    if (kind === 'chairs' && !hasChairs(town) && !castle) return;
    const sage = sageJob(town);
    if (kind === 'sage' && !sage) return; // each sage stands only in his own town
    const name = kind === 'sage' ? sageName(sage!)
      : { shop: 'SHOP', stylist: 'STYLIST', board: 'QUESTS', pets: 'PETS', chairs: 'CHAIRS' }[kind];
    npcs.push({ x, y, kind, name });
  };
  const deco = (kind: DecorKind, x: number, y: number, flip = false): void => { decor.push({ x, y, kind, ...(flip ? { flip } : {}) }); };
  const shaped = (col: number, kind: string, base: number, width: number, mirror = false): { top: number; topAt: (c: number) => number } => {
    const sh = makeShape(kind, col * T, base, width, mirror, rng), id = ++blockId;
    sh.tiles.forEach((t) => { t.block = id; });
    platforms.push(...sh.tiles);
    const topAt = (c: number): number => Math.min(...sh.tiles.filter((t) => t.x === c * T).map((t) => t.y));
    return { top: Math.min(...sh.tiles.map((t) => t.y)), topAt };
  };
  const gates: Portal[] = [];
  const gate = (x: number, to?: string): void => {
    const place: Place = to ? { town, ward: to } : { town };
    gates.push({ ...P(x, G, place, placeName(place)), gate: true });
  };
  // The dummy stands on its own low ledge against the right wall (clear of the
  // minimap up in the corner), one tile up a step and a short ladder. It is
  // built after the plans, so its place in the floor's lists is the last, but
  // the warp's clearance check below reads it, so it is described here.
  const block = (kind: string, cols: number, base: number): number => {
    const sh = makeShape(kind, (COLS - cols) * T, base, cols, false, rng), id = ++blockId;
    sh.tiles.forEach((t) => { t.block = id; });
    platforms.push(...sh.tiles);
    return Math.min(...sh.tiles.map((t) => t.y));
  };
  const perchTop = G - 4 * T, stepTop = G - T;
  const dummyLadder: Climbable = { x: at(COLS - 1), y1: perchTop, y2: stepTop };

  // The plan's decks, climbs, NPCs and decor, and where its way down sits.
  const downAt = buildPlan(plan, { G, T, level, at, ladder, rope, npc, deco, gate, shaped });
  // ways up, one per area that starts here, each labelled with where it leads
  // and the level of the enemies on the first floor: along the ground (see
  // doorX), or where the plan puts them (a castle's gates hold its ground).
  // An area entered at a no-stop seam (`next`) is reached by climbing through the
  // area below it, not by a door of its own, so it gets no way up here.
  const ups = (main ? pathsFrom(town) : []).filter((p) => !p.next).map((p, i) => {
    const to: Place = { path: p.id, floor: 1 }, spot = downAt.ups?.[i] ?? { x: doorX(i), y: G };
    return { ...P(spot.x, spot.y, to, placeName(to)), lvl: p.lvl[0] };
  });
  // a way down to the town below, once per distinct town: the two areas of a gap
  // both climb down to the same start town, so a second way down would be a
  // duplicate door (the start town is the bottom of the world: none). A full
  // town's way down stands where the plan puts it, up on the highest level; a
  // rest's stands on the ground instead, on the clear column the pedestal scan
  // below finds (#1310), so its spots are computed after that scan.
  const rest = plan === 'rest';
  const downTowns = [...new Set((main ? pathsInto(town) : []).map((p) => p.from[0]))];
  const downXs = rest ? [] : downTowns.map((_, i) => downAt.x + i * 44);
  // The warp pedestal: a plinth four tiles wide and one high in the middle of
  // the square. You can jump up onto it and stand there, and it is the town's
  // one way to travel town to town (the ways up only lead up: see usePortal).
  // It takes the first four columns the rest of the town leaves clear, so it
  // never stands inside a deck, under a climb, on top of a person, or on the
  // same patch of ground as one of the town's other ways in and out. A rest
  // drops the pedestal and warp (#1310) but runs the same scan, for the clear
  // column its way down then takes.
  const WIDTH = 4;
  /** The warp's trigger reaches this far past the plinth on each side, so
   *  clearance is measured over the wider of the two. */
  const REACH = 10;
  const taken = (col: number): boolean => {
    const lo = col * T - REACH, hi = lo + WIDTH * T + 2 * REACH;
    // Anything standing in the span counts: a deck, a climb that starts on the
    // ground (the ones you drop off), a person (who takes a body's width either
    // side), or another door (a way up by its own width, the way down by the
    // width it wears where it stands).
    const overlaps = (from: number, to: number): boolean => to > lo && from < hi;
    const doorSpans = [...ups.map((p) => [p.x - p.w / 2, p.x + p.w / 2]), ...gates.map((p) => [p.x - p.w / 2, p.x + p.w / 2]), ...downXs.map((x) => [x - 20, x + 20])];
    return platforms.some((p) => p !== ground && p.y < G && overlaps(p.x, p.x + T))
      || [...ladders, ...ropes, dummyLadder].some((c) => c.y2 >= G - T && overlaps(c.x - 17, c.x + 17))
      || npcs.some((n) => overlaps(n.x - NPC_R, n.x + NPC_R))
      || doorSpans.some(([from, to]) => overlaps(from, to));
  };
  const centre = Math.floor(COLS / 2) - (WIDTH >> 1);
  const pedCol = (() => {
    for (let d = 0; d <= COLS; d++)
      for (const c of d ? [centre + d, centre - d] : [centre])
        if (c >= 0 && c + WIDTH <= COLS && !taken(c)) return c;
    return centre;
  })();
  // `plinth` is one tile tall, so its top is a single step up from the ground
  const pedestalTop = G - T, pedestalX = pedCol * T;
  let pedestal: Portal | null = null;
  if (!rest && (!castle || plan === 'castle-gate')) {
    const pedestalShape = makeShape('plinth', pedestalX, pedestalTop, WIDTH, false, rng);
    pedestalShape.tiles.forEach((t) => { t.block = ++blockId; });
    platforms.push(...pedestalShape.tiles);
    pedestal = { ...P(pedestalX + (WIDTH * T) / 2, pedestalTop, { town }, 'Warp'), w: WIDTH * T, warp: true };
  }
  // The way down(s): the full towns' on the plan's own spot up top, the rests'
  // on the ground at the column the scan above cleared. Every way down is
  // drawn in red, the way-back tint (#1313), wherever it stands.
  const down: Portal[] = downTowns.map((id, i) => ({
    ...P(rest ? pedestalX + (WIDTH * T) / 2 + i * 44 : downXs[i], rest ? G : downAt.y, { town: id }, placeName({ town: id })),
    down: true,
  }));
  if (down.length) deco('sign', down[0].x - 30, down[0].y);
  // A way up or down you cannot reach because someone is standing in it is the
  // worst kind of town furniture, and the plans place their people by eye. The
  // way down's spot is the plan's own return value, so this settles it once
  // every portal is known: anyone standing in one steps to the side of it.
  for (const n of npcs)
    for (const p of [...ups, ...gates, ...down, ...(pedestal ? [pedestal] : [])])
      if (n.y === p.y && Math.abs(n.x - p.x) < p.w / 2) n.x = p.x + p.w / 2;
  // the dummy stands on its own low ledge against the right wall (one per
  // town: a castle town's other wards have none)
  const hasDummy = !castle || plan === 'castle-gate';
  if (hasDummy) {
    // the perch profile is three tiles thick and its base is the bottom row's
    // top, so two tiles down for its walkable top to sit at `perchTop` (#1477)
    block('perch', PERCH_W, perchTop + 2 * T); block('step', 1, stepTop);
    ladders.push(dummyLadder);
  }
  return {
    ...(hasDummy ? { dummy: { x: (COLS - PERCH_W) * T + 4, y: perchTop } } : {}),
    place: ward ? { town, ward } : { town }, town: true, h: GEN_H, layout: plan,
    platforms, ladders, ropes, spawns: [],
    portal: ups[0] ?? down[0] ?? gates[0], portals: [...ups, ...gates, ...(pedestal ? [pedestal] : []), ...down],
    npcs, decor,
  };
}

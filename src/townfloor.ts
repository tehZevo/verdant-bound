import { NPC_R } from './economy';
import { FLOOR_W, REST_W, WORLD, TILE } from './config';
import { christmasOn } from './event';
import { eventTowns, pathsFrom, pathsInto, placeName, ROOM_NAMES, SAGE_ROOMS, sageJob, townById, townIndex, type Place, type Room } from './world';
import { DOOR_W } from './roomfloor';
import type { Rng } from './rng';
import { makeShape } from './floorshape';
import { climbBox, decorBox, npcBox, overlaps, portalBox } from './overlap';
import { BACK_DECOR, DECOR_SIZE } from './towndecor';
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
 * layout, not random, and no enemies. Ways up stand at the right end of the
 * ground, stepping back from it where a town has more than one (none at the
 * top of a branch); the way down to the town below stands
 * on the dais where a full town's warp stands — a full town's way back is
 * the warp itself, so it keeps no free-standing way down. Players arrive on
 * the dais (#1547). The layout is one of TOWN_PLANS, by area id:
 *  - plaza: two decks over the ground (a balcony over the west one), the way down on the east one;
 *  - loft: the two decks, plus a loft over the west deck's right side holding the way down;
 *  - market: two stall decks either side, a bridge between them up top;
 *  - terrace: two terraces stepping up to the right, and a ledge off to the right;
 *  - rest: the ground and its shop building (see buildRest); a plain rest
 *    keeps it simpler still — no training ground, its shopkeeper out in the
 *    open and its ways at the edges (#1666; Driftwood too, #1763).
 * Every shopkeeper keeps shop indoors (#1479): the plan stands the shop's
 * building where he stood, a blue portal in its doorway leading in to him
 * (see roomfloor.ts). The event town's Santa (#1580) and every plain rest's
 * shopkeeper (#1666) keep shop out in the open instead.
 * Every town but a rest has at least two decks just over the ground with its
 * people spread across them, at heights a tile apart. Every level has two or
 * three tiles of headroom under the next one up. Houses,
 * lamps, benches and the like (decor) are drawn behind; they never collide
 * (benches can be sat on: see benchAt in chairs.ts).
 */
/** The town folk who stand outdoors (the rest keep buildings: see TownKit.shop,
 *  .sage, .salon — except the event town's Santa and a plain rest's
 *  shopkeeper, #1580, #1666). */
type OutdoorNpc = Exclude<Npc['kind'], 'shop' | 'sage' | 'stylist'>;

/** The pieces a town plan is built from: the ground height `G`, tile size `T`,
 *  and the helpers that place a level, climb, NPC and decoration. */
interface TownKit {
  G: number; T: number;
  level: (col: number, w: number, storey: 1 | 2, lift?: number) => { x: number; top: number; w: number };
  at: (col: number) => number;
  ladder: (col: number, top: number, bottom: number) => void;
  rope: (col: number, top: number, bottom: number) => void;
  npc: (kind: OutdoorNpc, x: number, y: number) => void;
  deco: (kind: DecorKind, x: number, y: number, flip?: boolean) => void;
  /** A shaped block from column `col`, the top of its bottom row at `base`
   *  (`width` tiles: more than the profile's columns widens its flats). Its
   *  surface varies by column, so `topAt` gives the one to stand things on. */
  shaped: (col: number, kind: string, base: number, width: number, mirror?: boolean) => { top: number; topAt: (col: number) => number };
  /** A portal on the ground to another of the town's wards (no ward: the main square). */
  gate: (x: number, ward?: string) => void;
  /** The shop building (#1479): its facade standing at (x, y), the blue
   *  portal in its doorway leading in to the shopkeeper. */
  shop: (x: number, y: number) => void;
  /** The shopkeeper standing out in the open (a plain rest's shop, #1666):
   *  no building; Up beside him opens the shop as it always has. */
  shopkeeper: (x: number, y: number) => void;
  /** The stylist's salon (#1713): its facade at (x, y), its doorway leading
   *  in to the stylist. */
  salon: (x: number, y: number) => void;
  /** The blacksmith's smithy (#1502): the building at (x, y), the
   *  blacksmith standing before it. */
  smithy: (x: number, y: number) => void;
  /** The sage's building (#1480), in the town that has a sage: its facade at
   *  (x, y), its doorway leading in to him. False where the town has none. */
  sage: (x: number, y: number) => boolean;
  /** Santa, the event town's shopkeeper (#1580), standing outdoors with a
   *  Christmas tree beside him. False (and nobody placed) in any other town. */
  santa: (x: number, y: number) => boolean;
  /** A friendly onlooker (Jollyville's Reindeeeers and Snowman, #1580): an
   *  enemy's idle animation standing in the square, not a real mob. */
  friend: (n: string, x: number, y: number) => void;
  /** A plain rest (#1666): a rest that takes the simplest layout — no
   *  training ground, the shopkeeper out in the open, the ways at the
   *  edges. Not the event town (#1580); Driftwood takes it too, its wreck
   *  only shifting the layout east (#1304, #1763). */
  plainRest: boolean;
}

/** Lay out one town plan's decks, climbs, NPCs and decor, returning where its
 *  way down to the town below sits. */
/** Where a plan puts its way down, and its ways up if not along the ground. */
type PlanDoors = { x: number; y: number; ups?: { x: number; y: number }[] };

function buildPlan(plan: TownPlan, k: TownKit): PlanDoors {
  if (plan === 'rest') return buildRest(k);
  if (plan.startsWith('castle-')) return buildCastle(plan as CastlePlan, k);
  const { G, T, level, at, ladder, rope, npc, deco, shop, salon, sage, smithy } = k;
  if (plan === 'plaza' || plan === 'loft') {
    // two decks over the ground, the east one a tile higher: the west deck
    // (columns 6-15, ladder left, rope right) holds the shop, the east one
    // (columns 21-28) the sage, in the town that has one. The shop's door
    // stands at column 13, between the upper ladder's foot (column 10) and the
    // rope, clear of the ends of both climbs.
    // the west deck reaches two columns further left (#1670): the shop's facade
    // keeps its place on the deck's right, and the second storey over the deck's
    // left stands clear of it, its ladder beside the facade, not across it
    const west = level(6, 10, 1);
    ladder(8, west.top, G); rope(15, west.top, G);
    shop(at(13), west.top); deco('flowers', at(10) + 6, west.top);
    // the loft plan's loft goes over the west deck's left side (built second, so it's level 2)
    let loftTop = 0;
    if (plan === 'loft') {
      const loft = level(6, 5, 2);
      ladder(10, loft.top, west.top);
      deco('lamp', at(10) - 4, loft.top);
      loftTop = loft.top;
    }
    const east = level(21, 8, 1, 1);
    ladder(21, east.top, G); rope(28, east.top, G);
    sage(at(24) + 8, east.top); // between the deck's ladder and rope, clear of both
    deco('flowers', at(26), east.top);
    // the stylist's salon stands on the ground between the decks (#1713)
    npc('board', at(5) + T / 2, G); salon(at(18) + T / 2, G); npc('pets', at(30) - T / 2, G);
    deco('lamp', at(6) - T / 2, G); deco('lamp', at(31) + T / 2, G);
    deco('bench', at(22) + 8, G); deco('crate', at(12) + 4, G);
    npc('chairs', at(11) + 4, west.top);
    // the blacksmith keeps his smithy on the ground under the east deck
    // (#1502), clear of its rope; the deck's headroom is the smithy's height
    smithy(at(26), G);
    if (plan === 'loft') return { x: at(8), y: loftTop };
    // the plaza's own 2nd storey: a balcony over the west deck's left columns,
    // and the way down on the east deck between its ladder and rope
    const balcony = level(6, 5, 2);
    // off the ground ladder's column: two ladders stacked in one column read
    // as one long climb (#1520)
    ladder(10, balcony.top, west.top);
    deco('lamp', at(10) - 4, balcony.top); deco('flowers', at(8) + 4, balcony.top);
    // a second way up (Mossgate's) goes right of the first, at the ground's
    // end: stepping back left would put it on the pets keeper
    return { x: at(24) + T / 2, y: east.top, ups: [{ x: doorX(0), y: G }, { x: doorX(0) + 44, y: G }] };
  }
  if (plan === 'market') {
    // two stall decks (the shop left, the sage's building right, a tile
    // higher), a bridge between them holding the way down
    const left = level(8, 8, 1), right = level(24, 8, 1, 1), bridge = level(15, 10, 2, 1);
    ladder(8, left.top, G); rope(25, right.top, G);
    ladder(15, bridge.top, left.top); rope(24, bridge.top, right.top);
    shop(at(10) + 4, left.top);
    npc('board', at(10) + T / 2, G); npc('pets', at(27) + 2, right.top);
    // the sage's building takes the right deck's house, where the town has one
    if (!sage(at(30) - 4, right.top)) { deco('awning', at(30) - 4, right.top, true); deco('house', at(30) - 4, right.top, true); }
    deco('crate', at(13) - 4, left.top); deco('barrel', at(27) + 4, right.top);
    deco('lamp', at(17) + 4, bridge.top); deco('lamp', at(23) - 4, bridge.top);
    npc('chairs', at(22), G);
    smithy(at(27) + 6, G); // under the right deck, between its rope and the well (#1502)
    salon(at(19) + T / 2, G); // under the bridge, tall enough for it (#1713)
    deco('well', at(30), G);
    deco('flowers', at(16) - 2, G); deco('flowers', at(26) + 2, G); deco('bench', at(6), G);
    return { x: at(19) + T / 2, y: bridge.top };
  }
  // terraces stepping up to the right: a low one on the left, a high one over
  // its right end, and a ledge a tile higher off to the right
  const low = level(6, 12, 1), high = level(14, 12, 2), ledge = level(27, 5, 1, 1);
  ladder(6, low.top, G); rope(15, high.top, low.top); rope(25, high.top, G); ladder(31, ledge.top, G);
  shop(at(7) + 4, low.top);
  npc('board', at(7) + 4, G); npc('pets', at(28) + 4, ledge.top); sage(at(18), high.top); // clear of the way down at column 22
  salon(at(20), G); // on the ground under the high terrace, past the low one's end (#1713)
  deco('flowers', at(24) - 2, high.top); deco('flowers', at(30), ledge.top);
  deco('well', at(22) + T / 2, high.top);
  npc('chairs', at(23) + 4, G);
  smithy(at(11) + 8, low.top); // where the low terrace's house stood (#1502)
  deco('lamp', at(26), G); deco('bench', at(28), G); deco('fence', at(30) - 4, G); deco('flowers', at(9), low.top);
  return { x: at(22), y: high.top };
}


/** The castle town's wards, each a blue portal at either end of the ground
 *  (the left at x 32, where players arrive, the right at x 544, where a
 *  town's ways up stand). They
 *  loop: going right runs square, market, keep, square...; going left, back.
 *  - gate (the main square): the quest board, the stylist's salon, the warp
 *    dais and a knight statue;
 *  - market: the shop and the chair merchant on stall terraces, a humped
 *    bridge of lanterns over them;
 *  - keep: a brick arch over a statue on a two-step dais, ramparts either side
 *    with a lookout on each, a wall walk over it all, pets in the courtyard.
 *  Blocks are 1 or 2 tiles tall, never 3, and stack straight onto one another
 *  as steps and tiers; some are shaped (a ramp, a humped bridge).
 *  None has a way up or down: the town is reached by warp (and the dev menu). */
function buildCastle(plan: CastlePlan, k: TownKit): PlanDoors {
  const { G, T, at, ladder, rope, npc, deco, gate, shaped, shop, salon, sage, smithy } = k;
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
    // the middle is the square (the dais finds its clear ground there);
    // east: a deck ramping down to a hop at its east end (written out, so the
    // slope stays there: cols 23-28 flat, 29-30 the slope, 31 the hop), the
    // house standing straight on it, a long walkway high over it
    const east = shaped(23, '222222D1', up(3), 9), walk = slab(23, 10, up(9), 1);
    ladder(31, east.topAt(31), G); ladder(28, walk.top, east.topAt(28));
    // the salon stands at the square's west end, clear of the guard deck's
    // ladder, leaving the dais room east of it (#1713: it took the fountain's place)
    salon(at(16), G); npc('board', at(24), east.topAt(24));
    deco('banner', at(8), up(2)); deco('flowers', at(11), up(1));
    deco('brazier', at(8) - 2, look.top);
    // the sage's building stands on the east deck, clear of the walkway's ladder
    if (!sage(at(26), east.topAt(26))) deco('house', at(25) + 8, east.topAt(25));
    deco('brazier', at(24), walk.top); deco('banner', at(26), walk.top);
    deco('hedge', at(5), up(1));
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
    // the shop's terrace carries the whole 64px facade on its flat (#1670), so
    // its high run reaches two columns further right, and one column further
    // still (#1812) so the bridge's ladder foot lands on it; the ladder tops
    // off on the bridge's flat, a tile above the facade's roof
    shaped(4, '111' + '2'.repeat(10) + '111', up(1), 16); // cols 4-19: top 7-16
    shaped(20, '111' + '2'.repeat(6) + '111', up(1), 12); // cols 20-31: top 23-28
    shaped(9, '111u2222d111', up(7), 18);                 // cols 9-26: flat 9-11, 16-19, 24-26
    ladder(16, up(8), up(2)); rope(26, up(7), up(2));
    shop(at(12) + 4, up(2)); npc('chairs', at(27) + 4, up(2));
    smithy(at(8) + 4, up(2)); // where the west terrace's house stood (#1502)
    deco('flowers', at(17), up(1));
    deco('house', at(24) + 4, up(2), true); deco('awning', at(27) + 4, up(2), true); deco('crate', at(30), up(1));
    deco('lamp', at(18), up(7)); deco('banner', at(17) + 8, up(8)); deco('lamp', at(25) - 2, up(7));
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

/** A rest: a town at its smallest (#1462). The ground, its shop building
 *  standing on it (#1479), and nothing else
 *  to climb — a stop to buy and sit, not a place to tour. The shop is its one
 *  service: no quest board (quests live in the full towns), no sage, stylist
 *  or chair merchant. The ways up stand on the ground below; the town's one
 *  way down stands on the dais, where a full town's warp would (#1310, #1547
 *  — the rest has no warp).
 *  A plain rest keeps it simpler still (#1666): no training ground, the
 *  shopkeeper out in the open where his building stood, the dais and its way
 *  down hard by the left edge and the way up hard by the right. Driftwood
 *  takes the plain-rest layout too, but its dais keeps a warp pedestal like
 *  a full town's (#1763).
 *  An event town is the exception (#1580): a full square, with its services
 *  on the ground — Santa's shop, the pets and chairs merchants — and its
 *  festive folk about: the tree hard by the west border, gifts, and the
 *  Reindeeeers and Snowman standing by as friends. */
function buildRest(k: TownKit): { x: number; y: number; ups?: { x: number; y: number }[] } {
  const { G, T, at, deco, shop, santa, npc, friend, shopkeeper } = k;
  // an event town's shopkeeper stands out in the open (#1580): no building.
  // The merchants are spread along the east half, the gifts stand by them,
  // and the Reindeeeers and Snowman keep the tree's side of the square.
  if (santa(at(12), G)) {
    npc('pets', at(15), G); npc('chairs', at(18), G);
    deco('giftBig', at(16) + 8, G); deco('giftSmall', at(19), G);
    friend('Reindeeeer', at(6), G); friend('Reindeeeer', at(8), G); friend('Snowman', at(11), G); // the snowman beside the tree
  } else if (k.plainRest) {
    // A plain rest (#1666): the shopkeeper out in the open where his
    // building stood; the dais takes the left edge (townFloor places it,
    // with its way down), so the furniture keeps clear of it and of the
    // way up at the right edge.
    shopkeeper(at(11) + 4, G);
    deco('lamp', at(6), G); deco('flowers', at(14) + 4, G); deco('bench', at(13) - 4, G);
    // the way up stands hard by the right edge, a tile of ground left of
    // it, mirroring the dais at the left edge; the portal is 40px wide
    // (P in townFloor), so its centre sits a tile and a half in
    return { x: at(16) + T / 2, y: G, ups: [{ x: WORLD.w - T - 20, y: G }] };
  } else {
    shop(at(11) + 4, G);
    deco('lamp', at(4), G); deco('flowers', at(14) + 4, G); deco('bench', at(16), G);
  }
  return { x: at(16) + T / 2, y: G };
}

/** The ground x a town's *i*th way up stands on: the first at the right end of
 *  the ground, any after it stepping back to the left — players arrive on the
 *  left (#1530). Scales past the two doors the old two-element table allowed. */
const doorX = (i: number): number => WORLD.w - 6 * TILE - i * 44;

/** The chair merchant keeps shop in every third town, starting from the second,
 *  and in every event town (#1580). */
export const hasChairs = (town: string): boolean => townIndex(town) % 3 === 1 || !!townById(town).gate;

/** Driftwood's shipwreck (#1304): the beach it adds on the west (columns),
 *  the stern's and the bow's profiles and the columns they start at (see
 *  makeShape), how many tiles up the crow's nest stands, and the decor's
 *  width (see towndecor.ts paintWreck). */
const WRECK = { cols: 15, stern: '123', sternCol: 2, bow: '1U2U3', bowCol: 7, nest: 7, decorW: 224 };

/** The facade each room's building wears in town. */
const ROOM_FACADES: Record<Room, DecorKind> = { shop: 'shop', hall: 'hall', library: 'library', sanctum: 'sanctum', salon: 'salon' };

/** The training dummy's perch width, against the right wall. */
const PERCH_W = 3;

export function townFloor(town: string, rng: Rng, ward?: string): Floor {
  // A rest is half the width of a full floor (#1538): the world's width is
  // set before anything is laid out, so the ground, the doors, the dais
  // scan and the dummy all read the narrower map.
  const plan = townPlanFor(town, ward), castle = plan.startsWith('castle-');
  // A plain rest (#1666) takes the simplest layout of all: no training
  // ground, the shopkeeper out in the open, the dais and its way down hard
  // by the left edge and the way up hard by the right. Not the event town
  // (its own square, #1580). Driftwood takes it too (#1763): its wreck only
  // shifts the layout east (#1304).
  const plainRest = plan === 'rest' && !townById(town).gate;
  WORLD.w = plan === 'rest' ? REST_W : FLOOR_W;
  const COLS = WORLD.w / TILE;
  const ground = groundSlab(), G = ground.y, T = TILE;
  const P = (x: number, y: number, to: Place, label: string): Portal => ({ x, y, w: 40, h: 56, to, label });
  const main = !ward; // a castle town's other wards have no ways up or down
  // An event town has no training ground (#1580): its ground is all square.
  // Neither does a plain rest (#1666): its ground is all shop.
  const hasDummy = !plainRest && (!castle || plan === 'castle-gate') && !townById(town).gate;
  const platforms: Platform[] = [ground], ladders: Climbable[] = [], ropes: Climbable[] = [];
  let blockId = 0;
  const npcs: Npc[] = [], decor: Decor[] = [], friends: { n: string; x: number; y: number }[] = [];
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
  // the folk who stand outdoors: the shopkeeper and the sages keep their own
  // buildings (see `building`)
  const npc = (kind: OutdoorNpc, x: number, y: number): void => {
    if (kind === 'chairs' && !hasChairs(town) && !castle) return;
    const name = { board: 'QUESTS', pets: 'PETS', chairs: 'CHAIRS', smith: 'BLACKSMITH' }[kind];
    npcs.push({ x, y, kind, name });
  };
  const deco = (kind: DecorKind, x: number, y: number, flip = false): void => { decor.push({ x, y, kind, ...(flip ? { flip } : {}) }); };
  const friend = (n: string, x: number, y: number): void => { friends.push({ n, x, y }); };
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
  /** A building whose doorway leads into one of the town's rooms. */
  const building = (room: Room, x: number, y: number): void => {
    deco(ROOM_FACADES[room], x, y);
    const inside: Place = { town, ...(ward ? { ward } : {}), room };
    gates.push({ ...P(x, y, inside, ROOM_NAMES[room]), w: DOOR_W, gate: true });
  };
  const shop = (x: number, y: number): void => building('shop', x, y);
  const salon = (x: number, y: number): void => building('salon', x, y);
  const smithy = (x: number, y: number): void => { deco('smithy', x, y); npc('smith', x, y); };
  // A plain rest's shopkeeper stands out in the open (#1666): no building,
  // no door — Up beside him opens the shop, as it did before #1479 moved
  // the shopkeepers indoors.
  const shopkeeper = (x: number, y: number): void => { npcs.push({ x, y, kind: 'shop', name: 'SHOP' }); };
  const santa = (x: number, y: number): boolean => {
    if (!townById(town).gate) return false;
    npcs.push({ x, y, kind: 'shop', name: 'SANTA', look: 'santa' });
    deco('xmastree', (COLS / 2) * T, y); // the tree stands in the square's middle, where the dais used to (#1580)
    return true;
  };
  const sage = (x: number, y: number): boolean => {
    const job = sageJob(town);
    if (job) building(SAGE_ROOMS[job], x, y);
    return !!job;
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
  const downAt = buildPlan(plan, { G, T, level, at, ladder, rope, npc, deco, friend, gate, shaped, shop, salon, smithy, sage, santa, shopkeeper, plainRest });
  // ways up, one per area that starts here, each labelled with where it leads
  // and the level of the enemies on the first floor: along the ground (see
  // doorX), or where the plan puts them (a castle's gates hold its ground;
  // a plain rest puts its one way up hard by the right edge, #1666).
  // An area entered at a no-stop seam (`next`) is reached by climbing through the
  // area below it, not by a door of its own, so it gets no way up here.
  const ups: Portal[] = (main ? pathsFrom(town) : []).filter((p) => !p.next).map((p, i) => {
    const to: Place = { path: p.id, floor: 1 }, spot = downAt.ups?.[i] ?? { x: doorX(i), y: G };
    return { ...P(spot.x, spot.y, to, placeName(to)), lvl: p.lvl[0] };
  });
  // while an event runs, its town's portal stands along the ground after the
  // ways up (#1580): a blue pad, like a ward's gate
  // (or the nearest spot left of there that is clear of everyone and
  // everything, buildings and benches included: #1778, it once parked
  // against the smithy; in Mossgate it stands under the west deck)
  if (main && christmasOn()) {
    for (const t of eventTowns(town)) {
      const to: Place = { town: t.id };
      const at = (x: number): Portal => ({ ...P(x, G, to, placeName(to)), gate: true });
      const clear = (q: Portal): boolean =>
        !npcs.some((n) => overlaps(portalBox(q), npcBox(n)))
        && ![...ladders, ...ropes, dummyLadder].some((c) => overlaps(portalBox(q), climbBox(c)))
        && ![...ups, ...gates].some((o) => overlaps(portalBox(q), portalBox(o)))
        && !decor.some((d) => overlaps(portalBox(q), decorBox({ ...d, ...DECOR_SIZE[d.kind] })));
      let x = doorX(ups.length);
      while (x > T && !clear(at(x))) x -= 4;
      ups.push(at(x));
    }
  }
  // a way down to the town below, once per distinct town: the two areas of a gap
  // both climb down to the same start town, so a second way down would be a
  // duplicate door (the start town is the bottom of the world: none). Only
  // rests keep one, on the dais the scan below
  // finds (#1310) — a full town's way back is its warp (#1476), so
  // the plan's spot on the highest level goes unused there.
  const rest = plan === 'rest';
  const eventGate = townById(town).gate;
  const downTowns = eventGate ? [eventGate] // an event town's way back: to its portal's town
    : rest ? [...new Set((main ? pathsInto(town) : []).map((p) => p.from[0]))]
    : [];
  // The dais (#1547): a stone platform four tiles wide and one high in the
  // middle of the square, that the town's warp and its arrivals share. You
  // can jump up onto it; the warp spans it (the town's one way to travel town
  // to town: the ways up only lead up, see usePortal) and players arrive on
  // it (standing in a portal does nothing until you press up). A rest has no
  // warp (#1310) — Driftwood's dais keeps one (#1763) — so a rest's way down
  // stands where the warp would. The dais takes the clear columns nearest the
  // middle that the rest of the town leaves, so it never stands inside a deck, under a
  // climb, on top of a person, or on the same patch of ground as one of the
  // town's other ways in and out.
  /** The warp's trigger reaches this far past the plinth on each side, so
   *  clearance is measured over the wider of the two. */
  const REACH = 10;
  /** Room a player needs standing on the dais: their 24px and a little. */
  const HEADROOM = 28;
  const taken = (col: number, width: number): boolean => {
    const lo = col * T - REACH, hi = lo + width * T + 2 * REACH;
    // Anything fixed in the span counts: a deck too low to stand under on the
    // dais (a player's height and a little: HEADROOM), a climb that starts on the
    // ground (the ones you drop off), a person (who takes a body's width
    // either side), another door (a way up by its own width, the way down
    // by the width it wears where it stands), a piece of standing town
    // furniture by its own width (#1580: the tree once stood where the
    // dais's scan landed — background buildings, which the dais stands in
    // front of, do not count), or a friendly onlooker.
    const overlaps = (from: number, to: number): boolean => to > lo && from < hi;
    const doorSpans = [...ups.map((p) => [p.x - p.w / 2, p.x + p.w / 2]), ...gates.map((p) => [p.x - p.w / 2, p.x + p.w / 2])];
    const climbs = hasDummy ? [...ladders, ...ropes, dummyLadder] : [...ladders, ...ropes];
    return platforms.some((p) => p !== ground && p.y < G && p.y + p.h > G - T - HEADROOM && overlaps(p.x, p.x + T))
      || climbs.some((c) => c.y2 >= G - T && overlaps(c.x - 17, c.x + 17))
      || npcs.some((n) => overlaps(n.x - NPC_R, n.x + NPC_R))
      || decor.some((d) => !BACK_DECOR.has(d.kind) && overlaps(d.x - DECOR_SIZE[d.kind].w / 2, d.x + DECOR_SIZE[d.kind].w / 2))
      || friends.some((f) => overlaps(f.x - 12, f.x + 12))
      || doorSpans.some(([from, to]) => overlaps(from, to));
  };
  /** The clear run nearest the middle that is `width` columns wide, if any. */
  const clearCol = (width: number): number | undefined => {
    const centre = Math.floor(COLS / 2) - (width >> 1);
    for (let d = 0; d <= COLS; d++)
      for (const c of d ? [centre + d, centre - d] : [centre])
        if (c >= 0 && c + width <= COLS && !taken(c, width)) return c;
    return undefined;
  };
  const WIDTH = 4;
  // An event town's dais stands hard by the west border instead — one tile in
  // from the edge — and its tree takes the square's middle in its place
  // (#1580). A plain rest's dais takes the west border too, and its way
  // down with it (#1666) — Driftwood's takes it too, carrying its warp
  // instead (#1763).
  const daisCol = townById(town).gate || plainRest ? 1 : clearCol(WIDTH) ?? Math.floor(COLS / 2) - (WIDTH >> 1);
  // `plinth` is one tile tall, so its top is a single step up from the ground
  const daisTop = G - T, daisX = daisCol * T, warpX = daisX + (WIDTH * T) / 2;
  const hasDais = main || rest;
  let arrive: Platform[] | undefined;
  if (hasDais) {
    const daisShape = makeShape('plinth', daisX, daisTop, WIDTH, false, rng), id = ++blockId;
    // the dais decor draws them: they stay solid, but are not drawn as tiles
    daisShape.tiles.forEach((t) => { t.block = id; t.bare = true; });
    platforms.push(...daisShape.tiles);
    arrive = daisShape.tiles.filter((t) => t.y === daisTop);
    deco('dais', daisX + (WIDTH * T) / 2, G);
  }
  // A rest keeps no warp (#1310) — Driftwood excepted (#1763): its dais
  // carries a pedestal like a full town's, sealed and dark while the run has
  // reached no other town (portalOpen), alive once it has.
  let pedestal: Portal | null = null;
  if ((!rest || townById(town).wreck) && (!castle || plan === 'castle-gate')) {
    pedestal = { ...P(warpX, daisTop, { town }, 'Warp'), w: WIDTH * T, warp: true };
  }
  // The way down(s): only rests keep them (#1476), on the dais where a full
  // town's warp stands. Each is drawn in red, the way-back tint (#1313).
  const down: Portal[] = downTowns.map((id, i) => ({
    ...P(warpX + (i - (downTowns.length - 1) / 2) * 44, daisTop, { town: id }, placeName({ town: id })),
    down: true,
  }));
  if (down.length) deco('sign', daisX - 10, G);
  // Where no clear run is left the dais goes in the middle anyway, and anyone
  // the plan stood there steps off it: to the nearest spot either side that
  // is clear of the dais and the warp's reach, every climb, every door on
  // the ground and everyone else.
  if (hasDais) {
    const lo = daisX - REACH - NPC_R, hi = daisX + WIDTH * T + REACH + NPC_R;
    const climbs = (hasDummy ? [...ladders, ...ropes, dummyLadder] : [...ladders, ...ropes]).filter((c) => c.y2 >= G);
    const clear = (n: Npc, x: number): boolean => x - NPC_R >= 0 && x + NPC_R <= WORLD.w
      && (x <= lo || x >= hi)
      && !climbs.some((c) => c.y2 >= G && Math.abs(c.x - x) < NPC_R + T / 2)
      && ![...ups, ...gates].some((p) => p.y === G && Math.abs(p.x - x) < NPC_R + p.w / 2)
      && !npcs.some((o) => o !== n && o.y === G && Math.abs(o.x - x) < 2 * NPC_R);
    for (const n of npcs) {
      if (n.y !== G || n.x <= lo || n.x >= hi) continue;
      for (let d = 0; d < WORLD.w; d += T / 2) {
        const spot = [lo - d, hi + d].sort((a, b) => Math.abs(a - n.x) - Math.abs(b - n.x)).find((x) => clear(n, x));
        if (spot !== undefined) { n.x = spot; break; }
      }
    }
  }
  // A way up or down you cannot reach because someone is standing in it is the
  // worst kind of town furniture, and the plans place their people by eye. The
  // way down's spot is the plan's own return value, so this settles it once
  // every portal is known: anyone standing in one steps to the side of it.
  for (const n of npcs)
    for (const p of [...ups, ...gates, ...down, ...(pedestal ? [pedestal] : [])])
      if (n.y === p.y && Math.abs(n.x - p.x) < p.w / 2) n.x = p.x + p.w / 2;
  // the dummy stands on its own low ledge against the right wall (one per
  // town: a castle town's other wards have none; an event town and a plain
  // rest have no training ground at all, #1580, #1666 — see hasDummy above)
  if (hasDummy) {
    // the perch profile is three tiles thick and its base is the bottom row's
    // top, so two tiles down for its walkable top to sit at `perchTop` (#1477)
    block('perch', PERCH_W, perchTop + 2 * T); block('step', 1, stepTop);
    ladders.push(dummyLadder);
  }
  // Driftwood's shipwreck (#1304): the town is laid out as any other, then
  // moved east to leave a strip of beach on the west for the wreck, right
  // beside the dais you arrive on (so it is in view from the start).
  const wreck = main && !!townById(town).wreck, sx = wreck ? WRECK.cols * T : 0;
  if (wreck) {
    for (const p of platforms) if (p !== ground) p.x += sx;
    for (const c of [...ladders, ...ropes]) c.x += sx;
    for (const n of npcs) n.x += sx;
    for (const d of decor) d.x += sx;
    for (const f of friends) f.x += sx;
    for (const p of [...ups, ...gates, ...down, ...(pedestal ? [pedestal] : [])]) p.x += sx;
    WORLD.w += sx; ground.w = WORLD.w;
    // the wreck's pieces (see towndecor.ts paintWreck): the stern stepping up
    // a tile at a time, the bow tilted, its deck sloping up from the sand, and
    // the crow's nest a perch over the first two columns with a rope down to
    // the sand. All bare: the wreck decor draws them.
    const bare = (sh: { tiles: Platform[] }): void => {
      const id = ++blockId;
      sh.tiles.forEach((t) => { t.block = id; t.bare = true; });
      platforms.push(...sh.tiles);
    };
    // width 0: each profile as written
    bare(makeShape(WRECK.stern, WRECK.sternCol * T, G - T, 0, false, rng));
    bare(makeShape(WRECK.bow, WRECK.bowCol * T, G - T, 0, false, rng));
    const nestTop = G - WRECK.nest * T;
    bare(makeShape('1', 0, nestTop, 2, false, rng));
    ropes.push({ x: at(0), y1: nestTop, y2: G });
    deco('wreck', WRECK.decorW / 2, G);
  }
  return {
    ...(hasDummy ? { dummy: { x: (COLS - PERCH_W) * T + 4 + sx, y: perchTop } } : {}),
    place: ward ? { town, ward } : { town }, town: true, w: WORLD.w, h: GEN_H, layout: plan,
    platforms, ladders, ropes, spawns: [], ...(arrive ? { arrive } : {}),
    portal: ups[0] ?? down[0] ?? gates[0] ?? pedestal!,
    portals: [...ups, ...gates, ...(pedestal ? [pedestal] : []), ...down],
    npcs, decor, ...(friends.length ? { friends } : {}),
  };
}

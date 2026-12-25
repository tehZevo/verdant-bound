/* ============================================================
   WORLD MAP
   The world is towns joined by paths. A town is a junction: no path owns
   it, and any number of paths may start or end there (the map is a graph;
   today's happens to be a tree). A path is a run of combat floors climbed
   one way, from its start town up to its end town. Each town keeps a
   direct way back down to the start town of every path that ends there.

   Where you are is a Place: a town on its own, or a path and a floor on it
   (from 1). Towns and paths have short fixed ids (lowercase letters) that
   room names, floor seeds, saves and portals use, so a place's id never
   shifts when the map grows.

   Each path declares its own floor count, the level range its enemies
   climb through, its own mix of the shared floor layouts (stack,
   zigzag, open: see LAYOUTS in floor.ts), and its floors' aspect (#1694).
   ============================================================ */

import { BACKDROPS } from './backdrop';
import { christmasOn } from './event';
import type { FloorSize } from './config';

/** A town: its id, its name, and (only where no path leads in) the look it takes. */
export interface Town {
  id: string;
  name: string;
  /** The area it takes its tileset and backdrop from: the path leading into it
   *  unless set (the start town has no path in). Named for what it does — pick
   *  the look — so "area" stays free for a path's identity. */
  look?: string;
  /** A rest: the small stop (a ground slab, a deck, a way up) rather than a
   *  full town with its shop and stylist. See TOWN_PLANS in townfloor.ts. */
  rest?: boolean;
  /** The job this town's sage advances you to (his look and name follow it).
   *  Each sage stands only in his own town: the others have none. */
  sage?: number;
  /** A town of several maps (wards), each its own floor joined by gates. The
   *  town's own id (no ward) is the first, the main square, where you arrive. */
  wards?: readonly { id: string; name: string }[];
  /** A sky of its own (a key of TOWN_SKIES in backdrop.ts), over the look's tiles. */
  sky?: string;
  /** Its decor palette (an index into TOWN_PALS), over the one its place on the map picks. */
  pal?: number;
  /** A climbable shipwreck on a strip of beach west of the town (#1304). */
  wreck?: boolean;
  /** An event town (#1580): off the climb, reached only while its event runs,
   *  through a portal in this town (and back down to it). See event.ts. */
  gate?: string;
  /** A line or two about it, for the MAP page (#1558). */
  desc: string;
}

/** Layout weights for a path's floors (missing layouts never roll). */
export type LayoutMix = Partial<Record<'stack' | 'zigzag' | 'open', number>>;

/** A path: floors climbed from one town up to another. Both ends are lists, so
 *  one area can be entered from two towns and two areas can finish at the same
 *  one — the map is a graph, not a tree. A path's first floor may also follow
 *  the last of another (the seam between two areas with no stop between); that
 *  link is data on the graph, so code that needs a border finds it without a
 *  per-border table. */
export interface Path {
  id: string;
  /** Its area name ("Whispering Woods"): the tileset, enemies and status effects. */
  name: string;
  /** The towns it climbs up from (its way down in each). */
  from: string[];
  /** The towns it ends at. */
  to: string[];
  floors: number;
  /** Enemy level on its first floor and its last, spread evenly between. */
  lvl: [number, number];
  layouts: LayoutMix;
  /** The aspect its floors are built at (#1694): tall, wide, or square (the
   *  default — today's 40×40 floor). See FLOOR_SIZES in config.ts. */
  size?: FloorSize;
  /** The path whose last floor leads into this one's first, at a seam with no
   *  stop between the two areas (see `next`). */
  next?: string;
  /** Cold areas have icy ground on every floor. */
  icy?: boolean;
  /** Not open yet (#1023): no town's portal leads in, while the road it
   *  belongs to still has areas missing. */
  hidden?: boolean;
  /** A line or two about it, for the MAP page (#1558). */
  desc: string;
}

/** A room inside a town (#1479): its own small floor, entered through a
 *  building's doorway portal. The shop, and each sage's own hall (#1480). */
export type Room = 'shop' | 'hall' | 'library' | 'sanctum' | 'salon';
export type Place = { town: string; ward?: string; room?: Room } | { path: string; floor: number };

// Towns in map order (left branches first): the order picks each town's
// layout and palette (see townPlanFor, townPal).
export const TOWNS: readonly Town[] = [
  // the start: a beach whose way up is the Shore, toward the port
  { id: 'driftwood', name: 'Driftwood Rest', look: 'Sunlit Shore', rest: true, wreck: true, desc: 'A quiet beach where the climb begins, a shipwreck half buried in its sand.' },
  { id: 'saltwick', name: 'Saltwick Port', look: 'Harbor', desc: 'A busy harbor town of gulls, fishing nets and salt-stained docks.' },
  { id: 'reedmouth', name: 'Reedmouth Village', sage: 2, desc: 'A riverside village among the reeds, where the first sage trains archers.' },
  { id: 'fernwick', name: 'Bower Hamlet', rest: true, desc: 'A leafy hamlet under the boughs, a rest on the way to the river.' },
  { id: 'mossgate', name: 'Mossgate Village', sage: 3, desc: 'A mossy walled village. Its sage keeps the Archive.' },
  { id: 'sporehollow', name: 'Sporehollow Camp', rest: true, desc: 'A camp pitched among giant mushrooms that glow softly at night.' },
  { id: 'glimmerdeep', name: 'Glimmerdeep Town', rest: true, desc: "A lantern-lit town at the great branch's junction, where miners trade the Tree's crystal." },
  // the hub at the top of the climb, walled safe from the monsters around it.
  // Three wards: the gate square (the town itself), the market and the court.
  { id: 'banneret', name: 'Banneret Keep', look: 'Old Keep', sky: 'Castle Sky', pal: 1, sage: 4, desc: "A walled keep at the crown's fork — the last hold against what leaks down from the spire.", wards: [
    { id: 'market', name: 'Market Row' }, { id: 'keep', name: 'Royal Court' },
  ] },
  // past the keep the climb forks: out through the old walls to a manor town,
  // or up the chapel tower and the sky reef to an abbey
  { id: 'hollowmere', name: 'Hollowmere Town', look: 'Haunted Mansion', desc: 'A misty manor town past the old walls, its windows always lit.' }, // a manor town, past the mansion
  { id: 'bellcourt', name: 'Bellcourt Abbey', desc: 'An abbey above the clouds, its bells heard across the sky.' },
  // the Christmas event's stop (#1580), through a portal in Mossgate in December;
  // last, so the towns before it keep their layouts and palettes
  { id: 'jollyville', name: 'Jollyville', look: 'Jollyville', rest: true, gate: 'mossgate', desc: 'A snowy holiday village, open only in December.' },
  // the second 10-30's rest (#1023), between the Hollow and the Hills; after
  // the event town, so every town before it keeps its layout and palette
  { id: 'thistle', name: 'Thistledown Rest', look: 'Rolling Hills', rest: true, desc: 'A windswept rest where the hollow opens onto the hills, thistles nodding in the breeze.' },
  // the second 30-60's rests (#1023): the toy town at 40 and an inn at 50
  { id: 'toybox', name: 'The Toy Box', look: 'Toy Block Towers', rest: true, desc: 'A little town of brick houses and toy stalls, wound up and ticking.' },
  { id: 'lantern', name: 'Lantern Inn', rest: true, desc: 'A warm inn where the burrows open onto the snow, its lanterns lit all night.' },
];

// The straight 1-60: twelve areas of two to five floors each (the shortest at
// the bottom of the map), one mob family apiece, climbed from one stop to the
// next. The run starts at Driftwood's beach, and the Shore and the Woods each
// end at a town (Saltwick Port, Reedmouth Village). The five internal seams
// (levels 15, 25, 35, 45, 55) have no stop: an area's last floor leads into the
// next area's first (`next`), and the seven towns past the start are the only
// arrivals. A town's ways up are its paths in this order,
// left to right, and a path's tier is its start town's depth + 1. Each path's
// floors run through its area's own mix of the shared layouts (see LAYOUTS in
// floor.ts).
export const PATHS: readonly Path[] = [
  { id: 'shore', name: 'Sunlit Shore', from: ['driftwood'], to: ['saltwick'], floors: 2, lvl: [1, 5], layouts: { stack: 3, open: 2 }, desc: 'Warm sand and shallow surf where crabs scuttle sideways.' },
  { id: 'woods', name: 'Whispering Woods', from: ['saltwick'], to: ['reedmouth'], floors: 2, lvl: [6, 10], layouts: { stack: 5, zigzag: 3, open: 1 }, desc: 'Hushed, shady woods where snails creep along the roots.' },
  { id: 'meadows', name: 'Sunny Meadows', from: ['reedmouth'], to: ['fernwick'], floors: 2, lvl: [11, 15], layouts: { stack: 3, open: 4 }, desc: 'Rolling sunny fields of flowers, hares and buzzing bees.' },
  { id: 'caves', name: 'Echoing Caves', from: ['reedmouth'], to: ['fernwick'], floors: 3, lvl: [16, 20], layouts: { stack: 4, zigzag: 3, open: 1 }, next: 'meadows', desc: 'Dark caves that echo every step. Mind the bats.' },
  { id: 'riverbank', name: 'Misty Riverbank', from: ['fernwick'], to: ['mossgate'], floors: 3, lvl: [21, 25], layouts: { stack: 3, open: 4 }, desc: "A misty river's edge, loud with frogs and playful otters." },
  { id: 'crags', name: 'Craggy Mountains', from: ['fernwick'], to: ['mossgate'], floors: 4, lvl: [26, 30], layouts: { stack: 4, zigzag: 3, open: 1 }, size: 'tall', next: 'riverbank', desc: 'Steep rocky peaks ruled by stubborn goats and rams.' },
  { id: 'grotto', name: 'Mushroom Grotto', from: ['mossgate'], to: ['sporehollow'], floors: 4, lvl: [31, 35], layouts: { stack: 4, zigzag: 3, open: 1 }, size: 'tall', desc: 'A damp grotto of giant toadstools and drifting spores.' },
  { id: 'ruins', name: 'Sunken Ruins', from: ['mossgate'], to: ['sporehollow'], floors: 4, lvl: [36, 40], layouts: { stack: 3, open: 4 }, next: 'grotto', desc: 'The sunken halls of an old kingdom, guarded still.' },
  { id: 'dreamwood', name: 'Dreamwood', from: ['sporehollow'], to: ['glimmerdeep'], floors: 5, lvl: [41, 45], layouts: { stack: 4, zigzag: 2, open: 2 }, desc: 'A twilight wood where moths and fox spirits drift.' },
  { id: 'caverns', name: 'Crystal Caverns', from: ['sporehollow'], to: ['glimmerdeep'], floors: 5, lvl: [46, 50], layouts: { stack: 3, open: 4 }, size: 'wide', next: 'dreamwood', desc: 'Glittering caverns of crystal, home to living stone.' },
  { id: 'tidepools', name: 'Tide Pools', from: ['glimmerdeep'], to: ['banneret'], floors: 5, lvl: [51, 55], layouts: { stack: 2, open: 5 }, size: 'wide', desc: 'Rain pools in the high branches, aglow with jellies drifted up from below.' },
  { id: 'clockwork', name: 'Clockwork Spire', from: ['glimmerdeep'], to: ['banneret'], floors: 5, lvl: [56, 60], layouts: { stack: 4, zigzag: 3, open: 1 }, size: 'wide', next: 'tidepools', desc: "The guild's engine-hall on the great branch — its windups woke, and answer no master." },
  // Banneret Keep's two ways up: the first fork in the climb
  { id: 'oldkeep', name: 'Old Keep', from: ['banneret'], to: ['hollowmere'], floors: 5, lvl: [61, 65], layouts: { stack: 4, zigzag: 3, open: 1 }, size: 'tall', desc: 'The crumbling old keep, still patrolled by armored knights.' },
  { id: 'mansion', name: 'Haunted Mansion', from: ['banneret'], to: ['hollowmere'], floors: 5, lvl: [66, 70], layouts: { stack: 3, zigzag: 2, open: 2 }, size: 'wide', next: 'oldkeep', desc: 'A haunted manor of flickering candles and stitched dolls.' },
  { id: 'chapel', name: 'Chapel Spire', from: ['banneret'], to: ['bellcourt'], floors: 5, lvl: [61, 65], layouts: { stack: 5, zigzag: 3 }, size: 'tall', desc: 'A tall chapel tower where stone gargoyles keep watch.' },
  { id: 'skyreef', name: 'Sky Reef', from: ['banneret'], to: ['bellcourt'], floors: 5, lvl: [66, 70], layouts: { stack: 2, open: 5 }, size: 'tall', next: 'chapel', desc: 'A reef adrift in the sky, where rays glide on the storm.' },
  // Reedmouth's second way up (#1023): a parallel 10-30 through the canopy and
  // the hills, merging with the river road at Mossgate
  { id: 'canopy', name: 'Canopy Climb', from: ['reedmouth'], to: ['thistle'], floors: 2, lvl: [11, 15], layouts: { stack: 5, zigzag: 3 }, size: 'tall', desc: 'A climb through the treetops, where slimes cling to the leaves and vines.' },
  { id: 'heartwood', name: 'Heartwood Hollow', from: ['reedmouth'], to: ['thistle'], floors: 3, lvl: [16, 20], layouts: { stack: 3, zigzag: 3, open: 2 }, next: 'canopy', desc: 'The hollow heart of an old tree, lit by glowing sap and moths.' },
  { id: 'hills', name: 'Rolling Hills', from: ['thistle'], to: ['mossgate'], floors: 3, lvl: [21, 25], layouts: { stack: 2, open: 5 }, size: 'wide', desc: 'Green windswept hills, burrowed through by moles, hedgehogs and badgers.' },
  // Mossgate's second way up (#1023): a parallel 30-60 through the toy towers,
  // the grove, the wastes, the warren, the summit and the undercroft, merging
  // with the branch road at Banneret.
  { id: 'toys', name: 'Toy Block Towers', from: ['mossgate'], to: ['toybox'], floors: 4, lvl: [31, 35], layouts: { stack: 4, zigzag: 3, open: 1 }, size: 'tall', desc: 'Towers of toy blocks, stacked sky-high and patrolled by windups.' },
  { id: 'grove', name: 'Tusker Grove', from: ['mossgate'], to: ['toybox'], floors: 4, lvl: [36, 40], layouts: { stack: 3, zigzag: 2, open: 3 }, next: 'toys', desc: 'An autumn oak thicket, its leaf litter churned up by rooting boars.' }, // #797
  { id: 'wastes', name: 'Ember Wastes', from: ['toybox'], to: ['lantern'], floors: 5, lvl: [41, 45], layouts: { stack: 3, open: 4 }, size: 'wide', desc: 'Scorched wastes of ash and glowing cracks, where fire hounds roam.' },
  { id: 'warren', name: 'Beetle Warren', from: ['toybox'], to: ['lantern'], floors: 5, lvl: [46, 50], layouts: { stack: 4, zigzag: 3, open: 1 }, next: 'wastes', desc: 'Clay burrows under the roots, bored through by beetles and heaped with their eggs.' }, // #798
  { id: 'summit', name: 'Frozen Summit', from: ['lantern'], to: ['banneret'], floors: 5, lvl: [51, 55], layouts: { stack: 4, zigzag: 3, open: 1 }, size: 'tall', icy: true, desc: 'An icy peak swept by snow, home to wolves and yetis.' },
  { id: 'undercroft', name: 'Keep Undercroft', from: ['lantern'], to: ['banneret'], floors: 5, lvl: [56, 60], layouts: { stack: 4, zigzag: 3, open: 1 }, size: 'wide', next: 'summit', desc: 'The damp vaults under Banneret Keep, overrun by rats and an iron-plated hog.' }, // #800
  { id: 'swamp', name: 'Murky Swamp', from: ['thistle'], to: ['mossgate'], floors: 4, lvl: [26, 30], layouts: { stack: 3, open: 4 }, next: 'hills', desc: 'A murky, sucking swamp where poisonous slimes lurk.' },
];

const TOWN_BY_ID = new Map(TOWNS.map((t) => [t.id, t]));
const PATH_BY_ID = new Map(PATHS.map((p) => [p.id, p]));

/** Where a new game starts. */
export const START_TOWN = 'driftwood';
export const START: { town: string } = { town: START_TOWN };

export const townById = (id: string): Town => TOWN_BY_ID.get(id) ?? TOWN_BY_ID.get(START_TOWN)!;
export const pathById = (id: string): Path | undefined => PATH_BY_ID.get(id);
export const isTownId = (id: string): boolean => TOWN_BY_ID.has(id);

/** A town's index in TOWNS (picks its layout and palette). */
export const townIndex = (id: string): number => Math.max(0, TOWNS.findIndex((t) => t.id === id));

/** A path is warpable (reachable from a town's portals) when its area has a
 *  backdrop and isn't hidden. The backdrop-less maps stay in PATHS for the dev menu, which
 *  warps to towns directly, so they remain testable. */
export const isWarpable = (p: Path): boolean => p.name in BACKDROPS && !p.hidden;

/** The paths a town leads up into, left to right (backdrop-less ones hidden). */
export const pathsFrom = (town: string): Path[] => PATHS.filter((p) => p.from.includes(town) && isWarpable(p));
/** The event towns whose portal stands in a town (see Town.gate). */
export const eventTowns = (town: string): Town[] => TOWNS.filter((t) => t.gate === town);
/** The paths that end at a town (each gives it a way back down to the path's start). */
export const pathsInto = (town: string): Path[] => PATHS.filter((p) => p.to.includes(town));

/** The path a seam leads into: the one whose last floor a path's first follows
 *  (`next`), or undefined when the path starts at a town. */
export const seamFrom = (p: Path): Path | undefined => (p.next ? pathById(p.next) : undefined);
/** The paths whose last floor leads into a path's first, at a no-stop seam. */
export const seamInto = (p: Path): Path[] => PATHS.filter((q) => q.next === p.id);

/** Two paths share a town: one's from or to list names a town the other's does. */
const sharesTown = (a: Path, b: Path): boolean =>
  [...a.from, ...a.to].some((t) => b.from.includes(t) || b.to.includes(t));

/** The paths neighbouring a path: those sharing a town with it, and those
 *  meeting it at a no-stop seam (`next` names the path whose last floor leads
 *  into this one's first, so a seam runs in both directions). */
function pathNeighbours(p: Path): Path[] {
  return PATHS.filter((q) => q.id !== p.id && (sharesTown(q, p) || q.next === p.id || p.next === q.id));
}

/** The areas related to a place's own: the areas of the paths that touch its
 *  town — a floor's own path, or a town's ways up and down — and the paths
 *  meeting those at a no-stop seam. Its own area is never among them. */
export function relatedAreas(p: Place): string[] {
  const own = areaOf(p);
  const touching: Path[] = isTown(p)
    ? PATHS.filter((q) => q.from.includes(p.town) || q.to.includes(p.town))
    : [pathById(p.path)].filter((q): q is Path => q !== undefined);
  const out: string[] = [];
  for (const q of touching)
    for (const r of [q, ...pathNeighbours(q)])
      if (r.name !== own && !out.includes(r.name)) out.push(r.name);
  return out;
}

/** The level you reach a town at: the top of the band of the paths that end
 *  there (the start town is Lv.1). */
export const townLevel = (id: string): number => Math.max(1, ...pathsInto(id).map((p) => p.lvl[1]));

/** The job a town's sage advances you to (undefined: the town has no sage). */
export const sageJob = (town: string): number | undefined => townById(town).sage;
/** The town whose sage advances you to a job. */
export const sageTown = (job: number): Town | undefined => TOWNS.find((t) => t.sage === job);

/** The look a town takes its tileset and backdrop from. */
export const townArea = (id: string): string => townById(id).look ?? pathsInto(id)[0]?.name ?? 'Harbor';

/** Steps up from the start to each town (fewest paths climbed). Depth spans
 *  the whole map, including the backdrop-less paths hidden from portals. */
const allPathsFrom = (town: string): Path[] => PATHS.filter((p) => p.from.includes(town));
const DEPTH = new Map<string, number>([[START_TOWN, 0]]);
for (let q = [START_TOWN]; q.length;) {
  const next: string[] = [];
  for (const t of q) for (const p of allPathsFrom(t)) {
    for (const end of p.to) if (!DEPTH.has(end)) { DEPTH.set(end, DEPTH.get(t)! + 1); next.push(end); }
  }
  q = next;
}
// an event town sits a step past the town its portal stands in
for (const t of TOWNS) if (t.gate) DEPTH.set(t.id, (DEPTH.get(t.gate) ?? 0) + 1);
/** How many paths up from the start a town is (the start is 0). */
export const townDepth = (id: string): number => DEPTH.get(id) ?? 0;

/** A place's tier: the tier of the town you climb up from to reach it, the
 *  start town being tier 1. A path's tier is its start town's; a town's is its
 *  own. (Shown in the dev menu's area list.) */
export const placeTier = (p: Place): number => townDepth(lastTown(p)) + 1;

export const isTown = (p: Place): p is { town: string; ward?: string; room?: Room } => 'town' in p;

/** A room inside a town (the shop's interior), if the place is one. */
export const roomOf = (p: Place): Room | undefined => (isTown(p) ? p.room : undefined);

/** The town square or ward a room stands in (a place that is no room: itself). */
export const outside = (p: Place): Place => (isTown(p) && p.room ? (p.ward ? { town: p.town, ward: p.ward } : { town: p.town }) : p);

/** A place's short id, for room names and seeds: "woods-3", or a town's own id
 *  ("banneret~market", and "saltwick@shop" for a room). */
export function placeKey(p: Place): string {
  if (!isTown(p)) return `${p.path}-${p.floor}`;
  const base = p.ward ? `${p.town}~${p.ward}` : p.town;
  return p.room ? `${base}@${p.room}` : base;
}

/** A town ward's name ("Market Row"), if the place is one. */
export const wardName = (p: Place): string | undefined =>
  isTown(p) && p.ward ? townById(p.town).wards?.find((w) => w.id === p.ward)?.name : undefined;

export const samePlace = (a: Place, b: Place): boolean => placeKey(a) === placeKey(b);

/** Read a place back from untrusted data (a save, a dev command): a floor past
 *  the path's length clamps to its last (areas can shorten under a save); null
 *  if it isn't one. */
export function cleanPlace(v: unknown): Place | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (typeof o.town === 'string') {
    if (!isTownId(o.town)) return null;
    // an event town out of season: back to the town its portal stands in
    const gate = townById(o.town).gate;
    if (gate && !christmasOn()) return { town: gate };
    const ward = typeof o.ward === 'string' && townById(o.town).wards?.some((w) => w.id === o.ward) ? o.ward : undefined;
    const room = typeof o.room === 'string' && o.room in ROOM_NAMES ? o.room as Room : undefined;
    return { town: o.town, ...(ward ? { ward } : {}), ...(room ? { room } : {}) };
  }
  const path = typeof o.path === 'string' ? pathById(o.path) : undefined;
  const floor = Number(o.floor);
  return path && Number.isInteger(floor) && floor >= 1 ? { path: path.id, floor: Math.min(floor, path.floors) } : null;
}

/** The area a place is in ("Whispering Woods"): its tileset, enemies and status effects. */
/** The sky a place wears if not its area's: a town's own (see Town.sky). */
export const ownSky = (p: Place): string | undefined => (isTown(p) ? townById(p.town).sky : undefined);

export const areaOf = (p: Place): string => (isTown(p) ? townArea(p.town) : pathById(p.path)?.name ?? 'Harbor');

/** Cold areas have icy ground on every floor; towns never do.
 *  Frozen Summit is the first (#1023). */
export const isIcy = (p: Place): boolean => !isTown(p) && !!pathById(p.path)?.icy;

/** What a room is called, after its town's name ("Saltwick Port Shop"). The
 *  Archive keeps its old `library` key, which saves hold (#1700). */
export const ROOM_NAMES: Record<Room, string> = { shop: 'Shop', hall: 'Training Hall', library: 'Archive', sanctum: 'Storm Sanctum', salon: 'Salon' };
/** The room each sage keeps, by the job he advances you to (#1480). */
export const SAGE_ROOMS: Record<number, Room> = { 2: 'hall', 3: 'library', 4: 'sanctum' };
/** What players call a place: "Whispering Woods 3", or the town's name. */
export const placeName = (p: Place): string => {
  if (!isTown(p)) return areaOf(p);
  const name = wardName(p) ?? townById(p.town).name;
  return p.room ? `${name} ${ROOM_NAMES[p.room]}` : name;
};
/** A place with its floor of the area, for the HUD ("Sunlit Shore 3"); a town is just its name. */
export const placeWithFloor = (p: Place): string => (isTown(p) ? placeName(p) : `${placeName(p)} ${p.floor}`);

/** An area's last floor, where its boss stands. The floor after it is the next
 *  area's first at a no-stop seam, or the path's end town otherwise. */
export const isPathEnd = (p: Place): boolean => !isTown(p) && p.floor === pathById(p.path)?.floors;

/** Where a place's way up leads: the next floor, the path's end town, or
 *  (from a town) the first floor of its leftmost path. A path's last floor at a
 *  no-stop seam leads into the neighbour's first floor instead of the town. */
export function nextPlace(p: Place): Place {
  if (isTown(p)) {
    const up = pathsFrom(p.town)[0];
    return up ? { path: up.id, floor: 1 } : p;
  }
  const path = pathById(p.path)!;
  if (p.floor < path.floors) return { path: path.id, floor: p.floor + 1 };
  // at a no-stop seam the neighbour's first floor follows (`next` points back at
  // us); otherwise the path ends at its town
  const into = seamInto(path)[0];
  return into ? { path: into.id, floor: 1 } : { town: path.to[0] };
}

/** The level of a path floor's enemies: its path's range, spread evenly over
 *  its floors. In a town, the level of the floors just around it. */
export function mobLevel(p: Place): number {
  if (isTown(p)) {
    const gate = townById(p.town).gate;
    if (gate) return mobLevel({ town: gate }); // an event town: its portal's town's
    const up = pathsFrom(p.town)[0], into = pathsInto(p.town)[0];
    return up ? up.lvl[0] : into ? into.lvl[1] : 1;
  }
  const path = pathById(p.path);
  if (!path) return 1;
  const [lo, hi] = path.lvl;
  return path.floors > 1 ? Math.round(lo + (hi - lo) * (p.floor - 1) / (path.floors - 1)) : lo;
}

/** Towns are the save points: a town itself, or the town a path floor started from. */
export const lastTown = (p: Place): string => (isTown(p) ? p.town : pathById(p.path)?.from[0] ?? START_TOWN);

/** Every area name in the world, in map order (each once). */
export const MAP_AREAS: readonly string[] = [...new Set([...TOWNS.map((t) => townArea(t.id)), ...PATHS.map((p) => p.name)])];

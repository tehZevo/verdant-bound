import { BASE_W } from './viewsize';
import { WORLD } from './config';
import { GEN_H, groundSlab } from './floorframe';
import { outside, placeName, sageJob, type Place, type Room } from './world';
import { sageName } from './npcart';
import { ROOM_DECOR_SIZE, STANDABLE } from './roomart';
import type { Decor, DecorKind, Floor, Npc, Platform, Portal, RoomDecorKind } from './types';

/* ============================================================
   ROOMS (#1479, #1480)
   A room is a town's indoor floor, entered through a building's
   doorway portal and left through the exit portal inside, which
   returns you to that doorway. Each is one screen wide, its shell
   (one decor piece) drawing the walls, the exit's doorway and the
   floorboards over the bare ground slab, its furniture standing
   on the floor in front.
   - the shop: an adventurer's general store, one design for every
     town — shelves of potions, a stack of crates, the counter, a
     weapon rack and an armor stand; the shopkeeper stands at the
     counter. The counter, the crates and the shelves' tops are steps
     you can climb (STANDABLE, #1698);
   - each sage's own, escalating with the job he gives: the Training
     Hall (practice dummies with a haybale between them you can stand
     on, a target, a rack of plain bows, straw),
     the Archive (#1700: a mystical vault of tall bookcases, a reading
     desk with an open tome, a case of finer bows, all three steps you
     can climb) and the Storm Sanctum (crystal lightning conduits, an
     armillary sphere, the legendary bow on its plinth);
   - the stylist's salon (#1713): a vanity and its mirror, a salon chair,
     a cart of hair dyes and a shelf of wig heads you can stand on.
   Talking to the person inside opens their window as it always has.
   ============================================================ */

/** The name over a room's keeper, when it isn't a sage (who has his own). */
const KEEPER_NAMES = { shop: 'SHOP', stylist: 'STYLIST' };

/** A room is one screen wide. */
export const ROOM_W = BASE_W;

/** The doorway portal's width: narrower than a way up, so it stays clear of
 *  the climbs beside the building it stands in (see townfloor.ts). */
export const DOOR_W = 24;

/** Where the exit portal stands, by x: on the left, in the shell's doorway. */
const EXIT_X = 24;

/** A room's plan: its shell, the furniture standing on its floor (by x, a
 *  piece mirrored if `flip`), and who keeps it and where they stand. */
interface RoomPlan {
  shell: DecorKind;
  furniture: { kind: RoomDecorKind; x: number; flip?: boolean }[];
  keeper: { kind: 'shop' | 'sage' | 'stylist'; x: number };
}

const ROOMS: Record<Room, RoomPlan> = {
  shop: {
    shell: 'shoproom',
    furniture: [
      { kind: 'shelves', x: 60 }, { kind: 'cratestack', x: 92 }, { kind: 'counter', x: 132 },
      { kind: 'weaponrack', x: 196 }, { kind: 'armorstand', x: 224 },
    ],
    keeper: { kind: 'shop', x: 172 },
  },
  hall: {
    shell: 'hallroom',
    furniture: [
      { kind: 'strawdummy', x: 62 }, { kind: 'haybale', x: 86 }, { kind: 'strawdummy', x: 110, flip: true },
      { kind: 'targetboard', x: 196 }, { kind: 'bowrack', x: 224 },
    ],
    keeper: { kind: 'sage', x: 152 },
  },
  library: {
    shell: 'libraryroom',
    // a stair of steps (#1700): the desk, then the bow case, then the bookcases;
    // it stands left of centre so the sage has the right of the room (#1779)
    furniture: [{ kind: 'bookcase', x: 64 }, { kind: 'bookcase', x: 104, flip: true }, { kind: 'bowcase', x: 138 }, { kind: 'readingdesk', x: 174 }],
    keeper: { kind: 'sage', x: 214 },
  },
  sanctum: {
    shell: 'sanctumroom',
    furniture: [
      { kind: 'conduit', x: 58 }, { kind: 'armillary', x: 96 }, { kind: 'legendcase', x: 190 }, { kind: 'conduit', x: 226, flip: true },
    ],
    keeper: { kind: 'sage', x: 144 },
  },
  salon: {
    shell: 'salonroom',
    furniture: [
      { kind: 'vanity', x: 70 }, { kind: 'salonchair', x: 104 }, { kind: 'dyecart', x: 190 }, { kind: 'wigshelf', x: 222 },
    ],
    keeper: { kind: 'stylist', x: 150 },
  },
};

/** The top of a piece of furniture you can stand on (see STANDABLE), as a
 *  platform the piece's art draws: jump up onto it, or drop down through it
 *  (its own block). None for a piece you can't. */
function furnitureTop(kind: RoomDecorKind, x: number, ground: number, block: number): Platform[] {
  const top = STANDABLE[kind];
  if (!top) return [];
  const h = ROOM_DECOR_SIZE[kind].h - top.y;
  return [{ x: x - top.w / 2, y: ground - h, w: top.w, h, bare: true, block }];
}

/** A room's floor, in the town (or ward) `place` names. */
export function roomFloor(place: Place & { town: string; room: Room }): Floor {
  WORLD.w = ROOM_W;
  const plan = ROOMS[place.room];
  const ground = groundSlab(), G = ground.y;
  ground.bare = true; // the shell draws the floorboards
  const back = outside(place);
  const exit: Portal = { x: EXIT_X, y: G, w: DOOR_W, h: 56, to: back, label: placeName(back), gate: true };
  const { kind, x } = plan.keeper;
  const name = kind === 'sage' ? sageName(sageJob(place.town) ?? 2) : KEEPER_NAMES[kind];
  const npcs: Npc[] = [{ x, y: G, kind, name }];
  const decor: Decor[] = [
    { x: ROOM_W / 2, y: GEN_H, kind: plan.shell },
    ...plan.furniture.map((f) => ({ x: f.x, y: G, kind: f.kind, ...(f.flip ? { flip: true } : {}) })),
  ];
  return {
    place, town: true, w: ROOM_W, h: GEN_H, layout: place.room,
    platforms: [ground, ...plan.furniture.flatMap((f, i) => furnitureTop(f.kind, f.x, G, i + 1))], ladders: [], ropes: [], spawns: [], arrive: [ground],
    portal: exit, portals: [exit], npcs, decor,
  };
}

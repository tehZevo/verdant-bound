import { BASE_W } from './viewsize';
import { WORLD } from './config';
import { GEN_H, groundSlab } from './floorframe';
import { outside, placeName, sageJob, type Place, type Room } from './world';
import { sageName } from './npcart';
import type { Decor, DecorKind, Floor, Npc, Portal } from './types';

/* ============================================================
   ROOMS (#1479, #1480)
   A room is a town's indoor floor, entered through a building's
   doorway portal and left through the exit portal inside, which
   returns you to that doorway. Each is one screen wide, its shell
   (one decor piece) drawing the walls, the exit's doorway and the
   floorboards over the bare ground slab, its furniture standing
   on the floor in front.
   - the shop: an adventurer's general store, one design for every
     town — shelves of potions, the counter, a weapon rack and an
     armor stand; the shopkeeper stands at the counter;
   - each sage's own, escalating with the job he gives: the Training
     Hall (practice dummies, a target, a rack of plain bows, straw),
     the Library (tall bookcases, a reading desk with maps, a case of
     finer bows) and the Storm Sanctum (crystal lightning conduits, an
     armillary sphere, the legendary bow on its plinth).
   Talking to the person inside opens their window as it always has.
   ============================================================ */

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
  furniture: { kind: DecorKind; x: number; flip?: boolean }[];
  keeper: { kind: 'shop' | 'sage'; x: number };
}

const ROOMS: Record<Room, RoomPlan> = {
  shop: {
    shell: 'shoproom',
    furniture: [{ kind: 'shelves', x: 72 }, { kind: 'counter', x: 124 }, { kind: 'weaponrack', x: 196 }, { kind: 'armorstand', x: 224 }],
    keeper: { kind: 'shop', x: 162 },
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
    furniture: [{ kind: 'bookcase', x: 66 }, { kind: 'bookcase', x: 106, flip: true }, { kind: 'readingdesk', x: 192 }, { kind: 'bowcase', x: 226 }],
    keeper: { kind: 'sage', x: 150 },
  },
  sanctum: {
    shell: 'sanctumroom',
    furniture: [
      { kind: 'conduit', x: 58 }, { kind: 'armillary', x: 96 }, { kind: 'legendcase', x: 190 }, { kind: 'conduit', x: 226, flip: true },
    ],
    keeper: { kind: 'sage', x: 144 },
  },
};

/** A room's floor, in the town (or ward) `place` names. */
export function roomFloor(place: Place & { town: string; room: Room }): Floor {
  WORLD.w = ROOM_W;
  const plan = ROOMS[place.room];
  const ground = groundSlab(), G = ground.y;
  ground.bare = true; // the shell draws the floorboards
  const back = outside(place);
  const exit: Portal = { x: EXIT_X, y: G, w: DOOR_W, h: 56, to: back, label: placeName(back), gate: true };
  const { kind, x } = plan.keeper;
  const name = kind === 'sage' ? sageName(sageJob(place.town) ?? 2) : 'SHOP';
  const npcs: Npc[] = [{ x, y: G, kind, name }];
  const decor: Decor[] = [
    { x: ROOM_W / 2, y: GEN_H, kind: plan.shell },
    ...plan.furniture.map((f) => ({ x: f.x, y: G, kind: f.kind, ...(f.flip ? { flip: true } : {}) })),
  ];
  return {
    place, town: true, w: ROOM_W, h: GEN_H, layout: place.room,
    platforms: [ground], ladders: [], ropes: [], spawns: [], arrive: [ground],
    portal: exit, portals: [exit], npcs, decor,
  };
}

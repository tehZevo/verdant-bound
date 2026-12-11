import { BASE_W } from './viewsize';
import { WORLD } from './config';
import { GEN_H, groundSlab } from './floorframe';
import { outside, placeName, type Place } from './world';
import type { Decor, Floor, Npc, Portal } from './types';

/* ============================================================
   ROOMS (#1479)
   A room is a town's indoor floor, entered through a building's
   doorway portal and left through the exit portal inside, which
   returns you to that doorway. The shop is the one room so far:
   an adventurer's general store, one design for every town — a
   warm wood-and-stone room (the `shoproom` decor, which also draws
   the floorboards over the bare ground slab) with shelves of
   potions, the counter, a weapon rack and an armor stand. The
   shopkeeper stands at the counter; talking to him opens the shop
   window as it always has.
   ============================================================ */

/** A room is one screen wide. */
export const ROOM_W = BASE_W;

/** The doorway portal's width: narrower than a way up, so it stays clear of
 *  the climbs beside the shop it stands in (see townfloor.ts). */
export const DOOR_W = 24;

/** Where things stand in the shop, by x: the exit on the left, then the
 *  shelves, the counter with its keeper at the end of it, the weapon rack
 *  and the armor stand. */
const SHOP = { exit: 24, shelves: 72, counter: 124, keeper: 162, rack: 196, armor: 224 };

/** The shop's interior: its own floor in the town (or ward) `place` names. */
export function shopRoom(place: Place): Floor {
  WORLD.w = ROOM_W;
  const ground = groundSlab(), G = ground.y;
  ground.bare = true; // the room's floorboards are drawn by its decor
  const back = outside(place);
  const exit: Portal = { x: SHOP.exit, y: G, w: DOOR_W, h: 56, to: back, label: placeName(back), gate: true };
  const npcs: Npc[] = [{ x: SHOP.keeper, y: G, kind: 'shop', name: 'SHOP' }];
  const decor: Decor[] = [
    { x: ROOM_W / 2, y: GEN_H, kind: 'shoproom' },
    { x: SHOP.shelves, y: G, kind: 'shelves' },
    { x: SHOP.counter, y: G, kind: 'counter' },
    { x: SHOP.rack, y: G, kind: 'weaponrack' },
    { x: SHOP.armor, y: G, kind: 'armorstand' },
  ];
  return {
    place, town: true, w: ROOM_W, h: GEN_H, layout: 'shop',
    platforms: [ground], ladders: [], ropes: [], spawns: [], arrive: [ground],
    portal: exit, portals: [exit], npcs, decor,
  };
}

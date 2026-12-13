import { CHEST, MOB_TYPES, SCROLL_LINES } from './config';
import { closeDropSlots, openDropSlots } from './economy';
import { dropItem, gearDropFor } from './gear';
import { pressed } from './input';
import type { FloorItem } from './inventory';
import { game, player } from './state';
import { sfx } from './audio';
import { mobLevel, placeKey } from './world';
import type { ScrollTier } from './types';

/* ============================================================
   TREASURE CHESTS (#1767)
   Now and then a hunting floor holds a chest, standing on one of its
   platform tops where a mob group could stand. Up beside it opens it:
   it pops open and spills a small pile of gear, scrolls and misc as
   ground drops. A floor that held one holds no other for a while, so
   chests can't be farmed by walking in and out.
   ============================================================ */

/** The floor's chest: its feet's centre, and whether it has been opened. */
export interface Chest { x: number; y: number; open: boolean }

/** The chest on the current floor, or null. */
export let chest: Chest | null = null;

/** When (game.time) each floor last held a chest, by its place key. */
const lastChest = new Map<string, number>();

/** px from the chest's centre you can open it from. */
const REACH = 12;

/** Pick one key off a table of odds that sum to 1. */
function weighted<K extends string>(odds: Partial<Record<K, number>>, r = Math.random()): K {
  const keys = Object.keys(odds) as K[];
  for (const k of keys) {
    r -= odds[k] ?? 0;
    if (r < 0) return k;
  }
  return keys[keys.length - 1];
}

const pickOne = <T>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)];

/** The spots a chest can stand on: the flat top tiles of the floor's
 *  platform groups (the ground slab's zone is left out). */
function chestSpots(): { x: number; y: number }[] {
  return game.floor.spawns.filter((s) => s.block !== undefined).flatMap((s) => s.spots ?? []);
}

/** Entering a floor rolls for its chest: only hunting floors hold one, and
 *  not while the floor is still cooling down from its last. */
export function rollChest(): void {
  chest = null;
  if (game.floor.town) return;
  const key = placeKey(game.floor.place);
  const last = lastChest.get(key);
  if (last !== undefined && game.time - last < CHEST.COOLDOWN) return;
  if (Math.random() >= CHEST.CHANCE) return;
  const spots = chestSpots();
  if (!spots.length) return;
  const spot = pickOne(spots);
  chest = { x: spot.x, y: spot.y, open: false };
  lastChest.set(key, game.time);
}

/** The misc this floor's own enemies carry. */
function floorMisc(): string[] {
  const names = new Set(game.floor.spawns.flatMap((s) => s.types));
  return MOB_TYPES.filter((m) => names.has(m.n)).flatMap((m) => m.drops ?? []);
}

/** One piece of the chest's pile: gear made for the floor's mob level (like
 *  a kill's), a scroll, or a piece of the floor's misc. */
export function chestPiece(): FloorItem {
  const kind = weighted(CHEST.KIND_ODDS);
  const misc = floorMisc();
  if (kind === 'scroll' || (kind === 'misc' && !misc.length)) {
    return { what: 'scroll', line: pickOne(SCROLL_LINES), tier: weighted<ScrollTier>(CHEST.SCROLL_ODDS), count: 1 };
  }
  if (kind === 'misc') return { what: 'trophy', trophy: pickOne(misc), count: 1 };
  const slot = Math.random() < 0.5 ? 'weapon' : 'armor';
  return { what: 'gear', gear: gearDropFor(slot, mobLevel(game.floor.place)) };
}

/** True when the player stands beside the closed chest. */
export function chestNear(): boolean {
  if (!chest || chest.open || !player.onGround) return false;
  const feet = player.y + player.h;
  return Math.abs(player.x - chest.x) < REACH && Math.abs(feet - chest.y) < 4;
}

/** Up beside the chest opens it: it pops open and spills its pile. True if
 *  it opened (the Up press is spent). */
export function openChest(): boolean {
  if (!chestNear() || !pressed('up')) return false;
  const c = chest!;
  c.open = true;
  sfx.reward();
  const [lo, hi] = CHEST.PILE;
  const n = lo + Math.floor(Math.random() * (hi - lo + 1));
  openDropSlots(c.x);
  for (let i = 0; i < n; i++) dropItem(chestPiece(), c.x, c.y);
  closeDropSlots();
  return true;
}

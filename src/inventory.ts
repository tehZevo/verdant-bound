import type { GearItem } from './gear';
import { POTION_TIERS } from './potionart';
import type { PotionTier } from './potionart';

/* ============================================================
   INVENTORY
   Thirty slots, one item each, shown as a cell grid on the Esc
   menu's INVENTORY tab. A piece of gear takes a slot on its own;
   a stack of potions is a single slot carrying a count, so thirty
   slots means thirty kinds of thing, not thirty individual potions.
   The equipped weapon and armour live outside the grid (see gear.ts).
   ============================================================ */

export const SLOTS = 30;
/** Potions of one kind a stack holds. */
export const CARRY_MAX = 99;

export type PotionKind = 'hp' | 'mp';

/** A slot holding one piece of gear. */
export interface GearSlot { what: 'gear'; gear: GearItem }
/** A slot holding a stack of one tier of one kind of potion (see #726). */
export interface PotionStack { what: 'potion'; potion: PotionKind; tier: PotionTier; count: number }
/** A slot holding a stack of one mob's trophy (see #750 and gear.ts). */
export interface TrophyStack { what: 'trophy'; trophy: string; count: number }
/** A slot holding the pet food you carry (#1130): one stack, eaten by the pet out. */
export interface FoodStack { what: 'food'; count: number }
export type Item = GearSlot | PotionStack | TrophyStack | FoodStack;

/** What lies on the floor waiting to be picked up (see gear.ts): a mob's three
 *  rolls — its trophy, a piece of gear, a potion. */
export type FloorItem = GearSlot | PotionStack | TrophyStack;

/** What the shopkeeper buys back: gear, potions, a mob's misc loot, and pet food. */
export type Sellable = GearSlot | PotionStack | TrophyStack | FoodStack;

/** The carried items, in the order they were picked up. The grid draws its
 *  empty slots after the last one. */
export const inventory: Item[] = [];

/** True when there is no room for one more item. */
export const invFull = (): boolean => inventory.length >= SLOTS;

/** Put a piece of gear in the grid. False when it is full. */
export function addGear(item: GearItem): boolean {
  if (invFull()) return false;
  inventory.push({ what: 'gear', gear: item });
  return true;
}

/** The slot holding this kind's potions, if you carry any. */
const stackOf = (kind: PotionKind, tier: PotionTier): PotionStack | undefined =>
  inventory.find((i): i is PotionStack => i.what === 'potion' && i.potion === kind && i.tier === tier);

/** How many potions of this kind you carry, across every tier (or one). */
export const potionCount = (kind: PotionKind, tier?: PotionTier): number =>
  inventory.reduce((n, i) =>
    n + (i.what === 'potion' && i.potion === kind && (!tier || i.tier === tier) ? i.count : 0), 0);

/** The strongest tier of this kind you have any of, for the A and S keys
 *  (largest first: a big potion is worth spending on a big bar). */
export const strongestPotion = (kind: PotionKind): PotionStack | undefined =>
  inventory.filter((i): i is PotionStack => i.what === 'potion' && i.potion === kind && i.count > 0)
    .sort((a, b) => POTION_TIERS.indexOf(b.tier) - POTION_TIERS.indexOf(a.tier))[0];

/** The slot for this kind and tier, opening one at the end of the grid. Null
 *  when the grid is full. */
function stackFor(kind: PotionKind, tier: PotionTier): PotionStack | null {
  let stack = stackOf(kind, tier);
  if (stack || invFull()) return stack ?? null;
  inventory.push((stack = { what: 'potion', potion: kind, tier, count: 0 }));
  return stack;
}

/** Drop a stack that has run dry, so the bag never shows an empty entry. */
const prune = (stack: PotionStack | FoodStack): void => {
  if (stack.count <= 0) inventory.splice(inventory.indexOf(stack), 1);
};

/** Take one potion (or pet food) off a stack: drunk, eaten or sold, every
 *  path goes through here, so the last one always takes the slot with it. */
export function useOne(stack: PotionStack | FoodStack): void {
  stack.count--;
  prune(stack);
}

/** Set the stack to `n` potions, opening a slot for the tier if you carry
 *  none of it yet. Used by the shop and by a loaded save. */
export function setPotions(kind: PotionKind, n: number, tier: PotionTier = 'tiny'): void {
  const stack = stackFor(kind, tier);
  if (stack) {
    stack.count = Math.max(0, Math.min(CARRY_MAX, Math.round(n)));
    prune(stack);
  }
}

/** Add `n` potions of one tier to its stack, opening a slot if needed. */
export function addPotion(kind: PotionKind, n = 1, tier: PotionTier = 'tiny'): boolean {
  const stack = stackFor(kind, tier);
  if (!stack) return false;
  if (stack.count + n > CARRY_MAX) { prune(stack); return false; } // (a slot opened for nothing closes again)
  stack.count += n;
  return true;
}

/** Drink one potion off a stack. The last swig takes the slot with it. */
export function takePotion(kind: PotionKind, tier: PotionTier): boolean {
  const stack = stackOf(kind, tier);
  if (!stack || stack.count <= 0) return false;
  useOne(stack);
  return true;
}

/* Trophies: every mob in the roster leaves its own (see #750). They stack the
   way potions do, one slot per kind, so a bag full of Rabbit's Feet costs one
   slot and a full one is 99 of them. */

/** The slot holding this trophy, if you carry any. */
const stackOfTrophy = (name: string): TrophyStack | undefined =>
  inventory.find((i): i is TrophyStack => i.what === 'trophy' && i.trophy === name);

/** How many of this trophy you carry. */
export const trophyCount = (name: string): number => stackOfTrophy(name)?.count ?? 0;

/** Add `n` of a mob's trophy to its stack, opening a slot for it when the bag
 *  holds none. The stack fills to CARRY_MAX and the rest is left on the floor;
 *  False when nothing fits. */
export function addTrophy(name: string, n = 1): boolean {
  let stack = stackOfTrophy(name);
  if (!stack) {
    if (invFull()) return false;
    inventory.push((stack = { what: 'trophy', trophy: name, count: 0 }));
  }
  const room = CARRY_MAX - stack.count;
  if (room <= 0) return false;
  stack.count += Math.min(n, room);
  return true;
}

/* Pet food (#1130): one stack, bought at the pet keeper, eaten one at a time
   by the pet you have out (see pets.ts). */

/** The slot holding your pet food, if you carry any. */
const foodStack = (): FoodStack | undefined => inventory.find((i): i is FoodStack => i.what === 'food');

/** How much pet food you carry. */
export const foodCount = (): number => foodStack()?.count ?? 0;

/** Add `n` pet food to its stack, opening a slot when you carry none. False
 *  when the bag is full or the stack would pass CARRY_MAX. */
export function addFood(n = 1): boolean {
  let stack = foodStack();
  if (!stack) {
    if (invFull()) return false;
    inventory.push((stack = { what: 'food', count: 0 }));
  }
  if (stack.count + n > CARRY_MAX) return false;
  stack.count += n;
  return true;
}

/** Eat one pet food off the stack (the last takes the slot). False when you have none. */
export function takeFood(): boolean {
  const stack = foodStack();
  if (!stack) return false;
  useOne(stack);
  return true;
}

/** The colour each kind of loot wears (the placeholder for the art pass, #751). */
export function lootColour(item: FloorItem): string {
  if (item.what === 'trophy') return '#7fc97f';
  if (item.what === 'potion') return item.potion === 'hp' ? '#e0707a' : '#7a9ce0';
  return item.gear.kind === 'weapon' ? '#c9a26a' : '#8ea3c2';
}

/** What an item is called, in the bag and in the log line it logs. A potion's
 *  tier leads, since the liquid alone doesn't say which potion it is: a Small
 *  and a Large HP Potion heal very differently. Gear carries no level here -
 *  the bag's detail pane shows it (see pausemenu.itemNumber). */
export const itemLabel = (i: Item): string =>
  i.what === 'food' ? 'Pet Food'
  : i.what === 'gear' ? i.gear.name
    : i.what === 'potion'
      ? `${i.tier[0].toUpperCase()}${i.tier.slice(1)} ${i.potion.toUpperCase()} Potion`
      : i.trophy;

/** Drop the grid's contents (a new run). */
export function clearInventory(): void { inventory.length = 0; }

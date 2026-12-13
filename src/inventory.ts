import type { GearItem } from './gear';
import type { PotionTier } from './potionart';
import type { Powder, ScrollLine, ScrollTier } from './types';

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
/** A slot holding a stack of one powder (#821). */
export interface PowderStack { what: 'powder'; powder: Powder; count: number }
/** A slot holding a stack of one line and tier of scroll (#821). */
export interface ScrollStack { what: 'scroll'; line: ScrollLine; tier: ScrollTier; count: number }
export type Item = GearSlot | PotionStack | TrophyStack | FoodStack | PowderStack | ScrollStack;

/** What lies on the floor waiting to be picked up (see gear.ts): a mob's three
 *  rolls — its trophy, a piece of gear, a potion — and a chest's scrolls (#1767). */
export type FloorItem = GearSlot | PotionStack | TrophyStack | ScrollStack;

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

/** The slot for this kind and tier, opening one at the end of the grid. Null
 *  when the grid is full. */
function stackFor(kind: PotionKind, tier: PotionTier): PotionStack | null {
  let stack = stackOf(kind, tier);
  if (stack || invFull()) return stack ?? null;
  inventory.push((stack = { what: 'potion', potion: kind, tier, count: 0 }));
  return stack;
}

/** Drop a stack that has run dry, so the bag never shows an empty entry. */
const prune = (stack: PotionStack | FoodStack | ScrollStack | TrophyStack | PowderStack): void => {
  if (stack.count <= 0) inventory.splice(inventory.indexOf(stack), 1);
};

/** Take one potion, pet food, scroll or trophy off a stack: drunk, eaten,
 *  spent, sold or traded, every path goes through here, so the last one
 *  always takes the slot with it. */
export function useOne(stack: PotionStack | FoodStack | ScrollStack | TrophyStack): void {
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

/** Take one trophy off its stack (the last takes the slot): crushed at the
 *  blacksmith. False when you carry none. */
export function takeTrophy(name: string): boolean {
  const stack = stackOfTrophy(name);
  if (!stack || stack.count <= 0) return false;
  useOne(stack);
  return true;
}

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

/* Powders and scrolls (#821): stacks like the trophies, one slot per powder
   and one per line and tier of scroll. The blacksmith (#1501) crushes
   trophies into powders and sells scrolls for them. */

/** Add `n` to the stack `find` picks out, opening it with `open` when the bag
 *  holds none. The stack fills to CARRY_MAX and the rest is left out; false
 *  when nothing fits. */
function addToStack<S extends PowderStack | ScrollStack>(find: (i: Item) => i is S, open: () => S, n: number): boolean {
  let stack = inventory.find(find);
  if (!stack) {
    if (invFull()) return false;
    inventory.push((stack = open()));
  }
  const room = CARRY_MAX - stack.count;
  if (room <= 0) return false;
  stack.count += Math.min(n, room);
  return true;
}

const isPowder = (kind: Powder) => (i: Item): i is PowderStack => i.what === 'powder' && i.powder === kind;
const isScroll = (line: ScrollLine, tier: ScrollTier) => (i: Item): i is ScrollStack =>
  i.what === 'scroll' && i.line === line && i.tier === tier;

/** How much of a powder you carry. */
export const powderCount = (kind: Powder): number => inventory.find(isPowder(kind))?.count ?? 0;

/** Add `n` of a powder to its stack. */
export const addPowder = (kind: Powder, n = 1): boolean =>
  addToStack(isPowder(kind), () => ({ what: 'powder', powder: kind, count: 0 }), n);

/** Whether `n` more of a powder fit whole: its stack stays within CARRY_MAX,
 *  and a powder you carry none of has a free slot to open. */
export const powderFits = (kind: Powder, n: number): boolean =>
  powderCount(kind) + n <= CARRY_MAX && (powderCount(kind) > 0 || !invFull());

/** Take `n` of a powder off its stack (the last takes the slot): spent at the
 *  blacksmith. False, taking nothing, when you carry fewer. */
export function takePowder(kind: Powder, n: number): boolean {
  const stack = inventory.find(isPowder(kind));
  if (!stack || stack.count < n) return false;
  stack.count -= n;
  prune(stack);
  return true;
}

/** How many scrolls of one line and tier you carry. */
export const scrollCount = (line: ScrollLine, tier: ScrollTier): number => inventory.find(isScroll(line, tier))?.count ?? 0;

/** Add `n` scrolls of one line and tier to their stack. */
export const addScroll = (line: ScrollLine, tier: ScrollTier, n = 1): boolean =>
  addToStack(isScroll(line, tier), () => ({ what: 'scroll', line, tier, count: 0 }), n);

/** Take one scroll off its stack (the last takes the slot): spent on a piece
 *  of gear, every path goes through here. False when you carry none. */
export function takeScroll(line: ScrollLine, tier: ScrollTier): boolean {
  const stack = inventory.find(isScroll(line, tier));
  if (!stack || stack.count <= 0) return false;
  useOne(stack);
  return true;
}

/** The colour each kind of loot wears (the placeholder for the art pass, #751). */
export function lootColour(item: FloorItem): string {
  if (item.what === 'trophy') return '#7fc97f';
  if (item.what === 'potion') return item.potion === 'hp' ? '#e0707a' : '#7a9ce0';
  if (item.what === 'scroll') return '#e8dcb0';
  return item.gear.kind === 'weapon' ? '#c9a26a' : '#8ea3c2';
}

/** What an item is called, in the bag and in the log line it logs. A potion's
 *  tier leads, since the liquid alone doesn't say which potion it is: a Small
 *  and a Large HP Potion heal very differently. Gear carries no level here -
 *  the bag's detail pane shows it (see pausemenu.itemNumber). */
export const itemLabel = (i: Item): string =>
  i.what === 'food' ? 'Pet Food'
  : i.what === 'powder' ? `${cap(i.powder)} Powder`
  : i.what === 'scroll' ? scrollLabel(i.line, i.tier)
  : i.what === 'gear' ? i.gear.name
    : i.what === 'potion'
      ? `${i.tier[0].toUpperCase()}${i.tier.slice(1)} ${i.potion.toUpperCase()} Potion`
      : i.trophy;

const cap = (w: string): string => w[0].toUpperCase() + w.slice(1);

/** The stat lines, named in capitals like the stats they raise. */
const STAT_LINES: ScrollLine[] = ['dex', 'vit', 'wis'];

/** A scroll's name: its line, then its chance (a dark one says so). */
export function scrollLabel(line: ScrollLine, tier: ScrollTier): string {
  const dark = tier.startsWith('dark');
  const name = STAT_LINES.includes(line) ? line.toUpperCase() : cap(line);
  return `${dark ? 'Dark ' : ''}${name} Scroll ${dark ? tier.slice(4) : tier}%`;
}

/** Drop the grid's contents (a new run). */
export function clearInventory(): void { inventory.length = 0; }

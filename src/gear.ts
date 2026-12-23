import { GEAR_POOL, INVASION, P, POTION_POOL, SCROLL_BONUS, SCROLL_TIERS } from './config';
import { MAX_LEVEL, recalcStats, statTotal } from './progress';
import { COIN_LIFE, coinOnce, fallDrop, flight, potionTier, queueDrop, wallet, type DropFlight } from './economy';
import { christmasOn, SNOWFLAKE, SNOW_RATE } from './event';
import { addGear, addPotion, addScroll, addTrophy, CARRY_MAX, clearInventory, invFull, inventory, isScroll, itemLabel, potionCount, stackRoom, type FloorItem, type TrophyStack } from './inventory';
import { game, player } from './state';
import { FEED_ITEM, feedMsg } from './feed';
import { pressed } from './input';
import type { Floor, LootRates, Mob, ScrollLine, ScrollTier } from './types';

/* ============================================================
 * Equipment: two weapon slots — a left and a right hand — and an
 * armor piece, plus a 30-slot inventory of spares (see
 * inventory.ts).
 *
 * Every piece you pick up goes into the inventory; what you wear is
 * only what you put on from there. Each piece is a specific item at a
 * specific level, on a five-level ladder (see GEAR_LADDER): a shop hands out
 * the step at or below its level and a mob drops one step above its own
 * (#1572), so a pair picked up in the Craggy Mountains is worth more than
 * one bought on the Beach.
 *
 * The two hands are averaged, not summed (#901): your attack is the mean of
 * the weapons you hold, so a lone weapon reads its full watt and an empty
 * hand costs nothing. The hands stay distinct pieces so future per-weapon
 * effects can hang on them (#821); today the second hand adds no damage of
 * its own.
 * ============================================================ */

export type GearKind = 'weapon' | 'armor';

/** A weapon's slot: the left hand (`weapon`) or the right (#901). */
export type WeaponSlot = 'weapon' | 'offhand';
/** A slot the worn UI can address: either hand or the armor. */
export type WornSlot = WeaponSlot | 'armor';

/** One scroll applied to a piece (#1500): its line and tier, and whether the
 *  attempt succeeded. A failed scroll still took its slot and granted nothing;
 *  the piece is never destroyed by either outcome. */
export interface AppliedScroll {
  line: ScrollLine;
  tier: ScrollTier;
  /** True when the attempt succeeded and the bonus is live. */
  ok: boolean;
}

export interface GearItem {
  kind: GearKind;
  /** The name shown in the menu, e.g. "Windlaces". */
  name: string;
  /** Its step on the ladder; everything about it scales off this. */
  lvl: number;
  /** Watt over the ladder's for its level: an event weapon's bonus (#1782). */
  watt?: number;
  /** The scrolls applied to it, in the order they went on (#1500); a piece
   *  holds at most `scrollSlots` of them, spent ones included. */
  scrolls?: AppliedScroll[];
}

/** Every piece there is, per slot: one item per five-level step, lowest
 *  first. Weapons are a pair of repeating crossbows, one per hand, so each
 *  name is plural; armour is light, courtly cloth, plain tabard to royal
 *  regalia. The names run mechanism -> wind -> storm -> sky (#1371), then past
 *  Lv.60 the sky interweaves with green, crowned by a verdant tier at Lv.80
 *  (#1372). The top step is the best there is. */
export const GEAR_LADDER: Record<GearKind, { lvl: number; name: string }[]> = {
  weapon: [
    { lvl: 1, name: 'Repeaters' }, { lvl: 5, name: 'Spanners' }, { lvl: 10, name: 'Twinstaves' },
    { lvl: 15, name: 'Windlaces' }, { lvl: 20, name: 'Bolters' }, { lvl: 25, name: 'Storm Repeaters' },
    { lvl: 30, name: 'Needleworks' }, { lvl: 35, name: 'Longshots' }, { lvl: 40, name: 'Zephyrs' },
    { lvl: 45, name: 'Gale Repeaters' }, { lvl: 50, name: 'Tempests' }, { lvl: 55, name: 'Starfalls' },
    { lvl: 60, name: 'Auroras' }, { lvl: 65, name: 'Horizons' }, { lvl: 70, name: 'Brambles' },
    { lvl: 75, name: 'Zeniths' }, { lvl: 80, name: 'Verdant Repeaters' }, { lvl: 85, name: 'Meridians' },
    { lvl: 90, name: 'Canopies' }, { lvl: 95, name: 'Luminaries' }, { lvl: 100, name: 'Evergreens' },
  ],
  armor: [
    { lvl: 1, name: 'Linen Tabard' }, { lvl: 5, name: 'Court Surcoat' }, { lvl: 10, name: 'Woven Mantle' },
    { lvl: 15, name: 'Runed Tabard' }, { lvl: 20, name: 'Gilded Raiment' }, { lvl: 25, name: 'Sovereign Surcoat' },
    { lvl: 30, name: 'Crown Regalia' }, { lvl: 35, name: 'Heraldic Surcoat' }, { lvl: 40, name: 'Ermine Mantle' },
    { lvl: 45, name: 'Imperial Robe' }, { lvl: 50, name: 'Ceremonial Raiment' }, { lvl: 55, name: 'Celestial Mantle' },
    { lvl: 60, name: 'Radiant Surcoat' }, { lvl: 65, name: 'Dayspring Mantle' }, { lvl: 70, name: 'Fern Robe' },
    { lvl: 75, name: 'Halo Surcoat' }, { lvl: 80, name: 'Verdant Raiment' }, { lvl: 85, name: 'Meridian Robe' },
    { lvl: 90, name: 'Moss Surcoat' }, { lvl: 95, name: 'Zenith Surcoat' }, { lvl: 100, name: 'Evergreen Regalia' },
  ],
};

/** The piece of gear for the given level: the ladder's step at or below it
 *  (never rounded up), so every piece of a step is identical. */
export function gearFor(kind: GearKind, lvl: number): GearItem {
  const steps = GEAR_LADDER[kind];
  const step = steps.filter((s) => s.lvl <= lvl).pop() ?? steps[0];
  return { kind, name: step.name, lvl: step.lvl };
}

/** The piece a mob drops: one ladder step above the mob's own level, so
 *  hunting up drops higher-tier gear and hunting down lower-tier (#1572).
 *  The top step is the best there is. */
export function gearDropFor(kind: GearKind, lvl: number): GearItem {
  const steps = GEAR_LADDER[kind];
  const next = Math.min(steps.filter((s) => s.lvl <= lvl).length, steps.length - 1);
  return { kind, name: steps[next].name, lvl: steps[next].lvl };
}

/** The gear curve: how much stronger a piece made for a higher level is, 1 at
 *  Lv.1 rising exponentially to 20 at Lv.100. The weapon's watt and the
 *  attack scrolls' bonus both ride it (see SCROLL_BONUS), so a flat bonus
 *  keeps its share of the attack at every level. */
export const gearCurve = (lvl: number): number =>
  (P.WATT_MAX / P.WATT_BASE) ** ((lvl - 1) / (MAX_LEVEL - 1));

/** A weapon's watt: its attack stat, 10 at Lv.1 scaling exponentially to 100 at
 *  Lv.100, plus an event weapon's own bonus (#1782). The whole base attack is
 *  this × DEX (see combat.baseAttack). */
export const weaponWatt = (i: GearItem): number => P.WATT_BASE * gearCurve(i.lvl) + (i.watt ?? 0);

/** An armour piece's DEF: the flat amount of damage it takes off a hit. It
 *  scales exponentially with the level it's made for — 4 at Lv.1, 1200 at
 *  Lv.100 — so it tracks mob damage and stays worth about the same share
 *  (a third) of a hit at every level. */
export const armorDef = (i: GearItem): number =>
  P.DEF_BASE * (P.DEF_END / P.DEF_BASE) ** ((i.lvl - 1) / (MAX_LEVEL - 1));

/** The slots. Both hands start wearing the tier-1 Repeaters and the back a
 *  Linen Tabard, the same numbers the bare fallbacks give at Lv.1. The two
 *  hands hold separate pieces, so they can diverge (#901). */
export const gear: { weapon: GearItem | null; offhand: GearItem | null; armor: GearItem | null } = {
  weapon: gearFor('weapon', 1), offhand: gearFor('weapon', 1), armor: gearFor('armor', 1),
};

/** True when `item` beats what you wear in its slot (the bag's sort order):
 *  armour against the tabard, a weapon against your better hand (#901). */
export const isUpgrade = (item: GearItem): boolean =>
  item.kind === 'weapon'
    ? Math.max(gear.weapon?.lvl ?? 0, gear.offhand?.lvl ?? 0) < item.lvl
    : (gear.armor?.lvl ?? 0) < item.lvl;

/* ---------------- Applied scrolls (#1500) ----------------
   A piece holds scrolls in its own slots — one below Lv.30, two at Lv.30-55,
   three at Lv.60 and up — and each piece keeps only its own: swapping to a
   fresh piece is a clean slate. Applying rolls the tier's success chance;
   win or lose the scroll and one slot are spent and the piece survives. */

/** How many scrolls a piece holds, by its ladder step (#1500): 1 below
 *  Lv.30, 2 at Lv.30-55, 3 at Lv.60 and up. */
export const scrollSlots = (i: GearItem): number => (i.lvl >= 60 ? 3 : i.lvl >= 30 ? 2 : 1);

/** The bonus one line's successful scrolls on a piece add: each scroll's tier
 *  gain times the line's value (see SCROLL_BONUS). The attack line rides the
 *  gear curve so its flat points keep pace with the watt curve; the rest are
 *  level-independent. 0 when the line holds none. */
export const wornBonus = (i: GearItem | null, line: ScrollLine): number => {
  if (!i) return 0;
  const gains = i.scrolls?.filter((s) => s.line === line && s.ok)
    .reduce((n, s) => n + SCROLL_TIERS[s.tier].gain, 0) ?? 0;
  if (!gains) return 0;
  return gains * (line === 'attack' ? SCROLL_BONUS.attack * gearCurve(i.lvl) : SCROLL_BONUS[line]);
};

/** The total of one line's successful scroll bonuses across the pieces you
 *  wear — both hands and the armor (see wornBonus). */
export const wornScroll = (line: ScrollLine): number =>
  wornBonus(gear.weapon, line) + wornBonus(gear.offhand, line) + wornBonus(gear.armor, line);

/** Apply one scroll of `line` and `tier` to a piece: the tier rolls its own
 *  success chance. Success records the scroll with its bonus live; failure
 *  records it spent, granting nothing. Either way the scroll and one slot are
 *  consumed and the piece is never destroyed. False when the piece holds no
 *  free slot, in which case the scroll is not spent. */
export function applyScroll(item: GearItem, line: ScrollLine, tier: ScrollTier): boolean {
  const slots = item.scrolls ??= [];
  if (slots.length >= scrollSlots(item)) return false;
  const ok = Math.random() < SCROLL_TIERS[tier].success;
  slots.push({ line, tier, ok });
  recalcStats(); // whatever went on is live now
  return ok;
}

/** The stats a weapon asks for (#1243). */
export type GearReq = { dex: number; vit: number };

/** The stats a weapon gates on, in the order they're listed. */
export const REQ_STATS = ['dex', 'vit'] as const;

/** What you need to draw a weapon: DEX half its level and VIT a quarter,
 *  each rounded up (the Lv.35 Longshots want 18 DEX and 9 VIT). Armour has
 *  no requirement. */
export const req = (item: GearItem): GearReq =>
  item.kind === 'weapon' ? { dex: Math.ceil(item.lvl / 2), vit: Math.ceil(item.lvl / 4) } : { dex: 0, vit: 0 };

/** The stats you fall short of for `item`, DEX first. */
export const shortOf = (item: GearItem): ('dex' | 'vit')[] =>
  REQ_STATS.filter((k) => statTotal(k) < req(item)[k]);

/** True when you are at least the piece's level, so it may go on at all
 *  (#1629). Gear above your level can be picked up, carried and bought; it
 *  only waits to be worn. */
export const levelOk = (item: GearItem): boolean => player.level >= item.lvl;

/** True when your level and your DEX and VIT are all enough to put `item` on. */
export const liftable = (item: GearItem): boolean => levelOk(item) && shortOf(item).length === 0;

/** True when picking this up would succeed: the bag holds room for one more
 *  of the stackable kind (#1777), and a piece of gear needs a free slot. */
export const takeable = (item: FloorItem): boolean =>
  item.what === 'trophy' ? stackRoom((i): i is TrophyStack => i.what === 'trophy' && i.trophy === item.trophy) > 0
  : item.what === 'potion' ? potionCount(item.potion, item.tier) < CARRY_MAX
  : item.what === 'scroll' ? stackRoom(isScroll(item.line, item.tier)) > 0
  : !invFull();

/** Put a piece of gear in the inventory grid. False when it is full. */
export function equip(item: GearItem): boolean {
  return addGear(item);
}

/** Put on the grid's i-th piece, if your level and DEX and VIT are enough to
 *  lift it. Armour replaces what it supersedes, the old piece taking the
 *  freed slot. A weapon fills a free hand first — the left, then the right —
 *  and with both hands full it goes to the hand `into` names (#901), the
 *  piece that hand held taking the freed slot; nothing is overwritten
 *  silently. */
export function wear(i: number, into: WeaponSlot = 'weapon'): boolean {
  const slot = inventory[i];
  if (!slot || slot.what !== 'gear' || !liftable(slot.gear)) return false;
  if (slot.gear.kind === 'armor') {
    const old = gear.armor;
    gear.armor = slot.gear;
    if (old) slot.gear = old; else inventory.splice(i, 1);
    recalcStats(); // the piece you just put on is your attack now
    return true;
  }
  // a weapon: a free hand takes it first, the left before the right (#901)
  const hand = !gear.weapon ? 'weapon' : !gear.offhand ? 'offhand' : into;
  const old = gear[hand];
  gear[hand] = slot.gear;
  if (old) slot.gear = old; else inventory.splice(i, 1);
  recalcStats();
  return true;
}

/** Take off what a slot holds, into the grid (if there is room). */
export function unequip(slot: WornSlot): boolean {
  const item = gear[slot];
  if (!item) return false;
  if (!addGear(item)) return false; // it stays on
  gear[slot] = null;
  recalcStats(); // the hand is bare again: the average loses one vote
  return true;
}

/** Wipe the slots and the grid back to the starting kit (a new run): the
 *  tier-1 pieces back on — a Repeaters in each hand — the bag empty. */
export function clearGear(): void {
  gear.weapon = gearFor('weapon', 1); gear.offhand = gearFor('weapon', 1); gear.armor = gearFor('armor', 1); clearInventory();
  recalcStats();
}

/* ---------------- Drops ----------------
 * A defeated enemy rolls the game's three loot rates (#953): each trophy on
 * its list, a piece of gear from the shared pool, and a potion. Each rolls on
 * its own, so one kill can drop several. An item's chance is its kind's rate
 * divided by its rarity, and a boss multiplies all three. Whatever lands
 * falls to the floor under the body and sits there until you walk over it. */

export interface GearDrop {
  item: FloorItem;
  x: number; y: number;
  /** It flies out of the enemy on an arc like a coin pile, then falls the
   *  last few px until it lands (#1439). */
  vy: number; landed: boolean;
  fly?: DropFlight;
  /** s left before it fades (same lifetime as a coin pile). */
  t: number;
}

/** The table one kill rolls: the game's three rates, a boss's multiplied, and
 *  an invasion's on top of both (see INVASION in config.ts). */
export const dropTable = (m: Mob): LootRates => {
  const r = P.LOOT_RATES;
  const mult = (m.boss ? P.BOSS_LOOT_MULT : 1) * (game.invasion ? INVASION.DROP_MULT : 1);
  return { trophy: r.trophy * mult, gear: r.gear * mult, potion: r.potion * mult };
};

export const gearDrops: GearDrop[] = [];
/** A piece just picked up, on its way into your hands (the item is already
 *  yours, this is the sight of it leaving the floor): t counts up to CARRY_T.
 *  A pet fetches it, so it flies to the pet; you take it where you stand. */
export interface Carrying { x: number; y: number; item: FloorItem; t: number; byPet: boolean }
export const carrying: Carrying[] = [];
export const CARRY_T = 0.25; // s, the same flight a coin pile takes
/** A piece rests this many px above the floor (its tile's footing). */
const GEAR_LIFT = 0;
/** The floor the drops lie on: they are left behind with it, like coins. */
let onFloor: Floor | null = null;

/** Pick one entry from a shared pool: its chance is the pool's rate divided by
 *  the entry's own rarity, which defaults to 1.0. */
function pick<T extends { rarity?: number }>(pool: T[], rate: number): T | null {
  if (pool.length === 0) return null;
  const e = pool[Math.floor(Math.random() * pool.length)];
  return Math.random() < rate / (e.rarity ?? 1) ? e : null;
}

/** Drop one piece from (x, y), its feet: it arcs out to its slot in the open
 *  batch (#1439), or lands square with none open. A kill's loot and a
 *  chest's pile (#1767) both leave this way. */
export function dropItem(item: FloorItem, x: number, y: number): void {
  queueDrop((dx) => {
    gearDrops.push({ item, x, y, vy: 0, landed: false, t: COIN_LIFE, fly: flight(x, y, x + dx, y) });
  });
}

/** Roll the mob's three rates and drop what lands: one pile per piece, all
 *  three can land on the same kill. Gear is sized off the mob (#1572). */
export function dropGear(m: Mob): void {
  const t = dropTable(m), y = m.y + m.h - GEAR_LIFT;
  const drop = (item: FloorItem): void => dropItem(item, m.x, y);
  // Each trophy on the mob's list rolls on its own, at the game's trophy rate.
  for (const trophy of m.type.drops ?? ['Trophy'])
    if (Math.random() < t.trophy) drop({ what: 'trophy', trophy, count: 1 });
  // in December every enemy may drop a snowflake, the event's currency (#1580)
  if (christmasOn() && !m.training && Math.random() < SNOW_RATE) drop({ what: 'trophy', trophy: SNOWFLAKE, count: 1 });
  // Gear and potions come from the game's shared pools, not the mob's row,
  // and a piece of gear is made for the mob that drops it (#1572).
  for (const kind of ['weapon', 'armor'] as const)
    if (pick(GEAR_POOL[kind], t.gear)) drop({ what: 'gear', gear: gearDropFor(kind, m.level) });
  const p = pick(POTION_POOL, t.potion);
  // the tier a kill leaves is aimed off the player's level and the potion's
  // own kind, not the mob's (#1627)
  if (p) drop({ what: 'potion', potion: p.potion, tier: potionTier(p.potion, player.level), count: p.count ?? 1 });
}

/** Fade the pieces left on the floor and pick up (with X) the ones under you. */
export function updateGear(dt: number): void {
  if (onFloor !== game.floor) { gearDrops.length = 0; carrying.length = 0; onFloor = game.floor; }
  for (let i = carrying.length - 1; i >= 0; i--) if ((carrying[i].t += dt) >= CARRY_T) carrying.splice(i, 1);
  const picking = pressed('pick-up'); // gear is picked up with X, not on contact
  let took = false;
  for (let i = gearDrops.length - 1; i >= 0; i--) {
    const d = gearDrops[i];
    d.t -= dt;
    if (d.t <= 0) { gearDrops.splice(i, 1); continue; }
    fallDrop(d, dt, GEAR_LIFT);
    if (!picking) continue;
    if (Math.abs(d.x - player.x) > 14) continue;
    if (Math.abs(d.y - (player.y + player.h)) > 16) continue;
    if (takeGear(d)) took = true;
  }
  // the whole sweep is one chirp, shared with the gold pickup on the same press
  if (took) coinOnce();
}

/** Take a piece off the floor into the grid. False (and it stays lying there)
 *  when the grid is full. `byPet` (the pet fetching it) sends the tile flying
 *  to the pet. */
export function takeGear(d: GearDrop, byPet = false): boolean {
  if (!takeable(d.item)) return false;
  if (d.item.what === 'gear') equip(d.item.gear);
  else if (d.item.what === 'potion') addPotion(d.item.potion, d.item.count, d.item.tier);
  else if (d.item.what === 'scroll') addScroll(d.item.line, d.item.tier, d.item.count);
  else if (d.item.trophy === SNOWFLAKE) wallet.snow += d.item.count; // currency: to the wallet, not the bag
  else addTrophy(d.item.trophy, d.item.count);
  gearDrops.splice(gearDrops.indexOf(d), 1);
  carrying.push({ x: d.x, y: d.y, item: d.item, t: 0, byPet });
  // the feed names what went in, the way it names the gold you scoop up;
  // gear is kept, the other items are low-priority like the gold
  const n = d.item.what === 'gear' || d.item.count === 1 ? '' : ` x${d.item.count}`;
  feedMsg(`+${itemLabel(d.item)}${n}`, { col: FEED_ITEM, low: d.item.what !== 'gear' });
  return true;
}

/* The two numbers everything else reads. */
/** The stronger hand's weapon, or null when both hands are bare: the piece a
 *  new weapon is weighed against (#901). */
export const bestWeapon = (): GearItem | null => {
  const l = gear.weapon, r = gear.offhand;
  if (!l) return r;
  if (!r) return l;
  return weaponWatt(r) > weaponWatt(l) ? r : l;
};
/** The stronger hand's watt, or the bare fallback when both are bare: the bar
 *  an offered weapon has to beat (see beatsEquipped and the bag's pane). */
export const bestWeaponWatt = (): number => {
  const b = bestWeapon();
  return b ? weaponWatt(b) : P.WATT_BASE;
};
/** The weapons' averaged watt (the bare fallback with none held): the base
 *  attack's attack term (#901). A lone weapon reads its full watt; an empty
 *  hand costs nothing. Multiplied by DEX in combat.baseAttack. */
export const baseWatt = (): number => {
  const held = [gear.weapon, gear.offhand].filter((w): w is GearItem => !!w);
  if (!held.length) return P.WATT_BASE;
  return held.reduce((n, w) => n + weaponWatt(w), 0) / held.length;
};
/** The equipped armour's DEF plus its applied defense scrolls' share. */
export const gearDef = (): number =>
  (gear.armor ? armorDef(gear.armor) : 0) * (1 + wornScroll('defense'));

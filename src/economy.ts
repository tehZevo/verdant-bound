import { bump } from './achievements';
import { P, startsLearned } from './config';
import { game, levelCurve, player } from './state';
import { confirmed, pressed, repeated } from './input';
import { surfaceBetween, surfaceYAt } from './physics';
import { sfx } from './audio';
import { openStylist } from './stylist';
import { openBoard } from './quests';
import { isTown, lastTown, outside, placeName, townById } from './world';
import { EVENT_GEAR, GIFT_PRICE, giftScroll, SNOW_HAT_PRICE, SNOW_PRICES } from './event';
import { EVENT_HAT } from './hatart';
import { myLook, setMyLook } from './look';
import { isUnlocked, unlockHat } from './townlooks';
import { FOOD_PRICE, openPetShop } from './pets';
import { openChairShop } from './chairs';
import { openSmith } from './blacksmith';
import { openConfirm } from './confirm';
import { hereSage, visitSage } from './sage';
import { equip, gear, weaponWatt, armorDef, bestWeapon, bestWeaponWatt, gearDef } from './gear';
import { addFood, addPotion, addScroll, clearInventory, foodCount, inventory, potionCount, scrollLabel, setPotions, useOne } from './inventory';
import { queueGold } from './party';
import { FEED_GAIN, FEED_ITEM, feedMsg } from './feed';
import type { GearItem, GearKind } from './gear';
import type { PotionKind, PotionStack, Sellable } from './inventory';
import { POTION_TIERS, type PotionTier } from './potionart';
import { MOB_TYPES } from './config';
import type { MobType } from './types';
import { jobForLevel, recalcStats, SKILL_PICK_EVERY, statsForLevel, STAT_KEYS } from './progress';
import { hits } from './util';
import { potionSlot, shopTabBox } from './economydraw';
import type { Floor, Mob, Npc, Platform, SkillKey } from './types';

/* ============================================================
   ECONOMY
   Coins and potions. A defeated enemy drops a pile of coins
   (worth more on higher floors) that falls onto the platform;
   stand on it and press X to pick it up (it flies to you with a
   chime). Landed piles bob gently and fade after 5 minutes. Coins buy potions from the town shopkeeper (press Up
   beside them); A drinks an HP potion, S an MP potion. All of it
   is local (enemies are local too) and saved. Pets come from the pet
   keeper (pets.ts).
   ============================================================ */

/** What you carry (saved). Coins live here; the potions are a stack in the
 *  inventory grid, read and written through these accessors. You start with a
 *  small kit of potions. */export const START_POTIONS = 5;
export const wallet = {
  coins: 0,
  /** Snowflakes, the Christmas event's currency (#1580): run-scoped like the coins. */
  snow: 0,
  get hp(): number { return potionCount('hp'); },
  set hp(n: number) { setPotions('hp', n); },
  get mp(): number { return potionCount('mp'); },
  set mp(n: number) { setPotions('mp', n); },
};

/** The kit every run begins with: two stacks at the start of the grid. */
function startingKit(): void {
  clearInventory();
  addPotion('hp', START_POTIONS, 'tiny');
  addPotion('mp', START_POTIONS, 'tiny');
}

// the accessors have no storage of their own, so the grid opens holding the kit
startingKit();

/** Back to the starting kit: a fresh start clears your gold and potions too. */
export function resetWallet(): void { wallet.coins = 0; wallet.snow = 0; startingKit(); }

/** A pile of coins on the floor. */
export interface Coin { x: number; y: number; vy: number; v: number; t: number; landed: boolean; fly?: DropFlight }
export const drops: Coin[] = [];

/** Something dropped on the floor (a coin pile, a piece of gear): it flies
 *  out of the enemy it fell from on an arc (#1439), then lands on the first
 *  surface under it, `lift` px above it. The drops of one kill leave in evenly
 *  spaced slots about the mob (see openDropSlots), so loot spreads out instead
 *  of stacking in one column. */
export interface Dropped { x: number; y: number; vy: number; landed: boolean; fly?: DropFlight }

/** One drop's flight out of the enemy it fell from (#1439): it rides a
 *  quadratic arc from the corpse up over an apex and down into its landing
 *  slot, instead of materialising at the slot. t counts up to dur; when it
 *  reaches the slot the drop falls the last few px onto the surface below
 *  (the landing and pickup are unchanged). */
export interface DropFlight { t: number; dur: number; x0: number; y0: number; x1: number; y1: number; apex: number }

/** The feel of the toss (#1439): the s a drop's flight takes, and the px its
 *  arc peaks above the line between corpse and slot — a lob, not a rocket. */
export const DROP_FLY_T = 0.4, DROP_FLY_APEX = 26;

/** Start one drop's flight from (x0, y0) — the enemy — to its slot (x1, y1). */
export const flight = (x0: number, y0: number, x1: number, y1: number): DropFlight =>
  ({ t: 0, dur: DROP_FLY_T, x0, y0, x1, y1, apex: DROP_FLY_APEX });

/** The surface height of the terrain mass a point at (x, y) is inside: a
 *  column's mass tops out at its highest tile, and a drop buried in the mass
 *  lies on that tile's surface. Null when no tile box holds the point (open
 *  air) or the point already sits at or above the mass's surface — a drop
 *  there falls to its slot as before. A slot up a slope starts buried in the
 *  slope's mass (#1642). */
function buriedSurfaceY(x: number, y: number): number | null {
  const plats = game.floor.platforms;
  const holds = (p: Platform): boolean => x >= p.x && x < p.x + p.w;
  const tile = plats.find((p) => holds(p) && y >= p.y && y < p.y + p.h);
  if (!tile) return null;
  let top = tile;
  for (;;) {
    // the tile sitting on this one, over the drop's own x: matching on the
    // left edge alone climbed the ground slab (x 0, the map's width) up
    // whatever column stood at the map's left end, and the drop hung in
    // the air at that column's height (#1725)
    const above = plats.find((p) => holds(p) && p.y + p.h === top.y);
    if (!above) break;
    top = above;
  }
  const sy = surfaceYAt(top, x);
  return sy < y ? sy : null;
}

export function fallDrop(o: Dropped, dt: number, lift = 0): void {
  if (o.landed) return;
  if (o.fly) {
    const f = o.fly;
    f.t += dt;
    const u = Math.min(1, f.t / f.dur), v = 1 - u;
    // the quadratic bezier: out of the corpse, up over the apex, down to the slot
    o.x = v * v * f.x0 + 2 * v * u * ((f.x0 + f.x1) / 2) + u * u * f.x1;
    o.y = v * v * f.y0 + 2 * v * u * (Math.min(f.y0, f.y1) - f.apex) + u * u * f.y1;
    if (u < 1) return;
    o.fly = undefined;
    // a slot up a slope starts the drop below the slope's surface, and the
    // landing sweep below only sees surfaces crossing the drop's fall: a
    // buried drop would keep falling through the block (#1642). Land it on
    // the surface of the mass its slot is inside instead.
    const buried = buriedSurfaceY(o.x, o.y);
    if (buried !== null) { o.y = buried - lift; o.vy = 0; o.landed = true; return; }
    o.vy = 30; // at its slot: gravity takes over and settles it onto the surface
  }
  const prev = o.y + lift;
  o.vy = Math.min(o.vy + P.GRAVITY * dt, P.TERMINAL);
  o.y += o.vy * dt;
  const s = o.vy > 0 ? surfaceBetween(o.x, 6, prev - 2, o.y + lift + 2) : null;
  if (s) { o.y = surfaceYAt(s, o.x) - lift; o.vy = 0; o.landed = true; }
}

/** A kill's whole drop set — every coin pile (elite and boss bonuses
 *  included), gear, potions and trophies — is collected and counted before
 *  any of it spawns, then they leave together from the mob, arcing out to
 *  evenly spaced slots about it (#1389, #1439): symmetric about the centre, a
 *  single drop landing square. The spacing is deterministic; which drop takes
 *  which slot is shuffled per kill, so identical kills don't scatter in an
 *  identical pattern. */
let dropSlots: Array<(dx: number) => void> | null = null;
/** The kill's x: what the fan is centred on, and what the floor's edges are
 *  measured against when they pull it back over the map (#1725). */
let dropCentre = 0;

/** The step between a kill's drop slots, px: coin piles (a dozen px wide)
 *  and loot glyphs land beside each other without overlapping, and the
 *  spread stays readable. */
const SLOT_STEP = 16;

/** Start collecting a kill's drops about `around`, the kill's x: they spawn
 *  spaced when it closes. */
export function openDropSlots(around: number): void { dropSlots = []; dropCentre = around; }

/** Queue one of the kill's drops: it leaves from its slot when the batch
 *  closes. With no batch open it spawns at once, square. */
export function queueDrop(spawn: (dx: number) => void): void {
  if (dropSlots) dropSlots.push(spawn); else spawn(0);
}

/** Close the batch: count its drops and send them all on their way, in
 *  evenly spaced slots about the mob, the slot order shuffled per kill. */
export function closeDropSlots(): void {
  if (!dropSlots) return;
  const order = dropSlots.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { // Fisher-Yates: the spacing is fixed, the slot order is not
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const n = dropSlots.length;
  // A fan wide enough to hang over the map's edge would drop its loot off the
  // ground's end, where no tile holds it and the landing sweep finds nothing
  // to settle on: the drops fall out of the world (#1725). Slide the whole
  // fan the least that keeps every slot over the ground, so the spacing stays
  // even (#1389).
  const half = (n - 1) / 2 * SLOT_STEP;
  const edge = game.floor.w - 1; // a slot at the very edge stands on no tile of the ground
  const shift = Math.max(0, half - dropCentre) - Math.max(0, dropCentre + half - edge);
  dropSlots.forEach((spawn, i) => spawn((order[i] - (n - 1) / 2) * SLOT_STEP + shift));
  dropSlots = null;
}
/** Piles just picked up, flying into the wallet's owner (already in the
 *  wallet): t counts up to FLY_T. `byPet` sends a pet-fetched pile to the pet
 *  instead of to the player (see economydraw). */
export interface Flying { x: number; y: number; v: number; t: number; byPet?: boolean }
export const flying: Flying[] = [];
export const FLY_T = 0.25;       // s a picked-up pile takes to reach you

export const COIN_LIFE = 300;    // s before an uncollected pile vanishes (5 minutes)
export const PICK_R = 16;        // px from your centre a pile can be picked up
/** What a potion of each tier restores, flat, whatever level you are (#726),
 *  each about three times the last (#1211). Which tier a shop stocks or a kill
 *  leaves is aimed off the player's expected pool (#1627), not a band (#993). */
export const POTION_HEAL: Record<PotionTier, number> = { tiny: 100, small: 300, medium: 1000, large: 3000, huge: 10000 };
export const POTION_CD = 0.5;    // s between potions of the same kind
/** How much one gold buys of each kind (#1315): 2 HP or 1 MP, so a point of
 *  MP costs twice a point of HP. */
export const PER_GOLD: Record<PotionKind, number> = { hp: 2, mp: 1 };

/** What a potion of this kind and tier costs at the shop: what it restores,
 *  at its kind's rate (a tiny HP potion 50G, a huge MP potion 10000G). */
export const potionPrice = (kind: PotionKind, tier: PotionTier): number =>
  POTION_HEAL[tier] / PER_GOLD[kind];

/** The expected HP or MP pool at `lvl`: the base growth curve plus that
 *  level's job flat bonus (#1627). Spent VIT/WIS points and gear don't count. */
const expectedPool = (kind: PotionKind, lvl: number): number => {
  const base = statsForLevel(lvl);
  return (kind === 'hp' ? base.hpMax : base.mpMax) + jobForLevel(lvl).hpmp;
};

/** The tier aimed at half of the expected `kind` pool at `lvl`: the one whose
 *  restore is number-closest to it, the smallest raw difference winning (#1627). */
export const potionTier = (kind: PotionKind, lvl: number): PotionTier => {
  const half = expectedPool(kind, lvl) / 2;
  let best: PotionTier = POTION_TIERS[0];
  for (const t of POTION_TIERS)
    if (Math.abs(POTION_HEAL[t] - half) < Math.abs(POTION_HEAL[best] - half)) best = t;
  return best;
};

/** The tiers the shop stocks for `kind` at the player's level: the aimed tier
 *  plus the one above it, a cheaper top-up and a pricier fill-up to choose
 *  between (#1031, #1627). The top tier stands alone when nothing is above it. */
export const potionStock = (kind: PotionKind, lvl: number): PotionTier[] => {
  const tier = potionTier(kind, lvl);
  const above = POTION_TIERS[POTION_TIERS.indexOf(tier) + 1];
  return above ? [tier, above] : [tier];
};

/** Mob loot (the misc a kill leaves behind) sells for this many times the coin
 *  pile a mob of its own level drops, so it is a second source of gold
 *  alongside the pile rather than the main one. */
export const MISC_MULT = 2.5;

/** The mob that carries this misc, which is what prices it. */
export const mobForMisc = (name: string): MobType | undefined =>
  MOB_TYPES.find((m) => m.drops?.includes(name));

/** What a stack of one mob's loot is worth: 2.5x that mob's coin pile, so a
 *  Crab Leg is 25 gold and the top of the world's loot is worth thousands.
 *  It prices off the flat pile, not the rolled one, so the shop's offer for a
 *  Crab Leg doesn't change while you're looking at it. */
export const miscValue = (name: string): number =>
  Math.round(MISC_MULT * coinBase(mobForMisc(name)?.lvl ?? 1));

/** Coins a defeated enemy drops: an exponential 30 at Lv.1 to 1000 at Lv.100
 *  (the same curve as enemy HP), each pile 80–100% of that. */
export const COIN_1 = 30, COIN_100 = 1000;
/** The flat value of a mob's level, before the 80%-100% roll its pile gets. */
export const coinBase = (level: number): number => COIN_1 * (COIN_100 / COIN_1) ** levelCurve(level);
export const coinValue = (level: number, r = Math.random()): number =>
  Math.round(coinBase(level) * (0.8 + 0.2 * r));

export function dropCoins(m: Mob): void {
  queueDrop((dx) => {
    sameFloor();
    const y = m.y + m.h - 6;
    // it leaves the enemy and arcs out to its slot (#1439)
    drops.push({ x: m.x, y, vy: 0, v: coinValue(m.level), t: COIN_LIFE, landed: false, fly: flight(m.x, y, m.x + dx, y) });
  });
}

/** One cooldown per kind, so an MP potion doesn't lock out the HP one. */
export const potT: Record<PotionKind, number> = { hp: 0, mp: 0 };
let onFloor: Floor | null = null;
/** On a new floor, the piles left behind are gone. */
function sameFloor(): void {
  if (onFloor !== game.floor) { drops.length = 0; flying.length = 0; onFloor = game.floor; }
}

/** Fall, land, fade; pick up with X; drink with A / S. Call each step. */
export function updateEconomy(dt: number): void {
  sameFloor();
  for (let i = flying.length - 1; i >= 0; i--) if ((flying[i].t += dt) >= FLY_T) flying.splice(i, 1);
  for (let i = drops.length - 1; i >= 0; i--) {
    const c = drops[i];
    c.t -= dt;
    if (c.t <= 0) { drops.splice(i, 1); continue; }
    fallDrop(c, dt);
  }

  if (pressed('pick-up')) pickUp();
  potT.hp = Math.max(0, potT.hp - dt);
  potT.mp = Math.max(0, potT.mp - dt);
  if (pressed('hp-potion')) drink('hp');
  if (pressed('bolt-flurry')) drink('mp');
}

/** The pickup chirp sounds at most once per frame: gold (pickUp) and gear
 *  (updateGear) share the X press, and two coins on one frame stack up to
 *  twice the loudness (#1175). The first pickup of the frame sounds; the
 *  rest stay quiet. */
let coinAt = -1;
export function coinOnce(): void {
  if (game.time === coinAt) return;
  coinAt = game.time;
  sfx.coin();
}

/** Piles near your feet go into the wallet. Returns how many coins. */
export function pickUp(): number {
  const feet = player.y + player.h;
  let got = 0;
  for (let i = drops.length - 1; i >= 0; i--) {
    const c = drops[i];
    if (Math.abs(c.x - player.x) <= PICK_R && Math.abs(c.y - feet) <= 12) {
      got += c.v; drops.splice(i, 1);
      flying.push({ x: c.x, y: c.y, v: c.v, t: 0 });
    }
  }
  wallet.coins += got;
  bump('coins', got);
  if (got) { coinOnce(); feedMsg(`+${got} Gold`, { col: FEED_GAIN, low: true }); queueGold(got); } // the party earns a 10% share (see party.ts)
  return got;
}

/** The most efficient potion to drink with `missing` left on the bar (#1384):
 *  the largest tier carried whose heal fits the gap without overhealing it;
 *  when every tier carried would overheal, the smallest carried. Undefined
 *  when none of the kind is carried. */
export function bestPotion(kind: PotionKind, missing: number): PotionStack | undefined {
  const carried = inventory.filter((s): s is PotionStack => s.what === 'potion' && s.potion === kind && s.count > 0);
  if (!carried.length) return undefined;
  const byHeal = [...carried].sort((a, b) => POTION_HEAL[a.tier] - POTION_HEAL[b.tier]);
  let pick = byHeal[0]; // the smallest carried: the pick when every tier overheals
  for (const s of byHeal) if (POTION_HEAL[s.tier] <= missing) pick = s;
  return pick;
}

/** The potion the A and S keys would drink right now, and the HUD's slot shows
 *  (#1384): the most efficient tier for the bar's missing amount. */
export function potionPick(kind: 'hp' | 'mp'): PotionStack | undefined {
  const cur = kind === 'hp' ? player.hp : player.mp, max = kind === 'hp' ? player.hpMax : player.mpMax;
  return bestPotion(kind, max - cur);
}

/** Drink a potion (if you have one, need it, and aren't still drinking).
 *  The key drinks the most efficient potion for the gap (#1384): the largest
 *  tier carried that fits the bar's missing amount without overhealing it. */
export function drink(kind: 'hp' | 'mp'): boolean {
  const stack = potionPick(kind);
  const cur = kind === 'hp' ? player.hp : player.mp, max = kind === 'hp' ? player.hpMax : player.mpMax;
  if (!stack || cur >= max || potT[kind] > 0 || player.hp <= 0) return false;
  const tier = stack.tier;
  useOne(stack); // the last swig takes the slot with it
  potT[kind] = POTION_CD;
  const v = Math.min(max, cur + POTION_HEAL[tier]);
  if (kind === 'hp') player.hp = v; else player.mp = v;
  sfx.potion();
  game.fx.push({ type: 'hit', x: player.x, y: player.y + 6, t: 0.2 });
  return true;
}

/** How much of a kind's lockout is left (1 just after a drink, 0 when it's
 *  ready): the corner slot sweeps its icon down over it. */
export const potionSweep = (kind: PotionKind): number => potT[kind] / POTION_CD;

/** A click on one of the corner slots drinks that potion, as its key does. */
export function potionTap(x: number, y: number): boolean {
  const kind = (['hp', 'mp'] as PotionKind[]).find((k) => hits(potionSlot(k), x, y));
  if (!kind) return false;
  drink(kind);
  return true;
}

/* ---------------- NPCs and the shop ---------------- */

/** How close (px) you must stand to talk (clear of the deck's portal and ladder). */
export const NPC_R = 8;

/** The NPC you're standing next to, if any. */
export function npcNear(): Npc | null {
  const feet = player.y + player.h;
  return (game.floor.npcs ?? []).find((n) => Math.abs(n.x - player.x) < NPC_R && Math.abs(n.y - feet) < 6) ?? null;
}

/** The shop window (open while browsing; the world waits). `sel` indexes
 *  whichever list is showing, and `selling` picks the list: the shop's stock
 *  to buy from, your bag to sell from. `qty`/`qtyOpen` hold the quantity
 *  dialog over the window (#1516): the two-digit count Z confirms for a buy
 *  or a sell. */
export const shop = { open: false, sel: 0, selling: false, qty: 1, qtyOpen: false };
/** A line in the shop window. Potions are always stocked; the
 *  gear rows are made for the town you are standing in (see shopStock).
 *  The sell list uses the same shape for a row of your bag (see sellList). */
export interface ShopRow {
  kind: ShopKind;
  name: string;
  /** The key that drinks it, shown next to a potion. */
  key: string;
  desc: string;
  /** Coins it costs to buy (and, on the sell side, what he pays). */
  price: number;
  /** Gear rows carry the actual piece on offer. */
  item?: GearItem;
  /** Potion rows say which tier they are; the shop stocks the town's own. */
  tier?: PotionTier;
  /** Sell rows: the grid slot the item comes out of. */
  slot?: number;
  /** Sell rows: how many you carry (a potion stack; gear is one). */
  count?: number;
  /** Priced in snowflakes instead of coins (Santa's event weapons, #1580). */
  snow?: boolean;
  /** A hat row: the player hat it buys and puts on (Santa's jolly hat, #1677). */
  hat?: number;
  /** A pet-food row: the keeper's food, stocked here too (#1709). */
  food?: boolean;
  /** Santa's jolly gift box (#1783): it opens on purchase into a random scroll. */
  gift?: boolean;
}

/** A stock row for one tier of one kind of potion: the tier is required. */
export interface PotionStock extends ShopRow { kind: 'hp' | 'mp'; tier: PotionTier; item?: undefined }

export type ShopKind = 'hp' | 'mp' | 'weapon' | 'armor' | 'misc';

/** Gear costs more the higher up the world it is made for, and a weapon costs
 *  more than the armour piece it is paired with. */
export const gearPrice = (lvl: number, kind: GearKind = 'weapon'): number =>
  kind === 'weapon' ? 40 + lvl * 25 : 30 + lvl * 20;

/** What the shopkeeper pays for a stock row: half what it costs to buy. */
export const sellPrice = (row: ShopRow): number => Math.round(row.price / 2);

/** How many of a stock row you carry: the whole stack for a potion or the
 *  pet food, the matching pieces lying in the grid for a piece of gear. */
export const stockCount = (row: ShopRow): number =>
  row.item ? inventory.filter((s) => s.what === 'gear' && s.gear.name === row.name).length
    : row.food ? foodCount()
      : row.tier ? potionCount(row.kind as 'hp' | 'mp', row.tier)
        : wallet[row.kind as 'hp' | 'mp'];

/* ---------------- selling the whole bag ----------------
   The shopkeeper buys anything, not just the five things he stocks, so the
   sell list is the inventory grid itself: one row per slot, priced off that
   item's own value. A potion stack is a single row that peels one at a time. */

/** What an item is worth new: gear by the level it was made for and its kind,
 *  a potion or pet food by its shelf price, mob loot by the coin pile its mob drops. */
export const itemValue = (item: Sellable): number =>
  item.what === 'food' ? FOOD_PRICE
  : item.what === 'gear' ? gearPrice(item.gear.lvl, item.gear.kind)
    : item.what === 'potion' ? potionPrice(item.potion, item.tier) : miscValue(item.trophy);

/** What the shopkeeper pays for one of them: half its value, mob loot whole. */
export const itemSellPrice = (item: Sellable): number =>
  item.what === 'trophy' ? itemValue(item) : Math.round(itemValue(item) / 2);

/** The line under an item's name: what it does. */
export const itemDesc = (item: Sellable): string =>
  item.what === 'potion' ? `RESTORES ${POTION_HEAL[item.tier]} ${item.potion.toUpperCase()}`
    : item.what === 'trophy' ? 'A MISC'
    : item.what === 'food' ? 'FEEDS YOUR PET'
      : item.gear.kind === 'weapon' ? `${Math.round(weaponWatt(item.gear))} WATT`
        : `DEF ${Math.round(armorDef(item.gear))}`;

/** The shop's sell list: everything in the bag, in the grid's own order, so a
 *  mob's drop sells in any town. A stack's rows carry its count; a quantity
 *  picks how many peel. */
export function sellList(): ShopRow[] {
  const rows: ShopRow[] = [];
  inventory.forEach((item, slot) => {
    if (item.what === 'powder' || item.what === 'scroll') return; // not sold (#821)
    rows.push({
      kind: item.what === 'gear' ? item.gear.kind : item.what === 'potion' ? item.potion : 'misc',
      name: item.what === 'gear' ? item.gear.name
        : item.what === 'potion' ? `${item.tier.toUpperCase()} ${item.potion.toUpperCase()} POTION`
        : item.what === 'food' ? 'PET FOOD' : item.trophy,
      key: '',
      desc: itemDesc(item),
      price: itemSellPrice(item),
      item: item.what === 'gear' ? item.gear : undefined,
      slot,
      count: item.what === 'gear' ? 1 : item.count,
    });
  });
  return rows;
}

/** The list the window shows right now: the shop's stock, or your bag. */
export const shopRows = (): ShopRow[] => (shop.selling ? sellList() : shopStock());

/** The shopkeeper's stock: the potion tiers aimed at the player's own level,
 *  and the pet food the keeper also sells (#1709, #1627). Gear is the
 *  blacksmith's trade (#1766), bar Santa's event piece. */
export function shopStock(): ShopRow[] {
  // Santa (#1580) keeps a regular shop, but the only gear he sells is the event's
  const santa = isTown(game.floor.place) && !!townById(game.floor.place.town).gate;
  const pots = (['hp', 'mp'] as const).flatMap<PotionStock>((potion) =>
    potionStock(potion, player.level).map((tier) => ({
      kind: potion, tier,
      name: `${tier.toUpperCase()} ${potion.toUpperCase()} POTION`,
      key: potion === 'hp' ? 'A' : 's',
      desc: itemDesc({ what: 'potion', potion, tier, count: 1 }),
      price: potionPrice(potion, tier),
    })));
  // the pet food the keeper sells, stocked here too at its own price (#1709)
  const food: ShopRow = { kind: 'misc', name: 'PET FOOD', key: '', price: FOOD_PRICE, food: true,
    desc: itemDesc({ what: 'food', count: 1 }) };
  if (santa) return [
    ...pots,
    ...EVENT_GEAR.map((piece): ShopRow => {
      const item: GearItem = { ...piece };
      return { kind: piece.kind, name: item.name, key: '', price: SNOW_PRICES[item.name], snow: true, item,
        desc: `${itemDesc({ what: 'gear', gear: item })} - LV.${item.lvl}` };
    }),
    // the jolly hat (#1677): bought in snowflakes, worn from then on, all year
    { kind: 'misc', name: 'JOLLY HAT', key: '', price: SNOW_HAT_PRICE, snow: true, hat: EVENT_HAT, count: 1,
      desc: 'A JOLLY HAT FOR FESTIVE HEADS' },
    // the jolly gift box (#1783): opened on the spot into a random scroll
    { kind: 'misc', name: 'JOLLY GIFT BOX', key: '', price: GIFT_PRICE, snow: true, gift: true,
      desc: 'OPENS INTO A RANDOM SCROLL' },
    food,
  ];
  return [...pots, food];
}

/* ---------------- the sage (respec) ----------------
   One NPC in each job's town (see sage.ts), three services: advance to his
   job, or reset the skills or the stats, both paid in coins. The reset zeroes the skills (Quick
   Shot stays) and hands back the whole SP budget the level entitles
   you to, rather than refunding what was spent. */

/** The sage's window (open while browsing; the world waits). */
export const trainer = { open: false, sel: 0 };

/** What the reset costs: a real sink on the run, not a token fee (a mob drops
 *  10G at Lv.1 to 1000G at Lv.100), and one payment however many points come
 *  back (see #848). */
export const RESPEC_PRICE = 10000;

/** Every skill point earned so far: +1 every SKILL_PICK_EVERY levels, the
 *  cadence levelUp actually grants (see state.ts). The reset restores to this. */
export const spForLevel = (level: number): number => Math.floor(level / SKILL_PICK_EVERY);

/** Zero the build: Quick Shot (and the other starting skills) stay, and the
 *  AP and SP come back as if freshly earned at this level. */
export function resetPoints(): boolean {
  if (wallet.coins < RESPEC_PRICE) return false;
  player.ap += STAT_KEYS.reduce((n, k) => n + player.stats[k], 0);
  STAT_KEYS.forEach((k) => { player.stats[k] = 0; });
  player.sp = spForLevel(player.level);
  (Object.keys(player.ranks) as SkillKey[]).forEach((k) => { player.ranks[k] = startsLearned(k); });
  recalcStats();
  wallet.coins -= RESPEC_PRICE;
  sfx.coin();
  return true;
}

/** Take back the stat points, keeping the skills: the same price, one payment
 *  however many points come back (see #848). The points go in the AP pool. */
export function resetStatPoints(): boolean {
  if (wallet.coins < RESPEC_PRICE) return false;
  player.ap += STAT_KEYS.reduce((n, k) => n + player.stats[k], 0);
  STAT_KEYS.forEach((k) => { player.stats[k] = 0; });
  recalcStats();
  wallet.coins -= RESPEC_PRICE;
  sfx.coin();
  return true;
}

/** Is this a hat row you have already bought (#1726): the shop shows it greyed
 *  out as yours and no longer sells it — a stylist puts it back on. */
export const hatOwned = (row: ShopRow): boolean =>
  row.hat !== undefined && isUnlocked('hat', row.hat, myLook().body);

/** Can you pay for a row: its price in coins, or in snowflakes (#1580). A hat
 *  you have already bought is yours to put on for nothing (#1677). */
export const affords = (row: ShopRow): boolean =>
  (row.snow ? wallet.snow : wallet.coins) >= (hatOwned(row) ? 0 : row.price);

/** Buy one of the row's item; false if you can't afford it or can't carry more. */
export function buy(row: ShopRow): boolean {
  if (!affords(row)) return false;
  // Santa's jolly hat (#1677): pay in snowflakes, put it on, and it is yours
  // for good — every stylist offers it from then on, for nothing.
  if (row.hat !== undefined) {
    wallet.snow -= hatOwned(row) ? 0 : row.price;
    setMyLook({ ...myLook(), hat: row.hat });
    unlockHat(row.hat);
    sfx.coin();
    return true;
  }
  // the jolly gift box (#1783): it opens at once, its scroll going straight
  // into your scroll stacks; with no room for it, nothing is paid
  if (row.gift) {
    const { line, tier } = giftScroll();
    if (!addScroll(line, tier)) return false;
    wallet.snow -= row.price;
    feedMsg(`+${scrollLabel(line, tier)}`, { col: FEED_ITEM });
    return true;
  }
  // pet food (#1709): into the bag's food stack, the same trade the keeper makes
  if (row.food) {
    if (!addFood()) return false; // the bag is full
    wallet.coins -= row.price;
    return true;
  }
  // gear goes straight into the inventory grid (see gear.ts)
  if (row.item) {
    if (!equip({ ...row.item })) return false; // the grid is full
    if (row.snow) wallet.snow -= row.price; else wallet.coins -= row.price;
    return true;
  }
  const pot = row.kind as 'hp' | 'mp';
  if (!addPotion(pot, 1, row.tier ?? 'tiny')) return false; // the stack is full
  wallet.coins -= row.price;
  return true;
}

/** True when this piece would raise your stats if you wore it: its WATT over
 *  your better hand's WATT, its DEF over your DEF (bare fists already count as
 *  your WATT and bare skin as 0 DEF — see bestWeaponWatt and gearDef in
 *  gear.ts). */
export const beatsEquipped = (g: GearItem): boolean =>
  g.kind === 'weapon' ? weaponWatt(g) > bestWeaponWatt() : armorDef(g) > gearDef();

/** What the compare panel puts side by side (#1327): the piece you wear in a
 *  slot — for a weapon, your better hand's (#901) — against the piece the
 *  selected row carries — a buy row's stock piece or a sell row's bag piece.
 *  Null when the row is not gear. */
export interface ShopCompare {
  kind: GearKind;
  /** The piece you wear in that slot; null when the slot is bare. */
  equipped: GearItem | null;
  /** The selected row's piece. */
  offered: GearItem;
}

/** The compare panel's subject for the row the cursor is on, or null. */
export function shopCompare(): ShopCompare | null {
  const g = shopRows()[shop.sel]?.item;
  if (!g || (g.kind !== 'weapon' && g.kind !== 'armor')) return null;
  return { kind: g.kind, equipped: g.kind === 'weapon' ? bestWeapon() : gear.armor, offered: g };
}

/** Z on a sell row: gear asks first (#1718, #1221) — it does not stack, so
 *  the x1 quantity dialog is skipped and the confirm dialog asks instead; a
 *  piece that would beat what you wear says so. Potions, pet food and
 *  trophies keep the quantity dialog: `n` is its count (#1516), a stack
 *  peeling one at a time up to what the bag holds. The sale chirps once,
 *  not once per item (#1626). */
function sellRow(row: ShopRow, n = 1): void {
  const g = row.item;
  if (g) {
    const raises = beatsEquipped(g);
    openConfirm(raises ? `SELL THIS GEAR? IT WOULD RAISE YOUR ${g.kind === 'weapon' ? 'WATT' : 'DEF'}`
      : 'SELL THIS GEAR?', () => {
      if (sell(row)) sfx.coin();
    });
    return;
  }
  let sold = false;
  for (let i = 0; i < n; i++) {
    if (!sell(row)) break;
    sold = true;
  }
  if (sold) sfx.coin();
}

/** Sell one of the row's item: a whole piece off the grid, one potion, food
 *  or trophy off its stack. The rows come from the bag, so the row is there
 *  as long as the window's cursor points at it. */
export function sell(row: ShopRow): boolean {
  const slot = inventory[row.slot ?? -1];
  if (!slot) return false;
  if (slot.what === 'potion' || slot.what === 'food' || slot.what === 'trophy') {
    if (slot.count <= 0) return false;
    useOne(slot); // the last one sold takes the slot with it
  } else inventory.splice(row.slot!, 1);
  wallet.coins += row.price;
  return true;
}

/** Up beside an NPC talks to them (the shopkeeper opens the shop). */
export function talk(): boolean {
  if (!player.onGround || player.climb || !pressed('up')) return false;
  const n = npcNear();
  if (!n) return false;
  if (n.kind === 'shop') { shop.open = true; shop.sel = 0; shop.selling = false; shop.qty = 1; shop.qtyOpen = false; }
  if (n.kind === 'sage') { trainer.open = true; trainer.sel = 0; }
  if (n.kind === 'pets') openPetShop();
  if (n.kind === 'stylist') openStylist(placeName(outside(game.floor.place))); // the town's own name, from inside the salon too
  if (n.kind === 'board') openBoard(lastTown(game.floor.place));
  if (n.kind === 'chairs') openChairShop();
  if (n.kind === 'smith') openSmith();
  sfx.npc(); // you hear the window open, not just see it
  return true;
}

/** A click on the shop's BUY / SELL tab bar switches sides (the tabs are
 *  clickable, as the Esc menu's strip is). */
export function shopTap(x: number, y: number): void {
  if (shop.qtyOpen) return; // the quantity dialog holds the window (#1516)
  for (const selling of [false, true]) {
    const r = shopTabBox(selling);
    if (!hits(r, x, y)) continue;
    if (shop.selling !== selling) sfx.nav();
    shop.selling = selling; shop.sel = 0; return;
  }
}

/** Flip the counter between buying and selling. The cursor crosses over to
 *  that same thing on the other side, when you carry one. */
function cross(d: -1 | 1): void {
  const cur = shopRows()[shop.sel];
  shop.selling = d === 1;
  const next = shopRows(), same = cur ? next.findIndex((r) => r.kind === cur.kind) : -1;
  shop.sel = same >= 0 ? same : 0;
}

/** Shop input: Left/Right flip the window between the stock you buy from and
 *  the bag you sell to, Up/Down pick a row, Z (or X) opens that row's quantity
 *  dialog (#1516), Esc closes. */
export function shopInput(dt: number): void {
  if (shop.qtyOpen) { qtyInput(dt); return; }
  if (pressed('left') || pressed('right')) { cross(pressed('right') ? 1 : -1); sfx.nav(); return; }
  const rows = shopRows(), n = rows.length;
  if (!n) { if (pressed('escape')) { shop.open = false; sfx.cancel(); } return; }
  shop.sel = Math.min(shop.sel, n - 1);
  if (pressed('up')) { shop.sel = (shop.sel + n - 1) % n; sfx.nav(); }
  if (pressed('down')) { shop.sel = (shop.sel + 1) % n; sfx.nav(); }
  if (pressed('double-shot') || pressed('enter') || pressed(' ') || pressed('x')) openQty();
  if (pressed('escape')) { shop.open = false; sfx.cancel(); }
}

/** The most the quantity dialog can take for a row (#1516): gear is a single
 *  item; on the sell side a potion, pet food or trophy stack peels one at a
 *  time, up to what the bag holds; on the buy side the wallet caps it at what
 *  it can cover. At most 99. */
export function qtyMax(row: ShopRow): number {
  if (row.item) return 1;
  if (row.hat !== undefined) return 1; // one hat is one hat (#1677)
  if (shop.selling) {
    const item = row.slot !== undefined ? inventory[row.slot] : undefined;
    return item?.what === 'potion' || item?.what === 'food' || item?.what === 'trophy'
      ? Math.min(99, row.count ?? 1) : 1;
  }
  return Math.min(99, Math.floor((row.snow ? wallet.snow : wallet.coins) / row.price));
}

/** Z on a row opens its quantity dialog (#1516): the two-digit count starts
 *  at 01, bounded by the row's own caps (see qtyMax). On the buy side, a row
 *  you cannot afford a single one of plays the back-out sound instead (#1663),
 *  and a hat you have already bought is not for sale at all (#1726).
 *  Gear on the sell side skips the pointless x1 dialog and asks the confirm
 *  dialog instead (#1718). */
function openQty(): void {
  const row = shopRows()[shop.sel];
  if (!row) return;
  if (!shop.selling && (hatOwned(row) || !affords(row))) { sfx.cancel(); return; }
  if (shop.selling && row.item) { sfx.confirm(); sellRow(row); return; }
  shop.qty = 1;
  shop.qtyOpen = true;
  sfx.nav();
}

/** Moves the quantity dialog's count by `step` in direction `dir` (#1621):
 *  mid-range, a step that would pass an end lands on it; from an end, the next
 *  press wraps to the other end — the same wrap Up/Down do. */
export function stepQty(qty: number, dir: 1 | -1, step: number, max: number): number {
  const next = qty + dir * step;
  if (next > max) return qty >= max ? 1 : max;
  if (next < 1) return qty <= 1 ? max : 1;
  return next;
}

/** A quantity dialog's count after this frame's arrows (#1516, #1621): Up/Down
 *  step it by one and Left/Right by ten, held on the menu repeat, wrapping at
 *  1 and `max` (see stepQty). Every how-many dialog shares these keys. */
export function qtyArrows(qty: number, max: number, dt: number): number {
  const steps = [['down', -1, 1], ['up', 1, 1], ['left', -1, 10], ['right', 1, 10]] as const;
  for (const [key, dir, step] of steps) {
    if (!repeated(key, dt)) continue;
    qty = stepQty(qty, dir, step, max);
    sfx.nav();
  }
  return qty;
}

/** The quantity dialog's keys (#1516, #1621): Up/Down step the count by one and
 *  Left/Right by ten — held, on the menu repeat, and wrapping at both ends (see
 *  stepQty) — Z trades the count, Esc backs out to the row. */
function qtyInput(dt: number): void {
  const row = shopRows()[shop.sel];
  shop.qty = qtyArrows(shop.qty, row ? Math.max(1, qtyMax(row)) : 1, dt);
  if (pressed('double-shot') || pressed('enter') || pressed(' ') || pressed('x')) {
    shop.qtyOpen = false;
    if (!row) return;
    sfx.confirm();
    if (shop.selling) sellRow(row, shop.qty);
    else for (let i = 0; i < shop.qty; i++) if (!buy(row)) break; // coins only leave for what arrives
    return;
  }
  if (pressed('escape')) { shop.qtyOpen = false; sfx.cancel(); }
}

/** The sage's menu rows: the job to take (when one is ready), then the two
 *  resets. RESKILL takes the skill points, RESTAT (see #848) the stat points. */
export const SAGE_ITEMS = ['ADVANCE', 'RESKILL', 'RESTAT'];

export function trainerInput(): void {
  const n = SAGE_ITEMS.length;
  if (pressed('up')) { trainer.sel = (trainer.sel + n - 1) % n; sfx.nav(); }
  if (pressed('down')) { trainer.sel = (trainer.sel + 1) % n; sfx.nav(); }
  if (confirmed()) {
    sfx.confirm();
    const row = SAGE_ITEMS[trainer.sel];
    if (row === 'RESTAT') resetStatPoints();
    else if (row === 'RESKILL') resetPoints();
    else visitSage(hereSage()!);
  }
  if (pressed('escape') || pressed('pick-up')) { trainer.open = false; sfx.cancel(); }
}

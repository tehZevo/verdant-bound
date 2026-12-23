import { cheer, loadCheer } from './cheer';
import { resetWallet, START_POTIONS, wallet } from './economy';
import { EVENT_GEAR, JOLLY_REPEATERS } from './event';
import { cleanPlace, lastTown, START, START_TOWN, type Place } from './world';
import { loadQuests, quests } from './quests';
import type { Quest } from './quests';
import { clearPets, loadPets, pet, type PetCustoms, type PetKind } from './pets';
import { chair, clearChair, loadChair, type ChairKind } from './chairs';
import { gear, gearFor, scrollSlots, type AppliedScroll } from './gear';
import { CARRY_MAX, inventory, SLOTS } from './inventory';
import type { GearSlot, Item } from './inventory';
import type { GearItem, GearKind } from './gear';import { runBonus } from './achievements';
import { LEGACY_KEYS, POWDERS, SCROLL_LINES, SCROLL_TIER_LIST, SKILLS } from './config';
import { game, player } from './state';
import { expToNext, jobOf, MAX_LEVEL, recalcStats, STAT_KEYS, upgradesOf } from './progress';
import type { ScrollLine, ScrollTier, SkillKey } from './types';

/* ============================================================
   SAVE / LOAD
   Progress lives in localStorage under one versioned key: level,
   EXP, unspent AP/SP, core stats, learned skills (which also records
   the upgrade branch taken) and the floor. Saved every few seconds
   while playing and when the page is hidden or closed. Loading
   validates every field, so a corrupt or hand-edited save is
   ignored (or clamped) instead of breaking the game.
   ============================================================ */

const KEY = 'archer-game:save';
const VERSION = 14; // 6: the bag is a 30-slot grid; 7: SPI and LUK merge into WIS; 8: potions are one of four tiers; 9: the 1-60 is six ten-level paths; 10: the 1-60 is twelve five-level areas; 11: gear carries its applied scrolls (#1500); 12: the stats and status scroll lines split, the 10% tier is 30% (#1776); 13: the Lv.60 Candy Canes are the Jolly Repeaters (#1782); 14: the second weapon slot, the right hand (#901)
export const SAVE_EVERY = 5; // s between autosaves

export interface SaveData {
  v: number;
  level: number;
  exp: number;
  ap: number;
  sp: number;
  stats: Record<string, number>;
  ranks: Record<string, boolean>;
  /** The job the Sage has advanced you to (absent: the 1st). */
  job?: number;
  /** The town you resume in (its id, see world.ts): the latest one you passed. */
  town: string;
  /** Coins (absent in older saves: start empty). The potions are a stack in `inv`. */
  coins?: number;
  /** Snowflakes, the Christmas event's currency (#1580); absent in older saves. */
  snow?: number;
  /** v5 and earlier: the potions, before the grid held them as stacks. */
  potions?: { hp: number; mp: number };
  /** Active quests (absent in older saves: none). */
  quests?: Quest[];
  /** This run's pet license, and the pet following you (absent: none). The
   *  pets you own are kept apart, for every run (see pets.ts). */
  petLicense?: boolean;
  petKind?: PetKind | null;
  /** Each owned pet's chosen customizations (absent: the kind's defaults). */
  petCustoms?: PetCustoms;
  /** The pet upgrades you've bought. */
  petBought?: (keyof PetCustoms)[];
  /** The pet hats you've bought, and the one worn (absent: none). */
  petHats?: number[];
  petHat?: number;
  /** s left of the food the pet last ate. */
  petFed?: number;
  /** Each owned pet's XP this run (absent: none yet). */
  petXp?: Partial<Record<PetKind, number>>;
  /** The chairs you own (absent in older saves: the single `chair`). */
  chairs?: ChairKind[];
  /** The chair you carry (absent: none). */
  chair?: ChairKind | null;
  /** cheers held and recharging, and any cheer buff on you (see cheer.ts) */
  cheer?: { n: number; since: number; until: number; from: string };
  /** The equipped weapons and armor (absent in older saves: nothing worn).
   *  The right hand (`offhand`) is absent in v13 and earlier saves (#901). */
  gear?: { weapon: GearItem | null; armor: GearItem | null; offhand?: GearItem | null };
  /** v5 and earlier: spare gear in a 4-slot bag, before the grid replaced it. */
  bag?: GearItem[];
  /** What the 30-slot grid holds (absent in older saves: an empty grid). */
  inv?: Item[];
  /** Areas whose boss you've beaten (absent in older saves: none). */
  bossesBeaten?: string[];
  /** Towns you've reached, which the summit portal warps to (absent in older
   *  saves: just the one you resume in). */
  visited?: string[];
}

/** localStorage when available (absent in headless tests unless stubbed). */
const store = (): Storage | null => {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
};

export function snapshot(): SaveData {
  return {
    v: VERSION,
    level: player.level, exp: Math.floor(player.exp), ap: player.ap, sp: player.sp,
    stats: { ...player.stats }, ranks: { ...player.ranks }, job: player.job.job,
    town: lastTown(game.floor.place),
    coins: wallet.coins,
    snow: wallet.snow,
    quests: quests.map((q) => ({ ...q })),
    petLicense: pet.licensed, petKind: pet.kind, petCustoms: pet.customs, petBought: [...pet.bought], petHats: [...pet.hats], petHat: pet.hat, petFed: pet.fed, petXp: { ...pet.xp },
    chairs: [...chair.owned],
    chair: chair.kind,
    gear: { weapon: gear.weapon, offhand: gear.offhand, armor: gear.armor },
    inv: inventory.map((i) => ({ ...i }) as Item),
    cheer: { ...cheer },
    bossesBeaten: [...game.bossesBeaten],
    visited: [...game.visited],
  };
}

/** Rebuild a saved piece of gear, discarding anything malformed. It snaps
 *  down to its step on the ladder (a level 7 Spanners is the level 5 pair)
 *  and keeps the scrolls applied to it, truncated to its step's slots. */
const cleanGear = (v: unknown, kind: GearKind): GearItem | null => {
  const i = v as GearItem | undefined;
  if (!i || i.kind !== kind || !i.name) return null;
  // an event piece (#1580) keeps its own name; the rest are rebuilt off the ladder
  const own = EVENT_GEAR.find((g) => g.kind === kind && g.name === i.name);
  const item: GearItem = own ? { ...own } : gearFor(kind, int(i.lvl, 1, MAX_LEVEL, 1));
  item.scrolls = cleanScrolls(i.scrolls, item);
  return item;
};

/** Rebuild a piece's saved scrolls, discarding anything malformed and
 *  anything past its step's slot count. */
const cleanScrolls = (v: unknown, item: GearItem): AppliedScroll[] | undefined => {
  if (!Array.isArray(v)) return undefined;
  const out: AppliedScroll[] = [];
  for (const s of v as AppliedScroll[]) {
    if (out.length >= scrollSlots(item)) break;
    if (s && SCROLL_LINES.includes(s.line) && SCROLL_TIER_LIST.includes(s.tier))
      out.push({ line: s.line, tier: s.tier, ok: !!s.ok });
  }
  return out.length ? out : undefined;
};

/** Rebuild one inventory slot (a piece of gear, or a stack). An
 *  empty stack is dropped, so the bag never loads one. */
const cleanItem = (v: unknown): Item | null => {
  const i = v as Item | undefined;
  if (i && i.what !== 'gear' && !(int(i.count, 0, CARRY_MAX, 0) > 0)) return null;
  if (i?.what === 'potion') return { what: 'potion', potion: i.potion === 'mp' ? 'mp' : 'hp', tier: i.tier ?? 'tiny', count: int(i.count, 0, CARRY_MAX, 0) };
  if (i?.what === 'food') return { what: 'food', count: int(i.count, 0, CARRY_MAX, 0) };
  if (i?.what === 'trophy' && i.trophy) return { what: 'trophy', trophy: String(i.trophy), count: int(i.count, 0, CARRY_MAX, 0) };
  if (i?.what === 'powder' && POWDERS.includes(i.powder)) return { what: 'powder', powder: i.powder, count: int(i.count, 0, CARRY_MAX, 0) };
  if (i?.what === 'scroll' && SCROLL_LINES.includes(i.line) && SCROLL_TIER_LIST.includes(i.tier)) {
    return { what: 'scroll', line: i.line, tier: i.tier, count: int(i.count, 0, CARRY_MAX, 0) };
  }
  const slot = i?.what === 'gear' ? i : undefined;
  const gear = cleanGear(slot?.gear, slot?.gear.kind === 'armor' ? 'armor' : 'weapon');
  return gear ? { what: 'gear', gear } : null;
};

const int = (v: unknown, lo: number, hi: number, dflt: number): number => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : dflt;
};


/** v12 (#1776) split the all-stats line into DEX/VIT/WIS and the status line
 *  into burn/poison/chill, and made the 10% tier 30%. An old stats scroll
 *  becomes a DEX one, an old status scroll a burn one, and a 10% scroll a 30%
 *  one, in the bag and on every piece of gear. */
const OLD_LINES: Record<string, ScrollLine> = { stats: 'dex', status: 'burn' };
const OLD_TIERS: Record<string, ScrollTier> = { '10': '30' };
function renameScrolls(d: SaveData): void {
  const fix = (s: { line: ScrollLine; tier: ScrollTier }): void => {
    s.line = OLD_LINES[s.line] ?? s.line;
    s.tier = OLD_TIERS[s.tier] ?? s.tier;
  };
  const fixGear = (g: GearItem | null | undefined): void => g?.scrolls?.forEach(fix);
  fixGear(d.gear?.weapon);
  fixGear(d.gear?.armor);
  for (const i of d.inv ?? []) {
    if (i?.what === 'scroll') fix(i);
    if (i?.what === 'gear') fixGear(i.gear);
  }
}

/** v13 (#1782) moved the Candy Canes down to Lv.30 and made the Jolly
 *  Repeaters the Lv.60 event weapon: Candy Canes bought as the Lv.60 pair
 *  become the Jolly Repeaters, scrolls and all, worn or in the bag. */
function renameCanes(d: SaveData): void {
  const fix = (g: GearItem | null | undefined): void => { if (g?.name === 'Candy Canes') g.name = JOLLY_REPEATERS.name; };
  fix(d.gear?.weapon);
  for (const i of d.inv ?? []) if (i?.what === 'gear') fix(i.gear);
}

/** Bring a save written by an older VERSION up to the current shape, so a
 *  format change keeps your run instead of resetting it. Each bump adds a
 *  case here; the fields every version shares (level, exp, ranks) pass
 *  through untouched. */
export function migrate(d: SaveData): SaveData {
  const v = d.v ?? 0;
  // a save written before the key rename stores the terse codes; map them to
  // the current slugs (RA, the retired Rising Arrow, folds into Double Shot).
  if (d.ranks) d.ranks = Object.fromEntries(
    Object.entries(d.ranks).map(([k, val]) => [LEGACY_KEYS[k] ?? k, val]));
  if (v >= VERSION) return d;
  // v2 and earlier saved a global stage number; v3 replaced it with a town id
  if (v < 3 && !d.town) d.town = 'mossgate';
  // v9 is the rebuilt 1-60: six ten-level paths replace the old 23, so a save
  // from the old map starts over at the bottom. Its level, gear and quests stay.
  if (v < 9) d.town = START_TOWN;
  // v10 is the twelve five-level areas: the old six paths are gone, so an old
  // save starts over from the beginning rather than pointing at a place that no
  // longer exists.
  if (v < 10) return { v: VERSION, level: 1, exp: 0, ap: 0, sp: 0, stats: {}, ranks: {}, town: START_TOWN };
  // v3 had no starting kit; v4 gives you potions, so an old save keeps what it stored
  // v4 stored the old skill ids: LEGACY_KEYS maps them to the slugs (above)
  // v5 carried a 4-slot bag and separate potion counts; v6 is one grid of both
  if (v < 6 && !d.inv) {
    d.inv = [
      ...(d.bag ?? []).map((g): GearSlot => ({ what: 'gear', gear: g })),
      { what: 'potion', potion: 'hp', tier: 'tiny', count: d.potions?.hp ?? START_POTIONS },
      { what: 'potion', potion: 'mp', tier: 'tiny', count: d.potions?.mp ?? START_POTIONS },
    ];
  }
  // v7 merges SPI and LUK into one WIS; an old save keeps its better investment
  if (v < 7 && d.stats && d.stats.wis === undefined)
    d.stats.wis = Math.max(d.stats.spi ?? 0, d.stats.luk ?? 0);
  if (v < 12) renameScrolls(d);
  if (v < 13) renameCanes(d);
  // v14 (#901) gave a second weapon slot: an older save's weapon is copied
  // into the right hand, its scrolls stripped, so the averaged watt and the
  // attack bonuses read exactly as they did before
  if (v < 14 && d.gear) d.gear.offhand = d.gear.weapon ? { ...d.gear.weapon, scrolls: undefined } : null;
  d.v = VERSION;
  return d;
}

/** Apply a save to the player; returns the place to resume on, or null if the save is unusable. */
export function apply(d: unknown): Place | null {
  if (!d || typeof d !== 'object') return null;
  const s = migrate(d as SaveData);
  player.level = int(s.level, 1, MAX_LEVEL, 1);
  player.expNext = expToNext(player.level);
  player.exp = int(s.exp, 0, player.expNext - 1, 0);
  player.ap = int(s.ap, 0, 999, 0);
  player.sp = int(s.sp, 0, 999, 0);
  for (const k of STAT_KEYS) player.stats[k] = int(s.stats?.[k], 0, 999, 0);
  for (const k of Object.keys(SKILLS) as SkillKey[]) {
    if (s.ranks && k in s.ranks) player.ranks[k] = !!s.ranks[k];
  }
  // Double Shot is the starter Z attack now (#1360): a pre-change save keeps
  // its ranks, except a low-level character is given the starter they'd have
  // begun with. Lv.10 and up are past the starter phase and keep what they have.
  if (player.level < 10) player.ranks['double-shot'] = true;
  // a slot can hold only one upgrade branch: if a save claims several, keep the first
  for (const base of Object.keys(SKILLS) as SkillKey[]) {
    const taken = upgradesOf(base).filter((u) => player.ranks[u]);
    taken.slice(1).forEach((u) => { player.ranks[u] = false; });
  }
  player.job = jobOf(s.job, player.level);
  recalcStats();
  player.hp = player.hpMax; player.mp = player.mpMax;
  wallet.coins = int(s.coins, 0, 1e9, 0);
  wallet.snow = int(s.snow, 0, 1e9, 0);
  loadQuests(s.quests);
  loadPets(s.petLicense, s.petKind, s.petCustoms, s.petBought, s.petHats, s.petHat, s.petFed, s.petXp);
  loadChair(s.chairs ?? (s.chair ? [s.chair] : []), s.chair);
  loadCheer(s.cheer);
  gear.weapon = cleanGear(s.gear?.weapon, 'weapon');
  gear.offhand = cleanGear(s.gear?.offhand, 'weapon');
  gear.armor = cleanGear(s.gear?.armor, 'armor');
  inventory.length = 0;
  for (const v of Array.isArray(s.inv) ? s.inv.slice(0, SLOTS) : []) {
    const i = cleanItem(v);
    if (i) inventory.push(i);
  }
  game.bossesBeaten = (Array.isArray(s.bossesBeaten) ? s.bossesBeaten : []).map(String);
  // resume in the saved town (the start if it's gone from the map)
  const here = cleanPlace({ town: s.town }) ?? START;
  // an older save knows only the town you resume in, so that's the one the
  // summit portal has to offer
  game.visited = Array.isArray(s.visited) && s.visited.length ? s.visited.map(String) : [lastTown(here)];
  return here;
}

/** Off after a reset, so the page-hide save can't write the old progress back. */
export const saving = { enabled: true };

export function save(): void {
  if (!saving.enabled) return;
  try { store()?.setItem(KEY, JSON.stringify(snapshot())); } catch { /* storage full or blocked */ }
}

/** Load the saved progress into the player; returns the place to resume on (the start if none). */
export function load(): Place {
  try {
    const raw = store()?.getItem(KEY);
    return (raw && apply(JSON.parse(raw))) || START;
  } catch { return START; }
}

export function hasSave(): boolean {
  try { return !!store()?.getItem(KEY); } catch { return false; }
}

/** Forget saved progress (a fresh start on the next reload). */
export function clearSave(): void {
  try { store()?.removeItem(KEY); } catch { /* ignore */ }
  resetWallet(); // gold and potions start over with the character
  clearPets(); // ...and so do the pet license and upgrades (the pets stay yours)
  clearChair(); // ...and the chair
  loadCheer(null); // ...and the cheers
}

let since = 0;
/** Autosave timer; call on the fixed step while playing. */
export function tickSave(dt: number): void {
  since += dt;
  if (since >= SAVE_EVERY) { since = 0; save(); }
}

/** A new run (no save yet): hand out the achievements' run bonuses. */
export function startRun(): void {
  const b = runBonus();
  wallet.coins += b.coins;
  wallet.hp = Math.min(CARRY_MAX, wallet.hp + b.potions);
}

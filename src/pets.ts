import { bump } from './achievements';
import { game, player } from './state';
import { pressed } from './input';
import { drink, drops, fallDrop, flying, qtyArrows, wallet, type Coin } from './economy';
import { christmasOn } from './event';
import { gearDrops, takeGear, takeable, type GearDrop } from './gear';
import { sfx } from './audio';
import { isGround, perches, PET_LIST, petSize, type PetKind, type PetMotion } from './petart';
import { PET_HAT_PRICE, PET_HATS } from './pethatart';
import { STICK, surfaceBetween, surfaceYAt } from './physics';
import { FX_DUR, TILE } from './config';
import { addFood, foodCount, takeFood } from './inventory';
import { feedMsg } from './feed';
import { isTown } from './world';
import type { PetSample } from './ghost';
import type { Floor, Mob } from './types';

/* ============================================================
   PETS
   Little companions sold by the pet keeper in every town. A pet
   keeps within a couple of tiles of you, flying low by your side, and
   only moves once you get farther away than that. With PICKUP, it grabs
   any coin pile or gear it passes over and sends the coins your way (as
   if you'd picked them up yourself), so you can keep fighting; with RANGE
   too, it goes looking for loot within four tiles of you and flies over
   to it (#1228). The Fox Kit walks instead: it trots along the ground,
   walks to the pile and back, and jumps (off a ledge, up to you, or along
   as you jump above it). A pet left far behind warps back to you in a flash of blue. Every kind
   reaches the same; the three customizations you buy at
   the keeper (pickup, range and potions) are what it can do. You can own several; one at a time
   follows you. A pet you buy is yours for good, across every run (kept
   apart from the progress save, like the map); to have one out you need
   the run's PET LICENSE, bought again each run (#1336). The keeper also sells hats (a cosmetic, shared like the
   upgrades: whichever pet is out wears the one you pick), and pet food
   (#1130): out of town the pet eats one every minute from the stack in
   your bag, and with none left it stops following until you have more.
   In towns it eats nothing. A pet also grows through your fights (#1586):
   each kill while it's out earns it XP, and at PET_STAGES it reaches a new
   stage (the second one a grown, bigger form). Left idle a minute, a pet
   rests (#1307): the Fox Kit sits, the snail tucks in its feelers, a bird
   lands to perch, a floater dozes in the air; it wakes as soon as it has
   to move again. The license, upgrades, hats,
   food and every pet's XP are saved with your coins, and start over with a
   new run.
   ============================================================ */

export type { PetKind };
/** The customizations every pet can switch on or off, once you own it. */
export interface PetCustoms {
  /** grab landed coin piles and dropped gear it passes over */
  pickup: boolean;
  /** seek out loot near you, instead of only what it happens to pass */
  range: boolean;
  /** drink an HP / MP potion for you when you're low */
  potions: boolean;
}

export interface PetDef {
  name: string;
  price: number;
  desc: string;
}

/** The pets the keeper sells. Every kind costs the same flat 2000G, paid once
 *  for good (#1336): the kind is a cosmetic choice, and what a pet fetches
 *  comes from the upgrades below, not its price. */
export const PET_KINDS: Record<PetKind, PetDef> = {
  goldfinch: { name: 'GOLDFINCH', price: 2000, desc: 'A SMALL BIRD, HAPPY TO HELP' },
  owl: { name: 'SWIFT OWL', price: 2000, desc: 'FLIES FAST, AND FROM FARTHER' },
  sprite: { name: 'LEAF SPRITE', price: 2000, desc: 'A LEAFY COMPANION' },
  puff: { name: 'STAR PUFF', price: 2000, desc: 'A DRIFTING MOTE OF A STAR' },
  fox: { name: 'FOX KIT', price: 2000, desc: 'TROTS ALONG AT YOUR HEELS' },
  snail: { name: 'WHITE SNAIL', price: 2000, desc: 'GLIDES ALONG, NEVER IN A HURRY' },
};

/** The customizations, in the order the keeper lists them. */
export const PET_CUSTOMS: { key: keyof PetCustoms; label: string; desc: string }[] = [
  { key: 'pickup', label: 'PICKUP', desc: 'GRAB COINS AND ITEMS IT PASSES OVER' },
  { key: 'range', label: 'RANGE', desc: 'SEEK OUT LOOT WITHIN 4 TILES OF YOU' },
  { key: 'potions', label: 'POTIONS', desc: 'DRINK AN HP / MP POTION FOR YOU' },
];

/** The customizations every pet starts with: none (each is an upgrade you buy). */
export const DEFAULT_CUSTOMS: PetCustoms = { pickup: false, range: false, potions: false };

/** What each upgrade costs, once (flat 2x per #1129): after that it toggles
 *  on/off for free. PICKUP is the old COINS and ITEMS combined (#1264). */
export const CUSTOM_PRICE: Record<keyof PetCustoms, number> = { pickup: 10000, range: 8000, potions: 10000 };

/** The run's pet license: without it, the pets you own stay home (#1336). */
export const LICENSE_PRICE = 5000;

/** What one pet food costs at the keeper, and how long it keeps the pet out
 *  of town (s): 200G a minute (#1130). */
export const FOOD_PRICE = 200;
export const FOOD_SECS = 60;

export const PET = {
  /** where it appears when it arrives with you: just behind you */
  BACK: 12,
  /** it lets you get this far away (px, about 2 tiles) before it follows */
  FOLLOW: 2 * TILE,
  /** farther than this (px, 8 tiles) it warps back to you */
  WARP: 8 * TILE,
  /** a flyer's middle sits this far above your feet (low, so a pile is a short hop) */
  FLY_UP: 10,
  /** px/s every kind flies at */
  SPEED: 150,
  /** a potion pet drinks for you under this share of your max HP / MP */
  LOW: 0.5,
  /** a ground pet: px/s it trots at (a little faster than you walk, so it keeps up) */
  TROT: 90,
  /** ... how long a hop to another platform takes (s), and how high it arcs (px) */
  HOP_T: 0.4, HOP_H: 14,
  /** ... how far forward it leaps when you're up in the air above it (px) */
  HOP_FWD: 16,
  /** idle this long (s), it rests (#1307) */
  REST_AFTER: 60,
};

/** A pet passes over loot when it comes within this many px of it: a flyer
 *  gliding low over a pile, a ground pet stepping onto it. */
export const PASS_RADIUS = 14;
/** With RANGE, it seeks out loot lying within four tiles of your feet. */
export const RANGE_RADIUS = 64;

/** The XP a kill earns the pet that is out (#1586): real fights, not
 *  farming weak ones, are what grow it. */
export const PET_XP = { mob: 1, elite: 5, boss: 25 };
/** The XP each stage is reached at; the second stage is its grown form. */
export const PET_STAGES = [100, 200, 400];
/** The stage a pet takes on its grown form at. */
export const EVO_STAGE = 2;

type Target = { kind: 'coin'; c: Coin } | { kind: 'gear'; d: GearDrop };

/** A ground pet's leap from where it stood to a spot on another platform. */
interface Hop { x0: number; y0: number; x1: number; y1: number; t: number }

const OWNED_STORE = 'verdant-bound:pets-owned';

/** The pets bought on this device, valid kinds only. */
function loadOwned(): PetKind[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(OWNED_STORE) ?? '[]');
    return Array.isArray(v) ? PET_LIST.filter((k) => v.includes(k)) : [];
  } catch { return []; }
}

function storeOwned(): void {
  try { localStorage.setItem(OWNED_STORE, JSON.stringify(pet.owned)); } catch { /* no storage */ }
}

/** The pets you own, the one following you, and where it is. */
export const pet = {
  /** the pets you own, for good (every run) */
  owned: loadOwned(),
  /** this run's license: without it no pet follows you */
  licensed: false,
  kind: null as PetKind | null,
  /** where it is: a flyer's middle, a ground pet's feet */
  x: 0, y: 0, face: 1 as 1 | -1, anim: 0,
  target: null as Target | null,
  /** a ground pet: its fall (when nothing is underfoot), its hop, and what it
   *  did this step (stood idle, trotted, or was in the air) */
  vy: 0, landed: true, hop: null as Hop | null, motion: 'idle' as PetMotion,
  /** how long (s) it has kept still, with nothing to do: past REST_AFTER it rests */
  still: 0,
  /** the customizations you've bought, shared by every pet (global, not per-pet) */
  customs: { ...DEFAULT_CUSTOMS } as PetCustoms,
  /** the upgrades you've paid for (only these can be switched on) */
  bought: [] as (keyof PetCustoms)[],
  /** the hats you've bought (1 = the first in PET_HATS), and the one worn (0: none) */
  hats: [] as number[],
  hat: 0,
  /** s left of the food it last ate, and whether it ran out (and stopped following) */
  fed: 0,
  hungry: false,
  /** each owned pet's XP this run, earned only while it was the one out (absent: none) */
  xp: {} as Partial<Record<PetKind, number>>,
};

let onFloor: Floor | null = null;

/** The pet following you (its stats), if any. */
export const activePet = (): PetDef | null => (pet.kind ? PET_KINDS[pet.kind] : null);

/** Is a pet out with you right now (one is called, and it isn't out of food)? */
export const petOut = (): boolean => pet.kind !== null && !pet.hungry;

/** A pet's XP this run. */
export const petXp = (kind: PetKind): number => pet.xp[kind] ?? 0;

/** The stage a pet has reached this run (0 until its first, up to PET_STAGES.length). */
export const petStage = (kind: PetKind): number => PET_STAGES.filter((need) => petXp(kind) >= need).length;

/** Has it grown into its evolved form? */
export const petEvolved = (kind: PetKind): boolean => petStage(kind) >= EVO_STAGE;

/** The XP its next stage needs (null: it has reached the last). */
export const nextStageXp = (kind: PetKind): number | null => PET_STAGES[petStage(kind)] ?? null;

/** The pet boost (#1708): extra attack and defense while the pet is out, at
 *  Lv 1 from its first stage and Lv 2 from its third. */
export const PET_BOOST = { 1: 0.1, 2: 0.2 } as const;
/** The stages the boost's two levels come at. */
const BOOST_STAGES = { 1: 1, 2: 3 } as const;

/** The pet boost's level right now: 0 without a pet out (sent home, or out
 *  of food), else by the stage the one out has reached. */
export function petBoostLevel(): 0 | 1 | 2 {
  if (!pet.kind || !petOut()) return 0;
  const stage = petStage(pet.kind);
  if (stage >= BOOST_STAGES[2]) return 2;
  if (stage >= BOOST_STAGES[1]) return 1;
  return 0;
}

/** The multiplier the pet boost puts on your attack and your defense. */
export function petBoostMult(): number {
  const lv = petBoostLevel();
  return lv ? 1 + PET_BOOST[lv] : 1;
}

/** A kill of yours: the pet out with you earns its XP (an elite or a boss
 *  more than a plain enemy), saying so in the feed when it reaches a stage.
 *  On reaching its grown form it changes in a flash. */
export function petKill(m: Mob): void {
  if (!pet.kind || !petOut()) return;
  const kind = pet.kind, before = petStage(kind);
  pet.xp[kind] = petXp(kind) + (m.boss ? PET_XP.boss : m.elite ? PET_XP.elite : PET_XP.mob);
  const stage = petStage(kind);
  if (stage === before) return;
  feedMsg(`${PET_KINDS[kind].name} REACHED STAGE ${stage}`);
  if (before < EVO_STAGE && stage >= EVO_STAGE) flashPet();
}

/** What the room needs to draw our pet: its kind (as an index, so the packet
 *  stays small) and where it is. Undefined when you have none out. */
export const petSample = (): PetSample | undefined =>
  pet.kind && petOut() ? { k: PET_LIST.indexOf(pet.kind), x: Math.round(pet.x), y: Math.round(pet.y), f: pet.face, ...motionSample(), ...(pet.hat ? { h: pet.hat } : {}), ...(petEvolved(pet.kind) ? { e: 1 } : {}) } : undefined;

/** A pet's motion on the wire: absent while it stands idle. */
function motionSample(): { m?: 1 | 2 | 3 } {
  if (pet.motion === 'trot') return { m: 1 };
  if (pet.motion === 'jump') return { m: 2 };
  if (pet.motion === 'rest') return { m: 3 };
  return {};
}

/** The active customizations (global: one set shared by every pet). The `kind`
 *  argument is kept for call sites that name the pet; it no longer selects a set. */
export const petCustoms = (_kind?: PetKind): PetCustoms => pet.customs;

/** Follow, fetch, return. Call each step (after the coins have moved). */
export function updatePet(dt: number): void {
  const def = activePet();
  if (!def) return;
  if (!eat(def, dt)) { onFloor = null; return; } // out of food: it arrives anew once fed
  const c = petCustoms(pet.kind as PetKind);
  pet.anim += dt;
  // a new floor: it arrives with you
  if (onFloor !== game.floor) { onFloor = game.floor; pet.target = null; arrive(); return; }
  if (tooFar()) { warp(); return; }
  if (c.potions && player.hp > 0) {
    if (player.hp < player.hpMax * PET.LOW) drink('hp');
    else if (player.mp < player.mpMax * PET.LOW) drink('mp');
  }
  if (pet.target && !stillThere(pet.target)) pet.target = null;
  pet.target ??= c.pickup && c.range ? findTarget() : null;
  move(dt);
  settle(dt);
  if (c.pickup) passOver();
}

/** Has it been idle long enough to rest? */
export const petResting = (): boolean => pet.still >= PET.REST_AFTER;

/** Count how long it has kept still, and rest once that's long enough. A
 *  ground pet is still while it stands; a flyer while it hovers by you as
 *  you stand on the ground (a bird, only with ground under it to land on). */
function settle(dt: number): void {
  const still = !pet.target && (isGround(pet.kind as PetKind) ? pet.motion === 'idle' : hovering());
  pet.still = still ? pet.still + dt : 0;
  if (petResting()) pet.motion = 'rest';
  else if (!isGround(pet.kind as PetKind)) pet.motion = 'idle';
}

/** A flyer keeping its place by you while you stand on the ground. */
function hovering(): boolean {
  if (!player.onGround || Math.abs(followX() - pet.x) >= 2) return false;
  return !perches(pet.kind as PetKind) || perchY() !== null;
}

/** Where a resting bird sits: its middle, half its height above the ground
 *  under it (near your feet), or null with no ground there. */
function perchY(): number | null {
  const ground = footing(pet.x, player.y + player.h);
  if (ground === null || !pet.kind) return null;
  return ground - petSize(pet.kind, petEvolved(pet.kind)).h / 2;
}

/** One step of moving: a ground pet walks; a flyer heads for what it seeks
 *  (low, so the fetch is a short glide over the pile) or keeps by you. */
function move(dt: number): void {
  if (isGround(pet.kind as PetKind)) { walk(dt); return; }
  if (!pet.target) { home(false, dt); return; }
  const t = pet.target, at = t.kind === 'coin' ? t.c : t.d;
  if (fly(at.x, at.y - 6, PET.SPEED * dt)) pet.target = null; // over it: passOver grabs it
}

/** Is the pet over this, close enough to grab it? */
const isOver = (t: { x: number; y: number }): boolean => Math.hypot(t.x - pet.x, t.y - pet.y) < PASS_RADIUS;

/** Grab every landed pile and piece of gear the pet is over. */
function passOver(): void {
  for (const c of drops.filter((c) => c.landed && isOver(c))) grab({ kind: 'coin', c });
  for (const d of gearDrops.filter((d) => takeable(d.item) && isOver(d))) grab({ kind: 'gear', d });
}

/** Keep the pet fed: out of town it eats a food each FOOD_SECS from your bag,
 *  saying so in the feed, and says once when there's none left. False while
 *  it has nothing to eat (it stays home); in a town it always comes along. */
function eat(def: PetDef, dt: number): boolean {
  if (isTown(game.floor.place)) { pet.hungry = false; return true; }
  pet.fed -= dt;
  if (pet.fed > 0) return true;
  if (takeFood()) {
    pet.fed = FOOD_SECS; pet.hungry = false;
    feedMsg(`${def.name} ATE A PET FOOD (${foodCount()} LEFT)`);
    return true;
  }
  pet.fed = 0;
  if (!pet.hungry) feedMsg(`${def.name} IS OUT OF FOOD AND WENT HOME`);
  pet.hungry = true;
  return false;
}

const stillThere = (t: Target): boolean =>
  t.kind === 'coin' ? drops.includes(t.c) : gearDrops.includes(t.d) && takeable(t.d.item);

/** With RANGE, the nearest landed coin pile or piece of gear within four
 *  tiles of you. */
function findTarget(): Target | null {
  let best = RANGE_RADIUS, found: Target | null = null;
  // a true radius around your feet, so a pile on the ground beside you is in
  // reach and one two tiles up a platform is not
  const feet = player.y + player.h;
  const near = (t: { x: number; y: number }): boolean => {
    const d = Math.hypot(t.x - player.x, t.y - feet);
    if (d >= best) return false;
    best = d;
    return true;
  };
  for (const coin of drops) if (coin.landed && near(coin)) found = { kind: 'coin', c: coin };
  for (const d of gearDrops) if (takeable(d.item) && near(d)) found = { kind: 'gear', d };
  return found;
}

/** Grabbed: coins fly to the pet that fetched them; gear goes on or into
 *  the bag, the tile coming back through the air with the pet. */
function grab(t: Target): void {
  if (t.kind === 'gear') { if (takeGear(t.d, true)) sfx.coin(); return; }
  const c = t.c;
  drops.splice(drops.indexOf(c), 1);
  wallet.coins += c.v;
  bump('coins', c.v);
  flying.push({ x: c.x, y: c.y, v: c.v, t: 0, byPet: true });
  sfx.coin();
}

/** The nearest x within FOLLOW of you: where it is, while it's close enough. */
const followX = (): number => Math.max(player.x - PET.FOLLOW, Math.min(player.x + PET.FOLLOW, pet.x));

/** Keep within FOLLOW of you, low by your side (or appear behind you). A
 *  resting bird settles onto the ground instead; a dozing floater bobs slower. */
function home(snap: boolean, dt = 0): void {
  const resting = petResting(), perch = resting && perches(pet.kind as PetKind) ? perchY() : null;
  const ty = perch ?? player.y + player.h - PET.FLY_UP + Math.sin(pet.anim * (resting ? 1.5 : 3)) * 2;
  if (snap) { pet.x = player.x - player.face * PET.BACK; pet.y = ty; pet.face = player.face; return; }
  const tx = followX(), k = Math.min(1, 6 * dt);
  pet.x += (tx - pet.x) * k; pet.y += (ty - pet.y) * k;
  if (resting) return; // it keeps facing the way it settled
  if (Math.abs(tx - pet.x) < 2) pet.face = player.face;
  else pet.face = tx > pet.x ? 1 : -1;
}

/** Left more than WARP behind. A ground pet waits for you to land first, so
 *  it never warps into the air. */
function tooFar(): boolean {
  if (Math.hypot(player.x - pet.x, player.y + player.h - pet.y) <= PET.WARP) return false;
  return !isGround(pet.kind as PetKind) || player.onGround;
}

/** Vanish and reappear behind you, a blue circle opening at each end. */
function warp(): void {
  flashPet();
  pet.target = null;
  arrive();
  flashPet();
}

/** A blue circle opening where the pet is. */
function flashPet(): void {
  const mid = isGround(pet.kind as PetKind) ? pet.y - 6 : pet.y;
  game.fx.push({ type: 'petWarp', x: pet.x, y: mid, t: FX_DUR.petWarp });
}

/** It appears with you: a flyer by your side, a ground pet behind your
 *  feet (dropping to whatever is under it). */
function arrive(): void {
  pet.still = 0;
  if (!isGround(pet.kind as PetKind)) { home(true); return; }
  pet.x = player.x - player.face * PET.BACK; pet.y = player.y + player.h; pet.face = player.face;
  pet.hop = null; pet.vy = 0; pet.motion = 'idle';
  pet.landed = footing(pet.x, pet.y) !== null;
}

/* ---------------- a ground pet ----------------
   It stands on the platforms like you do. Once you're more than FOLLOW away
   it trots along the one it's on until you're back in reach (or to the pile
   it fetches); where you stand on another platform (or the way runs off an
   edge), it jumps there. It never walks off a ledge. While you're in the air
   it keeps to its own platform, leaping forward the way it faces when you're
   up above it. */

type Spot = { x: number; y: number };

/** The height of the surface within a step of (x, y), or null if none. */
function footing(x: number, y: number): number | null {
  const s = surfaceBetween(x, 2, y - STICK, y + STICK);
  return s ? surfaceYAt(s, x) : null;
}

/** Where a ground pet heads: the pile's spot, or within FOLLOW of you. While
 *  you're in the air it stays on its own platform. */
function groundGoal(): Spot {
  const t = pet.target;
  if (t) {
    const at = t.kind === 'coin' ? t.c : t.d;
    // gear lies a little above the surface: look under it for the ground
    const s = surfaceBetween(at.x, 2, at.y - 2, at.y + 8);
    return { x: at.x, y: s ? surfaceYAt(s, at.x) : at.y };
  }
  const x = followX(), feet = player.y + player.h;
  if (!player.onGround || Math.abs(feet - pet.y) <= STICK) return { x, y: pet.y };
  // you're on another platform: jump to you, beside you if there's room there
  return { x: footing(x, feet) !== null ? x : player.x, y: feet };
}

/** You're in the air at least a tile above it. */
const youreAbove = (): boolean => !player.onGround && player.y + player.h < pet.y - TILE;

/** One step of a ground pet: fall, hop, or trot toward its goal (grabbing
 *  the pile once it's there). */
function walk(dt: number): void {
  pet.motion = 'idle';
  if (pet.hop) { hopStep(dt); return; }
  if (pet.landed && footing(pet.x, pet.y) === null) pet.landed = false;
  if (!pet.landed) { pet.motion = 'jump'; fallDrop(pet, dt); return; }
  const goal = groundGoal();
  if (!trot(goal, dt)) return;
  if (Math.abs(goal.y - pet.y) > STICK) { hopTo(goal); return; }
  if (pet.target) { pet.target = null; return; } // on it: passOver grabs it
  if (!petResting()) pet.face = player.face; // resting, it keeps facing the way it sat
  if (youreAbove()) hopTo({ x: pet.x + pet.face * PET.HOP_FWD, y: pet.y }); // a leap forward, if there's ground there
}

/** Trot toward the goal along the surface underfoot; true once at its x.
 *  At an edge it hops across to the goal (or, with nowhere to land, waits). */
function trot(goal: Spot, dt: number): boolean {
  const dx = goal.x - pet.x;
  if (Math.abs(dx) < 1) return true;
  pet.face = dx > 0 ? 1 : -1;
  const x = pet.x + Math.sign(dx) * Math.min(Math.abs(dx), PET.TROT * dt), y = footing(x, pet.y);
  if (y === null) { hopTo(goal); return false; }
  pet.x = x; pet.y = y; pet.motion = 'trot';
  return false;
}

/** Leap to the goal, if it has ground to land on. */
function hopTo(goal: Spot): void {
  const y = footing(goal.x, goal.y);
  if (y === null) return;
  pet.hop = { x0: pet.x, y0: pet.y, x1: goal.x, y1: y, t: 0 };
  pet.motion = 'jump';
  if (goal.x !== pet.x) pet.face = goal.x > pet.x ? 1 : -1;
}

/** Along the hop's arc, landing at its end. A hop up arcs over the ledge. */
function hopStep(dt: number): void {
  const h = pet.hop as Hop;
  h.t = Math.min(1, h.t + dt / PET.HOP_T);
  const arc = PET.HOP_H + Math.max(0, h.y0 - h.y1);
  pet.x = h.x0 + (h.x1 - h.x0) * h.t;
  pet.y = h.y0 + (h.y1 - h.y0) * h.t - arc * 4 * h.t * (1 - h.t);
  pet.motion = 'jump';
  if (h.t >= 1) { pet.hop = null; pet.landed = true; pet.vy = 0; }
}

/** Move toward (x, y) by up to `step` px; true once there. */
function fly(x: number, y: number, step: number): boolean {
  const dx = x - pet.x, dy = y - pet.y, d = Math.hypot(dx, dy);
  if (dx) pet.face = dx > 0 ? 1 : -1;
  if (d <= step + 2) { pet.x = x; pet.y = y; return true; }
  pet.x += (dx / d) * step; pet.y += (dy / d) * step;
  return false;
}

/** Call a pet you own to follow you (it appears at your shoulder). */
function summon(kind: PetKind): void {
  pet.kind = kind; pet.target = null; pet.hop = null; pet.motion = 'idle'; pet.still = 0; onFloor = null;
}

/** Buy a pet, yours for good (with the run's license it follows you at
 *  once); false if owned already or you can't afford it. */
export function buyPet(kind: PetKind): boolean {
  if (pet.owned.includes(kind) || wallet.coins < PET_KINDS[kind].price) return false;
  wallet.coins -= PET_KINDS[kind].price;
  pet.owned.push(kind);
  storeOwned();
  if (pet.licensed) summon(kind);
  sfx.coin();
  return true;
}

/** Buy this run's pet license; false if you have it or can't afford it. */
export function buyLicense(): boolean {
  if (pet.licensed || wallet.coins < LICENSE_PRICE) return false;
  wallet.coins -= LICENSE_PRICE;
  pet.licensed = true;
  sfx.coin();
  return true;
}

/** A fresh run: the license, upgrades, hats, food and every pet's XP start
 *  over (each back in its base form), and every pet goes home. The pets you
 *  own stay yours. */
export function clearPets(): void {
  pet.licensed = false; pet.kind = null; pet.target = null; pet.hop = null; pet.motion = 'idle'; pet.customs = { ...DEFAULT_CUSTOMS }; pet.bought = [];
  pet.hats = []; pet.hat = 0; pet.fed = 0; pet.hungry = false; pet.xp = {};
}

/** Forget the pets you own as well (tests). */
export function forgetPets(): void {
  clearPets();
  pet.owned = [];
  storeOwned();
}

/** Restore the run's pet state, dropping anything that isn't valid. */
export function loadPets(licensed: unknown, kind: unknown, customs: unknown, bought?: unknown, hats?: unknown, hat?: unknown, fed?: unknown, xp?: unknown): void {
  clearPets();
  pet.licensed = licensed === true;
  if (xp && typeof xp === 'object') for (const k of PET_LIST) {
    const v = (xp as Record<string, unknown>)[k];
    if (typeof v === 'number' && v > 0) pet.xp[k] = Math.floor(v);
  }
  if (typeof fed === 'number' && fed > 0) pet.fed = Math.min(FOOD_SECS, fed);
  if (Array.isArray(hats)) for (const n of hats) {
    if (isPetHat(n) && !pet.hats.includes(n)) pet.hats.push(n);
  }
  if (pet.hats.includes(hat as number)) pet.hat = hat as number;
  if (Array.isArray(bought)) for (const k of bought) {
    // an old save's COINS and ITEMS are no longer upgrades (#1264): they drop
    // out here, so every owner rebuys the combined PICKUP.
    if (k in CUSTOM_PRICE && !pet.bought.includes(k)) pet.bought.push(k);
  }
  // customizations are global: only the upgrades you've bought can be on
  if (customs && typeof customs === 'object') {
    for (const k of pet.bought) pet.customs[k] = (customs as Partial<PetCustoms>)[k] === true;
  }
  if (pet.licensed && pet.owned.includes(kind as PetKind)) pet.kind = kind as PetKind;
}

/* ---------------- the pet keeper's window ----------------
   One scrollable list, navigated with up/down: the run's license, every pet
   (cheapest first), then the global customizations (shared by every pet) below. Z acts on
   the highlighted row — buy/call/send home a pet, or flip a customization. */

export const petShop = { open: false, sel: 0, qty: 1, qtyOpen: false };

/** One row of the keeper's list: a pet you can buy/call, a customization, or a hat. */
export type ShopRow =
  | { type: 'license' }
  | { type: 'pet'; kind: PetKind }
  | { type: 'food' }
  | { type: 'custom'; key: keyof PetCustoms; label: string; desc: string }
  | { type: 'hat'; n: number };

/** The list: the license, every pet (in PET_LIST's cheapest-first order), the food, then the customs, then the hats. */
export const SHOP_ROWS: ShopRow[] = [
  { type: 'license' },
  ...PET_LIST.map((kind): ShopRow => ({ type: 'pet', kind })),
  { type: 'food' },
  ...PET_CUSTOMS.map((c): ShopRow => ({ type: 'custom', key: c.key, label: c.label, desc: c.desc })),
  ...PET_HATS.map((_, i): ShopRow => ({ type: 'hat', n: i + 1 })),
];

/** The rows on show (#1677): an event hat's row stands in December, or for as
 *  long as you own it — bought then, worn any time of year. */
export const petShopRows = (): ShopRow[] =>
  SHOP_ROWS.filter((r) => r.type !== 'hat' || !PET_HATS[r.n - 1].event || christmasOn() || pet.hats.includes(r.n));

/** Is `n` one of the keeper's hats (1 = the first in PET_HATS)? */
const isPetHat = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= PET_HATS.length;

/** How many rows show at once (the list scrolls to keep the selection in view). */
export const PET_SHOP_ROWS = 5;

/** The scroll offset (top visible row) that keeps the selected row in view. */
export const petShopScroll = (): number =>
  Math.max(0, Math.min(petShop.sel - (PET_SHOP_ROWS >> 1), petShopRows().length - PET_SHOP_ROWS));

export function openPetShop(): void { petShop.open = true; petShop.sel = 0; petShop.qty = 1; petShop.qtyOpen = false; }

/** Z on a pet row: buy it, swap to it, or (on the one following you) send it
 *  home. Without the run's license you can buy one but not call it. */
export function choosePet(kind: PetKind): boolean {
  if (!pet.owned.includes(kind)) return buyPet(kind);
  if (pet.kind === kind) pet.kind = null;
  else if (pet.licensed) summon(kind);
  else return false;
  return true;
}

/** Buy an upgrade (it switches on), or flip one you own on/off. False if
 *  you can't afford it. The `kind` argument is kept for call sites that name
 *  the pet; customizations are shared by every pet. */
export function toggleCustom(kind: PetKind, key: keyof PetCustoms): boolean {
  void kind; // customizations are global: any owned pet's toggle changes the shared set
  const c = petCustoms();
  if (!pet.bought.includes(key)) {
    if (wallet.coins < CUSTOM_PRICE[key]) return false;
    wallet.coins -= CUSTOM_PRICE[key];
    pet.bought.push(key);
    c[key] = true;
    sfx.coin();
    return true;
  }
  c[key] = !c[key];
  return true;
}

/** Buy up to `n` pet food into your bag (the food row's quantity dialog,
 *  #1710). Coins only leave for what arrives; the sale chirps once, not once
 *  per item. False if none arrived. */
export function buyFood(n = 1): boolean {
  let bought = false;
  for (let i = 0; i < n; i++) {
    if (wallet.coins < FOOD_PRICE || !addFood()) break;
    wallet.coins -= FOOD_PRICE;
    bought = true;
  }
  if (bought) sfx.coin();
  return bought;
}

/** Z on a hat row: buy it (one-time, and it goes straight on), put on one
 *  you own, or take off the one worn. False if you can't afford it. */
export function chooseHat(n: number): boolean {
  if (!pet.hats.includes(n)) {
    if (PET_HATS[n - 1].event && !christmasOn()) return false; // December only (#1677)
    if (wallet.coins < PET_HAT_PRICE) return false;
    wallet.coins -= PET_HAT_PRICE;
    pet.hats.push(n);
    sfx.coin();
  } else if (pet.hat === n) {
    pet.hat = 0;
    return true;
  }
  pet.hat = n;
  return true;
}

/** Z on a row: buy the license, buy/call/send home a pet, buy food, flip a customization, or buy/wear a hat. */
export function chooseRow(row: ShopRow): boolean {
  if (row.type === 'license') return buyLicense();
  if (row.type === 'pet') return choosePet(row.kind);
  if (row.type === 'hat') return chooseHat(row.n);
  if (row.type === 'food') return buyFood();
  return toggleCustom(pet.kind ?? PET_LIST[0], row.key);
}

/** Z on the food row opens the shop's how-many dialog over it (#1710, #1516):
 *  the count starts at 01, bounded by what the wallet covers. One you cannot
 *  afford plays the back-out sound instead (#1663). */
function openFoodQty(): void {
  if (wallet.coins < FOOD_PRICE) { sfx.cancel(); return; }
  petShop.qty = 1;
  petShop.qtyOpen = true;
  sfx.nav();
}

/** The how-many dialog's keys over the food row (#1710): the shop dialog's
 *  rules (see economy.ts) — Up/Down step the count by one and Left/Right by
 *  ten, Z buys the count, Esc backs out to the row. */
function foodQtyInput(dt: number): void {
  petShop.qty = qtyArrows(petShop.qty, Math.max(1, Math.min(99, Math.floor(wallet.coins / FOOD_PRICE))), dt);
  if (pressed('double-shot') || pressed('enter') || pressed(' ')) {
    petShop.qtyOpen = false;
    sfx.confirm();
    buyFood(petShop.qty);
    return;
  }
  if (pressed('escape') || pressed('pick-up')) { petShop.qtyOpen = false; sfx.cancel(); }
}

/** Up/Down move through the list, Z/Enter acts on the highlighted row (the
 *  food row opens its how-many dialog, #1710), Esc/X closes. */
export function petShopInput(dt: number): void {
  if (petShop.qtyOpen) { foodQtyInput(dt); return; }
  const rows = petShopRows(), n = rows.length;
  if (pressed('up')) { petShop.sel = (petShop.sel + n - 1) % n; sfx.nav(); }
  if (pressed('down')) { petShop.sel = (petShop.sel + 1) % n; sfx.nav(); }
  if (pressed('double-shot') || pressed('enter') || pressed(' ')) {
    if (rows[petShop.sel].type === 'food') { openFoodQty(); return; }
    sfx.confirm(); chooseRow(rows[petShop.sel]);
  }
  if (pressed('escape') || pressed('pick-up')) { petShop.open = false; sfx.cancel(); }
}

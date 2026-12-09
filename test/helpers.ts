// Small helpers shared by the test files: driving the game loop, pressing
// keys, and setting up a clean place to test in.
//
// Import the game code you're testing straight from src/ in each test file;
// only shared helpers live here.

// (state is imported before anything that imports net: state -> floor -> net -> state is a cycle)
import { game, gotoPlace, player, spawnMob } from '../src/state';
import { clearPressed, setKey } from '../src/input';
import { tick } from '../src/loop';
import { jobForLevel, recalcStats } from '../src/progress';
import { MOB_TYPES, P } from '../src/config';
import { closeLinks, linkHeld } from '../src/links';
import { clearPlayerDeath } from '../src/deaths';
import { nextPlace, START, type Place } from '../src/world';
import { clearRushStrike } from '../src/rush';
import { resetSeed } from './seed';
import { overBudget, TEST_BUDGET_MS } from './budget';
import type { Mob, Platform, SkillKey } from '../src/types';

/** The roster's first enemy, the one most tests spawn. Looking it up by name
 *  keeps the tests independent of the roster's order. */
export const SNAIL = MOB_TYPES.find((m) => m.n === 'Garden Snail')!;

/** Sunny Meadows' Lv.15 flyer. */
export const BEE = MOB_TYPES.find((m) => m.n === 'Bee')!

/** The Beach's Lv.1 enemy, for tests that care about an enemy's level. */
export const CRAB = MOB_TYPES.find((m) => m.n === 'Enemy Crab')!;

/** Run the game for `n` fixed steps (frames). A test spinning here past its
 *  wall-clock budget fails instead of stalling the suite (see budget.ts). */
export function step(n = 1): void {
  for (let i = 0; i < n; i++) {
    tick();
    if (overBudget()) throw new Error(`a test ran past its ${TEST_BUDGET_MS / 1000}s wall-clock budget`);
  }
}

/** Step until the current cast lets links through (a rush's whole use time). */
export function linksOpen(): void {
  for (let i = 0; i < 90 && linkHeld('double-shot'); i++) step(1);
}

/** Step until `done()`, giving up after `frames` (half a second) so a fetch
 *  that never lands fails on its assertion instead of spinning the suite. */
export function settle(done: () => boolean, frames = 30): void {
  for (let i = 0; i < frames && !done(); i++) step(1);
}

/** Every key the tests press. */
const KEYS = ['left', 'right', 'up', 'down', 'c', 'd', 'z', 'q', 'w', 'e', 'r', 'escape'];

/** Let go of every key. */
/** Drop every held key and forget which areas' bosses are beaten, so each
 *  test starts with the boss floors standing. */
export function release(): void {
  KEYS.forEach((k) => setKey(k, false));
  clearPressed();
  game.bossesBeaten.length = 0;
}

/** Press and release a key, running one frame while it's down. */
export function tap(key: string): void {
  setKey(key, false);
  setKey(key, true);
  step(1);
  setKey(key, false);
}

/** The ground: the floor's first platform. */
export function ground(): Platform {
  return game.floor.platforms[0];
}

/** The n-th place up the first path from the start: 1 is the start town,
 *  2 is the first floor of its first path, and so on. */
export function climb(n: number): Place {
  let place: Place = START;
  for (let i = 1; i < n; i++) place = nextPlace(place);
  return place;
}

/** A clean test floor: Beach 1 with no enemies, and the player standing on the
 *  ground at `x`, at `level`, with full MP, nothing on cooldown, and only the
 *  basic skills learned (plus Arrow Blitz's ground skills), and Electric
 *  Blitz's charges full. The player can't
 *  be hurt (invuln), so enemies don't interfere unless a test wants them to. */
export function arena(level = 1, x = 100): void {
  release();
  clearPlayerDeath();
  gotoPlace(climb(2));
  resetSeed(); // the floor's first wave shouldn't bias the test's own rolls
  game.mobs = [];
  game.floor.spawns = [];
  // open ground: the flat slab and the numbered blocks, nothing else. The safe
  // platform comes out as before, and so does the varied ground line (#1077) —
  // its slopes and raised stretches would leave the test floor anything but the
  // flat ground these fights are written against.
  const slab = ground();
  game.floor.platforms = game.floor.platforms.filter((p) => p === slab || p.block !== undefined);
  game.pause = null;

  player.level = level;
  player.job = jobForLevel(level);
  player.stats = { dex: 0, vit: 0, wis: 0 };
  recalcStats();
  for (const k of Object.keys(player.ranks) as (keyof typeof player.ranks)[]) {
    player.ranks[k] = ['quick-shot', 'double-shot', 'feather-step', 'rush-toss', 'rising-arrows'].includes(k);
  }
  for (const k of Object.keys(player.cd) as (keyof typeof player.cd)[]) player.cd[k] = 0;
  for (const k of Object.keys(player.readyT) as (keyof typeof player.readyT)[]) player.readyT[k] = 0;
  player.blitz.charges = P.BLITZ_MAX;
  player.blitz.t = 0;

  player.mp = 9999;
  player.hp = player.hpMax;
  player.invuln = 999;
  player.face = 1;
  player.x = x;
  player.y = ground().y - player.h;
  player.vx = 0;
  player.vy = 0;
  player.onGround = true;
  player.landLock = 0;
  player.climb = null;
  player.dropBlock = null;
  player.casting.useT = 0;
  player.casting.recoverT = 0;
  player.casting.freeze = 0;
  player.casting.queued = null;
  player.casting.queuedFace = 0;
  player.casting.queuedLocked = false;
  player.casting.key = null;
  player.cast = null;
  player.castT = 0;
  // A test that ends mid-move (a plunge, a slide) leaves the rush machinery
  // running; clear it so the next test starts from a standing start.
  clearRushStrike();
  player.rush.t = 0; player.rush.dist = 0; player.rush.carry = []; player.rush.look = null;
  player.diving = false; player.rolling = false; player.diveDist = 0;
  player.hang.t = 0;
  player.fervor = 0;
  player.fervorPending = false;
  player.combatT = 0;
  player.regenT = 0;
  closeLinks();
}

/** A clean floor at `level` (see `arena`) with the given skills learned on top
 *  of the basics. `learn(20, 'talon-dive')` is the usual one-liner. */
export function learn(level: number, ...skills: SkillKey[]): void {
  arena(level);
  for (const k of skills) player.ranks[k] = true;
}

/** A floor where a Rush Toss has just launched a dummy at `at`: the skills
 *  learned, the toss fired, and its links open. Returns the launched dummy. */
export function launched(level: number, skills: SkillKey | SkillKey[] = [], at = 125): Mob {
  learn(level, ...[].concat(skills));
  const m = dummy(at);
  tap('q');
  linksOpen();
  return m;
}

/** Carry the Fervor one Trefoil Tempest spends. */
export function stockFervor(n = P.TEMPEST_FERVOR): void {
  player.fervor = n;
  player.fervorT = P.FERVOR_T;
}

/** A practice target: a Garden Snail at `x` on the ground that doesn't move,
 *  with `hp` health (a million by default, so it survives most tests). */
export function dummy(x: number, hp = 1e6): Mob {
  spawnMob({ x, y: ground().y, types: ['Garden Snail'] } as never, SNAIL);
  const mob = game.mobs[game.mobs.length - 1];
  mob.hp = hp;
  mob.hpMax = hp;
  mob.vx = 0;
  mob.spd = 0;
  mob.fadeIn = 0; // already on the floor, not fading in
  return mob;
}

/** A localStorage that keeps everything in memory, for testing saves.
 *  Use with vi.stubGlobal('localStorage', memoryStorage()). */
export function memoryStorage(): Storage {
  const data: Record<string, string> = {};
  return {
    getItem: (key: string) => data[key] ?? null,
    setItem: (key: string, value: string) => { data[key] = value; },
    removeItem: (key: string) => { delete data[key]; },
  } as Storage;
}

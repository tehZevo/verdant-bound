import { CAM, ELITE, FX_DUR, INVASION, MOB_BY_NAME, MOB_TYPES, P, SKILLS, SKILL_ORDER, startsLearned, TILE, WORLD } from './config';
import { areaOf, isIcy, isTown, pathById, samePlace, sageTown, START, type Place } from './world';
import { generateFloor } from './floor';
import { expToNext, jobForLevel, mobExp, nextJob, recalcStats, SKILL_PICK_EVERY, statsForLevel } from './progress';
import { baseWatt } from './gear';
import { FEED_ITEM, feedMsg } from './feed';
import { spawnBoss } from './boss';
import { visitArea } from './achievements';
import { discover } from './discovery';
import { sfx } from './audio';
import { rollChest } from './chests';
import { clearMobAttacks } from './mobattack';
import type {
  Banner, DmgNum, Fx, Mob, PauseMenu, Platform, MobType, Player, Shot, SkillKey, Spawn,
} from './types';

/** Cooldown slots: every key, plus the air forms of Q, W and E. */
const SLOTS = [...SKILL_ORDER, 'rush-toss.air', 'rising-arrows.air', 'crystal-tide.air'];
const cd: Record<string, number> = Object.fromEntries(SLOTS.map((k) => [k, 0]));
const cdMax: Record<string, number> = Object.fromEntries(SLOTS.map((k) => [k, 0]));

/** How long the ready-glow flashes after a cooldown ends. */
export const READY_FLASH = 0.45;
const readyT: Record<string, number> = Object.fromEntries(SLOTS.map((k) => [k, 0]));
/** How long an icon flashes the instant its skill is cast (see skills.pay). */
export const USE_FLASH = 0.3;
const usedT: Record<string, number> = Object.fromEntries(SLOTS.map((k) => [k, 0]));

const ranks: Record<SkillKey, boolean> = (Object.keys(SKILLS) as SkillKey[]).reduce(
  (o, k) => ((o[k] = startsLearned(k)), o),
  {} as Record<SkillKey, boolean>,
);

const start = statsForLevel(1);

export const player: Player = {
  x: 160, y: 760, w: 16, h: 24, // collision box = the 16×24 sprite
  vx: 0, vy: 0,
  onGround: true,
  plat: null,
  face: 1,
  climb: null,
  leftClimbX: null,
  dropBlock: null,
  dropY: 0,
  climbRush: false,
  casting: { useT: 0, recoverT: 0, queued: null, queuedFace: 0, queuedLocked: false, freeze: false, key: null },
  rush: { t: 0, dir: 1, dist: 0, goal: P.RUSH_DIST, carry: [] },
  hang: { t: 0 },
  regenT: 0,
  combatT: 0,
  landLock: 0,
  hp: start.hpMax, hpMax: start.hpMax,
  mp: start.mpMax, mpMax: start.mpMax,
  cd,
  readyT, cdMax, usedT,
  diving: false,
  rolling: false,
  diveDist: 0,
  fallFrom: 0,
  glides: 0,
  rapid: { armed: false, on: false, t: 0, face: 1, pauseT: 0 },
  blitz: { charges: P.BLITZ_MAX, t: 0 },
  cast: null, castT: 0, castTotal: 0,
  invuln: 0, invulnQuiet: false,
  anim: 0, animState: 'idle',
  fervor: 0, fervorT: 0, fervorPending: false,
  superStance: 0,
  linkFrom: null,
  level: 1,
  exp: 0,
  expNext: expToNext(1),
  sp: 0, // no SP to start: the first pick comes at Lv.5 (see SKILL_PICK_EVERY)
  ap: 0,
  stats: { dex: 0, vit: 0, wis: 0 },
  dex: start.dex,
  war: baseWatt() * start.dex, // the starting bow is a 5-watt bow: 5 × 5 DEX
  job: jobForLevel(1),
  ranks,
  effects: [],
};

export const game = {
  player,
  floor: generateFloor(START),
  mobs: [] as Mob[],
  shots: [] as Shot[],
  fx: [] as Fx[],
  /** Delayed skill hits, run on game time (so they freeze with the pause menu). */
  timers: [] as Array<{ t: number; fn: () => void }>,
  dmgNums: [] as DmgNum[],
  /** Game time, s (stops with the pause menu). */
  time: 0,
  /** Seconds since the last enemy wave. */
  waveT: 0,
  /** The running invasion (see startInvasion): the floor's own area, the
   *  elite roster that floods it (#1623), and the seconds it has left. */
  invasion: null as { area: string; mobs: MobType[]; t: number } | null,
  /** Seconds until the next invasion can strike (see tickInvasion). */
  invasionT: 0,
  kills: 0,
  /** Areas whose boss you've beaten: their way up stays open, so re-entering
   *  the area doesn't put the boss back (see boss.ts). Saved. */
  bossesBeaten: [] as string[],
  /** Towns you've reached this run: the summit portal warps to these (see
   *  warp.ts). Saved. */
  visited: [] as string[],
  cam: { x: 0, y: 0 },
  acc: 0,
  last: typeof performance !== 'undefined' ? performance.now() : 0,
  banner: null as Banner | null,
  /** Esc pause menu (stats, skills, spending AP/SP); null when closed.
   *  col 0 = stats, col 1 = skills; the game is frozen while open. */
  pause: null as PauseMenu | null,
  view: { w: 1280, h: 720, sx: 1, sy: 1 },
};

// The first invasion's roll (see tickInvasion): entering a map rolls it
// again, so this only matters until then.
rollInvasion();

/** How far a mob's centre may go: its platform's walkable extent (tile
 *  edges), inside the map. */
export function mobBounds(m: Mob): [number, number] {
  const lo = Math.max(m.w / 2, m.home - m.range - TILE / 2);
  const hi = Math.min(WORLD.w - m.w / 2, m.home + m.range + TILE / 2);
  return [lo, hi];
}

export { mobLevel } from './world';

// Enemy HP and damage scale exponentially with the mob's own level, anchored at
// Lv.1 and Lv.100 and shaped per species by its base hp / dmg. Bosses use the
// same curves (see boss.ts), so a boss and its base mob scale identically.
// Both ends are tuned for 3 casts to kill at Lv.1 and 10 at Lv.99 (npm run
// pace), for the build that puts the VIT to lift its bow aside and the rest of
// its AP into DEX. Fervor is a 2nd job passive, so Lv.1 runs on plain crit and
// the passives ramp in over each job's span. The middle bulges at Lv.59, just
// before Bolt Flurry lands at Lv.60.
export const LV_1_HP = 180, LV_100_HP = 1_900_000;
export const LV_1_DMG = 10, LV_100_DMG = 4000;
export const LEVEL_SPAN = 99; // the Lv.1 → Lv.100 range the anchors span

/** The 0→1 position in the Lv.1 → Lv.100 curve a given level sits at. */
export const levelCurve = (level: number): number => (level - 1) / LEVEL_SPAN;
/** A mob's HP at `level`: the exponential curve × its per-species base hp. */
export const mobHp = (type: MobType, level: number, hpMult = 1): number =>
  Math.round(LV_1_HP * (LV_100_HP / LV_1_HP) ** levelCurve(level) * (type.hp / 100) * hpMult);
/** A mob's max damage at `level`: the exponential curve × its per-species base dmg. */
export const mobDmg = (type: MobType, level: number, dmgMult = 1): number =>
  Math.round(LV_1_DMG * (LV_100_DMG / LV_1_DMG) ** levelCurve(level) * (type.dmg / 3) * dmgMult);

/** Stand a mob on the floor. `instant` (the floor's starting group) puts it
 *  there already arrived, with no fade-in; a wave's mobs rise in as before. */
export function spawnMob(s: Spawn, type: MobType, elite = false, instant = false): void {
  // Each mob is a creature of its own: its level comes from its row, so a
  // Garden Snail is the same Lv.1 snail on every floor it appears on.
  const level = type.lvl;
  const e = elite ? ELITE : { SCALE: 1, SPD: 1, HP: 1, DMG: 1, EXP: 1 };
  const hp = mobHp(type, level, e.HP);
  // its damage is a random 50%-100% of this max, so two mobs of a kind don't hit alike
  const dmgMax = mobDmg(type, level, e.DMG);
  const w = Math.round(type.w * e.SCALE), h = Math.round(type.h * e.SCALE);
  // appear on a random free spot of the zone; patrol within its platform
  const spot = s.spots?.length ? s.spots[Math.floor(Math.random() * s.spots.length)] : s;
  const lo = s.minX ?? s.x - 110, hi = s.maxX ?? s.x + 110;
  game.mobs.push({
    x: spot.x, y: spot.y - h, w, h,
    vx: 0, vy: 0, home: (lo + hi) / 2, range: Math.max(4, (hi - lo) / 2), dir: Math.random() < 0.5 ? -1 : 1,
    type, name: type.n, hp, hpMax: hp, spd: Math.round(type.spd * P.MOB_SPEED * e.SPD),
    dmg: Math.round(dmgMax * (0.5 + Math.random() * 0.5)), // ...and hits you far harder per level
    fly: !!type.fly, col: type.col,
    // its species' HP share scales its EXP (an hp-130 species pays 1.3x an
    // hp-100 one's), and an elite's multiplier rides on top of that (#1449)
    level, exp: Math.round(mobExp(level) * (type.hp / 100)) * e.EXP,
    stun: 0, atkCd: 0, airTime: 0, aggro: false, hitFlash: 0, barT: 0, anim: Math.random() * 6, idleT: 0,
    ...(instant ? {} : { fadeIn: P.SPAWN_FADE }),
    spawn: s,
    ...(elite ? { elite: true } : {}),
  });
}

/** A platform's share of a wave: between half and half again its default group. */
export const waveFloor = (z: Spawn): number => Math.max(1, Math.round((z.cap ?? 1) * P.WAVE_MIN));
export const waveCeil = (z: Spawn): number => Math.max(1, Math.round((z.cap ?? 1) * P.WAVE_MAX));

/** The floor's mob budget: every platform's default group added together. */
export const floorBudget = (): number => game.floor.spawns.reduce((n, z) => n + (z.cap ?? 1), 0);

/** Field `n` enemies of this zone's own types on its platform. */
function spawnGroup(z: Spawn, n: number, instant = false): void {
  for (let i = 0; i < n; i++) {
    const type = mobTypeFor(z.types[Math.floor(Math.random() * z.types.length)]);
    spawnMob(z, type, Math.random() < ELITE.CHANCE, instant);
  }
}

/** A fresh floor starts with every platform at its default group. */
function spawnStart(): void {
  game.floor.spawns.forEach((z) => spawnGroup(z, z.cap ?? 1, true));
}

/** An enemy wave: half of what the floor is missing from its budget, so a floor
 *  at full strength gets nothing and a stripped platform gets back half of what
 *  it lost. Platforms below their min take from the wave first (the biggest
 *  deficit first), and whatever is left lands on platforms picked at random,
 *  none past its ceiling. */
export function spawnWave(): void {
  const zones = game.floor.spawns;
  const alive = (z: Spawn): number => game.mobs.filter((m) => m.spawn === z).length;
  const missing = floorBudget() - zones.reduce((n, z) => n + alive(z), 0);
  let left = Math.max(0, Math.ceil(missing / 2));
  const short = zones
    .map((z) => ({ z, need: waveFloor(z) - alive(z) }))
    .filter((s) => s.need > 0)
    .sort((a, b) => b.need - a.need);
  for (const { z, need } of short) {
    const want = Math.min(left, need);
    spawnGroup(z, want);
    left -= want;
  }
  while (left > 0) {
    const room = zones.filter((z) => alive(z) < waveCeil(z));
    if (!room.length) break;
    spawnGroup(room[Math.floor(Math.random() * room.length)], 1);
    left--;
  }
  // an invasion's elites ride along with the floor's own waves until it ends
  const inv = game.invasion;
  if (inv) for (let i = 0; i < INVASION.PER_WAVE; i++) spawnInvader(inv.mobs);
}

/* ---------------- invasions (#1578) ----------------
   Now and then a floor is struck by an invasion: elites of the mobs the floor
   itself fields (#1623) flood its platforms, and the whole map's drop rates
   are multiplied for its duration (see dropTable in gear.ts).
   The roll is random and runs on the fixed step (see tickWaves in
   update.ts): entering a map, or an invasion ending, sets it to a grace
   period plus a random wait (#1612). A town, with no platforms of its own
   to field the invaders, is passed over and the roll comes again; the
   low areas (up to Craggy Mountains) are never invaded. */

/** Set the next invasion's roll: the grace period, then a random wait within the range. */
function rollInvasion(): void {
  const [lo, hi] = INVASION.EVERY;
  game.invasionT = INVASION.GRACE + lo + Math.random() * (hi - lo);
}

/** Can this place be invaded? Only an area whose band reaches INVASION.MIN_TOP. */
export const invadable = (p: Place): boolean => !isTown(p) && (pathById(p.path)?.lvl[1] ?? 0) >= INVASION.MIN_TOP;

/** Drop one elite of an invasion's roster onto a random platform. */
function spawnInvader(mobs: MobType[]): void {
  const zones = game.floor.spawns;
  if (!zones.length) return;
  const z = zones[Math.floor(Math.random() * zones.length)];
  spawnMob(z, mobs[Math.floor(Math.random() * mobs.length)], true);
}

/** An invasion strikes this floor: a flood of elites of the mobs the floor
 *  itself fields (#1623), and the whole map's drop rates multiplied while it runs. */
function startInvasion(): void {
  // the floor's own roster: the enemy types its spawn zones field, resolved
  const mobs = [...new Set(game.floor.spawns.flatMap((z) => z.types))]
    .map((n) => MOB_BY_NAME[n])
    .filter((m): m is MobType => m !== undefined);
  if (mobs.length < 2) { rollInvasion(); return; }
  const area = areaOf(game.floor.place);
  game.invasion = { area, mobs, t: INVASION.DUR };
  // the flood: a surge of the invaders' elites, a share of the floor's budget
  const n = Math.max(INVASION.FLOOD_MIN, Math.round(floorBudget() * INVASION.FLOOD_FRAC));
  for (let i = 0; i < n; i++) spawnInvader(mobs);
  bannerMsg('AN INVASION!', `${area.toUpperCase()} ELITES - ${INVASION.DROP_MULT}x LOOT`);
  feedMsg(`${area} elites invade!`);
}

/** The invasion clock, on the fixed step: while no invasion runs, a random
 *  timer counts down to the next strike; while one runs, its duration counts
 *  down to the waves returning to normal (and the next roll being set). */
export function tickInvasion(dt: number): void {
  const inv = game.invasion;
  if (inv) {
    if ((inv.t -= dt) > 0) return;
    game.invasion = null;
    feedMsg('The invasion ends.');
    rollInvasion();
    return;
  }
  if (!invadable(game.floor.place)) return;
  if ((game.invasionT -= dt) <= 0) startInvasion();
}

/** Replace the current floor with a freshly generated one and populate mobs. */
/** How far either side of the ground's left-end arrival spot a player can
 *  arrive, px. */
export const SPAWN_SPREAD = 64;

/** How far either side of an arrival platform's centre a player arrives, px:
 *  near the centre rather than on its edge tiles (#1662), yet still spread so
 *  players arriving together don't stand on the same pixel. */
export const ARRIVE_SPREAD = TILE / 2;

/** Where a new arrival lands on an arrival platform's tops (`arrive`: a town's
 *  dais, a climb floor's safe platform — flat, contiguous tiles): near the
 *  tops' shared centre, spread by ARRIVE_SPREAD (#1662). Returns the tile the
 *  player stands on and their x. */
function arriveSpot(arrive: Platform[]): { plat: Platform; x: number } {
  const lo = Math.min(...arrive.map((t) => t.x)), hi = Math.max(...arrive.map((t) => t.x + t.w));
  const cx = Math.round((lo + hi) / 2 + (Math.random() * 2 - 1) * ARRIVE_SPREAD);
  return {
    plat: arrive.find((t) => cx >= t.x && cx < t.x + t.w) ?? arrive[arrive.length >> 1],
    x: cx - player.w / 2,
  };
}

/** The training dummy's look: a straw target on a post (not one of MOB_TYPES). */
export const DUMMY_TYPE: MobType = { n: 'Training Dummy', lvl: 1, hp: 100, w: 14, h: 24, spd: 0, dmg: 0, status: 'poison', col: '#c9a36b' };

/** Stand a town's training dummy on its ledge (a floor without one: nothing). */
function spawnDummy(): void {
  const d = game.floor.dummy;
  if (!d) return;
  const { w, h } = DUMMY_TYPE, hp = 1e9;
  game.mobs.push({
    x: d.x, y: d.y - h, w, h, vx: 0, vy: 0, home: d.x, range: 0, dir: -1,
    type: DUMMY_TYPE, name: DUMMY_TYPE.n, hp, hpMax: hp, spd: 0, dmg: 0, fly: false, col: DUMMY_TYPE.col,
    level: 1, exp: 0, stun: 0, atkCd: 0, airTime: 0, aggro: false, hitFlash: 0, barT: 0, anim: 0, idleT: 0,
    fadeIn: P.SPAWN_FADE,
    spawn: { x: d.x, y: d.y, types: [] }, training: true,
  });
}

/** Go to a place. Arriving in a town through a portal (`from`: where you came
 *  from) puts you at that town's portal leading back, if it has one: through a
 *  ward's gate you come out of the gate that returns there. */
export function gotoPlace(place: Place, from?: Place): void {
  game.floor = generateFloor(place);
  visitArea(areaOf(place));
  discover(place);
  // arriving in a town puts it on the summit portal's warp list for the run
  if (isTown(place) && !game.visited.includes(place.town)) game.visited.push(place.town);
  WORLD.h = game.floor.h;
  WORLD.w = game.floor.w;
  game.mobs.length = 0;
  game.shots.length = 0;
  game.fx.length = 0;
  game.timers.length = 0;
  game.dmgNums.length = 0;
  clearMobAttacks();
  game.waveT = 0;
  // an invasion is this floor's: leaving ends it; entering a map sets the next
  // roll afresh, grace period and all (#1612)
  game.invasion = null;
  rollInvasion();
  spawnStart();
  spawnBoss();
  spawnDummy();
  rollChest();
  // Drop the player onto the arrival platform (near the centre of its top: a
  // climb floor's safe platform, a town's dais, #1547, #1662), or with none (a
  // castle's other wards) onto the ground slab at its left end (#1530). Either
  // way arrivals are spread so players arriving together don't stand on the
  // same pixel (a ghost hidden exactly behind you is invisible).
  const ground = game.floor.platforms[0], arrive = game.floor.arrive;
  const back = from && game.floor.town ? game.floor.portals.find((q) => samePlace(q.to, from)) : undefined;
  const backPlat = back && game.floor.platforms.find((q) => q.y === back.y && back.x >= q.x && back.x < q.x + q.w);
  const spot = !backPlat && arrive ? arriveSpot(arrive) : undefined;
  const plat = backPlat || spot?.plat || ground;
  player.x = backPlat ? back!.x - player.w / 2
    : spot ? spot.x
    : ground.x + 2 * TILE - player.w / 2 + Math.round((Math.random() * 2 - 1) * SPAWN_SPREAD);
  player.y = plat.y - player.h;
  player.vx = 0; player.vy = 0;
  player.onGround = true; player.plat = plat;
  player.climb = null;
  player.leftClimbX = null;
  player.dropBlock = null;
  player.climbRush = false;
  centerCamera(); // the view opens on the player, not on the world's corner
  player.casting.useT = 0;
  player.casting.recoverT = 0;
  player.casting.queued = null;
  player.casting.queuedFace = 0;
  player.casting.queuedLocked = false;
  player.casting.key = null;
  player.hang.t = 0;
  player.rapid.armed = player.rapid.on = false;
  player.rush.t = 0; player.rush.hold = false; player.rush.dist = 0; player.rush.carry = []; player.rush.look = null;
  player.effects.length = 0; // effects don't follow you to another floor
  if (isIcy(game.floor.place)) feedMsg('The ground here is icy: mind your footing.');
}

/** Snap the camera onto the player (a fresh floor, a respawn): the position
 *  that centres them in the deadzone box, clamped like cameraTarget. Without
 *  this the view starts at the world's top-left and eases in from there. */
export function centerCamera(): void {
  const { w, h } = game.view;
  const x = player.x - w * (CAM.left + CAM.right) / 2;
  const y = player.y + player.h - h * (CAM.top + CAM.bottom) / 2;
  game.cam.x = Math.max(0, Math.min(x, WORLD.w - w));
  game.cam.y = Math.max(0, Math.min(y, WORLD.h - h));
}

/** Where the camera wants to be: the nearest position that puts the player
 *  inside the deadzone box (unchanged while they're inside it), kept within
 *  the world bounds. */
export function cameraTarget(): { x: number; y: number } {
  const { w, h } = game.view;
  const px = player.x, feet = player.y + player.h;
  let x = game.cam.x, y = game.cam.y;
  if (px < x + w * CAM.left) x = px - w * CAM.left;
  else if (px > x + w * CAM.right) x = px - w * CAM.right;
  if (feet < y + h * CAM.top) y = feet - h * CAM.top;
  else if (feet > y + h * CAM.bottom) y = feet - h * CAM.bottom;
  return {
    x: Math.max(0, Math.min(x, WORLD.w - w)),
    y: Math.max(0, Math.min(y, WORLD.h - h)),
  };
}

/** The camera's whole-pixel position, as the world is drawn: the camera
 *  rounded once, so the world only moves when the camera does and never
 *  rocks back and forth a pixel. Read while drawing, it sees the blended
 *  positions (interp.ts). The archer is drawn off it too (playerNudgeX). */
export function cameraPixel(): { x: number; y: number } {
  const { w, h } = game.view;
  const x = Math.round(game.cam.x);
  const y = Math.round(game.cam.y);
  return {
    x: Math.max(0, Math.min(x, WORLD.w - w)),
    y: Math.max(0, Math.min(y, WORLD.h - h)),
  };
}

/** The px (-1, 0 or 1) to shift the archer sideways as she's drawn, so her
 *  place on screen comes off the same rounded camera as the world: while the
 *  camera follows her at a steady run she holds still on screen, rather than
 *  her pixel and the camera's ticking over at different moments. Only
 *  sideways: up and down she stays on her own pixel, feet on the tiles. */
export function playerNudgeX(): number {
  const onScreen = Math.round(player.x - game.cam.x);
  return cameraPixel().x + onScreen - Math.round(player.x);
}

/** Map a spawn's stored mob level back to its MobType. */
function mobTypeFor(name: string | undefined): MobType {
  return MOB_BY_NAME[name ?? ''] ?? MOB_TYPES[0];
}

/** Award experience, cascading through as many levels as it covers. */
export function gainExp(amount: number): void {
  if (player.level >= 100) return;
  player.exp += amount;
  while (player.level < 100 && player.exp >= player.expNext) {
    player.exp -= player.expNext;
    levelUp();
  }
}

function levelUp(): void {
  player.level++;
  recalcStats();
  player.hp = player.hpMax; player.mp = player.mpMax;
  player.expNext = expToNext(player.level);
  player.ap += 1;
  const pick = player.level % SKILL_PICK_EVERY === 0;
  if (pick) player.sp += 1;
  game.fx.push({ type: 'levelUp', x: player.x, y: player.y + player.h, t: FX_DUR.levelUp, follow: true });
  sfx.levelUp();
  bannerMsg(`LEVEL ${player.level}`, `+1 AP${pick ? ' +1 SP' : ''} - ESC TO SPEND`);
  feedMsg(`Leveled up to ${player.level}!`, { col: FEED_ITEM });
  // reaching the next job's level makes you eligible for it: the feed names the
  // job and the town its Sage stands in (#1238)
  const next = nextJob();
  if (next && player.level === next.level)
    feedMsg(`${next.name.toUpperCase()} AWAITS - THE SAGE IN ${sageTown(next.job)?.name.split(' ')[0].toUpperCase() ?? ''}`);
}

/** Run `fn` after `delay` seconds of game time. */
export function later(delay: number, fn: () => void): void {
  game.timers.push({ t: delay, fn });
}

export function bannerMsg(text: string, sub = ''): void {
  game.banner = { text, sub, t: P.BANNER_T };
}

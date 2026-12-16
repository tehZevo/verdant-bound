import { mobLook } from './event';
import { AREA_BOSS, MOB_BY_NAME, P, TILE, WORLD } from './config';
import { clamp } from './util';
import { chaseDir } from './chase';
import { game, mobDmg, mobHp, player, spawnMob } from './state';
import { areaMobs, flatGroundTop, groundTopAt } from './floor';
import { STICK, surfaceBetween, surfaceYAt } from './physics';
import { qAttack } from './castrules';
import { areaOf, isPathEnd } from './world';
import { warpRows } from './warp';
import { mobExp, passiveBonus } from './progress';
import { gearDef, wornScroll } from './gear';
import { petBoostMult } from './pets';
import { feedMsg } from './feed';
import { bubbleUp, evasion, missChance, MISS_CAP } from './combat';
import { sfx } from './audio';
import { mobShots } from './mobattack';
import { setEmote } from './emotes';
import { SELF } from './chat';
import type { Mob, MobType, Platform, Portal, Spawn } from './types';

/* ============================================================
   BOSSES
   The last floor of every area has a boss: the area's strongest walking
   enemy, grown huge. It walks at you and, every few seconds, winds
   up one of two attacks (it shakes and flashes while it does):
   - charge: a fast rush along the ground; get out of its lane
   - slam: a jump that lands with a shockwave along the ground; be in
     the air (or far away) when it lands
   Harder bosses (Lv.SUMMON_LVL and up) also call in their area's enemies
   now and then; the hardest (Lv.ELITE_LVL and up) call in elites.
   A boss with a signature fight (AREA_BOSS, BOSS_KITS) swaps the slam
   for its own moves (#942), each one of: moving the boss, an area that
   hurts you, or a projectile:
   - cyclone: a whirlwind dropped where you stand; it forms for a moment,
     then hurts whoever is in it (a plain hit, with knockback) for a few s
   - wing beat: a gust shot level along the ground at you; jump it
   - gear shot (#1481): a heavy gear rolled slowly along the ground at you,
     after a long wind-up that shows it spinning up; jump it
   The floor's way up stays sealed until it's beaten.
   ============================================================ */

export const BOSS = {
  /** size multiple of the enemy it's based on */
  SCALE: 2,
  /** HP, damage and EXP multiples */
  HP: 10, DMG: 2, EXP: 12,
  /** coin piles it drops */
  COINS: 8,
  /** seconds between attacks, and the wind-up before each */
  CD: 2.6, WIND: 0.7,
  /** charge: speed multiple and length (s) */
  RUSH: 4, RUSH_T: 0.8,
  /** slam: jump speed, shockwave reach either side (px) and damage multiple */
  JUMP: 420, QUAKE_R: 110, QUAKE_DMG: 1.3,
  /** summoning: the boss level it starts at, and the level its summons turn elite */
  SUMMON_LVL: 30, ELITE_LVL: 60,
  /** s between summons, how many it calls each time (half on each side), and the most alive at once */
  SUMMON_CD: 9, SUMMON_N: 6, SUMMON_MAX: 6,
  /** px between the summons standing on one side of the boss */
  SUMMON_GAP: 24,
  /** beyond this (px) you're far enough away for a charge */
  FAR: 90,
  /** cyclone: half its width and its height (px), s it forms for (harmless,
   *  the telegraph) then s it whirls, and its damage multiple */
  CYCLONE_R: 10, CYCLONE_H: 44, CYCLONE_FORM: 0.6, CYCLONE_LIFE: 3, CYCLONE_DMG: 1,
  /** wing beat: the gust's speed (px/s), how far it flies (px) and its damage multiple */
  GUST_SPEED: 150, GUST_RANGE: 300, GUST_DMG: 1.2,
  /** gear shot: its longer wind-up (s, the big telegraph), the gear's radius
   *  (px; a hair inside its teeth, so a jump over it clears), its speed
   *  (px/s), how far it rolls (px) and its damage multiple */
  GEAR_WIND: 1.4, GEAR_R: 7, GEAR_SPEED: 90, GEAR_RANGE: 320, GEAR_DMG: 1.5,
} as const;

/** A boss's attacks, besides summoning. */
export type BossMove = 'charge' | 'slam' | 'cyclone' | 'wingbeat' | 'gearshot';
/** Every boss's moves unless its enemy has its own kit here (#942). */
const BASE_KIT: readonly BossMove[] = ['charge', 'slam'];
/** Signature kits, by the boss's enemy's name. */
export const BOSS_KITS: Record<string, readonly BossMove[]> = {
  Hawk: ['charge', 'cyclone', 'wingbeat'],
  'Clockwork Golem': ['charge', 'slam', 'gearshot'], // #1481
};
export const bossKit = (m: Mob): readonly BossMove[] => BOSS_KITS[m.type.n] ?? BASE_KIT;

/** The wind-up act that telegraphs each move. */
const WIND_OF: Record<BossMove, BossAct> = {
  charge: 'windCharge', slam: 'windSlam', cyclone: 'windCyclone', wingbeat: 'windWingbeat', gearshot: 'windGearshot',
};
/** How long it winds up a move: the gear shot's is longer, its big telegraph. */
const windTime = (move: BossMove): number => (move === 'gearshot' ? BOSS.GEAR_WIND : BOSS.WIND);

export type BossAct = 'walk' | 'windCharge' | 'charge' | 'windSlam' | 'slam' | 'windSummon' | 'windCyclone' | 'windWingbeat' | 'windGearshot';
export interface BossState {
  act: BossAct; t: number; cd: number; air: boolean;
  /** a summoner's countdown to its next summon (absent: it doesn't summon) */
  summonCd?: number;
  /** the zone its summons belong to (so they're counted, and kept off the waves) */
  pack?: Spawn;
  /** a slam down at a player below: the feet height it drops to (it
   *  passes through any platform above that on the way down) */
  dropTo?: number;
  /** the move it made last, so it mixes them up */
  last?: BossMove;
}

/** Shockwaves on the ground (drawn by render; they fade over QUAKE_T). */
/** ...a boss's reaches BOSS.QUAKE_R either side; an enemy's slam, its own `r` (#889). */
export const quakes: { x: number; y: number; t: number; r?: number }[] = [];
export const QUAKE_T = 0.45;

/** A boss's cyclone, standing on the ground at (x, y). */
export interface Cyclone {
  x: number; y: number;
  /** s it has been up (harmless until BOSS.CYCLONE_FORM) */
  age: number;
  dmg: number; lvl: number;
}
export const cyclones: Cyclone[] = [];

/** The enemy an area's boss is based on: the one AREA_BOSS names for it,
 *  else its strongest walker (fliers if it has nothing else). */
export function bossType(area: string): MobType {
  const named = AREA_BOSS[area];
  if (named) return MOB_BY_NAME[named];
  const pool = areaMobs(area);
  const walkers = pool.filter((m) => !m.fly);
  return (walkers.length ? walkers : pool).reduce((a, b) => (b.lvl > a.lvl ? b : a));
}

export const bossName = (t: MobType): string => `Giant ${mobLook(t.n)}`; // its Christmas look's name in December (#1580)

/** The boss on this floor, if it's still standing. */
export const bossAlive = (): Mob | undefined => game.mobs.find((m) => m.boss);

/** This area's boss is beaten, so its way up stays open. */
export const bossBeaten = (area: string): boolean => game.bossesBeaten.includes(area);

/** The ground a boss and its pack fight on, as the x range a mob may stand
 *  in: the whole floor — read live, as floors come in their path's size
 *  (#1694). The safe platform is no safe zone (#1329): the boss fights on
 *  and over it like anywhere else. */
const bossGround = (): { lo: number; hi: number } => ({ lo: 24, hi: WORLD.w - 24 });

/** Where a boss first stands: three quarters of the way along its ground,
 *  away from the safe platform you arrive on (on the far side of the floor
 *  from it), so it doesn't start on top of you. */
function bossStart(w: number): number {
  const { lo, hi } = bossGround();
  const safe = game.floor.platforms.filter((t) => !t.ground && t.block === undefined);
  const safeOnLeft = safe.some((t) => t.x === 0);
  return safeOnLeft ? Math.min(lo + (hi - lo) * 0.75, hi - w) : Math.max(lo + (hi - lo) * 0.25, lo + w);
}

/** On an area's last floor, put its boss on the ground (unless you've
 *  already beaten it). */
export function spawnBoss(): void {
  quakes.length = 0;
  cyclones.length = 0;
  if (game.floor.town || !isPathEnd(game.floor.place) || bossBeaten(areaOf(game.floor.place))) return;
  const type = bossType(areaOf(game.floor.place));
  const ground = game.floor.platforms[0];
  const w = type.w * BOSS.SCALE, h = type.h * BOSS.SCALE;
  const level = type.lvl; // the boss is this mob, so it is this mob's level
  // A boss scales on the same exponential curves as its base mob (see state.ts),
  // just multiplied up: 10× HP and 2× damage - and, like a regular mob, it rolls
  // its hit for a random 50%-100% of that max (#1266), so no boss hits alike.
  const hp = mobHp(type, level, BOSS.HP);
  const dmgMax = mobDmg(type, level, BOSS.DMG);
  // it starts away from the safe platform, and patrols the whole floor; on
  // the terrain's surface at its column, not sunk into a hill (#1651)
  const { lo, hi } = bossGround(), mid = (lo + hi) / 2;
  const startX = bossStart(w);
  const startY = groundTopAt(game.floor.platforms.filter((p) => p.ground), startX)?.y ?? ground.y;
  game.mobs.push({
    x: startX, y: startY - h, w, h,
    vx: 0, vy: 0, home: mid, range: (hi - lo) / 2, dir: -1,
    type, name: bossName(type), hp, hpMax: hp, spd: type.spd,
    dmg: Math.round(dmgMax * (0.5 + Math.random() * 0.5)),
    fly: false, col: type.col, level, exp: mobExp(level) * BOSS.EXP,
    stun: 0, atkCd: 0, airTime: 0, aggro: true, hitFlash: 0, barT: 0, anim: 0, idleT: 0,
    spawn: { x: mid, y: startY, types: [], minX: lo, maxX: hi },
    boss: { act: 'walk', t: 0, cd: BOSS.CD, air: false, ...(level >= BOSS.SUMMON_LVL ? { summonCd: BOSS.SUMMON_CD } : {}) },
  });
}

/** The enemies a boss has summoned that are still up. */
export const minions = (m: Mob): Mob[] => game.mobs.filter((o) => !o.boss && m.boss?.pack && o.spawn === m.boss.pack);

/** The tiles one platform is made of: the ground's (slab and terrain), a
 *  block's, or the safe platform's (#1651). */
function tilesOf(plat: Platform): Platform[] {
  return game.floor.platforms.filter((p) =>
    plat.ground ? !!p.ground : plat.block === undefined ? !p.ground && p.block === undefined : p.block === plat.block);
}

/** The columns on the platform `plat` a summon can stand on (#1651): on the
 *  ground, the flat spots the ground's own spawns use; on a block or the safe
 *  platform, its flat top — a column whose tile and the tile either side of
 *  it are flat tops of that same platform, room for a body to stand and
 *  patrol on. */
function standSpots(plat: Platform | null, lo: number, hi: number): { x: number, y: number }[] {
  const spots: { x: number, y: number }[] = [];
  if (plat && !plat.ground) {
    const mine = tilesOf(plat);
    for (const t of mine) {
      if (t.slope || t.inner) continue;
      const flat = (x: number): boolean => mine.some((q) => q.x === x && !q.slope && !q.inner && q.y === t.y);
      if (flat(t.x - TILE) && flat(t.x + TILE)) spots.push({ x: t.x, y: t.y });
    }
    return spots;
  }
  const grounds = tilesOf(plat ?? game.floor.platforms[0]);
  for (let x = lo; x <= hi; x += TILE) {
    const y = flatGroundTop(grounds, x);
    if (y !== null) spots.push({ x, y });
  }
  return spots;
}

/** Call in SUMMON_N of the area's own enemies (up to SUMMON_MAX alive),
 *  alternating sides of the boss and spread SUMMON_GAP apart on the platform
 *  he stands on, so a full call lands three on each side; elites from a
 *  Lv.ELITE_LVL+ boss. They come in angry, on the surface there (#1651). */
export function summon(m: Mob): void {
  const b = m.boss!;
  const { lo, hi } = bossGround();
  // the summons join the boss where he stands (#1651): on whatever platform
  // is under him now, at flat spots near him, not on the slab below a hill
  const plat = surfaceBetween(m.x, m.w, m.y + m.h - STICK, m.y + m.h + STICK, null);
  const spots = standSpots(plat, lo, hi);
  const mine = plat && !plat.ground ? tilesOf(plat) : null;
  const pool = areaMobs(areaOf(game.floor.place)).filter((t) => !t.fly && t !== m.type);
  const types = pool.length ? pool : [m.type];
  const n = Math.min(BOSS.SUMMON_N, BOSS.SUMMON_MAX - minions(m).length);
  b.pack ??= { x: m.x, y: m.y + m.h, types: [], minX: lo, maxX: hi };
  const used = new Set<number>();
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1, nth = Math.floor(i / 2); // nth out from the boss on its side
    const want = clamp(m.x + side * (m.w / 2 + 16 + nth * BOSS.SUMMON_GAP), lo, hi);
    // the nearest flat spot this side has that no other summon took, so the
    // spread stays one per spot; anywhere unspent if that side has none
    const free = spots.filter((s) => !used.has(s.x));
    const onSide = free.filter((s) => (side < 0 ? s.x <= m.x : s.x >= m.x));
    const reach = onSide.length ? onSide : free;
    const spot = reach.length
      ? reach.reduce((a, s) => (Math.abs(s.x - want) < Math.abs(a.x - want) ? s : a))
      : { x: want, y: plat ? surfaceYAt(plat, want) : m.y + m.h };
    used.add(spot.x);
    b.pack.x = spot.x; b.pack.y = spot.y;
    b.pack.block = plat && plat.block !== undefined ? plat.block : undefined;
    b.pack.minX = mine ? Math.min(...mine.map((t) => t.x)) : lo;
    b.pack.maxX = mine ? Math.max(...mine.map((t) => t.x + t.w)) : hi;
    spawnMob(b.pack, types[Math.floor(Math.random() * types.length)], m.level >= BOSS.ELITE_LVL);
    const s = game.mobs[game.mobs.length - 1];
    s.aggro = true;
  }
  if (n > 0) { sfx.hit({ x: m.x, y: m.y + m.h }); feedMsg(`${m.name} calls for help!`); }
}


/** Add the push `add` to speed `v`, but never past |add| in its direction:
 *  faster than that already, v is left as it is. */
export const capAdd = (v: number, add: number): number => {
  const d = Math.sign(add), max = Math.abs(add);
  return v * d >= max ? v : d * Math.min(v * d + max, max);
};

/** s of i-frames after an enemy attack on you, hit or miss. */
export const HIT_IFRAMES = 1.5;

/** Hurt the player (unless they're still flashing from the last hit). True if it landed.
 *  Hit by something at `fromX`, they're bumped a little up and back, away from it (on top of their own momentum)
 *  (not while climbing, hovering in Skyward Assault, in the middle of a Q, or while the Aqua Barrier bubble
 *  is up — the bubble holds her footing). The attacker's level sets
 *  how often it misses (see missChance), and your DEX adds evasion on top
 *  (see evasion) unless the hit declares itself unavoidable (`canEvade` off,
 *  a fall's hard landing); the gear's evasion scrolls add on top too; `def` off (a fall, say) takes the hit
 *  at full strength, whatever armor you wear. The two stack under a 90% cap
 *  (#1521), so even the most lopsided matchup leaves a hit in ten landing. */
export function hurtPlayer(dmg: number, fromX?: number, attackerLvl = 0, def = true, canEvade = true): boolean {
  if (player.invuln > 0 || player.hp <= 0) return false; // no hitting an archer who's down
  if (Math.random() < Math.min(MISS_CAP, missChance(attackerLvl, player.level) + (canEvade ? evasion(player.dex) + wornScroll('evasion') : 0))) {
    // a missed attack shows "MISS" over the player, like the player's own misses
    game.dmgNums.push({ x: player.x, y: player.y - 14, v: 0, t: 1, crit: false, vy: -12, txt: 'MISS', col: '#ffffff' });
    // and it starts the same i-frame cooldown a hit would, so an enemy pressed
    // against you doesn't re-roll (and spam MISS) every frame; it's quiet,
    // though: no invulnerable flashing for an attack that never landed
    player.invuln = HIT_IFRAMES;
    player.invulnQuiet = true;
    return false;
  }
  if (fromX !== undefined && !player.climb && player.hang.t <= 0 && !qAttack() && !bubbleUp()) {
    const away = Math.sign(player.x - fromX) || -player.face;
    // added to the momentum you already had, but capped at the knockback's own
    // speed (like Ember Rain's hop): already going that fast that way, it adds nothing
    player.vx = capAdd(player.vx, away * P.HIT_PUSH);
    player.vy = capAdd(player.vy, -P.HIT_HOP);
    player.onGround = false;
  }
  // armor takes its flat DEF (raised by the pet boost, #1708) off the hit,
  // then the Aqua Barrier (while it's up) a share of the rest
  const bubble = bubbleUp() ? passiveBonus('aqua-barrier') : 0;
  dmg = Math.max(1, Math.round((dmg - (def ? gearDef() * petBoostMult() : 0)) * (1 - bubble)));
  player.hp = Math.max(0, player.hp - dmg);
  player.combatT = P.COMBAT_TIME;
  player.invuln = HIT_IFRAMES;
  player.invulnQuiet = false; // a real hit flashes
  sfx.hit();
  game.dmgNums.push({ x: player.x, y: player.y - 14, v: dmg, t: 1, crit: false, vy: -12, col: '#b06cff' });
  // a wince on the new sprite's face (the old one has no face to show it on)
  setEmote(SELF, 'flinch', performance.now());
  return true;
}

/** The boss's moves for one step (instead of the usual patrol and chase). */
export function bossMove(m: Mob, dt: number, lo: number, hi: number): void {
  const b = m.boss!;
  const d = player.x - m.x;
  b.t -= dt;
  switch (b.act) {
    case 'walk': {
      // Turn like the regular enemies: sweep a few tiles past you before
      // rounding, rather than whipping round every time you step past it.
      m.dir = chaseDir(m, lo, hi);
      m.vx += (m.dir * m.spd - m.vx) * Math.min(1, 8 * dt);
      if (b.summonCd !== undefined) b.summonCd -= dt;
      if ((b.cd -= dt) <= 0 && b.summonCd !== undefined && b.summonCd <= 0 && minions(m).length < BOSS.SUMMON_MAX) {
        // a summoner's turn to call for help (it winds up the same way)
        b.act = 'windSummon'; b.t = BOSS.WIND;
      } else if (b.cd <= 0) {
        b.last = pickMove(m, Math.abs(d));
        b.act = WIND_OF[b.last];
        b.t = windTime(b.last);
      }
      break;
    }
    case 'windCyclone':
      m.vx *= 0.7;
      if (b.t <= 0) { dropCyclone(m); rest(m); }
      break;
    case 'windWingbeat':
      m.vx *= 0.7;
      m.dir = Math.sign(d) || m.dir;
      if (b.t <= 0) { wingBeat(m); rest(m); }
      break;
    case 'windGearshot':
      m.vx *= 0.7;
      m.dir = Math.sign(d) || m.dir;
      if (b.t <= 0) { gearShot(m); rest(m); }
      break;
    case 'windSummon':
      m.vx *= 0.7;
      if (b.t <= 0) { summon(m); b.summonCd = BOSS.SUMMON_CD; rest(m); }
      break;
    case 'windCharge':
    case 'windSlam':
      m.vx *= 0.7;
      if (b.act === 'windCharge') m.dir = Math.sign(d) || m.dir;
      if (b.t <= 0) {
        if (b.act === 'windCharge') { b.act = 'charge'; b.t = BOSS.RUSH_T; }
        else {
          // Leap at the platform you are standing on, not always the one
          // directly above: rise to your feet (capped at the leap's reach)
          // and travel the horizontal distance in the same arc.
          // Below it, it hops and drops down through its own platform to
          // yours, the arc stretched by the fall.
          b.act = 'slam'; b.air = false;
          const feet = player.y + player.h;
          const rise = Math.max(0, (m.y + m.h) - feet);
          const fall = player.onGround ? Math.max(0, feet - (m.y + m.h)) : 0;
          b.dropTo = fall > 16 ? feet : undefined;
          m.vy = -Math.min(BOSS.JUMP, Math.sqrt(2 * P.GRAVITY * (rise + 10)));
          // airtime for that arc (up, then down to the landing height), used
          // to pace the stride
          const v0 = -m.vy, drop = b.dropTo !== undefined ? fall : 0;
          const t = (v0 + Math.sqrt(v0 * v0 + 2 * P.GRAVITY * drop)) / P.GRAVITY;
          m.vx = Math.sign(d) * clamp(Math.abs(d) / Math.max(t, 0.15), m.spd, m.spd * 3);
        }
      }
      break;
    case 'charge':
      m.vx = m.dir * m.spd * BOSS.RUSH;
      if (b.t <= 0 || (m.dir > 0 && m.x >= hi - 1) || (m.dir < 0 && m.x <= lo + 1)) rest(m);
      break;
    case 'slam':
      if (m.vy < 0) b.air = true;
      // landed: the shockwave runs along the ground; only a player on the
      // ground near it gets hit
      if (b.air && m.vy === 0) {
        quakes.push({ x: m.x, y: m.y + m.h, t: QUAKE_T });
        sfx.hit({ x: m.x, y: m.y + m.h });
        const feet = player.y + player.h;
        if (player.onGround && !m.fadeIn && Math.abs(d) < BOSS.QUAKE_R + m.w / 2 && Math.abs(feet - (m.y + m.h)) < 20) hurtPlayer(Math.round(m.dmg * BOSS.QUAKE_DMG), m.x, m.level);
        rest(m);
      }
      break;
  }
}

/** Its next move from its kit: a charge only when you're far away, a slam
 *  only when you're close; any other move from anywhere. Not the same move
 *  twice running when it has another to hand. */
function pickMove(m: Mob, dist: number): BossMove {
  const fits = bossKit(m).filter((k) => (k === 'charge' ? dist > BOSS.FAR : k === 'slam' ? dist <= BOSS.FAR : true));
  const fresh = fits.filter((k) => k !== m.boss!.last);
  const pool = fresh.length ? fresh : fits.length ? fits : bossKit(m);
  return pool[Math.floor(Math.random() * pool.length)];
}

/** A cyclone where you stand: at your feet on the ground, or on the ground
 *  under you when you're in the air. */
function dropCyclone(m: Mob): void {
  const feet = player.y + player.h;
  const under = groundTopAt(game.floor.platforms.filter((p) => p.ground), player.x)?.y ?? game.floor.platforms[0].y;
  const y = player.onGround ? feet : under;
  cyclones.push({ x: player.x, y, age: 0, dmg: Math.round(m.dmg * BOSS.CYCLONE_DMG), lvl: m.level });
  sfx.hit({ x: player.x, y });
}

/** A wing beat: a gust shot level along the ground your way, at shin height
 *  so a jump clears it. */
function wingBeat(m: Mob): void {
  const x = m.x + m.dir * m.w / 2, y = m.y + m.h - 8;
  mobShots.push({
    kind: 'gust', x, y, vx: m.dir * BOSS.GUST_SPEED, vy: 0, t: BOSS.GUST_RANGE / BOSS.GUST_SPEED,
    dmg: Math.round(m.dmg * BOSS.GUST_DMG), lvl: m.level, hit: 0,
  });
}

/** Where a gear shot leaves from: rolling on the ground just ahead of the boss. */
export function gearSpot(m: Mob): { x: number; y: number } {
  return { x: m.x + m.dir * (m.w / 2 + BOSS.GEAR_R), y: m.y + m.h - BOSS.GEAR_R };
}

/** A gear shot: a heavy gear rolled slowly along the ground your way, low
 *  enough that a jump clears it. */
function gearShot(m: Mob): void {
  const { x, y } = gearSpot(m);
  mobShots.push({
    kind: 'gear', x, y, vx: m.dir * BOSS.GEAR_SPEED, vy: 0, t: BOSS.GEAR_RANGE / BOSS.GEAR_SPEED,
    dmg: Math.round(m.dmg * BOSS.GEAR_DMG), lvl: m.level, hit: 0, r: BOSS.GEAR_R,
  });
  sfx.hit({ x, y });
}

/** Is any of your body inside the cyclone's column? */
export function inCyclone(c: Cyclone): boolean {
  return Math.abs(player.x - c.x) < BOSS.CYCLONE_R + player.w / 2
    && player.y < c.y && player.y + player.h > c.y - BOSS.CYCLONE_H;
}

/** Whirl the cyclones: once formed, one you're in hits you (a plain hit,
 *  knocking you out of it); each blows out after its life. */
export function updateCyclones(dt: number): void {
  for (let i = cyclones.length - 1; i >= 0; i--) {
    const c = cyclones[i];
    c.age += dt;
    if (c.age >= BOSS.CYCLONE_FORM + BOSS.CYCLONE_LIFE) { cyclones.splice(i, 1); continue; }
    if (c.age >= BOSS.CYCLONE_FORM && inCyclone(c)) hurtPlayer(c.dmg, c.x, c.lvl);
  }
}

function rest(m: Mob): void {
  const b = m.boss!;
  b.act = 'walk'; b.cd = BOSS.CD; m.vx = 0; b.dropTo = undefined;
}


/** True while the boss is winding up (it flashes and shakes). */
export const windingUp = (m: Mob): boolean => !!m.boss?.act.startsWith('wind');

/** Fade the shockwaves. */
export function updateQuakes(dt: number): void {
  for (let i = quakes.length - 1; i >= 0; i--) if ((quakes[i].t -= dt) <= 0) quakes.splice(i, 1);
}

/** A boss went down: a pile of coins, the word that the way up is open, and
 *  the area remembered as beaten so the boss stays down. */
export function bossDown(m: Mob, drop: (m: Mob) => void): void {
  const area = areaOf(game.floor.place);
  cyclones.length = 0; // its cyclones blow out with it
  if (!bossBeaten(area)) game.bossesBeaten.push(area);
  // the piles leave from the boss itself and the kill's slot batch spreads
  // them evenly about it, like every other kill's drops (#1525): a fan of
  // offsets here would land on top of the shuffled slots and skew the spread
  for (let i = 0; i < BOSS.COINS; i++) drop(m);
  feedMsg(`${m.name} defeated`);
}

/** Can a portal be used? Ways up stay sealed while the boss stands, and the
 *  warp pedestal stays sealed while there is nowhere to warp to. */
export function portalOpen(p: Portal): boolean {
  if (p.warp) return warpRows().length > 0;
  return !!p.down || !bossAlive();
}

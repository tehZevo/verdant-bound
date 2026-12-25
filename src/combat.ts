import { expMult } from './cheer';
import { dpsHit } from './dummydps';
import { bump } from './achievements';
import { sfx } from './audio';
import { ELITE, P } from './config';
import { dev } from './dev';
import { localKill } from './boost';
import { baseWatt, dropGear, wornScroll } from './gear';
import { dropCoins, openDropSlots, closeDropSlots } from './economy';
import { game, gainExp, gotoPlace, later, player } from './state';
import { FEED_GAIN, feedMsg } from './feed';
import { lastTown } from './world';
import { fervorMax, gearStat, isLearned, passiveBonus, statTotal } from './progress';
import { BOSS, bossDown } from './boss';
import { addCorpse } from './deaths';
import { questKill } from './quests';
import { applyStatus, clearStatus, hasStatus, STATUS } from './status';
import type { DamageOpts, DmgNum, Mob, ShotSprite, StatusKind } from './types';
import { closeLinks } from './links';
import { carried } from './mobai';
import { showHurtbox } from './hitboxes';
import { petBoostMult, petKill } from './pets';

const rand = (a: number, b: number): number => a + Math.random() * (b - a);

/** The Aqua Barrier passive only holds while you carry more than AQUA_FERVOR stacks. */
export const bubbleUp = (): boolean => isLearned('aqua-barrier') && game.player.fervor > P.AQUA_FERVOR;
/** Base 15% crit, raised 2% a point by WIS and 1% a stack by Fervor. */
export const CRIT_PER_POINT = 0.02;
const rawCrit = (stacks = game.player.fervor): number =>
  0.15 + (game.player.stats.wis + gearStat('wis')) * CRIT_PER_POINT + stacks * P.FERVOR_CRIT + wornScroll('crit');
export const critChance = (stacks?: number): number => Math.min(1, rawCrit(stacks));
/** Crit chance past 100%: every 1% over turns into 1% more crit damage. */
export const critOverflow = (stacks?: number): number => Math.max(0, rawCrit(stacks) - 1);
/** Crits hit for 2x, plus whatever crit chance spilled past the cap. */
export const CRIT_BASE = 2;
export const critMult = (stacks?: number): number => CRIT_BASE + critOverflow(stacks);
/** Built-in damage bonus every attack gets. */
export const passiveDmg = (): number => 1.0;
/** Twin Echoes doubles your arrows (see shotCount) at the cost of per-hit
 *  damage: each arrow deals 60%, so total damage rises from 100% to ~120%. */
export const twinEchoMult = (): number => passiveBonus('twin-echoes') > 0 ? 0.6 : 1;

/* ---- The damage pipeline, in three parts (see damage()). ---- */

/** (1) Base attack: the weapon's watt × your DEX (see recalcStats). This is
 *  the "attack" the whole build raises; gear is the watt, not a bonus. */
export const baseAttack = (): number => game.player.war;
/** (1, magic) Magic attack (#1306): the same, with WIS in place of DEX — the
 *  weapon's watt × your WIS, plus the attack scrolls' bonus. */
export const magicAttack = (): number => baseWatt() * statTotal('wis') + wornScroll('attack');

/** (2) Modifiers: multiplicative buffs stacked on base attack — passives
 *  (Twin Echoes) and the pet boost (#1708). Crit (which Fervor feeds),
 *  variance and the airborne bonus are per-hit and applied in damage(), not here. */
export const damageModifiers = (): number => passiveDmg() * twinEchoMult() * petBoostMult();

/** (3) Applied damage, before the target's defense: base attack (or magic
 *  attack) × modifiers × the attack skill's own multiplier (mult, e.g. Double
 *  Shot's 120%). */
export const appliedDamage = (mult: number, magic = false): number => (magic ? magicAttack() : baseAttack()) * damageModifiers() * mult;

/** No miss roll ever goes past this: however lopsided the level gap is, one
 *  hit in ten lands (#1521). The stacked miss-plus-evasion roll in hurtPlayer
 *  caps here too, so neither direction is ever a guaranteed miss. */
export const MISS_CAP = 0.9;

/** Level-based miss rate: each level the target stands above the attacker
 *  adds 5% to the chance of missing it, capped at 90% (#1521). The
 *  mob-misses-you roll (see hurtPlayer); the archer's shots roll their own,
 *  with WIS accuracy folded in (see shotMissChance). */
export const missChance = (attackerLvl: number, targetLvl: number): number =>
  Math.max(0, Math.min(MISS_CAP, 0.05 * (targetLvl - attackerLvl)));

/** The archer's shot miss chance (#1028): every shot starts at 90% to land —
 *  even-level fights no longer always hit — and every invested WIS point
 *  (points above STAT_START, gear scrolls included) adds 5%. It counters the
 *  level gap 1:1: two points wipe an even-level glance, ten wipe a 10-level
 *  gap, and a fully stacked build can stop missing outright (no floor). The
 *  mob-misses-you roll keeps the pure level gap plus DEX evasion (see
 *  hurtPlayer): DEX is evasion, WIS is accuracy. */
export const shotMissChance = (attackerLvl: number, targetLvl: number, investedWis: number): number => {
  const accuracy = Math.min(1, P.ACCURACY_BASE + P.ACCURACY_PER_POINT * investedWis);
  return Math.min(MISS_CAP,
    Math.max(1 - accuracy, P.ACCURACY_PER_POINT * (targetLvl - attackerLvl - investedWis)));
};

/** Evasion from DEX (#1301): 1% per point of total DEX, capped at 70% (the
 *  cap lands at DEX 70; everyone starts at 10% with DEX 10). It only rides the
 *  mob-misses-you roll and stacks with the level gap above; the archer's own
 *  shots buy their accuracy with WIS instead (see shotMissChance). */
export const evasion = (dex: number): number => Math.min(0.7, 0.01 * dex);

/** Seconds the enemy HP bar stays up after a hit. */
export const BAR_SHOW = 4;

/** The beat a cast's individual hits land on, and the base of the knockback
 *  slide (KNOCK_DUR) — the hitstun itself is STUN_MIN, once per cast (see
 *  damage). And the longest a death can wait on an attack's remaining hits. */
export const HITSTUN = 0.35, DYING_MAX = 0.6;
/** The shortest hitstun a cast puts on an enemy it finds out of it (see
 *  damage, castStun): the stun runs its course once applied — no hit and no
 *  later cast refreshes it. */
export const STUN_MIN = 0.5;
/** px a cast knocks an enemy back when it lands it into hitstun (half a
 *  tile): the cast's first connecting hit queues the push, and no hit or
 *  later cast inside the running stun moves it again (see damage). Bosses
 *  and the training dummy shrug it off. */
export const KNOCKBACK = 8;
/** The knockback is no snap: the enemy slides back over KNOCK_DUR at
 *  KNOCK_SPEED, and the hit kills its momentum, so nothing carries it back
 *  toward the player while it flinches (see the mobai knock step). */
export const KNOCK_DUR = HITSTUN / 2;
export const KNOCK_SPEED = KNOCKBACK / KNOCK_DUR;
/** px/s a midair enemy pops up when struck: it cancels the fall and keeps the
 *  enemy in the air for the aerial follow-up. */
export const HIT_FLOAT_VY = -60;
/** px/s a launcher pops the enemy up at. */
export const LAUNCH_VY = -243;
/** Brief i-frames a missed attack grants (see the miss branch of damage). */
export const MISS_IFRAMES = 0.35;

/** Fervor a link builds on first contact with `target`: 2 on a burning
 *  enemy with Kindling learned, else 1. */
const fervorGain = (target: Mob): number =>
  isLearned('kindling') && hasStatus(target, 'burn') ? 2 : 1;

/** A link's first contact with an enemy (hit or miss) adds its Fervor stacks
 *  and restarts the fade timer. */
function landFervor(target: Mob): void {
  const p = game.player;
  if (!p.fervorPending) return;
  p.fervorPending = false;
  p.fervor = Math.min(fervorMax(), p.fervor + fervorGain(target));
  p.fervorT = P.FERVOR_T;
}

/** Lock an enemy in hitstun for at least `secs`; a longer lockout already
 *  running is kept. */
function flinch(target: Mob, secs: number): void {
  if ((target.hurt ?? 0) >= secs) return;
  target.hurt = secs;
}

/** The hitstun a cast puts on with `left` of its hits still to land (the
 *  connecting one included): STUN_MIN, or longer if those hits span more,
 *  so the enemy is still flinching when the cast's last hit lands. */
export const castStun = (left: number): number => Math.max(STUN_MIN, left * NUM_GAP);

export function damage(target: Mob, mult: number, opts: DamageOpts = {}): void {
  landFervor(target);
  // the higher-level target dodges more (see shotMissChance); the training
  // dummy is exempt from the roll outright, so it stays a clean DPS meter
  if (target.training) target.level = game.player.level;
  else target.aggro = true;
  // A cast's hits (its own, doubled by Twin Echoes — see shotCount) land one
  // per NUM_GAP, the way its numbers always have. Spreading the hits over
  // frames is what lets an airborne enemy take a separate pop from each of
  // them (see applyHit), so a four-hit sweep lifts it in four visible steps.
  // Hitstun and the knockback belong to a cast's first connecting hit, and
  // only to a cast that finds the enemy out of hitstun: the stun runs its
  // course once applied, and neither the hits after it nor any cast that
  // lands inside it refreshes it or moves the enemy. The stun lasts through
  // the rest of that cast's hits (castStun), so a long cast can't let the
  // enemy recover and act between its own hits (#1342).
  const hits = opts.hits ?? 1;
  let connected = false;
  for (let h = 0; h < hits; h++) {
    const last = h === hits - 1;
    later(h * NUM_GAP, () => {
      if (!connected) {
        connected = applyHit(target, mult, opts, h);
        // A connecting cast that finds the enemy out of hitstun starts a new
        // one and knocks it back: the push queues here and slides out over
        // KNOCK_DUR (the mobai knock step). A cast that lands inside a running
        // stun neither refreshes it nor moves the enemy — once applied, the
        // stun runs its course, so continuous casting can't hold it open. The
        // dummy and bosses shrug the knock off, and an airborne enemy only
        // takes the upward pop (applyHit), never a sideways shove (#1311).
        if (connected && (target.hurt ?? 0) <= 0) {
          flinch(target, castStun(hits - h));
          if (!target.training && !target.boss && target.airTime <= 0) { target.vx = 0; target.knock = KNOCKBACK; }
        }
      } else {
        applyHit(target, mult, opts, h);
      }
      // The mob dies once the last of them lands. One the rush is carrying
      // stays on its feet, riding along, until the carry ends (see mobai).
      if (!last || target.hp > 0) return;
      if (carried(target)) target.dying = DYING_MAX;
      else killMob(target);
    });
  }
}

/** One of a cast's hits: rolls its own dodge, variance and crit, and throws up
 *  its number on line `k` of the cast's stack. Returns whether it connected —
 *  the stun and the knockback ride a cast's first connecting hit, and only
 *  when it finds the enemy out of hitstun (see damage). */
function applyHit(target: Mob, mult: number, opts: DamageOpts, k: number): boolean {
  // WIS accuracy (#1028) rolls against the level gap; the training dummy is
  // exempt so it never glances (see damage)
  if (!target.training && Math.random() < shotMissChance(game.player.level, target.level, statTotal('wis') - P.STAT_START)) {
    // the MISS rides the same floating-number treatment as a hit
    game.dmgNums.push(stackedNum(target, 0, false, 'MISS', k));
    // and it buys a moment of safety: the same i-frames a hit would grant,
    // without the flashing sprite (the shot is spent, you're not re-hit)
    game.player.invuln = Math.max(game.player.invuln, MISS_IFRAMES);
    game.player.invulnQuiet = true;
    return false;
  }
  // the weapon in hand multiplies everything the bow fires (see baseAttack)
  let dmg = appliedDamage(mult, opts.magic) * rand(0.7, 1);
  const crit = Math.random() < critChance(opts.fervor);
  if (crit) dmg *= critMult(opts.fervor);
  if (opts.airborne && airborne(target)) dmg *= 1.30;  // Rush Toss airborne bonus
  if (opts.stunBonus && target.stun > 0) dmg *= 1.30;  // Crystal Tide / Electric Blitz stun bonus
  if (opts.burnBonus && hasStatus(target, 'burn')) dmg *= 1.30;  // burn bonus (Bolt Flurry, Gale Stream, Quick/Double Shot)
  // dev 1 damage mode (/): every hit collapses to a single point
  dmg = dev.oneDamage ? 1 : Math.round(dmg);
  // lifesteal scrolls heal you for a share of the damage you land (#1500)
  const ls = wornScroll('lifesteal');
  if (ls > 0) game.player.hp = Math.min(game.player.hpMax, game.player.hp + dmg * ls);
  // each status scroll line (#1776) is its own chance for the hit to carry that element
  for (const kind of Object.keys(STATUS) as StatusKind[]) {
    const proc = wornScroll(kind);
    if (proc > 0 && Math.random() < proc) applyStatus(target, kind);
  }
  target.hp -= dmg;
  target.hitFlash = 0.14;
  target.barT = BAR_SHOW;
  // every hit's number comes with its own hit sound, in this enemy's voice
  // (4 hits, 4 sounds; allow() caps a crowd's worth landing at once), but the
  // cast's spark rides its first hit only
  sfx.mobHit(target.name, { x: target.x, y: target.y + target.h });
  const bang = k === 0;
  if (target.training) {
    // it shows the hit and its number, then shrugs it off: no knock, no death
    target.hp = target.hpMax;
    dpsHit(target, dmg);
    if (bang && !opts.noFx) game.fx.push({ type: opts.fx ?? (crit ? 'crit' : 'hit'), x: target.x, y: target.y + target.h / 2, t: 0.24, face: -game.player.face });
    game.dmgNums.push(stackedNum(target, dmg, crit, undefined, k));
    return true;
  }
  target.aggro = true;
  if (bang && !opts.noFx) {
    const hx = target.x + rand(-4, 4), hy = target.y + target.h / 2 + rand(-4, 4);
    game.fx.push({ type: opts.fx ?? (crit ? 'crit' : 'hit'), x: hx, y: hy, t: opts.fx === 'stunHit' ? 0.3 : crit && !opts.fx ? 0.28 : 0.24, face: -game.player.face }); // streaks point back at the shooter
  }
  game.dmgNums.push(stackedNum(target, dmg, crit, undefined, k));
  if (opts.stun) target.stun = Math.max(target.stun, 2.0);
  // A launcher pops the enemy straight up: cancel its horizontal drift so it
  // rises in place (and is there for the aerial follow-up). The enemy stays
  // airborne until it lands, so airTime is a flag rather than a countdown.
  // The launch is the cast's, not each hit's: the first beat puts the enemy in
  // the air, and the beats after it pop it like the midair hits they are.
  if (opts.launch && k === 0) { target.airTime = Infinity; target.vx = 0; target.vy = LAUNCH_VY; }
  // Struck midair (and not relaunched): cancel the fall and its drift with a
  // small pop, so the exchange keeps the enemy in place rather than beating it
  // earthward. Take the stronger of the two upward speeds, so a pop landing
  // while the launch's own rise is still going doesn't cut it short.
  else if (target.airTime > 0) { target.vx = 0; target.vy = Math.min(target.vy, HIT_FLOAT_VY); }
  return true;
}

/** Multi-hit numbers stack: a cast's `hits` numbers stack one line higher each,
 *  and each one goes up as its own hit lands (one per NUM_GAP — see damage), so
 *  a volley reads as a column rising over the enemy. The stack is the cast's
 *  own — the next cast starts again at line 0. There's no height cap. */
export const NUM_GAP = 0.125, NUM_LINE = 11;
/** Each line wobbles up to NUM_JITTER px sideways, and leans NUM_LEAN px per
 *  line toward the way the hit was thrown, so a volley fans out. */
export const NUM_JITTER = 4, NUM_LEAN = 2;
export function stackedNum(m: Mob, v: number, crit: boolean, txt?: string, k = 0): DmgNum {
  // a hash, not Math.random: cosmetic wobble mustn't consume the gameplay RNG
  const h = Math.sin(game.time * 127.1 + k * 311.7 + m.x * 0.73) * 43758.5453;
  const jitter = ((h - Math.floor(h)) * 2 - 1) * NUM_JITTER;
  return {
    // a slow drift (it was 70px/s): fast enough to feel alive, slow enough that
    // a number doesn't rise into the line the next one appears on
    x: m.x + jitter + player.face * NUM_LEAN * k, y: m.y - 8 - k * NUM_LINE, v, t: 1, crit,
    // the hit that owns this number lands on its own beat, so it shows right away
    delay: 0, txt, vy: -12, col: crit ? '#ff4d4d' : '#ffb347',
  };
}

export function killMob(m: Mob): void {
  if (m.dead) return;
  m.dead = true;
  const i = game.mobs.indexOf(m);
  if (i >= 0) game.mobs.splice(i, 1);
  game.kills++;
  bump('kills');
  if (m.elite) bump('elites');
  if (m.boss) bump('bosses');
  localKill(); // shared with the instance: speeds up other players' waves
  addCorpse(m, m.boss ? BOSS.SCALE : m.elite ? ELITE.SCALE : 1); // it dies its own way (deaths.ts)
  sfx.mobDeath(m.name, !!(m.boss || m.elite)); // ...and sounds its own way (mobvoices.ts)
  const exp = Math.round(m.exp * expMult());
  feedMsg(`+${exp} EXP`, { col: FEED_GAIN, low: true }); // what the kill paid out, before any level-up it causes
  gainExp(exp);
  openDropSlots(m.x); // the kill's whole drop set collects first, then spawns in evenly spaced slots (#1389)
  dropCoins(m);
  dropGear(m); // a rare piece of gear, scaled to the enemy's level
  if (m.elite) for (let i = 1; i < ELITE.COINS; i++) dropCoins(m);
  if (m.boss) bossDown(m, dropCoins);
  closeDropSlots();
  questKill(m.name);
  petKill(m); // the pet out with you grows through your fights (#1586)
}

/**
 * classic MMO attacks are hitbox-based: the rectangle is evaluated instantly and
 * every mob inside it takes damage on that frame. The arrow is a pure visual.
 */
/** The mobs overlapping a box centred on (cx, cy). Reading it is free; the
 *  `.` dev overlay's record of it is what hitbox() adds. */
export const inBox = (cx: number, cy: number, w: number, h: number): Mob[] =>
  game.mobs.filter((m) =>
    m.x + m.w / 2 > cx - w / 2 && m.x - m.w / 2 < cx + w / 2 &&
    m.y + m.h > cy - h / 2 && m.y < cy + h / 2);

export function hitbox(cx: number, cy: number, w: number, h: number): Mob[] {
  showHurtbox(cx, cy, w, h); // the `.` dev overlay shows what a cast covered
  return inBox(cx, cy, w, h);
}

/** Whether a hit treats this enemy as launched: it's up in the air, or it's a
 *  boss. Bosses are never actually launched (`mobai` keeps their airTime at 0),
 *  so without this the aerial kit's targets and the airborne bonus skip them. */
export const airborne = (m: Mob): boolean => m.airTime > 0 || !!m.boss;

export function airborneInBox(cx: number, cy: number, w: number, h: number): Mob[] {
  return hitbox(cx, cy, w, h).filter(airborne);
}

/** Arrows fly straight out horizontally from the bow and stop at `tx`: the
 *  target's x (the hit effect plays there), or the end of the skill's reach
 *  on a whiff, so the arrow never flies past what the cast could hit. */
export function spawnArrow(
  x: number, y: number, tx: number, onHit?: () => void,
  opts: { speed?: number; sprite?: ShotSprite; dir?: number; delay?: number; lead?: number;
    homeY?: () => number; fade?: number; noMuzzle?: boolean } = {},
): void {
  const V = opts.speed ?? P.ARROW_V, dir = opts.dir ?? Math.sign(tx - x || 1);
  // the shot's tip starts `lead` px past the muzzle (the flash stays on the muzzle)
  const sx = x + dir * (opts.lead ?? 0);
  game.shots.push({
    x: sx, y, vx: dir * V, vy: 0, sprite: opts.sprite, onHit, delay: opts.delay,
    homeY: opts.homeY, fade: opts.fade,
    t: Math.max((tx - sx) * dir / V, 0.04), // at least a frame on screen
  });
  if (!opts.noMuzzle) game.fx.push({ type: 'muzzle', x, y, t: 0.18, face: dir });
}

/** Refill her bars and clear the cast/status state a knockout leaves behind. */
function reviveCommon(): void {
  game.player.hp = game.player.hpMax;
  game.player.mp = game.player.mpMax;
  game.player.vx = game.player.vy = 0;
  game.player.climb = null; game.player.climbRush = false;
  game.player.fervor = 0;
  game.player.fervorPending = false;
  closeLinks(); // a respawn starts with no cast to link off
  clearStatus(game.player);
}

export function revive(): void {
  reviveCommon();
  // the last town you climbed from is the save point: warp there, not the
  // floor you fell on
  const town = { town: lastTown(game.floor.place) };
  gotoPlace(town);
}

/** Refill her bars where she fell, leaving her on the spot (dev mode only). */
export function reviveInPlace(): void {
  reviveCommon();
}

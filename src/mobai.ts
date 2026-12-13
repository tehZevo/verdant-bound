import { P, WORLD } from './config';
import { dpsTick } from './dummydps';
import { game, mobBounds, player } from './state';
import { STICK, surfaceBetween, surfaceYAt } from './physics';
import { killMob, KNOCK_SPEED } from './combat';
import { ANIM_RATE, idling } from './mobanim';
import { bossMove, hurtPlayer } from './boss';
import { INFLICT, maybeInflict, mobDotHit, mobStatus, slowFactor, updateStatus } from './status';
import { clamp } from './util';
import { chaseDir } from './chase';
import { breakAttack, coolAttack, startAttack, stepAttack } from './mobattack';
import type { Mob, Platform } from './types';

/** How opaque a just-spawned enemy draws: 0 → 1 over SPAWN_FADE seconds,
 *  squared so the tail of the fade reads more than the start. 1 once it's in. */
export const spawnAlpha = (m: Mob): number =>
  m.fadeIn ? (1 - m.fadeIn / P.SPAWN_FADE) ** 2 : 1;

/** Every enemy, one fixed step: timers, AI, contact damage, then falling and
 *  staying on its own platform. */
/** Is a rush carrying this enemy along with you right now? */
export const carried = (m: Mob): boolean => (player.rush.t > 0 || !!player.rush.hold) && player.rush.carry.some((c) => c.m === m);

export function updateMobs(dt: number): void {
  for (const m of [...game.mobs]) {
    updateStatus(m, dt, m);
    if (!game.mobs.includes(m)) continue; // poisoned or burned to death
    if (m.fadeIn) m.fadeIn = Math.max(0, m.fadeIn - dt); // its sprite comes up as it fights
    if (m.hitFlash > 0) m.hitFlash -= dt;
    if (m.barT > 0) m.barT -= dt;
    if (m.hurt) m.hurt = Math.max(0, m.hurt - dt);
    if (m.knock && m.airTime > 0) m.knock = 0; // launched mid-slide: in the air it only floats (#1311)
    if (m.knock) {
      // The knockback's slow slide: a cast landing an enemy into hitstun
      // queued KNOCKBACK px away from the player (see damage); it trickles
      // out over KNOCK_DUR instead of snapping, away from wherever the player
      // is now — a killing blow still knocks back before the mob dies where
      // it lands
      const slide = Math.min(m.knock, KNOCK_SPEED * dt);
      m.x += (Math.sign(m.x - player.x) || 1) * slide;
      m.knock -= slide;
    }
    if (m.training) { dpsTick(m); continue; } // the training dummy just stands there, metering your DPS
    if (m.dying !== undefined) {
      // dead, waiting on its attacker's last hits: frozen where it was struck
      // (one a rush is carrying stays alive, travelling with you, until the carry ends)
      if (carried(m)) continue;
      m.dying -= dt; m.vx = 0; m.vy = 0;
      if (m.dying <= 0) killMob(m);
      continue;
    }
    // a walker standing still idles: its walk clock holds the stride it stopped on
    if (idling(m)) m.idleT += dt;
    else { m.anim += dt * ANIM_RATE; m.idleT = 0; }
    if (m.boss) { m.stun = 0; m.airTime = 0; } // bosses shrug off stuns and launches
    coolAttack(m, dt);
    if (m.stun > 0 || m.airTime > 0 || (m.hurt ?? 0) > 0 || m.knock) breakAttack(m); // a hit breaks off its attack
    if (m.stun > 0) { m.stun -= dt; m.vx *= 0.8; }
    else if (m.airTime > 0) m.vx *= 0.9; // airborne: it stays up until it lands
    else if ((m.hurt ?? 0) > 0 && !m.boss) m.vx *= 0.7; // hitstun: flinch in place (bosses only flash)
    else if (m.knock) { /* the knockback is still sliding it back: held out of its AI until the slide ends */ }
    else {
      think(m, dt);
      if (!carried(m)) contact(m, dt); // one you're carrying can't hurt you
    }
    if (m.airTime > 0 || !m.fly) fall(m, dt);
    else m.y = clamp(m.y, 0, hoverFloor(m) - m.h); // hover over the platform under it; the float is purely visual (see drawMob)
    m.x += m.vx * dt;
    // never off the edge of its own platform (knockback, pushes and chases
    // included); half a pixel in, so its middle never sits right on the edge
    const [lo, hi] = mobBounds(m);
    if (m.x < lo + 0.5 || m.x > hi - 0.5) { m.x = clamp(m.x, lo + 0.5, hi - 0.5); m.vx = 0; }
  }
}

/** A free enemy decides how to move: a boss its own way; else, chasing you,
 *  its attack once you're in its reach (mobattack.ts), or a run at you; else patrol. */
function think(m: Mob, dt: number): void {
  const [lo, hi] = mobBounds(m);
  // mobs only chase the player after being attacked, and only while the
  // player is over their own platform: past its end they'd just stand
  // pressed against the edge, so they go back to patrolling
  const reachable = player.x >= lo - 8 && player.x <= hi + 8;
  const near = Math.abs(player.x - m.x) < 260 && Math.abs((m.y + m.h) - (player.y + player.h)) < 90;
  if (m.boss) bossMove(m, dt, lo, hi);
  else if (m.atk || (m.aggro && reachable && near && startAttack(m))) stepAttack(m, dt);
  else if (m.aggro && reachable && near) chase(m, dt, lo, hi);
  else patrol(m, dt, lo, hi);
}

/** Run at you (runAt); a jumper hops as it goes (chaseHopGap). */
function chase(m: Mob, dt: number, lo: number, hi: number): void {
  runAt(m, lo, hi);
  if (m.type.jump) hop(m, dt, chaseHopGap(m));
}

/** Full speed at you, turning on the spot (see chaseDir): no easing off as
 *  it closes in. */
function runAt(m: Mob, lo: number, hi: number): void {
  m.dir = chaseDir(m, lo, hi);
  m.vx = m.dir * m.spd * slowFactor(m);
}

/** A random time in [min, max] s. */
const within = ([min, max]: [number, number]): number => min + Math.random() * (max - min);

/** Stop and go around home: walk a while, stand a while, then set off again
 *  either way, turning at the end of the patrol or at the platform's edge
 *  (which can come first: the map edge cuts some short). A jumper hops at
 *  random on top of it, walking or standing (randomHop). */
function patrol(m: Mob, dt: number, lo: number, hi: number): void {
  m.paceT = (m.paceT ?? within(P.MOB_WALK_T)) - dt; // a fresh enemy sets off on a walk
  if (m.paceT <= 0) {
    m.paused = !m.paused;
    m.paceT = within(m.paused ? P.MOB_PAUSE_T : P.MOB_WALK_T);
    if (!m.paused) m.dir = Math.random() < 0.5 ? -1 : 1;
  }
  const goal = m.paused ? 0 : m.dir * m.spd * slowFactor(m);
  m.vx += (goal - m.vx) * Math.min(1, 12 * dt);
  turnAtPatrolEnd(m, lo, hi);
  if (m.type.jump) hop(m, dt, P.MOB_HOP_GAP);
}

/** How often a chasing jumper hops: now and then with you on its level or
 *  below it, near constantly with you above it, trying to hop up to you. */
const chaseHopGap = (m: Mob): [number, number] =>
  (player.y + player.h < m.y + m.h - P.MOB_ABOVE ? P.MOB_CLIMB_HOP_GAP : P.MOB_CHASE_HOP_GAP);

/** Past the end of its patrol, or at its platform's edge, it heads back toward home. */
function turnAtPatrolEnd(m: Mob, lo: number, hi: number): void {
  if (Math.abs(m.x - m.home) > m.range || (m.dir > 0 && m.x >= hi - 0.5) || (m.dir < 0 && m.x <= lo + 0.5)) {
    m.dir = Math.sign(m.home - m.x) || -m.dir;
  }
}

/** A jumper's random hop, every `gap` or so while on the ground: up where
 *  it stands, or carried along by its walk or chase. A plain jump, not a
 *  launch. A wait longer than `gap` allows (a patrol's, cut short by a chase)
 *  is clipped to it. */
function hop(m: Mob, dt: number, gap: [number, number]): void {
  if (m.vy !== 0) return; // in the air: its hop carries it
  m.hopT = Math.min(m.hopT ?? within(gap), gap[1]) - dt;
  if (m.hopT > 0) return;
  m.vy = -P.MOB_HOP_V;
  m.hopT = within(gap);
}

/** Contact damage: only when the bodies actually overlap (x is centre, y is top),
 *  and only once the enemy has finished fading in. */
function contact(m: Mob, dt: number): void {
  const touching = Math.abs(player.x - m.x) < (m.w + player.w) / 2
    && player.y < m.y + m.h && m.y < player.y + player.h;
  if (touching && !m.fadeIn && m.atkCd <= 0) {
    m.atkCd = 1.1;
    if (hurtPlayer(m.dmg, m.x, m.level)) maybeInflict(player, INFLICT.mob, mobStatus(m.type), { hit: mobDotHit(m) });
  }
  m.atkCd = Math.max(0, m.atkCd - dt);
}

/** The ground a flyer hovers over: the surface of whatever it can stand on
 *  under it (#1674) — the same platforms it lands on (standsOn), so a boss
 *  carried onto foreign ground hovers over that ground too, not the world
 *  floor. A slope's height changes across its width, so tracking that (rather
 *  than a fixed world floor) is what keeps a flyer on top of a ramp. The
 *  world's floor when there's nothing under it. */
function hoverFloor(m: Mob): number {
  const s = surfaceBetween(m.x, m.w, m.y + m.h - STICK, m.y + m.h + STICK, null, standsOn(m));
  return s ? surfaceYAt(s, m.x) : WORLD.h;
}

/** A mob's own platform: its block, or for the ground's mobs the ground slab
 *  alone (the safe platform has no block either, and they mustn't hop onto
 *  it, #1245) — or, for a mob spawned on the safe platform (#1651), the
 *  blockless platform it was spawned on, so a boss's summons stand where it
 *  called them instead of falling through it. */
const ownPlatform = (m: Mob, p: Platform): boolean =>
  m.spawn?.block === undefined
    ? !!p.ground || (!!m.spawn && p.block === undefined && m.spawn.y === p.y)
    : p.block === m.spawn.block;

/** The platforms a mob can stand on. A mob only ever lands on its own
 *  platform (it passes through any other), so a launch can't knock it onto a
 *  different one. A boss is big enough to stride across the whole floor, so it
 *  stands on whatever is under it (except, slamming down at you, anything
 *  above where you stand). */
export function standsOn(m: Mob): (p: Platform) => boolean {
  const drop = m.boss?.dropTo;
  return (p) => m.boss
    ? drop === undefined || surfaceYAt(p, m.x) >= drop - 4
    : ownPlatform(m, p);
}

/** Gravity and a swept landing that follows slopes up/down by STICK px, onto
 *  the platforms the mob stands on (standsOn). */
function fall(m: Mob, dt: number): void {
  const old = m.vy;
  const prevFeet = m.y + m.h;
  m.vy = Math.min(m.vy + P.GRAVITY * dt, P.TERMINAL);
  m.y += (old + m.vy) * 0.5 * dt;
  const s = m.vy < 0 ? null : surfaceBetween(m.x, m.w, prevFeet - STICK, m.y + m.h + STICK, null, standsOn(m));
  if (s) { m.y = surfaceYAt(s, m.x) - m.h; m.vy = 0; m.airTime = 0; }
}

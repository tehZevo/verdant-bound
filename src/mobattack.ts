import { MOB_ATK, type MobAttackDef } from './config';
import { player } from './state';
import { hurtPlayer, QUAKE_T, quakes } from './boss';
import { applyStatus, INFLICT, maybeInflict, mobDotHit, mobStatus } from './status';
import { sfx } from './audio';
import { clamp } from './util';
import type { Mob, StatusKind } from './types';

/* ============================================================
   MOB ATTACKS (#889)
   Every enemy hurts you by touch; a chosen few also have a real attack,
   made once they are chasing you and you come within its reach. Each
   runs three beats, drawn from its own frames: a wind-up (the telegraph:
   it stops, shudders and draws back), the strike, and a recovery; then a
   cooldown. A hit, stun or launch breaks it off.
   - sting (Bee) and spit (Poison Frog): a shot that flies at you, so it
     can be dodged by moving; the spit poisons like the frog's touch
   - spores (Toadstool): a cloud that lingers round it, poisoning you
     while you stand in it
   - butt (Goooat, Raaaam) and jab (Windup Soldier): a short lunge ahead
   - slam (Ruin Guardian, Crystal Golem): fists down on the ground,
     hitting along it either side; be in the air when it lands
   ============================================================ */

/** A sting, a glob of spit, or a boss's gust or gear (boss.ts) in flight. */
export interface MobShot {
  kind: 'sting' | 'spit' | 'gust' | 'gear';
  x: number; y: number; vx: number; vy: number;
  /** seconds it has left to fly */
  t: number;
  dmg: number;
  /** its shooter's level (for the miss roll), its status and that status's tick */
  lvl: number; status?: StatusKind; hit: number;
  /** its radius (px), for a shot big enough that its size counts (a gear); else a point */
  r?: number;
}

/** A Toadstool's spore cloud: a dome of radius `r` over (x, y), its ground. */
export interface SporeCloud {
  x: number; y: number; r: number;
  /** seconds it has left, of `life` */
  t: number; life: number;
  /** each poison tick it doses you with, and the seconds to its next dose */
  hit: number; dose: number;
}

export const mobShots: MobShot[] = [];
export const sporeClouds: SporeCloud[] = [];

/** How often a spore cloud re-doses you while you stand in it (s). */
const DOSE_EVERY = 0.5;
/** How far a shot flies, as a multiple of its reach. */
const SHOT_RANGE = 1.6;
/** How close (px, top to bottom) you must be for a ground attack; a sting aims a little wider. */
const LEVEL_GROUND = 20, LEVEL_SHOT = 48;

/** A new floor: nothing in flight, no clouds. */
export function clearMobAttacks(): void {
  mobShots.length = 0;
  sporeClouds.length = 0;
}

const defOf = (m: Mob): MobAttackDef | undefined => (m.type.attack ? MOB_ATK[m.type.attack] : undefined);
const feet = (b: { y: number; h: number }): number => b.y + b.h;

/** Are you lined up for its attack: within reach side to side, and at about
 *  its height (a sting aims at you, so a little wider; the rest go along the ground)? */
function inReach(m: Mob, d: MobAttackDef): boolean {
  if (Math.abs(player.x - m.x) > d.reach + m.w / 2) return false;
  if (m.type.attack === 'sting') return Math.abs(player.y + player.h / 2 - (m.y + m.h / 2)) < LEVEL_SHOT;
  return Math.abs(feet(player) - feet(m)) < LEVEL_GROUND;
}

/** A chasing enemy with an attack starts it, if it's ready and you're in
 *  reach: true once it has (it then acts it out with stepAttack). */
export function startAttack(m: Mob): boolean {
  const d = defOf(m);
  if (!d || m.boss || m.fadeIn || (m.atkWait ?? 0) > 0) return false;
  if (!m.fly && m.vy !== 0) return false; // a walker attacks from its feet, not mid-hop
  if (!inReach(m, d)) return false;
  m.atk = { beat: 0, t: d.wind };
  m.dir = Math.sign(player.x - m.x) || m.dir;
  return true;
}

/** Count its cooldown down. */
export function coolAttack(m: Mob, dt: number): void {
  if (m.atkWait) m.atkWait = Math.max(0, m.atkWait - dt);
}

/** A hit, stun or launch breaks its attack off; it waits half its cooldown to try again. */
export function breakAttack(m: Mob): void {
  const d = defOf(m);
  if (!m.atk || !d) return;
  m.atk = undefined;
  m.atkWait = d.cd / 2;
}

/** One step of its attack: it holds still to wind up and recover, and
 *  strikes in between. */
export function stepAttack(m: Mob, dt: number): void {
  const a = m.atk!, d = defOf(m)!;
  a.t -= dt;
  if (a.beat === 1) lunge(m, d, a);
  else m.vx *= 0.7;
  if (a.t > 0) return;
  if (a.beat === 0) { a.beat = 1; a.t = d.strike; strike(m, d); }
  else if (a.beat === 1) { a.beat = 2; a.t = d.recover; m.vx = 0; }
  else { m.atk = undefined; m.atkWait = d.cd; }
}

/** Its damage for an attack, `d.dmg` times its touch's. */
const hitOf = (m: Mob, d: MobAttackDef): number => Math.max(1, Math.round(m.dmg * d.dmg));

/** Hurt you with its attack, with the chance of its touch's status. */
function land(m: Mob, d: MobAttackDef): void {
  if (hurtPlayer(hitOf(m, d), m.x, m.level)) maybeInflict(player, INFLICT.mob, mobStatus(m.type), { hit: mobDotHit(m) });
}

/** The strike's first moment: the shot leaves, the cloud puffs out, the
 *  slam lands, or the lunge sets off. */
function strike(m: Mob, d: MobAttackDef): void {
  switch (m.type.attack) {
    case 'sting': case 'spit': shoot(m, d); break;
    case 'spores':
      sporeClouds.push({ x: m.x, y: feet(m), r: d.r!, t: d.life!, life: d.life!, hit: mobDotHit(m), dose: 0 });
      break;
    case 'slam': {
      const r = d.r! + m.w / 2;
      quakes.push({ x: m.x, y: feet(m), t: QUAKE_T, r });
      sfx.hit({ x: m.x, y: feet(m) });
      if (player.onGround && Math.abs(player.x - m.x) < r && Math.abs(feet(player) - feet(m)) < LEVEL_GROUND) land(m, d);
      break;
    }
    case 'butt': case 'jab':
      m.vx = m.dir * m.spd * d.speed!;
      break;
  }
}

/** Through a butt or jab: it drives ahead, hitting you once if its front meets you. */
function lunge(m: Mob, d: MobAttackDef, a: NonNullable<Mob['atk']>): void {
  if (m.type.attack !== 'butt' && m.type.attack !== 'jab') return;
  m.vx = m.dir * m.spd * d.speed!;
  if (a.landed) return;
  const front = m.x + m.dir * m.w / 2, ahead = (player.x - m.x) * m.dir;
  const meets = ahead > -player.w / 2 && Math.abs(player.x - front) < player.w / 2 + 4
    && player.y < feet(m) && m.y < feet(player);
  if (meets) { a.landed = true; land(m, d); }
}

/** A sting aimed straight at you, or a glob spat level along the ground your way. */
function shoot(m: Mob, d: MobAttackDef): void {
  const kind = m.type.attack as 'sting' | 'spit', speed = d.speed!;
  const x = m.x + m.dir * m.w / 2, y = kind === 'sting' ? feet(m) - 2 : m.y + m.h * 0.4;
  let vx = m.dir * speed, vy = 0;
  if (kind === 'sting') {
    const dx = player.x - x, dy = player.y + player.h / 2 - y, len = Math.hypot(dx, dy) || 1;
    vx = (dx / len) * speed; vy = (dy / len) * speed;
  }
  mobShots.push({ kind, x, y, vx, vy, t: (d.reach * SHOT_RANGE) / speed, dmg: hitOf(m, d), lvl: m.level, status: mobStatus(m.type), hit: mobDotHit(m) });
}

/** Does a shot at (x, y) touch your body: a point inside it, or a round
 *  shot of radius r (a gear) reaching it? */
function inPlayer(x: number, y: number, r?: number): boolean {
  if (!r) return Math.abs(x - player.x) < player.w / 2 + 1 && y > player.y && y < feet(player);
  const nx = clamp(x, player.x - player.w / 2, player.x + player.w / 2), ny = clamp(y, player.y, feet(player));
  return Math.hypot(x - nx, y - ny) < r;
}

/** Fly the shots (one that reaches you hits and is gone) and let the clouds
 *  linger, dosing you with poison while you stand in one. */
export function updateMobAttacks(dt: number): void {
  for (let i = mobShots.length - 1; i >= 0; i--) {
    const s = mobShots[i];
    s.x += s.vx * dt; s.y += s.vy * dt; s.t -= dt;
    if (inPlayer(s.x, s.y, s.r)) {
      mobShots.splice(i, 1);
      if (hurtPlayer(s.dmg, s.x, s.lvl)) maybeInflict(player, INFLICT.mob, s.status, { hit: s.hit });
    } else if (s.t <= 0) mobShots.splice(i, 1);
  }
  for (let i = sporeClouds.length - 1; i >= 0; i--) {
    const c = sporeClouds[i];
    c.t -= dt; c.dose -= dt;
    if (c.t <= 0) { sporeClouds.splice(i, 1); continue; }
    if (c.dose <= 0 && inCloud(c)) { applyStatus(player, 'poison', { hit: c.hit }); c.dose = DOSE_EVERY; }
  }
}

/** Are you standing in the cloud: any of your body within its dome? */
export function inCloud(c: SporeCloud): boolean {
  const nx = Math.max(player.x - player.w / 2, Math.min(c.x, player.x + player.w / 2));
  const ny = Math.max(player.y, Math.min(c.y, feet(player)));
  return Math.hypot(nx - c.x, ny - c.y) < c.r;
}

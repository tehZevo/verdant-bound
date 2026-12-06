import { game, later, player } from './state';
import { P } from './config';
import { hitbox, inBox, NUM_GAP } from './combat';
import { useTime } from './castrules';
import type { CastName, FxKind, Mob, SkillKey } from './types';

/** Play cast animation `name` for exactly `t` seconds. */
export function setPose(name: CastName, t: number): void {
  player.cast = name; player.castT = t; player.castTotal = t;
}

/** Start skill `kind`'s cast animation: it lasts the skill's use time, so the
 *  animation and the movement lock are one number (Haste shortens both). The
 *  recovery after it (delayTime) is not part of the animation: that is the
 *  bit a link skips. */
export const pose = (name: CastName, kind: SkillKey): void => setPose(name, useTime(kind));

/** The targets still alive (a delayed hit skips the ones already killed). */
export const alive = (tg: Mob[]): Mob[] => tg.filter((m) => game.mobs.includes(m));

/** Closest to the player first. */
const byNearest = (a: Mob, b: Mob): number => Math.abs(a.x - player.x) - Math.abs(b.x - player.x);

/** Enemies in a box, closest to the player first, at most `n` of them. */
export function nearest(cx: number, cy: number, w: number, h: number, n: number): Mob[] {
  return hitbox(cx, cy, w, h).sort(byNearest).slice(0, n);
}

/** The box the Z slot (Quick Shot and Double Shot) picks its targets from:
 *  SHOT_REACH ahead of the way you face. */
const aimBox = () => ({
  x: player.x + player.face * P.SHOT_REACH / 2, y: player.y + player.h / 2 + 9, w: P.SHOT_REACH, h: 54,
});

/** Bolt Flurry's box: from the player to FLURRY_W ahead of `face`, its bottom
 *  sitting a little below her feet. Wind Arrows picks its targets from it too. */
export const flurryBox = (face = player.face): Mob[] =>
  hitbox(player.x + face * P.FLURRY_W / 2, player.y + player.h / 2 + 9, P.FLURRY_W, P.FLURRY_H);

export const shotBox = (n = 1): Mob[] => {
  const b = aimBox();
  return nearest(b.x, b.y, b.w, b.h, n);
};

/** The enemy the Z slot is hitting, named under its HP bar (see
 *  drawentities.ts). The same box as shotBox, without the `.` overlay's
 *  recording: this runs every rendered frame, and a box per frame is not the
 *  one box a cast covers. */
export const aimedAt = (): Mob | undefined => {
  const b = aimBox();
  return inBox(b.x, b.y, b.w, b.h).sort(byNearest)[0];
};

/** A cast whose beats are spread over time: `fn` runs once per beat `gap` apart
 *  from `start` (the default cadence, `NUM_GAP`). Pass a `gap` when the volley
 *  should fit a fixed window rather than stretch with the beat count. A cast
 *  that lands all its hits at once doesn't need this — see DamageOpts.hits. */
export function eachShot(beats: number, start: number, fn: (h: number) => void, gap = NUM_GAP): void {
  for (let h = 0; h < beats; h++) later(start + h * gap, () => fn(h));
}

/** An effect at each target's feet, or at (x, y) when there are none. */
export function fxUnder(type: FxKind, tg: Mob[], x: number, y: number, t: number): void {
  const at = tg.length ? tg.map((m) => [m.x, m.y + m.h]) : [[x, y]];
  for (const [fx, fy] of at) game.fx.push({ type, x: fx, y: fy, t });
}

/** Tracers whipping out from (x, y) to each target, or across the range on a whiff.
 *  A peer's shot (see presence.ts) still shows one; your own shots fly real
 *  arrows out of `game.shots` (see skillcasts.ts). */
export function tracers(tg: Mob[], x: number, y: number, face: number): void {
  const ends = tg.length ? tg.map((m) => m.x) : [x + face * 96];
  for (const ex of ends) {
    game.fx.push({ type: 'tracer', x, y, t: 0.14, face, len: Math.max(12, Math.abs(ex - x)) });
  }
}

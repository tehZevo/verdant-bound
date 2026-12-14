import { P } from './config';
import { game, player } from './state';
import { held } from './input';
import type { Climbable, Platform } from './types';
import { surfaceYAt } from './surface';
import { grabCancels } from './castrules';
export { surfaceYAt };

/** Candidate surfaces under a body at x: tiles containing x, or (only when
 *  standing past a block's edge) tiles the body merely overlaps. Only a
 *  block's top tiles are walkable; inner tiles (with a tile above) are not.
 *  (A block sunk into the one below, #1464, leaves the lower's covered top
 *  inner too — #1668: the merged mass's surface is the single line above it,
 *  never a covered top a player walks across or falls through.) */
function surfacesAt(x: number, w: number, ignoreBlock: number | null = null, only?: (p: Platform) => boolean): Platform[] {
  // filter first: a tile of some other block under x must not hide the
  // edge tile of the one asked for (a mob at the very end of its platform)
  const plats = game.floor.platforms.filter((p) => !p.inner && (ignoreBlock === null || p.block !== ignoreBlock) && (!only || only(p)));
  const under = plats.filter((p) => x >= p.x && x < p.x + p.w);
  if (under.length) return under;
  return plats.filter((p) => !p.slope && x + w * 0.5 > p.x && x - w * 0.5 < p.x + p.w);
}

/** The topmost surface in [yTop, yBot] under a body at x (y grows downward). */
export function surfaceBetween(x: number, w: number, yTop: number, yBot: number, ignoreBlock: number | null = null, only?: (p: Platform) => boolean): Platform | null {
  let best: Platform | null = null, bestY = Infinity;
  for (const p of surfacesAt(x, w, ignoreBlock, only)) {
    const sy = surfaceYAt(p, x);
    if (sy >= yTop && sy <= yBot && sy < bestY) { best = p; bestY = sy; }
  }
  return best;
}

/** The platform under a body's feet, or null if airborne. */
export function surfaceAt(x: number, y: number, w: number): Platform | null {
  return surfaceBetween(x, w, y - 1, y + 1);
}

/** Max height a grounded body follows a surface up or down in one frame
 *  (covers walking along a slope at full speed). */
export const STICK = 4;

/** Horizontal reach (px) for catching a rope/ladder. */
const GRAB_R = 6.5;

/** Trapezoidal integration: position uses the average of pre- and post-gravity velocity. */
export function integrate(o: { x: number; y: number; vx: number; vy: number }, dt: number): void {
  const oldVy = o.vy;
  // gravity never pulls you past FALL_MAX; a skill's faster plunge (Talon
  // Dive) keeps its own speed
  o.vy = o.vy >= P.FALL_MAX ? o.vy : Math.min(o.vy + P.GRAVITY * dt, P.FALL_MAX);
  o.y += (oldVy + o.vy) * 0.5 * dt;
  o.x += o.vx * dt;
}

/** A body that lands on platforms: the player or an enemy. */
type Body = { x: number; y: number; w: number; h: number; vy: number; onGround: boolean; plat: Platform | null; dropBlock?: number | null; dropY?: number };

/** A surface to land on, and the x the feet land at. */
interface Landing { surf: Platform; x: number }

/**
 * Land a body on the ground after it moved from (prevX, prevFeet) to its
 * current position. Returns whether it's standing on something. In order:
 *  1. a down-jumped block turns solid again once the feet have cleared it
 *     (releaseDropBlock);
 *  2. an airborne body sweeps its path and lands on the first surface it
 *     crosses from above (sweepLanding); a grounded one tests only its end x;
 *  3. failing that, a grounded body that isn't rising follows the surface up or
 *     down by a small reach, wider on slopes (stickToSurface);
 *  4. otherwise it's airborne.
 */
export function collideGround(o: Body, prevFeet: number, prevX: number = o.x): boolean {
  releaseDropBlock(o, prevFeet);
  const hit = sweepLanding(o, prevX, prevFeet) ?? stickToSurface(o, prevX);
  if (hit) { land(o, hit); return true; }
  o.onGround = false;
  return false;
}

/** A down-jumped block is ignored only until the feet were below its surface
 *  at the start of a frame; after that it's solid again from above. */
function releaseDropBlock(o: Body, prevFeet: number): void {
  if (o.dropBlock != null && prevFeet > (o.dropY ?? 0) + 2) o.dropBlock = null;
}

/**
 * Swept test: walk the feet's path from (prevX, prevFeet) to (x, feet) in
 * short sub-segments (<=2px across) and land on the first surface a
 * sub-segment crosses from above, so a fast diagonal move can't skip a ramp
 * or a tile it only passes over mid-frame. Slopes count even while rising (a
 * fast horizontal move can outrun the climb into a ramp); flat tiles only
 * when falling. A grounded body (walking) tests only its final x, so it keeps
 * its full horizontal move; the sweep is for airborne bodies.
 */
function sweepLanding(o: Body, prevX: number, prevFeet: number): Landing | null {
  const feet = o.y + o.h, ignore = o.dropBlock ?? null, air = !o.onGround;
  const n = air ? Math.max(1, Math.ceil(Math.abs(o.x - prevX) / 2)) : 1;
  for (let j = 1; j <= n; j++) {
    const xa = prevX + (o.x - prevX) * (j - 1) / n, fa = prevFeet + (feet - prevFeet) * (j - 1) / n;
    const xb = prevX + (o.x - prevX) * j / n, fb = prevFeet + (feet - prevFeet) * j / n;
    let best: Landing | null = null, bestY = Infinity, bestIn = false;
    // airborne: tiles under either end, so a sub-segment that leaves a tile still tests it
    const cands = new Set(air ? [...surfacesAt(xb, o.w, ignore), ...surfacesAt(xa, o.w, ignore)] : surfacesAt(xb, o.w, ignore));
    for (const p of cands) {
      if (o.vy < 0 && !p.slope) continue;
      const syA = surfaceYAt(p, xa), syB = surfaceYAt(p, xb);
      const inB = !air || (xb >= p.x && xb < p.x + p.w);
      // on/above it at the sub-segment's start, at/below it at the end;
      // on a tie prefer the tile under the end point (keeps the full move)
      if (fa <= syA + 0.01 && fb >= syB - 0.01 && (syB < bestY || (syB === bestY && inB && !bestIn))) {
        best = { surf: p, x: inB ? xb : xa }; bestY = syB; bestIn = inB;
      }
    }
    if (best) return best;
  }
  return null;
}

/**
 * A grounded body (not rising) follows the surface up/down by STICK px. On a
 * slope the reach grows with horizontal speed (a 2:1 slope moves the surface
 * half as far as x), so a fast slide or dash (Rush Toss, ~10px/frame) stays on
 * the ramp instead of sinking into it.
 */
function stickToSurface(o: Body, prevX: number): Landing | null {
  if (!o.onGround || o.vy < 0) return null;
  const feet = o.y + o.h;
  const slopeReach = Math.max(STICK, Math.abs(o.x - prevX) * 0.5 + 1);
  let best: Platform | null = null, bestY = Infinity;
  for (const p of surfacesAt(o.x, o.w, o.dropBlock ?? null)) {
    // (also onto the flat tile a ramp tops out at, or runs down onto)
    const sy = surfaceYAt(p, o.x), reach = p.slope || o.plat?.slope ? slopeReach : STICK;
    if (sy >= feet - reach && sy <= feet + reach && sy < bestY) { best = p; bestY = sy; }
  }
  return best && { surf: best, x: o.x };
}

/** Stand the body on a surface at x. */
function land(o: Body, { surf, x }: Landing): void {
  if (o === player && !o.onGround && surf.slope) slopeKick(surf);
  o.dropBlock = null; // landed on something else: the dropped-through block is solid again
  o.x = x;
  o.y = surfaceYAt(surf, o.x) - o.h;
  o.vy = 0;
  o.onGround = true;
  o.plat = surf;
}

/** The player fell onto a slope: the part of the fall's speed that runs
 *  along the ramp carries on as a slide down it (a 2:1 ramp turns 40% of the
 *  fall into sideways speed, a gentler 4:1 ramp about a quarter). The slide
 *  the kick adds is capped at walking speed: a hard fall carries you out at
 *  no more than you could walk, and a dash or slide already moving faster is
 *  not slowed by landing — it just gains nothing more from the kick. */
function slopeKick(surf: Platform): void {
  if (player.vy <= 0) return;
  const grade = 1 / (surf.run ?? 2); // rise per px across
  const downhill = -(surf.dir ?? 1);
  const kick = downhill * player.vy * P.SLOPE_LAND * grade / (1 + grade * grade);
  player.vx += Math.max(-P.WALK, Math.min(P.WALK, kick));
}

/**
 * v83 rope rules: holding Up catches a climbable whose bottom reaches within
 * 20px above the feet (the feet rise to it); Down grabs one whose top sits just
 * below the feet. Called every frame, not only on key-down.
 */
export function catchClimbable(): Climbable | null {
  // The rope just jumped off stays ungrabbable until we clear its grab range
  // or land; any other rope can be caught immediately.
  const left = player.leftClimbX;
  if (left !== null && (player.onGround || Math.abs(player.x - left) > GRAB_R)) player.leftClimbX = null;
  const up = held('up'), down = held('down');
  if (!up && !down) return null;
  if (!grabCancels()) return null;            // an attack's use time locks movement
  const feet = player.y + player.h;
  for (const c of [...game.floor.ropes, ...game.floor.ladders]) {
    if (Math.abs(player.x - c.x) > GRAB_R) continue;
    if (c.x === player.leftClimbX) continue;
    if (up) {
      // ±8: a rope may end on a slope, whose surface shifts within grab range
      if (player.onGround && Math.abs(feet - c.y2) <= 8) return c;
      // in the air your hands catch it, a little above your feet: a rope's
      // foot hangs up to one tile off the ground (P.ROPE_GAP)
      if (!player.onGround && feet > c.y1 && feet - P.CLIMB_REACH < c.y2) return c;
    }
    if (down && player.onGround && feet >= c.y1 - 6 && feet <= c.y1 + 14) return c;
  }
  return null;
}

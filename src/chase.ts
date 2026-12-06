import { TILE } from './config';
import { player } from './state';
import type { Mob } from './types';

/** px either side of the player a chasing enemy stops turning toward them. */
export const CHASE_SLACK = 3;
/** Tiles past the player a chasing enemy runs to before turning back, so a
 *  chase sweeps past you and comes at you from the other side. */
export const CHASE_OVERSHOOT = 3 * TILE;

/** The way a chasing enemy (or a walking boss) heads, between its platform's
 *  ends lo and hi. It aims a few tiles past you, so it runs over you and
 *  turns round there, coming back from the other side instead of whipping
 *  round every time you step past it. */
export function chaseDir(m: Mob, lo: number, hi: number): number {
  const toGoal = player.x + m.dir * CHASE_OVERSHOOT - m.x;
  // the sweep ends near the goal, once it is already past it (you moved),
  // or pinned at its platform's end (the goal lies beyond it)
  const pinned = (m.dir > 0 && m.x >= hi - 1) || (m.dir < 0 && m.x <= lo + 1);
  if (Math.abs(toGoal) > CHASE_SLACK && Math.sign(toGoal) === m.dir && !pinned) return m.dir;
  // at the far end of the sweep: round on the spot and set off the other way.
  // Pinned at an edge with you beyond it, it commits to the edge and presses
  // toward you instead: the sweep back would be turned straight round again
  // by the goal check the next frame — the every-frame flip-flop of #1261 —
  // and the platform's end holds it anyway (mobai clamps to the platform),
  // so pressing on is safe.
  return Math.sign(player.x - m.x) || m.dir;
}

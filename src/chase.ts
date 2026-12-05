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
  // at the far end of the sweep: round on the spot and set off the other way
  // (pinned at an edge with you still beyond it, it sweeps back the other
  // way instead of pressing on the edge)
  const toward = Math.sign(player.x - m.x) || m.dir;
  return pinned && toward === m.dir ? -m.dir : toward;
}

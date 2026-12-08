/* ============================================================
   THE ARCHER'S POSES AND TIMING
   The player is drawn by the layered sprite (layered.ts); this file
   keeps what every pose shares: the pose names, each one's frame
   rate, how a frame is picked from the clock, and the player's box.
   ============================================================ */

import { P } from './config';
import type { CastName } from './types';

export type ArcherPose = 'idle' | 'walk' | 'jump' | 'climb' | 'shoot' | 'shootUp' | 'rush' | 'prone' | 'spin' | 'dive' | 'fall' | 'roll' | 'sit';

/** Frames per second of each pose's cycle. */
export const POSE_FPS: Record<ArcherPose, number> = {
  idle: 2.4, walk: 9, jump: 1, climb: 4, shoot: 1, shootUp: 1, rush: 8, prone: 1, spin: 1, dive: 10, fall: 7, roll: 12, sit: 1,
};

/** The player's box (collision, and what the effects centre on); the
 *  sprite's 20x28 frame is drawn over it, feet on its bottom. */
export const ARCHER_W = 16, ARCHER_H = 24;

/** The cycle time a pose is drawn at: the climb runs on height, everything
 *  else on the clock — except a ghost's, which is pinned to the first frame so
 *  the other players stand still instead of breathing (see render.drawArcher). */
export const poseCycle = (pose: ArcherPose, feet: number, t: number, breathe = true): number =>
  pose === 'climb' ? climbPhase(feet) : breathe ? t : 0;

/** Climb frame time from height: one hand-over-hand step every CLIMB_STEP px,
 *  so the climb only animates while actually moving up or down. */
const CLIMB_STEP = 8;
export const climbPhase = (feet: number): number => Math.floor(feet / CLIMB_STEP) / POSE_FPS.climb;

/** Seconds each frame of the shot's one-two holds (#1182; held twice as long,
 *  50% speed, per #1247): the four fill 0.6s, so a 0.3s shot shows the first
 *  two frames. A Gale Stream shot plays all four on every shot instead, by
 *  stretching its cast clock (see galeStretch). */
export const SHOT_FRAME_S = 0.15;

/** Shoot frame for seconds since the shot began: the first crossbow raised,
 *  both, the first lowered, then both lowered (held to the end). */
export const shootFrame = (since: number): number => Math.floor(since / SHOT_FRAME_S);

/** The stretch on a Gale Stream shot's cast clock (#1383): every shot plays
 *  the full four-frame one-two, compressed into the shot. A shot runs for
 *  1/(GALE_RATE x Haste) real seconds and its cast clock runs at Haste, so a
 *  shot always covers 1/GALE_RATE of clock time — stretched to span exactly
 *  the four-frame cycle, at any Haste. The frames then step off SHOT_FRAME_S
 *  as usual, and Haste, shortening the shot, compresses the cycle with it. */
export const GALE_FRAME_SCALE = 4 * SHOT_FRAME_S * P.GALE_RATE;

/** Apply that stretch to a cast's clock: the Gale cast's is stretched to its
 *  per-shot cycle; every other cast's one-two keeps the plain timing. */
export const galeStretch = (cast: CastName | null, since: number): number =>
  cast === 'gale' ? since * GALE_FRAME_SCALE : since;

/** Bolt Flurry's one-two fold (#1379): its four strikes read as two volleys
 *  of two — the one-two restarts on the third strike, each pair's window
 *  (`pair` seconds of cast clock) compressed into the full four-frame cycle.
 *  Past the last pair the clock passes through untouched, holding the final
 *  frame to the end. */
export const pairFold = (since: number, pair: number): number =>
  since < 2 * pair ? (since % pair) * (4 * SHOT_FRAME_S) / pair : since;

/** Which frame of a pose's `n` shows at cycle time t (seconds); a shot (aimed
 *  level or up) plays its one-two by time since it began instead. */
export function archerFrameIndex(pose: ArcherPose, n: number, t: number, since?: number): number {
  if ((pose === 'shoot' || pose === 'shootUp') && since !== undefined) return Math.min(n - 1, shootFrame(since));
  return Math.floor(t * POSE_FPS[pose]) % n;
}

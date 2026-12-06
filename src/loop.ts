import { P } from './config';
import { clearPressed } from './input';
import { update } from './update';
import { noteStep } from './interp';

/* ============================================================
   The game loop contract, in one place:

   1. The world advances in fixed P.STEP (30 Hz) steps, however fast the
      display refreshes; render runs on requestAnimationFrame, every frame,
      drawing the world blended between the last two steps (interp.ts).
      With the FRAME RATE setting on UNLIMITED it steps once per frame
      instead, by that frame's own time (split into steps no longer than
      P.STEP), and every frame draws the world as it is.
   2. A frame's real time is clamped to MAX_DT first, so a stalled tab
      (or a breakpoint) can't run a burst of catch-up steps.
   3. A key tap is a one-step latch: it is consumed only after a physics
      step has acted on it, and cleared after that step. Clearing it before
      a step (e.g. every render frame) would eat taps that arrive between two
      30 Hz steps; clearing it only at the end of the frame would let one tap
      fire on every catch-up step of that frame.

   Headless tests step through `tick` too, so they run the same contract.
   ============================================================ */

/** The longest real time one frame may advance the world by, s. */
export const MAX_DT = 0.1;

/** One physics step (a fixed P.STEP unless given), then consume the key taps it saw. */
export function tick(dt = P.STEP): void {
  update(dt);
  clearPressed();
}

/** Advance the world by `dt` s of real time (clamped to MAX_DT), carrying
 *  the remainder in `clock.acc` to the next frame. `frozen` (the title menu)
 *  holds the world still and drops the time. `uncapped` (FRAME RATE:
 *  UNLIMITED) steps by the frame's own time instead. Returns the steps run. */
export function advance(clock: { acc: number }, dt: number, frozen: boolean, uncapped = false): number {
  if (frozen) { clock.acc = 0; return 0; }
  if (uncapped) return stepFrame(clock, dt);
  clock.acc += Math.min(MAX_DT, dt);
  let steps = 0;
  while (clock.acc >= P.STEP) { noteStep(); tick(); clock.acc -= P.STEP; steps++; }
  return steps;
}

/** Unlimited: step the world by this frame's time, nothing carried over. A
 *  frame slower than 30 Hz is split into steps no longer than P.STEP, so
 *  nothing moves farther in one step than it does capped. */
function stepFrame(clock: { acc: number }, dt: number): number {
  clock.acc = 0;
  let left = Math.min(MAX_DT, dt), steps = 0;
  while (left > 1e-6) {
    const d = Math.min(P.STEP, left);
    noteStep(); tick(d); left -= d; steps++;
  }
  return steps;
}

/** How far the display is between the last step and the next (0..1): what
 *  a frame blends the world by. Frozen or uncapped, the world is drawn as it is. */
export const blend = (clock: { acc: number }, frozen: boolean, uncapped = false): number =>
  (frozen || uncapped ? 1 : clock.acc / P.STEP);


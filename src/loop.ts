import { P } from './config';
import { clearPressed } from './input';
import { update } from './update';
import { noteStep } from './interp';
import type { FrameRate } from './settings';

/* ============================================================
   The game loop contract, in one place (specs/loop/spec.md):

   1. The world advances in fixed P.STEP (30 Hz) steps, however fast the
      display refreshes, whatever the FRAME RATE setting. The setting only
      picks how that world is drawn (see drawDue and blend):
      - 30: a frame draws only when a step ran, the world as it is (no
        blending), so the picture changes in step with the world.
      - 60: frames draw at most 60 times a second, the world blended
        between its last two steps (interp.ts).
      - UNLIMITED: every display frame draws, blended the same way.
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

/** One physics step, then consume the key taps it saw. */
export function tick(): void {
  update(P.STEP);
  clearPressed();
}

/** Advance the world by `dt` s of real time (clamped to MAX_DT) in fixed
 *  P.STEP steps, carrying the remainder in `clock.acc` to the next frame.
 *  `frozen` (the title menu) holds the world still and drops the time.
 *  Returns the steps run. */
export function advance(clock: { acc: number }, dt: number, frozen: boolean): number {
  if (frozen) { clock.acc = 0; return 0; }
  clock.acc += Math.min(MAX_DT, dt);
  let steps = 0;
  while (clock.acc >= P.STEP) { noteStep(); tick(); clock.acc -= P.STEP; steps++; }
  return steps;
}

/** How far the display is between the last step and the next (0..1): what
 *  a frame blends the world by. Frozen, or at 30, the world is drawn as it is. */
export const blend = (clock: { acc: number }, frozen: boolean, rate: FrameRate): number =>
  (frozen || rate === '30' ? 1 : clock.acc / P.STEP);

/** The 60 mode's draw interval, s. */
const DRAW_60 = 1 / 60;
/** How early a 60 mode draw may come: rAF timestamps jitter by a ms or so,
 *  and a 60 Hz display's frame must not miss its draw for being a hair early. */
const SLACK = 0.002;

/** Should this display frame draw? `gate.acc` carries the real time since
 *  the 60 mode's last draw; `dt` is this frame's time, `steps` the steps it
 *  ran. At 30 a frame draws when the world stepped (or always while frozen,
 *  so the menu stays live). */
export function drawDue(gate: { acc: number }, dt: number, steps: number, frozen: boolean, rate: FrameRate): boolean {
  if (rate === 'unlimited') return true;
  if (rate === '30') return steps > 0 || frozen;
  gate.acc += dt;
  if (gate.acc + SLACK < DRAW_60) return false;
  // keep the leftover (a hair below zero after an early draw) so the draws
  // average 60 a second, but never bank more than one draw's worth (a stall
  // doesn't earn a burst of draws)
  gate.acc = Math.min(DRAW_60, gate.acc - DRAW_60);
  return true;
}

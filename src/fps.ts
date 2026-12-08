/* The dev FPS counter: frames drawn per second, shown in the HUD with ?dev. */
/** The frames drawn per second, counted over each half second (the dev counter). */
export const meter = { fps: 0, frames: 0, t: 0 };

/** Count one display frame of `dt` s of real time; `drawn` says whether it
 *  drew (the FRAME RATE setting can skip draws, see loop.ts's drawDue). */
export function countFrame(dt: number, drawn = true): void {
  if (drawn) meter.frames++;
  meter.t += dt;
  if (meter.t < 0.5) return;
  meter.fps = Math.round(meter.frames / meter.t);
  meter.frames = 0;
  meter.t = 0;
}

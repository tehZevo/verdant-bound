/* The dev FPS counter: frames drawn per second, shown in the HUD with ?dev. */
/** The frames drawn per second, counted over each half second (the dev counter). */
export const meter = { fps: 0, frames: 0, t: 0 };

/** Count one frame of `dt` s of real time. */
export function countFrame(dt: number): void {
  meter.frames++;
  meter.t += dt;
  if (meter.t < 0.5) return;
  meter.fps = Math.round(meter.frames / meter.t);
  meter.frames = 0;
  meter.t = 0;
}

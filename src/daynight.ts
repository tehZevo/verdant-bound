/* ============================================================
   DAY / NIGHT
   A purely visual clock over the world: one minute of play is one
   in-game hour, so a full cycle runs 24 minutes. It starts at ten in
   the morning each session and is not saved. The finished world is
   tinted toward night with one full-screen multiply pass (drawDayNight,
   called from render before the HUD), and the emissive pixels of the
   lamps and fires are redrawn over it so the lights stay bright (see
   towndecor.ts's EMISSIVE and floorlayer.ts's drawDecorGlow).
   ============================================================ */

/** The clock: the in-game hour, 0..24. Starts at 10:00, each session. */
export const dayNight = { hour: 10 };

/** Advance the clock by real elapsed time (dt, in seconds): 60s is one hour. */
export function tickDayNight(dt: number): void {
  dayNight.hour = (dayNight.hour + dt / 60) % 24;
}

/** The in-game hour right now, 0..24. */
export const dayHour = (): number => dayNight.hour;

/* The tint's keyframes: an hour and the multiply colour it carries. Day is
   white (a white multiply changes nothing); night is a deep moonlit blue that
   both dims and cools the world; dusk and dawn pass through warm oranges.
   The ramps are the tuning: night holds until 5, warms to dawn by 6.5 and is
   clear by 8; day holds until 17, warms to sunset by 18.5 and is night by 20. */
const NIGHT: [number, number, number] = [92, 104, 160];
const KEYS: [number, number, number, number][] = [
  [0, ...NIGHT],
  [5, ...NIGHT],
  [6.5, 236, 172, 122], // dawn's warm glow
  [8, 255, 255, 255],   // clear day
  [17, 255, 255, 255],
  [18.5, 244, 154, 92], // sunset's warm glow
  [20, ...NIGHT],
  [24, ...NIGHT],       // ...and night holds until the hour wraps
];

/** The tint the world carries at hour `h` (wrapped to 0..24): the keyframe
 *  colours, blended linearly between them. White is no tint at all. */
export function dayTintAt(h: number): [number, number, number] {
  const hour = ((h % 24) + 24) % 24;
  for (let i = 0; i < KEYS.length - 1; i++) {
    const [h0, r0, g0, b0] = KEYS[i], [h1, r1, g1, b1] = KEYS[i + 1];
    if (hour <= h1) {
      const t = h1 === h0 ? 0 : (hour - h0) / (h1 - h0);
      return [
        Math.round(r0 + (r1 - r0) * t),
        Math.round(g0 + (g1 - g0) * t),
        Math.round(b0 + (b1 - b0) * t),
      ];
    }
  }
  return NIGHT;
}

/** Lay the day/night tint over the finished world, in screen space: one
 *  full-screen multiply toward the hour's colour, so the world dims toward
 *  night blue (or warms at dusk and dawn) as one picture. The HUD draws over
 *  this afterwards, so the interface stays bright. */
export function drawDayNight(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const [r, g, b] = dayTintAt(dayNight.hour);
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

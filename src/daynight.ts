/* ============================================================
   DAY / NIGHT
   A purely visual clock over the world, derived from the wall
   clock: one real minute is one in-game hour, so a full cycle
   runs every 24 minutes of real time. Being a plain function of
   Date.now(), every client computes the same hour at the same
   instant — the clock needs no syncing — and it keeps running
   through pauses and menus, because wall time does not stop.
   The finished world is tinted toward night with one full-screen
   multiply pass (drawDayNight, called from render before the HUD),
   and the emissive pixels of the lamps and fires are redrawn over
   it so the lights stay bright (see towndecor.ts's EMISSIVE and
   floorlayer.ts's drawDecorGlow).
   ============================================================ */

/** The cycle is off for now: the night read too dark. The machinery stays
 *  behind this switch — the tint pass, the emissive lights and the HUD's
 *  clock — until the cycle returns lighter, a slight darkening and tint;
 *  while it is off the world carries no tint and the HUD shows no time. */
export const DAY_NIGHT_ON: boolean = false;

/** One in-game hour: one real minute. */
const HOUR_MS = 60_000;
/** One full cycle: 24 in-game hours of real time. */
const DAY_MS = 24 * HOUR_MS;

/** The in-game hour right now, 0..24: the position within the current
 *  24-minute cycle of real time — the same value on every client at the
 *  same instant. */
export const dayHour = (): number => (Date.now() % DAY_MS) / HOUR_MS;

/** The in-game time as a 24-hour "HH:MM" label: the clock's hour and its
 *  minutes, which run a minute a second (one real minute is one hour). */
export function clockLabel(): string {
  const h = dayHour(), hh = Math.floor(h);
  return `${String(hh).padStart(2, '0')}:${String(Math.floor((h - hh) * 60)).padStart(2, '0')}`;
}

/** Whether the clock says night at hour `h` (wrapped to 0..24): the hours the
 *  world's tint is fully night — 20:00 until 05:00. The ramps either side of
 *  them (dawn and dusk) are not night. Defaults to right now. */
export const isNight = (h: number = dayHour()): boolean => {
  const hour = ((h % 24) + 24) % 24;
  return hour >= 20 || hour < 5;
};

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
  const [r, g, b] = dayTintAt(dayHour());
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

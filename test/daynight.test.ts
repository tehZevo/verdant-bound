import { describe, expect, it, vi } from 'vitest';
import { ART_GEN } from '../src/artsheets';
import { clockLabel, DAY_NIGHT_ON, dayHour, dayTintAt, isNight } from '../src/daynight';
import { DECOR_FRAMES, DECOR_SIZE, decorEmKey, decorFrame, EMISSIVE } from '../src/towndecor';
import type { DecorKind } from '../src/types';
import type { Grid } from '../src/grid';

/** A pixel's alpha: an emissive mask is transparent everywhere but its glow. */
const alphaAt = (g: Grid, x: number, y: number): number => g.px[(y * g.w + x) * 4 + 3];

/** How many of a grid's pixels are lit (alpha above zero). */
const litCount = (g: Grid): number => {
  let n = 0;
  for (let i = 3; i < g.px.length; i += 4) if (g.px[i] > 0) n++;
  return n;
};

const samePixels = (a: Grid, b: Grid): boolean =>
  a.w === b.w && a.h === b.h && Buffer.compare(Buffer.from(a.px), Buffer.from(b.px)) === 0;

describe('the day/night clock', () => {
  it('the cycle is off for now, behind one switch', () => {
    expect(DAY_NIGHT_ON).toBe(false);
  });

  it('derives the hour from the wall clock: one real minute is one in-game hour', () => {
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValue(0);
    expect(dayHour()).toBe(0);
    now.mockReturnValue(60_000); // one real minute later
    expect(dayHour()).toBe(1);
    now.mockReturnValue(23 * 60_000 + 30_000);
    expect(dayHour()).toBe(23.5);
    now.mockRestore();
  });

  it('runs a full cycle every 24 real minutes and keeps the hour within 0..24', () => {
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValue(24 * 60_000); // one full cycle later: the hour is back where it started
    expect(dayHour()).toBe(0);
    now.mockReturnValue(25 * 60_000);
    expect(dayHour()).toBe(1);
    for (const ms of [1, 59_999, 60_000, 1_800_000_000_000, 86_400_000 * 400 + 12_345]) {
      now.mockReturnValue(ms);
      const h = dayHour();
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(24);
    }
    now.mockRestore();
  });

  it('labels the in-game time as a 24-hour clock', () => {
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValue(0);
    expect(clockLabel()).toBe('00:00');
    now.mockReturnValue(60_000); // one real minute later: one in-game hour
    expect(clockLabel()).toBe('01:00');
    now.mockReturnValue(90_000);
    expect(clockLabel()).toBe('01:30');
    now.mockReturnValue(23 * 60_000 + 59_500);
    expect(clockLabel()).toBe('23:59');
    now.mockRestore();
  });

  it('says night for the hours the tint is fully night: 20:00 until 05:00', () => {
    expect(isNight(22)).toBe(true);
    expect(isNight(0)).toBe(true);
    expect(isNight(4.5)).toBe(true);
    expect(isNight(20)).toBe(true); // night begins at 20:00
    expect(isNight(19.5)).toBe(false);
    expect(isNight(12)).toBe(false);
    expect(isNight(5)).toBe(false); // dawn has broken by 05:00
    expect(isNight(8)).toBe(false);
    // wrapped like every hour reading
    expect(isNight(26)).toBe(true); // 02:00
    expect(isNight(-2)).toBe(true); // 22:00
  });
});

describe('the night tint', () => {
  it('day is clear: a white multiply changes nothing', () => {
    expect(dayTintAt(8)).toEqual([255, 255, 255]);
    expect(dayTintAt(12)).toEqual([255, 255, 255]);
    expect(dayTintAt(17)).toEqual([255, 255, 255]);
  });

  it('night is a deep blue that dims the world', () => {
    const [r, g, b] = dayTintAt(2);
    expect(b).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(r);
    expect(r).toBeLessThan(200); // clearly dimmed, not daylight
  });

  it('sunset and dawn run warm: red over blue at their peaks', () => {
    const [sr, , sb] = dayTintAt(18.5);
    expect(sr).toBeGreaterThan(sb);
    const [dr, , db] = dayTintAt(6.5);
    expect(dr).toBeGreaterThan(db);
  });

  it('dusk warms before night falls, and midnight carries over without a seam', () => {
    const dusk = dayTintAt(18), night = dayTintAt(21);
    expect(dusk[0] - dusk[2]).toBeGreaterThan(night[0] - night[2]); // dusk keeps more red over blue
    expect(dayTintAt(23.99)).toEqual(dayTintAt(0.01)); // both sides of the wrap are night
  });
});

describe('the emissive mask', () => {
  it('every emissive piece has every frame of its animation baked', () => {
    for (const kind of Object.keys(EMISSIVE)) {
      const k = kind as DecorKind;
      for (let f = 0; f < DECOR_FRAMES[k]; f++) {
        expect(ART_GEN[decorEmKey(k, f)], decorEmKey(k, f)).toBeTypeOf('function');
      }
    }
  });

  it("a lamp's glass glows at its size, but its post stays dark", () => {
    const g = ART_GEN[decorEmKey('lamp', 0)]();
    expect(g.w).toBe(DECOR_SIZE.lamp.w);
    expect(g.h).toBe(DECOR_SIZE.lamp.h);
    expect(alphaAt(g, 6, 5)).toBe(255); // inside the lamp's glass head
    expect(alphaAt(g, 6, 20)).toBe(0);  // its post below
    for (let f = 0; f < DECOR_FRAMES.lamp; f++) expect(litCount(ART_GEN[decorEmKey('lamp', f)]())).toBeGreaterThan(0);
    expect(samePixels(ART_GEN[decorEmKey('lamp', 0)](), ART_GEN[decorEmKey('lamp', 1)]())).toBe(false); // the flame breathes
  });

  it("a brazier's fire glows at its size, but its stand stays dark", () => {
    const g = ART_GEN[decorEmKey('brazier', 0)]();
    expect(g.w).toBe(DECOR_SIZE.brazier.w);
    expect(g.h).toBe(DECOR_SIZE.brazier.h);
    expect(alphaAt(g, 4, 7)).toBe(255); // the fire's body
    expect(alphaAt(g, 4, 15)).toBe(0);  // its tripod stand below
    for (let f = 0; f < DECOR_FRAMES.brazier; f++) expect(litCount(ART_GEN[decorEmKey('brazier', f)]())).toBeGreaterThan(0);
    expect(samePixels(ART_GEN[decorEmKey('brazier', 0)](), ART_GEN[decorEmKey('brazier', 1)]())).toBe(false); // the tongues move
  });
});

describe('the decor animation frame', () => {
  it('each piece flickers on its own phase, keyed to where it stands', () => {
    // (floor(2.5 * 4) + |round(100 * 0.13)|) % 4 = (10 + 13) % 4
    expect(decorFrame('lamp', 100, 2.5)).toBe(3);
    expect(decorFrame('brazier', 100, 2.5)).toBe(3);
    for (let f = 0; f < DECOR_FRAMES.lamp; f++) expect(decorFrame('lamp', 0, f / 4)).toBe(f);
  });
});

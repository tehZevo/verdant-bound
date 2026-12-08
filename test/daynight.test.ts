import { describe, expect, it } from 'vitest';
import { ART_GEN } from '../src/artsheets';
import { dayHour, dayNight, dayTintAt, tickDayNight } from '../src/daynight';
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
  it('starts at ten in the morning and runs one in-game hour per minute of play', () => {
    dayNight.hour = 10;
    expect(dayHour()).toBe(10);
    tickDayNight(60);
    expect(dayHour()).toBe(11);
    tickDayNight(30);
    expect(dayHour()).toBeCloseTo(11.5);
  });

  it('wraps at midnight', () => {
    dayNight.hour = 23.5;
    tickDayNight(60); // one hour past midnight
    expect(dayHour()).toBeCloseTo(0.5);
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

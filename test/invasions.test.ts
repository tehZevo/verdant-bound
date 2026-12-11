// Random invasions (#1578): a random timer strikes a floor with elites of a
// related area, the whole map's drop rates are multiplied for its duration,
// and the waves return to normal once it ends. Each map gets a grace period
// first, and the low areas are never invaded (#1612).
import { describe, expect, it } from 'vitest';
import { release, step } from './helpers';
import { AREA_MOBS, INVASION, P } from '../src/config';
import { areaMobs } from '../src/floor';
import { dropTable } from '../src/gear';
import { PATHS, relatedAreas, START, type Place } from '../src/world';
import { game, gotoPlace, player } from '../src/state';
import type { Mob } from '../src/types';

/** Mushroom Grotto 1 (Lv.31): the lowest area invasions reach. */
const GROTTO: Place = { path: 'grotto', floor: 1 };
/** Craggy Mountains 1 (Lv.26-30): the highest area they don't. */
const CRAGS: Place = { path: 'crags', floor: 1 };

/** A floor with the player safe on the ground and the invasion clock set. */
function arrive(place: Place, invasionT = 0): void {
  release();
  gotoPlace(place);
  player.invuln = 1e9;
  game.invasion = null;
  game.invasionT = invasionT;
}

/** The mobs on the floor that belong to the running invasion's roster. */
const invaders = (): Mob[] =>
  game.mobs.filter((m) => m.elite && (AREA_MOBS[game.invasion?.area ?? ''] ?? []).includes(m.type.n));

describe('invasions', () => {
  it("a floor's related areas are its map neighbours, never itself", () => {
    const rel = relatedAreas({ path: 'woods', floor: 1 });
    // the areas on the other side of Saltwick Port and of Reedmouth Village
    expect(rel).toContain('Sunlit Shore');
    expect(rel).toContain('Sunny Meadows');
    expect(rel).toContain('Echoing Caves');
    expect(rel).not.toContain('Whispering Woods');
  });

  it("a town's related areas are the areas its ways lead to", () => {
    // Driftwood's only way is the Shore; its neighbour across Saltwick is the Woods
    expect(relatedAreas({ town: 'driftwood' })).toEqual(['Whispering Woods']);
  });

  it('every area has somewhere to invade from', () => {
    for (const p of PATHS)
      expect(relatedAreas({ path: p.id, floor: 1 }).length, p.name).toBeGreaterThan(0);
  });

  it("the clock striking floods the floor with a related area's elites", () => {
    arrive(GROTTO);
    step(1); // the roll is up: the invasion strikes
    expect(relatedAreas(GROTTO)).toContain(game.invasion?.area);
  });

  it('the flood brings at least FLOOD_MIN elites', () => {
    arrive(GROTTO);
    step(1);
    expect(invaders().length).toBeGreaterThanOrEqual(INVASION.FLOOD_MIN);
  });

  it("an invasion multiplies the whole map's drop rates", () => {
    arrive(GROTTO, 1e9); // no strike during this test
    const mob = game.mobs[0]; // a plain floor mob: no boss
    const before = dropTable(mob);
    game.invasion = { area: 'Echoing Caves', mobs: areaMobs('Echoing Caves'), t: INVASION.DUR };
    const during = dropTable(mob);
    for (const kind of ['trophy', 'gear', 'potion'] as const)
      expect(during[kind] / before[kind]).toBeCloseTo(INVASION.DROP_MULT);
  });

  it("the floor's own waves carry the invaders while it runs", () => {
    arrive(GROTTO);
    step(1); // the strike
    const before = invaders().length;
    game.waveT = P.WAVE_EVERY; // force the next wave
    step(1);
    expect(invaders().length - before).toBe(INVASION.PER_WAVE);
  });

  /** Strike, then let the invasion run out. */
  function invasionEnds(): void {
    arrive(GROTTO);
    step(1); // the strike
    game.invasion!.t = P.STEP * 2;
    step(3);
  }

  it('the waves return to normal once the duration is up', () => {
    invasionEnds();
    expect(game.invasion).toBeNull();
  });

  it('after an invasion ends, the next waits at least the grace plus 2 min', () => {
    invasionEnds();
    expect(game.invasionT).toBeGreaterThanOrEqual(INVASION.GRACE + INVASION.EVERY[0] - 1);
  });

  it('after an invasion ends, the next waits at most the grace plus 5 min', () => {
    invasionEnds();
    expect(game.invasionT).toBeLessThanOrEqual(INVASION.GRACE + INVASION.EVERY[1]);
  });

  it('leaving the floor ends the invasion', () => {
    arrive(GROTTO);
    step(1); // the strike
    gotoPlace({ path: 'grotto', floor: 2 });
    expect(game.invasion).toBeNull();
  });

  it('entering a map waits at least the grace plus 2 min', () => {
    release();
    gotoPlace(GROTTO);
    expect(game.invasionT).toBeGreaterThanOrEqual(INVASION.GRACE + INVASION.EVERY[0]);
  });

  it('entering a map waits at most the grace plus 5 min', () => {
    release();
    gotoPlace(GROTTO);
    expect(game.invasionT).toBeLessThanOrEqual(INVASION.GRACE + INVASION.EVERY[1]);
  });

  it('the grace is 60s and the wait after it 2-5 min', () => {
    expect([INVASION.GRACE, ...INVASION.EVERY]).toEqual([60, 120, 300]);
  });

  it('no invasion in the first 60s on a map', () => {
    release();
    gotoPlace(GROTTO);
    player.invuln = 1e9;
    step(Math.round(INVASION.GRACE / P.STEP));
    expect(game.invasion).toBeNull();
  });

  it('Craggy Mountains (Lv.26-30) is never invaded', () => {
    arrive(CRAGS);
    step(1); // the clock is up, but the area is too low
    expect(game.invasion).toBeNull();
  });

  it('Mushroom Grotto (Lv.31-35) is', () => {
    arrive(GROTTO);
    step(1);
    expect(game.invasion).not.toBeNull();
  });

  it('a town with no platforms of its own is passed over', () => {
    release();
    gotoPlace(START); // Driftwood: a town, its floors field no waves
    player.invuln = 1e9;
    game.invasion = null;
    game.invasionT = 0;
    step(1);
    expect(game.invasion).toBeNull();
  });
});
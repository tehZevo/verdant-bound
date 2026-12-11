// Random invasions (#1578): a random timer strikes a floor with elites of the
// mobs the floor itself fields (#1623), the whole map's drop rates are
// multiplied for its duration, and the waves return to normal once it ends.
// Each map gets a grace period first, and the low areas are never invaded
// (#1612).
import { describe, expect, it } from 'vitest';
import { release, step } from './helpers';
import { INVASION, P } from '../src/config';
import { areaMobs } from '../src/floor';
import { dropTable } from '../src/gear';
import { areaOf, START, type Place } from '../src/world';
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

/** The invasion's elites on the floor: the roster's own kind, marked elite. */
const invaders = (): Mob[] =>
  game.mobs.filter((m) => m.elite && (game.invasion?.mobs ?? []).includes(m.type));

describe('invasions', () => {
  it("the clock striking fields elites of the floor's own mobs (#1623)", () => {
    arrive(GROTTO);
    step(1); // the roll is up: the invasion strikes
    expect(game.invasion?.area).toBe(areaOf(GROTTO)); // the floor's own area, not a neighbour's
    const types = new Set(game.floor.spawns.flatMap((z) => z.types));
    expect(game.invasion!.mobs.length).toBeGreaterThanOrEqual(2);
    for (const t of game.invasion!.mobs) expect(types.has(t.n), t.n).toBe(true);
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
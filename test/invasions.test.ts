// Random invasions (#1578): a random timer strikes a floor with elites of a
// related area, the whole map's drop rates are multiplied for its duration,
// and the waves return to normal once it ends.
import { describe, expect, it } from 'vitest';
import { climb, release, step } from './helpers';
import { AREA_MOBS, INVASION, P } from '../src/config';
import { areaMobs } from '../src/floor';
import { dropTable } from '../src/gear';
import { PATHS, relatedAreas, START } from '../src/world';
import { game, gotoPlace, player } from '../src/state';
import type { Mob } from '../src/types';

/** The invaders a Beach floor's invasion brings: Whispering Woods is its only
 *  related area (they share Saltwick Port), so the roll has one candidate. */
const WOODS = AREA_MOBS['Whispering Woods'];

/** Beach 1 with the player safe on the ground and the invasion clock set. */
function beach(invasionT = 0): void {
  release();
  gotoPlace(climb(2));
  player.invuln = 1e9;
  game.invasion = null;
  game.invasionT = invasionT;
}

/** The mobs on the floor that belong to the invasion's roster. */
const invaders = (): Mob[] =>
  game.mobs.filter((m) => WOODS.includes(m.type.n));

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

  it("the clock striking floods the floor with the related area's elites", () => {
    beach();
    step(1); // the roll is up: the invasion strikes
    expect(game.invasion?.area).toBe('Whispering Woods');
    const mobTypes = areaMobs('Whispering Woods').map((m) => m.n);
    const flood = invaders();
    expect(flood.length, `${flood.length} invaders`).toBeGreaterThanOrEqual(INVASION.FLOOD_MIN);
    expect(flood.every((m) => m.elite && mobTypes.includes(m.type.n))).toBe(true);
  });

  it("an invasion multiplies the whole map's drop rates", () => {
    beach(1e9); // no strike during this test
    const mob = game.mobs[0]; // a plain floor mob: no boss
    const before = dropTable(mob);
    game.invasion = { area: 'Whispering Woods', mobs: areaMobs('Whispering Woods'), t: INVASION.DUR };
    const during = dropTable(mob);
    for (const kind of ['trophy', 'gear', 'potion'] as const)
      expect(during[kind] / before[kind]).toBeCloseTo(INVASION.DROP_MULT);
  });

  it("the floor's own waves carry the invaders while it runs", () => {
    beach();
    step(1); // the strike
    const before = invaders().length;
    game.waveT = P.WAVE_EVERY; // force the next wave
    step(1);
    expect(invaders().length - before).toBe(INVASION.PER_WAVE);
  });

  it('the waves return to normal once the duration is up', () => {
    beach();
    step(1); // the strike
    game.invasion!.t = P.STEP * 2;
    step(3);
    expect(game.invasion).toBeNull();
    expect(game.invasionT).toBeGreaterThan(0); // the next roll is set
  });

  it('leaving the floor ends the invasion and sets the next roll', () => {
    beach();
    step(1); // the strike
    gotoPlace(climb(3)); // climb on to Beach 2
    expect(game.invasion).toBeNull();
    expect(game.invasionT).toBeGreaterThan(0);
  });

  it('a town with no platforms of its own is passed over', () => {
    release();
    gotoPlace(START); // Driftwood: a town, its floors field no waves
    player.invuln = 1e9;
    game.invasion = null;
    game.invasionT = 0;
    step(1);
    expect(game.invasion).toBeNull();
    expect(game.invasionT).toBeGreaterThan(0); // the roll comes again
  });
});
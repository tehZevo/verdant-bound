/**
 * Wind Arrows (#706): a passive riding on the Z slot. Every Z shot that lands
 * (Quick Shot, Double Shot, Bolt Flurry and each Gale Stream shot) summons a
 * wind arrow into a random enemy in Bolt Flurry's reach, for the skill's own
 * damage. With Twin Echoes the shadow archer's arrow summons one too. Each
 * wind arrow is a hit like any other, so it rolls its own crit and miss.
 */
import { P } from './config';
import { player } from './state';
import { damage, NUM_GAP, spawnArrow } from './combat';
import { echoCount, isLearned, skillStats } from './progress';
import { alive, flurryBox } from './skillfx';
import type { Mob } from './types';

/** px behind the player a wind arrow appears, gusting past her. */
const WIND_BACK = 6;

/** A random enemy from the list, or undefined if it's empty. */
const pickOne = (mobs: Mob[]): Mob | undefined => mobs[Math.floor(Math.random() * mobs.length)];

/** Summon the wind arrows for a Z shot that just landed, aimed the way it was fired. */
export function windArrows(face: 1 | -1): void {
  if (!isLearned('wind-arrows')) return;
  const r = skillStats('wind-arrows');
  const x = player.x - face * WIND_BACK;
  // one per archer: yours, then the shadow's a beat behind it
  for (let i = 0; i < echoCount(); i++) {
    const m = pickOne(alive(flurryBox(face)));
    if (!m) return;
    spawnArrow(x, m.y + m.h / 2, m.x, () => damage(m, r.dmg, { fx: 'windHit' }),
      { speed: P.WIND_V, sprite: 'wind', dir: face, delay: i * NUM_GAP * 2 });
  }
}

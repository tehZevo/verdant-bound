/**
 * Wind Arrows (#706): a passive riding on the Z slot. Every Z shot that lands
 * (Quick Shot, Double Shot, Bolt Flurry and each Gale Stream shot) summons a
 * wind arrow into an enemy in Bolt Flurry's reach, for the skill's own
 * damage, as magic: it scales off WIS in place of DEX (#1306). With Twin Echoes the shadow archer's arrow summons one too. Each
 * wind arrow is a hit like any other, so it rolls its own crit and miss.
 *
 * The rework (#1401): an arrow spawns a tile behind the player, a tile or so
 * above or below her, fades in over P.WIND_FADE, and homes vertically to its
 * target while it flies. The arrows of one proc pick distinct living enemies
 * while the pool allows; with fewer enemies than arrows they cycle the pool.
 */
import { P, TILE } from './config';
import { player } from './state';
import { damage, NUM_GAP, spawnArrow } from './combat';
import { echoCount, isLearned, skillStats } from './progress';
import { alive, flurryBox } from './skillfx';

/** Summon the wind arrows for a Z shot that just landed, aimed the way it was fired. */
export function windArrows(face: 1 | -1): void {
  if (!isLearned('wind-arrows')) return;
  const r = skillStats('wind-arrows');
  const pool = alive(flurryBox(face));
  if (!pool.length) return;
  // one proc's arrows pick distinct targets while the pool allows: shuffle it,
  // then cycle it only when there aren't enough enemies to go around (#1401)
  const targets = [...pool];
  for (let i = targets.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [targets[i], targets[j]] = [targets[j], targets[i]];
  }
  // they spawn a tile behind the facing, at a smooth random height within a
  // tile above or below the player's middle (#1401)
  const x = player.x - face * TILE;
  const cy = player.y + player.h / 2;
  // one per archer: yours, then the shadow's a beat behind it
  for (let i = 0; i < echoCount(); i++) {
    const m = targets[i % targets.length];
    spawnArrow(x, cy + (Math.random() * 2 - 1) * TILE, m.x, () => damage(m, r.dmg, { fx: 'windHit', magic: true }),
      { speed: P.WIND_V, sprite: 'wind', dir: face, delay: i * NUM_GAP * 2,
        homeY: () => m.y + m.h / 2, fade: P.WIND_FADE, noMuzzle: true });
  }
}

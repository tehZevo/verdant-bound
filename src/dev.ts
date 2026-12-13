import { mobLevel, PATHS, placeTier, TOWNS, townDepth, type Path, type Place, type Town } from './world';
import { bannerMsg, player } from './state';
import { AP_PER_LEVEL, expToNext, fervorMax, MAX_LEVEL, recalcStats, STAT_KEYS, TOP_JOB } from './progress';
import { equip, gearFor, req } from './gear';
import { wallet } from './economy';
import { P, SKILLS } from './config';
import type { SkillKey } from './types';

/* ============================================================
   DEV MODE
   Open the page with ?dev to turn it on. It keeps dev sessions in
   their own rooms (every room id gets a -dev suffix, so testers never
   mix with players) and unlocks the dev keys:
   `  dev menu: warp to the start or any town
   \  max out, max the core stats (VIT to lift the best bow, rest DEX), 1M gold, 1000 snowflakes and 30 Fervor (see buildStats)
   [  level up
   ]  warp to the next place (the next floor, or the path's town)
   /  toggle 1 damage mode (every hit you deal does exactly 1)
   .  toggle the hitbox overlay
   ,  toggle the new layered player sprite (#390; see layered.ts)
   ============================================================ */
export const dev = {
  on: typeof location !== 'undefined' && new URLSearchParams(location.search).has('dev'),
  /** the dev menu is open, and its selected row */
  open: false,
  sel: 0,
  /** / toggles 1 damage mode: every hit you deal does exactly 1 damage */
  oneDamage: false,
  /** . toggles the hitbox overlay (see hitboxes.ts) */
  hitboxes: false,
};

/** The dev menu's rows: a single flat list of every town (marked "(town)") and
 *  every area's first floor (with the level its mobs are), sorted by tier, each
 *  town placed right before the areas it links up to. Each row is prefixed with
 *  its tier ("T1", "T2", …): the tier of the town you climb up from to reach it. */
export const devStops = (): { place: Place; name: string }[] => {
  const area = (p: Path): { place: Place; name: string } => {
    const place = { path: p.id, floor: 1 };
    return { place, name: `T${placeTier(place)} ${p.name} Lv.${mobLevel(place)}` };
  };
  const town = (t: Town): { place: Place; name: string } => ({ place: { town: t.id }, name: `T${placeTier({ town: t.id })} ${t.name} (town)` });
  // by tier; each town comes right before the areas that climb up out of it
  // (an area entered from two towns, listed once, under the first)
  const towns = [...TOWNS].sort((a, b) => townDepth(a.id) - townDepth(b.id));
  return towns.flatMap((t) => [town(t), ...PATHS.filter((p) => p.from[0] === t.id).map(area)]);
};

/** Dev menu rows shown at once (it scrolls to keep the selection in view). */
export const DEV_ROWS = 12;

/** Room id suffix for dev sessions. */
export const devTag = (): string => (dev.on ? '-dev' : '');

/** What `\` fills the wallet with: enough to buy a shop dry while testing. */
export const DEV_GOLD = 1_000_000;
/** Snowflakes the max-out hands you, enough for the event weapons many times over (#1580). */
export const DEV_SNOW = 1000;

/** Max the player out for testing: level 100 (with its job and a stack of
 *  ability points), a Lv.100 weapon, every skill learned except Haste and
 *  Overdraw, every cooldown reset, every charge restored, a million coins and 1000 snowflakes. The job is the
 *  top of JOBS, not the level's, so this reaches the 4th job the ladder's
 *  third rung stops at. */
export const maxOut = (): void => {
  player.level = MAX_LEVEL;
  player.exp = 0;
  player.expNext = expToNext(MAX_LEVEL);
  player.job = TOP_JOB;
  player.ap += AP_PER_LEVEL;
  recalcStats();
  player.hp = player.hpMax;
  player.mp = player.mpMax;
  wallet.coins = DEV_GOLD;
  wallet.snow = DEV_SNOW;
  equip(gearFor('weapon', MAX_LEVEL)); // the best bow, so the watt scales too
  for (const k of Object.keys(SKILLS) as SkillKey[]) {
    if (k !== 'haste' && k !== 'overdraw') player.ranks[k] = true;
  }
  for (const k of Object.keys(player.cd)) player.cd[k] = 0;
  player.blitz.charges = P.BLITZ_MAX;
  player.blitz.t = 0;
  bannerMsg('MAXED', 'LEVEL 100 - SKILL BAR MAXED');
};

/** `\` : maxes out (see maxOut) - level, job, skills, a million coins - then
 *  spends the whole Lv.100 AP budget on a build that can lift the best bow:
 *  VIT exactly at its requirement (none past the starting 10 today), every
 *  other point in DEX, which more than covers its DEX requirement.
 *  Nothing is left to spend. */
export const buildStats = (): void => {
  const need = Math.max(0, req(gearFor('weapon', MAX_LEVEL)).vit - P.STAT_START);
  const points = (MAX_LEVEL - 1) * AP_PER_LEVEL;
  player.stats.vit = Math.min(need, points);
  player.stats.dex = Math.max(0, points - player.stats.vit);
  player.stats.wis = 0;
  player.ap = 0;
  recalcStats();
  player.fervor = fervorMax();
  player.fervorT = P.FERVOR_T;
};

/** The Esc menu's RESET button: every point spent on the core stats comes
 *  back as AP, the same refund the trainer's respec gives (see economy).
 *  The skills keep what you bought them with. */
export const resetStats = (): void => {
  player.ap += STAT_KEYS.reduce((n, k) => n + player.stats[k], 0);
  STAT_KEYS.forEach((k) => { player.stats[k] = 0; });
  recalcStats();
  bannerMsg('STATS RESET', `${player.ap} AP TO SPEND`);
};

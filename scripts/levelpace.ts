/* ============================================================
   LEVEL PACE ESTIMATE
   Roughly how long levelling takes, for balancing: steps level by level
   through the game's own formulas (damage, enemy HP, EXP) for a player who
   - puts the VIT needed to lift the bow of their level into VIT and the rest
     of the AP into DEX, and always wields that bow,
   - takes each job the moment it opens, through the 4th job (Stormcaller,
     Lv.60), which this tool treats as live, and ramps each job's passives in
     over that job's span (0% the day they unlock, 100% the day the next opens),
   - works the averaged full rotation (#1646): every skill their job has
     opened, cycled back-to-back — the Z attack, the ground Q and W chains at
     their deepest opened upgrade, and every air form and R whose job has
     opened (Lv.1-9 Double Shot; + Rush Toss and Rising Arrows at Lv.10;
     + Talon Dive, Skyward Assault and Ember Rain at Lv.30, the Assault
     replacing the Arrows; + Electric Blitz, Cyclone Sweep, Crystal Tide and
     Trefoil Tempest at Lv.60, the Blitz replacing the Toss). No concrete
     order is modelled: averaging damage and times over the same skill set
     gives the same number as cycling each skill once, back-to-back.
     HP/MP are infinite, so MP never gates; cooldowns stay ready via the
     combo (every long cooldown is link-shavable, see skills.pay), so each
     skill counts at its use time; Haste divides all times; and the statuses
     the rotation itself keeps up are assumed always on — burning from Lv.30
     (Ember Rain recast; its burn DoT counts), stunned from Lv.60 (Bolt
     Flurry), airborne from Lv.30 (Rush Toss's launch), Overdraw from Lv.60.
     Gale Stream is out: the Z contribution stays discrete shots, and
     Kindling is out (Fervor is already assumed at cap for crits).
   - fights enemies of their own level (so no misses, and EXP per kill is
     mobExp(level): a level always takes killsToLevel(level) kills),
   - takes average damage (no variance) and average crits,
   - has no downtime: no walking, deaths or town trips,
   - but can only kill what spawns: a floor's platforms together are budgeted
     what their default group sizes add up to (measured from the generated
     layouts, see FLOOR_BUDGET below) and each wave, every P.WAVE_EVERY
     seconds, brings half of what the floor is missing from that budget. So
     kills are capped at roughly budget / 2 / WAVE_EVERY a second, however
     fast you shoot,
   - earns EXP only from kills (no quests, bosses or multiplayer boost).
   Enemy HP is the average of the species of the areas covering that level
   (the top band's past the last area).

   The "to die" column is how many of those enemies' hits she survives, on the
   same build: her HP is the base pool for the level grown by the VIT that lifts
   her bow (the same VIT the damage figures spend) plus her job's flat bonus, the
   hit taken is the average of the same species' damage less her armour's DEF
   (the armour of her own level, which scales 4 at Lv.1 to 1200 at Lv.100), and
   Aqua Barrier's 30% is applied over its job's span the way every other
   passive's is - and only above its 10-stack Fervor threshold, as in the game.
   It is a survivability readout, not part of the time-to-level total.

   The spec this is tuned to (see the check at the foot of the output):
   3 presses to kill at Lv.1, 10 presses to kill at Lv.100. A "press" is one
   press of any skill in the averaged cycle, so it is the number a player
   feels; at Lv.1 the rotation is Double Shot alone, so it reduces to Double
   Shot presses.

   npm run pace                  every 10 levels, full Fervor from Lv.10
   npm run pace -- --to 60       up to Lv.60
   npm run pace -- --every 1     every level
   npm run pace -- --no-fervor   no Fervor stacks (only links build them)
   npm run pace -- --floor-cap 36  override the measured floor mob budget
   npm run pace -- --hp1 470 --hp100 2900000
                                 what-ifs: the two ends of the enemy HP curve
   npm run pace -- --kills-last 750
                                 the kills-per-level curve's Lv.100 end
   npm run pace -- --presses-first 3 --presses-last 10
                                 the spec the check at the foot measures
   ============================================================ */
import { OVERDRAW_SKILLS, P, SKILLS } from '../src/config';
import { RUSHES } from '../src/castrules';
import { CRIT_BASE, passiveDmg } from '../src/combat';
import { areaMobs, generateFloor } from '../src/floor';
import { armorDef, GEAR_LADDER, gearFor, req, weaponWatt, type GearKind } from '../src/gear';
import { AP_PER_LEVEL, JOBS, KILLS_FIRST, KILLS_LAST, MAX_LEVEL, STAT_GAIN, statsForLevel } from '../src/progress';
import { levelCurve, LV_1_HP, LV_100_HP, mobDmg } from '../src/state';
import type { MobType, SkillKey } from '../src/types';
import { PATHS } from '../src/world';
import { hourStamp, net } from '../src/net';

const arg = (name: string, dflt: number): number => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? Number(process.argv[i + 1]) : dflt;
};
const TO = arg('--to', MAX_LEVEL), EVERY = arg('--every', 10);
// what-ifs: the two ends of the enemy HP curve, and of the kills-per-level curve
const HP_1 = arg('--hp1', LV_1_HP), HP_100 = arg('--hp100', LV_100_HP);
const KILLS_100 = arg('--kills-last', KILLS_LAST);
// the spec: presses to kill at the first and last levels that need killing
const PRESSES_FIRST = arg('--presses-first', 3), PRESSES_LAST = arg('--presses-last', 10);
const mobHp = (t: MobType, level: number): number => HP_1 * (HP_100 / HP_1) ** levelCurve(level) * (t.hp / 100);
const killsToLevel = (l: number): number => KILLS_FIRST * (KILLS_100 / KILLS_FIRST) ** ((l - 1) / (MAX_LEVEL - 2));
// Fervor is a 2nd-job passive and Eye of the Storm a 4th-job one that raises its
// cap; rampIn decides how much of each a level has (below)
const NO_FERVOR = process.argv.includes('--no-fervor');
/** Hours of layouts to average the floor budget over. The layout is seeded by
 *  the UTC hour, so a spread of recent hours covers the mix a player sees. */
const BUDGET_HOURS = 12;

/** A floor's mob budget: every spawn platform's default group, summed. This is
 *  the same sum the game's floorBudget() takes at runtime. */
const budgetOf = (path: string, floor: number): number =>
  generateFloor({ path, floor }).spawns.reduce((n, z) => n + (z.cap ?? 1), 0);

/** The mean budget over BUDGET_HOURS of generated layouts, so the cap follows
 *  group sizing and the layout mix automatically instead of drifting. */
function measureBudget(): number {
  const was = net.hour;
  let sum = 0, floors = 0;
  for (let h = 0; h < BUDGET_HOURS; h++) {
    net.hour = hourStamp(Date.now() - h * 3_600_000);
    for (const p of PATHS) for (let f = 1; f <= p.floors; f++) { sum += budgetOf(p.id, f); floors++; }
  }
  net.hour = was;
  return sum / floors;
}

const MEASURED_BUDGET = measureBudget();
/** Kills a second the floor can supply: its enemies, refilled every wave. A
 *  wave brings half of what the floor is missing, so an emptied floor refills
 *  at about half its budget per WAVE_EVERY - the same shape as spawnWave()
 *  (which fills each platform up to its own floor first, then random room up
 *  to its ceiling). --floor-cap overrides the measured mean. */
const FLOOR_BUDGET = arg('--floor-cap', MEASURED_BUDGET);
const SUPPLY = FLOOR_BUDGET / 2 / P.WAVE_EVERY;

/** The gear above the ladder. The real pieces stop at the Lv.100 Evergreens and
 *  Evergreen Regalia (GEAR_LADDER); past those, every level is paced with
 *  one placeholder weapon and one placeholder armour piece that don't exist
 *  yet. These are their numbers, the one place to tweak them: the watt and DEF
 *  run between these two ends (Lv.1 and Lv.100) the same exponential way the
 *  real gear does, and start out as the game's own curve. */
const MOCK_GEAR = { WATT_1: P.WATT_BASE, WATT_100: P.WATT_MAX, DEF_1: P.DEF_BASE, DEF_100: P.DEF_END };
const mockCurve = (lo: number, hi: number, level: number): number => lo * (hi / lo) ** ((level - 1) / (MAX_LEVEL - 1));
/** Is this level above the ladder's top step for the slot (so the placeholder stands in)? */
const aboveLadder = (kind: GearKind, level: number): boolean => level > GEAR_LADDER[kind][GEAR_LADDER[kind].length - 1].lvl;
/** The weapon a level fights with: the real step, or above the ladder the
 *  placeholder (its VIT requirement follows the game's rule at that level). */
const weaponAt = (level: number): { watt: number; vit: number } => aboveLadder('weapon', level)
  ? { watt: mockCurve(MOCK_GEAR.WATT_1, MOCK_GEAR.WATT_100, level), vit: req({ kind: 'weapon', name: '', lvl: level }).vit }
  : { watt: weaponWatt(gearFor('weapon', level)), vit: req(gearFor('weapon', level)).vit };
/** The armour a level wears: the real step's DEF, or the placeholder's above the ladder. */
const armorAt = (level: number): number => aboveLadder('armor', level)
  ? mockCurve(MOCK_GEAR.DEF_1, MOCK_GEAR.DEF_100, level)
  : armorDef(gearFor('armor', level));

/** The job a level holds with the full four-rung ladder. The game's
 *  player-facing ladder stops at the 3rd job for now, but this tool models the
 *  4th (Stormcaller, Lv.60) as live, since that is what the pacing is for. */
const jobAt = (level: number): number => JOBS.reduce((acc, j) => (level >= j.level ? j.job : acc), 1);

/** How much of a passive's effect a level gets. A passive opens with its job and
 *  ramps in linearly over that job's span, reaching full strength the day the
 *  next job opens: a player who takes the job does not have the skill maxed on
 *  the day it unlocks, and a step at the unlock level overstates the early levels
 *  of every tier. The last job's passives are full from the day they open. */
const rampIn = (key: SkillKey, level: number): number => {
  const at = JOBS.findIndex((j) => j.job === SKILLS[key].job);
  const from = JOBS[at].level, to = JOBS[at + 1]?.level;
  return !to ? 1 : Math.min(1, Math.max(0, (level - from) / (to - from)));
};

/** The skill a slot's base resolves to at a job: the base, or its deepest
 *  upgrade whose job has opened (Quick Shot -> Double Shot -> Bolt Flurry,
 *  Rush Toss -> Electric Blitz, Rising Arrows -> Skyward Assault). */
function chainAt(base: SkillKey, job: number): SkillKey {
  let key: SkillKey = base;
  for (;;) {
    const up = (Object.keys(SKILLS) as SkillKey[]).find((k) => SKILLS[k].upgrades === key && SKILLS[k].job <= job);
    if (!up) return key;
    key = up;
  }
}

/** The Z skill in hand at a level: Quick Shot, then each upgrade from its job. */
const zSkill = (job: number): SkillKey => chainAt('quick-shot', job);

/** The air forms and R that join the rotation once their job opens (the
 *  ground chains ride their slot's upgrade chain instead, see rotationAt). */
const AIR_AND_R: SkillKey[] = ['talon-dive', 'ember-rain', 'cyclone-sweep', 'crystal-tide', 'trefoil-tempest'];

/** The averaged rotation's skill set at a job (#1646): the Z attack, the
 *  ground Q and W chains at their deepest opened upgrade, and every air
 *  form and R whose job has opened. Lv.1-9 Double Shot alone; + Rush Toss
 *  and Rising Arrows at Lv.10; + Talon Dive, Skyward Assault and Ember Rain
 *  at Lv.30; + Electric Blitz (replacing Rush Toss), Cyclone Sweep, Crystal
 *  Tide and Trefoil Tempest at Lv.60. */
function rotationAt(job: number): SkillKey[] {
  const set: SkillKey[] = [zSkill(job)];
  if (job >= SKILLS['rush-toss'].job) set.push(chainAt('rush-toss', job));
  if (job >= SKILLS['rising-arrows'].job) set.push(chainAt('rising-arrows', job));
  for (const key of AIR_AND_R) if (job >= SKILLS[key].job) set.push(key);
  return set;
}

/** The species an equal-level fight would meet at `level`. */
function speciesAt(level: number): MobType[] {
  const top = Math.max(...PATHS.map((p) => p.lvl[1]));
  const at = Math.min(level, top);
  const areas = PATHS.filter((p) => p.lvl[0] <= at && at <= p.lvl[1]).map((p) => p.name);
  return [...new Set(areas.flatMap(areaMobs))];
}

/** Average crit multiplier on a hit: crit chance (capped at 100%, the overflow
 *  becoming crit damage) times the crit's extra damage. */
function critFactor(stacks: number): number {
  const raw = 0.15 + stacks * P.FERVOR_CRIT; // no LUK: every AP goes to DEX
  return 1 + Math.min(1, raw) * (CRIT_BASE + Math.max(0, raw - 1) - 1);
}

/** A mob's average hit: each one rolls a random 50%-100% of its max damage
 *  (see state.spawnMob), so the mean is 75% of mobDmg(). */
const AVG_ROLL = 0.75;

/** What this level's build can take. The VIT spent lifting the bow is what
 *  makes the HP pool (the job's flat bonus comes with the advancement), so the
 *  same points that gate the weapon are the ones that keep her standing. */
const hpOf = (vitPts: number, job: number, level: number): number =>
  Math.round(statsForLevel(level).hpMax * (1 + vitPts * STAT_GAIN.vit))
  + JOBS.find((j) => j.job === job)!.hpmp;

/** The share of a hit Aqua Barrier takes off. It is a 3rd-job passive that only
 *  holds above 10 Fervor stacks, so it is up for the back two thirds of its job
 *  and ramped in over its span exactly as Fervor and Haste are (see rampIn). */
const barrierOf = (job: number, fervor: number, level: number): number =>
  job >= SKILLS['aqua-barrier'].job && fervor > P.AQUA_FERVOR
    ? (SKILLS['aqua-barrier'].bonus ?? 0) * rampIn('aqua-barrier', level)
    : 0;

/** The skills whose hits carry the +30% vs stunned bonus (skillcasts.ts:
 *  Crystal Tide's wave, Electric Blitz's rush and its strike). */
const STUN_BONUS: SkillKey[] = ['crystal-tide', 'electric-blitz'];

interface Row { level: number; z: string; perHit: number; cycleDamage: number; cyclePresses: number; scale: number; hp: number; presses: number; perKill: number; perLevel: number; hpMax: number; armor: number; taken: number; toDie: number }

function rowAt(level: number): Row {
  const job = jobAt(level);
  const rotation = rotationAt(job);
  const zKey = zSkill(job);
  const z = SKILLS[zKey];
  // Each passive ramps in across its job's span (see rampIn), so a level gets
  // the fraction of the stack count / volley / cast speed it will have by the
  // time the next job opens, not the whole of it on the day the last one did.
  const fervor = NO_FERVOR ? 0 : P.FERVOR_MAX * rampIn('fervor', level)
    + (job >= SKILLS['eye-of-the-storm'].job ? (SKILLS['eye-of-the-storm'].bonus ?? 0) * rampIn('eye-of-the-storm', level) : 0);
  // Twin Echoes fires every skill's volley twice at 0.6x each, so 1.2x a cast:
  // the ramp runs that from 1x on the day it opens to 1.2x at the next job.
  // Wind Arrows adds one more arrow a cast, at its own multiplier, into one of
  // the cast's targets: its share of a shot to each (Twin Echoes doubles it
  // at 0.6x each, the same as the volley, so the echo factor covers both)
  const echo = job >= SKILLS['twin-echoes'].job ? 1 + 0.2 * rampIn('twin-echoes', level) : 1;
  const wind = job >= SKILLS['wind-arrows'].job
    ? rampIn('wind-arrows', level) * (SKILLS['wind-arrows'].dmg / z.dmg) / (z.targets ?? 1)
    : 0;
  const haste = (SKILLS.haste.bonus ?? 0) * rampIn('haste', level);
  // the weapon gate: just enough VIT to lift this level's bow, the rest of the
  // AP in DEX (the build that maximises damage while still holding the bow)
  const weapon = weaponAt(level);
  const vitPts = Math.max(0, weapon.vit - P.STAT_START);
  const dex = P.STAT_START + Math.max(0, (level - 1) * AP_PER_LEVEL - vitPts);
  const attack = weapon.watt * dex * passiveDmg();
  // Wind arrows are magic (#1306): they scale with WIS, not DEX, and this
  // build leaves WIS at its start, so each one is that fraction of a Z arrow
  const windShare = wind * P.STAT_START / dex;
  const crit = critFactor(fervor);
  // The statuses the rotation keeps up are assumed always on (#1646): burning
  // from Ember Rain's recast (Lv.30), stunned from Bolt Flurry's (Lv.60),
  // airborne from Rush Toss's launch (Lv.30), and Overdraw learned (Lv.60).
  const burning = job >= SKILLS['ember-rain'].job, stunned = job >= SKILLS['bolt-flurry'].job;
  const airborne = job >= SKILLS['skyward-assault'].job, overdrawn = job >= SKILLS['overdraw'].job;
  // One averaged cycle: every skill of the rotation once, back-to-back. Each
  // deals its damage into its full count of targets and commits its cast time
  // (its use time, a rush's toss on top, then its recovery — see castTime and
  // delayTime), Haste over all of it. Cooldowns never gate: the combo shaves
  // every long one (skills.pay), so each skill counts at its use time; MP and
  // Tempest's Fervor cost are ignored too (infinite bars, Fervor at cap).
  let cycleTime = 0, oneEnemy = 0, wholeFight = 0;
  for (const key of rotation) {
    const s = SKILLS[key];
    let dmg = s.dmg / 100;
    if (overdrawn && OVERDRAW_SKILLS.includes(key)) dmg *= 1 + (SKILLS.overdraw.bonus ?? 0);
    if (burning && key === zKey) dmg *= 1.30; // the Z attack's burn bonus
    if (stunned && STUN_BONUS.includes(key)) dmg *= 1.30;
    if (airborne && key === 'skyward-assault') dmg *= 1.30;
    const shots = ((s.hits ?? 1) + (key === zKey ? windShare : 0)) * echo;
    const hit = attack * crit * dmg * shots;
    oneEnemy += hit;
    wholeFight += hit * (s.targets ?? 1);
    cycleTime += ((s.use ?? P.USE_TIME) + (RUSHES.has(key) ? P.TOSS_T : 0) + (s.delay ?? P.DELAY_TIME)) / (1 + haste);
  }
  // Ember Rain's burn DoT: every enemy burns constantly from Lv.30, ticking
  // its share of the attack every second of the cycle (see status.updateStatus)
  if (burning) oneEnemy += attack * P.EMBER_BURN_DOT * cycleTime;
  const perHit = attack * crit * (z.dmg / 100) * (burning ? 1.3 : 1);
  const mobs = speciesAt(level);
  // the curve's own HP at this level, before the species multiplier (avg hp/100)
  const base = HP_1 * (HP_100 / HP_1) ** levelCurve(level);
  // Survivability, from the same build: the armour of this level (the piece the
  // mobs on this level's floors drop) takes a flat cut off every hit, and Aqua
  // Barrier's share comes off what's left. Both track the level, so the number
  // of hits she survives is the number that matters, not the raw HP.
  const hpMax = hpOf(vitPts, job, level);
  const armor = armorAt(level);
  const barrier = barrierOf(job, fervor, level);
  const taken = (t: MobType): number =>
    Math.max(1, Math.round((mobDmg(t, level) * AVG_ROLL - armor) * (1 - barrier)));
  // fighting a full group, the whole cycle's spread damage is what kills, so
  // a kill takes the enemy's HP over that rate
  const times = mobs.map((t) => {
    const hp = mobHp(t, level);
    return { hp, taken: taken(t), perKill: (hp * cycleTime) / wholeFight };
  });
  const avg = (f: (x: typeof times[number]) => number): number => times.reduce((s, x) => s + f(x), 0) / times.length;
  // shooting faster than the floor refills doesn't help
  const perKill = Math.max(avg((x) => x.perKill), 1 / SUPPLY);
  return {
    level, z: z.name, perHit,
    cycleDamage: oneEnemy, cyclePresses: rotation.length,
    scale: avg((x) => x.hp) / base,
    hp: avg((x) => x.hp), presses: (avg((x) => x.hp) * rotation.length) / oneEnemy,
    perKill, perLevel: perKill * killsToLevel(level),
    hpMax, armor, taken: avg((x) => x.taken), toDie: hpMax / avg((x) => x.taken),
  };
}

/** The HP-curve constant (Lv.1's or Lv.100's) that would make the average mob
 *  at this level take `target` presses to kill. */
const hpForPresses = (r: Row, target: number): number =>
  Math.round((target * r.cycleDamage) / (r.cyclePresses * r.scale));

const hrs = (s: number): string => (s / 3600).toFixed(1).padStart(6);
const pad = (s: string | number, n: number): string => String(s).padStart(n);
const budgetNote = process.argv.includes('--floor-cap')
  ? `--floor-cap override; layouts average ${MEASURED_BUDGET.toFixed(1)}`
  : `mean over ${BUDGET_HOURS} hours of layouts`;
console.log(`Fervor: ${NO_FERVOR ? 0 : P.FERVOR_MAX} stacks, ramped in over Lv.${JOBS[1].level} -> ${JOBS[2].level}, +${SKILLS['eye-of-the-storm'].bonus} from Eye of the Storm at Lv.${JOBS[3].level}. Floor budget ${FLOOR_BUDGET.toFixed(1)} (${budgetNote}); kills capped at ${SUPPLY.toFixed(1)}/s.`);
console.log(`Enemy HP curve: Lv.1 ${HP_1} x Lv.100 ${HP_100.toLocaleString()}.\n`);
console.log(`${pad('LV', 4)}  ${pad('Z skill', 12)} ${pad('dmg/hit', 9)} ${pad('enemy HP', 12)} ${pad('presses', 7)} ${pad('s/kill', 7)} ${pad('min/level', 10)} ${pad('your HP', 8)} ${pad('armour', 7)} ${pad('to die', 7)}  ${pad('total h', 6)}`);
let total = 0;
for (let level = 1; level < TO; level++) {
  const r = rowAt(level);
  total += r.perLevel;
  if ((level + 1) % EVERY === 0 || level + 1 === TO || level === 1) {
    console.log(`${pad(level, 4)}  ${r.z.padEnd(12)} ${pad(Math.round(r.perHit), 9)} ${pad(Math.round(r.hp), 12)} ${pad(r.presses.toFixed(1), 7)} ${pad(r.perKill.toFixed(2), 7)} ${pad((r.perLevel / 60).toFixed(1), 10)} ${pad(r.hpMax, 8)} ${pad(Math.round(r.armor), 7)} ${pad(r.toDie.toFixed(1), 7)}  ${hrs(total)}`);
  }
}
// The spec check: the press counts at the two ends of the curve, named for the
// HP constants that set them, so the suggestion can be pasted back in.
const report = (label: string, r: Row, target: number): string => {
  const ok = Math.abs(r.presses - target) < 0.5;
  const want = hpForPresses(r, target);
  return `${label.padEnd(6)} ${r.z.padEnd(12)} ${pad(r.presses.toFixed(1), 4)} presses vs ${target}  ${ok ? '✓ on spec' : `off — set ${label} to ${want.toLocaleString()}`}`;
};
const firstRow = rowAt(1), lastRow = rowAt(MAX_LEVEL);
console.log(`\n${report('Lv.1', firstRow, PRESSES_FIRST)}`);
console.log(`${report('Lv.100', lastRow, PRESSES_LAST)}`);
console.log(`\nSurvivability: ${lastRow.toDie.toFixed(1)} hits to die at Lv.${MAX_LEVEL} against a ${Math.round(lastRow.taken)}-damage hit (a ${Math.round(lastRow.armor)}-DEF ${aboveLadder('armor', MAX_LEVEL) ? 'placeholder armour piece' : gearFor('armor', MAX_LEVEL).name} on a ${lastRow.hpMax} HP pool).`);
console.log(`Lv.1 -> Lv.${TO}: ${(total / 3600).toFixed(1)} h of nonstop attacking.`);

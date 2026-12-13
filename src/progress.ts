import type { JobDef, SkillDef, SkillKey, SkillRank, StatKey } from './types';
import { OVERDRAW_SKILLS, SKILLS, P } from './config';
import { baseWatt, wornScroll } from './gear';
import { player } from './state';
import { dev } from './dev';
import { sfx } from './audio';

/* ============================================================
   EXPERIENCE
   Leveling pace is set in kills. Two curves, tied together:
   - mobExp(m): what one level-m enemy is worth (7% more per level)
   - killsToLevel(L): how many kills of your own level a level-up takes,
     10 at Lv.1 rising evenly (geometrically) to 130 at Lv.99
   and expToNext(L) = killsToLevel(L) * mobExp(L). A new enemy only needs a
   level to plug in; `mul` scales one up (e.g. a boss worth 10 kills).
   ============================================================ */
export const MAX_LEVEL = 100;
export const KILLS_FIRST = 10;   // same-level kills to go from Lv.1 to 2
export const KILLS_LAST = 130;   // ...and from Lv.99 to 100 (about 1.7 minutes)
const MOB_EXP_BASE = 10;         // a level-1 enemy's EXP
const MOB_EXP_GROWTH = 1.07;     // each enemy level is worth 7% more

const clampLv = (l: number): number => Math.max(1, Math.min(MAX_LEVEL, Math.floor(l)));

/** Same-level kills a level-up takes at level `l`. */
export const killsToLevel = (l: number): number =>
  KILLS_FIRST * (KILLS_LAST / KILLS_FIRST) ** ((clampLv(l) - 1) / (MAX_LEVEL - 2));

/** EXP one enemy of level `m` is worth. */
export const mobExp = (m: number, mul = 1): number =>
  Math.round(MOB_EXP_BASE * MOB_EXP_GROWTH ** (Math.max(1, Math.floor(m)) - 1) * mul);

/** EXP needed to go from level `l` to the next. */
export const expToNext = (l: number): number => Math.round(killsToLevel(l) * mobExp(clampLv(l)));

/** The HUD's EXP bar readout: at max level it shows the level (LV.100) and
 *  the bar stays full, since there is no next level to progress toward. */
export const expBar = (): { text: string; pct: number } =>
  player.level >= MAX_LEVEL
    ? { text: '', pct: 1 }
    // a percentage, floored to a tenth (so it never reads 100.0% short of a level)
    : { text: `${(Math.floor(1000 * player.exp / player.expNext) / 10).toFixed(1)}%`, pct: player.exp / player.expNext };

/* ---------------- job advancement ----------------
   Archer is created already wielding her 1st Job skills, so the tree opens
   at Lv.1 and advances three more times before the Lv.100 cap: the last,
   Stormcaller, at Lv.60 from the expert in Banneret Keep. */
export const JOBS: JobDef[] = [
  { job: 1, level: 1,  name: 'Arbalist',       title: '1st Job', hpmp: 0, sp: 2 },
  { job: 2, level: 10, name: 'Fleetfoot',      title: '2nd Job', hpmp: 100, sp: 4 },
  { job: 3, level: 30, name: 'Windrunner',     title: '3rd Job', hpmp: 200, sp: 6 },
  { job: 4, level: 60, name: 'Stormcaller',    title: '4th Job', hpmp: 400, sp: 8 },
];

/** The rungs the Sage advances you through: every job. */
export const LADDER = JOBS;

/** The top rung of the full list, 4th job included: what the \ key maxes to. */
export const TOP_JOB = JOBS[JOBS.length - 1];

/** The job a skill unlocks on (the skill screen shows tabs up to your job, #964). */
export const unlocksAt = (job: number): number => Math.min(job, LADDER.length);

/* The Sage (each job's in its own town, see sage.ts) advances you: reaching a job's level only makes
   you eligible; you take the job by visiting the Sage, which unlocks that
   job's skills and adds to your HP and MP (+100 at the 2nd job, +200 at the
   3rd, +400 at the 4th: the same flat amount to both pools). */

/** The job the Sage would advance you to next (null at the last). */
export const nextJob = (): JobDef | null => LADDER[LADDER.findIndex((j) => j.job === player.job.job) + 1] ?? null;

/** Are you high enough level for the Sage to advance you? */
export const canAdvance = (): boolean => { const n = nextJob(); return !!n && player.level >= n.level; };

/** Take the next job (the Sage's advancement). False if you can't yet. */
export function advanceJob(): boolean {
  const n = nextJob();
  if (!n || player.level < n.level) return false;
  player.job = n;
  recalcStats();
  player.hp = player.hpMax; player.mp = player.mpMax;
  return true;
}

/** The job a saved job number means, no higher than the level allows (and the 1st job if unknown). */
export const jobOf = (job: unknown, level: number): JobDef => {
  const j = JOBS.find((x) => x.job === job) ?? NOVICE, cap = jobForLevel(level);
  return j.job > cap.job ? cap : j;
};

export function jobForLevel(level: number): JobDef {
  const idx = LADDER.reduce((acc, j, i) => (level >= j.level ? i : acc), -1);
  return idx >= 0 ? LADDER[idx] : NOVICE;
}

export const NOVICE: JobDef = JOBS[0];

/* ---------------- stat growth ---------------- */
/** Bowman-line growth: HP/MP per level, DEX drives weapon attack. */
export function statsForLevel(level: number): { hpMax: number; mpMax: number; dex: number } {
  const n = level - 1;
  return {
    hpMax: Math.round(100 * 1.05 ** n), // ~100 HP / 50 MP at Lv.1, +5% per level
    mpMax: Math.round(50 * 1.05 ** n),
    dex: P.STAT_START, // starts at 5 to every stat; AP is the only growth (see AP_PER_LEVEL)
  };
}

/* ---------------- core stats ----------------
   Three stats upgraded with ability points (AP). Each point buys a different
   aspect: DEX attack, VIT health, WIS crit and mana. */
export const AP_PER_LEVEL = 1;

export const STAT_INFO: Record<StatKey, { name: string; desc: string }> = {
  dex: { name: 'DEX', desc: 'Increases your attack and evasion.' },
  vit: { name: 'VIT', desc: 'Increases your max HP and allows you to equip more powerful weapons.' },
  wis: { name: 'WIS', desc: 'Increases your max MP and your critical chance. Extra points past the cap make critical hits hit harder.' },
};

export const STAT_KEYS = Object.keys(STAT_INFO) as StatKey[];

/** A stat as you see it: the STAT_START every character begins with, plus
 *  every AP spent on it (the pool in `player.stats`), plus the flat points the
 *  gear's scrolls of that stat add (see gear.wornBonus). DEX's share of this
 *  is the multiplier in recalcStats. */
export const statTotal = (key: StatKey): number => P.STAT_START + player.stats[key] + gearStat(key);

/** The flat points the gear's applied scrolls of one stat add to it (#1500,
 *  #1776): they count like AP points everywhere the stat is read. */
export const gearStat = (key: StatKey): number => wornScroll(key);

/** Per-point contribution of each stat. DEX is the raw attack multiplier, so
 *  a point buys a full point of it (see recalcStats). WIS is a % of the base
 *  MP pool, the way VIT is of HP, so it keeps pace with level. */
export const STAT_GAIN: Record<StatKey, number> = { dex: 1, vit: 0.02, wis: 0.02 };

/** Recompute the live derived stats from base growth + core stat points. */
export function recalcStats(): void {
  const base = statsForLevel(player.level);
  const s = player.stats;
  // the gear's stat scrolls count like AP points
  player.dex = base.dex + s.dex + gearStat('dex');
  // base attack is the weapon's watt × your DEX, plus the attack scrolls' own
  // bonus (see gear.wornScroll): a stronger bow and every point of DEX both
  // scale the whole number (see gear.baseWatt)
  player.war = baseWatt() * player.dex + wornScroll('attack');
  // the Sage's job advancements add a flat amount to both pools (see JOBS)
  const bonus = player.job?.hpmp ?? 0;
  player.hpMax = Math.round(base.hpMax * (1 + (s.vit + gearStat('vit')) * STAT_GAIN.vit)) + bonus; // VIT is a % bonus so it keeps pace with level
  player.mpMax = Math.round(base.mpMax * (1 + (s.wis + gearStat('wis')) * STAT_GAIN.wis)) + bonus;
}

/** Spend one AP to raise a core stat. */
export function spendStat(key: StatKey): boolean {
  if (player.ap <= 0) return false;
  player.ap--;
  player.stats[key]++;
  recalcStats();
  sfx.statUp();
  return true;
}

/** Commit a queued allocation (the stats page's APPLY): each stat takes its
 *  points out of the AP pool, then the derived stats update once. */
export function applyStats(alloc: Partial<Record<StatKey, number>>): void {
  for (const key of STAT_KEYS) {
    const n = Math.min(alloc[key] ?? 0, player.ap);
    player.ap -= n;
    player.stats[key] += n;
  }
  recalcStats();
  sfx.statUp();
}

/* ---------------- skill stats ---------------- */
/** SP awarded on top of the per-level point when reaching each job. */
export const SP_PER_LEVEL = 1;

/** A key's live stats: those of the skill it fires now (its upgrade, once
 *  learned), read from its SKILLS row. */
export function skillStats(key: SkillKey): SkillRank {
  const s = activeSkill(key);
  return {
    mp: s.mp,
    dmg: (s.dmg / 100) * (overdrawn(s.id) ? 1 + passiveBonus('overdraw') : 1),
    // The skill's own shots. Twin Echoes is a separate multiplier (see shots()):
    // keeping the two apart is what lets the shadow's arrows ride the same
    // damage-number stack as the base volley instead of colliding with it.
    hits: s.hits ?? 1,
    targets: s.targets ?? 1,
  };
}

/** How many arrows an attack fires: its own shots, doubled by the Twin Echoes
 *  passive's shadow archer. The shadow always procs (a minimum of one lot),
 *  and its arrows are counted here rather than folded into `hits`. */
export const shotCount = (r: SkillRank): number => r.hits * echoCount();

/** How many archers shoot: you, plus the Twin Echoes shadow once it's learned. */
export const echoCount = (): number => Math.max(1, Math.round(passiveBonus('twin-echoes')));

/** A passive's current bonus: 0 until learned, then its authored value. */
export function passiveBonus(key: SkillKey): number {
  return player.ranks[key] ? (SKILLS[key].bonus ?? 0) : 0;
}

export const isLearned = (key: SkillKey): boolean => player.ranks[activeSkill(key).id];

/** Is this skill one Overdraw is driving (it's on the list and you've learned it)? */
export const overdrawn = (key: SkillKey): boolean => OVERDRAW_SKILLS.includes(key) && passiveBonus('overdraw') > 0;

/** A skill's cooldown as you cast it: its own, plus Overdraw's penalty.
 *  Electric Blitz is the exception: charges are its only cooldown, and its
 *  +2s lands on the charge recharge instead (see blitzChargeT, #1169). */
export const skillCd = (key: SkillKey): number =>
  SKILLS[key].cd + (overdrawn(key) && key !== 'electric-blitz' ? P.OVERDRAW_CD : 0);

/** Seconds to recharge one Electric Blitz charge (Overdraw slows it too). */
export const blitzChargeT = (): number => P.BLITZ_CHARGE_T + (overdrawn('electric-blitz') ? P.OVERDRAW_CD : 0);

/** The most Fervor stacks you can hold: the base cap, raised by Eye of the Storm. */
export const fervorMax = (): number => P.FERVOR_MAX + passiveBonus('eye-of-the-storm');

/* ---------------- Nimble ----------------
   A passive that makes the archer quicker on her feet: +40% move speed and
   +20% jump height once learned. These two multipliers are applied where the
   base walk speed and jump velocity are read (see move.ts). */
export const nimbleSpeed = (): number => isLearned('nimble') ? 1.4 : 1;
export const nimbleJump = (): number => isLearned('nimble') ? 1.2 : 1;

/**
 * The skill currently bound to a bar slot. Upgrades chain: the Z slot starts
 * as Quick Shot, Double Shot upgrades it and Bolt Flurry upgrades Double Shot,
 * so the slot fires the deepest one taken.
 */
export function activeSkill(key: SkillKey): SkillDef {
  let id = key;
  for (let up = upgradesOf(id).find(taken); up; up = upgradesOf(id).find(taken)) id = up;
  return SKILLS[id];
}

/** True if a skill, or an upgrade further down its chain, has been learned
 *  (a branch swap can leave Bolt Flurry learned with Double Shot not). */
export const taken = (k: SkillKey): boolean => player.ranks[k] || upgradesOf(k).some(taken);

/** The bar slot a skill sits on: the base at the top of its upgrade chain. */
export const rootOf = (k: SkillKey): SkillKey => {
  const base = SKILLS[k].upgrades;
  return base ? rootOf(base) : k;
};

/** Every skill key, in SKILLS order. */
const ALL_SKILLS = Object.keys(SKILLS) as SkillKey[];

/** The upgrade branches available on a slot (e.g. Q → Electric Blitz). */
export const upgradesOf = (base: SkillKey): SkillKey[] => ALL_SKILLS.filter((u) => SKILLS[u].upgrades === base);

/** True once another branch on the same slot has been taken: this one is locked out. */
export const branchLocked = (key: SkillKey): boolean => {
  const base = SKILLS[key].upgrades;
  return !!base && upgradesOf(base).some((u) => u !== key && taken(u));
};

/** True while a skill's prerequisite skill is still unlearned: the skills menu
 *  greys its row out and its NEEDS line goes red (#1540). */
export const prereqLocked = (key: SkillKey): boolean => {
  const req = SKILLS[key].requires;
  return !!req && !player.ranks[req];
};

/** Spend one SP on the skill in a bar slot (its upgrade, if taken). */
export const spendSp = (key: SkillKey): boolean => spendSkill(activeSkill(key).id);

/* ---------------- skill picks ----------------
   Every level grants 1 AP; every 5th level also grants a skill point (SP).
   Both are spent from the pause menu. An SP learns a newly available skill,
   takes a slot upgrade (Quick Shot -> Double Shot -> Bolt Flurry, Rising Arrows ->
   Skyward Assault). */
export const SKILL_PICK_EVERY = 5;

// The air forms of Q, W and E (Talon Dive, Cyclone Sweep, Ember Rain) are
// their own skills, but on the list they show the key they're used on, not
// their own abbreviation.
const AIR_FORM_KEY: Partial<Record<SkillKey, string>> = { 'talon-dive': 'rush-toss', 'cyclone-sweep': 'rising-arrows', 'ember-rain': 'crystal-tide' };

/** One line of the pause menu's skill list. */
export interface SkillRow {
  key: SkillKey;
  /** Bar key for actives, '' for passives. */
  slot: string;
  name: string;
  /** True once the skill is acquired (a skill is learned or not). */
  learned: boolean;
  /** What one SP would do here, or '' if nothing. */
  action: string;
  /** Why it can't be taken yet (an upgrade whose base isn't learned), if so. */
  need?: string;
}

/** Known skills (an upgrade hides its base) plus skills an SP could learn. */
export function skillRows(): SkillRow[] {
  const rows: SkillRow[] = [];
  for (const k of Object.keys(SKILLS) as SkillKey[]) {
    const s = SKILLS[k], learned = player.ranks[k], base = s.upgrades;
    const upgradedAway = upgradesOf(k).some(taken);
    if (upgradedAway || branchLocked(k)) continue;
    const slot = s.passive ? '' : base ? rootOf(k) : AIR_FORM_KEY[k] ?? k;
    if (!learned) {
      if (unlocksAt(s.job) > player.job.job || (base && !player.ranks[base])) continue;
      // a prerequisite skill (e.g. Cyclone Sweep needs Skyward Assault) must be
      // learned first: the row shows what's needed until it is
      if (prereqLocked(k)) {
        rows.push({ key: k, slot, name: s.name, learned: false, action: '',
          need: `Needs ${SKILLS[s.requires!].name}: ${s.desc}` });
        continue;
      }
      rows.push({ key: k, slot, name: s.name, learned: false,
        action: !base ? `Learn: ${s.desc}`
          : rivals(k) ? `${s.desc}. Locks ${rivals(k)}`
          : `Upgrade ${SKILLS[base].name}: ${s.desc}` });
    } else {
      rows.push({ key: k, slot, name: s.name, learned: true, action: '' });
    }
  }
  return rows;
}

/** The sibling branches taking this upgrade would lock out ('' if none). */
function rivals(k: SkillKey): string {
  const others = upgradesOf(SKILLS[k].upgrades as SkillKey).filter((u) => u !== k);
  return others.map((u) => SKILLS[u].name).join(', ');
}

/** Spend one SP on a skill row: learn it, or take a slot upgrade. */
/** Can you spend a skill point now? (Dev mode can always: SP goes below zero.) */
export const canSpendSp = (): boolean => player.sp > 0 || dev.on;

export function spendSkill(key: SkillKey): boolean {
  // In dev mode a skill toggles freely: learning it still spends a point,
  // but you can keep going below zero, and unlearning it gives the point
  // back. A prerequisite still has to be learned first, dev included
  // (#1124) — the row shows what's needed until it is.
  if (dev.on) {
    if (!player.ranks[key] && prereqLocked(key)) return false; // (#1124)
    player.ranks[key] = !player.ranks[key];
    player.sp += player.ranks[key] ? -1 : 1;
    return true;
  }
  const row = skillRows().find((r) => r.key === key);
  if (player.sp <= 0 || !row || !row.action) return false;
  player.ranks[key] = true;
  player.sp--;
  return true;
}


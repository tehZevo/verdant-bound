import { bannerMsg } from './state';
import { feedMsg } from './feed';
import { OUTFITS, lookLocks } from './look';
import { sfx } from './audio';

/* ============================================================
   ACHIEVEMENTS
   Milestones counted across every run on this device (kills,
   elites, bosses, floors climbed, coins earned, areas visited,
   going uncovered).
   They live in localStorage apart from the progress save, so a
   progress reset keeps them. Some unlock something:
   - run bonuses, given at the start of each new run (a fresh save):
     starting coins and potions
   - a cosmetic: the gold outfit at the stylist
   - a title with a name of its own (#1591)
   Every achievement's title is earned with it — its name, or the
   title it rewards: the player wears one at a time, on their name
   tag and in chat lines (#1588).
   The list opens from the main menu and the Esc menu.
   ============================================================ */

export type StatId = 'kills' | 'elites' | 'bosses' | 'floors' | 'coins' | 'areas' | 'uncovered';
export type Reward =
  | { kind: 'coins'; n: number }
  | { kind: 'potions'; n: number }
  | { kind: 'outfit' }
  | { kind: 'title'; name: string };

export interface Achievement { id: string; name: string; desc: string; stat: StatId; goal: number; reward?: Reward }

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'kill1', name: 'FIRST BLOOD', desc: 'Defeat an enemy', stat: 'kills', goal: 1 },
  { id: 'kill500', name: 'HUNTER', desc: 'Defeat 500 enemies', stat: 'kills', goal: 500, reward: { kind: 'potions', n: 5 } },
  { id: 'kill5000', name: 'SLAYER', desc: 'Defeat 5000 enemies', stat: 'kills', goal: 5000 },
  { id: 'elite1', name: 'GOLDEN TOUCH', desc: 'Defeat an elite', stat: 'elites', goal: 1 },
  { id: 'elite50', name: 'ELITE HUNTER', desc: 'Defeat 50 elites', stat: 'elites', goal: 50, reward: { kind: 'coins', n: 300 } },
  { id: 'boss1', name: 'GIANT SLAYER', desc: 'Defeat a boss', stat: 'bosses', goal: 1, reward: { kind: 'coins', n: 100 } },
  { id: 'boss10', name: 'WARDEN', desc: 'Defeat 10 bosses', stat: 'bosses', goal: 10, reward: { kind: 'outfit' } },
  { id: 'floor10', name: 'CLIMBER', desc: 'Climb 10 floors', stat: 'floors', goal: 10, reward: { kind: 'coins', n: 100 } },
  { id: 'floor100', name: 'MOUNTAINEER', desc: 'Climb 100 floors', stat: 'floors', goal: 100, reward: { kind: 'potions', n: 10 } },
  { id: 'coin1k', name: 'POCKET MONEY', desc: 'Earn 1000 coins', stat: 'coins', goal: 1000, reward: { kind: 'coins', n: 150 } },
  { id: 'coin20k', name: 'TYCOON', desc: 'Earn 20000 coins', stat: 'coins', goal: 20000, reward: { kind: 'coins', n: 500 } },
  { id: 'area5', name: 'WANDERER', desc: 'Visit 5 areas', stat: 'areas', goal: 5 },
  { id: 'area12', name: 'CARTOGRAPHER', desc: 'Visit 12 areas', stat: 'areas', goal: 12 },
  { id: 'uncover1', name: 'WAS IT WORTH IT?', desc: 'Pay 1,000,000 gold to go uncovered', stat: 'uncovered', goal: 1, reward: { kind: 'title', name: 'Independent' } },
];

/** The gold outfit: the last one, locked until WARDEN. */
export const GOLD_OUTFIT = OUTFITS.length - 1;

/** What a reward says, for the list. */
export function rewardText(r?: Reward): string {
  if (!r) return '';
  if (r.kind === 'coins') return `NEW RUNS START WITH +${r.n}G`;
  if (r.kind === 'potions') return `NEW RUNS START WITH +${r.n} HP POTIONS`;
  if (r.kind === 'title') return `UNLOCKS THE ${r.name.toUpperCase()} TITLE`;
  return 'UNLOCKS THE GOLD OUTFIT';
}

interface Record_ { stats: Record<StatId, number>; areas: string[]; done: string[]; worn: string }
const STORE = 'verdant-bound:achievements';
const empty = (): Record_ => ({ stats: { kills: 0, elites: 0, bosses: 0, floors: 0, coins: 0, areas: 0, uncovered: 0 }, areas: [], done: [], worn: '' });

/** Validate a stored record (bad fields reset to 0 / empty). */
export function cleanRecord(v: unknown): Record_ {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<Record<keyof Record_, unknown>>;
  const r = empty();
  const st = (o.stats && typeof o.stats === 'object' ? o.stats : {}) as Record<string, unknown>;
  for (const k of Object.keys(r.stats) as StatId[]) {
    const n = Math.floor(Number(st[k]));
    r.stats[k] = Number.isFinite(n) && n > 0 ? Math.min(n, 1e12) : 0;
  }
  r.areas = Array.isArray(o.areas) ? [...new Set(o.areas.filter((a): a is string => typeof a === 'string'))].slice(0, 200) : [];
  r.stats.areas = r.areas.length;
  const ids = new Set(ACHIEVEMENTS.map((a) => a.id));
  r.done = Array.isArray(o.done) ? o.done.filter((d): d is string => typeof d === 'string' && ids.has(d)) : [];
  // the worn title is kept only while its achievement is earned (#1588)
  r.worn = typeof o.worn === 'string' && r.done.includes(o.worn) ? o.worn : '';
  return r;
}

export const record: Record_ = (() => {
  try { return cleanRecord(JSON.parse(localStorage.getItem(STORE) ?? 'null')); } catch { return empty(); }
})();
function store(): void {
  try { localStorage.setItem(STORE, JSON.stringify(record)); } catch { /* no storage */ }
}

export const isDone = (id: string): boolean => record.done.includes(id);
export const progress = (a: Achievement): number => Math.min(a.goal, record.stats[a.stat]);

/* ---------------- titles ----------------
   Every achievement's title is its name, unless the achievement rewards
   a title with a name of its own (#1591). Titles are earned with the
   achievement and kept on the device with it; the player wears one at a
   time, shown on their name tag and in their chat lines (#1588). */

/** An achievement's title's name: the title it rewards, or its own name ('' for an unknown id). */
export const titleOf = (id: string): string => {
  const a = ACHIEVEMENTS.find((x) => x.id === id);
  return a ? (a.reward?.kind === 'title' ? a.reward.name : a.name) : '';
};

/** The id of the title being worn ('' = none). */
export const wornTitle = (): string => record.worn;

/** The name of the title being worn ('' = none). */
export const wornTitleName = (): string => titleOf(record.worn);

/** Is this achievement's title the one being worn? */
export const isWorn = (id: string): boolean => record.worn === id;

/** Wear or take off a completed achievement's title; true when it changed. */
export function toggleTitle(id: string): boolean {
  if (!isDone(id)) return false;
  record.worn = record.worn === id ? '' : id;
  store();
  feedMsg(record.worn ? `Now wearing: ${titleOf(id)}` : 'Title removed');
  return true;
}

/** Count toward a stat, unlocking whatever it completes. */
export function bump(stat: Exclude<StatId, 'areas'>, n = 1): void {
  if (n <= 0) return;
  record.stats[stat] += n;
  check();
  store();
}

/** You've set foot in an area. */
export function visitArea(name: string): void {
  if (record.areas.includes(name)) return;
  record.areas.push(name);
  record.stats.areas = record.areas.length;
  check();
  store();
}

function check(): void {
  for (const a of ACHIEVEMENTS) {
    if (isDone(a.id) || record.stats[a.stat] < a.goal) continue;
    record.done.push(a.id);
    bannerMsg('ACHIEVEMENT', a.name);
    feedMsg(`Achievement: ${a.name}${a.reward ? ` (${rewardText(a.reward)})` : ''}`);
  }
}

/** Run bonuses from every unlocked achievement, summed. */
export function runBonus(): { coins: number; potions: number } {
  const out = { coins: 0, potions: 0 };
  for (const a of ACHIEVEMENTS) {
    const r = a.reward;
    if (!r || r.kind === 'outfit' || r.kind === 'title' || !isDone(a.id)) continue;
    out[r.kind] += r.n;
  }
  return out;
}

// the stylist skips the gold outfit until it's earned
lookLocks.outfit = (i) => i === GOLD_OUTFIT && !isDone('boss10');

/** Forget every achievement (tests). */
export function clearAchievements(): void { Object.assign(record, empty()); store(); }

/* ---------------- the list window ---------------- */
export const achUi = { open: false, sel: 0 };
export function openAchievements(): void { achUi.open = true; achUi.sel = 0; }
export function achKey(k: string): void {
  const n = ACHIEVEMENTS.length;
  if (k === 'up') { achUi.sel = (achUi.sel + n - 1) % n; sfx.nav(); }
  else if (k === 'down') { achUi.sel = (achUi.sel + 1) % n; sfx.nav(); }
  else if (k === 'enter') {
    // Z on a completed achievement wears its title, and the list stays open;
    // one not completed yet has no title to wear, so Z closes the list
    const a = ACHIEVEMENTS[achUi.sel];
    if (a && toggleTitle(a.id)) { sfx.confirm(); return; }
    achUi.open = false; sfx.cancel();
  } else if (k === 'escape') { achUi.open = false; sfx.cancel(); }
}

/** Z on the awards list (the Esc menu's page): wear or take off the selected
 *  achievement's title (#1588). */
export function wearSelected(): void {
  const a = ACHIEVEMENTS[achUi.sel];
  if (a && toggleTitle(a.id)) sfx.confirm();
}
/** Rows shown at once, and the first one shown (keeps the cursor in view). */
export const ACH_ROWS = 10;
export const achScroll = (): number => Math.max(0, Math.min(achUi.sel - (ACH_ROWS >> 1), ACHIEVEMENTS.length - ACH_ROWS));

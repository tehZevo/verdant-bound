import { expMult } from './cheer';
import { bump } from './achievements';
import { confirmed, pressed } from './input';
import { game, gainExp } from './state';
import { mobExp } from './progress';
import { areaMobs } from './floor';
import { mobLevel, pathsFrom, pathsInto, START_TOWN, townArea, townDepth } from './world';
import { MOB_TYPES } from './config';
import { wallet } from './economy';
import { trophyCount } from './inventory';
import { sfx } from './audio';

/* ============================================================
   QUESTS
   A notice board stands in every town. It posts quests for the enemies
   of the areas above it (at the end of a branch, the area the town tops):
   defeat N of one kind, or bring N of its trophies, then come back to any
   board for EXP and coins. Each visit to a town posts a fresh random mix
   of the two kinds; a paid re-roll refreshes them on the spot. Up to
   QUEST_MAX are active at once; a kill quest's progress counts on any floor
   and is saved, while a collect quest's progress is what the bag holds (see
   questProgress).
   ============================================================ */

/** A kill quest counts kills; a collect quest counts the mob's trophies carried. */
export type QuestKind = 'kill' | 'collect';

/** An active quest. A kill quest's `have` counts its kills; a collect quest
 *  ignores it — its progress is derived from the bag (see questProgress). */
export interface Quest { kind: QuestKind; mob: string; need: number; have: number; exp: number; coins: number }

export const QUEST_MAX = 3;

/** What the board charges to re-roll its postings: the same in every town,
 *  priced like the cheapest hat so a re-roll is a choice, not a habit. */
export const REROLL_PRICE = 500;

/** Your active quests (saved). */
export const quests: Quest[] = [];

/** The board's window: open while reading; the world waits. */
export const board = { open: false, sel: 0, town: START_TOWN };

/** What a town's board posts: one quest per enemy kind of the paths it
 *  leads up into (at the end of a branch, of the paths that end there), at
 *  most four, each a kill or a collect quest at random. A collect quest asks
 *  for half the count (trophies drop about one kill in three) and pays the
 *  same as a kill quest. */
export function boardOffers(town: string, rng = Math.random): Quest[] {
  const ups = pathsFrom(town);
  const areas = ups.length ? ups.map((p) => p.name) : [townArea(town)];
  const names = [...new Set(areas.flatMap((a) => areaMobs(a).map((m) => m.n)))].slice(0, 4);
  // the enemies are at about the level of the floors just around the town
  const level = ups.length ? mobLevel({ town }) : pathsInto(town)[0]?.lvl[1] ?? 1;
  const need = 8 + 2 * townDepth(town);
  const exp = Math.round(mobExp(level) * need * 0.6), coins = need * (level + 2);
  return names.map((mob) => {
    const kind: QuestKind = rng() < 0.5 ? 'kill' : 'collect';
    return { kind, mob, need: kind === 'kill' ? need : Math.ceil(need / 2), have: 0, exp, coins };
  });
}

/** The board's postings for this visit: rolled once when you arrive in the
 *  town (a new floor), so they hold while you stay and change on the next trip. */
let posted: { floor: unknown; town: string; offers: Quest[] } | null = null;
function postings(town: string): Quest[] {
  if (!posted || posted.floor !== game.floor || posted.town !== town) posted = { floor: game.floor, town, offers: boardOffers(town) };
  return posted.offers;
}

/** Pay REROLL_PRICE to roll this visit's postings into a fresh random mix.
 *  Active quests and their progress are untouched. False when you can't pay. */
export function rerollBoard(): boolean {
  if (wallet.coins < REROLL_PRICE) return false;
  wallet.coins -= REROLL_PRICE;
  posted = { floor: game.floor, town: board.town, offers: boardOffers(board.town) };
  return true;
}

/** Are these the same quest (one enemy, one kind)? */
const sameQuest = (a: Quest, b: Quest): boolean => a.mob === b.mob && a.kind === b.kind;

/** A defeated enemy counts toward every active kill quest for its kind. A
 *  collect quest is not counted here: its progress mirrors the bag (see
 *  questProgress), so trophies you carry — however they got there — count. */
export function questKill(name: string): void {
  for (const q of quests) if (q.kind === 'kill' && q.mob === name) q.have = Math.min(q.need, q.have + 1);
}

/** What a quest names: the enemy to defeat, or the trophy to bring (an enemy
 *  with several, or none of its own, is named by its own name). */
export function questTarget(q: Quest): string {
  if (q.kind === 'kill') return q.mob;
  const drops = MOB_TYPES.find((m) => m.n === q.mob)?.drops;
  return drops?.length === 1 ? drops[0] : `${q.mob} Trophy`;
}

/** A quest's progress: a kill quest counts its kills; a collect quest counts
 *  the trophies the bag holds for it, live — what you already carry counts at
 *  once, and losing trophies lowers it — capped at the need. */
export function questProgress(q: Quest): number {
  return q.kind === 'collect' ? Math.min(q.need, trophyCount(questTarget(q))) : q.have;
}

export const isDone = (q: Quest): boolean => questProgress(q) >= q.need;

/** Take a posted quest (not if you're full or already on the same one). */
export function accept(q: Quest): boolean {
  if (quests.length >= QUEST_MAX || quests.some((a) => sameQuest(a, q))) return false;
  quests.push({ ...q, have: 0 });
  return true;
}

/** Hand in a finished quest for its rewards. */
export function turnIn(i: number): boolean {
  const q = quests[i];
  if (!q || !isDone(q)) return false;
  quests.splice(i, 1);
  gainExp(Math.round(q.exp * expMult()));
  wallet.coins += q.coins;
  bump('coins', q.coins);
  return true;
}

/** Drop an active quest (its progress is lost). */
export function abandon(i: number): boolean {
  if (!quests[i]) return false;
  quests.splice(i, 1);
  return true;
}

/** A row of the board: a quest — an active one (its index) or a posting you
 *  could take — or the paid re-roll at the bottom. */
export type BoardRow = { q: Quest; active: number | null } | { reroll: true };

/** The board's rows: your active quests first, then the postings you could
 *  take, then the re-roll. */
export function boardRows(): BoardRow[] {
  const offers = postings(board.town).filter((o) => !quests.some((a) => sameQuest(a, o)));
  return [...quests.map((q, i) => ({ q, active: i })), ...offers.map((q) => ({ q, active: null })), { reroll: true }];
}

export function openBoard(town: string): void {
  board.open = true; board.sel = 0; board.town = town;
}

/** Board input: Up/Down picks, Z takes a posting, hands in a finished quest,
 *  drops an unfinished one, or pays for a re-roll. Esc closes. */
export function boardInput(): void {
  const rows = boardRows(), n = rows.length;
  if (n && pressed('up')) { board.sel = (board.sel + n - 1) % n; sfx.nav(); }
  if (n && pressed('down')) { board.sel = (board.sel + 1) % n; sfx.nav(); }
  const r = rows[board.sel];
  if (r && (confirmed() || pressed('x'))) {
    if ('reroll' in r) {
      if (rerollBoard()) { sfx.confirm(); sfx.coin(); board.sel = boardRows().length - 1; } // stay on the re-roll row
    } else {
      if (r.active === null) { if (accept(r.q)) { sfx.confirm(); sfx.reward(); } }
      else if (turnIn(r.active)) { sfx.confirm(); sfx.reward(); }
      else if (abandon(r.active)) sfx.confirm();
      board.sel = Math.min(board.sel, Math.max(0, boardRows().length - 1));
    }
  }
  if (pressed('escape')) { board.open = false; sfx.cancel(); }
}

/** Restore saved quests (dropping anything malformed). */
export function loadQuests(v: unknown): void {
  quests.length = 0;
  if (!Array.isArray(v)) return;
  for (const q of v.slice(0, QUEST_MAX)) {
    if (!q || typeof q.mob !== 'string') continue;
    const num = (x: unknown, hi: number): number => Math.max(0, Math.min(hi, Math.floor(Number(x)) || 0));
    const need = Math.max(1, num(q.need, 999));
    quests.push({ kind: q.kind === 'collect' ? 'collect' : 'kill', mob: q.mob, need, have: Math.min(need, num(q.have, 999)), exp: num(q.exp, 1e9), coins: num(q.coins, 1e9) });
  }
}


import { ctx } from './canvas';
import { sfx } from './audio';
import { SKILLS } from './config';
import { game, player } from './state';
import { tinyText } from './tinyfont';
import { wrap } from './util';
import { dev } from './dev';
import { ICON, skillIcon } from './icons';
import { branchLocked, canSpendSp, isLearned, JOBS, prereqLocked, skillCd, skillRows, spendSkill, taken, upgradesOf } from './progress';
import { openConfirm } from './confirm';
import type { PauseMenu, SkillKey } from './types';

/* ============================================================
   SKILLS SCREEN
   A menu screen with a subtab per job tier (Lv.1-10, 10-30, 30-60,
   60-100), showing only the tiers your job has opened (the Sage opens
   the next; dev mode shows them all). The left side lists that tier's skills; the highlighted
   one's details (status, cost, damage, cooldown, links, description)
   show on the right. Z spends SP on it. Opened with K.
   ============================================================ */

export const skillScreen = {
  tab: 0, sel: 0,
  /** The skill just learned, and when (performance.now ms), for its burst. */
  learned: null as SkillKey | null, learnedAt: 0,
};

/** How long the just-learned burst plays, in seconds. */
const LEARN_FX = 0.7;

/** Spend an SP on a skill; learning one plays a jingle and flashes its row. */
function learn(key: SkillKey): void {
  if (!spendSkill(key) || !player.ranks[key]) return; // (dev mode can also unlearn)
  sfx.skillLearn();
  skillScreen.learned = key;
  skillScreen.learnedAt = performance.now();
}

/** Z on a listed skill: one that would spend an SP asks first, on the safe
 *  answer (#1471) — a mis-press costs nothing unless the player confirms.
 *  Nothing to spend (or dev mode, where the key toggles a skill freely) goes
 *  straight through, as before. */
function askLearn(key: SkillKey): void {
  const row = skillRows().find((r) => r.key === key);
  if (dev.on || !row?.action || !canSpendSp()) { learn(key); return; }
  openConfirm(`Learn ${SKILLS[key].name}?`, () => learn(key), false);
}

/** Show the skills of the tier you're on (it's opened as a page of the Esc
 *  menu, see pausemenu.ts). Opening fresh pre-scrolls to your current job's
 *  tier (#1170) — not the tier you last browsed, and not the latest tier with
 *  unlocked skills, since a dev can learn skills before their job lets them.
 *  The selected skill is the one you last had, -1 for none. */
export const resetSkillScreen = (sel = -1): void => {
  skillScreen.tab = Math.max(0, JOBS.findIndex((j) => j.job === player.job.job));
  skillScreen.sel = sel;
};

/** The tabs you can see (indexes into JOBS): your job's tier and the ones before it (all in dev mode). */
export const visibleTabs = (): number[] => JOBS.map((_, i) => i).filter((i) => dev.on || JOBS[i].job <= player.job.job);

/** A tab's level range label: from its job's level to the next job's. The
 *  ladder's next rung is at 60, so the 3rd job's tab reads 30-60 (the 4th
 *  job's skills are not offered in play), and the dev-only 4th tab 60-100. */
export const tabLabel = (i: number): string =>
  `${JOBS[i].level}-${JOBS[i + 1]?.level ?? 100}`;

/** The skills a tab lists: every skill its own job grants, in table order. */
/** A tab's skills in list order: the actives first — Gale Stream and Trefoil
 *  Tempest close the list (#1411) — then the passives. */
export const tabSkills = (i: number): SkillKey[] => {
  const ks = (Object.keys(SKILLS) as SkillKey[]).filter((k) => !SKILLS[k].hidden && SKILLS[k].job === JOBS[i].job);
  return [...ks.filter((k) => !SKILLS[k].passive), ...ks.filter((k) => SKILLS[k].passive)];
};

/** What a skill is to you right now, and whether one SP would learn it. */
export function skillStatus(k: SkillKey): { label: string; col: string; action: string } {
  const s = SKILLS[k], row = skillRows().find((r) => r.key === k);
  if (player.ranks[k]) return { label: 'LEARNED', col: LEARNED, action: '' };
  if (row?.action) return { label: canSpendSp() ? 'Z: LEARN (1 SP)' : 'NEEDS 1 SP', col: '#ffd166', action: row.action };
  if (upgradesOf(k).some(taken)) return { label: 'UPGRADED', col: '#9be89b', action: '' };
  if (branchLocked(k)) return { label: 'BRANCH LOCKED', col: '#e07a7a', action: '' };
  if (s.job > player.job.job) return { label: 'SEE THE SAGE', col: DIM, action: '' };
  if (prereqLocked(k)) return { label: `NEEDS ${SKILLS[s.requires!].name}`, col: WORSE, action: '' };
  const needs = s.requires ?? s.upgrades;
  return { label: needs ? `NEEDS ${SKILLS[needs].name}` : 'LOCKED', col: DIM, action: '' };
}

/** Is Left on the first tier, or Right on the last? (In the Esc menu, those turn the page.) */
export function atTabEdge(k: 'left' | 'right'): boolean {
  const tabs = visibleTabs();
  return skillScreen.tab === (k === 'left' ? tabs[0] : tabs[tabs.length - 1]);
}

/** Left/Right change tier, Up/Down pick a skill, Z asks to learn it (the Esc
 *  menu handles closing, see windows.ts). */
export function skillScreenKey(k: 'up' | 'down' | 'left' | 'right' | 'enter'): void {
  const n = tabSkills(skillScreen.tab).length;
  if (k === 'left' || k === 'right') {
    const tabs = visibleTabs(), at = Math.max(0, tabs.indexOf(skillScreen.tab));
    const next = tabs[(at + (k === 'left' ? tabs.length - 1 : 1)) % tabs.length];
    if (next !== skillScreen.tab) sfx.nav();
    skillScreen.tab = next;
    skillScreen.sel = -1;
  }
  if (k === 'up' && n) { skillScreen.sel = (skillScreen.sel + n - 1) % n; sfx.nav(); }
  if (k === 'down' && n) { skillScreen.sel = (skillScreen.sel + 1) % n; sfx.nav(); }
  if (k === 'enter') { const key = tabSkills(skillScreen.tab)[skillScreen.sel]; if (key) { sfx.confirm(); askLearn(key); } }
}

const GOLD = '#ffd166', HI = '#eaf2ff', DIM = '#8ea3c2', FAINT = '#5d708f', LEARNED = '#9be89b';
const WORSE = '#e88a7a'; // the red negative values get in the bag menu (#1540)
const TAB_Y = 20, LIST_TOP = 38, ROW = 14, LIST_W = 108;

/** A rectangle on the screen: what the skills page draws and takes clicks on. */
export interface Rect { x: number; y: number; w: number; h: number }
const within = (r: Rect, x: number, y: number): boolean => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** The ti-th visible tier tab, the tabs sharing the screen's width. */
export function tabBox(ti: number): Rect {
  const tw = Math.floor((game.view.w - 12) / visibleTabs().length);
  return { x: 6 + ti * tw, y: TAB_Y - 3, w: tw - 2, h: 12 };
}

/** The i-th row of the tier's skill list. */
export const rowBox = (i: number): Rect => ({ x: 6, y: LIST_TOP + i * ROW - 3, w: LIST_W, h: ROW - 1 });

/** The tier tab (an index into JOBS) a click at (x, y) lands on, or -1. */
export function skillTabAt(x: number, y: number): number {
  const ti = visibleTabs().findIndex((_, i) => within(tabBox(i), x, y));
  return ti < 0 ? -1 : visibleTabs()[ti];
}

/** The skill row a click at (x, y) lands on, or -1 outside the list. */
export const skillRowAt = (x: number, y: number): number =>
  tabSkills(skillScreen.tab).findIndex((_, i) => within(rowBox(i), x, y));

/** The selected skill's numbers, one short line each. Passives are all
 *  description, so they show none; the cooldown is the only timing worth
 *  printing (the use time is felt, not read). */
export function statLines(k: SkillKey, cols = 99): string[] {
  const s = SKILLS[k];
  if (s.passive) return [];
  const lines = [`MP ${s.mp}`];
  if (s.dmg) lines.push(`DMG ${s.dmg}%${s.hits && s.hits > 1 ? ` X${s.hits}` : ''}${s.targets ? ` / ${s.targets} FOES` : ''}`);
  if (s.cd) lines.push(`CD ${skillCd(k)}S`);
  // each line is wrapped to the panel width so the trailing "FOES" never spills
  return lines.flatMap((l) => wrap(l, cols));
}

/** The just-learned burst on a list row: the row flashes gold and fades,
 *  and sparks fly out from its icon. */
function drawLearnBurst(y: number): void {
  const age = (performance.now() - skillScreen.learnedAt) / 1000;
  if (age >= LEARN_FX) return;
  const a = 1 - age / LEARN_FX;
  ctx.globalAlpha = a * 0.45;
  ctx.fillStyle = GOLD; ctx.fillRect(6, y - 3, LIST_W, ROW - 1);
  ctx.globalAlpha = a;
  ctx.fillStyle = '#fff6d0';
  const cx = 8 + ICON / 2, cy = y - 2 + ICON / 2, r = 3 + age * 40;
  for (let i = 0; i < 8; i++) {
    const t = (i / 8) * Math.PI * 2;
    ctx.fillRect(Math.round(cx + Math.cos(t) * r), Math.round(cy + Math.sin(t) * r * 0.6), 1, 1);
  }
  ctx.globalAlpha = 1;
}

/** Draw the skills screen, a page of the Esc menu under its strip (which
 *  stands in for a title). The job tier is its own layer of the menu's
 *  stack, so the cursor's box shows on the tier it's on when the cursor has
 *  climbed to it. */
export function drawSkillScreen(m: PauseMenu): void {
  const { w, h } = game.view;
  // the tier tabs
  const tabs = visibleTabs();
  const boxed = m.layer === 1;
  tabs.forEach((i, ti) => {
    const box = tabBox(ti), x = box.x, tw = box.w + 2, on = i === skillScreen.tab;
    ctx.fillStyle = on ? '#16223a' : '#0d1526'; ctx.fillRect(x, box.y, box.w, box.h);
    if (boxed && on) { ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, TAB_Y - 2.5, tw - 3, 11); }
    if (on) { ctx.fillStyle = GOLD; ctx.fillRect(x + 2, TAB_Y + 7, tw - 6, 1); }
    tinyText(ctx, `LV ${tabLabel(i)}`, x + (tw - 2) / 2, TAB_Y, on ? GOLD : DIM, 'center');
  });
  // the tier's skills, left
  const keys = tabSkills(skillScreen.tab);
  keys.forEach((k, i) => {
    const y = LIST_TOP + i * ROW, sel = i === skillScreen.sel, learned = player.ranks[k];
    const locked = prereqLocked(k); // greyed out until its prerequisite is learned (#1540)
    const box = rowBox(i);
    if (sel) { ctx.fillStyle = '#16223a'; ctx.fillRect(box.x, box.y, box.w, box.h); ctx.strokeStyle = GOLD; ctx.strokeRect(6.5, y - 2.5, LIST_W - 1, ROW - 2); }
    ctx.globalAlpha = locked ? 0.4 : 1; // the dimming unacquired links get (#339)
    ctx.drawImage(skillIcon(k), 8, y - 2);
    ctx.globalAlpha = 1;
    // a learned skill's icon is ringed in green (in place of a "LEARNED" line)
    if (learned) { ctx.strokeStyle = LEARNED; ctx.strokeRect(7.5, y - 2.5, ICON + 1, ICON + 1); }
    tinyText(ctx, SKILLS[k].name.toUpperCase(), 21, y, sel ? GOLD : learned ? HI : locked ? FAINT : DIM, 'left');
    if (k === skillScreen.learned) drawLearnBurst(y);
  });
  if (!keys.length) tinyText(ctx, 'NO SKILLS', 8, LIST_TOP, FAINT, 'left');
  // the highlighted skill's details, right
  const k = keys[skillScreen.sel];
  const dx = 6 + LIST_W + 6, cols = Math.floor((w - dx - 6) / 6);
  ctx.strokeStyle = '#4a5c7a'; ctx.strokeRect(dx - 3.5, LIST_TOP - 3.5, w - dx - 2, h - LIST_TOP - 12);
  if (k) {
    const s = SKILLS[k], st = skillStatus(k);
    let y = LIST_TOP;
    const line = (str: string, col: string): void => { tinyText(ctx, str.toUpperCase(), dx, y, col, 'left'); y += 9; };
    ctx.drawImage(skillIcon(k), dx, y - 2);
    tinyText(ctx, s.name.toUpperCase(), dx + ICON + 3, y, GOLD, 'left');
    y += 13;
    // what you can do with it now; a learned skill says so on its list row
    if (!isLearned(k)) for (const l of wrap(st.label, cols)) line(l, st.col);
    y += 2;
    for (const l of statLines(k, cols)) line(l, HI);
    y += 2;
    // the description gets the room the removed lines used to take
    for (const l of wrap(s.desc.replace(/[^A-Za-z0-9 .\/:+%,-]/g, ' ').replace(/ +/g, ' ').trim(), cols)) line(l, DIM);
    // what it links into, as icons — Trefoil Tempest links from everything,
    // so its ten-icon list just says "YES." (#1410)
    const links = s.linksInto ?? [];
    if (links.length) {
      y += 2;
      tinyText(ctx, 'LINKS', dx, y + 1, FAINT, 'left');
      if (k === 'trefoil-tempest') {
        tinyText(ctx, 'YES.', dx + 34, y + 1, HI, 'left');
      } else {
        // the icons sit to the right of the label, wrapping to rows that stay
        // inside the panel's right border
        const ix = dx + 34, perRow = Math.max(1, Math.floor((w - 6 - ix) / (ICON + 1)));
        links.forEach((t, i) => {
          const x = ix + (i % perRow) * (ICON + 1), ry = y - 1 + Math.floor(i / perRow) * (ICON + 2);
          ctx.globalAlpha = isLearned(t) ? 1 : 0.4; // dimmed = not yet acquired
          ctx.drawImage(skillIcon(t), x, ry);
          ctx.globalAlpha = 1;
        });
      }
    }
  }
  tinyText(ctx, `SP ${player.sp}`, 6, h - 8, player.sp ? GOLD : DIM, 'left');
}

import { ctx } from './canvas';
import { sfx } from './audio';
import { P, SKILLS } from './config';
import { fervorMax } from './progress';
import type { SkillKey } from './types';
import { game } from './state';
import { keyName } from './input';
import { tinyText, tinyWidth } from './tinyfont';
import { ICON, skillIcon } from './icons';
import { wrap } from './util';
import type { PauseMenu } from './types';

/* ============================================================
   HELP (the Esc menu's last page, also H)
   A column down the left names the topics; the one picked fills the
   page beside it. Z moves to the next topic, and Up/Down scroll the
   SKILL LINKS list when that topic is showing. The column is a layer
   of the page's stack (see nav.ts), so Up climbs to it from a list.
   ============================================================ */

/** The topics, in the order Z cycles them. */
export const TOPICS = ['LINKING', 'LINKS', 'POTIONS', 'POINTS'] as const;

export const helpUi = { tab: 0, sel: 0 };

/** Back to the first topic, list scrolled to the top. */
export const resetHelp = (): void => { helpUi.tab = 0; helpUi.sel = 0; };

/** The topic showing is the one with a scrolling list of skills. */
export const isList = (): boolean => TOPICS[helpUi.tab] === 'LINKS';

/** The skills that can start a link (they have a linksInto list): every skill
 *  with links, not just the keyed ones, so the air forms and upgrades show too. */
export const linkable = (): SkillKey[] =>
  (Object.keys(SKILLS) as SkillKey[]).filter((k) => (SKILLS[k].linksInto?.length ?? 0) > 0);

/** How linking works, a paragraph per rule (see startLinks / pay in skills.ts
 *  and landFervor in combat.ts). */
export const helpLines = (): string[] => [
  "A link is a skill cast during another, and it skips that cast's recovery.",
  'Each cast links once.',
  'A link takes 1s off Crystal Tide, Rising Arrows and Rush Toss, and charges Blitz. Feather Step does not.',
  `With Fervor, a linked hit adds a stack (max ${fervorMax()}). Stacks drop after ${P.FERVOR_T}s without a link.`,
];

/** How potions work. The keys name themselves, so a rebinding reads right. */
export const potionLines = (): string[] => [
  'Buy potions at the shop. The HUD shows how many you carry.',
  `${keyName('hp-potion')} drinks an HP potion, ${keyName('bolt-flurry')} an MP potion: the biggest you have.`,
  'Each tier heals a set amount.',
  'You cannot drink at full, and there is a short wait between potions.',
];

/** How skill points carry over: unspent SP is never lost, so saving it for
 *  the next job's skills is always an option. */
export const spLines = (): string[] => [
  "Unsure what to spend skill points on? Save them: they carry over, and you can spend them on the next job's skills.",
];

/** The lines the showing topic explains; the skill list draws its own. */
export const topicLines = (): string[] => {
  if (TOPICS[helpUi.tab] === 'POTIONS') return potionLines();
  if (TOPICS[helpUi.tab] === 'POINTS') return spLines();
  return helpLines();
};

/** Z moves to the next topic; Up/Down scroll the list when there is one. */
export function helpKey(k: 'up' | 'down' | 'enter'): void {
  if (k === 'enter') { sfx.confirm(); helpUi.tab = (helpUi.tab + 1) % TOPICS.length; helpUi.sel = 0; return; }
  if (!isList()) return;
  const n = linkable().length;
  if (k === 'up') { helpUi.sel = (helpUi.sel + n - 1) % n; sfx.nav(); }
  if (k === 'down') { helpUi.sel = (helpUi.sel + 1) % n; sfx.nav(); }
}

const GOLD = '#ffd166', DIM = '#8ea3c2', FAINT = '#5d708f';
const ROW = 14;

/* the topic column down the left (the grid is 240 wide), and the page beside it */
const COL_X = 4, COL_W = 44, COL_ROW = 12;
/** The column's width, shared with the drawing so the page starts beside it. */
export const colWidth = (): number => COL_W;

/** A topic's row in the column, `y0` being where the column starts. */
export const topicRect = (i: number, y0: number): { x: number; y: number; w: number; h: number } =>
  ({ x: COL_X, y: y0 + i * COL_ROW, w: COL_W, h: COL_ROW - 2 });

/** Draw the page below the menu's strip (`top`). */
export function drawHelp(m: PauseMenu, top: number): void {
  const { w, h } = game.view;
  tinyText(ctx, TOPICS[helpUi.tab], w / 2, top + 5, GOLD, 'center');
  tinyText(ctx, 'Z NEXT TOPIC', w / 2, h - 9, FAINT, 'center');
  drawColumn(top + 20, m);
  const x = COL_X + COL_W + 4, pw = w - x - 4;
  if (isList()) drawList(x, pw, top + 20);
  else drawLines(x, pw, top + 18);
}

/** The column: a row per topic. The one showing wears an underline; when the
 *  cursor has climbed up here it wears a box (see nav.ts). */
function drawColumn(y0: number, m: PauseMenu): void {
  const boxed = m.layer === 1;
  TOPICS.forEach((t, i) => {
    const r = topicRect(i, y0), on = i === helpUi.tab;
    ctx.fillStyle = on ? '#16223a' : '#0d1526'; ctx.fillRect(r.x, r.y, r.w, r.h);
    if (on) {
      ctx.fillStyle = GOLD; ctx.fillRect(r.x, r.y + r.h - 1, r.w, 1);
      if (boxed) { ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1); }
    }
    tinyText(ctx, t, r.x + r.w / 2, r.y + 2, on ? GOLD : DIM, 'center');
  });
}

/** The topic's lines, wrapped to the page, a gap between each. */
function drawLines(x: number, cols: number, y: number): void {
  const width = Math.floor(cols / 6);
  for (const para of topicLines()) {
    for (const ln of wrap(para.toUpperCase(), width)) { tinyText(ctx, ln, x, y, DIM, 'left'); y += 9; }
    y += 4;
  }
}

/** Shorten `s` until it fits `w` pixels (the font is monospace, so this is a
 *  plain slice, but textWidth keeps it honest if that changes). */
const clip = (s: string, w: number): string => {
  let out = s;
  while (out.length > 1 && tinyWidth(out) > w) out = out.slice(0, -1);
  return out;
};

/** Each linkable skill (icon, name) and the icons of the skills it links into.
 *  The icons pack against the right edge, so the name gets what is left. */
function drawList(x: number, cols: number, y0: number): void {
  const { h } = game.view;
  const rows = linkable();
  const vis = Math.floor((h - y0 - 14) / ROW);
  const first = Math.max(0, Math.min(helpUi.sel - Math.floor(vis / 2), rows.length - vis));
  rows.slice(first, first + vis).forEach((k, vi) => {
    const y = y0 + vi * ROW, sel = first + vi === helpUi.sel;
    if (sel) { ctx.fillStyle = '#16223a'; ctx.fillRect(x - 4, y - 4, cols + 8, ROW - 1); ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.strokeRect(x - 3.5, y - 3.5, cols + 9, ROW - 2); }
    // the skills it links into, as icons, packed against the right edge
    const links = SKILLS[k].linksInto ?? [];
    const iw = links.length * (ICON - 1) + 4;
    let lx = x + cols;
    for (let i = links.length - 1; i >= 0; i--) {
      ctx.drawImage(skillIcon(links[i]), lx - ICON, y - 4);
      lx -= ICON - 1;
    }
    // ...and the skill's own icon and name on the left, clipped to the room left
    ctx.drawImage(skillIcon(k), x, y - 4);
    tinyText(ctx, clip(SKILLS[k].name.toUpperCase(), cols - 13 - iw - 10), x + 13, y, sel ? GOLD : DIM, 'left');
    if (links.length) tinyText(ctx, '>', x + cols - iw - 6, y, GOLD, 'right');
  });
}

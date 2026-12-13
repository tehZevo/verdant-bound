import { ctx } from './canvas';
import { game } from './state';
import { tinyText, tinyWidth } from './tinyfont';
import { drawItemIcon } from './itemicons';
import { drawQty, walletLine } from './economydraw';
import { gearPrice, itemDesc, wallet } from './economy';
import { POWDERS, SCROLL_BONUS, SCROLL_TIERS } from './config';
import { powderCount, scrollCount, trophyCount } from './inventory';
import { crushPowder, crushYield, scrollCost, scrollsAffordable, smith, smithRows, type SmithRow, type SmithTab } from './blacksmith';
import { clamp } from './util';
import type { Powder, ScrollLine, ScrollTier } from './types';

/* The blacksmith's window (#1501): drawing only; see blacksmith.ts. */

const GOLD = '#ffd166', HI = '#eaf2ff', DIM = '#8ea3c2', POOR = '#e07a8a', FOOT = '#5d708f';
/** Each powder's name colour: its icon's body. */
const POWDER_COL: Record<Powder, string> = { might: '#ff7a5e', ward: '#7aa8ff', grace: '#f2c84a' };
const TABS: { tab: SmithTab; label: string }[] = [{ tab: 'crush', label: 'CRUSH' }, { tab: 'scrolls', label: 'SCROLLS' }, { tab: 'gear', label: 'GEAR' }];
const SHOWN = 7, ROW_H = 14, HEAD = 30, FOOT_H = 24, BW = 220;

/** The list's top row: scrolling once the cursor passes the middle, as the shop's does. */
const listTop = (count: number): number => clamp(smith.sel - (SHOWN >> 1), 0, Math.max(0, count - SHOWN));

/** A powder's icon and a count after it, from x; returns the x past it. */
function powderTag(powder: Powder, n: number, x: number, y: number, col: string): number {
  drawItemIcon(ctx, { what: 'powder', powder, count: n }, x, y - 3);
  tinyText(ctx, String(n), x + 12, y + 1, col, 'left');
  return x + 14 + tinyWidth(String(n));
}

/** How each scroll line's stat amount reads in the caption: the unit it is
 *  shown in, and whether its SCROLL_BONUS is a share of 100 (printed as a
 *  percentage) rather than flat points. */
const SCROLL_UNIT: Record<ScrollLine, { unit: string; share?: true }> = {
  attack: { unit: 'WATT' },
  defense: { unit: 'DEF', share: true },
  dex: { unit: 'DEX' },
  vit: { unit: 'VIT' },
  wis: { unit: 'WIS' },
  lifesteal: { unit: 'LIFESTEAL', share: true },
  crit: { unit: 'CRIT', share: true },
  evasion: { unit: 'EVASION', share: true },
  burn: { unit: 'BURN', share: true },
  poison: { unit: 'POISON', share: true },
  chill: { unit: 'CHILL', share: true },
};

/** One scroll's stat amount in the line's own unit: `+5% DEF`,
 *  `+2 DEX`, `+5 WATT`. The attack line's WATT is a base the piece's
 *  level then scales (gear.wornBonus), so its caption says so. */
function scrollBonus(line: ScrollLine, tier: ScrollTier): string {
  const { unit, share } = SCROLL_UNIT[line];
  const n = Math.round(SCROLL_BONUS[line] * SCROLL_TIERS[tier].gain * (share ? 100 : 1));
  return `+${n}${share ? '%' : ''} ${unit}${line === 'attack' ? ' (SCALES W/ LV)' : ''}`;
}

/** The caption under the list: what the picked row trades — a scroll row its
 *  success chance and the stat one grants (#1765). */
export function caption(row: SmithRow | undefined): string {
  if (!row) return smith.tab === 'crush' ? 'NO TROPHIES TO CRUSH' : '';
  if (row.type === 'crush') return `EACH CRUSHES INTO ${crushYield(row.mob)} ${crushPowder(row.mob).toUpperCase()} POWDER`;
  if (row.type === 'gear') return `${itemDesc({ what: 'gear', gear: row.item })} - LV.${row.item.lvl}`;
  return `${Math.round(SCROLL_TIERS[row.tier].success * 100)}% TO SUCCEED · ${scrollBonus(row.line, row.tier)}`;
}

/** The blacksmith's window (screen space): the powders you carry up top (your
 *  gold on the GEAR tab), the CRUSH / SCROLLS / GEAR tab bar, then the tab's
 *  list. A crush row shows the trophy, how many you carry and the powder one
 *  crushes into; a scroll row the scroll, how many you carry and its price in
 *  powder; a gear row the piece, its level and its price in gold. */
export function drawSmith(): void {
  const { w, h } = game.view;
  ctx.fillStyle = '#050a14c8'; ctx.fillRect(0, 0, w, h);
  const rows = smithRows(), bh = HEAD + SHOWN * ROW_H + FOOT_H;
  const bx = Math.round((w - BW) / 2), by = Math.round((h - bh) / 2);
  ctx.fillStyle = '#101a2e'; ctx.fillRect(bx, by, BW, bh);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.strokeRect(bx + 0.5, by + 0.5, BW - 1, bh - 1);
  tinyText(ctx, 'BLACKSMITH', bx + 8, by + 5, GOLD, 'left');
  // what the tab spends, right-aligned along the title's row: your gold for
  // gear, else the powders you carry
  if (smith.tab === 'gear') tinyText(ctx, walletLine(), bx + BW - 6, by + 5, GOLD, 'right');
  else {
    let px = bx + BW - 6 - POWDERS.reduce((sum, p) => sum + 14 + tinyWidth(String(powderCount(p))), 0);
    for (const p of POWDERS) px = powderTag(p, powderCount(p), px, by + 5, HI);
  }

  // the tab bar, the one showing underlined
  let tx = bx + 8;
  for (const { tab, label } of TABS) {
    const on = smith.tab === tab;
    tinyText(ctx, label, tx, by + 17, on ? GOLD : DIM, 'left');
    if (on) { ctx.fillStyle = GOLD; ctx.fillRect(tx - 3, by + 24, tinyWidth(label) + 6, 1); }
    tx += tinyWidth(label) + 12;
  }

  const top = listTop(rows.length);
  rows.slice(top, top + SHOWN).forEach((r, i) => {
    const y = by + HEAD + 3 + i * ROW_H;
    if (smith.sel === top + i) { ctx.strokeStyle = GOLD; ctx.strokeRect(bx + 4.5, y - 3.5, BW - 9, 13); }
    if (r.type === 'crush') {
      drawItemIcon(ctx, { what: 'trophy', trophy: r.trophy, count: 1 }, bx + 6, y - 3);
      tinyText(ctx, r.trophy, bx + 20, y + 1, HI, 'left');
      tinyText(ctx, `x${trophyCount(r.trophy)}`, bx + 120, y + 1, DIM, 'left');
      const powder = crushPowder(r.mob), gain = crushYield(r.mob);
      powderTag(powder, gain, bx + BW - 22 - tinyWidth(String(gain)), y, POWDER_COL[powder]);
    } else if (r.type === 'gear') {
      drawItemIcon(ctx, { what: 'gear', gear: r.item }, bx + 6, y - 3);
      tinyText(ctx, r.item.name, bx + 20, y + 1, HI, 'left');
      tinyText(ctx, `LV.${r.item.lvl}`, bx + 120, y + 1, DIM, 'left');
      const price = gearPrice(r.item.lvl, r.item.kind);
      tinyText(ctx, `${price}G`, bx + BW - 9, y + 1, wallet.coins >= price ? GOLD : POOR, 'right');
    } else {
      drawItemIcon(ctx, { what: 'scroll', line: r.line, tier: r.tier, count: 1 }, bx + 6, y - 3);
      tinyText(ctx, `${r.line} ${r.tier}%`, bx + 20, y + 1, HI, 'left'); // the icon says it's a scroll
      tinyText(ctx, `x${scrollCount(r.line, r.tier)}`, bx + 112, y + 1, DIM, 'left');
      const col = scrollsAffordable(r.line, r.tier) > 0 ? GOLD : POOR;
      let cx = bx + 134;
      for (const { powder, n } of scrollCost(r.line, r.tier)) cx = powderTag(powder, n, cx, y, col) + 2;
    }
  });
  if (!rows.length) tinyText(ctx, 'BRING ME TROPHIES TO CRUSH', w / 2, by + HEAD + 4, DIM, 'center');
  // little arrows show there are more rows above / below the list
  ctx.fillStyle = DIM;
  const listY = by + HEAD - 1, listEnd = by + HEAD + SHOWN * ROW_H;
  if (top > 0) for (let k = 0; k < 3; k++) ctx.fillRect(bx + BW - 4 - k, listY - 2 + k, 2 * k + 1, 1);
  if (top + SHOWN < rows.length) for (let k = 0; k < 3; k++) ctx.fillRect(bx + BW - 4 - k, listEnd + 2 - k, 2 * k + 1, 1);
  tinyText(ctx, caption(rows[smith.sel]), w / 2, by + bh - 11, FOOT, 'center');
  if (smith.qtyOpen) drawQty(smith.tab === 'crush' ? 'CRUSH HOW MANY?' : 'BUY HOW MANY?', smith.qty);
}

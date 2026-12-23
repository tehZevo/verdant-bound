import { meter } from './fps';
import { CHEER, cheerLeftMs, minutes } from './cheer';
import { shop, trainer } from './economy';
import { petBoostLevel, petShop } from './pets';
import { chairShop } from './chairs';
import { smith } from './blacksmith';
import { drawSmith } from './smithdraw';
import { drawChairShop } from './chairdraw';
import { drawPetShop } from './petdraw';
import { confirmUi, drawConfirm } from './confirm';
import { warpUi } from './warp';
import { drawWarp } from './warpdraw';
import { deathUi, drawDeath } from './deathui';
import { drawBoard, drawPotions, drawShop, drawTrainer, questLines, walletLine } from './economydraw';
import { board } from './quests';
import { INVASION, P, SKILLS, SKILL_BAR } from './config';
import { AIR_FORM } from './castrules';
import { READY_FLASH, USE_FLASH } from './state';
import { placeWithFloor } from './world';
import { clockLabel, DAY_NIGHT_ON } from './daynight';
import { ctx } from './canvas';
import { game, player } from './state';
import { net, partyCount, playerCount } from './net';
import { PARTY, party } from './party';
import { menu } from './menu';
import { drawMenu } from './menudraw';
import { drawMinimap } from './minimapdraw';
import { boost, waveRate } from './boost';
import { ICON, petBoostIcon, shadeIcon, skillIcon, statusIcon } from './icons';
import { activeSkill, blitzChargeT, expBar, isLearned } from './progress';
import { dev, DEV_ROWS, devStops } from './dev';
import { bossAlive } from './boss';
import { bubbleUp } from './combat';
import { stylist } from './stylist';
import { drawStylist } from './stylistdraw';
import { drawSkillEditor, skillEditor } from './skilleditor';
import { chat, logLines, wrap as wrapChat } from './chat';
import { feedAlpha, feedLines } from './feed';
import { STATUS } from './status';
import { text } from './font';
import { TINY_H, tinyText, tinyWidth } from './tinyfont';
import { clamp, fmtNum } from './util';
import type { SkillKey } from './types';
import { drawPause } from './pausemenu';
import { art } from './artsheets';
import { BAR_BOTTOM, BAR_GAP, BAR_H, BAR_W, PANEL } from './hudart';

function bar(x: number, y: number, w: number, label: string, value: string, pct: number, col: string): void {
  ctx.save();
  // the HUD's canvas drop shadow is solid black; the bars paint their own
  // at 50%, 1px down and right of the border and the text
  ctx.shadowColor = 'transparent';
  const SHADE = '#00000080';
  // border's corner pixels cut (rounded): two overlapping rects, whose
  // overlap (doubly dark) lands under the bar and its border
  const outline = (ox: number): void => {
    ctx.fillRect(x + ox, y - 1 + ox, w, BAR_H + 2); ctx.fillRect(x - 1 + ox, y + ox, w + 2, BAR_H);
  };
  ctx.fillStyle = SHADE; outline(1);
  ctx.fillStyle = '#000'; outline(0);
  ctx.fillStyle = '#0a1120'; ctx.fillRect(x, y, w, BAR_H);
  ctx.fillStyle = col; ctx.fillRect(x, y, Math.round(w * clamp(pct, 0, 1)), BAR_H);
  // a 50% black inner shadow along the top and left, as on the panel
  ctx.fillStyle = SHADE;
  ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + 1, 1, BAR_H - 1);
  for (const [s, tx, align] of [[label, x + 2, 'left'], [value, x + w - 2, 'right']] as const) {
    tinyText(ctx, s, tx + 1, y + 2, SHADE, align);
    tinyText(ctx, s, tx, y + 1, '#eaf2ff', align);
  }
  ctx.restore();
}

/** Connection icon: three rising signal bars on a dark chip, struck through in red when offline. */
const WIFI_W = 7;
function wifi(x: number, y: number, on: boolean): void {
  ctx.fillStyle = '#0a1120'; ctx.fillRect(x - 2, y - 1, WIFI_W + 4, 9); // backdrop keeps it legible
  ctx.fillStyle = '#8ea3c2';
  ctx.fillRect(x, y + 5, 1, 2); ctx.fillRect(x + 3, y + 3, 1, 4); ctx.fillRect(x + 6, y, 1, 7);
  if (!on) {
    ctx.fillStyle = '#ff6b6b';
    for (let i = 0; i < 7; i++) ctx.fillRect(x + i, y + 6 - i, 1, 1);
  }
}

/** HUD items get a hard 1px black shadow, down and to the right, so they read on bright areas. */
const SHADOW = 1;
function hudShadow(on: boolean): void {
  const k = ctx.getTransform().a * SHADOW; // shadow offsets are in canvas pixels, not game pixels
  ctx.shadowColor = on ? '#000' : 'transparent';
  ctx.shadowOffsetX = on ? k : 0; ctx.shadowOffsetY = on ? k : 0; ctx.shadowBlur = 0;
}

/** A yellow spark and frame flash around a bar icon the moment its skill
 *  comes off cooldown (fades over READY_FLASH seconds). */
function readyGlow(x: number, y: number, t: number): void {
  const k = Math.min(1, t / READY_FLASH);
  ctx.save();
  ctx.globalAlpha = k;
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 1;
  ctx.strokeRect(x - 1.5, y - 1.5, ICON + 3, ICON + 3);
  // a four-point spark at the top-right corner
  const sx = x + ICON, sy = y - 1, r = 2 + 3 * k;
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(sx - 1, sy - r, 2, r * 2 + 1);
  ctx.fillRect(sx - r, sy - 1, r * 2 + 1, 2);
  ctx.restore();
}
/** The flash that fires the instant a skill is cast, so a key press is
 *  confirmed on the bar. The air and ground forms are stacked in one column,
 *  so which one you just hit isn't always obvious. */
function usedFlash(x: number, y: number, t: number): void {
  const k = Math.min(1, t / USE_FLASH);
  ctx.save();
  ctx.globalAlpha = k;
  ctx.strokeStyle = '#eaf2ff';
  ctx.lineWidth = 1;
  ctx.strokeRect(x - 1.5, y - 1.5, ICON + 3, ICON + 3);
  ctx.fillStyle = '#eaf2ff';
  ctx.fillRect(x, y, ICON, 1); // a lit top edge, brightest on the cast
  ctx.restore();
}

/** One skill-bar icon: a dark overlay over the part still cooling down, and
 *  the flash as it comes off cooldown. `cs` is its cooldown slot (an air form
 *  cools down on "<key>.air"). */
function skillSlot(k: SkillKey, cs: string, x: number, y: number): void {
  const s = activeSkill(k);
  let frac = Math.min(1, (player.cd[cs] || 0) / (player.cdMax[cs] || 1));
  // Electric Blitz banks charges rather than cooling down: with none left,
  // the recharge shows like a cooldown
  if (s.id === 'electric-blitz' && player.blitz.charges <= 0) frac = 1 - player.blitz.t / blitzChargeT();
  // Trefoil Tempest without the Fervor to spend shows dimmed
  const usable = !(s.id === 'trefoil-tempest' && player.fervor < P.TEMPEST_FERVOR);
  ctx.globalAlpha = usable ? 1 : 0.4;
  ctx.drawImage(skillIcon(s.id), x, y); // 1:1, the one icon size
  ctx.globalAlpha = 1;
  if (!usable) return;
  shadeIcon(ctx, x, y, frac);
  // ...and how many are in the bank (a lit pip each), with the next one
  // filling in as a thin line under them
  if (s.id === 'electric-blitz') {
    for (let c = 0; c < P.BLITZ_MAX; c++) {
      ctx.fillStyle = c < player.blitz.charges ? '#6fd3ff' : '#0007';
      ctx.fillRect(x + 1 + c * 3, y + ICON - 3, 2, 2);
    }
    if (player.blitz.charges < P.BLITZ_MAX) {
      ctx.fillStyle = '#6fd3ff';
      ctx.fillRect(x + 1, y + ICON - 1, Math.round((ICON - 2) * player.blitz.t / blitzChargeT()), 1);
    }
  }
  // the flash that plays as the cooldown runs out, so you know you can press it
  if ((player.readyT[cs] ?? 0) > 0) readyGlow(x, y, player.readyT[cs]);
  // ...and the flash that confirms the cast you just made
  if ((player.usedT[cs] ?? 0) > 0) usedFlash(x, y, player.usedT[cs]);
}

function drawHUD(): void {
  hudShadow(true);
  try { drawHUDItems(); } finally { hudShadow(false); }
}

/** Dev mode icon: a small grey wrench (open jaw + handle). */
const WRENCH_W = 7;
function wrench(x: number, y: number): void {
  const g = '#c8ccd4';
  const at = (dx: number, dy: number, w = 1, h = 1) => { ctx.fillStyle = g; ctx.fillRect(x + dx, y + dy, w, h); };
  at(2, 0, 2, 1); at(6, 0, 1, 1); at(1, 1, 1, 2); at(6, 1, 1, 2); at(2, 3, 4, 1); // ring, open at the top
  at(4, 0, 1, 1);                                                                  // ...the jaws' inner tooth
  at(3, 4, 1, 1); at(2, 5, 1, 1); at(1, 6, 2, 1);                                  // handle down-left
}

/** The boss's name and HP across the top of the screen, above the entry
 *  banner and clear of the top-left stack and the potions/minimap (#1167). */
function drawBossBar(w: number): void {
  const b = bossAlive();
  if (!b) return;
  const bw = 150, bx = Math.round((w - bw) / 2), by = 40;
  const fill = Math.max(b.hp > 0 ? 1 : 0, Math.round((bw - 2) * clamp(b.hp / b.hpMax, 0, 1)));
  tinyText(ctx, b.name, w / 2, by - 9, '#ff9f9f', 'center'); // tiny (#1695)
  ctx.fillStyle = '#000'; ctx.fillRect(bx, by, bw, 5);
  ctx.fillStyle = '#3a1a1a'; ctx.fillRect(bx + 1, by + 1, bw - 2, 3);
  ctx.fillStyle = '#e05a5a'; ctx.fillRect(bx + 1, by + 1, fill, 3);
}

/** The top-left stack: connection + level line, floor name, modifiers, coins,
 *  quests and unspent points. Returns the y below the last line. */
function drawTopLeft(pad: number): number {
  let ly = pad;
  let ix = pad;
  if (dev.on) { wrench(ix, ly); ix += WRENCH_W + 4; }
  const online = !net.offline && net.joined;
  wifi(ix, ly, online);
  ix += WIFI_W + 4;
  const place = placeWithFloor(game.floor.place);
  tinyText(ctx, place, ix, ly, '#8ea3c2'); // the map name, tiny (#1545)
  if (DAY_NIGHT_ON) text(ctx, clockLabel(), ix + tinyWidth(place) + 4, ly, 1, '#8ea3c2', 'left'); // the in-game time, beside it
  ly += 9;
  if (online) {
    const n = playerCount();
    const where = net.code ? `Private ${net.code}` : `Ch.${net.channel}`;
    text(ctx, `${where} · ${n} player${n === 1 ? '' : 's'}`, pad, ly, 1, net.code ? '#4fd8c4' : '#8ea3c2', 'left');
    ly += 9;
  }
  // in a party: its size, below the channel line (#1406)
  if (party.id) { text(ctx, `Party ${partyCount()}/${PARTY.MAX}`, pad, ly, 1, '#4fd8c4', 'left'); ly += 9; }
  // dev mode: the frames drawn per second, a line of its own in the stack
  if (dev.on) { text(ctx, `${meter.fps} FPS`, pad, ly, 1, '#ff9f6b', 'left'); ly += 9; }
  // other players' kills are speeding up our waves
  if (boost.level >= 0.05) { text(ctx, `Waves x${waveRate().toFixed(1)}`, pad, ly, 1, '#ff9f6b', 'left'); ly += 9; }
  // someone cheered us: +10% EXP for a while
  const cheerMs = cheerLeftMs();
  if (cheerMs) { text(ctx, `Cheer +${CHEER.EXP * 100}% EXP ${minutes(cheerMs)}`, pad, ly, 1, '#ffb3e6', 'left'); ly += 9; }
  // an invasion runs: its elites are on the floor and every drop is multiplied
  const inv = game.invasion;
  if (inv) { text(ctx, `INVASION ${INVASION.DROP_MULT}x LOOT ${Math.ceil(inv.t)}s`, pad, ly, 1, '#ff9f9f', 'left'); ly += 9; }
  // coins and potions
  tinyText(ctx, walletLine(), pad, ly, '#ffd166'); // tiny (#1545)
  ly += 9;
  // active quests and their progress
  for (const [s, done] of questLines()) { text(ctx, s, pad, ly, 1, done ? '#9be89b' : '#c8d3e6', 'left'); ly += 9; }
  if (player.ap || player.sp) {
    const pts = [player.ap ? `AP ${player.ap}` : '', player.sp ? `SP ${player.sp}` : ''].filter(Boolean).join(' ');
    tinyText(ctx, `${pts} - ESC`, pad, ly, '#ffd166'); // tiny (#1695)
    ly += 9;
  }
  return ly;
}

/** The icons the skill bar shows, top to bottom: only the skills you've
 *  learned, in the order they're acquired (by job). The air form of a key
 *  sits over its ground form. `cs` is each one's cooldown slot. */
export function barIcons(): { key: SkillKey; cs: string }[] {
  const slots = [...SKILL_BAR].sort((a, b) => SKILLS[a.skill].job - SKILLS[b.skill].job);
  const out: { key: SkillKey; cs: string }[] = [];
  for (const slot of slots) {
    const air = AIR_FORM[slot.skill];
    if (air && isLearned(air)) out.push({ key: air, cs: `${slot.skill}.air` });
    if (isLearned(slot.skill)) out.push({ key: slot.skill, cs: slot.skill });
  }
  return out;
}

/** The skill icons down the right side, packed from the top with a 2px gap. */
function drawSkillBar(pad: number): void {
  const gap = 2;
  const x = game.view.w - ICON - pad;
  let y = 42;
  ctx.save();
  for (const { key, cs } of barIcons()) {
    skillSlot(key, cs, x, y);
    y += ICON + gap;
  }
  ctx.restore();
}

/** The HP | MP | EXP bars across the bottom. Returns their y. */
function drawBottomBars(): number {
  const { h } = game.view;
  const bw = BAR_W, bgap = BAR_GAP, y = h - BAR_BOTTOM - BAR_H;
  const x0 = (game.view.w - (3 * bw + 2 * bgap)) / 2; // centred on the panel
  // the baked panel behind them (crisp pixels, no canvas strokes)
  ctx.drawImage(art('hud/panel'), 0, h - PANEL.h); // edge to edge, down to the bottom
  // HP and EXP sit 1px further out than the even spacing, MP centred
  // HP / MP read the current value (500, 1.5K); the bar shows how full it is
  bar(x0 - 1, y, bw, 'HP', fmtNum(player.hp), player.hp / player.hpMax, '#3fbf72');
  bar(x0 + bw + bgap, y, bw, 'MP', fmtNum(player.mp), player.mp / player.mpMax, '#3f8fd6');
  // the EXP bar carries the current level as its label; at the cap it's full
  // and shows no percentage
  bar(x0 + 2 * (bw + bgap) + 1, y, bw, `LV.${player.level}`, expBar().text, expBar().pct, '#ffd166');
  return y;
}

/** Fervor's buff icon: the current stack count overlapping its corner, and a dark
 *  overlay that creeps down over it as the stacks fade (the reverse of a
 *  cooldown filling up). Returns the x the next buff starts at. */
function fervorBuff(x: number, y: number): number {
  ctx.drawImage(skillIcon('fervor'), x, y);
  const faded = 1 - player.fervorT / P.FERVOR_T;
  shadeIcon(ctx, x, y, faded);
  const count = `${player.fervor}`;
  tinyText(ctx, count, x + ICON - 2, y + ICON - TINY_H + 1, '#ffd166');
  return x + ICON - 2 + tinyWidth(count) + BUFF_GAP;
}

const BUFF_GAP = 3;

/** The buffs row, top left under the info lines: Fervor while you carry
 *  stacks, the Aqua Barrier while it's up, the pet boost while your pet is
 *  out (#1708), then each status effect on you.
 *  Each icon shows only while it's active; a status darkens from the top as
 *  it runs out, like a cooldown filling up. */
function drawBuffs(x: number, y: number): void {
  if (player.fervor > 0) x = fervorBuff(x, y);
  if (bubbleUp()) { ctx.drawImage(skillIcon('aqua-barrier'), x, y); x += ICON + BUFF_GAP; }
  const boost = petBoostLevel(); // it lasts while the pet is out: no timer to shade
  if (boost) { ctx.drawImage(petBoostIcon(boost), x, y); x += ICON + BUFF_GAP; }
  for (const e of player.effects) {
    ctx.drawImage(statusIcon(e.kind), x, y);
    shadeIcon(ctx, x, y, 1 - e.t / STATUS[e.kind].dur);
    x += ICON + BUFF_GAP;
  }
}

/** The full-screen panel open over the HUD (if any), else the transient banner. */
function drawOverlays(w: number, h: number): void {
  if (dev.open) { drawDev(); return; }
  if (skillEditor.open) { drawSkillEditor(); return; }
  // the confirm dialog stacks on top of an open window (the sage's
  // ADVANCE asks before the menu closes; the TITLE row asks before a run
  // goes back to the title menu, #1260)
  if (confirmUi.open) { drawConfirm(); return; }
  if (game.pause) { drawPause(); return; } // the Esc menu's pages (see pausemenu.ts)
  if (warpUi.open) { drawWarp(); return; }
  if (shop.open) { drawShop(); return; }
  if (trainer.open) { drawTrainer(); return; }
  if (petShop.open) { drawPetShop(); return; }
  if (chairShop.open) { drawChairShop(); return; }
  if (smith.open) { drawSmith(); return; }
  if (stylist.open) { drawStylist(w, h); return; }
  if (board.open) { drawBoard(); return; }
  if (deathUi.open) { drawDeath(); return; }
  if (game.banner) {
    ctx.save();
    ctx.globalAlpha = clamp(game.banner.t / P.BANNER_FADE, 0, 1);
    text(ctx, game.banner.text, w / 2, 46, 2, '#ffd166', 'center');
    text(ctx, game.banner.sub, w / 2, 64, 1, '#dbe6f5', 'center');
    ctx.restore();
  }
}

function drawHUDItems(): void {
  const { w, h } = game.view;
  if (menu.open) { hudShadow(false); drawMenu(); return; } // the title menu replaces the HUD
  const pad = 6;

  drawBuffs(pad, drawTopLeft(pad) + 2);
  drawBossBar(w);
  drawSkillBar(pad);
  drawMinimap(); // under the skill bar
  drawPotions(); // ...and the potion bar (pet food, HP, MP) to its left
  drawChatLog(Math.min(drawBottomBars(), drawFeed()));
  if (dev.open || shop.open || trainer.open || petShop.open || chairShop.open || smith.open || stylist.open || board.open || confirmUi.open || warpUi.open) hudShadow(false); // full-screen panels have their own backdrops; the Esc menu floats over the world (#1537), which keeps the HUD's shadow
  drawOverlays(w, h);
}

/* ---------------- dev menu (?dev, ` key) ---------------- */
function drawDev(): void {
  const { w, h } = game.view;
  ctx.fillStyle = '#050a14e0'; ctx.fillRect(0, 0, w, h);
  text(ctx, 'DEV - WARP', w / 2, 4, 2, '#ff9f6b', 'center');
  const stops = devStops();
  const top = Math.max(0, Math.min(dev.sel - (DEV_ROWS >> 1), stops.length - DEV_ROWS));
  stops.slice(top, top + DEV_ROWS).forEach((s, row) => {
    const i = top + row, y = 26 + row * 11, on = i === dev.sel;
    if (on) { ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1; ctx.strokeRect(28.5, y - 2.5, w - 57, 11); }
    const name = s.name.toUpperCase();
    text(ctx, name, 34, y, 1, on ? '#eaf2ff' : '#8ea3c2', 'left');
  });
}

/* ---------------- the message feed ----------------
   The game's notes to you (loot, EXP, gold, the boss calling for help)
   stack up the left edge in the tiny font, newest at the bottom, five
   tall. Each line sits on its own strip, sized to that line so the text
   and its backing fade out together. Returns the y the chat box sits
   above. */
const FEED_X = 0, FEED_ROW = TINY_H + 2, FEED_PAD = 2;
function drawFeed(): number {
  const { h } = game.view;
  const base = h - PANEL.h; // the block's bottom rests on the bars' panel
  const lines = feedLines();
  if (!lines.length) return base;
  const rows = lines.map((l, i) => ({
    l, y: base - (lines.length - i) * FEED_ROW, w: tinyWidth(l.text) + FEED_PAD * 2,
  }));
  hudShadow(false); // the strips are flat; the text keeps the HUD's shadow
  for (const r of rows) {
    ctx.globalAlpha = feedAlpha(r.l);
    ctx.fillStyle = '#050a1490';
    ctx.fillRect(FEED_X, r.y, r.w, FEED_ROW);
  }
  hudShadow(true);
  for (const r of rows) {
    ctx.globalAlpha = feedAlpha(r.l);
    tinyText(ctx, r.l.text, FEED_X + FEED_PAD, r.y + 1, r.l.col);
  }
  ctx.globalAlpha = 1;
  return rows[0].y - FEED_ROW;
}

/* ---------------- chat log ----------------
   The last few lines sit above the feed (all recent ones while typing),
   and the line being typed sits right above the bars. */
const LOG_CHARS = 38;
function drawChatLog(top: number): void {
  const { w } = game.view;
  const now = performance.now();
  let y = top;
  if (chat.typing) {
    const caret = Math.floor(now / 400) % 2 ? '_' : ' ';
    const line = ('> ' + chat.draft.toUpperCase() + caret).slice(-LOG_CHARS);
    y -= 10;
    ctx.fillStyle = '#050a14d0'; ctx.fillRect(2, y - 1, w - 4, 10);
    text(ctx, line, 5, y + 1, 1, '#eaf2ff', 'left');
  }
  // each message wraps to fit; the newest few rows show
  const rows: { s: string; col: string }[] = [];
  for (const l of logLines(now)) {
    wrapChat(l.name ? `${l.name}: ${l.text}` : l.text, LOG_CHARS).forEach((s, i) => rows.push({ s, col: i === 0 ? l.col : '#dbe6f5' }));
  }
  const show = rows.slice(-6);
  if (!show.length) return;
  y -= show.length * 9 + 1;
  ctx.fillStyle = '#050a1490'; ctx.fillRect(2, y - 1, w - 4, show.length * 9 + 1);
  show.forEach((r, i) => text(ctx, r.s, 5, y + i * 9, 1, r.col, 'left'));
}

export { drawHUD };

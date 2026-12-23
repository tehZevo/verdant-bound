import { confirmed, pressed, repeated } from './input';
import { sfx } from './audio';
import { confirmUi, openConfirm } from './confirm';
import { POTION_HEAL } from './economy';
import { critChance, critMult, critOverflow } from './combat';
import { ctx } from './canvas';
import { game, player } from './state';
import { dev, resetStats } from './dev';
import { applyStats, STAT_INFO, STAT_KEYS, statTotal, recalcStats } from './progress';
import { armorDef, bestWeaponWatt, gear, req, REQ_STATS, shortOf, wear, weaponWatt } from './gear';
import type { GearItem, WornSlot } from './gear';
import { SLOTS, inventory, itemLabel } from './inventory';
import type { Item } from './inventory';
import { drawItemIcon } from './itemicons';
import { clamp } from './util';
import { arrowsFree, setH, settingRows, settingsKey, settingsTap, settingsUi, SET_W, stepSetting } from './settings';
import { drawSettings } from './settingsdraw';
import { achUi, ACHIEVEMENTS } from './achievements';
import { achH, ACH_W, drawAchBox } from './achdraw';
import { hereStop, mapUi, shownStops } from './worldmap';
import { drawWorldMap } from './worldmapdraw';
import { closeKeys, keysUi } from './keys';
import { drawSkillScreen, resetSkillScreen, skillRowAt, skillScreen, skillScreenKey, skillTabAt, SKILLS_H, SKILLS_W, tabSkills, visibleTabs } from './skillscreen';
import { drawHelp, helpUi, isList, linkable, resetHelp, TOPICS } from './linkhelp';
import { drawUpgrades, resetUpgrades, scrollStacks, upgradesTap, upgradesUi, UPG_W, upgH } from './upgrades';
import { tinyText, tinyWidth } from './tinyfont';
import { fmtNum } from './util';
import { BASE_H, BASE_W } from './viewsize';
import { navDown, navTab, navUp, type Layer, type Nav } from './nav';
import { potionTap, shop, shopTap } from './economy';
import { stylist, stylistTap } from './stylist';
import { isBooted } from './loading';
import type { PauseMenu, PausePage, StatKey } from './types';

/* ---------------- the Esc menu (#1537) ----------------
   The world stays on screen, frozen: Esc opens a vertical menu — a rail on
   the right listing the eight pages, STATS, SKILLS, BAG, UPGRADE, MAP,
   ACHIEVEMENTS, SETTINGS and HELP — and Z opens the picked entry as a floating
   panel over the frozen world, sized to its content. Esc closes in steps: an open item
   menu peels off first, then the page back to the rail, then the rail
   resumes the world. Drawn over the frozen game by hud.ts; this module also
   owns the menu's tap/click input, since both share the layout. */

/** The pages the rail offers, in rail order. */
export const PAGES: PausePage[] = ['stats', 'skills', 'inventory', 'upgrade', 'map', 'awards', 'settings', 'help'];
const PAGE_NAMES: Record<PausePage, string> = { stats: 'STATS', inventory: 'BAG', upgrade: 'UPGRADE', skills: 'SKILLS', map: 'MAP', settings: 'SETTINGS', awards: 'ACHIEVEMENTS', help: 'HELP' };

const GOLD = '#ffd166', HI = '#eaf2ff', DIM = '#8ea3c2', FAINT = '#5d708f', BG = '#0a1120';

/* ---- the rail: the vertical menu on the right ---- */

/* The rail's width clears the longest page name with a margin — ACHIEVEMENTS
 * is 71px in the tiny font; RAIL_ROW and RAIL_PAD are its spacing. */
const RAIL_W = 75, RAIL_ROW = 11, RAIL_PAD = 4;
const railH = (): number => PAGES.length * RAIL_ROW + RAIL_PAD * 2;
/** The rail's box: against the right edge, vertically centred. */
const railBox = (): Box => ({ x: BASE_W - RAIL_W - 3, y: Math.round((BASE_H - railH()) / 2), w: RAIL_W, h: railH() });

function drawRail(m: PauseMenu): void {
  const b = railBox();
  ctx.fillStyle = BG; ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.strokeStyle = PANEL_BORDER; ctx.lineWidth = 1;
  ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
  PAGES.forEach((p, i) => {
    const y = b.y + RAIL_PAD + i * RAIL_ROW, on = i === m.row;
    if (on) { ctx.fillStyle = '#16223a'; ctx.fillRect(b.x + 2, y - 3, b.w - 4, RAIL_ROW - 1); }
    tinyText(ctx, PAGE_NAMES[p], b.x + b.w / 2, y, on ? GOLD : DIM, 'center');
  });
}

/** The rail's keys: Up/Down pick an entry, wrapping; Z opens its page. */
export function railInput(m: PauseMenu, dt: number): void {
  const n = PAGES.length;
  if (repeated('up', dt)) { m.row = (m.row + n - 1) % n; sfx.nav(); }
  else if (repeated('down', dt)) { m.row = (m.row + 1) % n; sfx.nav(); }
  else if (confirmed()) openPage(PAGES[m.row]);
}

/* ---- the floating panel a page lives in ---- */

/** The panel's padding around a page's content, and its border's colour. */
const PANEL_PAD = 4;
const PANEL_BORDER = '#2e3d57';

/** The bag page's content width: the grid, the pane, and a margin. */
const BAG_W = 228;

/** Each page's content size, fixed. The settings and awards panels follow
 *  their own content's height instead (see pageSize). */
const PAGE_INNER: Partial<Record<PausePage, { w: number; h: number }>> = {
  stats: { w: 228, h: 140 },
  inventory: { w: BAG_W, h: 158 },
  skills: { w: SKILLS_W, h: SKILLS_H },
  map: { w: 228, h: 156 },
  help: { w: 228, h: 164 },
};

function pageSize(page: PausePage): { w: number; h: number } {
  if (page === 'settings') return { w: SET_W, h: setH() };
  if (page === 'awards') return { w: ACH_W, h: achH() };
  if (page === 'upgrade') return { w: UPG_W, h: upgH() };
  return PAGE_INNER[page]!;
}

/** The page's floating panel: its content plus the padding, anchored to the
 *  left and vertically centred over the frozen world. */
export function panelBox(page: PausePage): Box {
  const { w, h } = pageSize(page);
  const pw = w + PANEL_PAD * 2, ph = h + PANEL_PAD * 2;
  return { x: Math.min(3, BASE_W - pw), y: Math.round((BASE_H - ph) / 2), w: pw, h: ph };
}

/* ---- the page's stack of layers (see nav.ts) ----
   The page's list at the bottom, and on the skills, upgrade and help pages
   their own tab row above it (the job tiers, the worn pieces, the topics).
   Each layer is a view onto where that page keeps its selection, so the
   arrow keys drive the page exactly as they always did. */

/** Show a job tier with no skill picked: its list is a different one, so the
 *  row you had (and the one remembered) doesn't carry over. */
function pickTier(tab: number): void {
  skillScreen.tab = tab;
  skillScreen.sel = -1;
  delete lastRow.skills;
}

/** The skills page's job tiers, above its list. Left/Right wrap the tiers. */
const tierLayer = (): Layer => ({
  count: () => visibleTabs().length,
  get: () => visibleTabs().indexOf(skillScreen.tab),
  set: (i) => pickTier(visibleTabs()[i]),
  tabs: true,
});

/** The help page's topic column, above its list. It runs down the page, so
 *  Up/Down pick a topic; Left/Right wrap the topics. */
const topicLayer = (): Layer => ({
  count: () => TOPICS.length,
  get: () => helpUi.tab,
  set: (i) => { helpUi.tab = i; helpUi.sel = 0; },
  tabs: true,
  vertical: true,
});

/** The upgrade page's worn pieces, above its list. Left/Right switch the
 *  piece the scrolls go on. */
const pieceLayer = (): Layer => ({
  count: () => 2,
  get: () => upgradesUi.piece,
  set: (i) => { upgradesUi.piece = i; upgradesUi.note = undefined; },
  tabs: true,
});

/** The row a page's list was last left on during a visit to it. Pages open
 *  fresh (#1170): entering any page clears every page's memory, so the first
 *  Down into a list lands on its top row. */
export const lastRow: Partial<Record<PausePage, number>> = {};

/** Where Down lands in a page's list: the remembered row, kept inside a list
 *  that may have shrunk since (a bag with items taken out). */
const homeRow = (page: PausePage, n: number): number => clamp(lastRow[page] ?? 0, 0, Math.max(0, n - 1));

/** The page's list: Up/Down pick a row. */
function listLayer(m: PauseMenu): Layer {
  // the row lives on the menu itself and is remembered per page
  const pageRow = (count: () => number): Layer => ({
    count, get: () => m.row,
    set: (i) => { m.row = i; if (i >= 0) lastRow[m.page!] = i; },
    home: () => homeRow(m.page!, count()),
  });
  switch (m.page) {
    case 'stats': return pageRow(() => statRows().length);
    case 'inventory': return {
      count: () => bagRows(),
      get: () => m.row,
      set: (i) => { m.row = i; if (i >= 0) lastRow[m.page!] = i; },
      home: () => homeRow(m.page!, bagRows()),
      // the grid is five slots wide, so Up/Down step a row (#1544)
      vstep: BAG_COLS,
      // Left/Right walk the row, clamped at the bag's ends
      tab: (d) => {
        const n = bagRows(), at = Math.max(0, m.row);
        if (n) { m.row = clamp(at + d, 0, n - 1); lastRow[m.page!] = m.row; }
      },
    };
    case 'upgrade': return {
      count: () => scrollStacks().length,
      get: () => m.row,
      set: (i) => { m.row = i; if (i >= 0) lastRow[m.page!] = i; upgradesUi.note = undefined; },
      home: () => homeRow(m.page!, scrollStacks().length),
    };
    case 'skills': return {
      count: () => tabSkills(skillScreen.tab).length,
      get: () => skillScreen.sel, set: (i) => { skillScreen.sel = i; if (i >= 0) lastRow.skills = i; },
      home: () => homeRow('skills', tabSkills(skillScreen.tab).length),
    };
    case 'settings': return {
      count: () => settingRows().length, get: () => settingsUi.sel, set: (i) => settingsUi.sel = i,
      // a row with a value steps it; one without (KEYS, TITLE) acts instead
      tab: (d) => { if (!arrowsFree()) stepSetting(settingRows()[settingsUi.sel], d); },
    };
    case 'map': return {
      count: () => shownStops().length, get: () => mapUi.sel, set: (i) => mapUi.sel = i,
      // Down lands on the stop you're at
      home: () => Math.max(0, shownStops().indexOf(hereStop(game.floor.place)!)),
    };
    case 'awards': return { count: () => ACHIEVEMENTS.length, get: () => achUi.sel, set: (i) => achUi.sel = i };
    // the help page's list only exists on the topic that has one
    default: return { count: () => (isList() ? linkable().length : 0), get: () => helpUi.sel, set: (i) => helpUi.sel = i };
  }
}

/** The page's layers, bottom (its list) first. */
export const stack = (m: PauseMenu): Nav => {
  const layers = m.page === 'skills' ? [listLayer(m), tierLayer()]
    : m.page === 'upgrade' ? [listLayer(m), pieceLayer()]
    : m.page === 'help' ? [listLayer(m), topicLayer()]
    : [listLayer(m)];
  // clamp: a stale layer index from a taller page must not run off the end
  return { layers, layer: Math.min(m.layer ?? 0, layers.length - 1) };
};

/** One arrow key on the page's stack. The row moves through the layer's own
 *  setter; the cursor's layer is written back. */
export function move(m: PauseMenu, k: 'up' | 'down' | 'left' | 'right'): void {
  const n = stack(m);
  const moved = k === 'up' ? navUp(n) : k === 'down' ? navDown(n) : navTab(n, k === 'left' ? -1 : 1);
  m.layer = n.layer;
  if (moved) sfx.nav();
}

/** Open the Esc menu: the rail on the right, or `page`'s floating panel. */
export function openPause(page: PausePage | null = null): void {
  game.pause = { page, row: page ? -1 : 0 };
  if (page) enterPage(page);
}

/** Show `page` with nothing in its list picked, and every page's memory of
 *  its rows cleared: pages open fresh (#1170), so the first Down into a list
 *  lands on its top row. The cursor starts in the page's own list. */
function enterPage(page: PausePage): void {
  const m = game.pause;
  if (!m) return;
  m.page = page;
  m.row = -1; // nothing picked until you come down into the list
  m.menu = null;
  // the remembered row goes with the visit it was left on (#1170): opening
  // the menu opens every page with no memory of its rows
  for (const k of Object.keys(lastRow)) delete lastRow[k as PausePage];
  if (page === 'skills') resetSkillScreen();
  if (page === 'settings') { settingsUi.sel = 0; closeKeys(); }
  if (page === 'upgrade') resetUpgrades();
  if (page === 'awards') achUi.sel = 0;
  if (page === 'map') mapUi.sel = -1;
  if (page === 'help') resetHelp();
  m.layer = 0;
}

/** Open a page's floating panel from the rail (Z on its entry). */
export function openPage(page: PausePage): void {
  const m = game.pause;
  if (!m) return;
  enterPage(page);
  sfx.confirm();
}

/** Close the open page, back to the rail on the entry it was. */
export function closePage(): void {
  const m = game.pause;
  if (!m?.page) return;
  m.row = PAGES.indexOf(m.page);
  m.page = null;
  m.layer = 0;
  sfx.cancel();
}

/** A settings key on its page: Esc steps back to the rail. */
export function pageSettingsKey(k: string): void {
  if (!keysUi.open && k === 'escape') { closePage(); return; }
  settingsKey(k);
}

/* ---- the stats page ---- */

const ROW = 9, TOP = 16;
/** The stats list's column and the vitals panel beside it. */
const LIST = { x: 6, w: 96 }, NOTE = { x: 108, w: 120 };

/** What each row of the stats page is, top to bottom. */
type StatRow = { kind: 'stat'; i: number } | { kind: 'apply' } | { kind: 'cancel' } | { kind: 'reset' };

/** The stats page's rows: the stats, APPLY and CANCEL for the points queued on
 *  them, plus (in dev mode) RESET, which refunds them. What you wear and carry
 *  lives on the BAG page. */
export function statRows(): StatRow[] {
  return [
    ...STAT_KEYS.map((_, i): StatRow => ({ kind: 'stat', i })),
    { kind: 'apply' },
    { kind: 'cancel' },
    ...(dev.on ? [{ kind: 'reset' } as StatRow] : []),
  ];
}

/** A row's y: the buttons sit a little apart from the stats above them. */
const rowY = (r: number): number => TOP + r * ROW + (r >= STAT_KEYS.length ? 4 : 0);

/** Points queued on one stat, waiting for APPLY. */
const queuedOn = (m: PauseMenu, key: StatKey): number => m.alloc?.[key] ?? 0;
/** Every point queued on the page. */
const queued = (m: PauseMenu): number => STAT_KEYS.reduce((n, k) => n + queuedOn(m, k), 0);
/** AP left to queue: the pool less what is queued. */
export const apLeft = (m: PauseMenu): number => player.ap - queued(m);

/** Queue a point on a stat, if any AP is left. */
function queueStat(m: PauseMenu, key: StatKey): void {
  if (apLeft(m) <= 0) return;
  m.alloc = { ...m.alloc, [key]: queuedOn(m, key) + 1 };
}

/** Z on a stats-page row: queue a point, commit or drop the queue, or (dev) reset the stats. */
export function spendRow(m: PauseMenu): void {
  const r = statRows()[m.row];
  if (!r) return;
  sfx.confirm();
  if (r.kind === 'stat') queueStat(m, STAT_KEYS[r.i]);
  else if (r.kind === 'apply') {
    if (queued(m)) applyStats(m.alloc!);
    m.alloc = undefined;
  } else if (r.kind === 'cancel') m.alloc = undefined;
  else {
    m.alloc = undefined;
    resetStats();
  }
}

function rowLabel(m: PauseMenu, r: StatRow): { label: string; col: string; value?: string } {
  if (r.kind === 'stat') return { label: STAT_INFO[STAT_KEYS[r.i]].name, col: DIM, value: `${statTotal(STAT_KEYS[r.i])}` };
  if (r.kind === 'apply') return { label: 'APPLY', col: queued(m) ? GOLD : DIM };
  if (r.kind === 'cancel') return { label: 'CANCEL', col: queued(m) ? GOLD : DIM };
  return { label: 'RESET STATS', col: GOLD };
}

/** The notes on the selected row. */
function rowNote(r: StatRow | undefined): string {
  if (!r) return '';
  if (r.kind === 'stat') return `${STAT_INFO[STAT_KEYS[r.i]].name}: ${STAT_INFO[STAT_KEYS[r.i]].desc}`;
  if (r.kind === 'apply') return 'Apply: the queued points go into your stats';
  if (r.kind === 'cancel') return 'Cancel: the queued points go back to AP';
  return 'Reset your stats: every point spent comes back as AP';
}

function drawStats(m: PauseMenu, w: number, h: number): void {
  // the vitals summary, one per line, in the panel beside the list
  const vitals: [string, string][] = [
    ['LV', `${player.level}`],
    ['HP', `${fmtNum(player.hp)}/${fmtNum(player.hpMax)}`],
    ['MP', `${fmtNum(player.mp)}/${fmtNum(player.mpMax)}`],
    ['ATT', `${Math.round(player.war)}`],
    // past the 100% cap, WIS's overflow shows as the crit damage it converts to
    ['CRIT', `${Math.round(critChance() * 100)}%${critOverflow() ? ` x${critMult().toFixed(2)}` : ''}`],
    ['EXP', `${fmtNum(player.exp)}/${fmtNum(player.expNext)}`],
  ];
  ctx.strokeStyle = '#4a5c7a'; ctx.lineWidth = 1;
  ctx.strokeRect(NOTE.x + 0.5, TOP - 3.5, NOTE.w - 1, vitals.length * ROW + 3.5);
  vitals.forEach(([k, v], i) => {
    const y = TOP + i * ROW;
    tinyText(ctx, k, NOTE.x + 4, y, DIM, 'left');
    tinyText(ctx, v, NOTE.x + 4 + tinyWidth(`${k} `), y, HI, 'left');
  });

  tinyText(ctx, 'STATS', LIST.x + 2, TOP - 11, GOLD, 'left');
  const left = apLeft(m);
  tinyText(ctx, `AP ${left}`, LIST.x + LIST.w - 2, TOP - 11, left ? GOLD : DIM, 'right');
  const rows = statRows();
  rows.forEach((r, i) => {
    const y = rowY(i), { label, col, value } = rowLabel(m, r);
    if (m.row === i) { ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.strokeRect(LIST.x + 0.5, y - 1.5, LIST.w - 1, ROW); }
    tinyText(ctx, label, LIST.x + 2, y, col, 'left');
    if (value) tinyText(ctx, value, LIST.x + 30, y, HI, 'left');
    if (r.kind !== 'stat') return;
    const n = queuedOn(m, STAT_KEYS[r.i]);
    if (n) tinyText(ctx, `(+${n})`, LIST.x + 54, y, GOLD, 'left');
    if (left) tinyText(ctx, '+', LIST.x + LIST.w - 3, y, GOLD, 'right');
  });

  // the selected row's note, under the buttons: what the stat or button does,
  // in plain language, tied to the row the cursor is on
  const note = rowNote(rows[m.row]).replace(/[^A-Za-z0-9 .\/:+%-]/g, ' ').replace(/ +/g, ' ').trim();
  if (note) {
    const y0 = Math.max(rowY(rows.length - 1) + ROW, TOP + vitals.length * ROW) + 3;
    wrap(note.toUpperCase(), Math.floor((w - LIST.x - 8) / 6)).forEach((ln, i) => tinyText(ctx, ln, LIST.x, y0 + i * ROW, DIM, 'left'));
  }

  tinyText(ctx, 'ESC BACK', w / 2, h - 9, FAINT, 'center');
}

/** Greedy word wrap to lines of at most n characters. */
function wrap(s: string, n: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const word of s.split(' ')) {
    if (cur && cur.length + 1 + word.length > n) { out.push(cur); cur = word; }
    else cur = cur ? cur + ' ' + word : word;
  }
  if (cur) out.push(cur.length > n ? cur.slice(0, n - 1) + '.' : cur);
  return out;
}

/* ---- the bag page: the grid of what you carry, and a pane ----
   The grid on the left is your thirty slots, five to a row, holding what you
   carry in the order you picked it up; the pane on the right names what you
   wear — each hand and the armor — and gives the selected slot its own
   numbers. Z on a slot opens its menu, and what it replaces takes the freed
   slot. The pieces you wear aren't part of the grid, so the cursor only ever
   walks the items in your bag. */

/** The worn pieces the pane names, top to bottom: each hand, then the armor
 *  (#901). */
const WORN: { slot: WornSlot; label: string }[] = [
  { slot: 'weapon', label: 'LEFT' }, { slot: 'offhand', label: 'RIGHT' }, { slot: 'armor', label: 'ARMOR' },
];

/** The bag's grid (#1544): thirty slots, five to a row, every slot drawn. */
const BAG_COLS = 5;
const CELL = 16, CELL_GAP = 2;
const BAG_X = 4;
const LIST_TOP = 14;
const GRID_W = BAG_COLS * CELL + (BAG_COLS - 1) * CELL_GAP;
const GRID_ROWS = SLOTS / BAG_COLS;
const GRID_H = GRID_ROWS * CELL + (GRID_ROWS - 1) * CELL_GAP;

/** Slot `i`'s cell in the grid, filled or empty. */
export const cellRect = (i: number): Box => {
  const c = i % BAG_COLS, r = (i / BAG_COLS) | 0;
  return { x: BAG_X + c * (CELL + CELL_GAP), y: LIST_TOP + r * (CELL + CELL_GAP), w: CELL, h: CELL };
};

/** The pane to the grid's right: it grows into the space the grid frees. */
export const INFO = { x: BAG_X + GRID_W + 4, w: BAG_W - (BAG_X + GRID_W + 4) };
/** A change that helps, and one that doesn't. */
const BETTER = '#8ec5ff', WORSE = '#e88a7a';

/** A rectangle in screen space. */
interface Box { x: number; y: number; w: number; h: number }

/** The grid's filled cells: the items you carry. */
export const bagRows = (): number => inventory.length;

/** The slot's item, or null past the end of a short bag. */
export const rowItem = (i: number): Item | null => inventory[i] ?? null;

/** The cell a click at (x, y) lands on, or -1 outside the grid or on an empty
 *  slot: the cursor only ever sits on a filled one. */
export function bagRowAt(x: number, y: number): number {
  const cx = x - BAG_X, cy = y - LIST_TOP;
  if (cx < 0 || cy < 0) return -1;
  const c = Math.floor(cx / (CELL + CELL_GAP)), r = Math.floor(cy / (CELL + CELL_GAP));
  if (c >= BAG_COLS || r >= GRID_ROWS) return -1;
  // a click in the gap between cells lands on nothing
  if (cx - c * (CELL + CELL_GAP) >= CELL || cy - r * (CELL + CELL_GAP) >= CELL) return -1;
  const i = r * BAG_COLS + c;
  return i < inventory.length ? i : -1;
}

/** The icon a cell's item wears: its bare glyph, centred in the cell (#1316). */
function itemIcon(x: number, y: number, item: Item): void {
  drawItemIcon(ctx, item, x + 2, y + 2);
}

/** The row's name: a piece of gear names its level, a stack its kind. */
const rowName = (item: Item): string => itemLabel(item);

/** The count a cell shows: stacks say how many you carry, gear doesn't stack.
 *  The bare number fits the cell; the row list's `x3` does not. */
const rowCount = (item: Item): string => item.what === 'gear' ? '' : `${item.count}`;

/** The one number a piece of gear is judged by, and what it's called. */
const statOf = (g: GearItem): number => g.kind === 'weapon' ? weaponWatt(g) : armorDef(g);
const statName = (g: GearItem): string => g.kind === 'weapon' ? 'WATT' : 'DEF';

/** The pane's line under the selected item's name: a piece of gear's level
 *  and kind, what a potion restores, or that loot is loot. */
export function itemNumber(item: Item): string {
  if (item.what === 'potion') return `RESTORES ${POTION_HEAL[item.tier]} ${item.potion.toUpperCase()}`;
  if (item.what === 'trophy') return 'MISC LOOT';
  if (item.what === 'food') return 'FEEDS YOUR PET';
  if (item.what === 'powder') return 'BUYS SCROLLS';
  if (item.what === 'scroll') return `BOOSTS ${item.line.toUpperCase()}`;
  return `LV ${item.gear.lvl} ${item.gear.kind.toUpperCase()}`;
}

/** The number line's colour: a piece's `LV` line reads in the warning colour
 *  while the player is under the piece's level (#1728). */
export const itemNumberColour = (item: Item): string =>
  item.what === 'gear' && player.level < item.gear.lvl ? WORSE : HI;

/** The change against the piece you wear in that slot: a weapon against your
 *  better hand's watt (#901), armour against the tabard. Bare hands and bare
 *  skin count as the bare fallbacks (see bestWeaponWatt). */
export const itemDelta = (item: Item): number =>
  item.what === 'gear'
    ? Math.round(statOf(item.gear) - (item.gear.kind === 'weapon' ? bestWeaponWatt() : gear.armor ? statOf(gear.armor) : 0))
    : 0;

/** A piece of gear's own number and what it's called: `12 WATT`. */
export const gearStat = (g: GearItem): string => `${Math.round(statOf(g))} ${statName(g)}`;

/** The change, always signed: `(+3)`, `(+0)`, `(-2)`. */
export const deltaText = (d: number): string => `(${d >= 0 ? '+' : ''}${d})`;

/** One requirement, as the pane lists it: `NEEDS 18 DEX`. */
export const needText = (g: GearItem, k: 'dex' | 'vit'): string => `NEEDS ${req(g)[k]} ${k.toUpperCase()}`;

/** What a weapon needs, `NEEDS 18 DEX / 9 VIT`, or null for armour (which has none). */
export const reqText = (g: GearItem): string | null =>
  g.kind === 'weapon' ? `NEEDS ${REQ_STATS.map((k) => `${req(g)[k]} ${k.toUpperCase()}`).join(' / ')}` : null;

/** Why a piece won't go on: the level and stat requirements you fall short of
 *  (#1243, #1629). */
export const whyNot = (g: GearItem): string =>
  `NEEDS ${[...(player.level < g.lvl ? [`${g.lvl} LV`] : []),
    ...shortOf(g).map((k) => `${req(g)[k]} ${k.toUpperCase()}`)].join(' / ')} TO EQUIP`;

/** One cell of the grid: the item's icon, and a stack's count over it. */
function drawCell(m: PauseMenu, i: number): void {
  const b = cellRect(i), item = inventory[i], on = m.row === i;
  ctx.fillStyle = '#0d1526'; ctx.fillRect(b.x, b.y, b.w, b.h);
  if (item) {
    itemIcon(b.x, b.y, item);
    const n = rowCount(item);
    if (n) {
      // the count sits over the icon's corner on a dark backing, so it reads
      const tw = tinyWidth(n);
      ctx.fillStyle = BG; ctx.fillRect(b.x + b.w - 3 - tw - 1, b.y + b.h - 7, tw + 2, 6);
      tinyText(ctx, n, b.x + b.w - 3, b.y + b.h - 6, on ? HI : DIM, 'right');
    }
  }
  // the border last: over the icon and the count's backing (#1531)
  ctx.strokeStyle = on ? GOLD : item ? '#2e3d57' : '#1f2c46'; ctx.lineWidth = 1;
  ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
}

/** The pane: what you wear at the top, the selected item's numbers below. */
function drawInfo(m: PauseMenu): void {
  const p = INFO, h = GRID_H + 28, y0 = LIST_TOP + 2;
  ctx.fillStyle = '#0d1526'; ctx.fillRect(p.x, LIST_TOP - 1, p.w, h);
  ctx.strokeStyle = '#2e3d57'; ctx.lineWidth = 1;
  ctx.strokeRect(p.x + 0.5, LIST_TOP - 0.5, p.w - 1, h - 1);
  // the pieces you wear: icon and name only, their numbers are on their rows
  WORN.forEach((w, i) => {
    const y = y0 + i * 24, worn = gear[w.slot];
    tinyText(ctx, w.label, p.x + 4, y, DIM, 'left');
    if (!worn) { tinyText(ctx, 'NOTHING', p.x + 4, y + 9, FAINT, 'left'); return; }
    itemIcon(p.x + 4, y + 7, { what: 'gear', gear: worn });
    tinyText(ctx, worn.name, p.x + 21, y + 9, HI, 'left');
  });
  // the selected row: its name, its own number, and the change it makes
  const sel = rowItem(m.row), y = y0 + 76;
  ctx.fillStyle = '#2e3d57'; ctx.fillRect(p.x + 2, y - 5, p.w - 4, 1);
  if (!sel) { tinyText(ctx, 'NOTHING SELECTED', p.x + 4, y + 2, FAINT, 'left'); return; }
  tinyText(ctx, rowName(sel), p.x + 4, y + 2, HI, 'left');
  tinyText(ctx, itemNumber(sel), p.x + 4, y + 12, itemNumberColour(sel), 'left');
  if (sel.what === 'gear') {
    // its number, then the change against what you wear in its colour
    const stat = gearStat(sel.gear) + ' ', d = itemDelta(sel);
    tinyText(ctx, stat, p.x + 4, y + 22, HI, 'left');
    tinyText(ctx, deltaText(d), p.x + 4 + tinyWidth(stat), y + 22, d >= 0 ? BETTER : WORSE, 'left');
    // a weapon's DEX and VIT requirements, a line each, in the warning
    // colour while you fall short of that one
    if (sel.gear.kind === 'weapon') {
      const short = shortOf(sel.gear);
      REQ_STATS.forEach((k, i) =>
        tinyText(ctx, needText(sel.gear, k), p.x + 4, y + 32 + i * 10, short.includes(k) ? WORSE : HI, 'left'));
    }
  }
}

function drawBag(m: PauseMenu, w: number, h: number): void {
  tinyText(ctx, `INVENTORY ${inventory.length}/${SLOTS}`, BAG_X + GRID_W / 2, 4, GOLD, 'center');
  // the grid shows every slot, filled and empty alike (#1544)
  for (let i = 0; i < SLOTS; i++) drawCell(m, i);
  drawInfo(m);
  if (m.warn) tinyText(ctx, m.warn, w / 2, h - 9, WORSE, 'center');
  else tinyText(ctx, m.menu ? 'ESC CLOSES' : 'ESC BACK', w / 2, h - 9, FAINT, 'center');
  if (m.menu) drawItemMenu(m, w, h);
}

/** The item menu, a small box of options hanging under its slot's cell. */
function drawItemMenu(m: PauseMenu, w: number, h: number): void {
  const opts = menuOptions(m.menu!.slot), b = menuRect(m.menu!.slot, opts.length, w, h);
  ctx.fillStyle = '#101a2e'; ctx.fillRect(b.x, b.y, b.w, b.h);
  opts.forEach((o, i) => {
    const y = b.y + 2 + i * MENU_ROW, on = m.menu!.sel === i;
    if (on) { ctx.fillStyle = '#16223a'; ctx.fillRect(b.x + 1, y - 2, b.w - 2, MENU_ROW - 1); }
    tinyText(ctx, o, b.x + b.w / 2, y, on ? GOLD : DIM, 'center');
  });
  // the border last: the selected row's highlight reaches the box's top edge
  // and would paint the top border away (#1531)
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
}

/** The cursor moving with the arrow keys, wrapping round the list. */
export function moveSlot(m: PauseMenu, d: -1 | 1): void {
  m.warn = undefined;
  const n = bagRows();
  if (n) m.row = (m.row + d + n) % n;
}

/* ---- the bag page's item menu ----
   Z on a row opens a short menu over it: the piece goes on (gear only — a
   weapon with both hands full asks which hand takes it, #901), gets thrown
   away, or the menu closes. Four keys, no fifth. */

/** The menu's options for the row it sits on: gear can go on, anything can
 *  be tossed, and CANCEL closes. A weapon with both hands full asks which
 *  hand takes it instead (#901) — never a silent overwrite. */
export function menuOptions(i: number): string[] {
  const s = rowItem(i);
  if (!s) return [];
  const out: string[] = [];
  if (s.what === 'gear') {
    if (s.gear.kind === 'weapon' && gear.weapon && gear.offhand) out.push('TO LEFT', 'TO RIGHT');
    else out.push('EQUIP');
  }
  out.push('TOSS');
  out.push('CANCEL');
  return out;
}

/** Z on a row with an item in it: open the menu over that row. */
export function openMenu(m: PauseMenu): void {
  if (!rowItem(m.row)) return;
  sfx.confirm();
  m.warn = undefined;
  m.menu = { slot: m.row, sel: 0 };
}

/** The menu's box, hanging under the slot's cell and kept inside the panel
 *  (`w`, `h` are the page's content size). */
const MENU_W = 48, MENU_ROW = 11;
export function menuRect(i: number, n: number, w: number, h: number): Box {
  const r = cellRect(i), bh = n * MENU_ROW + 3;
  return {
    x: clamp(Math.round(r.x + r.w / 2 - MENU_W / 2), 2, w - MENU_W - 2),
    y: clamp(r.y + r.h + 3, 2, h - bh - 2),
    w: MENU_W, h: bh,
  };
}

/** The option the menu's cursor is on. */
export const menuPick = (m: PauseMenu): string => menuOptions(m.menu!.slot)[m.menu!.sel];

/** Run the picked option and close. Tossing a worn piece leaves you bare. */
export function menuApply(m: PauseMenu): void {
  sfx.confirm();
  const i = m.menu!.slot, slot = inventory[i];
  const pick = menuPick(m);
  if (pick === 'EQUIP' || pick === 'TO LEFT' || pick === 'TO RIGHT') {
    // a piece too heavy for you stays in the bag, and the bag's foot says why
    if (!wear(i, pick === 'TO RIGHT' ? 'offhand' : 'weapon') && slot.what === 'gear') m.warn = whyNot(slot.gear);
    closeItemMenu(m);
  } else {
    // the item goes for good, so the shared confirm dialog asks first (#1619)
    openConfirm(`TOSS ${itemLabel(slot)}?`, () => {
      inventory.splice(i, 1);
      recalcStats();
      closeItemMenu(m);
    });
  }
}

/** Close the item menu and keep the bag's cursor on a filled row: the slot
 *  the piece left (equipped or tossed) may be empty now. */
function closeItemMenu(m: PauseMenu): void {
  m.menu = null;
  m.row = Math.min(m.row, Math.max(0, bagRows() - 1));
}

/** The open menu's keys: Up/Down move its cursor, Z runs, Esc closes. */
export function menuInput(m: PauseMenu): void {
  const n = menuOptions(m.menu!.slot).length;
  if (pressed('up')) { m.menu!.sel = (m.menu!.sel + n - 1) % n; sfx.nav(); }
  else if (pressed('down')) { m.menu!.sel = (m.menu!.sel + 1) % n; sfx.nav(); }
  else if (confirmed()) menuApply(m);
  else if (pressed('escape')) { m.menu = null; sfx.cancel(); }
}

/* ---- the whole menu ---- */

export function drawPause(): void {
  const m = game.pause!;
  if (!m.page) { drawRail(m); return; }
  // the page floats over the frozen world: an opaque panel sized to its
  // content, the world showing around it
  const b = panelBox(m.page);
  ctx.fillStyle = BG; ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.strokeStyle = PANEL_BORDER; ctx.lineWidth = 1;
  ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
  const { w, h } = pageSize(m.page);
  ctx.save();
  ctx.translate(b.x + PANEL_PAD, b.y + PANEL_PAD);
  drawPage(m, w, h);
  ctx.restore();
}

/** One page's content, in the panel's local space (`w`, `h` are the panel's
 *  inside, the page's content size). */
function drawPage(m: PauseMenu, w: number, h: number): void {
  switch (m.page) {
    case 'stats': drawStats(m, w, h); break;
    case 'inventory': drawBag(m, w, h); break;
    case 'upgrade': drawUpgrades(m, w, h); break;
    case 'skills': drawSkillScreen(m, w, h); break;
    case 'settings': drawSettings(w, h, true); break;
    case 'map': drawWorldMap(w, h); break;
    case 'awards': drawAchBox(); break;
    default: drawHelp(m, w, h); break;
  }
}

/** The skills page: a click on a tier tab opens it, one on a skill picks it,
 *  and a second click on the picked skill learns it (as Z would). The cursor
 *  moves to the layer clicked, so the keys carry on from there. */
export function skillsTap(x: number, y: number, m: PauseMenu): void {
  const [list, tiers] = stack(m).layers;
  const tab = skillTabAt(x, y);
  if (tab >= 0) {
    if (tab !== skillScreen.tab) { tiers.set(visibleTabs().indexOf(tab)); sfx.nav(); }
    m.layer = 1;
    return;
  }
  const row = skillRowAt(x, y);
  if (row < 0) return;
  m.layer = 0;
  if (skillScreen.sel === row) skillScreenKey('enter');
  else { list.set(row); sfx.nav(); }
}

/** Tap/click: on the rail a tap picks an entry, a second tap on it opens it;
 *  on a page, taps are the page's own in the panel's space (the skills page
 *  picks tiers and skills, see skillsTap; the settings page takes taps as it
 *  does on its own). The town windows share the canvas, so their clicks
 *  arrive here too. */
export function bindMenuClicks(canvas: HTMLCanvasElement): void {
  canvas.addEventListener('pointerdown', (e) => {
    if (!isBooted()) return; // the loading screen swallows clicks until the boot is done (#1724)
    const b = canvas.getBoundingClientRect();
    const x = (e.clientX - b.left) / b.width * game.view.w, y = (e.clientY - b.top) / b.height * game.view.h;
    if (shop.open) { shopTap(x, y); return; }
    // the stylist (#1796) takes taps in town too; a confirm dialog stacked
    // over any window swallows them
    if (confirmUi.open) return;
    if (stylist.open) { stylistTap(x, y, game.view.w, game.view.h); return; }
    const m = game.pause;
    if (!m) { potionTap(x, y); return; } // while playing, a click on a corner slot drinks
    if (!m.page) {
      // the rail: a tap picks an entry, a second tap on it opens it
      const rb = railBox();
      const i = Math.floor((y - rb.y - RAIL_PAD) / RAIL_ROW);
      if (x < rb.x || x >= rb.x + rb.w || i < 0 || i >= PAGES.length) return;
      if (m.row === i) { m.row = i; openPage(PAGES[i]); }
      else { m.row = i; sfx.nav(); }
      return;
    }
    // a page: taps inside its panel are the page's own, in the panel's space
    const pb = panelBox(m.page);
    if (x < pb.x || x >= pb.x + pb.w || y < pb.y || y >= pb.y + pb.h) return;
    const px = x - pb.x - PANEL_PAD, py = y - pb.y - PANEL_PAD;
    if (m.page === 'settings') { settingsTap(px, py, SET_W, setH(), pageSettingsKey); return; }
    if (m.page === 'skills') { skillsTap(px, py, m); return; }
    if (m.page === 'upgrade') { upgradesTap(px, py, m); return; }
    // the bag: a click picks a cell, a second click on it opens its menu
    if (m.page === 'inventory') {
      const row = bagRowAt(px, py);
      if (row < 0) return;
      if (m.row === row) openMenu(m); else { m.row = row; sfx.nav(); }
      return;
    }
    if (m.page !== 'stats' || px < LIST.x || px >= LIST.x + LIST.w) return;
    const row = statRows().findIndex((_, i) => py >= rowY(i) - 1.5 && py < rowY(i) - 1.5 + ROW);
    if (row < 0) return;
    if (m.row === row) spendRow(m);
    else { m.row = row; sfx.nav(); }
  });
}

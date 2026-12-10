import { closeKeys, keysKey, keysTap, keysUi, openKeys } from './keys';
import { sfx } from './audio';
import { applySmoothing } from './canvas';
import { openConfirm } from './confirm';
import { goTitle } from './menu';
import { game } from './state';
import { DEFAULT_SMOOTHING, SETTINGS_KEY, SMOOTHING_LEVELS, toSmoothing, type Smoothing } from './viewsize';
import { TINY_H, tinyWidth } from './tinyfont';

/* ============================================================
   SETTINGS
   Sound and music volume, damage numbers, smoothing and the frame rate, saved in
   localStorage (apart from the progress save, so a reset keeps
   them). The window opens from the main menu's SETTINGS row and
   from the Esc menu; its KEYS row opens the rebinding window
   (see keys.ts). In a run the Esc page also offers a TITLE row,
   which asks before handing the run back to the title screen
   (#1260, see menu.ts's goTitle). Up/Down picks a row,
   Left/Right (or Z) changes it, and Esc closes. State and input
   only; see settingsdraw.ts.
   ============================================================ */

/** The FRAME RATE setting's draw modes (see loop.ts). */
export type FrameRate = '30' | '60' | 'unlimited';
export const FRAME_RATES: readonly FrameRate[] = ['30', '60', 'unlimited'];

export interface Settings {
  /** Effects volume, 0 (muted) to VOLUME_MAX. */
  sound: number;
  /** Music volume, 0 (muted) to VOLUME_MAX. */
  music: number;
  /** Show damage numbers over enemies (and you). */
  dmgNums: boolean;
  /** OFF is crisp pixels; LOW upscales the frame 2x before bilinear-filtering
   *  it, HIGH bilinear-filters the 240×180 frame as it is (see viewsize.ts). */
  smoothing: Smoothing;
  /** FRAME RATE: how the fixed 30 Hz world is drawn — 30 (each step as
   *  it is), 60 or UNLIMITED (blended between steps; see loop.ts). */
  frameRate: FrameRate;
}

export const VOLUME_MAX = 10;
export const DEFAULT_SETTINGS: Settings = { sound: 8, music: 6, dmgNums: true, smoothing: DEFAULT_SMOOTHING, frameRate: 'unlimited' };
const STORE = SETTINGS_KEY;

/** Validate stored settings: anything missing or malformed falls back to the default. */
export function cleanSettings(v: unknown): Settings {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<Record<keyof Settings, unknown>>;
  const vol = (v: unknown, def: number): number => {
    const n = Math.floor(Number(v));
    return Number.isFinite(n) ? Math.max(0, Math.min(VOLUME_MAX, n)) : def;
  };
  return {
    sound: vol(o.sound, DEFAULT_SETTINGS.sound),
    music: vol(o.music, DEFAULT_SETTINGS.music),
    dmgNums: typeof o.dmgNums === 'boolean' ? o.dmgNums : DEFAULT_SETTINGS.dmgNums,
    smoothing: toSmoothing(o.smoothing),
    frameRate: FRAME_RATES.find((r) => r === o.frameRate) ?? DEFAULT_SETTINGS.frameRate,
  };
}

const load = (): Settings => {
  try { return cleanSettings(JSON.parse(localStorage.getItem(STORE) ?? 'null')); } catch { return { ...DEFAULT_SETTINGS }; }
};
export const settings: Settings = load();

export function saveSettings(): void {
  try { localStorage.setItem(STORE, JSON.stringify(settings)); } catch { /* no storage */ }
}

/* ---------------- the window ---------------- */
export type SettingRow = 'sound' | 'music' | 'dmgNums' | 'smoothing' | 'frameRate' | 'keys' | 'title';
export const SETTING_ROWS: SettingRow[] = ['sound', 'music', 'dmgNums', 'smoothing', 'frameRate', 'keys'];
export const SETTING_NAMES: Record<SettingRow, string> = {
  sound: 'SOUND', music: 'MUSIC', keys: 'KEYS', dmgNums: 'DAMAGE NUMBERS', smoothing: 'FILTERING', frameRate: 'FRAME RATE', title: 'TITLE',
};

/** The rows on offer right now: the settings everywhere, plus TITLE on the
 *  Esc menu's settings page in a run (#1260) — the title's own window needs
 *  no way back to the title it is already on. */
export const settingRows = (): SettingRow[] =>
  game.pause?.page === 'settings' ? [...SETTING_ROWS, 'title'] : SETTING_ROWS;

/** A row with no value to step: it acts instead (opens the key editor, or
 *  asks to go to the title), so Left/Right are free and a tap acts on it. */
const acts = (row: SettingRow): boolean => row === 'keys' || row === 'title';

export const settingsUi = { open: false, sel: 0 };
export function openSettings(): void { settingsUi.open = true; settingsUi.sel = 0; closeKeys(); }

/** The value `d` steps along a looping list of choices. */
function cycle<T>(list: readonly T[], now: T, d: number): T {
  const n = list.length;
  return list[(list.indexOf(now) + d + n) % n];
}

/** Change a row's value: d = -1 / +1 (toggles flip either way). */
export function stepSetting(row: SettingRow, d: number): void {
  if (row === 'sound' || row === 'music') settings[row] = Math.max(0, Math.min(VOLUME_MAX, settings[row] + d));
  else if (row === 'dmgNums') settings.dmgNums = !settings.dmgNums;
  else if (row === 'frameRate') settings.frameRate = cycle(FRAME_RATES, settings.frameRate, d); // 30 -> 60 -> UNLIMITED -> 30
  else if (row === 'smoothing') {
    settings.smoothing = cycle(SMOOTHING_LEVELS, settings.smoothing, d); // OFF -> LOW -> HIGH -> OFF
    applySmoothing(settings.smoothing); // and resizes the canvas for it
  }
  else return;
  saveSettings();
}

/** Is the selected row one without a value (KEYS or TITLE), so Left / Right are free? */
export function arrowsFree(): boolean {
  return !keysUi.open && acts(settingRows()[settingsUi.sel]);
}

/** A navigation key: up, down, left, right, enter, escape. */
export function settingsKey(k: string): void {
  if (keysUi.open) { keysKey(k); return; }
  const rows = settingRows(), n = rows.length, row = rows[settingsUi.sel];
  if (k === 'enter' && row === 'keys') { openKeys(); sfx.confirm(); return; }
  if (k === 'enter' && row === 'title') { openConfirm('GO TO TITLE?', goTitle); sfx.confirm(); return; }
  if (k === 'up') { settingsUi.sel = (settingsUi.sel + n - 1) % n; sfx.nav(); }
  else if (k === 'down') { settingsUi.sel = (settingsUi.sel + 1) % n; sfx.nav(); }
  else if ((k === 'left' || k === 'right') && !arrowsFree()) { stepSetting(row, k === 'left' ? -1 : 1); sfx.nav(); }
  else if (k === 'enter') { stepSetting(row, 1); sfx.nav(); }
  else if (k === 'escape') { settingsUi.open = false; sfx.cancel(); }
}

/* layout (screen space), shared with the drawing and the tap hit-test */
export const SET_W = 176, SET_ROW = 14, SET_TOP = 24;
export const setH = (): number => SET_TOP + settingRows().length * SET_ROW + 14;
export const settingsBox = (w: number, h: number): { x: number; y: number } =>
  ({ x: Math.round((w - SET_W) / 2), y: Math.round((h - setH()) / 2) });

/** Where the '<' / '>' buttons around a value sit, as offsets from R (9 px
 *  inside the box's right edge): '<' is drawn left-aligned at R − 66, '>'
 *  right-aligned at R. drawSettings and the tap hit-test share these. */
export const SET_ARROW_L = 66, SET_ARROW_R = 0;

/** Which of a row's drawn '<' / '>' buttons a tap lands on (null when it
 *  lands elsewhere on the row): the glyph plus 1 px of slack each side. */
export function settingArrowAt(x: number, y: number, b: { x: number; y: number }, row: number): 'left' | 'right' | null {
  const R = b.x + SET_W - 9, y0 = b.y + SET_TOP + row * SET_ROW;
  if (y < y0 - 1 || y > y0 + TINY_H) return null;
  if (x >= R - SET_ARROW_L - 1 && x <= R - SET_ARROW_L + tinyWidth('<')) return 'left';
  if (x >= R - SET_ARROW_R - tinyWidth('>') - 1 && x <= R - SET_ARROW_R) return 'right';
  return null;
}

/** A tap (view coords): a value row's drawn '<' / '>' buttons step the value
 *  as the keys do, else the row's left half steps back and its right half
 *  forward; tapping outside the window closes it. The rows' keys go to
 *  `key` (the Esc menu's settings page passes its own, see pausemenu.ts). */
export function settingsTap(x: number, y: number, w: number, h: number, key: (k: string) => void = settingsKey): void {
  if (keysUi.open) { keysTap(x, y, w, h); return; }
  const rows = settingRows();
  const b = settingsBox(w, h);
  if (x < b.x || x >= b.x + SET_W || y < b.y || y >= b.y + setH()) { settingsUi.open = false; sfx.cancel(); return; }
  const i = Math.floor((y - b.y - SET_TOP + 3) / SET_ROW);
  if (i < 0 || i >= rows.length) return;
  settingsUi.sel = i;
  const arrow = acts(rows[i]) ? null : settingArrowAt(x, y, b, i);
  key(arrow ?? (acts(rows[i]) ? 'enter' : x - b.x < SET_W / 2 ? 'left' : 'right'));
}

import { closeKeys, keysKey, keysTap, keysUi, openKeys } from './keys';
import { applySmoothing } from './canvas';
import { DEFAULT_SMOOTHING, SETTINGS_KEY, SMOOTHING_LEVELS, toSmoothing, type Smoothing } from './viewsize';

/* ============================================================
   SETTINGS
   Sound and music volume, damage numbers, smoothing and the frame rate, saved in
   localStorage (apart from the progress save, so a reset keeps
   them). The window opens from the main menu's SETTINGS row and
   from the Esc menu; its KEYS row opens the rebinding window
   (see keys.ts). Up/Down picks a row, Left/Right (or Z)
   changes it, and Esc closes. State and input only; see
   settingsdraw.ts.
   ============================================================ */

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
  /** FRAME RATE: false steps the world at a fixed 30 Hz (drawn blended
   *  every frame), true steps it once per frame, uncapped (see loop.ts). */
  uncapped: boolean;
}

export const VOLUME_MAX = 10;
export const DEFAULT_SETTINGS: Settings = { sound: 8, music: 6, dmgNums: true, smoothing: DEFAULT_SMOOTHING, uncapped: false };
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
    uncapped: typeof o.uncapped === 'boolean' ? o.uncapped : DEFAULT_SETTINGS.uncapped,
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
export type SettingRow = 'sound' | 'music' | 'dmgNums' | 'smoothing' | 'frameRate' | 'keys';
export const SETTING_ROWS: SettingRow[] = ['sound', 'music', 'dmgNums', 'smoothing', 'frameRate', 'keys'];
export const SETTING_NAMES: Record<SettingRow, string> = {
  sound: 'SOUND', music: 'MUSIC', keys: 'KEYS', dmgNums: 'DAMAGE NUMBERS', smoothing: 'SMOOTHING', frameRate: 'FRAME RATE',
};

export const settingsUi = { open: false, sel: 0 };
export function openSettings(): void { settingsUi.open = true; settingsUi.sel = 0; closeKeys(); }

/** Change a row's value: d = -1 / +1 (toggles flip either way). */
export function stepSetting(row: SettingRow, d: number): void {
  if (row === 'sound' || row === 'music') settings[row] = Math.max(0, Math.min(VOLUME_MAX, settings[row] + d));
  else if (row === 'dmgNums') settings.dmgNums = !settings.dmgNums;
  else if (row === 'frameRate') settings.uncapped = !settings.uncapped;
  else if (row === 'smoothing') {
    const n = SMOOTHING_LEVELS.length; // OFF -> LOW -> HIGH -> OFF
    settings.smoothing = SMOOTHING_LEVELS[(SMOOTHING_LEVELS.indexOf(settings.smoothing) + d + n) % n];
    applySmoothing(settings.smoothing); // and resizes the canvas for it
  }
  else return;
  saveSettings();
}

/** Is the selected row one without a value (KEYS), so Left / Right are free? */
export function arrowsFree(): boolean {
  return !keysUi.open && SETTING_ROWS[settingsUi.sel] === 'keys';
}

/** A navigation key: up, down, left, right, enter, escape. */
export function settingsKey(k: string): void {
  if (keysUi.open) { keysKey(k); return; }
  const n = SETTING_ROWS.length, row = SETTING_ROWS[settingsUi.sel];
  if (k === 'enter' && row === 'keys') { openKeys(); return; }
  if (k === 'up') settingsUi.sel = (settingsUi.sel + n - 1) % n;
  else if (k === 'down') settingsUi.sel = (settingsUi.sel + 1) % n;
  else if ((k === 'left' || k === 'right') && !arrowsFree()) stepSetting(row, k === 'left' ? -1 : 1);
  else if (k === 'enter') stepSetting(row, 1);
  else if (k === 'escape') settingsUi.open = false;
}

/* layout (screen space), shared with the drawing and the tap hit-test */
export const SET_W = 176, SET_ROW = 14, SET_TOP = 24;
export const setH = (): number => SET_TOP + SETTING_ROWS.length * SET_ROW + 14;
export const settingsBox = (w: number, h: number): { x: number; y: number } =>
  ({ x: Math.round((w - SET_W) / 2), y: Math.round((h - setH()) / 2) });

/** A tap (view coords): a row's left half steps back, its right half forward;
 *  tapping outside the window closes it. The rows' keys go to
 *  `key` (the Esc menu's settings page passes its own, see pausemenu.ts). */
export function settingsTap(x: number, y: number, w: number, h: number, key: (k: string) => void = settingsKey): void {
  if (keysUi.open) { keysTap(x, y, w, h); return; }
  const b = settingsBox(w, h);
  if (x < b.x || x >= b.x + SET_W || y < b.y || y >= b.y + setH()) { settingsUi.open = false; return; }
  const i = Math.floor((y - b.y - SET_TOP + 3) / SET_ROW);
  if (i < 0 || i >= SETTING_ROWS.length) return;
  settingsUi.sel = i;
  key(SETTING_ROWS[i] === 'keys' ? 'enter' : x - b.x < SET_W / 2 ? 'left' : 'right');
}

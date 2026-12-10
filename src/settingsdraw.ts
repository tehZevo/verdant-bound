import { ctx } from './canvas';
import { tinyText } from './tinyfont';
import { ACTIONS, keyName } from './input';
import { KEYS_ROW, KEYS_SHOWN, KEYS_TOP, KEYS_W, KEY_ROWS, keysBox, keysH, keysScroll, keysUi } from './keys';
import { SET_ARROW_L, SET_ARROW_R, SET_ROW, SET_TOP, SET_W, setH, settingRows, SETTING_NAMES, settings, settingsBox, settingsUi, VOLUME_MAX, type SettingRow } from './settings';
import { SMOOTHING_NAMES } from './viewsize';

const GOLD = '#ffd166', HI = '#eaf2ff', DIM = '#8ea3c2';

/** What a row shows on its right. */
export function settingValue(row: SettingRow): string {
  if (row === 'sound' || row === 'music') return settings[row] ? `${settings[row]}/${VOLUME_MAX}` : 'OFF';
  if (row === 'dmgNums') return settings.dmgNums ? 'ON' : 'OFF';
  if (row === 'smoothing') return SMOOTHING_NAMES[settings.smoothing];
  if (row === 'frameRate') return settings.frameRate.toUpperCase();
  return '';
}

/** The settings window (screen space, over a dimmed view; or as a page of
 *  the Esc menu, `paged`, whose screen is already its own). */
export function drawSettings(w: number, h: number, paged = false): void {
  const b = settingsBox(w, h), H = setH();
  if (!paged) { ctx.fillStyle = '#050a14c8'; ctx.fillRect(0, 0, w, h); }
  ctx.fillStyle = '#101a2e'; ctx.fillRect(b.x, b.y, SET_W, H);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.strokeRect(b.x + 0.5, b.y + 0.5, SET_W - 1, H - 1);
  tinyText(ctx, 'SETTINGS', b.x + SET_W / 2, b.y + 6, GOLD, 'center');
  settingRows().forEach((row, i) => {
    const y = b.y + SET_TOP + i * SET_ROW, sel = settingsUi.sel === i;
    if (sel) { ctx.strokeStyle = GOLD; ctx.strokeRect(b.x + 4.5, y - 3.5, SET_W - 9, 13); }
    if (row === 'keys') { tinyText(ctx, 'KEYS', b.x + 9, y, DIM, 'left'); tinyText(ctx, 'EDIT', b.x + SET_W - 9, y, sel ? GOLD : HI, 'right'); return; }
    if (row === 'title') { tinyText(ctx, 'TITLE', b.x + 9, y, DIM, 'left'); tinyText(ctx, 'GO', b.x + SET_W - 9, y, sel ? GOLD : HI, 'right'); return; }
    tinyText(ctx, SETTING_NAMES[row], b.x + 9, y, DIM, 'left');
    // the arrows bracket a slot wide enough for the longest value (UNLIMITED)
    const R = b.x + SET_W - 9;
    tinyText(ctx, '<', R - SET_ARROW_L, y, sel ? GOLD : DIM, 'left');
    tinyText(ctx, '>', R - SET_ARROW_R, y, sel ? GOLD : DIM, 'right');
    tinyText(ctx, settingValue(row), R - 33, y, HI, 'center');
  });
  tinyText(ctx, 'ESC DONE', b.x + SET_W / 2, b.y + H - 11, DIM, 'center');
  if (keysUi.open) drawKeys(w, h);
}

/** The key rebinding window, over the settings. */
function drawKeys(w: number, h: number): void {
  const b = keysBox(w, h), H = keysH();
  ctx.fillStyle = '#050a14c8'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#101a2e'; ctx.fillRect(b.x, b.y, KEYS_W, H);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.strokeRect(b.x + 0.5, b.y + 0.5, KEYS_W - 1, H - 1);
  tinyText(ctx, 'KEYS', b.x + KEYS_W / 2, b.y + 5, GOLD, 'center');
  const blink = Math.floor(performance.now() / 400) % 2 === 0;
  const top = keysScroll();
  for (let vi = 0; vi < KEYS_SHOWN; vi++) {
    const i = top + vi, y = b.y + KEYS_TOP + vi * KEYS_ROW, sel = keysUi.sel === i;
    if (sel) { ctx.strokeStyle = GOLD; ctx.strokeRect(b.x + 4.5, y - 2.5, KEYS_W - 9, KEYS_ROW); }
    const a = ACTIONS[i];
    if (!a) { tinyText(ctx, i === ACTIONS.length ? 'RESET TO DEFAULT' : 'DONE', b.x + KEYS_W / 2, y, sel ? GOLD : HI, 'center'); continue; }
    tinyText(ctx, a.name, b.x + 9, y, DIM, 'left');
    const v = sel && keysUi.waiting ? (blink ? '?' : ' ') : keyName(a.id);
    tinyText(ctx, v, b.x + KEYS_W - 9, y, sel && keysUi.waiting ? GOLD : HI, 'right');
  }
  // little arrows show there are more rows above / below the list
  ctx.fillStyle = DIM;
  if (top > 0) for (let k = 0; k < 3; k++) ctx.fillRect(b.x + KEYS_W - 7 - k, b.y + KEYS_TOP - 4 - k, 2 * k + 1, 1);
  if (top + KEYS_SHOWN < KEY_ROWS) for (let k = 0; k < 3; k++) ctx.fillRect(b.x + KEYS_W - 7 - k, b.y + KEYS_TOP + KEYS_SHOWN * KEYS_ROW - 3 + k, 2 * k + 1, 1);
  const foot = keysUi.waiting ? 'PRESS A KEY' : keysUi.note;
  tinyText(ctx, foot, b.x + KEYS_W / 2, b.y + H - 11, GOLD, 'center');
}

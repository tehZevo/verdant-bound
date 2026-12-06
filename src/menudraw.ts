import { ctx } from './canvas';
import { game, player } from './state';
import { text } from './font';
import { autoChannel, disabled, items, lookLocked, menu, MENU_ROW, MENU_TOP, MENU_W, MENU_X, type ItemId } from './menu';
import { CODE_LEN, lobbyCounts, MAX_PER_CHANNEL, net } from './net';
import { hasSave } from './save';
import { placeKey, placeName } from './world';
import { ARCHER_W } from './archer';
import { drawLayered, LAYER_PAD } from './layered';
import { myLook } from './look';
import { stylist } from './stylist';
import { drawStylist } from './stylistdraw';
import { settingsUi } from './settings';
import { drawSettings } from './settingsdraw';
import { achUi } from './achievements';
import { drawAchievements } from './achdraw';

/* The main menu, drawn on the canvas over the frozen world. */

const GOLD = '#ffd166', HI = '#eaf2ff', DIM = '#8ea3c2', TEAL = '#4fd8c4', RED = '#e07a8a';
/** The title's green, matching the loading screen (see boot.ts). */
const GREEN = '#7ac04a';

const HINT: Record<ItemId, string> = {
  play: 'PLAY ON THE PUBLIC CHANNELS',
  mode: '< > OR Z: PLAY ONLINE OR ALONE',
  channel: '< > PICK A CHANNEL   Z PLAY',
  code: 'TYPE A CODE   ENTER JOINS',
  create: 'MAKE A CODE FOR FRIENDS',
  name: 'Z TO RENAME   ENTER SAVES',
  look: 'HAIR, SKIN AND OUTFIT',
  settings: 'SOUND, DAMAGE NUMBERS, KEYS',
  awards: 'MILESTONES AND THEIR REWARDS',
  reset: 'ERASE YOUR SAVE: LV 1 AGAIN',
};

export function drawMenu(): void {
  const { w, h } = game.view;
  ctx.fillStyle = '#070c16c8'; ctx.fillRect(0, 0, w, h);
  text(ctx, 'VERDANT BOUND', w / 2, 10, 2, GREEN, 'center');
  // without multiplayer (no WebCrypto on this page) say so up front; a
  // chosen solo session (#1242) says so too
  if (net.offline) text(ctx, 'LOCAL ONLY - NO MULTIPLAYER', w / 2, 28, 1, '#ff9f6b', 'center');
  else if (net.solo) text(ctx, 'SOLO SESSION - NO MULTIPLAYER', w / 2, 28, 1, '#ff9f6b', 'center');
  else text(ctx, 'EUREKALAND', w / 2, 28, 1, DIM, 'center');
  text(ctx, hasSave() ? `LV ${player.level} · ${placeName(menu.place).toUpperCase()}` : 'A NEW ADVENTURE', w / 2, 38, 1, HI, 'center');

  const blink = Math.floor(performance.now() / 400) % 2 === 0;
  const counts = lobbyCounts(placeKey(menu.place));
  items().forEach((it, i) => {
    const y = MENU_TOP + i * MENU_ROW, sel = menu.sel === i;
    if (sel) {
      ctx.fillStyle = '#16223a'; ctx.fillRect(MENU_X, y - 2, MENU_W, MENU_ROW);
      ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.strokeRect(MENU_X + 0.5, y - 1.5, MENU_W - 1, MENU_ROW - 1);
    }
    const L = MENU_X + 5, R = MENU_X + MENU_W - 5;
    // the caret blinks between '_' and a space of the same width, so the
    // right-aligned text beside it never shifts
    const caret = (on: boolean): string => (on ? (blink ? '_' : ' ') : '');
    if (disabled(it)) ctx.globalAlpha = 0.35;
    switch (it) {
      case 'play':
        text(ctx, 'PLAY', w / 2, y, 1, GOLD, 'center');
        break;
      case 'mode': {
        // the session's online/offline choice (#1242), per session only
        text(ctx, 'MODE', L, y, 1, DIM, 'left');
        text(ctx, net.solo ? '< OFFLINE >' : '< ONLINE >', R, y, 1, net.solo ? DIM : HI, 'right');
        break;
      }
      case 'channel': {
        const c = menu.channel || autoChannel(counts);
        const n = counts.get(c) ?? 0;
        const label = menu.channel ? `CH ${c}` : `AUTO: CH ${c}`;
        text(ctx, 'CHANNEL', L, y, 1, DIM, 'left');
        if (net.offline) text(ctx, 'LOCAL ONLY', R, y, 1, DIM, 'right');
        else if (net.solo) text(ctx, 'OFFLINE', R, y, 1, DIM, 'right');
        else text(ctx, `< ${label} ${n}/${MAX_PER_CHANNEL} >`, R, y, 1, HI, 'right');
        break;
      }
      case 'code': {
        const editing = menu.edit === 'code';
        text(ctx, 'PRIVATE CODE', L, y, 1, DIM, 'left');
        const shown = menu.code || (editing ? '' : '-'.repeat(CODE_LEN));
        text(ctx, shown + caret(editing), R, y, 1, editing ? GOLD : TEAL, 'right');
        break;
      }
      case 'create':
        text(ctx, 'NEW PRIVATE CODE', w / 2, y, 1, HI, 'center');
        break;
      case 'name': {
        const editing = menu.edit === 'name';
        text(ctx, 'NAME', L, y, 1, DIM, 'left');
        text(ctx, menu.name + caret(editing), R, y, 1, editing ? GOLD : HI, 'right');
        break;
      }
      case 'look': {
        text(ctx, 'LOOK', L, y, 1, DIM, 'left');
        // a small you on the right of the row: the head, cut off under the eyes
        const img = drawLayered(myLook(), 0).img, sh = LAYER_PAD + 13;
        ctx.drawImage(img, 0, 0, img.width, sh, R - ARCHER_W - 2 - LAYER_PAD, y - 4 - LAYER_PAD, img.width, sh);
        text(ctx, lookLocked() ? 'SEE A STYLIST' : 'EDIT', R - ARCHER_W - 4, y, 1, HI, 'right');
        break;
      }
      case 'settings':
        text(ctx, 'SETTINGS', w / 2, y, 1, HI, 'center');
        break;
      case 'awards':
        text(ctx, 'ACHIEVEMENTS', w / 2, y, 1, HI, 'center');
        break;
      case 'reset':
        text(ctx, menu.confirmReset ? 'SURE? Z AGAIN TO ERASE' : 'RESET PROGRESS', w / 2, y, 1, RED, 'center');
        break;
    }
    ctx.globalAlpha = 1;
  });
  const note = menu.note || HINT[items()[menu.sel]];
  text(ctx, note, w / 2, h - 22, 1, menu.note ? GOLD : DIM, 'center');
  text(ctx, 'ARROWS MOVE   Z OR ENTER SELECT', w / 2, h - 11, 1, '#5d708f', 'center');
  // the build's version, bottom-right (baked in from package.json)
  text(ctx, `v${__APP_VERSION__}`, w - 2, h - 11, 1, '#5d708f', 'right');
  if (stylist.open) drawStylist(w, h);
  if (settingsUi.open) drawSettings(w, h);
  if (achUi.open) drawAchievements(w, h);
}

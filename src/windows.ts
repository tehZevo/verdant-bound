import { game, gotoPlace, player } from './state';
import { confirmed, pressed, repeated } from './input';
import { sfx } from './audio';
import { achKey, achUi, wearSelected } from './achievements';
import { shop, shopInput, trainer, trainerInput } from './economy';
import { petShop, petShopInput } from './pets';
import { chairShop, chairShopInput } from './chairs';
import { smith, smithInput } from './blacksmith';
import { dev, devStops } from './dev';
import { stylist, stylistKey } from './stylist';
import { board, boardInput } from './quests';
import { confirmInput, confirmUi } from './confirm';
import { warpInput, warpUi } from './warp';
import { deathInput, deathUi } from './deathui';
import { settingsKey, settingsUi } from './settings';
import { keysUi } from './keys';
import { helpKey } from './linkhelp';
import { openSkillEditor, skillEditor, skillEditorInput } from './skilleditor';
import { skillScreenKey } from './skillscreen';
import { applyPicked } from './upgrades';
import { closePage, menuInput, move, openMenu, openPause, pageSettingsKey, railInput, spendRow } from './pausemenu';
import type { PauseMenu } from './types';

/**
 * In-game windows that hold the world still while open: the shop, trainer, pet keeper, chair merchant, blacksmith,
 * stylist, quest board, settings and achievements (from the title menu), the
 * dev menu and the Esc menu (its pages: stats, skills, settings, awards, help).
 * Returns true when one took this frame's input (the world doesn't step).
 */
export function windowInput(dt: number): boolean {
  // the confirm dialog stacks on top of an open NPC window (the sage's
  // ADVANCE asks before the menu closes)
  if (confirmUi.open) { confirmInput(); return true; }
  if (warpUi.open) { warpInput(); return true; }
  if (shop.open) { shopInput(dt); return true; }
  if (trainer.open) { trainerInput(); return true; }
  if (petShop.open) { petShopInput(dt); return true; }
  if (chairShop.open) { chairShopInput(); return true; }
  if (smith.open) { smithInput(dt); return true; }
  if (stylist.open) { stylistInput(); return true; }
  if (board.open) { boardInput(); return true; }
  if (deathUi.open) { deathInput(); return true; }
  // the settings window (from the title menu)
  if (settingsUi.open) { settingsInput(); return true; }
  if (achUi.open) { achInput(); return true; }
  // dev menu (?dev only): ` opens it; it freezes the game like the pause menu
  if (dev.on && pressed('`')) dev.open = !dev.open;
  if (dev.open) { devInput(dt); return true; }
  // the skill timing & link editor (?dev only): T opens it over the frozen game
  if (dev.on && pressed('t')) { openSkillEditor(); return true; }
  if (skillEditor.open) { skillEditorInput(dt); return true; }
  // the Esc menu (#1537): Esc opens the rail, and closes in steps — an open
  // item menu peels off first, then the floating page back to the rail, then
  // the rail resumes the world (the key editor on the settings page takes its
  // own Esc). Mid-air it's unavailable: only the ground, a ladder, or a rope
  // let you stop to look.
  if (game.pause?.page === 'settings' && keysUi.open) { pageSettingsInput(); return true; }
  if (pressed('escape')) {
    const m = game.pause;
    if (m?.page === 'inventory' && m.menu) { m.menu = null; sfx.cancel(); return true; }
    if (m?.page) closePage();
    else if (m) { game.pause = null; sfx.cancel(); }
    else if (player.onGround || player.climb) openPause();
    return true;
  }
  if (game.pause) { pauseInput(game.pause, dt); return true; }
  return false;
}

/** True while any of those windows is open (so Enter belongs to it, not the chat line). */
export function windowOpen(): boolean {
  return shop.open || trainer.open || petShop.open || chairShop.open || smith.open || stylist.open || board.open || confirmUi.open
    || warpUi.open || deathUi.open || settingsUi.open || achUi.open || dev.open || skillEditor.open || !!game.pause;
}


/** The stylist's window in town: the same keys as from the menu (X closes too). */
function stylistInput(): void {
  for (const k of ['up', 'down', 'left', 'right', 'escape'] as const) if (pressed(k)) stylistKey(k);
  if (confirmed()) stylistKey('enter');
  if (pressed('pick-up')) stylistKey('escape');
}

/** The settings window's keys (X closes too, like the other windows). */
function settingsInput(): void {
  for (const k of ['up', 'down', 'left', 'right', 'escape'] as const) if (pressed(k)) settingsKey(k);
  if (confirmed()) settingsKey('enter');
  if (pressed('pick-up')) settingsKey('escape');
}

/** The achievements list: Up/Down scrolls, Z wears the selected award's title
 *  (closing the list on one not completed), Esc / X closes. */
function achInput(): void {
  for (const k of ['up', 'down', 'escape'] as const) if (pressed(k)) achKey(k);
  if (confirmed()) achKey('enter');
  if (pressed('pick-up')) achKey('escape');
}

/** Dev menu: Up/Down picks a stop, Z/Enter warps there, Esc or ` closes. */
export function devInput(dt: number): void {
  const n = devStops().length;
  if (repeated('up', dt)) dev.sel = (dev.sel + n - 1) % n;
  if (repeated('down', dt)) dev.sel = (dev.sel + 1) % n;
  if (pressed('escape')) dev.open = false;
  if (confirmed()) { dev.open = false; gotoPlace(devStops()[dev.sel].place); }
}

/** The settings page's key editor, which takes its own arrows and Esc. */
function pageSettingsInput(): void {
  for (const k of ['up', 'down', 'left', 'right', 'escape'] as const) if (pressed(k)) pageSettingsKey(k);
  if (confirmed()) pageSettingsKey('enter');
}

/** The Esc menu: on the rail, Up/Down pick an entry and Z opens it; on a
 *  page, Up/Down move the cursor and climb the page's stack (see nav.ts),
 *  Left/Right switch tabs, Z acts. */
function pauseInput(m: PauseMenu, dt: number): void {
  // the rail takes the keys while no page is open
  if (!m.page) { railInput(m, dt); return; }
  // an open item menu takes the keys before the page does
  if (m.page === 'inventory' && m.menu) { menuInput(m); return; }
  // In the bag, Left/Right walk the row on hold-repeat like Up/Down; on the
  // other pages they switch tabs on a single press
  const bag = m.page === 'inventory';
  if (repeated('up', dt)) move(m, 'up');
  else if (repeated('down', dt)) move(m, 'down');
  else if (bag ? repeated('left', dt) : pressed('left')) move(m, 'left');
  else if (bag ? repeated('right', dt) : pressed('right')) move(m, 'right');
  // Z acts on the row (the stats page's one key, see #848)
  const go = confirmed();
  if (m.page === 'stats') { if (go) spendRow(m); }
  else if (m.page === 'inventory') { if (go) openMenu(m); }
  else if (m.page === 'upgrade') { if (go) applyPicked(m); }
  else if (m.page === 'skills') { if (go) skillScreenKey('enter'); }
  else if (m.page === 'settings') { if (go) pageSettingsKey('enter'); }
  else if (m.page === 'help') { if (go) helpKey('enter'); }
  // the awards page: Z on a completed award wears or takes off its title (#1588)
  else if (m.page === 'awards') { if (go && m.layer === 0) wearSelected(); }
}

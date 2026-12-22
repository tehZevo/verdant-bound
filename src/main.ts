// storage.ts moves the renamed keys' values (#858); imported first so the move
// happens before any module reads a key
import './storage';
import { keepAliveWhileHidden } from './background';
import { bannerMsg, game, gainExp, gotoPlace, player } from './state';
import { feedMsg } from './feed';
import { START } from './world';
import { bindMusicUnlock, loadMusic, playMusic } from './music';
import { trackFor } from './musicmap';
import { bossAlive } from './boss';
import { bootReady, isBooted } from './loading';
import { skillStats, spendSp } from './progress';
import { advance, blend, drawDue, MAX_DT } from './loop';
import { countFrame } from './fps';
import { drawBlended } from './interp';
import { render, resize } from './render';
import { bindMenuClicks } from './pausemenu';
import { applySmoothing, cv } from './canvas';
import { settings } from './settings';
import { buildTouch } from './touch';
import * as net from './net';
import * as boost from './boost';
import { initMenu, menu } from './menu';
import { inventory } from './inventory';
import { pet } from './pets';
import { shop } from './economy';
import { bindMenu } from './menudom';
import { bindChat } from './chatdom';
import { loadFxSheets } from './fxsheets';
import { loadMobSheets } from './sprites';
import { loadDeathSheets } from './deathsheet';
import { loadTileSheets } from './tilebake';
import { loadArtSheets } from './artsheets';
import { TILESETS } from './tileset';
import { loadLayout } from './input';
import { hasSave, load, save, startRun, tickSave } from './save';
const { sync } = net;

declare global {
  interface Window {
    game: typeof game
    player: typeof player
    shop: typeof shop
    inventory: typeof inventory
    pet: typeof pet
    archer: { gainExp: typeof gainExp; spendSp: typeof spendSp; skillStats: typeof skillStats; gotoPlace: typeof gotoPlace; net: typeof net; boost: typeof boost; netStatus: typeof net.netStatus; feedMsg: typeof feedMsg }
  }
}
/** Handy for console poking and automated checks. */
window.game = game;
window.player = player;
window.shop = shop;
window.inventory = inventory;
window.pet = pet;
window.archer = { gainExp, spendSp, skillStats, gotoPlace, net, boost, netStatus: net.netStatus, feedMsg };

// Dev hotkey: '=' warps to Banneret Keep's gate square.
addEventListener('keydown', (e) => {
  if (e.key !== '=' || e.repeat || menu.open || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  gotoPlace({ town: 'banneret' });
});

/** The 60 FRAME RATE's draw clock (see loop.ts's drawDue). */
const drawGate = { acc: 0 };

/** One display frame: advance the world on the fixed step (see loop.ts for
 *  the stepping and input contract), then draw. */
function frame(now: number): void {
  const real = (now - game.last) / 1000, dt = Math.min(MAX_DT, real);
  game.last = now;
  // the world stays frozen behind the main menu
  const steps = advance(game, dt, menu.open);
  if (!menu.open) tickSave(dt); // autosave every few seconds while playing
  sync(); // publish our position to the current channel (once started)
  playMusic(trackFor({ place: game.floor.place, title: menu.open, boss: !!bossAlive() })); // see musicmap.ts
  // draw at the FRAME RATE setting's rate, the world blended between its last
  // two steps or not (once the loading screen has handed the canvas over)
  const draw = isBooted() && drawDue(drawGate, dt, steps, menu.open, settings.frameRate);
  if (draw) drawBlended(blend(game, menu.open, settings.frameRate), render);
  countFrame(real, draw); // the dev FPS counter
  requestAnimationFrame(frame);
}

buildTouch();
bindMenuClicks(cv);
resize();
applySmoothing(settings.smoothing); // the stored crisp-or-smooth look, before the first frame
gotoPlace(START);
addEventListener('resize', resize);
// saved progress loads at boot (the HUD behind the menu shows it); the floor resumes on Play
const fresh = !hasSave();
const resumePlace = load();
if (fresh) startRun(); // a new run: achievement bonuses (coins, potions, SP)
// save when the tab is hidden or closed (mobile browsers may never fire unload)
addEventListener('visibilitychange', () => { if (document.hidden && !menu.open) save(); });
addEventListener('pagehide', () => { if (!menu.open) save(); });

initMenu(() => {
  // generate the saved floor from the chosen instance's seed, then go online.
  // Re-read the save rather than the boot's copy: the TITLE row (#1260) hands
  // a run back to the menu, and Play from there must resume where it saved.
  // Started first: the floor is built with the hour its room will have (see enterHour)
  net.net.started = true;
  gotoPlace(load());
  save(); // your character now exists: the look locks (town stylists change it from here)
  bannerMsg('Verdant Bound', 'Arrow keys to move, C to jump, Z to attack');
}, resumePlace);
bindMenu(cv);
bindChat(cv);
void loadLayout(); // key labels follow the keyboard layout
// the lobby only shares channel head-counts, so the menu can show them
net.joinLobby();
loadFxSheets(); // skill effects, baked to PNG (see fxsheets.ts)
loadMobSheets(); // enemies, likewise (see sprites.ts)
loadDeathSheets(); // and their deaths (see deathsheet.ts)
loadTileSheets(Object.values(TILESETS)); // and tilesets (see tilebake.ts)
loadArtSheets(); // and the scenery: props, town decor, backdrops (see artsheets.ts)
loadMusic(); // and the music, decoded in the background (see loading.ts)
bootReady(); // the loading screen goes once they're all in (see loading.ts)
// a background tab has no frames: keep publishing our (still) position anyway
keepAliveWhileHidden(sync);
bindMusicUnlock();
requestAnimationFrame(frame);

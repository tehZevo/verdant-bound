import { WORLD } from './config';
import { BASE_H, BASE_W } from './viewsize';
import { corpses } from './deaths';
import { applySmoothing, ctx, present, surfaceSmooth } from './canvas';
import { cameraPixel, game, playerNudgeX } from './state';
import { drawDecorGlow, drawDecorLive, drawTopsLive, floorLayers } from './floorlayer';
import { cyclones, quakes } from './boss';
import { mobShots, sporeClouds } from './mobattack';
import { DAY_NIGHT_ON, drawDayNight } from './daynight';
import { drawHUD } from './hud';
import { drawChest, drawCoins, drawGearDrops, drawNpcLabels, drawNpcs } from './economydraw';
import { drawPet } from './petdraw';
import { settings } from './settings';
import { drawBackground, drawPortal, drawPortalLabel, tileset } from './drawworld';
import { dev } from './dev';
import { drawBoxes } from './hitboxes';
import { drawCorpse, drawDummyDps, drawFriends, drawGhosts, drawMob, drawMobBar, drawPlayer, drawPlayerDeath } from './drawentities';
import { drawCyclone, drawDmg, drawFx, drawGearWind, drawMobShot, drawQuake, drawShot, drawSporeCloud, UNDER_FX } from './drawfx';

export function resize(): void {
  applySmoothing(settings.smoothing); // sizes the canvas to the level (see canvas.ts)
  game.view.w = BASE_W;
  game.view.h = BASE_H;
  WORLD.h = Math.max(BASE_H, WORLD.h);
}

/** Draw one frame: the backdrop, then the world in camera space, back to front, then the day/night
 *  tint over it with the emissive lights redrawn on top, then the HUD. */
export function render(): void {
  const { w, h } = game.view;
  ctx.imageSmoothingEnabled = surfaceSmooth(settings.smoothing);
  ctx.clearRect(0, 0, w, h);
  const ts = tileset();
  const cam = cameraPixel();
  const t = game.time; // one clock for the frame's live art, so it stays in step: the world's own, which holds still with it while a menu or window is open (#1615)
  drawBackground(ts, cam);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  const layers = floorLayers(ts); // the static scenery, tiles and rigging, baked once per floor
  ctx.drawImage(layers.scenery, 0, 0);
  drawDecorLive(ctx, t); // ...and the town decor that moves
  drawTopsLive(ctx, ts, t, cam.x, cam.y, cam.x + game.view.w, cam.y + game.view.h); // ...and swaying plants
  game.floor.portals.forEach(drawPortal);
  drawChest();
  drawNpcs();
  drawFriends(); // the town's friendly onlookers stand with its people (#1580)
  corpses.forEach(drawCorpse);
  game.fx.filter((f) => UNDER_FX.has(f.type)).forEach(drawFx); // behind the tiles they rise out of
  ctx.drawImage(layers.tiles, 0, 0);
  ctx.drawImage(layers.rigging, 0, 0);
  drawNpcLabels(); // the names ride over the ladders and ropes, never behind them (#1526)
  game.floor.portals.forEach(drawPortalLabel); // over the foreground, so it reads
  game.mobs.forEach(drawMob); // in front of the platforms and rigging, like the archer: tile art never hides an enemy
  quakes.forEach(drawQuake);
  cyclones.forEach(drawCyclone);
  sporeClouds.forEach(drawSporeCloud);
  mobShots.forEach(drawMobShot);
  game.mobs.forEach(drawGearWind);
  game.shots.forEach(drawShot);
  drawGhosts();
  ctx.save();
  ctx.translate(playerNudgeX(), 0); // drawn off the same rounded camera as the world
  drawPlayer();
  drawPet(); // it follows her, so it rides her nudge too
  ctx.restore();
  drawCoins(); // in front of the player, so you can see what you're standing on
  drawGearDrops(); // the same: you want to see what you're about to pick up
  game.fx.filter((f) => !UNDER_FX.has(f.type)).forEach(drawFx);
  game.mobs.forEach(drawMobBar); // over the world, under the damage numbers
  game.mobs.forEach(drawDummyDps);
  if (settings.dmgNums) game.dmgNums.forEach(drawDmg);
  drawPlayerDeath(); // the tombstone and ghost sit above the action
  if (dev.hitboxes) drawBoxes();
  ctx.restore();
  if (DAY_NIGHT_ON) {
    drawDayNight(ctx, w, h); // the world tints and dims toward night as one picture...
    drawDecorGlow(ctx, t, cam); // ...and the lamps and fires stay lit over it
  }
  drawHUD();
  present(); // LOW: the finished 240×180 frame goes to the screen at 2x
}

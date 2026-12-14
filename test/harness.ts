// One barrel for the legacy mechanics checks: the shared test helpers plus
// the game modules those checks reach into. See ./menu-polish.ts.
export * from "./helpers";
export { NPC_R, drops, flying, wallet } from "../src/economy";
export { areaOf, isPathEnd, MAP_AREAS, nextPlace, PATHS, pathsFrom, placeKey, placeName, samePlace, START, TOWNS } from "../src/world";
export { AREA_MOB_CAP, AREA_MOBS, MOB_TYPES, P, WORLD } from "../src/config";
export { game, gotoPlace, player, spawnMob, mobBounds, mobHp } from "../src/state";
export { textWidth } from "../src/font";
export { clearPressed, keyName, normalize, REPEAT_DELAY, REPEAT_RATE, setKey, setLayout } from "../src/input";
export { update } from "../src/update";
export { tick } from "../src/loop";
export { areaMobs, floorMobs } from "../src/floor";
export { HURT, MOB_ART, paintMob } from "../src/mobart";
export { ANIM_RATE, mobFrame } from "../src/mobanim";
export { BAR_SHOW, damage, killMob } from "../src/combat";
export { BOSS, bossAlive, bossName, bossType, quakes } from "../src/boss";
export { cleanLook, DEFAULT_LOOK, LOOK_COUNTS, lookCount, lookPalette, myLook, setMyLook, stepLook, BASIC } from "../src/look";
export { stylist, stylistKey, stylistTap, stylistBox, ST_ROWS_W, ST_TOP, openStylist, STYLIST_ROWS, townOptions } from "../src/stylist";
export { confirmUi } from "../src/confirm";
export { board, boardOffers, boardRows, loadQuests, QUEST_MAX, questKill, questProgress, questTarget, quests, REROLL_PRICE } from "../src/quests";
export { addTrophy } from "../src/inventory";
export { apply, load, save, snapshot } from "../src/save";
export { hourStamp, net, roomId, say } from "../src/net";
export { disabled, initMenu, items, menu, menuKey, menuTap, MENU_ROW, MENU_TOP, MENU_X } from "../src/menu";
export { BLOCK_VARIANTS, hash, TOP_H, TOP_W, BOT_H, variantAt } from "../src/tilekit";
export { tilesetFor, TILESETS } from "../src/tileset";
export { PROP_H, PROP_W, propAt, PROPS, propSize } from "../src/props";
export { BACKDROPS, particlesAt } from "../src/backdrop";
export { dev, devStops } from "../src/dev";
export { clearUnlocks, isBasic, isUnlocked, offeredAt, TOWN_LOOKS } from "../src/townlooks";
export { devInput } from "../src/windows";
export { addChat, bubbleFor, bubbleMs, chat, CHAT_MAX, cleanChat, clearBubbles, LOG_SHOW_MS, logLines, SELF, wrap } from "../src/chat";
export { view } from "../src/ghost";
export { cleanSettings, DEFAULT_SETTINGS, openSettings, settings, settingsBox, settingsKey, settingsTap, settingsUi, SET_ROW, SET_TOP, SET_W, SETTING_ROWS, VOLUME_MAX } from "../src/settings";
export { closeKeys, keysKey, keysUi, KEY_ROWS } from "../src/keys";
export { surfaceYAt } from "../src/surface";
export { type Platform } from "../src/types";

let failures = 0;

/** Reports one check to the console; `failed` is what the runner exits on. */
export function check(name: string, cond: boolean, detail?: string): void {
  if (!cond) failures++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && detail ? ` (${detail})` : ''}`);
}

/** How many checks have failed so far. */
export const failed = (): number => failures;

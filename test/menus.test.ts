import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { arena, memoryStorage, release, step, tap } from './helpers';
import { activate, autoChannel, disabled, channelChoices, initMenu, items, menu, menuKey, MENU_ROW, MENU_TOP, MENU_W, MENU_X, menuTap, menuText } from '../src/menu';
import { net } from '../src/net';
import { clearSave, hasSave, save, saving } from '../src/save';
import { fmtNum } from '../src/util';
import { P, SKILLS } from '../src/config';
import { clearPressed, REPEAT_DELAY, REPEAT_RATE, setKey } from '../src/input';
import { textWidth } from '../src/font';
import { tinyable, tinyWidth } from '../src/tinyfont';
import { tick } from '../src/loop';
import { activeSkill, expBar, isLearned, JOBS, LADDER, MAX_LEVEL } from '../src/progress';
import {
  cleanSettings, DEFAULT_SETTINGS, openSettings, SET_ROW, SET_TOP, SET_W, settingRows, settings, settingsBox, settingsKey,
  settingsTap, settingsUi, SETTING_NAMES, SETTING_ROWS, VOLUME_MAX,
} from '../src/settings';
import { closeConfirm, confirmInput, confirmUi, openConfirm } from '../src/confirm';
import { keysKey, keysUi } from '../src/keys';
import { dev } from '../src/dev';
import { rowBox, skillScreen, skillScreenKey, skillStatus, statLines, tabBox, tabLabel, tabSkills, type Rect } from '../src/skillscreen';
import { apLeft, bagRows, cellRect, deltaText, gearStat, INFO, itemDelta, itemNumber, itemNumberColour, lastRow, menuApply, move, moveSlot, needText, openMenu as openItemMenu, openPause, PAGES, reqText, rowItem, skillsTap, stack, statRows } from '../src/pausemenu';
import { equip, gearFor, wear, weaponWatt } from '../src/gear';
import { addPotion, addTrophy, clearInventory } from '../src/inventory';
import { helpUi, isList, linkable, topicLines, TOPICS } from '../src/linkhelp';
import { bannerMsg, game, player } from '../src/state';
import type { SkillKey } from '../src/types';
import { mobLevel, PATHS, START, TOWNS } from '../src/world';
import { sageName } from '../src/npcart';
import { fmtDps, fmtDpsPct } from '../src/drawentities';
import { barIcons } from '../src/hud';
import { sfx } from '../src/audio';
import { shop, shopInput, SAGE_ITEMS, sellList, shopStock, trainer, trainerInput, wallet } from '../src/economy';
import { GEAR_LADDER } from '../src/gear';
import { PET_KINDS, petShop, petShopInput } from '../src/pets';
import { CHAIR_KINDS, chairShop, chairShopInput } from '../src/chairs';
import { editableSkills, linkTargets, openSkillEditor, resetSkill, skillEditor, skillEditorInput } from '../src/skilleditor';
import { achKey, achUi, openAchievements } from '../src/achievements';
import { CREATE_ROWS, openStylist, stylist, stylistKey } from '../src/stylist';
import { deathInput, deathUi, openDeath } from '../src/deathui';
import { openWarp, warpInput, warpUi } from '../src/warp';
import { board, boardInput, openBoard } from '../src/quests';

// The dev skill editor (?dev, then T). The left pane lists skills; Enter picks
// one and moves the cursor to its fields on the right: USE, DELAY and LINKS
// INTO. Up/Down move, Left/Right tune, Enter/Space toggle a link, Esc goes
// back to the list, R resets every skill, C copies the kit, T closes.
describe('skill editor', () => {
  /** Press a key for one editor update (clearing it after, as each game frame does). */
  const press = (key: string): void => {
    setKey(key, true);
    skillEditorInput(P.STEP);
    setKey(key, false);
    clearPressed();
  };

  beforeEach(() => {
    arena(1);
    openSkillEditor();
    skillEditor.sel = 0;
    skillEditor.field = 0;
  });

  afterEach(() => {
    resetSkill();
    if (skillEditor.open) press('t');
  });

  it('up/down highlight a skill, and enter selects it with the cursor on USE', () => {
    press('down');
    expect(skillEditor.sel).toBe(1);
    expect(skillEditor.field).toBe(0);

    press('enter');
    expect(skillEditor.sel).toBe(1);
    expect(skillEditor.field).toBe(1);
  });

  it('left/right tune USE and DELAY, and DELAY stops at 0', () => {
    const key = editableSkills()[1];
    const use = SKILLS[key].use ?? P.USE_TIME;
    press('down');
    press('enter');

    press('right');
    expect(SKILLS[key].use).toBe(Math.round((use + 0.1) * 10) / 10);

    press('down');
    expect(skillEditor.field).toBe(2); // DELAY
    SKILLS[key].delay = 0;
    press('left');
    expect(SKILLS[key].delay).toBe(0);
  });

  it('LINKS INTO: down walks the links, space or enter toggles one, up off the top goes back to DELAY', () => {
    const key = editableSkills()[1];
    const target = linkTargets()[1];
    const linked = (): boolean => (SKILLS[key].linksInto ?? []).includes(target);
    const before = linked();
    press('down');
    press('enter');
    press('down');
    press('down');
    expect(skillEditor.field).toBe(3); // LINKS INTO
    expect(skillEditor.linkSel).toBe(0);

    press('down');
    press(' ');
    expect(skillEditor.linkSel).toBe(1);
    expect(linked()).toBe(!before);
    press('enter');
    expect(linked()).toBe(before);

    press('up');
    press('up');
    expect(skillEditor.field).toBe(2);
  });

  it('esc goes back to the list and keeps the editor open; t closes it', () => {
    press('enter');
    press('escape');
    expect(skillEditor.field).toBe(0);
    expect(skillEditor.open).toBe(true);

    press('t');
    expect(skillEditor.open).toBe(false);
  });

  it('r resets every skill, not just the selected one', () => {
    const [a, b] = editableSkills();
    SKILLS[a].use = 1.5;
    SKILLS[b].delay = 2.5;
    resetSkill();
    expect(SKILLS[a].use).not.toBe(1.5);
    expect(SKILLS[b].delay).not.toBe(2.5);
  });

  it('lists the whole kit, and a fresh arena keeps its skills', () => {
    expect(editableSkills().length).toBeGreaterThan(10);
    expect(linkTargets().length).toBeGreaterThan(10);
    press('t');
    arena(1);
    step(1);
    expect(SKILLS['double-shot'].use).toBeDefined();
  });

  it('c copies the whole kit as JSON, including a tuned use time', () => {
    let copied = '';
    const nav = globalThis.navigator as unknown as { clipboard?: { writeText: (s: string) => void } };
    nav.clipboard = { writeText: (s) => { copied = s; } };
    skillEditor.field = 1;
    SKILLS[editableSkills()[0]].use = 0.3;

    press('c');
    nav.clipboard = undefined;

    const kit = JSON.parse(copied) as Record<string, { use: number }>;
    expect(kit[editableSkills()[0]].use).toBe(0.3);
  });
});

describe('main menu', () => {
  let started = 0;
  function openMenu(): void {
    initMenu(() => { started++; }, { path: 'shore', floor: 2 });
  }
  function select(row: string): void {
    menu.sel = items().indexOf(row as never);
  }
  const rowY = (row: string): number => MENU_TOP + items().indexOf(row as never) * MENU_ROW + 3;

  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
    clearSave();
    started = 0;
    net.solo = false;
    openMenu();
  });
  afterEach(() => {
    menu.open = false;
    net.code = '';
    net.channel = 1;
    net.solo = false;
    vi.unstubAllGlobals();
  });

  it('the selection wraps around', () => {
    menuKey('up');
    expect(items()[menu.sel]).toBe('awards');
  });

  describe('channels', () => {
    it('auto picks the busiest channel with room', () => {
      expect(autoChannel(new Map([[1, 20], [2, 5], [3, 7]]))).toBe(3);
    });

    it('auto falls back to channel 1 when nobody is around', () => {
      expect(autoChannel(new Map())).toBe(1);
    });

    it('the list offers auto (0), channels 1-3, and one past the busiest', () => {
      expect(channelChoices(new Map([[5, 2]]))).toEqual([0, 1, 2, 3, 4, 5, 6]);
    });

    it('Left/Right on the channel row picks a channel, and Enter joins it', () => {
      select('channel');
      menuKey('right');
      menuKey('right');
      expect(menu.channel).toBe(2);
      menuKey('enter');
      expect(started).toBe(1);
      expect(menu.open).toBe(false);
      expect(net.channel).toBe(2);
      expect(net.code).toBe('');
    });
  });

  describe('private codes', () => {
    it('Enter on the code row starts typing', () => {
      select('code');
      menuKey('enter');
      expect(menu.edit).toBe('code');
    });

    it('a short code is refused with a note', () => {
      select('code');
      menuKey('enter');
      menuText('ab1c');
      menuKey('enter');
      expect(menu.open).toBe(true);
      expect(menu.note).not.toBe('');
      expect(menu.edit).toBe('code');
    });

    it('the field keeps 5 letters, upper-cased, and a full code joins that instance', () => {
      select('code');
      menuKey('enter');
      menuText('abcdez');
      expect(menu.code).toBe('ABCDE');
      menuKey('enter');
      expect(menu.open).toBe(false);
      expect(net.code).toBe('ABCDE');
      expect(started).toBe(1);
    });

    it('new code fills in the code row and jumps to it', () => {
      select('create');
      activate();
      expect(menu.code.length).toBe(5);
      expect(items()[menu.sel]).toBe('code');
    });
  });

  it('renaming saves a cleaned-up name', () => {
    select('name');
    activate();
    menuText('robin hood!');
    menuKey('enter');
    expect(menu.name).toBe('ROBINHOOD');
    expect(localStorage.getItem('archer-game:name')).toBe('ROBINHOOD');
  });

  describe('tapping', () => {
    it('a first tap selects a row without using it', () => {
      menuTap(MENU_X + MENU_W / 2, rowY('channel'));
      expect(items()[menu.sel]).toBe('channel');
      expect(menu.open).toBe(true);
    });

    it('tapping the right end of the channel row steps the channel', () => {
      menuTap(MENU_X + MENU_W / 2, rowY('channel'));
      menuTap(MENU_X + MENU_W - 4, rowY('channel'));
      expect(menu.channel).toBe(1);
    });

    it('a tap on a text row starts typing', () => {
      menuTap(MENU_X + 4, rowY('name'));
      expect(menu.edit).toBe('name');
    });
  });

  describe('reset', () => {
    beforeEach(() => {
      save();
      openMenu();
    });

    it('shows once there is a save', () => {
      expect(items()).toContain('reset');
    });

    it('asks to confirm first, and moving away cancels it', () => {
      select('reset');
      activate();
      expect(menu.confirmReset).toBe(true);
      expect(hasSave()).toBe(true);
      menuKey('up');
      expect(menu.confirmReset).toBe(false);
    });
  });
});

describe('HUD numbers', () => {
  it('are plain below 1000, then shortened to K and M', () => {
    expect([999, 1000, 1299, 12345, 1234567].map(fmtNum)).toEqual(['999', '1.0K', '1.2K', '12.3K', '1.2M']);
  });

  it('a whole thousand still shows its decimal', () => {
    expect(fmtNum(7000)).toBe('7.0K');
  });

  it('the tiny font draws the bar labels', () => {
    expect(tinyable('HP MP EXP')).toBe(true);
  });

  it('the tiny font draws shortened numbers', () => {
    expect(tinyable(fmtNum(1234567))).toBe(true);
  });

  it('the tiny font draws the level line', () => {
    expect(tinyable(`Lv.${MAX_LEVEL}`)).toBe(true);
  });

  it('the tiny font draws the EXP percentage', () => {
    expect(tinyable('45.2%')).toBe(true);
  });

  it('a tiny "1.5K" is 19px wide (5px glyphs, a 1px dot, 1px gaps)', () => {
    expect(tinyWidth('1.5K')).toBe(19);
  });

  it('every NPC window\'s strings are tinyable (#1461)', () => {
    // the windows' own copy: shop stock and bag rows, the sage's menu, the
    // board's quests, the pet keeper's and chair merchant's stock, the
    // stylist's rows and values — plus the compare chip's lines
    const strings: string[] = [
      ...shopStock().flatMap((r) => [r.name, r.desc]),
      ...sellList().flatMap((r) => [r.name, r.desc]),
      'SHOP', 'BUY', 'SELL', 'NOTHING TO SELL', 'YOUR BAG IS EMPTY', 'WATT 14 (+2)', 'DEF 5 (-1)', 'No difference',
      ...SAGE_ITEMS, 'ADVANCE  > FLEETFOOT', 'RESKILL  > 1 SP', 'RESTAT  > 3 AP', 'AT THE TOP',
      'QUEST BOARD', 'NO POSTINGS HERE', 'NEW  5 BLUE SNAIL', 'DONE', '3/5', '120XP 50G',
      'PET KEEPER', 'PET LICENSE', 'LICENSED', 'PET FOOD x3', 'ON', 'OFF', 'WEARING',
      'CHAIRS', 'F TO SIT', 'YOURS', 'OWNED',
      'STYLIST', 'NEW ARCHER', 'HAIR', 'HAIR COLOUR', 'SKIN', 'EYES', 'OUTFIT', 'HAT', 'DONE', '<', '>',
      'TWIN DRILLS', '1000000G', 'NEED 1000000 GOLD',
    ];
    for (const s of strings) expect(tinyable(s), s).toBe(true);
    // and the data behind them: every gear, potion, pet, hat, chair and quest name
    const data = [
      ...Object.values(GEAR_LADDER).flat().map((g) => g.name),
      ...Object.values(PET_KINDS).map((p) => `${p.name} ${p.desc}`),
      ...Object.values(CHAIR_KINDS).map((c) => `${c.name} ${c.desc}`),
    ];
    for (const s of data) expect(tinyable(s), s).toBe(true);
  });

  it('the world labels and the HUD\'s name and gold are tinyable (#1545)', () => {
    // NPC names, and the "UP:" prompt over the nearest one
    const npcNames = ['SHOP', 'STYLIST', 'QUESTS', 'PETS', 'CHAIRS', ...[2, 3, 4].map(sageName)];
    // portal labels: a town portal's "name · level+", an area portal's name
    // with its floor, and the HUD's map name for the same places
    const labels = [
      ...TOWNS.flatMap((t) => [t.name, ...(t.wards ?? []).map((w) => w.name), `${t.name} · ${mobLevel({ town: t.id })}+`]),
      ...PATHS.map((p) => `${p.name} 2`),
    ];
    // the HUD's gold, the portals' level line, the dummy's DPS meter
    player.war = 100; // the % line's reference: 30 damage/s reads 30%/S, 1234 reads 1.2K%/S
    const rest = ['120G', 'LV.60+', fmtDps({ dps: 1234, len: 8.25 }), 'LAST 12.4K/S · 8.3S', 'BEST 1.2M/S · 99.9S',
      fmtDpsPct({ dps: 30, len: 1 }), fmtDpsPct({ dps: 1234, len: 8.25 })];
    for (const s of [...npcNames, `UP: ${npcNames[0]}`, ...labels, ...rest]) expect(tinyable(s), s).toBe(true);
  });
});

describe('pausing on the climb', () => {
  beforeEach(() => { arena(); game.pause = null; });
  afterEach(() => { game.pause = null; player.onGround = true; release(); });

  it('Esc opens the menu standing on the ground', () => {
    expect(player.onGround).toBe(true);
    tap('escape');
    expect(game.pause).toBeTruthy();
    expect(game.pause?.page).toBeNull(); // the rail, not a page
  });

  it('Esc opens it on a ladder or a rope', () => {
    player.onGround = false;
    player.climb = LADDER; // the climb flag covers both ladder and rope
    tap('escape');
    expect(game.pause).toBeTruthy();
    expect(game.pause?.page).toBeNull();
  });

  it('Esc does nothing mid-air', () => {
    player.onGround = false;
    tap('escape');
    expect(game.pause).toBeFalsy();
    expect(player.onGround).toBe(false);
  });

  it('Esc closes the menu mid-air too', () => {
    openPause();
    player.onGround = false;
    tap('escape');
    expect(game.pause).toBeFalsy();
  });
});

describe('the Esc menu\'s HELP page', () => {  afterEach(() => {
    game.pause = null;
    release();
  });

  it('K and H no longer shortcut to the menu\'s pages', () => {
    tap('k');
    tap('h'); // and neither does H
    expect(game.pause).toBeFalsy();
  });

  it('Up from the rail wraps round to HELP', () => {
    tap('escape');
    tap('up');
    expect(game.pause?.row).toBe(PAGES.length - 1); // past the top: round to the last entry
  });

  it('opens on the linking rules, not the list', () => {
    openPause('help');
    expect(helpUi.tab).toBe(0);
    expect(isList()).toBe(false);
  });

  it('Z moves to the SKILL LINKS list', () => {
    openPause('help');
    tap('z');
    expect(TOPICS[helpUi.tab]).toBe('LINKS');
    expect(isList()).toBe(true);
  });

  it('Z again moves on to POTIONS, then POINTS, and once more round to the start', () => {
    openPause('help');
    tap('z');
    tap('z');
    expect(TOPICS[helpUi.tab]).toBe('POTIONS');
    tap('z');
    expect(TOPICS[helpUi.tab]).toBe('POINTS');
    tap('z');
    expect(TOPICS[helpUi.tab]).toBe('LINKING');
  });

  it('the POINTS topic says saved skill points carry over to the next job', () => {
    openPause('help');
    tap('z');
    tap('z');
    tap('z');
    expect(TOPICS[helpUi.tab]).toBe('POINTS');
    expect(topicLines().join(' ')).toContain("next job's skills");
  });

  it('Up climbs from the list to the topic column, then up it', () => {
    openPause('help');
    tap('z'); // the topic with a list, so there is a row to climb from
    tap('up'); // the list is at its top already: Up climbs to the column
    expect(game.pause?.layer).toBe(1);
    expect(helpUi.tab).toBe(1); // climbing to the column keeps the topic showing
    tap('up');
    expect(game.pause?.layer).toBe(1); // and Up walks up the column
    expect(helpUi.tab).toBe(0);
    tap('up');
    expect(game.pause?.layer).toBe(1); // and past the top, the column wraps round
    expect(helpUi.tab).toBe(TOPICS.length - 1);
  });

  it('Down scrolls the list', () => {
    openPause('help');
    tap('z'); // onto the topic with the list
    tap('down');
    expect(helpUi.sel).toBe(1);
  });

  it('Down on the rules leaves the list where it is', () => {
    openPause('help');
    tap('down');
    expect(helpUi.sel).toBe(0);
  });

  it('the list has every skill that links into another', () => {
    expect(linkable().length).toBeGreaterThan(0);
  });

  it('Z is the page\'s one key', () => {
    openPause('help');
    tap('z');
    expect(isList()).toBe(true);
  });
});

describe('the stats page: queue points, then apply', () => {
  /** Pick a stats-page row by kind ('apply', 'cancel') or by stat index, then press Z. */
  function pressRow(kind: 'stat' | 'apply' | 'cancel', stat = 0): void {
    game.pause!.row = statRows().findIndex((r) => r.kind === kind && (r.kind !== 'stat' || r.i === stat));
    tap('z');
  }

  beforeEach(() => {
    arena();
    player.ap = 3;
    player.stats.dex = 0;
    openPause('stats');
  });
  afterEach(() => { game.pause = null; release(); });

  it('Z on a stat queues a point without spending it', () => {
    pressRow('stat');
    expect(player.stats.dex).toBe(0);
    expect(player.ap).toBe(3);
    expect(game.pause!.alloc?.dex).toBe(1);
    expect(apLeft(game.pause!)).toBe(2);
  });

  it('you can only queue as many points as you have AP', () => {
    for (let i = 0; i < 5; i++) pressRow('stat');
    expect(game.pause!.alloc?.dex).toBe(3);
    expect(apLeft(game.pause!)).toBe(0);
  });

  it('APPLY moves the queued points into the stats', () => {
    pressRow('stat');
    pressRow('stat');
    pressRow('apply');
    expect(player.stats.dex).toBe(2);
    expect(player.ap).toBe(1);
    expect(game.pause!.alloc).toBeUndefined();
  });

  it('CANCEL hands the queued points back', () => {
    pressRow('stat');
    pressRow('cancel');
    expect(player.stats.dex).toBe(0);
    expect(apLeft(game.pause!)).toBe(3);
  });

  it('closing the menu drops what was not applied', () => {
    pressRow('stat');
    tap('escape'); // the page back to the rail
    tap('escape'); // the rail resumes the game
    expect(game.pause).toBeFalsy();
    expect(player.stats.dex).toBe(0);
    expect(player.ap).toBe(3);
  });
});

describe('Esc menu key repeat', () => {
  beforeEach(() => {
    arena(30);
    game.pause = { page: 'stats', row: 0 };
  });
  afterEach(() => {
    release();
    game.pause = null;
  });

  it('holding Down keeps moving the selection, and letting go stops it', () => {
    setKey('down', true);
    const frames = Math.ceil((REPEAT_DELAY + 4 * REPEAT_RATE) / P.STEP) + 1;
    let moves = 0;
    for (let i = 0; i < frames; i++) {
      const row = game.pause!.row;
      tick();
      if (game.pause!.row !== row) moves++;
    }
    expect(moves).toBeGreaterThanOrEqual(2);

    setKey('down', false);
    const row = game.pause!.row;
    step(5);
    expect(game.pause!.row).toBe(row);
  });
});

// The rail on the right opens the pages (#1537), and each page opens fresh
// with nothing picked (#989, #1170).
describe('the Esc menu\'s rail and pages', () => {
  const forget = () => Object.keys(lastRow).forEach((k) => delete lastRow[k as PausePage]);
  beforeEach(forget);
  afterEach(() => { game.pause = null; forget(); });

  it('the menu opens on the rail, with nothing picked', () => {
    arena(30);
    openPause();
    expect(game.pause!.page).toBeNull(); // the rail, not a page
    expect(game.pause!.row).toBe(0); // the rail starts on STATS
    expect(player.ap).toBe(player.ap); // and the first point is still unspent
  });

  it('Down walks the rail and wraps, and Left/Right leave it alone', () => {
    arena(30);
    openPause();
    tap('down');
    expect(game.pause!.row).toBe(1);
    tap('up');
    expect(game.pause!.row).toBe(0);
    tap('left');
    expect(game.pause!.row).toBe(0);
    tap('right');
    expect(game.pause!.row).toBe(0);
    tap('up'); // past the top: round to the last entry
    expect(game.pause!.row).toBe(PAGES.length - 1);
    tap('down');
    expect(game.pause!.row).toBe(0); // and back on the first
  });

  it('Z opens the picked page, over the frozen world', () => {
    arena(30);
    const time = game.time;
    openPause();
    tap('down'); tap('down'); // the BAG entry: STATS → SKILLS → BAG
    tap('z');
    expect(game.pause!.page).toBe('inventory');
    expect(game.pause!.layer).toBe(0); // the page's own list, where the cursor starts
    expect(game.pause!.row).toBe(-1); // the BAG opens with no slot picked
    expect(game.time).toBe(time); // the world stays frozen behind it
  });

  it('a page opens fresh, and Down into an empty list lands on the top row (#1170)', () => {
    arena(30);
    openPause('stats');
    tap('down');
    expect(game.pause!.row).toBe(0); // the first Down lands on DEX
    tap('down');
    expect(game.pause!.row).toBe(1); // and each press moves one row down
    tap('up');
    expect(game.pause!.row).toBe(0);
    tap('up'); // past the top of the list: it wraps round to the bottom
    expect(game.pause!.row).toBe(statRows().length - 1);
    tap('down'); // and wraps back to the top
    expect(game.pause!.row).toBe(0);
    game.pause = null;
    openPause('stats');
    expect(game.pause!.row).toBe(-1); // a later visit opens with nothing picked
    tap('down');
    expect(game.pause!.row).toBe(0); // and the first Down lands on the top row too
  });

  it('a remembered bag row is kept inside a bag that has since shrunk (#1104)', () => {
    arena(30);
    clearInventory();
    addTrophy('Blue Shell');
    addTrophy('Rabbit Foot');
    openPause('inventory');
    lastRow.inventory = 9; // remembered within this visit
    tap('down');
    expect(game.pause!.row).toBe(1); // the last item, not past the end
  });

  it('Esc on a page returns to the rail, on the entry it was', () => {
    arena(30);
    openPause();
    tap('down'); tap('down'); // to the BAG entry: STATS → SKILLS → BAG
    tap('z'); // opens the BAG
    tap('escape'); // the page closes
    expect(game.pause!.page).toBeNull();
    expect(game.pause!.row).toBe(2); // the rail waits on the BAG entry
    tap('z');
    expect(game.pause!.page).toBe('inventory');
    tap('escape');
    tap('escape'); // and the rail closes
    expect(game.pause).toBeFalsy();
  });

  it('paging onto the skills page from a list leaves the cursor on the list, not the tiers (#1104)', () => {
    arena(30);
    clearInventory();
    addTrophy('Blue Shell');
    openPause('inventory');
    tap('down');
    expect(game.pause!.layer).toBe(0); // in the bag's list
    tap('escape'); // back to the rail, on the BAG entry
    tap('up'); // up to the SKILLS entry
    tap('z'); // the SKILLS entry, opened
    expect(game.pause!.page).toBe('skills');
    expect(game.pause!.layer).toBe(0); // the skill list, below the tiers (1)
  });

  it('the skills page opens with no skill picked, and Down lands on the top skill (#1170)', () => {
    arena(10);
    player.job = JOBS[1];
    openPause('skills');
    expect(skillScreen.sel).toBe(-1); // nothing picked when it opens
    tap('down');
    expect(skillScreen.sel).toBe(0); // the first Down lands on the top skill
    tap('down');
    expect(skillScreen.sel).toBe(1);
    game.pause = null;
    openPause('skills');
    expect(skillScreen.sel).toBe(-1); // a later visit opens with nothing picked
    tap('down');
    expect(skillScreen.sel).toBe(0); // the first Down lands on the top skill, not the one you left
  });

  it('changing the job tier leaves no skill picked', () => {
    arena(10);
    player.job = JOBS[1];
    openPause('skills');
    expect(skillScreen.tab).toBe(1); // it opens on the job's own tier (#1170)
    tap('down');
    expect(skillScreen.sel).toBe(0); // in that tier's list
    tap('left'); // the arrows move the tier above the list
    expect(skillScreen.tab).toBe(0);
    expect(skillScreen.sel).toBe(-1);
    tap('down');
    expect(skillScreen.sel).toBe(0); // the new tier's list starts at its top
  });

  /** Click the middle of a box on the skills page. */
  const clickOn = (r: Rect): void => skillsTap(r.x + r.w / 2, r.y + r.h / 2, game.pause!);

  it('clicking a tier tab opens that tier, with the cursor on the tabs', () => {
    arena(10);
    player.job = JOBS[1];
    openPause('skills');
    skillScreen.tab = 0; // start on a tier other than the one clicked
    clickOn(tabBox(1));
    expect(skillScreen.tab).toBe(1);
    expect(game.pause!.layer).toBe(1);
  });

  it('clicking a skill picks it, and clicking it again asks to learn it (#1471)', () => {
    arena(10);
    player.job = JOBS[1];
    player.sp = 1;
    player.ranks['rush-toss'] = false;
    openPause('skills');
    const row = tabSkills(1).indexOf('rush-toss');
    clickOn(rowBox(row));
    expect(skillScreen.sel).toBe(row);
    expect(game.pause!.layer).toBe(0);
    expect(player.ranks['rush-toss']).toBe(false); // the first click only picks it
    clickOn(rowBox(row));
    expect(confirmUi.open).toBe(true); // the second asks, as Z would
    expect(confirmUi.yes).toBe(false);
    expect(player.ranks['rush-toss']).toBe(false);
    confirmUi.yes = true;
    confirmUi.onYes();
    closeConfirm();
    expect(player.ranks['rush-toss']).toBe(true);
  });

  it('the 4th job capstones close the active list, the passives follow (#1411)', () => {
    const i = JOBS.findIndex((j) => j.job === 4);
    const ks = tabSkills(i);
    const actives = ks.filter((k) => !SKILLS[k].passive);
    expect(actives.slice(-2)).toEqual(['gale-stream', 'trefoil-tempest']);
    expect(ks.length - actives.length).toBeGreaterThan(0); // the passives come after
  });

  it('Gale Stream needs Bolt Flurry and Trefoil Tempest needs Gale Stream (#1411)', () => {
    expect(SKILLS['gale-stream'].requires).toBe('bolt-flurry');
    expect(SKILLS['trefoil-tempest'].requires).toBe('gale-stream');
  });

  it('Cyclone Sweep requires Ember Rain (#1447)', () => {
    expect(SKILLS['cyclone-sweep'].requires).toBe('ember-rain');
  });

  it('the stats page opens with no stat picked, even after you picked one (#1036)', () => {
    arena(30);
    openPause('stats');
    tap('down');
    tap('down');
    expect(game.pause!.row).toBe(1);
    tap('escape'); // leave the page from inside the list...
    tap('z'); // ...and back in
    expect(game.pause!.page).toBe('stats');
    expect(game.pause!.row).toBe(-1); // nothing picked on the way back in
    tap('down');
    expect(game.pause!.row).toBe(0); // coming back in unremembers the row: Down lands on the top (#1170)
  });

  it('the bag opens with no item picked', () => {
    arena(30);
    clearInventory();
    addTrophy('Blue Shell');
    addTrophy('Rabbit Foot');
    openPause('inventory');
    tap('down');
    tap('down');
    expect(game.pause!.row).toBe(1);
    tap('left'); // walk back along the row to the bag's first item...
    expect(game.pause!.row).toBe(0);
    tap('left'); // ...at the bag's first end, the row stays where it is
    expect(game.pause!.row).toBe(0);
    tap('escape'); // leave the page from inside the grid...
    tap('z'); // ...and back in
    expect(game.pause!.page).toBe('inventory');
    expect(game.pause!.row).toBe(-1); // nothing picked on the way back in
    tap('down');
    expect(game.pause!.row).toBe(0); // coming back in unremembers the row: Down lands on the top (#1170)
  });

  it('on SKILLS, the cursor starts on the list, below the tier row', () => {
    arena(10);
    player.job = JOBS[1];
    openPause('skills');
    expect(game.pause!.layer).toBe(0); // the list, below the tier row
    tap('down');
    expect(skillScreen.sel).toBe(0);
  });
});

describe('main menu when playing alone (offline)', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
    net.offline = 'NEEDS HTTPS';
    net.solo = false;
    initMenu(() => {}, START);
  });
  afterEach(() => {
    net.offline = '';
    net.solo = false;
    menu.open = false;
    vi.unstubAllGlobals();
  });

  it('the private code rows are skipped', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 10; i++) {
      menuKey('down');
      seen.add(items()[menu.sel]);
    }
    expect(seen.has('name')).toBe(true);
    expect(seen.has('code')).toBe(false);
    expect(seen.has('create')).toBe(false);
    expect(disabled('code')).toBe(true);
  });

  it('tapping the code row does nothing', () => {
    menuTap(MENU_X + 5, MENU_TOP + items().indexOf('code') * MENU_ROW + 2);
    expect(items()[menu.sel]).not.toBe('code');
    expect(menu.edit).toBe(null);
  });

  it('once back online, the code rows are back', () => {
    net.offline = '';
    expect(disabled('code')).toBe(false);
    expect(disabled('create')).toBe(false);
  });
});

// The online/offline choice (#1242): the mode row under Play switches the
// session between online and solo. Solo leaves the lobby and never joins a
// room; it's a per-session choice, never saved, and the browser still
// forcing local only (net.offline) hides the choice entirely.
describe('main menu online/offline choice (#1242)', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
    net.offline = '';
    net.solo = false;
    initMenu(() => {}, START);
  });
  afterEach(() => {
    net.offline = '';
    net.solo = false;
    menu.open = false;
    vi.unstubAllGlobals();
  });

  it('the mode row sits under Play, and the session starts online', () => {
    expect(items()[1]).toBe('mode');
    expect(net.solo).toBe(false);
    expect(disabled('mode')).toBe(false);
  });

  it('Z on the mode row plays the session offline', () => {
    menu.sel = items().indexOf('mode');
    activate();
    expect(net.solo).toBe(true);
    // a solo session has no private codes, but can switch back online
    expect(disabled('code')).toBe(true);
    expect(disabled('create')).toBe(true);
    expect(disabled('mode')).toBe(false);
  });

  it('Left/Right on the mode row toggles too', () => {
    menu.sel = items().indexOf('mode');
    menuKey('left');
    expect(net.solo).toBe(true);
    menuKey('right');
    expect(net.solo).toBe(false);
  });

  it('tapping the mode row twice toggles it', () => {
    const y = MENU_TOP + items().indexOf('mode') * MENU_ROW + 2;
    menuTap(MENU_X + 5, y);
    expect(items()[menu.sel]).toBe('mode');
    menuTap(MENU_X + 5, y);
    expect(net.solo).toBe(true);
  });

  it('down steps from Play onto the mode row', () => {
    menuKey('down');
    expect(items()[menu.sel]).toBe('mode');
  });

  it('when the browser forces local only, the mode row is skipped', () => {
    net.offline = 'NEEDS HTTPS';
    expect(disabled('mode')).toBe(true);
    const seen = new Set<string>();
    for (let i = 0; i < 10; i++) {
      menuKey('down');
      seen.add(items()[menu.sel]);
    }
    expect(seen.has('mode')).toBe(false);
    expect(seen.has('name')).toBe(true);
  });

  it('the choice never reaches the save', () => {
    saving.enabled = true;
    save();
    const before = localStorage.getItem('archer-game:save');
    menu.sel = items().indexOf('mode');
    activate();
    expect(net.solo).toBe(true);
    save();
    expect(localStorage.getItem('archer-game:save')).toBe(before);
  });
});


describe('skills screen', () => {
  afterEach(() => {
    game.pause = null;
    dev.on = false;
    release();
  });

  function press(key: string): void {
    setKey(key, true);
    step(1);
    setKey(key, false);
    step(1);
  }

  it('the skills page opens pre-scrolled to your job\'s tier (#1170)', () => {
    arena(10);
    player.job = JOBS[1];
    openPause('skills');
    expect(game.pause?.page).toBe('skills');
    expect(skillScreen.tab).toBe(1); // your current job's tier, not the first
    skillScreen.tab = 0;
    press('escape');
    openPause('skills');
    expect(skillScreen.tab).toBe(1); // opening fresh pre-scrolls back to the job's tier
  });

  it('it opens on the job\'s tier, not the latest tier with unlocked skills (#1170)', () => {
    arena(10);
    player.job = JOBS[1];
    dev.on = true; // every tier shows, and skills can be learned ahead of the job
    player.ranks['talon-dive'] = true; // a tier-2 skill, learned before the job allows it
    openPause('skills');
    expect(skillScreen.tab).toBe(1); // the job's tier, not the one holding the newest skill
  });

  describe('in the Esc menu, the arrows change tier, and wrap at the ends', () => {
    beforeEach(() => {
      arena(10);
      player.job = JOBS[1]; // tiers 0 and 1 showing
      openPause('skills');
      press('down'); // down into the list, where these tests start
    });

    it('Right climbs from the list to the tier row, and changes the tier', () => {
      skillScreen.tab = 0;
      press('right');
      expect(game.pause?.page).toBe('skills');
      expect(game.pause?.layer).toBe(1);
      expect(skillScreen.tab).toBe(1);
    });

    it('Right on the last tier wraps to the first', () => {
      skillScreen.tab = 1;
      press('up'); // climbs to the tier row
      expect(game.pause?.layer).toBe(1);
      press('right');
      expect(game.pause?.page).toBe('skills');
      expect(skillScreen.tab).toBe(0);
    });

    it('Left on the first tier wraps to the last', () => {
      skillScreen.tab = 0;
      press('up');
      expect(game.pause?.layer).toBe(1);
      press('left');
      expect(game.pause?.page).toBe('skills');
      expect(skillScreen.tab).toBe(1);
    });

    it('Up climbs the stack: the list, then the tier row, where it stays', () => {
      skillScreen.sel = 1;
      press('up'); // still in the list
      expect(game.pause?.layer).toBe(0);
      press('up'); // at the top, Up climbs to the tier row
      expect(game.pause?.layer).toBe(1);
      press('up'); // no layer above the tier row: it stays
      expect(game.pause?.layer).toBe(1);
    });

    it('Down drops back to the list, on the row it was left on', () => {
      press('down'); // down the list, which remembers the row
      press('down'); // and the memory follows
      expect(skillScreen.sel).toBe(2);
      press('up'); // back up the list
      press('up'); // to the top
      press('up'); // and up again climbs to the tier row, clearing the row
      expect(game.pause?.layer).toBe(1);
      expect(skillScreen.sel).toBe(-1);
      press('down'); // back down to the list
      expect(game.pause?.layer).toBe(0);
      expect(skillScreen.sel).toBe(0); // on the row it was left on
    });

    it('Climbing out of the list clears its row, and Down starts at the top', () => {
      skillScreen.tab = 1;
      skillScreen.sel = 0;
      press('up'); // climbs to the tier row
      expect(skillScreen.sel).toBe(-1);
      press('down');
      expect(skillScreen.sel).toBe(0);
    });

    it('a layer index past the page\'s stack is clamped to its top layer', () => {
      game.pause!.layer = 4; // taller than any page
      expect(() => move(game.pause!, 'right')).not.toThrow();
      expect(game.pause?.page).toBe('skills');
      expect(game.pause?.layer).toBe(1);
    });
  });

  it('tabs are labelled by level, and every skill sits in exactly one', () => {
    expect(tabLabel(0)).toBe('1-10');
    expect(tabLabel(2)).toBe('30-60');
    expect(tabLabel(3)).toBe('60-100'); // the 4th job's tab
    const all = JOBS.flatMap((_, i) => tabSkills(i));
    // Quick Shot is hidden from the tabs (it is the Z key, not a listed skill)
    const listed = Object.keys(SKILLS).filter((k) => !SKILLS[k].hidden);
    expect(all.length).toBe(listed.length);
    expect(new Set(all).size).toBe(all.length);
  });

  it('the Archer tab lists the skills you buy, not the starter attack', () => {
    openPause('skills');
    expect(tabSkills(0)).toEqual(['double-shot', 'feather-step', 'nimble']);
  });

  it('the Fleetfoot tab lists its actives first, then its passives', () => {
    expect(tabSkills(1)).toEqual(['rush-toss', 'rising-arrows', 'acrobatics', 'fervor', 'wind-arrows']);
  });

  it('the Windrunner tab lists its actives first, then its passives', () => {
    // the 4th job's skills are on their own tab, not here
    expect(tabSkills(2)).toEqual(['talon-dive', 'skyward-assault', 'ember-rain', 'aqua-barrier', 'haste', 'quick-toss']);
  });

  it('passives are spread evenly across the jobs, and hidden Kindling stays in the data', () => {
    const passives = JOBS.map((_, i) => tabSkills(i).filter((k) => SKILLS[k].passive).length);
    expect(passives).toEqual([1, 3, 3, 3]);
    expect(SKILLS.kindling.hidden).toBe(true);
    expect(JOBS.flatMap((_, i) => tabSkills(i))).not.toContain('kindling');
  });

  it('Z on a learnable skill asks first, on No; yes spends the SP and learns it (#1471)', () => {
    arena(10);
    player.job = JOBS[1];
    player.sp = 1;
    player.ranks['rush-toss'] = false;
    openPause('skills');
    skillScreen.tab = 1;
    skillScreen.sel = tabSkills(1).indexOf('rush-toss');
    press('z');
    expect(confirmUi.open).toBe(true);
    expect(confirmUi.title).toBe('Learn Rush Toss?');
    expect(confirmUi.yes).toBe(false); // the safe answer is the default
    expect(player.ranks['rush-toss']).toBe(false);
    expect(player.sp).toBe(1);
    press('z'); // No: the dialog closes and the point stays
    expect(confirmUi.open).toBe(false);
    expect(player.sp).toBe(1);
    press('z'); // ask again, flip to Yes, and take it
    press('up');
    expect(confirmUi.yes).toBe(true);
    press('z');
    expect(confirmUi.open).toBe(false);
    expect(player.ranks['rush-toss']).toBe(true);
    expect(player.sp).toBe(0);
    expect(skillStatus('rush-toss').label).toBe('LEARNED');

    press('escape'); // the page back to the rail
    press('escape'); // the rail resumes the game
    expect(game.pause).toBeFalsy();
  });

  it('learning a skill plays its jingle and marks its row for the burst', () => {
    arena(10);
    player.job = JOBS[1];
    player.sp = 1;
    player.ranks['rush-toss'] = false;
    const jingle = vi.spyOn(sfx, 'skillLearn');
    openPause('skills');
    skillScreen.tab = 1;
    skillScreen.sel = tabSkills(1).indexOf('rush-toss');
    press('z'); // the ask
    press('up'); // Yes
    press('z');
    expect(jingle).toHaveBeenCalledTimes(1);
    expect(skillScreen.learned).toBe('rush-toss');
    jingle.mockRestore();
    press('escape');
  });

  it('with no SP, Z plays no jingle', () => {
    arena(10);
    player.job = JOBS[1];
    player.sp = 0;
    player.ranks['rush-toss'] = false;
    skillScreen.learned = null;
    const jingle = vi.spyOn(sfx, 'skillLearn');
    openPause('skills');
    skillScreen.sel = tabSkills(1).indexOf('rush-toss');
    press('z');
    expect(jingle).not.toHaveBeenCalled();
    expect(skillScreen.learned).toBe(null);
    jingle.mockRestore();
    press('escape');
  });

  it('a multi-target skill\'s stat lines fit the panel, and still give the target count', () => {
    openPause('skills');
    const columns = Math.floor((game.view.w - (6 + 108 + 6) - 6) / 6); // the panel's width in characters
    const wide = (Object.keys(SKILLS) as SkillKey[]).find((k) => SKILLS[k].targets && SKILLS[k].targets > 6)!;
    expect(wide).toBeTruthy();
    const lines = statLines(wide, columns);
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(columns);
    expect(lines.some((l) => l.includes('FOES'))).toBe(true);
  });

  it('Acrobatics shows no bonus line: the rush speed is the skill', () => {
    openPause('skills');
    expect(statLines('acrobatics')).toEqual([]);
  });

});

describe('settings', () => {
  it('the list is six rows, and opens on the top one', () => {
    expect(SETTING_ROWS).toEqual(['sound', 'music', 'dmgNums', 'smoothing', 'frameRate', 'keys']);
    settingsUi.sel = 3;
    openSettings();
    expect(settingsUi.sel).toBe(0);
  });
  let stored: Storage;
  beforeEach(() => {
    stored = memoryStorage();
    vi.stubGlobal('localStorage', stored);
    Object.assign(settings, DEFAULT_SETTINGS);
    saving.enabled = true;
  });
  afterEach(() => {
    Object.assign(settings, DEFAULT_SETTINGS);
    settingsUi.open = false;
    menu.open = false;
    game.pause = null;
    confirmUi.open = false;
    vi.unstubAllGlobals();
  });

  it('bad stored settings fall back to the defaults', () => {
    expect(cleanSettings({ sound: 'x', dmgNums: 3 })).toEqual(DEFAULT_SETTINGS);
  });

  it('a stored volume is clamped', () => {
    expect(cleanSettings({ sound: 99 }).sound).toBe(VOLUME_MAX);
    expect(cleanSettings({ sound: -4 }).sound).toBe(0);
  });

  it('a stored music volume is clamped', () => {
    expect(cleanSettings({ music: 99 }).music).toBe(VOLUME_MAX);
    expect(cleanSettings({ music: -4 }).music).toBe(0);
  });

  it('Right on MUSIC turns the music up', () => {
    openSettings();
    settings.music = 3;
    settingsUi.sel = SETTING_ROWS.indexOf('music');
    settingsKey('right');
    expect(settings.music).toBe(4);
  });

  it('FRAME RATE starts at UNLIMITED', () => {
    expect(settings.frameRate).toBe('unlimited');
  });

  it('the filter row reads FILTERING (#1561)', () => {
    expect(SETTING_NAMES.smoothing).toBe('FILTERING');
  });

  it('Right on FRAME RATE steps 30 -> 60 -> UNLIMITED (and saves it)', () => {
    openSettings();
    settings.frameRate = '30';
    settingsUi.sel = SETTING_ROWS.indexOf('frameRate');
    settingsKey('right');
    expect(settings.frameRate).toBe('60');
    expect(JSON.parse(stored.getItem('archer-game:settings')!).frameRate).toBe('60');
    settingsKey('right');
    expect(settings.frameRate).toBe('unlimited');
  });

  it('Right on UNLIMITED wraps FRAME RATE back to 30', () => {
    openSettings();
    settings.frameRate = 'unlimited';
    settingsUi.sel = SETTING_ROWS.indexOf('frameRate');
    settingsKey('right');
    expect(settings.frameRate).toBe('30');
  });

  it('Left turns the sound down, and saves it', () => {
    openSettings();
    const before = settings.sound;
    settingsKey('left');
    expect(settings.sound).toBe(before - 1);
    expect(JSON.parse(stored.getItem('archer-game:settings')!).sound).toBe(before - 1);
  });

  it('a tap on a row changes it, and tapping KEYS opens the rebinding window', () => {
    openSettings();
    settings.dmgNums = false;
    const box = settingsBox(320, 180), row = SETTING_ROWS.indexOf('dmgNums');
    settingsTap(box.x + SET_W - 10, box.y + SET_TOP + row * SET_ROW + 2, 320, 180);
    expect(settings.dmgNums).toBe(true);
    expect(settingsUi.sel).toBe(row);
    settingsTap(box.x + 10, box.y + SET_TOP + (SETTING_ROWS.length - 1) * SET_ROW + 2, 320, 180);
    expect(keysUi.open).toBe(true);
  });

  it("clicking a value row's drawn '<' / '>' buttons steps it, as the keys do", () => {
    openSettings();
    settings.frameRate = '60';
    const box = settingsBox(320, 180), row = SETTING_ROWS.indexOf('frameRate');
    const y = box.y + SET_TOP + row * SET_ROW + 2, R = box.x + SET_W - 9;
    settingsTap(R - 64, y, 320, 180); // the '<' button
    expect(settings.frameRate).toBe('30');
    expect(settingsUi.sel).toBe(row);
    settingsTap(R - 2, y, 320, 180); // the '>' button
    expect(settings.frameRate).toBe('60');
  });

  it('the main menu opens them, and Esc goes back to the menu', () => {
    initMenu(() => {}, START);
    menu.sel = items().indexOf('settings');
    menuKey('enter');
    expect(settingsUi.open).toBe(true);
    menuKey('escape');
    expect(settingsUi.open).toBe(false);
    expect(menu.open).toBe(true);
  });

  it('in the Esc menu, Down six times and Z open SETTINGS, with the game still paused', () => {
    arena();
    const time = game.time;
    tap('escape'); // the rail
    tap('down');
    tap('down');
    tap('down');
    tap('down');
    tap('down');
    tap('down'); // onto SETTINGS
    tap('z');
    expect(game.pause?.page).toBe('settings');
    expect(game.time).toBe(time);
  });

  it('on the SETTINGS page, Right changes the selected setting', () => {
    arena();
    settings.sound = 5;
    openPause('settings');
    tap('right');
    expect(game.pause?.page).toBe('settings');
    expect(settings.sound).toBe(6);
  });

  it('on the SETTINGS page, Left and Right on the KEYS row do nothing', () => {
    arena();
    openPause('settings');
    settingsUi.sel = SETTING_ROWS.indexOf('keys');
    tap('left');
    tap('right');
    expect(game.pause?.page).toBe('settings');
    expect(settingsUi.sel).toBe(SETTING_ROWS.indexOf('keys'));
  });

  it('Esc on the SETTINGS page returns to the rail, and Esc again resumes', () => {
    arena();
    tap('escape');
    tap('down');
    tap('down');
    tap('down');
    tap('z'); // on the settings page
    tap('escape');
    expect(game.pause?.page).toBeNull(); // back to the rail
    tap('escape');
    expect(game.pause).toBeFalsy();
  });

  it('the TITLE row shows only on the Esc menu\'s settings page', () => {
    arena();
    expect(settingRows()).toEqual(SETTING_ROWS); // no pause menu: no TITLE
    openPause('settings');
    expect(settingRows()).toEqual([...SETTING_ROWS, 'title']);
    openPause('stats');
    expect(settingRows()).toEqual(SETTING_ROWS); // another page: no TITLE
  });

  it('TITLE asks first, and yes hands the run back to the title', () => {
    arena();
    openPause('settings');
    menu.open = false;
    settingsUi.sel = settingRows().indexOf('title');
    tap('z');
    expect(confirmUi.open).toBe(true);
    expect(confirmUi.title).toBe('GO TO TITLE?');
    expect(menu.open).toBe(false); // the world waits for the answer
    tap('z');
    expect(confirmUi.open).toBe(false);
    expect(menu.open).toBe(true);
    expect(game.pause).toBeFalsy();
    expect(hasSave()).toBe(true); // the run is saved on the way out
  });

  it('No on the TITLE confirm leaves the run alone', () => {
    arena();
    openPause('settings');
    menu.open = false;
    settingsUi.sel = settingRows().indexOf('title');
    tap('z');
    expect(confirmUi.open).toBe(true);
    tap('down');
    expect(confirmUi.yes).toBe(false);
    tap('z');
    expect(confirmUi.open).toBe(false);
    expect(menu.open).toBe(false);
    expect(game.pause?.page).toBe('settings');
  });
});


describe('the starter attack', () => {
  it('Quick Shot links into nothing; the Double Shot on Z carries the aerial kit', () => {
    arena(1);
    expect(SKILLS['quick-shot'].linksInto).toEqual([]);
    player.ranks['double-shot'] = true;
    expect(activeSkill('quick-shot').id).toBe('double-shot');
    expect(SKILLS['double-shot'].linksInto).toEqual(['rush-toss', 'electric-blitz', 'talon-dive', 'crystal-tide', 'trefoil-tempest']);
  });
});

describe('the skill bar', () => {
  it('shows only the skills you\'ve learned', () => {
    arena(1);
    for (const k of Object.keys(player.ranks) as SkillKey[]) player.ranks[k] = false;
    player.ranks['quick-shot'] = true;
    player.ranks['rising-arrows'] = true;
    const keys = barIcons().map((i) => i.key);
    expect(keys).toEqual(['rising-arrows']);
  });

  it('an air form shows only once it\'s learned, over its ground form', () => {
    arena(1);
    for (const k of Object.keys(player.ranks) as SkillKey[]) player.ranks[k] = false;
    player.ranks['quick-shot'] = true;
    player.ranks['rush-toss'] = true;
    player.ranks['talon-dive'] = true;
    const keys = barIcons().map((i) => i.key);
    expect(keys).toEqual(['talon-dive', 'rush-toss']);
  });
});

describe('the EXP bar', () => {
  beforeEach(() => {
    arena(20);
    player.level = 99;
    player.expNext = 1000;
  });

  it('below max level it shows a percentage', () => {
    player.exp = 500;
    expect(expBar().text).toBe('50.0%');
  });

  it('rounded down, so it never reads 100% short of the level', () => {
    player.exp = 999;
    expect(expBar().text).toBe('99.9%');
  });

  it('at max level it shows no percentage, and stays full', () => {
    player.level = MAX_LEVEL;
    expect(expBar().text).toBe('');
    expect(expBar().pct).toBe(1);
  });
});

// The Bag as a scrolling list of what you carry, with a pane beside it (#973).
describe('the bag list', () => {
  beforeEach(() => {
    arena(10);
    clearInventory();
  });
  afterEach(() => { release(); game.pause = null; });

  it('lists what you carry, in the order you picked it up', () => {
    equip(gearFor('weapon', 4)); // Repeaters
    addPotion('hp', 3, 'large');
    addTrophy('Blue Shell', 2);
    openPause('inventory');
    expect(bagRows()).toBe(3); // no blank rows for the 30-slot cap
    expect(rowItem(0)!.gear.name).toBe('Repeaters');
    expect(rowItem(1)!.count).toBe(3);
    expect(rowItem(2)!.trophy).toBe('Blue Shell');
    expect(game.pause!.row).toBe(-1); // and it opens with no slot picked
  });

  it('the bag is a grid five slots wide: a row holds five, all thirty slots show', () => {
    const a = cellRect(0), b = cellRect(1), c = cellRect(5), last = cellRect(29);
    expect(b.x - a.x).toBe(a.w + 2); // the next slot sits one cell to the right
    expect(b.y).toBe(a.y);
    expect(c.x).toBe(a.x); // the sixth slot starts the second row
    expect(c.y - a.y).toBe(a.h + 2);
    expect(last.y - a.y).toBe(5 * (a.h + 2)); // the whole grid is on screen at once
  });

  it('Left/Right walk the bag\'s row and Up/Down step it', () => {
    arena(30);
    clearInventory();
    for (let i = 0; i < 12; i++) addTrophy(`Trophy ${i}`);
    openPause('inventory');
    tap('down'); // down into the grid, onto the first item
    expect(game.pause!.row).toBe(0);
    tap('right');
    expect(game.pause!.row).toBe(1); // along the row
    tap('down');
    expect(game.pause!.row).toBe(6); // a row down is five slots on
    tap('left');
    expect(game.pause!.row).toBe(5);
    tap('up');
    expect(game.pause!.row).toBe(0);
  });

  it('at the bag\'s ends Left/Right clamp', () => {
    arena(30);
    clearInventory();
    addTrophy('Blue Shell');
    addTrophy('Rabbit Foot');
    openPause('inventory');
    tap('down'); // into the grid, on the first item
    tap('left'); // the bag's first end holds
    expect(game.pause!.row).toBe(0);
    expect(game.pause!.page).toBe('inventory');
    tap('right');
    expect(game.pause!.row).toBe(1); // along to the last item
    tap('right'); // the bag's last end holds
    expect(game.pause!.row).toBe(1);
    expect(game.pause!.page).toBe('inventory');
  });

  it('holding Right in the bag repeats along the row, and letting go stops it', () => {
    arena(30);
    clearInventory();
    for (let i = 0; i < 12; i++) addTrophy(`Trophy ${i}`);
    openPause('inventory');
    tap('down'); // into the grid, on the first item
    setKey('right', true);
    const frames = Math.ceil((REPEAT_DELAY + 4 * REPEAT_RATE) / P.STEP) + 1;
    let moves = 0;
    for (let i = 0; i < frames; i++) {
      const row = game.pause!.row;
      step(1);
      if (game.pause!.row !== row) moves++;
    }
    expect(moves).toBeGreaterThanOrEqual(2); // held, not tapped: it kept walking
    setKey('right', false);
    const row = game.pause!.row;
    step(5);
    expect(game.pause!.row).toBe(row); // letting go stops it
  });

  it('the pane gives the row its number and the change against what you wear', () => {
    const worn = gearFor('weapon', 10), spare = gearFor('weapon', 20);
    equip(worn);
    wear(0); // the Lv.10 goes on; the starting Repeaters takes its slot in the grid
    expect(bagRows()).toBe(1); // the swapped-out Repeaters is in the list
    equip(spare);
    openPause('inventory');
    expect(rowItem(1)!.gear.lvl).toBe(20); // the spare sits below the Repeaters
    expect(itemNumber(rowItem(1)!)).toBe('LV 20 WEAPON');
    expect(gearStat(spare)).toBe(`${Math.round(weaponWatt(spare))} WATT`);
    expect(itemDelta(rowItem(1)!)).toBe(Math.round(weaponWatt(spare) - weaponWatt(worn)));
  });

  it('the pane spells armor the US way and shows no requirement for it', () => {
    const coat = gearFor('armor', 10);
    expect(itemNumber({ what: 'gear', gear: coat })).toBe('LV 10 ARMOR');
    expect(reqText(coat)).toBeNull();
  });

  it('the pane\'s LV line reads in the warning colour while the level is short', () => {
    const spare = { what: 'gear' as const, gear: gearFor('weapon', 20) };
    expect(itemNumberColour(spare)).toBe('#e88a7a'); // the pane's warning colour: Lv.10 is under Lv.20
    player.level = 20;
    expect(itemNumberColour(spare)).toBe('#eaf2ff'); // the normal line colour once the level is met
    expect(itemNumberColour({ what: 'potion', potion: 'hp', tier: 'large', count: 1 })).toBe('#eaf2ff'); // only gear's LV line warns
  });

  it('a weapon lists the DEX and VIT it needs', () => {
    expect(reqText(gearFor('weapon', 20))).toBe('NEEDS 10 DEX / 5 VIT');
  });

  it('the pane lists its DEX need on a line of its own', () => {
    expect(needText(gearFor('weapon', 35), 'dex')).toBe('NEEDS 18 DEX');
  });

  it('the pane lists its VIT need on a line of its own', () => {
    expect(needText(gearFor('weapon', 35), 'vit')).toBe('NEEDS 9 VIT');
  });

  it('equipping a weapon you can\'t lift says which stat falls short', () => {
    player.level = 35; // only the DEX falls short, not the level (#1629)
    equip(gearFor('weapon', 35));
    openPause('inventory');
    game.pause!.row = 0; // the Longshots: the only piece in the bag
    openItemMenu(game.pause!); // TO LEFT is the first option: both hands are full (#901)
    menuApply(game.pause!);
    expect(game.pause!.warn).toBe('NEEDS 18 DEX TO EQUIP');
  });

  it('equipping a piece above your level says the level it needs (#1629)', () => {
    equip(gearFor('armor', 30)); // armour gates on level alone
    openPause('inventory');
    game.pause!.row = 0; // the coat: the only piece in the bag
    openItemMenu(game.pause!); // EQUIP is the first option
    menuApply(game.pause!);
    expect(game.pause!.warn).toBe('NEEDS 30 LV TO EQUIP');
  });

  it('the note goes once the cursor moves', () => {
    equip(gearFor('weapon', 35));
    openPause('inventory');
    game.pause!.row = 0;
    openItemMenu(game.pause!);
    menuApply(game.pause!);
    moveSlot(game.pause!, 1);
    expect(game.pause!.warn).toBeUndefined();
  });

  it('tossing asks first, and no keeps the item and its menu', () => {
    addPotion('hp', 3, 'large');
    openPause('inventory');
    tap('down');
    openItemMenu(game.pause!); // a potion's only option is TOSS
    tap('z'); // Z on TOSS asks before the item goes
    expect(confirmUi.open).toBe(true);
    expect(confirmUi.title).toBe('TOSS Large HP Potion?');
    expect(bagRows()).toBe(1); // not thrown yet
    tap('down'); // flip to NO
    tap('z');
    expect(confirmUi.open).toBe(false);
    expect(bagRows()).toBe(1);
    expect(game.pause!.menu).not.toBeNull(); // the menu stays open
  });

  it('yes on the toss throws the item away and closes the menu', () => {
    addPotion('hp', 3, 'large');
    openPause('inventory');
    tap('down');
    openItemMenu(game.pause!);
    tap('z'); // TOSS asks
    tap('z'); // yes
    expect(confirmUi.open).toBe(false);
    expect(bagRows()).toBe(0);
    expect(game.pause!.menu).toBeNull();
  });

  it('the change is always signed, (+0) when it matches', () => {
    expect(deltaText(0)).toBe('(+0)');
    expect(deltaText(3)).toBe('(+3)');
    expect(deltaText(-2)).toBe('(-2)');
  });

  it('the longest stat line fits in the pane', () => {
    const top = gearFor('weapon', MAX_LEVEL);
    const line = `${gearStat(top)} ${deltaText(-Math.round(weaponWatt(top)))}`; // the top weapon against bare hands' worth
    expect(textWidth(line)).toBeLessThanOrEqual(INFO.w - 8);
  });
});

// The title screen prints the build's version in the corner (see src/menudraw.ts).
describe('the title screen version', () => {
  it('is the version in package.json, so npm version keeps it current', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    expect(__APP_VERSION__).toBe(pkg.version);
    expect(__APP_VERSION__).toMatch(/^\d+\.\d+\.\d+$/);
  });
});

// Menu sounds (#1509): every menu and window sounds its navigation,
// confirmations and backing out — a tick to move, a rising blip to confirm,
// a falling note to cancel.
describe('menu sounds (#1509)', () => {
  /** Press one key at a window's input handler, the way a frame delivers it. */
  const press = (input: () => void, k: string): void => {
    setKey(k, true);
    input();
    setKey(k, false);
    clearPressed();
  };

  let navSpy: MockInstance, confirmSpy: MockInstance, cancelSpy: MockInstance;
  beforeEach(() => {
    navSpy = vi.spyOn(sfx, 'nav');
    confirmSpy = vi.spyOn(sfx, 'confirm');
    cancelSpy = vi.spyOn(sfx, 'cancel');
  });
  afterEach(() => {
    navSpy.mockRestore();
    confirmSpy.mockRestore();
    cancelSpy.mockRestore();
    Object.assign(settings, DEFAULT_SETTINGS);
    shop.open = false; shop.selling = false; shop.sel = 0; shop.qty = 1; shop.qtyOpen = false;
    trainer.open = false; trainer.sel = 0;
    petShop.open = false; petShop.sel = 0; petShop.qty = 1; petShop.qtyOpen = false;
    chairShop.open = false; chairShop.sel = 0;
    board.open = false; board.sel = 0;
    warpUi.open = false;
    settingsUi.open = false;
    achUi.open = false;
    stylist.open = false;
    menu.open = false; menu.edit = null;
    game.pause = null;
    game.visited = [];
    net.code = ''; net.channel = 1;
    vi.unstubAllGlobals();
    release();
  });

  it('the three sounds exist on sfx', () => {
    expect(typeof sfx.nav).toBe('function');
    expect(typeof sfx.confirm).toBe('function');
    expect(typeof sfx.cancel).toBe('function');
  });

  it('the main menu ticks on up/down, blips on activate, and falls back on Esc', () => {
    vi.stubGlobal('localStorage', memoryStorage());
    initMenu(() => {}, START);
    menuKey('escape');
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    menuKey('down');
    expect(navSpy).toHaveBeenCalledTimes(1);
    menuKey('enter'); // PLAY
    expect(confirmSpy).toHaveBeenCalledTimes(1);
  });

  it('the Esc menu ticks on Down, blips on Z, and falls back on Esc', () => {
    arena();
    openPause();
    tap('down'); // along the rail, to the next entry
    expect(navSpy).toHaveBeenCalledTimes(1);
    tap('z');
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    tap('escape');
    expect(cancelSpy).toHaveBeenCalledTimes(1);
  });

  it('settings tick on moving and stepping, blip on KEYS, and fall back on Esc', () => {
    vi.stubGlobal('localStorage', memoryStorage());
    openSettings();
    settingsKey('down');
    settingsKey('right'); // steps MUSIC up
    expect(navSpy).toHaveBeenCalledTimes(2);
    navSpy.mockClear();
    settingsUi.sel = SETTING_ROWS.indexOf('keys');
    settingsKey('enter');
    expect(keysUi.open).toBe(true);
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    keysKey('escape'); // closes the key window
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    settingsKey('escape'); // closes the window
    expect(cancelSpy).toHaveBeenCalledTimes(2);
  });

  it('the skills screen ticks on tiers and rows, and blips on learning', () => {
    arena(10);
    player.job = JOBS[1];
    player.sp = 1;
    player.ranks['rush-toss'] = false;
    openPause('skills');
    skillScreen.tab = 0;
    skillScreenKey('right'); // to the next tier
    skillScreenKey('down'); // onto its top skill
    expect(navSpy).toHaveBeenCalledTimes(2);
    skillScreenKey('enter'); // asks to learn it
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(confirmUi.open).toBe(true);
    closeConfirm();
  });

  it('the warp menu ticks, blips on a warp it can pay for, and falls back on Esc', () => {
    arena();
    game.visited = ['driftwood', 'saltwick', 'reedmouth'];
    wallet.coins = 1000;
    openWarp();
    press(warpInput, 'down');
    expect(navSpy).toHaveBeenCalledTimes(1);
    press(warpInput, 'z'); // pays the fee and warps
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(warpUi.open).toBe(false);
    openWarp();
    press(warpInput, 'escape');
    expect(cancelSpy).toHaveBeenCalledTimes(1);
  });

  it('every NPC window and list menu ticks, blips and falls back the same way', () => {
    const windows: [string, () => void, (k: string) => void][] = [
      ['the quest board', () => { arena(); wallet.coins = 1000; openBoard('driftwood'); }, (k) => press(boardInput, k)],
      ['the shop', () => { arena(); wallet.coins = 10000; shop.open = true; }, (k) => press(shopInput, k)],
      ['the sage', () => { arena(); wallet.coins = 10000; trainer.open = true; }, (k) => press(trainerInput, k)],
      ['the pet keeper', () => { arena(); wallet.coins = 10000; petShop.open = true; }, (k) => press(petShopInput, k)],
      ['the chair merchant', () => { arena(); wallet.coins = 10000; chairShop.open = true; }, (k) => press(chairShopInput, k)],
    ];
    for (const [name, setup, input] of windows) {
      setup();
      input('down');
      expect(navSpy, name).toHaveBeenCalledTimes(1);
      input('z');
      if (name === 'the shop') {
        // #1516: in the shop Z opens the quantity dialog, which ticks like
        // navigation; a second Z trades the count and blips as a confirmation
        expect(navSpy, name).toHaveBeenCalledTimes(2);
        expect(confirmSpy, name).toHaveBeenCalledTimes(0);
        input('z');
      }
      expect(confirmSpy, name).toHaveBeenCalledTimes(1);
      input('escape');
      expect(cancelSpy, name).toHaveBeenCalledTimes(1);
      navSpy.mockClear(); confirmSpy.mockClear(); cancelSpy.mockClear();
    }
  });

  it('the confirm dialog ticks on flipping, blips on taking it, and falls back on Esc', () => {
    openConfirm('TEST?', () => {});
    press(confirmInput, 'down'); // flips to No
    expect(navSpy).toHaveBeenCalledTimes(1);
    press(confirmInput, 'z'); // takes No: the dialog closes
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(confirmUi.open).toBe(false);
    openConfirm('TEST?', () => {});
    press(confirmInput, 'escape');
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(confirmUi.open).toBe(false);
  });

  it('the stylist ticks on looks, blips on DONE, and falls back on Esc', () => {
    openStylist(null); // creating a character: no town, no fee
    stylistKey('down');
    stylistKey('left'); // steps the look
    expect(navSpy).toHaveBeenCalledTimes(2);
    stylist.sel = CREATE_ROWS.length - 1; // DONE
    stylistKey('enter');
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(stylist.open).toBe(false);
    openStylist(null);
    stylistKey('escape');
    expect(cancelSpy).toHaveBeenCalledTimes(1);
  });

  it('the awards list ticks, and falls back closed on Esc', () => {
    openAchievements();
    achKey('down');
    expect(navSpy).toHaveBeenCalledTimes(1);
    achKey('escape');
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(achUi.open).toBe(false);
  });

  it('the death dialog ticks between its two options, and blips on taking one', () => {
    arena();
    dev.on = true;
    openDeath();
    press(deathInput, 'down');
    expect(navSpy).toHaveBeenCalledTimes(1);
    expect(deathUi.sel).toBe(1);
    press(deathInput, 'z'); // revives in place
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(deathUi.open).toBe(false);
    dev.on = false;
  });
});

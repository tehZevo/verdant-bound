import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { arena, climb, dummy, ground, memoryStorage, release, step, tap } from './helpers';
import {
  addChat, bubbleFor, bubbleMs, chat, CHAT_MAX, cleanChat, clearBubbles, LOG_SHOW_MS, logLines, SELF, wrap } from '../src/chat';
import {
  CHEER, cheer, cheerLeftMs, cheersLeft, cheerTarget, expMult, loadCheer, nextCheerMs, spendCheer } from '../src/cheer';
import { killMob } from '../src/combat';
import { newTrack, Recorder } from '../src/ghost';
import { cheerPlayer, gotBonus, gotCheer, gotPartyInvite, partyCount, partyInvite, partyLeave, roster, say } from '../src/net';
import { PARTY, party, partyAction, partyTarget, leaveParty, queueGold, queueKillExp, takeBonus, vitalsNow } from '../src/party';
import type { Vitals } from '../src/types';
import { snapshot } from '../src/save';
import { game, gotoPlace, player } from '../src/state';
import { ctx } from '../src/canvas';
import { render } from '../src/render';
import { poseCycle } from '../src/archer';
import { HATS } from '../src/hatart';
import {
  CLIMB, DIVE, FALL, FEMALE_CLIMB, FEMALE_DIVE, FEMALE_FALL, FEMALE_IDLE, FEMALE_JUMP, FEMALE_RUSH, FEMALE_SHOOT, FEMALE_SHOOT_UP, FEMALE_SPIN, FEMALE_WALK, IDLE, JUMP,
  FEMALE_PRONE, FEMALE_ROLL, FEMALE_SIT, PRONE, ROLL, RUSH, SHOOT, SHOOT_UP, SIT, SPIN, LAYER_PAD, stackRows, WALK, withFace,
  FEMALE_HAIRS, LAYER_H, LAYER_W, MALE_HAIRS, ROLL_OX, ROLL_OY, ROLL_SQ,
} from '../src/layered';
import { BLINK_GAP_MAX, BLINK_GAP_MIN, BLINK_MS, blinking, clearEmotes, EMOTE_CD_MS, EMOTE_MS, EMOTES, emoteFor, emotes } from '../src/emotes';
import { hurtPlayer } from '../src/boss';
import { dev } from '../src/dev';
import { shop, wallet } from '../src/economy';
import { BASIC, cleanLook, DEFAULT_LOOK, EYES, HAT_NAMES, LOOK_COUNTS, lookCount, myLook, SCARF_HAT, setMyLook, STYLE_NAMES, stepLook } from '../src/look';
import { disabled, initMenu, items, lookLocked, menu, menuKey } from '../src/menu';
import { npcFrame } from '../src/npcart';
import { rowValue } from '../src/stylistdraw';
import { BASE_W } from '../src/viewsize';
import { tinyWidth } from '../src/tinyfont';
import { layerPalette } from '../src/layered';
import { HELD_XBOW } from '../src/heldart';
import { GEAR_LADDER } from '../src/gear';
import { clearSave, save } from '../src/save';
import {
  CREATE_ROWS, openStylist, ST_ARROW_L, ST_VALUE_X, ST_TOWN_W, ST_W, ST_ROWS_W, ST_TOP, stylist, stylistBox, stylistRows,
  STYLIST_ROWS, stylistTap, townOptions } from '../src/stylist';
import { confirmUi } from '../src/confirm';
import { clearUnlocks, isBasic, isUnlocked, offeredAt, TOWN_LOOKS, UNCOVER_PRICE, unlockExtras } from '../src/townlooks';
import { outside, placeName, roomOf, START, TOWNS } from '../src/world';
import { drawPortalLabel } from '../src/drawworld';
import {
  achKey, achUi, bump, cleanRecord, clearAchievements, GOLD_OUTFIT, isDone, isWorn, openAchievements,
  record, runBonus, titleOf, toggleTitle, visitArea, wornTitle, wornTitleName } from '../src/achievements';
import { myName } from '../src/presence';
import { damage } from '../src/combat';

import { COIN_LIFE, drops } from '../src/economy';
import { startRun } from '../src/save';


// What your archer looks like, the chat log, and the awards that track a run.

describe('text chat', () => {
  beforeEach(() => {
    chat.log.length = 0;
    clearBubbles();
  });
  afterEach(() => {
    chat.typing = false;
    chat.log.length = 0;
    clearBubbles();
  });

  it('keeps only what the font can draw, upper-cased and capped', () => {
    expect(cleanChat('  hi, there!  \u{1F600} ok?')).toBe('HI, THERE! OK?');
    expect(cleanChat('x'.repeat(200)).length).toBe(CHAT_MAX);
    expect(cleanChat('   ')).toBe('');
  });

  it('wraps on words, and blank lines are not sent', () => {
    expect(wrap('HELLO THERE FRIEND', 11)).toEqual(['HELLO THERE', 'FRIEND']);
    expect(wrap('A'.repeat(25), 10).length).toBe(3);
    say('   ');
    expect(chat.log.length).toBe(0);
  });

  it('old lines leave the log, unless you are typing', () => {
    const t = 1e6;
    addChat('peer1', 'BOB', 'HI', '#ff0000', t);
    const later = t + LOG_SHOW_MS + 1;
    expect(logLines(later).some((l) => l.id === 'peer1')).toBe(false);
    chat.typing = true;
    expect(logLines(later).some((l) => l.id === 'peer1')).toBe(true);
  });
});

describe('cheers (/cheer <player> gives them +10% EXP)', () => {
  beforeEach(() => loadCheer(null));
  afterEach(() => {
    loadCheer(null);
    roster.clear();
  });

  it('/cheer lines are read as cheers, anything else is chat', () => {
    expect(cheerTarget('/cheer Robin')).toBe('Robin');
    expect(cheerTarget('  /CHEER  ')).toBe('');
    expect(cheerTarget('/cheerful')).toBe(null);
    expect(cheerTarget('cheer robin')).toBe(null);
  });

  it('one comes back an hour after you first spend from a full stock', () => {
    const t = 1_000_000_000_000;
    spendCheer(t);
    spendCheer(t + 1);
    spendCheer(t + 2);
    expect(nextCheerMs(t + 60_000)).toBe(CHEER.RECHARGE_MS - 60_000);
    expect(cheersLeft(t + CHEER.RECHARGE_MS - 1)).toBe(0);
    expect(cheersLeft(t + CHEER.RECHARGE_MS)).toBe(1);
    expect(cheersLeft(t + 2.5 * CHEER.RECHARGE_MS)).toBe(2);
    expect(cheersLeft(t + 9 * CHEER.RECHARGE_MS)).toBe(3);
  });

  describe('cheering someone', () => {
    function robinAndRobertAreHere(): void {
      roster.names.set('p1', 'ROBIN');
      roster.tracks.set('p1', newTrack());
      roster.names.set('p2', 'ROBERT');
      roster.tracks.set('p2', newTrack());
    }

    it('a name must match exactly one player in the channel', () => {
      robinAndRobertAreHere();
      cheerPlayer('rob'); // two start with it: not a match
      expect(cheersLeft()).toBe(3);
      cheerPlayer('robi'); // one does
      expect(cheersLeft()).toBe(2);
      expect(chat.log.at(-1)?.text).toBe('YOU CHEERED ROBIN! 2 LEFT');
    });

    it('someone not in your channel says so, and costs nothing', () => {
      cheerPlayer('robin');
      expect(cheersLeft()).toBe(3);
      expect(chat.log.at(-1)?.text.startsWith('NO PLAYER ROBIN')).toBe(true);
    });

    it('with none left, you hear when the next comes back', () => {
      robinAndRobertAreHere();
      for (const name of ['ROBERT', 'robin', 'robin', 'robin']) cheerPlayer(name);
      expect(cheersLeft()).toBe(0);
      expect(chat.log.at(-1)?.text).toBe('NO CHEERS LEFT · NEXT IN 60M');
    });

    it('a /cheer line is never said aloud', () => {
      robinAndRobertAreHere();
      say('/cheer robin');
      expect(chat.log.some((l) => l.id === SELF)).toBe(false);
      expect(bubbleFor(SELF, performance.now())).toBeFalsy();
    });
  });

  describe('being cheered', () => {
    /** The EXP from killing one enemy worth 100. */
    function expFromAKill(): number {
      const m = game.mobs.find((x) => !x.training)!;
      m.exp = 100;
      const before = player.exp;
      killMob(m);
      return player.exp - before;
    }

    beforeEach(() => {
      release();
      gotoPlace(climb(2));
      player.level = 10;
      player.exp = 0;
      player.expNext = 1e9;
    });

    it('gives +10% EXP on kills, and says who', () => {
      expect(expMult()).toBe(1);
      expect(cheerLeftMs()).toBe(0);
      expect(expFromAKill()).toBe(100);
      gotCheer('robin');
      expect(expFromAKill()).toBe(110);
      expect(chat.log.at(-1)?.text).toBe('ROBIN CHEERED YOU! +10% EXP FOR 30M');
      expect(cheer.from).toBe('ROBIN');
    });

    it('cheers and the buff are saved', () => {
      gotCheer('robin');
      const saved = snapshot().cheer;
      expect(saved.until).toBeGreaterThan(Date.now());
      loadCheer(null);
      expect(cheerLeftMs()).toBe(0);
      loadCheer(saved);
      expect(cheerLeftMs()).toBeGreaterThan(0);
    });
  });
});

// Parties (#1406): share vitals and a 10% kill/gold bonus among party members.
describe('parties (/party invite <player> shares vitals and a 10% bonus)', () => {
  beforeEach(() => {
    loadCheer(null); // no cheer buff: the shared EXP below is the plain 10%
    leaveParty();
    roster.clear();
    chat.log.length = 0;
  });
  afterEach(() => {
    leaveParty();
    roster.clear();
    chat.log.length = 0;
  });

  it('/party lines are read as party commands, anything else is chat', () => {
    expect(partyTarget('/party invite Robin')).toBe('invite Robin');
    expect(partyTarget('  /PARTY  ')).toBe('');
    expect(partyTarget('/partytime')).toBe(null);
    expect(partyTarget('party robin')).toBe(null);
    expect(partyAction('invite Robin')).toEqual({ what: 'invite', name: 'Robin' });
    expect(partyAction('LEAVE')).toEqual({ what: 'leave' });
    expect(partyAction('')).toBe(null);
    expect(partyAction('dance')).toBe(null);
  });

  describe('inviting', () => {
    function robinIsHere(): void {
      roster.names.set('p1', 'ROBIN');
      roster.tracks.set('p1', newTrack());
    }

    it('a solo player\'s invite forms a party they lead', () => {
      robinIsHere();
      partyInvite('robin');
      expect(party.id.length).toBeGreaterThan(0);
      expect(party.since).toBeGreaterThan(0);
      expect(chat.log.at(-1)?.text).toBe('YOU INVITED ROBIN!');
    });

    it('someone not in your channel says so, and costs nothing', () => {
      partyInvite('robin');
      expect(party.id).toBe('');
      expect(chat.log.at(-1)?.text.startsWith('NO PLAYER ROBIN')).toBe(true);
    });

    it('only the leader can invite, and the leadership moves when they do', () => {
      robinIsHere();
      // Robin formed the party and joined before us: our invite is refused
      party.id = 'abc'; party.since = 2000;
      roster.parties.set('p1', 'abc'); roster.joined.set('p1', 1000);
      partyInvite('robin');
      expect(chat.log.at(-1)?.text).toBe('ONLY THE PARTY LEADER CAN INVITE');
      // ...until Robin's join time is the later one, and we lead
      roster.joined.set('p1', 3000);
      partyInvite('robin');
      expect(chat.log.at(-1)?.text).toBe('YOU INVITED ROBIN!');
      expect(party.id).toBe('abc'); // ...inviting into the same party
    });

    it('a full party turns invites away', () => {
      party.id = 'abc'; party.since = 1;
      for (let i = 0; i < PARTY.MAX - 1; i++) {
        roster.names.set(`p${i}`, `P${i}`);
        roster.tracks.set(`p${i}`, newTrack());
        roster.parties.set(`p${i}`, 'abc');
        roster.joined.set(`p${i}`, 2);
      }
      expect(partyCount()).toBe(PARTY.MAX);
      partyInvite('p0');
      expect(chat.log.at(-1)?.text).toBe(`PARTY IS FULL - ${PARTY.MAX} MEMBERS`);
    });

    it('/party with no known action shows its usage', () => {
      say('/party');
      expect(chat.log.at(-1)?.text).toBe('PARTY INVITE <PLAYER> · PARTY LEAVE');
    });

    it('a /party line is never said aloud', () => {
      robinIsHere();
      say('/party invite robin');
      expect(chat.log.some((l) => l.id === SELF)).toBe(false);
      expect(bubbleFor(SELF, performance.now())).toBeFalsy();
    });
  });

  describe('being invited', () => {
    it('an invite joins the party, the leader staying ahead', () => {
      gotPartyInvite('ROBIN', { id: 'abc', y: 1000 });
      expect(party.id).toBe('abc');
      expect(party.since).toBeGreaterThan(1000);
      expect(chat.log.at(-1)?.text).toBe('ROBIN INVITED YOU TO A PARTY');
    });

    it('a re-invite to the same party changes nothing', () => {
      gotPartyInvite('ROBIN', { id: 'abc', y: 1000 });
      const since = party.since;
      gotPartyInvite('ROBIN', { id: 'abc', y: 1000 });
      expect(party.since).toBe(since);
    });

    it('an invite to another party replaces ours', () => {
      gotPartyInvite('ROBIN', { id: 'abc', y: 1000 });
      gotPartyInvite('ROBERT', { id: 'xyz', y: 500 });
      expect(party.id).toBe('xyz');
    });

    it('junk invites are ignored', () => {
      gotPartyInvite('ROBIN', { id: '', y: 1 });
      expect(party.id).toBe('');
      gotPartyInvite('ROBIN', {} as never);
      expect(party.id).toBe('');
      expect(chat.log.length).toBe(0);
    });
  });

  describe('leaving', () => {
    it('you leave, and hear when there was nothing to leave', () => {
      party.id = 'abc'; party.since = 1;
      partyLeave();
      expect(party.id).toBe('');
      expect(chat.log.at(-1)?.text).toBe('YOU LEFT THE PARTY');
      partyLeave();
      expect(chat.log.at(-1)?.text).toBe('YOU ARE NOT IN A PARTY');
    });

    it('/party leave routes to it', () => {
      party.id = 'abc'; party.since = 1;
      say('/party leave');
      expect(party.id).toBe('');
      expect(chat.log.at(-1)?.text).toBe('YOU LEFT THE PARTY');
    });
  });

  describe('sharing a member\'s kill and pickups', () => {
    beforeEach(() => {
      release();
      gotoPlace(climb(2));
      player.level = 10;
      player.exp = 0;
      player.expNext = 1e9;
      wallet.coins = 0;
    });

    it('a kill in the party is queued for the others, and pays them 10%', () => {
      party.id = 'abc'; party.since = 1;
      const m = game.mobs.find((x) => !x.training)!;
      m.exp = 100;
      const before = player.exp;
      killMob(m); // our kill: it pays us, and queues the party's share
      expect(player.exp - before).toBe(100);
      expect(takeBonus(1000)).toEqual({ x: 100, g: 0 }); // ...the batch to send
      gotBonus({ p: 'abc', x: 100, g: 0 }); // a member receives it: +10%
      expect(player.exp - before).toBe(110);
    });

    it('gold picked up in the party pays the others 10%', () => {
      party.id = 'abc'; party.since = 1;
      queueGold(50);
      expect(takeBonus(1000)).toEqual({ x: 0, g: 50 });
      gotBonus({ p: 'abc', x: 0, g: 50 });
      expect(wallet.coins).toBe(5);
    });

    it('a bonus from another party is ignored', () => {
      party.id = 'abc'; party.since = 1;
      gotBonus({ p: 'xyz', x: 100, g: 100 });
      expect(player.exp).toBe(0);
      expect(wallet.coins).toBe(0);
    });

    it('one message carries the batch, at most once a second', () => {
      party.id = 'abc'; party.since = 1;
      queueKillExp(100);
      queueGold(20);
      expect(takeBonus(1000)).toEqual({ x: 100, g: 20 });
      queueKillExp(50);
      expect(takeBonus(1500)).toBe(null); // too soon: the next send is due at 2000
      expect(takeBonus(2000)).toEqual({ x: 50, g: 0 });
    });

    it('a flooded or junk bonus is clamped', () => {
      party.id = 'abc'; party.since = 1;
      gotBonus({ p: 'abc', x: 1e12, g: 1e12 });
      expect(player.exp).toBe(PARTY.X_CAP / 10);
      expect(wallet.coins).toBe(PARTY.G_CAP / 10);
      gotBonus({ p: 'abc', x: -5, g: NaN });
      expect(player.exp).toBe(PARTY.X_CAP / 10); // the junk paid nothing
      expect(wallet.coins).toBe(PARTY.G_CAP / 10);
    });
  });

  it('vitals describe our HP, MP and statuses', () => {
    player.hp = 50; player.mp = 20;
    player.effects = [{ kind: 'poison', t: 1, tick: 1 }];
    const v = vitalsNow();
    expect(v.h).toBe(50);
    expect(v.hm).toBe(player.hpMax);
    expect(v.m).toBe(20);
    expect(v.mm).toBe(player.mpMax);
    expect(v.st).toEqual(['poison']);
    player.effects.length = 0;
  });

  it('the motion packet carries our vitals to the party', () => {
    const rec = new Recorder();
    const vit: Vitals = { h: 50, hm: 100, m: 20, mm: 50, st: ['burn'] };
    const p = rec.tick(1000, 300, 200, 0, 0, 'idle', 1, 'ME', undefined, vit)!;
    expect(p.vit).toEqual(vit);
    // no party: the packet simply has none
    expect(rec.tick(1400, 300, 200, 0, 0, 'idle', 1, 'ME')!.vit).toBeUndefined();
  });
});

// Your archer's look: the stylist that changes it, and the sprites it paints.
describe('looks: hair style, hair colour, skin, eyes and outfit', () => {
  it('a bad saved look falls back to the default, a good one is kept', () => {
    expect(cleanLook({ style: 99, hair: -1, skin: 'x' })).toEqual(DEFAULT_LOOK);
    expect(cleanLook({ style: 2, hair: 3, skin: 1, outfit: 4 }).hair).toBe(3);
  });

  it('stepping a look wraps around', () => {
    expect(stepLook(DEFAULT_LOOK, 'style', -1).style).toBe(lookCount('style', DEFAULT_LOOK.body) - 1);
  });

  it('a fresh archer has black eyes', () => {
    expect(EYES[DEFAULT_LOOK.eyes]).toEqual(EYES[0]);
  });

  it('the eye colour paints the iris and its dark top', () => {
    const pal = layerPalette({ ...DEFAULT_LOOK, eyes: 2 });
    expect(pal.E).toBe(EYES[2][0]);
    expect(pal.b).toBe(EYES[2][1]);
  });
});

describe('town extras (each town\'s stylist sells its own, which buying unlocks everywhere)', () => {
  const extras = Object.values(TOWN_LOOKS).flat();
  /** An extra's unlock id: a style is per body, colours are shared. */
  const ids = extras.map((e) => (e.k === 'style' ? `style:${e.body}:${e.i}` : `${e.k}:${e.i}`));

  it('extras are real looks, and a hair extra is offered by one town only', () => {
    const hairIds = ids.filter((id) => !id.startsWith('eyes:'));
    expect(new Set(hairIds).size).toBe(hairIds.length);
    for (const e of extras) {
      expect(e.i).toBeLessThan(lookCount(e.k, e.body ?? 0));
      expect(isBasic(e.k, e.i)).toBe(false);
    }
  });

  it('every town offers two eye colours', () => {
    for (const town of Object.keys(TOWN_LOOKS)) {
      const eyes = TOWN_LOOKS[town].filter((e) => e.k === 'eyes');
      expect(eyes.length, town).toBe(2);
    }
  });

  it('between them they cover every style and colour that isn\'t basic', () => {
    for (const kind of ['hair', 'eyes'] as const) {
      for (let i = 0; i < LOOK_COUNTS[kind]; i++) if (!isBasic(kind, i)) expect(ids).toContain(`${kind}:${i}`);
    }
    for (const body of [0, 1]) {
      for (let i = 0; i < lookCount('style', body); i++) if (!isBasic('style', i)) expect(ids).toContain(`style:${body}:${i}`);
    }
  });

  it('every style extra names the body it is for', () => {
    for (const e of extras.filter((x) => x.k === 'style')) expect(e.body).toBeDefined();
  });

  describe('a hair style is bought for one body only', () => {
    beforeEach(() => clearUnlocks());

    it('Bower Hamlet sells her Twin Tails', () => {
      expect(offeredAt('Bower Hamlet')('style', 2, 0)).toBe(true);
    });

    it('Bower Hamlet does not sell his Spiky', () => {
      expect(offeredAt('Bower Hamlet')('style', 2, 1)).toBe(false);
    });

    it('Saltwick Port sells his Spiky', () => {
      expect(offeredAt('Saltwick Port')('style', 2, 1)).toBe(true);
    });

    it('Banneret Keep sells her Twin Drills', () => {
      expect(offeredAt('Banneret Keep')('style', 3, 0)).toBe(true);
    });

    it('buying her Twin Tails unlocks them for her', () => {
      unlockExtras([TOWN_LOOKS['Bower Hamlet'][0]], 0);
      expect(isUnlocked('style', 2, 0)).toBe(true);
    });

    it('buying her Twin Tails does not unlock his Spiky', () => {
      unlockExtras([TOWN_LOOKS['Bower Hamlet'][0]], 0);
      expect(isUnlocked('style', 2, 1)).toBe(false);
    });
  });
});

// Looks kept from before she started in the scarf (#1510): a fresh module each time,
// so myLook reads what's kept on the device.
describe('a kept look of hers is put in the scarf, once (#1510)', () => {
  /** Keep this look (and maybe the migration's mark), then load it as the game would. */
  async function loadKept(look: object, scarfed = false): Promise<number> {
    vi.stubGlobal('localStorage', memoryStorage());
    localStorage.setItem('archer-game:look', JSON.stringify(look));
    if (scarfed) localStorage.setItem('archer-game:look-scarfed', '1');
    vi.resetModules();
    const fresh = await import('../src/look');
    return fresh.myLook().hat;
  }
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

  it('hers, bareheaded, loads in the scarf', async () => {
    expect(await loadKept({ body: 0, hat: 0 })).toBe(SCARF_HAT);
  });

  it('hers, in another hat, loads in the scarf', async () => {
    expect(await loadKept({ body: 0, hat: 1 })).toBe(SCARF_HAT);
  });

  it('his stays as it was', async () => {
    expect(await loadKept({ body: 1, hat: 1 })).toBe(1);
  });

  it('once done, hers loads as kept (she can go uncovered after)', async () => {
    expect(await loadKept({ body: 0, hat: 0 }, true)).toBe(0);
  });
});

// The stylist's rows: every option's name fits between its row's '<' and '>' (#1608).
describe("the stylist's rows leave room for every name", () => {
  /** Each option's name on each look row, for both bodies. */
  const names = (): { label: string; what: string }[] => {
    const out: { label: string; what: string }[] = [];
    for (const body of [0, 1]) for (const k of ['body', 'style', 'hat'] as const) {
      for (let i = 0; i < lookCount(k, body); i++) {
        out.push({ label: rowValue({ ...DEFAULT_LOOK, body, [k]: i }, k).label, what: `${k} ${i} (body ${body})` });
      }
    }
    return out;
  };
  /** Offsets from R: where '<' ends, and where '>' starts. */
  const leftArrowEnd = -ST_ARROW_L + tinyWidth('<');
  const rightArrowStart = -tinyWidth('>');

  for (const { label, what } of names()) {
    it(`${what}: ${label} starts after '<'`, () => {
      expect(ST_VALUE_X - tinyWidth(label) / 2).toBeGreaterThan(leftArrowEnd);
    });

    it(`${what}: ${label} ends before '>'`, () => {
      expect(ST_VALUE_X + tinyWidth(label) / 2).toBeLessThan(rightArrowStart);
    });
  }

  it('the window still fits on the screen', () => {
    expect(ST_W).toBeLessThanOrEqual(BASE_W);
    expect(ST_TOWN_W).toBeLessThanOrEqual(BASE_W);
  });

  it('the town column fits the widest category name', () => {
    expect(tinyWidth('HAIR COLOUR')).toBeLessThan(68 - 4);
  });

  it('the option column fits an unowned option: its name and its price', () => {
    // the widest unowned label (UNCOVERED) beside the widest price (the 1M),
    // in the 110px column: the name starts 5px in, the price ends 3px short
    expect(5 + tinyWidth(HAT_NAMES[0])).toBeLessThan(110 - 3 - tinyWidth(`${UNCOVER_PRICE}G`));
  });
});

describe('the stylist', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
    setMyLook(DEFAULT_LOOK);
    clearUnlocks();
    clearSave();
    arena(1);
  });
  afterEach(() => {
    stylist.open = false;
    menu.open = false;
    confirmUi.open = false;
    setMyLook(DEFAULT_LOOK);
    clearUnlocks();
    clearSave();
    release();
    vi.unstubAllGlobals();
  });

  describe('from the main menu (making your archer)', () => {
    function openFromMenu(): void {
      initMenu(() => {}, START);
      menu.sel = items().indexOf('look');
      menuKey('enter');
    }

    it('LOOK opens the stylist on the BODY row, and Esc closes it, not the menu', () => {
      openFromMenu();
      expect(stylist.open).toBe(true);
      expect(stylist.sel).toBe(0);
      expect(stylist.town).toBe(null);
      expect(stylistRows()[0]).toBe('BODY');
      menuKey('escape');
      expect(stylist.open).toBe(false);
      expect(menu.open).toBe(true);
    });

    it('arrows step the picked row: the body, then the hair style, then the colour', () => {
      openFromMenu();
      menuKey('right');
      expect(myLook().body).toBe(1);
      menuKey('down');
      menuKey('right');
      expect(myLook().style).toBe(1);
      menuKey('down');
      menuKey('left');
      expect(myLook().hair).toBe(BASIC.hair! - 1);
      // the look is kept on this device
      expect(cleanLook(JSON.parse(localStorage.getItem('archer-game:look') ?? '{}')).hair).toBe(BASIC.hair! - 1);
    });

    it('switching her to him takes the scarf off (#1510)', () => {
      openFromMenu();
      menuKey('right');
      expect(myLook().hat).toBe(0);
    });

    it('switching him back to her puts the scarf back on (#1510)', () => {
      openFromMenu();
      menuKey('right');
      menuKey('right');
      expect(myLook().hat).toBe(SCARF_HAT);
    });

    it('tapping a row\'s right half steps it forward, the left half back; outside closes', () => {
      openFromMenu();
      const box = stylistBox(320, 180);
      const rowY = (i: number): number => box.y + ST_TOP + i * 14 + 3;
      const skin = myLook().skin;
      stylistTap(box.x + ST_ROWS_W - 10, rowY(3), 320, 180);
      expect(myLook().skin).toBe((skin + 1) % LOOK_COUNTS.skin);
      expect(stylist.sel).toBe(3);
      stylistTap(box.x + 10, rowY(3), 320, 180);
      expect(myLook().skin).toBe(skin);
      stylistTap(2, 2, 320, 180);
      expect(stylist.open).toBe(false);
    });

    it("clicking a look row's drawn '<' / '>' buttons steps it, as the keys do", () => {
      openFromMenu();
      const box = stylistBox(320, 180);
      const rowY = (i: number): number => box.y + ST_TOP + i * 14 + 3;
      const R = box.x + ST_ROWS_W - 9;
      const skin = myLook().skin;
      stylistTap(R - ST_ARROW_L + 2, rowY(3), 320, 180); // the '<' button
      expect(myLook().skin).toBe((skin + LOOK_COUNTS.skin - 1) % LOOK_COUNTS.skin);
      expect(stylist.sel).toBe(3);
      stylistTap(R - 2, rowY(3), 320, 180); // the '>' button
      expect(myLook().skin).toBe(skin);
    });

    it('once your archer is made (saved), the LOOK row is locked', () => {
      save();
      openFromMenu();
      expect(lookLocked()).toBe(true);
      expect(disabled('look')).toBe(true);
      expect(stylist.open).toBe(false);
    });
  });

  describe('in town', () => {
    /** The first full town: a rest keeps no salon (#1640). */
    const FULL_TOWN = { town: TOWNS.find((t) => !t.rest && !t.gate)!.id };
    const stylistNpc = () => game.floor.npcs!.find((n) => n.kind === 'stylist')!;
    /** The door into a town's salon (#1713), where the stylist keeps shop. */
    const salonDoor = () => game.floor.portals.find((q) => roomOf(q.to) === 'salon');
    const town = (): string => placeName(outside(game.floor.place));

    function visitStylist(): void {
      gotoPlace(FULL_TOWN);
      gotoPlace(salonDoor()!.to);
      const npc = stylistNpc();
      player.x = npc.x;
      player.y = npc.y - player.h;
      player.vx = 0;
      player.vy = 0;
      player.onGround = true;
      player.climb = null;
      tap('up');
    }

    it('every full town has a salon (a rest has none)', () => {
      for (const t of TOWNS) {
        gotoPlace({ town: t.id });
        if (t.rest) expect(salonDoor(), t.name).toBeFalsy();
        else expect(salonDoor(), t.name).toBeTruthy();
      }
    });

    it('the stylist stands in her salon, not out in the town', () => {
      gotoPlace(FULL_TOWN);
      expect(stylistNpc()).toBeFalsy();
      gotoPlace(salonDoor()!.to);
      expect(stylistNpc()).toBeTruthy();
    });

    it('Up beside the stylist opens the window: it knows the town, and there is no BODY row', () => {
      visitStylist();
      expect(stylist.open).toBe(true);
      expect(stylist.town).toBe(town());
      expect(stylistRows()[0]).toBe('HAIR');
      expect(stylistRows()).not.toContain('BODY');
    });

    it('the window opens on the HAIR category, with the looks you own listed', () => {
      visitStylist();
      expect(stylist.layer).toBe(0);
      expect(stylist.cat).toBe(0);
      expect(townOptions('style')).toEqual([0, 1]); // her two basic styles
    });

    it('Right climbs to the category column and switches category', () => {
      visitStylist();
      tap('right');
      expect(stylist.layer).toBe(1);
      expect(stylist.cat).toBe(1);
      tap('right');
      expect(stylist.cat).toBe(2);
      tap('left');
      expect(stylist.cat).toBe(1);
    });

    it('Up climbs to the column, and Z on a category opens its options on what you wear', () => {
      setMyLook({ ...DEFAULT_LOOK, hair: 3 });
      visitStylist();
      tap('up');
      expect(stylist.layer).toBe(1);
      tap('down'); // HAIR COLOUR
      tap('z');
      expect(stylist.layer).toBe(0);
      expect(stylist.sel).toBe(townOptions('hair').indexOf(3));
      tap('z'); // wear the red you already have: owned, free
      expect(myLook().hair).toBe(3);
      expect(confirmUi.open).toBe(false);
    });

    it('Z on an option you own wears it at once, free', () => {
      visitStylist();
      wallet.coins = 0;
      tap('down'); // the second hair style
      tap('z');
      expect(myLook().style).toBe(1);
      expect(confirmUi.open).toBe(false);
      expect(wallet.coins).toBe(0);
    });

    it('DONE closes the window, and Esc walks away', () => {
      visitStylist();
      for (let i = 0; i < 6; i++) tap('right'); // wrap the column round to DONE
      expect(stylist.cat).toBe(6);
      tap('z');
      expect(stylist.open).toBe(false);
      visitStylist();
      tap('escape');
      expect(stylist.open).toBe(false);
    });

    describe('hats', () => {
      /** Pick a hat option (look.hat `n`) in the HAT category. */
      function pickHat(n: number): void {
        stylist.cat = 5; // HAT
        stylist.sel = townOptions('hat').indexOf(n);
      }

      it('making your archer has no HAT row', () => {
        openStylist(null);
        expect(stylistRows()).not.toContain('HAT');
      });

      /** His look, bareheaded (hers starts in the scarf). */
      const HIS = { ...DEFAULT_LOOK, body: 1, hat: 0 };

      it('putting a hat on costs its price', () => {
        setMyLook(HIS);
        visitStylist();
        wallet.coins = HATS[0].price + 5;
        pickHat(1);
        tap('z');
        expect(confirmUi.title).toBe(`BUY ${HATS[0].name} FOR ${HATS[0].price}G?`);
        tap('z');
        expect(myLook().hat).toBe(1);
        expect(wallet.coins).toBe(5);
      });

      it('taking his hat off is free', () => {
        setMyLook({ ...HIS, hat: 5 });
        visitStylist(); // the worn crown is recorded as paid for
        wallet.coins = 0;
        pickHat(0);
        tap('z');
        expect(confirmUi.open).toBe(false);
        expect(myLook().hat).toBe(0);
        expect(wallet.coins).toBe(0);
      });

      it('the hatless option reads per body: hers UNCOVERED, his NO HAT (#1788)', () => {
        expect(rowValue({ ...DEFAULT_LOOK, body: 0, hat: 0 }, 'hat').label).toBe('UNCOVERED');
        expect(rowValue(HIS, 'hat').label).toBe('NO HAT');
      });

      describe('she starts in the scarf; going uncovered costs her 1M once (#1510)', () => {
        /** Her look, wearing the scarf, at the stylist with this much gold, uncovering. */
        function uncover(coins: number): void {
          setMyLook(DEFAULT_LOOK);
          visitStylist();
          wallet.coins = coins;
          pickHat(0); // UNCOVERED is the first hat option
          tap('z');
          if (confirmUi.open) tap('z'); // answer the ask, when there is one
        }

        it('the hatless option is called UNCOVERED', () => {
          expect(HAT_NAMES[0]).toBe('UNCOVERED');
        });

        it('a new archer of hers wears the scarf', () => {
          expect(HAT_NAMES[DEFAULT_LOOK.hat]).toBe('SCARF');
        });

        it('a look of hers with no hat kept loads in the scarf', () => {
          expect(cleanLook({ body: 0 }).hat).toBe(SCARF_HAT);
        });

        it('a look of his with no hat kept loads bareheaded', () => {
          expect(cleanLook({ body: 1 }).hat).toBe(0);
        });

        it('the first time, going uncovered takes her off the scarf', () => {
          setMyLook(DEFAULT_LOOK);
          visitStylist();
          wallet.coins = UNCOVER_PRICE + 5;
          pickHat(0);
          tap('z');
          expect(confirmUi.title).toBe(`GO UNCOVERED FOR ${UNCOVER_PRICE}G?`);
          tap('z');
          expect(myLook().hat).toBe(0);
        });

        it('the first time costs the 1M', () => {
          uncover(UNCOVER_PRICE + 5);
          expect(wallet.coins).toBe(5);
        });

        it('without the 1M she stays in the scarf', () => {
          uncover(UNCOVER_PRICE - 1);
          expect(myLook().hat).toBe(SCARF_HAT);
        });

        it('without the 1M her gold is kept', () => {
          uncover(UNCOVER_PRICE - 1);
          expect(wallet.coins).toBe(UNCOVER_PRICE - 1);
        });

        it('after paying once, going uncovered again is free', () => {
          uncover(UNCOVER_PRICE + 5);
          stylist.open = false;
          uncover(5);
          expect(myLook().hat).toBe(0);
          expect(wallet.coins).toBe(5);
        });

        it('paying the 1M earns WAS IT WORTH IT? and its Independent title (#1591)', () => {
          clearAchievements();
          uncover(UNCOVER_PRICE + 5);
          expect(isDone('uncover1')).toBe(true);
          expect(titleOf('uncover1')).toBe('Independent');
          expect(toggleTitle('uncover1')).toBe(true);
          expect(wornTitleName()).toBe('Independent');
        });
      });

      describe('the head coverings are hers only (#1478)', () => {
        const coverings = HATS.flatMap((h, i) => (h.body === 0 ? [i + 1] : []));

        it('there are three', () => {
          expect(coverings).toHaveLength(3);
        });

        it('her hat list includes them', () => {
          setMyLook(DEFAULT_LOOK);
          visitStylist();
          for (const c of coverings) expect(townOptions('hat'), String(c)).toContain(c);
        });

        it('his hat list skips them', () => {
          setMyLook(HIS);
          visitStylist();
          for (const c of coverings) expect(townOptions('hat'), String(c)).not.toContain(c);
        });

        it('a look of his wearing one loads bareheaded', () => {
          expect(cleanLook({ body: 1, hat: coverings[0] }).hat).toBe(0);
        });
      });

      it('without the gold for the hat, nothing changes', () => {
        setMyLook(HIS);
        visitStylist();
        wallet.coins = HATS[1].price - 1;
        pickHat(2);
        tap('z');
        tap('z');
        expect(myLook().hat).toBe(0);
        expect(wallet.coins).toBe(HATS[1].price -  1);
        expect(stylist.note).not.toBe('');
      });
    });

    describe('its own extra', () => {
      /** Open the window on the town's own extra, with `coins` in the purse. */
      function theExtra(coins = 0): { k: 'style' | 'hair' | 'eyes'; i: number; price: number } {
        gotoPlace(FULL_TOWN);
        const extra = TOWN_LOOKS[town()][0];
        setMyLook({ ...DEFAULT_LOOK, [extra.k]: extra.i - 1 });
        openStylist(town());
        stylist.cat = { style: 0, hair: 1, eyes: 3 }[extra.k];
        stylist.sel = townOptions(extra.k).indexOf(extra.i);
        wallet.coins = coins;
        return extra;
      }

      it('opening the window doesn\'t unlock it', () => {
        const extra = theExtra();
        expect(myLook()[extra.k]).toBe(extra.i - 1); // still the old colour
        tap('x');
        expect(stylist.open).toBe(false);
        expect(isUnlocked(extra.k, extra.i, DEFAULT_LOOK.body)).toBe(false);
      });

      it('buying it costs its price and unlocks it everywhere', () => {
        const extra = theExtra();
        wallet.coins = extra.price + 5;
        tap('z');
        expect(confirmUi.title).toContain(`${extra.price}G`);
        tap('z');
        expect(myLook()[extra.k]).toBe(extra.i);
        expect(wallet.coins).toBe(5);
        expect(offeredAt(null)(extra.k, extra.i, DEFAULT_LOOK.body)).toBe(true);
      });

      it('cancelling the ask leaves everything untouched', () => {
        const extra = theExtra();
        wallet.coins = extra.price + 5;
        tap('z');
        tap('x');
        expect(confirmUi.open).toBe(false);
        expect(myLook()[extra.k]).toBe(extra.i - 1);
        expect(wallet.coins).toBe(extra.price + 5);
        expect(isUnlocked(extra.k, extra.i, DEFAULT_LOOK.body)).toBe(false);
      });

      it('without the gold for it, nothing is bought', () => {
        const extra = theExtra();
        wallet.coins = extra.price - 1;
        tap('z');
        tap('z');
        expect(isUnlocked(extra.k, extra.i, DEFAULT_LOOK.body)).toBe(false);
        expect(wallet.coins).toBe(extra.price - 1);
        expect(stylist.note).not.toBe('');
      });

      it('once bought, wearing it again is free', () => {
        const extra = theExtra();
        unlockExtras([extra], DEFAULT_LOOK.body);
        setMyLook({ ...myLook(), [extra.k]: extra.i });
        openStylist(town());
        stylist.cat = { style: 0, hair: 1, eyes: 3 }[extra.k];
        stylist.sel = townOptions(extra.k).indexOf(extra.i);
        tap('z');
        expect(confirmUi.open).toBe(false); // no ask: it is owned
        expect(myLook()[extra.k]).toBe(extra.i);
        expect(wallet.coins).toBe(0);
      });

      it('without the unlock, only that town offers it', () => {
        const extra = TOWN_LOOKS[placeName(START)][0];
        expect(offeredAt(null)(extra.k, extra.i, DEFAULT_LOOK.body)).toBe(false);
        expect(offeredAt(placeName(START))(extra.k, extra.i, DEFAULT_LOOK.body)).toBe(true);
      });
    });
  });
});

describe('the archer\'s sprites', () => {
  it('a climb steps with the height climbed, not with time', () => {
    expect(poseCycle('climb', 100, 0.5)).toBe(poseCycle('climb', 100, 0));
    expect(poseCycle('climb', 108, 0)).not.toBe(poseCycle('climb', 100, 0));
  });

  it('a town NPC waves when you are near', () => {
    const times = Array.from({ length: 400 }, (_, i) => i * 0.025);
    const frames = new Set(times.map((t) => npcFrame(t, true, 1.3)));
    expect(frames.has(3)).toBe(true);
    expect(frames.has(2)).toBe(false);
  });

  // The layered sprite (behind the dev toggle) is drawn from the same sketches
  // the baked sheets are, so each pose is checked against its sketch's frames.
  describe('each pose stacks up to its sketch', () => {
    const POSES: [string, () => Promise<{ FRAMES: string[][]; W?: number; H?: number; OX?: number; OY?: number; first?: number }>][] = [
      ['the male idle', async () => shift(await import('../specs/rendering/player-sketches/big.mjs'), 1)],
      ['the male walk', async () => import('../specs/rendering/player-sketches/walk.mjs')],
      ['the male jump', async () => import('../specs/rendering/player-sketches/jump.mjs')],
      ['the male fall', async () => shift(await import('../specs/rendering/player-sketches/jump.mjs'), 1)],
      ['the female idle', async () => shift(await import('../specs/rendering/player-sketches/fem.mjs'), 1)],
      ['the female walk', async () => import('../specs/rendering/player-sketches/femwalk.mjs')],
      ['the female jump', async () => import('../specs/rendering/player-sketches/femjump.mjs')],
      ['the female fall', async () => shift(await import('../specs/rendering/player-sketches/femjump.mjs'), 1)],
      ['the male shot', async () => import('../specs/rendering/player-sketches/shoot.mjs')],
      ['the male spin', async () => shift(await import('../specs/rendering/player-sketches/shoot.mjs'), 4)],
      ['the female shot', async () => import('../specs/rendering/player-sketches/femshoot.mjs')],
      ['the female spin', async () => shift(await import('../specs/rendering/player-sketches/femshoot.mjs'), 4)],
      ['the male aimed-up shot', async () => shift(await import('../specs/rendering/player-sketches/shoot.mjs'), 5)],
      ['the female aimed-up shot', async () => shift(await import('../specs/rendering/player-sketches/femshoot.mjs'), 5)],
      ['the male rush', async () => import('../specs/rendering/player-sketches/rush.mjs')],
      ['the male dive', async () => shift(await import('../specs/rendering/player-sketches/rush.mjs'), 2)],
      ['the female rush', async () => import('../specs/rendering/player-sketches/femrush.mjs')],
      ['the female dive', async () => shift(await import('../specs/rendering/player-sketches/femrush.mjs'), 2)],
      ['the male climb', async () => import('../specs/rendering/player-sketches/climb.mjs')],
      ['the female climb', async () => import('../specs/rendering/player-sketches/femclimb.mjs')],
      ['the male roll', async () => import('../specs/rendering/player-sketches/roll.mjs')],
      ['the female roll', async () => import('../specs/rendering/player-sketches/femroll.mjs')],
    ];

    /** The sketch's frames from `n` on (her idle is drawn turned left). */
    function shift(s: { FRAMES: string[][] }, n: number): { FRAMES: string[][] } {
      return { ...s, FRAMES: s.FRAMES.map((_, i) => s.FRAMES[(i + n) % s.FRAMES.length]) };
    }

    it('every hat fits on the stacking canvas, even on the dive\'s lifted head', () => {
      const lowestHead = Math.min(...[...DIVE, ...FEMALE_DIVE].map((f) => f.head[1]));
      for (const h of HATS) expect(lowestHead + h.top, h.name).toBeGreaterThanOrEqual(-LAYER_PAD);
    });

    describe('the crossbows (#686)', () => {
      const ALL = [
        ...IDLE, ...WALK, ...JUMP, ...FALL, ...SHOOT, ...SHOOT_UP, ...SPIN, ...RUSH, ...DIVE, ...SIT, ...PRONE,
        ...FEMALE_IDLE, ...FEMALE_WALK, ...FEMALE_JUMP, ...FEMALE_FALL, ...FEMALE_SHOOT, ...FEMALE_SHOOT_UP, ...FEMALE_SPIN,
        ...FEMALE_RUSH, ...FEMALE_DIVE, ...FEMALE_SIT, ...FEMALE_PRONE,
      ];
      /** How many of a letter a grid of rows has. */
      const count = (rows: string[], ch: string): number => rows.join('').split(ch).length - 1;
      /** A frame stacked on a canvas big enough for anything, crossbows and all. */
      const roomy = (f: typeof IDLE[0], weapon?: string): string[] => stackRows(f, 80, 80, 30, 30, true, 0, weapon);
      /** The letter a hand's crossbow leaves `dx` across and `dy` below its fist. */
      const held = (f: typeof IDLE[0], hand: 0 | 1, dx: number, dy: number): string => {
        const [x, y] = f.hands[hand];
        return roomy(f)[30 + y + dy][30 + x + dx];
      };

      it('each weapon on the ladder has its own held pair (#1456)', () => {
        const names = GEAR_LADDER.weapon.map((w) => w.name);
        expect(names.filter((n) => !HELD_XBOW[n])).toEqual([]);
        const looks = names.map((n) => roomy(IDLE[0], n).join('/') + JSON.stringify(HELD_XBOW[n].pal));
        expect(new Set(looks).size).toBe(names.length);
      });

      it('no weapon holds the plain pair', () => {
        expect(roomy(IDLE[0], 'No Such Weapon')).toEqual(roomy(IDLE[0]));
      });

      it('the bare archer has no crossbow, as the sketches draw it', () => {
        expect(count(stackRows(IDLE[0], 80, 80, 30, 30), 'q')).toBe(0);
      });

      it('the idle\'s hands hold their crossbows at 45°, the prod low and ahead', () => {
        for (const hand of [0, 1] as const) expect(held(IDLE[0], hand, 8, 1)).toBe('g');
      });

      it('her idle hangs the crossbow the same way', () => {
        for (const hand of [0, 1] as const) expect(held(FEMALE_IDLE[0], hand, 8, 1)).toBe('g');
      });

      it('the shot is a one-two: front up, both up, front down, both down (#1182)', () => {
        for (const shot of [SHOOT, FEMALE_SHOOT]) {
          expect(shot.map((f) => f.xbow)).toEqual([['d45', 'level'], ['level', 'level'], ['level', 'd45'], ['d45', 'd45']]);
        }
      });

      it('his Rising Arrows shot aims each raised crossbow up at the sky (#1299)', () => {
        expect(SHOOT_UP.map((f) => f.xbow)).toEqual([['d45', 'u45'], ['u45', 'u45'], ['u45', 'd45'], ['d45', 'd45']]);
      });

      it('her Rising Arrows shot aims each raised crossbow up at the sky (#1299)', () => {
        expect(FEMALE_SHOOT_UP.map((f) => f.xbow)).toEqual([['d45', 'u45'], ['u45', 'u45'], ['u45', 'd45'], ['d45', 'd45']]);
      });

      it('a raised arm on the Rising Arrows shot holds its fist higher than on the level shot (#1299)', () => {
        expect(SHOOT_UP[1].hands[0][1]).toBeLessThan(SHOOT[1].hands[0][1]);
      });

      it('the walk dips the crossbow of the hand swinging back, the rest held level (#1168)', () => {
        for (const walk of [WALK, FEMALE_WALK]) {
          expect(walk.map((f) => f.xbow)).toEqual([['level', 'level'], ['d45', 'level'], ['level', 'level'], ['level', 'd45']]);
        }
      });

      it('the fist covers the crossbow\'s grip', () => {
        expect(held(IDLE[0], 1, 0, 0)).not.toBe('k');
        expect(held(IDLE[0], 1, 0, 0)).not.toBe('K');
      });

      it('the climb puts the crossbows away', () => {
        expect(roomy(CLIMB[0])).toEqual(stackRows(CLIMB[0], 80, 80, 30, 30));
      });

      it('the sit puts the crossbows away (#1172)', () => {
        for (const f of [...SIT, ...FEMALE_SIT]) expect(roomy(f)).toEqual(stackRows(f, 80, 80, 30, 30));
      });

      it('the sit holds one still frame for each body (#1172)', () => {
        expect(SIT.length).toBe(1);
        expect(FEMALE_SIT.length).toBe(1);
      });

      it('the roll puts the crossbows away', () => {
        expect(roomy(ROLL)).toEqual(stackRows(ROLL, 80, 80, 30, 30));
      });

      it('every crossbow fits on the stacking canvas', () => {
        for (const [i, f] of ALL.entries()) {
          const onCanvas = stackRows(f, 20 + LAYER_PAD * 2, 28 + LAYER_PAD * 2, LAYER_PAD, LAYER_PAD, true);
          expect(count(onCanvas, 'g'), `frame ${i}`).toBe(count(roomy(f), 'g'));
        }
      });
    });

    it('each emote shows on the face as its sketch draws it', async () => {
      const emo = await import('../specs/rendering/player-sketches/emo.mjs');
      for (const e of EMOTES) expect(stackRows(withFace(IDLE[0], e)), e).toEqual(emo.EMOTES[e]);
    });

    describe('her flinch (#1101, #1552), on her lashes', () => {
      const rest = stackRows(FEMALE_IDLE[0]), hit = stackRows(withFace(FEMALE_IDLE[0], 'flinch'));
      /** Where a letter is in a grid of rows, as 'row,col' cells. */
      const cellsOf = (rows: string[], ch: string): string[] => rows.flatMap((r, y) => [...r].flatMap((c, x) => (c === ch ? [`${y},${x}`] : [])));

      it('keeps her glint and iris pixels in their own colour (#1552)', () => {
        for (const ch of ['w', 'E']) expect(cellsOf(hit, ch), ch).toEqual(cellsOf(rest, ch));
      });

      it('lifts each lower lid a pixel, over the iris\'s dark top', () => {
        expect(cellsOf(hit, 'b')).toEqual([]);
        expect(cellsOf(rest, 'b').length).toBe(2);
      });

      // her brows sit on frame row 10 (her head is 2px down), the near one on
      // columns 8-9 and the far one on 12-13; the far one's raised end tucks
      // under her bangs
      it('raises her near brow\'s outer end a row', () => {
        expect(rest[9][8]).toBe('s');
        expect(hit[9][8]).toBe('H');
      });

      it('keeps both brows\' inner ends in place', () => {
        expect(hit[10][9]).toBe('H');
        expect(hit[10][12]).toBe('H');
      });

      it('lifts her far brow\'s outer end off the brow row', () => {
        expect(rest[10][13]).toBe('H');
        expect(hit[10][13]).toBe('s');
      });
    });

    describe('his flinch (#1552), the iris keeps its colour', () => {
      const rest = stackRows(IDLE[0]), hit = stackRows(withFace(IDLE[0], 'flinch'));
      const cellsOf = (rows: string[], ch: string): string[] => rows.flatMap((r, y) => [...r].flatMap((c, x) => (c === ch ? [`${y},${x}`] : [])));

      it('keeps his glint and iris pixels in their own colour through the flinch', () => {
        for (const ch of ['w', 'E']) expect(cellsOf(hit, ch), ch).toEqual(cellsOf(rest, ch));
      });

      it('lifts the lower lid over the iris\'s dark top, not the iris', () => {
        expect(cellsOf(hit, 'b')).toEqual([]);
        expect(cellsOf(rest, 'b').length).toBe(2);
      });
    });

    it('the climb draws its arms behind the body, nothing in front (#1173)', () => {
      for (const f of [...CLIMB, ...FEMALE_CLIMB]) expect(f.front.rows.join('').replace(/\./g, '')).toBe('');
    });

    it('an emote leaves a pose with no face (the climb, from behind) faceless', () => {
      expect(withFace(CLIMB[0], 'smile')).toBe(CLIMB[0]);
    });

    describe('the face clock (#712)', () => {
      /** How many pupil pixels a frame shows. */
      const pupils = (rows: string[]): number => rows.join('').split('e').length - 1;

      it('no pose bakes a blink in: every idle frame has its eyes open', () => {
        for (const f of [...IDLE, ...FEMALE_IDLE]) expect(pupils(stackRows(f))).toBe(4);
      });

      it('a blink shuts his eyes in a pose other than the idle', () => {
        expect(pupils(stackRows(withFace(WALK[1], undefined, true)))).toBe(0);
      });

      it('a blink shuts her eyes, under her lashes', () => {
        expect(pupils(stackRows(withFace(FEMALE_WALK[1], undefined, true)))).toBe(0);
      });

      it('an emote shows over a blink', () => {
        expect(stackRows(withFace(IDLE[0], 'smile', true))).toEqual(stackRows(withFace(IDLE[0], 'smile')));
      });

      it('the roll keeps its eyes shut', () => {
        expect(pupils(stackRows(ROLL))).toBe(0);
      });

      /** Each time `id` starts a blink in the first `ms`, sampled every 10ms. */
      const blinkStarts = (id: string, ms: number): number[] => {
        const starts: number[] = [];
        for (let t = 10; t < ms; t += 10) if (blinking(id, t) && !blinking(id, t - 10)) starts.push(t);
        return starts;
      };

      it('blinks every few seconds, each gap drawn independently (#1344)', () => {
        const starts = blinkStarts('robin', 120000); // two minutes of face time
        expect(starts.length).toBeGreaterThan(10);
        // every gap is a quick double or an independently drawn 2-6s (the
        // starts are sampled on a 10ms grid, so the bounds carry its slack)
        starts.slice(1).forEach((s, i) => {
          const gap = s - starts[i];
          expect(gap < 600 || (gap >= BLINK_GAP_MIN - 10 && gap <= BLINK_GAP_MAX + 10)).toBe(true);
        });
      });

      it('sometimes a blink is followed by a quick second blink (#1344)', () => {
        let doubles = 0;
        for (const id of ['robin', 'wren', 'kite']) {
          const starts = blinkStarts(id, 120000);
          doubles += starts.slice(1).filter((s, i) => s - starts[i] < 600).length;
        }
        expect(doubles).toBeGreaterThan(0); // ~15% of gaps: certain over three players
      });

      it('each blink is short', () => {
        const start = blinkStarts('robin', 8000)[0];
        expect(blinking('robin', start + BLINK_MS + 10)).toBe(false);
      });

      it('two players blink at different moments', () => {
        expect(blinkStarts('robin', 40000)).not.toEqual(blinkStarts('wren', 40000));
      });
    });

    it('the two bodies share the sketch frames their pose is built from', async () => {
      const drawn = {
        'the male idle': IDLE, 'the male walk': WALK, 'the male jump': JUMP, 'the male fall': FALL,
        'the female idle': FEMALE_IDLE, 'the female walk': FEMALE_WALK, 'the female jump': FEMALE_JUMP,
        'the female fall': FEMALE_FALL, 'the male shot': SHOOT, 'the male spin': SPIN,
        'the female shot': FEMALE_SHOOT, 'the female spin': FEMALE_SPIN,
        'the male aimed-up shot': SHOOT_UP, 'the female aimed-up shot': FEMALE_SHOOT_UP, 'the male rush': RUSH, 'the male dive': DIVE,
        'the female rush': FEMALE_RUSH, 'the female dive': FEMALE_DIVE, 'the male climb': CLIMB, 'the female climb': FEMALE_CLIMB,
        'the male sit': SIT, 'the male prone': PRONE, 'the female sit': FEMALE_SIT, 'the female prone': FEMALE_PRONE,
        'the male roll': [ROLL], 'the female roll': [FEMALE_ROLL],
      };
      for (const [pose, load] of POSES) {
        const sketch = await load();
        const frames = drawn[pose as keyof typeof drawn];
        for (const [i, f] of frames.entries()) {
          expect(stackRows(f, sketch.W, sketch.H, sketch.OX, sketch.OY)).toEqual(sketch.FRAMES[i]);
        }
      }
    });
  });

  describe('hair styles (#689)', () => {
    const HIS = { IDLE, WALK, JUMP, FALL, SHOOT, SHOOT_UP, SPIN, RUSH, DIVE, CLIMB, SIT, PRONE, ROLL: [ROLL] };
    const HERS = {
      FEMALE_IDLE, FEMALE_WALK, FEMALE_JUMP, FEMALE_FALL, FEMALE_SHOOT, FEMALE_SHOOT_UP, FEMALE_SPIN, FEMALE_RUSH, FEMALE_DIVE,
      FEMALE_CLIMB, FEMALE_SIT, FEMALE_PRONE, FEMALE_ROLL: [FEMALE_ROLL],
    };
    const HIS_STYLES = [0, 1, 2], HER_STYLES = [0, 1, 2, 3];
    /** How many hair pixels a grid of rows has. */
    const hairPixels = (rows: string[]): number => rows.join('').replace(/[^hHi]/g, '').length;
    /** A frame in a style on a canvas big enough for any hair. */
    const roomy = (f: typeof IDLE[0], style: number): string[] => stackRows(f, 80, 80, 30, 30, false, style);
    /** A cel's rows, as written (run-length) in layered.ts, and where it sits. */
    const asSketch = (c: { x: number; y: number; rows: string[] }, dy = 0): [number, number, string[]] => [c.x, c.y + dy, c.rows];

    it('she has four styles', () => {
      expect(STYLE_NAMES[0]).toEqual(['LONG', 'PONYTAIL', 'TWIN TAILS', 'TWIN DRILLS']);
    });

    it('he has three styles', () => {
      expect(STYLE_NAMES[1]).toEqual(['SHORT', 'SHAGGY', 'SPIKY']);
    });

    it('his style count stops at three', () => {
      expect(lookCount('style', 1)).toBe(3);
    });

    it('a saved Twin Drills on his body falls back to his first style', () => {
      expect(cleanLook({ body: 1, style: 3 }).style).toBe(0);
    });

    it('his hair is the sketch\'s, front and back', async () => {
      const sketch = await import('../specs/rendering/player-sketches/hair.mjs');
      for (const s of HIS_STYLES) {
        expect(asSketch(MALE_HAIRS[s].front), sketch.MALE[s].name).toEqual(sketch.MALE[s].front);
        expect(asSketch(MALE_HAIRS[s].rear), sketch.MALE[s].name).toEqual(sketch.MALE[s].rear);
      }
    });

    it('her hair is the sketch\'s in every state (a row lower in the sketch)', async () => {
      const sketch = await import('../specs/rendering/player-sketches/hair.mjs');
      for (const s of HER_STYLES) {
        for (const k of sketch.HAIR_KEYS as (keyof typeof FEMALE_HAIRS[0])[]) {
          expect(asSketch(FEMALE_HAIRS[s][k].back!, 1), `${sketch.FEMALE[s].name} ${k}`).toEqual(sketch.FEMALE[s][k].back);
          expect(asSketch(FEMALE_HAIRS[s][k].front, 1), `${sketch.FEMALE[s].name} ${k}`).toEqual(sketch.FEMALE[s][k].front);
        }
        expect(asSketch(FEMALE_HAIRS[s].rear0.front), sketch.FEMALE[s].name).toEqual(sketch.FEMALE[s].rear);
      }
    });

    it('his three styles look different, standing and climbing', () => {
      expect(new Set(HIS_STYLES.map((s) => roomy(IDLE[0], s).join())).size).toBe(3);
      expect(new Set(HIS_STYLES.map((s) => roomy(CLIMB[0], s).join())).size).toBe(3);
    });

    it('her four styles look different standing', () => {
      expect(new Set(HER_STYLES.map((s) => roomy(FEMALE_IDLE[0], s).join())).size).toBe(4);
    });

    it('her four styles look different climbing', () => {
      expect(new Set(HER_STYLES.map((s) => roomy(FEMALE_CLIMB[0], s).join())).size).toBe(4);
    });

    it('her tails swing with her turn', () => {
      expect(roomy(FEMALE_IDLE[0], 1)).not.toEqual(roomy(FEMALE_IDLE[1], 1));
      expect(roomy(FEMALE_IDLE[0], 2)).not.toEqual(roomy(FEMALE_IDLE[1], 2));
    });

    it('her drills swing with her turn', () => {
      expect(roomy(FEMALE_IDLE[0], 3)).not.toEqual(roomy(FEMALE_IDLE[1], 3));
    });

    it('every style fits on the stacking canvas in every pose', () => {
      for (const [pose, frames] of Object.entries({ ...HIS, ...HERS })) {
        if (pose.endsWith('ROLL')) continue; // the roll has its own square, below
        for (const s of pose in HERS ? HER_STYLES : HIS_STYLES) {
          for (const [i, f] of frames.entries()) {
            const onCanvas = stackRows(f, LAYER_W + LAYER_PAD * 2, LAYER_H + LAYER_PAD, LAYER_PAD, LAYER_PAD, false, s);
            expect(hairPixels(onCanvas), `${pose}[${i}] style ${s}`).toBe(hairPixels(roomy(f, s)));
          }
        }
      }
    });

    it('every style fits in the roll\'s turning square', () => {
      for (const [f, styles] of [[ROLL, HIS_STYLES], [FEMALE_ROLL, HER_STYLES]] as const) {
        for (const s of styles) {
          const inSquare = stackRows(f, ROLL_SQ, ROLL_SQ, ROLL_OX, ROLL_OY, false, s);
          expect(hairPixels(inSquare), `style ${s}`).toBe(hairPixels(roomy(f, s)));
        }
      }
    });
  });
});

// Achievements are counted across runs, and unlock run bonuses and a cosmetic.
describe('achievements', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
    clearAchievements();
    arena();
    player.exp = 0; // so no level-up banner covers an achievement's
  });
  afterEach(() => {
    clearAchievements();
    drops.length = 0;
    wallet.coins = 0;
    wallet.hp = 0;
    if (achUi.open) achKey('escape');
    game.pause = null;
    release();
    vi.unstubAllGlobals();
  });

  describe('counting', () => {
    it('a kill counts, and unlocks FIRST BLOOD', () => {
      damage(dummy(100, 1), 10);
      step(1); // the hit lands on its own beat
      expect(record.stats.kills).toBe(1);
      expect(isDone('kill1')).toBe(true);
      expect(game.banner?.sub).toBe('FIRST BLOOD');
    });

    it('an elite kill counts as a kill and as an elite', () => {
      const e = dummy(100, 1);
      e.elite = true;
      damage(e, 10);
      step(1); // the hit lands on its own beat
      expect(record.stats.kills).toBe(1);
      expect(record.stats.elites).toBe(1);
      expect(isDone('elite1')).toBe(true);
    });

    it('the done list is stored apart from the save', () => {
      bump('bosses', 10);
      expect(isDone('boss10')).toBe(true);
      expect(JSON.parse(localStorage.getItem('archer-game:achievements')!).done).toContain('boss10');
    });

    it('each area counts once, and coins you pick up count as earned', () => {
      visitArea('Sunlit Shore');
      visitArea('Sunlit Shore');
      visitArea('Whispering Woods');
      expect(record.areas.filter((a) => a === 'Sunlit Shore').length).toBe(1);
      step(1); // one frame on this floor first: coins left from an earlier floor are cleared on the first frame
      drops.length = 0;
      drops.push({ x: player.x, y: ground().y, vy: 0, v: 40, t: COIN_LIFE, landed: true });
      const before = record.stats.coins;
      tap('x');
      expect(record.stats.coins).toBe(before + 40);
    });

    it('taking the way up counts a floor', () => {
      const before = record.stats.floors, up = game.floor.portal;
      player.x = up.x;
      player.y = up.y - player.h;
      player.vx = 0;
      player.vy = 0;
      player.onGround = true;
      player.climb = null;
      tap('up'); // the summit portal's warp list, and the way up is on top
      tap('z');
      expect(record.stats.floors).toBe(before + 1);
    });

    it('a bad stored record is cleaned', () => {
      expect(cleanRecord({ stats: { kills: -5, coins: 'x' } }).stats.kills).toBe(0);
      expect(cleanRecord({ areas: [1, 'A', 'A'] }).areas).toEqual(['A']);
      expect(cleanRecord({ done: ['nope', 'kill1'] }).done).toEqual(['kill1']);
    });
  });

  describe('rewards', () => {
    it('run bonuses add up the unlocked rewards, and a new run starts with them', () => {
      bump('bosses', 1); // GIANT SLAYER: 100 coins
      expect(runBonus()).toEqual({ coins: 100, potions: 0 });
      bump('kills', 500); // HUNTER: 5 potions
      const coins = wallet.coins, hp = wallet.hp, sp = player.sp;
      startRun();
      expect(wallet.coins).toBe(coins + 100);
      expect(wallet.hp).toBe(hp + 5);
      expect(player.sp).toBe(sp);
    });

    it('beating 10 bosses (WARDEN) puts the gold outfit on offer', () => {
      for (let i = 0; i < LOOK_COUNTS.outfit; i++) {
        expect(stepLook({ ...DEFAULT_LOOK, outfit: i }, 'outfit', 1).outfit).not.toBe(GOLD_OUTFIT);
      }
      bump('bosses', 10);
      expect(stepLook({ ...DEFAULT_LOOK, outfit: GOLD_OUTFIT - 1 }, 'outfit', 1).outfit).toBe(GOLD_OUTFIT);
    });
  });

  describe('titles', () => {
    it('an achievement\'s title is its name, worn one at a time and kept on the device', () => {
      bump('kills', 1); // FIRST BLOOD is earned
      expect(isWorn('kill1')).toBe(false);
      expect(toggleTitle('kill1')).toBe(true);
      expect(wornTitle()).toBe('kill1');
      expect(wornTitleName()).toBe('FIRST BLOOD');
      expect(JSON.parse(localStorage.getItem('archer-game:achievements')!).worn).toBe('kill1');
      expect(toggleTitle('kill1')).toBe(true); // and off again
      expect(wornTitle()).toBe('');
      expect(toggleTitle('kill500')).toBe(false); // not earned yet
      expect(wornTitle()).toBe('');
    });

    it('a stored record keeps only a worn title that is earned', () => {
      expect(cleanRecord({ done: ['kill1'], worn: 'kill1' }).worn).toBe('kill1');
      expect(cleanRecord({ done: [], worn: 'kill1' }).worn).toBe('');
      expect(cleanRecord({ worn: 5 }).worn).toBe('');
    });

    it('Z on a completed award wears its title, from the list and from the Esc menu', () => {
      bump('kills', 1); // FIRST BLOOD is earned
      openAchievements();
      achKey('enter'); // Z on the first row: wear its title
      expect(wornTitle()).toBe('kill1');
      expect(achUi.open).toBe(true); // the list stays open to wear another
      achKey('enter'); // and Z again takes it off
      expect(wornTitle()).toBe('');
      achKey('escape');
      tap('escape'); // the rail, on STATS
      tap('up'); tap('up'); tap('up'); // round the rail to ACHIEVEMENTS
      tap('z'); // opens it
      expect(game.pause?.page).toBe('awards');
      tap('z'); // wear its title from the Esc menu too (the first award is picked)
      expect(wornTitle()).toBe('kill1');
      tap('z'); // and off
      expect(wornTitle()).toBe('');
      tap('escape'); // the page closes back to the rail
      tap('escape'); // and the rail resumes
      expect(game.pause).toBeFalsy();
    });

    it('your chat lines carry your worn title', () => {
      bump('kills', 1);
      toggleTitle('kill1');
      chat.log.length = 0;
      say('hello');
      expect(chat.log[chat.log.length - 1].name).toBe(`FIRST BLOOD ${myName()}`);
      toggleTitle('kill1');
      chat.log.length = 0;
      say('hello');
      expect(chat.log[chat.log.length - 1].name).toBe(myName());
    });
  });

  describe('the achievements list', () => {
    it('Up three times from the rail opens ACHIEVEMENTS, Down walks it, Esc resumes', () => {
      tap('escape');
      tap('up');
      tap('up');
      tap('up');
      tap('z');
      expect(game.pause?.page).toBe('awards');
      tap('down'); // walks the list down from the first award
      expect(achUi.sel).toBe(1);
      tap('escape'); // the page closes back to the rail
      tap('escape'); // and the rail resumes
      expect(game.pause).toBeFalsy();
    });

    it('the main menu has an ACHIEVEMENTS row', () => {
      expect(items()).toContain('awards');
    });
  });
});

// On the new sprite, a hit makes you flinch, held like any emote (#687, #1101).
describe('the flinch', () => {
  beforeEach(() => { arena(); player.invuln = 0; });
  afterEach(() => { vi.restoreAllMocks(); });

  it('plays on your face when a hit lands', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // the hit lands
    hurtPlayer(5);
    expect(emoteFor(SELF, performance.now())).toBe('flinch');
  });

  it('holds as long as the F1-F8 emotes', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // the hit lands
    hurtPlayer(5);
    const now = performance.now();
    expect(emoteFor(SELF, now + EMOTE_MS - 50)).toBe('flinch');
    expect(emoteFor(SELF, now + EMOTE_MS + 1)).toBe(null);
  });
});

// While a window holds the world still, the world's art holds still with it
// (#1615): the render pass must read the world's clock, not the wall clock.
describe('the world art holds still with the world (#1615)', () => {
  /** The headless stub in setup.ts lacks the pixel APIs the art bakes use,
   *  so the bakes' canvases and the shared context get the full set. */
  const rich = (): Record<string, unknown> => {
    const noop = (): void => {};
    const imgData = (w: number, h: number): unknown =>
      ({ data: new Uint8ClampedArray(Math.max(4, w * h * 4)), width: w, height: h });
    return {
      fillRect: noop, strokeRect: noop, clearRect: noop, drawImage: noop,
      save: noop, restore: noop, translate: noop, scale: noop, setTransform: noop,
      beginPath: noop, rect: noop, clip: noop, fill: noop, stroke: noop,
      moveTo: noop, lineTo: noop, closePath: noop,
      createLinearGradient: () => ({ addColorStop: noop }),
      createRadialGradient: () => ({ addColorStop: noop }),
      createImageData: imgData,
      getImageData: (x: number, y: number, w: number, h: number): unknown => imgData(w, h),
      putImageData: noop,
      measureText: (s: string): { width: number } => ({ width: s.length * 4 }),
      getTransform: () => ({}),
    };
  };

  const doc = globalThis.document as { createElement: (tag: string) => unknown };
  const realCreate = doc.createElement;
  const c2d = ctx as unknown as { drawImage: (...a: unknown[]) => void };
  const realDraw = c2d.drawImage;
  let calls: { img: unknown; args: string }[] = [];
  let wall = 1000;

  beforeEach(() => {
    arena(20);
    doc.createElement = (tag: string): unknown =>
      tag === 'canvas' ? { width: 0, height: 0, getContext: rich } : realCreate(tag);
    Object.assign(ctx as unknown as Record<string, unknown>, rich());
    calls = [];
    c2d.drawImage = (...a: unknown[]): void => { calls.push({ img: a[0], args: a.slice(1).join() }); };
    wall = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => wall);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    doc.createElement = realCreate;
    c2d.drawImage = realDraw;
    shop.open = false;
  });

  it('a window holding the world still holds its art still too', () => {
    shop.open = true; // a window holds the world: its logic and its art freeze together
    render();
    expect(calls.length).toBeGreaterThan(0); // the window and the world's art really drew
    const frozen = calls;
    const at = game.time;

    wall += 5000;
    step(30);
    expect(game.time).toBe(at); // the world's clock held still...

    calls = [];
    render();
    expect(calls.length).toBe(frozen.length);
    for (let i = 0; i < calls.length; i++) {
      expect(calls[i].img).toBe(frozen[i].img); // ...so the frame is the same frame
      expect(calls[i].args).toBe(frozen[i].args);
    }

    shop.open = false; // the window closes: the world and its art go on
    step(30);
    expect(game.time).toBeGreaterThan(at);
  });
});

// Mashing the F-keys flips faces rapidly; any emote locks every F-key for 3s (#1719).
describe('the emote cooldown (#1719)', () => {
  let now = 0;
  beforeEach(() => {
    arena();
    now = 5000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
  });
  afterEach(() => { vi.restoreAllMocks(); clearEmotes(); });

  it('locks every F-key — the same one included — for 3s after any emote fires', () => {
    tap('f1');
    expect(emoteFor(SELF, now)).toBe('flinch');
    const fired = emotes.get(SELF)!.at;

    now += EMOTE_CD_MS - 1;
    tap('f2'); // a different emote: locked
    tap('f1'); // the same one: locked too
    expect(emotes.get(SELF)!.at).toBe(fired);

    now += 1;
    tap('f2');
    expect(emotes.get(SELF)!.at).toBe(now);
    expect(emoteFor(SELF, now)).toBe('smile');
  });
});

// Every world label reads on any art: a portal's name — and a way-up's level
// line — ride one translucent backdrop, the old shadow gone (#1614).
describe('world labels (#1614)', () => {
  it('a portal label draws on one translucent backdrop covering every line', () => {
    const c = ctx as unknown as Record<string, unknown>;
    const realFill = c.fillRect;
    const doc = globalThis.document as { createElement: (tag: string) => unknown };
    const realCreate = doc.createElement;
    const rects: { col: unknown; a: number; y: number; h: number }[] = [];
    c.fillRect = (x: number, y: number, w: number, h: number): void => {
      rects.push({ col: c.fillStyle, a: (c.globalAlpha as number) ?? 1, y, h });
    };
    // the portal's art bakes through canvas pixel APIs the headless stub lacks
    doc.createElement = (tag: string): unknown =>
      tag === 'canvas'
        ? {
          width: 0, height: 0,
          getContext: () => ({
            createImageData: (w: number, h: number): { data: Uint8ClampedArray; width: number; height: number } =>
              ({ data: new Uint8ClampedArray(Math.max(4, w * h * 4)), width: w, height: h }),
            putImageData: (): void => {}, drawImage: (): void => {},
          }),
        }
        : realCreate(tag);
    try {
      drawPortalLabel({ x: 100, y: 120, w: 16, h: 24, to: START, label: 'MOSSGATE', lvl: 12 });
    } finally {
      c.fillRect = realFill;
      doc.createElement = realCreate;
    }
    const backs = rects.filter((r) => r.a === 0.5 && r.col === '#000');
    expect(backs.length).toBe(2); // one backdrop: the two overlapping boxes that cut its corners
    const glyphs = rects.filter((r) => r.a === 1);
    expect(Math.min(...glyphs.map((g) => g.y))).toBe(Math.min(...backs.map((b) => b.y)) + 1); // a pixel of padding above the first line...
    expect(Math.max(...glyphs.map((g) => g.y + 1))).toBe(Math.max(...backs.map((b) => b.y + b.h)) - 1); // ...and below the last
  });
});

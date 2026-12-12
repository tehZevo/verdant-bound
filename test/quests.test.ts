import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { arena, climb, release, SNAIL, tap } from './helpers';
import { killMob } from '../src/combat';
import { MOB_TYPES } from '../src/config';
import { NPC_R, wallet } from '../src/economy';
import { areaMobs } from '../src/floor';
import { accept, board, boardOffers, boardRows, isDone, loadQuests, questKill, questProgress, quests, questTarget, turnIn, REROLL_PRICE, type Quest } from '../src/quests';
import { gearDrops, takeGear } from '../src/gear';
import { addTrophy, inventory, trophyCount } from '../src/inventory';
import { apply, snapshot } from '../src/save';
import { game, gotoPlace, player, spawnMob } from '../src/state';
import { areaOf, pathsFrom, START, TOWNS } from '../src/world';

/** The first full town: a rest keeps no board (#1640). */
const FULL_TOWN = { town: TOWNS.find((t) => !t.rest && !t.gate)!.id };

/** Walk up to the quest board in the first full town and open it. */
function openBoard(): void {
  gotoPlace(FULL_TOWN);
  const npc = game.floor.npcs!.find((n) => n.kind === 'board')!;
  player.x = npc.x;
  player.y = npc.y - player.h;
  player.vy = 0;
  player.onGround = true;
  player.climb = null;
  tap('up');
}

/** One unit of progress on a quest: a kill, or one of its trophies into the bag. */
function progress(q: Quest): void {
  if (q.kind === 'kill') questKill(q.mob);
  else addTrophy(questTarget(q), 1);
}

/** Take one trophy off the floor, the way the player picks it up. */
function pickUpTrophy(trophy: string, count = 1): void {
  const d = { item: { what: 'trophy' as const, trophy, count }, x: 0, y: 0, vy: 0, landed: true, t: 9 };
  gearDrops.push(d);
  takeGear(d);
}

beforeEach(() => {
  release();
  arena(1);
  loadQuests([]);
});
afterEach(() => {
  if (board.open) tap('escape');
  loadQuests([]);
  release();
});

describe('quest boards', () => {
  it('every full town has a board, standing clear of portals, ladders and ropes; a rest keeps none (#1462)', () => {
    for (const t of TOWNS) {
      gotoPlace({ town: t.id });
      const f = game.floor, b = f.npcs?.find((n) => n.kind === 'board');
      if (t.rest) { expect(b, t.name).toBeUndefined(); continue; }
      expect(b, t.name).toBeTruthy();
      // a portal on a deck over the board (the market's shop door) stands clear of it
      const busy = [
        ...f.portals.filter((q) => q.y === b!.y).map((q) => [q.x - q.w / 2 - 10, q.x + q.w / 2 + 10]),
        ...f.ladders.map((l) => [l.x - 7, l.x + 7]),
        ...f.ropes.map((r) => [r.x - 7, r.x + 7]),
      ];
      for (const [left, right] of busy) expect(b!.x + NPC_R <= left || b!.x - NPC_R >= right, t.name).toBe(true);
    }
  });

  it('every board posts quests for the areas above its town', () => {
    for (const t of TOWNS.filter((t) => !t.gate)) { // an event town: a rest, so no board and no area of its own (#1580)
      const above = pathsFrom(t.id).map((p) => p.name);
      const areas = above.length ? above : [areaOf({ town: t.id })]; // a branch's end posts for its own area
      const wanted = new Set(areas.flatMap((a) => areaMobs(a).map((m) => m.n)));
      const offers = boardOffers(t.id);
      expect(offers.length, t.name).toBeGreaterThan(0);
      for (const o of offers) {
        expect(wanted.has(o.mob), `${t.name}: ${o.mob}`).toBe(true);
        expect(o.exp).toBeGreaterThan(0);
        expect(o.coins).toBeGreaterThan(0);
      }
    }
  });

  it('Up beside the board opens it', () => {
    openBoard();
    expect(board.open).toBe(true);
    expect(boardRows().length).toBeGreaterThan(0);
  });

  it('Z takes the selected posting, and it leaves the offer list', () => {
    openBoard();
    tap('z');
    expect(quests.length).toBe(1);
    expect(quests[0].have).toBe(0);
    const offers = boardRows().filter((r) => !('reroll' in r) && r.active === null);
    for (const r of offers) expect(r.q.mob === quests[0].mob && r.q.kind === quests[0].kind).toBe(false);
  });

  it('progress counts toward the quest, up to its goal', () => {
    openBoard();
    tap('z');
    const q = quests[0];
    for (let i = 0; i < q.need + 3; i++) progress(q);
    progress({ ...q, mob: 'Nobody' });
    expect(questProgress(q)).toBe(q.need);
  });

  it('Z hands in a finished quest for EXP and coins', () => {
    openBoard();
    tap('z');
    const q = quests[0];
    for (let i = 0; i < q.need; i++) progress(q);
    const exp = player.exp, level = player.level, coins = wallet.coins;
    board.sel = 0;
    tap('z');
    expect(quests.length).toBe(0);
    expect(wallet.coins).toBe(coins + q.coins);
    expect(player.exp > exp || player.level > level).toBe(true);
  });

  it('X drops an active quest', () => {
    openBoard();
    tap('z');
    board.sel = 0;
    tap('x');
    expect(quests.length).toBe(0);
  });

  it('Esc closes the board, not opening the pause menu', () => {
    openBoard();
    tap('escape');
    expect(board.open).toBe(false);
    expect(game.pause).toBeFalsy();
  });
});

describe('board re-roll', () => {
  /** The kinds of the board's postings, the re-roll row aside. */
  const kinds = (): string[] => boardRows().filter((r) => !('reroll' in r)).map((r) => r.q.kind);
  /** Put the cursor on the re-roll row (the last one). */
  const selectReroll = (): void => { board.sel = boardRows().length - 1; };

  it('paying re-rolls the postings into a fresh mix', () => {
    openBoard();
    wallet.coins = 20000;
    const random = vi.spyOn(Math, 'random');
    random.mockReturnValue(0);
    selectReroll();
    tap('z'); // pays and rolls every posting a kill
    const killMix = kinds();
    random.mockReturnValue(0.9);
    selectReroll();
    tap('z'); // pays and rolls every posting a collect
    random.mockRestore();
    const collectMix = kinds();
    expect(killMix.length).toBeGreaterThan(0);
    expect(killMix.every((k) => k === 'kill')).toBe(true);
    expect(collectMix.every((k) => k === 'collect')).toBe(true);
    expect(collectMix).not.toEqual(killMix);
  });

  it('the re-roll leaves active quests and their progress alone', () => {
    loadQuests([{ kind: 'collect', mob: 'Garden Snail', need: 4, have: 2, exp: 5, coins: 5 }]);
    openBoard();
    wallet.coins = 10000;
    selectReroll();
    tap('z');
    expect(quests.length).toBe(1);
    expect(quests[0]).toEqual({ kind: 'collect', mob: 'Garden Snail', need: 4, have: 2, exp: 5, coins: 5 });
  });

  it('the re-roll costs its price', () => {
    openBoard();
    wallet.coins = REROLL_PRICE + 123;
    selectReroll();
    tap('z');
    expect(wallet.coins).toBe(123);
  });

  it('being broke leaves the postings as they are', () => {
    openBoard();
    wallet.coins = 0;
    const before = kinds();
    selectReroll();
    tap('z');
    expect(wallet.coins).toBe(0);
    expect(kinds()).toEqual(before);
  });
});

describe('collect quests', () => {
  const kill = boardOffers(START.town, () => 0)[0];
  const collect = boardOffers(START.town, () => 0.9)[0];

  it('ask for about half the count of a kill quest', () => {
    expect(collect.kind).toBe('collect');
    expect(collect.need).toBe(Math.ceil(kill.need / 2));
  });

  it('pay the same EXP as a kill quest', () => {
    expect(collect.exp).toBe(kill.exp);
  });

  it('pay the same gold as a kill quest', () => {
    expect(collect.coins).toBe(kill.coins);
  });

  it('name the mob\'s trophy', () => {
    expect(questTarget({ ...collect, mob: 'Garden Snail' })).toBe('Blue Shell');
  });

  it('a board keeps its postings for the visit and rerolls them on the next', () => {
    /** The kinds the board posts, with Math.random rolling `r`. */
    const kindsRolling = (r: number): string[] => {
      const random = vi.spyOn(Math, 'random').mockReturnValue(r);
      const kinds = boardRows().filter((r) => !('reroll' in r)).map((r) => r.q.kind);
      random.mockRestore();
      return kinds;
    };
    board.town = FULL_TOWN.town;
    gotoPlace(FULL_TOWN);
    const first = kindsRolling(0);
    const again = kindsRolling(0.9);
    gotoPlace(FULL_TOWN); // the next trip into town
    const next = kindsRolling(0.9);
    expect(again).toEqual(first);
    expect(next).not.toEqual(first);
  });

  describe('progress', () => {
    beforeEach(() => {
      inventory.length = 0;
      loadQuests([{ kind: 'collect', mob: 'Garden Snail', need: 3, have: 0, exp: 5, coins: 5 }]);
    });

    it('a quest taken with the trophies in the bag is done at once', () => {
      loadQuests([]);
      addTrophy('Blue Shell', 3);
      expect(accept({ kind: 'collect', mob: 'Garden Snail', need: 3, have: 0, exp: 5, coins: 5 })).toBe(true);
      expect(isDone(quests[0])).toBe(true);
    });

    it('a trophy picked up counts', () => {
      pickUpTrophy('Blue Shell');
      expect(questProgress(quests[0])).toBe(1);
    });

    it('a pickup of several pieces counts each one', () => {
      pickUpTrophy('Blue Shell', 2);
      expect(questProgress(quests[0])).toBe(2);
    });

    it('one trophy shared by two mobs counts toward both quests', () => {
      loadQuests([
        { kind: 'collect', mob: 'Garden Snail', need: 3, have: 0, exp: 5, coins: 5 },
        { kind: 'collect', mob: 'Blue Crab', need: 3, have: 0, exp: 5, coins: 5 },
      ]);
      addTrophy('Blue Shell', 2);
      expect(questProgress(quests[0])).toBe(2);
      expect(questProgress(quests[1])).toBe(2);
    });

    it('a kill does not count', () => {
      questKill('Garden Snail');
      expect(questProgress(quests[0])).toBe(0);
    });

    it('progress is capped at the need', () => {
      addTrophy('Blue Shell', 5);
      expect(questProgress(quests[0])).toBe(3);
    });

    it('losing the trophies un-completes the quest until you carry enough again', () => {
      addTrophy('Blue Shell', 3);
      expect(isDone(quests[0])).toBe(true);
      inventory.length = 0; // sold or tossed
      expect(isDone(quests[0])).toBe(false);
      addTrophy('Blue Shell', 3);
      expect(isDone(quests[0])).toBe(true);
    });

    it('a saved collect quest counts the bag, not its saved progress', () => {
      loadQuests([{ kind: 'collect', mob: 'Garden Snail', need: 3, have: 2, exp: 5, coins: 5 }]);
      expect(questProgress(quests[0])).toBe(0);
      addTrophy('Blue Shell', 2);
      expect(questProgress(quests[0])).toBe(2);
    });

    it('turning in keeps the trophies', () => {
      addTrophy('Blue Shell', 3);
      expect(turnIn(0)).toBe(true);
      expect(trophyCount('Blue Shell')).toBe(3);
    });

    it('the kind survives a save and load', () => {
      const saved = snapshot();
      loadQuests([]);
      apply(saved);
      expect(quests[0].kind).toBe('collect');
    });
  });
});

describe('quest progress', () => {
  beforeEach(() => loadQuests([{ mob: 'Garden Snail', need: 2, have: 0, exp: 5, coins: 5 }]));

  it('killing an enemy in the world advances its quest', () => {
    gotoPlace(climb(1));
    spawnMob({ x: 100, y: game.floor.platforms[0].y, types: ['Garden Snail'] } as never, SNAIL);
    killMob(game.mobs[game.mobs.length - 1]);
    expect(quests[0].have).toBe(1);
  });

  it('quests survive a save and load', () => {
    quests[0].have = 1;
    const saved = snapshot();
    loadQuests([]);
    apply(saved);
    expect(quests.length).toBe(1);
    expect(quests[0].mob).toBe('Garden Snail');
    expect(quests[0].have).toBe(1);
  });

  it('malformed saved quests are dropped or clamped', () => {
    loadQuests([{ mob: 3 }, null, { mob: 'Enemy Crab', need: -5, have: 99, exp: 'x', coins: 1 }]);
    expect(quests.length).toBe(1);
    expect(quests[0].need).toBe(1);
    expect(quests[0].have).toBe(1);
    expect(quests[0].exp).toBe(0);
  });
});

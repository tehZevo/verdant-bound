import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { arena, climb, dummy, ground, memoryStorage, SNAIL, step, tap } from './helpers';
import { ELITE, GEAR_POOL, MOB_TYPES, P, startsLearned } from '../src/config';
import { confirmUi } from '../src/confirm';
import { advanceLabel, visitSage } from '../src/sage';
import { feed } from '../src/feed';
import { skillStatus } from '../src/skillscreen';
import { hurtPlayer } from '../src/boss';
import { killMob } from '../src/combat';
import { baseWatt, clearGear, dropTable, equip, gear, gearDrops, gearFor, gearDef, req, unequip, wear, weaponWatt } from '../src/gear';
import { menuOptions } from '../src/pausemenu';
import { SLOTS, addTrophy, inventory, trophyCount } from '../src/inventory';

/** The gear levels sitting in the grid (a slot's `count` for a potion stack). */
const levels = (i = -1): number[] | number => {
  const l = inventory.map((s) => (s.what === 'gear' ? s.gear.lvl : s.count));
  return i < 0 ? l : l[i];
};
import { apply, clearSave, hasSave, load, migrate, save, snapshot } from '../src/save';
import { gainExp, game, gotoPlace, player, spawnMob } from '../src/state';
import { lastTown, samePlace, START } from '../src/world';
import type { Mob } from '../src/types';
import { activeSkill, advanceJob, canAdvance, JOBS, nextJob, prereqLocked, recalcStats, STAT_GAIN, mobExp, skillStats, shotCount, skillRows, spendSkill, spendStat, STAT_KEYS } from '../src/progress';
import { sfx } from '../src/audio';

describe('the Z slot', () => {
  it('a new character starts with Double Shot learned, and the slot fires it (#1360)', () => {
    expect(startsLearned('double-shot')).toBe(true); // the fresh ranks come from startsLearned
    arena(1);
    player.ranks['quick-shot'] = true;
    player.ranks['double-shot'] = true; // as a new character begins
    expect(activeSkill('quick-shot').id).toBe('double-shot');
  });

  it('starts as Quick Shot', () => {
    arena(1);
    player.ranks['double-shot'] = false;
    expect(activeSkill('quick-shot').id).toBe('quick-shot');
  });

  it('Quick Shot is one hit on one target', () => {
    arena(1);
    player.ranks['double-shot'] = false;
    expect(skillStats('quick-shot').targets).toBe(1);
    expect(skillStats('quick-shot').hits).toBe(1);
  });

  it('offers Double Shot from Lv.1', () => {
    arena(1);
    player.ranks['double-shot'] = false;
    player.sp = 1;
    expect(skillRows().some((r) => r.key === 'double-shot' && r.action !== '')).toBe(true);
  });

  it('Double Shot costs one SP', () => {
    arena(1);
    player.ranks['double-shot'] = false;
    player.sp = 1;
    spendSkill('double-shot');
    expect(player.sp).toBe(0);
  });

  it('Double Shot replaces Quick Shot on Z', () => {
    arena(1);
    player.ranks['double-shot'] = false;
    player.sp = 1;
    spendSkill('double-shot');
    expect(activeSkill('quick-shot').id).toBe('double-shot');
  });

  it('Double Shot hits three targets', () => {
    arena(1);
    expect(skillStats('double-shot').targets).toBe(3);
  });

  it('Bolt Flurry is offered at the 3rd job, the top of the ladder', () => {
    arena(60);
    player.ranks['double-shot'] = true;
    player.sp = 1;
    expect(skillRows().some((r) => r.key === 'bolt-flurry')).toBe(true);
  });
});

describe('skill upgrades', () => {
  it('are offered only once their base skill is learned', () => {
    arena(30);
    player.sp = 1;
    player.ranks['rising-arrows'] = false;
    expect(skillRows().some((r) => r.key === 'skyward-assault')).toBe(false);

    player.ranks['rising-arrows'] = true;
    const row = skillRows().find((r) => r.key === 'skyward-assault');
    expect(row?.action).toMatch(/^Upgrade/);
  });

  it('take one SP, and replace the base skill on its key', () => {
    arena(30);
    player.ranks['rising-arrows'] = true;
    player.sp = 1;
    expect(spendSkill('skyward-assault')).toBe(true); // Rising Arrows -> Skyward Assault
    expect(player.ranks['skyward-assault']).toBe(true);
    expect(player.sp).toBe(0);
    expect(activeSkill('rising-arrows').id).toBe('skyward-assault');
  });

  it('never offer ranks in movement skills', () => {
    arena(30);
    player.sp = 1;
    expect(skillRows().some((r) => r.key === 'feather-step' && r.action)).toBe(false);
  });
});

describe('the skill tree', () => {
  /** The skill screen's row for a skill. */
  const row = (key: string) => skillRows().find((r) => r.key === key);


  it('locks Talon Dive until Rush Toss is mastered', () => {
    arena(60);
    player.ranks['rush-toss'] = false;
    expect(row('talon-dive')?.action).toBe('');
    expect(row('talon-dive')?.need).toContain('Rush Toss');

    player.ranks['rush-toss'] = true;
    expect(row('talon-dive')?.action).toMatch(/^Learn/);
  });

  it('offers Ember Rain at the 3rd job, without Crystal Tide', () => {
    arena(30);
    player.ranks['crystal-tide'] = false;
    expect(row('ember-rain')?.action).toMatch(/^Learn/);
  });

  it('locks Aqua Barrier until Fervor is learned', () => {
    arena(30);
    player.ranks['fervor'] = false;
    expect(row('aqua-barrier')?.action).toBe('');
    expect(row('aqua-barrier')?.need).toContain('Fervor');

    player.ranks['fervor'] = true;
    expect(row('aqua-barrier')?.action).toMatch(/^Learn/);
  });

  it('offers Skyward Assault as the one upgrade on W, and none of the retired ones', () => {
    arena(30);
    player.ranks['rising-arrows'] = true;
    player.sp = 2;
    const offered = skillRows().map((r) => r.key);
    expect(offered).toContain('skyward-assault');
    expect(offered).not.toContain('RA');

    spendSkill('skyward-assault');
    expect(activeSkill('rising-arrows').id).toBe('skyward-assault');
    // Cyclone Sweep is W's air form and shares the slot label, so it is not
    // part of the upgrade chain this checks
    expect(skillRows().filter((r) => r.slot === 'rising-arrows' && r.key !== 'cyclone-sweep')).toHaveLength(1);
  });
});

describe('a save from before the twelve areas', () => {
  /** A v4 save, its ranks keyed by the old ids. */
  const oldSave = (): ReturnType<typeof snapshot> => ({ ...snapshot(), v: 4, ranks: { z: true, 'ground-q': true, eb: true } });

  it('starts over: the map it was made on is gone', () => {
    expect(migrate(oldSave())).toEqual({ v: 14, level: 1, exp: 0, ap: 0, sp: 0, stats: {}, ranks: {}, town: 'driftwood' });
  });
});

describe('Twin Echoes (passive)', () => {

  it('doubles the arrows every attack fires, Double Shot and Ember Rain alike', () => {
    arena(20);
    player.ranks['double-shot'] = true;
    expect(shotCount(skillStats('double-shot'))).toBe(2);

    player.ranks['twin-echoes'] = true;
    expect(shotCount(skillStats('double-shot'))).toBe(4);
    expect(shotCount(skillStats('ember-rain'))).toBe(4);
  });
});

describe('equipment', () => {
  beforeEach(() => {
    arena(10);
    player.ranks['double-shot'] = true;
    clearGear();
  });

  it('starts wearing the tier-1 pieces; an empty slot falls back', () => {
    expect(gear.weapon).toEqual({ kind: 'weapon', name: 'Repeaters', lvl: 1 });
    expect(gear.offhand).toEqual({ kind: 'weapon', name: 'Repeaters', lvl: 1 }); // a second hand from creation (#901)
    expect(gear.armor).toEqual({ kind: 'armor', name: 'Linen Tabard', lvl: 1 });
    expect(baseWatt()).toBe(5);
    expect(gearDef()).toBe(4); // the Lv.1 tabard's flat DEF
    unequip('weapon');
    unequip('offhand');
    unequip('armor');
    expect(gear.weapon).toBeNull();
    expect(gear.offhand).toBeNull();
    expect(gear.armor).toBeNull();
    expect(baseWatt()).toBe(5); // the bare fallback again
    expect(gearDef()).toBe(0);
  });


  it('two weapons average: a Lv.10 bow in one hand reads as a 6-watt pair (#901)', () => {
    expect(equip(gearFor('weapon', 10))).toBe(true);
    wear(0); // the left hand takes the bow; the right keeps its Repeater
    expect(baseWatt()).toBeCloseTo((6.57 + 5) / 2, 2);
    expect(player.war).toBeCloseTo(((6.57 + 5) / 2) * 10, 1); // the averaged watt × 10 DEX

    dummy(140);
    game.dmgNums.length = 0;
    tap('z'); // TOSS
    step(12);
    const hit = game.dmgNums[game.dmgNums.length - 1];
    expect(hit.v).toBeGreaterThan(player.war * 0.4); // Double Shot's 60%, variance floors at 70%
  });

  it('a lone weapon reads its full watt: an empty hand costs nothing (#901)', () => {
    expect(equip(gearFor('weapon', 10))).toBe(true);
    wear(0);
    unequip('offhand'); // the right hand bare
    expect(baseWatt()).toBeCloseTo(6.57, 2);
    expect(player.war).toBeCloseTo(65.65, 1); // the bow's watt × 10 DEX
  });

  it('a free hand takes a weapon first (#901)', () => {
    unequip('offhand'); // the right hand bare; its Repeater is in the bag
    expect(equip(gearFor('weapon', 10))).toBe(true); // the bag: [Repeater, Lv.10]
    expect(wear(1)).toBe(true);
    expect(gear.offhand?.lvl).toBe(10); // the Lv.10 goes into the free right hand
    expect(gear.weapon?.lvl).toBe(1); // the left hand keeps its Repeater
    expect(inventory).toEqual([{ what: 'gear', gear: gearFor('weapon', 1) }]); // nothing was swapped out
  });

  it('with both hands full, the named hand gives its piece to the bag (#901)', () => {
    expect(equip(gearFor('weapon', 10))).toBe(true);
    expect(wear(0, 'offhand')).toBe(true); // the right hand is the one named
    expect(gear.offhand?.lvl).toBe(10);
    expect(gear.weapon?.lvl).toBe(1); // the left hand keeps its Repeater
    expect(levels()).toEqual([1]); // the right hand's Repeater went to the bag
  });

  it('with both hands full, a weapon\'s menu asks which hand takes it (#901)', () => {
    player.level = 35; // the Lv.35 goes on at its own level (#1629)
    player.stats.dex = 8; // 18 DEX: enough to lift the Lv.35 Longshots (#1243)
    expect(equip(gearFor('weapon', 35))).toBe(true);
    tap('escape');
    game.pause!.page = 'inventory';
    game.pause!.row = 0; // the Longshots: the only piece in the bag
    tap('z'); // the menu opens over the row
    expect(menuOptions(0)).toEqual(['TO LEFT', 'TO RIGHT', 'TOSS', 'CANCEL']);
    tap('down'); // down to TO RIGHT
    tap('z'); // the right hand takes it
    expect(gear.offhand?.lvl).toBe(35);
    expect(gear.weapon?.lvl).toBe(1); // the left hand keeps its Repeater
    expect(levels()).toEqual([1]); // the right hand's Repeater went to the bag
  });

  it('every piece goes into the grid, whatever its level, and nothing goes on', () => {
    expect(equip(gearFor('weapon', 10))).toBe(true);
    expect(gear.weapon?.lvl).toBe(1); // the starting Repeaters stays on; pickup doesn't auto-equip
    expect(equip(gearFor('weapon', 5))).toBe(true);
    expect(levels()).toEqual([10, 5]);

    expect(equip(gearFor('armor', 20))).toBe(true);
    expect(levels()).toEqual([10, 5, 20]);
  });

  describe('the gear ladder', () => {
    it('a level between steps gets the step below it', () => {
      expect(gearFor('weapon', 7).name).toBe('Spanners');
    });

    it('the piece\'s level is its step, not the level it was made at', () => {
      expect(gearFor('weapon', 9).lvl).toBe(5);
    });

    it('the weapons top out at the Lv.100 Evergreens', () => {
      expect(gearFor('weapon', 100)).toEqual({ kind: 'weapon', name: 'Evergreens', lvl: 100 });
    });

    it('the armour tops out at the Lv.100 Evergreen Regalia', () => {
      expect(gearFor('armor', 100)).toEqual({ kind: 'armor', name: 'Evergreen Regalia', lvl: 100 });
    });

    it('the verdant tier sits at Lv.80', () => {
      expect(gearFor('weapon', 84).name).toBe('Verdant Repeaters');
      expect(gearFor('armor', 84).name).toBe('Verdant Raiment');
    });
  });

  it('a weapon needs DEX of half its level, rounded up', () => {
    expect(req(gearFor('weapon', 35)).dex).toBe(18);
  });

  it('a weapon needs VIT of a quarter of its level, rounded up', () => {
    expect(req(gearFor('weapon', 35)).vit).toBe(9);
  });

  it('armour needs no DEX', () => {
    expect(req(gearFor('armor', 30)).dex).toBe(0);
  });

  it('armour needs no VIT', () => {
    expect(req(gearFor('armor', 30)).vit).toBe(0);
  });

  it('a piece above your level stays in the bag until you reach it (#1629)', () => {
    expect(equip(gearFor('armor', 30))).toBe(true); // it can be picked up and carried
    expect(wear(0)).toBe(false); // at Lv.10 the Lv.30 waits in the grid
    player.level = 30;
    expect(wear(0)).toBe(true); // and goes on at its own level
  });

  it('a weapon won\'t go on while your DEX falls short', () => {
    equip(gearFor('weapon', 35));
    player.level = 35; // the level gate is passed; only the DEX falls short (#1629)
    expect(wear(0)).toBe(false); // 10 base DEX isn't the 18 it needs
  });

  it('a weapon goes on once your DEX and VIT are both enough', () => {
    equip(gearFor('weapon', 35));
    player.level = 35; // the Lv.35 goes on at its own level (#1629)
    player.stats.dex = 8; // 18 DEX; the base 10 VIT already covers its 9
    expect(wear(0)).toBe(true);
    expect(gear.weapon?.lvl).toBe(35);
  });

  it('a weapon won\'t go on while your VIT falls short', () => {
    equip(gearFor('weapon', 35));
    player.level = 35; // the level gate is passed; only the VIT falls short (#1629)
    player.stats.dex = 8;
    player.stats.vit = -2; // 8 VIT, under the 9 it needs
    expect(wear(0)).toBe(false);
  });

  it('wearing a piece swaps what you had on into the grid; taking it off puts it back', () => {
    equip(gearFor('weapon', 10));
    equip(gearFor('weapon', 20)); // the grid: [Lv.10, Lv.20]
    expect(wear(0)).toBe(true);
    expect(gear.weapon?.lvl).toBe(10);
    expect(levels()).toEqual([1, 20]); // the starting Repeaters took the Lv.10's slot in the grid

    expect(unequip('weapon')).toBe(true);
    expect(gear.weapon).toBeNull();
    expect(levels()).toEqual([1, 20, 10]); // the Lv.10 bow goes back into the grid
  });

  it('with the grid full, the next piece is left where it lies', () => {
    while (inventory.length < SLOTS) inventory.push({ what: 'gear', gear: gearFor('armor', 1) });
    expect(equip(gearFor('weapon', 3))).toBe(false);
    expect(inventory).toHaveLength(SLOTS);
  });

  it('taking a piece off into a full grid says so, and it stays on', () => {
    equip(gearFor('weapon', 10));
    wear(0); // put it on, so the grid's first slot is the one it came from
    while (inventory.length < SLOTS) inventory.push({ what: 'gear', gear: gearFor('armor', 1) });
    expect(unequip('weapon')).toBe(false);
    expect(gear.weapon?.lvl).toBe(10);
  });

  it('in the Esc menu, Z opens a piece\'s menu: it goes on, then goes', () => {
    equip(gearFor('weapon', 20));
    equip(gearFor('weapon', 5)); // into the list's second row, below the Lv.20
    tap('escape');
    game.pause!.page = 'inventory';
    game.pause!.row = 1; // the list's second row, the Lv.5 bow

    tap('z'); // the menu opens over the row; nothing happens yet
    expect(game.pause!.menu?.slot).toBe(1);
    tap('z'); // its first option is TO LEFT: both hands are full (#901)
    expect(gear.weapon?.lvl).toBe(5);
    expect(levels(0)).toBe(20); // the Lv.20 bow kept its slot; the starting Repeaters came out

    tap('z'); // the menu over the row, now holding the Repeaters
    expect(game.pause!.menu?.slot).toBe(1);
    tap('down'); tap('down'); // down past TO LEFT and TO RIGHT to TOSS
    tap('z'); // the toss asks first (#1619)
    tap('z'); // yes: the Repeaters goes
    expect(inventory).toHaveLength(1); // the Repeaters is tossed; the Lv.20 remains
    expect(levels(0)).toBe(20);
    expect(gear.weapon?.lvl).toBe(5);
    expect(game.pause).toBeTruthy();
    tap('escape');
  });

  it('armor takes a flat DEF off each hit', () => {
    player.level = 30; // the Lv.30 goes on at its own level (#1629)
    expect(equip(gearFor('armor', 30))).toBe(true);
    wear(0);
    expect(gearDef()).toBeCloseTo(21, 0); // 4 × 300 at Lv.30, not the 35% it used to be
    player.invuln = 0;
    player.hp = player.hpMax; // the Lv.30 pool is full before the hit (#1629)
    player.dex = 0; // no evasion: the hit must land for the DEF to show
    hurtPlayer(100, undefined, player.level); // an even-level attacker, so the miss roll can't save them
    expect(player.hp).toBe(player.hpMax - 79);
  });

  describe('drops', () => {
    /** Kill the same enemy over and over until it leaves gear behind. */
    function killUntilGearDrops(): Mob {
      step(1); // one frame on this floor first: gear left from an earlier floor is cleared on the first frame
      const m = dummy(100);
      for (let i = 0; i < 80 && gearDrops.length === 0; i++) {
        m.dead = false;
        killMob(m);
        m.hp = 1e6;
      }
      return m;
    }
    /** The same, for an enemy you've already placed. */
    function killUntilGearDropsFrom(m: Mob): void {
      for (let i = 0; i < 80 && gearDrops.length === 0; i++) {
        m.dead = false;
        killMob(m);
        m.hp = 1e6;
      }
    }

    it('an enemy can leave its own trophy where it fell', () => {
      // pin the rolls so only the trophy chance lands: the first — and only —
      // drop is the snail's trophy, whatever the seeded stream holds
      vi.spyOn(Math, 'random').mockReturnValue(P.LOOT_RATES.trophy - 0.001);
      killUntilGearDrops();
      vi.restoreAllMocks();
      expect(gearDrops.length).toBeGreaterThan(0);
      expect(gearDrops[0].item.what).toBe('trophy');
      expect(gearDrops[0].item.trophy).toBe('Blue Shell'); // the Garden Snail's (see MOB_TYPES)
      expect(gearDrops[0].item.count).toBe(1);
    });

    it('the table is the game\'s three rates, a boss\'s all multiplied', () => {
      expect(dropTable(dummy(100))).toEqual(P.LOOT_RATES);
      const b = dummy(100);
      b.boss = true;
      expect(dropTable(b)).toEqual({
        trophy: P.LOOT_RATES.trophy * P.BOSS_LOOT_MULT,
        gear: P.LOOT_RATES.gear * P.BOSS_LOOT_MULT,
        potion: P.LOOT_RATES.potion * P.BOSS_LOOT_MULT,
      });
    });

    it('the game-wide gear rate is 1 in 500 (#1539)', () => {
      expect(P.LOOT_RATES.gear).toBe(1 / 500);
    });

    it('a mob\'s list is plain trophies and each one rolls on its own', () => {
      gearDrops.length = 0;
      const m = dummy(100);
      m.type = { ...m.type, drops: ['Blue Shell', 'Crab Claw', 'Rabbit\'s Foot'] };
      vi.spyOn(Math, 'random').mockReturnValue(0); // everything rolls true
      killMob(m);
      expect(gearDrops.filter((d) => d.item.what === 'trophy').map((d) => (d.item as { trophy: string }).trophy))
        .toEqual(['Blue Shell', 'Crab Claw', 'Rabbit\'s Foot']);
      vi.restoreAllMocks();
    });

    it('gear and potions come off the shared pools, the gear sized off the mob (#1572)', () => {
      gearDrops.length = 0;
      player.level = 20; // the enemy is a Lv.8 snail, you are not
      vi.spyOn(Math, 'random').mockReturnValue(0); // everything rolls true
      killMob(dummy(100));
      const items = gearDrops.map((d) => d.item);
      expect(items.some((i) => i.what === 'gear' && i.gear.kind === 'weapon' && i.gear.lvl === 10)).toBe(true);
      expect(items.some((i) => i.what === 'gear' && i.gear.kind === 'armor' && i.gear.lvl === 10)).toBe(true);
      expect(items.some((i) => i.what === 'potion')).toBe(true);
      vi.restoreAllMocks();
    });

    it('an item\'s rarity divides its kind\'s rate', () => {
      gearDrops.length = 0;
      const pool = GEAR_POOL.weapon;
      pool.length = 0;
      pool.push({ rarity: 2 }); // one item, at half the gear rate
      vi.spyOn(Math, 'random').mockReturnValue(P.LOOT_RATES.gear / 2 - 0.001); // just under
      killMob(dummy(100));
      expect(gearDrops.some((d) => d.item.what === 'gear' && d.item.gear.kind === 'weapon')).toBe(true);
      gearDrops.length = 0;
      vi.spyOn(Math, 'random').mockReturnValue(P.LOOT_RATES.gear / 2 + 0.001); // just over
      killMob(dummy(100));
      expect(gearDrops.some((d) => d.item.what === 'gear' && d.item.gear.kind === 'weapon')).toBe(false);
      vi.restoreAllMocks();
    });

    it('a piece dropped in mid-air falls and lands on the floor', () => {
      step(1); // (gear from an earlier floor clears on the first frame)
      const m = dummy(100);
      m.y -= 60; // a flying enemy, well above the floor
      killUntilGearDropsFrom(m);
      const drop = gearDrops[0];
      step(60);
      expect(drop.landed).toBe(true);
      expect(drop.y).toBe(ground().y);
    });

    it('walking over it leaves it lying; X picks it up', () => {
      vi.spyOn(Math, 'random').mockReturnValue(P.LOOT_RATES.trophy - 0.001); // only the trophy lands (see above)
      killUntilGearDrops();
      vi.restoreAllMocks();
      const drop = gearDrops[0];
      player.x = drop.x;
      player.y = drop.y - player.h;
      player.onGround = true;
      step(1);
      expect(inventory).toHaveLength(0); // it lies there until you pick it up

      tap('x');
      expect(inventory).toHaveLength(1); // it goes into the grid, not onto you
      expect(inventory[0].what).toBe('trophy');
      expect(gearDrops).toHaveLength(0);
    });

    it('two of the same trophy share one slot until it is full, then another opens', () => {
      addTrophy('Blue Shell', 3);
      addTrophy('Blue Shell', 2);
      expect(inventory).toHaveLength(1); // one slot for the stack
      expect(trophyCount('Blue Shell')).toBe(5);
      addTrophy('Blue Shell', 95);
      expect(trophyCount('Blue Shell')).toBe(100); // the stack fills to 99, the rest opens another (#1777)
      expect(inventory).toHaveLength(2);
      addTrophy('Green Shell');
      expect(inventory).toHaveLength(3); // a different trophy takes its own slot
    });

    it('gear left lying is gone once you leave the floor', () => {
      killUntilGearDrops();
      expect(gearDrops.length).toBeGreaterThan(0);
      gotoPlace(climb(3));
      step(1);
      expect(gearDrops).toHaveLength(0);
    });
  });

  describe('saving', () => {
    beforeEach(() => { vi.stubGlobal('localStorage', memoryStorage()); });
    afterEach(() => {
      clearSave();
      clearGear();
      vi.unstubAllGlobals();
    });

    it('a saved piece snaps down to its step on load', () => {
      equip({ kind: 'weapon', name: 'Spanners', lvl: 7 });
      wear(0);
      save();
      clearGear();
      load();
      expect(gear.weapon?.lvl).toBe(5);
    });

    it('your gear and your inventory survive a reload', () => {
      player.level = 30; // the Lv.20 and Lv.30 go on at their own levels (#1629)
      equip(gearFor('weapon', 20));
      wear(0); // the Lv.20 goes on; the starting Repeaters takes its slot
      equip(gearFor('armor', 30));
      wear(1); // the Lv.30 goes on; the starting Tabard takes its slot
      equip(gearFor('weapon', 7)); // a spare, left in the grid
      save();
      clearGear(); // back to the starting kit
      load();
      expect(gear.weapon?.name).toBe(gearFor('weapon', 20).name);
      expect(gear.offhand?.name).toBe('Repeaters'); // the untouched right hand survived too (#901)
      expect(gear.armor?.lvl).toBe(30);
      expect(inventory).toEqual([
        { what: 'gear', gear: gearFor('weapon', 1) }, // the starting pieces the swaps left behind
        { what: 'gear', gear: gearFor('armor', 1) },
        { what: 'gear', gear: gearFor('weapon', 7) },
      ]);
    });

    it('a v13 save\'s weapon is copied into the new right hand, scrolls stripped (#901)', () => {
      const old = snapshot();
      old.v = 13;
      old.gear = {
        weapon: { kind: 'weapon', name: 'Twinstaves', lvl: 10, scrolls: [{ line: 'attack', tier: '100', ok: true }] },
        armor: { kind: 'armor', name: 'Linen Tabard', lvl: 1 },
      };
      apply(old);
      expect(gear.weapon?.scrolls).toEqual([{ line: 'attack', tier: '100', ok: true }]); // the weapon keeps its scrolls
      expect(gear.offhand).toEqual({ kind: 'weapon', name: 'Twinstaves', lvl: 10 }); // a clean copy in the right hand
      expect(baseWatt()).toBeCloseTo(weaponWatt(gear.weapon!), 9); // both hands alike: the average is unchanged
    });
  });
});

describe('saving and loading', () => {
  beforeEach(() => { vi.stubGlobal('localStorage', memoryStorage()); });
  afterEach(() => {
    clearSave();
    vi.unstubAllGlobals();
  });

  it('a save keeps your level, EXP, points, stats, skill ranks and town', () => {
    arena(35);
    gotoPlace({ town: 'mossgate' });
    player.exp = 123;
    player.ap = 7;
    player.sp = 2;
    player.stats.dex = 9;
    player.ranks['double-shot'] = true;
    player.ranks['rising-arrows'] = true;
    player.ranks['crystal-tide'] = true;
    save();
    const saved = JSON.stringify(snapshot());

    arena(1);
    player.ap = 0;
    player.sp = 0;
    player.ranks['rising-arrows'] = false;
    player.ranks['crystal-tide'] = false;
    const place = load();
    expect(samePlace(place, { town: 'mossgate' })).toBe(true);
    // (after arena(1) the current town differs, so compare as if you were in Mossgate)
    expect(JSON.stringify({ ...snapshot(), town: 'mossgate' })).toBe(saved);
  });

  it('an old low-level save is given Double Shot on load; an established one keeps its ranks (#1360)', () => {
    arena(1);
    const young = snapshot();
    young.level = 5;
    young.ranks = { ...young.ranks, 'double-shot': false };
    apply(young);
    expect(player.ranks['double-shot']).toBe(true); // below the starter phase: healed

    const established = snapshot();
    established.level = 30;
    established.ranks = { ...established.ranks, 'double-shot': false };
    apply(established);
    expect(player.ranks['double-shot']).toBe(false); // past it: ranks kept as saved
  });

  it('the starting pieces survive a save and load', () => {
    arena(1);
    clearGear(); // the starting kit: a Repeaters in each hand and a Linen Tabard on the back
    save();
    gear.weapon = null; gear.offhand = null; gear.armor = null; // strip them back off
    expect(load()).not.toBe(null);
    expect(gear.weapon?.name).toBe('Repeaters');
    expect(gear.offhand?.name).toBe('Repeaters');
    expect(gear.armor?.name).toBe('Linen Tabard');
  });

  it('you resume in the latest town: the town itself, or the start of the path you were on', () => {
    expect(lastTown({ town: 'mossgate' })).toBe('mossgate');
    expect(lastTown({ path: 'woods', floor: 2 })).toBe('saltwick');
    expect(lastTown({ path: 'tidepools', floor: 2 })).toBe('glimmerdeep');
  });

  it('a save made on a path resumes in the town the path starts from', () => {
    arena(1);
    gotoPlace({ path: 'woods', floor: 2 });
    save();
    gotoPlace(START);
    expect(samePlace(load(), { town: 'saltwick' })).toBe(true);
  });

  it('a save in a town gone from the map resumes at the start', () => {
    arena(1);
    localStorage.setItem('archer-game:save', JSON.stringify({ ...snapshot(), town: 'atlantis' }));
    expect(samePlace(load(), START)).toBe(true);
  });

  it('a save from the old map starts over at Saltwick', () => {
    arena(35);
    gotoPlace({ town: 'glimmerdeep' });
    save();
    const saved = JSON.stringify({ ...snapshot(), v: 8 }); // the same save, written before the twelve areas replaced the six paths
    localStorage.setItem('archer-game:save', saved);
    expect(player.level).toBe(35); // what the old save carried
    expect(samePlace(load(), START)).toBe(true);
    expect(player.level).toBe(1); // the wipe resets progress, not just the place
  });

  it('loading works out your derived stats again', () => {
    arena(35);
    save();
    arena(1);
    load();
    expect(player.hp).toBe(player.hpMax);
    expect(player.level).toBe(35);
    expect(player.war).toBe(50); // a bare 5-watt bow × 10 DEX, rebuilt from the loaded level
  });

  it('a corrupt save is ignored', () => {
    expect(apply('junk')).toBe(null);
  });

  it('a current save is kept as it is', () => {
    const cur = { v: 10, level: 50, exp: 10, ap: 3, sp: 2, stats: { dex: 9 }, ranks: { 'quick-shot': true }, town: 'mossgate' };
    expect(apply(cur)).not.toBe(null);
    expect(player.level).toBe(50);
    expect(player.ap).toBe(3);
    expect(player.ranks['quick-shot']).toBe(true);
  });

  it('out-of-range values are clamped', () => {
    apply({ v: 10, level: 1e9, exp: -5, ap: 'x', sp: 3, stats: { dex: -2 }, ranks: { 'quick-shot': 99, 'electric-blitz': 1 }, town: 0 });
    expect(player.level).toBe(100);
    expect(player.exp).toBe(0);
    expect(player.ap).toBe(0);
    expect(player.stats.dex).toBe(0);
    expect(player.ranks['quick-shot']).toBe(true);
    expect(player.ranks['electric-blitz']).toBeTruthy();
  });

  it('a reset forgets the save', () => {
    arena(1);
    save();
    clearSave();
    expect(hasSave()).toBe(false);
    expect(samePlace(load(), START)).toBe(true);
  });
});

describe('enemy levels and EXP', () => {
  function snailExp(floor: number, playerLevel: number): number {
    arena(playerLevel);
    gotoPlace(climb(floor));
    game.mobs = [];
    spawnMob({ x: 100, y: ground().y, types: ['Garden Snail'] } as never, SNAIL);
    return game.mobs[0].exp;
  }
  it('an enemy\'s EXP comes from its floor, not your level', () => {
    expect(snailExp(3, 1)).toBe(snailExp(3, 40));
  });

  it('the same enemy is worth the same on every floor it appears on', () => {
    expect(snailExp(8, 5)).toBe(snailExp(2, 5));
  });

  it('higher-level enemies are worth more, and an enemy\'s EXP multiplier scales its reward', () => {
    expect(mobExp(20)).toBeGreaterThan(mobExp(10));
    expect(Math.abs(mobExp(5, 10) - mobExp(5) * 10)).toBeLessThanOrEqual(10);
  });

  it('a species\'s HP share scales its EXP, and an elite\'s rides on top (#1449)', () => {
    const expOf = (name: string, elite = false): number => {
      arena(1);
      game.mobs = [];
      spawnMob({ x: 100, y: ground().y, types: [name] } as never, MOB_TYPES.find((t) => t.n === name)!, elite);
      return game.mobs[0].exp;
    };
    // a Lv.18 pair: the Borer Beetle (hp 150) and the Bat (hp 80)
    const beetle = expOf('Borer Beetle'), bat = expOf('Bat');
    expect(beetle).toBe(Math.round(mobExp(18) * 1.5));
    expect(bat).toBe(Math.round(mobExp(18) * 0.8));
    expect(beetle / bat).toBeCloseTo(1.875, 1);
    expect(expOf('Borer Beetle', true)).toBe(beetle * ELITE.EXP);
  });

  it('a spawned enemy has its own level and HP, whatever your level', () => {
    arena(1);
    gotoPlace(climb(3)); // Beach 2
    spawnMob(game.floor.spawns[0], SNAIL);
    const first = game.mobs[game.mobs.length - 1];
    expect(first.level).toBe(SNAIL.lvl);
    expect(first.exp).toBe(Math.round(mobExp(SNAIL.lvl) * SNAIL.hp / 100)); // its species' HP share scales its EXP (#1449)

    player.level = 40;
    spawnMob(game.floor.spawns[0], SNAIL);
    expect(game.mobs[game.mobs.length - 1].hpMax).toBe(first.hpMax);
  });

});

describe('stats', () => {
  it('attack grows with your weapon\'s watt, not your level', () => {
    arena(1);
    clearGear();
    const plain = player.war; // two 5-watt Repeaters average to a 5-watt bow × 10 DEX
    player.level = 35; // the Lv.35 goes on at its own level (#1629)
    equip(gearFor('weapon', 35));
    player.stats.dex = 8; // 18 DEX: enough to lift the Lv.35 Longshots (#1243)
    wear(0);
    unequip('offhand'); // one hand bare: a lone weapon reads its full watt (#901)
    expect(player.war).toBeGreaterThan(plain);
    expect(player.war).toBeCloseTo(13.99 * 18, 0); // the Lv.35 Longshots' watt × 18 DEX
  });

  it('each DEX point adds one watt of attack, at any level', () => {
    arena(40);
    clearGear();
    const base = player.war; // a bare 5-watt bow × 10 DEX
    player.stats.dex = 10;
    recalcStats();
    expect(STAT_GAIN.dex).toBe(1);
    expect(player.war / base).toBeCloseTo(2, 9); // the same bow now × 20 DEX
  });

  it('each VIT point is +2% max HP', () => {
    arena(1);
    const base = player.hpMax;
    player.stats.vit = 1;
    recalcStats();
    expect(player.hpMax).toBe(Math.round(base * 1.02));
  });

  it('spending an AP dings', () => {
    arena(1);
    const ding = vi.spyOn(sfx, 'statUp');
    player.ap = 1;
    spendStat('dex');
    expect(ding).toHaveBeenCalledTimes(1);
    ding.mockRestore();
  });

  it('with no AP to spend, nothing dings', () => {
    arena(1);
    const ding = vi.spyOn(sfx, 'statUp');
    player.ap = 0;
    spendStat('dex');
    expect(ding).not.toHaveBeenCalled();
    ding.mockRestore();
  });
});

describe('jobs and the Sage', () => {
  /** A 1st-job archer at the given level. */
  function archerAt(level: number): void {
    arena(level);
    player.job = JOBS[0];
    recalcStats();
  }

  it('below Lv.10 the Sage sends you away, and 2nd job skills are not yours yet', () => {
    archerAt(9);
    visitSage(2);
    expect(confirmUi.open).toBe(false);
    expect(player.job.job).toBe(1);
    player.ranks['acrobatics'] = false;
    expect(skillStatus('acrobatics').label).toBe('SEE THE SAGE');
  });

  it('reaching a job level posts a feed line naming the job and its Sage town (#1238)', () => {
    archerAt(9);
    feed.length = 0;
    player.exp = player.expNext - 1;
    gainExp(1);
    expect(player.level).toBe(10);
    expect(feed.some((l) => l.text === 'FLEETFOOT AWAITS - THE SAGE IN REEDMOUTH')).toBe(true);
  });

  it('a level that is not a job level posts no job line (#1238)', () => {
    archerAt(11);
    feed.length = 0;
    player.exp = player.expNext - 1;
    gainExp(1);
    expect(player.level).toBe(12);
    expect(feed.some((l) => l.text.includes('AWAITS'))).toBe(false);
  });

  it('at Lv.10, 2nd job skills say to see the Sage, and he offers the 2nd job', () => {
    archerAt(10);
    player.ranks['acrobatics'] = false;
    expect(skillStatus('acrobatics').label).toBe('SEE THE SAGE');
    visitSage(2);
    expect(confirmUi.open).toBe(true);
    expect(confirmUi.yes).toBe(true);
  });

  it('saying yes closes the dialog and the upgrade banner shows at once', () => {
    archerAt(10);
    visitSage(2);
    expect(confirmUi.title).toBe('2ND JOB: FLEETFOOT?');
    tap('double-shot'); // Z takes the YES that is already picked
    expect(confirmUi.open).toBe(false); // the dialog is gone...
    expect(game.banner?.text).toBe('FLEETFOOT'); // ...and the banner is up on the same frame
    expect(game.banner?.sub).toBe('NEW SKILLS AVAILABLE');
  });

  it('at the top of the ladder the Sage offers nothing, with no caption', () => {
    archerAt(60);
    advanceJob();
    advanceJob();
    advanceJob();
    visitSage(4);
    expect(confirmUi.open).toBe(false);
    expect(player.job.job).toBe(4);
  });

  it('at Lv.60 the Stormcaller expert makes a Windrunner a Stormcaller', () => {
    archerAt(60);
    advanceJob();
    advanceJob();
    expect(nextJob()?.name).toBe('Stormcaller');
    expect(canAdvance()).toBe(true);
    expect(advanceJob()).toBe(true);
    expect(player.job.job).toBe(4);
  });

  it('the 4th job adds 400 HP and MP', () => {
    archerAt(60);
    advanceJob();
    advanceJob();
    advanceJob();
    expect(player.job.hpmp).toBe(400);
  });

  it('a Windrunner below Lv.60 cannot yet take the 4th job', () => {
    archerAt(59);
    advanceJob();
    advanceJob();
    expect(canAdvance()).toBe(false);
  });

  it('taking the 2nd job unlocks its skills and adds 100 HP and MP', () => {
    archerAt(10);
    player.ranks['nimble'] = false;
    const hp = player.hpMax, mp = player.mpMax;
    visitSage(2);
    confirmUi.open = false;
    confirmUi.onYes();
    expect(player.job.job).toBe(2);
    expect(player.hpMax).toBe(hp + 100);
    expect(player.mpMax).toBe(mp + 100);
    expect(skillStatus('nimble').label).not.toBe('SEE THE SAGE');
  });

  it('a skill behind an unlearned prerequisite is locked: its NEEDS line is red (#1540)', () => {
    archerAt(10);
    player.ranks['rush-toss'] = false; // the arena's kit learns both; unlearn them to lock the pair
    player.ranks['rising-arrows'] = false;
    visitSage(2);
    confirmUi.open = false;
    confirmUi.onYes();
    expect(prereqLocked('rising-arrows')).toBe(true);
    const st = skillStatus('rising-arrows');
    expect(st.label).toBe('NEEDS Rush Toss');
    expect(st.col).toBe('#e88a7a'); // the red negative values get
    player.ranks['rush-toss'] = true;
    expect(prereqLocked('rising-arrows')).toBe(false);
    expect(skillStatus('rising-arrows').col).not.toBe('#e88a7a');
  });



  it('a sage gives only his own job: a skipped one is not offered', () => {
    archerAt(30);
    visitSage(3); // the Windrunner sage, to an archer who never took Fleetfoot
    expect(confirmUi.open).toBe(false);
    expect(player.job.job).toBe(1);
  });

  it('a sage points you to the town of the job you skipped', () => {
    archerAt(30);
    feed.length = 0;
    visitSage(3);
    expect(feed.at(-1)?.text).toBe('The Fleetfoot advancement is in Reedmouth Village');
  });

  it("the ADVANCE row names the job when it is this sage's to give", () => {
    archerAt(10);
    expect(advanceLabel(2)).toBe('Fleetfoot');
  });

  it("the ADVANCE row names the job's town when it is another sage's", () => {
    archerAt(10);
    expect(advanceLabel(3)).toBe('Fleetfoot: Reedmouth');
  });

  it('by the 3rd job the bonus is +200 in all', () => {
    archerAt(60);
    advanceJob();
    advanceJob();
    expect(player.job.job).toBe(3);
    expect(player.job.hpmp).toBe(200);
  });

  it('after the 4th job there is no job after it', () => {
    archerAt(60);
    advanceJob();
    advanceJob();
    advanceJob();
    expect(nextJob()).toBeFalsy();
    expect(canAdvance()).toBe(false);
  });

  describe('saved jobs', () => {
    function thirdJobSave(): ReturnType<typeof snapshot> {
      archerAt(60);
      advanceJob();
      advanceJob();
      const saved = snapshot();
      archerAt(60);
      return saved;
    }

    it('your job is saved', () => {
      apply(thirdJobSave());
      expect(player.job.job).toBe(3);
    });

    it('a saved job never runs ahead of its level', () => {
      apply({ ...thirdJobSave(), job: 3, level: 20 });
      expect(player.job.job).toBe(2);
    });

    it('a Lv.60 save in the 4th job loads as the 4th', () => {
      apply({ ...thirdJobSave(), job: 4, level: 60 });
      expect(player.job.job).toBe(4);
    });

    it('a save in the 4th job below Lv.60 loads as the 3rd', () => {
      apply({ ...thirdJobSave(), job: 4, level: 59 });
      expect(player.job.job).toBe(3);
    });

    it('a save without a job starts at the 1st', () => {
      apply({ ...thirdJobSave(), job: undefined });
      expect(player.job.job).toBe(1);
    });
  });
});

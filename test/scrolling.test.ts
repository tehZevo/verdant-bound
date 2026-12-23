// Scrolls (#1500): the slots a piece holds, what applying one does to it,
// how each line's bonus rides into combat, how they survive a save, and the
// Esc menu's UPGRADE page that spends them; and the blacksmith (#1501) who
// crushes trophies into powder and sells the scrolls.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { arena, dummy, memoryStorage, step, tap } from './helpers';
import { SCROLL_BONUS, SMITH } from '../src/config';
import { hurtPlayer } from '../src/boss';
import {
  applyScroll, clearGear, equip, gear, gearCurve, gearDef, gearFor, scrollSlots, wear, weaponWatt, wornBonus,
} from '../src/gear';
import {
  addPotion, addPowder, addScroll, addTrophy, clearInventory, powderCount, scrollCount, SLOTS, takeScroll, trophyCount,
} from '../src/inventory';
import { apply, clearSave, load, save, snapshot } from '../src/save';
import { critChance, damage } from '../src/combat';
import { game, gotoPlace, player } from '../src/state';
import { TOWNS } from '../src/world';
import { townPlanFor } from '../src/townfloor';
import { buyScrolls, crush, openSmith, scrollCost, smith, smithGear, smithRows, smithStock } from '../src/blacksmith';
import { gearPrice, wallet } from '../src/economy';
import { inventory } from '../src/inventory';
import { mobLevel } from '../src/world';
import { caption } from '../src/smithdraw';
import { tinyWidth } from '../src/tinyfont';
import { recalcStats, statTotal } from '../src/progress';
import { hasStatus } from '../src/status';
import { applyPicked, scrollStacks, upgradesTap, upgradesUi } from '../src/upgrades';
import { openPause } from '../src/pausemenu';
import type { ScrollLine, ScrollTier } from '../src/types';

/** Make every random roll come out as `r` (0 to 1) until the test ends. */
const rollsAre = (r: number): void => { vi.spyOn(Math, 'random').mockReturnValue(r); };

describe('scroll slots', () => {
  it('a piece holds one scroll below Lv.30, two at Lv.30-55, three at Lv.60 and up (#1500)', () => {
    expect(scrollSlots(gearFor('weapon', 1))).toBe(1);
    expect(scrollSlots(gearFor('weapon', 25))).toBe(1);
    expect(scrollSlots(gearFor('armor', 29))).toBe(1);
    expect(scrollSlots(gearFor('weapon', 30))).toBe(2);
    expect(scrollSlots(gearFor('armor', 55))).toBe(2);
    expect(scrollSlots(gearFor('weapon', 59))).toBe(2);
    expect(scrollSlots(gearFor('weapon', 60))).toBe(3);
    expect(scrollSlots(gearFor('armor', 100))).toBe(3);
  });

  it('a full piece takes no more: the scroll is not spent and the piece survives', () => {
    arena(10);
    clearGear();
    const w = gearFor('weapon', 10);
    gear.weapon = w;
    expect(applyScroll(w, 'attack', '100')).toBe(true);
    expect(applyScroll(w, 'crit', '100')).toBe(false); // no free slot
    expect(w.scrolls).toHaveLength(1);
    expect(w.scrolls![0].line).toBe('attack');
    expect(w.name).toBe('Twinstaves'); // the piece itself is never destroyed
  });

  it('the gear curve runs from 1 at Lv.1 to 20 at Lv.100, and the watt rides it', () => {
    expect(gearCurve(1)).toBe(1);
    expect(gearCurve(100)).toBeCloseTo(20, 9);
    expect(weaponWatt(gearFor('weapon', 1))).toBe(5);
    expect(weaponWatt({ kind: 'weapon', name: 'Auroras', lvl: 100 })).toBe(100);
  });
});

describe('applying a scroll', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('a 100% scroll always lands: the piece records it and the bonus is live', () => {
    arena(10);
    clearGear();
    const w = gearFor('weapon', 10);
    gear.weapon = w;
    expect(applyScroll(w, 'attack', '100')).toBe(true);
    expect(w.scrolls).toEqual([{ line: 'attack', tier: '100', ok: true }]);
    // the attack line rides the gear curve, so its share keeps pace with the watt
    expect(wornBonus(w, 'attack')).toBe(SCROLL_BONUS.attack * gearCurve(10));
  });

  it('a risky scroll can burn away: the slot is spent, the bonus is not', () => {
    rollsAre(0.5); // the 30% tier fails
    arena(10);
    clearGear();
    const w = gearFor('weapon', 10);
    gear.weapon = w;
    expect(applyScroll(w, 'attack', '30')).toBe(false);
    expect(w.scrolls).toEqual([{ line: 'attack', tier: '30', ok: false }]);
    expect(wornBonus(w, 'attack')).toBe(0);
    // the burned scroll still spent its one slot: a sure scroll cannot go on
    expect(applyScroll(w, 'crit', '100')).toBe(false);
    expect(w.scrolls).toHaveLength(1);
  });

  it('a piece keeps only its own scrolls: swapping to a fresh one is a clean slate', () => {
    arena(10);
    clearGear();
    applyScroll(gear.weapon!, 'attack', '100');
    const w = gearFor('weapon', 10);
    gear.weapon = w;
    recalcStats();
    expect(w.scrolls).toBeUndefined();
  });
});

describe('scroll bonuses in combat', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('an attack scroll adds its share of the gear curve to your attack', () => {
    arena(10);
    clearGear();
    const before = player.war;
    applyScroll(gear.weapon!, 'attack', '100');
    expect(player.war - before).toBeCloseTo(SCROLL_BONUS.attack * gearCurve(gear.weapon!.lvl), 6);
  });

  it('a crit scroll raises your crit chance', () => {
    arena(10);
    clearGear();
    const before = critChance();
    applyScroll(gear.armor!, 'crit', '100');
    expect(critChance() - before).toBeCloseTo(SCROLL_BONUS.crit, 9);
  });

  it('a defense scroll raises the armour\'s share of damage reduction', () => {
    arena(10);
    clearGear();
    const before = gearDef();
    applyScroll(gear.armor!, 'defense', '100');
    expect(gearDef()).toBeCloseTo(before * (1 + SCROLL_BONUS.defense), 9);
  });

  it('a stat scroll adds to its own stat only, counting like AP points', () => {
    arena(10);
    clearGear();
    expect(statTotal('vit')).toBe(10);
    applyScroll(gear.weapon!, 'vit', '100');
    expect(statTotal('vit')).toBe(10 + SCROLL_BONUS.vit);
    expect(statTotal('dex')).toBe(10);
    expect(statTotal('wis')).toBe(10);
  });

  it('a DEX scroll raises the live DEX', () => {
    arena(10);
    clearGear();
    applyScroll(gear.weapon!, 'dex', '100');
    expect(player.dex).toBe(10 + SCROLL_BONUS.dex);
  });

  it('evasion scrolls add to the roll that decides whether a hit misses you', () => {
    arena(10);
    clearGear();
    player.invuln = 0;
    rollsAre(0.12);
    // an even match: nothing but your DEX's evasion (10%) is in the way
    expect(hurtPlayer(10, 0, player.level)).toBe(true); // 12% beats 10%: it lands
    player.invuln = 0;
    applyScroll(gear.armor!, 'evasion', '100');
    expect(hurtPlayer(10, 0, player.level)).toBe(false); // 12% loses to 13%: it misses
  });

  it('lifesteal scrolls heal you for a share of the damage you land', () => {
    arena(10);
    clearGear();
    const m = dummy(140);
    applyScroll(gear.armor!, 'lifesteal', '100');
    player.hp = 1; // below full, so the heal shows
    game.dmgNums.length = 0;
    damage(m, 1);
    step(1); // the hit lands on its own beat
    const dealt = game.dmgNums[game.dmgNums.length - 1].v;
    expect(dealt).toBeGreaterThan(0);
    expect(player.hp).toBeCloseTo(1 + dealt * SCROLL_BONUS.lifesteal, 9);
  });

  it('a status scroll\'s hit may carry its own element', () => {
    arena(10);
    clearGear();
    const m = dummy(140);
    applyScroll(gear.armor!, 'chill', '100');
    const random = vi.spyOn(Math, 'random');
    random.mockReturnValueOnce(0.15); // the shot lands: it beats the 10% even-level glance (#1028)
    random.mockReturnValue(0.04);     // ...then the 5% proc fires
    damage(m, 1);
    step(1);
    expect(hasStatus(m, 'chill')).toBe(true);
  });

  it('a status scroll never carries another element', () => {
    arena(10);
    clearGear();
    const m = dummy(140);
    applyScroll(gear.armor!, 'chill', '100');
    const random = vi.spyOn(Math, 'random');
    random.mockReturnValueOnce(0.15); // the shot lands (#1028)
    random.mockReturnValue(0.04);     // ...and only its own element's proc rolls
    damage(m, 1);
    step(1);
    expect(hasStatus(m, 'burn')).toBe(false);
  });
});

describe('scrolls in the bag', () => {
  it('spending a scroll takes one off its stack, and the last takes the slot', () => {
    arena(10);
    clearInventory();
    addScroll('attack', '100', 2);
    addScroll('crit', '30', 1);
    expect(scrollCount('attack', '100')).toBe(2);
    expect(takeScroll('attack', '100')).toBe(true);
    expect(scrollCount('attack', '100')).toBe(1);
    expect(takeScroll('crit', '60')).toBe(false); // no such stack
    takeScroll('crit', '30');
    expect(scrollCount('crit', '30')).toBe(0);
    expect(scrollStacks().map((s) => s.line)).toEqual(['attack']); // the spent slot is gone
  });
});

describe('scrolls in the save', () => {
  beforeEach(() => { arena(10); clearGear(); vi.stubGlobal('localStorage', memoryStorage()); });
  afterEach(() => { clearSave(); clearGear(); vi.unstubAllGlobals(); });

  it('applied scrolls survive a save and load', () => {
    player.level = 30; // the Lv.30 goes on at its own level (#1629)
    equip(gearFor('armor', 30)); // two slots at Lv.30
    wear(0);
    applyScroll(gear.armor!, 'defense', '100');
    applyScroll(gear.armor!, 'crit', '100');
    save();
    clearGear(); // back to the starting kit
    load();
    expect(gear.armor?.lvl).toBe(30);
    expect(gear.armor?.scrolls).toEqual([
      { line: 'defense', tier: '100', ok: true },
      { line: 'crit', tier: '100', ok: true },
    ]);
  });

  it('a malformed scroll is discarded and one past the slots is truncated on load', () => {
    const s = snapshot();
    s.gear = {
      weapon: {
        kind: 'weapon', name: 'Repeaters', lvl: 1,
        scrolls: [
          { line: 'nonsense' as ScrollLine, tier: '100', ok: true }, // unknown line: gone
          { line: 'attack', tier: '100', ok: true }, // kept: the one slot
          { line: 'crit', tier: '100', ok: true }, // past the slots: truncated
        ],
      },
      armor: null,
    };
    apply(s);
    expect(gear.weapon?.scrolls).toEqual([{ line: 'attack', tier: '100', ok: true }]);

    // a piece whose scrolls are all malformed loads without any
    const t = snapshot();
    t.gear = {
      weapon: { kind: 'weapon', name: 'Repeaters', lvl: 1, scrolls: [{ line: 'nonsense' as ScrollLine, tier: 'bogus' as ScrollTier, ok: true }] },
      armor: null,
    };
    apply(t);
    expect(gear.weapon?.scrolls).toBeUndefined();
  });

  it('a v11 save\'s old stats scroll on gear loads as a DEX scroll (#1776)', () => {
    const s = { ...snapshot(), v: 11 };
    s.gear = { weapon: { kind: 'weapon', name: 'Repeaters', lvl: 1, scrolls: [{ line: 'stats' as ScrollLine, tier: '100', ok: true }] }, armor: null };
    apply(s);
    expect(gear.weapon?.scrolls).toEqual([{ line: 'dex', tier: '100', ok: true }]);
  });

  it('a v11 save\'s old 10% status scroll in the bag loads as a 30% burn scroll (#1776)', () => {
    const s = { ...snapshot(), v: 11 };
    s.inv = [{ what: 'scroll', line: 'status' as ScrollLine, tier: '10' as ScrollTier, count: 3 }];
    apply(s);
    expect(scrollCount('burn', '30')).toBe(3);
  });
});

describe('the upgrade screen', () => {
  afterEach(() => { vi.restoreAllMocks(); clearGear(); clearInventory(); });

  it('lists the bag\'s scrolls in bag order, and nothing else', () => {
    arena(10);
    clearInventory();
    addScroll('attack', '100', 2);
    addPotion('hp', 1, 'tiny'); // other kinds of loot are not scrolls
    addScroll('crit', '30', 1);
    expect(scrollStacks().map((s) => `${s.line}/${s.tier} x${s.count}`)).toEqual(['attack/100 x2', 'crit/30 x1']);
  });

  it('Z spends the picked scroll on the picked piece', () => {
    arena(10);
    clearInventory();
    clearGear();
    addScroll('attack', '100', 1);
    openPause('upgrade');
    const m = game.pause!;
    tap('down'); // onto the scroll row
    tap('z');
    expect(upgradesUi.note?.text).toBe('APPLIED');
    expect(gear.weapon?.scrolls).toEqual([{ line: 'attack', tier: '100', ok: true }]);
    expect(scrollCount('attack', '100')).toBe(0); // the scroll is spent
  });

  it('a full piece refuses the scroll without spending it', () => {
    arena(10);
    clearInventory();
    clearGear();
    applyScroll(gear.weapon!, 'attack', '100'); // its one slot, spent
    addScroll('crit', '100', 1);
    openPause('upgrade');
    const m = game.pause!;
    m.row = 0;
    applyPicked(m);
    expect(upgradesUi.note?.text).toBe('NO FREE SLOT');
    expect(scrollCount('crit', '100')).toBe(1); // the scroll is not spent
    expect(gear.weapon?.scrolls).toHaveLength(1);
  });

  it('Up climbs to the piece tabs and Right switches to the armour', () => {
    arena(10);
    clearGear();
    openPause('upgrade');
    const m = game.pause!;
    tap('up');
    expect(m.layer).toBe(1); // the worn pieces' tabs
    tap('right');
    expect(upgradesUi.piece).toBe(1);
    tap('down');
    expect(m.layer).toBe(0); // back down into the scroll list
  });

  it('a click on a piece tab picks it, and a second click on its row applies', () => {
    arena(10);
    clearInventory();
    clearGear();
    addScroll('defense', '100', 1);
    openPause('upgrade');
    const m = game.pause!;
    upgradesTap(150, 5, m); // the armour tab
    expect(upgradesUi.piece).toBe(1);
    expect(m.layer).toBe(1);
    upgradesTap(50, 55, m); // the scroll row: picked, not yet applied
    expect(upgradesUi.note).toBeUndefined();
    expect(m.row).toBe(0);
    upgradesTap(50, 55, m); // a second click on it applies it, as Z would
    expect(upgradesUi.note?.text).toBe('APPLIED');
    expect(gear.armor?.scrolls).toEqual([{ line: 'defense', tier: '100', ok: true }]);
    expect(scrollCount('defense', '100')).toBe(0);
  });
});
describe('the blacksmith', () => {
  beforeEach(() => {
    arena(10);
    clearInventory();
    smith.open = false;
  });

  it('stands in every full town (#1501)', () => {
    const full = TOWNS.filter((t) => townPlanFor(t.id) !== 'rest');
    const without = full.filter((t) => {
      const wards = [undefined, ...(t.wards ?? []).map((w) => w.id)];
      return !wards.some((ward) => {
        gotoPlace(ward ? { town: t.id, ward } : { town: t.id });
        return (game.floor.npcs ?? []).some((n) => n.kind === 'smith');
      });
    });
    expect(without).toEqual([]);
  });

  it('Up beside him opens his window', () => {
    const town = TOWNS.find((t) => townPlanFor(t.id) === 'plaza')!;
    gotoPlace({ town: town.id });
    const npc = game.floor.npcs!.find((n) => n.kind === 'smith')!;
    player.x = npc.x;
    player.y = npc.y - player.h;
    player.onGround = true;
    tap('up');
    expect(smith.open).toBe(true);
  });

  it('a trophy crushes into its mob theme\'s powder, and the trophy is spent', () => {
    addTrophy('Crab Claw', 2); // the Enemy Crab's: orange, so Might
    expect(crush('Crab Claw', 1)).toBe(1);
    expect(trophyCount('Crab Claw')).toBe(1);
    expect(powderCount('might')).toBe(1);
  });

  it('a Lv.60-and-under trophy crushes into 1 powder', () => {
    addTrophy('Raaaam Horn'); // the Lv.30 Raaaam's: grey, so Grace
    crush('Raaaam Horn', 1);
    expect(powderCount('grace')).toBe(1);
  });

  it('a Lv.61-and-up trophy crushes into 2 powder', () => {
    addTrophy('Toy Brick'); // the Lv.65 Brick Golem's: red, so Might
    crush('Toy Brick', 1);
    expect(powderCount('might')).toBe(2);
  });

  it('crushing carries past a full powder stack into a new one', () => {
    addPowder('might', 98);
    addTrophy('Crab Claw', 5);
    expect(crush('Crab Claw', 5)).toBe(5);
    expect(powderCount('might')).toBe(103); // the first stack fills, the rest opens another (#1777)
    expect(trophyCount('Crab Claw')).toBe(0);
  });

  it('crushing stops when the bag is full, keeping the trophies it could not crush', () => {
    addPowder('might', 98);
    for (let i = 0; i < SLOTS - 2; i++) equip(gearFor('weapon', 5));
    addTrophy('Crab Claw', 5);
    expect(crush('Crab Claw', 5)).toBe(1);
    expect(powderCount('might')).toBe(99);
    expect(trophyCount('Crab Claw')).toBe(4);
  });

  it('a pure scroll costs its tier\'s whole price in its one powder', () => {
    addPowder('might', 21);
    buyScrolls('attack', '60', 1);
    expect(powderCount('might')).toBe(1); // 20 spent
  });

  it('a hybrid scroll costs half its tier\'s price in each of its two powders', () => {
    addPowder('might', 11);
    addPowder('grace', 11);
    expect(buyScrolls('crit', '60', 1)).toBe(1);
    expect(powderCount('might')).toBe(1); // 10 spent
    expect(powderCount('grace')).toBe(1); // 10 spent
  });

  it('no scroll costs all three powders', () => {
    const colours = smithRows('scrolls').map((r) => (r.type === 'scroll' ? scrollCost(r.line, r.tier).length : 0));
    expect(Math.max(...colours)).toBe(2);
  });

  it('a scroll your powder cannot cover is not sold, and nothing is spent', () => {
    addPowder('might', SMITH.SCROLL_PRICE['100']!);
    expect(buyScrolls('lifesteal', '100', 1)).toBe(0); // needs Ward too
    expect(scrollCount('lifesteal', '100')).toBe(0);
    expect(powderCount('might')).toBe(SMITH.SCROLL_PRICE['100']);
  });

  it('he sells no dark scrolls', () => {
    const tiers = smithRows('scrolls').map((r) => (r.type === 'scroll' ? r.tier : ''));
    expect(tiers).not.toContain('dark70');
    expect(tiers).not.toContain('dark30');
  });

  it('the caption under a scroll row shows its chance and the stat one grants, and fits the window (#1765)', () => {
    expect(caption({ type: 'scroll', line: 'defense', tier: '100' })).toBe('100% TO SUCCEED · +5% DEF');
    expect(caption({ type: 'scroll', line: 'wis', tier: '30' })).toBe('30% TO SUCCEED · +6 WIS');
    expect(caption({ type: 'scroll', line: 'attack', tier: '60' })).toBe('60% TO SUCCEED · +10 WATT (SCALES W/ LV)');
    // the window is 220px wide and the caption is centred in it: none may overflow
    for (const r of smithRows('scrolls')) expect(tinyWidth(caption(r)), caption(r)).toBeLessThanOrEqual(220);
  });

  it('in his window, Z on a trophy asks how many, and Z again crushes that many', () => {
    addTrophy('Crab Claw', 5);
    openSmith();
    tap('z');
    expect(smith.qtyOpen).toBe(true);
    tap('up'); // 2
    tap('up'); // 3
    tap('z');
    expect(trophyCount('Crab Claw')).toBe(2);
    expect(powderCount('might')).toBe(3);
  });

  describe('his gear (#1766)', () => {
    beforeEach(() => {
      gotoPlace({ town: 'mossgate' });
      wallet.coins = 0;
    });

    it('he stocks three weapons, then three armour pieces', () => {
      expect(smithStock().map((g) => g.kind)).toEqual(['weapon', 'weapon', 'weapon', 'armor', 'armor', 'armor']);
    });

    it('the middle weapon is the step for the town\'s level', () => {
      expect(smithStock()[1]).toEqual(gearFor('weapon', mobLevel(game.floor.place)));
    });

    it('the weapons are the step below, that step, and the step above', () => {
      const lvl = gearFor('weapon', mobLevel(game.floor.place)).lvl;
      expect(smithStock().slice(0, 3).map((g) => g.lvl)).toEqual([lvl - 5, lvl, lvl + 5]);
    });

    it('at the bottom of the ladder the three slide up', () => {
      expect(smithGear('weapon', 1).map((g) => g.lvl)).toEqual([1, 5, 10]);
    });

    it('at the top of the ladder the three slide down', () => {
      expect(smithGear('armor', 100).map((g) => g.lvl)).toEqual([90, 95, 100]);
    });

    it('Right twice opens his GEAR tab', () => {
      openSmith();
      tap('right');
      tap('right');
      expect(smith.tab).toBe('gear');
    });

    it('Z on a piece buys it at the gear price, into the bag', () => {
      const piece = smithStock()[0];
      wallet.coins = gearPrice(piece.lvl, piece.kind);
      openSmith();
      smith.tab = 'gear';
      tap('z');
      expect(wallet.coins).toBe(0);
      expect(inventory).toEqual([{ what: 'gear', gear: piece }]);
    });

    it('a piece you are a coin short of is refused, nothing spent', () => {
      const piece = smithStock()[0];
      wallet.coins = gearPrice(piece.lvl, piece.kind) - 1;
      openSmith();
      smith.tab = 'gear';
      tap('z');
      expect(wallet.coins).toBe(gearPrice(piece.lvl, piece.kind) - 1);
      expect(inventory).toEqual([]);
    });
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sfx } from '../src/audio';
import { arena, climb, dummy, ground, memoryStorage, release, step, tap } from './helpers';
import { ELITE, MOB_POWDER, MOB_TYPES, P, SCROLL_RECIPES } from '../src/config';
import { JOBS, MAX_LEVEL } from '../src/progress';
import { killMob } from '../src/combat';
import {
  buy, closeDropSlots, COIN_LIFE, coinBase, coinValue, drops, DROP_FLY_T, DROP_FLY_APEX, fallDrop, FLY_T, flight, flying, gearPrice, NPC_R, openDropSlots, POTION_HEAL, potionPrice, potionStock, qtyMax, queueDrop,
  RESPEC_PRICE, SAGE_ITEMS, sellList, shop, shopCompare, shopStock, POTION_CD, potionTap, potionSweep, START_POTIONS, trainer, wallet } from '../src/economy';
import type { TrophyStack } from '../src/inventory';
import { baseWatt, clearGear, equip, gear, gearDef, gearDrops, gearFor, takeable } from '../src/gear';
import { confirmUi } from '../src/confirm';
import { setKey } from '../src/input';
import { addPotion, addPowder, addScroll, addTrophy, clearInventory, foodCount, itemLabel, potionCount, powderCount, scrollCount, SLOTS, addFood, inventory } from '../src/inventory';
import { FOOD_PRICE } from '../src/pets';
import { FADE_CYCLE, FADE_T, LIST_ROWS, compareLine, fadeAlpha, foodSlot, foodSlotCount, nameLines, potionSlot, potionSlotCount, shopBox, shopCompareBox, shopListTop, walletLine } from '../src/economydraw';
import { miniRect } from '../src/minimap';
import { BASE_H } from '../src/viewsize';
import { ICON } from '../src/icons';
import { GEAR_ART } from '../src/gearart';
import { apply, clearSave, load, save, snapshot } from '../src/save';
import { xmas } from '../src/event';
import { game, gotoPlace, player } from '../src/state';
import { mobLevel, isPathEnd, START } from '../src/world';
import { surfaceYAt } from '../src/physics';
import { BOSS, bossAlive } from '../src/boss';

/** How many floors up the first area's last floor (its boss floor) is. */
function firstBossFloor(): number {
  let n = 1;
  while (!isPathEnd(climb(n))) n++;
  return n;
}

/** Town folk who aren't shopkeepers or trainers. */

function emptyWallet(): void {
  wallet.coins = 0;
  wallet.hp = 0;
  wallet.mp = 0;
}

/** Stand still on the spot where a town person (or anything) stands. */
function standAt(pt: { x: number; y: number }): void {
  player.x = pt.x;
  player.y = pt.y - player.h;
  player.vy = 0;
  player.onGround = true;
  player.climb = null;
}

describe('coins', () => {
  beforeEach(() => {
    release();
    arena(5);
    emptyWallet();
  });

  /** Kill an enemy just ahead and let its coins land. */
  function dropPile(): (typeof drops)[number] {
    killMob(dummy(player.x + 40, 1));
    step(1);
    expect(drops.length).toBe(1);
    step(30);
    return drops[0];
  }

  it('are worth more from higher-level enemies', () => {
    expect(coinValue(1, 0)).toBe(24);            // 30 × the 80% low
    expect(coinValue(1, 0.999)).toBe(30);       // ...up to 30 × 100%
    expect(coinValue(100, 0.999)).toBe(1000);   // and 1000 at the top
  });

  it('a defeated enemy drops a pile, which falls and lands on the platform', () => {
    const pile = dropPile();
    expect(pile.v).toBeGreaterThan(0);
    expect(pile.landed).toBe(true);
    expect(Math.abs(pile.y - (player.y + player.h))).toBeLessThan(2);
  });

  it('X does nothing when the pile is out of reach', () => {
    dropPile();
    tap('x');
    expect(drops.length).toBe(1);
    expect(wallet.coins).toBe(0);
  });

  it('X beside the pile picks it up; it flies into you, then is gone', () => {
    const pile = dropPile();
    player.x = pile.x + 6;
    step(1);
    tap('x');
    expect(drops.length).toBe(0);
    expect(wallet.coins).toBe(pile.v);
    expect(flying.length).toBe(1);
    step(Math.ceil(FLY_T / P.STEP) + 1);
    expect(flying.length).toBe(0);
  });
});

describe('drops land in evenly spaced slots (#1389)', () => {
  beforeEach(() => {
    release();
    arena(5);
    emptyWallet();
  });

  it('a drop falls straight down: no drift, its slot is where it lands (#1389)', () => {
    const o = { x: 100, y: 0, vy: -150, landed: false };
    fallDrop(o, P.STEP); // rising: no landing check, just gravity
    expect(o.x).toBe(100); // a drop leaves from its slot and stays there
    expect(o.landed).toBe(false);
  });

  it('a single drop lands square on the mob, with no scatter (#1389)', () => {
    const m = dummy(player.x + 40, 1);
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // no trophy, gear or potion roll lands: coins only
    killMob(m);
    vi.restoreAllMocks();
    step(1);
    expect(drops.length).toBe(1);
    expect(drops[0].x).toBe(m.x); // one item: no horizontal offset
  });

  it('an elite\'s piles spawn in evenly spaced slots about it, symmetric (#1389)', () => {
    const m = dummy(player.x + 40, 1);
    m.elite = true;
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // coins only: the batch holds no other loot
    killMob(m);
    vi.restoreAllMocks();
    step(Math.ceil(DROP_FLY_T / P.STEP) + 8); // the flight out of the enemy, and the settle
    expect(drops.length).toBe(ELITE.COINS);
    const xs = drops.map((d) => d.x).sort((a, b) => a - b);
    xs.forEach((x, i) => expect(x).toBe(xs[0] + i * 16)); // evenly spaced, 16px apart
    expect((xs[0] + xs[xs.length - 1]) / 2).toBe(m.x); // symmetric about the mob
  });

  it('a boss\'s piles spawn in evenly spaced slots about it, symmetric (#1525)', () => {
    gotoPlace(climb(firstBossFloor()));
    step(1); // sync to the new floor, so the kill's drops are not swept as stale
    const boss = bossAlive()!;
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // coins only: the batch holds no other loot
    killMob(boss);
    vi.restoreAllMocks();
    expect(drops.length).toBe(BOSS.COINS + 1); // the boss's own drop and its bonus piles
    // they all leave from the boss itself, not from a fan of offsets
    const all = [...drops, ...gearDrops];
    for (const d of all) expect(d.x).toBe(boss.x);
    step(Math.ceil(DROP_FLY_T / P.STEP) + 8); // the flight out of the boss, and the settle
    const xs = all.map((d) => d.x).sort((a, b) => a - b);
    xs.forEach((x, i) => expect(x).toBeCloseTo(xs[0] + i * 16, 6)); // evenly spaced, 16px apart
    expect((xs[0] + xs[xs.length - 1]) / 2).toBeCloseTo(boss.x, 6); // symmetric about the boss
  });

  it('drops fly out of the enemy on an arc into their slots (#1439)', () => {
    const m = dummy(player.x + 40, 1);
    m.elite = true;
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // coins only: the batch holds no other loot
    killMob(m);
    vi.restoreAllMocks();
    expect(drops.length).toBe(ELITE.COINS);
    // they leave from the corpse, not from their slots
    for (const d of drops) {
      expect(d.x).toBe(m.x);
      expect(d.fly).toBeTruthy();
      expect(d.landed).toBe(false);
    }
    // mid-flight the arc is above the line between corpse and slot
    const y0 = drops[0].y;
    step(Math.round(DROP_FLY_T / P.STEP / 2));
    expect(Math.min(...drops.map((d) => d.y))).toBeLessThan(y0 - DROP_FLY_APEX / 4);
    // and they land on their slots, symmetric about the mob
    step(Math.ceil(DROP_FLY_T / P.STEP) + 8);
    expect(drops.every((d) => d.landed)).toBe(true);
    const xs = drops.map((d) => d.x).sort((a, b) => a - b);
    xs.forEach((x, i) => expect(x).toBe(xs[0] + i * 16));
    expect((xs[0] + xs[xs.length - 1]) / 2).toBe(m.x);
  });

  it('gear, potions and trophies fly out of the enemy too, not just coins (#1439)', () => {
    const m = dummy(player.x + 40, 1);
    vi.spyOn(Math, 'random').mockReturnValue(0.005); // every roll lands
    killMob(m);
    vi.restoreAllMocks();
    // they spawn bunched at the corpse, each on its way to its slot
    expect(gearDrops.length).toBeGreaterThan(0);
    for (const d of gearDrops) {
      expect(d.x).toBe(m.x);
      expect(d.fly).toBeTruthy();
    }
  });

  it('a drop whose slot sits up a slope lands on the slope, not through it (#1642)', () => {
    const slab = ground();
    // a 4:1 slope rising right off the slab: four tiles, each 4px up, each
    // stood on by the column of dirt beneath it (as the generator builds it)
    const x0 = 160;
    for (let i = 0; i < 4; i++) {
      const y = slab.y - 16 - i * 4;
      game.floor.platforms.push({ x: x0 + i * 16, y, w: 16, h: 16, slope: true, dir: 1, run: 4, part: i });
      game.floor.platforms.push({ x: x0 + i * 16, y: y + 16, w: 16, h: 16, inner: true });
    }
    // a kill on the slope's lower half: at its height, a slot two tiles up the
    // slope starts below the slope's surface, buried in its mass
    const o = { x: x0 + 8, y: slab.y - 8, vy: 0, landed: false, fly: flight(x0 + 8, slab.y - 8, x0 + 40, slab.y - 8) };
    for (let i = 0; i < 60 && !o.landed; i++) fallDrop(o, P.STEP);
    const tile = game.floor.platforms.find((p) => p.slope && p.x === x0 + 32)!;
    expect(o.landed).toBe(true);
    expect(o.y).toBe(surfaceYAt(tile, x0 + 40)); // rests on the slope's surface
  });

  it('a drop at the ground\'s surface lands there, not atop a column at the map\'s left end (#1725)', () => {
    const slab = ground();
    // a three-tile column standing on the slab at x 0, the slab's own left edge
    for (let i = 1; i <= 3; i++) game.floor.platforms.push({ x: 0, y: slab.y - i * 16, w: 16, h: 16, inner: i < 3 });
    // gear leaves from the mob's feet: on open ground, right at the slab's surface
    const x = 300;
    const o = { x, y: slab.y, vy: 0, landed: false, fly: flight(x, slab.y, x + 16, slab.y) };
    for (let i = 0; i < 60 && !o.landed; i++) fallDrop(o, P.STEP);
    expect(o.landed).toBe(true);
    expect(o.y).toBe(slab.y); // on the ground, not hanging at the column's top
  });

  it('a kill at the map\'s edge still drops every pile onto the floor (#1725)', () => {
    for (const edgeX of [8, game.floor.w - 8]) { // hard by either edge
      const m = dummy(edgeX);
      m.elite = true;
      m.y -= 120; m.airTime = Infinity; // killed midair, as the report saw
      vi.spyOn(Math, 'random').mockReturnValue(0.99); // coins only: the batch holds no other loot
      killMob(m);
      vi.restoreAllMocks();
      step(Math.ceil(DROP_FLY_T / P.STEP) + 30); // the flight out of the enemy, the fall, and the settle
      expect(drops.length).toBe(ELITE.COINS);
      expect(drops.every((d) => d.landed)).toBe(true); // none falls out of the world
      const xs = drops.map((d) => d.x).sort((a, b) => a - b);
      xs.forEach((x, i) => expect(x).toBeCloseTo(xs[0] + i * 16, 6)); // the fan keeps its even spacing
      drops.length = 0;
    }
  });

  it('which drop takes which slot is shuffled per kill (#1389)', () => {
    const dxs: number[] = [];
    openDropSlots(game.floor.w / 2); // mid-floor: no edge pulls the fan, the raw slots show
    for (let i = 0; i < 3; i++) queueDrop((dx) => dxs.push(dx));
    vi.spyOn(Math, 'random').mockReturnValue(0);
    closeDropSlots();
    vi.restoreAllMocks();
    // the roll pinned to 0 makes the shuffle a known permutation: the drops
    // leave in slot order 1, 2, 0 — the spacing fixed, the assignment moved
    expect(dxs).toEqual([0, 16, -16]);
    const seen = new Set<string>();
    for (let k = 0; k < 30; k++) {
      const d: number[] = [];
      openDropSlots(game.floor.w / 2);
      for (let i = 0; i < 3; i++) queueDrop((dx) => d.push(dx));
      closeDropSlots();
      seen.add(d.join(','));
    }
    expect(seen.size).toBeGreaterThan(1); // identical kills don't scatter identically
  });
});

describe('potions', () => {
  beforeEach(() => {
    release();
    arena(5);
    clearInventory(); // each test sets up its own stacks: no tier leaks between them
    emptyWallet();
    step(Math.ceil(POTION_CD / P.STEP) + 1); // let the last test's potion cooldown run out
  });

  it('A drinks the biggest tier whose heal fits the bar gap (#1384)', () => {
    addPotion('hp', 1, 'tiny');
    addPotion('hp', 1, 'large');
    player.hpMax = 10000;
    player.hp = 5000; // 5000 missing: the Large's 3000 fits, so that's the drink
    tap('a');
    expect(player.hp).toBe(8000);
    expect(potionCount('hp', 'large')).toBe(0); // the Large went first
    expect(potionCount('hp', 'tiny')).toBe(1); // the Tiny is left for a smaller gap
  });

  it('when every tier would overshoot the gap, the smallest carried is drunk (#1384)', () => {
    addPotion('hp', 1, 'small');
    addPotion('hp', 1, 'large');
    player.hpMax = 1000;
    player.hp = 990; // 10 missing: both tiers overshoot it
    tap('a');
    expect(player.hp).toBe(1000); // the Small's 300 clamps to the top
    expect(potionCount('hp', 'small')).toBe(0); // the Small went
    expect(potionCount('hp', 'large')).toBe(1); // the Large is left
  });

  it('have a short cooldown', () => {
    wallet.hp = 2;
    player.hp = 10;
    tap('a');
    tap('a');
    expect(wallet.hp).toBe(1);
  });

  it('none is wasted at full HP', () => {
    wallet.hp = 1;
    player.hp = player.hpMax;
    tap('a');
    expect(wallet.hp).toBe(1);
  });

  it('S drinks an MP potion', () => {
    wallet.mp = 1;
    player.mp = 0;
    tap('s');
    expect(wallet.mp).toBe(0);
    expect(player.mp).toBeGreaterThan(0);
  });

  it('the two kinds have their own cooldowns', () => {
    wallet.hp = 1;
    wallet.mp = 1;
    player.hp = 10;
    player.mp = 0;
    tap('s');
    tap('a');
    expect(wallet.mp).toBe(0);
    expect(wallet.hp).toBe(0);
    expect(player.hp).toBeGreaterThan(10);
  });

  it('drinking sounds like a drink', () => {
    const gulp = vi.spyOn(sfx, 'potion');
    wallet.hp = 1;
    player.hp = 10;
    tap('a');
    expect(gulp).toHaveBeenCalledTimes(1);
  });

  it('drinking the last potion clears its slot from the bag', () => {
    clearInventory();
    addPotion('hp', 1);
    player.hp = 10;
    tap('a');
    expect(inventory.length).toBe(0);
  });

  it('a save with an empty stack loads without it', () => {
    clearInventory();
    addPotion('hp', 1);
    const data = snapshot();
    data.inv = data.inv!.map((i) => ({ ...i, count: 0 }));
    apply(data);
    expect(inventory.length).toBe(0);
  });
});

/* The two slots in the top-right corner, so you can see what you carry
   without opening the bag (#975). */
describe('the potion slots', () => {
  beforeEach(() => {
    release();
    arena(5);
    clearInventory();
    step(Math.ceil(POTION_CD / P.STEP) + 1);
  });

  it('show pet food, HP and MP in a row, to the left of the minimap', () => {
    wallet.hp = 3; wallet.mp = 2;
    const food = foodSlot(), hp = potionSlot('hp'), mp = potionSlot('mp'), mini = miniRect();
    expect(food.w).toBe(ICON); // each is a skill-sized icon
    expect(food.x).toBeLessThan(hp.x); // ...pet food first, then HP, then MP
    expect(hp.x).toBeLessThan(mp.x);
    expect(mp.x + mp.w).toBeLessThan(mini.x); // the bar sits left of the minimap
    expect(food.y).toBe(hp.y); // ...all level with each other
    expect(hp.y).toBe(mp.y);
  });

  it('the pet-food slot reads out the food in your bag, 0 included (#1475)', () => {
    expect(foodSlotCount()).toBe(0); // shown like the potions, at zero
    addFood(4);
    expect(foodSlotCount()).toBe(4);
  });

  it('the gold line keeps the gold, the slots take the counts', () => {
    wallet.coins = 120; wallet.hp = 3;
    expect(walletLine()).toBe('120G');
  });

  it('long NPC names wrap to two lines, short ones stay on one (#1527)', () => {
    expect(nameLines('FLEETFOOT TRAINER')).toEqual(['FLEETFOOT', 'TRAINER']);
    expect(nameLines('STORMCALLER EXPERT')).toEqual(['STORMCALLER', 'EXPERT']);
    expect(nameLines('WINDRUNNER SAGE')).toEqual(['WINDRUNNER', 'SAGE']);
    expect(nameLines('SHOP')).toEqual(['SHOP']);
    expect(nameLines('QUESTS')).toEqual(['QUESTS']);
  });

  it('counts the tier it shows, not every potion of that kind', () => {
    addPotion('hp', 1, 'small');
    addPotion('hp', 3, 'large');
    player.hpMax = 10000;
    player.hp = 5000; // 5000 missing: the Large fits and is what the key drinks
    expect(potionSlotCount('hp')).toBe(3); // the shown tier is the Large's
  });

  it('a click on a slot drinks that potion', () => {
    wallet.mp = 1;
    player.mp = 0;
    const r = potionSlot('mp');
    expect(potionTap(r.x + 1, r.y + 1)).toBe(true);
    expect(player.mp).toBeGreaterThan(0);
    expect(wallet.mp).toBe(0);
  });

  it('the icon sweeps over the half-second lockout', () => {
    wallet.hp = 2;
    player.hp = 10;
    tap('a');
    expect(potionSweep('hp')).toBe(1); // just drunk: the icon is fully shaded
    expect(potionSweep('mp')).toBe(0); // and only that kind
    step(1);
    expect(potionSweep('hp')).toBeLessThan(1);
  });
});

/* The five tiers (#993, #992) and the tier a player's level aims their
   potions at (#1627). */
describe('the potion tiers', () => {
  it('restore 100 / 300 / 1000 / 3000 / 10000', () => {
    expect(POTION_HEAL).toEqual({ tiny: 100, small: 300, medium: 1000, large: 3000, huge: 10000 });
  });

  it('an HP potion costs 1G per 2 HP it restores', () => {
    expect(potionPrice('hp', 'tiny')).toBe(50);
    expect(potionPrice('hp', 'huge')).toBe(5000);
  });

  it('an MP potion costs 1G per MP it restores', () => {
    expect(potionPrice('mp', 'tiny')).toBe(100);
    expect(potionPrice('mp', 'huge')).toBe(10000);
  });

  it('the shop stocks the tier aimed at half the player\'s expected pool, plus the one above (#1627)', () => {
    // Lv.1 expects 100 HP / 50 MP: half lands nearest a Tiny, so Tiny and Small
    expect(potionStock('hp', 1)).toEqual(['tiny', 'small']);
    expect(potionStock('mp', 1)).toEqual(['tiny', 'small']);
    // Lv.30 expects 612 HP / 406 MP (the job's flat +200 included): half lands
    // nearest a Small, so Small and Medium
    expect(potionStock('hp', 30)).toEqual(['small', 'medium']);
    expect(potionStock('mp', 30)).toEqual(['small', 'medium']);
    // Lv.60 expects 2179 HP / 1289 MP: half of the HP lands nearest a Medium,
    // but half of the MP nearest a Small — the kinds aim apart (#1627)
    expect(potionStock('hp', 60)).toEqual(['medium', 'large']);
    expect(potionStock('mp', 60)).toEqual(['small', 'medium']);
    // Lv.100 expects 12924 HP / 6662 MP: half lands nearest a Large
    expect(potionStock('hp', MAX_LEVEL)).toEqual(['large', 'huge']);
    expect(potionStock('mp', MAX_LEVEL)).toEqual(['large', 'huge']);
  });

  it('a kill leaves the potion tier aimed at the player\'s level, not the mob\'s (#1627)', () => {
    release(); arena(30); // half of the expected 612 HP lands nearest a Small
    const m = dummy(player.x + 40, 1);
    gearDrops.length = 0;
    vi.spyOn(Math, 'random').mockReturnValue(0.005); // every roll lands: the pool's first entry, an HP potion
    killMob(m);
    vi.restoreAllMocks();
    expect(gearDrops.filter((d) => d.item.what === 'potion').map((d) => d.item))
      .toEqual([{ what: 'potion', potion: 'hp', tier: 'small', count: 1 }]);
  });
});

describe('the shop', () => {
  const keeper = () => game.floor.npcs!.find((n) => n.kind === 'shop')!;

  beforeEach(() => {
    release();
    arena(5);
    emptyWallet();
    gotoPlace({ ...START, room: 'shop' }); // the shopkeeper keeps shop indoors (#1479)
  });
  afterEach(() => {
    vi.restoreAllMocks();
    if (shop.qtyOpen) tap('escape');
    if (shop.open) tap('escape');
    release();
  });

  it('the shopkeeper stands clear of the shop\'s exit', () => {
    const f = game.floor;
    const busy = [
      ...f.portals.map((q) => [q.x - q.w / 2 - 10, q.x + q.w / 2 + 10]),
      ...f.ladders.map((l) => [l.x - 7, l.x + 7]),
      ...f.ropes.map((r) => [r.x - 7, r.x + 7]),
    ];
    const talk = [keeper().x - NPC_R, keeper().x + NPC_R];
    for (const [left, right] of busy) expect(talk[1] <= left || talk[0] >= right).toBe(true);
  });

  it('Up beside the shopkeeper opens the shop, and Z buys a potion', () => {
    wallet.coins = potionPrice('hp', 'tiny') + 5;
    standAt(keeper());
    tap('up');
    expect(shop.open).toBe(true);
    tap('z'); // the quantity dialog opens at 01 (#1516)
    tap('z'); // it trades the count
    expect(wallet.coins).toBe(5);
    expect(wallet.hp).toBe(1);
  });

  it('you can\'t buy without the coins', () => {
    expect(buy(shopStock().find((r) => r.kind === 'mp')!)).toBe(false);
    expect(wallet.mp).toBe(0);
  });

  it('it sells no gear: that is the blacksmith\'s trade (#1766)', () => {
    expect(shopStock().some((r) => r.item)).toBe(false);
  });

  it('it stocks the pet food the keeper sells, at its price, Jollyville included (#1709)', () => {
    const food = shopStock().find((r) => r.food)!;
    expect(food.name).toBe('PET FOOD');
    expect(food.price).toBe(FOOD_PRICE);
    gotoPlace({ town: 'jollyville' }); // Santa's a regular shop too (#1580)
    expect(shopStock().find((r) => r.food)?.price).toBe(FOOD_PRICE);
  });

  it('buying the pet food takes its price and fills the bag\'s food stack', () => {
    clearInventory();
    wallet.coins = FOOD_PRICE;
    expect(buy(shopStock().find((r) => r.food)!)).toBe(true);
    expect(wallet.coins).toBe(0);
    expect(foodCount()).toBe(1);
  });

  it('Esc closes the shop, not opening the pause menu', () => {
    standAt(keeper());
    tap('up');
    tap('escape');
    expect(shop.open).toBe(false);
    expect(game.pause).toBeFalsy();
  });

  it('the stock follows the player\'s level, not the town\'s (#1627)', () => {
    gotoPlace({ town: 'glimmerdeep' }); // a 51-60 town
    player.level = 5; // but a Lv.5 player is aimed at half of 122 HP: Tiny, with Small above
    const names = shopStock().map((r) => r.name);
    expect(names).toContain('TINY HP POTION');
    expect(names).toContain('SMALL HP POTION');
    expect(names).not.toContain('MEDIUM HP POTION');
  });

  it('the sell list is your bag, priced on the item, not the shop\'s stock', () => {
    clearGear();
    addPotion('hp', 2);
    const bow = gearFor('weapon', 20);
    equip(bow);
    standAt(keeper());
    tap('up');
    tap('right');
    expect(shop.selling).toBe(true);
    // the stack and the bow, in the grid's order, each at half its own value
    expect(sellList().map((r) => r.name)).toEqual(['TINY HP POTION', bow.name]);
    expect(sellList().map((r) => r.price)).toEqual([Math.round(potionPrice('hp', 'tiny') / 2), gearPrice(20, 'weapon') / 2]);
  });

  it('the window fits the screen even with a full bag (#1459)', () => {
    clearGear();
    for (let i = 0; i < SLOTS; i++) inventory.push({ what: 'gear', gear: gearFor('weapon', 20) });
    standAt(keeper());
    tap('up');
    tap('right');
    expect(shop.selling).toBe(true);
    expect(sellList().length).toBe(SLOTS); // the whole bag lists, past the visible rows
    expect(shopBox().bh).toBeLessThanOrEqual(BASE_H); // 182px would clip a 180px screen
  });

  it('the sell list scrolls once the cursor passes the middle (#1542)', () => {
    clearGear();
    for (let i = 0; i < SLOTS; i++) inventory.push({ what: 'gear', gear: gearFor('weapon', 20) });
    standAt(keeper());
    tap('up');
    tap('right');
    expect(shop.selling).toBe(true);
    expect(shopListTop()).toBe(0); // the top of the list starts at the top
    shop.sel = LIST_ROWS >> 1;
    expect(shopListTop()).toBe(0); // the middle row is still on screen
    shop.sel = (LIST_ROWS >> 1) + 1;
    expect(shopListTop()).toBe(1); // one row past the middle scrolls one row
    shop.sel = SLOTS - 1;
    expect(shopListTop()).toBe(SLOTS - LIST_ROWS); // the last row ends at the bottom
  });

  it('a potion row compares nothing (#1327)', () => {
    standAt(keeper());
    tap('up');
    shop.sel = shopStock().findIndex((r) => r.kind === 'hp');
    expect(shopCompare()).toBeNull(); // a potion has no stat to weigh
  });

  it('a bag piece for a bare slot compares against nothing (#1327)', () => {
    clearGear();
    gear.armor = null;
    equip(gearFor('armor', 20)); // into the bag
    standAt(keeper());
    tap('up');
    tap('right'); // the sell side
    shop.sel = sellList().findIndex((r) => r.kind === 'armor');
    expect(shopCompare()!.equipped).toBeNull(); // the panel falls back to the bare value
    clearGear();
  });

  it('a bag gear row compares against the equipped piece too (#1327)', () => {
    clearGear();
    const spare = gearFor('weapon', 20);
    equip(spare); // into the bag; the starting repeaters stay worn
    standAt(keeper());
    tap('up');
    tap('right'); // the sell side
    shop.sel = sellList().findIndex((r) => r.kind === 'weapon');
    const cmp = shopCompare()!;
    expect(cmp.equipped?.name).toBe('Repeaters');
    expect(cmp.offered).toEqual(spare);
  });

  describe('the compare readout', () => {
    beforeEach(() => {
      game.view.w = 240; // the real screen: the readout must fit inside it
      game.view.h = 180;
    });
    afterEach(() => {
      game.view.w = 1280;
      game.view.h = 720;
    });

    it('docks in the top-right corner, held 8px off the edges (#1445)', () => {
      clearGear();
      standAt(keeper());
      tap('up');
      shop.sel = shopStock().findIndex((r) => r.kind === 'weapon');
      const box = shopCompareBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.w).toBeLessThanOrEqual(240);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.h).toBeLessThanOrEqual(180);
      expect(box.x + box.w).toBe(240 - 8);
      expect(box.y).toBe(8);
    });

    it('reads the changed stat and its difference, or "No difference" (#1445)', () => {
      const low = gearFor('weapon', 10), high = gearFor('weapon', 30);
      expect(compareLine({ kind: 'weapon', equipped: low, offered: high }).s)
        .toMatch(/^WATT \d+ \(\+\d+\)$/);
      expect(compareLine({ kind: 'weapon', equipped: high, offered: low }).s)
        .toMatch(/^WATT \d+ \(-\d+\)$/);
      expect(compareLine({ kind: 'weapon', equipped: low, offered: low }).s).toBe('No difference');
    });

    it('colours the difference by its sign: blue for a raise, red for a lowering (#1457)', () => {
      const low = gearFor('weapon', 10), high = gearFor('weapon', 30);
      expect(compareLine({ kind: 'weapon', equipped: low, offered: high }).col).toBe('#5fb8f0');
      expect(compareLine({ kind: 'weapon', equipped: high, offered: low }).col).toBe('#e07a8a');
      expect(compareLine({ kind: 'weapon', equipped: low, offered: low }).col).toBe('#8ea3c2');
    });
  });

  it('X sells one of the highlighted thing; a stack peels one at a time', () => {
    clearGear();
    addPotion('mp', 3);
    standAt(keeper());
    tap('up');
    tap('right');
    wallet.coins = 0;
    tap('x'); // the quantity dialog opens
    tap('z'); // it trades the count
    expect(wallet.coins).toBe(Math.round(potionPrice('mp', 'tiny') / 2));
    expect(wallet.mp).toBe(2);
    expect(inventory).toHaveLength(1); // the stack stays in the grid
  });

  it('a stack sale chirps once, not once per item (#1626)', () => {
    clearGear();
    addPotion('hp', 5);
    const chirp = vi.spyOn(sfx, 'coin').mockImplementation(() => {});
    standAt(keeper());
    tap('up');
    tap('right'); // the SELL side: the potion stack is row one
    tap('z'); // the dialog opens at 01
    tap('up'); tap('up');
    expect(shop.qty).toBe(3);
    wallet.coins = 0;
    tap('z');
    expect(wallet.coins).toBe(3 * sellList()[0].price); // three items leave the bag
    expect(chirp).toHaveBeenCalledTimes(1); // ...and the sale chirps once
    vi.restoreAllMocks();
  });

  it('selling the last one off a stack takes the slot with it', () => {
    clearGear();
    addPotion('hp', 1);
    standAt(keeper());
    tap('up');
    tap('right');
    wallet.coins = 0;
    tap('x');
    tap('z');
    expect(wallet.coins).toBe(Math.round(potionPrice('hp', 'tiny') / 2));
    expect(wallet.hp).toBe(0);
    expect(inventory).toHaveLength(0);
  });

  it('mob loot sells as misc, at 2.5x the flat coin value its own mob drops', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    clearGear();
    addTrophy('Crab Leg', 7); // the Blue Crab's loot, and it is Lv.1
    standAt(keeper());
    tap('up');
    tap('right');
    const row = sellList()[0];
    expect(row.name).toBe('Crab Leg');
    expect(row.count).toBe(7);
    expect(row.price).toBe(Math.round(2.5 * coinBase(1)));
    expect(qtyMax(row)).toBe(7); // the quantity dialog picks 1..stack, like potions
    // one confirm peels one trophy and pays for it (#1617), like potions and pet food
    wallet.coins = 0;
    tap('x');
    tap('z');
    expect(wallet.coins).toBe(row.price);
    expect((inventory[0] as TrophyStack).count).toBe(6); // the stack stays in the grid, one peeled
  });

  it('selling gear that would raise your WATT asks first, and yes sells it', () => {
    clearGear();
    const bow = gearFor('weapon', 20);
    inventory.push({ what: 'gear', gear: bow });
    gear.weapon = gearFor('weapon', 10); // what you wear is the worse piece
    const chirp = vi.spyOn(sfx, 'coin').mockImplementation(() => {});
    standAt(keeper());
    tap('up');
    tap('right'); // over to the SELL side: the bow is your whole bag
    wallet.coins = 0;
    tap('z'); // the gear row asks first, with no x1 quantity dialog (#1718)
    expect(confirmUi.open).toBe(true);
    expect(confirmUi.title).toBe('SELL THIS GEAR? IT WOULD RAISE YOUR WATT');
    tap('z'); // yes
    expect(confirmUi.open).toBe(false);
    expect(wallet.coins).toBe(Math.round(gearPrice(20, 'weapon') / 2));
    expect(inventory).toHaveLength(0);
    expect(chirp).toHaveBeenCalledTimes(1); // the confirmed sale chirps once
    vi.restoreAllMocks();
  });

  it('saying no to the warning sells nothing, and armour warns in DEF', () => {
    clearGear();
    inventory.push({ what: 'gear', gear: gearFor('armor', 20) });
    gear.armor = gearFor('armor', 10);
    standAt(keeper());
    tap('up');
    tap('right');
    wallet.coins = 0;
    tap('z'); // the gear row asks first, with no x1 quantity dialog (#1718)
    expect(confirmUi.open).toBe(true);
    expect(confirmUi.title).toBe('SELL THIS GEAR? IT WOULD RAISE YOUR DEF');
    tap('down'); // flip to NO
    tap('z');
    expect(confirmUi.open).toBe(false);
    expect(wallet.coins).toBe(0);
    expect(inventory).toHaveLength(1);
  });

  it('spare gear asks too, in plain terms', () => {
    clearGear();
    inventory.push({ what: 'gear', gear: gearFor('weapon', 20) });
    gear.weapon = gearFor('weapon', 30); // what you wear beats it
    standAt(keeper());
    tap('up');
    tap('right');
    wallet.coins = 0;
    tap('z'); // every gear sale asks first, spare gear included (#1718)
    expect(confirmUi.open).toBe(true);
    expect(confirmUi.title).toBe('SELL THIS GEAR?');
    tap('z'); // yes
    expect(confirmUi.open).toBe(false);
    expect(wallet.coins).toBe(Math.round(gearPrice(20, 'weapon') / 2));
    expect(inventory).toHaveLength(0);
  });

  it('Right on the buy side crosses the counter to that same thing in your bag', () => {
    clearGear();
    const bow = gearFor('weapon', 20);
    equip(bow);
    standAt(keeper());
    tap('up');
    shop.sel = shopStock().findIndex((r) => r.kind === 'weapon');
    tap('right');
    expect(shop.selling).toBe(true);
    expect(sellList()[shop.sel].name).toBe(bow.name);
    expect(inventory).toHaveLength(1); // nothing sold yet
  });

  it('selling from an empty stack is refused', () => {
    clearGear();
    addPotion('hp', 0);
    standAt(keeper());
    tap('up');
    tap('right');
    wallet.coins = 0;
    tap('x');
    tap('z');
    expect(wallet.coins).toBe(0);
    expect(wallet.hp).toBe(0);
  });

  describe('the quantity selector (#1516)', () => {
    /** The shop's first HP row, from one stock call so the row and its index agree. */
    const hpStock = () => {
      const stock = shopStock();
      return { stock, row: stock.find((r) => r.kind === 'hp')! };
    };

    it('Z on a row opens the dialog at 01, and Esc backs out without trading', () => {
      clearGear();
      wallet.coins = 100;
      standAt(keeper());
      tap('up');
      tap('z');
      expect(shop.qtyOpen).toBe(true);
      expect(shop.qty).toBe(1);
      tap('escape');
      expect(shop.qtyOpen).toBe(false);
      expect(shop.open).toBe(true); // the window stays; only the dialog closes
      expect(wallet.coins).toBe(100);
      expect(potionCount('hp')).toBe(0);
    });

    it('a buy row you cannot afford a single one of plays the back-out sound instead of opening (#1663)', () => {
      clearGear();
      const { stock, row } = hpStock();
      wallet.coins = row.price - 1;
      standAt(keeper());
      tap('up');
      shop.sel = stock.indexOf(row);
      const cancel = vi.spyOn(sfx, 'cancel');
      tap('z');
      expect(cancel).toHaveBeenCalledTimes(1);
      expect(shop.qtyOpen).toBe(false); // the dialog stays shut, nothing trades
      expect(wallet.coins).toBe(row.price - 1);
    });

    it('Up and Down step the count by one, wrapping at both ends', () => {
      const { stock, row } = hpStock();
      wallet.coins = 10 * row.price;
      standAt(keeper());
      tap('up');
      shop.sel = stock.indexOf(row);
      tap('z');
      tap('up');
      expect(shop.qty).toBe(2);
      tap('down');
      expect(shop.qty).toBe(1);
      tap('down'); // 01 wraps to the max
      expect(shop.qty).toBe(10);
      tap('up'); // the max wraps back to 01
      expect(shop.qty).toBe(1);
    });

    it('the count never passes what the wallet covers', () => {
      const { stock, row } = hpStock();
      wallet.coins = 3 * row.price + row.price - 1; // three affordable, not four
      standAt(keeper());
      tap('up');
      shop.sel = stock.indexOf(row);
      tap('z');
      tap('down'); // 01 wraps to the cap
      expect(shop.qty).toBe(3);
    });

    it('holding a direction repeats faster than tapping', () => {
      const { stock, row } = hpStock();
      wallet.coins = 50 * row.price;
      standAt(keeper());
      tap('up');
      shop.sel = stock.indexOf(row);
      tap('z');
      setKey('up', true);
      step(20);
      setKey('up', false);
      expect(shop.qty).toBeGreaterThanOrEqual(3); // tapping alone would leave it at 1
      expect(shop.qty).toBeLessThanOrEqual(50);
    });

    it('Z trades exactly the count: the coins leave and the bag fills by N', () => {
      clearGear();
      const { stock, row } = hpStock();
      wallet.coins = 5 * row.price;
      standAt(keeper());
      tap('up');
      shop.sel = stock.indexOf(row);
      tap('z');
      tap('up'); tap('up'); tap('up'); tap('up');
      expect(shop.qty).toBe(5);
      tap('z');
      expect(shop.qtyOpen).toBe(false);
      expect(wallet.coins).toBe(0);
      expect(potionCount('hp', row.tier)).toBe(5);
    });

    it('the sell side trades a count out of the bag', () => {
      clearGear();
      addPotion('hp', 5);
      standAt(keeper());
      tap('up');
      tap('right'); // the SELL side: the potion stack is row one
      tap('z'); // the dialog opens at 01
      tap('up');
      tap('up');
      expect(shop.qty).toBe(3);
      const row = sellList()[0];
      wallet.coins = 0;
      tap('z');
      expect(shop.qtyOpen).toBe(false);
      expect(wallet.coins).toBe(3 * row.price);
      expect(potionCount('hp', row.tier)).toBe(2); // five off the stack, three sold
    });

    it('the sell count wraps to what the bag holds, not past it', () => {
      clearGear();
      addPotion('hp', 2);
      standAt(keeper());
      tap('up');
      tap('right');
      tap('z');
      tap('down'); // 01 wraps to the bag's 2
      expect(shop.qty).toBe(2);
      tap('up'); // the max wraps back to 01
      expect(shop.qty).toBe(1);
    });

    it('a gear row stays at 1 and buys the single piece (Santa\'s event weapons)', () => {
      clearGear();
      xmas.force = true;
      gotoPlace({ town: 'jollyville' });
      const stock = shopStock();
      const canes = stock.find((r) => r.kind === 'weapon')!;
      wallet.snow = canes.price;
      standAt(keeper());
      tap('up');
      shop.sel = stock.indexOf(canes);
      tap('z');
      tap('up');
      tap('down');
      expect(shop.qty).toBe(1); // gear never moves off one
      tap('z');
      expect(wallet.snow).toBe(0);
      expect(inventory).toEqual([{ what: 'gear', gear: canes.item }]);
      xmas.force = null;
    });

    it('Right and Left step the count by ten, wrapping at both ends', () => {
      const { stock, row } = hpStock();
      wallet.coins = 15 * row.price;
      standAt(keeper());
      tap('up');
      shop.sel = stock.indexOf(row);
      tap('z');
      tap('right');
      expect(shop.qty).toBe(11);
      expect(shop.selling).toBe(false); // the side did not flip
      tap('right'); // mid-range, a step past the cap lands on the cap
      expect(shop.qty).toBe(15);
      tap('right'); // the cap wraps back to 01
      expect(shop.qty).toBe(1);
      tap('left'); // 01 wraps to the cap
      expect(shop.qty).toBe(15);
      tap('left'); // mid-range, a step below 01 lands on 01
      expect(shop.qty).toBe(5);
      tap('left');
      expect(shop.qty).toBe(1);
    });

    it('the sell side steps by ten too — the dialog is shared', () => {
      clearGear();
      addPotion('hp', 25);
      standAt(keeper());
      tap('up');
      tap('right'); // the SELL side: the potion stack is row one
      tap('z');
      tap('right');
      expect(shop.qty).toBe(11);
      tap('left');
      expect(shop.qty).toBe(1);
      tap('left'); // 01 wraps to the bag's 25
      expect(shop.qty).toBe(25);
    });
  });
});

describe('the sage', () => {
  /** The town's sage (Mossgate has the Windrunner sage, see #1305), in his
   *  Archive (#1480). */
  const coach = () => game.floor.npcs!.find((n) => n.kind === 'sage')!;
  const LIBRARY = { town: 'mossgate', room: 'library' } as const;

  beforeEach(() => {
    release();
    arena(5);
    emptyWallet();
  });
  afterEach(() => {
    if (trainer.open) tap('escape');
    release();
  });

  it('Up beside the sage opens his three services', () => {
    gotoPlace(LIBRARY);
    standAt(coach());
    tap('up');
    expect(trainer.open).toBe(true);
    expect(trainer.sel).toBe(0);
    expect(SAGE_ITEMS).toEqual(['ADVANCE', 'RESKILL', 'RESTAT']);
    tap('down');
    expect(trainer.sel).toBe(1);
    tap('escape');
    expect(trainer.open).toBe(false);
  });

  it('taking the advance closes the sage dialog, so the jobUp plays over the world (#1551)', () => {
    gotoPlace(LIBRARY);
    standAt(coach());
    player.job = JOBS[1]; // Fleetfoot: the Windrunner sage's job is the next on the ladder
    player.level = 30;
    tap('up');
    expect(trainer.open).toBe(true);
    tap('z'); // ADVANCE is the first row: he asks before the job is taken
    expect(confirmUi.open).toBe(true);
    expect(trainer.open).toBe(true); // the dialog waits behind the question
    tap('z'); // yes
    expect(player.job.job).toBe(3);
    expect(trainer.open).toBe(false); // ...and is gone when the jobUp plays
    expect(confirmUi.open).toBe(false);
  });

  it('both resets cost 10,000G (#1565)', () => {
    expect(RESPEC_PRICE).toBe(10000);
  });

  it('a reset zeroes the skills and restores the SP this level is worth', () => {
    gotoPlace(LIBRARY);
    standAt(coach());
    player.level = 12;
    player.job = JOBS[1]; // Fleetfoot: the 2nd job
    player.ranks['double-shot'] = true;
    player.ranks['feather-step'] = true;
    player.stats.dex = 4;
    player.ap = 0;
    player.sp = 0;
    wallet.coins = RESPEC_PRICE;
    tap('up');
    trainer.sel = SAGE_ITEMS.indexOf('RESKILL');
    tap('z');
    expect(player.stats.dex).toBe(0);
    expect(player.ap).toBe(4);
    expect(player.sp).toBe(2); // floor(12/5): one SP every 5 levels, nothing else
    expect(player.ranks['quick-shot']).toBe(true); // Quick Shot is free
    expect(player.ranks['double-shot']).toBe(true); // ...and Double Shot, the free starter, stays too (#1360)
    expect(player.ranks['feather-step']).toBe(false);
    expect(wallet.coins).toBe(0);
  });

  it('RESTAT takes the stat points back and keeps the skills', () => {
    gotoPlace(LIBRARY);
    standAt(coach());
    player.level = 12;
    player.job = JOBS[1];
    player.ranks['double-shot'] = true;
    player.stats.dex = 4;
    player.ap = 3;
    player.sp = 5;
    wallet.coins = RESPEC_PRICE;
    tap('up');
    trainer.sel = SAGE_ITEMS.indexOf('RESTAT');
    tap('z');
    expect(player.stats.dex).toBe(0);
    expect(player.ap).toBe(7); // the 4 spent points come back, and cost nothing to respend
    expect(player.sp).toBe(5); // the skills are untouched
    expect(player.ranks['double-shot']).toBe(true);
    expect(wallet.coins).toBe(0); // one payment, however many points
  });
});

describe('saving the wallet', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
    arena(5);
  });
  afterEach(() => {
    clearSave();
    vi.unstubAllGlobals();
  });

  it('coins and potions are saved', () => {
    wallet.coins = 77;
    wallet.hp = 3;
    wallet.mp = 4;
    save();
    emptyWallet();
    load();
    expect(wallet.coins).toBe(77);
    expect(wallet.hp).toBe(3);
    expect(wallet.mp).toBe(4);
  });

  it('an older save without them starts with the starting kit', () => {
    save();
    const old = { ...JSON.parse(localStorage.getItem('archer-game:save')!), coins: undefined, potions: undefined };
    expect(apply(old)).not.toBe(null);
    expect(wallet.coins).toBe(0);
    expect(wallet.hp).toBe(START_POTIONS);
    expect(wallet.mp).toBe(START_POTIONS);
  });
});

describe('a drop about to go out', () => {
  it('is solid, then breathes on a 2s cycle once its last seconds start', () => {
    expect(fadeAlpha(COIN_LIFE)).toBe(1); // a fresh pile is solid
    expect(fadeAlpha(FADE_T)).toBe(1); // and stays so to the last
    // one pulse: full down to a quarter and back, over FADE_CYCLE seconds
    expect(fadeAlpha(4)).toBeCloseTo(0.25);
    expect(fadeAlpha(3)).toBeCloseTo(1);
    expect(fadeAlpha(2)).toBeCloseTo(0.25);
    expect(fadeAlpha(1)).toBeCloseTo(1);
  });
});

describe('the inventory', () => {
  beforeEach(() => {
    release();
    arena(5);
    clearGear();
  });

  it('a new run starts wearing the tier-1 pieces', () => {
    expect(gear.weapon).toEqual({ kind: 'weapon', name: 'Repeaters', lvl: 1 });
    expect(gear.offhand).toEqual({ kind: 'weapon', name: 'Repeaters', lvl: 1 }); // a second hand from creation (#901)
    expect(gear.armor).toEqual({ kind: 'armor', name: 'Linen Tabard', lvl: 1 });
    expect(baseWatt()).toBe(P.WATT_BASE); // the same 5 watts the bare fallback gave
    expect(gearDef()).toBe(P.DEF_BASE);   // and the 4 DEF the Lv.1 piece gives
    expect(inventory).toHaveLength(0);    // the bag itself still opens empty
  });

  it('holds 30 slots, gear one per slot and a potion stack as one slot', () => {
    expect(SLOTS).toBe(30);
    equip(gearFor('weapon', 10));
    addPotion('hp', 5);
    expect(inventory).toEqual([
      { what: 'gear', gear: gearFor('weapon', 10) },
      { what: 'potion', potion: 'hp', tier: 'tiny', count: 5 },
    ]);
    expect(wallet.hp).toBe(5); // the wallet reads the grid's stack
    addPotion('hp', 2);
    expect(inventory).toHaveLength(2); // the stack grows, it doesn't add a slot
    expect(wallet.hp).toBe(7);
  });

  /** A piece of gear lying at your feet. */
  const atFoot = (lvl: number) => ({ item: { what: 'gear', gear: gearFor('weapon', lvl) }, x: player.x, y: player.y + player.h, vy: 0, landed: true, t: COIN_LIFE });

  it('a pickup chirps once for the key press, and a piece that does not fit is silent', () => {
    const chirp = vi.spyOn(sfx, 'coin').mockImplementation(() => {});
    step(1); // a new floor clears the drops on its first frame
    gearDrops.push(atFoot(1), atFoot(2)); // two pieces under you
    tap('pick-up');
    expect(inventory.length).toBe(2); // both went into the bag
    expect(chirp).toHaveBeenCalledTimes(1); // one chirp for the sweep, not two

    gearDrops.push(atFoot(3));
    for (let i = 0; i < SLOTS; i++) equip(gearFor('weapon', 5)); // the grid is full
    tap('pick-up');
    expect(gearDrops.length).toBe(1); // it stays lying there
    expect(chirp).toHaveBeenCalledTimes(1); // and the bag staying full is silent
  });

  it('gold and gear on the same press chirp once, not once per system (#1175)', () => {
    const chirp = vi.spyOn(sfx, 'coin').mockImplementation(() => {});
    step(1); // a new floor clears the drops on its first frame
    gearDrops.push(atFoot(1));
    drops.push({ x: player.x, y: player.y + player.h, vy: 0, v: 7, t: COIN_LIFE, landed: true });
    const gold = wallet.coins;
    tap('pick-up');
    expect(wallet.coins).toBe(gold + 7); // the gold went into the wallet
    expect(inventory.length).toBe(1); // and the gear into the bag
    expect(chirp).toHaveBeenCalledTimes(1); // one chirp for the press, not two
  });

  it('the 31st piece is the one that does not fit', () => {
    for (let i = 0; i < SLOTS - 1; i++) expect(equip(gearFor('weapon', 1))).toBe(true);
    expect(equip(gearFor('weapon', 2))).toBe(true); // the 30th slot
    expect(equip(gearFor('weapon', 3))).toBe(false);
  });

  it('a stackable kind past 99 opens another slot, and the count sums across them (#1777)', () => {
    addFood(99);
    addFood(2);
    expect(foodCount()).toBe(101);
    expect(inventory).toHaveLength(2); // the overflow takes its own slot
    addPowder('might', 99);
    addPowder('might', 5);
    expect(powderCount('might')).toBe(104);
    expect(inventory).toHaveLength(4);
    addScroll('attack', '60', 99);
    addScroll('attack', '60', 3);
    expect(scrollCount('attack', '60')).toBe(102);
    expect(inventory).toHaveLength(6);
  });

  it('the overflow with nowhere to go stays on the floor (#1777)', () => {
    for (let i = 0; i < SLOTS; i++) equip(gearFor('weapon', 5)); // the bag is full
    expect(takeable({ what: 'trophy', trophy: 'Blue Shell', count: 1 })).toBe(false);
    clearInventory();
    addTrophy('Blue Shell', 99); // a full stack, but free slots to open more
    expect(takeable({ what: 'trophy', trophy: 'Blue Shell', count: 1 })).toBe(true);
  });
});

// Loot's name, in the feed and on the floor it lies on (see src/inventory.ts).
describe('an item\'s name', () => {
  it('gives a potion its size, so a Small and a Large read apart', () => {
    expect(itemLabel({ what: 'potion', potion: 'hp', tier: 'small', count: 1 })).toBe('Small HP Potion');
    expect(itemLabel({ what: 'potion', potion: 'mp', tier: 'medium', count: 3 })).toBe('Medium MP Potion');
    expect(itemLabel({ what: 'potion', potion: 'hp', tier: 'huge', count: 1 })).toBe('Huge HP Potion');
  });

  it('leaves gear and a mob\'s loot as they are', () => {
    expect(itemLabel({ what: 'gear', gear: gearFor('weapon', 12) })).toBe('Twinstaves');
    expect(itemLabel({ what: 'trophy', trophy: 'Blue Shell', count: 3 })).toBe('Blue Shell');
  });
});

// The scrolling system's items (#821): nothing hands them out yet.
describe('powders and scrolls', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
    arena(5);
    clearInventory();
  });
  afterEach(() => {
    clearSave();
    vi.unstubAllGlobals();
  });

  it('every mob\'s trophy crushes into a powder', () => {
    const missing = MOB_TYPES.filter((m) => !MOB_POWDER[m.n]).map((m) => m.n);
    expect(missing).toEqual([]);
  });

  it('a mob that burns gives Might and one that chills gives Ward, whatever its colour', () => {
    expect(MOB_POWDER['Cinder Hound']).toBe('might'); // near-black, but it burns
    expect(MOB_POWDER['Frost Wolf']).toBe('ward');
  });

  it('any other mob gives the powder of its colour', () => {
    expect(MOB_POWDER['Enemy Crab']).toBe('might'); // red
    expect(MOB_POWDER['Blue Crab']).toBe('ward'); // blue
    expect(MOB_POWDER['Black Knight']).toBe('ward'); // dark grey
    expect(MOB_POWDER['Green Snail']).toBe('grace'); // green
    expect(MOB_POWDER['Otter']).toBe('grace'); // brown
    expect(MOB_POWDER['Rabbit']).toBe('grace'); // pale
  });

  it('a pure line costs one powder and a hybrid two', () => {
    expect(SCROLL_RECIPES.attack).toEqual(['might']);
    expect(SCROLL_RECIPES.lifesteal).toEqual(['might', 'ward']);
  });

  it('each stat scroll is a hybrid of its own two powders (#1776)', () => {
    expect(SCROLL_RECIPES.dex).toEqual(['might', 'grace']);
    expect(SCROLL_RECIPES.vit).toEqual(['might', 'ward']);
    expect(SCROLL_RECIPES.wis).toEqual(['ward', 'grace']);
  });

  it('stack one slot per powder, and one per line and tier of scroll', () => {
    addPowder('might', 3);
    addPowder('might', 2);
    addScroll('attack', '60');
    addScroll('attack', '30');
    expect(inventory).toHaveLength(3);
    expect(powderCount('might')).toBe(5);
    expect(scrollCount('attack', '60')).toBe(1);
    expect(scrollCount('attack', '30')).toBe(1);
  });

  it('are named by powder, and by line and chance', () => {
    expect(itemLabel({ what: 'powder', powder: 'grace', count: 1 })).toBe('Grace Powder');
    expect(itemLabel({ what: 'scroll', line: 'crit', tier: '60', count: 1 })).toBe('Crit Scroll 60%');
    expect(itemLabel({ what: 'scroll', line: 'crit', tier: 'dark30', count: 1 })).toBe('Dark Crit Scroll 30%');
  });

  it('stay out of the shop\'s sell list', () => {
    addPowder('ward');
    addScroll('defense', '100');
    expect(sellList()).toHaveLength(0);
  });

  it('are saved', () => {
    addPowder('ward', 4);
    addScroll('evasion', 'dark70', 2);
    save();
    clearInventory();
    load();
    expect(powderCount('ward')).toBe(4);
    expect(scrollCount('evasion', 'dark70')).toBe(2);
  });
});

describe('gear tier icons (#791)', () => {
  it('every weapon tier has its own icon (#791)', () => {
    for (let lvl = 1; lvl <= 60; lvl++) {
      const name = gearFor('weapon', lvl).name;
      expect(GEAR_ART.weapon[name], name).toBeDefined();
    }
  });

  it('every armour tier has its own icon (#791)', () => {
    for (let lvl = 1; lvl <= 60; lvl++) {
      const name = gearFor('armor', lvl).name;
      expect(GEAR_ART.armor[name], name).toBeDefined();
    }
  });
});

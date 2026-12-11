import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { arena, dummy, memoryStorage, step } from './helpers';
import { christmasOn, mobLook, SNOWFLAKE, SNOW_PRICE, xmas } from '../src/event';
import { buy, resetWallet, shopStock, wallet } from '../src/economy';
import { gear, gearDrops, takeGear } from '../src/gear';
import { inventory } from '../src/inventory';
import { killMob } from '../src/combat';
import { clearSave, load, save } from '../src/save';
import { game, gotoPlace } from '../src/state';
import { mobAnim } from '../src/sprites';
import { floorOverlaps } from '../src/overlap';
import { cleanPlace, mobLevel, placeKey } from '../src/world';
import { warpRows } from '../src/warp';

/* The Christmas event (#1580): see event.ts. */

describe('the Christmas event (#1580)', () => {
  describe('the calendar', () => {
    beforeEach(() => { xmas.force = null; });

    it('is on in December', () => {
      expect(christmasOn(new Date(2026, 11, 1))).toBe(true);
    });

    it('is on on the last day of December', () => {
      expect(christmasOn(new Date(2026, 11, 31, 23, 59))).toBe(true);
    });

    it('is off in November', () => {
      expect(christmasOn(new Date(2026, 10, 30))).toBe(false);
    });

    it('is off in January', () => {
      expect(christmasOn(new Date(2027, 0, 1))).toBe(false);
    });
  });

  describe('the way to Jollyville', () => {
    const jollyPortal = () => game.floor.portals.find((p) => placeKey(p.to) === 'jollyville');

    it('stands in Mossgate while the event runs', () => {
      xmas.force = true;
      gotoPlace({ town: 'mossgate' });
      expect(jollyPortal()).toBeDefined();
    });

    it('stands on the ground', () => {
      xmas.force = true;
      gotoPlace({ town: 'mossgate' });
      const ground = game.floor.platforms[0];
      expect(jollyPortal()?.y).toBe(ground.y);
    });

    it('keeps clear of everything else in Mossgate', () => {
      xmas.force = true;
      gotoPlace({ town: 'mossgate' });
      expect(floorOverlaps(game.floor)).toEqual([]);
    });

    it('is gone the rest of the year', () => {
      gotoPlace({ town: 'mossgate' });
      expect(jollyPortal()).toBeUndefined();
    });

    it('is not on the warp list', () => {
      xmas.force = true;
      gotoPlace({ town: 'mossgate' });
      game.visited = ['driftwood', 'jollyville'];
      const rows = warpRows().map((r) => placeKey(r.to));
      expect(rows).not.toContain('jollyville');
    });

    it('a save in Jollyville out of season loads in Mossgate', () => {
      const place = cleanPlace({ town: 'jollyville' });
      expect(place && placeKey(place)).toBe('mossgate');
    });

    it('a save in Jollyville during the event loads there', () => {
      xmas.force = true;
      const place = cleanPlace({ town: 'jollyville' });
      expect(place && placeKey(place)).toBe('jollyville');
    });
  });

  describe('Jollyville', () => {
    beforeEach(() => {
      xmas.force = true;
      gotoPlace({ town: 'jollyville' });
    });
    const santa = () => game.floor.npcs?.find((n) => n.look === 'santa');

    it('has Santa', () => {
      expect(santa()).toBeDefined();
    });

    it('Santa is its shopkeeper', () => {
      expect(santa()?.kind).toBe('shop');
    });

    it('Santa stands outdoors, with no shop building', () => {
      const shopDoor = game.floor.portals.find((p) => 'room' in p.to && p.to.room === 'shop');
      expect(shopDoor).toBeUndefined();
    });

    it('has a Christmas tree', () => {
      expect(game.floor.decor?.some((d) => d.kind === 'xmastree')).toBe(true);
    });

    it('has no warp', () => {
      expect(game.floor.portals.some((p) => p.warp)).toBe(false);
    });

    it('has one way down', () => {
      expect(game.floor.portals.filter((p) => p.down).length).toBe(1);
    });

    it('its way down leads back to Mossgate', () => {
      const down = game.floor.portals.find((p) => p.down);
      expect(down && placeKey(down.to)).toBe('mossgate');
    });

    it('has no way up', () => {
      expect(game.floor.portals.some((p) => 'path' in p.to)).toBe(false);
    });

    it('its level is Mossgate\'s', () => {
      expect(mobLevel({ town: 'jollyville' })).toBe(mobLevel({ town: 'mossgate' }));
    });

    it('nothing in it overlaps', () => {
      expect(floorOverlaps(game.floor)).toEqual([]);
    });

    it('has no training dummy', () => {
      expect(game.floor.dummy).toBeUndefined();
    });

    it('has pets and chairs merchants', () => {
      expect(game.floor.npcs?.some((n) => n.kind === 'pets')).toBe(true);
      expect(game.floor.npcs?.some((n) => n.kind === 'chairs')).toBe(true);
    });

    it('has gifts in two colours and two sizes', () => {
      expect(game.floor.decor?.some((d) => d.kind === 'giftBig')).toBe(true);
      expect(game.floor.decor?.some((d) => d.kind === 'giftSmall')).toBe(true);
    });

    it('has friendly onlookers — Reindeeeers and a Snowman, not real mobs', () => {
      const friends = game.floor.friends ?? [];
      expect(friends.length).toBe(3);
      expect(friends.filter((f) => f.n === 'Reindeeeer').length).toBe(2);
      expect(friends.filter((f) => f.n === 'Snowman').length).toBe(1);
      expect(game.mobs.length).toBe(0); // they are not enemies: nothing spawns to fight
    });

    it('the Christmas tree stands clear of the dais', () => {
      const tree = game.floor.decor?.find((d) => d.kind === 'xmastree')!;
      const dais = game.floor.decor?.find((d) => d.kind === 'dais')!;
      expect(tree).toBeDefined();
      expect(dais).toBeDefined();
      // the tree stands in the square's middle, the dais hard by the west
      // border, one tile in from the edge — and they are far apart (#1580)
      expect(tree.x).toBe(160);
      expect(dais.x).toBe(48);
    });
  });

  describe("Santa's shop", () => {
    beforeEach(() => {
      xmas.force = true;
      gotoPlace({ town: 'jollyville' });
      resetWallet();
    });
    const gearRows = () => shopStock().filter((r) => r.item);
    const canes = () => shopStock().find((r) => r.name === 'Candy Canes')!;

    it('still sells potions', () => {
      expect(shopStock().some((r) => r.kind === 'hp')).toBe(true);
    });

    it('sells one piece of gear', () => {
      expect(gearRows().length).toBe(1);
    });

    it('that piece is the Candy Canes', () => {
      expect(gearRows()[0].name).toBe('Candy Canes');
    });

    it('the Candy Canes are a Lv.60 weapon', () => {
      expect(canes().item?.lvl).toBe(60);
    });

    it('the Candy Canes cost snowflakes', () => {
      expect(canes().snow).toBe(true);
    });

    it('the Candy Canes cost 100 of them', () => {
      expect(canes().price).toBe(SNOW_PRICE);
    });

    it('you can\'t buy them short of snowflakes', () => {
      wallet.snow = SNOW_PRICE - 1;
      wallet.coins = 1e6;
      expect(buy(canes())).toBe(false);
    });

    it('buying them takes the snowflakes', () => {
      wallet.snow = SNOW_PRICE + 5;
      buy(canes());
      expect(wallet.snow).toBe(5);
    });

    it('buying them leaves the coins alone', () => {
      wallet.snow = SNOW_PRICE;
      wallet.coins = 300;
      buy(canes());
      expect(wallet.coins).toBe(300);
    });

    it('bought, they go in the bag', () => {
      wallet.snow = SNOW_PRICE;
      buy(canes());
      expect(inventory.some((i) => i.what === 'gear' && i.gear.name === 'Candy Canes')).toBe(true);
    });

    it('a regular shop still sells its own tier', () => {
      gotoPlace({ town: 'mossgate' });
      expect(shopStock().some((r) => r.name === 'Candy Canes')).toBe(false);
    });
  });

  describe('snowflakes', () => {
    beforeEach(() => {
      arena(5);
      resetWallet();
      step(1); // a frame on the floor first, so its drops start empty
    });
    /** Kill one enemy `n` times; how many snowflakes it left. */
    function snowflakesFrom(n: number): number {
      const m = dummy(100);
      m.training = false;
      for (let i = 0; i < n; i++) { m.dead = false; killMob(m); m.hp = 1e6; }
      return gearDrops.filter((d) => d.item.what === 'trophy' && d.item.trophy === SNOWFLAKE).length;
    }

    it('drop about one kill in ten during the event', () => {
      xmas.force = true;
      const n = snowflakesFrom(400);
      expect(n).toBeGreaterThan(20);
      expect(n).toBeLessThan(65);
    });

    it('never drop the rest of the year', () => {
      expect(snowflakesFrom(200)).toBe(0);
    });

    it('picked up, go to the wallet', () => {
      gearDrops.push({ item: { what: 'trophy', trophy: SNOWFLAKE, count: 1 }, x: 0, y: 0, vy: 0, landed: true, t: 10 });
      takeGear(gearDrops[gearDrops.length - 1]);
      expect(wallet.snow).toBe(1);
    });

    it('picked up, stay out of the bag', () => {
      gearDrops.push({ item: { what: 'trophy', trophy: SNOWFLAKE, count: 1 }, x: 0, y: 0, vy: 0, landed: true, t: 10 });
      takeGear(gearDrops[gearDrops.length - 1]);
      expect(inventory.some((i) => i.what === 'trophy' && i.trophy === SNOWFLAKE)).toBe(false);
    });

    it('a new run starts with none', () => {
      wallet.snow = 40;
      resetWallet();
      expect(wallet.snow).toBe(0);
    });
  });

  describe('saving', () => {
    beforeEach(() => {
      vi.stubGlobal('localStorage', memoryStorage());
      arena(5);
    });
    afterEach(() => {
      clearSave();
      vi.unstubAllGlobals();
    });

    it('keeps your snowflakes', () => {
      wallet.snow = 37;
      save();
      wallet.snow = 0;
      load();
      expect(wallet.snow).toBe(37);
    });

    it('keeps the Candy Canes you wear by name', () => {
      gear.weapon = { kind: 'weapon', name: 'Candy Canes', lvl: 60 };
      save();
      gear.weapon = null;
      load();
      expect(gear.weapon?.name).toBe('Candy Canes');
    });
  });

  describe('the festive enemies', () => {
    it('the Garden Snail looks like the Festive Snail', () => {
      xmas.force = true;
      expect(mobLook('Garden Snail')).toBe('Festive Snail');
    });

    it('the Goooat looks like the Reindeeeer', () => {
      xmas.force = true;
      expect(mobLook('Goooat')).toBe('Reindeeeer');
    });

    it('the Crystal Golem looks like the Snowman', () => {
      xmas.force = true;
      expect(mobLook('Crystal Golem')).toBe('Snowman');
    });

    it('the rest look like themselves', () => {
      xmas.force = true;
      expect(mobLook('Raaaam')).toBe('Raaaam');
    });

    it('out of season the Goooat is itself', () => {
      expect(mobLook('Goooat')).toBe('Goooat');
    });

    it.each(['Festive Snail', 'Reindeeeer', 'Snowman'])('the %s has its art', (name) => {
      expect(mobAnim(name)).toBeDefined();
    });
  });
});

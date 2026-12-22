import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { arena, dummy, memoryStorage, step, tap } from './helpers';
import { christmasOn, GIFT_PRICE, GIFT_TIERS, giftScroll, mobLook, SNOWFLAKE, SNOW_PRICES, xmas } from '../src/event';
import { buy, qtyMax, resetWallet, shop, shopStock, wallet } from '../src/economy';
import { gear, gearDrops, gearFor, takeGear, weaponWatt, type GearItem } from '../src/gear';
import { inventory, scrollCount } from '../src/inventory';
import { SCROLL_LINES } from '../src/config';
import { killMob } from '../src/combat';
import { clearSave, load, save } from '../src/save';
import { game, gotoPlace, player } from '../src/state';
import { mobAnim } from '../src/sprites';
import { decorBox, floorOverlaps, overlaps, portalBox } from '../src/overlap';
import { DECOR_SIZE } from '../src/towndecor';
import { cleanPlace, mobLevel, placeKey } from '../src/world';
import { warpRows } from '../src/warp';
import { EVENT_HAT, HATS } from '../src/hatart';
import { PET_HAT_PRICE, PET_HATS } from '../src/pethatart';
import { chooseHat, pet, petShopRows } from '../src/pets';
import { DEFAULT_LOOK, myLook, setMyLook } from '../src/look';
import { clearUnlocks, isUnlocked, offeredAt, unlockHat } from '../src/townlooks';
import { festivePortal } from '../src/drawworld';
import { friendFps } from '../src/drawentities';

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

    it('stands clear of every building and piece of town decor, the smithy included (#1778)', () => {
      xmas.force = true;
      gotoPlace({ town: 'mossgate' });
      const touching = game.floor.decor!
        .filter((d) => overlaps(portalBox(jollyPortal()!), decorBox({ ...d, ...DECOR_SIZE[d.kind] })))
        .map((d) => d.kind);
      expect(touching).toEqual([]);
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
    const jolly = () => shopStock().find((r) => r.name === 'Jolly Repeaters')!;
    const CANES_PRICE = SNOW_PRICES['Candy Canes'];

    it('still sells potions', () => {
      expect(shopStock().some((r) => r.kind === 'hp')).toBe(true);
    });

    it('sells the two event weapons, the Jolly Repeaters first (#1782)', () => {
      expect(gearRows().map((r) => r.name)).toEqual(['Jolly Repeaters', 'Candy Canes']);
    });

    it('the Jolly Repeaters are a Lv.60 weapon', () => {
      expect(jolly().item?.lvl).toBe(60);
    });

    it('the Jolly Repeaters cost 50 snowflakes', () => {
      expect(jolly().price).toBe(50);
    });

    it('the Candy Canes are a Lv.30 weapon (#1782)', () => {
      expect(canes().item?.lvl).toBe(30);
    });

    it('the Candy Canes cost snowflakes', () => {
      expect(canes().snow).toBe(true);
    });

    it('the Candy Canes cost 30 of them (#1782)', () => {
      expect(canes().price).toBe(30);
    });

    it('the Candy Canes carry 2 watt over the Lv.30 Needleworks', () => {
      expect(weaponWatt(canes().item as GearItem)).toBeCloseTo(weaponWatt(gearFor('weapon', 30)) + 2, 9);
    });

    it('the Jolly Repeaters carry 2 watt over the Lv.60 Auroras', () => {
      expect(weaponWatt(jolly().item as GearItem)).toBeCloseTo(weaponWatt(gearFor('weapon', 60)) + 2, 9);
    });

    it('you can\'t buy them short of snowflakes', () => {
      wallet.snow = CANES_PRICE - 1;
      wallet.coins = 1e6;
      expect(buy(canes())).toBe(false);
    });

    it('buying them takes the snowflakes', () => {
      wallet.snow = CANES_PRICE + 5;
      buy(canes());
      expect(wallet.snow).toBe(5);
    });

    it('buying them leaves the coins alone', () => {
      wallet.snow = CANES_PRICE;
      wallet.coins = 300;
      buy(canes());
      expect(wallet.coins).toBe(300);
    });

    it('bought, they go in the bag', () => {
      wallet.snow = CANES_PRICE;
      buy(canes());
      expect(inventory.some((i) => i.what === 'gear' && i.gear.name === 'Candy Canes')).toBe(true);
    });

    it('a regular shop still sells its own tier', () => {
      gotoPlace({ town: 'mossgate' });
      expect(shopStock().some((r) => r.snow && r.item)).toBe(false);
    });
  });

  describe("Santa's jolly gift box (#1783)", () => {
    beforeEach(() => {
      xmas.force = true;
      gotoPlace({ town: 'jollyville' });
      resetWallet();
      inventory.length = 0;
    });
    afterEach(() => { vi.restoreAllMocks(); inventory.length = 0; });
    const box = () => shopStock().find((r) => r.gift)!;
    const scrolls = () => inventory.filter((i) => i.what === 'scroll');

    it('Santa sells it', () => {
      expect(box().name).toBe('JOLLY GIFT BOX');
    });

    it('it costs 20 snowflakes', () => {
      expect(box().price).toBe(20);
    });

    it('it is priced in snowflakes', () => {
      expect(box().snow).toBe(true);
    });

    it('a regular shop does not sell it', () => {
      gotoPlace({ town: 'mossgate' });
      expect(shopStock().some((r) => r.gift)).toBe(false);
    });

    it('buying one takes the snowflakes', () => {
      wallet.snow = GIFT_PRICE + 3;
      buy(box());
      expect(wallet.snow).toBe(3);
    });

    it('you can\'t buy one short of snowflakes', () => {
      wallet.snow = GIFT_PRICE - 1;
      expect(buy(box())).toBe(false);
    });

    it('it opens at once into one scroll in your bag', () => {
      wallet.snow = GIFT_PRICE;
      buy(box());
      expect(scrolls().map((i) => i.count)).toEqual([1]);
    });

    it('no gift box is held in the bag', () => {
      wallet.snow = GIFT_PRICE;
      buy(box());
      expect(inventory.length).toBe(1);
    });

    it('how many you can buy is capped by your snowflakes, not your coins', () => {
      wallet.snow = GIFT_PRICE * 3;
      wallet.coins = 1e6;
      expect(qtyMax(box())).toBe(3);
    });

    it('the scroll tiers it holds are the blacksmith\'s, never a dark one', () => {
      expect(new Set(GIFT_TIERS)).toEqual(new Set(['100', '60', '30']));
    });

    it('the lowest roll gives the first line at the first tier', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0);
      expect(giftScroll()).toEqual({ line: SCROLL_LINES[0], tier: GIFT_TIERS[0] });
    });

    it('the highest roll gives the last line at the last tier', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.9999);
      expect(giftScroll()).toEqual({ line: SCROLL_LINES[SCROLL_LINES.length - 1], tier: GIFT_TIERS[GIFT_TIERS.length - 1] });
    });

    it('the scroll it opened into is the one you get', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0);
      wallet.snow = GIFT_PRICE;
      buy(box());
      expect(scrollCount(SCROLL_LINES[0], GIFT_TIERS[0])).toBe(1);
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

    it('drop about one kill in three during the event', () => {
      xmas.force = true;
      const n = snowflakesFrom(400);
      expect(n).toBeGreaterThan(95);
      expect(n).toBeLessThan(175);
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
      gear.weapon = { kind: 'weapon', name: 'Candy Canes', lvl: 30, watt: 2 };
      save();
      gear.weapon = null;
      load();
      expect(gear.weapon?.name).toBe('Candy Canes');
    });

    it('keeps an event weapon\'s watt bonus', () => {
      gear.weapon = { kind: 'weapon', name: 'Jolly Repeaters', lvl: 60, watt: 2 };
      save();
      gear.weapon = null;
      load();
      expect(gear.weapon?.watt).toBe(2);
    });

    it('a v12 save\'s Lv.60 Candy Canes load as the Jolly Repeaters (#1782)', () => {
      save();
      const old = JSON.parse(localStorage.getItem('verdant-bound:save')!);
      old.v = 12;
      old.gear.weapon = { kind: 'weapon', name: 'Candy Canes', lvl: 60 };
      localStorage.setItem('verdant-bound:save', JSON.stringify(old));
      gear.weapon = null;
      load();
      expect(gear.weapon?.name).toBe('Jolly Repeaters');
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

/* The Christmas follow-ups (#1677): the jolly hats, the cheaper Candy Canes,
   the festive portals and the friends' slow amble. See event.ts and pets.ts. */

describe('Christmas follow-ups (#1677)', () => {
  const eventPetHat = PET_HATS.findIndex((h) => h.event) + 1;

  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
    xmas.force = true;
    clearUnlocks();
    setMyLook({ ...DEFAULT_LOOK });
    resetWallet();
    pet.hats.length = 0;
    pet.hat = 0;
  });
  afterEach(() => {
    clearUnlocks();
    vi.unstubAllGlobals();
  });

  describe("Santa's jolly hat", () => {
    beforeEach(() => { gotoPlace({ town: 'jollyville' }); });
    const row = () => shopStock().find((r) => r.hat === EVENT_HAT)!;

    it('Santa sells it for 100 snowflakes', () => {
      expect(row().price).toBe(100);
      expect(row().snow).toBe(true);
    });

    it('costs nothing at a stylist, once bought', () => {
      expect(HATS[EVENT_HAT - 1].price).toBe(0);
    });

    it('buying it spends the snowflakes and puts it on', () => {
      wallet.snow = 100;
      expect(buy(row())).toBe(true);
      expect(wallet.snow).toBe(0);
      expect(myLook().hat).toBe(EVENT_HAT);
      expect(isUnlocked('hat', EVENT_HAT, myLook().body)).toBe(true);
    });

    it('you cannot buy it short of snowflakes', () => {
      wallet.snow = 99;
      wallet.coins = 1e6; // coins do not buy snowflakes
      expect(buy(row())).toBe(false);
      expect(myLook().hat).not.toBe(EVENT_HAT);
      expect(wallet.snow).toBe(99);
    });

    it('once bought, it is yours to put on for nothing, all year', () => {
      wallet.snow = 100;
      buy(row());
      xmas.force = false; // January
      wallet.snow = 0;
      expect(buy(row())).toBe(true);
      expect(wallet.snow).toBe(0);
      expect(myLook().hat).toBe(EVENT_HAT);
    });

    it('once bought, its row greys out as OWNED and Z will not buy it again (#1726)', () => {
      wallet.snow = 100;
      buy(row()); // bought: yours for good
      setMyLook({ ...myLook(), hat: 0 }); // take it off: owned, not worn
      const santa = game.floor.npcs!.find((n) => n.name === 'SANTA')!;
      player.x = santa.x; player.y = santa.y - player.h; player.vy = 0;
      player.onGround = true; player.climb = null;
      tap('up'); // open Santa's shop
      expect(shop.open).toBe(true);
      shop.sel = shopStock().findIndex((r) => r.hat === EVENT_HAT);
      wallet.snow = 50;
      tap('z');
      expect(shop.qtyOpen).toBe(false); // the owned row is not for sale
      expect(wallet.snow).toBe(50);
      expect(myLook().hat).toBe(0); // and Z does not put it back on
      tap('escape');
      shop.sel = 0;
    });

    it('no stylist offers it until you have bought it', () => {
      expect(offeredAt(null)('hat', EVENT_HAT, 0)).toBe(false);
      unlockHat(EVENT_HAT);
      expect(offeredAt(null)('hat', EVENT_HAT, 0)).toBe(true);
    });

    it('a regular shop does not stock it', () => {
      gotoPlace({ town: 'mossgate' });
      expect(shopStock().some((r) => r.hat === EVENT_HAT)).toBe(false);
    });
  });

  describe("the pet keeper's jolly hat", () => {
    it('costs the same as every other pet hat', () => {
      expect(PET_HAT_PRICE).toBe(2000);
    });

    it('the keeper sells it in December', () => {
      expect(petShopRows().some((r) => r.type === 'hat' && r.n === eventPetHat)).toBe(true);
    });

    it('its row is gone the rest of the year', () => {
      xmas.force = false;
      expect(petShopRows().some((r) => r.type === 'hat' && r.n === eventPetHat)).toBe(false);
    });

    it('once owned, its row stands all year', () => {
      xmas.force = false;
      pet.hats.push(eventPetHat);
      expect(petShopRows().some((r) => r.type === 'hat' && r.n === eventPetHat)).toBe(true);
    });

    it('you cannot buy it out of season', () => {
      xmas.force = false;
      wallet.coins = 10000;
      expect(chooseHat(eventPetHat)).toBe(false);
      expect(pet.hats).not.toContain(eventPetHat);
    });

    it('you can buy and wear it in December', () => {
      wallet.coins = PET_HAT_PRICE;
      expect(chooseHat(eventPetHat)).toBe(true);
      expect(wallet.coins).toBe(0);
      expect(pet.hat).toBe(eventPetHat);
    });

    it('an owned one can still be worn out of season', () => {
      xmas.force = false;
      pet.hats.push(eventPetHat);
      expect(chooseHat(eventPetHat)).toBe(true);
      expect(pet.hat).toBe(eventPetHat);
      expect(wallet.coins).toBe(0); // no second payment
    });
  });

  describe('the festive portals', () => {
    it('the entrance to Jollyville in Mossgate is festive', () => {
      gotoPlace({ town: 'mossgate' });
      const p = game.floor.portals.find((q) => placeKey(q.to) === 'jollyville')!;
      expect(festivePortal(p)).toBe(true);
    });

    it("Jollyville's way down is festive", () => {
      gotoPlace({ town: 'jollyville' });
      const p = game.floor.portals.find((q) => q.down)!;
      expect(festivePortal(p)).toBe(true);
    });

    it('a plain town warp is not', () => {
      gotoPlace({ town: 'saltwick' }); // a full town: a rest keeps no warp pedestal (#1640)
      expect(festivePortal(game.floor.portals.find((q) => q.warp)!)).toBe(false);
    });

    it('a plain way down is not', () => {
      gotoPlace({ town: 'fernwick' });
      const p = game.floor.portals.find((q) => q.down)!;
      expect(p).toBeDefined();
      expect(festivePortal(p)).toBe(false);
    });

    it('a way up is not', () => {
      gotoPlace({ town: 'mossgate' });
      const p = game.floor.portals.find((q) => 'path' in q.to)!;
      expect(festivePortal(p)).toBe(false);
    });
  });

  describe('the friends in the square', () => {
    const xs = [104, 136, 184]; // where the Reindeeeers and the Snowman stand (#1580)

    it("amble at a quarter of their mob's pace, plus or minus a tenth", () => {
      for (const x of xs) {
        expect(friendFps(x, 6)).toBeGreaterThanOrEqual(6 * 0.25 * 0.9);
        expect(friendFps(x, 6)).toBeLessThanOrEqual(6 * 0.25 * 1.1);
      }
    });

    it('each keeps its own rhythm, forever', () => {
      const rates = xs.map((x) => friendFps(x, 6));
      expect(new Set(rates.map((r) => r.toFixed(6))).size).toBe(3);
      expect(friendFps(104, 6)).toBe(friendFps(104, 6));
    });

    it('the Jollyville friends amble at three different rates', () => {
      gotoPlace({ town: 'jollyville' });
      const rates = (game.floor.friends ?? []).map((f) => friendFps(f.x, 6));
      expect(rates.length).toBe(3);
      expect(new Set(rates.map((r) => r.toFixed(6))).size).toBe(3);
    });
  });
});

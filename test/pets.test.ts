import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { arena, ground, memoryStorage, settle, step } from './helpers';
import { P } from '../src/config';
import { COIN_LIFE, drops, flying, wallet } from '../src/economy';
import { CARRY_T, carrying, equip, gearDrops, gearFor } from '../src/gear';
import { SLOTS, inventory } from '../src/inventory';
import { choosePet, clearPets, pet, PET, PET_KINDS, petCustoms, petSample, RANGE_RADIUS, SCOOP_RADIUS, toggleCustom } from '../src/pets';
import { PET_LIST } from '../src/petart';
import { apply, clearSave, snapshot } from '../src/save';
import { game, gotoPlace, player } from '../src/state';
import { TOWNS } from '../src/world';

/** A landed coin pile `dx` px from you, worth `v`, lying at your feet. */
function pile(dx: number, v: number) {
  const coin = { x: player.x + dx, y: player.y + player.h, vy: 0, v, t: COIN_LIFE, landed: true };
  drops.push(coin);
  return coin;
}

/** A weapon lying at your feet. */
function lyingGear() {
  return { item: { what: 'gear', gear: gearFor('weapon', 1) }, x: player.x - PET.BACK, y: ground().y - 4, vy: 0, landed: true, t: COIN_LIFE };
}

/** Every pet upgrade bought, with only COINS switched on. */
function ownUpgrades(): void {
  pet.bought = ['coins', 'items', 'range', 'potions'];
  pet.customs.coins = true;
}

/** Run the game for `seconds`. */
function wait(seconds: number): void {
  step(Math.ceil(seconds / P.STEP));
}

/** Where a following pet sits: just behind your shoulder. */
const shoulder = (): number => player.x - player.face * PET.BACK;

beforeEach(() => {
  arena();
  step(1); // a new floor clears the drops on its first frame
  drops.length = 0;
  flying.length = 0;
  gearDrops.length = 0;
  carrying.length = 0;
  clearPets();
  wallet.coins = 0;
});
afterEach(() => {
  drops.length = 0;
  gearDrops.length = 0;
  carrying.length = 0;
  inventory.length = 0;
  player.hp = player.hpMax;
});


describe('buying and calling pets', () => {
  it('you can\'t buy one without the coins', () => {
    wallet.coins = PET_KINDS.goldfinch.price - 1;
    expect(choosePet('goldfinch')).toBe(false);
    expect(pet.owned).toEqual([]);
  });

  it('buying one takes its price, and it follows you', () => {
    wallet.coins = PET_KINDS.goldfinch.price + 5;
    expect(choosePet('goldfinch')).toBe(true);
    expect(pet.kind).toBe('goldfinch');
    expect(wallet.coins).toBe(5);
  });

  it('buying another: it follows you instead, and you keep both', () => {
    wallet.coins = PET_KINDS.goldfinch.price + PET_KINDS.owl.price + 5;
    choosePet('goldfinch');
    expect(choosePet('owl')).toBe(true);
    expect(pet.kind).toBe('owl');
    expect(pet.owned.length).toBe(2);
    expect(wallet.coins).toBe(5);
  });

  it('calling one you own is free, and calling the one with you sends it home', () => {
    pet.owned = ['goldfinch', 'owl'];
    expect(choosePet('goldfinch')).toBe(true);
    expect(pet.kind).toBe('goldfinch');
    expect(wallet.coins).toBe(0);
    choosePet('goldfinch');
    expect(pet.kind).toBe(null);
    expect(pet.owned.length).toBe(2);
  });

  it('what the room is told is the kind and where it flies, or nothing at all', () => {
    pet.owned = ['owl'];
    choosePet('owl');
    pet.x = 420.4; pet.y = 100.9; pet.face = -1;
    expect(petSample()).toEqual({ k: PET_LIST.indexOf('owl'), x: 420, y: 101, f: -1 });
    choosePet('owl'); // sent home
    expect(petSample()).toBeUndefined();
  });

});

describe('fetching coins', () => {
  beforeEach(() => {
    ownUpgrades();
    pet.owned = ['goldfinch', 'owl'];
    choosePet('goldfinch');
    step(1);
  });

  it('a pet fetches a nearby pile into your wallet, and comes back', () => {
    pile(-PET.BACK, 7);
    wait(1);
    expect(wallet.coins).toBe(7);
    expect(drops.length).toBe(0);
    wait(1);
    expect(Math.abs(pet.x - shoulder())).toBeLessThan(4);
  });

  it('the pile it fetched flies to the pet, not to you', () => {
    pile(-PET.BACK, 7);
    settle(() => flying.length > 0);
    expect(flying.length).toBe(1);
    expect(flying[0].byPet).toBe(true);
  });

  it('it leaves piles out of its reach', () => {
    const far = pile(SCOOP_RADIUS + 20, 9);
    wait(2);
    expect(drops).toEqual([far]);
    expect(wallet.coins).toBe(0);
  });

  it('reaches a pile at your feet, on either side', () => {
    pile(12, 6); // a tile to your right, on the ground
    settle(() => wallet.coins > 0);
    expect(drops.length).toBe(0);
    expect(wallet.coins).toBe(6);
  });

  it('the reach is a radius, so a pile up the platform is out of it', () => {
    const high = pile(0, 8);
    high.y = player.y; // straight above your feet, a body's height up
    wait(1);
    expect(drops).toEqual([high]);
    expect(wallet.coins).toBe(0);
  });

  it('it dips to the pile instead of running sideways to it', () => {
    pile(-12, 6);
    const x = pet.x;
    step(1); // the frame it commits to the fetch
    expect(drops.length).toBe(1);
    expect(Math.abs(pet.x - x)).toBeLessThan(1); // it drops, it doesn't run
  });

  it('every pet reaches the same, with or without RANGE', () => {
    toggleCustom('goldfinch', 'range');
    pile(RANGE_RADIUS - 4, 9);
    choosePet('owl'); // the Swift Owl is no longer the long-reaching one
    wait(1.5);
    expect(drops.length).toBe(0);
    expect(wallet.coins).toBe(9);
  });
});

describe('pet perks', () => {
  beforeEach(() => {
    ownUpgrades();
    pet.owned = ['goldfinch', 'sprite', 'puff'];
  });

  it('a plain pet leaves gear alone', () => {
    choosePet('goldfinch');
    gearDrops.push(lyingGear());
    wait(1);
    expect(gearDrops.length).toBe(1);
  });

  it('the Leaf Sprite fetches gear', () => {
    choosePet('sprite');
    toggleCustom('sprite', 'items');
    const onFloor = lyingGear();
    gearDrops.push(onFloor);
    step(1);
    settle(() => carrying.length > 0); // the fetch takes a few frames
    // the tile is seen leaving: it starts where it lay and heads for the pet
    const inAir = carrying[0];
    expect(gearDrops.length).toBe(0);
    expect(inAir.item).toBe(onFloor.item);
    expect(inAir.byPet).toBe(true);
    expect([inAir.x, inAir.y]).toEqual([onFloor.x, onFloor.y]);
  });

  it('a full inventory: it moves on past a piece it can\'t stow', () => {
    choosePet('sprite');
    toggleCustom('sprite', 'items');
    step(1);
    equip(gearFor('weapon', 5)); // the grid is full
    for (let i = 0; i < SLOTS; i++) inventory.push({ what: 'gear', gear: gearFor('weapon', 5) });
    const stuck = lyingGear(); // a Lv.1 piece: no upgrade, and nowhere to put it
    gearDrops.push(stuck);
    pile(-PET.BACK, 7); // so the coin beside it is the next thing to fetch
    wait(1);
    expect(gearDrops).toEqual([stuck]);
    expect(wallet.coins).toBe(7);
  });

  it('the Star Puff drinks an HP potion when you are low', () => {
    choosePet('puff');
    toggleCustom('puff', 'potions');
    step(2);
    wallet.hp = 2;
    player.hp = Math.floor(player.hpMax * 0.2);
    step(2);
    expect(wallet.hp).toBe(1);
    expect(player.hp).toBeGreaterThan(player.hpMax * 0.2);
  });

  it('other pets do not', () => {
    choosePet('goldfinch');
    wallet.hp = 2;
    player.hp = Math.floor(player.hpMax * 0.2);
    step(30);
    expect(wallet.hp).toBe(2);
  });
});

describe('pet customizations', () => {
  beforeEach(() => {
    ownUpgrades();
    pet.owned = ['goldfinch'];
    choosePet('goldfinch');
    step(1);
  });

  it('with only COINS on, a goldfinch leaves gear; ITEMS on makes it fetch gear', () => {
    expect(petCustoms('goldfinch').coins).toBe(true);
    expect(petCustoms('goldfinch').items).toBe(false);
    gearDrops.push(lyingGear());
    wait(1);
    expect(gearDrops.length).toBe(1);
    toggleCustom('goldfinch', 'items');
    wait(1);
    expect(gearDrops.length).toBe(0);
  });

  it('RANGE on lets it reach a pile past its base reach', () => {
    pile(RANGE_RADIUS - 4, 5);
    wait(1);
    expect(wallet.coins).toBe(0);
    toggleCustom('goldfinch', 'range');
    wait(1.5);
    expect(wallet.coins).toBe(5);
    expect(drops.length).toBe(0);
  });

  it('they survive a save and load', () => {
    toggleCustom('goldfinch', 'items');
    const snap = snapshot();
    clearPets();
    apply(snap);
    expect(petCustoms('goldfinch').items).toBe(true);
    expect(petCustoms('goldfinch').range).toBe(false);
  });
});

describe('pet upgrades (COINS 4000, ITEMS 6000, RANGE 8000, POTIONS 10000) cost once, then toggle free', () => {
  beforeEach(() => {
    pet.owned = ['goldfinch'];
  });

  it('you start with none', () => {
    expect(petCustoms().coins).toBe(false);
    expect(pet.bought).toEqual([]);
  });

  it('you can\'t buy one you can\'t afford', () => {
    wallet.coins = 5999;
    expect(toggleCustom('goldfinch', 'items')).toBe(false);
    expect(wallet.coins).toBe(5999);
    expect(petCustoms().items).toBe(false);
  });

  it('buying COINS takes 4000 and switches it on; after that it toggles for free', () => {
    wallet.coins = 4999;
    expect(toggleCustom('goldfinch', 'coins')).toBe(true);
    expect(wallet.coins).toBe(999);
    expect(petCustoms().coins).toBe(true);
    toggleCustom('goldfinch', 'coins');
    expect(petCustoms().coins).toBe(false);
    toggleCustom('goldfinch', 'coins');
    expect(petCustoms().coins).toBe(true);
    expect(wallet.coins).toBe(999);
  });

  it('bought upgrades survive a save and load, and an unbought one loads off', () => {
    pet.bought = ['coins', 'items', 'range', 'potions'];
    pet.customs.items = true;
    const snap = snapshot();
    clearPets();
    apply(snap);
    expect(pet.bought.length).toBe(4);
    expect(petCustoms().items).toBe(true);
    apply({ ...snap, petBought: undefined });
    expect(pet.bought).toEqual([]);
    expect(petCustoms().coins).toBe(false);
  });
});

describe('pets in the save', () => {
  beforeEach(() => {
    pet.owned = ['owl', 'puff'];
    choosePet('puff');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('survive a save and load', () => {
    const snap = snapshot();
    clearPets();
    apply(snap);
    expect(pet.owned).toEqual(['owl', 'puff']);
    expect(pet.kind).toBe('puff');
  });

  it('unknown pets in a save are dropped', () => {
    apply({ ...snapshot(), pets: ['owl', 'dragon' as never], petKind: 'dragon' as never });
    expect(pet.owned).toEqual(['owl']);
    expect(pet.kind).toBe(null);
  });

  it('a save without pets has none', () => {
    apply({ ...snapshot(), pets: undefined, petKind: undefined });
    expect(pet.owned).toEqual([]);
    expect(pet.kind).toBe(null);
  });

  it('a fresh start clears them', () => {
    vi.stubGlobal('localStorage', memoryStorage());
    clearSave();
    expect(pet.owned).toEqual([]);
  });
});

describe('the Fox Kit walks on the ground', () => {
  beforeEach(() => {
    ownUpgrades();
    pet.owned = ['fox'];
    choosePet('fox');
    step(1);
  });

  it('stands on the ground behind you', () => {
    wait(1);
    expect(pet.y).toBe(ground().y);
    expect(Math.abs(pet.x - shoulder())).toBeLessThan(1);
  });

  it('trots to a pile and back, never leaving the ground', () => {
    toggleCustom('fox', 'range');
    pile(48, 9);
    let lowest = pet.y;
    settle(() => {
      lowest = Math.min(lowest, pet.y);
      return wallet.coins > 0;
    }, 90);
    expect(wallet.coins).toBe(9);
    expect(lowest).toBe(ground().y);
    wait(1.5);
    expect(Math.abs(pet.x - shoulder())).toBeLessThan(1);
  });

  it('stays on the ground while you jump', () => {
    player.vy = -300;
    player.onGround = false;
    wait(0.3);
    expect(pet.y).toBe(ground().y);
  });

  it('hops up to you on a higher platform', () => {
    const deck = { x: player.x - 40, y: ground().y - 48, w: 80, h: 16 };
    game.floor.platforms.push(deck);
    player.y = deck.y - player.h;
    wait(1);
    expect(pet.y).toBe(deck.y);
    expect(Math.abs(pet.x - shoulder())).toBeLessThan(1);
  });
});

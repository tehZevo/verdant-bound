import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { arena, dummy, ground, memoryStorage, settle, step } from './helpers';
import { P, TILE } from '../src/config';
import { COIN_LIFE, drops, flying, itemSellPrice, wallet } from '../src/economy';
import { CARRY_T, carrying, equip, gear, gearDef, gearDrops, gearFor } from '../src/gear';
import { SLOTS, addFood, foodCount, inventory } from '../src/inventory';
import { buyFood, buyLicense, petBoostLevel, petBoostMult, chooseHat, choosePet, clearPets, FOOD_PRICE, nextStageXp, PET_STAGES, PET_XP, petEvolved, petStage, petXp, forgetPets, LICENSE_PRICE, FOOD_SECS, pet, PET, PET_KINDS, petCustoms, petOut, petSample, PET_CUSTOMS, petShop, petShopInput, petShopRows, RANGE_RADIUS, toggleCustom } from '../src/pets';
import { clearPressed, setKey } from '../src/input';
import { feed } from '../src/feed';
import { isGround, PET_LIST, petGrid, petHatSpot, petSize, petWalkFps } from '../src/petart';
import { damageModifiers, killMob } from '../src/combat';
import { hurtPlayer } from '../src/boss';
import { PET_HAT_PRICE } from '../src/pethatart';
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

/** Every pet upgrade bought, with only PICKUP switched on. */
function ownUpgrades(): void {
  pet.bought = ['pickup', 'range', 'potions'];
  pet.customs.pickup = true;
}

/** Run the game for `seconds`. */
function wait(seconds: number): void {
  step(Math.ceil(seconds / P.STEP));
}

/** How far the pet is from you, side to side. */
const gap = (): number => Math.abs(pet.x - player.x);

/** Move yourself `dx` px along the ground (a teleport, so the pet has to catch up). */
function shift(dx: number): void {
  player.x += dx;
}

beforeEach(() => {
  arena();
  step(1); // a new floor clears the drops on its first frame
  drops.length = 0;
  flying.length = 0;
  gearDrops.length = 0;
  carrying.length = 0;
  forgetPets();
  pet.licensed = true; // this run's license, so the tests below can call their pets (see 'the pet license')
  pet.fed = Infinity; // a well-fed pet, so the tests below needn't buy food (see 'pet food')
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

describe('the pet license', () => {
  beforeEach(() => {
    pet.licensed = false;
  });

  it('costs 5000G, once a run', () => {
    wallet.coins = LICENSE_PRICE;
    expect(buyLicense()).toBe(true);
    expect(pet.licensed).toBe(true);
    expect(wallet.coins).toBe(0);
    wallet.coins = LICENSE_PRICE;
    expect(buyLicense()).toBe(false);
  });

  it('without it, a pet you buy is yours but stays home', () => {
    wallet.coins = PET_KINDS.fox.price;
    expect(choosePet('fox')).toBe(true);
    expect(pet.owned).toEqual(['fox']);
    expect(pet.kind).toBe(null);
    expect(choosePet('fox')).toBe(false);
    expect(pet.kind).toBe(null);
  });

  it('with it, a pet you already own comes out for free', () => {
    pet.owned = ['fox'];
    wallet.coins = LICENSE_PRICE;
    buyLicense();
    expect(choosePet('fox')).toBe(true);
    expect(pet.kind).toBe('fox');
  });
});

describe('fetching coins', () => {
  beforeEach(() => {
    ownUpgrades();
    pet.owned = ['goldfinch', 'owl'];
    choosePet('goldfinch');
    step(1);
  });

  it('a pet fetches a nearby pile into your wallet, and stays close', () => {
    pile(-PET.BACK, 7);
    wait(1);
    expect(wallet.coins).toBe(7);
    expect(drops.length).toBe(0);
    wait(1);
    expect(gap()).toBeLessThanOrEqual(PET.FOLLOW);
  });

  it('the pile it fetched flies to the pet, not to you', () => {
    pile(-PET.BACK, 7);
    settle(() => flying.length > 0);
    expect(flying.length).toBe(1);
    expect(flying[0].byPet).toBe(true);
  });

  it('without RANGE, it leaves a pile it doesn\'t pass over, even one at your feet', () => {
    const beside = pile(12, 6); // a tile to your right; the pet waits on your left
    wait(2);
    expect(drops).toEqual([beside]);
  });

  it('without RANGE, the pile it doesn\'t pass over stays worth nothing to you', () => {
    pile(12, 6);
    wait(2);
    expect(wallet.coins).toBe(0);
  });

  it('it grabs a pile it passes over while following you', () => {
    const x = pet.x;
    pile(x - player.x + 2 * TILE, 4); // on the way: two tiles ahead of the pet
    shift(5 * TILE); // you move on; it follows, over the pile
    wait(2);
    expect(wallet.coins).toBe(4);
  });

  it('it flies low, about a third of your height above your feet', () => {
    wait(1);
    const aboveFeet = player.y + player.h - pet.y;
    expect(aboveFeet).toBeGreaterThan(PET.FLY_UP - 3);
    expect(aboveFeet).toBeLessThan(PET.FLY_UP + 3);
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

describe('following you', () => {
  beforeEach(() => {
    pet.owned = ['goldfinch', 'fox'];
  });

  it('a flyer stays put while you move about within 2 tiles of it', () => {
    choosePet('goldfinch');
    wait(1);
    const x = pet.x;
    shift(PET.FOLLOW / 2);
    wait(1);
    expect(pet.x).toBe(x);
  });

  it('a flyer catches up once you get farther than 2 tiles, stopping 2 tiles off', () => {
    choosePet('goldfinch');
    wait(1);
    shift(4 * TILE);
    wait(1);
    expect(gap()).toBeLessThan(PET.FOLLOW + 1);
    expect(gap()).toBeGreaterThan(PET.FOLLOW - 2);
  });

  it('the Fox Kit stays put while you move about within 2 tiles of it', () => {
    choosePet('fox');
    wait(1);
    const x = pet.x;
    shift(PET.FOLLOW / 2);
    wait(1);
    expect(pet.x).toBe(x);
  });

  it('the Fox Kit trots after you once you get farther than 2 tiles, stopping 2 tiles off', () => {
    choosePet('fox');
    wait(1);
    shift(4 * TILE);
    wait(1);
    expect(gap()).toBeLessThanOrEqual(PET.FOLLOW);
    expect(gap()).toBeGreaterThan(PET.FOLLOW - 2);
  });

  it('left more than 8 tiles behind, it warps to you at once', () => {
    choosePet('goldfinch');
    wait(1);
    shift(PET.WARP + TILE);
    step(1);
    expect(gap()).toBeLessThanOrEqual(PET.BACK);
  });

  it('a warp opens a blue circle where it leaves and where it lands', () => {
    choosePet('goldfinch');
    wait(1);
    game.fx = [];
    shift(PET.WARP + TILE);
    step(1);
    const warps = game.fx.filter((f) => f.type === 'petWarp');
    expect(warps.length).toBe(2);
  });

  it('the Fox Kit waits for you to land before it warps', () => {
    choosePet('fox');
    wait(1);
    shift(PET.WARP + TILE);
    player.y -= 4 * TILE;
    player.vy = -300;
    player.onGround = false;
    step(1);
    expect(gap()).toBeGreaterThan(PET.WARP);
  });
});

describe('resting', () => {
  beforeEach(() => {
    pet.owned = ['goldfinch', 'sprite', 'fox'];
  });

  /** Call a pet, let it settle by you, then let it sit idle for `seconds` more,
   *  skipping ahead to just before a minute of it. */
  function idleFor(kind: 'goldfinch' | 'sprite' | 'fox', seconds: number): void {
    choosePet(kind);
    wait(1);
    pet.still = PET.REST_AFTER - 1;
    wait(seconds);
  }

  it('a pet idle for less than a minute is not resting yet', () => {
    idleFor('fox', 0.5);
    expect(pet.motion).toBe('idle');
  });

  it('the Fox Kit rests once it has been idle for a minute', () => {
    idleFor('fox', 1.5);
    expect(pet.motion).toBe('rest');
  });

  it('a resting pet wakes as soon as it has to move', () => {
    idleFor('fox', 1.5);
    shift(4 * TILE);
    step(1);
    expect(pet.motion).toBe('trot');
  });

  it('a bird lands to rest: it stands on the ground', () => {
    idleFor('goldfinch', 2);
    const bottom = pet.y + petSize('goldfinch').h / 2;
    expect(pet.motion).toBe('rest');
    expect(bottom).toBeCloseTo(ground().y, 0);
  });

  it('a floater dozes in the air, without landing', () => {
    idleFor('sprite', 2);
    const bottom = pet.y + petSize('sprite').h / 2;
    expect(pet.motion).toBe('rest');
    expect(bottom).toBeLessThan(ground().y - 1);
  });

  it('the room is told it is resting', () => {
    idleFor('fox', 1.5);
    expect(petSample()?.m).toBe(3);
  });
});

describe('pet perks', () => {
  beforeEach(() => {
    ownUpgrades();
    pet.owned = ['goldfinch', 'sprite', 'puff'];
  });

  it('a pet without PICKUP leaves gear alone', () => {
    choosePet('goldfinch');
    toggleCustom('goldfinch', 'pickup'); // off
    gearDrops.push(lyingGear());
    wait(1);
    expect(gearDrops.length).toBe(1);
  });

  it('the Leaf Sprite fetches gear', () => {
    choosePet('sprite');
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

  it('PICKUP off, a goldfinch leaves piles and gear alone; on, it fetches them', () => {
    expect(petCustoms('goldfinch').pickup).toBe(true);
    toggleCustom('goldfinch', 'pickup'); // off
    gearDrops.push(lyingGear());
    pile(-PET.BACK, 7);
    wait(1);
    expect(gearDrops.length).toBe(1);
    expect(drops.length).toBe(1);
    toggleCustom('goldfinch', 'pickup'); // on
    wait(2);
    expect(gearDrops.length).toBe(0);
    expect(wallet.coins).toBe(7);
  });

  it('RANGE on lets it seek out a pile it isn\'t over', () => {
    pile(RANGE_RADIUS - 4, 5);
    wait(1);
    expect(wallet.coins).toBe(0);
    toggleCustom('goldfinch', 'range');
    wait(1.5);
    expect(wallet.coins).toBe(5);
    expect(drops.length).toBe(0);
  });

  it('they survive a save and load', () => {
    toggleCustom('goldfinch', 'potions');
    const snap = snapshot();
    clearPets();
    apply(snap);
    expect(petCustoms('goldfinch').potions).toBe(true);
    expect(petCustoms('goldfinch').range).toBe(false);
  });
});

describe('pet upgrades (PICKUP 10000, RANGE 8000, POTIONS 10000) cost once, then toggle free', () => {
  beforeEach(() => {
    pet.owned = ['goldfinch'];
  });

  it('you start with none', () => {
    expect(petCustoms().pickup).toBe(false);
    expect(pet.bought).toEqual([]);
  });

  it('you can\'t buy one you can\'t afford', () => {
    wallet.coins = 9999;
    expect(toggleCustom('goldfinch', 'pickup')).toBe(false);
    expect(wallet.coins).toBe(9999);
    expect(petCustoms().pickup).toBe(false);
  });

  it('buying PICKUP takes 10000 and switches it on; after that it toggles for free', () => {
    wallet.coins = 10999;
    expect(toggleCustom('goldfinch', 'pickup')).toBe(true);
    expect(wallet.coins).toBe(999);
    expect(petCustoms().pickup).toBe(true);
    toggleCustom('goldfinch', 'pickup');
    expect(petCustoms().pickup).toBe(false);
    toggleCustom('goldfinch', 'pickup');
    expect(petCustoms().pickup).toBe(true);
    expect(wallet.coins).toBe(999);
  });

  it('bought upgrades survive a save and load, and an unbought one loads off', () => {
    pet.bought = ['pickup', 'range', 'potions'];
    pet.customs.pickup = true;
    const snap = snapshot();
    clearPets();
    apply(snap);
    expect(pet.bought.length).toBe(3);
    expect(petCustoms().pickup).toBe(true);
    apply({ ...snap, petBought: undefined });
    expect(pet.bought).toEqual([]);
    expect(petCustoms().pickup).toBe(false);
  });

  it('an old save\'s COINS and ITEMS unlocks are wiped, and PICKUP is rebought', () => {
    wallet.coins = 10000;
    apply({
      ...snapshot(),
      petBought: ['coins', 'items', 'range'],
      petCustoms: { coins: true, items: true, range: true, potions: false } as never,
    });
    expect(pet.bought).toEqual(['range']);
    expect(petCustoms().pickup).toBe(false);
    expect(petCustoms().range).toBe(true);
    expect(toggleCustom('goldfinch', 'pickup')).toBe(true); // rebought for 10000
    expect(wallet.coins).toBe(0);
  });
});

describe('pet hats (2000G each, once): one hat, worn by whichever pet is out', () => {
  beforeEach(() => {
    pet.owned = ['goldfinch', 'owl'];
    choosePet('goldfinch');
  });

  it('you can\'t buy one you can\'t afford', () => {
    wallet.coins = PET_HAT_PRICE - 1;
    expect(chooseHat(1)).toBe(false);
    expect(pet.hats).toEqual([]);
    expect(pet.hat).toBe(0);
  });

  it('buying one takes its price and puts it on', () => {
    wallet.coins = PET_HAT_PRICE + 5;
    expect(chooseHat(2)).toBe(true);
    expect(wallet.coins).toBe(5);
    expect(pet.hat).toBe(2);
  });

  it('after that, it comes off and goes back on for free', () => {
    pet.hats = [2];
    pet.hat = 2;
    chooseHat(2);
    expect(pet.hat).toBe(0);
    chooseHat(2);
    expect(pet.hat).toBe(2);
    expect(wallet.coins).toBe(0);
  });

  it('a swapped-in pet keeps the hat on', () => {
    pet.hats = [1];
    pet.hat = 1;
    choosePet('owl');
    expect(pet.hat).toBe(1);
  });

  it('the room is told which hat it wears', () => {
    pet.hats = [3];
    pet.hat = 3;
    expect(petSample()?.h).toBe(3);
  });

  it('a ground pet\'s hat rides its trot', () => {
    const low = petHatSpot('fox', 0, 'trot');
    const high = petHatSpot('fox', 1, 'trot');
    expect(high[1]).toBe(low[1] - 1);
  });

  it('bought hats and the one worn survive a save and load; unknown ones are dropped', () => {
    pet.hats = [1, 4];
    pet.hat = 4;
    const snap = snapshot();
    clearPets();
    apply(snap);
    expect(pet.hats).toEqual([1, 4]);
    expect(pet.hat).toBe(4);
    apply({ ...snap, petHats: [1, 99], petHat: 99 });
    expect(pet.hats).toEqual([1]);
    expect(pet.hat).toBe(0);
  });
});

describe('pets in the save', () => {
  beforeEach(() => {
    pet.owned = ['owl', 'puff'];
    choosePet('puff');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('the license and the pet out survive a save and load', () => {
    const snap = snapshot();
    clearPets();
    apply(snap);
    expect(pet.licensed).toBe(true);
    expect(pet.kind).toBe('puff');
  });

  it('an unknown pet in a save is dropped', () => {
    apply({ ...snapshot(), petKind: 'dragon' as never });
    expect(pet.kind).toBe(null);
  });

  it('a save without a license lets no pet out, and the pets stay yours', () => {
    apply({ ...snapshot(), petLicense: undefined });
    expect(pet.kind).toBe(null);
    expect(pet.owned).toEqual(['owl', 'puff']);
  });

  it('a fresh start takes the license, but the pets stay yours', () => {
    vi.stubGlobal('localStorage', memoryStorage());
    clearSave();
    expect(pet.licensed).toBe(false);
    expect(pet.kind).toBe(null);
    expect(pet.owned).toEqual(['owl', 'puff']);
  });

  it('a pet you buy is kept on the device, apart from the save', () => {
    vi.stubGlobal('localStorage', memoryStorage());
    wallet.coins = PET_KINDS.fox.price;
    choosePet('fox');
    expect(JSON.parse(localStorage.getItem('verdant-bound:pets-owned') ?? 'null')).toEqual(['owl', 'puff', 'fox']);
  });
});

describe('pet evolution: the pet out grows through your kills, over the run', () => {
  beforeEach(() => {
    pet.owned = ['owl', 'fox'];
    choosePet('owl');
  });

  /** Kill an enemy beside you: a plain one, an elite or a boss. */
  function kill(kind: 'mob' | 'elite' | 'boss' = 'mob'): void {
    const m = dummy(player.x + 20, 1);
    if (kind === 'elite') m.elite = true;
    if (kind === 'boss') m.boss = true;
    killMob(m);
  }

  it('a plain kill earns the pet out 1 XP', () => {
    kill();
    expect(petXp('owl')).toBe(PET_XP.mob);
  });

  it('an elite earns it 5 XP', () => {
    kill('elite');
    expect(petXp('owl')).toBe(PET_XP.elite);
  });

  it('a boss earns it 25 XP', () => {
    kill('boss');
    expect(petXp('owl')).toBe(PET_XP.boss);
  });

  it('a pet sent home earns nothing, and keeps the XP it had', () => {
    pet.xp.fox = 30;
    kill();
    expect(petXp('fox')).toBe(30);
  });

  it('with no pet out, a kill earns no pet anything', () => {
    choosePet('owl'); // sent home
    kill();
    expect(petXp('owl')).toBe(0);
  });

  it('a pet starts at stage 0, needing 100 XP', () => {
    expect(petStage('owl')).toBe(0);
    expect(nextStageXp('owl')).toBe(100);
  });

  it('the stages come at 100, 200 and 400 XP', () => {
    expect(PET_STAGES).toEqual([100, 200, 400]);
  });

  it('at 200 XP it reaches stage 2 and grows into its evolved form', () => {
    pet.xp.owl = 200;
    expect(petStage('owl')).toBe(2);
    expect(petEvolved('owl')).toBe(true);
  });

  it('below 200 XP it keeps its base form', () => {
    pet.xp.owl = 199;
    expect(petEvolved('owl')).toBe(false);
  });

  it('after the last stage there is no next one', () => {
    pet.xp.owl = 400;
    expect(petStage('owl')).toBe(3);
    expect(nextStageXp('owl')).toBe(null);
  });

  it('reaching a stage says so in the feed', () => {
    pet.xp.owl = 99;
    kill();
    expect(feed.at(-1)?.text).toBe('SWIFT OWL REACHED STAGE 1');
  });

  it('the room sees the evolved form', () => {
    pet.xp.owl = 200;
    expect(petSample()?.e).toBe(1);
  });

  it('the room sees the base form before then', () => {
    expect(petSample()?.e).toBe(undefined);
  });

  it('every pet\'s XP survives a save and load', () => {
    pet.xp = { owl: 150, fox: 20 };
    const snap = snapshot();
    clearPets();
    apply(snap);
    expect(pet.xp).toEqual({ owl: 150, fox: 20 });
  });

  it('a new run starts every pet over at its base form', () => {
    pet.xp.owl = 250;
    clearPets();
    expect(petEvolved('owl')).toBe(false);
  });

  it('every pet\'s grown form is taller than its base', () => {
    const taller = PET_LIST.filter((k) => petGrid(k, 0, 'idle', true).h > petGrid(k, 0).h);
    expect(taller).toEqual(PET_LIST);
  });

  it('every pet\'s grown form is at most twice its base\'s width', () => {
    const fits = PET_LIST.filter((k) => petGrid(k, 0, 'idle', true).w <= 2 * petGrid(k, 0).w);
    expect(fits).toEqual(PET_LIST);
  });
});

describe('the pet boost: +10% attack and defense from stage 1, +20% from stage 3, while the pet is out', () => {
  beforeEach(() => {
    pet.owned = ['owl'];
    choosePet('owl');
  });
  afterEach(() => { gear.armor = null; });

  /** The HP a 100-damage hit takes off you through your armour. */
  function hitTaken(): number {
    player.hp = player.hpMax;
    player.invuln = 0;
    hurtPlayer(100, undefined, player.level, true, false); // your own level: no miss roll
    return player.hpMax - player.hp;
  }

  it('a pet below its first stage gives no boost', () => {
    expect(petBoostLevel()).toBe(0);
  });

  it('at stage 1 it is Lv 1', () => {
    pet.xp.owl = PET_STAGES[0];
    expect(petBoostLevel()).toBe(1);
  });

  it('at stage 2 it is still Lv 1 (that stage only changes the pet\'s look)', () => {
    pet.xp.owl = PET_STAGES[1];
    expect(petBoostLevel()).toBe(1);
  });

  it('at stage 3 it is Lv 2', () => {
    pet.xp.owl = PET_STAGES[2];
    expect(petBoostLevel()).toBe(2);
  });

  it('Lv 1 raises your attack by 10%', () => {
    const before = damageModifiers();
    pet.xp.owl = PET_STAGES[0];
    expect(damageModifiers() / before).toBeCloseTo(1.1);
  });

  it('Lv 2 raises your attack by 20%', () => {
    const before = damageModifiers();
    pet.xp.owl = PET_STAGES[2];
    expect(damageModifiers() / before).toBeCloseTo(1.2);
  });

  it('Lv 2 raises your armour\'s DEF by 20% against a hit', () => {
    gear.armor = gearFor('armor', 35);
    const plain = hitTaken(); // 100 less the DEF
    pet.xp.owl = PET_STAGES[2];
    expect(hitTaken()).toBe(plain - Math.round(gearDef() * 0.2));
  });

  it('sending the pet home ends the boost', () => {
    pet.xp.owl = PET_STAGES[0];
    choosePet('owl'); // home
    expect(petBoostMult()).toBe(1);
  });

  it('calling it back restores the boost', () => {
    pet.xp.owl = PET_STAGES[0];
    choosePet('owl');
    choosePet('owl');
    expect(petBoostLevel()).toBe(1);
  });

  it('a pet out of food (gone home) gives no boost', () => {
    pet.xp.owl = PET_STAGES[0];
    pet.hungry = true;
    expect(petBoostLevel()).toBe(0);
  });
});

describe('the Fox Kit walks on the ground', () => {
  beforeEach(() => {
    ownUpgrades();
    pet.owned = ['fox'];
    choosePet('fox');
    step(1);
  });

  it('stands on the ground near you', () => {
    wait(1);
    expect(pet.y).toBe(ground().y);
    expect(gap()).toBeLessThanOrEqual(PET.FOLLOW);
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
    expect(gap()).toBeLessThanOrEqual(PET.FOLLOW);
  });

  it('jumps along when you are in the air above it', () => {
    player.y -= 2 * TILE;
    player.vy = -300;
    player.onGround = false;
    step(1);
    expect(pet.motion).toBe('jump');
  });

  it('leaps forward the way it faces when you are in the air above it', () => {
    player.face = 1;
    player.y -= 2 * TILE;
    player.vy = -300;
    player.onGround = false;
    const x = pet.x;
    step(1);
    expect(pet.hop!.x1).toBe(x + PET.HOP_FWD);
  });

  it('comes back down to its own ground after jumping along', () => {
    player.y -= 2 * TILE;
    player.vy = -300;
    player.onGround = false;
    wait(0.2);
    player.y = ground().y - player.h;
    player.vy = 0;
    player.onGround = true;
    wait(1);
    expect(pet.y).toBe(ground().y);
  });

  it('jumps off a ledge instead of just dropping', () => {
    const deck = { x: player.x - 40, y: ground().y - 48, w: 80, h: 16 };
    game.floor.platforms.push(deck);
    pet.y = deck.y;
    pet.x = player.x;
    shift(4 * TILE); // off the deck's end, down on the ground
    let highest = pet.y;
    settle(() => {
      highest = Math.min(highest, pet.y);
      return pet.y === ground().y;
    }, 90);
    expect(highest).toBeLessThan(deck.y);
  });

  it('hops up to you on a higher platform', () => {
    const deck = { x: player.x - 40, y: ground().y - 48, w: 80, h: 16 };
    game.floor.platforms.push(deck);
    player.y = deck.y - player.h;
    wait(1);
    expect(pet.y).toBe(deck.y);
    expect(gap()).toBeLessThanOrEqual(PET.FOLLOW);
  });

  it('shows its leap frame while in the air', () => {
    const deck = { x: player.x - 40, y: ground().y - 48, w: 80, h: 16 };
    game.floor.platforms.push(deck);
    player.y = deck.y - player.h;
    step(1);
    expect(petSample()?.m).toBe(2);
  });
});

describe('the White Snail glides on the ground', () => {
  beforeEach(() => {
    ownUpgrades();
    pet.owned = ['snail'];
    choosePet('snail');
    step(1);
  });

  it('is a ground pet', () => {
    expect(isGround('snail')).toBe(true);
  });

  it('stands on the ground near you', () => {
    wait(1);
    expect(pet.y).toBe(ground().y);
  });

  it('crawls: its glide animates slower than the fox\'s trot', () => {
    expect(petWalkFps('snail')).toBeLessThan(petWalkFps('fox'));
  });

  it('is sold at the same price as the other pets', () => {
    expect(PET_KINDS.snail.price).toBe(PET_KINDS.fox.price);
  });
});

describe('pet food (200G each): out of town, the pet eats one a minute', () => {
  beforeEach(() => {
    pet.fed = 0; // hungry: nothing eaten yet
    pet.owned = ['goldfinch'];
    choosePet('goldfinch');
    feed.length = 0;
  });

  /** The text of the newest line in the message feed. */
  const lastLine = (): string | undefined => feed.at(-1)?.text;

  it('buying one takes 200G and puts it in your bag', () => {
    wallet.coins = FOOD_PRICE + 5;
    expect(buyFood()).toBe(true);
    expect(wallet.coins).toBe(5);
    expect(foodCount()).toBe(1);
  });

  it('you can\'t buy one you can\'t afford', () => {
    wallet.coins = FOOD_PRICE - 1;
    expect(buyFood()).toBe(false);
    expect(foodCount()).toBe(0);
  });

  it('the keeper\'s food row trades through the how-many dialog (#1710)', () => {
    /** One key press delivered to the keeper's window, the way a frame does. */
    const keeperKey = (k: string): void => {
      setKey(k, true);
      petShopInput(0);
      setKey(k, false);
      clearPressed();
    };
    wallet.coins = 1000;
    petShop.open = true;
    petShop.sel = petShopRows().findIndex((r) => r.type === 'food');
    keeperKey('z');
    expect(petShop.qtyOpen).toBe(true);
    keeperKey('up');
    expect(petShop.qty).toBe(2);
    keeperKey('z');
    expect(petShop.qtyOpen).toBe(false);
    expect(foodCount()).toBe(2);
    expect(wallet.coins).toBe(1000 - 2 * FOOD_PRICE);
    petShop.open = false;
  });

  it('it eats one food straight away, and the next a minute later', () => {
    addFood(3);
    step(1);
    expect(foodCount()).toBe(2);
    wait(FOOD_SECS - 1);
    expect(foodCount()).toBe(2);
    wait(2);
    expect(foodCount()).toBe(1);
  });

  it('the feed says when it eats', () => {
    addFood(2);
    step(1);
    expect(lastLine()).toBe('GOLDFINCH ATE A PET FOOD (1 LEFT)');
  });

  it('with no food, it stops following you', () => {
    step(1);
    expect(petOut()).toBe(false);
  });

  it('with no food, the room is told nothing', () => {
    step(1);
    expect(petSample()).toBeUndefined();
  });

  it('the feed says once that it ran out', () => {
    wait(1);
    expect(lastLine()).toBe('GOLDFINCH IS OUT OF FOOD AND WENT HOME');
    expect(feed.length).toBe(1);
  });

  it('food in your bag brings it back out', () => {
    step(1);
    addFood(1);
    step(1);
    expect(petOut()).toBe(true);
  });

  it('in town it eats nothing', () => {
    gotoPlace({ town: 'mossgate' });
    addFood(1);
    wait(1);
    expect(foodCount()).toBe(1);
  });

  it('in town it comes along even with no food', () => {
    gotoPlace({ town: 'mossgate' });
    wait(1);
    expect(petOut()).toBe(true);
  });

  it('the shop buys it back for half: 100G', () => {
    expect(itemSellPrice({ what: 'food', count: 1 })).toBe(100);
  });

  it('the food you carry, and how long the last one lasts, survive a save and load', () => {
    addFood(3);
    pet.fed = 30;
    const snap = snapshot();
    inventory.length = 0;
    clearPets();
    apply(snap);
    expect(foodCount()).toBe(3);
    expect(pet.fed).toBe(30);
  });
});

describe('the keeper describes the pickup upgrades', () => {
  const desc = (key: string): string | undefined => PET_CUSTOMS.find((c) => c.key === key)?.desc;

  it('PICKUP grabs what it passes over', () => {
    expect(desc('pickup')).toBe('GRAB COINS AND ITEMS IT PASSES OVER');
  });

  it('RANGE seeks out loot near you', () => {
    expect(desc('range')).toBe('SEEK OUT LOOT WITHIN 4 TILES OF YOU');
  });
});

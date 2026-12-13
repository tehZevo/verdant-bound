import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { arena, ground, release, step, tap } from './helpers';
import { CHEST } from '../src/config';
import { chest, rollChest } from '../src/chests';
import { gearDrops, takeGear } from '../src/gear';
import { clearInventory, scrollCount } from '../src/inventory';
import { game, gotoPlace, player } from '../src/state';
import { START } from '../src/world';

/** Give the test floor one platform group whose only spot is on the ground at x. */
function oneSpot(x: number): void {
  const y = ground().y;
  game.floor.spawns = [{ x, y, types: [], spots: [{ x, y }], block: 1 }];
}

/** Every roll comes up `r`. */
const rollsAre = (r: number): void => { vi.spyOn(Math, 'random').mockReturnValue(r); };

/** Stand on the chest's spot. */
function standAtChest(): void {
  player.x = chest!.x;
  player.y = chest!.y - player.h;
  player.vy = 0;
  player.onGround = true;
  player.climb = null;
}

describe('treasure chests', () => {
  beforeEach(() => {
    release();
    arena(5);
    step(1); // the loot on the floor settles onto the new floor
    clearInventory();
    gearDrops.length = 0;
    game.time += CHEST.COOLDOWN; // every floor's cooldown has run out
    oneSpot(200);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it('a lucky visit puts a chest on a platform spot', () => {
    rollsAre(0);
    rollChest();
    expect(chest?.x).toBe(200);
  });

  it('an unlucky visit finds none', () => {
    rollsAre(0.99);
    rollChest();
    expect(chest).toBeNull();
  });

  it('a town never holds one', () => {
    gotoPlace(START);
    rollsAre(0);
    rollChest();
    expect(chest).toBeNull();
  });

  it('a floor holds no second chest until its cooldown runs out', () => {
    rollsAre(0);
    rollChest();
    rollChest();
    expect(chest).toBeNull();
    game.time += CHEST.COOLDOWN;
    rollChest();
    expect(chest).not.toBeNull();
  });

  it('Up beside it opens it and spills its pile as ground drops', () => {
    rollsAre(0); // the smallest pile, all gear
    rollChest();
    standAtChest();
    tap('up');
    expect(chest?.open).toBe(true);
    expect(gearDrops.length).toBe(CHEST.PILE[0]);
    expect(gearDrops[0].item.what).toBe('gear');
  });

  it('the biggest pile is all scrolls when the floor has no misc', () => {
    rollsAre(0);
    rollChest();
    vi.restoreAllMocks();
    rollsAre(0.99);
    standAtChest();
    tap('up');
    expect(gearDrops.length).toBe(CHEST.PILE[1]);
    expect(gearDrops[0].item.what).toBe('scroll');
  });

  it('a scroll on the floor goes into the bag', () => {
    gearDrops.push({ item: { what: 'scroll', line: 'attack', tier: '60', count: 1 }, x: player.x, y: player.y + player.h, vy: 0, landed: true, t: 10 });
    takeGear(gearDrops[0]);
    expect(scrollCount('attack', '60')).toBe(1);
  });
});

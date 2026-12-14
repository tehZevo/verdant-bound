import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStorage, release, tap } from './helpers';
import { game, gotoPlace, player } from '../src/state';
import { wallet } from '../src/economy';
import { nextPlace, placeKey, placeWithFloor } from '../src/world';
import { clearSave, load, save } from '../src/save';
import { WARP_FEE, closeWarp, warpRows, warpScroll, warpUi } from '../src/warp';
import { confirmUi } from '../src/confirm';
import { portalTint } from '../src/drawworld';
import type { Portal } from '../src/types';

/** A full town to stand on a warp pedestal in: a rest keeps none — Driftwood excepted (#1640, #1763). */
const SALTWICK = { town: 'saltwick' };
const here = (): string => placeKey(game.floor.place);

/** Stand on a portal, ready for the `Up` press. */
function standOn(p: Portal): void {
  player.x = p.x;
  player.y = p.y - player.h;
  player.vx = 0;
  player.vy = 0;
  player.onGround = true;
  player.climb = null;
}

/** Stand on the town's warp pedestal (the one portal that lists the towns). */
function atThePedestal(): void { standOn(game.floor.portals.find((q) => q.warp)!); }

/** Stand on the town's way up (one per path out of town). */
function atTheSummit(): void { standOn(game.floor.portals.find((q) => !q.down && !q.warp)!); }

describe('the warp pedestal', () => {
  beforeEach(() => {
    release();
    closeWarp();
    gotoPlace(SALTWICK);
    game.visited = ['driftwood', 'mossgate', 'saltwick'];
  });

  it('reaching a town puts it on the list for the rest of the run', () => {
    expect(game.visited).toContain('driftwood');
    gotoPlace({ town: 'mossgate' });
    expect(game.visited).toContain('mossgate');
    expect(game.visited.length).toBe(3); // a repeat visit doesn't list it twice
  });

  it('the pedestal lists every town you have reached, for the fee', () => {
    atThePedestal();
    tap('up');
    expect(warpUi.open).toBe(true);
    // the town you're standing in isn't on offer
    expect(warpRows().map((r) => r.label)).toEqual(['Driftwood Rest', 'Mossgate Village']);
    expect(warpRows()[0].to).toEqual({ town: 'driftwood' });
    expect(warpRows()[0].price).toBe(WARP_FEE);
  });

  it('a pedestal with nowhere to warp to is sealed: greyed out and Up does nothing', () => {
    game.visited = ['saltwick']; // no town but this one reached: nowhere to warp to
    expect(portalTint(game.floor.portals.find((q) => q.warp)!)).toBe('grayscale(1) brightness(0.55)');
    atThePedestal();
    tap('up');
    expect(warpUi.open).toBe(false);
  });

  it('a rest\'s pedestal (Driftwood, #1763) is sealed at run start and opens once another town is reached', () => {
    gotoPlace({ town: 'driftwood' });
    const ped = game.floor.portals.find((q) => q.warp)!;
    expect(ped.y).toBe(game.floor.arrive![0].y); // it stands on the dais, where a full town's warp stands
    game.visited = ['driftwood']; // the run has reached nowhere else
    expect(portalTint(ped)).toBe('grayscale(1) brightness(0.55)'); // sealed: nowhere to warp to
    standOn(ped);
    tap('up');
    expect(warpUi.open).toBe(false);
    gotoPlace(SALTWICK); // reach another town...
    gotoPlace({ town: 'driftwood' });
    expect(portalTint(game.floor.portals.find((q) => q.warp)!)).toBe('none'); // ...and it lights up
    atThePedestal();
    tap('up');
    expect(warpUi.open).toBe(true);
    expect(warpRows().map((r) => r.to)).toEqual([{ town: 'saltwick' }]);
  });

  it('Z on a town pays the fee and warps you there', () => {
    atThePedestal();
    tap('up');
    wallet.coins = 800;
    tap('z'); // Driftwood Rest, the first town on the list
    expect(here()).toBe('driftwood');
    expect(wallet.coins).toBe(800 - WARP_FEE);
    expect(warpUi.open).toBe(false);
  });

  it('the way up costs nothing, and shows no list', () => {
    atTheSummit();
    tap('up');
    expect(warpUi.open).toBe(false);
    expect(here()).toBe('woods-1');
  });

  it('a town you can\'t afford says so and stays on the list', () => {
    atThePedestal();
    tap('up');
    wallet.coins = WARP_FEE - 1;
    tap('z');
    expect(warpUi.open).toBe(true);
    expect(warpUi.note).toBe(`NEED ${WARP_FEE}G`);
    expect(here()).toBe('saltwick');
    expect(wallet.coins).toBe(WARP_FEE - 1);
  });

  it('the list scrolls to keep the picked town in view', () => {
    game.visited = ['saltwick', 'driftwood', 'fernwick', 'mossgate', 'sporehollow', 'glimmerdeep', 'banneret'];
    atThePedestal();
    tap('up');
    expect(warpRows().length).toBe(6); // six towns, minus the one you're in
    for (let i = 0; i < 5; i++) tap('down');
    expect(warpUi.sel).toBe(5);
    expect(warpRows()[warpUi.sel].label).toBe('Banneret Keep');
    // the window shows eight rows, so the picked one sits at the bottom of them
    expect(warpRows().length - warpScroll()).toBeLessThanOrEqual(8);
  });

  it('the visited towns are saved with the run', () => {
    vi.stubGlobal('localStorage', memoryStorage());
    wallet.coins = 1234;
    save();
    game.visited = [];
    wallet.coins = 0;
    load();
    expect(game.visited).toEqual(['driftwood', 'mossgate', 'saltwick']);
    expect(wallet.coins).toBe(1234);
    clearSave();
    vi.unstubAllGlobals();
  });
});

describe('a path floor\'s portals', () => {
  beforeEach(() => {
    release();
    closeWarp();
    gotoPlace({ path: 'woods', floor: 1 });
  });

  it('the way up warps on Up, with no destination list', () => {
    standOn(game.floor.portals.find((q) => !q.down)!);
    tap('up');
    expect(warpUi.open).toBe(false);
    expect(confirmUi.open).toBe(false);
    expect(here()).toBe('woods-2');
  });

  it('the way back asks first, then goes to the town below', () => {
    const back = game.floor.portals.find((q) => q.down)!;
    standOn(back);
    tap('up');
    expect(warpUi.open).toBe(false);
    expect(confirmUi.open).toBe(true);
    expect(confirmUi.title).toBe(`Return to ${back.label}?`);
    tap('z');
    expect(here()).toBe('saltwick');
  });
});

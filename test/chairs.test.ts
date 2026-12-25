import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { arena, step, tap } from './helpers';
import { P } from '../src/config';
import { setKey } from '../src/input';
import { wallet } from '../src/economy';
import { hurtPlayer } from '../src/boss';
import { benchAt, buyChair, chair, CHAIR_KINDS, CHAIR_LIST, clearChair } from '../src/chairs';
import { hasChairs } from '../src/townfloor';
import type { Decor } from '../src/types';
import { localPose } from '../src/net';
import { apply, snapshot } from '../src/save';
import { game, gotoPlace, player } from '../src/state';
import { TOWNS } from '../src/world';

/** Run the game for `seconds`. */
function wait(seconds: number): void {
  step(Math.round(seconds / P.STEP));
}

beforeEach(() => {
  arena();
  clearChair();
  wallet.coins = 0;
});
afterEach(() => {
  vi.restoreAllMocks();
  setKey('right', false);
  clearChair();
});

describe('the chair merchant', () => {
  it('keeps shop in about a third of the towns', () => {
    // a castle town counts if any of its wards has him
    const climb = TOWNS.filter((t) => !t.gate); // not the event town (#1580)
    const withMerchant = climb.filter((t) => [undefined, ...(t.wards ?? []).map((w) => w.id)].some((ward) => {
      gotoPlace(ward ? { town: t.id, ward } : { town: t.id });
      return (game.floor.npcs ?? []).some((n) => n.kind === 'chairs');
    }));
    expect(withMerchant.length).toBeGreaterThanOrEqual(Math.floor(climb.length / 4));
    expect(withMerchant.length).toBeLessThanOrEqual(Math.ceil(climb.length / 3));
  });

  it('the Porcelain Throne tops the list, the dearest chair', () => {
    expect(CHAIR_LIST[CHAIR_LIST.length - 1]).toBe('porcelain');
    expect(CHAIR_KINDS.porcelain.price).toBe(50000);
  });

  it('you can\'t buy a chair without the coins', () => {
    wallet.coins = CHAIR_KINDS.stool.price - 1;
    expect(buyChair('stool')).toBe(false);
    expect(chair.kind).toBe(null);
  });

  it('buying a chair takes its price and keeps it for the run', () => {
    wallet.coins = CHAIR_KINDS.stool.price + CHAIR_KINDS.throne.price;
    buyChair('stool');
    buyChair('throne');
    expect(chair.kind).toBe('throne');
    expect(chair.owned).toEqual(['stool', 'throne']);
    expect(wallet.coins).toBe(0);
  });

  it('a chair you own is free to carry again', () => {
    wallet.coins = CHAIR_KINDS.stool.price + CHAIR_KINDS.throne.price;
    buyChair('stool');
    buyChair('throne');
    expect(buyChair('stool')).toBe(true);
    expect(chair.kind).toBe('stool');
    expect(wallet.coins).toBe(0);
    expect(chair.owned).toEqual(['stool', 'throne']);
  });

  it('you can\'t buy the chair you already carry', () => {
    chair.kind = 'stool';
    wallet.coins = 9999;
    expect(buyChair('stool')).toBe(false);
    expect(wallet.coins).toBe(9999);
  });

  it('the chairs you own survive a save and load', () => {
    chair.owned.push('stool', 'armchair');
    chair.kind = 'armchair';
    const snap = snapshot();
    clearChair();
    apply(snap);
    expect(chair.owned).toEqual(['stool', 'armchair']);
    expect(chair.kind).toBe('armchair');
  });

  it('a save from before the collection loads its one chair as a set of one', () => {
    apply({ ...snapshot(), chairs: undefined, chair: 'wooden' });
    expect(chair.owned).toEqual(['wooden']);
    expect(chair.kind).toBe('wooden');
  });
});

describe('sitting', () => {
  beforeEach(() => {
    chair.kind = 'stool';
  });

  it('F sits you on your chair, and F again stands you up', () => {
    tap('f');
    expect(localPose()).toBe('sit');
    tap('f');
    expect(chair.sitting).toBe(false);
  });

  it('you can\'t sit without a chair', () => {
    chair.kind = null;
    tap('f');
    expect(chair.sitting).toBe(false);
  });

  it('seated, you restore 5% of max HP and MP in 1s ticks: nothing before the first, then one', () => {
    player.hp = Math.round(player.hpMax / 2);
    player.mp = Math.round(player.mpMax / 2);
    const hp = player.hp, mp = player.mp;
    tap('f');
    wait(0.9); // 27 steps at 1/30s: short of the 1s tick, nothing restored
    expect(player.hp).toBe(hp);
    expect(player.mp).toBe(mp);
    wait(0.2); // ...and by 1.1s, exactly one 5% tick has landed
    expect(player.hp).toBeCloseTo(hp + player.hpMax * 0.05, 0);
    expect(player.mp).toBeCloseTo(mp + player.mpMax * 0.05, 0);
  });

  it('you can\'t sit down in combat', () => {
    player.combatT = 1;
    tap('f');
    expect(chair.sitting).toBe(false);
  });

  it('moving stands you up', () => {
    tap('f');
    setKey('right', true);
    step(1);
    expect(chair.sitting).toBe(false);
  });

  it('taking damage stands you up', () => {
    tap('f');
    player.invuln = 0;
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // the hit lands
    hurtPlayer(5);
    step(1);
    expect(chair.sitting).toBe(false);
  });
});

describe('town benches', () => {
  /** Go to the start town and stand at its bench, owning no chair. */
  function atBench(): Decor {
    gotoPlace({ town: TOWNS[0].id });
    const bench = game.floor.decor!.find((d) => d.kind === 'bench')!;
    player.x = bench.x + 6;
    player.y = bench.y - player.h;
    player.vx = 0;
    player.vy = 0;
    player.combatT = 0;
    step(1);
    return bench;
  }

  it('every town without a chair merchant has a bench', () => {
    const benchless = TOWNS.filter((t) => {
      gotoPlace({ town: t.id });
      return !hasChairs(t.id) && !(game.floor.decor ?? []).some((d) => d.kind === 'bench');
    });
    expect(benchless).toEqual([]);
  });

  it('F at a bench sits you down without a chair', () => {
    atBench();
    tap('f');
    expect(chair.sitting).toBe(true);
  });

  it('sitting on a bench puts you in its middle', () => {
    const bench = atBench();
    tap('f');
    expect(player.x).toBe(bench.x);
  });

  it('you can\'t sit away from a bench without a chair', () => {
    const bench = atBench();
    player.x = bench.x + 40;
    step(1);
    tap('f');
    expect(chair.sitting).toBe(false);
  });

  it('a bench restores 5% of max HP in 1s ticks, like a chair', () => {
    atBench();
    player.hp = Math.round(player.hpMax / 2);
    const hp = player.hp;
    tap('f');
    wait(1.1); // past the first 1s tick, but short of a second
    expect(player.hp).toBeCloseTo(hp + player.hpMax * 0.05, 0);
  });

  it('a bench is found from its middle', () => {
    const bench = atBench();
    expect(benchAt(bench.x, bench.y)).toBe(bench);
  });

  it('no bench is found off the ground it stands on', () => {
    const bench = atBench();
    expect(benchAt(bench.x, bench.y - 20)).toBe(undefined);
  });
});

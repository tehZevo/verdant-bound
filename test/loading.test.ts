import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadGroup } from '../src/loading';

// The loading screen shows how far the boot has got (see src/loading.ts).
describe('the loading screen', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** Let the queued promise callbacks run. */
  const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

  it('counts the groups it waits on, and not the optional music', async () => {
    const progress = vi.fn(), done = vi.fn();
    vi.stubGlobal('window', { bootProgress: progress, bootDone: done });
    let settle!: () => void;

    loadGroup('tiles', [new Promise<void>((ok) => { settle = ok; })]);
    loadGroup('music', [new Promise<void>(() => undefined)], true); // decodes in the background

    expect(progress).toHaveBeenLastCalledWith('Loading tiles...', 0);
    settle();
    await flush();

    // the music is still decoding, but the screen only waits on the tiles
    expect(done).toHaveBeenCalled();
  });

  it('keeps the canvas for the loading screen until every group is in', async () => {
    vi.stubGlobal('window', {});
    vi.resetModules();
    const loading = await import('../src/loading');
    let settle!: () => void;

    loading.loadGroup('tiles', [new Promise<void>((ok) => { settle = ok; })]);
    expect(loading.isBooted()).toBe(false);

    settle();
    await flush();
    expect(loading.isBooted()).toBe(true);
  });

  it('swallows canvas clicks until the boot is done (#1724)', async () => {
    // the game's modules listen on the window as they load; the boot screen
    // needs no other window surface
    vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {} });
    vi.resetModules();
    const loading = await import('../src/loading');
    const { bindMenuClicks } = await import('../src/pausemenu');
    const { potionSlot } = await import('../src/economydraw');
    const { addPotion } = await import('../src/inventory');
    const { player } = await import('../src/state');
    const { settings } = await import('../src/settings');
    settings.sound = 0; // no audio device behind the stub window

    // A fake canvas that records the game's one pointer handler; its rect
    // matches the view, so a click's coordinates land in view space unchanged.
    let tap!: (e: { clientX: number; clientY: number }) => void;
    bindMenuClicks({
      addEventListener: (_ev: string, fn: (e: { clientX: number; clientY: number }) => void) => { tap = fn; },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
    } as unknown as HTMLCanvasElement);

    addPotion('hp', 1, 'tiny');
    player.hpMax = 1000;
    player.hp = 500;
    const slot = potionSlot('hp');
    const click = (): void => tap({ clientX: slot.x + 1, clientY: slot.y + 1 });

    let settle!: () => void;
    loading.loadGroup('tiles', [new Promise<void>((ok) => { settle = ok; })]);
    expect(loading.isBooted()).toBe(false);

    click(); // the loading screen is still up: the click must not drink
    expect(player.hp).toBe(500);

    settle();
    await flush();
    expect(loading.isBooted()).toBe(true);

    click(); // the same click now reaches the game and drinks
    expect(player.hp).toBe(600);
  });
});

// Runs before every test file (see vitest.config.ts). Installs the seeded
// Math.random (./seed.ts) and rewinds it before each test, so a test never
// depends on which tests ran before it.
import { beforeEach } from 'vitest';
import { resetSeed } from './seed';
import { resetTestBudget } from './budget';
import { xmas } from '../src/event';

// The tests run in plain node, so the drawing modules' module-level
// document.createElement('canvas') needs somewhere to land. runtime.ts picks
// its headless canvas off the same global, so keep getElementById there too.
if (typeof globalThis.document === 'undefined') {
  // A no-op 2d context: drawing functions run headless, and tests that watch
  // draws replace the methods they observe (see net.test.ts).
  const ctx = (): Record<string, unknown> => {
    const noop = (): void => {};
    return {
      fillRect: noop, strokeRect: noop, clearRect: noop, drawImage: noop,
      save: noop, restore: noop, translate: noop, scale: noop, setTransform: noop,
      beginPath: noop, rect: noop, clip: noop,
      createLinearGradient: () => ({ addColorStop: noop }),
      getTransform: () => ({}),
    };
  };
  const canvas = () => ({ width: 0, height: 0, getContext: ctx });
  globalThis.document = {
    createElement: (tag: string) => (tag === 'canvas' ? canvas() : {}),
    getElementById: () => canvas(),
  } as never;
}

beforeEach(() => { xmas.force = false; }); // the Christmas event off unless a test turns it on (#1580)
beforeEach(() => {
  resetSeed();
  resetTestBudget();
});

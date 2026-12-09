// Runs before every test file (see vitest.config.ts). Installs the seeded
// Math.random (./seed.ts) and rewinds it before each test, so a test never
// depends on which tests ran before it.
import { beforeEach } from 'vitest';
import { resetSeed } from './seed';
import { resetTestBudget } from './budget';

// The tests run in plain node, so the drawing modules' module-level
// document.createElement('canvas') needs somewhere to land. runtime.ts picks
// its headless canvas off the same global, so keep getElementById there too.
if (typeof globalThis.document === 'undefined') {
  const canvas = () => ({ width: 0, height: 0, getContext: () => ({}) });
  globalThis.document = {
    createElement: (tag: string) => (tag === 'canvas' ? canvas() : {}),
    getElementById: () => canvas(),
  } as never;
}

beforeEach(() => {
  resetSeed();
  resetTestBudget();
});

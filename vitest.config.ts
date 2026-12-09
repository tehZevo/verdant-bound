import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
// @ts-expect-error: a plain .mjs script, shared with the esbuild build (no types)
import { MODULE, moduleSource } from './scripts/pngglob.mjs';
// @ts-expect-error: a plain .mjs script, shared with the esbuild build (no types)
import { APP_VERSION } from './scripts/version.mjs';

// The game is bundled with esbuild's dataurl loader for .png and .opus: importing
// one gives you its contents as a data URL string. This does the same in tests.
const pngAsDataUrl = {
  name: 'png-as-data-url',
  enforce: 'pre' as const,
  load(id: string): string | null {
    const type = id.endsWith('.png') ? 'image/png' : id.endsWith('.opus') ? 'audio/ogg' : null;
    if (!type) return null;
    const url = `data:${type};base64,` + readFileSync(id).toString('base64');
    return `export default ${JSON.stringify(url)};`;
  },
};

// `import urls from 'sprite-urls'`: every PNG under assets/ by path (see scripts/pngglob.mjs).
const pngGlob = {
  name: 'png-glob',
  resolveId: (id: string): string | null => (id === MODULE ? '\0' + MODULE : null),
  load: (id: string): string | null => (id === '\0' + MODULE ? moduleSource() : null),
};

export default defineConfig({
  plugins: [pngAsDataUrl, pngGlob],
  // the same define the esbuild build makes (see scripts/esbuild.mjs)
  define: { __APP_VERSION__: JSON.stringify(APP_VERSION) },
  test: {
    include: ['test/**/*.test.ts'],
    setupFiles: ['test/setup.ts'],
    // no single test may hold the suite longer than this: one that spins past
    // it fails on a timeout instead of stalling the whole run
    testTimeout: 10_000,
  },
});

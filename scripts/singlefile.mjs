/* ============================================================
   SINGLE FILE
   Bundle the game into one HTML file: the page markup with the
   loading screen (dist/boot.js) and the game (dist/bundle.js)
   inlined, and the page font baked in as base64, so the result
   makes no external requests and runs from file:// — a
   double-clickable release. Run after `npm run build`
   (`npm run build:single`); it writes dist/verdant-bound.html.
   The bundle in an inline <script> is type="text/plain" and the
   loading screen runs it; boot.ts picks it up by id.
   ============================================================ */
import { readFileSync, writeFileSync } from 'node:fs';

const page = readFileSync('index.html', 'utf8');
const boot = readFileSync('dist/boot.js', 'utf8');
const bundle = readFileSync('dist/bundle.js', 'utf8');
const font = readFileSync('assets/silkscreen-latin.woff2').toString('base64');

/* A `</script` inside the JS would end the inline tag early; `<\/script`
   means the same thing inside strings, regexes, templates and comments. */
const inline = (js) => js.replace(/<\/script/gi, '<\\/script');

const fontFace = `<style>@font-face{font-family:'Silkscreen';font-style:normal;font-weight:400;font-display:swap;src:url(data:font/woff2;base64,${font}) format('woff2')}</style>`;

// The game, for the loading screen to run. It goes *before* the screen: the
// screen runs while the page parses, so the bundle tag must already be in
// the document when it looks for it.
const bundleTag = `<script id="bundle-src" type="text/plain">\n${inline(bundle)}\n</script>`;

let out = page
  // the Google Fonts links, replaced by the font inlined above
  .replace(/<link rel="preconnect"[^>]*>\s*\n\s*<link href="https:\/\/fonts\.googleapis\.com[^>]*>/, () => fontFace)
  // the loader (which appends dist/boot.js), replaced by the game and the screen itself.
  // A function, not a string: the minified bundle carries $& and $' sequences that
  // String.replace would expand as replacement patterns.
  .replace(/<script>\s*\/\/ The loading screen[\s\S]*?<\/script>/, () => `${bundleTag}\n<script>\n${inline(boot)}\n</script>`)
  // live-reload polling is a dev-site feature; there is no bundle to poll
  .replace(/\s*<script>\s*\/\/ Live-reload[\s\S]*?<\/script>/, () => '');

for (const [what, re] of [['the font links', /fonts\.googleapis\.com/], ['the loader', /dist\/boot\.js/], ['the bundle', /id="bundle-src"/]]) {
  const hits = out.match(new RegExp(re.source, 'g')) || [];
  if (what === 'the bundle' ? hits.length !== 1 : hits.length !== 0) {
    console.error(`singlefile: unexpected ${what} in the output — index.html or the build changed shape`);
    process.exit(1);
  }
}

writeFileSync('dist/verdant-bound.html', out);
const kb = (n) => (n / 1024).toFixed(0) + ' KB';
console.log(`dist/verdant-bound.html written (${kb(out.length)}: boot ${kb(boot.length)}, bundle ${kb(bundle.length)}, font ${kb(font.length)})`);
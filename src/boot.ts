/* ============================================================
   BOOT
   The loading screen, drawn on the game's own canvas in the game's
   pixel font: built to dist/boot.js, apart from the game, since it shows
   while the game's bundle downloads. That download fills the first half
   of the bar; the bundle then reports its own asset groups (sprites,
   tiles...) through window.bootProgress for the rest (see loading.ts),
   and window.bootDone hands the canvas over to the game.
   ============================================================ */
// storage.ts moves the renamed keys' values (#858), before storedSmoothing()
// reads the settings key below
import './storage';
import { outlinedText, text } from './font';
import { applySmoothing, ctx, present } from './canvas';
import { BASE_H, BASE_W, storedSmoothing } from './viewsize';

/** The share of the bar the bundle's download fills. */
const DOWNLOAD = 0.5;
/** The bar, in logical pixels: its size inside a 1px border. */
const BAR_W = 120, BAR_H = 8;
/** The bar's fill: stripes, STRIPE px of teal then a px of the darker teal. */
const STRIPE = 3;
const BG = '#0a1322', LINE = '#2b3a55', WELL = '#050a14', TEAL = '#4fd8c4', TEAL_DARK = '#3fb8a6';
const GREEN = '#7ac04a', TXT = '#dbe6f5';

// The game's own surface (canvas.ts), sized for the saved smoothing level: the
// page's 240×180 canvas, and for LOW an offscreen 240×180 blitted 2x onto it.
applySmoothing(storedSmoothing());

/** What the screen shows: the label's lines and how full the bar is (0..1). */
let lines = ['Loading game...'];
let frac = 0;
/** Painting until the game takes the canvas over. */
let painting = true;

function show(label: string | string[], f: number): void {
  lines = Array.isArray(label) ? label : [label];
  frac = Math.max(0, Math.min(1, f));
}

/** One frame of the loading screen: the title, the label, the bar. (Redrawn
 *  every frame, so the text appears as soon as the font has decoded.) */
function paint(): void {
  if (!painting) return;
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, BASE_W, BASE_H);
  const cx = BASE_W / 2, top = Math.round(BASE_H / 2) - 26;
  outlinedText(ctx, 'VERDANT BOUND', cx, top, 2, GREEN);
  lines.forEach((l, i) => text(ctx, l, cx, top + 22 + i * 9, 1, TXT, 'center'));
  const x = Math.round(cx - BAR_W / 2), y = top + 24 + lines.length * 9;
  ctx.fillStyle = LINE;
  ctx.fillRect(x - 1, y - 1, BAR_W + 2, BAR_H + 2);
  ctx.fillStyle = WELL;
  ctx.fillRect(x, y, BAR_W, BAR_H);
  const fill = Math.round(BAR_W * frac);
  for (let i = 0; i < fill; i++) {
    ctx.fillStyle = i % (STRIPE + 1) === STRIPE ? TEAL_DARK : TEAL;
    ctx.fillRect(x + i, y, 1, BAR_H);
  }
  // the build's version, bottom-right at the title screen's spot, fully on
  // the frame (baked in from package.json)
  text(ctx, `v${__APP_VERSION__}`, BASE_W - 2, BASE_H - 11, 1, LINE, 'right');
  present(); // LOW: the 240×180 frame goes to the screen at 2x
  requestAnimationFrame(paint);
}

window.bootProgress = (label, f) => show(label, DOWNLOAD + (1 - DOWNLOAD) * f);
window.bootDone = () => { painting = false; };

/** The bundle's text, filling the download's share of the bar as it arrives. */
async function download(url: string): Promise<string> {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(String(r.status));
  const total = Number(r.headers.get('Content-Length')) || 0;
  if (!r.body || !total) return r.text();
  const reader = r.body.getReader(), parts: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    show('Loading game...', DOWNLOAD * got / total);
  }
  return new TextDecoder().decode(await new Blob(parts as BlobPart[]).arrayBuffer());
}

/** Run the bundle from a blob, its source map pointed back at the real file. */
function run(code: string): void {
  const map = new URL('dist/bundle.js.map', location.href).href;
  const s = document.createElement('script');
  s.src = URL.createObjectURL(new Blob([code.replace(/\/\/# sourceMappingURL=\S+\s*$/, '//# sourceMappingURL=' + map)], { type: 'text/javascript' }));
  document.body.appendChild(s);
}

paint();
// The single-file build (scripts/singlefile.mjs) inlines the bundle in the
// page as a text/plain script: there is no download to fill the bar with, so
// it animates its share instead, then runs the bundle. The split build keeps
// a cache-busting timestamp, so each reload gets the latest build.
const inlined = document.getElementById('bundle-src');
if (inlined) {
  const t0 = performance.now();
  const fill = (): void => {
    const f = Math.min(1, (performance.now() - t0) / 400);
    show('Loading game...', DOWNLOAD * f);
    if (f < 1) requestAnimationFrame(fill);
    else run(inlined.textContent ?? '');
  };
  requestAnimationFrame(fill);
} else {
  download('dist/bundle.js?t=' + Date.now()).then(run, () => show(['Could not load the game.', 'Refresh to try again.'], 0));
}

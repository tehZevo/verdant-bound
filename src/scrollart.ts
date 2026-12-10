import { fillRect, newGrid, type Grid } from './grid';
import type { ScrollLine, ScrollTier } from './types';

/* ============================================================
   SCROLL ART (#821)
   Every scroll is one shape: a sheet between two rolls, a diamond rune
   on the sheet and knobs on the rolls' ends. The rune and knobs wear the
   scroll's line colour; the parchment wears its tier - pale blue at 100%,
   orange at 60%, cream at 10%, and slate and violet for the dark tiers.
   The tiers are neutral or soft so no line colour vanishes on any sheet.
   Bare 10x10 glyphs, like every item icon (#1316).
   Baked to PNG with the rest of the scenery (artsheets.ts: scroll/<line>/<tier>).
     o outline   h parchment highlight   p parchment   P parchment shade
     q roll end  Q roll end shade        c line colour C line colour shade
   ============================================================ */

const SCROLL = [
  '.oooooooo.',
  'cqhhhhhhqC',
  '.oooooooo.',
  '.ohpppppo.',
  '.opccppPo.',
  '.opcCCcPo.',
  '.oppccpPo.',
  '.oooooooo.',
  'cqhhhhhhqC',
  '.oooooooo.',
];

const PARCHMENT: Record<ScrollTier, Record<string, string>> = {
  '100': { h: '#f2f8ff', p: '#c4dcf2', P: '#8eb0d4', q: '#6a8cb4', Q: '#46658c' },
  '60': { h: '#fbcfa5', p: '#e5a26b', P: '#b87445', q: '#805538', Q: '#4d3220' },
  '10': { h: '#fff4d6', p: '#f0dca8', P: '#c8a86a', q: '#a07c48', Q: '#6e5230' },
  dark70: { h: '#b4b0c5', p: '#818298', P: '#5a5e74', q: '#404357', Q: '#282b3a' },
  dark30: { h: '#7a6e94', p: '#463e5e', P: '#2e2842', q: '#221d32', Q: '#15111f' },
};

/** The status line costs all three powders, so its colour is their weave:
 *  the light pixels cycle red, blue and yellow. */
const PRISM = ['#e0402f', '#3f74d8', '#f2b31c'];

const LINE: Record<ScrollLine, { c: string | string[]; C: string }> = {
  attack: { c: '#e8483a', C: '#8a1e1a' },
  defense: { c: '#4a82e8', C: '#22418a' },
  stats: { c: '#f5c800', C: '#a8741a' },
  lifesteal: { c: '#b058e8', C: '#5a2390' },
  crit: { c: '#ff8a2a', C: '#b04a10' },
  evasion: { c: '#3fcf6a', C: '#1f7a3a' },
  status: { c: PRISM, C: '#4a3a6a' },
};

/** A scroll's icon as pixels. */
export function scrollGrid(line: ScrollLine, tier: ScrollTier): Grid {
  const pal: Record<string, string | string[]> = { o: '#0d1424', ...PARCHMENT[tier], ...LINE[line] };
  const g = newGrid(10, 10);
  SCROLL.forEach((r, y) => [...r].forEach((ch, x) => {
    const col = pal[ch];
    if (!col) return;
    fillRect(g, x, y, 1, 1, Array.isArray(col) ? col[(x + y) % col.length] : col);
  }));
  return g;
}

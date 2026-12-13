import type { SkillKey, StatusKind } from './types';
import type { IconGlyph } from './iconpal';
import { ACTIVE_GLYPHS } from './iconactive';
import { PASSIVE_GLYPHS } from './iconpassive';
import { PET_BOOST_GLYPHS, STATUS_GLYPHS } from './iconstatus';

/* ============================================================
   SKILL ICONS
   One 10x10 icon per skill (upgrades and passives included),
   authored as 10x10 glyph grids and baked once at boot onto a shared
   frame: a white tile in a 1px black border with its corners cut out.
   Each glyph carries its own palette ('.' is transparent and shows the
   frame), painted from its effect's colours (iconpal.ts). Icons have this
   one size and are always drawn 1:1, never scaled.
   Glyphs: iconactive.ts / iconpassive.ts / iconstatus.ts.
   ============================================================ */

/** Every skill's glyph, by category (iconactive.ts, iconpassive.ts). */
const GLYPHS = { ...ACTIVE_GLYPHS, ...PASSIVE_GLYPHS } as Record<SkillKey, IconGlyph>;

export const ICON_KEYS = Object.keys(GLYPHS) as SkillKey[];

/** The raw glyphs (for tests). */
export const ICON_GLYPHS = GLYPHS;

/** A glyph grid's size in px. */
export const GLYPH = 10;
/** The frame's border round the glyph, px. */
const BORDER = 1;
/** Icon size in px, the one and only (drawn 1:1 everywhere): the glyph in its frame. */
export const ICON = GLYPH + 2 * BORDER;

/** Fill the icon's shape at (x, y), `rows` rows down from its top: the
 *  square with its corner pixels cut out. */
function iconShape(x: CanvasRenderingContext2D, ox: number, oy: number, rows = ICON): void {
  for (let r = 0; r < Math.min(rows, ICON); r++) {
    const corner = r === 0 || r === ICON - 1 ? 1 : 0;
    x.fillRect(ox + corner, oy + r, ICON - 2 * corner, 1);
  }
}

/** Darken the top `frac` of an icon drawn at (x, y): a cooldown still running,
 *  in the icon's own shape. */
export function shadeIcon(x: CanvasRenderingContext2D, ox: number, oy: number, frac: number): void {
  if (frac <= 0) return;
  x.fillStyle = '#000a';
  iconShape(x, ox, oy, Math.ceil(ICON * frac));
}

/** The shared frame every icon wears: a black border with its corners cut, a
 *  white tile inside. Skills bake it in (see `skillIcon`); other items that
 *  want the same look draw it and paint their own glyph on top. */
export function iconFrame(x: CanvasRenderingContext2D, ox: number, oy: number): void {
  x.fillStyle = '#000'; iconShape(x, ox, oy);
  x.fillStyle = '#fff'; x.fillRect(ox + BORDER, oy + BORDER, GLYPH, GLYPH);
}

function bake(glyph: IconGlyph): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = ICON; c.height = ICON;
  const x = c.getContext('2d') as CanvasRenderingContext2D;
  iconFrame(x, 0, 0);
  glyph.rows.forEach((row, gy) => {
    for (let gx = 0; gx < GLYPH; gx++) {
      const col = glyph.pal[row[gx]];
      if (col) { x.fillStyle = col; x.fillRect(BORDER + gx, BORDER + gy, 1, 1); }
    }
  });
  return c;
}

let baked: Record<SkillKey, HTMLCanvasElement> | null = null;
/** A skill's icon (baked on first use). */
export function skillIcon(k: SkillKey): HTMLCanvasElement {
  baked ??= Object.fromEntries(ICON_KEYS.map((key) => [key, bake(GLYPHS[key])])) as Record<SkillKey, HTMLCanvasElement>;
  return baked[k];
}

const statusBaked: Partial<Record<StatusKind, HTMLCanvasElement>> = {};
/** A status effect's icon, on the skills' frame (baked on first use). */
export function statusIcon(k: StatusKind): HTMLCanvasElement {
  return (statusBaked[k] ??= bake(STATUS_GLYPHS[k]));
}

const petBoostBaked: Partial<Record<1 | 2, HTMLCanvasElement>> = {};
/** The pet boost's icon at its level (#1708), on the skills' frame. */
export function petBoostIcon(lv: 1 | 2): HTMLCanvasElement {
  return (petBoostBaked[lv] ??= bake(PET_BOOST_GLYPHS[lv]));
}

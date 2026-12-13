import type { StatusKind } from './types';
import { GLINT, hue, type IconGlyph } from './iconpal';

/** The pet boost's paw print (#1708), one hue per level: Lv 1 orange, Lv 2 purple. */
const paw = (m: 'orange' | 'purple'): IconGlyph => ({ pal: { ...hue(m, '12345'), ...GLINT }, rows: [
  '..........',
  '..43..43..',
  '..32..32..',
  '43......43',
  '32.w443.32',
  '..w44332..',
  '.w4433332.',
  '.44333322.',
  '.43322222.',
  '..222222..',
] });
export const PET_BOOST_GLYPHS: Record<1 | 2, IconGlyph> = { 1: paw('orange'), 2: paw('purple') };

/** Glyphs for the status effects on you, shown in the HUD's buffs row like a
 *  skill's buff. 10x10, lit from the top left, on the skill icons' frame
 *  (see icons.ts). */
export const STATUS_GLYPHS: Record<StatusKind, IconGlyph> = {
  // Poison: a green drop with a shine, a bubble rising off it
  poison: { pal: { ...hue('green', '12345'), ...GLINT }, rows: [
    '....2...3.',
    '...232.3.3',
    '...343..3.',
    '..34443...',
    '.34w4443..',
    '.3w44443..',
    '.344443321',
    '.33443332.',
    '..233322..',
    '...2111...',
  ] },
  // Burn: twin flames, no gold heart (that's Fervor's flame)
  burn: { pal: { ...hue('red', '12345'), ...hue('orange', 'abcde') }, rows: [
    '...3......',
    '..43...3..',
    '..4c3..43.',
    '.4dc3.4c32',
    '.4dc334dc2',
    '4ddcc3ddc2',
    '4deedcdec2',
    '4deeddeec2',
    '.3dddddc2.',
    '..322221..',
  ] },
  // Chill: a snowflake
  chill: { pal: { ...hue('sky', '12345'), ...hue('cyan', 'abcde'), ...GLINT }, rows: [
    '....c.....',
    '.c.dbd.c..',
    '..c.b.c...',
    '.d.cbc.d..',
    'cbbbwbbbc.',
    '.d.cbc.d..',
    '..c.b.c...',
    '.c.dbd.c..',
    '....c.....',
    '..........',
  ] },
};

import type { SkillKey } from './types';
import { GLINT, hue, type IconGlyph } from './iconpal';

/** Glyphs for the passive skills. 10x10 (see icons.ts), lit from the top
 *  left, in their effects' colours where they have one (see iconactive.ts). */
export const PASSIVE_GLYPHS: Partial<Record<SkillKey, IconGlyph>> = {
  // Twin Echoes: a teal arrow with its shadow twin firing just behind it
  'twin-echoes': { pal: { ...hue('teal', '12345'), ...hue('dust', 'abcde'), ...hue('shadow', 'ABCDE'), ...GLINT }, rows: [
    '.......3..',
    'dc.....43.',
    '.dc444w443',
    '.ba2223321',
    'ba..D..21.',
    'DC..DC.1..',
    '.DCDDDDC..',
    '.BABBBBA..',
    'BA..BA....',
    '....A.....',
  ] },
  // Quick Toss: Rush Toss's cyan spike bursting off the ground, with a lime
  // W arrow already rising beside it (no rush streak: the toss comes first)
  'quick-toss': { pal: { ...hue('cyan', '12345'), ...hue('lime', 'abcde'), ...GLINT }, rows: [
    '....43..d.',
    '...4w32dwc',
    '..443321c.',
    '....42..c.',
    '.3..42..c.',
    '.3..42..b.',
    '....42..a.',
    '..3.42.2..',
    '.3.4432.2.',
    '1222222221',
  ] },
  // Haste: an hourglass pouring fast, speed lines streaming off it
  'haste': { pal: { ...hue('gold', '12345'), ...hue('wood', 'abcde'), ...hue('steel', 'ABCDE'), ...GLINT }, rows: [
    '..dddccb..',
    '..ab11ba..',
    '33.B443B..',
    '...B33B...',
    '.33.B4B...',
    '....B4B...',
    '33.B.4.B..',
    '...B343B..',
    '..ab2222ba',
    '..dccbbba.',
  ] },
  // Acrobatics: a rope ladder with lime rush chevrons climbing beside it
  'acrobatics': { pal: { ...hue('lime', '12345'), ...hue('wood', 'abcde'), ...GLINT }, rows: [
    'c..b...4..',
    'cddb..4w3.',
    'c..b.43.32',
    'c..b......',
    'cddb...4..',
    'c..b..4w3.',
    'c..b.43.32',
    'cddb......',
    'c..b...3..',
    'c..b..3.2.',
  ] },
  // Fervor: a tall flame with a gold heart
  'fervor': { pal: { ...hue('red', '12345'), ...hue('orange', 'abcde'), ...hue('gold', 'ABCDE'), ...GLINT }, rows: [
    '....3.....',
    '...43..2..',
    '...432.32.',
    '..44d3332.',
    '.44dd33321',
    '.4dcDdc321',
    '.4cDEDc321',
    '.4cDwDc321',
    '..3cDc321.',
    '...2211...',
  ] },
  // Nimble: a winged boot
  'nimble': { pal: { ...hue('sky', '12345'), ...hue('leather', 'abcde'), ...GLINT }, rows: [
    '....eddc..',
    '4433dccb..',
    '.2234ccb..',
    '..443ccb..',
    '...234cb..',
    '...443cbb.',
    '....2dccbb',
    '....cccbba',
    '....aaaaa.',
    '..........',
  ] },
  // Aqua Barrier: a glossy water bubble, lit at the top left
  'aqua-barrier': { pal: { ...hue('sky', '12345'), ...hue('cyan', 'abcde'), ...GLINT }, rows: [
    '...cccb...',
    '..c5555b..',
    '.cw55555b.',
    'cw5555554a',
    'c55555544a',
    'c55555544a',
    'b5555544ba',
    '.b54444ba.',
    '..bbbbba..',
    '...aaa....',
  ] },
  // Wind Arrows: a pale phantom arrow with a teal gust curling round it
  'wind-arrows': { pal: { ...hue('teal', '12345'), ...hue('dust', 'abcde'), ...GLINT }, rows: [
    '..........',
    '.43....c..',
    '3..3...dc.',
    '....3..ddc',
    'cccc3ccdwe',
    '.bb.3.bdc.',
    '2..3...c..',
    '.22.......',
    '..........',
    '..........',
  ] },
  // Kindling: an ember catching on an arrow's head
  'kindling': { pal: { ...hue('red', '12345'), ...hue('orange', 'abcde'), ...hue('steel', 'ABCDE'), ...GLINT }, rows: [
    '......3...',
    '.....43.2.',
    '.....4d32.',
    '....4ded32',
    '....3dwd21',
    '.....3d21.',
    'DC....4D..',
    '.DCCCCDwD.',
    '.BA..D4B..',
    'BA...b....',
  ] },
  // Eye of the Storm: a calm eye at the heart of a pink and purple gale
  'eye-of-the-storm': { pal: { ...hue('purple', '12345'), ...hue('pink', 'abcde'), ...GLINT }, rows: [
    '..bcccc...',
    '.c....dc..',
    'c..1111..b',
    'b.1dw441.b',
    '.1d4224d1.',
    '.1d4224d1.',
    'b.1dd441.b',
    'b..1111..c',
    '..cd....c.',
    '...cccb...',
  ] },
  // Overdraw: a bow bent past its limit, sparks of strain at its tips
  'overdraw': { pal: { ...hue('wood', '12345'), ...hue('red', 'abcde'), ...hue('steel', 'ABCDE'), ...GLINT }, rows: [
    'd.43......',
    '.d.43.....',
    '.a..32....',
    '.a...32...',
    'BCCCCC32de',
    '.a...32...',
    '.a..32....',
    '.d.32.....',
    'd.21......',
    '..........',
  ] },
};

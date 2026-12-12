// The eight emotes on the big head: neutral, flinch, smile, unamused, cry,
// angry, surprised, ugh, heart eyes. Each is cells poked over the neutral face.
import { poke } from './png.mjs';
import { BASE, PAL } from './big.mjs';
export { PAL };

// face rows: 7 forehead, 8 brows, 9-11 eyes (near 8-9, far 12-13), 12-13 mouth, 14 chin
const SHUT = [[9, 8, 'ss'], [9, 12, 'ss'], [11, 8, 'ss'], [11, 12, 'ss']];
/** The emotes were drawn on the earlier eyes (lash, iris and pupil, white
 *  and iris) and carry their own mouths, so each starts from those eyes with
 *  the resting mouth cleared. */
const EMO_BASE = poke(BASE, [[9, 8, 'oo'], [9, 12, 'oo'], [10, 8, 'Ee'], [10, 12, 'Ee'], [11, 8, 'wE'], [11, 12, 'wE'], [13, 10, 'ss']]);
const face = (cells) => poke(EMO_BASE, cells);

// brows: outline-dark, free to angle into the forehead row (7) and the lash row (9)
const NOBROW = [[8, 7, 'sss'], [8, 12, 'ss']];
/** Flinch (#1101): focused, not tearful. Drawn on the default face, not the
 *  older emote eye: both eyes stay open in their own colours, the lower lids
 *  push up a pixel, and the brows angle down toward the middle (the outer
 *  ends up a row, the inner ones where they were). The mouth stays. */
const flinch = poke(BASE, [
  // lower lids up a pixel, over the iris's dark top: the lid line rides the
  // eye's middle row, so the iris below it stays in its own colour (#1552)
  [10, 8, 'oo'], [10, 12, 'oo'],
  [7, 7, 'H'], [8, 7, 's'], [7, 13, 'H'], [8, 13, 's'], // outer brow ends up a row
]);
const smile = face([
  [9, 7, 'sss'], [10, 7, 'sos'], [11, 7, 'oso'], // ^
  [9, 12, 'sss'], [10, 12, 'sos'], [11, 12, 'oso'], // ^
  [11, 6, 'u'], [11, 14, 'u'], // blush
  [12, 9, 'oooo'], [13, 9, 'oMMo'], [14, 10, 'oo'], // open grin
]);
const unamused = face([
  ...NOBROW, [9, 7, 'ooo'], [9, 12, 'ooo'], // brows flat, down on the lids
  [10, 8, 'oo'], [10, 12, 'oo'], [11, 8, 'EE'], [11, 12, 'EE'], // half-lidded
  [12, 10, 'SS'], [12, 11, 'oo'], // flat, off to one side
]);
const cry = face([
  ...SHUT, ...NOBROW, [8, 7, 'oo'], [7, 9, 'o'], [7, 12, 'o'], [8, 13, 'oo'], // tipped up in the middle
  [10, 8, 'oo'], [10, 12, 'oo'], [11, 8, 't'], [11, 13, 't'],
  [11, 8, 't'], [11, 13, 't'], [12, 8, 't'], // tears
  [12, 10, 'oo'], [13, 9, 'o'], [13, 12, 'o'], [12, 9, 's'], [12, 12, 's'], // frown
]);
const angry = face([
  ...NOBROW, [7, 7, 'o'], [8, 8, 'oo'], [9, 10, 'o'], [9, 11, 'o'], [8, 12, 'oo'], [7, 14, 'o'], // hard V
  [10, 8, 'we'], [10, 12, 'ew'], [11, 8, 'ww'], [11, 12, 'ww'], // glaring
  [12, 9, 'soos'], [13, 9, 'oMMo'], [14, 9, 'oooo'], // shouting, its top corners rounded off
]);
const surprised = face([
  ...NOBROW, [7, 7, 'ooo'], [7, 12, 'ooo'], // brows shot up
  [10, 8, 'we'], [10, 12, 'we'], [11, 8, 'ww'], [11, 12, 'ww'], // wide, tiny pupils
  [12, 10, 'oo'], [13, 10, 'oo'], // little o
  [8, 15, 't'], [9, 15, 't'], // sweat drop
]);
const ugh = face([
  ...SHUT, [10, 8, 'oo'], [10, 12, 'oo'], // -  -
  ...NOBROW, [8, 7, 'ooo'], [8, 12, 'oo'], // flat, heavy
  [12, 10, 'ss'], [13, 9, 'oooo'], // _
]);

/** Heart eyes (#1721): a red heart in place of each eye, a pixel wider than
 *  the eye, the brows lifted off them, the open grin and blush of the smile. */
const hearts = face([
  ...NOBROW,
  [9, 7, 'jsj'], [10, 7, 'jjj'], [11, 7, 'sjs'], // <3
  [9, 12, 'jsj'], [10, 12, 'jjj'], [11, 12, 'sjs'], // <3
  [12, 6, 'u'], [12, 15, 'u'], // blush
  [12, 9, 'oooo'], [13, 9, 'oMMo'], [14, 10, 'oo'], // open grin
]);

/** Each emote's frame, in F1-F8 order. */
export const EMOTES = { flinch, smile, unamused, cry, angry, surprised, ugh, hearts };
export const FRAMES = [BASE, ...Object.values(EMOTES)];
export const MS = FRAMES.map(() => 900);
export const NAME = 'Emotes: neutral, flinch, smile, unamused, cry, angry, surprised, ugh, heart eyes';

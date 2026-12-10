// Flinch, redrawn on the default face: the eyes and their colours stay as
// they are (no older emote eye), the lower lids push up a pixel, and the
// brows angle down toward the middle so the hit reads as focus, not tears.
// The example for the flinch rework (male shown; the female follows the
// same rules on her lashed eyes).
import { poke } from './png.mjs';
import { BASE, PAL } from './big.mjs';
export { PAL };

// face rows: 7 forehead, 8 brows, 9-11 eyes (near 8-9, far 12-13), 13 mouth
const flinch = poke(BASE, [
  // lower lids up a pixel, over the iris's dark top: the lid line rides the
  // eye's middle row, so the iris below it stays in its own colour (#1552)
  [10, 8, 'oo'], [10, 12, 'oo'],
  [7, 7, 'H'], [8, 7, 's'], [7, 13, 'H'], [8, 13, 's'], // outer brow ends up a row
]);

export const FRAMES = [BASE, flinch];
export const MS = [900, 900];
export const NAME = 'Flinch: default face, then the focused flinch';

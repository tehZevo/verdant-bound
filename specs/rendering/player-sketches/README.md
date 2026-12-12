# Player sprite sketches

Sketches for the player sprite redesign (#390), starting with the male body. They aren't in the game yet. `preview.png` shows every frame at 8×; `preview.html` plays the idle and cycles the emotes.

![preview](preview.png)

## Decided so far

- **Frame:** 20×28. The male stands 27px tall (the female will be 1px shorter).
- **Look:** a merge of two candidates. The head, skin and hair come from "Classic" (the game's dark navy outline, short brown hair). The body and boots come from "Ranger" (red scarf, green mantle over the shoulders, cream shirt, bracers, belt, dark trousers and boots), and each of its parts is outlined in its own darkest shade instead of navy.
- **Head:** big and chibi, rows 1–14 of 27, round at the back and tapering to the chin, with no nose poking past the cheek. It sits centred over the body.
- **Turn:** the body is turned a little toward his front (our right, facing right). The arm on our left is in front of the body, the one on our right tucked behind it. The mantle's opening and the buckle sit a pixel toward the front, and the scarf is knotted on that side with a short end over the chest; its tail leaves the neck on our left.
- **Hands:** round (the corners under them cut). The front hand is outlined on both sides.
- **Face**, laid out so it can carry emotes:
  - a free forehead row above the brows, so they can rise or slant
  - brows that can angle into the forehead row and the eyes' top row
  - eyes 2×3 each, with no lash line (a black lash on top read as a heavy, unamused lid): a black pupil with a white glint, the iris's dark top beside a pupil 2px tall, then the iris and a dark corner. The iris is its own palette slot so eye colour can be recoloured.
  - a small dark mouth, 2px, set a row of skin below the eyes (like MapleStory's). Emotes may use both mouth rows to open it.
  - the emotes were drawn on an earlier eye (lash, iris and pupil, white and iris) and still start from it
- **Weapons:** none in the base sprite. The sprite will be split into layers later (weapons, hats and so on).
- **Idle:** the legs stay full height. Every 0.6s the body turns a pixel (left, center, right, center): the head and the torso's outline stay still while the front of the torso (scarf knot and drape, mantle opening, buckle) and the front arm slide together, and the back arm swings the other way. The scarf tail stirs. Blinks aren't part of any pose: the face blinks on its own clock, every few seconds, in every pose (#712).
- **Emotes** (MapleStory's F1–F7 set, as original art, plus heart eyes on F8):

  | Emote | Face |
  |---|---|
  | Flinch | Focused, on the default face: both eyes open in their own colours, the lower lids up a pixel, the brows angled down toward the middle (outer ends up a row). It plays on every hit, so it stays mild. |
  | Smile | ^^ eyes, pink blush, an open red grin |
  | Unamused | Heavy flat brows pressed onto half-lidded eyes, a flat mouth off to one side |
  | Cry | Shut eyes, brows tipped up in the middle, tears, a frown |
  | Angry | A hard V of brows, glaring white eyes, a shouting mouth |
  | Surprised | Brows shot up, wide eyes with tiny pupils, a little "o" mouth, a sweat drop |
  | Ugh | -_-: flat shut eyes, heavy flat brows, a low wide mouth line |
  | Heart eyes | A red heart for each eye, the brows lifted off them, the smile's open grin and blush |

## Still to do

- The female body at the same head size: narrower shoulders, a waist, 1px shorter.
- Walk for both bodies, then every other pose.
- Update the rendering spec's player size (16×24) once the sprite ships.

## Rebuilding

Run `node render.mjs` in this folder (Node only, no dependencies). It rewrites `preview.png` and `preview.html`.

- `big.mjs`: the base frame and the idle, stacked from layers (back arm, body, head, front arm).
- `emo.mjs`: the emotes, as changes to the base face.
- `fem.mjs`: her idle: his head two pixels lower with lashes, a narrower belted body with a short skirt, and long wavy hair in back and front layers on a bigger canvas (the hair swings a frame behind her turn). `node render.mjs big fem` shows her beside him.
- `walk.mjs`: his walk, after MapleStory's: passing, a stride, passing, the other stride, at 225ms a frame; `node render.mjs big walk`.
- `femwalk.mjs`: her walk: his steps on her body (legs below the skirt), her hair bouncing; `node render.mjs big femwalk`.
- `jump.mjs`: his jump (one frame, the knee tucked) and fall (two at 7fps, legs dangling, the scarf tail flapping up); `node render.mjs jump`.
- `femjump.mjs`: hers: on the fall her hair lifts, flared and waving, and her skirt billows; `node render.mjs femjump`.
- `shoot.mjs`: his shot (draw, release with a recoil, follow-through) and spin (knees tucked), both arms up toward the target with empty fists where the crossbows will go; `node render.mjs shoot`.
- `femshoot.mjs`: hers: his arms on her shoulders, her hair trailing on the recoil; `node render.mjs femshoot`.
- `rush.mjs`: his rush (crouched low and leaning into the slide, the arms swept back, the scarf tail streaming behind) and dive (Talon Dive struck feet first, so the head stays upright: leaning back, the near leg kicked out, the scarf flapping up), two frames each, on a bigger canvas; `node render.mjs rush`.
- `femrush.mjs`: hers: her hair trailing on the slide and lifted on the dive; `node render.mjs femrush`.
- `climb.mjs`: his climb, seen from behind (no face, the back of his head and hair, the scarf tail down his back): one arm reaching high, the other pulling down, the legs stepping up opposite; the second step is the first mirrored. Hats are hidden while climbing until they get back views (#691); `node render.mjs climb`.
- `femclimb.mjs`: hers: her long hair falls down her back over the body, both arms in front of it; `node render.mjs femclimb`.
- `roll.mjs`: his dodge roll: curled into a ball (knees under the chin, the mantle round his back, the front arm hugging his shins, eyes shut). Only the first frame is drawn; the others are it turned a quarter turn at a time on a 36px square, so the game turns the whole stacked look (hair, hat and all); `node render.mjs roll`.
- `femroll.mjs`: hers: the same ball under her head, her long hair swept out behind; `node render.mjs femroll`.
- `prone.mjs`: his sit (thighs level on the seat, the shins hanging off its front edge in the frame's bottom four rows, his hands in his lap; the upper body sinks a pixel on the out-breath, at 1.2fps) and prone (flat on his belly past the frame's back edge, his head propped up on his fists); `node render.mjs prone`.
- `femprone.mjs`: hers: her skirt draped over her lap; prone, her hair falls short behind her head; `node render.mjs femprone`.
- `hair.mjs`: the hair styles, three per body (him: Short, Shaggy, Spiky; her: Long wavy, Ponytail, Twin tails). His are a front view and a back-of-head view; hers are drawn in each state her poses use (trailing her turn, lifted on the fall and dive, tucked on the roll and prone, from behind on the climb). Her pose sketches name the state they show (`hair: 'lag0'` and so on); `node render.mjs hair` previews every style.
- `ab.mjs`: the merged palette (and the earlier small-head version).
- `png.mjs`: a tiny PNG writer and grid helpers. Rows are written run-length style: `'3. o 2h'` means three empty cells, an outline cell, then two hair cells.

After changing `emo.mjs` (the game takes each emote's face from it), `hair.mjs`, `fem.mjs`, `walk.mjs`, `femwalk.mjs`, `jump.mjs`, `femjump.mjs`, `shoot.mjs`, `femshoot.mjs`, `rush.mjs`, `femrush.mjs`, `climb.mjs`, `femclimb.mjs`, `roll.mjs`, `femroll.mjs`, `prone.mjs` or `femprone.mjs`, run `npm run cels` from the repo root: it writes their cels into `src/layered.ts` (the game doesn't read these files), and the stacking tests check the two still match.

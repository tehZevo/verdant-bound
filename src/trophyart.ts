import { fillRect, hexRgb, newGrid, type Grid } from './grid';

/* ============================================================
   TROPHY ART
   The icons for the mob drop items (#751): one 10x10 glyph per trophy,
   centred on the 12x12 tile every item icon shares (#910), or bare on
   the floor (#1065). Each is coloured from its mob's colour, so a Green
   Shell reads as the Green Snail it came from.
   Baked to PNG with the rest of the scenery (artsheets.ts: trophy/<slug>).
     o outline   c the mob's colour   d its shade   l its light
     w white     k near-black         y gold        Y gold shade
     r red       p pink               g grey        G grey shade
   ============================================================ */

/** The tile an icon sits in, frame included. */
export const TROPHY_TILE = 12;

/** A colour mixed part way (0-1) toward another. */
function mix(a: string, b: string, k: number): string {
  const [r1, g1, b1] = hexRgb(a), [r2, g2, b2] = hexRgb(b);
  const ch = (x: number, y: number): string => Math.round(x + (y - x) * k).toString(16).padStart(2, '0');
  return `#${ch(r1, r2)}${ch(g1, g2)}${ch(b1, b2)}`;
}

const FIXED: Record<string, string> = {
  o: '#0d1424', w: '#ffffff', k: '#1a1418', y: '#f0c040', Y: '#a8782a',
  r: '#d83a3a', p: '#f0a0b0', g: '#a8acb8', G: '#6a6e7a',
};

/** A trophy: its glyph, and the colour (its mob's) its c/d/l letters take. */
interface Trophy { col: string; rows: string[] }

/* ---------------- shells ---------------- */
const SQUARE_SHELL = [ // the Garden Snail's boxy spiral
  '..........',
  '.oooooooo.',
  'ollllllldo',
  'olccccccdo',
  'olcddddcdo',
  'olcdlldcdo',
  'olcdcccddo',
  'olcddddddo',
  'oddddddddo',
  '.oooooooo.',
];
const SPIRAL_SHELL = [ // the Red Snail's round whorl
  '...oooo...',
  '..ollllo..',
  '.olcccclo.',
  'olcdddcclo',
  'olcdlldcdo',
  'olcdcddcdo',
  'olcccccddo',
  '.odcccddo.',
  '..oddddo..',
  '...oooo...',
];
const SPIKED_SHELL = [ // the Black Snail's studded whorl
  '..o..o....',
  '.olooloo..',
  '.olcccclo.',
  'olcdddcclo',
  'olcdlldcdo',
  'olcdcddcdo',
  'olcccccddo',
  '.odcccddo.',
  '..oddddo..',
  '...oooo...',
];
const CONE_SHELL = [ // the Green Snail's tall cone
  '....oo....',
  '...olco...',
  '...olco...',
  '..olcddo..',
  '..odllco..',
  '.olcccddo.',
  '.oddlllco.',
  'olccccccdo',
  'oddddddddo',
  '.oooooooo.',
];
const HERMIT_SHELL = [ // a whelk, its mouth open
  '...ooo....',
  '..ollco...',
  '.olcdlco..',
  '.olcdddco.',
  'olccllcdo.',
  'olcdkkkdco',
  'olcdkkkkdo',
  '.odcdkkkdo',
  '..oddddoo.',
  '...oooo...',
];
const CRAB_LEG = [ // the Blue Crab's walking leg (#1602): bent at the knee to a pointed tip, the meat showing at the cut
  '....oooo..',
  '...ollcco.',
  '..olcddcdo',
  '.olcdoolco',
  '.ocdo.olco',
  'olcdo.ocdo',
  'owpo..ocdo',
  '.oo...oco.',
  '.......o..',
  '..........',
];
const CLAW = [
  '..oo..ooo.',
  '.ollo.olco',
  '.olco.olco',
  '.olcoolcdo',
  '..olcccdo.',
  '...olccdo.',
  '...olcdo..',
  '..olcdo...',
  '.ocddo....',
  '.oooo.....',
];

/* ---------------- shards and stones ---------------- */
const SHARD = [ // a tall crystal
  '.....o....',
  '....olo...',
  '...olco...',
  '...olcdo..',
  '..olccdo..',
  '..olwcdo..',
  '.olccdddo.',
  '.olcddddo.',
  '..oooooo..',
  '..........',
];
const CLUSTER = [ // three crystals from one base
  '....o.....',
  '...olo..o.',
  '.o.olco.lo',
  'olooldoold',
  'olcolcdolo',
  'olcolwdodo',
  '.olcllcdo.',
  '.olcccddo.',
  '..oddddo..',
  '...oooo...',
];
const CHUNK = [ // a rough lump
  '..........',
  '...oooo...',
  '..ollllo..',
  '.olllccdo.',
  'olwlcccdo.',
  'olcccccddo',
  'olccdcdddo',
  '.oddddddo.',
  '..oooooo..',
  '..........',
];
const FLAME_SHARD = [ // a shard with a glowing core
  '....o.....',
  '...oyo....',
  '...oyco...',
  '..olyyco..',
  '..olyYco..',
  '.olcyYcdo.',
  '.olccYcdo.',
  '.olcccddo.',
  '..oddddo..',
  '...oooo...',
];
const COMET = [ // a shard trailing light
  '......ooo.',
  '.....ollco',
  '....olwcdo',
  '...olccdo.',
  'l.olccddo.',
  '.lolcddo..',
  'l.lodddo..',
  '.l..ooo...',
  '..l.......',
  '..........',
];
const MIRROR = [ // a jagged pane, its glint
  '..ooooo...',
  '.ollllwo..',
  '.olwlllo..',
  '.ollllcdo.',
  '.olllccdo.',
  '..olccddo.',
  '..olcddo..',
  '...odddo..',
  '....ooo...',
  '..........',
];
const BRICK = [
  '..........',
  '.oooooooo.',
  'ollllllldo',
  'olcccccddo',
  'oddddddddo',
  'olcdolccdo',
  'olcdolccdo',
  'oddooddddo',
  '.oooooooo.',
  '..........',
];
const CANDLE = [ // a candle stub in its dish, still burning
  '.....r....',
  '....ryr...',
  '....ryr...',
  '.....k....',
  '...owwgo..',
  '...owwgo..',
  '..owwwwgo.',
  '.olcccccdo',
  'oddddddddo',
  '.oooooooo.',
];
const WICK = [ // a burnt wick, smoking, in a bead of the candle's wax (#1555)
  '......g...',
  '.....g....',
  '......g...',
  '.....k....',
  '....kk....',
  '....k.....',
  '...olco...',
  '..olccdo..',
  '.olcccddo.',
  '..oooooo..',
];
const STRINGS = [ // a marionette's control bar, its strings hanging
  'oooooooooo',
  'oyyyyyyyYo',
  'ooooYYoooo',
  '...oYYo...',
  '.w.oYYo.w.',
  '.w.oYYo.w.',
  '.w..oo..w.',
  '.w..w...w.',
  '.w..w...w.',
  '.c..c...c.',
];
const JOINT = [ // a wooden ball joint, pinned with brass
  '...oooo...',
  '..ollcco..',
  '.olccccdo.',
  '.olccccdo.',
  'oyyyyyyyYo',
  'oYYYYYYYYo',
  '.occccddo.',
  '.ocddddo..',
  '..odddo...',
  '...ooo....',
];
const FELT_EYE = [ // a doll's white felt eye, ringed in thread, a loose stitch trailing
  '...oooo...',
  '..occcco..',
  '.ocwwwwco.',
  '.ocwwwwco.',
  '.ocwwwwco.',
  '.ocwwwwco.',
  '..occcco..',
  '...oooo...',
  '.....oco..',
  '......oco.',
];
const OLD_PENDULUM = [ // a clock's brass pendulum, its rod worn, its bob catching the light
  '....ooo...',
  '....oyo...',
  '....oyo...',
  '....oYo...',
  '....oyo...',
  '...ooyoo..',
  '..oywyyYo.',
  '..oyyyyYo.',
  '..oYyyYYo.',
  '...ooooo..',
];
const SCALE = [ // a dragon's scale: a broad shield, ridged down its middle
  '..........',
  '..oooooo..',
  '.olllccdo.',
  'olcclcccdo',
  'olcclccddo',
  '.olcclcdo.',
  '.olcclcdo.',
  '..olccdo..',
  '...olcdo..',
  '....ooo...',
];
const WHELP_HORN = [ // a whelp's stubby horn, curling to a point
  '......oo..',
  '.....olo..',
  '....olco..',
  '...olcdo..',
  '..olccdo..',
  '.olcccdo..',
  '.olccddo..',
  '.ocdddo...',
  '..oooo....',
  '..........',
];
const CLOTH_PATCH = [ // a square of cloth, its edge stitched round
  '..........',
  'oooooooooo',
  'olllllllco',
  'olkclkclco',
  'olccccccdo',
  'olkccccdko',
  'olccccccdo',
  'olkcdkddko',
  'odddddddo.',
  'ooooooooo.',
];
const SIGIL = [ // a stone disc carved with a rune
  '...oooo...',
  '..ollllo..',
  '.ollyylco.',
  'olcyccycdo',
  'olcyyyycdo',
  'olccyccddo',
  'olccyccddo',
  '.odccccdo.',
  '..oddddo..',
  '...oooo...',
];

/* ---------------- feathers, wings, fins ---------------- */
const FEATHER = [
  '.......oo.',
  '......olco',
  '.....olcdo',
  '....olcdo.',
  '...olcdo..',
  '..olcddo..',
  '.olcddo...',
  '.ocddo....',
  'ok.oo.....',
  'k.........',
];
const STORM_FEATHER = [
  '.......oo.',
  '......olco',
  '.....olcdo',
  '....oyydo.',
  '...olcyo..',
  '..olyydo..',
  '.olcdyo...',
  '.ocddo....',
  'ok.oo.....',
  'k.........',
];
const BAT_WING = [
  '..........',
  'o.......oo',
  'oo....oolo',
  'olo.oolcdo',
  'olcolccddo',
  'olccccddo.',
  'olcdcddco.',
  '.odo.odo..',
  '..o...o...',
  '..........',
];
const STONE_WING = [ // a gargoyle's: feathered stone
  '........oo',
  '......oolo',
  '....oolcdo',
  '..oolccdo.',
  '.olccdddo.',
  'olcccddo..',
  'oddodddo..',
  '.oo.oddo..',
  '.....oo...',
  '..........',
];
const FIN = [
  '.....oo...',
  '....olco..',
  '...olccdo.',
  '..olcccdo.',
  '.olccccddo',
  'olccccdddo',
  'olcddddddo',
  '.oooooooo.',
  '..........',
  '..........',
];
const PETAL = [
  '..........',
  '....oo....',
  '...olco...',
  '..olccdo..',
  '..olccdo..',
  '.olcccddo.',
  '.olcwcddo.',
  '..olcddo..',
  '...oddo...',
  '....oo....',
];
const WING_DUST = [ // a moth's wing scale-dust: a little heap with a sparkle
  '....w.....',
  '...www....',
  '....w..l..',
  '......lwl.',
  '..o....l..',
  '.olo.oo...',
  'olcloolco.',
  'olccclccdo',
  'oddddddddo',
  '.oooooooo.',
];

/* ---------------- fangs, horns, stingers ---------------- */
const QUILL = [ // a hedgehog's spine, banded, tipped pale
  '........oo',
  '.......olo',
  '......olco',
  '.....olco.',
  '....odco..',
  '...odco...',
  '..olco....',
  '.odco.....',
  'odco......',
  'oo........',
];
const MOLE_CLAW = [ // a mole's spade hand, its five claws spread
  '.o.o.o.o..',
  'owowowowo.',
  'owowowowo.',
  'oppppppppo',
  'oppppppppo',
  'opppppppo.',
  '.oppppppo.',
  '..oddddo..',
  '..oddddo..',
  '...oooo...',
];
const HYMN = [ // a page of a hymn, a curl at its corner, two notes on its lines
  '.oooooooo.',
  'owwwwwwwwo',
  'oggggggkwo',
  'owwwwwkkwo',
  'oggkgggkwo',
  'owkkwwwwwo',
  'ogkggggggo',
  'owwwwwwwoo',
  'owwwwwwoo.',
  '.ooooooo..',
];
const TUSK = [ // a boar's tusk, curving up to a point
  '........o.',
  '.......olo',
  '......olco',
  '.....olcdo',
  '....olcdo.',
  '...olcdo..',
  'oolccdo...',
  'olccdo....',
  'oddoo.....',
  'ooo.......',
];
const FANG = [
  '.oooooo...',
  'ollllllo..',
  'olccccco..',
  '.olcccdo..',
  '.olccdo...',
  '..olcdo...',
  '..olcdo...',
  '...odo....',
  '...oo.....',
  '..........',
];
const GOAT_HORN = [ // straight, ridged
  '.......oo.',
  '......olo.',
  '.....olco.',
  '....olcdo.',
  '...oldcdo.',
  '..olcdco..',
  '.oldcdo...',
  'olcdcdo...',
  'oddddo....',
  '.oooo.....',
];
const RAM_HORN = [ // the curl
  '..oooooo..',
  '.ollllllo.',
  'olcddddclo',
  'olco..odlo',
  'olo.oo.olo',
  'odo.ldo.do',
  '.odoooodo.',
  '..oddddo..',
  '...oooo...',
  '..........',
];
const STINGER = [
  '..oooo....',
  '.okkkko...',
  '.ocyyco...',
  '.okkkko...',
  '..ocyo....',
  '..okko....',
  '...oo.....',
  '...o......',
  '...o......',
  '..........',
];
const JELLY_STINGER = [ // a trailing tentacle, beaded
  '...oooo...',
  '..ollllo..',
  '..olccdo..',
  '...oddo...',
  '...olo....',
  '....olo...',
  '...olo....',
  '....olo...',
  '...oco....',
  '....o.....',
];

/* ---------------- pelts, feet, legs ---------------- */
const PELT = [
  '.oo....oo.',
  'olco..oclo',
  '.olcoocdo.',
  '..olccdo..',
  '.olccccdo.',
  'olcclccddo',
  '.olccccdo.',
  '..olccdo..',
  '.olo..odo.',
  '.oo....oo.',
];
const FLEECE = [ // a puff of wool, curled
  '..........',
  '...oo.oo..',
  '..ollolco.',
  '.olwlcclco',
  'olllcdlcco',
  'olcdclccdo',
  'olccclcddo',
  '.odccddddo',
  '..oddoddo.',
  '...oo.oo..',
];
const FUR = [ // a shaggy tuft
  '..o..o....',
  '.olo.lo.o.',
  '.olcolcolo',
  'olcclccldo',
  'olcccccddo',
  'olccdccddo',
  '.oddddddo.',
  '.od.od.do.',
  '..o..o..o.',
  '..........',
];
const FOOT = [ // a lucky foot on its chain
  '......oyo.',
  '.....oy.yo',
  '......oyo.',
  '.....oo...',
  '....ollo..',
  '...olccdo.',
  '..olcccdo.',
  '.olcccddo.',
  '.olpcpcdo.',
  '..oooooo..',
];
const LEG = [ // a frog's leg, webbed foot
  '..oo......',
  '.ollo.....',
  '.olcdo....',
  '..olcdo...',
  '...olcdo..',
  '....olcdo.',
  '.....olco.',
  '...oolcdo.',
  '..olcolcdo',
  '..oooooooo',
];
const GLAND = [ // a little sac of venom, dripping
  '....oo....',
  '...olo....',
  '..olccoo..',
  '.olwcccdo.',
  '.olcccddo.',
  '.olccdddo.',
  '..oddddo..',
  '...oooo...',
  '....yo....',
  '....o.....',
];

/* ---------------- goo, dust, caps ---------------- */
const GOO = [
  '..........',
  '...oooo...',
  '..ollllo..',
  '.olwlccdo.',
  '.olcccddo.',
  'olcccccddo',
  'olccccdddo',
  '.odddddoo.',
  '..oooo.od.',
  '........o.',
];
const VINE = [ // a curl of vine with a leaf
  '..........',
  '......oo..',
  '.....olco.',
  '....olcdo.',
  '...ocdoo..',
  '..ocdo....',
  '.olcdo.oo.',
  '.ocdo.oclo',
  '..oo..odo.',
  '.......o..',
];
const GLOB = [ // a round blob, wobbling
  '..........',
  '....oo....',
  '...olco...',
  '..olwlco..',
  '.olllccdo.',
  '.olccccdo.',
  'olccccdddo',
  'oddddddddo',
  '.oooooooo.',
  '..........',
];
const DUST = [ // a pouch of glittering dust
  '..l....w..',
  '.lwl..www.',
  '..l....w..',
  '...ooooo..',
  '..olllcdo.',
  '.olccccdo.',
  '.olclccddo',
  '.olccccddo',
  '..oddddoo.',
  '...oooo...',
];
const CAP = [ // a mushroom cap
  '...oooo...',
  '..olllco..',
  '.olwcwccdo',
  'olccccwcdo',
  'olcwccccdo',
  'oddddddddo',
  '.oooooooo.',
  '...owwo...',
  '...owwo...',
  '...oooo...',
];

/* ---------------- branches, plates, gears ---------------- */
const BRANCH = [
  '........o.',
  '.......oco',
  '..o...oco.',
  '.oco.oco..',
  '..ocooco..',
  '...ocdoo..',
  '..ocdocdo.',
  '.ocdo..o..',
  'ocdo......',
  '.oo.......',
];
const PLATE = [ // a pauldron
  '..oooooo..',
  '.ollllllo.',
  'olwlllcdlo',
  'olllccccdo',
  'olccccccdo',
  'oddddddddo',
  'olccccccdo',
  '.odddddo..',
  '..oooooo..',
  '..........',
];
const COG = [
  '...o..o...',
  '..olooco..',
  '.olllccdo.',
  'oolcoocdoo',
  'olco..ocdo',
  'olco..ocdo',
  'oocdoocdoo',
  '.ocddddoo.',
  '..odoodo..',
  '...o..o...',
];
const MAINSPRING = [ // a clock's mainspring, coiled round its gold arbor (#1481)
  '.oooooooo.',
  'ollllllllo',
  'ooooooooco',
  'ocllllloco',
  'ocoooococo',
  'ococyococo',
  'ococcccoco',
  'ocooooooco',
  'oddddddddo',
  '.oooooooo.',
];
const KEY = [ // a wind-up key
  '.oooo.....',
  'olllco....',
  'olo.oco...',
  'olcocdo...',
  '.oooccoo..',
  '....ocdco.',
  '.....ocdco',
  '......occo',
  '.......oo.',
  '..........',
];

/* ---------------- worn ---------------- */
const TINY_SHADES = [ // the Cool Gull's sunglasses (#1602): a brow bar, two dark lenses, a glint on each
  '..........',
  '..........',
  'oooooooooo',
  'owccoowcco',
  'oclddocldo',
  'oddddodddo',
  '.oddo.oddo',
  '..oo...oo.',
  '..........',
  '..........',
];
/* ---------------- event ---------------- */
const SNOWFLAKE = [ // the Christmas event's drop and currency (#1580): six arms with branches, a pale heart, glints of light
  '..c....c..',
  '.lwl..lcl.',
  '...c..c...',
  'l.lcwlcl.l',
  'cwclwwlccc',
  'ccclwwlcwc',
  'l.lclwcl.l',
  '...c..c...',
  '.lcl..lwl.',
  '..c....c..',
];

/** Every trophy, by name: its glyph and its mob's colour. */
export const TROPHIES: Record<string, Trophy> = {
  'Blue Shell': { col: '#5fb8f0', rows: SQUARE_SHELL },
  Snowflake: { col: '#5cb8ff', rows: SNOWFLAKE },
  'Hermit Shell': { col: '#e8b48a', rows: HERMIT_SHELL },
  'Crab Leg': { col: '#4a8ae8', rows: CRAB_LEG },
  'Crab Claw': { col: '#e8643c', rows: CLAW },
  'Green Shell': { col: '#4aa84a', rows: CONE_SHELL },
  'Red Shell': { col: '#f07a5a', rows: SPIRAL_SHELL },
  'Black Shell': { col: '#6a6a8a', rows: SPIKED_SHELL },
  'Rabbit\'s Foot': { col: '#f4eee4', rows: FOOT },
  'Bee Stinger': { col: '#f0c030', rows: STINGER },
  'Hare\'s Foot': { col: '#a8784a', rows: FOOT },
  'Rock Shard': { col: '#6a6878', rows: SHARD },
  'Ember Shard': { col: '#8a2a1a', rows: FLAME_SHARD },
  'Frog Leg': { col: '#5aa84a', rows: LEG },
  'Otter Pelt': { col: '#8a5a34', rows: PELT },
  'Shadow Pelt': { col: '#4a3a6a', rows: PELT },
  'Bat Crystal': { col: '#7ab8e8', rows: SHARD },
  'Hymn Sheet': { col: '#e8e8f8', rows: HYMN },
  'Coral Branch': { col: '#ff8a7a', rows: BRANCH },
  'Boar Tusk': { col: '#f0e8c8', rows: TUSK },
  'Wild Bristle': { col: '#5a3a24', rows: FUR },
  'Beetle Shell': { col: '#3a7a4a', rows: CHUNK },
  'Beetle Horn': { col: '#8a5a2a', rows: GOAT_HORN },
  'Rat Tail': { col: '#d8a0a0', rows: VINE },
  'Rivet Plate': { col: '#6a7a8a', rows: PLATE },
  'Mole Claw': { col: '#3a3440', rows: MOLE_CLAW },
  'Hedgehog Quill': { col: '#6a4a30', rows: QUILL },
  'Badger Pelt': { col: '#8a8a90', rows: PELT },
  'Poison Gland': { col: '#3a6ae0', rows: GLAND },
  'Goooat Horn': { col: '#e8e4dc', rows: GOAT_HORN },
  'Raaaam Horn': { col: '#8a8478', rows: RAM_HORN },
  Wooool: { col: '#f4f0e8', rows: FLEECE },
  'Slime Goo': { col: '#7ac04a', rows: GOO },
  'Bog Goo': { col: '#7a5a8a', rows: GOO },
  'Canopy Gel': { col: '#6ae08a', rows: GOO },
  'Vine Tendril': { col: '#3aa868', rows: VINE },
  'Glowing Sap': { col: '#4ae0d0', rows: GLOB },
  'Borer Shell': { col: '#3a5a58', rows: CHUNK },
  'Glowmoth Dust': { col: '#7af0e0', rows: WING_DUST },
  'Mushroom Cap': { col: '#b4508a', rows: CAP },
  'Spore Dust': { col: '#c8a8f0', rows: DUST },
  'Toadstool Cap': { col: '#d83a3a', rows: CAP },
  'Ruin Brick': { col: '#5a7a7a', rows: BRICK },
  'Sentinel Sigil': { col: '#8a7a4a', rows: SIGIL },
  'Hawk Feather': { col: '#8a5a34', rows: FEATHER },
  'Bat Wing': { col: '#5a3a6a', rows: BAT_WING },
  'Dream Dust': { col: '#c8b0e8', rows: WING_DUST },
  'Spectral Pelt': { col: '#d8e4f0', rows: PELT },
  'Crystal Shard': { col: '#7a6ac8', rows: CLUSTER },
  'Quartz Chunk': { col: '#e8dce8', rows: CHUNK },
  'Jelly Stinger': { col: '#e8a0d8', rows: JELLY_STINGER },
  'Blue Glob': { col: '#70a8f0', rows: GLOB },
  'Gull Feather': { col: '#f4f7fc', rows: FEATHER },
  'Tiny Shades': { col: '#5a7ab8', rows: TINY_SHADES },
  'Storm Feather': { col: '#8a94a8', rows: STORM_FEATHER },
  'Void Petal': { col: '#8a4ad8', rows: PETAL },
  'Thorn Branch': { col: '#d83a5a', rows: BRANCH },
  'Clockwork Cog': { col: '#a83a3a', rows: COG },
  'Windup Key': { col: '#a8803a', rows: KEY },
  'Brass Cog': { col: '#c8a040', rows: COG },
  'Mainspring': { col: '#5a6070', rows: MAINSPRING },
  'Tin Gear': { col: '#a8a8b8', rows: COG },
  'Plush Stuffing': { col: '#f0e8d8', rows: FUR },
  'Toy Brick': { col: '#e0402e', rows: BRICK },
  'Candle Stub': { col: '#c8a040', rows: CANDLE },
  'Burnt Wick': { col: '#d8443a', rows: WICK },
  'Puppet Strings': { col: '#8a2a5a', rows: STRINGS },
  'Wooden Joint': { col: '#a87a4a', rows: JOINT },
  'Felt Eye': { col: '#2a4a5a', rows: FELT_EYE },
  'Cloth Patch': { col: '#b48ad8', rows: CLOTH_PATCH },
  'Red Scale': { col: '#c8382a', rows: SCALE },
  'Blue Scale': { col: '#3a6ad0', rows: SCALE },
  'Black Scale': { col: '#4a4a5a', rows: SCALE },
  'Whelp Horn': { col: '#e8d0ff', rows: WHELP_HORN },
  'Old Pendulum': { col: '#7a4a2a', rows: OLD_PENDULUM },
  'Mirror Shard': { col: '#a8c8e8', rows: MIRROR },
  'Shadow Shard': { col: '#3a4a6a', rows: MIRROR },
  'Ray Fin': { col: '#5ad8c8', rows: FIN },
  'Storm Fin': { col: '#3a4a7a', rows: FIN },
  'Knight\'s Plate': { col: '#8a8e9c', rows: PLATE },
  'Blackened Plate': { col: '#3a3c48', rows: PLATE },
  'Cinder Fang': { col: '#5a4a46', rows: FANG },
  'Magma Fang': { col: '#a8401a', rows: FANG },
  'Star Dust': { col: '#fff0a0', rows: DUST },
  'Comet Shard': { col: '#6a7aa0', rows: COMET },
  'Frost Fang': { col: '#c8dcf0', rows: FANG },
  'Yeti Fur': { col: '#7ab0e0', rows: FUR },
  'Stone Wing': { col: '#7a7a84', rows: STONE_WING },
  'Bronze Wing': { col: '#a8803a', rows: STONE_WING },
};

/** A trophy's palette: the fixed letters, and its colour with a shade and a light. */
const palette = (col: string): Record<string, string> =>
  ({ ...FIXED, c: col, d: mix(col, '#000000', 0.35), l: mix(col, '#ffffff', 0.4) });

/** A trophy's icon as pixels: centred on the shared 12x12 frame, or the bare
 *  10x10 glyph when `bare` (loot on the floor). */
export function trophyGrid(name: string, bare = false): Grid {
  const t = TROPHIES[name], pal = palette(t.col);
  const size = bare ? t.rows[0].length : TROPHY_TILE;
  const g = newGrid(size, size);
  if (!bare) {
    // the frame: a 1px border with its corners cut, a white tile inside (as miscart.ts)
    for (let r = 0; r < TROPHY_TILE; r++) {
      const corner = r === 0 || r === TROPHY_TILE - 1 ? 1 : 0;
      fillRect(g, corner, r, TROPHY_TILE - 2 * corner, 1, '#000');
    }
    fillRect(g, 1, 1, TROPHY_TILE - 2, TROPHY_TILE - 2, '#fff');
  }
  const pad = bare ? 0 : (TROPHY_TILE - t.rows[0].length) / 2;
  t.rows.forEach((row, y) => [...row].forEach((ch, x) => { if (pal[ch]) fillRect(g, x + pad, y + pad, 1, 1, pal[ch]); }));
  return g;
}

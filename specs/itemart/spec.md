# Item art

Every item that enters the bag — gear, potions, trophies, misc — wears one icon: a **10x10 glyph on a 12x12 tile**. This spec covers that icon. What an item looks like in the world is out of scope, except that loot on the floor draws the same glyph bare, without the tile's frame.

## The shared tile

The tile is the one every item icon wears: a 1px border with its corners cut and a white tile inside. The glyph lives in the 10x10 inside it. Loot on the floor draws the bare 10x10 glyph, frame stripped.

## One glyph per tier, grown with the level

A gear tier's icon is **its own glyph**, not a palette swap of one shared shape. As the level goes up the icon gets bigger, fancier and more detailed:

- Low tiers may draw smaller than the 10x10 — an 8x8 glyph, say — so a first piece reads as a first piece. This is an example, not a rule.
- Later tiers fill the 10x10 more elaborately.
- The highest tier may overdraw the 1px frame by one pixel, wearing the full 12x12.

The growth is per tier and reads at a glance: the bag is ordered by level, and the icons must say so.

## Gear

The slot sets the silhouette family: a weapon is a single crossbow on the diagonal, armour a light courtly tabard, its trim and emblem richer with every tier. The tier sets its colours and its one detail mark.

Colours come from a shared palette, one outline colour across all icons, with tints deep enough to read on the white tile. A tier with no art of its own wears its slot's glyph, so a missing icon is never a blank.

## Other items

A potion wears its own art per type and tier. A trophy wears its own art, or the misc bag if it has none. Pet food and the misc bag wear theirs. Powders and scrolls wear the art described in [scrolling](../scrolling/spec.md). None of these grow with a level the way gear does.

## Adding art

Each item's art is a glyph grid — rows of palette characters plus optional mark pixels — held per item kind. Every entry is baked into the shared art sheet, and the bag picks an item's art by name, falling back to its slot glyph when the name has none. Adding a tier is adding an art entry; nothing else changes.
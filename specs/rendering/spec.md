# Rendering — Pixel Perfect, 16×16 Sprites

The game renders pixel perfect: every visible element is a 16×16 (or 16-multiple) sprite drawn at integer coordinates on a fixed 240×180 base-resolution canvas, upscaled by CSS with `image-rendering: pixelated` (nearest-neighbour). No element ever samples across a pixel boundary.

## Transformations

In-game objects, effects, and decor sprites are drawn at their natural size and orientation: never rotated, never scaled. Aside from the boss/elite size scale, foreground sprites (the player, decor, enemies, effects, and everything else in the world) are never squashed, stretched, or rotated; animations that need these looks are sprited — authored as dedicated frames at the shape they are shown in. Each sprite is authored at the size and angle it is shown at, so a 16×16 sprite occupies 16×16 device pixels on the base canvas.

- **Scale** is baked into the art, not applied at draw time: a bigger mob is a bigger authored sprite, not `drawImage(img, x, y, w * 1.5, h * 1.5)`.
- **Rotation** is baked in too: a diagonal arrow is a sprite drawn diagonally, not a horizontal sprite passed through `ctx.rotate`.
- **Exception — non-skill-icon HUD elements** (the HP/MP/EXP bars, the minimap, and other HUD chrome) may scale and rotate freely; they are UI, not world sprites. Skill icons are the canonical 10×10 and are drawn 1:1 (see Sprites).

## Sprites

- All sprites are authored on a 16×16 grid (the tile unit), built procedurally once at boot as tiny canvases with 1px blocks and drawn with `drawImage`.
- **Every animation is fully sprited.** Each animation — walk, idle, hurt, death, and every other pose — is a set of dedicated authored frames, not a body posed by a part-drawing routine. A new animation means authoring its frames. The player is drawn in layers (body, arms, head, face, hair, hat, crossbows), each hand-drawn per frame and stacked at anchors; layers are never rotated or scaled at runtime.
- **The player is drawn in layers** (back arm, body, head, face, hair, hat, front arm, weapons): each layer is hand-drawn per frame and stacked at that frame's anchors (a head offset and two hand points), so faces, hair styles, hats and weapons work in every pose without being redrawn per pose. Layers are never rotated or scaled at runtime, and a tint or fade applies to the stacked player as one.
- Tiles (grass/dirt, slope tops) are 16×16; each slope tile is one half of a 2:1 ramp, a full 16×16 cell whose surface rises half a tile.
- Ropes and ladders are 16×16 sprites tiled vertically between their endpoints; the sprite is centred on its tile (x at the tile centre, snapped to the 16px grid).
- Skill icons have one canonical size (`ICON`, 10×10: the glyph itself over a dark tile, no frame) and are never scaled: every screen (skill bar, skills screen, link help, menus) draws them 1:1 at that size, and layouts are built around it.
- The player wields two crossbows, one in each hand; at rest (idle) she holds them down at her sides.
- The player's sprite frame is 20×28, drawn over a 16×24 collision box with its feet on the box's bottom; mobs are sized to the grid (e.g. snail 17×14, hog 26×21) and drawn centred on integer positions. Every mob's collision box matches its sprite.

## Attack effects

Most skill effects follow the style of classic MMOs' Archer effects, as original pixel art: short multi-frame animations of glowing light (white-hot core, teal halo, soft outer glow) drawn additively. Quick Shot flashes at the crossbows with crescent swooshes and whips twin tracer streaks out to each enemy it hits (no flying projectile); arrows are thin glowing streaks that fly straight out horizontally (never rotated) and stop at the enemy they hit; hits flash a spiky starburst that collapses into an expanding oval shockwave and sparkle dust (bigger, green on crits); Rush Toss erupts a spiral horn of light from the ground under each target with dust at its base; Skyward Assault strikes as white-blue crescent swooshes; Rising Arrows rains a volley of yellow-green arrows down onto launched enemies with gold impacts; Bolt Flurry fires slower green bolts that burst green on hit; Feather Step opens green portal rings behind the player; a killed enemy vanishes in a soft dust puff; a level-up raises a gold pillar of light with rings and sparkles that follows the player. There are no free-floating particle/confetti effects: every effect is one of these baked animations. Damage numbers use the pixel font. Effects are pixel-snapped like everything else.

## Coordinates

- World geometry snaps to the 16px tile grid, so platform/slope destinations are integers.
- The camera translates by rounded pixels; entity draw positions round to integers.
- Partial tiles (block edges) crop the source and destination by the same integer amount, so tiles are never resampled.
- Pixel-font text always starts on a whole pixel (centred text never lands on a half pixel).
- 1px UI strokes use the +0.5 offset convention so lines land on whole pixels.

## Draw order

Sky gradient → floor platforms → ropes/ladders → portal → mobs (with HP bars) → arrows → player → effects → floating damage numbers (a multi-hit's numbers stack upward on the enemy, one line per hit, each appearing an eighth of a second after the one below; a cast's stack is as many lines as the hits it lands and stays whole while the next cast starts; they drift up slowly) → the day/night tint over it all, with the emissive lamps and fires redrawn on top → HUD overlay.

The skill bar shows a distinct pixel icon for each slot's active skill, so taking an upgrade changes the slot's icon; every skill, upgrade and passive has its own icon.

A minimap in the top-right corner, under the skill bar, shows the whole floor at 1:10: platform tops (the ground as a band), ropes and ladders, the portal, enemies as red dots, other players in their own tint, you in gold, and a faint box for the part of the floor on screen. It's hidden behind the main menu and the pause menu.

HUD numbers (HP, MP, EXP) are compact: plain below 1000, then shortened with K/M (e.g. 1.2K), rounded down so a bar never reads full early.

## Day and night

The world runs on a purely visual day/night cycle: one real minute is one in-game hour, so a full cycle runs every 24 minutes of real time. The clock derives from the wall clock itself — every client carries the same hour at the same instant, with nothing to sync between them — and the cycle keeps running through pauses and menus, because wall time does not stop. The in-game time is shown as a 24-hour clock ("HH:MM") to the right of the place name in the HUD, running at the world's own rate. The finished world is tinted as one picture by a single full-screen multiply pass: clear daylight carries no tint, night carries a deep moonlit blue that dims and cools everything, and dusk and dawn pass the world through warm oranges. The interface draws over the tint, so the HUD and windows stay bright at any hour.

The cycle is off for now — the night read too dark — until it returns lighter, a slight darkening and tint. While it is off the world carries no tint and the HUD shows no time; the whole system sits behind one switch.

An area may define a night table: when the clock says night — 20:00 until 05:00 — its floors field that roster instead of their own, and the area's boss and its summons follow the same table. An area without one fields its own roster at every hour, and there is no global night rule: the change is local to opted-in areas, and which areas get a table is a per-area content call. The swap follows the clock itself, whether or not the tint cycle is on.

Lamps and fires are the exception: the art pipeline marks a glowing piece's glowing pixels as emissive — a second baked image of only those pixels — and they are drawn back over the tint, so the lights stay bright while the world dims. Nothing about the cycle affects gameplay.

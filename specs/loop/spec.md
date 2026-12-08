# Game Loop — a Fixed 30 Hz Simulation

The game world runs at a fixed 30 steps a second, on every display and at every setting. Movement, physics, timers, cooldowns and animation clocks all advance in whole steps of 1/30 s; nothing in the simulation depends on the display's refresh rate or on how often the screen is drawn.

## Stepping

- Each display frame adds its real time to a clock and runs as many whole steps as that clock holds, carrying the remainder to the next frame. A fast display runs a step every few frames; a slow one runs several in one frame.
- A frame's time is capped, so a stalled tab or a breakpoint never fires a burst of catch-up steps.
- Behind the title menu the world holds still and the time is dropped.
- A key tap counts once: the first step after it sees it, and no later step of the same frame does. Taps between two steps are never lost.

## Drawing

Drawing never changes the world. A frame shows either the latest step as it is, or the world blended between the last two steps by how far the clock has run toward the next one. Blending is for the eye only: the blended values are put back once the frame is drawn, and anything that jumped (a warp, a respawn) is drawn where it is rather than swept across.

The FRAME RATE setting picks how the 30 Hz world is drawn:

- **30** — the screen redraws only when the world steps, showing each step as it is: no blending, a crisp 30 Hz cadence.
- **60** — the screen redraws up to 60 times a second, blended between steps.
- **UNLIMITED** (the default) — the screen redraws on every display frame, blended between steps.

The setting is saved with the other settings. Menus over a held world keep redrawing at every setting.

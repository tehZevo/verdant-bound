# Mobs

Every enemy is a specific creature, not a species stretched over the floor it happens to stand on. A **Garden Snail** is a Lv.1 snail on the first floor of the Whispering Woods and on the last; a **Wild Boar** is a Lv.9 boar wherever it turns up. Its stats come from its own entry in the roster, so it can be tuned, named and asked about as one thing.

## What makes a mob

An entry in the roster fixes all of the following:

- **name** — unique across the roster; no two mobs are a "Garden Snail".
- **level** — the mob's own, and the single source of its HP, damage, EXP, the coins it pays and the gear it drops.
- **species** — its share of the level curve: HP and damage multipliers, giving each area a light and a heavy creature. Its HP share also scales its EXP: an enemy with 1.3x HP pays 1.3x EXP.
- **build** — size, speed, colour, and whether it flies.
- **drop** — its trophy, unique across the roster: no two mobs drop the same item, so a trophy always names the mob it came from.
- **areas** — where it lives. A variant (a Green Snail, a Ram) belongs to its base's areas and wears its base's art.

## Scaling

HP and damage grow along one exponential Lv.1 → Lv.100 curve shared by every mob, shaped by the species multiplier. An **elite** is the same creature at the same level, scaled up — bigger, tougher, worth more EXP — rather than promoted a level.

A mob's damage is a roll of 50–100% of its level's maximum, so two mobs of a kind don't hit alike.

## In an area

An area's level band is a short run of levels, and its small mob set sits at spread points within it: the lightest at the bottom, the heaviest at the top. The area's **boss** is the top walking row of that set, grown huge, and keeps that row's level.

## Spawning

A floor's platforms share one **mob budget**: the sum of their default group sizes. A fresh floor starts with every platform at its cap, and a wave arrives on a single global timer, bringing half of what the floor is missing from that budget. Platforms below their minimum fill first, and whatever the wave has left lands on platforms picked at random.

- **A minimum per platform.** Every platform keeps a floor of enemies (half its default group) even when you strip it, so the floor never goes quiet.
- **A maximum per platform.** No platform runs past its ceiling (half again its default group) however long you leave it.
- **One global respawn clock.** A single interval drives the whole floor — no per-platform timers, and nothing that speeds up with how fast you kill.
- **A capped total.** Because the budget is shared, the mobs on one platform come at the expense of the others, which is what pushes you to circulate rather than camp.

The boss and the training dummy sit outside the wave; boss floors and towns use the same cycle as the combat floors.

## Why

The roster is the game's enemy list — 100-odd creatures, each individually tunable and nameable — rather than a handful of species re-skinned by floor.

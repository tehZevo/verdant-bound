# Scrolling

A trophy sink with a light power chase: trophies crush into powders, powders buy scrolls, and scrolls upgrade gear. It adds some build customisation but is not a second progression system. The pieces are the items (powders and scrolls), the blacksmith who crushes and sells, and the upgrade screen that applies scrolls.

## Powders

Three stackable powders: **Might** (red), **Ward** (blue) and **Grace** (yellow).

Every mob's trophy crushes into one powder, by a rule anyone can check by looking at the mob:

1. **Its hits decide first.** A mob that burns gives Might; a mob that chills gives Ward.
2. **Otherwise its colour does.** Red and orange give Might. Blue, purple and dark greys give Ward. Yellow, green, brown and pale greys or whites give Grace.

A trophy crushes into a flat amount of powder — one, or two from a mob of Lv.61 and up. Every stretch of the climb should offer all three powders; if a roster change leaves one missing for long, revisit the roster or the mob's colour, not the rule.

## Scrolls

A scroll has a **line** (what it boosts) and a **tier** (its chance). Each line is bought with powders; its recipe names the powders it costs — singles are the pure lines, pairs the hybrids, and no line costs all three:

| Line | Powders |
|---|---|
| Attack | Might |
| Defense | Ward |
| DEX | Might + Grace |
| VIT | Might + Ward |
| WIS | Ward + Grace |
| Lifesteal | Might + Ward |
| Crit | Might + Grace |
| Evasion | Ward + Grace |
| Burn | Might + Grace |
| Poison | Ward + Grace |
| Chill | Might + Ward |

Tiers are **100%, 60% and 30%** success: the rarer the success, the bigger the gain. A scroll costs its tier's price in powders, split evenly across the colours its recipe names: a pure line pays it all in one colour, a hybrid half in each. Two **dark** tiers are reserved for dark scrolls; their failure rule is not designed yet, nothing hands them out, and the blacksmith does not sell them.

## The blacksmith

The blacksmith runs one counter over the system, in three tabs: **CRUSH** — the trophies you carry, crushed into their powders; **SCROLLS** — every line at each tier he sells, for powders; and **GEAR** — for gold.

His gear stock follows the town's level band: three consecutive steps of the gear ladder around the town's own mob level — the step below, that step, and the step above — sliding inward at either end of the ladder, so there are always three and each town's stock is fixed. Gear is the blacksmith's trade; general shops no longer sell it.

## Icons

- **Powder:** one heap shape for all three, in the powder's colour, with a glint above that names it: a crossed spark (Might), a ring (Ward), scattered twinkles (Grace).
- **Scroll:** one shape for every scroll: a sheet between two rolls, a diamond rune on the sheet, knobs on the rolls. The rune and knobs wear the **line's** colour — the stat lines each take a hue of their own; the status lines (burn, poison, chill) weave two shades of their element so they read as one family. The parchment wears the **tier**: pale blue (100%), orange (60%), cream (30%); slate and violet for the two dark tiers. Tier colours stay soft or neutral so no line's rune vanishes on any sheet.

Powders and scrolls are not sold to the shop.

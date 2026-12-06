# Status Effects

Three elemental statuses exist: **poison** (damage over time, a long while), **burn** (heavier damage over time, briefly), and **chill** (slows movement). Only one of each kind runs on a target at a time.

## Stacking

A new dose of a status already running **adds a stack and restarts its timer**, up to 3 stacks; damage and slow grow with the stacks. A dose that is already running and longer than the new one keeps its remaining time. A dose can carry its own strength and duration rather than the kind's defaults (Ember Rain's burn carries its own rate, and lasts as long as a plain burn).

Damage-over-time ticks once a second. Poison and burn never take a target below 1 HP.

## Who inflicts what

**The area you are in decides what enemies inflict on you.** Each area carries one element — poison in the Murky Swamp and Void Garden, burn in the Mushroom Grotto and Ember Wastes, chill in Mirror Lake and the Frozen Summit — and a mob that touches you has a chance of applying it. Towns carry no element.

**What your own damage inflicts belongs to the skill, not the area.** An arrow fired in the Swamp is not poisoned; Ember Rain burns because Ember Rain burns. An area's element is the enemy's toolkit, not a global enchantment on your bow.

## Display

Your own active effects show as icons with timers over the HP bar; an enemy's show as coloured pips. The colour identifies the element, not the stack count.

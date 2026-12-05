# Combat

Attacks target a compact hitbox in the facing direction (a short reach in front of the player, about body height); projectile attacks land their hit when the shot reaches the enemy (Quick Shot has no projectile and hits instantly); multi-hit skills re-evaluate the box each tick, like classic MMO attack frames. Damage scales with the player's WAR stat (level and DEX), a passive multiplier, and Fervor, with ±8% variance and a 15% base crit rate (×1.5) that rises with LUK. Hits show floating damage numbers (gold when crit) and a brief hit flash.

## Core curves

The numbers below are the targets that shape every stat; mob HP, mob damage, and the player's WAR/HP all scale to keep these true across the level range.

| | Lv.1 | Lv.100 |
|---|---|---|
| Your damage per hit | 10–20 | ~100k |
| Attacks to kill a mob | ~3 | ~10 |
| Hits to die to a mob | ~10 | ~3 |

So early game is a few solid hits each way, and by Lv.100 you trade heavy blows in a short fight. The base attack that drives these is the weapon's watt scaled by DEX (see the WAR spec / #499).

Mobs patrol their platform and ignore the player until attacked; once hit, a mob chases the player. Touching any mob hurts; contact means the visible sprites overlap. Killed mobs give EXP (no floating EXP number). A mob's EXP depends on its level, not the player's; for now a mob's level is the floor number, so out-levelling a floor slows your levelling and climbing speeds it up. Most platforms (and the ground) are spawn zones holding a group: 4 enemies on the shortest platforms, up to 8 on the longest (the ground holds 4); enemies return in periodic waves that top every zone back up to its max, never beyond. Mobs patrol within their own platform and never leave it, turning back at its ends; a chasing mob whose player is off its platform goes back to patrolling instead of waiting at the edge: they can't walk, be pushed or be knocked off its edge, and a launched mob only ever lands back on its own platform (it passes through any other). Mob strength is keyed to the floor (higher floors, tougher mobs): Garden Snail → Boar → Wisp → Iron Hog.

A mob does not die the instant its HP empties: it takes the hitstun of the blow that killed it — the flinch and knockback play out — and falls when that ends. A mob a rush is carrying follows the same rule, staying upright and travelling with you until the carry ends. Hitstun and knockback ride a cast's first connecting hit, and only when it lands the enemy out of hitstun: the stun runs its course once applied, and neither its later hits nor any cast that lands inside it refreshes it or moves the enemy.

Rush Toss slides the player a short way forward along the ground (no hop) and launches mobs airborne; airborne-targeted hits gain a 30% bonus. The player has invulnerability frames after taking a hit, and death revives at the floor's ground slab.

HP and MP regenerate in small ticks (5% of max every 5s). HP doesn't regenerate in combat, i.e. within 5s of attacking or being hit; MP always does.

# Skills

The attack keys are Z (main), Q, W, E and R, plus movement keys. Some slots upgrade in place when a stronger skill unlocks:

- **Z:** Quick Shot (free at Lv.1) raises the two crossbows for a tenth of a second, then hits the closest enemy in range ahead twice (80% per hit, no projectile) with a small recoil, and follows through (about 0.4s in all). Double Shot (Lv.1, 1 SP) upgrades it to hit the 4 closest enemies twice (still 80% per hit, so it's about packs, not harder hits), and Bolt Flurry (4th job) upgrades Double Shot into a stunning burst. The slot fires the deepest upgrade taken.
- **Q:** Rush Toss slides the player forward, scooping up the enemies in the way (and any just behind you) and pushing them along in front, standing on their own platform; nothing is launched during the slide. The strike lands when the slide ends, hitting the carried enemies and those around where you stopped and launching them airborne; it hits at most 6 enemies. The slide never carries you off a platform: it stops at the edge, and the strike lands there. (Down + Q strikes in place, no slide.) It is a launcher: it opens the link window that W fires into. Its 4th-job upgrade, Electric Blitz, replaces it on the same key.
- **W:** the link skill. Rising Arrows fires arrows at the launched enemies; it is a separate key from Rush Toss, not a branch of it, and both are learnable. It upgrades in place to Skyward Assault, which warps the player straight up, well above the launched enemies (half again past the highest one; no horizontal movement), hovers there for about half a second striking every enemy still in the air, then drops with normal gravity.
- **E:** Ember Rain (mid-air only) gives you a small upward bump (no hover: you keep drifting and fall right after) and rains arrows straight down into a narrow column beneath you, hitting every enemy in it (not ones off to the side) and setting them burning for a few seconds (a damage-over-time that stacks with repeat casts). Its cooldown is short. **R:** Trefoil Tempest spends 10 Fervor (no cooldown of its own) to sweep a storm up and around you, striking every enemy it passes.
- **C:** Jump keeps running momentum. **D:** Feather Step is the air move.

Link skills can only be used right after Rush Toss, once per Rush Toss: W, or the basic attack (Z), during the link window fires the link skill. A link pressed while Rush Toss is still playing is queued and fires as soon as Rush Toss finishes. A link bypasses cooldown and use time and stacks Fervor.

Skills are learned or not learned — no ranks. Each is one big, readable effect, and the depth comes from choosing which skills to take, not from levelling an individual one. New skills and slot upgrades are bought with SP, earned every 5 levels and spent from the pause menu (see progression); an upgrade replaces the base skill on its key, so it's never a step back. There are about 20 SP by the level cap, a few short of maxing everything, so players make some real choices without facing a long list.

Passives have no key and are learned and ranked through the same picks: Fervor makes each Fervor stack worth more.

Attack skills have a short use time during which no other skill or movement input works; a link skill bypasses it. Jump and Feather Step have no use time.

A skill's use time is the **whole time it commits the player**: every phase of the move — the leap, the hover, the slide, the arrows flying out and landing — fits inside it, and a skill linked off it fires at the end of it. One number per skill, so raising it slows the entire move and lowering it speeds the entire move up.

## Timing layers

Three clocks decide how a skill feels. They are independent: changing one must not change the others.

1. **The lock** — how long the player can't act: the skill's use time plus its recovery (`use` + `delay`), or the use time alone for a link. A 0.4s use with a 0.2s delay commits 0.6s. Exceptions are rare and belong in the skill's own spec.
2. **The numbers** — every hit's damage number comes out at the same cadence, one every 1/8s, whatever the skill and whatever the hit count. They may outlast the lock.
3. **The animation** — the skill's own animation, fixed, and unaffected by any passive. Twin Echoes doubling a skill's arrows adds more numbers, not a longer or busier animation.

## Twin Echoes' numbers

Twin Echoes fires a second arrow for every arrow the skill shoots, at 60% damage. Each of those extra hits is its own damage number, so the cast's stack grows with the arrows: a doubled skill throws a stack **twice as high**, one line per arrow, at the same 1/8s cadence. The stack is the whole cast's — the shadow archer's arrows ride on top of the skill's own, not in a parallel column beside them — so the height you read off the mob is the number of arrows that landed, and a crit in the second half of the stack is gold among the orange.

Every active skill costs MP, scaled by job tier: each tier's skills cost more than the tier below and less than the one above, so a skill's price tells you roughly where it sits in the run. Within a tier, cost scales with impact — longer cooldown and more power cost more MP; the no-cooldown main attacks sit at the bottom of their tier. Passives cost no MP.

Using a skill doesn't announce its name on screen.

## Unlock grouping

Skills unlock in four job tiers, each covering a level range: **I Archer (1–10)**, **II Fleetfoot (10–30)**, **III Windrunner (30–60)**, **IV Stormcaller (60–100)**. A skill belongs to exactly one tier and becomes learnable at that tier's base level; you acquire it by spending SP on it in the pause menu.

Reaching Lv.10, 30 or 60 only makes you eligible for the next job: you take it by visiting the **Sage** (an NPC in his own town: the Fleetfoot trainer in Reedmouth, the Windrunner sage in Mossgate, the Stormcaller expert in Gearholm; each gives only his own job, so a skipped advancement is taken back in its town, and RESKILL and RESTAT are offered by all three), which unlocks that job's skills and raises your max HP and MP: +5% at the 2nd job, +10% more at the 3rd, +15% more at the 4th (+30% in all). Until then the job's skills show "SEE THE SAGE".

- **Job I — Archer (Lv.1–10):** the starter kit, available from character creation.
- **Job II — Fleetfoot (Lv.10–30):** the second job's wave of skills.
- **Job III — Windrunner (Lv.30–60):** the third job's group (with the job's SP bonus).
- **Job IV — Stormcaller (Lv.60–100):** the fourth job's group (with the job's SP bonus).

Which skills sit in each group is deliberately left open for now and will be decided as the build evolves; what's fixed is the cadence — four unlock moments, one per job tier. The target is **3 / 5 / 7 / 9 skills** for jobs I–IV, counting passives and slot upgrades as separate skills. The kit currently sits at 3 / 5 / 6 / 7, so the fill-out is one more in job III and two more in job IV. Skill upgrades (new forms, skills that build on another skill) are generally not unlockable in the same group as the skill they build on, so mastering a base skill and discovering its replacement are separate moments.

SP is awarded to fund each group as it opens, sized so the skills in a group are affordable when it unlocks, with enough total SP to max most (not all) of the tree by the level cap.

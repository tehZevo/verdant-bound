# World Map

The world is a **graph of towns joined by paths**, not a linear run. A town is a junction: no path owns it, and any number of paths may start or end there. The shipped map happens to be a tree, but nothing about a town requires exactly two ways up — a town can lead into one area, four, or none.

Growing the graph past a tree is on the table: two or more areas running into the same town, so a run can take a route that is not simply "the branch I did not pick last time", and so a quest or NPC can ask you to backtrack to a town you passed through.

A **path** is a run of combat floors climbed one way, from its start town up to its end town. Each path declares its own:

- **name** — the area name ("Whispering Woods"), which supplies the tileset, the enemies and the area's status effect
- **floors** — how many, from 2 to 9, so areas differ in length
- **level band** — the enemy level on its first and last floor, spread evenly between
- **layout mix** — the weights for the shared floor layouts (stack, zigzag, open); a layout left out never rolls

Paths are grouped into the four job tiers by level band. The shipped map spans Lv.1 to Lv.70: five-level areas climb straight to the hub at Lv.60, which forks into two branches; nothing exists above Lv.70 yet.

## Places and travel

Where you are is a **Place**: a town on its own, or a path plus a floor number (from 1). The HUD shows "Whispering Woods 3", or a town's own name.

- A floor is a single screen-wide level (see the platforms spec); you climb a path by taking the portal on top of each.
- A path's last floor is the **boss floor**; the floor after it is the next area's first at a **seam**, or the end town otherwise.
- A **seam** joins two areas with no stop between: the climb flows from one area's last floor into the next's first. Seams are data on the graph, so border logic reads them like any other link. A town's ways up lead only into the first area of a run — a seam area is reached by flowing into it, never by a portal from town.
- Every town keeps a **way down** to the town below it in the layout, so backtracking is one portal regardless of how deep you are.

## Doors

Every portal in the world is a **door**, and there are exactly two kinds:

- A **way up** leads from a town into an area, or from one floor of a path to the next. It wears the rising portal art. While the floor's boss is still alive it stands sealed and dark; a way down is always open, even with a boss up.
- A **way down** leads to a fixed destination: the **town below** in the layout — a path's start town, whichever way you climbed into the floor. There are no memory doors: nothing means "the last town you came from". A way down always wears the **red look**, the way-back tint (#1313).

A town's way down stands up on its highest level; a **rest** (the small town plan: shop and quest board only) has no warp pedestal — its one way down stands free on the ground where the pedestal would have been, and the rest charges nothing to use it. Driftwood is the exception (#1763): a rest whose dais keeps a warp pedestal like a full town's — sealed and dark until the run has reached another town, and for the fee once it has. A full town keeps its **warp pedestal**: the plinth in the square whose portal offers the towns you have reached for a fee (see warp.ts).

The vocabulary is fixed: *way up*, *way down*, *the red look*, *warp pedestal*, *rest*. "Back portal" is not a concept in the game.
- **Towns are the save points.** A save resumes on the latest town at or below your saved floor.

## Stability

Towns and paths have short fixed ids (`woods`, `driftwood`) that room names, floor seeds, saves and portals use, so a place's id never shifts when the map grows. Adding an area means adding a town and a path; it does not renumber anything.

## Reachability

A path is reachable from a town's portals when its area has a backdrop. The backdrop-less maps stay in the list for the dev menu, which warps to towns directly, so they remain testable.

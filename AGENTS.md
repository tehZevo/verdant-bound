# The Archer

A vanilla-TypeScript, canvas-based vertical platformer (classic MMO-flavoured archer climbing a tower). No framework, no runtime deps: `esbuild` bundles `src/main.ts` to `dist/bundle.js`, which `index.html` loads through the small loading-screen bundle `dist/boot.js` (`src/boot.ts`).

## Commands

- `npm run typecheck` — `tsc --noEmit`
- `npm run build` — typecheck + bundle to `dist/bundle.js`
- `npm run build:single` — `npm run build`, then inline the page, both scripts and the font into one self-contained `dist/verdant-bound.html` that runs from a double-click (file://, no server, no external requests); dev keeps the split build
- `npm test` — bundles and runs `test/smoke.ts` then `test/mechanics.ts` under Node (headless; `src/runtime.ts` supplies canvas/audio shims). Mechanics checks are seeded and short; keep the whole run to about a second, no long fuzzing.
- `npm run watch` — esbuild watch mode
- `npm start` — static server on :8000
- `npm run bake` — write the PNG sheets for skill effects (`assets/fx`) and enemies (`assets/mobs`) and tilesets (`assets/tiles`), plus scenery (`assets/art`), and the generated index of them all, `assets/sprites.json`, from their generators
- `npm run pace` prints roughly how long levelling takes (per level and in total, Lv.1 → 100) from the game's own damage, enemy HP, EXP and spawn formulas. It reads the live `SKILLS`, `MOB_TYPES`, `PATHS`, `LV_1_HP`/`LV_100_HP`, `weaponWatt` and `killsToLevel`, and measures the floor mob budget from generated layouts, so it tracks tuning changes automatically — keep its model in step with the code (e.g. if DEX growth, the AP-per-level rate or the `killsToLevel` curve changes, mirror it in `scripts/levelpace.ts`). Its supply model mirrors `spawnWave()`: each `P.WAVE_EVERY` wave brings half of what the floor is missing, so an emptied floor refills at about half its budget per wave; if that refill rule changes, update `SUPPLY` in the tool. Options are listed at the top of `scripts/levelpace.ts`. Run it after changing anything that moves the pace (enemy HP or EXP curves, skill damage, gear watt, stats, spawn caps or wave timing); when changing a skill, weigh its pacing impact on the averaged rotation as part of the change, not only after the fact. Check that a full run stays short and replayable, and that late enemies still take a sensible number of hits; its `--hp100` and `--kills-last` flags try new curve ends without editing code. A pace number that moves as a side effect of a change does not gate merging that change — merge on the change's own merits — but keep the tool current so the pace can be confirmed on request.
- `npm run fxpreview -- [name...]` — render effects' frames, scaled up, to `.tmp/fxpreview.png` for reviewing the art

## Releasing

`npm run release` (patch), `npm run release -- minor` or `-- major` bumps `package.json`, commits, tags `v<version>` and pushes; CI builds the tag and publishes it as a GitHub Release, with two assets: `verdant-bound.zip` (the site, which the Deploy workflow picks by name) and the single-file `verdant-bound.html`. That release is what serves `tehzevo.github.io/verdant-bound/` — the Release workflow dispatches the Deploy workflow at the end, since a release made with `GITHUB_TOKEN` does not chain to one on its own. Pushes to `master` go live at `/verdant-bound/dev`, so merging a PR is not a release. A `v1.2.0-beta.1` tag marked as a pre-release on the Releases page is the candidate for the next version: it publishes to the root when ticked as latest, and the plain `v1.2.0` supersedes it.

## Testing in the browser

`npm start` serves `dist/` on :8000; `window.game` (and `window.archer`'s `gainExp`/`gotoPlace`/`net`/`boost`) are exposed from `src/main.ts` for poking at the running game. Don't walk the archer across a town to reach an NPC when you only need to see a window: set `player.x`/`player.y` (`y = npc.y - player.h`, plus `onGround = true`) beside the mob in `game.floor.npcs`, then press its key, or flip the window's own `open` flag. Likewise seed a scenario by writing `game`/`player`/`wallet` state, `localStorage.setItem('verdant-bound:save', ...)` before a reload, or `archer.gotoPlace(TOWNS.find(...))` — it is far quicker than a dozen screenshots of walking, and it exercises the same code paths.

## Worktrees and node_modules

Do branch work in a git worktree under `/tmp`; never create worktrees anywhere else. Link the worktree's `node_modules` to the main checkout's real install by absolute path (`ln -s /home/zevo/Dev/verdant-bound/node_modules`); relative links get the depth wrong and end up broken or pointing at themselves. Never commit `node_modules` in any form, link or directory. If the main checkout's `node_modules` is ever a symlink, delete it and run `npm ci` there.

## Baked sheets

The archer is drawn at runtime from layered cels (`src/layered.ts`, sketched in `specs/rendering/player-sketches/`), recoloured per look. Scenery (props, town decor per palette, backdrop layers, the portal) ships as one PNG per piece in `assets/art`, baked from `src/artsheets.ts`'s ART_GEN. Tilesets ship as PNG atlases in `assets/tiles` (each distinct piece once per piece size, with `assets/sprites.json` indexing every autotile/slope/decoration piece to its cell; baked from `src/tilebake.ts`). Enemies ship as PNG sheets in `assets/mobs` the same way (walk/flap frames then the hurt pose, baked from `src/sprites.ts` / `src/mobart.ts`; recoloured variants are derived from their base's sheet at runtime), and every enemy's death ships as its own strip in `assets/mobs/death` (baked from `src/deathsheet.ts`). Skill effects ship as PNG sprite sheets in `assets/fx` (one strip per effect, facing right, drawn additively). They are baked from the procedural generators in `src/fxsprites.ts`, which stay in the tree as the authoring source. To add or change an effect, edit its generator, run `npm run bake`, and commit the PNG along with the generated `assets/sprites.json` (every sheet's file, frame size and origin; never edit it by hand). `src/baked.ts` reads it, swapping each file for its bundled URL: the bundle pulls in every `assets/**/*.png` through a glob plugin (`scripts/pngglob.mjs`, used by both `scripts/esbuild.mjs` and `vitest.config.ts`). The smoke test fails if a sheet no longer matches its generator. An effect that isn't baked still runs its generator at runtime (see `src/fxsheets.ts`).

## Tests

Keep the suite minimal and high-value; aim to shrink it as the game stabilizes.

- **One check per behavior.** Group the assertions that prove one behavior (a value, its effect, its timing) into a single `check` with a detail string, rather than a check per field.
- **Test the contract, not the implementation.** Assert the player-visible rule (the `linksInto` grammar, the damage, the cooldown), not every internal field that happens to exist today.
- **Representative over exhaustive.** Cover each source of a family (one launcher, one aerial, one finisher) rather than every pair in a matrix: the `SKILLS` table is the spec, the tests spot-check its rows.
- **Group tests logically.** Each numbered file in `test/` is one feature group: keep every check of that feature in its file (no `-2` sequels), group related checks into blocks that read like the feature's rules, and merge files whose features belong together.

## Planning

Work is tracked in GitHub issues (https://github.com/tehZevo/verdant-bound/issues), not a TODO file. Three labels call out items that need a human touch:

- **art** — best done by an art-capable model or a human eye: only when a sprite has to be edited (tiles, enemies, players, icons, skills, text, etc). Movement or timing of existing animations is not art. **If an issue requires sprite work, it MUST be tagged `art`** — and a missing sprite is sprite work: when an issue needs art that does not exist yet (a new sprite, tile, building interior, or icon), that issue requires sprite work and is tagged `art`.
- **design** — needs human validation of a naming/feel call before implementation.
- **sound** — needs sound design work.

Check the labels before picking up an item; plain issues are straight-ahead engineering. Never pick up an `art`, `sound`, or `design` issue unless the user specifically asks for one.

Never create an issue with open questions (an open section, an unsettled mechanic, placement or wording): ask the user first — one question at a time — and fold the answers into the issue. An issue is self-contained and ready to pick up.

Before starting an issue, assign yourself to it (`gh issue edit <n> --add-assignee <you>`) so parallel work is visible to everyone. Skip issues that already have an assignee — pick an unassigned one instead.

Do not create new labels without human approval — if a third category seems useful, ask the human first rather than inventing one.

When an issue is picked up, link the PR to it (`Fixes #<n>` / `Closes #<n>` in the PR body, or `gh pr create --closes-issue <n>`) so the issue closes automatically when the PR merges. One PR per issue; if a PR only covers part of an issue, say so in the PR body and leave the issue open.

## Conventions

- All game state lives in the `game` / `player` singletons in `src/state.ts`; systems (`update`, `physics`, `combat`, …) mutate them.
- The world is tile based: geometry snaps to the 16px `TILE` grid (`src/config.ts`) and sprites are 16×16 drawn at integer coordinates.
- Tuning constants live in `src/config.ts` (`P`, `WORLD`, `SKILLS`, `MOB_TYPES`), not inline.
- Debug keys: `[` levels up, `]` warps to the next floor. Esc pauses.
- Menus and windows drive on four keys — Up/Down, Left/Right, Z, Esc (see `specs/input/spec.md`). Add a fifth only with the human's approval.
- Types are declared in `src/types.ts` and imported with `import type`.
- Shelving or hiding content is not deleting: keep the data (definitions, art, drops) until explicitly asked to remove it.

## Skills

- Every skill is a single purchase: there are no ranks.
- Every skill costs 1 SP.

## Code style

- Prefer clean, concise, DRY code: factor out repetition into small, well-named helpers instead of copy-pasting.
- Avoid tricks: no clever one-liners, obscure language features, or hacks where a plain, readable version works.
- Don't continue complex patterns just because they exist: when touching convoluted code, simplify it rather than extending it.

## Specs

Design specs live in [`specs/`](specs/). Agents must not update the specs except by explicit user request. Before planning a new feature or updating an existing one — before writing the issue, not after the code reads ambiguously — read the spec for it (and any related spec) and keep referring back to it during the work so the implementation matches the intended behavior. The specs describe the target design, which is often more generous than today's data: `world/spec.md` says the map is a graph of towns joined by paths, so a town already leads into several areas, and a type with singular fields (`Path.from`) does not mean the world is a straight tree. Organize them as follows:

- **Group by feature or concept** — each spec is one directory under `specs/` named for the feature it describes (e.g. `specs/platforms/`, `specs/skills/`).
- **One `spec.md` per directory** describing the *target behavior* — what the feature should do from the player's perspective, not how the code is structured.
- **Be concise.** A spec is a short statement of intent (a paragraph to a page): the rules, the invariants, the edge cases that matter. Skip implementation walkthroughs, code listings, exact tuning values, and history — the code is the reference for those.

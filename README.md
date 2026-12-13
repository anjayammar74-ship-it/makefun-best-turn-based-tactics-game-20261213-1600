# makefun-best-turn-based-tactics-game-20261213-1600

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/anjayammar74-ship-it/makefun-best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/anjayammar74-ship-it/makefun-best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

# Emberfall Tactics

A complete turn-based tactics game in the browser: five heroes, three
chapters, one sunken bell. The drowned are walking east of the river — hold
the bridges, use the pines, and silence the Bellkeeper.

![Emberfall Tactics — the ford](screenshots/1-cover.jpg)

## Play

```sh
node serve.ts          # then open http://localhost:8080
```

No build step, no dependencies, no network requests: `game/index.html` and
its ES modules are the whole game. Canvas 2D art and WebAudio sound are
generated in code; there are no image or audio assets.

## How it plays

- **Grid tactics, honestly previewed.** Click a hero — blue tiles are the
  move range (terrain costs included), red brackets are strike targets.
  Hovering a foe opens the combat forecast: damage, hit chance after cover,
  crit chance, and exactly what the counterattack will do to you.
- **Five classes that combine.** Bram the Warden guards adjacent allies with
  Shield Wall; Sylvi the Ranger shoots 2–3 tiles and pierces cover; Tomas
  the Lancer charges for +4 after a 3+ tile run; Mira the Pyromancer burns a
  whole cross with Ember Nova; Odette the Cleric mends 10 HP or smites.
- **Terrain is the plan.** Pinewood gives cover (−25% to be hit), high
  ground adds +15% hit, rivers funnel everyone onto bridges, ruin walls
  block shots, shrines heal, ember vents burn whoever camps on them.
- **An enemy that thinks.** The hollow score every reachable tile — expected
  damage, kills, cover, distance, not ending surrounded; acolytes mend their
  wounded, spitters keep range, the wounded fall back.
- **A campaign that ends.** Three chapters (the ford, the tollhouse ruins,
  the Sunken Bell), experience and levels carried between them, par turns,
  score and an S/A/B/C rank on every victory. Defeat retries the chapter
  with levels kept.
- **Readable at a glance.** Initiative strip (turn order, spent and fallen
  marked), danger-zone overlay (D), battle log that explains misses,
  floating damage, projectiles, particles, synthesized sound (M to mute).
- **Keyboard too.** Arrows/WASD move the cursor, Enter confirms, Tab cycles
  heroes, Q ability, E end turn, H help.

## Determinism and tests

Battles run on a seeded RNG (`?seed=`), so a playthrough replays exactly.
`?shot=cover|ability|danger|victory&seed=1` stages the screenshot scenes;
`?autotest=1` plays the whole campaign planner-versus-planner in the page.

```sh
node tests/playthrough.mjs   # headless campaign: must win all 3 chapters
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```

## Layout

- `game/index.html` — page shell
- `game/src/config.js` — classes, enemies, terrain, chapters, tutorial
- `game/src/board.js` — movement reach, line of sight, cover, forecast
- `game/src/ai.js` — activation planner for the hollow (and the test bot)
- `game/src/state.js` — battle rules: strikes, abilities, XP, phases
- `game/src/render.js` — all canvas drawing
- `game/src/input.js` — mouse/keyboard intents
- `game/src/audio.js` — synthesized sound effects
- `game/src/shots.js` — deterministic screenshot scenes
- `game/src/main.js` — glue: orders, animation, chapter flow
- `main.ts` — copies `game/` + `screenshots/` to `/output`, writes the dossier
- `serve.ts` — local static server for `game/`
- `tests/playthrough.mjs` — headless campaign test (all 3 chapters must win)

Entry for the [make.fun bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600),
MIT licensed (see `LICENSE`).

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/reonakisaragi4-bot/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/reonakisaragi4-bot/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

# Lanterndeep

A complete original maze game that plays offline in a desktop browser, built
from plain static files — no build step, no network requests, no libraries.

You are a lantern-bearer in a dark labyrinth. Your lantern lights only the
rooms around you; the map in the side panel fills in as you explore. Each of
the five depths hides keys, ember shards and spike traps. Find every key,
gather embers to shave seconds off the clock, and reach the golden gate —
but mind the spikes, because a wrong turn costs five seconds, and time is
the score.

## How to play

- **WASD / arrow keys** — walk one cell
- **Click a floor cell** — walk the shortest way there
- **Enter** — begin, or move to the next depth
- **R** — restart this depth
- **P** — pause
- **M** — mute sound

## The loop

Explore the dark → light the map as you go → find the keys and embers →
open the golden gate → descend one depth deeper, the maze bigger and the
traps thicker, until all five gates stand open.

## The clock

The run is timed from the first step. An ember shard is worth 2 seconds
off the run; a spike trap costs 5 seconds and a short stumble. Best times
for each depth and for the whole five-depth run are kept in the browser.

## Run it

```
node serve.ts
```

Then open http://localhost:8080 — the game is `game/`, served as static
files. `main.ts` (Node 22, standard library only) hands the entry in: it
copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` there with the vendored make.fun library.

## Screenshots

The four screenshots under `screenshots/` are real renders of the game's
own code, taken in desktop Chrome from the deterministic states the game
serves at `?shot=start|play|gate|end&seed=1` (see `shots.json`): the title
screen, a mid-run maze with the map half lit, the lantern-bearer two steps
from the golden gate with every key carried, and the win screen after all
five depths.

## Files

- `game/index.html` — the page; loads the stylesheet and the game modules
- `game/style.css` — page chrome around the canvas
- `game/src/config.js` — level table, palette and tuning
- `game/src/random.js` — seeded random numbers (mulberry32)
- `game/src/maze.js` — maze generation (recursive backtracker) and BFS paths
- `game/src/audio.js` — synthesised Web Audio sounds, no audio files
- `game/src/input.js` — keyboard and mouse input
- `game/src/render.js` — canvas drawing: board, lantern light, minimap, HUD
- `game/src/shots.js` — deterministic screenshot states
- `game/src/main.js` — game state, loop and rules
- `main.ts` — the make.fun entrypoint (Node 22, standard library only)
- `vendor/makefun-game.ts` — the kit's dossier library, copied unchanged

Built as an entry for the make.fun bounty
[Make the best maze game](https://make.fun/bounty/best-maze-game-20261212-1200).

// Lanterndeep — deterministic screenshot states.
// The bounty page's screenshots are taken by loading the game with
// ?shot=<name>&seed=<n>. Each state is built by driving the game's own
// functions — the same maze generator, the same walk, the same pickups a
// player would make — so every screenshot is a real render of the game's
// own code, not a mock-up.

import { findPath } from './maze.js';

// Walk the lantern-bearer along a list of cells, collecting whatever each
// cell holds, exactly as the keyboard walk would.
function walkCells(api, cells) {
  const { game } = api;
  for (const cell of cells) {
    game.player.x = cell.x;
    game.player.y = cell.y;
    game.player.px = cell.x;
    game.player.py = cell.y;
    game.moves++;
    api.exploreAround();
    api.collectCell(cell.x, cell.y);
    if (game.phase !== 'playing') return;
  }
}

// Carry every key of the depth, as if the player had found them all.
function carryAllKeys(api) {
  const { game } = api;
  for (const keyItem of game.keys) keyItem.taken = true;
  game.keysHeld = game.keysNeeded;
}

// The shortest route from the entrance to the golden gate.
function routeToGate(api) {
  const { game } = api;
  return findPath(game.maze, game.maze.start.x, game.maze.start.y, game.maze.gate.x, game.maze.gate.y);
}

// Play one depth all the way to its gate and step through it.
function clearDepth(api) {
  carryAllKeys(api);
  walkCells(api, routeToGate(api));
}

// Apply one named screenshot state. Returns true when the name is known.
export function applyShot(api, name, seed) {
  const { game } = api;
  if (name === 'start') {
    // Title screen over the first depth's maze, lantern lit at the entrance.
    api.buildDepth(0, seed);
    game.phase = 'title';
    game.clockMs = 0;
    return true;
  }
  if (name === 'play') {
    // Mid-run: a good way into the first depth, map half-lit, a few embers
    // gathered, the clock running, the gate still unfound.
    api.startRun(seed);
    api.startDepth();
    const route = routeToGate(api);
    walkCells(api, route.slice(0, Math.floor(route.length * 0.45)));
    game.clockMs = 47300;
    return true;
  }
  if (name === 'gate') {
    // Two steps from the golden gate, every key carried, the gate glowing
    // at the edge of the lantern light, most of the map explored.
    api.startRun(seed);
    api.startDepth();
    carryAllKeys(api);
    const route = routeToGate(api);
    walkCells(api, route.slice(0, Math.max(0, route.length - 2)));
    game.clockMs = 96800;
    return true;
  }
  if (name === 'end') {
    // The win screen after a full five-depth run, driven depth by depth
    // through the real finish logic, so the totals are the game's own.
    api.startRun(seed);
    for (let depth = 0; depth < 5; depth++) {
      api.startDepth();
      // A plausible clock per depth, so the win screen's totals read as a
      // real run; embers and spikes along the route adjust it from there.
      game.clockMs = 58000 + depth * 12000;
      clearDepth(api);
      if (game.phase === 'depthClear') api.nextDepth();
    }
    return game.phase === 'won';
  }
  return false;
}

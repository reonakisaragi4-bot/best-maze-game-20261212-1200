// Lanterndeep — game state, loop and rules.
// Owns the run: five depths, the lantern-bearer's walk, the clock that
// embers shorten and spikes lengthen, the keys that open the golden gate,
// and the phases from title to win. Rendering lives in render.js, input in
// input.js; this file only decides what happens next.

import {
  BEST_RUN_KEY,
  BEST_TIME_KEY,
  EMBER_TIME_BONUS_SECONDS,
  GATE_NEEDS_ALL_KEYS,
  LANTERN_RADIUS_CELLS,
  LEVELS,
  SPIKE_STUN_MS,
  SPIKE_TIME_PENALTY_SECONDS,
  STEP_EASE,
  WALK_CELLS_PER_SECOND,
} from './config.js';
import {
  countDeadEnds,
  deepFloorCells,
  findPath,
  FLOOR,
  generateMaze,
  isFloor,
  shortestPathLength,
} from './maze.js';
import { mulberry32, seedFrom, shuffleInPlace } from './random.js';
import {
  isMuted,
  playBump,
  playDepthClear,
  playEmber,
  playGateLocked,
  playGateOpen,
  playKey,
  playSpike,
  playStep,
  playWin,
  toggleMute,
  unlockAudio,
} from './audio.js';
import { attachInput } from './input.js';
import { cellAtPixel, computeLayout, drawGame, formatTime, panelButtons } from './render.js';

const CANVAS_WIDTH = 1280;
const CANVAS_HEIGHT = 720;

function loadBest(key) {
  try {
    const raw = window.localStorage.getItem(key);
    const value = raw === null ? null : Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

function saveBest(key, ms) {
  try {
    const previous = loadBest(key);
    if (previous === null || ms < previous) {
      window.localStorage.setItem(key, String(Math.round(ms)));
      return true;
    }
  } catch {
    // A browser that refuses storage still plays; best times just don't keep.
  }
  return false;
}

export function createGame(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;

  const game = {
    canvas,
    phase: 'title',
    depthIndex: 0,
    levelName: LEVELS[0].name,
    maze: null,
    explored: new Set(),
    player: { x: 1, y: 1, px: 1, py: 1 },
    walkQueue: [],
    keys: [],
    embers: [],
    spikes: [],
    keysHeld: 0,
    keysNeeded: 1,
    embersCollected: 0,
    embersTotal: 0,
    moves: 0,
    clockMs: 0,
    runElapsedMs: 0,
    runMoves: 0,
    runEmbers: 0,
    gateOpen: false,
    gateDistance: 0,
    deadEnds: 0,
    exploredCount: 0,
    floorExplored: 0,
    totalFloor: 0,
    bestDepthMs: null,
    bestRunMs: loadBest(BEST_RUN_KEY),
    depthClearNote: '',
    winNote: '',
    message: null,
    penaltyFlash: 0,
    hoverButton: null,
    stunnedUntil: 0,
    lastFrameAt: 0,
    stepCooldownMs: 0,
    runSeed: 0,
  };

  function showMessage(text, ms = 2200) {
    game.message = { text, until: performance.now() + ms };
  }

  function exploreAround() {
    const { px, py } = game.player;
    const radius = LANTERN_RADIUS_CELLS;
    const x0 = Math.max(0, Math.floor(px - radius));
    const x1 = Math.min(game.maze.cols - 1, Math.ceil(px + radius));
    const y0 = Math.max(0, Math.floor(py - radius));
    const y1 = Math.min(game.maze.rows - 1, Math.ceil(py + radius));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (Math.hypot(x + 0.5 - (px + 0.5), y + 0.5 - (py + 0.5)) > radius) continue;
        const key = `${x},${y}`;
        if (!game.explored.has(key)) {
          game.explored.add(key);
          // The "rooms lit" count is floor rooms only; walls the lantern
          // touches do not count as rooms.
          if (game.maze.grid[y][x] === FLOOR) game.floorExplored++;
        }
      }
    }
    game.exploredCount = game.floorExplored;
  }

  function scatterPickups(rng) {
    const maze = game.maze;
    const level = LEVELS[game.depthIndex];
    const taken = new Set([`${maze.start.x},${maze.start.y}`, `${maze.gate.x},${maze.gate.y}`]);
    const deep = deepFloorCells(maze, 8);
    const keys = [];
    const keySpots = deep.filter((cell, i) => i % Math.max(1, Math.floor(deep.length / level.keys)) === 0).slice(0, level.keys);
    for (const spot of keySpots) {
      keys.push({ x: spot.x, y: spot.y, taken: false });
      taken.add(`${spot.x},${spot.y}`);
    }
    // If the maze is small, fall back to the farthest cells for any key left.
    for (let i = keys.length; i < level.keys; i++) {
      const spot = deep.find((cell) => !taken.has(`${cell.x},${cell.y}`));
      if (!spot) break;
      keys.push({ x: spot.x, y: spot.y, taken: false });
      taken.add(`${spot.x},${spot.y}`);
    }
    const embers = [];
    const emberPool = shuffleInPlace(rng, deep.filter((cell) => !taken.has(`${cell.x},${cell.y}`)));
    for (const spot of emberPool.slice(0, level.embers)) {
      embers.push({ x: spot.x, y: spot.y, taken: false });
      taken.add(`${spot.x},${spot.y}`);
    }
    const spikes = [];
    const spikePool = shuffleInPlace(rng, deepFloorCells(maze, 4).filter((cell) => !taken.has(`${cell.x},${cell.y}`)));
    for (const spot of spikePool.slice(0, level.spikes)) {
      spikes.push({ x: spot.x, y: spot.y, spent: false });
      taken.add(`${spot.x},${spot.y}`);
    }
    game.keys = keys;
    game.embers = embers;
    game.spikes = spikes;
    game.keysNeeded = keys.length;
    game.embersTotal = embers.length;
  }

  function buildDepth(depthIndex, runSeed) {
    const level = LEVELS[depthIndex];
    const rng = mulberry32(seedFrom(`${runSeed}-depth-${depthIndex}`));
    game.depthIndex = depthIndex;
    game.levelName = level.name;
    game.maze = generateMaze(rng, level.cols, level.rows);
    game.explored = new Set();
    game.player = { x: game.maze.start.x, y: game.maze.start.y, px: game.maze.start.x, py: game.maze.start.y };
    game.walkQueue = [];
    game.keysHeld = 0;
    game.embersCollected = 0;
    game.moves = 0;
    game.clockMs = 0;
    game.gateOpen = false;
    game.stunnedUntil = 0;
    game.penaltyFlash = 0;
    game.message = null;
    game.bestDepthMs = loadBest(BEST_TIME_KEY(depthIndex));
    game.gateDistance = shortestPathLength(game.maze, game.maze.start.x, game.maze.start.y, game.maze.gate.x, game.maze.gate.y);
    game.deadEnds = countDeadEnds(game.maze);
    game.totalFloor = game.maze.grid.flat().filter((cell) => cell === 1).length;
    scatterPickups(rng);
    game.floorExplored = 0;
    exploreAround();
    game.exploredCount = game.floorExplored;
  }

  function startRun(runSeed) {
    game.runSeed = runSeed;
    game.runElapsedMs = 0;
    game.runMoves = 0;
    game.runEmbers = 0;
    buildDepth(0, runSeed);
    game.phase = 'intro';
  }

  function startDepth() {
    game.phase = 'playing';
    game.lastFrameAt = performance.now();
  }

  function collectCell(x, y) {
    for (const ember of game.embers) {
      if (!ember.taken && ember.x === x && ember.y === y) {
        ember.taken = true;
        game.embersCollected++;
        game.runEmbers++;
        game.clockMs = Math.max(0, game.clockMs - EMBER_TIME_BONUS_SECONDS * 1000);
        playEmber();
        showMessage(`Ember shard! −${EMBER_TIME_BONUS_SECONDS}s`, 1400);
        return;
      }
    }
    for (const keyItem of game.keys) {
      if (!keyItem.taken && keyItem.x === x && keyItem.y === y) {
        keyItem.taken = true;
        game.keysHeld++;
        playKey();
        showMessage(game.keysHeld >= game.keysNeeded ? 'All keys found — the gate will open!' : `Key ${game.keysHeld} of ${game.keysNeeded} found`, 2000);
        return;
      }
    }
    for (const spike of game.spikes) {
      if (!spike.spent && spike.x === x && spike.y === y) {
        spike.spent = true;
        game.clockMs += SPIKE_TIME_PENALTY_SECONDS * 1000;
        game.penaltyFlash = 2500;
        game.stunnedUntil = performance.now() + SPIKE_STUN_MS;
        playSpike();
        showMessage(`Spike trap! +${SPIKE_TIME_PENALTY_SECONDS}s`, 1800);
        return;
      }
    }
    if (x === game.maze.gate.x && y === game.maze.gate.y) {
      if (!GATE_NEEDS_ALL_KEYS || game.keysHeld >= game.keysNeeded) {
        game.gateOpen = true;
        playGateOpen();
        finishDepth();
      } else {
        playGateLocked();
        showMessage(`The golden gate is locked — ${game.keysNeeded - game.keysHeld} ${game.keysNeeded - game.keysHeld === 1 ? 'key' : 'keys'} still missing`, 2200);
      }
    }
  }

  function finishDepth() {
    game.walkQueue = [];
    game.runElapsedMs += game.clockMs;
    game.runMoves += game.moves;
    const isNewBest = saveBest(BEST_TIME_KEY(game.depthIndex), game.clockMs);
    game.bestDepthMs = loadBest(BEST_TIME_KEY(game.depthIndex));
    if (game.depthIndex + 1 >= LEVELS.length) {
      const runBest = saveBest(BEST_RUN_KEY, game.runElapsedMs);
      game.bestRunMs = loadBest(BEST_RUN_KEY);
      game.winNote = runBest
        ? `A new best run — ${formatTime(game.runElapsedMs)} beats everything before it.`
        : `Best run stands at ${formatTime(game.bestRunMs)}.`;
      game.phase = 'won';
      playWin();
    } else {
      game.depthClearNote = isNewBest
        ? `A new best time on this depth — ${formatTime(game.clockMs)}.`
        : `Best on this depth: ${formatTime(game.bestDepthMs)}.`;
      game.phase = 'depthClear';
      playDepthClear();
    }
  }

  function nextDepth() {
    buildDepth(game.depthIndex + 1, game.runSeed);
    game.phase = 'intro';
  }

  function tryStep(dx, dy) {
    if (game.phase !== 'playing') return;
    const now = performance.now();
    if (now < game.stunnedUntil) return;
    const nx = game.player.x + dx;
    const ny = game.player.y + dy;
    if (!isFloor(game.maze, nx, ny)) {
      playBump();
      return;
    }
    game.walkQueue = [];
    game.player.x = nx;
    game.player.y = ny;
    game.moves++;
    playStep();
    exploreAround();
    collectCell(nx, ny);
  }

  function walkToCell(tx, ty) {
    if (game.phase !== 'playing') return;
    if (!isFloor(game.maze, tx, ty)) return;
    const path = findPath(game.maze, game.player.x, game.player.y, tx, ty);
    if (path.length > 0) game.walkQueue = path;
  }

  function advanceWalk(dtMs) {
    if (game.walkQueue.length === 0) return;
    const now = performance.now();
    if (now < game.stunnedUntil) return;
    game.stepCooldownMs -= dtMs;
    const arrived = Math.abs(game.player.px - game.player.x) < 0.02 && Math.abs(game.player.py - game.player.y) < 0.02;
    if (!arrived || game.stepCooldownMs > 0) return;
    const next = game.walkQueue.shift();
    game.player.x = next.x;
    game.player.y = next.y;
    game.moves++;
    playStep();
    exploreAround();
    collectCell(next.x, next.y);
    game.stepCooldownMs = 1000 / WALK_CELLS_PER_SECOND;
  }

  function onAction(action) {
    unlockAudio();
    if (action === 'mute') {
      const nowMuted = toggleMute();
      showMessage(nowMuted ? 'Sound off' : 'Sound on', 1200);
      return;
    }
    if (action === 'restart') {
      if (game.phase === 'won') {
        startRun(Date.now());
      } else if (game.phase !== 'title') {
        buildDepth(game.depthIndex, game.runSeed);
        game.phase = 'intro';
      }
      return;
    }
    if (action === 'pause') {
      if (game.phase === 'playing') game.phase = 'paused';
      else if (game.phase === 'paused') game.phase = 'playing';
      return;
    }
    if (action === 'confirm') {
      if (game.phase === 'title') startRun(Date.now());
      else if (game.phase === 'intro') startDepth();
      else if (game.phase === 'paused') game.phase = 'playing';
      else if (game.phase === 'depthClear') nextDepth();
    }
  }

  function onCellClick(x, y) {
    unlockAudio();
    if (game.phase === 'title') {
      startRun(Date.now());
      return;
    }
    if (game.phase === 'intro') {
      startDepth();
      return;
    }
    if (game.phase === 'depthClear') {
      nextDepth();
      return;
    }
    if (game.phase !== 'playing') return;
    walkToCell(x, y);
  }

  function onCanvasClick(px, py) {
    unlockAudio();
    const layout = computeLayout(CANVAS_WIDTH, CANVAS_HEIGHT, game.maze.cols, game.maze.rows);
    if (game.phase === 'playing') {
      for (const button of panelButtons(layout)) {
        if (px >= button.x && px <= button.x + button.w && py >= button.y && py <= button.y + button.h) {
          if (button.id === 'mute') onAction('mute');
          if (button.id === 'restart') onAction('restart');
          return;
        }
      }
    }
    const cell = cellAtPixel(layout, px, py);
    if (cell) onCellClick(cell.x, cell.y);
    else if (game.phase === 'title') onAction('confirm');
    else if (game.phase === 'intro') onAction('confirm');
    else if (game.phase === 'depthClear') onAction('confirm');
  }

  function stateForRender() {
    return {
      phase: game.phase,
      levelName: game.levelName,
      maze: game.maze,
      explored: game.explored,
      exploredCount: game.exploredCount,
      totalFloor: game.totalFloor,
      player: game.player,
      walkQueue: game.walkQueue,
      keys: game.keys,
      embers: game.embers,
      spikes: game.spikes,
      keysHeld: game.keysHeld,
      keysNeeded: game.keysNeeded,
      embersCollected: game.embersCollected,
      embersTotal: game.embersTotal,
      moves: game.moves,
      elapsedMs: game.clockMs,
      runElapsedMs: game.runElapsedMs + (game.phase === 'playing' || game.phase === 'paused' ? game.clockMs : 0),
      runMoves: game.runMoves + game.moves,
      runEmbers: game.runEmbers + game.embersCollected,
      gateOpen: game.gateOpen,
      gateDistance: game.gateDistance,
      deadEnds: game.deadEnds,
      depthIndex: game.depthIndex,
      bestDepthMs: game.bestDepthMs,
      bestRunMs: game.bestRunMs,
      depthClearNote: game.depthClearNote,
      winNote: game.winNote,
      message: game.message,
      penaltyFlash: game.penaltyFlash,
      hoverButton: game.hoverButton,
    };
  }

  function frame(now) {
    const dtMs = game.lastFrameAt ? now - game.lastFrameAt : 16;
    game.lastFrameAt = now;
    if (game.phase === 'playing') {
      game.clockMs += dtMs;
      if (game.penaltyFlash > 0) game.penaltyFlash = Math.max(0, game.penaltyFlash - dtMs);
      advanceWalk(dtMs);
    }
    // Smooth the lantern-bearer toward its cell, whatever the phase.
    game.player.px += (game.player.x - game.player.px) * STEP_EASE;
    game.player.py += (game.player.y - game.player.py) * STEP_EASE;
    if (Math.abs(game.player.px - game.player.x) < 0.001) game.player.px = game.player.x;
    if (Math.abs(game.player.py - game.player.y) < 0.001) game.player.py = game.player.y;
    const layout = computeLayout(CANVAS_WIDTH, CANVAS_HEIGHT, game.maze.cols, game.maze.rows);
    drawGame(ctx, stateForRender(), layout, now);
    requestAnimationFrame(frame);
  }

  attachInput(canvas, {
    onMove: (dx, dy) => {
      unlockAudio();
      tryStep(dx, dy);
    },
    onPointer: (px, py) => onCanvasClick(px, py),
    onAction,
  });

  // Panel button hover, tracked from pointer movement over the canvas.
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    const px = (event.clientX - rect.left) * (canvas.width / rect.width);
    const py = (event.clientY - rect.top) * (canvas.height / rect.height);
    const layout = computeLayout(CANVAS_WIDTH, CANVAS_HEIGHT, game.maze.cols, game.maze.rows);
    game.hoverButton = null;
    for (const button of panelButtons(layout)) {
      if (px >= button.x && px <= button.x + button.w && py >= button.y && py <= button.y + button.h) {
        game.hoverButton = button.id;
      }
    }
  });

  // The title screen shows the first depth's maze behind it, so the very
  // first frame already reads as a maze game.
  buildDepth(0, 20261212);
  game.phase = 'title';
  requestAnimationFrame(frame);

  return {
    game,
    startRun,
    buildDepth,
    startDepth,
    tryStep,
    walkToCell,
    collectCell,
    exploreAround,
    finishDepth,
    nextDepth,
    onAction,
    stateForRender,
    isMuted,
  };
}

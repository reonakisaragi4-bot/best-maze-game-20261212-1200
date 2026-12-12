// Lanterndeep — maze generation and pathfinding.
// The labyrinth is a perfect maze grown by the recursive backtracker: every
// floor cell is reachable from every other, so there is always a way out
// and no dead end is a trap with no exit. Keys, embers and spikes are then
// scattered on floor cells far from the start, and a breadth-first search
// answers both "is this reachable?" and the click-to-walk route.

import { shuffleInPlace } from './random.js';

// Cell kinds. A wall is solid; everything else can be walked on.
export const WALL = 0;
export const FLOOR = 1;

const DIRS = [
  { dx: 0, dy: -1 },
  { dx: 1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
];

// Grow a perfect maze of odd dimensions (cols x rows). Returns the grid as
// rows of WALL/FLOOR plus the start cell (top-left) and the gate cell
// (bottom-right, the farthest corner by construction).
export function generateMaze(rng, cols, rows) {
  const grid = [];
  for (let y = 0; y < rows; y++) {
    grid.push(new Array(cols).fill(WALL));
  }
  const start = { x: 1, y: 1 };
  const stack = [{ ...start }];
  grid[start.y][start.x] = FLOOR;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const neighbours = [];
    for (const dir of DIRS) {
      const nx = cell.x + dir.dx * 2;
      const ny = cell.y + dir.dy * 2;
      if (nx > 0 && nx < cols - 1 && ny > 0 && ny < rows - 1 && grid[ny][nx] === WALL) {
        neighbours.push({ x: nx, y: ny, between: { x: cell.x + dir.dx, y: cell.y + dir.dy } });
      }
    }
    if (neighbours.length === 0) {
      stack.pop();
      continue;
    }
    shuffleInPlace(rng, neighbours);
    const next = neighbours[0];
    grid[next.between.y][next.between.x] = FLOOR;
    grid[next.y][next.x] = FLOOR;
    stack.push({ x: next.x, y: next.y });
  }
  const gate = { x: cols - 2, y: rows - 2 };
  grid[gate.y][gate.x] = FLOOR;
  return { grid, cols, rows, start, gate };
}

export function isFloor(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows && maze.grid[y][x] === FLOOR;
}

// Breadth-first search from (sx, sy) over floor cells. Returns a Map keyed
// "x,y" holding the previous cell on the shortest route, so a path to any
// target is rebuilt by walking the map backwards.
export function bfsParents(maze, sx, sy) {
  const parents = new Map();
  const queue = [{ x: sx, y: sy }];
  parents.set(`${sx},${sy}`, null);
  while (queue.length > 0) {
    const cell = queue.shift();
    for (const dir of DIRS) {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      const key = `${nx},${ny}`;
      if (!parents.has(key) && isFloor(maze, nx, ny)) {
        parents.set(key, cell);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return parents;
}

// Shortest route from start to target as a list of cells, target last.
// Empty when the target cannot be reached (never happens in a perfect maze,
// but the walker treats it as "stay put" rather than crashing).
export function findPath(maze, sx, sy, tx, ty) {
  if (!isFloor(maze, tx, ty)) return [];
  if (sx === tx && sy === ty) return [];
  const parents = bfsParents(maze, sx, sy);
  const targetKey = `${tx},${ty}`;
  if (!parents.has(targetKey)) return [];
  const path = [];
  let cell = { x: tx, y: ty };
  while (cell !== null) {
    path.push(cell);
    cell = parents.get(`${cell.x},${cell.y}`);
  }
  path.reverse();
  path.shift(); // the start cell itself is not a step
  return path;
}

// Length of the shortest route, for scoring how far a depth's gate sits.
export function shortestPathLength(maze, sx, sy, tx, ty) {
  return findPath(maze, sx, sy, tx, ty).length;
}

// All floor cells at least `minSteps` away from the start, farthest first,
// so pickups sit deep in the maze rather than beside the entrance.
export function deepFloorCells(maze, minSteps) {
  const parents = bfsParents(maze, maze.start.x, maze.start.y);
  const scored = [];
  for (const [key, parent] of parents) {
    if (parent === null) continue;
    const [x, y] = key.split(',').map(Number);
    if (x === maze.gate.x && y === maze.gate.y) continue;
    let steps = 0;
    let node = { x, y };
    while (node !== null) {
      node = parents.get(`${node.x},${node.y}`);
      steps++;
    }
    if (steps >= minSteps) scored.push({ x, y, steps });
  }
  scored.sort((a, b) => b.steps - a.steps);
  return scored;
}

// Count the maze's dead ends: floor cells with exactly one floor neighbour.
// A good maze has plenty; the number is shown on the depth card.
export function countDeadEnds(maze) {
  let deadEnds = 0;
  for (let y = 1; y < maze.rows - 1; y++) {
    for (let x = 1; x < maze.cols - 1; x++) {
      if (maze.grid[y][x] !== FLOOR) continue;
      let open = 0;
      for (const dir of DIRS) {
        if (maze.grid[y + dir.dy][x + dir.dx] === FLOOR) open++;
      }
      if (open === 1) deadEnds++;
    }
  }
  return deadEnds;
}

// Lanterndeep — level table, palette and tuning.
// One place for every number the rest of the game reads: maze sizes per
// depth, how many keys and embers each depth hides, the lantern's reach,
// the timer penalties and bonuses, and the colours of the whole game.

export const GAME_TITLE = 'Lanterndeep';
export const GAME_TAGLINE = 'Carry the light through the dark. Find the keys. Open the golden gate.';

// Five depths. Each one is a bigger maze than the last, with more keys to
// find, more ember shards to shave off the clock, and more spike traps that
// punish a wrong turn.
export const LEVELS = [
  { name: 'Depth I — The Threshold', cols: 15, rows: 11, keys: 1, embers: 6, spikes: 4 },
  { name: 'Depth II — The Hollow Halls', cols: 19, rows: 13, keys: 1, embers: 8, spikes: 7 },
  { name: 'Depth III — The Ember Gallery', cols: 23, rows: 15, keys: 2, embers: 10, spikes: 10 },
  { name: 'Depth IV — The Sunken Arcade', cols: 27, rows: 17, keys: 2, embers: 12, spikes: 14 },
  { name: 'Depth V — The Gilded Deep', cols: 31, rows: 19, keys: 3, embers: 14, spikes: 18 },
];

// Lantern light, in cells. The maze beyond this radius stays dark until the
// player walks closer; the explored map keeps what the light has touched.
export const LANTERN_RADIUS_CELLS = 4.5;

// Movement: how many cells the lantern-bearer crosses per second, and how
// fast the smooth step animation eases between cells.
export const WALK_CELLS_PER_SECOND = 7;
export const STEP_EASE = 0.22;

// The clock: an ember shard is worth two seconds off the run, a spike trap
// costs five seconds and a short stumble. A wrong turn costs time, and time
// is the score.
export const EMBER_TIME_BONUS_SECONDS = 2;
export const SPIKE_TIME_PENALTY_SECONDS = 5;
export const SPIKE_STUN_MS = 350;

// The gate opens only once every key of the depth is carried.
export const GATE_NEEDS_ALL_KEYS = true;

// Best times are kept in the browser only, one key per depth and one for
// the whole five-depth run.
export const BEST_TIME_KEY = (depth) => `lanterndeep-best-depth-${depth}`;
export const BEST_RUN_KEY = 'lanterndeep-best-run';

// Canvas layout: the maze board on the left, the side panel on the right.
export const BOARD_MARGIN = 16;
export const HUD_HEIGHT = 64;
export const PANEL_WIDTH = 268;
export const PANEL_GAP = 16;

// Palette: warm lantern amber against deep indigo dark, so the exit stays
// findable at a glance and the walls read instantly.
export const PALETTE = {
  page: '#0b0e1a',
  hud: '#12162a',
  hudLine: '#2a3052',
  text: '#f2e8d5',
  dimText: '#9aa3c7',
  gold: '#ffc857',
  goldDeep: '#e09e2b',
  ember: '#ff7a3c',
  emberGlow: '#ffb347',
  wall: '#232a4d',
  wallTop: '#39427a',
  wallEdge: '#4d5a9e',
  floor: '#1a1f38',
  floorAlt: '#171b31',
  floorSpeck: '#232947',
  exploredDim: '#12152a',
  unseen: '#05060f',
  spike: '#e5484d',
  key: '#ffd94d',
  gate: '#ffd94d',
  gateGlow: '#fff3b0',
  player: '#ffe9a8',
  playerRim: '#ff9d2e',
  pathHint: '#ffd94d',
  minimapWall: '#39427a',
  minimapFloor: '#7d86b8',
  minimapUnseen: '#0a0c1c',
  minimapPlayer: '#ffe9a8',
  minimapGate: '#ffd94d',
  button: '#2a3052',
  buttonHover: '#39427a',
  buttonText: '#f2e8d5',
  danger: '#ff6b6b',
  good: '#7be495',
};

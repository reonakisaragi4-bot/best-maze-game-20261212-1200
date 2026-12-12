// Lanterndeep — keyboard and mouse input.
// Arrow keys and WASD walk the lantern-bearer one cell at a time; a pointer
// press hands the game raw canvas pixels, so the game itself decides
// whether the press hit a HUD button or a maze cell; the action keys
// (Enter, R, M, P) drive the menus. Nothing here knows the game rules —
// it only turns gestures into callbacks the game loop answers.

const MOVE_KEYS = {
  ArrowUp: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  KeyW: { dx: 0, dy: -1 },
  KeyS: { dx: 0, dy: 1 },
  KeyA: { dx: -1, dy: 0 },
  KeyD: { dx: 1, dy: 0 },
};

const ACTION_KEYS = {
  Enter: 'confirm',
  Space: 'confirm',
  KeyR: 'restart',
  KeyM: 'mute',
  KeyP: 'pause',
  Escape: 'pause',
};

// Attach all listeners. `callbacks` receives onMove(dx, dy), onPointer(px,
// py) in canvas pixels, and onAction('confirm' | 'restart' | 'mute' |
// 'pause'). Returns a detach function for a clean shutdown.
export function attachInput(canvas, callbacks) {
  function onKeyDown(event) {
    const move = MOVE_KEYS[event.code];
    if (move) {
      event.preventDefault();
      if (!event.repeat) callbacks.onMove(move.dx, move.dy);
      return;
    }
    const action = ACTION_KEYS[event.code];
    if (action) {
      event.preventDefault();
      if (!event.repeat) callbacks.onAction(action);
    }
  }

  function onPointerDown(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const px = (event.clientX - rect.left) * scaleX;
    const py = (event.clientY - rect.top) * scaleY;
    callbacks.onPointer(px, py);
  }

  function onContextMenu(event) {
    event.preventDefault();
  }

  window.addEventListener('keydown', onKeyDown);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('contextmenu', onContextMenu);

  return function detachInput() {
    window.removeEventListener('keydown', onKeyDown);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('contextmenu', onContextMenu);
  };
}

// The help text the side panel shows, kept here so the panel and the keys
// can never drift apart.
export const CONTROLS_HELP = [
  ['WASD / arrows', 'walk one cell'],
  ['Click a floor cell', 'walk the shortest way there'],
  ['Enter', 'begin / next depth'],
  ['R', 'restart this depth'],
  ['P', 'pause'],
  ['M', 'mute'],
];

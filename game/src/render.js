// Lanterndeep — canvas rendering.
// Everything the player sees: the HUD bar, the maze board with its lantern
// light and fog of war, the side panel with the explored-map minimap, and
// the title, pause and win overlays. The renderer never changes game state;
// it only reads the state object main.js hands it each frame.

import {
  BOARD_MARGIN,
  HUD_HEIGHT,
  LANTERN_RADIUS_CELLS,
  PALETTE,
  PANEL_GAP,
  PANEL_WIDTH,
  SPIKE_TIME_PENALTY_SECONDS,
} from './config.js';
import { FLOOR } from './maze.js';

// Layout: where the board and the panel sit for this maze size.
export function computeLayout(canvasWidth, canvasHeight, cols, rows) {
  const boardX = BOARD_MARGIN;
  const boardY = HUD_HEIGHT + BOARD_MARGIN;
  const boardW = canvasWidth - PANEL_WIDTH - PANEL_GAP - BOARD_MARGIN * 2;
  const boardH = canvasHeight - HUD_HEIGHT - BOARD_MARGIN * 2;
  const cell = Math.max(6, Math.floor(Math.min(boardW / cols, boardH / rows)));
  const boardPixelW = cell * cols;
  const boardPixelH = cell * rows;
  const panelX = canvasWidth - PANEL_WIDTH - BOARD_MARGIN;
  const panelY = HUD_HEIGHT + BOARD_MARGIN;
  const panelW = PANEL_WIDTH;
  const panelH = canvasHeight - HUD_HEIGHT - BOARD_MARGIN * 2;
  return {
    cell,
    boardX: boardX + Math.floor((boardW - boardPixelW) / 2),
    boardY: boardY + Math.floor((boardH - boardPixelH) / 2),
    boardPixelW,
    boardPixelH,
    panelX,
    panelY,
    panelW,
    panelH,
  };
}

// Turn a canvas pixel into a maze cell, or null outside the board.
export function cellAtPixel(layout, px, py) {
  const x = Math.floor((px - layout.boardX) / layout.cell);
  const y = Math.floor((py - layout.boardY) / layout.cell);
  if (x < 0 || y < 0) return null;
  return { x, y };
}

// The panel's clickable buttons, in canvas pixels, for the input layer.
export function panelButtons(layout) {
  const w = (layout.panelW - 32 - 8) / 2;
  const y = layout.panelY + layout.panelH - 52;
  return [
    { id: 'mute', x: layout.panelX + 16, y, w, h: 36, label: 'Mute (M)' },
    { id: 'restart', x: layout.panelX + 16 + w + 8, y, w, h: 36, label: 'Restart (R)' },
  ];
}

export function formatTime(ms) {
  const totalSeconds = Math.max(0, ms) / 1000;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  const tenths = Math.floor((totalSeconds * 10) % 10);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${tenths}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawLanternGlow(ctx, cx, cy, radius, now) {
  const flicker = 1 + Math.sin(now / 170) * 0.03 + Math.sin(now / 61) * 0.02;
  const gradient = ctx.createRadialGradient(cx, cy, radius * 0.08, cx, cy, radius * flicker);
  gradient.addColorStop(0, 'rgba(255, 190, 90, 0.30)');
  gradient.addColorStop(0.55, 'rgba(255, 160, 60, 0.12)');
  gradient.addColorStop(1, 'rgba(255, 160, 60, 0)');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * flicker, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBoard(ctx, state, layout, now) {
  const { maze, explored } = state;
  const { cell } = layout;
  const px = state.player.px;
  const py = state.player.py;
  ctx.save();
  ctx.beginPath();
  ctx.rect(layout.boardX, layout.boardY, layout.boardPixelW, layout.boardPixelH);
  ctx.clip();

  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const key = `${x},${y}`;
      const seen = explored.has(key);
      const left = layout.boardX + x * cell;
      const top = layout.boardY + y * cell;
      if (!seen) {
        ctx.fillStyle = PALETTE.unseen;
        ctx.fillRect(left, top, cell, cell);
        continue;
      }
      if (maze.grid[y][x] === FLOOR) {
        ctx.fillStyle = (x + y) % 2 === 0 ? PALETTE.floor : PALETTE.floorAlt;
        ctx.fillRect(left, top, cell, cell);
        ctx.fillStyle = PALETTE.floorSpeck;
        ctx.fillRect(left + cell * 0.3, top + cell * 0.3, 2, 2);
      } else {
        ctx.fillStyle = PALETTE.wall;
        ctx.fillRect(left, top, cell, cell);
        ctx.fillStyle = PALETTE.wallTop;
        ctx.fillRect(left, top, cell, Math.max(2, cell * 0.14));
        ctx.fillStyle = PALETTE.wallEdge;
        ctx.fillRect(left, top, Math.max(1, cell * 0.06), cell);
      }
    }
  }

  // Spike traps, ember shards and keys, drawn only where the light has been.
  for (const spike of state.spikes) {
    if (!explored.has(`${spike.x},${spike.y}`)) continue;
    const cx = layout.boardX + (spike.x + 0.5) * cell;
    const cy = layout.boardY + (spike.y + 0.5) * cell;
    const s = cell * 0.32;
    ctx.fillStyle = PALETTE.spike;
    ctx.beginPath();
    ctx.moveTo(cx - s, cy + s * 0.7);
    ctx.lineTo(cx - s * 0.4, cy - s * 0.7);
    ctx.lineTo(cx, cy + s * 0.5);
    ctx.lineTo(cx + s * 0.4, cy - s * 0.7);
    ctx.lineTo(cx + s, cy + s * 0.7);
    ctx.closePath();
    ctx.fill();
  }
  for (const ember of state.embers) {
    if (ember.taken || !explored.has(`${ember.x},${ember.y}`)) continue;
    const cx = layout.boardX + (ember.x + 0.5) * cell;
    const cy = layout.boardY + (ember.y + 0.5) * cell;
    const pulse = 1 + Math.sin(now / 220 + ember.x) * 0.15;
    const s = cell * 0.26 * pulse;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = PALETTE.ember;
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.fillStyle = PALETTE.emberGlow;
    ctx.fillRect(-s / 4, -s / 4, s / 2, s / 2);
    ctx.restore();
  }
  for (const keyItem of state.keys) {
    if (keyItem.taken || !explored.has(`${keyItem.x},${keyItem.y}`)) continue;
    const cx = layout.boardX + (keyItem.x + 0.5) * cell;
    const cy = layout.boardY + (keyItem.y + 0.5) * cell;
    const bob = Math.sin(now / 300 + keyItem.x * 2) * cell * 0.06;
    ctx.strokeStyle = PALETTE.key;
    ctx.fillStyle = PALETTE.key;
    ctx.lineWidth = Math.max(2, cell * 0.09);
    ctx.beginPath();
    ctx.arc(cx, cy + bob - cell * 0.08, cell * 0.16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy + bob + cell * 0.06);
    ctx.lineTo(cx, cy + bob + cell * 0.3);
    ctx.moveTo(cx, cy + bob + cell * 0.2);
    ctx.lineTo(cx + cell * 0.14, cy + bob + cell * 0.2);
    ctx.moveTo(cx, cy + bob + cell * 0.3);
    ctx.lineTo(cx + cell * 0.14, cy + bob + cell * 0.3);
    ctx.stroke();
  }

  // The golden gate: a glowing doorway at the far corner, brighter once
  // every key is carried.
  const gate = maze.gate;
  if (explored.has(`${gate.x},${gate.y}`)) {
    const gx = layout.boardX + gate.x * cell;
    const gy = layout.boardY + gate.y * cell;
    const open = state.gateOpen;
    const glowPulse = open ? 1 + Math.sin(now / 180) * 0.12 : 1;
    ctx.save();
    ctx.globalAlpha = open ? 0.95 : 0.75;
    const gateGlow = ctx.createRadialGradient(
      gx + cell / 2, gy + cell / 2, cell * 0.1,
      gx + cell / 2, gy + cell / 2, cell * 1.1 * glowPulse,
    );
    gateGlow.addColorStop(0, 'rgba(255, 217, 77, 0.55)');
    gateGlow.addColorStop(1, 'rgba(255, 217, 77, 0)');
    ctx.fillStyle = gateGlow;
    ctx.fillRect(gx - cell, gy - cell, cell * 3, cell * 3);
    ctx.globalAlpha = 1;
    ctx.fillStyle = open ? PALETTE.gateGlow : PALETTE.gate;
    roundRect(ctx, gx + cell * 0.14, gy + cell * 0.1, cell * 0.72, cell * 0.8, cell * 0.12);
    ctx.fill();
    ctx.fillStyle = PALETTE.page;
    ctx.font = `bold ${Math.max(10, cell * 0.5)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(open ? 'OPEN' : 'EXIT', gx + cell / 2, gy + cell * 0.52);
    ctx.restore();
  }

  // The click-to-walk route, as a dotted amber trail.
  if (state.walkQueue.length > 0) {
    ctx.fillStyle = PALETTE.pathHint;
    for (const step of state.walkQueue) {
      if (!explored.has(`${step.x},${step.y}`)) continue;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(layout.boardX + (step.x + 0.5) * cell, layout.boardY + (step.y + 0.5) * cell, Math.max(2, cell * 0.08), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // The lantern-bearer: a warm orb with a bright rim, riding a soft glow.
  const pcx = layout.boardX + (px + 0.5) * cell;
  const pcy = layout.boardY + (py + 0.5) * cell;
  drawLanternGlow(ctx, pcx, pcy, cell * LANTERN_RADIUS_CELLS, now);
  const bodyR = cell * 0.3;
  ctx.fillStyle = PALETTE.player;
  ctx.beginPath();
  ctx.arc(pcx, pcy, bodyR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.playerRim;
  ctx.lineWidth = Math.max(2, cell * 0.08);
  ctx.stroke();
  ctx.fillStyle = PALETTE.page;
  ctx.beginPath();
  ctx.arc(pcx - bodyR * 0.35, pcy - bodyR * 0.15, bodyR * 0.14, 0, Math.PI * 2);
  ctx.arc(pcx + bodyR * 0.35, pcy - bodyR * 0.15, bodyR * 0.14, 0, Math.PI * 2);
  ctx.fill();

  // Darkness beyond the lantern: explored cells far from the light dim out.
  for (const key of explored) {
    const [x, y] = key.split(',').map(Number);
    const dist = Math.hypot(x + 0.5 - (px + 0.5), y + 0.5 - (py + 0.5));
    const dim = Math.min(1, Math.max(0, (dist - LANTERN_RADIUS_CELLS * 0.55) / (LANTERN_RADIUS_CELLS * 0.45)));
    if (dim <= 0) continue;
    ctx.fillStyle = `rgba(5, 6, 15, ${(dim * 0.82).toFixed(3)})`;
    ctx.fillRect(layout.boardX + x * cell, layout.boardY + y * cell, cell, cell);
  }
  ctx.restore();

  // Board frame.
  ctx.strokeStyle = PALETTE.hudLine;
  ctx.lineWidth = 2;
  ctx.strokeRect(layout.boardX - 1, layout.boardY - 1, layout.boardPixelW + 2, layout.boardPixelH + 2);
}

function drawHud(ctx, state, canvasWidth) {
  ctx.fillStyle = PALETTE.hud;
  ctx.fillRect(0, 0, canvasWidth, HUD_HEIGHT);
  ctx.fillStyle = PALETTE.hudLine;
  ctx.fillRect(0, HUD_HEIGHT - 1, canvasWidth, 1);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('Lanterndeep', 18, HUD_HEIGHT / 2 - 8);
  ctx.fillStyle = PALETTE.dimText;
  ctx.font = '13px sans-serif';
  ctx.fillText(state.levelName, 18, HUD_HEIGHT / 2 + 16);

  const items = [
    { label: 'TIME', value: formatTime(state.elapsedMs), color: PALETTE.text },
    { label: 'MOVES', value: String(state.moves), color: PALETTE.text },
    { label: 'EMBERS', value: `${state.embersCollected}/${state.embersTotal}`, color: PALETTE.ember },
    { label: 'KEYS', value: `${state.keysHeld}/${state.keysNeeded}`, color: PALETTE.key },
    { label: 'BEST', value: state.bestDepthMs ? formatTime(state.bestDepthMs) : '--:--.-', color: PALETTE.good },
  ];
  let x = 330;
  for (const item of items) {
    ctx.fillStyle = PALETTE.dimText;
    ctx.font = '11px sans-serif';
    ctx.fillText(item.label, x, HUD_HEIGHT / 2 - 14);
    ctx.fillStyle = item.color;
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(item.value, x, HUD_HEIGHT / 2 + 12);
    x += item.label === 'TIME' ? 130 : 96;
  }

  if (state.penaltyFlash > 0) {
    ctx.fillStyle = PALETTE.danger;
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`+${SPIKE_TIME_PENALTY_SECONDS}s spike!`, canvasWidth - 18, HUD_HEIGHT / 2);
    ctx.textAlign = 'left';
  }
}

function drawMinimap(ctx, state, layout) {
  const { maze, explored } = state;
  const mapW = layout.panelW - 32;
  const cellW = mapW / maze.cols;
  const mapH = cellW * maze.rows;
  const mapX = layout.panelX + 16;
  const mapY = layout.panelY + 92;
  ctx.fillStyle = PALETTE.minimapUnseen;
  ctx.fillRect(mapX, mapY, mapW, mapH);
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!explored.has(`${x},${y}`)) continue;
      ctx.fillStyle = maze.grid[y][x] === FLOOR ? PALETTE.minimapFloor : PALETTE.minimapWall;
      ctx.fillRect(mapX + x * cellW, mapY + y * cellW, Math.ceil(cellW), Math.ceil(cellW));
    }
  }
  const gateSeen = explored.has(`${maze.gate.x},${maze.gate.y}`);
  if (gateSeen) {
    ctx.fillStyle = PALETTE.minimapGate;
    ctx.beginPath();
    ctx.arc(mapX + (maze.gate.x + 0.5) * cellW, mapY + (maze.gate.y + 0.5) * cellW, Math.max(3, cellW * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.minimapPlayer;
  ctx.beginPath();
  ctx.arc(mapX + (state.player.px + 0.5) * cellW, mapY + (state.player.py + 0.5) * cellW, Math.max(3, cellW * 0.55), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.page;
  ctx.lineWidth = 1;
  ctx.stroke();
  return mapY + mapH;
}

function drawPanel(ctx, state, layout, now) {
  ctx.fillStyle = PALETTE.hud;
  roundRect(ctx, layout.panelX, layout.panelY, layout.panelW, layout.panelH, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudLine;
  ctx.lineWidth = 1;
  roundRect(ctx, layout.panelX, layout.panelY, layout.panelW, layout.panelH, 10);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('EXPLORED MAP', layout.panelX + 16, layout.panelY + 24);
  ctx.fillStyle = PALETTE.dimText;
  ctx.font = '12px sans-serif';
  ctx.fillText(`${state.exploredCount} of ${state.totalFloor} rooms lit`, layout.panelX + 16, layout.panelY + 46);
  ctx.fillText(`Depth ${state.depthIndex + 1} of 5`, layout.panelX + 16, layout.panelY + 64);

  const belowMap = drawMinimap(ctx, state, layout);
  let y = belowMap + 22;
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('YOUR QUEST', layout.panelX + 16, y);
  y += 22;
  ctx.font = '13px sans-serif';
  const objectives = [
    { done: state.embersCollected === state.embersTotal, text: `Gather embers (${state.embersCollected}/${state.embersTotal}) — each saves 2s` },
    { done: state.keysHeld === state.keysNeeded, text: `Find the keys (${state.keysHeld}/${state.keysNeeded})` },
    { done: state.gateOpen, text: state.gateOpen ? 'The golden gate stands open' : 'Reach the golden gate' },
  ];
  for (const objective of objectives) {
    ctx.fillStyle = objective.done ? PALETTE.good : PALETTE.text;
    ctx.fillText(`${objective.done ? '✓' : '○'}  ${objective.text}`, layout.panelX + 16, y);
    y += 20;
  }
  y += 8;
  ctx.fillStyle = PALETTE.dimText;
  ctx.font = '12px sans-serif';
  ctx.fillText('Spikes cost +5s. A wrong turn costs time.', layout.panelX + 16, y);
  y += 20;
  ctx.fillText(`Run total: ${formatTime(state.runElapsedMs)}`, layout.panelX + 16, y);

  y += 26;
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('CONTROLS', layout.panelX + 16, y);
  y += 20;
  ctx.fillStyle = PALETTE.dimText;
  ctx.font = '12px sans-serif';
  const controls = [
    'WASD / arrows — walk',
    'Click a floor cell — walk there',
    'Enter — begin / next depth',
    'R — restart depth   P — pause',
    'M — mute',
  ];
  for (const line of controls) {
    ctx.fillText(line, layout.panelX + 16, y);
    y += 18;
  }

  for (const button of panelButtons(layout)) {
    const hover = state.hoverButton === button.id;
    ctx.fillStyle = hover ? PALETTE.buttonHover : PALETTE.button;
    roundRect(ctx, button.x, button.y, button.w, button.h, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.buttonText;
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(button.label, button.x + button.w / 2, button.y + button.h / 2 + 1);
    ctx.textAlign = 'left';
  }
}

function drawOverlay(ctx, canvasWidth, canvasHeight, lines, accent) {
  ctx.fillStyle = 'rgba(5, 6, 15, 0.78)';
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  const cx = canvasWidth / 2;
  let y = canvasHeight / 2 - (lines.length - 1) * 26;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const line of lines) {
    ctx.fillStyle = line.color || PALETTE.text;
    ctx.font = line.font || '18px sans-serif';
    ctx.fillText(line.text, cx, y);
    y += line.gap ?? 52;
  }
  if (accent) {
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(accent, cx, y + 8);
  }
  ctx.textAlign = 'left';
}

// The one call the game loop makes each frame.
export function drawGame(ctx, state, layout, now) {
  ctx.fillStyle = PALETTE.page;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  drawHud(ctx, state, ctx.canvas.width);
  drawBoard(ctx, state, layout, now);
  drawPanel(ctx, state, layout, now);

  if (state.message && now < state.message.until) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillStyle = 'rgba(5, 6, 15, 0.85)';
    const w = ctx.measureText(state.message.text).width + 32;
    roundRect(ctx, ctx.canvas.width / 2 - w / 2, HUD_HEIGHT + 12, w, 34, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(state.message.text, ctx.canvas.width / 2, HUD_HEIGHT + 30);
    ctx.textAlign = 'left';
  }

  const { phase } = state;
  if (phase === 'title') {
    drawOverlay(ctx, ctx.canvas.width, ctx.canvas.height, [
      { text: 'LANTERNDEEP', font: 'bold 54px sans-serif', color: PALETTE.gold, gap: 64 },
      { text: 'Carry the light through the dark.', font: '20px sans-serif', color: PALETTE.text, gap: 34 },
      { text: 'Five depths. One golden gate each. Your lantern is all you have.', font: '16px sans-serif', color: PALETTE.dimText, gap: 40 },
      { text: 'Find the keys, gather embers to shave seconds off the clock,', font: '16px sans-serif', color: PALETTE.dimText, gap: 26 },
      { text: 'and mind the spikes — a wrong turn costs five seconds.', font: '16px sans-serif', color: PALETTE.dimText, gap: 44 },
      { text: state.bestRunMs ? `Best full run: ${formatTime(state.bestRunMs)}` : 'No full run yet — the deep is waiting.', font: '15px sans-serif', color: PALETTE.good, gap: 46 },
    ], 'Press Enter or click to begin  •  WASD / arrows to walk  •  Click a cell to walk there');
  } else if (phase === 'intro') {
    drawOverlay(ctx, ctx.canvas.width, ctx.canvas.height, [
      { text: state.levelName, font: 'bold 38px sans-serif', color: PALETTE.gold, gap: 52 },
      { text: `${state.maze.cols} × ${state.maze.rows} rooms  •  ${state.deadEnds} dead ends  •  gate ${state.gateDistance} steps away`, font: '16px sans-serif', color: PALETTE.text, gap: 34 },
      { text: `Find ${state.keysNeeded} ${state.keysNeeded === 1 ? 'key' : 'keys'}, gather ${state.embersTotal} embers, reach the golden gate.`, font: '16px sans-serif', color: PALETTE.dimText, gap: 44 },
      { text: state.bestDepthMs ? `Best on this depth: ${formatTime(state.bestDepthMs)}` : 'No best time on this depth yet.', font: '15px sans-serif', color: PALETTE.good, gap: 46 },
    ], 'Press Enter to light your lantern');
  } else if (phase === 'paused') {
    drawOverlay(ctx, ctx.canvas.width, ctx.canvas.height, [
      { text: 'PAUSED', font: 'bold 40px sans-serif', color: PALETTE.gold, gap: 48 },
      { text: 'The dark waits patiently.', font: '16px sans-serif', color: PALETTE.dimText, gap: 40 },
    ], 'Press P or Enter to carry on  •  R restarts the depth');
  } else if (phase === 'depthClear') {
    drawOverlay(ctx, ctx.canvas.width, ctx.canvas.height, [
      { text: 'GATE OPEN — DEPTH CLEARED', font: 'bold 34px sans-serif', color: PALETTE.gold, gap: 52 },
      { text: `${state.levelName}  •  ${formatTime(state.elapsedMs)}  •  ${state.moves} moves  •  ${state.embersCollected} embers`, font: '17px sans-serif', color: PALETTE.text, gap: 36 },
      { text: state.depthClearNote, font: '15px sans-serif', color: PALETTE.good, gap: 46 },
    ], state.depthIndex + 1 >= 5 ? 'Press Enter to see your run' : 'Press Enter for the next depth');
  } else if (phase === 'won') {
    drawOverlay(ctx, ctx.canvas.width, ctx.canvas.height, [
      { text: 'THE DEEP IS LIT', font: 'bold 44px sans-serif', color: PALETTE.gold, gap: 58 },
      { text: 'All five golden gates stand open behind you.', font: '19px sans-serif', color: PALETTE.text, gap: 36 },
      { text: `Total time ${formatTime(state.runElapsedMs)}  •  ${state.runMoves} moves  •  ${state.runEmbers} embers gathered`, font: '17px sans-serif', color: PALETTE.text, gap: 34 },
      { text: state.winNote, font: '16px sans-serif', color: PALETTE.good, gap: 48 },
    ], 'Press R to run the deep again  •  the best run is kept in this browser');
  }
}

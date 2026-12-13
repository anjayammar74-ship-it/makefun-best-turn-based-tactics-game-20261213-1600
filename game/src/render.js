// All drawing: the board, terrain, unit silhouettes, overlays (move range,
// attack range, danger zone, path), panels (objective, forecast, unit card,
// battle log), initiative strip, and the title / help / victory screens.
// Canvas 2D only, no images — every sprite is vector shapes drawn here.

import { ABILITIES, COLS, ROWS, TUTORIAL } from './config.js';
import { key, terrainAt, terrainChar } from './board.js';
import { initiativeOrder } from './ai.js';
import { tileHash } from './rng.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const BOARD = { x: 24, y: 84, tile: 63 };
export const PANEL_X = 796;

export const BUTTONS = [
  { id: 'end', x: 796, y: 612, w: 210, h: 52, label: 'END TURN  (E)' },
  { id: 'ability', x: 1018, y: 612, w: 238, h: 52, label: 'ABILITY  (Q)' },
  { id: 'wait', x: 796, y: 672, w: 130, h: 36, label: 'Wait' },
  { id: 'danger', x: 934, y: 672, w: 150, h: 36, label: 'Danger zone (D)' },
  { id: 'help', x: 1092, y: 672, w: 164, h: 36, label: 'Help (H)' },
];

export const tileCenter = (x, y) => ({
  x: BOARD.x + x * BOARD.tile + BOARD.tile / 2,
  y: BOARD.y + y * BOARD.tile + BOARD.tile / 2,
});

export function pixelToTile(px, py) {
  const x = Math.floor((px - BOARD.x) / BOARD.tile);
  const y = Math.floor((py - BOARD.y) / BOARD.tile);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

const INK = '#f3ead2';
const DIM = '#c9bfa4';
const GOLD = '#e8c766';
const PANEL = 'rgba(24,26,38,0.92)';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  roundRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = 'rgba(232,199,102,0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = '600') {
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, x, y, maxWidth, size, color, lineHeight) {
  ctx.font = `500 ${size}px Georgia, serif`;
  const words = String(str).split(' ');
  let line = '', cy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, cy, size, color, 'left', '500');
      line = word;
      cy += lineHeight;
    } else line = trial;
  }
  if (line) text(ctx, line, x, cy, size, color, 'left', '500');
  return cy + lineHeight;
}

// ---- terrain -------------------------------------------------------------

function drawTile(ctx, state, x, y, time) {
  const t = BOARD.tile;
  const px = BOARD.x + x * t, py = BOARD.y + y * t;
  const ground = terrainAt(state.chapter, x, y);
  const ch = terrainChar(state.chapter, x, y);
  ctx.fillStyle = (x + y) % 2 ? ground.color : ground.dark;
  ctx.fillRect(px, py, t, t);
  // Deterministic speckle so meadows and dirt do not look flat.
  ctx.fillStyle = 'rgba(0,0,0,0.13)';
  for (let i = 0; i < 5; i++) {
    const sx = px + 6 + tileHash(x, y, i) * (t - 12);
    const sy = py + 6 + tileHash(y, x, i + 9) * (t - 12);
    ctx.fillRect(sx, sy, 3, 2);
  }
  if (ch === 'f') {
    for (const [ox, oy, s] of [[16, 40, 1], [38, 34, 1.25], [27, 48, 0.8]]) {
      ctx.fillStyle = '#5a4030';
      ctx.fillRect(px + ox - 2, py + oy, 4, 8);
      ctx.fillStyle = '#2e5c33';
      for (let layer = 0; layer < 3; layer++) {
        const w = (22 - layer * 5) * s, top = py + oy - 26 * s + layer * 9 * s;
        ctx.beginPath();
        ctx.moveTo(px + ox - w / 2, top + 14 * s);
        ctx.lineTo(px + ox, top);
        ctx.lineTo(px + ox + w / 2, top + 14 * s);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (ch === 'h') {
    ctx.strokeStyle = 'rgba(90,74,40,0.65)';
    ctx.lineWidth = 2.5;
    for (const r of [10, 18, 26]) {
      ctx.beginPath();
      ctx.arc(px + t / 2, py + t - 6, r, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    }
    text(ctx, '▲', px + t / 2, py + 20, 13, 'rgba(90,74,40,0.8)', 'center');
  } else if (ch === '~') {
    ctx.strokeStyle = 'rgba(220,240,255,0.55)';
    ctx.lineWidth = 2;
    for (let row = 0; row < 3; row++) {
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) {
        const wx = px + 6 + i * 13;
        const wy = py + 16 + row * 16 + Math.sin(time / 500 + x + i) * 2.5;
        if (i === 0) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
      }
      ctx.stroke();
    }
  } else if (ch === '=') {
    ctx.fillStyle = '#7d5c36';
    for (let i = 0; i < 5; i++) ctx.fillRect(px + 3, py + 5 + i * 12, t - 6, 8);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(px + 8, py, 4, t);
    ctx.fillRect(px + t - 12, py, 4, t);
  } else if (ch === '#') {
    ctx.fillStyle = '#7c808c';
    ctx.fillRect(px + 6, py + 12, t - 12, t - 16);
    ctx.fillStyle = '#9296a2';
    ctx.fillRect(px + 6, py + 12, t - 12, 10);
    ctx.strokeStyle = 'rgba(30,32,40,0.6)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 6, py + 12, t - 12, t - 16);
    ctx.beginPath();
    ctx.moveTo(px + t / 2, py + 22); ctx.lineTo(px + t / 2 - 6, py + 38); ctx.lineTo(px + t / 2 + 4, py + t - 8);
    ctx.stroke();
    text(ctx, '✕', px + t / 2, py + 20, 12, 'rgba(240,240,240,0.75)', 'center');
  } else if (ch === '+') {
    const glow = 0.35 + Math.sin(time / 600) * 0.12;
    ctx.fillStyle = `rgba(255,236,160,${glow})`;
    ctx.beginPath();
    ctx.arc(px + t / 2, py + t / 2, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px + t / 2, py + t / 2 + 8, 16, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#fff8dc';
    ctx.fillRect(px + t / 2 - 2, py + 18, 4, 18);
    ctx.fillRect(px + t / 2 - 8, py + 24, 16, 4);
  } else if (ch === '*') {
    ctx.strokeStyle = '#3a2418';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px + 10, py + t - 12);
    ctx.lineTo(px + 26, py + 34); ctx.lineTo(px + 36, py + 44); ctx.lineTo(px + t - 12, py + 18);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const ex = px + 14 + tileHash(x, y, i + 30) * 36;
      const ey = py + t - 10 - ((time / 14 + i * 17 + x * 9) % 34);
      ctx.fillStyle = 'rgba(255,150,60,0.85)';
      ctx.beginPath(); ctx.arc(ex, ey, 2.2, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.strokeStyle = 'rgba(20,24,18,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, t - 1, t - 1);
}

// ---- units ---------------------------------------------------------------

function drawUnit(ctx, unit, view) {
  const c = tileCenter(unit.x, unit.y);
  const anim = view.anim[unit.id] || {};
  const cx = c.x + (anim.dx || 0);
  const cy = c.y + (anim.dy || 0) + Math.sin(view.time / 450 + unit.x * 1.7 + unit.y) * 1.6;
  const big = unit.kind === 'brute' || unit.boss;
  const s = big ? 1.22 : 1;
  const spent = unit.side === 'player' && unit.acted && view.state.phase === 'player';

  // Ground shadow + team ring.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(cx, c.y + 24, 19 * s, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? '#7ec3ff' : '#ff7a6e';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(cx, c.y + 23, 20 * s, 7, 0, 0, Math.PI * 2); ctx.stroke();
  if (view.selected && view.selected.id === unit.id) {
    const pulse = 24 + Math.sin(view.time / 160) * 2.5;
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.ellipse(cx, c.y + 23, pulse, pulse * 0.36, 0, 0, Math.PI * 2); ctx.stroke();
  }

  ctx.save();
  if (spent) ctx.globalAlpha = 0.55;
  if (anim.flash > 0) ctx.globalAlpha = 0.45 + Math.sin(view.time / 30) * 0.3;

  // Cloak / body silhouette — each class reads differently at a glance.
  ctx.fillStyle = unit.color;
  ctx.beginPath();
  ctx.moveTo(cx - 15 * s, cy + 22);
  ctx.quadraticCurveTo(cx - 13 * s, cy - 8 * s, cx, cy - 12 * s);
  ctx.quadraticCurveTo(cx + 13 * s, cy - 8 * s, cx + 15 * s, cy + 22);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Trim sash.
  ctx.strokeStyle = unit.trim;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx - 9 * s, cy + 4); ctx.lineTo(cx + 9 * s, cy + 12); ctx.stroke();

  // Head, then class headgear.
  ctx.fillStyle = unit.side === 'player' ? '#eec39a' : '#b9b3a4';
  ctx.beginPath(); ctx.arc(cx, cy - 17 * s, 8.5 * s, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.2; ctx.stroke();
  if (unit.side === 'enemy') { // hollow eyes
    ctx.fillStyle = '#14121e';
    ctx.beginPath(); ctx.arc(cx - 3, cy - 17 * s, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 3, cy - 17 * s, 1.8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = unit.trim;
  if (unit.kind === 'warden') { // helm with crest
    ctx.beginPath(); ctx.arc(cx, cy - 19 * s, 9.5 * s, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#c8452e'; ctx.fillRect(cx - 2, cy - 34 * s, 4, 9);
  } else if (unit.kind === 'ranger' || unit.kind === 'acolyte') { // hood
    ctx.fillStyle = unit.color;
    ctx.beginPath();
    ctx.moveTo(cx - 11 * s, cy - 10 * s); ctx.lineTo(cx, cy - 32 * s); ctx.lineTo(cx + 11 * s, cy - 10 * s);
    ctx.closePath(); ctx.fill();
  } else if (unit.kind === 'cleric') { // circlet
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx, cy - 19 * s, 8.5 * s, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
  } else if (unit.kind === 'pyre') { // ember circlet + flame
    ctx.fillStyle = '#ff9a3c';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 38 * s);
    ctx.quadraticCurveTo(cx + 6, cy - 28 * s, cx, cy - 25 * s);
    ctx.quadraticCurveTo(cx - 6, cy - 28 * s, cx, cy - 38 * s);
    ctx.fill();
  } else if (unit.boss) { // bell crown
    ctx.fillStyle = GOLD;
    ctx.fillRect(cx - 9, cy - 30 * s, 18, 6);
    for (const ox of [-7, 0, 7]) {
      ctx.beginPath(); ctx.arc(cx + ox, cy - 33 * s, 3.4, 0, Math.PI * 2); ctx.fill();
    }
  } else if (unit.kind === 'lancer') { // winged cap
    ctx.beginPath(); ctx.arc(cx, cy - 19 * s, 9 * s, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#f7e8c8';
    ctx.beginPath(); ctx.moveTo(cx - 9, cy - 24 * s); ctx.lineTo(cx - 19, cy - 30 * s); ctx.lineTo(cx - 8, cy - 18 * s); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx + 9, cy - 24 * s); ctx.lineTo(cx + 19, cy - 30 * s); ctx.lineTo(cx + 8, cy - 18 * s); ctx.closePath(); ctx.fill();
  }

  // Weapons, held to the facing side (heroes face east, hollow face west).
  const dir = unit.side === 'player' ? 1 : -1;
  const hx = cx + dir * 13 * s, hy = cy + 2;
  ctx.lineCap = 'round';
  if (unit.kind === 'ranger') {
    ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(hx, hy - 4, 15, -1.25, 1.25, dir < 0); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(hx + dir * Math.cos(1.25) * 15, hy - 4 - Math.sin(1.25) * 15);
    ctx.lineTo(hx + dir * Math.cos(1.25) * 15, hy - 4 + Math.sin(1.25) * 15);
    ctx.stroke();
  } else if (unit.kind === 'lancer') {
    ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(cx - dir * 12, cy + 16); ctx.lineTo(cx + dir * 26, cy - 22); ctx.stroke();
    ctx.fillStyle = '#dfe6ee';
    ctx.beginPath();
    ctx.moveTo(cx + dir * 26, cy - 22); ctx.lineTo(cx + dir * 33, cy - 29); ctx.lineTo(cx + dir * 22, cy - 16);
    ctx.closePath(); ctx.fill();
  } else if (unit.kind === 'pyre' || unit.kind === 'acolyte' || unit.boss) {
    ctx.strokeStyle = '#5a4030'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(hx, cy + 20); ctx.lineTo(hx, cy - 24 * s); ctx.stroke();
    ctx.fillStyle = unit.boss ? GOLD : unit.kind === 'pyre' ? '#ff8a3c' : '#9a7ee0';
    ctx.beginPath(); ctx.arc(hx, cy - 28 * s, unit.boss ? 7 : 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(hx - 1.5, cy - 30 * s, 1.8, 0, Math.PI * 2); ctx.fill();
  } else if (unit.kind === 'cleric') {
    ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(hx, cy + 12); ctx.lineTo(hx + dir * 4, cy - 12); ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(hx + dir * 5, cy - 16, 6, 0, Math.PI * 2); ctx.fill();
  } else if (unit.kind === 'spitter') {
    ctx.fillStyle = '#a8b85c';
    ctx.beginPath(); ctx.arc(cx + dir * 10, cy - 8, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c8d87a';
    ctx.beginPath(); ctx.arc(cx + dir * 12, cy - 11, 3, 0, Math.PI * 2); ctx.fill();
  } else { // blades and cleavers
    ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = unit.kind === 'brute' ? 6 : 4;
    ctx.beginPath(); ctx.moveTo(hx, hy + 6); ctx.lineTo(hx + dir * 10, hy - 16); ctx.stroke();
    ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(hx - dir * 3, hy + 10); ctx.lineTo(hx + dir * 2, hy + 4); ctx.stroke();
  }
  if (unit.kind === 'warden') { // tower shield
    ctx.fillStyle = '#2e4a72';
    roundRect(ctx, cx - 22, cy - 8, 13, 30, 5); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, '✦', cx - 15.5, cy + 12, 12, GOLD, 'center');
  }
  ctx.restore();

  // Guarded arc.
  if (unit.guarded) {
    ctx.strokeStyle = 'rgba(126,195,255,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, 27, Math.PI * 0.75, Math.PI * 1.85); ctx.stroke();
  }
  // Name + HP bar above the head, plate widened for long names.
  ctx.font = "700 10.5px Georgia, serif";
  const bw = Math.max(46, ctx.measureText(`${unit.name} ${unit.hp}`).width + 12);
  ctx.fillStyle = 'rgba(10,10,16,0.72)';
  roundRect(ctx, cx - bw / 2, c.y - 52, bw, 17, 4); ctx.fill();
  ctx.fillStyle = unit.hp > unit.maxHp * 0.5 ? '#69c24e' : unit.hp > unit.maxHp * 0.28 ? '#e8b23c' : '#e05240';
  ctx.fillRect(cx - bw / 2 + 2, c.y - 40, (bw - 4) * Math.max(0, unit.hp / unit.maxHp), 4);
  text(ctx, `${unit.name} ${unit.hp}`, cx, c.y - 42, 10.5, INK, 'center', '700');
  // Class glyph badge + acted tick.
  ctx.fillStyle = unit.side === 'player' ? '#24507e' : '#6e2a24';
  ctx.beginPath(); ctx.arc(cx - 21, c.y + 18, 9, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.2; ctx.stroke();
  text(ctx, unit.glyph, cx - 21, c.y + 22, 11, '#fff', 'center', '700');
  if (spent) text(ctx, '✓', cx + 22, c.y + 23, 15, '#9fe08a', 'center', '700');
  if (unit.cooldown > 0 && unit.side === 'player') {
    text(ctx, '◷' + unit.cooldown, cx + 22, c.y - 30, 11, GOLD, 'center', '700');
  }
}

// ---- overlays ------------------------------------------------------------

function drawOverlays(ctx, view) {
  const t = BOARD.tile;
  if (view.danger) {
    ctx.fillStyle = 'rgba(230,60,90,0.30)';
    for (const k of view.danger) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillRect(BOARD.x + x * t + 2, BOARD.y + y * t + 2, t - 4, t - 4);
    }
  }
  if (view.reachable) {
    for (const tile of view.reachable.values()) {
      ctx.fillStyle = 'rgba(70,150,255,0.34)';
      ctx.fillRect(BOARD.x + tile.x * t + 2, BOARD.y + tile.y * t + 2, t - 4, t - 4);
      ctx.fillStyle = 'rgba(220,240,255,0.9)';
      ctx.beginPath();
      ctx.arc(BOARD.x + tile.x * t + t / 2, BOARD.y + tile.y * t + t / 2, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (view.pathPreview && view.pathPreview.length > 1) {
    ctx.strokeStyle = 'rgba(255,240,190,0.95)';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([2, 7]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    view.pathPreview.forEach((p, i) => {
      const c = tileCenter(p.x, p.y);
      if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const id of view.targetIds || []) {
    const foe = view.state.units.find((u) => u.id === id);
    if (!foe) continue;
    const px = BOARD.x + foe.x * t, py = BOARD.y + foe.y * t;
    ctx.strokeStyle = '#ff5040';
    ctx.lineWidth = 3.5;
    const r = 12 + Math.sin(view.time / 180) * 2;
    for (const [cx, cy, sx, sy] of [[px + 4, py + 4, 1, 1], [px + t - 4, py + 4, -1, 1], [px + 4, py + t - 4, 1, -1], [px + t - 4, py + t - 4, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * r, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + sy * r);
      ctx.stroke();
    }
  }
  if (view.novaTile) {
    ctx.fillStyle = 'rgba(255,130,40,0.45)';
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = view.novaTile.x + dx, y = view.novaTile.y + dy;
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue;
      ctx.fillRect(BOARD.x + x * t + 2, BOARD.y + y * t + 2, t - 4, t - 4);
    }
  }
  if (view.hover) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(BOARD.x + view.hover.x * t + 2, BOARD.y + view.hover.y * t + 2, t - 4, t - 4);
  }
  if (view.cursor) {
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 5]);
    ctx.strokeRect(BOARD.x + view.cursor.x * t + 4, BOARD.y + view.cursor.y * t + 4, t - 8, t - 8);
    ctx.setLineDash([]);
  }
}

// ---- side panels ---------------------------------------------------------

function hpBar(ctx, x, y, w, unit) {
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, x, y, w, 12, 5); ctx.fill();
  ctx.fillStyle = unit.hp > unit.maxHp * 0.5 ? '#69c24e' : unit.hp > unit.maxHp * 0.28 ? '#e8b23c' : '#e05240';
  if (unit.hp > 0) { roundRect(ctx, x, y, Math.max(10, w * unit.hp / unit.maxHp), 12, 5); ctx.fill(); }
  text(ctx, `${unit.hp} / ${unit.maxHp} HP`, x + w / 2, y + 10.5, 11, '#10121c', 'center', '700');
}

function drawForecast(ctx, view, x, y, w) {
  const fc = view.forecast;
  panel(ctx, x, y, w, 160);
  text(ctx, '⚔  COMBAT FORECAST', x + 16, y + 28, 16, GOLD, 'left', '700');
  if (!fc) {
    wrap(ctx, view.hint || 'Select a hero, move on blue tiles, then hover a foe to preview the strike — damage, hit chance, and what comes back.',
      x + 16, y + 56, w - 32, 15, DIM, 21);
    return y + 160;
  }
  const { attacker, defender, f } = fc;
  text(ctx, `${attacker.name} → ${defender.name}`, x + 16, y + 56, 19, INK, 'left', '700');
  const rows = [
    ['Damage', String(f.dmg) + (f.kills ? '  — LETHAL' : ''), f.kills ? '#ff8a7a' : INK],
    ['Hit chance', f.hit + '%' + (f.cover ? `  (cover −${f.cover}%)` : ''), f.hit >= 80 ? '#9fe08a' : '#e8b23c'],
    ['Critical', f.crit + '%  (×1.6 damage)', DIM],
  ];
  rows.forEach(([label, value, color], i) => {
    text(ctx, label, x + 16, y + 84 + i * 22, 15, DIM);
    text(ctx, value, x + w - 16, y + 84 + i * 22, 15, color, 'right', '700');
  });
  if (f.counter) {
    text(ctx, `Counter: ${f.counter.dmg} dmg at ${f.counter.hit}%${f.counterKills ? ' — IT WOULD KILL YOU' : ''}`,
      x + 16, y + 84 + 3 * 22, 15, f.counterKills ? '#ff8a7a' : '#e8b23c', 'left', '700');
  } else {
    text(ctx, f.kills ? 'No counter — the foe will not survive.' : 'No counterattack in range.',
      x + 16, y + 84 + 3 * 22, 15, '#9fe08a');
  }
  return y + 160;
}

function drawUnitCard(ctx, view, x, y, w) {
  const unit = view.cardUnit;
  panel(ctx, x, y, w, 188);
  if (!unit) {
    text(ctx, 'THE PARTY', x + 16, y + 30, 16, GOLD, 'left', '700');
    wrap(ctx, 'Bram the Warden holds the bridge, Sylvi shoots over him, Tomas charges, Mira burns, Odette mends. Click a hero to give orders.',
      x + 16, y + 58, w - 32, 15, DIM, 21);
    return y + 188;
  }
  ctx.fillStyle = unit.color;
  ctx.beginPath(); ctx.arc(x + 34, y + 38, 21, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = unit.trim; ctx.lineWidth = 2.5; ctx.stroke();
  text(ctx, unit.glyph, x + 34, y + 46, 22, '#fff', 'center', '700');
  text(ctx, unit.name, x + 66, y + 34, 23, INK, 'left', '700');
  text(ctx, `${unit.className}${unit.side === 'player' ? ' · Level ' + unit.level : ''} · ${unit.weapon}`,
    x + 66, y + 56, 14, DIM);
  hpBar(ctx, x + 16, y + 68, w - 32, unit);
  const range = unit.range[0] === unit.range[1] ? String(unit.range[0]) : `${unit.range[0]}–${unit.range[1]}`;
  const stats = [
    ['Move', unit.move], ['Range', range], ['Damage', unit.dmg],
    ['Hit', unit.hit + '%'], ['Crit', unit.crit + '%'], ['Speed', unit.speed],
  ];
  stats.forEach(([label, value], i) => {
    const sx = x + 16 + (i % 3) * ((w - 32) / 3);
    const sy = y + 104 + Math.floor(i / 3) * 24;
    text(ctx, label, sx, sy, 13, DIM);
    text(ctx, String(value), sx + 62, sy, 15, INK, 'left', '700');
  });
  let cy = y + 156;
  if (unit.ability && ABILITIES[unit.ability]) {
    const ab = ABILITIES[unit.ability];
    const ready = unit.cooldown === 0;
    text(ctx, `✦ ${ab.name}${ready ? ' — ready (Q)' : ` — recharging ${unit.cooldown}`}`,
      x + 16, cy, 15, ready ? GOLD : DIM, 'left', '700');
    cy += 20;
  }
  wrap(ctx, unit.blurb, x + 16, cy, w - 32, 13.5, DIM, 18);
  return y + 188;
}

function drawLog(ctx, state, x, y, w, h) {
  panel(ctx, x, y, w, h);
  text(ctx, 'BATTLE LOG', x + 16, y + 24, 13, GOLD, 'left', '700');
  const lines = state.log.slice(-4);
  lines.forEach((line, i) => {
    const alpha = 0.55 + (i + 1) / lines.length * 0.45;
    ctx.save();
    ctx.globalAlpha = alpha;
    wrap(ctx, line, x + 16, y + 46 + i * 21, w - 32, 13.5, INK, 17);
    ctx.restore();
  });
}

function drawButtons(ctx, view) {
  for (const b of BUTTONS) {
    const active = (b.id === 'danger' && view.danger) || (b.id === 'ability' && view.abilityArmed);
    const disabled = view.state.phase !== 'player' && b.id !== 'help' && b.id !== 'danger';
    roundRect(ctx, b.x, b.y, b.w, b.h, 10);
    ctx.fillStyle = active ? '#7a5c1e' : disabled ? 'rgba(40,42,56,0.85)' : b.id === 'end' ? '#2e5c33' : 'rgba(38,42,60,0.95)';
    ctx.fill();
    ctx.strokeStyle = active ? GOLD : 'rgba(232,199,102,0.5)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    let label = b.label;
    if (b.id === 'ability' && view.selected && view.selected.ability) {
      const ab = ABILITIES[view.selected.ability];
      label = view.selected.cooldown > 0 ? `${ab.name} (${view.selected.cooldown})` : `✦ ${ab.name} (Q)`;
    }
    text(ctx, label, b.x + b.w / 2, b.y + b.h / 2 + 6, b.h > 44 ? 18 : 14,
      disabled ? '#8a8474' : INK, 'center', '700');
  }
}

function drawHeader(ctx, view) {
  const state = view.state;
  const grad = ctx.createLinearGradient(0, 0, 0, 72);
  grad.addColorStop(0, '#1c1e2e');
  grad.addColorStop(1, '#14161f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, 72);
  ctx.fillStyle = 'rgba(232,199,102,0.6)';
  ctx.fillRect(0, 71, VIEW_W, 2);
  text(ctx, 'EMBERFALL TACTICS', 24, 34, 26, GOLD, 'left', '700');
  text(ctx, state.chapter.name, 24, 58, 15, DIM);
  const phaseLabel = state.phase === 'player' ? 'YOUR TURN' :
    state.phase === 'enemy' ? 'THE HOLLOW MOVE' :
    state.phase === 'won' ? 'VICTORY' : 'DEFEAT';
  text(ctx, `Turn ${state.turn}`, 470, 34, 22, INK, 'center', '700');
  text(ctx, phaseLabel, 470, 58, 15,
    state.phase === 'player' ? '#9fe08a' : state.phase === 'enemy' ? '#ff8a7a' : GOLD, 'center', '700');
  // Initiative strip: fastest first, spent heroes dimmed, fallen crossed out.
  text(ctx, 'TURN ORDER', 560, 24, 11, DIM, 'left', '700');
  initiativeOrder(state.units).forEach((unit, i) => {
    const cx = 578 + i * 58, cy = 46;
    ctx.save();
    if (!unit.alive) ctx.globalAlpha = 0.35;
    else if (unit.side === 'player' && unit.acted && state.phase === 'player') ctx.globalAlpha = 0.5;
    ctx.fillStyle = unit.color;
    ctx.beginPath(); ctx.arc(cx, cy, 17, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = view.selected && view.selected.id === unit.id ? GOLD :
      unit.side === 'player' ? '#7ec3ff' : '#ff7a6e';
    ctx.lineWidth = view.selected && view.selected.id === unit.id ? 3.5 : 2;
    ctx.stroke();
    text(ctx, unit.glyph, cx, cy + 6, 16, '#fff', 'center', '700');
    if (!unit.alive) {
      ctx.strokeStyle = '#ff5040'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx - 12, cy - 12); ctx.lineTo(cx + 12, cy + 12); ctx.stroke();
    }
    ctx.restore();
  });
}

function drawLegend(ctx, view) {
  const y = BOARD.y + ROWS * BOARD.tile + 14;
  panel(ctx, 24, y, 756, 104);
  text(ctx, 'OBJECTIVE', 42, y + 28, 14, GOLD, 'left', '700');
  wrap(ctx, view.state.chapter.objective, 42, y + 52, 430, 16, INK, 21);
  const items = [
    ['#4d7a44', 'Pines: cover −25%'], ['#a89a5e', 'High: +15% hit'],
    ['#3d7ea6', 'River: blocked'], ['#c9b458', 'Shrine: heal 4'],
    ['#8a5a3c', 'Vent: burns 3'], ['#6b6f7a', 'Ruin: blocks shots'],
  ];
  items.forEach(([color, label], i) => {
    const ix = 478 + (i % 2) * 152, iy = y + 26 + Math.floor(i / 2) * 26;
    ctx.fillStyle = color;
    roundRect(ctx, ix, iy - 13, 16, 16, 3); ctx.fill();
    text(ctx, label, ix + 22, iy, 12, DIM);
  });
  const heroesLeft = view.state.units.filter((u) => u.alive && u.side === 'player').length;
  const foesLeft = view.state.units.filter((u) => u.alive && u.side === 'enemy').length;
  text(ctx, `Heroes ${heroesLeft}/5 · Hollow ${foesLeft} left · Par ${view.state.chapter.par} turns`,
    42, y + 88, 14, DIM);
}

// ---- screens -------------------------------------------------------------

function drawTitle(ctx, view) {
  ctx.fillStyle = 'rgba(10,11,20,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 290, 96, 700, 500);
  text(ctx, 'EMBERFALL', 640, 196, 74, GOLD, 'center', '700');
  text(ctx, 'T A C T I C S', 640, 244, 34, INK, 'center', '700');
  wrap(ctx, 'The Sunken Bell has rung beneath the river, and the drowned are walking. ' +
    'Lead five heroes through three battles — hold the bridges, use the pines, and silence the Bellkeeper.',
    400, 292, 480, 17, DIM, 24);
  const roster = [
    ['W', 'Bram · Warden', '#3e6fb0'], ['R', 'Sylvi · Ranger', '#4d8a4f'],
    ['L', 'Tomas · Lancer', '#b07a2e'], ['P', 'Mira · Pyromancer', '#b04a32'],
    ['C', 'Odette · Cleric', '#8a6fb8'],
  ];
  roster.forEach(([glyph, label, color], i) => {
    const cx = 408 + i * 116;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(cx, 428, 26, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, glyph, cx, 437, 24, '#fff', 'center', '700');
    const [name, cls] = label.split(' · ');
    text(ctx, name, cx, 478, 15, INK, 'center', '700');
    text(ctx, cls, cx, 497, 12.5, DIM, 'center');
  });
  const blink = Math.sin(view.time / 350) > -0.2;
  if (blink) text(ctx, 'Click or press Enter to begin Chapter 1', 640, 552, 21, '#9fe08a', 'center', '700');
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(10,11,20,0.66)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 330, 110, 620, 470);
  text(ctx, 'HOW TO PLAY', 640, 162, 32, GOLD, 'center', '700');
  TUTORIAL.forEach((line, i) => {
    text(ctx, '✦', 386, 208 + i * 38, 16, GOLD, 'center');
    wrap(ctx, line, 408, 208 + i * 38, 500, 16.5, INK, 21);
  });
  text(ctx, 'Keys: Arrows/WASD cursor · Enter select · Tab next hero · Q ability · E end turn · D danger · M mute',
    640, 512, 13.5, DIM, 'center');
  text(ctx, 'Click or press H / Esc to return', 640, 545, 16, '#9fe08a', 'center', '700');
}

function drawEndScreen(ctx, view) {
  const state = view.state;
  const won = state.phase === 'won';
  ctx.fillStyle = won ? 'rgba(16,24,14,0.55)' : 'rgba(24,12,12,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 380, 150, 520, 400);
  text(ctx, view.campaignDone ? 'THE BELL IS SILENT' : won ? 'VICTORY' : 'THE PARTY FALLS',
    640, 226, 44, won ? GOLD : '#ff8a7a', 'center', '700');
  text(ctx, state.chapter.name, 640, 258, 16, DIM, 'center');
  if (won) {
    // Rank medallion.
    ctx.fillStyle = '#7a5c1e';
    ctx.beginPath(); ctx.arc(640, 330, 42, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3.5; ctx.stroke();
    text(ctx, view.rank, 640, 348, 52, '#fff3c4', 'center', '700');
    text(ctx, 'RANK', 640, 392, 13, DIM, 'center', '700');
    const survivors = state.units.filter((u) => u.alive && u.side === 'player');
    text(ctx, `Cleared in ${state.turn} turns (par ${state.chapter.par}) · ${survivors.length}/5 heroes standing`,
      640, 428, 16.5, INK, 'center');
    text(ctx, `Score ${view.score} · ${state.stats.kills} hollow felled · ${state.stats.healed} HP mended`,
      640, 454, 15, DIM, 'center');
    const levels = survivors.map((u) => `${u.name} Lv${u.level}`).join(' · ');
    text(ctx, levels, 640, 482, 14, DIM, 'center');
    text(ctx, view.campaignDone ? 'Click or Enter — play the campaign again'
      : 'Click or Enter — next chapter', 640, 522, 19, '#9fe08a', 'center', '700');
  } else {
    wrap(ctx, 'The river keeps what it catches. Regroup, use the pines and the bridge, and try the chapter again — your heroes keep their levels.',
      460, 310, 360, 16.5, DIM, 23);
    text(ctx, `Felled ${state.stats.kills} hollow in ${state.turn} turns`, 640, 440, 16, INK, 'center');
    text(ctx, 'Click or Enter — retry the chapter', 640, 500, 19, '#9fe08a', 'center', '700');
  }
}

// ---- the scene -----------------------------------------------------------

export function drawScene(ctx, view) {
  const state = view.state;
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  bg.addColorStop(0, '#23263a');
  bg.addColorStop(1, '#171a28');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  drawHeader(ctx, view);

  // Board frame.
  ctx.fillStyle = '#10121c';
  roundRect(ctx, BOARD.x - 8, BOARD.y - 8, COLS * BOARD.tile + 16, ROWS * BOARD.tile + 16, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(232,199,102,0.5)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTile(ctx, state, x, y, view.time);
  }
  drawOverlays(ctx, view);
  // Units sorted by row so southern figures overlap northern ones naturally.
  const sorted = [...state.units].filter((u) => u.alive).sort((a, b) => a.y - b.y);
  for (const unit of sorted) drawUnit(ctx, unit, view);

  // Projectiles and particles.
  for (const p of view.projectiles || []) {
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill();
  }
  for (const p of view.particles || []) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // Floating combat text.
  for (const f of view.floaters || []) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, f.life * 1.6);
    ctx.font = `700 ${f.size || 21}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10,10,16,0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
    ctx.restore();
  }

  drawLegend(ctx, view);
  let y = BOARD.y;
  y = drawForecast(ctx, view, PANEL_X, y, 460) + 12;
  y = drawUnitCard(ctx, view, PANEL_X, y, 460) + 12;
  drawLog(ctx, state, PANEL_X, y, 460, 600 - y);
  drawButtons(ctx, view);
  if (view.muted) text(ctx, 'muted (M)', 1256, 24, 12, DIM, 'right');

  if (view.mode === 'title') drawTitle(ctx, view);
  else if (view.mode === 'help') drawHelp(ctx);
  else if (view.mode === 'end') drawEndScreen(ctx, view);
}

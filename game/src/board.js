// Board geometry: terrain lookup, movement reach (Dijkstra over terrain costs),
// attack ranges, line of sight, cover, and the combat forecast both sides share.

import { COLS, ROWS, TERRAIN } from './config.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function terrainAt(chapter, x, y) {
  return TERRAIN[chapter.map[y][x]] || TERRAIN['.'];
}
export function terrainChar(chapter, x, y) {
  return chapter.map[y][x];
}

export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

// Every tile `unit` can end its move on, with the cheapest path to each.
// Allies may be passed through but not stopped on; enemies block entirely.
export function reachableTiles(chapter, units, unit) {
  const start = key(unit.x, unit.y);
  const dist = new Map([[start, 0]]);
  const prev = new Map();
  const queue = [[0, unit.x, unit.y]];
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [d, x, y] = queue.shift();
    if (d > dist.get(key(x, y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const cost = terrainAt(chapter, nx, ny).cost;
      if (!Number.isFinite(cost)) continue;
      const occupant = unitAt(units, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const nd = d + cost;
      if (nd > unit.move) continue;
      if (nd < (dist.get(key(nx, ny)) ?? Infinity)) {
        dist.set(key(nx, ny), nd);
        prev.set(key(nx, ny), key(x, y));
        queue.push([nd, nx, ny]);
      }
    }
  }
  const tiles = new Map();
  for (const [k, d] of dist) {
    const [x, y] = k.split(',').map(Number);
    const occupant = unitAt(units, x, y);
    if (occupant && occupant !== unit) continue; // cannot stop on anyone
    const path = [];
    let cur = k;
    while (cur) {
      const [px, py] = cur.split(',').map(Number);
      path.unshift({ x: px, y: py });
      cur = prev.get(cur);
    }
    tiles.set(k, { x, y, cost: d, path });
  }
  return tiles;
}

// Bresenham line between tile centres; ruin walls break it (endpoints never block).
export function hasLineOfSight(chapter, a, b) {
  let x = a.x, y = a.y;
  const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
  const sx = a.x < b.x ? 1 : -1, sy = a.y < b.y ? 1 : -1;
  let err = dx - dy;
  for (let guard = 0; guard < 64; guard++) {
    if (x === b.x && y === b.y) return true;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    if ((x !== a.x || y !== a.y) && (x !== b.x || y !== b.y)) {
      if (terrainAt(chapter, x, y).blocksSight) return false;
    }
  }
  return true;
}

export function inRange(unit, from, target) {
  const d = Math.abs(from.x - target.x) + Math.abs(from.y - target.y);
  return d >= unit.range[0] && d <= unit.range[1];
}

// Foes `unit` could strike standing on `from` (its current tile by default).
export function targetsFrom(chapter, units, unit, from = unit) {
  return units.filter((u) =>
    u.alive && u.side !== unit.side && inRange(unit, from, u) &&
    (manhattan(from, u) <= 1 || hasLineOfSight(chapter, from, u)));
}

// Allies `unit` could mend standing on `from`.
export function mendTargetsFrom(units, unit, from = unit) {
  return units.filter((u) =>
    u.alive && u.side === unit.side && u.hp < u.maxHp &&
    Math.abs(from.x - u.x) + Math.abs(from.y - u.y) <= 2);
}

// The honest preview shown before a strike: damage, hit, crit, and the counter.
// opts: {movedTiles, piercing} — charge bonus and cover-ignoring shots.
export function forecast(chapter, attacker, defender, opts = {}) {
  const atkGround = terrainAt(chapter, attacker.x, attacker.y);
  const defGround = terrainAt(chapter, defender.x, defender.y);
  const cover = opts.piercing ? 0 : defGround.cover;
  const soak = opts.piercing ? 0 : defGround.def + (defender.guarded ? 4 : 0);
  let dmg = attacker.dmg + (opts.piercing ? 2 : 0);
  if (attacker.ability === 'charge' && (opts.movedTiles || 0) >= 3) dmg += 4;
  dmg = Math.max(1, dmg - soak);
  const hit = Math.max(35, Math.min(100, attacker.hit + atkGround.hit - cover));
  const crit = attacker.crit + (atkGround.hit > 0 ? 5 : 0);
  let counter = null;
  if (defender.hp - dmg > 0 && inRange(defender, defender, attacker) &&
      (manhattan(defender, attacker) <= 1 || hasLineOfSight(chapter, defender, attacker))) {
    const backCover = atkGround.cover;
    const backSoak = atkGround.def + (attacker.guarded ? 4 : 0);
    counter = {
      dmg: Math.max(1, defender.dmg - backSoak),
      hit: Math.max(35, Math.min(100, defender.hit + defGround.hit - backCover)),
      crit: defender.crit,
    };
  }
  return {
    dmg, hit, crit, cover, soak,
    kills: dmg >= defender.hp,
    counter,
    counterKills: !!counter && counter.dmg >= attacker.hp,
  };
}

// Every tile any living enemy could strike next turn (move + range), for the
// danger-zone overlay. Walls and water still stop the movement half of it.
export function dangerTiles(chapter, units) {
  const danger = new Set();
  for (const foe of units.filter((u) => u.alive && u.side === 'enemy')) {
    const reach = reachableTiles(chapter, units, foe);
    const stands = [...reach.values(), { x: foe.x, y: foe.y }];
    for (const stand of stands) {
      for (let x = 0; x < COLS; x++) {
        for (let y = 0; y < ROWS; y++) {
          const d = Math.abs(stand.x - x) + Math.abs(stand.y - y);
          if (d >= foe.range[0] && d <= foe.range[1]) danger.add(key(x, y));
        }
      }
    }
  }
  return danger;
}

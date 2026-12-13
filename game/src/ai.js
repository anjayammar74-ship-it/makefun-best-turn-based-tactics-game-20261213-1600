// Decision-making for the hollow (and for the play-test hero bot, which reuses the
// same planner from the other side). A plan is scored over every reachable tile:
// expected damage dealt, kills, healing, cover kept, and ground gained.

import { forecast, manhattan, mendTargetsFrom, reachableTiles, targetsFrom, terrainAt } from './board.js';

function scoreAttack(chapter, attacker, defender, movedTiles) {
  const f = forecast(chapter, attacker, defender, { movedTiles });
  let score = (f.dmg * f.hit) / 100;
  if (f.kills) score += 14 + defender.dmg; // removing a threat is worth a lot
  if (defender.hp <= defender.maxHp * 0.35) score += 3; // finish the wounded
  if (f.counter) score -= (f.counter.dmg * f.counter.hit) / 160;
  if (f.counterKills) score -= 10;
  return score;
}

// Plan one unit's activation. Returns { dest, path, action } where action is
// { type:'attack'|'mend'|'nova'|'shieldwall'|'wait', targetId?, tile? }.
export function planActivation(chapter, units, unit, rng) {
  const reach = reachableTiles(chapter, units, unit);
  const stands = [...reach.values()];
  if (!stands.some((s) => s.x === unit.x && s.y === unit.y)) {
    stands.push({ x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] });
  }
  const foes = units.filter((u) => u.alive && u.side !== unit.side);
  const allies = units.filter((u) => u.alive && u.side === unit.side);
  let best = null;

  for (const stand of stands) {
    const ghost = { ...unit, x: stand.x, y: stand.y };
    const ground = terrainAt(chapter, stand.x, stand.y);
    // Standing somewhere sensible is worth a little even without an action:
    // cover, high ground, shrines; ember vents and open ground near foes are not.
    let base = ground.cover / 12 + ground.hit / 10 + (ground.heal ? 2 : 0) - (ground.burn ? 4 : 0);
    const nearestFoe = foes.length ? Math.min(...foes.map((f) => manhattan(stand, f))) : 9;
    // Melee wants to close; ranged units want to keep a respectful distance.
    base += unit.range[1] === 1 ? -nearestFoe * 0.55 : -Math.abs(nearestFoe - 3) * 0.35;
    // Do not end the turn surrounded if it can be helped.
    const adjacentFoes = foes.filter((f) => manhattan(stand, f) === 1).length;
    base -= Math.max(0, adjacentFoes - 1) * 2.2;
    if (unit.hp <= unit.maxHp * 0.3) base += nearestFoe * 0.5; // the wounded fall back

    const consider = (action, score) => {
      const total = base + score + (rng ? rng.next() * 0.001 : 0);
      if (!best || total > best.score) best = { dest: stand, path: stand.path, action, score: total };
    };

    // Mend the most wounded ally in reach (cleric and acolyte).
    if (unit.heal) {
      for (const ally of mendTargetsFrom(units, unit, stand)) {
        const missing = ally.maxHp - ally.hp;
        consider({ type: 'mend', targetId: ally.id }, Math.min(unit.heal, missing) * 1.15 + (ally.hp <= ally.maxHp * 0.35 ? 5 : 0));
      }
    }
    // Ember Nova: only when it catches at least two foes, or finishes one.
    if (unit.ability === 'nova' && unit.cooldown === 0) {
      for (const foe of foes) {
        if (manhattan(stand, foe) > 2) continue;
        const caught = foes.filter((f) => manhattan(f, foe) <= 1);
        const value = caught.reduce((sum, f) => sum + Math.min(7, f.hp) + (f.hp <= 7 ? 9 : 0), 0);
        if (caught.length >= 2 || caught.some((f) => f.hp <= 7)) {
          consider({ type: 'nova', tile: { x: foe.x, y: foe.y } }, value * 0.95);
        }
      }
    }
    // Shield Wall when allies are actually beside the warden and foes are near.
    if (unit.ability === 'shieldwall' && unit.cooldown === 0) {
      const guarded = allies.filter((a) => a !== unit && manhattan(stand, a) === 1).length;
      if (guarded >= 1 && nearestFoe <= 4) consider({ type: 'shieldwall' }, 4 + guarded * 2.5);
    }
    // Ordinary strikes (piercing when the shot is ready and cover is in the way).
    for (const foe of targetsFrom(chapter, units, ghost, stand)) {
      const movedTiles = Math.max(0, stand.path.length - 1);
      let score = scoreAttack(chapter, ghost, foe, movedTiles);
      let type = 'attack';
      if (unit.ability === 'piercing' && unit.cooldown === 0 &&
          terrainAt(chapter, foe.x, foe.y).cover > 0) {
        const f = forecast(chapter, ghost, foe, { piercing: true });
        score = (f.dmg * f.hit) / 100 + (f.kills ? 14 : 0) + 1;
        type = 'piercing';
      }
      consider({ type, targetId: foe.id }, score);
    }
    consider({ type: 'wait' }, 0);
  }
  return best;
}

// The order units are shown in the initiative strip: fastest first, heroes
// winning ties, the fallen sinking to the end.
export function initiativeOrder(units) {
  return [...units].sort((a, b) =>
    Number(b.alive) - Number(a.alive) || b.speed - a.speed ||
    (a.side === b.side ? a.name.localeCompare(b.name) : a.side === 'player' ? -1 : 1));
}

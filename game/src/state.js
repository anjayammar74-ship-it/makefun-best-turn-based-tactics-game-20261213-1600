// Battle state and every rule that changes it: strikes, counters, abilities,
// experience and levels, terrain upkeep, phase changes, and win/lose.
// Pure logic — no DOM — so the play-test bot can run whole campaigns headlessly.

import { ABILITIES, CHAPTERS, CLASSES, ENEMIES, PARTY } from './config.js';
import { forecast, manhattan, terrainAt } from './board.js';
import { planActivation } from './ai.js';
import { makeRng } from './rng.js';

export function freshProgress() {
  const progress = {};
  for (const hero of PARTY) progress[hero.id] = { level: 1, xp: 0, bonusHp: 0, bonusDmg: 0 };
  return progress;
}

function makeHero(def, at, progress) {
  const cls = CLASSES[def.cls];
  const p = progress[def.id] || { level: 1, xp: 0, bonusHp: 0, bonusDmg: 0 };
  return {
    id: def.id, name: def.name, kind: def.cls, side: 'player',
    x: at[0], y: at[1], alive: true,
    maxHp: cls.hp + p.bonusHp, hp: cls.hp + p.bonusHp,
    move: cls.move, range: cls.range, dmg: cls.dmg + p.bonusDmg,
    hit: cls.hit, crit: cls.crit, speed: cls.speed, heal: cls.heal || 0,
    ability: cls.ability, glyph: cls.glyph, color: cls.color, trim: cls.trim,
    className: cls.name, weapon: cls.weapon, blurb: cls.blurb,
    level: p.level, xp: p.xp, cooldown: 0, guarded: false,
    moved: false, acted: false, movedTiles: 0,
  };
}

function makeFoe(def, index) {
  const kind = ENEMIES[def.kind];
  return {
    id: 'foe' + index, name: kind.name, kind: def.kind, side: 'enemy',
    x: def.at[0], y: def.at[1], alive: true,
    maxHp: kind.hp, hp: kind.hp, move: kind.move, range: kind.range,
    dmg: kind.dmg, hit: kind.hit, crit: kind.crit, speed: kind.speed,
    heal: kind.heal || 0, ability: null, glyph: kind.glyph,
    color: kind.color, trim: kind.trim, className: kind.name,
    weapon: kind.weapon, blurb: kind.blurb, boss: !!kind.boss,
    level: 1, xp: 0, cooldown: 0, guarded: false,
    moved: false, acted: false, movedTiles: 0,
  };
}

export function createBattle(chapterIndex, progress, seed) {
  const chapter = CHAPTERS[chapterIndex];
  const units = [
    ...PARTY.map((hero, i) => makeHero(hero, chapter.partyAt[i], progress)),
    ...chapter.foes.map((foe, i) => makeFoe(foe, i)),
  ];
  return {
    chapterIndex, chapter, units, progress,
    turn: 1, phase: 'player', seed,
    rng: makeRng(seed + chapterIndex * 7919),
    log: [`${chapter.name} — ${chapter.objective}`],
    stats: { kills: 0, damageDealt: 0, damageTaken: 0, healed: 0, misses: 0 },
    enemyQueue: [],
  };
}

export const living = (state, side) => state.units.filter((u) => u.alive && u.side === side);
export const byId = (state, id) => state.units.find((u) => u.id === id) || null;

function say(state, line) {
  state.log.push(line);
  if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
}

export function gainXp(state, unit, amount, events) {
  if (unit.side !== 'player' || !unit.alive) return;
  unit.xp += amount;
  while (unit.xp >= 100) {
    unit.xp -= 100;
    unit.level += 1;
    unit.maxHp += 3;
    unit.hp = Math.min(unit.maxHp, unit.hp + 6);
    unit.dmg += 1;
    const p = state.progress[unit.id];
    if (p) { p.level = unit.level; p.bonusHp += 3; p.bonusDmg += 1; }
    say(state, `${unit.name} reaches level ${unit.level}! +3 HP, +1 damage.`);
    events.push({ type: 'levelup', unitId: unit.id, x: unit.x, y: unit.y, text: 'LEVEL ' + unit.level });
  }
  const p = state.progress[unit.id];
  if (p) p.xp = unit.xp;
}

function hurt(state, target, amount, source, events, label) {
  target.hp -= amount;
  if (target.side === 'enemy') state.stats.damageDealt += amount;
  else state.stats.damageTaken += amount;
  events.push({
    type: label || 'hit', unitId: target.id, x: target.x, y: target.y,
    text: '-' + amount, amount,
  });
  if (target.hp <= 0 && target.alive) {
    target.hp = 0;
    target.alive = false;
    events.push({ type: 'death', unitId: target.id, x: target.x, y: target.y, text: 'FALLEN' });
    say(state, `${target.name} falls${source ? ' to ' + source.name : ''}.`);
    if (target.side === 'enemy') {
      state.stats.kills += 1;
      if (source) gainXp(state, source, target.boss ? 70 : 38, events);
    }
  }
}

// One strike plus the defender's counterattack, exactly as forecast() promised.
export function strike(state, attacker, defender, opts, events) {
  const f = forecast(state.chapter, attacker, defender, opts || {});
  events.push({
    type: 'attack', unitId: attacker.id, targetId: defender.id,
    x: attacker.x, y: attacker.y, tx: defender.x, ty: defender.y,
    ranged: manhattan(attacker, defender) > 1,
  });
  if (!state.rng.chance(f.hit)) {
    state.stats.misses += 1;
    const why = f.cover > 0 ? `the ${terrainAt(state.chapter, defender.x, defender.y).name.toLowerCase()} swallows it` : 'it goes wide';
    say(state, `${attacker.name} strikes at ${defender.name} — ${why} (${f.hit}% to hit).`);
    events.push({ type: 'miss', unitId: defender.id, x: defender.x, y: defender.y, text: 'MISS' });
  } else {
    const crit = state.rng.chance(f.crit);
    const dmg = crit ? Math.round(f.dmg * 1.6) : f.dmg;
    say(state, `${attacker.name} hits ${defender.name} for ${dmg}${crit ? ' — a critical blow!' : ''}.`);
    hurt(state, defender, dmg, attacker, events, crit ? 'crit' : 'hit');
    gainXp(state, attacker, 14, events);
  }
  if (defender.alive && f.counter) {
    events.push({
      type: 'attack', unitId: defender.id, targetId: attacker.id,
      x: defender.x, y: defender.y, tx: attacker.x, ty: attacker.y,
      ranged: manhattan(defender, attacker) > 1, counter: true,
    });
    if (!state.rng.chance(f.counter.hit)) {
      say(state, `${defender.name} counters — and misses.`);
      events.push({ type: 'miss', unitId: attacker.id, x: attacker.x, y: attacker.y, text: 'MISS' });
    } else {
      const crit = state.rng.chance(f.counter.crit);
      const dmg = crit ? Math.round(f.counter.dmg * 1.6) : f.counter.dmg;
      say(state, `${defender.name} counters ${attacker.name} for ${dmg}.`);
      hurt(state, attacker, dmg, defender, events, crit ? 'crit' : 'hit');
    }
  }
  attacker.acted = true;
  checkOutcome(state);
  return f;
}

export function mend(state, healer, ally, events) {
  const amount = Math.min(healer.heal, ally.maxHp - ally.hp);
  ally.hp += amount;
  if (healer.side === 'player') state.stats.healed += amount;
  say(state, `${healer.name} mends ${ally.name} for ${amount} HP.`);
  events.push({ type: 'heal', unitId: ally.id, x: ally.x, y: ally.y, text: '+' + amount });
  gainXp(state, healer, 16, events);
  healer.acted = true;
}

export function shieldWall(state, unit, events) {
  let guarded = 0;
  for (const ally of living(state, unit.side)) {
    if (ally !== unit && manhattan(unit, ally) === 1) { ally.guarded = true; guarded += 1; }
  }
  unit.cooldown = ABILITIES.shieldwall.cooldown;
  say(state, `${unit.name} raises a Shield Wall over ${guarded} ${guarded === 1 ? 'ally' : 'allies'}.`);
  events.push({ type: 'guard', unitId: unit.id, x: unit.x, y: unit.y, text: 'SHIELD WALL' });
  gainXp(state, unit, 10, events);
  unit.acted = true;
}

export function emberNova(state, unit, tile, events) {
  unit.cooldown = ABILITIES.nova.cooldown;
  const caught = living(state, 'enemy').filter((u) => manhattan(u, tile) <= 1);
  say(state, `${unit.name} calls an Ember Nova — ${caught.length} caught in the blast.`);
  events.push({ type: 'nova', unitId: unit.id, x: tile.x, y: tile.y, text: 'EMBER NOVA' });
  for (const foe of caught) hurt(state, foe, 7, unit, events, 'crit');
  gainXp(state, unit, 12, events);
  unit.acted = true;
  checkOutcome(state);
}

export function moveUnit(state, unit, dest, path) {
  unit.x = dest.x;
  unit.y = dest.y;
  unit.moved = true;
  unit.movedTiles = Math.max(0, (path ? path.length : 1) - 1);
}

// Terrain upkeep and fresh orders at the start of a side's phase.
function phaseStart(state, side, events) {
  for (const unit of living(state, side)) {
    unit.moved = false;
    unit.acted = false;
    unit.movedTiles = 0;
    if (unit.cooldown > 0) unit.cooldown -= 1;
    if (side === 'player') unit.guarded = false;
    const ground = terrainAt(state.chapter, unit.x, unit.y);
    if (ground.heal && unit.hp < unit.maxHp) {
      const amount = Math.min(ground.heal, unit.maxHp - unit.hp);
      unit.hp += amount;
      say(state, `The shrine restores ${amount} HP to ${unit.name}.`);
      events.push({ type: 'heal', unitId: unit.id, x: unit.x, y: unit.y, text: '+' + amount });
    }
    if (ground.burn) {
      say(state, `Ember vents scorch ${unit.name} for ${ground.burn}.`);
      hurt(state, unit, ground.burn, null, events, 'hit');
    }
  }
  checkOutcome(state);
}

export function checkOutcome(state) {
  if (state.phase === 'won' || state.phase === 'lost') return state.phase;
  if (living(state, 'enemy').length === 0) {
    state.phase = 'won';
    say(state, 'The field is quiet. Victory!');
  } else if (living(state, 'player').length === 0) {
    state.phase = 'lost';
    say(state, 'The party has fallen. The bell tolls on.');
  }
  return state.phase;
}

// Player presses End Turn: the hollow get their phase, fastest first.
export function beginEnemyPhase(state, events) {
  if (state.phase !== 'player') return;
  state.phase = 'enemy';
  say(state, `— Turn ${state.turn}: the hollow move —`);
  phaseStart(state, 'enemy', events);
  state.enemyQueue = living(state, 'enemy')
    .sort((a, b) => b.speed - a.speed || a.name.localeCompare(b.name))
    .map((u) => u.id);
}

// Run one queued enemy activation. Returns its events, or null when the queue
// is empty (the caller then calls beginPlayerPhase).
export function stepEnemy(state, events) {
  while (state.enemyQueue.length) {
    const foe = byId(state, state.enemyQueue.shift());
    if (!foe || !foe.alive || state.phase !== 'enemy') continue;
    const plan = planActivation(state.chapter, state.units, foe, state.rng);
    executePlan(state, foe, plan, events);
    checkOutcome(state);
    return foe;
  }
  return null;
}

export function beginPlayerPhase(state, events) {
  if (state.phase === 'won' || state.phase === 'lost') return;
  state.turn += 1;
  state.phase = 'player';
  say(state, `— Turn ${state.turn}: your move —`);
  phaseStart(state, 'player', events);
}

// Execute a planner's decision (enemy AI, or the hero bot in play-tests).
export function executePlan(state, unit, plan, events) {
  if (!plan) { unit.acted = true; return; }
  if (plan.dest.x !== unit.x || plan.dest.y !== unit.y) {
    events.push({ type: 'move', unitId: unit.id, path: plan.path, x: unit.x, y: unit.y });
    moveUnit(state, unit, plan.dest, plan.path);
  }
  const action = plan.action;
  if (action.type === 'attack' || action.type === 'piercing') {
    const target = byId(state, action.targetId);
    if (target && target.alive) {
      if (action.type === 'piercing') unit.cooldown = ABILITIES.piercing.cooldown;
      strike(state, unit, target, { movedTiles: unit.movedTiles, piercing: action.type === 'piercing' }, events);
      return;
    }
  } else if (action.type === 'mend') {
    const ally = byId(state, action.targetId);
    if (ally && ally.alive && ally.hp < ally.maxHp) { mend(state, unit, ally, events); return; }
  } else if (action.type === 'nova') {
    emberNova(state, unit, action.tile, events);
    return;
  } else if (action.type === 'shieldwall') {
    shieldWall(state, unit, events);
    return;
  }
  unit.acted = true;
}

// A whole battle with both sides driven by the planner — the headless
// playthrough. Bounded so a stalemate reports itself instead of hanging.
export function simulateBattle(chapterIndex, progress, seed, maxTurns = 40) {
  const state = createBattle(chapterIndex, progress, seed);
  const events = [];
  while (state.phase !== 'won' && state.phase !== 'lost' && state.turn <= maxTurns) {
    for (const hero of living(state, 'player')) {
      if (state.phase !== 'player') break;
      if (!hero.alive || hero.acted) continue;
      executePlan(state, hero, planActivation(state.chapter, state.units, hero, state.rng), events);
      checkOutcome(state);
    }
    if (state.phase !== 'player') break;
    beginEnemyPhase(state, events);
    while (state.phase === 'enemy' && stepEnemy(state, events)) { /* drain queue */ }
    if (state.phase === 'enemy') beginPlayerPhase(state, events);
  }
  return state;
}

export function battleRank(state) {
  if (state.phase !== 'won') return '—';
  const survivors = living(state, 'player').length;
  const pace = state.turn <= state.chapter.par ? 2 : state.turn <= state.chapter.par + 3 ? 1 : 0;
  const score = survivors + pace;
  return score >= 7 ? 'S' : score >= 6 ? 'A' : score >= 5 ? 'B' : 'C';
}

export function battleScore(state) {
  const s = state.stats;
  return Math.max(0,
    s.kills * 120 + s.damageDealt * 4 + s.healed * 3 -
    s.damageTaken * 2 - Math.max(0, state.turn - state.chapter.par) * 25 +
    living(state, 'player').length * 60);
}

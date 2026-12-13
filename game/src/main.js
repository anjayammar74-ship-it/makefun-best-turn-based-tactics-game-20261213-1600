// Emberfall Tactics — game glue: selection, orders, animation of battle
// events, phase flow, chapter progression, and the deterministic shot /
// autotest entry points used for screenshots and headless play-testing.

import { ABILITIES, CHAPTERS } from './config.js';
import { dangerTiles, forecast, manhattan, mendTargetsFrom, reachableTiles, targetsFrom, unitAt } from './board.js';
import {
  battleRank, battleScore, beginEnemyPhase, beginPlayerPhase, byId, checkOutcome,
  createBattle, emberNova, freshProgress, living, mend, moveUnit, shieldWall,
  simulateBattle, stepEnemy, strike,
} from './state.js';
import { drawScene, tileCenter, VIEW_H, VIEW_W } from './render.js';
import { attachInput } from './input.js';
import { isMuted, setMuted, sfx } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261213;
const shotName = params.get('shot');

const app = {
  progress: freshProgress(),
  chapterIndex: 0,
  state: null,
  mode: 'title',
  selected: null,
  reachable: null,
  targetIds: [],
  hover: null,
  cursor: { x: 1, y: 3 },
  pathPreview: null,
  forecastInfo: null,
  cardUnit: null,
  dangerOn: false,
  dangerSet: null,
  abilityArmed: false,
  novaTile: null,
  hint: null,
  busy: false,
  campaignDone: false,
  anim: {},
  particles: [],
  floaters: [],
  projectiles: [],
  startedAt: performance.now(),
};

function fitCanvas() {
  const scale = Math.min(innerWidth / VIEW_W, innerHeight / VIEW_H);
  canvas.style.width = Math.floor(VIEW_W * scale) + 'px';
  canvas.style.height = Math.floor(VIEW_H * scale) + 'px';
}
addEventListener('resize', fitCanvas);
fitCanvas();

function announce() {
  const state = app.state;
  statusEl.textContent =
    `${state.chapter.name}. Turn ${state.turn}, ${state.phase} phase. ` +
    `${living(state, 'player').length} heroes and ${living(state, 'enemy').length} hollow standing. ` +
    (state.log[state.log.length - 1] || '');
}

function startChapter(index) {
  app.chapterIndex = index;
  app.state = createBattle(index, app.progress, seed);
  app.mode = 'battle';
  app.campaignDone = false;
  app.dangerOn = false;
  app.dangerSet = null;
  app.abilityArmed = false;
  app.hint = null;
  selectUnit(living(app.state, 'player')[0]);
  announce();
}

function refreshOverlays() {
  const state = app.state;
  const unit = app.selected;
  app.targetIds = [];
  app.forecastInfo = null;
  app.novaTile = null;
  if (unit && unit.alive && !unit.acted && state.phase === 'player') {
    app.targetIds = targetsFrom(state.chapter, state.units, unit).map((u) => u.id);
  }
  if (app.dangerOn) app.dangerSet = dangerTiles(state.chapter, state.units);
  const hoverUnit = app.hover ? unitAt(state.units, app.hover.x, app.hover.y) : null;
  app.cardUnit = hoverUnit || unit;
  if (unit && hoverUnit && hoverUnit.side === 'enemy' && app.targetIds.includes(hoverUnit.id) &&
      !(app.abilityArmed && unit.ability === 'nova')) {
    app.forecastInfo = {
      attacker: unit,
      defender: hoverUnit,
      f: forecast(state.chapter, unit, hoverUnit, {
        movedTiles: unit.movedTiles,
        piercing: app.abilityArmed && unit.ability === 'piercing',
      }),
    };
  }
  if (app.abilityArmed && unit && unit.ability === 'nova' && app.hover &&
      manhattan(unit, app.hover) <= 2) {
    app.novaTile = app.hover;
  }
  app.pathPreview = null;
  if (unit && !unit.moved && app.reachable && app.hover) {
    const tile = app.reachable.get(app.hover.x + ',' + app.hover.y);
    if (tile) app.pathPreview = tile.path;
  }
}

function selectUnit(unit) {
  app.selected = unit || null;
  app.abilityArmed = false;
  if (unit && !unit.moved && !unit.acted) {
    app.reachable = reachableTiles(app.state.chapter, app.state.units, unit);
  } else if (unit) {
    app.reachable = new Map([[unit.x + ',' + unit.y,
      { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] }]]);
  } else {
    app.reachable = null;
  }
  if (unit) app.cursor = { x: unit.x, y: unit.y };
  refreshOverlays();
}

function nextUnacted() {
  return living(app.state, 'player').find((u) => !u.acted) || null;
}

// ---- turning battle events into motion, particles and sound -------------

function burst(x, y, color, count, speed = 90) {
  const c = tileCenter(x, y);
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.8);
    app.particles.push({
      x: c.x, y: c.y - 8, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 55,
      life: 0.7 + Math.random() * 0.5, size: 2 + Math.random() * 3, color,
    });
  }
}

function floater(x, y, text, color, size = 21) {
  const c = tileCenter(x, y);
  app.floaters.push({ x: c.x, y: c.y - 46, text, color, size, life: 1.25 });
}

function playEvents(events) {
  for (const event of events) {
    if (event.type === 'move') {
      for (const step of event.path || []) burst(step.x, step.y, 'rgba(220,210,180,0.8)', 3, 34);
      sfx.move();
    } else if (event.type === 'attack') {
      const from = tileCenter(event.x, event.y);
      const to = tileCenter(event.tx, event.ty);
      if (event.ranged) {
        app.projectiles.push({
          x: from.x, y: from.y - 16, tx: to.x, ty: to.y - 14,
          vx: (to.x - from.x) * 3.4, vy: (to.y - from.y) * 3.4,
          color: event.counter ? '#ff9a8a' : '#ffe9a8',
        });
        sfx.shoot();
      } else {
        app.anim[event.unitId] = {
          dx: Math.sign(event.tx - event.x) * 13,
          dy: Math.sign(event.ty - event.y) * 9, flash: 0,
        };
        sfx.swing();
      }
    } else if (event.type === 'hit' || event.type === 'crit') {
      floater(event.x, event.y, event.text, event.type === 'crit' ? '#ffd24a' : '#ff8a7a',
        event.type === 'crit' ? 27 : 21);
      burst(event.x, event.y, event.type === 'crit' ? '#ffd24a' : '#e05240', event.type === 'crit' ? 20 : 11);
      app.anim[event.unitId] = { ...(app.anim[event.unitId] || {}), flash: 0.35 };
      if (event.type === 'crit') sfx.crit(); else sfx.hit();
    } else if (event.type === 'miss') {
      floater(event.x, event.y, 'MISS', '#d8d2c0', 18);
      sfx.miss();
    } else if (event.type === 'heal') {
      floater(event.x, event.y, event.text, '#9fe08a');
      burst(event.x, event.y, '#9fe08a', 12, 55);
      sfx.heal();
    } else if (event.type === 'death') {
      floater(event.x, event.y, 'FALLEN', '#c9b8ff', 19);
      burst(event.x, event.y, '#8a7ec0', 26, 110);
      sfx.death();
    } else if (event.type === 'levelup') {
      floater(event.x, event.y, event.text, '#ffd24a', 22);
      burst(event.x, event.y, '#ffd24a', 24, 95);
      sfx.levelup();
    } else if (event.type === 'nova') {
      floater(event.x, event.y, event.text, '#ff9a3c', 24);
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        burst(event.x + dx, event.y + dy, '#ff8a3c', 14, 120);
      }
      sfx.nova();
    } else if (event.type === 'guard') {
      floater(event.x, event.y, event.text, '#7ec3ff', 18);
      sfx.guard();
    }
  }
  announce();
}

function afterAction() {
  refreshOverlays();
  const outcome = checkOutcome(app.state);
  if (outcome === 'won' || outcome === 'lost') {
    app.busy = true;
    app.campaignDone = outcome === 'won' && app.chapterIndex === CHAPTERS.length - 1;
    setTimeout(() => {
      app.mode = 'end';
      app.busy = false;
      if (outcome === 'won') sfx.victory(); else sfx.defeat();
      announce();
    }, 850);
    return;
  }
  const next = nextUnacted();
  if (next) selectUnit(next);
  else { app.selected = null; app.reachable = null; refreshOverlays(); }
  announce();
}

// ---- orders ---------------------------------------------------------------

function orderAttack(target) {
  const unit = app.selected;
  const events = [];
  const piercing = app.abilityArmed && unit.ability === 'piercing';
  if (piercing) unit.cooldown = ABILITIES.piercing.cooldown;
  app.abilityArmed = false;
  strike(app.state, unit, target, { movedTiles: unit.movedTiles, piercing }, events);
  playEvents(events);
  afterAction();
}

function orderMove(tile) {
  const unit = app.selected;
  const dest = app.reachable.get(tile.x + ',' + tile.y);
  if (!dest) return false;
  const events = [{ type: 'move', unitId: unit.id, path: dest.path, x: unit.x, y: unit.y }];
  moveUnit(app.state, unit, dest, dest.path);
  playEvents(events);
  app.reachable = new Map([[unit.x + ',' + unit.y,
    { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] }]]);
  app.hint = 'Moved. Now click a red-ringed foe, use an ability, or Wait.';
  refreshOverlays();
  announce();
  return true;
}

function orderAbility() {
  const unit = app.selected;
  if (!unit || unit.acted || app.state.phase !== 'player' || app.busy) return;
  if (!unit.ability || unit.ability === 'charge') {
    app.hint = 'Charge is passive: move Tomas 3+ tiles, then strike for +4 damage.';
    refreshOverlays();
    return;
  }
  if (unit.cooldown > 0) {
    app.hint = `${ABILITIES[unit.ability].name} recharges in ${unit.cooldown} turn(s).`;
    refreshOverlays();
    return;
  }
  if (unit.ability === 'shieldwall') {
    const events = [];
    shieldWall(app.state, unit, events);
    playEvents(events);
    afterAction();
    return;
  }
  app.abilityArmed = !app.abilityArmed;
  app.hint = app.abilityArmed ? ABILITIES[unit.ability].text + ' Click a target.' : null;
  sfx.select();
  refreshOverlays();
}

function orderWait() {
  const unit = app.selected;
  if (!unit || unit.acted || app.busy) return;
  unit.acted = true;
  app.state.log.push(`${unit.name} holds position.`);
  afterAction();
}

function orderEndTurn() {
  if (app.state.phase !== 'player' || app.busy || app.mode !== 'battle') return;
  app.busy = true;
  app.selected = null;
  app.reachable = null;
  app.abilityArmed = false;
  app.hint = null;
  const events = [];
  beginEnemyPhase(app.state, events);
  playEvents(events);
  refreshOverlays();
  const step = () => {
    if (app.state.phase !== 'enemy') { app.busy = false; afterAction(); return; }
    const foeEvents = [];
    const acted = stepEnemy(app.state, foeEvents);
    if (acted) {
      app.cardUnit = acted;
      playEvents(foeEvents);
      refreshOverlays();
      setTimeout(step, 720);
      return;
    }
    const startEvents = [];
    beginPlayerPhase(app.state, startEvents);
    playEvents(startEvents);
    app.busy = false;
    sfx.turn();
    if (checkOutcome(app.state) === 'player' || app.state.phase === 'player') {
      selectUnit(nextUnacted());
    }
    afterAction();
  };
  setTimeout(step, 550);
}

function advanceFromEnd() {
  if (app.state.phase === 'won' && !app.campaignDone) {
    startChapter(app.chapterIndex + 1);
  } else if (app.campaignDone) {
    app.progress = freshProgress();
    startChapter(0);
  } else {
    startChapter(app.chapterIndex); // retry, levels kept
  }
}

function onClick(tile) {
  if (app.mode === 'title') { app.mode = 'battle'; sfx.turn(); announce(); return; }
  if (app.mode === 'help') { app.mode = 'battle'; return; }
  if (app.mode === 'end') { advanceFromEnd(); return; }
  if (!tile || app.busy || app.state.phase !== 'player') return;
  app.cursor = tile;
  const clicked = unitAt(app.state.units, tile.x, tile.y);
  const unit = app.selected;

  if (unit && !unit.acted) {
    // Armed nova: any tile within reach of the staff.
    if (app.abilityArmed && unit.ability === 'nova' && manhattan(unit, tile) <= 2) {
      const events = [];
      app.abilityArmed = false;
      emberNova(app.state, unit, tile, events);
      playEvents(events);
      afterAction();
      return;
    }
    // Strike a foe in range.
    if (clicked && clicked.side === 'enemy' && app.targetIds.includes(clicked.id)) {
      orderAttack(clicked);
      return;
    }
    // Mend a wounded ally (armed or not — clicking them is intent enough).
    if (clicked && clicked.side === 'player' && unit.heal &&
        mendTargetsFrom(app.state.units, unit).includes(clicked)) {
      const events = [];
      app.abilityArmed = false;
      mend(app.state, unit, clicked, events);
      playEvents(events);
      afterAction();
      return;
    }
  }
  // Select one of your heroes who still has orders to give.
  if (clicked && clicked.side === 'player' && !clicked.acted) {
    selectUnit(clicked);
    sfx.select();
    return;
  }
  // Move the selected hero.
  if (unit && !unit.moved && !unit.acted && orderMove(tile)) return;
  // Inspect whatever was clicked.
  if (clicked) { app.cardUnit = clicked; refreshOverlays(); }
}

function onButton(id) {
  if (app.mode === 'title') { app.mode = 'battle'; return; }
  if (id === 'help') { app.mode = app.mode === 'help' ? 'battle' : 'help'; return; }
  if (app.mode !== 'battle') return;
  if (id === 'end') orderEndTurn();
  else if (id === 'ability') orderAbility();
  else if (id === 'wait') orderWait();
  else if (id === 'danger') {
    app.dangerOn = !app.dangerOn;
    sfx.select();
    refreshOverlays();
  }
}

function onKey(action) {
  if (action === 'mute') { setMuted(!isMuted()); return; }
  if (app.mode === 'title') {
    if (action === 'confirm') { app.mode = 'battle'; sfx.turn(); }
    return;
  }
  if (app.mode === 'end') {
    if (action === 'confirm') advanceFromEnd();
    return;
  }
  if (action === 'help' || (app.mode === 'help' && action === 'cancel')) {
    app.mode = app.mode === 'help' ? 'battle' : 'help';
    return;
  }
  if (app.mode !== 'battle') return;
  const moves = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
  if (moves[action]) {
    app.cursor = {
      x: Math.max(0, Math.min(11, app.cursor.x + moves[action][0])),
      y: Math.max(0, Math.min(7, app.cursor.y + moves[action][1])),
    };
    app.hover = app.cursor;
    refreshOverlays();
  } else if (action === 'confirm') {
    onClick(app.cursor);
  } else if (action === 'cancel') {
    app.abilityArmed = false;
    app.hint = null;
    refreshOverlays();
  } else if (action === 'next') {
    const ready = living(app.state, 'player').filter((u) => !u.acted);
    if (ready.length) {
      const index = ready.findIndex((u) => app.selected && u.id === app.selected.id);
      selectUnit(ready[(index + 1) % ready.length]);
      sfx.select();
    }
  } else if (action === 'end') orderEndTurn();
  else if (action === 'ability') orderAbility();
  else if (action === 'danger') onButton('danger');
}

attachInput(canvas, {
  onHover(tile) {
    app.hover = tile;
    if (tile) app.cursor = tile;
    refreshOverlays();
  },
  onClick,
  onButton,
  onKey,
});

// ---- entry points: play, staged screenshot, headless autotest ------------

if (params.get('autotest')) {
  // Whole campaign, planner versus planner, exactly as tests/playthrough.mjs
  // runs it in Node. The result lands in the status line for headless reads.
  const progress = freshProgress();
  const lines = [];
  for (let chapter = 0; chapter < CHAPTERS.length; chapter++) {
    const result = simulateBattle(chapter, progress, seed);
    lines.push(
      `chapter${chapter + 1}:${result.phase}:turn${result.turn}:` +
      `heroes${living(result, 'player').length}:foes${living(result, 'enemy').length}:` +
      `kills${result.stats.kills}:score${battleScore(result)}`);
    if (result.phase !== 'won') break;
  }
  app.state = createBattle(0, freshProgress(), seed);
  app.mode = 'battle';
  selectUnit(living(app.state, 'player')[0]);
  const report = 'AUTOTEST ' + lines.join(' ');
  statusEl.textContent = report;
  document.title = report;
  window.__autotest = report;
} else if (shotName) {
  const staged = stageShot(shotName, seed);
  app.state = staged.state;
  app.chapterIndex = staged.state.chapterIndex;
  app.mode = staged.mode;
  app.campaignDone = !!staged.campaignDone;
  app.hover = staged.hover;
  app.hint = staged.hint || null;
  app.dangerOn = !!staged.danger;
  selectUnit(byId(app.state, staged.selectedId));
  app.abilityArmed = !!staged.abilityArmed;
  refreshOverlays();
  announce();
} else {
  app.state = createBattle(0, app.progress, seed);
  app.mode = 'title';
  selectUnit(living(app.state, 'player')[0]);
  announce();
}

// ---- frame loop ------------------------------------------------------------

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  for (const id of Object.keys(app.anim)) {
    const anim = app.anim[id];
    anim.dx = (anim.dx || 0) * Math.pow(0.0018, dt);
    anim.dy = (anim.dy || 0) * Math.pow(0.0018, dt);
    if (anim.flash > 0) anim.flash -= dt;
    if (Math.abs(anim.dx) < 0.2 && Math.abs(anim.dy) < 0.2 && !(anim.flash > 0)) delete app.anim[id];
  }
  app.particles = app.particles.filter((p) => {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 190 * dt; p.life -= dt;
    return p.life > 0;
  });
  app.floaters = app.floaters.filter((f) => { f.y -= 34 * dt; f.life -= dt; return f.life > 0; });
  app.projectiles = app.projectiles.filter((p) => {
    p.x += p.vx * dt; p.y += p.vy * dt;
    return Math.hypot(p.tx - p.x, p.ty - p.y) > 14;
  });

  drawScene(ctx, {
    state: app.state,
    mode: app.mode,
    selected: app.selected,
    reachable: app.mode === 'battle' && app.state.phase === 'player' ? app.reachable : null,
    targetIds: app.mode === 'battle' ? app.targetIds : [],
    hover: app.hover,
    cursor: app.mode === 'battle' ? app.cursor : null,
    pathPreview: app.pathPreview,
    forecast: app.forecastInfo,
    cardUnit: app.cardUnit,
    danger: app.dangerOn ? app.dangerSet : null,
    abilityArmed: app.abilityArmed,
    novaTile: app.novaTile,
    hint: app.hint,
    anim: app.anim,
    particles: app.particles,
    floaters: app.floaters,
    projectiles: app.projectiles,
    muted: isMuted(),
    campaignDone: app.campaignDone,
    rank: battleRank(app.state),
    score: battleScore(app.state),
    // Screenshots freeze the clock so the same shot renders identically.
    time: shotName ? 1200 : now - app.startedAt,
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

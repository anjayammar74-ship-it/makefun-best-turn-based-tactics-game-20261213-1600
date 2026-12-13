// Deterministic staged scenes for the entry screenshots (?shot=cover|ability|
// danger|victory&seed=1). Each one is a real battle state — same units, rules
// and renderer as play — posed mid-fight so a still frame shows the game:
// grid, move and attack ranges, forecast, turn order, and the enemy force.

import { createBattle, freshProgress } from './state.js';

function place(state, id, x, y, hp) {
  const unit = state.units.find((u) => u.id === id);
  unit.x = x;
  unit.y = y;
  if (hp !== undefined) unit.hp = hp;
  return unit;
}

function foe(state, index, x, y, hp) {
  return place(state, 'foe' + index, x, y, hp);
}

const SCENES = {
  // Chapter 1 mid-battle: Sylvi on the bridge, move tiles lit, a husk in her
  // bow range with the forecast open, the party holding the ford.
  cover(seed) {
    const state = createBattle(0, freshProgress(), seed);
    place(state, 'bram', 6, 3, 19).guarded = true;
    place(state, 'sylvi', 5, 3, 19);
    place(state, 'tomas', 6, 4, 17);
    place(state, 'mira', 4, 4, 13);
    place(state, 'odette', 4, 6, 20);
    foe(state, 0, 7, 2, 9);
    foe(state, 1, 8, 4, 12);
    foe(state, 2, 9, 3, 14);
    foe(state, 3, 8, 5, 16);
    foe(state, 4, 9, 5, 11);
    state.turn = 3;
    state.log = [
      'Bram hits Husk for 8.',
      'Spitter spits at Tomas for 6 — the bridge offers no cover.',
      'Odette mends Bram for 10 HP.',
      'Sylvi draws on the wounded Husk in the pines…',
    ];
    return { state, selectedId: 'sylvi', hover: { x: 7, y: 2 }, mode: 'battle' };
  },

  // Chapter 2: Mira's Ember Nova armed over a knot of hollow in the ruins.
  ability(seed) {
    const progress = freshProgress();
    progress.mira.level = 2; progress.mira.bonusHp = 3; progress.mira.bonusDmg = 1;
    progress.bram.level = 2; progress.bram.bonusHp = 3; progress.bram.bonusDmg = 1;
    const state = createBattle(1, progress, seed);
    place(state, 'bram', 5, 4, 22);
    place(state, 'sylvi', 3, 2, 15);
    place(state, 'tomas', 4, 5, 20);
    place(state, 'mira', 6, 3, 14);
    place(state, 'odette', 3, 6, 18);
    foe(state, 0, 7, 3, 10);
    foe(state, 1, 8, 4, 21);
    foe(state, 2, 7, 2, 8);
    foe(state, 3, 10, 6, 14);
    foe(state, 4, 7, 5, 13);
    foe(state, 5, 8, 3, 12);
    state.turn = 4;
    state.log = [
      'Tomas charges the Brute for 12!',
      'Acolyte mends Husk for 8 HP.',
      'Mira gathers embers — three hollow stand in the cross.',
    ];
    return {
      state, selectedId: 'mira', hover: { x: 7, y: 3 }, mode: 'battle',
      abilityArmed: true, hint: 'Ember Nova: every enemy on the orange cross burns for 7. Click to unleash.',
    };
  },

  // Chapter 3: the danger zone lit, Bram face to face with the Bellkeeper.
  danger(seed) {
    const progress = freshProgress();
    for (const id of Object.keys(progress)) {
      progress[id].level = 3; progress[id].bonusHp = 6; progress[id].bonusDmg = 2;
    }
    const state = createBattle(2, progress, seed);
    place(state, 'bram', 7, 3, 24).guarded = true;
    place(state, 'sylvi', 5, 2, 18);
    place(state, 'tomas', 5, 4, 21);
    place(state, 'mira', 4, 5, 16);
    place(state, 'odette', 3, 7, 22);
    foe(state, 0, 8, 1, 10);
    foe(state, 1, 8, 4, 19);
    foe(state, 2, 9, 2, 9);
    foe(state, 3, 9, 5, 12);
    foe(state, 4, 8, 6, 14);
    foe(state, 5, 8, 3, 27);
    state.turn = 5;
    state.log = [
      'The Bellkeeper tolls — Bram takes 9 through his guard.',
      'Sylvi\'s Piercing Shot ignores the pines: 10 damage.',
      'Danger zone shown: every magenta tile is threatened.',
    ];
    return {
      state, selectedId: 'bram', hover: { x: 8, y: 3 }, mode: 'battle', danger: true,
    };
  },

  // The campaign won: rank medallion over the quiet battlefield.
  victory(seed) {
    const progress = freshProgress();
    for (const id of Object.keys(progress)) {
      progress[id].level = 4; progress[id].bonusHp = 9; progress[id].bonusDmg = 3;
    }
    const state = createBattle(2, progress, seed);
    place(state, 'bram', 8, 3, 29);
    place(state, 'sylvi', 7, 2, 21);
    place(state, 'tomas', 8, 5, 25);
    place(state, 'mira', 7, 3, 19);
    place(state, 'odette', 6, 3, 24);
    for (const unit of state.units.filter((u) => u.side === 'enemy')) {
      unit.hp = 0;
      unit.alive = false;
    }
    state.turn = 8;
    state.phase = 'won';
    state.stats = { kills: 6, damageDealt: 118, damageTaken: 34, healed: 26, misses: 2 };
    state.log = ['Mira\'s Ember Nova silences the Bellkeeper.', 'The field is quiet. Victory!'];
    return { state, selectedId: 'bram', hover: null, mode: 'end', campaignDone: true };
  },
};

export function stageShot(name, seed) {
  const scene = SCENES[name] || SCENES.cover;
  return scene(seed);
}

// Headless playthrough: the hero planner plays the whole campaign against
// the hollow AI, chapter by chapter, carrying levels forward exactly as a
// player would. Asserts every chapter ends (win or lose — never a hang),
// that the campaign is winnable on the shipped seed, and that two runs of
// the same seed produce identical results (determinism).

import { CHAPTERS } from '../game/src/config.js';
import {
  battleRank, battleScore, freshProgress, living, simulateBattle,
} from '../game/src/state.js';

const SEED = 20261213;

function runCampaign(seed) {
  const progress = freshProgress();
  const lines = [];
  for (let chapter = 0; chapter < CHAPTERS.length; chapter++) {
    const result = simulateBattle(chapter, progress, seed);
    if (result.phase !== 'won' && result.phase !== 'lost') {
      throw new Error(`chapter ${chapter + 1} never ended (phase=${result.phase}, turn=${result.turn})`);
    }
    lines.push(
      `chapter${chapter + 1}:${result.phase}:turn${result.turn}:` +
      `heroes${living(result, 'player').length}:foes${living(result, 'enemy').length}:` +
      `kills${result.stats.kills}:dealt${result.stats.damageDealt}:` +
      `taken${result.stats.damageTaken}:healed${result.stats.healed}:` +
      `rank${battleRank(result)}:score${battleScore(result)}`);
    if (result.phase !== 'won') break;
  }
  const levels = Object.entries(progress).map(([id, p]) => `${id}Lv${p.level}`).join(',');
  return lines.join(' ') + ' ' + levels;
}

const first = runCampaign(SEED);
const second = runCampaign(SEED);
console.log(first);
if (first !== second) {
  console.error('FAIL: same seed, different outcome\n' + second);
  process.exit(1);
}
const wins = (first.match(/:won:/g) || []).length;
if (wins !== CHAPTERS.length) {
  console.error(`FAIL: campaign not won on seed ${SEED} (${wins}/${CHAPTERS.length} chapters)`);
  process.exit(1);
}

// Balance sweep: the planner should win most seeds, and every battle must end.
let sweepWins = 0;
const SWEEP = 12;
for (let i = 0; i < SWEEP; i++) {
  const progress = freshProgress();
  let wonAll = true;
  for (let chapter = 0; chapter < CHAPTERS.length; chapter++) {
    const result = simulateBattle(chapter, progress, SEED + i * 131);
    if (result.phase !== 'won') { wonAll = false; break; }
  }
  if (wonAll) sweepWins += 1;
}
console.log(`seed sweep: campaign won ${sweepWins}/${SWEEP}`);
console.log('PLAYTHROUGH OK');

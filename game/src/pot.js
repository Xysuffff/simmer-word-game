// The pot itself: its band, the heat, the flames, the combo and the score. A pour that lands in the
// band opens the pot up a level; a pour that misses costs a flame. Nothing here draws or reads the
// clock, so a run is a pure function of its seed and the words poured into it.
import { ENDLESS_STEP, GAUGE_MAX, LEVEL_MAX, LEVELS, SCORE, START_FLAMES } from './config.js';
import { candidates } from './dictionary.js';
import { heatOf } from './validator.js';

export const HIT = 'hit';
export const EXACT = 'exact';
export const COLD = 'cold';
export const SPILLED = 'spilled';
export const OVER = 'over';

/** The band for a level, shifted upward for every level past INFERNO. */
export function bandFor(level) {
  const shift = ENDLESS_STEP * Math.max(0, level - LEVEL_MAX);
  if (level <= LEVEL_MAX) {
    const step = LEVELS[level - 1];
    return { lo: step.lo, hi: step.hi, min: step.min, name: step.name };
  }
  const last = LEVELS[LEVEL_MAX - 1];
  const lo = Math.min(GAUGE_MAX - 8, last.lo + shift);
  return { lo, hi: Math.min(GAUGE_MAX - 1, last.hi + shift), min: last.min, name: 'INFERNO' };
}

export function createRun(random, mode) {
  const run = {
    mode,
    random,
    level: 1,
    lo: LEVELS[0].lo,
    hi: LEVELS[0].hi,
    min: LEVELS[0].min,
    heat: 0,
    hits: 0,
    flames: START_FLAMES,
    score: 0,
    combo: 0,
    bestCombo: 0,
    vent: 0,
    salt: 0,
    poured: [],
    used: new Set(),
    over: false,
    reasons: [],
    last: null,
  };

  /** Pull the band toward a word the hand can actually make, so a level is never a dead end. */
  function reachable(hand) {
    const band = bandFor(run.level);
    const options = candidates(hand, band.min, heatOf);
    if (options.length === 0) return band;
    const inside = options.some((word) => heatOf(word) >= band.lo && heatOf(word) <= band.hi);
    if (inside) return band;
    const target = heatOf(options[0]);
    const span = band.hi - band.lo;
    const lo = Math.max(3, Math.min(GAUGE_MAX - span - 2, target - Math.floor(span / 2)));
    return { lo, hi: lo + span, min: band.min, name: band.name };
  }

  /** Set the band the hand is played against: the level's band, nudged onto a reachable word. */
  function retarget(hand) {
    const band = reachable(hand);
    run.lo = band.lo;
    run.hi = band.hi;
    run.min = band.min;
  }

  function multiplier() {
    return 1 + run.combo * SCORE.comboStep;
  }

  /**
   * Pour a judged word. `heat` is the word's total. Returns what happened: HIT or EXACT when it
   * landed in the band, COLD when it fell short, SPILLED when it boiled over, OVER when the last
   * flame went out.
   */
  function pour(word, heat) {
    run.last = { word, heat, lo: run.lo, hi: run.hi };
    run.poured.push({ word, heat });
    run.used.add(word);

    if (heat < run.lo) return miss(COLD, word);
    if (heat > run.hi) return miss(SPILLED, word);

    const centre = (run.lo + run.hi) / 2;
    const exact = Math.abs(heat - centre) <= 1;
    run.combo += exact ? 2 : 1;
    run.bestCombo = Math.max(run.bestCombo, run.combo);
    run.heat = heat;
    run.hits += 1;
    run.level = Math.min(99, 1 + Math.floor(run.hits / 2));
    run.score += Math.round(word.length * word.length * SCORE.base * run.level * multiplier() * (exact ? SCORE.exact : 1));
    if (run.combo === 3) run.vent += 1;
    if (run.combo === 4) run.salt += 1;
    run.level += 1;
    run.heat = heat;
    return exact ? EXACT : HIT;
  }

  function miss(kind, word) {
    run.combo = 0;
    run.flames -= 1;
    run.reasons.push(kind === COLD ? `${word} too cold` : `${word} boiled over`);
    if (run.flames <= 0) {
      run.over = true;
      return OVER;
    }
    return kind;
  }

  function ventSteam(hand) {
    if (run.vent <= 0) return false;
    run.vent -= 1;
    hand.vent(2);
    return true;
  }

  function pinchSalt(tile) {
    if (run.salt <= 0 || tile === undefined) return false;
    run.salt -= 1;
    tile.heat = Math.min(9, tile.heat + 4);
    return true;
  }

  run.pour = pour;
  run.reachable = reachable;
  run.retarget = retarget;
  run.ventSteam = ventSteam;
  run.pinchSalt = pinchSalt;
  run.band = () => bandFor(run.level);
  return run;
}

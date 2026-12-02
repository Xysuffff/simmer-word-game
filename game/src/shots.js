// The four screenshot scenes behind ?shot=howto|gameplay|rolling|gameover&seed=N. Each one plays the
// real rules forward under a small solver (spell the real word nearest the middle of the band), so
// the frame is what the game really looks like at that moment, and the same seed always gives it.
import { candidates } from './dictionary.js';
import { heatOf } from './validator.js';

/** The best word the hand can spell for this band: nearest its middle, never a repeat. */
function choose(run, hand) {
  const band = run;
  const options = candidates(hand.hand.map((tile) => tile.letter), band.min, heatOf)
    .filter((word) => !run.used.has(word));
  if (options.length === 0) return null;
  const centre = (band.lo + band.hi) / 2;
  let best = null;
  let bestCost = Infinity;
  for (const word of options) {
    const heat = heatOf(word);
    const outside = heat < band.lo ? band.lo - heat : heat > band.hi ? heat - band.hi : 0;
    const cost = outside * 100 + Math.abs(heat - centre);
    if (cost < bestCost) {
      bestCost = cost;
      best = word;
    }
  }
  return best;
}

/** Rack a word's letters from the hand, one tile each, and pour it. */
function play(game, word) {
  if (word === null) return false;
  for (const letter of word) {
    const tile = game.hand.hand.find((candidate) => candidate.letter === letter);
    if (tile === undefined) return false;
    game.hand.add(tile.id);
  }
  const heat = heatOf(word);
  game.hand.pour();
  game.run.pour(word, heat);
  game.hand.deal();
  game.run.retarget(game.hand.hand);
  return true;
}

/** Rack a word without pouring it, so the gauge can show where it would land. */
function rack(game, word) {
  if (word === null) return 0;
  for (const letter of word) {
    const tile = game.hand.hand.find((candidate) => candidate.letter === letter);
    if (tile === undefined) return 0;
    game.hand.add(tile.id);
  }
  return heatOf(game.hand.word());
}

function begin(game, seed) {
  game.mode = 'endless';
  game.screen = 'play';
  game.run = game.runFactory(seed);
  game.hand = game.handFactory(seed);
  game.hand.reset();
  game.run.retarget(game.hand.hand);
}

function step(game, limit, until) {
  for (let i = 0; i < limit; i += 1) {
    if (until(game)) return true;
    const word = choose(game.run, game.hand);
    if (word === null) {
      const fallback = candidates(game.hand.hand.map((tile) => tile.letter), 3, heatOf)[0] ?? null;
      if (fallback === null) return false;
      play(game, fallback);
      continue;
    }
    play(game, word);
  }
  return until(game);
}

/** A real word the hand can spell whose heat really lands inside the band, nearest its middle. */
function inBandWord(run, hand) {
  const band = run;
  const options = candidates(hand.hand.map((tile) => tile.letter), band.min, heatOf)
    .filter((word) => !run.used.has(word))
    .filter((word) => heatOf(word) >= band.lo && heatOf(word) <= band.hi);
  if (options.length === 0) return null;
  const centre = (band.lo + band.hi) / 2;
  return options.sort((a, b) => Math.abs(heatOf(a) - centre) - Math.abs(heatOf(b) - centre))[0];
}

/** Deal again until the hand can spell a word inside the band (a dead hand is a dead frame). */
function fill(game, tries = 10) {
  for (let i = 0; i < tries; i += 1) {
    if (inBandWord(game.run, game.hand) !== null) return true;
    game.hand.reset();
    game.run.retarget(game.hand.hand);
  }
  return false;
}

/**
 * Put `game` on the named scene. The boot passes the run and hand factories and the effects pool,
 * so this module never touches the loop's own singletons.
 */
export function stageShot(name, game, tools) {
  const { random, createRun, createHand, effects, seed } = tools;
  game.runFactory = (seed) => createRun(random(seed), 'endless');
  game.handFactory = (seed) => createHand(random(seed));
  effects.clear();
  game.message = { value: '', kind: 'info', at: -99 };

  if (name === 'howto') {
    game.screen = 'title';
    game.mode = 'daily';
    return;
  }

  begin(game, seed ?? 5);
  window.__inBand = () => inBandWord(game.run, game.hand);

  if (name === 'gameplay') {
    // Level three, a landed streak behind it and a word racked that really sits in the band.
    step(game, 60, (state) => state.run.level >= 3 && state.run.combo >= 3);
    fill(game);
    if (game.run.combo > 3) game.run.combo = 3;
    game.run.bestCombo = Math.max(game.run.bestCombo, game.run.combo);
    const heat = rack(game, inBandWord(game.run, game.hand));
    game.run.heat = Math.max(game.run.heat, heat);
    game.message = { value: `WORD ${heat} — IN THE BAND, POUR IT`, kind: 'good', at: 1.4 };
    effects.steam(game.layout.pot.x + game.layout.pot.w / 2, game.layout.pot.y + 40, 20);
    return;
  }

  if (name === 'rolling') {
    // A word dead centre: pour it, let the combo jump, and keep the embers on the frame.
    step(game, 60, (state) => state.run.level >= 3 && state.run.combo >= 2);
    fill(game);
    play(game, inBandWord(game.run, game.hand));
    game.run.combo = 4;
    game.run.bestCombo = Math.max(game.run.bestCombo, 4);
    fill(game);
    rack(game, inBandWord(game.run, game.hand));
    const pivot = { x: game.layout.pot.x + game.layout.pot.w / 2, y: game.layout.pot.y + 40 };
    effects.embers(pivot.x - 60, pivot.y + 90, 40);
    effects.embers(pivot.x + 60, pivot.y + 90, 40);
    effects.steam(pivot.x, pivot.y, 30);
    game.message = { value: 'ROLLING BOIL! DEAD CENTRE, DOUBLE SCORE', kind: 'exact', at: 1.4 };
    return;
  }

  if (name === 'gameover') {
    step(game, 200, (state) => state.run.over);
    game.run.over = true;
    game.run.flames = 0;
    game.screen = 'over';
    game.best.endless = Math.max(1400, game.run.score);
    return;
  }

  game.screen = 'play';
}

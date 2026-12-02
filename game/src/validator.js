// The two judgements a pour needs: is this a word the hand can actually spell, and how hot does it
// burn. Both are pure, so the shot runner and the autopilot reach the same answers the player does.
import { HEAT } from './config.js';
import { has } from './dictionary.js';

/** The heat a word carries: the sum of its letters' values. */
export function heatOf(word) {
  let total = 0;
  for (const letter of word) total += HEAT[letter] ?? 0;
  return total;
}

/** Heat per letter, for the rack readout: a word is hot because of what it spells, not its length. */
export function averageHeat(word) {
  return word.length === 0 ? 0 : heatOf(word) / word.length;
}

/** Does the hand still hold a tile for every letter of the word? Tiles are objects, letters are not. */
export function canSpell(word, tiles) {
  const pool = tiles.map((tile) => (typeof tile === 'string' ? tile : tile.letter));
  for (const letter of word) {
    const at = pool.indexOf(letter);
    if (at === -1) return false;
    pool.splice(at, 1);
  }
  return true;
}

export const POUR_OK = 'ok';
export const POUR_NOT_A_WORD = 'not-a-word';
export const POUR_TOO_SHORT = 'too-short';
export const POUR_UNSPELLABLE = 'unspellable';

/** Judge one pour. `min` is the level's shortest allowed word, `used` the words already poured. */
export function judge(word, tiles, min, used) {
  if (word.length < min) return { verdict: POUR_TOO_SHORT };
  if (used.has(word)) return { verdict: POUR_NOT_A_WORD, reason: 'already poured' };
  if (!canSpell(word, tiles)) return { verdict: POUR_UNSPELLABLE };
  if (!has(word)) return { verdict: POUR_NOT_A_WORD };
  return { verdict: POUR_OK, heat: heatOf(word) };
}

// The hand: the tiles a player can spell from, the rack they spell into, and the refill. A tile is
// a letter with its heat and a stable id, so the rack holds references and the renderer can animate
// one tile from the hand to the rack without the rules knowing about pixels.
import { HAND_SIZE, RACK_SLOTS } from './config.js';
import { HEAT } from './config.js';

let nextId = 1;

function makeTile(letter) {
  return { id: nextId++, letter, heat: HEAT[letter] ?? 0, at: 0 };
}

/**
 * A hand of `size` tiles and the rack beside it. `random` is the run's seeded generator, so the
 * same seed always deals the same letters.
 */
export function createHand(random, size = HAND_SIZE) {
  const hand = [];
  const rack = [];

  function deal() {
    while (hand.length < size) hand.push(makeTile(pickLetter(random)));
  }

  function clearRack() {
    while (rack.length > 0) rack.pop();
  }

  /** Put the tile with this id on the rack. Returns true when it moved. */
  function add(id) {
    if (rack.length >= RACK_SLOTS) return false;
    const at = hand.findIndex((tile) => tile.id === id);
    if (at === -1) return false;
    rack.push(hand.splice(at, 1)[0]);
    return true;
  }

  /** Take the last racked tile back to the hand. */
  function undo() {
    const tile = rack.pop();
    if (tile === undefined) return null;
    hand.push(tile);
    return tile;
  }

  /** The letters racked so far, in order. */
  function word() {
    return rack.map((tile) => tile.letter).join('');
  }

  /** Burn the racked tiles for good. */
  function pour() {
    const letters = rack.map((tile) => tile.letter);
    clearRack();
    return letters;
  }

  /** Keep only the hand's first `keep` tiles: the steam vent throws the rest away. */
  function vent(count) {
    const thrown = hand.splice(0, Math.min(count, hand.length));
    deal();
    return thrown.length;
  }

  function reset() {
    hand.length = 0;
    clearRack();
    deal();
  }

  return { hand, rack, deal, clearRack, add, undo, word, pour, vent, reset };
}

const WEIGHTS = [
  ['e', 12], ['a', 9], ['i', 9], ['o', 8], ['t', 9], ['n', 7], ['s', 6], ['r', 6],
  ['l', 5], ['d', 4], ['u', 4], ['h', 4], ['c', 3], ['m', 3], ['g', 3], ['p', 3],
  ['b', 2], ['f', 2], ['y', 2], ['w', 2], ['k', 2], ['v', 2], ['x', 1], ['j', 1],
  ['z', 1], ['q', 1],
];

const BAG = WEIGHTS.flatMap(([letter, weight]) => Array.from({ length: weight }, () => letter));

/** Letters come from a bag weighted like English, so hot letters stay a prize, not a wall. */
function pickLetter(random) {
  return BAG[Math.floor(random() * BAG.length)];
}

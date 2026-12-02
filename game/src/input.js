// Pointer and keyboard, reduced to the handful of commands the pot understands. A press is queued
// as a flag or a target and taken once by the loop, so nothing is lost or applied twice between
// frames; the key repeat storms of a held key are filtered out.
import { handRects, rackRects } from './tiles.js';

export const CMD_POUR = 1;
export const CMD_UNDO = 2;
export const CMD_VENT = 4;
export const CMD_SALT = 8;
export const CMD_PAUSE = 16;
export const CMD_START = 32;
export const CMD_MODE = 64;

const CODES = new Map([
  ['Enter', CMD_POUR],
  ['NumpadEnter', CMD_POUR],
  ['Backspace', CMD_UNDO],
  ['KeyV', CMD_VENT],
  ['KeyS', CMD_SALT],
  ['Escape', CMD_PAUSE],
  ['KeyP', CMD_PAUSE],
  ['Space', CMD_START],
  ['Digit1', CMD_MODE],
  ['Digit2', CMD_MODE],
]);

/**
 * `view` answers the current geometry: the hand's tiles and rects, the rack's rects, the skill
 * buttons and the mode buttons. It is read at the moment of the press, never stored.
 */
export function createInput(canvas, view) {
  let commands = 0;
  let mode = 'daily';
  let point = null;

  window.addEventListener('keydown', (event) => {
    const command = CODES.get(event.code);
    if (command === undefined) return;
    if (command === CMD_MODE) mode = event.code === 'Digit1' ? 'daily' : 'endless';
    if (!event.repeat) commands |= command;
    event.preventDefault();
  });

  function local(event) {
    const box = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) / box.width) * view.width(),
      y: ((event.clientY - box.top) / box.height) * view.height(),
    };
  }

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    const at = local(event);
    const shape = view.shape();

    for (let i = 0; i < shape.modes.length; i += 1) {
      if (hit(shape.modes[i], at)) {
        mode = i === 0 ? 'daily' : 'endless';
        commands |= CMD_MODE;
        return;
      }
    }
    if (shape.start !== null && hit(shape.start, at)) {
      commands |= CMD_START;
      return;
    }
    if (shape.vent !== null && hit(shape.vent, at)) {
      commands |= CMD_VENT;
      return;
    }
    if (shape.salt !== null && hit(shape.salt, at)) {
      commands |= CMD_SALT;
      return;
    }
    if (shape.pour !== null && hit(shape.pour, at)) {
      commands |= CMD_POUR;
      return;
    }
    // A racked tile goes back; a hand tile comes forward.
    const racks = rackRects(shape.rack, shape.portrait);
    for (let i = racks.length - 1; i >= 0; i -= 1) {
      if (shape.racked[i] !== undefined && hit(racks[i], at)) {
        point = { kind: 'undo', index: i };
        commands |= CMD_UNDO;
        return;
      }
    }
    const hands = handRects(shape.hand, shape.tiles.length, shape.portrait);
    for (let i = 0; i < hands.length; i += 1) {
      if (hit(hands[i], at) && shape.tiles[i] !== undefined) {
        point = { kind: 'lift', id: shape.tiles[i].id };
        return;
      }
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    const at = local(event);
    const shape = view.shape();
    const hands = handRects(shape.hand, shape.tiles.length, shape.portrait);
    let over = false;
    for (const rect of hands) if (hit(rect, at)) over = true;
    canvas.style.cursor = over ? 'pointer' : 'default';
  });

  return {
    take() {
      const taken = commands;
      commands = 0;
      const picked = point;
      point = null;
      return { commands: taken, point: picked };
    },
    /** The mode the player last picked on the title screen. */
    mode() {
      return mode;
    },
  };
}

function hit(rect, at) {
  return rect !== null && at.x >= rect.x && at.x <= rect.x + rect.w && at.y >= rect.y && at.y <= rect.y + rect.h;
}

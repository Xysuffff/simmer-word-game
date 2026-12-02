// The one loop: reads the input, applies it to the pot, paints the frame. The game moves between
// four screens — title, play, paused, over — and nothing else. ?shot=<name>&seed=<n> stages a scene
// instead of running the loop, paints it twice and raises window.__shotReady for the camera.
import {
  FIELD, GAUGE_MAX, LAYOUT_TALL, LAYOUT_WIDE, MONO, PALETTE, PORTRAIT_FIELD, STORE,
} from './config.js';
import { candidates, count, isReady, loadDictionary } from './dictionary.js';
import { createHand } from './hand.js';
import { bandFor, COLD, createRun, EXACT, HIT, OVER, SPILLED } from './pot.js';
import { heatOf, judge, POUR_NOT_A_WORD, POUR_OK, POUR_TOO_SHORT, POUR_UNSPELLABLE } from './validator.js';
import { drawGauge, drawSkills } from './gauge.js';
import { drawHand, drawHeatReadout, drawRack, handRects } from './tiles.js';
import {
  createEffects, drawGaugeCaption, drawGlow, drawHud, drawPot, drawTitle, roundRect, text,
  SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE,
} from './screens.js';
import { CMD_MODE, CMD_PAUSE, CMD_POUR, CMD_SALT, CMD_START, CMD_UNDO, CMD_VENT, createInput } from './input.js';
import { stageShot } from './shots.js';
import * as audio from './audio.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const context = canvas.getContext('2d');
const effects = createEffects();

const game = {
  screen: SCREEN_TITLE,
  mode: 'daily',
  seed: 0,
  run: null,
  hand: null,
  message: { value: '', kind: 'info', at: -99 },
  shake: 0,
  time: 0,
  best: { daily: 0, endless: 0 },
  portrait: false,
  layout: LAYOUT_WIDE,
  field: FIELD,
};

function random(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function dailySeed() {
  const today = new Date();
  const stamp = `${today.getUTCFullYear()}-${today.getUTCMonth() + 1}-${today.getUTCDate()}`;
  let hash = 2166136261;
  for (const char of stamp) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}

function readBest(mode) {
  try {
    return Number.parseInt(window.localStorage.getItem(mode === 'daily' ? STORE.bestDaily : STORE.bestEndless) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(mode, value) {
  try {
    window.localStorage.setItem(mode === 'daily' ? STORE.bestDaily : STORE.bestEndless, String(value));
  } catch {
    // Storage can be off: the best then lasts this visit.
  }
}

function say(value, kind = 'info') {
  game.message = { value, kind, at: game.time };
  status.textContent = value;
}

function startRun(mode) {
  game.mode = mode;
  game.seed = Number.isInteger(seedParam) ? seedParam : mode === 'daily' ? dailySeed() : Math.floor(Math.random() * 4294967296);
  const rng = random(game.seed);
  game.run = createRun(rng, mode);
  game.hand = createHand(rng);
  game.hand.reset();
  game.run.retarget(game.hand.hand);
  game.screen = SCREEN_PLAY;
  effects.clear();
  say(mode === 'daily' ? 'Daily pot: the same letters for everyone today.' : 'Endless pot. Go.');
}

function pendingHeat() {
  let total = 0;
  for (const tile of game.hand.rack) total += tile.heat;
  return total;
}

/**
 * A hand with no word in it at all is a dead end, so a refill that lands on one is dealt again. Three
 * tries is enough: a nine-letter hand with no four-letter word is vanishingly rare twice.
 */
function ensurePlayable() {
  const min = game.run.min;
  for (let tries = 0; tries < 3; tries += 1) {
    if (candidates(game.hand.hand.map((tile) => tile.letter), min, heatOf).length > 0) return;
    game.hand.reset();
  }
}

function pour() {
  if (game.screen !== SCREEN_PLAY) return;
  const word = game.hand.word();
  if (word.length === 0) {
    say('Rack a few letters first.');
    audio.reject();
    return;
  }
  const band = { lo: game.run.lo, hi: game.run.hi, min: game.run.min, name: bandFor(game.run.level).name };
  const verdict = judge(word, game.hand.rack, band.min, game.run.used);
  if (verdict.verdict !== POUR_OK) {
    const why = verdict.verdict === POUR_TOO_SHORT
      ? `A word needs ${band.min} letters here.`
      : verdict.verdict === POUR_UNSPELLABLE
        ? 'Those tiles are not in the hand.'
        : verdict.reason === 'already poured'
          ? `You already poured ${word.toUpperCase()}.`
          : `${word.toUpperCase()} is not in the word list.`;
    say(why, 'bad');
    game.shake = 1;
    audio.reject();
    return;
  }

  const heat = verdict.heat;
  game.hand.pour();
  const outcome = game.run.pour(word, heat);
  game.hand.deal();
  ensurePlayable();
  game.run.retarget(game.hand.hand);
  audio.pour(heat);

  const pivot = { x: game.layout.pot.x + game.layout.pot.w / 2, y: game.layout.pot.y + 40 };
  if (outcome === HIT || outcome === EXACT) {
    effects.steam(pivot.x, pivot.y, outcome === EXACT ? 26 : 12);
    if (outcome === EXACT) {
      effects.embers(pivot.x, pivot.y + 60, 46);
      audio.exact(game.run.combo);
      say(`ROLLING BOIL! ${word.toUpperCase()} = ${heat}. Combo x${game.run.combo}.`, 'exact');
    } else {
      audio.hit(game.run.combo);
      say(`${word.toUpperCase()} = ${heat}. In the band.`, 'good');
    }
  } else if (outcome === COLD) {
    audio.cold();
    say(`${word.toUpperCase()} = ${heat}: too cold.`, 'bad');
  } else if (outcome === SPILLED) {
    audio.spilled();
    say(`${word.toUpperCase()} = ${heat}: boiled over.`, 'bad');
  }

  if (outcome === OVER || game.run.over) {
    game.screen = SCREEN_OVER;
    if (game.run.score > readBest(game.mode)) saveBest(game.mode, game.run.score);
    game.best[game.mode] = Math.max(game.best[game.mode], game.run.score);
    audio.over();
    say(`The pot is out. Score ${game.run.score}.`);
  }
}

function useVent() {
  if (game.run.vent <= 0) {
    say('No steam banked: build a combo of three.');
    return;
  }
  game.hand.clearRack();
  game.run.ventSteam(game.hand);
  audio.skill();
  say('Vent steam: two tiles thrown out.');
}

function useSalt() {
  if (game.run.salt <= 0) {
    say('No salt left: land a rolling boil first.');
    return;
  }
  const tile = game.hand.rack[game.hand.rack.length - 1] ?? game.hand.hand[game.hand.hand.length - 1];
  if (tile === undefined) return;
  game.run.pinchSalt(tile);
  audio.skill();
  say('Pinch of salt: +4 heat on one tile.');
}

function shareCard() {
  const run = game.run;
  const card = [
    `SIMMER — ${run.mode === 'daily' ? 'Daily Pot' : 'Endless'}`,
    `Score ${run.score} · ${bandFor(run.level).name} · best combo x${run.bestCombo}`,
    run.poured.slice(-5).map((entry) => `${entry.word.toUpperCase()} ${entry.heat}`).join('  '),
  ].join('\n');
  if (navigator.clipboard?.writeText !== undefined) {
    navigator.clipboard.writeText(card).then(() => say('Card copied to the clipboard.'), () => say('Card ready to copy.'));
  } else {
    say(card.replace(/\n/g, ' · '));
  }
}

function resize() {
  const portrait = window.innerHeight > window.innerWidth * 1.04;
  game.portrait = portrait;
  game.field = portrait ? PORTRAIT_FIELD : FIELD;
  game.layout = portrait ? LAYOUT_TALL : LAYOUT_WIDE;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(game.field.width * ratio);
  canvas.height = Math.round(game.field.height * ratio);
  const scale = Math.min(window.innerWidth / game.field.width, window.innerHeight / game.field.height);
  canvas.style.width = `${Math.round(game.field.width * scale)}px`;
  canvas.style.height = `${Math.round(game.field.height * scale)}px`;
}

function overButtons(field) {
  return [
    { x: field.width / 2 - 300, y: field.height - 122, w: 280, h: 58 },
    { x: field.width / 2 + 20, y: field.height - 122, w: 280, h: 58 },
  ];
}

const view = {
  width: () => game.field.width,
  height: () => game.field.height,
  shape: () => {
    const field = game.field;
    const modes = [
      { x: field.width / 2 - 252, y: 606, w: 232, h: 54 },
      { x: field.width / 2 + 20, y: 606, w: 232, h: 54 },
    ];
    const skill = game.layout.skills;
    return {
      portrait: game.portrait,
      tiles: game.hand?.hand ?? [],
      racked: game.hand?.rack ?? [],
      hand: game.layout.hand,
      rack: game.layout.rack,
      modes: game.screen === SCREEN_TITLE ? modes : [],
      start: null,
      vent: game.screen === SCREEN_PLAY ? skill : null,
      salt: game.screen === SCREEN_PLAY ? { ...skill, x: skill.x + (game.portrait ? 0 : 132) } : null,
      pour: game.screen === SCREEN_PLAY ? game.layout.pour : null,
      over: game.screen === SCREEN_OVER ? overButtons(field) : [],
    };
  },
};

const input = createInput(canvas, view);

// What the loop is doing, for the local play test and the shot runner: read only, never written.
window.__debugState = () => ({
  screen: game.screen,
  score: game.run?.score ?? 0,
  combo: game.run?.combo ?? 0,
  flames: game.run?.flames ?? 0,
  level: game.run?.level ?? 0,
  band: `${game.run?.lo}-${game.run?.hi}`,
  rack: game.hand?.rack.length ?? 0,
  hand: game.hand?.hand.map((tile) => tile.letter).join('') ?? '',
  message: game.message.value,
});

/** The hand's tile boxes in viewport pixels, so the play test can click them like a person. */
window.__handRects = () => {
  const box = canvas.getBoundingClientRect();
  const scale = box.width / game.field.width;
  return handRects(game.layout.hand, game.hand?.hand.length ?? 0, game.portrait)
    .map((rect) => ({ x: box.left + rect.x * scale, y: box.top + rect.y * scale, w: rect.w * scale, h: rect.h * scale }));
};

/** Where the first hand tile with this letter is, in viewport pixels: the play test clicks by letter. */
window.__tilePoint = (letter) => {
  const at = game.hand.hand.findIndex((tile) => tile.letter === letter);
  if (at === -1) return null;
  return window.__handRects()[at] ?? null;
};

/** A playable word and the hand indices that spell it, so the play test pours something real. */
window.__pickWord = () => {
  const hand = game.hand.hand;
  const words = candidates(hand.map((tile) => tile.letter), game.run.min, heatOf);
  const inBand = words.find((word) => heatOf(word) >= game.run.lo && heatOf(word) <= game.run.hi);
  const word = inBand ?? words[0];
  if (word === undefined) return null;
  const used = new Array(hand.length).fill(false);
  const indices = [];
  for (const letter of word) {
    const at = hand.findIndex((tile, i) => !used[i] && tile.letter === letter);
    if (at === -1) return null;
    used[at] = true;
    indices.push(at);
  }
  return { word, indices, heat: heatOf(word) };
};

function applyInput() {
  const taken = input.take();
  const commands = taken.commands;

  if (game.screen === SCREEN_TITLE) {
    if (commands & CMD_MODE) {
      audio.unlock();
      game.mode = input.mode();
      return;
    }
    if (commands & (CMD_START | CMD_POUR)) {
      audio.unlock();
      startRun(game.mode);
    }
    return;
  }
  if (game.screen === SCREEN_OVER) {
    if (commands & (CMD_START | CMD_POUR)) startRun(game.mode);
    return;
  }
  if (commands & CMD_PAUSE) {
    game.screen = game.screen === SCREEN_PAUSED ? SCREEN_PLAY : SCREEN_PAUSED;
    return;
  }
  if (game.screen !== SCREEN_PLAY) return;

  if (commands & CMD_POUR) pour();
  if (commands & CMD_VENT) useVent();
  if (commands & CMD_SALT) useSalt();
  if (taken.point?.kind === 'lift') game.hand.add(taken.point.id);
  if (commands & CMD_UNDO) game.hand.undo();
}

function drawPlay() {
  const { field, layout } = game;
  const run = game.run;
  const band = { lo: run.lo, hi: run.hi, min: run.min, name: bandFor(run.level).name };
  const heat = pendingHeat();

  context.fillStyle = PALETTE.ink;
  context.fillRect(0, 0, field.width, field.height);
  drawGlow(context, layout.pot, Math.min(1, run.level / 5));

  const shake = game.shake > 0 ? Math.sin(game.time * 60) * game.shake * 7 : 0;
  context.save();
  context.translate(shake, 0);

  drawGauge(context, layout.gauge, band, heat, !game.portrait);
  drawGaugeCaption(context, layout.gauge, band, heat, band.min);
  drawPot(context, layout.pot, Math.min(1, run.heat / GAUGE_MAX), Math.min(1, run.level / 5), game.time);
  effects.draw(context);

  drawRack(context, game.hand.rack, layout.rack, game.portrait);
  drawHeatReadout(context, layout.rack, heat, band, game.hand.rack.length, !game.portrait);
  drawHand(context, game.hand.hand, handRects(layout.hand, game.hand.hand.length, game.portrait));

  drawSkills(context, layout.skills, run, !game.portrait);
  drawPourButton(context, layout.pour, game.hand.rack.length > 0);

  drawHud(context, layout.hud, run, band);
  context.restore();

  if (game.message.value !== '' && game.time - game.message.at < 3.4) {
    drawMessage(context, layout, game.message);
  }
}

function drawPourButton(ctx, rect, ready) {
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 12);
  ctx.fillStyle = ready ? PALETTE.amber : 'rgba(20,27,36,0.9)';
  ctx.fill();
  ctx.strokeStyle = ready ? PALETTE.gold : PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, 'POUR  ⏎', rect.x + rect.w / 2, rect.y + rect.h / 2 + 8, 20, ready ? PALETTE.ink : PALETTE.dim, 'center', MONO, '700');
}

function drawMessage(ctx, layout, message) {
  const colour = message.kind === 'bad' ? PALETTE.bad : message.kind === 'exact' ? PALETTE.gold : message.kind === 'good' ? PALETTE.cool : PALETTE.text;
  const width = Math.min(layout.pot.w, ctx.measureText(message.value).width + 64);
  const y = layout.pot.y + layout.pot.h - 40;
  roundRect(ctx, layout.pot.x + layout.pot.w / 2 - width / 2, y, width, 46, 12);
  ctx.fillStyle = 'rgba(7,9,12,0.86)';
  ctx.fill();
  ctx.strokeStyle = colour;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, message.value, layout.pot.x + layout.pot.w / 2, y + 31, 20, colour, 'center', MONO, '700');
}

function drawPaused() {
  const { field } = game;
  context.fillStyle = 'rgba(7,9,12,0.78)';
  context.fillRect(0, 0, field.width, field.height);
  text(context, 'PAUSED', field.width / 2, field.height / 2 - 10, 64, PALETTE.text, 'center', undefined, '800');
  text(context, 'ESC or P to carry on', field.width / 2, field.height / 2 + 40, 22, PALETTE.dim, 'center');
}

function panelAt(x, y, w, h) {
  roundRect(context, x, y, w, h, 20);
  context.fillStyle = PALETTE.panel;
  context.fill();
  context.strokeStyle = PALETTE.panelEdge;
  context.lineWidth = 2;
  context.stroke();
}

function drawOver() {
  const { field, layout } = game;
  const run = game.run;
  context.fillStyle = 'rgba(7,9,12,0.9)';
  context.fillRect(0, 0, field.width, field.height);

  panelAt(layout.panel.x, layout.panel.y, layout.panel.w, field.height - 130);
  text(context, 'POT OUT', field.width / 2, layout.panel.y + 84, 72, PALETTE.amber, 'center', undefined, '900');
  text(context, run.mode === 'daily' ? 'DAILY POT' : 'ENDLESS', field.width / 2, layout.panel.y + 124, 26, PALETTE.dim, 'center', MONO, '700');

  text(context, `${run.score}`, field.width / 2, layout.panel.y + 220, 96, PALETTE.text, 'center', MONO, '700');
  text(context, `SCORE · BEST ${Math.max(game.best[run.mode], run.score)}`, field.width / 2, layout.panel.y + 254, 22, PALETTE.dim, 'center');
  text(context, `${bandFor(run.level).name} · BEST COMBO x${run.bestCombo} · ${run.poured.length} WORDS`, field.width / 2, layout.panel.y + 294, 22, PALETTE.amber, 'center', MONO, '700');

  const potWords = run.poured.slice().sort((a, b) => b.heat - a.heat).slice(0, 4);
  potWords.forEach((entry, i) => {
    const y = layout.panel.y + 350 + i * 40;
    text(context, entry.word.toUpperCase(), layout.panel.x + 90, y, 30, PALETTE.text, 'left', MONO, '700');
    text(context, `${entry.heat} heat`, layout.panel.x + 360, y, 22, PALETTE.dim, 'left');
    if (entry.heat >= bandFor(run.level).lo) text(context, 'landed', layout.panel.x + 470, y, 20, PALETTE.cool, 'left');
  });

  const buttons = overButtons(field);
  roundRect(context, buttons[0].x, buttons[0].y, buttons[0].w, buttons[0].h, 14);
  context.fillStyle = PALETTE.amber;
  context.fill();
  roundRect(context, buttons[1].x, buttons[1].y, buttons[1].w, buttons[1].h, 14);
  context.fillStyle = PALETTE.panel;
  context.fill();
  context.strokeStyle = PALETTE.panelEdge;
  context.lineWidth = 2;
  context.stroke();
  text(context, 'PLAY AGAIN', buttons[0].x + buttons[0].w / 2, buttons[0].y + 38, 24, PALETTE.ink, 'center', undefined, '800');
  text(context, 'SHARE CARD', buttons[1].x + buttons[1].w / 2, buttons[1].y + 38, 24, PALETTE.text, 'center', undefined, '800');
}

function draw() {
  if (game.screen === SCREEN_TITLE) {
    drawTitle(context, game.field, game.mode);
    return;
  }
  drawPlay();
  if (game.screen === SCREEN_PAUSED) drawPaused();
  if (game.screen === SCREEN_OVER) drawOver();
}

function frame() {
  requestAnimationFrame(frame);
  game.time += 1 / 60;
  game.shake = Math.max(0, game.shake - 0.06);
  effects.update(1 / 60);
  if (isReady()) applyInput();
  if (game.run !== null && game.screen === SCREEN_PLAY) {
    const pot = game.layout.pot;
    if (Math.random() < 0.35) effects.steam(pot.x + pot.w / 2 + (Math.random() - 0.5) * 140, pot.y + 26, 1);
  }
  draw();
}

canvas.addEventListener('pointerdown', (event) => {
  if (game.screen !== SCREEN_OVER) return;
  const box = canvas.getBoundingClientRect();
  const at = {
    x: ((event.clientX - box.left) / box.width) * game.field.width,
    y: ((event.clientY - box.top) / box.height) * game.field.height,
  };
  const buttons = overButtons(game.field);
  for (const [index, rect] of buttons.entries()) {
    if (at.x >= rect.x && at.x <= rect.x + rect.w && at.y >= rect.y && at.y <= rect.y + rect.h) {
      if (index === 0) startRun(game.mode);
      else shareCard();
      return;
    }
  }
});

let painted = 0;
function paintTwice() {
  draw();
  painted += 1;
  if (painted < 2) requestAnimationFrame(paintTwice);
  else window.__shotReady = true;
}

async function boot() {
  resize();
  window.addEventListener('resize', resize);
  game.best.daily = readBest('daily');
  game.best.endless = readBest('endless');
  const words = await loadDictionary();
  window.__debug = { count, candidates, hand: () => game.hand?.hand.map((tile) => tile.letter).join('') };

  if (shot !== null) {
    stageShot(shot, game, { random, createRun, createHand, effects, startRun, seed: Number.isInteger(seedParam) ? seedParam : 5 });
    effects.update(0.24);
    game.time = 1.4;
    window.__shotState = JSON.stringify({
      level: game.run?.level ?? 0,
      combo: game.run?.combo ?? 0,
      band: `${game.run?.lo}-${game.run?.hi}`,
      min: game.run?.min,
      rack: game.hand?.rack.length ?? 0,
      rackHeat: game.hand?.rack.reduce((sum, tile) => sum + tile.heat, 0) ?? 0,
      hand: game.hand?.hand.map((tile) => tile.letter).join('') ?? '',
    });
    requestAnimationFrame(paintTwice);
    return;
  }

  if (words.count() < 200) say('Word list is short: playing from the built-in list.');
  else status.textContent = `SIMMER, ${count()} words loaded. Press 1 for the daily pot or 2 for endless, then ENTER.`;
  requestAnimationFrame(frame);
}

boot();

// Every number, colour and layout rectangle the game uses. The pot is drawn on a fixed logical
// field; the renderer scales it to the window, so no rule depends on the screen size.

export const FIELD = { width: 1280, height: 720 };
export const PORTRAIT_FIELD = { width: 720, height: 1080 };

/** How much heat each letter carries. Rare letters burn hot, common ones stay cool. */
export const HEAT = {
  a: 1, b: 4, c: 3, d: 3, e: 1, f: 4, g: 3, h: 3, i: 1, j: 8, k: 6, l: 2, m: 3,
  n: 2, o: 1, p: 4, q: 9, r: 2, s: 1, t: 1, u: 2, v: 6, w: 5, x: 8, y: 4, z: 9,
};

export const GAUGE_MAX = 44;
export const HAND_SIZE = 9;
export const RACK_SLOTS = 8;
export const START_FLAMES = 3;

/**
 * The five heats of the pot. Each one names a band on the gauge: the word's total heat must land
 * inside `lo..hi`. Bands climb, so a player reaches for longer and hotter words as the pot gets
 * angrier.
 */
export const LEVELS = [
  { name: 'WARM', lo: 6, hi: 12, min: 3 },
  { name: 'SIMMER', lo: 8, hi: 14, min: 3 },
  { name: 'BUBBLING', lo: 10, hi: 16, min: 4 },
  { name: 'SEARING', lo: 12, hi: 18, min: 4 },
  { name: 'INFERNO', lo: 14, hi: 20, min: 5 },
];

export const LEVEL_MAX = LEVELS.length;
/** Heat the band shifts by each time the pot keeps boiling past INFERNO. */
export const ENDLESS_STEP = 2;

export const SCORE = { base: 6, exact: 2, comboStep: 0.25 };

export const PALETTE = {
  ink: '#07090c',
  shell: '#0e131a',
  panel: '#141b24',
  panelEdge: '#243040',
  steel: '#39434f',
  steelDark: '#222a33',
  text: '#f6f2e7',
  dim: '#9aa7b6',
  cool: '#7fe3d4',
  amber: '#ffb347',
  ember: '#ff7a2f',
  gold: '#ffd76e',
  bad: '#ff5d5d',
  tile: '#1d2732',
  tileEdge: '#33414f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const MONO = 'ui-monospace, "SF Mono", Menlo, monospace';

export const STORE = { bestDaily: 'simmer.best.daily', bestEndless: 'simmer.best.endless' };

/** Landscape rectangles, in field pixels: gauge on the left, pot on the right, rack and hand low. */
export const LAYOUT_WIDE = {
  gauge: { x: 64, y: 176, w: 84, h: 386 },
  pot: { x: 300, y: 132, w: 620, h: 344 },
  rack: { x: 300, y: 482, w: 620, h: 76 },
  hand: { x: 190, y: 596, w: 860, h: 96 },
  hud: { x: 64, y: 36, w: 1152 },
  panel: { x: 190, y: 60, w: 900 },
  skills: { x: 946, y: 596, w: 254, h: 44 },
  pour: { x: 946, y: 648, w: 254, h: 44 },
};

/** Portrait rectangles: the gauge lies across the top, the pot under it, tiles near the thumb. */
export const LAYOUT_TALL = {
  gauge: { x: 40, y: 136, w: 640, h: 76 },
  pot: { x: 60, y: 244, w: 600, h: 326 },
  rack: { x: 40, y: 606, w: 640, h: 82 },
  hand: { x: 30, y: 700, w: 660, h: 246 },
  hud: { x: 32, y: 28, w: 656 },
  panel: { x: 30, y: 56, w: 660 },
  skills: { x: 30, y: 956, w: 330, h: 56 },
  pour: { x: 370, y: 956, w: 320, h: 56 },
};

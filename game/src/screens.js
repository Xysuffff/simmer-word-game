// All the painting that is not a gauge or a tile: the pot, the title and how-to-play card, the HUD,
// the pause and end cards, and the steam and ember particles. Flat shapes and canvas text only, so
// a frame allocates nothing after boot.
import { FONT, GAUGE_MAX, MONO, PALETTE } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const fonts = new Map();

function font(size, family) {
  const key = `${size}:${family}`;
  let value = fonts.get(key);
  if (value === undefined) {
    value = `${size}px ${family}`;
    fonts.set(key, value);
  }
  return value;
}

export function text(ctx, value, x, y, size, colour, align = 'left', family = FONT, weight = '') {
  ctx.font = `${weight === '' ? '' : `${weight} `}${font(size, family)}`;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(value, x, y);
}

export function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function panel(ctx, x, y, w, h, fill = PALETTE.panel, edge = PALETTE.panelEdge) {
  roundRect(ctx, x, y, w, h, 18);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2;
  ctx.stroke();
}

/** A short flame: three lobes over a bowl, filled with a vertical ember gradient. */
export function flame(ctx, x, y, size, lit) {
  const w = size * 0.72;
  ctx.save();
  ctx.translate(x, y);
  if (!lit) ctx.globalAlpha = 0.24;
  const grad = ctx.createLinearGradient(0, -size, 0, 0);
  grad.addColorStop(0, PALETTE.gold);
  grad.addColorStop(0.55, PALETTE.amber);
  grad.addColorStop(1, PALETTE.ember);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.bezierCurveTo(w * 0.9, -size * 0.55, w * 0.55, -size * 0.2, w * 0.2, 0);
  ctx.bezierCurveTo(-w * 0.4, 0, -w * 0.7, -size * 0.35, 0, -size);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.9);
  ctx.bezierCurveTo(-w, -size * 0.5, -w * 0.8, 0, 0, 0);
  ctx.bezierCurveTo(w * 0.8, 0, w, -size * 0.5, 0, -size * 0.9);
  ctx.fill();
  ctx.restore();
}

/**
 * The pot, seen from the side: burner, body, rim, liquid and bubbles. `fill` is the liquid level,
 * 0 to 1, and `anger` tints the steel from cool to glowing.
 */
export function drawPot(ctx, rect, fill, anger, time) {
  const { x, y, w, h } = rect;
  const cx = x + w / 2;
  const bodyTop = y + h * 0.22;
  const bodyBottom = y + h * 0.86;
  const bodyW = w * 0.72;
  const bx = cx - bodyW / 2;

  // Burner.
  ctx.fillStyle = PALETTE.steelDark;
  roundRect(ctx, cx - w * 0.3, bodyBottom + 6, w * 0.6, 16, 8);
  ctx.fill();
  for (let i = 0; i < 7; i += 1) {
    const fx = cx - bodyW * 0.34 + (i * bodyW * 0.115);
    const wobble = Math.sin(time * 7 + i) * 3;
    flame(ctx, fx, bodyBottom + 8, 22 + Math.sin(time * 5 + i * 2) * 4 + anger * 12, true);
  }

  // Body: a barrel with a steel gradient that warms as the pot does.
  const metal = ctx.createLinearGradient(bx, 0, bx + bodyW, 0);
  metal.addColorStop(0, PALETTE.steelDark);
  metal.addColorStop(0.18, PALETTE.steel);
  metal.addColorStop(0.5, '#4a5563');
  metal.addColorStop(0.82, PALETTE.steel);
  metal.addColorStop(1, PALETTE.steelDark);
  ctx.fillStyle = metal;
  ctx.beginPath();
  ctx.moveTo(bx + 12, bodyTop);
  ctx.lineTo(bx + bodyW - 12, bodyTop);
  ctx.quadraticCurveTo(bx + bodyW + 6, bodyTop + h * 0.2, bx + bodyW - 18, bodyBottom);
  ctx.quadraticCurveTo(cx, bodyBottom + 22, bx + 18, bodyBottom);
  ctx.quadraticCurveTo(bx - 6, bodyTop + h * 0.2, bx + 12, bodyTop);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = anger > 0.55 ? PALETTE.ember : '#111820';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Liquid: clipped to the body, so the surface always sits in the pot.
  ctx.save();
  ctx.clip();
  const surface = bodyBottom - (bodyBottom - bodyTop) * Math.max(0.08, fill);
  const brew = ctx.createLinearGradient(0, surface, 0, bodyBottom);
  brew.addColorStop(0, anger > 0.6 ? '#ffb347' : '#2fa3a0');
  brew.addColorStop(1, anger > 0.6 ? '#8f2c12' : '#12545c');
  ctx.fillStyle = brew;
  ctx.beginPath();
  ctx.moveTo(bx, surface);
  for (let i = 0; i <= 24; i += 1) {
    const px = bx + (bodyW * i) / 24;
    ctx.lineTo(px, surface + Math.sin(time * 4 + i * 0.6) * 4);
  }
  ctx.lineTo(bx + bodyW, bodyBottom);
  ctx.lineTo(bx, bodyBottom);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 14; i += 1) {
    const t = (time * (0.35 + (i % 5) * 0.09) + i * 0.37) % 1;
    const px = bx + 14 + ((i * 97) % (bodyW - 28));
    const py = bodyBottom - t * (bodyBottom - surface);
    ctx.beginPath();
    ctx.arc(px, py, 2.5 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Rim and handle.
  ctx.fillStyle = '#5b6674';
  roundRect(ctx, bx - 10, bodyTop - 14, bodyW + 20, 18, 9);
  ctx.fill();
  ctx.fillStyle = '#171f27';
  roundRect(ctx, bx - 10, bodyTop - 12, bodyW + 20, 8, 4);
  ctx.fill();
  ctx.strokeStyle = '#5b6674';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(bx + bodyW + 6, bodyTop + 40, 30, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
}

/** Heat glow behind the pot, strongest at the top of the gauge. */
export function drawGlow(ctx, rect, anger) {
  const grad = ctx.createRadialGradient(
    rect.x + rect.w / 2, rect.y + rect.h * 0.8, 20,
    rect.x + rect.w / 2, rect.y + rect.h * 0.8, rect.w * 0.7,
  );
  grad.addColorStop(0, `rgba(255,138,61,${0.05 + anger * 0.3})`);
  grad.addColorStop(1, 'rgba(255,138,61,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
}

// ---- particles: steam rises, embers fly, both live only in this module's own list ----

export function createEffects() {
  const steam = [];
  const embers = [];

  return {
    steam(x, y, count) {
      for (let i = 0; i < count; i += 1) {
        steam.push({ x: x + (Math.random() - 0.5) * 60, y, vy: -18 - Math.random() * 34, r: 6 + Math.random() * 12, life: 1 });
      }
    },
    embers(x, y, count) {
      for (let i = 0; i < count; i += 1) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
        const speed = 90 + Math.random() * 240;
        embers.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, r: 2 + Math.random() * 3 });
      }
    },
    update(dt) {
      for (let i = steam.length - 1; i >= 0; i -= 1) {
        const s = steam[i];
        s.y += s.vy * dt;
        s.x += Math.sin(s.y * 0.02) * 12 * dt;
        s.life -= dt * 0.55;
        if (s.life <= 0) steam.splice(i, 1);
      }
      for (let i = embers.length - 1; i >= 0; i -= 1) {
        const e = embers[i];
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.vy += 220 * dt;
        e.life -= dt * 1.1;
        if (e.life <= 0) embers.splice(i, 1);
      }
    },
    draw(ctx) {
      ctx.save();
      for (const s of steam) {
        ctx.globalAlpha = Math.max(0, s.life) * 0.34;
        ctx.fillStyle = '#dfe9f2';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * (1.6 - s.life), 0, Math.PI * 2);
        ctx.fill();
      }
      for (const e of embers) {
        ctx.globalAlpha = Math.max(0, e.life);
        ctx.fillStyle = e.life > 0.6 ? PALETTE.gold : PALETTE.ember;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },
    clear() {
      steam.length = 0;
      embers.length = 0;
    },
  };
}

/** The top bar: level name, flames, score, combo. */
export function drawHud(ctx, rect, run, band) {
  text(ctx, band.name, rect.x, rect.y + 34, 40, PALETTE.amber, 'left', FONT, '800');
  for (let i = 0; i < 3; i += 1) flame(ctx, rect.x + 300 + i * 44, rect.y + 40, 38, i < run.flames);
  text(ctx, `${run.score}`, rect.x + rect.w, rect.y + 30, 44, PALETTE.text, 'right', MONO, '700');
  text(ctx, 'SCORE', rect.x + rect.w, rect.y + 52, 17, PALETTE.dim, 'right');
  if (run.combo >= 2) {
    const label = `COMBO x${run.combo}`;
    const width = ctx.measureText(label).width;
    panel(ctx, rect.x + 480 - width / 2 - 18, rect.y + 4, width + 36, 44, 'rgba(255,183,71,0.16)', PALETTE.amber);
    text(ctx, label, rect.x + 480, rect.y + 36, 28, PALETTE.gold, 'center', MONO, '700');
  }
}

/** The gauge's own caption: what the band wants and what the racked word would do. */
export function drawGaugeCaption(ctx, rect, band, pending, min) {
  text(ctx, 'HEAT ZONE', rect.x, rect.y - 16, 20, PALETTE.dim, 'left');
  text(ctx, `${band.lo}–${band.hi}`, rect.x, rect.y + rect.h + 34, 26, PALETTE.gold, 'left', MONO, '700');
  text(ctx, `${min}+ LETTERS`, rect.x, rect.y + rect.h + 60, 18, PALETTE.dim, 'left');
  if (pending > 0) {
    const colour = pending >= band.lo && pending <= band.hi ? PALETTE.cool : PALETTE.bad;
    text(ctx, `WORD ${pending}`, rect.x, rect.y + rect.h + 88, 22, colour, 'left', MONO, '700');
  }
}

/** Title and how-to-play card: the rules, a worked example, the heat legend and the controls. */
export function drawTitle(ctx, field, mode) {
  const W = field.width;
  const H = field.height;
  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W / 2, H * 0.3, 40, W / 2, H * 0.3, W * 0.7);
  glow.addColorStop(0, 'rgba(255,138,61,0.22)');
  glow.addColorStop(1, 'rgba(7,9,12,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  text(ctx, 'SIMMER', W / 2, 100, 96, PALETTE.text, 'center', FONT, '900');
  text(ctx, 'A word game about heat', W / 2, 138, 26, PALETTE.amber, 'center', FONT, '600');

  const cardX = 150;
  const cardW = W - 300;
  panel(ctx, cardX, 152, cardW, 314);
  text(ctx, 'HOW TO PLAY', cardX + 34, 188, 28, PALETTE.gold, 'left', FONT, '800');

  const rule = [
    '1.  Spell a real English word from your letter tiles.',
    '2.  Each letter carries heat. Land the word\'s total inside the glowing band.',
    '3.  Miss the band and you lose a flame. Three flames and the pot goes out.',
  ];
  rule.forEach((line, i) => text(ctx, line, cardX + 34, 224 + i * 32, 24, PALETTE.text));

  text(ctx, 'EVERY LETTER HAS A PRICE — HERE IS THE WORKED SUM', cardX + 34, 322, 19, PALETTE.dim, 'left', FONT, '700');
  const example = [['C', 3], ['H', 3], ['A', 1], ['R', 2]];
  example.forEach(([letter, heat], i) => {
    const tx = cardX + 34 + i * 78;
    panel(ctx, tx, 334, 56, 60, PALETTE.tile, PALETTE.tileEdge);
    text(ctx, letter, tx + 26, 375, 32, PALETTE.text, 'center', FONT, '800');
    text(ctx, `${heat}`, tx + 44, 388, 15, PALETTE.amber, 'right', MONO, '700');
    if (i < example.length - 1) text(ctx, '+', tx + 62, 372, 24, PALETTE.dim, 'center');
  });
  text(ctx, '=', cardX + 346, 374, 30, PALETTE.dim, 'center');
  panel(ctx, cardX + 376, 334, 86, 60, 'rgba(127,227,212,0.14)', PALETTE.cool);
  text(ctx, '9', cardX + 419, 376, 32, PALETTE.cool, 'center', MONO, '700');
  text(ctx, 'heat — inside 10–16', cardX + 482, 374, 21, PALETTE.cool);

  text(ctx, 'DEAD CENTRE = ROLLING BOIL', cardX + 34, 430, 21, PALETTE.gold, 'left', FONT, '800');
  text(ctx, 'doubles the score and charges both skills', cardX + 386, 430, 18, PALETTE.text);

  text(ctx, 'THE HEAT SCALE  A–Z', 150, 490, 18, PALETTE.dim, 'left', FONT, '700');
  const letters = 'abcdefghijklmnopqrstuvwxyz'.split('');
  const heat = [1, 4, 3, 3, 1, 4, 3, 3, 1, 8, 6, 2, 3, 2, 1, 4, 9, 2, 1, 1, 2, 6, 5, 8, 4, 9];
  letters.forEach((letter, i) => {
    const row = Math.floor(i / 13);
    const col = i % 13;
    const x = 150 + col * 76;
    const y = 518 + row * 30;
    text(ctx, letter.toUpperCase(), x, y, 21, PALETTE.text, 'left', FONT, '700');
    text(ctx, `${heat[i]}`, x + 20, y, 21, heat[i] >= 6 ? PALETTE.ember : PALETTE.dim, 'left', MONO, '700');
  });

  text(ctx, 'CLICK OR TAP A TILE  ·  ENTER POUR  ·  BACKSPACE UNDO  ·  V VENT  ·  S SALT  ·  ESC PAUSE', W / 2, 590, 18, PALETTE.dim, 'center');

  const pickedDaily = mode === 'daily';
  panel(ctx, W / 2 - 252, 606, 232, 54, pickedDaily ? 'rgba(255,183,71,0.2)' : PALETTE.panel, pickedDaily ? PALETTE.amber : PALETTE.panelEdge);
  text(ctx, 'DAILY POT', W / 2 - 136, 640, 23, pickedDaily ? PALETTE.gold : PALETTE.text, 'center', FONT, '700');
  panel(ctx, W / 2 + 20, 606, 232, 54, pickedDaily ? PALETTE.panel : 'rgba(255,183,71,0.2)', pickedDaily ? PALETTE.panelEdge : PALETTE.amber);
  text(ctx, 'ENDLESS', W / 2 + 136, 640, 23, pickedDaily ? PALETTE.text : PALETTE.gold, 'center', FONT, '700');
  text(ctx, 'Press 1 or 2 to pick a pot, then ENTER to light the burner', W / 2, 690, 17, PALETTE.dim, 'center');
}

// Tiles: the hand's row (or grid), the rack of slots, and a single tile with its letter and the heat
// it carries. Geometry lives here so the pointer code and the painter share one answer to "which
// tile is under this point".
import { HAND_SIZE, MONO, PALETTE, RACK_SLOTS } from './config.js';
import { roundRect, text } from './screens.js';

const GAP = 8;

/** The rectangles of a hand laid out inside `rect`: one row landscape, three columns portrait. */
export function handRects(rect, count, portrait) {
  const rects = [];
  if (portrait) {
    const rows = Math.ceil(count / 3);
    const w = Math.min(rect.w / 3 - GAP, 92);
    const h = Math.min(rect.h / Math.max(rows, 1) - GAP, 92);
    for (let i = 0; i < count; i += 1) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      rects.push({ x: rect.x + col * (w + GAP) + GAP, y: rect.y + row * (h + GAP), w, h });
    }
    return rects;
  }
  const w = Math.min(84, (rect.w - GAP * (HAND_SIZE - 1)) / HAND_SIZE);
  const h = Math.min(rect.h, 88);
  const total = w * count + GAP * (count - 1);
  for (let i = 0; i < count; i += 1) {
    rects.push({ x: rect.x + (rect.w - total) / 2 + i * (w + GAP), y: rect.y + (rect.h - h) / 2, w, h });
  }
  return rects;
}

/** The rectangles of the rack's empty slots. */
export function rackRects(rect, portrait) {
  const rects = [];
  const w = portrait ? 66 : 70;
  const h = portrait ? 66 : 70;
  const total = w * RACK_SLOTS + GAP * (RACK_SLOTS - 1);
  for (let i = 0; i < RACK_SLOTS; i += 1) {
    rects.push({ x: rect.x + (rect.w - total) / 2 + i * (w + GAP), y: rect.y + (rect.h - h) / 2, w, h });
  }
  return rects;
}

/** One tile: dark slab, warm edge, big letter, heat number in the corner. */
export function drawTile(ctx, tile, rect, state = 'idle') {
  const hot = tile.heat >= 6;
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 12);
  ctx.fillStyle = state === 'lift' ? '#243140' : PALETTE.tile;
  ctx.fill();
  ctx.strokeStyle = state === 'salt' ? PALETTE.gold : state === 'good' ? PALETTE.cool : hot ? '#5c4433' : PALETTE.tileEdge;
  ctx.lineWidth = state === 'idle' ? 2 : 3;
  ctx.stroke();
  const size = Math.min(rect.w, rect.h) * 0.46;
  text(ctx, tile.letter.toUpperCase(), rect.x + rect.w / 2, rect.y + rect.h * 0.64, size, PALETTE.text, 'center', MONO, '700');
  text(ctx, `${tile.heat}`, rect.x + rect.w - 8, rect.y + rect.h - 9, 15, hot ? PALETTE.ember : PALETTE.dim, 'right', MONO, '700');
}

export function drawHand(ctx, tiles, rects) {
  tiles.forEach((tile, i) => {
    if (rects[i] !== undefined) drawTile(ctx, tile, rects[i]);
  });
}

/** The rack: filled slots hold racked tiles, empty ones a dashed outline. */
export function drawRack(ctx, racked, rect, portrait) {
  const rects = rackRects(rect, portrait);
  rects.forEach((slot, i) => {
    const tile = racked[i];
    if (tile !== undefined) {
      drawTile(ctx, tile, slot, 'lift');
      return;
    }
    roundRect(ctx, slot.x, slot.y, slot.w, slot.h, 12);
    ctx.fillStyle = 'rgba(20,27,36,0.55)';
    ctx.fill();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
  });
}

/** The rack's running total, and whether it is in the band. Above the rack in portrait, below it wide. */
export function drawHeatReadout(ctx, rect, heat, band, letters, below = true) {
  const inside = heat >= band.lo && heat <= band.hi;
  const empty = letters === 0;
  const colour = empty ? PALETTE.dim : inside ? PALETTE.cool : PALETTE.bad;
  const label = empty ? 'BUILD A WORD' : `${letters} LETTERS · ${heat} HEAT`;
  const y = below ? rect.y + rect.h + 26 : rect.y - 14;
  text(ctx, label, rect.x + rect.w / 2, y, 20, colour, 'center', MONO, '700');
}

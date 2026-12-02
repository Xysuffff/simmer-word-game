// The gauge: a vertical thermometer from cold at the bottom to molten at the top, the target band
// painted as a bright slot, and a marker where the racked word would land. Landscape runs it up the
// left edge, portrait lays the same scale on its side.
import { GAUGE_MAX, PALETTE, FONT, MONO } from './config.js';
import { roundRect, text } from './screens.js';

function heatColour(ratio) {
  if (ratio < 0.34) return PALETTE.cool;
  if (ratio < 0.68) return PALETTE.amber;
  return PALETTE.ember;
}

/** Map a heat value to a position along the gauge's long axis, 0 at the bottom. */
function along(rect, heat, vertical) {
  const ratio = Math.max(0, Math.min(1, heat / GAUGE_MAX));
  return vertical ? rect.y + rect.h - ratio * rect.h : rect.x + ratio * rect.w;
}

export function drawGauge(ctx, rect, band, pending, vertical = true) {
  const track = vertical
    ? { x: rect.x, y: rect.y, w: rect.w, h: rect.h }
    : { x: rect.x, y: rect.y, w: rect.w, h: rect.h };

  // Track.
  roundRect(ctx, track.x, track.y, track.w, track.h, Math.min(track.w, track.h) / 2);
  ctx.fillStyle = PALETTE.shell;
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Heat ramp inside the track.
  const ramp = vertical
    ? ctx.createLinearGradient(0, track.y + track.h, 0, track.y)
    : ctx.createLinearGradient(track.x, 0, track.x + track.w, 0);
  ramp.addColorStop(0, 'rgba(127,227,212,0.20)');
  ramp.addColorStop(0.5, 'rgba(255,179,71,0.22)');
  ramp.addColorStop(1, 'rgba(255,122,47,0.30)');
  roundRect(ctx, track.x + 4, track.y + 4, track.w - 8, track.h - 8, Math.min(track.w, track.h) / 2 - 2);
  ctx.fillStyle = ramp;
  ctx.fill();

  // The band: a lit slot with a cap at each end.
  const start = along(track, band.lo, vertical);
  const end = along(track, band.hi, vertical);
  const low = Math.min(start, end);
  const size = Math.abs(end - start);
  ctx.save();
  ctx.shadowColor = PALETTE.gold;
  ctx.shadowBlur = 26;
  ctx.fillStyle = 'rgba(255,215,110,0.34)';
  if (vertical) roundRect(ctx, track.x - 8, low, track.w + 16, size, 8);
  else roundRect(ctx, low, track.y - 8, size, track.h + 16, 8);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 3;
  if (vertical) {
    ctx.beginPath();
    ctx.moveTo(track.x - 8, low);
    ctx.lineTo(track.x + track.w + 8, low);
    ctx.moveTo(track.x - 8, low + size);
    ctx.lineTo(track.x + track.w + 8, low + size);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(low, track.y - 8);
    ctx.lineTo(low, track.y + track.h + 8);
    ctx.moveTo(low + size, track.y - 8);
    ctx.lineTo(low + size, track.y + track.h + 8);
    ctx.stroke();
  }

  // Ticks and numbers every five degrees.
  for (let value = 5; value < GAUGE_MAX; value += 5) {
    const at = along(track, value, vertical);
    ctx.strokeStyle = 'rgba(154,167,182,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (vertical) {
      ctx.moveTo(track.x + track.w - 14, at);
      ctx.lineTo(track.x + track.w, at);
    } else {
      ctx.moveTo(at, track.y);
      ctx.lineTo(at, track.y + 14);
    }
    ctx.stroke();
  }

  // The racked word's marker: a bar outside the track, and a bubble with its total.
  if (pending > 0) {
    const at = along(track, pending, vertical);
    const inside = pending >= band.lo && pending <= band.hi;
    const over = pending > GAUGE_MAX;
    const colour = inside ? PALETTE.cool : PALETTE.bad;
    ctx.fillStyle = colour;
    if (vertical) {
      roundRect(ctx, track.x - 20, at - 5, 30, 10, 5);
      ctx.fill();
      text(ctx, `${pending}`, track.x + track.w + 12, at + 8, 24, colour, 'left', MONO, '700');
    } else {
      roundRect(ctx, at - 5, track.y + track.h + 6, 10, 22, 5);
      ctx.fill();
      text(ctx, `${pending}`, at, track.y + track.h + 52, 22, colour, 'center', MONO, '700');
    }
    if (over) text(ctx, 'OVER THE TOP', track.x + 4, track.y - 30, 20, PALETTE.bad, 'left', FONT, '700');
  }
}

/** The skills that hang off the gauge: what each one costs, and whether it is charged. */
export function drawSkills(ctx, rect, run, vertical) {
  const gap = vertical ? 0 : 132;
  drawSkill(ctx, rect.x, rect.y, vertical ? rect.w : 122, 'VENT', run.vent, 'V');
  drawSkill(ctx, rect.x + gap, rect.y, vertical ? rect.w : 122, 'SALT', run.salt, 'S');
}

function drawSkill(ctx, x, y, w, label, charges, key) {
  const ready = charges > 0;
  roundRect(ctx, x, y, w, 56, 12);
  ctx.fillStyle = ready ? 'rgba(255,183,71,0.18)' : 'rgba(20,27,36,0.9)';
  ctx.fill();
  ctx.strokeStyle = ready ? PALETTE.amber : PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  // The shortcut drawn as a keycap, so the label reads "SALT", not "S SALT".
  roundRect(ctx, x + 10, y + 18, 22, 22, 5);
  ctx.fillStyle = ready ? PALETTE.amber : PALETTE.panelEdge;
  ctx.fill();
  text(ctx, key, x + 21, y + 34, 14, ready ? PALETTE.ink : PALETTE.dim, 'center', MONO, '800');
  text(ctx, label, x + 40, y + 34, 16, ready ? PALETTE.gold : PALETTE.dim, 'left', FONT, '700');
  text(ctx, ready ? 'READY' : '—', x + w - 10, y + 34, 13, ready ? PALETTE.gold : PALETTE.dim, 'right', MONO, '700');
}

// Sound, synthesised: there is not one audio file in the entry. A pour babbles at a pitch set by
// its heat, a hit rings, a boil-over hisses, the pot drones lower as it gets angrier. The context is
// opened lazily on the first gesture, because browsers refuse one before it.

let context = null;
let master = null;

export function unlock() {
  if (context !== null) {
    if (context.state === 'suspended') context.resume().catch(() => {});
    return;
  }
  const Audio = window.AudioContext ?? window.webkitAudioContext;
  if (Audio === undefined) return;
  try {
    context = new Audio();
    master = context.createGain();
    master.gain.value = 0.28;
    master.connect(context.destination);
  } catch {
    context = null;
  }
}

function tone(frequency, seconds, type, gain, slideTo) {
  if (context === null || master === null) return;
  const now = context.currentTime;
  const osc = context.createOscillator();
  const amp = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, now);
  if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + seconds);
  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.exponentialRampToValueAtTime(gain, now + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  osc.connect(amp);
  amp.connect(master);
  osc.start(now);
  osc.stop(now + seconds + 0.02);
}

function noise(seconds, gain, cutoff, sweepTo) {
  if (context === null || master === null) return;
  const frames = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(1, frames, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  const source = context.createBufferSource();
  source.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(cutoff, context.currentTime);
  if (sweepTo !== undefined) filter.frequency.exponentialRampToValueAtTime(sweepTo, context.currentTime + seconds);
  const amp = context.createGain();
  amp.gain.value = gain;
  source.connect(filter);
  filter.connect(amp);
  amp.connect(master);
  source.start();
}

/** A tile picked up: a small dry click. */
export function click() {
  tone(760, 0.06, 'triangle', 0.05);
}

/** A pour: bubbles whose pitch follows the heat, so a hot word sounds hot. */
export function pour(heat) {
  const base = 220 + heat * 16;
  tone(base, 0.28, 'sine', 0.12, base * 1.9);
  noise(0.42, 0.06, 900, 2600);
}

/** Landed in the band. */
export function hit(combo) {
  const base = 420 + combo * 40;
  tone(base, 0.16, 'square', 0.07);
  window.setTimeout(() => tone(base * 1.5, 0.2, 'triangle', 0.06), 70);
}

/** Dead centre: the rolling boil flourish. */
export function exact(combo) {
  const base = 520 + combo * 40;
  [0, 90, 180].forEach((delay, i) => {
    window.setTimeout(() => tone(base * (1 + i * 0.25), 0.26, 'triangle', 0.09), delay);
  });
}

/** Too cold: a dull thud. Too hot: a hiss. */
export function cold() {
  tone(180, 0.26, 'sine', 0.1, 90);
}

export function spilled() {
  noise(0.5, 0.12, 3200, 700);
  tone(140, 0.3, 'sawtooth', 0.05, 70);
}

export function reject() {
  tone(160, 0.12, 'square', 0.05);
}

export function over() {
  [330, 262, 196].forEach((frequency, i) => {
    window.setTimeout(() => tone(frequency, 0.4, 'sine', 0.09), i * 130);
  });
}

export function skill() {
  tone(660, 0.1, 'square', 0.06);
  window.setTimeout(() => tone(990, 0.14, 'triangle', 0.05), 70);
}

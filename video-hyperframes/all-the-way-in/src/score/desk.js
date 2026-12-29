// The mixing desk and the band. `song()` gives a score its buses and its players, and `finish()` mixes them.
import { BAR, BEAT, FPS, FRAMES } from '../timing.js';
import { SR, Bus, Svf, db, dice, echo, filter, reverb } from './dsp.js';
import * as k from './kit.js';

/** Samples at a frame. */
export const T = (frame) => (frame * SR) / FPS;

// What each bus is turned to, how far the kick pushes it down, and what it sends to the rooms, all in dB.
export const DESK = {
  kick: { gain: -8, room: -32 },
  boom: { gain: -10.5, hall: -26 },
  clap: { gain: -3.5, room: -15, hall: -21 },
  hats: { gain: -1, room: -24, duck: 0.2 },
  bass: { gain: -6.5, duck: 0.85 },
  chord: { gain: -4.5, duck: 0.74, hall: -12 },
  pluck: { gain: -5, duck: 0.35, echo: -8, hall: -15 },
  bell: { gain: -6.5, echo: -15, hall: -9 },
  touch: { gain: -3, room: -14, hall: -25 }, // clicks, keys, taps: what the picture touches
  water: { gain: -4.5, room: -20, hall: -12 },
  air: { gain: -9.5, duck: 0.25, hall: -15 },
  // When `silence` turns everything off, this one stays.
  alone: { gain: -4, alone: true, hall: -19 },
};

/**
 * The buses, and the players. `grid` is how many steps a beat has: 4 for sixteenths, 3 for triplets, 2 for eighths. `swing` is how late
 * the steps in between are, in beats: 0.032 walks instead of ticking, 0.08 swings. Pass a desk of your own for other buses.
 */
export function song(desk = DESK, { grid = 4, swing = grid % 2 ? 0 : 0.032 } = {}) {
  k.reset();
  const n = Math.round(T(FRAMES));
  const mix = Object.fromEntries(Object.keys(desk).map((name) => [name, new Bus(n)]));
  const kicks = [];
  const d = dice(5);
  /** The frame of a step in a bar that starts at frame `bar`. */
  const st = (bar, step) => bar + (step * BEAT) / grid + (step % 2 ? BEAT * swing : 0);
  /** A kick that also makes room for itself: everything with `duck` gives way to it. */
  const hit = (f, o = {}) => { kicks.push([f, o.push ?? 1]); k.kick(mix.kick, f, o); };
  return {
    n, mix, kicks, d, hit, st, desk, grid,
    /** A bar of drums, by its steps: 0 to 15 for sixteenths. */
    groove(bar, { kicksAt = grid === 4 ? [0, 4, 8, 11, 14] : [0, 1, 2, 3].map((b) => b * grid), claps = [grid, 3 * grid], from = 0, to = 4 * grid, loud = 1 } = {}) {
      kicksAt.forEach((i) => hit(st(bar, i), { v: (i ? 0.86 : 0.95) * loud, long: i === 11 ? 0.09 : 0.13 }));
      claps.forEach((i) => k.clap(mix.clap, st(bar, i), { v: 0.66 * loud }));
      for (let i = from; i < to; i++) k.hat(mix.hats, st(bar, i), { v: (grid === 4 ? [0.09, 0.05, 0.17, 0.07][i % 4] : i % grid === 0 ? 0.09 : i % grid === grid - 1 ? 0.17 : 0.05) * (0.9 + 0.2 * d()) * loud, long: i % 8 === 6 ? 0.1 : 0.024, pan: i % 2 ? 0.34 : -0.14 });
    },
    /** A bass line: [step, how many steps long, note]. */
    line(bar, notes, v = 0.74) { notes.forEach(([i, len, m]) => k.bass(mix.bass, st(bar, i), (len * BEAT) / grid, m, { v })); },
    /** A tune, plucked: [step, note]. */
    hook(bar, notes, v = 0.3) { notes.forEach(([i, m], j) => k.pluck(mix.pluck, st(bar, i), m, { v: v * (i % grid ? 0.85 : 1), pan: j % 2 ? 0.4 : -0.4 })); },
    /** A held chord that opens and closes with its filter, a bar long or `beats`. */
    pad(f, beats, notes, { v = 0.52, cut = [[0, 5200], [0.2, 1500], [0.8, 3800]], ...o } = {}) { k.chord(mix.chord, f, beats * BEAT - 1, notes, { v, cut: k.path(cut), release: 0.03, ...o }); },
    /** A short, bright chord with everything behind it: for a word, or a cut. */
    stab(f, low, notes, { v = 0.95, long = 0.3 } = {}) {
      hit(f, { v: 0.95, long: 0.12 });
      k.clap(mix.clap, f, { v: 0.62 });
      k.bass(mix.bass, f, long * BEAT * 1.15, low, { v: 0.8, bite: 1.3 });
      k.chord(mix.chord, f, long * BEAT, [...notes, notes[2] + 12, notes[3] + 12], { v, release: 0.035, cut: (t) => 1200 + 6200 * Math.exp(-t / 0.08) });
    },
    /** Wind that gets louder until frame `to` and stops dead: what comes before a hit. */
    into(to, beats, { v = 0.9, low = 300, high = 6000, notes = null } = {}) {
      const f = to - beats * BEAT;
      k.air(mix.air, f, beats * BEAT, { v, tone: [[0, low], [1, high]], swell: [[0, 0], [0.97, 1, (u) => u ** 2.2], [1, 0]] });
      if (notes) k.riser(mix.air, f, beats * BEAT - 1, { v: v * 0.4, from: notes[0], to: notes[1] });
    },
    /** Claps that come faster and faster until `to`. */
    roll(to, beats) { const f0 = to - beats * BEAT; for (let f = f0; f < to - 1;) { const u = (f - f0) / (to - f0); hit(f, { v: 0.35 + 0.4 * u, long: 0.05, push: 0.35 }); k.clap(mix.clap, f, { v: 0.16 + 0.4 * u, long: 0.035, body: 0.35 }); f += (BEAT / grid) * (u < 0.4 ? 1 : u < 0.75 ? 0.5 : 1 / 3); } },
  };
}

/**
 * Mixes it: the kick makes room for itself, and the rooms are shared.
 *   fader    how loud the whole thing is: [[frame, dB], ...], like a hand on the fader
 *   hush     a held breath before each big one: [[from, to, dB], ...], ending on the hit
 *   silence  [from, to] in frames: all sound off but the bus called `alone`, or null
 *   under    { from, to, cut }: the whole band goes behind a filter, as it would under water. `cut` gives Hz for a frame.
 *            Buses with `over: true` stay above it
 */
export function finish({ mix, kicks, n, desk, grid }, { fader = [[0, 0]], hush = [], silence = null, under = null } = {}) {
  // Down in 4 ms, and back over a sixth of a second.
  const push = new Float32Array(n);
  for (const [f, much] of kicks) {
    const i0 = Math.round(T(f));
    for (let i = Math.max(0, i0 - 0.004 * SR); i < Math.min(n, i0 + 0.3 * SR); i++) {
      const t = (i - i0) / SR;
      const g = Math.min(1, much) * (t < 0 ? 1 + t / 0.004 : t < 0.045 ? 1 : 0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, (t - 0.045) / 0.17)));
      if (g > push[i]) push[i] = g;
    }
  }
  const sends = { room: new Bus(n), hall: new Bus(n), echo: new Bus(n), still: new Bus(n) };
  const [dry, alone] = [new Bus(n), new Bus(n)];
  for (const [name, o] of Object.entries(desk)) {
    const b = mix[name];
    if (o.duck) b.ride((i) => 1 - o.duck * push[i]);
    if (under && !o.over && !o.alone) {
      const [a, b, soft] = [Math.round(T(under.from)), Math.round(T(under.to)), 0.012 * SR];
      for (const x of [mix[name].l, mix[name].r]) {
        const one = new Svf(200, 0.62), two = new Svf(200, 0.9);
        for (let i = Math.max(0, a - 4800); i < Math.min(n, b); i++) {
          if (i % 16 === 0) { const c = under.cut((i * FPS) / SR); one.set(c); two.set(c); }
          const y = two.run(one.run(x[i]).lp).lp;
          x[i] += (y - x[i]) * Math.min(1, Math.max(0, (i - a) / soft)) * Math.min(1, (b - i) / soft);
        }
      }
    }
    const g = db(o.gain);
    (o.alone ? alone : dry).add(b, g);
    if (o.alone) { sends.still.add(b, g * db(o.hall)); continue; }
    for (const s of ['room', 'hall', 'echo']) if (o[s]) sends[s].add(b, g * db(o[s]));
  }
  // The echo is three sixteenths long, or two triplets.
  const ping = echo(sends.echo, (grid === 3 ? 2 / 3 : 3 / 4) * (BEAT / FPS));
  sends.hall.add(ping, db(-14));
  const small = reverb(filter(sends.room, 'hp', 180), { seconds: 0.45, pre: 0.002, early: 0.5, top: 0.5, seed: 3 });
  const hall = reverb(filter(sends.hall, 'hp', 210), { seconds: 2.3, pre: 0.018, early: 0.18, top: 0.32, seed: 9 });
  const all = dry.add(ping).add(small, 3.2).add(hall, 3.2);
  const still = reverb(filter(sends.still, 'hp', 120), { seconds: 2.0, pre: 0.02, early: 0.2, top: 0.3, seed: 21 });
  if (silence) {
    const [from, back] = [T(silence[0]), T(silence[1]) - 0.002 * SR];
    all.ride((i) => (i < from ? 1 : i < back ? Math.max(0, 1 - (i - from) / (0.05 * SR)) ** 2 : Math.min(1, (i - back) / (0.002 * SR))));
    still.ride((i) => (i < back ? 1 : Math.max(0, 1 - (i - back) / (0.02 * SR))));
  }
  const hand = k.path(fader);
  const dips = hush.map(([a, b, much]) => [T(a), T(b), db(much)]);
  const quick = 0.0025 * SR;
  all.ride((i) => {
    let g = db(hand((i * FPS) / SR));
    for (const [a, b, low] of dips) if (i > a - quick && i < b) g *= low + (1 - low) * Math.max(i < a ? (a - i) / quick : 0, i > b - quick ? 1 - (b - i) / quick : 0);
    return g;
  });
  all.add(alone).add(still, 3.2);
  return { all, mix, desk };
}
export { BAR, BEAT };

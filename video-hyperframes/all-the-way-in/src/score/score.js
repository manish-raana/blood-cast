// The score of "All the way in", on the film's own frames: 30 to a beat, 120 to a bar.
//
// There is one tune, four notes long: A, D, E, F. Every world opens on the third beat of a bar, and that is where the fourth note
// falls, so it always leads us in. Once it doesn't come. The pointer rests, and so does everything else, for two and a half seconds.
// It comes with the way out. And where the city turns out to be the logo it is an F sharp, and D minor is D major.
//
// On the way in the bass goes down: D, B, B flat, A. On the way out it climbs one step for every world.
//
// The drums are the ones on the screen: nine clicks, and from then on what they made.
import { BAR, FRAMES, HIT, S, on } from '../timing.js';
import { CLICKS, HOPS, PULLS } from '../moves.js';
import { BEAT, finish, song } from './desk.js';
import { dice } from './dsp.js';
import * as k from './kit.js';

export const DESK = {
  kick: { gain: -8, room: -32 },
  boom: { gain: -10.5, hall: -26 },
  clap: { gain: -4, room: -15, hall: -21 },
  hats: { gain: -2, room: -24, duck: 0.2 },
  cell: { gain: -8, room: -20, hall: -14, echo: -16 }, // the bell of the drum machine
  bass: { gain: -7, duck: 0.8 },
  low: { gain: -5, room: -17 }, // a double bass
  chord: { gain: -6, duck: 0.72, hall: -12 },
  keys: { gain: -5, duck: 0.3, room: -18, hall: -13 },
  voices: { gain: -5, duck: 0.45, hall: -7 },
  pluck: { gain: -5, duck: 0.3, echo: -9, hall: -14 },
  bell: { gain: -7, echo: -15, hall: -9 },
  glass: { gain: -7, duck: 0.12, echo: -13, hall: -9 },
  touch: { gain: -3, room: -14, hall: -25, over: true }, // clicks, keys, taps: what the picture touches
  water: { gain: -4.5, room: -20, hall: -12, over: true },
  air: { gain: -9.5, duck: 0.25, hall: -15, over: true },
  crowd: { gain: -6, room: -12, hall: -13 },
  // When everything stops, this one stays.
  alone: { gain: -4, alone: true, hall: -17 },
};

// Chords, bottom up. They all have an A in them, so they lean on each other. The bass says which one it is.
const DM = [53, 57, 60, 64, 69];
const GB = [55, 59, 62, 64, 69];
const BB = [53, 57, 60, 62, 69];
const A7 = [52, 55, 61, 64, 69];
const SUS = [52, 55, 62, 64, 69];
const HOME = [57, 62, 66, 69, 74, 76, 81]; // D major
/** The tune, and the steps of a bar it falls on. */
const TUNE = [69, 74, 76, 77];
const FALL = [0, 3, 6, 8];
const STEP = BAR / 16;

export function compose() {
  const band = song(DESK, { swing: 0.026 });
  const { mix, hit, st, line, pad, into } = band;
  const { boom, clap, hats, cell, bass, low, chord, keys, voices, pluck, bell, glass, touch, water, air, crowd, alone } = mix;
  const d = dice(11);
  /** The four notes, from the first beat of a bar to whatever opens on its third. */
  const tune = (bar, play, notes = TUNE) => notes.forEach((m, i) => play(bar + FALL[i] * STEP, m, i));
  /** The lens goes in or out: a short wind, up or down. */
  const zoom = (f, frames = 16, { v = 0.32, out = false, pan = 0, top = 3400 } = {}) => k.air(air, f, frames, { v, tone: out ? [[0, top], [1, 380]] : [[0, 420], [0.75, top], [1, top * 0.6]], swell: [[0, 0], [out ? 0.25 : 0.6, 1], [1, 0]], pan: [[0, pan * 0.3], [1, pan]] });
  /** A large moment: drum, low end, cymbal. */
  const big = (f, { v = 1, to = 36.7, long = 0.5, crash = 0.36, tail = 0.9, from = 145 } = {}) => { hit(f, { v, long: 0.2, push: 1.1, tune: 52 }); k.boom(boom, f, { v, from, to, long }); if (crash) k.crash(clap, f, { v: crash, long: tail }); };
  // The drums of the app.
  const DRUM = [
    (f, v) => hit(f, { v: 0.95 * v, long: 0.12, tune: 52 }),
    (f, v) => k.clap(clap, f, { v: 0.62 * v }),
    (f, v) => k.hat(hats, f, { v: 0.21 * v, long: 0.05, pan: 0.2 }),
    (f, v) => k.bell(cell, f, 81, { v: 0.3 * v, long: 0.26, pan: 0.3 }),
  ];
  /** Each time a drum is heard between two frames: when it is clicked, and every time the beat comes round. */
  const machine = (from, to, v = 1, rows = [0, 1, 2, 3]) => CLICKS.forEach(([at, row, step]) => {
    if (!rows.includes(row)) return;
    const due = (step - 1) * STEP;
    if (at >= from && at < to) DRUM[row](at, v);
    for (let f = (Math.floor((at + 6 - due) / BAR) + 1) * BAR + due; f < to; f += BAR) if (f >= from) DRUM[row](f, v);
  });
  /** What the band adds: quick, quiet hats in between. */
  const shake = (from, to, v = 0.05) => { for (let f = Math.ceil(from / STEP) * STEP, i; f < to; f += STEP) { i = Math.round(f / STEP) % 16; if (i % 4 !== 2) k.hat(hats, st(f - i * STEP, i), { v: v * (i % 4 === 0 ? 1.15 : 0.8) * (0.85 + 0.3 * d()), long: 0.02, pan: i % 2 ? 0.45 : -0.35, tone: 8200 }); } };
  const chordOf = (f, frames, notes, o = {}) => notes.forEach((m, i) => k.ep(keys, f + i * (o.strum ?? 0.5), frames, m, { v: 0.13, pan: -0.3 + (0.6 * i) / notes.length, ...o }));

  // ---- Bar 1: a city at night, and one window that is red. ----
  k.chord(chord, 0, HIT.tap - 3, [38, 50, 57, 62, 64], { v: 0.62, attack: 0.06, release: 0.05, thin: 55, q: 0.9, cut: k.path([[0, 520], [0.8, 800], [1.6, 3800]]), level: k.path([[0, 0.8], [1.6, 1]]) });
  k.boom(boom, 0, { v: 0.6, from: 80, to: 36.7, long: 0.5 }); k.gong(boom, 0, 50, { v: 0.2, long: 0.8 });
  k.choir(voices, 2, 90, [62, 69, 74], { v: 0.36, attack: 0.3, release: 0.08 });
  k.air(air, 0, 100, { v: 0.4, tone: [[0, 260], [0.45, 480], [1, 2900]], swell: [[0, 0.8], [0.45, 0.6], [1, 1]], pan: [[0, -0.3], [0.5, 0.35], [1, 0]] });
  tune(on(1), (f, m, i) => { k.ep(keys, f, [21, 21, 14, 38][i], m, { v: 0.26, hard: 0.3 }); k.bell(bell, f, m + 12, { v: 0.09, long: 0.5, soft: 0.004, pan: -0.4 + 0.25 * i }); });
  for (let i = 0; i < 26; i++) k.glass(glass, 2 + 88 * (i / 26), [86, 88, 89, 93, 96, 98][Math.floor(6 * d())], { v: 0.02 + 0.035 * d(), long: 0.22, pan: d() * 1.7 - 0.85 });
  into(HIT.tap, 2.4, { v: 0.75, notes: [50, 69] });
  // On the glass, and through it.
  k.tap(touch, HIT.tap, { v: 0.62, notes: [[1870, 1, 0.022], [3120, 0.6, 0.012], [5230, 0.35, 0.007], [410, 0.5, 0.016]], tone: 4200, len: 0.2 });
  k.glass(glass, HIT.tap, 86, { v: 0.34, long: 0.4 }); k.glass(glass, HIT.tap, 93, { v: 0.2, long: 0.3, pan: 0.3 });
  k.boom(boom, HIT.tap, { v: 0.6, from: 120, to: 55, long: 0.2 });
  k.air(air, HIT.tap + 1, S.room - HIT.tap + 2, { v: 0.8, tone: [[0, 700], [1, 5200]], swell: [[0, 0.2], [0.93, 1, (u) => u ** 1.6], [1, 0]] });

  // ---- Bar 2: a warm room. The machine is on, and there is nothing in it yet. ----
  k.boom(boom, S.room, { v: 0.62, from: 90, to: 36.7, long: 0.3 });
  chordOf(on(2), 56, [50, 57, 60, 64, 65, 69], { v: 0.17, strum: 1.1, hard: 0.3 });
  chordOf(st(on(2), 8), 38, [47, 55, 59, 62, 64, 69], { v: 0.15, strum: 1.1, hard: 0.3 });
  k.air(air, S.room, 100, { v: 0.12, tone: [[0, 240], [1, 260]], swell: [[0, 1], [1, 1]] }); // the room itself
  for (let f = on(2); f < 390; f += BEAT) k.tick(touch, f, { v: f % BAR ? 0.09 : 0.14, low: f % BAR !== 0, pan: 0.15 });
  for (let f = on(2) + 15; f < S.mac; f += BEAT) k.hat(hats, f, { v: 0.05, long: 0.016, pan: -0.5, tone: 9500 }); // what leaks out of the headphones
  k.air(air, 158, S.mac - 156, { v: 0.62, tone: [[0, 280], [0.9, 3000], [1, 900]], swell: [[0, 0], [0.92, 1, (u) => u ** 2.1], [1, 0]], pan: [[0, -0.2], [1, 0]] });

  // ---- Bar 3: three notes. The fourth is the click that goes live. ----
  k.tap(touch, S.mac, { v: 0.2, notes: [[740, 1, 0.012], [1480, 0.5, 0.007]], tone: 2600 });
  k.chord(chord, S.mac, HIT.live - S.mac - 3, [45, ...SUS], { v: 0.46, attack: 0.12, release: 0.04, thin: 70, cut: k.path([[0, 420], [0.8, 900], [1.45, 4200]]) });
  k.bass(bass, S.mac, HIT.live - S.mac - 4, 33, { v: 0.34, bite: 0.2 });
  tune(on(3), (f, m, i) => { if (i === 3) return; k.pluck(pluck, f, m, { v: 0.42, long: 0.22, pan: -0.3 + 0.2 * i }); k.ep(keys, f, 18, m, { v: 0.2, hard: 0.5 }); });
  zoom(238, 48, { v: 0.36 }); into(HIT.live, 1.6, { v: 0.6, notes: [57, 69] });
  k.click(touch, HIT.live, { v: 0.72 });
  big(HIT.live, { v: 1, to: 36.7, long: 0.55, crash: 0.34 });
  k.bass(bass, HIT.live, 26, 38, { v: 0.74, bite: 1.2 });
  k.chord(chord, HIT.live, 40, [50, ...DM, 76, 77, 81], { v: 0.95, release: 0.25, cut: k.path([[0, 9000], [0.3, 2600], [0.8, 900]]) });
  k.pluck(pluck, HIT.live, 77, { v: 0.42, long: 0.3 });
  // Live: the same two bells as in "One drop".
  k.bell(bell, HIT.live + 7.5, 81, { v: 0.32, long: 0.32, pan: -0.15 }); k.bell(bell, HIT.live + 15, 86, { v: 0.38, long: 0.6, pan: 0.15 });
  for (const side of [-1, 1]) k.air(air, HIT.live, 46, { v: 0.42, tone: [[0, 4200], [1, 300]], swell: [[0, 1], [0.3, 0.7], [1, 0]], pan: [[0, 0], [1, side]] });
  zoom(312, 36, { v: 0.4, out: true });
  k.tap(touch, 344, { v: 0.26, notes: [[196, 1, 0.03], [520, 0.5, 0.012]], tone: 1900, pan: -0.5 }); k.tap(touch, 347, { v: 0.26, notes: [[262, 1, 0.03], [640, 0.5, 0.012]], tone: 2200, pan: 0.5 });

  // ---- Bars 4 and 5: nine clicks make a beat. ----
  /** Letters that come up one by one. */
  const letters = (f, n, each, { v = 0.05, low: a = 900, high = 2300, wide = 0.7 } = {}) => { for (let i = 0; i < n; i++) k.tap(touch, f + i * each, { v: v * (0.8 + 0.4 * d()), notes: [[a + ((high - a) * i) / n, 1, 0.007]], tone: 3000, pan: -wide + (2 * wide * i) / n }); };
  letters(356, 21, 0.62); letters(472, 20, 0.62); letters(600, 25, 0.62, { v: 0.04 });
  k.chord(chord, 372, 226, [50, 57, 60, 64], { v: 0.34, attack: 0.8, release: 0.03, cut: k.path([[0, 300], [1.8, 620], [2.8, 1100], [3.77, 4600]]), level: k.path([[0, 0.7], [3.7, 1.15]]) });
  machine(390, HIT.ocean + 60);
  CLICKS.forEach(([f, row], i) => { k.click(touch, f, { v: 0.36, up: 3.6 }); zoom(f + 1, i ? 14 : 20, { v: i ? 0.2 : 0.4, pan: [0, -0.2, 0.4, 0.5, 0.6, 0.3, 0.0, -0.4, -0.5][i] }); if (row === 0) k.boom(boom, f, { v: 0.6, from: 100, to: 36.7, long: 0.25 }); });
  [[390, 26], [450, 26], [480, 16], [502.5, 6], [510, 6], [532.5, 6], [540, 13], [555, 13], [570, 26]].forEach(([f, n]) => k.bass(bass, f, n, 38, { v: 0.6, bite: 0.35 + (f - 390) / 260 }));
  [[480, 69], [502.5, 74], [525, 76]].forEach(([f, m], i) => k.pluck(pluck, f, m, { v: 0.2 + 0.05 * i, long: 0.16, pan: -0.3 + 0.3 * i }));
  into(on(6), 1.7, { v: 0.62, notes: [57, 74] });

  // ---- Bars 6 and 7: the band joins in. The pointer rests, and after two and a half seconds the view goes back out. ----
  k.crash(clap, on(6), { v: 0.24, long: 0.7 }); k.boom(boom, on(6), { v: 0.7, to: 36.7, long: 0.3 });
  shake(on(6), HIT.ocean, 0.055);
  line(on(6), [[0, 2.6, 38], [3, 0.8, 50], [6, 0.9, 38], [7, 0.8, 50], [10, 2.2, 38], [13, 0.8, 45], [14, 1.7, 36]]);
  line(on(7), [[0, 2.6, 35], [3, 0.8, 47], [6, 0.9, 35], [7, 0.8, 47], [10, 2.2, 35], [13, 0.8, 43], [14, 1.7, 47]]);
  pad(on(6), 4, DM, { v: 0.42 }); pad(on(7), 4, GB, { v: 0.42 });
  const comp = (bar, notes, steps = [3, 6, 11, 14], v = 0.15) => steps.forEach((i) => chordOf(st(bar, i), 5, notes, { v, strum: 0.15, hard: 0.7 }));
  comp(on(6), [60, 64, 65, 69]); comp(on(7), [59, 62, 64, 69]);
  [[0, 77], [3, 76], [6, 74], [10, 69], [13, 72], [14, 74]].forEach(([i, m], j) => k.pluck(pluck, st(on(6), i), m, { v: 0.3, long: 0.18, pan: j % 2 ? 0.4 : -0.4 }));
  [[0, 74], [3, 71], [6, 74], [10, 69]].forEach(([i, m], j) => k.pluck(pluck, st(on(7), i), m, { v: 0.28, long: 0.18, pan: j % 2 ? 0.4 : -0.4 }));
  for (let i = 0; i < 5; i++) k.tick(touch, 600 + i * BEAT, { v: 0.14, low: i % 2 === 1, pan: 0.5 });
  zoom(720, 34, { v: 0.55, out: true, pan: 0.3 });
  // To the app: its window comes to the front, a menu opens, and in it is the sea.
  zoom(750, 42, { v: 0.4, pan: -0.4 });
  k.click(touch, 762, { v: 0.34, pan: -0.3 });
  k.click(touch, HIT.effects, { v: 0.46 });
  [74, 77, 81, 84].forEach((m, i) => k.pluck(pluck, HIT.effects + 1.5 + i * 1.6, m, { v: 0.2, long: 0.09, pan: 0.1 + 0.12 * i }));
  for (let i = 0; i < 7; i++) k.tap(touch, HIT.effects + 4 + i * 1.3, { v: 0.05, notes: [[1200 + 160 * i, 1, 0.006]], tone: 3200, pan: 0.2 });
  k.click(touch, HIT.ocean, { v: 0.5 });
  [330, 440, 587].forEach((w, i) => k.drip(water, HIT.ocean + 1 + i * 3.4, w, { v: 0.36 - 0.06 * i, long: 0.07, rise: 0.8, pan: -0.2 + 0.2 * i }));

  // ---- Bar 8: down through the swatch, and the whole band is under water. ----
  k.crash(clap, HIT.ocean, { v: 0.18, long: 0.5 });
  pad(HIT.ocean, 2, BB, { v: 0.46, cut: [[0, 4200], [0.95, 1800]] });
  line(HIT.ocean, [[0, 2.6, 34], [3, 0.8, 46], [6, 1.7, 34]]);
  tune(HIT.ocean, (f, m, i) => { k.pluck(pluck, f, m, { v: 0.36, long: 0.24, pan: -0.3 + 0.2 * i }); k.bell(bell, f, m + 12, { v: 0.1, long: 0.4 }); if (i === 3) k.ep(keys, f, 50, m, { v: 0.24 }); });
  into(S.sea, 1.7, { v: 0.85, high: 5200 });
  machine(S.sea, HIT.surface, 0.9); shake(S.sea, HIT.surface, 0.05);
  k.boom(boom, S.sea, { v: 0.8, from: 110, to: 36.7, long: 0.45 });
  k.splash(water, S.sea, { v: 0.5, count: 40, over: 30, low: 300, high: 1500 });
  for (let i = 0; i < 46; i++) { const u = i / 46; k.drip(water, S.sea + 3 + 52 * u + 2 * d(), 260 + 900 * d() * (0.4 + u), { v: 0.05 + 0.09 * d(), long: 0.03 + 0.05 * d(), rise: 0.6 + 0.8 * d(), pan: d() * 1.6 - 0.8, tick: 0.05 }); }
  k.air(air, S.sea, 60, { v: 0.5, tone: [[0, 180], [0.7, 260], [1, 900]], swell: [[0, 1], [0.7, 0.7], [1, 1]], pan: [[0, 0.4], [0.5, -0.4], [1, 0]] });
  k.chord(chord, S.sea, 57, [45, 53, 57, 62, 69], { v: 0.6, attack: 0.03, release: 0.02, cut: () => 3000 });
  line(HIT.ocean, [[8, 3, 33], [11, 2.6, 33], [14, 1.8, 33]], 0.8);
  k.riser(air, 926, 33, { v: 0.32, from: 45, to: 74 });

  // ---- Bars 9 and 10: up. The tune, with an end to it. ----
  big(HIT.surface, { v: 1, long: 0.6, crash: 0.46, tail: 1.1 });
  k.splash(water, HIT.surface - 1, { v: 0.62, count: 60, over: 40 });
  machine(HIT.surface, HIT.moon, 1); shake(HIT.surface, HIT.moon, 0.06);
  k.choir(voices, HIT.surface, 116, [62, 65, 69, 74], { v: 0.34, attack: 0.05, release: 0.12 }); k.choir(voices, on(10), 116, [62, 65, 69, 74], { v: 0.3, attack: 0.08, release: 0.12 });
  pad(on(9), 4, [50, ...DM, 76], { v: 0.72, cut: [[0, 8200], [0.4, 2800], [1.8, 3600]] });
  pad(on(10), 4, [46, ...BB, 74, 77], { v: 0.62, cut: [[0, 6200], [0.4, 2400], [1.9, 4200]] });
  line(on(9), [[0, 2.6, 38], [3, 0.8, 50], [6, 0.9, 38], [7, 0.8, 50], [10, 2.2, 38], [13, 0.8, 45], [14, 1.7, 36]]);
  line(on(10), [[0, 2.6, 34], [3, 0.8, 46], [6, 0.9, 34], [7, 0.8, 46], [10, 2.2, 34], [13, 0.8, 41], [14, 1.7, 34]]);
  const sing = (bar, notes, v = 0.42) => notes.forEach(([i, m], j) => { const f = st(bar, i); k.pluck(pluck, f, m, { v, long: 0.24, pan: j % 2 ? 0.25 : -0.25 }); k.bell(bell, f, m + 12, { v: v * 0.42, long: 0.4, pan: j % 2 ? -0.4 : 0.4 }); });
  sing(on(9), [[0, 69], [3, 74], [6, 76], [8, 77], [11, 76], [14, 72]]);
  sing(on(10), [[0, 74], [3, 77], [6, 81], [8, 79], [11, 77], [14, 74]]);
  [[968, 74, -0.5], [1060, 80, 0.5], [1150, 74, -0.4]].forEach(([f, n, p]) => k.air(air, f, n, { v: 0.34, tone: [[0, 380], [0.45, 1300], [1, 420]], swell: [[0, 0], [0.45, 1], [1, 0]], pan: [[0, p], [1, -p]] })); // waves
  letters(980, 20, 0.8, { v: 0.06, low: 500, high: 1500 });
  // A fin comes round, and through the words.
  [1005, 1020, 1035, 1050, 1057.5, 1065, 1072.5].forEach((f, i) => k.boom(boom, f, { v: 0.36 + 0.05 * i, from: 80, to: i % 2 ? 38.9 : 36.7, long: 0.11 }));
  for (let i = 0; i < 20; i++) { const f = 1028 + 2.5 * i; k.pluck(pluck, f, [62, 65, 67, 69, 72, 74, 77, 79, 81, 84][Math.floor(i / 2)] + (i % 2 ? 12 : 0), { v: 0.13, long: 0.08, pan: -0.8 + 0.08 * i }); k.drip(water, f, 500 + 60 * i, { v: 0.08, long: 0.03, pan: -0.8 + 0.08 * i }); }
  // The webcam gets out of the way.
  k.splash(water, HIT.dodge, { v: 0.4, count: 26 }); k.drip(water, HIT.dodge, 300, { v: 0.4, long: 0.16, rise: 2.4, pan: 0.5 });
  k.air(air, HIT.dodge, 30, { v: 0.5, tone: [[0, 600], [0.5, 2600], [1, 700]], swell: [[0, 0.3], [0.5, 1], [1, 0.2]], pan: [[0, 0.6], [1, -0.7]] });
  k.splash(water, HIT.dodge + 30, { v: 0.62, count: 48, over: 32 }); k.boom(boom, HIT.dodge + 30, { v: 0.55, from: 120, to: 43.7, long: 0.2 });

  // ---- Bar 11: the leap, and the moon. ----
  k.crash(clap, HIT.leap, { v: 0.2, long: 0.5 });
  k.splash(water, HIT.leap, { v: 0.6, count: 44 });
  pad(HIT.leap, 0.97, [45, ...SUS, 74], { v: 0.62, cut: [[0, 3000], [0.45, 7400]] });
  k.bass(bass, HIT.leap, 27, 33, { v: 0.72 });
  k.riser(air, HIT.leap, 29, { v: 0.4, from: 57, to: 81 }); k.air(air, HIT.leap, 30, { v: 0.6, tone: [[0, 500], [1, 4600]], swell: [[0, 0.2], [0.95, 1], [1, 0]], pan: [[0, 0.2], [1, 0.35]] });
  big(HIT.moon, { v: 1, to: 38.9, long: 0.8, crash: 0.3, tail: 1.2 });
  k.gong(boom, HIT.moon, 51, { v: 0.95, long: 1.1 });
  k.choir(voices, HIT.moon, 27, [51, 58, 63, 67, 70], { v: 0.5, attack: 0.02, release: 0.03 });
  k.chord(chord, HIT.moon, 27, [39, 51, 58, 62, 67, 74], { v: 0.8, release: 0.02, cut: k.path([[0, 5200], [0.12, 1100], [0.46, 3800]]) });
  into(S.stage, 0.85, { v: 0.9, notes: [51, 62] });

  // ---- Bar 11 and a half to 14: a theatre. A double bass, fingers, and one who dances. ----
  // The lamp goes on.
  k.tap(touch, S.stage + 0.5, { v: 0.72, notes: [[88, 1, 0.05], [236, 0.7, 0.03], [1240, 0.4, 0.008], [2650, 0.2, 0.004]], tone: 2100, scrape: 1, fade: 0.005, len: 0.3 });
  k.boom(boom, S.stage, { v: 0.4, from: 80, to: 36.7, long: 0.3 });
  k.air(air, S.stage, 330, { v: 0.09, tone: [[0, 900], [1, 900]], swell: [[0, 0], [0.03, 1], [0.95, 1], [1, 0]] }); // the lamp, and the room
  k.riser(air, S.stage + 2, 27, { v: 0.16, from: 84, to: 58 });
  const lands = (f, note, { v = 0.3, pan = 0, size = 0 } = {}) => {
    k.tap(touch, f, { v: 0.32 + 0.4 * size, notes: [[150 - 60 * size, 1, 0.03 + 0.03 * size], [390, 0.6, 0.014], [980, 0.3, 0.007]], tone: 1900, scrape: 0.9, fade: 0.003, len: 0.25, pan });
    if (note) { k.vibes(keys, f, note, { v, long: 0.5, pan, hard: 0.7 }); k.vibes(keys, f, note + 12, { v: v * 0.3, long: 0.3, pan, hard: 0.3 }); }
  };
  const NOTES = [50, null, 62, 65, 67, 68, 69, 72, 74, 77, 76, 81, null, null];
  HOPS.forEach(([f, x], i) => { if (i < 12) lands(f, NOTES[i], { v: i === 11 ? 0.46 : 0.36, pan: x / 9, size: i === 0 ? 0.6 : i === 11 ? 0.5 : 0 }); });
  [[1290, 38, 0.8], [1312.5, 45, 0.4], [1320, 38, 0.7], [1350, 41, 0.6], [1372.5, 42, 0.35], [1380, 43, 0.65], [1410, 44, 0.65], [1432.5, 44, 0.35], [1440, 45, 0.7], [1455, 48, 0.55]].forEach(([f, m, v]) => k.upright(low, f, m, { v, long: 0.42, pan: -0.1 }));
  [1350, 1410].forEach((f) => { k.snap(clap, f, { v: 0.62, pan: 0.25 }); k.snap(clap, f + 0.5, { v: 0.3, pan: -0.4 }); });
  for (const f of [1320, 1350, 1372.5, 1380, 1410, 1432.5, 1440]) k.hat(hats, f, { v: 0.085, long: 0.11, pan: 0.35, tone: 5600 });
  chordOf(1335, 7, [60, 64, 65, 69], { v: 0.10, hard: 0.2 }); chordOf(1395, 7, [59, 62, 65, 69], { v: 0.10, hard: 0.2 });
  // The full stop. Everybody holds their breath.
  hit(1470, { v: 0.8, long: 0.1 }); k.upright(low, 1470, 45, { v: 0.9, long: 0.5 }); k.upright(low, 1470, 33, { v: 0.6, long: 0.4 }); k.snap(clap, 1470, { v: 0.6 });
  chordOf(1470, 9, [55, 61, 65, 70, 74], { v: 0.17, strum: 0.1, hard: 0.8 });
  for (let f = 1476, i = 0; f < 1512; i++) { const u = (f - 1476) / 36; k.snare(clap, f, { v: (0.10 + 0.34 * u ** 1.4) * (i % 2 ? 0.8 : 1), long: 0.026, pan: i % 2 ? 0.12 : -0.12 }); f += 2.15; }
  k.riser(air, 1482, 32, { v: 0.2, from: 57, to: 76 });
  // It lands, and bows.
  big(1515, { v: 0.95, to: 36.7, long: 0.4, crash: 0.42, tail: 0.8 }); lands(1515, null, { size: 1 });
  k.upright(low, 1515, 38, { v: 0.95, long: 0.9 });
  chordOf(1515, 34, [50, 60, 64, 65, 69, 71, 74], { v: 0.2, strum: 0.2, hard: 0.8, long: 0.7 });
  [74, 77, 81, 86].forEach((m, i) => k.vibes(keys, 1515 + i * 1.2, m, { v: 0.24, long: 0.8, pan: -0.3 + 0.2 * i, hard: 0.7 }));
  lands(1545, null); k.upright(low, 1545, 45, { v: 0.5, long: 0.3 }); k.upright(low, 1552.5, 38, { v: 0.6, long: 0.4 });
  k.crowd(crowd, 1522, 72, { v: 0.5, many: 190, swell: [[0, 0], [0.16, 0.9], [0.55, 1], [0.8, 0.5], [1, 0]] });
  // The lamp goes off. In the dark, three notes, and the curtain.
  k.tap(touch, 1575, { v: 0.5, notes: [[110, 1, 0.04], [290, 0.6, 0.02], [1500, 0.4, 0.006]], tone: 2300, scrape: 1, fade: 0.004, len: 0.2 });
  tune(on(14), (f, m, i) => { k.vibes(keys, f, m, { v: 0.32, long: 0.7, hard: 0.3, pan: -0.3 + 0.2 * i }); if (i) k.glass(glass, f, m + 12, { v: 0.08 + 0.05 * i, long: 0.4 }); });
  k.chord(chord, HIT.curtain - 12, 41, [46, ...BB, 74, 77], { v: 0.6, attack: 0.3, release: 0.02, cut: k.path([[0, 400], [0.68, 7600]]) });
  for (const side of [-1, 1]) k.air(air, HIT.curtain, 32, { v: 0.6, tone: [[0, 500], [0.6, 2400], [1, 5600]], swell: [[0, 0], [0.9, 1], [1, 0]], pan: [[0, side * 0.1], [1, side]] });

  // ---- Bar 14 and a half to 17: one beam becomes four, and each of the four has a voice. ----
  k.crash(clap, S.glass, { v: 0.2, long: 0.9, tone: 5200 }); k.boom(boom, S.glass, { v: 0.4, from: 90, to: 58.3, long: 0.3 });
  k.chord(chord, S.glass, 57, [46, 58, ...BB, 77], { v: 0.36, attack: 0.02, release: 0.05, cut: k.path([[0, 5200], [0.5, 1500], [0.95, 3400]]) });
  [89, 93, 96].forEach((m, i) => k.glass(glass, S.glass + i * 2, m, { v: 0.2 - 0.03 * i, long: 0.7, pan: -0.4 + 0.4 * i }));
  k.air(air, HIT.tapGlass - 10, 16, { v: 0.4, tone: [[0, 5200], [1, 900]], swell: [[0, 0], [0.8, 1], [1, 0]] });
  k.click(touch, HIT.tapGlass, { v: 0.4 }); k.glass(glass, HIT.tapGlass, 86, { v: 0.4, long: 0.6, hard: 1 }); k.glass(glass, HIT.tapGlass, 74, { v: 0.26, long: 0.5, hard: 1 });
  for (let i = 0; i < 22; i++) { const u = i / 22; k.drip(water, HIT.tapGlass + 1 + 28 * u, 300 * 2 ** (2.1 * u) * (0.94 + 0.12 * d()), { v: 0.10 + 0.12 * u, long: 0.05 - 0.02 * u, rise: 0.7, pan: d() - 0.5 }); } // it fills
  into(HIT.split, 1, { v: 0.6, notes: [62, 77] });
  // It splits.
  big(HIT.split, { v: 1, long: 0.45, crash: 0.34, tail: 0.8 });
  const SIDE = [-0.85, 0.85, -0.5, 0.5];
  SIDE.forEach((p, i) => { const f = HIT.split + 5 + 2 * i; k.pluck(pluck, f, [74, 77, 81, 86][i], { v: 0.34, long: 0.14, pan: p }); k.tap(touch, f, { v: 0.22, notes: [[640 + 120 * i, 1, 0.014], [1500, 0.4, 0.006]], tone: 2700, pan: p }); });
  for (const side of [-1, 1]) k.air(air, HIT.split - 1, 14, { v: 0.5, tone: [[0, 5600], [1, 900]], swell: [[0, 1], [0.4, 0.8], [1, 0]], pan: [[0, 0], [1, side]] });
  letters(1698, 25, 0.55, { v: 0.045 }); letters(HIT.broken + 20, 13, 0.55, { v: 0.06 });
  // The one that breaks off is silent from there to `back`, and the other three don't miss a note.
  const FOUR = [[HIT.split, 1800, [74, 77, 81, 88]], [1800, HIT.back, [74, 79, 83, 86]], [HIT.back, 1950, [74, 77, 81, 89]], [1950, S.film, [72, 77, 81, 86]]];
  for (const [a, b, notes] of FOUR) for (let f = a; f < b; f += STEP) { const i = Math.round(f / STEP) % 4; if (i === 3 && f >= HIT.broken && f < HIT.back) continue; k.glass(glass, f, notes[i], { v: (f - HIT.split < 30 ? 0.2 : 0.32) * (i ? 0.9 : 1.1), long: 0.2, pan: SIDE[i], hard: 0.8 }); }
  const four = (bar, steps = [0, 4, 8, 12], v = 0.72) => steps.forEach((i) => hit(st(bar, i), { v, long: 0.1, tune: 52 }));
  four(on(15), [4, 8, 12]); four(on(16)); four(on(17), [0, 4]);
  for (const b of [15, 16]) [4, 12].forEach((i) => k.clap(clap, st(on(b), i), { v: 0.4 })); k.clap(clap, st(on(17), 4), { v: 0.4 });
  shake(HIT.split, S.film - 6, 0.05);
  for (let f = HIT.split + 15; f < S.film - 6; f += BEAT) k.hat(hats, f, { v: 0.12, long: 0.045, pan: 0.2 });
  const pulse = (from, to, note, { v = 0.6, bite = 0.7, every = 2 } = {}) => { for (let f = from, i = 0; f < to - 1; f += every * STEP, i++) k.bass(bass, f, every * STEP * 0.72, note + (i % 2 ? 12 : 0), { v: v * (i % 2 ? 0.8 : 1), bite }); };
  pulse(HIT.split, 1800, 38); pulse(1800, HIT.back, 35); pulse(HIT.back, S.film - 7, 34);
  pad(on(15), 4, DM, { v: 0.32 }); pad(on(16), 2, GB, { v: 0.32, cut: [[0, 3000], [0.9, 1400]] }); pad(HIT.back, 4, BB, { v: 0.4, cut: [[0, 5600], [0.3, 1900], [1.9, 4400]] });
  // It breaks. It tries once, it tries twice, and it is back.
  k.fault(touch, HIT.broken, { v: 0.36, pan: 0.5 }); k.tap(touch, HIT.broken, { v: 0.4, notes: [[180, 1, 0.03]], tone: 1400, pan: 0.5 });
  [[HIT.broken + 30, 15], [HIT.broken + 62, 16]].forEach(([f, n], i) => { k.riser(air, f, n - 6, { v: 0.2, from: 69 + 2 * i, to: 78 + 2 * i }); k.fault(touch, f + n - 5, { v: 0.2, from: 900, to: 200, frames: 7, pan: 0.5 }); [0, 5].forEach((q) => k.tap(touch, f - 16 + q, { v: 0.12, notes: [[660, 1, 0.03]], scrape: 0.1, tone: 2000, len: 0.12, pan: 0.5 })); });
  tune(on(16), (f, m, i) => { k.pluck(pluck, f, m, { v: 0.3 + 0.03 * i, long: 0.24, pan: 0.1 * i }); k.bell(bell, f, m + 12, { v: 0.12 + (i === 3 ? 0.14 : 0), long: i === 3 ? 0.8 : 0.4, pan: 0.15 * i }); });
  k.crash(clap, HIT.back, { v: 0.24, long: 0.5, tone: 5200 }); k.boom(boom, HIT.back, { v: 0.7, to: 58.3, long: 0.35 }); k.glass(glass, HIT.back, 93, { v: 0.3, long: 0.6, pan: 0.5, hard: 1 });
  // Into the lens.
  tune(on(17), (f, m, i) => { if (i < 3) { k.pluck(pluck, f, m, { v: 0.32, long: 0.22, pan: -0.2 + 0.2 * i }); k.glass(glass, f, m + 12, { v: 0.16, long: 0.4 }); } });
  k.click(touch, HIT.dot, { v: 0.46 }); k.shutter(touch, HIT.dot + 2, { v: 0.26 });
  k.projector(touch, HIT.dot + 4, 26, { v: 0.16, speed: [[0, 0.15], [1, 1]], swell: [[0, 0.4], [1, 1]] });
  into(S.film, 0.95, { v: 0.8, notes: [57, 77] });

  // ---- Bar 17 and a half to 19: it records. Every pull brings back a moment we have been through. ----
  hit(S.film, { v: 0.95, long: 0.13 }); k.boom(boom, S.film, { v: 0.6, to: 55, long: 0.3 }); k.crash(clap, S.film, { v: 0.26, long: 0.6 });
  k.projector(touch, S.film, S.source - S.film, { v: 0.11, swell: [[0, 1], [0.86, 0.9], [1, 0.2]] });
  const FAT = [53, 57, 60, 64, 69, 72, 77];
  k.chord(chord, S.film, 27, [45, ...FAT], { v: 0.7, release: 0.05, cut: k.path([[0, 7600], [0.18, 2400], [0.45, 4200]]) });
  k.pluck(pluck, S.film, 77, { v: 0.42, long: 0.3 }); k.bell(bell, S.film, 89, { v: 0.2, long: 0.6 });
  [[0, 14, 33], [15, 6, 45], [22.5, 6, 33]].forEach(([a, n, m]) => k.bass(bass, S.film + a, n, m, { v: 0.72 }));
  // It records.
  [0, 1, 2, 3, 4, 5, 6, 7].forEach((i) => k.tap(touch, S.film + 12 + i * 0.8, { v: 0.09, notes: [[800 + 90 * i, 1, 0.01]], tone: 2600, pan: -0.6 }));
  k.tap(touch, S.film + 18, { v: 0.24, notes: [[330, 1, 0.02], [880, 0.4, 0.01]], tone: 2100, pan: -0.2 });
  k.click(touch, HIT.record, { v: 0.6 }); k.bell(bell, HIT.record + 1, 81, { v: 0.3, long: 0.16 }); big(HIT.record, { v: 0.85, to: 55, long: 0.25, crash: 0.16, tail: 0.4 });
  const [b18, b19] = [on(18), on(19)];
  [0, 7, 10].forEach((i) => hit(st(b18, i), { v: 0.9, long: 0.12, tune: 52 })); [0, 7].forEach((i) => hit(st(b19, i), { v: 0.9, long: 0.12, tune: 52 }));
  [st(b18, 4), st(b18, 12), st(b19, 4)].forEach((f) => k.clap(clap, f, { v: 0.62 })); k.clap(clap, st(b18, 15), { v: 0.25 });
  shake(HIT.record, HIT.future + 6, 0.06);
  k.bass(bass, HIT.record, 13, 33, { v: 0.72 }); k.bass(bass, st(on(17), 14), 13, 36, { v: 0.72 });
  line(b18, [[0, 1.6, 38], [3, 0.7, 50], [4, 0.7, 38], [6, 0.8, 41], [7, 1.4, 43], [10, 1.6, 45], [12, 0.8, 48], [14, 1.6, 50]], 0.76);
  line(b19, [[0, 1.6, 35], [3, 0.7, 47], [4, 0.7, 35], [6, 0.8, 47], [7, 0.8, 35]], 0.76);
  comp(b18, [60, 64, 65, 69], [2, 6, 10, 14], 0.17); comp(b19, [59, 62, 65, 69], [2, 6], 0.17);
  pad(HIT.record, 1, [55, 60, 64, 67, 72], { v: 0.4 }); pad(b18, 4, DM, { v: 0.36 }); pad(b19, 1.9, GB, { v: 0.36, cut: [[0, 3000], [0.9, 900]] });
  // The frames that stop in the gate, each with its own sound: the room, live, a hat, the menu, the sea, the webcam, a step on
  // the stage, the drum roll, the glass, the projector. And one that is black.
  const AGAIN = [
    (f) => chordOf(f, 9, [60, 64, 69], { v: 0.12 }),
    (f) => { k.bell(bell, f, 81, { v: 0.24, long: 0.2 }); k.bell(bell, f + 5, 86, { v: 0.28, long: 0.3 }); },
    (f) => k.hat(hats, f, { v: 0.26, long: 0.09 }),
    (f) => [74, 77, 81].forEach((m, i) => k.pluck(pluck, f + i * 1.3, m, { v: 0.2, long: 0.07 })),
    (f) => k.splash(water, f, { v: 0.4, count: 20, over: 10 }),
    (f) => k.drip(water, f, 330, { v: 0.4, long: 0.1, rise: 2 }),
    (f) => lands(f, 77, { v: 0.32 }),
    (f) => { for (let i = 0; i < 5; i++) k.snare(clap, f + i * 2, { v: 0.12 + 0.04 * i, long: 0.026 }); },
    (f) => [74, 77, 81, 86].forEach((m, i) => k.glass(glass, f, m, { v: 0.16, long: 0.24, pan: SIDE[i] })),
    (f) => k.shutter(touch, f, { v: 0.4 }),
    (f) => k.boom(boom, f, { v: 0.5, from: 70, to: 36.7, long: 0.25 }),
  ];
  PULLS.forEach((f, i) => { k.tap(touch, f, { v: 0.3, notes: [[210, 1, 0.02], [640, 0.5, 0.009], [1900, 0.3, 0.004]], tone: 2600, scrape: 1.1, fade: 0.004, len: 0.14, pan: 0.35 }); k.air(air, f, 8, { v: 0.26, tone: [[0, 900], [0.5, 2600], [1, 700]], swell: [[0, 0], [0.4, 1], [1, 0]], pan: [[0, 0.4], [1, 0.4]] }); AGAIN[i](f + 4); });
  // The frame that isn't filmed yet.
  tune(on(19), (f, m, i) => { if (i < 3) k.ep(keys, f, 15, m, { v: 0.24, hard: 0.6 }); });
  k.click(touch, HIT.future, { v: 0.5 });
  into(S.source, 0.95, { v: 0.95, notes: [55, 65] });

  // ---- Bar 19 and a half to 21: a city made of its own source. ----
  k.boom(boom, S.source, { v: 1, from: 130, to: 36.7, long: 1 }); hit(S.source, { v: 0.95, long: 0.24, click: 0.3, tune: 46 }); k.gong(boom, S.source, 50, { v: 0.6, long: 1 }); k.crash(clap, S.source, { v: 0.3, long: 1, tone: 3400 });
  k.chord(chord, S.source, 117, [38, 45, 50, 57, 65], { v: 0.6, attack: 0.02, release: 0.02, thin: 50, q: 1, cut: k.path([[0, 2200], [0.3, 380], [1.2, 900], [1.95, 4600]]) });
  k.choir(voices, S.source, 116, [50, 57, 62, 65], { v: 0.36, attack: 0.2, release: 0.03, bright: 0.6 });
  k.endless(voices, S.source + 6, 2400 - S.source - 8, 26, { v: 0.62, turns: 2.4, swell: [[0, 0], [0.5, 0.6], [0.66, 0.95], [1, 1]] });
  k.air(air, 2226, 66, { v: 0.9, tone: [[0, 300], [0.55, 2600], [1, 700]], swell: [[0, 0], [0.55, 1], [1, 0.1]], pan: [[0, -0.7], [0.5, 0.6], [1, 0]] });
  for (let f = S.source + STEP, i = 1; f < 2398; f += STEP, i++) { const u = (f - S.source) / 180; k.bass(bass, f, STEP * 0.6, f < 2340 ? 38 : f < 2370 ? 34 : 36, { v: 0.30 + 0.34 * Math.min(1, u), bite: 0.15 + 0.8 * u }); }
  for (let f = 2250; f < 2400; f += 1.55) { const u = (f - 2250) / 150; k.key(touch, f + 0.8 * d(), { v: (0.05 + 0.07 * d()) * Math.sin(Math.PI * Math.min(1, 0.12 + u)), pan: (d() * 2 - 1) * (1 - 0.8 * u) }); } // letters on their way
  [2280, 2310].forEach((f, i) => hit(f, { v: 0.7 + 0.1 * i, long: 0.12, tune: 52 })); for (let f = 2280; f < 2340; f += 15) k.hat(hats, f + 7.5, { v: 0.12, long: 0.04 });
  tune(on(20), (f, m, i) => { k.ep(keys, f, [21, 21, 14, 26][i], m, { v: 0.26, hard: 0.6 }); k.bell(bell, f, m + 12, { v: 0.12 + 0.02 * i, long: 0.4 }); });
  into(2340, 1.4, { v: 0.75 });
  // It's open source.
  big(2340, { v: 1, to: 58.3, long: 0.5, crash: 0.4, tail: 0.9 });
  k.chord(chord, 2340, 28, [46, ...BB, 74, 77, 81], { v: 0.98, fan: 1.1, release: 0.02, cut: k.path([[0, 9000], [0.4, 3600]]) }); k.choir(voices, 2340, 28, [58, 65, 69, 74, 77], { v: 0.6, attack: 0.02, release: 0.03 });
  hit(2370, { v: 0.95, long: 0.14, tune: 52 }); k.clap(clap, 2370, { v: 0.6 }); k.boom(boom, 2370, { v: 0.6, to: 65.4, long: 0.25 });
  k.chord(chord, 2370, 27, [48, 55, 60, 64, 67, 76, 79], { v: 0.98, fan: 1.1, release: 0.02, cut: k.path([[0, 8000], [0.2, 3200], [0.46, 8800]]) }); k.choir(voices, 2370, 27, [60, 64, 67, 76, 79], { v: 0.6, attack: 0.02, release: 0.02 });
  for (let f = 2370, i = 0; f < 2397; i++) { const u = (f - 2370) / 30; k.clap(clap, f, { v: 0.16 + 0.34 * u, long: 0.03, body: 0.3 }); f += u < 0.5 ? STEP : STEP / 2; }
  into(2400, 1, { v: 1, high: 7600, notes: [60, 74] });
  // Through the o, and up the tower.
  big(2400, { v: 0.95, long: 0.7, crash: 0.3, tail: 1 });
  k.chord(chord, 2400, 28, [38, 50, 57, 62, 65, 69], { v: 0.7, release: 0.35, cut: k.path([[0, 6000], [0.4, 700]]) });
  k.air(air, 2400, 28, { v: 0.75, tone: [[0, 700], [0.7, 4400], [1, 900]], swell: [[0, 0.3], [0.6, 1], [1, 0]] });

  // ---- Bars 21 and 22: the words of this film, in its own source. Quietly. ----
  k.click(touch, HIT.quote, { v: 0.5 });
  k.chord(chord, HIT.quote, 118, [50, 57, 60, 64], { v: 0.34, attack: 0.3, release: 0.1, cut: k.path([[0, 600], [2, 1100]]) }); k.chord(chord, 2550, 84, [46, 57, 60, 65], { v: 0.34, attack: 0.1, release: 0.05, cut: k.path([[0, 1000], [1.4, 1700]]) });
  k.bass(bass, HIT.quote, 112, 38, { v: 0.36, bite: 0.1 }); k.bass(bass, 2550, 84, 34, { v: 0.36, bite: 0.1 });
  // Goes in, stays, follows, goes back out.
  [HIT.quote, 2460, 2490, 2520].forEach((f, i) => { const m = TUNE[i]; k.ep(keys, f, 27, m, { v: 0.3, hard: 0.4 }); k.vibes(keys, f, m + 12, { v: 0.12, long: 0.7, pan: -0.2 + 0.15 * i }); letters(f - 1, 9, 1, { v: 0.06, low: 1300, high: 2100, wide: 0.3 }); });
  zoom(HIT.quote + 2, 18, { v: 0.3 }); zoom(2490, 24, { v: 0.26, pan: 0.5 }); zoom(2520, 28, { v: 0.36, out: true });
  k.ep(keys, 2565, 40, 72, { v: 0.24, hard: 0.3 }); k.ep(keys, 2565, 40, 69, { v: 0.18, hard: 0.3 });
  for (let f = HIT.quote; f < 2610; f += BEAT) k.upright(low, f, f < 2550 ? 38 : 34, { v: 0.3, long: 0.22 });

  // ---- Bar 23: down to the line that does it. Three notes. ----
  k.air(air, 2608, 60, { v: 0.95, tone: [[0, 3600], [0.5, 1500], [1, 300]], swell: [[0, 0], [0.45, 1], [1, 0]] });
  for (let i = 0; i < 70; i++) { const u = i / 70; k.key(touch, 2612 + 50 * (0.5 - 0.5 * Math.cos(Math.PI * u)), { v: 0.10 * Math.sin(Math.PI * u) + 0.03, pan: d() * 1.2 - 0.6 }); }
  k.riser(air, 2606, 50, { v: 0.24, from: 74, to: 45 });
  k.bass(bass, 2640, 56, 33, { v: 0.5, bite: 0.3 }); k.chord(chord, 2640, 57, [45, 57, 62, 64, 67], { v: 0.5, attack: 0.2, release: 0.01, cut: k.path([[0, 500], [0.95, 4200]]) });
  tune(on(23), (f, m, i) => { if (i < 3) { k.ep(keys, f, [21, 21, 13][i], m, { v: 0.32, hard: 0.6 }); k.pluck(pluck, f, m, { v: 0.32, long: 0.24 }); k.bell(bell, f, m + 12, { v: 0.12, long: 0.4 }); } });
  into(HIT.line, 1.6, { v: 0.7, notes: [57, 74] });

  // ---- The rest. The fourth note doesn't come, and the clock can be heard. ----
  k.click(alone, HIT.line, { v: 0.62 });
  for (let i = 1; i < 10; i++) k.tick(alone, HIT.line + i * 15, { v: (i % 2 ? 0.15 : 0.32) * (1 + 0.05 * i), low: i % 4 === 2, pan: i % 2 ? 0.12 : -0.12 });
  k.air(alone, HIT.out - 26, 25.4, { v: 0.2, tone: [[0, 300], [1, 2600]], swell: [[0, 0], [1, 1, (u) => u ** 2.6]] });

  // ---- Bars 24 to 27: all the way out. The note, at last, and with it everything. One step up for every world. ----
  const OUT = [[HIT.out, 33, [53, 57, 60, 65, 69], 77], [2887.5, 34, [55, 58, 62, 67, 70], 79], [S.outGlass, 36, [57, 60, 64, 69, 72], 81], [S.outStage, 38, [58, 62, 65, 70, 74], 82], [S.outSea, 40, [55, 60, 64, 67, 72], 84], [S.outMac, 41, [57, 62, 65, 69, 74], 86], [S.outRoom, 43, [60, 64, 67, 72, 76], 88], [S.outCity, 45, [60, 65, 69, 72, 77], 89], [HIT.wave, 34, [58, 62, 65, 69, 74, 77], null], [on(28), 33, SUS, null], [3270, 33, A7, null], [S.end, 0, [], null]];
  OUT.slice(0, -1).forEach(([f, b, notes, top], i) => {
    const n = OUT[i + 1][0] - f, light = i === 7 || i > 8; // before the wave, and before the logo, the floor goes away
    k.chord(chord, f, n - 1, [...notes, notes[0] + 24, ...(i < 9 ? [notes[2] + 12] : [])], { v: light ? 0.7 : 0.88, fan: 1.1, release: 0.02, thin: light ? 320 : 180, cut: k.path(i === 7 ? [[0, 2600], [0.5, 7000]] : i > 8 ? [[0, 1800 + 1600 * (i - 9)], [n / 60, 4600 + 4600 * (i - 9)]] : [[0, 8000], [0.14, 3400], [n / 60, 4200]]) });
    for (let g = f, j = 0; g < f + n - 1; j++) { const m = Math.min(STEP * 2, f + n - g); k.bass(bass, g, m * 0.74, light ? b + 12 : b + (j % 2 ? 12 : 0), { v: light ? 0.42 : j % 2 ? 0.62 : 0.8, bite: 1.1, sub: light ? 0 : undefined }); g += m; }
    if (!top) return;
    k.crash(clap, f, { v: i ? 0.26 : 0.5, long: i ? 0.5 : 1.1 }); hit(f, { v: 0.9, long: 0.13, tune: 52 });
    // The note climbs with the bass, an octave in all.
    k.pluck(pluck, f, top, { v: 0.5, long: 0.34, pan: i % 2 ? 0.2 : -0.2 }); k.bell(bell, f, top, { v: 0.3, long: 0.6, pan: i % 2 ? -0.3 : 0.3 }); k.vibes(keys, f, top - 12, { v: 0.3, long: 0.6, hard: 0.8 });
    [3, 5].forEach((s, j) => { if (s * STEP < n - 4) k.pluck(pluck, f + s * STEP, top - (j ? 5 : 3) - (j ? 0 : 0), { v: 0.24, long: 0.16, pan: j ? 0.5 : -0.5 }); });
  });
  big(HIT.out, { v: 1, to: 43.7, long: 0.7, crash: 0.5, tail: 1.2, from: 170 });
  machine(HIT.out + 1, on(28) - 1, 1); shake(HIT.out, on(28), 0.07);
  [on(25), on(25) + 60, on(26), on(26) + 60].forEach((f) => hit(f, { v: 0.92, long: 0.12, tune: 52 }));
  for (const f of [on(25) + 30, on(25) + 90, on(26) + 30, on(26) + 90, on(27) + 30]) k.clap(clap, f, { v: 0.5 });
  k.choir(voices, HIT.out, 75, [65, 69, 72, 77], { v: 0.46, attack: 0.03, release: 0.05 }); k.choir(voices, S.outGlass, 135, [64, 69, 72, 76], { v: 0.42, attack: 0.05, release: 0.05 }); k.choir(voices, S.outMac, 118, [65, 69, 74, 77], { v: 0.48, attack: 0.05, release: 0.04 });
  // Out of each picture frame, and past what lives there.
  const passes = [HIT.out, S.outFilm, S.outGlass, S.outStage, S.outSea, S.outMac, S.outRoom, S.outCity];
  passes.forEach((f, i) => k.air(air, f - (i ? 5 : 0), 32, { v: i ? 0.62 : 1, tone: [[0, 5400], [0.25, 3600], [1, 420]], swell: [[0, 0], [i ? 0.22 : 0.04, 1], [1, 0]], pan: [[0, 0], [1, i % 2 ? 0.7 : -0.7]] }));
  for (let i = 0; i < 46; i++) { const u = i / 46; k.key(touch, HIT.out + 1 + 30 * u, { v: 0.16 * (1 - 0.7 * u), pan: (i % 2 ? 1 : -1) * u }); }
  k.shutter(touch, S.outFilm, { v: 0.42 }); k.projector(touch, S.outFilm, 39, { v: 0.16, swell: [[0, 1], [0.8, 0.8], [1, 0]] });
  [76, 81, 84, 88].forEach((m, i) => { k.glass(glass, S.outGlass + i * 0.6, m, { v: 0.3, long: 0.5, pan: SIDE[i], hard: 1 }); k.glass(glass, S.outGlass + 22.5 + i * 3.75, m, { v: 0.2, long: 0.3, pan: SIDE[i] }); });
  k.crowd(crowd, S.outStage - 2, 54, { v: 0.72, many: 240, swell: [[0, 0.3], [0.2, 1], [0.7, 0.9], [1, 0]] }); lands(S.outStage + 29, null, { size: 0.6 });
  k.splash(water, S.outSea, { v: 0.6, count: 50, over: 36 }); k.air(air, S.outSea, 46, { v: 0.5, tone: [[0, 500], [0.4, 1700], [1, 400]], swell: [[0, 0], [0.4, 1], [1, 0]], pan: [[0, 0.7], [1, -0.7]] });
  k.click(touch, S.outMac + 1, { v: 0.5 }); [74, 77, 81, 86].forEach((m, i) => k.pluck(pluck, S.outMac + 22.5 + i * 1.6, m, { v: 0.2, long: 0.08, pan: 0.3 }));
  k.tap(touch, S.outRoom + 1, { v: 0.36, notes: [[210, 1, 0.03], [540, 0.5, 0.014]], tone: 1800 });
  k.glass(glass, S.outCity, 93, { v: 0.32, long: 0.4 }); k.tap(touch, S.outCity, { v: 0.4, notes: [[1870, 1, 0.022], [3120, 0.6, 0.012]], tone: 4200 });
  tune(on(27), (f, m, i) => { k.choir(voices, f, i === 3 ? 56 : 12, [m - 12, m], { v: 0.5, attack: 0.02, release: 0.05 }); k.ep(keys, f, i === 3 ? 50 : 14, m, { v: 0.32, hard: 0.9 }); });
  // The red goes through the city, from one window to the shore.
  into(HIT.wave, 1.2, { v: 0.8, notes: [57, 65] });
  big(HIT.wave, { v: 1.1, to: 58.3, long: 1.1, crash: 0.72, tail: 1.5, from: 190 }); k.gong(boom, HIT.wave, 46, { v: 0.9, long: 1.3 });
  k.chord(bass, HIT.wave, 56, [34, 46, 46, 53], { v: 0.5, release: 0.05, fan: 0.2, cut: () => 300 });
  k.air(air, HIT.wave, 96, { v: 0.95, tone: [[0, 300], [0.2, 2200], [1, 380]], swell: [[0, 0.3], [0.16, 1], [1, 0]] });
  for (let i = 0; i < 60; i++) { const u = (i / 60) ** 0.8; k.tap(touch, HIT.wave + 2 + 74 * u, { v: 0.13 * (1 - 0.7 * u), notes: [[900 + 2600 * d(), 1, 0.006]], tone: 3400, pan: (i % 2 ? 1 : -1) * Math.min(1, 0.15 + u) }); } // window after window
  tune(on(28), (f, m, i) => { if (i === 3) return; k.pluck(pluck, f, m + 12, { v: 0.5, long: 0.3 }); k.bell(bell, f, m + 12, { v: 0.3, long: 0.5 }); k.ep(keys, f, 17, m, { v: 0.32, hard: 0.9 }); });
  for (let f = on(28); f < S.end - 3;) { const u = (f - on(28)) / 60; hit(f, { v: 0.35 + 0.4 * u, long: 0.05, push: 0.35 }); k.snare(clap, f, { v: 0.2 + 0.4 * u, long: 0.04 }); k.clap(clap, f, { v: 0.12 + 0.3 * u, long: 0.03, body: 0.3 }); f += u < 0.5 ? STEP : u < 0.8 ? STEP / 2 : STEP / 3; }
  into(S.end, 2, { v: 1.05, high: 8400, notes: [57, 81] });

  // ---- Bar 28 and a half: it is the logo, and the note is F sharp. ----
  big(S.end, { v: 1, to: 36.7, long: 1.1, crash: 0.5, tail: 1.6, from: 160 }); k.clap(clap, S.end, { v: 0.5 });
  k.chord(chord, S.end, 104, [38, 50, ...HOME, 86, 90], { v: 1.05, fan: 1.1, thin: 60, release: 0.9, cut: k.path([[0, 9500], [0.3, 3000], [1.2, 1100], [3, 520]]), level: k.path([[0, 1], [0.7, 0.72], [1.7, 0.5]]) });
  k.choir(voices, S.end, 84, [62, 66, 69, 74, 78], { v: 0.62, attack: 0.02, release: 0.9 });
  k.bass(bass, S.end, 118, 38, { v: 0.86, bite: 1.1 }); k.chord(bass, S.end, 112, [26, 38, 38, 45], { v: 0.72, release: 0.8, fan: 0.2, cut: k.path([[0, 420], [2, 190]]) });
  k.pluck(pluck, S.end, 90, { v: 0.42, long: 0.5 }); k.bell(bell, S.end, 90, { v: 0.3, long: 1.1 }); k.vibes(keys, S.end, 78, { v: 0.34, long: 1.2, hard: 0.8 });
  // The name.
  for (let i = 0; i < 9; i++) { const f = S.end + 12 + i * 2.1; k.air(air, f, 15, { v: 0.2, tone: [[0, 1400 + 220 * i], [0.8, 4200], [1, 1500]], swell: [[0, 0], [0.8, 1], [1, 0]], pan: [[0, 1], [1, -0.4 + 0.11 * i]] }); k.pluck(pluck, f + 15, [74, 76, 78, 81, 83, 86, 88, 90, 93][i], { v: 0.17 + 0.01 * i, long: 0.2, pan: -0.45 + 0.12 * i }); k.tap(touch, f + 15, { v: 0.2, notes: [[230 + 22 * i, 1, 0.02], [700, 0.4, 0.008]], tone: 2200, pan: -0.45 + 0.12 * i }); }
  // The address.
  for (let i = 0; i < 32; i++) k.key(touch, 3366 + i, { v: 0.11 + 0.06 * d(), pan: -0.35 + 0.022 * i });
  chordOf(3405, 66, [50, 57, 62, 66, 69], { v: 0.13, strum: 2.2, hard: 0.25, release: 0.3 });
  // Once more, slowly. The fourth note is the last click in the film.
  k.chord(bass, 3480, 56, [38, 45, 50], { v: 0.4, attack: 0.3, release: 0.03, fan: 0.2, cut: () => 260 });
  k.chord(chord, 3462, 74, [50, 57, 62, 64, 69], { v: 0.3, attack: 0.5, release: 0.03, cut: k.path([[0, 500], [1.25, 2600]]) });
  tune(on(30), (f, m, i) => { if (i === 3) return; k.ep(keys, f, [21, 21, 14][i], m, { v: 0.32, hard: 0.35 }); k.bell(bell, f, m + 12, { v: 0.13 + 0.03 * i, long: 0.5, pan: -0.2 + 0.2 * i }); });
  into(HIT.address, 0.9, { v: 0.35 });
  k.click(touch, HIT.address, { v: 0.72 });
  hit(HIT.address, { v: 0.85, long: 0.16, tune: 52 }); k.boom(boom, HIT.address, { v: 0.85, from: 120, to: 36.7, long: 0.4 });
  k.chord(bass, HIT.address, 32, [26, 38, 38, 45], { v: 0.62, release: 0.24, fan: 0.2, cut: () => 260 });
  zoom(HIT.address, 26, { v: 0.6 });
  k.chord(chord, HIT.address, 30, [38, 50, ...HOME, 78], { v: 0.7, release: 0.26, thin: 60, cut: k.path([[0, 6800], [0.25, 1300], [0.8, 480]]) });
  k.vibes(keys, HIT.address, 78, { v: 0.36, long: 0.9, hard: 0.7 }); k.bell(bell, HIT.address, 90, { v: 0.26, long: 0.8 });
  k.bell(bell, HIT.address + 7.5, 81, { v: 0.32, long: 0.4, pan: -0.15 }); k.bell(bell, HIT.address + 15, 86, { v: 0.4, long: 0.9, pan: 0.15 });

  // Under water: the band goes on, somewhere up there.
  const deep = k.path([[HIT.ocean + 20, 16000], [S.sea - 8, 2600], [S.sea, 380], [S.sea + 36, 430], [HIT.surface - 10, 700], [HIT.surface, 2600], [HIT.surface + 3, 18000]]);
  return finish(band, {
    under: { from: HIT.ocean + 20, to: HIT.surface + 3, cut: (f) => deep(f) },
    fader: [[0, 0.5], [HIT.tap, 0], [S.room, -2], [S.mac, -2.5], [HIT.live - 4, -2.5], [HIT.live, 1.5], [340, -0.5], [389, -1.5], [390, 0.5], [on(6) - 1, 0.5], [on(6), 1.5], [HIT.ocean, 0.5], [S.sea, 1.5], [HIT.surface - 1, 1], [HIT.surface, 2.2], [on(10), 1], [HIT.leap, -0.4], [HIT.moon - 1, -2.6], [HIT.moon, 3.4], [S.stage, 1.5], [1514, 1.5], [1515, 2], [S.glass - 1, 0.5], [S.glass, 1.5], [HIT.split - 1, 0], [HIT.split, 3], [1700, 2.2], [HIT.back - 1, 1.6], [HIT.back, 3], [S.film - 1, 0.6], [S.film, 2.4], [HIT.record - 1, 1.4], [HIT.record, 2.8], [2040, 2], [S.source - 1, 0.4], [S.source, 2.2], [2300, 0.6], [2339, -0.6], [2340, 2], [2400, 1.4], [HIT.quote, -0.6], [2600, -0.4], [2690, 0], [HIT.out - 1, 0], [HIT.out, 2.5], [2885, 1.6], [2925, 0.4], [3105, 0.6], [S.outCity, 0], [HIT.wave - 1, -1], [HIT.wave, 3], [3215, 1], [on(28), -1.4], [S.end - 1, -0.6], [S.end, 2.6], [3360, 1.2], [3460, 1], [HIT.address - 1, 1], [HIT.address, 1.6], [FRAMES, 1]],
    hush: [[HIT.live - 3, HIT.live, -18], [on(6) - 2.6, on(6), -14], [HIT.surface - 2.4, HIT.surface, -12], [HIT.moon - 3.4, HIT.moon, -18], [1512.4, 1515, -20], [HIT.split - 3.2, HIT.split, -18], [S.film - 2.4, S.film, -12], [HIT.record - 2.6, HIT.record, -14], [S.source - 3, S.source, -16], [2336.8, 2340, -18], [2397.4, 2400, -14], [HIT.wave - 3.6, HIT.wave, -18], [S.end - 4.4, S.end, -26], [HIT.address - 2.4, HIT.address, -14]],
    silence: [HIT.line, HIT.out],
  });
}

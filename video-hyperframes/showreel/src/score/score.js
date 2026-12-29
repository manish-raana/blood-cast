// The score, written on the film's own frames: 25 to a beat, 100 to a bar. F minor all the way through the
// work, and F major for the logo. Two heartbeats a bar run from the first frame to the last.
import { FRAMES, S } from '../timing.js';
import { SR, Bus, db, dice, echo, filter, reverb } from './dsp.js';
import * as k from './kit.js';

const T = (x) => (x * SR) / 60; // samples at a frame
const HOP = 25 / 3; // a third of a beat
/** A sixteenth in a bar. The ones between are a touch late, so it walks instead of ticking. */
const st = (bar, step) => bar + step * 6.25 + (step % 2 ? 0.8 : 0);

// What each bus is turned to, how far the kick pushes it down, and what it sends to the rooms, all in dB.
const DESK = {
  kick: { gain: -8, room: -32 },
  boom: { gain: -10.5, hall: -26 },
  heart: { gain: -6, room: -26 },
  clap: { gain: -3.5, room: -15, hall: -21 },
  hats: { gain: -1, room: -24, duck: 0.2 },
  bass: { gain: -6.5, duck: 0.85 },
  chord: { gain: -4.5, duck: 0.74, hall: -12 },
  pluck: { gain: -5, duck: 0.35, echo: -8, hall: -15 },
  bell: { gain: -6.5, echo: -15, hall: -9 },
  touch: { gain: -3, room: -14, hall: -25 },
  water: { gain: -4.5, room: -20, hall: -12 },
  air: { gain: -9.5, duck: 0.25, hall: -15 },
  // Bar 10 turns everything above off. These stay.
  alone: { gain: -4, alone: true, hall: -19 },
};

// The loudness of the whole thing in dB, frame by frame, like a hand on the fader.
const FADER = [[0, -5], [40, -4], [74, -2], [92, -4], [99.7, -4], [100, 2], [125, 1], [150, 0], [300, -1.5], [326, -1], [349.7, -1], [350, 1], [400, 0.5], [550, 0], [599.7, 0], [600, 1.5], [700, 0.5], [850, 0.5], [925, 0.5], [999.7, 0], [1000, 2.5], [1045, 1.5], [1087, 1], [1087.5, 2.5], [1130, 1], [1200, 0]];
// A held breath before each of the big ones: from, to, and how far down in dB.
const HUSH = [[96.6, 100, -26], [347.6, 350, -16], [396, 400, -22], [598, 600, -14], [1085.4, 1087.5, -20]];

// Chords, bottom up. Neighbours share notes, so they lean into each other.
const FM = [53, 56, 60, 63, 67];
const DB = [53, 56, 61, 63, 68];
const EB = [51, 55, 58, 65, 67];
const AB = [51, 56, 60, 63, 70];
const EBG = [55, 58, 63, 65, 70];
const C7 = [52, 55, 58, 61, 67];
const HOME = [53, 57, 60, 65, 67, 69, 72];

export function compose() {
  k.reset();
  const n = Math.round(T(FRAMES));
  const mix = Object.fromEntries(Object.keys(DESK).map((name) => [name, new Bus(n)]));
  const { kick, boom, heart, clap, hats, bass, chord, pluck, bell, touch, water, air, alone } = mix;
  const kicks = [];
  const hit = (f, o = {}) => { kicks.push([f, o.push ?? 1]); k.kick(kick, f, o); };
  const d = dice(5);

  // ---- Bar 1: it falls. Every ring it goes through is a note, and they come faster. ----
  const fall = { bell: new Bus(n), air: new Bus(n), chord: new Bus(n) };
  k.chord(fall.chord, -4, 110, [29, 41, 48, 53], { v: 0.5, attack: 0.05, release: 0.02, thin: 34, q: 1, cut: k.path([[0, 140], [0.9, 380], [1.35, 1500]]), level: k.path([[0, 0.6], [1.3, 1]]) });
  k.air(fall.air, -6, 112, { v: 0.62, tone: [[0, 260], [0.35, 500], [0.75, 2300], [1, 2600]], swell: [[0, 0.35], [0.4, 0.5], [0.72, 1], [1, 1]], pan: [[0, -0.2], [0.5, 0.25], [1, 0]] });
  k.riser(fall.air, 24, 62, { v: 0.34, from: 41, to: 68 });
  [[9, 65], [21.4, 68], [33.6, 72], [43.1, 75], [50, 77], [55.7, 80], [61.9, 84]].forEach(([f, note], i) => {
    const side = i % 2 ? 0.55 : -0.55;
    k.bell(fall.bell, f, note, { v: 0.13 + 0.018 * i, long: 0.42, pan: side * 0.7, soft: 0.004 });
    k.air(fall.air, f - 4, 11, { v: 0.34 + 0.05 * i, tone: [[0, 900 + 220 * i], [0.45, 1500 + 300 * i], [1, 380]], swell: [[0, 0], [0.42, 1], [1, 0]], pan: [[0, side], [1, -side]], q: 1.4 });
  });
  // Time slows down just before it lands, and takes the pitch with it.
  const slow = (x) => (x < 72 ? x : x < 88 ? 72 + (x - 72) - 0.88 * (x - 72) ** 2 / 32 : 72 + 16 - 0.88 * 8 + (x - 88) * 0.12);
  for (const [name, from] of Object.entries(fall)) {
    for (const c of ['l', 'r']) for (let i = 0; i < T(100); i++) {
      const p = T(slow((i * 60) / SR)), j = Math.floor(p), u = p - j, x = (i * 60) / SR;
      const out = x < 84 ? 1 : Math.max(0, 1 - (x - 84) / 13) ** 1.5;
      mix[name][c][i] += (from[c][j] * (1 - u) + from[c][j + 1] * u) * out;
    }
  }
  k.beat(heart, 0, { v: 0.8 });
  k.beat(heart, 50, { v: 0.95 });
  k.bell(bell, 86, 96, { v: 0.05, long: 0.5, soft: 0.12 });
  k.air(air, 88, 8.8, { v: 0.5, tone: [[0, 300], [1, 5200]], swell: [[0, 0], [1, 1, (u) => u ** 3]], q: 0.9 });

  // ---- Bar 2: it lands, and throws the pearl at the lens. ----
  hit(S.hit, { v: 1, long: 0.2, push: 1.1 });
  k.boom(boom, S.hit, { v: 1, from: 150, long: 0.42 });
  k.splash(water, S.hit, { v: 0.62 });
  k.crash(clap, S.hit, { v: 0.3, long: 0.5 });
  k.chord(chord, S.hit, 14, [41, ...FM], { v: 0.95, release: 0.3, cut: (t) => 500 + 6500 * Math.exp(-t / 0.11) });
  k.air(air, 103, 22, { v: 0.6, tone: [[0, 350], [1, 4200]], swell: [[0, 0], [0.95, 1, (u) => u ** 2.2], [1, 0]], pan: [[0, 0], [1, 0]] });
  k.riser(air, 103, 22, { v: 0.3, from: 60, to: 84 });
  // Start Streaming.
  hit(S.live, { v: 0.85, long: 0.1 });
  k.tap(touch, S.live, { v: 0.62, notes: [[176, 1, 0.034], [410, 0.6, 0.016], [1180, 0.45, 0.008]], tone: 2600, scrape: 1, fade: 0.004, len: 0.2 });
  k.drip(water, S.live + 1, 523, { v: 0.32, long: 0.06, rise: 1 });
  k.bass(bass, S.live, 9, 29, { v: 0.75, bite: 1.2 });
  k.air(air, S.live + 1, 25, { v: 0.5, tone: [[0, 3800], [1, 320]], swell: [[0, 1], [0.2, 0.8], [1, 0]], pan: [[0, 0], [1, 0]] });
  // Live. The same two notes are the last thing in the film.
  k.bell(bell, 150, 84, { v: 0.34, long: 0.34, pan: -0.15 });
  k.bell(bell, 159.5, 89, { v: 0.4, long: 0.6, pan: 0.15 });
  k.clap(clap, 150, { v: 0.75 });
  k.bass(bass, 150, 5, 41, { v: 0.6 });
  k.bass(bass, st(100, 11), 5, 29, { v: 0.72 }); hit(st(100, 11), { v: 0.82 });
  k.bass(bass, st(100, 14), 10, 32, { v: 0.72 }); hit(st(100, 14), { v: 0.9 });
  k.chord(chord, 150, 46, FM, { v: 0.5, attack: 0.02, cut: k.path([[0, 700], [0.4, 1300], [0.76, 4600]]), release: 0.05 });
  for (let i = 8; i < 16; i++) k.hat(hats, st(100, i), { v: i % 2 ? 0.07 : i % 4 ? 0.14 : 0.10, long: i === 14 ? 0.09 : 0.026, pan: i % 2 ? 0.3 : -0.12 });
  k.air(air, 170, 32, { v: 0.72, tone: [[0, 300], [0.85, 3600], [1, 1400]], swell: [[0, 0], [0.88, 1, (u) => u ** 1.8], [1, 0]], pan: [[0, -0.6], [0.5, 0.5], [1, 0]] });

  // ---- Bar 3: ZOOM, PAN, FOLLOW. ----
  hit(200, { v: 0.95 }); k.boom(boom, 200, { v: 0.6, to: 69.3, long: 0.2 });
  k.clap(clap, 200, { v: 0.34, body: 0.2 });
  [0, 1, 2].forEach((i) => {
    const f = 200 + i * HOP;
    k.bass(bass, f, 5.5, 37 + [0, 7, 12][i], { v: 0.72, bite: 1 + 0.5 * i, from: 30 + [0, 7, 12][i] });
    k.chord(chord, f, 3.6, DB.map((m) => m + [0, 0, 12][i]), { v: 0.5 + 0.1 * i, release: 0.05, cut: (t) => (900 + 1900 * i) * (0.5 + 2.4 * Math.exp(-t / 0.05)) });
    k.air(air, f - 1, 9, { v: 0.42 + 0.1 * i, tone: [[0, 700 * 1.7 ** i], [1, 2600 * 1.5 ** i]], swell: [[0, 0], [0.3, 1], [1, 0]] });
    k.tap(touch, f, { v: 0.24, notes: [[900 * 1.5 ** i, 1, 0.012]], tone: 2400 * 1.3 ** i });
  });
  hit(225, { v: 0.85 });
  k.bass(bass, 225, 18, 37, { v: 0.7, bite: 0.7 });
  k.chord(chord, 225, 24, DB, { v: 0.46, attack: 0.02, cut: k.path([[0, 500], [0.12, 900], [0.36, 5600]]), release: 0.05 });
  k.air(air, 227, 22, { v: 0.95, tone: [[0, 500], [0.45, 4200], [1, 600]], swell: [[0, 0], [0.42, 1, (u) => u ** 1.6], [1, 0]], pan: [[0, -0.95], [0.25, -0.7], [0.75, 0.85], [1, 0.95]], q: 0.9 });
  // The letters it leaves behind stand up one after the other.
  for (let i = 0; i < 9; i++) k.tap(touch, 233 + 13 * (i / 9) ** 1.25, { v: 0.12, notes: [[700 + 130 * i, 1, 0.01]], tone: 2600, pan: -0.8 + 0.19 * i });
  k.clap(clap, 250, { v: 0.7 }); hit(250, { v: 0.8 });
  k.bass(bass, 250, 14, 34, { v: 0.72 }); hit(st(200, 11), { v: 0.8 }); k.bass(bass, st(200, 11), 8, 34, { v: 0.7 }); hit(st(200, 14), { v: 0.85 }); k.bass(bass, st(200, 14), 10, 36, { v: 0.72, bite: 1.4 });
  k.chord(chord, 250, 48, [53, 56, 58, 61, 65], { v: 0.4, attack: 0.01, cut: k.path([[0, 2200], [0.3, 1100], [0.8, 3800]]), release: 0.05 });
  [72, 75, 77, 80, 82, 84].forEach((m, i) => {
    const f = S.follow + i * HOP, pan = -0.5 + i * 0.2;
    k.pluck(pluck, f, m, { v: 0.42, long: 0.17, pan });
    k.drip(water, f, 420 * 1.13 ** i, { v: 0.2, long: 0.035, pan });
    k.tap(touch, f, { v: 0.16, notes: [[260, 1, 0.02]], tone: 1500, pan });
  });
  for (let i = 2; i < 16; i += i < 8 ? 2 : 1) k.hat(hats, st(200, i), { v: i % 2 ? 0.06 : 0.13, long: 0.026, pan: i % 2 ? 0.3 : -0.12 });
  k.air(air, 288, 13, { v: 0.85, tone: [[0, 400], [1, 2400]], swell: [[0, 0], [0.9, 1, (u) => u ** 2], [1, 0]] });

  // ---- Bar 4: FOCUS. The filter is the lens. Then four hits. ----
  hit(300, { v: 0.8, click: 0.15, long: 0.2 }); k.boom(boom, 300, { v: 0.62, to: 38.9, from: 90, long: 0.4 });
  k.chord(chord, 300, 47, [51, 56, 58, 63, 65, 70], { v: 0.66, attack: 0.03, release: 0.03, q: 1.1, thin: 110, cut: k.path([[0, 900], [0.2, 230], [0.33, 330], [0.45, 5200], [0.54, 3000], [0.8, 3600]], (u) => u * u * (3 - 2 * u)) });
  k.air(air, 300, 27, { v: 0.4, tone: [[0, 800], [0.5, 240], [1, 6200]], swell: [[0, 1], [0.5, 0.35], [0.95, 0.9], [1, 0]], pan: [[0, 0], [1, 0]] });
  // In focus.
  for (const f of [325.5, 330]) k.tap(touch, f, { v: 0.2, notes: [[2093, 1, 0.022], [4186, 0.3, 0.012]], scrape: 0.1 });
  k.bell(bell, 325.5, 87, { v: 0.16, long: 0.4 });
  k.beat(heart, 325, { v: 0.6 });
  k.riser(air, 326, 23, { v: 0.22, from: 58, to: 70, shake: 0.7 });
  [[350, 37, DB], [362.5, 39, EB], [375, 36, C7]].forEach(([f, low, notes], i) => {
    hit(f, { v: 0.95, long: 0.12 });
    k.clap(clap, f, { v: 0.62 + 0.06 * i });
    k.bass(bass, f, 8.5, low, { v: 0.8, bite: 1.3 });
    k.chord(chord, f, 7.4, [...notes, notes[2] + 12, notes[3] + 12], { v: 0.95, release: 0.035, cut: (t) => 1200 + 6200 * Math.exp(-t / 0.08) });
    k.tap(touch, f, { v: 0.3, notes: [[120, 1, 0.03], [310, 0.5, 0.014]], tone: 1900, scrape: 1, fade: 0.004 });
  });
  // The full stop: down it comes, one bounce, and still.
  k.riser(air, 377, 10.2, { v: 0.12, from: 91, to: 79 });
  k.tap(touch, 387.5, { v: 0.72, notes: [[98, 1, 0.045], [262, 0.7, 0.022], [640, 0.4, 0.01]], tone: 1700, scrape: 0.9, fade: 0.004, len: 0.25 });
  k.drip(water, 387.6, 330, { v: 0.42, long: 0.05, rise: 0.7 });
  hit(387.5, { v: 0.7, long: 0.08 });
  k.tap(touch, 394.7, { v: 0.24, notes: [[210, 1, 0.02], [520, 0.5, 0.012]], tone: 1900 });

  // ---- Bars 5 and 6: the click, and it runs. ----
  k.click(touch, 400, { v: 0.62 });
  k.boom(boom, 400, { v: 0.8, from: 120, long: 0.32 });
  k.crash(clap, 400, { v: 0.2, long: 0.5 });
  k.air(air, 400, 20, { v: 0.5, tone: [[0, 900], [0.4, 3600], [1, 500]], swell: [[0, 0.4], [0.35, 1], [1, 0]] });
  const groove = (bar, { kicksAt = [0, 4, 8, 11, 14], claps = [4, 12], from = 0, to = 16, loud = 1 } = {}) => {
    kicksAt.forEach((i) => hit(st(bar, i), { v: (i ? 0.86 : 0.95) * loud, long: i === 11 ? 0.09 : 0.13 }));
    claps.forEach((i) => k.clap(clap, st(bar, i), { v: 0.66 * loud }));
    for (let i = from; i < to; i++) k.hat(hats, st(bar, i), { v: [0.09, 0.05, 0.17, 0.07][i % 4] * (0.9 + 0.2 * d()) * loud, long: i % 8 === 6 ? 0.1 : 0.024, pan: i % 2 ? 0.34 : -0.14 });
  };
  const line = (bar, notes) => notes.forEach(([i, len, m, from]) => k.bass(bass, st(bar, i), len * 6.25, m, { v: 0.74, from: from ?? null }));
  const hook = (bar, notes, v = 0.3) => notes.forEach(([i, m], j) => k.pluck(pluck, st(bar, i), m, { v: v * (i % 4 ? 0.85 : 1), pan: j % 2 ? 0.4 : -0.4 }));

  groove(400);
  line(400, [[0, 2.4, 29], [3, 0.8, 41], [5, 1, 29], [6, 1.4, 32], [8, 2.2, 29], [11, 1, 29], [12, 0.9, 41], [14, 0.9, 39], [15, 0.8, 36]]);
  k.chord(chord, 400, 98, FM, { v: 0.52, cut: k.path([[0, 5200], [0.18, 1500], [0.42, 1300], [0.62, 3800], [1.1, 1700], [1.6, 3600]]), release: 0.03 });
  hook(400, [[0, 84], [3, 80], [6, 77], [8, 75], [11, 77], [14, 80]]);
  // What the pointer does.
  k.click(touch, 425, { v: 0.55 });
  k.air(air, 425, 26, { v: 0.62, tone: [[0, 500], [0.35, 3400], [1, 700]], swell: [[0, 0], [0.3, 1], [1, 0]], pan: [[0, 0.4], [1, -0.3]] });
  k.key(touch, 449, { v: 0.42, pan: -0.1 }); k.key(touch, 454, { v: 0.5, pan: 0.1 });
  k.air(air, 462, 28, { v: 0.72, tone: [[0, 500], [0.4, 3000], [1, 500]], swell: [[0, 0], [0.4, 1], [1, 0]], pan: [[0, 0.8], [1, -0.8]] });
  for (let i = 0; i < 6; i++) k.tap(touch, 474 + i * 2.1 + i * i * 0.18, { v: 0.15 - i * 0.012, notes: [[1500, 1, 0.006], [3100, 0.5, 0.004]], tone: 3600, pan: 0.2 });

  k.click(touch, S.start, { v: 0.7 });
  k.bell(bell, 501, 80, { v: 0.2, long: 0.3 });
  groove(500, { kicksAt: [0, 4, 8, 10, 12, 14], claps: [4, 8, 12] });
  line(500, [[0, 2.4, 37], [3, 0.8, 49], [5, 1, 37], [6, 1.6, 41], [8, 1.5, 39], [10, 1.5, 41], [12, 1.5, 42], [14, 1.7, 43]]);
  k.chord(chord, 500, 49, DB, { v: 0.52, cut: k.path([[0, 5200], [0.2, 1500], [0.8, 4200]]), release: 0.03 });
  hook(500, [[0, 80], [3, 77], [6, 75]]);
  // The clock in a hurry: 64 seconds in 40 frames.
  for (let s = 1, f = 503; s < 60; s += 1 + 0.35 * d()) { const u = s / 64; f = 511 + 41 * u ** (1 / 1.7); k.tap(touch, f, { v: 0.05 + 0.10 * u, notes: [[2400 + 900 * u, 1, 0.004]], tone: 4200, pan: 0.5 * d() - 0.25 }); }
  k.riser(air, 512, 38, { v: 0.2, from: 61, to: 75 });
  k.click(touch, S.wall, { v: 0.6 });
  // The camera changes its mind five times, and the bass climbs a step with each.
  [[550, [58, 63, 67, 70, 75]], [562.5, [56, 60, 63, 68, 72]], [575, [58, 63, 66, 70, 75]], [587.5, [58, 61, 67, 70, 75]]].forEach(([f, notes], i) => {
    k.chord(chord, f, 9.6, notes, { v: 0.72, release: 0.03, cut: (t) => 900 + (3600 + 900 * i) * Math.exp(-t / 0.09) });
    k.pluck(pluck, f, [82, 84, 87, 91][i], { v: 0.38, pan: i % 2 ? 0.4 : -0.4 });
    k.air(air, f - 2, 10, { v: 0.46, tone: [[0, 700], [0.4, 3600], [1, 900]], swell: [[0, 0], [0.3, 1], [1, 0]], pan: i % 2 ? [[0, -0.7], [1, 0.7]] : [[0, 0.7], [1, -0.7]] });
    k.tap(touch, f + 0.6, { v: 0.26, notes: [[420, 1, 0.016], [1100, 0.5, 0.008]], tone: 2600 });
  });

  // ---- Bar 7: one stream becomes a world of them. ----
  k.boom(boom, 600, { v: 0.95, to: 51.9, long: 0.6 });
  k.crash(clap, 600, { v: 0.36, long: 0.9 });
  groove(600, { kicksAt: [0, 4, 8, 11], claps: [4], to: 12, loud: 0.95 });
  line(600, [[0, 2.4, 32], [3, 0.8, 44], [5, 1, 32], [6, 1.6, 36], [8, 2.4, 31], [11, 1.2, 31]]);
  k.bass(bass, 675, 24, 34, { v: 0.6, bite: 0.4 });
  k.chord(chord, 600, 49, [...AB, 75, 79], { v: 0.92, fan: 1.15, cut: k.path([[0, 8200], [0.25, 3800], [0.8, 5200]]), release: 0.04 });
  k.chord(chord, 650, 48, [...EBG, 74, 77], { v: 0.86, fan: 1.15, cut: k.path([[0, 7000], [0.3, 2600], [0.79, 900]]), release: 0.05 });
  hook(600, [[0, 92], [3, 87], [6, 84], [8, 82], [11, 79]], 0.34);
  // The cards turn over in waves.
  [[604, 26, 0.9], [625, 15, 1], [650, 13, 1.1]].forEach(([f, over, v]) => { for (let i = 0; i < 26; i++) { const u = i / 26; k.tap(touch, f + over * u ** 1.2, { v: 0.09 * v * (1 - 0.5 * u), notes: [[1300 + 2300 * d(), 1, 0.006]], tone: 3400, pan: (d() < 0.5 ? -1 : 1) * u * 0.95 }); } });
  k.air(air, 660, 41, { v: 1, tone: [[0, 260], [0.75, 3400], [1, 6000]], swell: [[0, 0], [0.93, 1, (u) => u ** 2.1], [1, 0]], pan: [[0, 0.5], [0.5, -0.4], [1, 0]] });
  k.riser(air, 662, 37.5, { v: 0.42, from: 46, to: 72 });
  for (let i = 0; i < 12; i++) k.clap(clap, 675 + i * 2.083, { v: 0.12 + 0.032 * i, long: 0.03, body: 0.3 });

  // ---- Bar 8: five modes, five shutters, and the sound changes with each. ----
  [[700, 29, [...FM, 72], 0], [725, 37, [...DB, 72, 77], 1], [750, 32, [...AB, 72], 2], [775, 36, C7, 3], [787.5, 36, C7, 4]].forEach(([f, low, notes, i]) => {
    hit(f, { v: 0.98, long: 0.14 });
    k.shutter(touch, f, { v: 0.62 });
    k.bass(bass, f, i < 3 ? 15 : 10, low, { v: 0.78, bite: 1.1 });
    if (i === 0) k.chord(chord, f, 21, notes, { v: 0.78, release: 0.05, cut: (t) => 1500 + 5000 * Math.exp(-t / 0.10) });
    if (i === 1) k.chord(chord, f, 23, notes, { v: 0.86, fan: 1.9, attack: 0.03, release: 0.08, cut: k.path([[0, 700], [0.14, 3600], [0.4, 1800]]) });
    if (i === 2) k.chord(chord, f, 21, notes, { v: 0.8, release: 0.03, cut: () => 9500, thin: 300 });
    if (i === 3) k.chord(chord, f, 7, notes, { v: 0.86, release: 0.02, cut: (t) => 700 + 3200 * Math.exp(-t / 0.07) });
    if (i === 4) k.chord(chord, f, 10, notes, { v: 0.86, fan: 0.4, release: 0.02, cut: () => 2600 });
  });
  [0, 1, 2].forEach((i) => k.bell(bell, 725 + i * 2.6, [77, 84, 87][i], { v: 0.18, long: 0.5, pan: [-0.6, 0.6, 0][i], soft: 0.012 })); // lights swim up out of focus
  for (const f of [750, 751.6]) k.tap(touch, f, { v: 0.2, notes: [[7400, 0.6, 0.01], [120, 0.8, 0.01]], tone: 6800, scrape: 1, fade: 0.006 }); // the flash catches
  k.crash(clap, 752.5, { v: 0.2, long: 0.22, tone: 5200, attack: 0.004 });
  k.tap(touch, 775, { v: 0.62, notes: [[84, 1, 0.07], [196, 0.6, 0.03]], tone: 900, scrape: 0.8, fade: 0.008, len: 0.4 }); // the spotlight comes on
  for (let i = 0; i < 12; i++) if (i % 4) k.hat(hats, st(700, i), { v: i % 2 ? 0.06 : 0.14, long: 0.024, pan: i % 2 ? 0.3 : -0.12 });
  k.air(air, 786, 14.4, { v: 1.1, tone: [[0, 300], [0.8, 2600], [1, 500]], swell: [[0, 0], [0.8, 1, (u) => u ** 1.8], [1, 0.1]] });

  // ---- Bar 9: along a vein, on the pulse. ----
  k.boom(boom, 800, { v: 0.9, from: 110, long: 0.5 });
  for (const f of [800, 825]) { hit(f, { v: 0.95, click: 0.12, long: 0.13 }); hit(f + 9.5, { v: 0.62, click: 0.08, tune: 58, long: 0.08, push: 0.6 }); }
  for (let i = 0; i < 8; i++) if (i % 4) k.bass(bass, st(800, i), 4.2, i % 4 === 2 ? 41 : 29, { v: 0.62, bite: 0.35 + 0.1 * i });
  k.chord(chord, 800, 49, [...FM, 72], { v: 0.75, attack: 0.02, release: 0.03, q: 1.2, cut: k.path([[0, 420], [0.4, 700], [0.62, 1100], [0.82, 6200]]) });
  k.air(air, 799, 52, { v: 0.8, tone: [[0, 420], [0.3, 900], [0.6, 700], [1, 3200]], swell: [[0, 0.2], [0.12, 1], [0.75, 0.75], [1, 0]], pan: [[0, 0], [0.25, 0.55], [0.5, -0.55], [0.75, 0.35], [1, 0]], q: 1.1, body: 0.8 });
  // One pearl, four pearls.
  [0, 1, 2, 3].forEach((i) => k.drip(water, 838 + i * 1.6, [440, 554, 659, 784][i], { v: 0.36, long: 0.05, rise: 0.8, pan: [-0.7, -0.25, 0.25, 0.7][i] }));
  k.riser(air, 838, 11.6, { v: 0.2, from: 65, to: 89 });
  hit(850, { v: 0.95 }); k.boom(boom, 850, { v: 0.5, to: 69.3, long: 0.25 }); k.clap(clap, 850, { v: 0.7 });
  k.chord(chord, 850, 37, [...DB, 72], { v: 0.6, cut: k.path([[0, 5200], [0.2, 1700], [0.62, 4400]]), release: 0.05 });
  [77, 80, 84, 87].forEach((m, i) => {
    const f = S.places + i * HOP;
    k.bell(bell, f, m, { v: 0.36, long: 0.42, pan: 0.5 - 0.1 * i });
    k.pluck(pluck, f, m - 12, { v: 0.3, pan: -0.3 });
    k.bass(bass, f, 6, 37, { v: 0.72, bite: 0.8 + 0.3 * i });
    k.air(air, f - 1, 10, { v: 0.46, tone: [[0, 900], [0.5, 3400], [1, 1400]], swell: [[0, 0], [0.25, 1], [1, 0]], pan: [[0, -0.9], [1, 0.9]] });
    if (i) hit(f, { v: 0.72, long: 0.09, push: 0.7 });
  });
  for (let i = 8; i < 14; i++) k.hat(hats, st(800, i), { v: i % 2 ? 0.06 : 0.13, long: 0.024, pan: i % 2 ? 0.3 : -0.12 });
  k.air(air, 882, 18, { v: 0.95, tone: [[0, 500], [1, 7500]], swell: [[0, 0], [0.96, 1, (u) => u ** 2.2], [1, 0]] });

  // ---- Bar 10: three keys. Lights out. ----
  [0, 1, 2].forEach((i) => {
    const f = S.keys + i * HOP;
    hit(f, { v: 0.98, long: 0.1 });
    k.key(touch, f, { v: 0.95, size: 1, pan: [-0.45, 0, 0.45][i] });
    k.clap(clap, f, { v: 0.42, body: 0.3 });
    k.bass(bass, f, i < 2 ? 5.4 : 8.4, 36, { v: 0.8, bite: 1.2 + 0.3 * i });
    k.chord(chord, f, i < 2 ? 4.6 : 8.4, [...C7, 72, 76], { v: 0.85, release: i < 2 ? 0.03 : 0.3, cut: (t) => 1500 + (3000 + 1500 * i) * Math.exp(-t / 0.07) });
    k.drip(water, f, 300 * 1.2 ** i, { v: 0.3, long: 0.04, rise: 0.8 });
  });
  k.tap(alone, S.quiet, { v: 0.34, notes: [[1900, 0.5, 0.005], [330, 0.8, 0.012]], tone: 2600 }); // the switch
  k.drip(alone, 930, 392, { v: 0.14, long: 0.06, rise: 0.6, tick: 0.05 });
  k.beat(alone, 950, { v: 0.95, knock: 0.45 });
  // It breathes in.
  k.air(alone, 974, 24.4, { v: 0.62, tone: [[0, 380], [0.6, 1500], [1, 5200]], swell: [[0, 0], [1, 1, (u) => u ** 2.6]], q: 1.3, body: 0.1 });
  k.chord(alone, 974, 24.2, [49, 56, 61, 65, 68, 75], { v: 0.55, attack: 0.001, release: 0.004, cut: k.path([[0, 260], [0.4, 5600, (u) => u ** 2.4]]), level: k.path([[0, 0], [0.402, 1, (u) => u ** 2.6]]) });

  // ---- Bars 11 and 12: open. ----
  hit(S.open, { v: 1, long: 0.22, push: 1.1 });
  k.boom(boom, S.open, { v: 1, from: 160, to: 34.65, long: 0.5 }); k.boom(boom, S.open, { v: 0.55, from: 160, to: 69.3, long: 0.32 });
  k.crash(clap, S.open, { v: 0.5, long: 1.0 }); k.clap(clap, S.open, { v: 0.6 });
  k.splash(water, S.open, { v: 0.36, count: 24 });
  k.chord(chord, S.open, 24, [...DB, 73, 77, 80], { v: 1.05, fan: 1.2, cut: k.path([[0, 9500], [0.4, 4200]]), release: 0.02 });
  k.bass(bass, S.open, 10, 37, { v: 0.8, bite: 1.4 }); k.bass(bass, st(1000, 2), 5, 49, { v: 0.6 });
  hit(1025, { v: 0.95 }); k.clap(clap, 1025, { v: 0.8 }); k.crash(clap, 1025, { v: 0.3, long: 0.5 });
  k.chord(chord, 1025, 24, [...EB, 75, 79, 82], { v: 1.05, fan: 1.2, cut: k.path([[0, 9500], [0.4, 4600]]), release: 0.02 });
  k.bass(bass, 1025, 10, 39, { v: 0.8, bite: 1.4 }); k.bass(bass, st(1000, 6), 5, 51, { v: 0.6 });
  // SOURCE turns over from left to right.
  for (let i = 0; i < 30; i++) { const u = i / 30; k.tap(touch, 1025 + 11 * u, { v: 0.16, notes: [[1600 + 2200 * d(), 1, 0.005]], tone: 3800, pan: -0.9 + 1.8 * u }); }
  hook(1000, [[0, 89], [2, 87], [3, 84], [4, 91], [6, 87], [7, 82]], 0.36);
  for (let i = 0; i < 8; i++) k.hat(hats, st(1000, i), { v: [0.09, 0.05, 0.17, 0.07][i % 4], long: i === 6 ? 0.1 : 0.024, pan: i % 2 ? 0.34 : -0.14 });
  // Every line of it goes round, and in.
  k.chord(chord, 1050, 24.6, [55, 58, 63, 67, 70, 75, 79], { v: 0.95, fan: 1.25, thin: 240, cut: k.path([[0, 2200], [0.41, 6000]]), level: k.path([[0, 0.7], [0.41, 0.9]]), release: 0.012 });
  k.chord(chord, 1075, 11.4, [55, 58, 62, 65, 72, 74, 77], { v: 0.95, fan: 1.3, thin: 260, cut: k.path([[0, 6000], [0.19, 9800]]), level: k.path([[0, 0.9], [0.19, 1.05]]), release: 0.012 });
  hit(1050, { v: 0.9 }); k.clap(clap, 1050, { v: 0.6 });
  k.bass(bass, 1050, 22, 31, { v: 0.72, bite: 0.6 }); k.bass(bass, 1075, 10.4, 36, { v: 0.72, bite: 1 });
  for (let f = 1056.25, i = 0; f < 1085; i++) { const u = (f - 1056) / 30; hit(f, { v: 0.35 + 0.4 * u, long: 0.05, push: 0.35 }); k.clap(clap, f, { v: 0.16 + 0.4 * u, long: 0.035, body: 0.35 }); f += f < 1068.7 ? 6.25 : f < 1078 ? 3.125 : 2.083; }
  k.air(air, 1045, 42.2, { v: 1.05, tone: [[0, 300], [0.6, 2000], [1, 8200]], swell: [[0, 0], [0.98, 1, (u) => u ** 1.8], [1, 0]], pan: [[0, -0.8], [0.3, 0.8], [0.52, -0.8], [0.68, 0.8], [0.8, -0.7], [0.89, 0.6], [1, 0]], q: 0.9 });
  k.riser(air, 1048, 39, { v: 0.44, from: 51, to: 77 });
  for (let i = 0; i < 90; i++) { const u = (i / 90) ** 0.62, f = 1045 + 41 * u; k.tap(touch, f, { v: 0.05 + 0.09 * u, notes: [[1100 + 2900 * d() * u + 400 * u, 1, 0.004]], tone: 3600, pan: 0.9 * Math.sin(u * u * 26) }); }

  // Home. The mark, in F major at last.
  const end = 1087.5;
  hit(end, { v: 1, long: 0.24, push: 0.9 });
  k.boom(boom, end, { v: 1, from: 140, long: 0.8 });
  k.crash(clap, end, { v: 0.42, long: 1.1 });
  k.clap(clap, end, { v: 0.5 });
  k.drip(water, end + 0.5, 523, { v: 0.42, long: 0.07, rise: 0.9 });
  k.chord(chord, end, 60, [41, ...HOME, 77, 81], { v: 1.1, fan: 1.1, thin: 90, release: 0.42, cut: k.path([[0, 9000], [0.35, 3400], [1.2, 1300], [1.9, 700]]), level: k.path([[0, 1], [0.5, 0.72], [1, 0.5]]) });
  k.bass(bass, end, 48, 29, { v: 0.62, bite: 1.2 });
  // BloodCast comes out of the mark a letter at a time.
  [65, 69, 72, 74, 77, 81, 84, 86, 89].forEach((m, i) => k.pluck(pluck, 1094.5 + i * 1.05, m, { v: 0.2 + 0.012 * i, long: 0.2, pan: -0.5 + i * 0.12 }));
  k.air(air, 1106, 16, { v: 0.2, tone: [[0, 2000], [1, 5200]], swell: [[0, 0], [0.3, 1], [1, 0]], pan: [[0, -0.4], [1, 0.5]] });
  for (let i = 0; i < 36; i += 1 + Math.round(d() * 1.4)) k.key(touch, 1116 + i * 0.62, { v: 0.10 + 0.05 * d(), pan: -0.35 + 0.02 * i });
  k.beat(heart, 1150, { v: 0.72 });
  k.bell(bell, 1150, 84, { v: 0.3, long: 0.4, pan: -0.15 });
  k.bell(bell, 1159.5, 89, { v: 0.34, long: 0.75, pan: 0.15 });

  return finish(mix, kicks, n);
}

/** The mixing desk: the kick makes room for itself, and the rooms are shared. */
function finish(mix, kicks, n) {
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
  const dry = new Bus(n), alone = new Bus(n);
  for (const [name, o] of Object.entries(DESK)) {
    const b = mix[name];
    if (o.duck) b.ride((i) => 1 - o.duck * push[i]);
    const g = db(o.gain);
    (o.alone ? alone : dry).add(b, g);
    if (o.alone) { sends.still.add(b, g * db(o.hall)); continue; }
    for (const s of ['room', 'hall', 'echo']) if (o[s]) sends[s].add(b, g * db(o[s]));
  }
  const ping = echo(sends.echo, (3 / 4) * (25 / 60));
  sends.hall.add(ping, db(-14));
  const small = reverb(filter(sends.room, 'hp', 180), { seconds: 0.45, pre: 0.002, early: 0.5, top: 0.5, seed: 3 });
  const hall = reverb(filter(sends.hall, 'hp', 210), { seconds: 2.3, pre: 0.018, early: 0.18, top: 0.32, seed: 9 });
  const still = reverb(filter(sends.still, 'hp', 120), { seconds: 2.0, pre: 0.02, early: 0.2, top: 0.3, seed: 21 });
  const all = dry.add(ping).add(small, 3.2).add(hall, 3.2);
  // At the third key the stream goes private, and so does the sound.
  const from = T(S.quiet), back = T(S.open) - 0.002 * SR;
  all.ride((i) => (i < from ? 1 : i < back ? Math.max(0, 1 - (i - from) / (0.05 * SR)) ** 2 : Math.min(1, (i - back) / (0.002 * SR))));
  still.ride((i) => (i < back ? 1 : Math.max(0, 1 - (i - back) / (0.02 * SR))));
  mono(all);
  const hand = k.path(FADER);
  const dips = HUSH.map(([a, b, much]) => [T(a), T(b), db(much)]);
  const quick = 0.0025 * SR;
  all.ride((i) => {
    let g = db(hand((i * 60) / SR));
    for (const [a, b, low] of dips) if (i > a - quick && i < b) g *= low + (1 - low) * Math.max(i < a ? (a - i) / quick : 0, i > b - quick ? 1 - (b - i) / quick : 0);
    return g;
  });
  all.add(alone).add(still, 3.2);
  return { all, mix };
}

/** Stage Mono is black and white. So is this: one channel, and no top or bottom. */
function mono(bus) {
  const a = T(787.5), b = T(799);
  const one = new Bus(bus.n);
  for (let i = Math.round(a - 0.02 * SR); i < b + 0.02 * SR; i++) one.l[i] = one.r[i] = (bus.l[i] + bus.r[i]) / 2;
  filter(filter(one, 'hp', 320, 0.8, 2), 'lp', 3000, 0.9, 2);
  const w = 0.002 * SR;
  const k2 = (i) => Math.min(1, Math.max(0, Math.min((i - a) / w, (b - i) / w)));
  for (let i = Math.round(a); i < b; i++) { const m = k2(i); bus.l[i] = bus.l[i] * (1 - m) + one.l[i] * 1.5 * m; bus.r[i] = bus.r[i] * (1 - m) + one.r[i] * 1.5 * m; }
}

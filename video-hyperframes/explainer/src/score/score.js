// The score of the explainer, on the film's own frames: 36 to a beat, 144 to a bar. It is music to talk over, so it stays low, and
// what happens on the screen plays it.
//
// The tune is the one from "All the way in", in the major key that film ended in: A, D, E, F sharp. The first time, the click is the
// fourth note. The second time the pen plays it, an anchor a note, and draws the drop with it. Then the pointer rests for two and
// a half seconds, and so does the band. When viewers hear nothing, nothing is what there is. Four destinations are four players, and
// when one of them drops, one of these does too. The last time, the fourth note is the webcam, landing in the logo.
import { FRAMES, HIT, LIVE, UI, on } from '../timing.js';
import { CLICKS, DRAG, TYPED, pointer } from '../pointer.js';
import { stream } from '../stream.js';
import { passes } from '../moment.js';
import { BEAT, finish, song } from './desk.js';
import { dice } from './dsp.js';
import * as k from './kit.js';

// What is touched or moves in the picture has its own faders: it stays up while somebody talks.
const PICTURE = {
  touch: { gain: -4, room: -15, hall: -27 },
  water: { gain: -5, room: -20, hall: -13 },
};
const WIND = { air: { gain: -12, hall: -17 } };
const BAND = {
  kick: { gain: -9, room: -32 },
  boom: { gain: -12, hall: -26 },
  clap: { gain: -8, room: -14, hall: -21 },
  hats: { gain: -5, room: -24, duck: 0.2 },
  low: { gain: -6, room: -17, duck: 0.35 },
  bass: { gain: -10, duck: 0.8 },
  chord: { gain: -8, duck: 0.6, hall: -12 },
  keys: { gain: -4, duck: 0.3, room: -18, hall: -12 },
  pluck: { gain: -6, duck: 0.2, echo: -9, hall: -14 },
  bell: { gain: -8, echo: -15, hall: -9 },
};
export const DESK = { ...BAND, ...PICTURE, ...WIND };

/** Bass note and voicing, bottom up. They share as many notes as they can. */
const D = [38, [54, 57, 61, 64, 69]];
const BM = [35, [54, 57, 62, 66, 73]];
const G = [31, [55, 59, 62, 66, 69]];
const A = [33, [55, 57, 61, 64, 71]];
const SUS = [33, [55, 57, 62, 64, 69]];
const HOME = [57, 62, 66, 69, 74, 76, 78];
const TUNE = [69, 74, 76, 78];

export function compose() {
  const band = song(DESK, { swing: 0.03 });
  const { mix, hit, st, into } = band;
  const { boom, clap, hats, low, bass, chord, keys, pluck, bell, touch, water, air } = mix;
  const d = dice(21);
  const play = (f, frames, [, notes], { v = 0.13, strum = 0.6, hard = 0.35, ...o } = {}) => notes.forEach((m, i) => k.ep(keys, f + i * strum, frames, m, { v, hard, pan: -0.35 + (0.7 * i) / notes.length, ...o }));
  const pad = (f, frames, [, notes], { v = 0.3, cut = [[0, 700], [1, 1300], [2.4, 800]], attack = 0.25, release = 0.2 } = {}) => k.chord(chord, f, frames, notes, { v, attack, release, thin: 190, cut: k.path(cut) });
  const wind = (f, frames, { v = 0.5, from = 420, to = 2600, end = 700, pan = [0, 0], peak = 0.6 } = {}) => k.air(air, f, frames, { v, tone: [[0, from], [peak, to], [1, end]], swell: [[0, 0], [peak, 1, (u) => u * u], [1, 0]], pan: [[0, pan[0]], [1, pan[1]]] });
  /** Something that comes out of nothing: a small, round note that bends up. */
  const pop = (f, note, { v = 0.3, pan = 0 } = {}) => { k.pluck(pluck, f, note, { v, long: 0.14, pan }); k.tap(touch, f, { v: v * 0.6, notes: [[900, 1, 0.012], [1500, 0.5, 0.006]], tone: 2600, pan }); };
  const side = (f) => (pointer(f)[0] / 960 - 1) * 0.45;

  // ---- What the pointer and the keys do ----
  for (const [f, what] of CLICKS) k.click(touch, f, { v: { start: 0.95, dock: 0.75, name: 0.8, tab: 0.5, anchor: 0.55, red: 0.7, record: 0.8 }[what] ?? 0.6, up: what === 'grab' ? 0 : 4.2, pan: side(f) });
  k.tap(touch, DRAG[1], { v: 0.32, notes: [[2900, 0.7, 0.005], [4600, 0.45, 0.003]], tone: 4600, pan: side(DRAG[1]) });
  const type = (list, v, size = 0) => list.forEach((f, i) => { if (i % 1 === 0) k.key(touch, f, { v: v * (0.8 + 0.4 * d()), size, pan: 0.25 * d() - 0.12 }); });
  type(TYPED.clone.slice(0, -1), 0.24); type(TYPED.bundle, 0.2); type(TYPED.run, 0.2);
  for (const f of [UI.paste, TYPED.clone.at(-1)]) { k.key(touch, f - 5, { v: 0.2 }); k.key(touch, f, { v: 0.32, size: 0.3 }); }
  for (const f of [4352, 4478, 4560]) k.key(touch, f, { v: 0.42, size: 0.8, pan: 0.15 });
  type(TYPED.name, 0.34, 0.15); type(TYPED.line, 0.2);
  // The camera goes in, along, and out: that is what these three winds are, all the way through the film.
  for (const [f, what, to] of stream.events) {
    if (f > 5200 || (f >= HIT.hide && f < HIT.show)) continue;
    if (what === 'in') wind(f, 26, { v: 0.62, from: 380, to: 3000, end: 1500, peak: 0.45 });
    if (what === 'pan') wind(f, 30, { v: 0.36, from: 500, to: 1500, end: 420, peak: 0.35, pan: [-0.3 * Math.sign(to[0] - 0.44), 0.3 * Math.sign(to[0] - 0.44)] });
    if (what === 'out') wind(f, 34, { v: 0.5, from: 2300, to: 1200, end: 300, peak: 0.3 });
    if (what === 'webcam') { wind(f, 30, { v: 0.6, from: 500, to: 2200, end: 700, peak: 0.4, pan: [0.8, -0.8] }); k.tap(touch, f + 26, { v: 0.2, notes: [[420, 1, 0.02], [900, 0.4, 0.01]], tone: 1700, pan: -0.6 }); }
  }

  // ---- The first click ----
  pad(-6, 330, D, { v: 0.26, attack: 0.2, cut: [[0, 420], [1.1, 900], [1.5, 1700], [5.4, 600]] });
  [[0, 69], [27, 74], [54, 76]].forEach(([f, m], i) => { k.ep(keys, f, 30, m, { v: 0.2, hard: 0.4, pan: -0.2 + 0.2 * i }); k.pluck(pluck, f, m, { v: 0.16, long: 0.2 }); });
  k.ep(keys, UI.dock, 80, 78, { v: 0.26, hard: 0.55 }); k.pluck(pluck, UI.dock, 78, { v: 0.34, long: 0.35 }); k.bell(bell, UI.dock, 90, { v: 0.12, long: 0.7 });
  k.boom(boom, UI.dock, { v: 0.75, from: 120, to: 36.7, long: 0.5 });
  k.upright(low, UI.dock, 38, { v: 0.5, long: 0.8 });
  play(108, 60, G, { v: 0.1 }); k.upright(low, 108, 43, { v: 0.4, long: 0.8 });
  wind(138, 36, { v: 0.6, from: 1800, to: 900, end: 400, peak: 0.4, pan: [-0.2, 0.5] });
  play(180, 50, A, { v: 0.1 }); k.upright(low, 180, 45, { v: 0.38 });
  wind(202, 28, { v: 0.5, from: 400, to: 1800, end: 700, peak: 0.6, pan: [-0.8, -0.3] }); k.tap(touch, 226, { v: 0.26, notes: [[330, 1, 0.022], [760, 0.5, 0.01]], tone: 1700, pan: -0.45 });
  k.bell(bell, 236, 85, { v: 0.12, long: 0.35, pan: -0.4 });
  play(252, 44, BM, { v: 0.1 }); k.upright(low, 252, 47, { v: 0.38 });
  wind(288, 36, { v: 0.6, from: 500, to: 2600, end: 600, peak: 0.75, pan: [0.5, 0] });
  // The window springs out of the Dock.
  pop(HIT.open, 74, { v: 0.36 }); k.pluck(pluck, HIT.open + 5, 81, { v: 0.22, long: 0.2, pan: 0.2 }); k.boom(boom, HIT.open, { v: 0.4, from: 110, to: 49, long: 0.18 });

  // ---- Up to going live: keys, a double bass, and now and then a finger snap ----
  const quiet = (bar, c, { snaps = false, walk = null, arp = true } = {}) => {
    play(bar, 50, c, { v: 0.12 }); play(st(bar, 10), 14, c, { v: 0.075, strum: 0.2 });
    k.upright(low, bar, c[0] + 12, { v: 0.5, long: 0.55 }); k.upright(low, st(bar, 7), c[0] + 12, { v: 0.26, long: 0.25 }); k.upright(low, st(bar, 10), c[0] + 19, { v: 0.36, long: 0.35 });
    if (walk) k.upright(low, st(bar, 14), walk, { v: 0.34, long: 0.2 });
    if (arp) [0, 3, 6, 8, 11, 14].forEach((i, j) => k.pluck(pluck, st(bar, i), c[1][[1, 3, 4, 2, 4, 3][j]] + 12, { v: 0.075 + 0.02 * (j % 2), long: 0.1, pan: j % 2 ? 0.5 : -0.5 }));
    if (snaps) { [4, 12].forEach((i) => k.snap(clap, st(bar, i), { v: 0.34, pan: 0.15 })); for (let i = 0; i < 16; i += 2) k.hat(hats, st(bar, i), { v: i % 4 ? 0.075 : 0.035, long: 0.018, pan: i % 4 ? 0.4 : -0.3, tone: 8400 }); }
  };
  quiet(396, D, { walk: 49 }); quiet(540, BM, { walk: 45 }); quiet(684, G, { walk: 44 });
  // One, two, three, on the desktop: the first three notes.
  [0, 9, 18].forEach((o, i) => pop(785 + o, TUNE[i], { v: 0.26, pan: -0.3 + 0.3 * i }));
  quiet(828, A, { snaps: true, walk: 40 }); quiet(972, D, { snaps: true, walk: 37 }); quiet(1116, BM, { snaps: true, walk: 45 }); quiet(1260, G, { snaps: true, walk: 44 });
  quiet(1404, A, { snaps: true, walk: 47 }); quiet(1548, BM, { snaps: true, walk: 45 }); quiet(1692, G, { snaps: true, walk: 44 });
  [[828, 69], [1130, 74], [1822, 76]].forEach(([f, m]) => { k.bell(bell, f, m + 12, { v: 0.16, long: 0.4 }); k.pluck(pluck, f, m, { v: 0.26, long: 0.2 }); });
  k.tap(touch, HIT.browser, { v: 0.24, notes: [[520, 1, 0.016], [1040, 0.5, 0.008]], tone: 2300, pan: -0.5 }); wind(HIT.browser - 4, 22, { v: 0.4, pan: [0, -0.5] });
  // Twenty dots of a key go into the lock, and it shuts.
  for (let i = 0; i < 20; i++) k.tap(touch, UI.save + 28 + i * 1.6, { v: 0.05 + 0.004 * i, notes: [[1700 + 70 * i, 1, 0.008]], tone: 3400, pan: 0.2 + 0.02 * i });
  k.tap(touch, 1777, { v: 0.6, notes: [[1210, 1, 0.018], [2540, 0.7, 0.011], [310, 0.8, 0.028], [4100, 0.4, 0.005]], tone: 3000, scrape: 0.9, fade: 0.004, len: 0.2, pan: 0.45 });
  k.tap(touch, 1780.5, { v: 0.3, notes: [[1650, 1, 0.01], [3300, 0.5, 0.006]], tone: 3800, pan: 0.45 }); k.bell(bell, 1784, 88, { v: 0.12, long: 0.35, pan: 0.45 });
  quiet(1836, SUS, { snaps: false, arp: false });
  for (let i = 0; i < 12; i++) k.hat(hats, 1836 + 9 * i, { v: 0.02 + 0.006 * i, long: 0.018, pan: i % 2 ? 0.35 : -0.35, tone: 8400 });

  // ---- Live ----
  k.chord(chord, HIT.start, BEAT - 3, [45, ...SUS[1], 74], { v: 0.6, attack: 0.02, release: 0.02, cut: k.path([[0, 500], [0.55, 6500]]) });
  into(LIVE, 1, { v: 1.1, notes: [57, 69] });
  k.boom(boom, LIVE, { v: 1, from: 145, to: 36.7, long: 0.55 }); k.crash(clap, LIVE, { v: 0.4, long: 0.9 });
  k.chord(chord, LIVE, 60, [50, ...D[1], 74, 78], { v: 0.75, release: 0.3, cut: k.path([[0, 8500], [0.35, 2600], [1, 900]]) });
  // The two bells of "One drop": this is live.
  k.bell(bell, LIVE + 9, 81, { v: 0.32, long: 0.32, pan: -0.15 }); k.bell(bell, LIVE + 18, 86, { v: 0.4, long: 0.7, pan: 0.15 });
  for (const s of [-1, 1]) wind(LIVE, 50, { v: 0.6, from: 4200, to: 2600, end: 320, peak: 0.1, pan: [0, s] });

  /** A bar of the groove, as far as frame `to`. Four players: drums, bass, keys, and the plucked one. */
  const groove = (bar, c, { to = 1e6, from = 0, drums = true, bassline = true, keysOn = true, plucks = [], kicks = [0, 7, 10], v = 1 } = {}) => {
    const ok = (f) => f >= from - 0.1 && f < to;
    if (drums) {
      kicks.forEach((i) => { const f = st(bar, i); if (ok(f)) hit(f, { v: (i ? 0.72 : 0.9) * v, long: 0.12, tune: 50 }); });
      [4, 12].forEach((i) => { const f = st(bar, i); if (ok(f)) { k.clap(clap, f, { v: 0.34 * v, long: 0.06, bright: 0.7 }); k.snap(clap, f, { v: 0.36 * v, pan: 0.12 }); } });
      for (let i = 0; i < 16; i++) { const f = st(bar, i); if (ok(f)) k.hat(hats, f, { v: [0.05, 0.035, 0.13, 0.04][i % 4] * (0.85 + 0.3 * d()) * v, long: i % 8 === 6 ? 0.07 : 0.02, pan: i % 2 ? 0.4 : -0.2, tone: 7800 }); }
    }
    const r = c[0] + (c[0] < 33 ? 12 : 0);
    if (bassline) [[0, 2.4, r], [3, 0.8, r + 12], [7, 1.6, r], [10, 2.2, r], [14, 1.5, r + 7]].forEach(([i, n, m]) => { const f = st(bar, i); if (ok(f)) { k.bass(bass, f, Math.min(n * 9, to - f), m, { v: 0.6 * v, bite: 0.35, sub: 0.7 }); k.upright(low, f, m, { v: 0.3 * v, long: 0.3 }); } });
    if (keysOn) [[0, 20, 0.115], [3, 7, 0.08], [6, 20, 0.1], [11, 7, 0.08], [14, 12, 0.095]].forEach(([i, n, g]) => { const f = st(bar, i); if (ok(f)) play(f, Math.min(n, to - f), c, { v: g * v, strum: 0.2, hard: 0.5 }); });
    plucks.forEach(([i, m], j) => { const f = st(bar, i); if (ok(f)) k.pluck(pluck, f, m, { v: 0.2 * v, long: 0.15, pan: j % 2 ? 0.45 : -0.45 }); });
  };
  const answer = [[2, 81], [5, 78], [10, 76], [13, 74]];
  groove(on(1), D, { plucks: [[8, 81], [11, 78], [14, 76]] });
  wind(HIT.swipe[0] - 4, HIT.swipe[1] - HIT.swipe[0] + 8, { v: 0.85, from: 500, to: 2300, end: 500, peak: 0.5, pan: [0.7, -0.7] });
  groove(on(2), BM, { plucks: answer.slice(0, 2) });
  groove(on(3), G);
  // The pen has the tune. Anchor by anchor, and the last one closes the line.
  const ANCHOR = [69, 74, 76, 78, 81];
  [2340, 2412, 2448, 2484, 2520].forEach((f, i) => { k.pluck(pluck, f, ANCHOR[i], { v: 0.36, long: 0.24, pan: [0, 0.2, 0, -0.2, 0][i] }); k.ep(keys, f, 24, ANCHOR[i], { v: 0.15, hard: 0.6 }); });
  k.bell(bell, 2520, 93, { v: 0.16, long: 0.6 });
  groove(on(4), A, { to: 2520 });
  // Rest. For two and a half seconds.
  pad(2520, 146, D, { v: 0.2, attack: 0.3, cut: [[0, 500], [2.4, 1500]] });
  for (let i = 0; i < 5; i++) k.tick(touch, 2520 + i * 36, { v: i ? 0.2 : 0.12, low: i % 2 === 1, pan: 0.1 });
  k.bell(bell, 2670, 86, { v: 0.2, long: 0.5 });
  groove(on(6), BM, { plucks: answer.slice(2) });
  groove(on(7), G, { plucks: [[0, 71], [3, 74]] });
  // Red goes in like something wet.
  k.splash(water, 2916, { v: 0.34, count: 26, over: 30, low: 420, high: 1900 }); for (let i = 0; i < 9; i++) k.drip(water, 2918 + i * 3.4, 330 * 2 ** (i / 6), { v: 0.24 - 0.012 * i, long: 0.05, rise: 0.4, pan: -0.3 + 0.05 * i });
  wind(2968, 38, { v: 0.6, from: 1900, to: 900, end: 400, peak: 0.4, pan: [0, 0.4] });
  groove(on(8), A, { plucks: answer });
  // Three effects, on three words.
  [[HIT.ember, 74], [HIT.side, 78], [HIT.large, 81]].forEach(([f, m], i) => { k.click(touch, f, { v: 0.6, pan: -0.5 }); k.pluck(pluck, f, m, { v: 0.3, long: 0.25, pan: 0.2 }); k.bell(bell, f, m + 12, { v: 0.12, long: 0.4, pan: 0.3 }); if (i < 2) wind(f, 30, { v: 0.5, from: 600, to: 2000, end: 500, peak: 0.3, pan: [0, 0.5] }); });
  pop(3186, 69, { v: 0.2, pan: 0.3 });
  groove(on(9), D); wind(3256, 36, { v: 0.6, from: 600, to: 1900, end: 500, peak: 0.5, pan: [0.4, -0.4] });
  groove(on(10), G, { plucks: answer.slice(0, 2) });
  // Ana has news.
  k.bell(bell, HIT.ping, 88, { v: 0.34, long: 0.3, pan: 0.3 }); k.bell(bell, HIT.ping + 6, 93, { v: 0.38, long: 0.5, pan: 0.3 });
  wind(3388, 20, { v: 0.4, pan: [-0.3, 0.3] });
  groove(on(11), A, { to: HIT.hide });
  [[HIT.control, 0.6], [HIT.option, 0.6], [HIT.hide, 1]].forEach(([f, z], i) => k.key(touch, f, { v: 0.34 + 0.09 * i, size: z, pan: -0.2 + 0.2 * i }));
  // And then there is nothing at all, until HIT.show.

  // ---- Four places ----
  hit(HIT.show, { v: 1, long: 0.16, tune: 52 }); k.boom(boom, HIT.show, { v: 0.8, to: 36.7, long: 0.2 }); k.crash(clap, HIT.show, { v: 0.32, long: 0.2 });
  k.chord(chord, HIT.show, 14, [50, ...D[1], 74, 78], { v: 0.6, release: 0.05, cut: k.path([[0, 7500], [0.2, 1600]]) }); play(HIT.show, 14, D, { v: 0.15, strum: 0.2, hard: 0.6 });
  groove(on(13), D, { from: HIT.show + 9, kicks: [7, 10] });
  wind(HIT.four - 14, 40, { v: 0.7, from: 600, to: 2500, end: 500, peak: 0.45 });
  [62, 69, 74, 78].forEach((m, i) => { k.pluck(pluck, HIT.four + i * 9, m, { v: 0.4, long: 0.26, pan: [-0.6, 0.6, -0.6, 0.6][i] }); k.tap(touch, HIT.four + i * 9, { v: 0.2, notes: [[700 + 160 * i, 1, 0.012]], tone: 2400, pan: [-0.6, 0.6, -0.6, 0.6][i] }); });
  // One of the four is the plucked one. It plays without a pause, so that it is missed.
  const steady = (bar, c, from, to) => { for (let i = 0; i < 16; i += 2) { const f = st(bar, i); if (f >= from && f < to) k.pluck(pluck, f, c[1][[4, 2, 3, 1, 4, 2, 3, 2][i / 2]] + 12, { v: 0.2, long: 0.13, pan: 0.6 }); } };
  groove(on(14), BM); steady(on(14), BM, 3852, HIT.lost);
  k.fault(touch, HIT.lost, { v: 0.4, from: 1300, to: 90, frames: 16, pan: 0.6 });
  groove(on(15), G); steady(on(15), G, HIT.back, 1e6);
  [66, 69, 74, 78, 81].forEach((m, i) => k.pluck(pluck, HIT.back + i * 4.5, m, { v: 0.28, long: 0.18, pan: 0.6 })); k.bell(bell, HIT.back + 20, 93, { v: 0.18, long: 0.4, pan: 0.6 });
  wind(4082, 40, { v: 0.6, from: 500, to: 2300, end: 700, peak: 0.7 });

  // ---- Only a recording, and a terminal ----
  wind(HIT.home[0] - 4, HIT.home[1] - HIT.home[0] + 8, { v: 0.85, from: 500, to: 2300, end: 500, peak: 0.5, pan: [-0.7, 0.7] });
  quiet(on(16), BM, { snaps: true, walk: 45, arp: false });
  k.tap(touch, HIT.tape + 2, { v: 0.4, notes: [[150, 1, 0.03], [610, 0.6, 0.012]], tone: 1500, pan: 0.1 }); k.bell(bell, HIT.tape + 5, 74, { v: 0.16, long: 0.3 });
  pop(4274, 69, { v: 0.26, pan: -0.3 });
  quiet(on(17), G, { snaps: true, walk: 44 }); quiet(on(18), A, { snaps: true, arp: true });
  [[4336, 74], [4420, 76], [4500, 78], [4512, 81]].forEach(([f, m], i) => pop(f, m, { v: 0.22, pan: -0.45 + 0.3 * i }));
  k.bell(bell, 4504, 88, { v: 0.12, long: 0.4 });

  // ---- The film looks back at itself ----
  wind(4570, 36, { v: 0.6, from: 1900, to: 900, end: 400, peak: 0.4, pan: [-0.3, 0.4] });
  pad(4572, 322, SUS, { v: 0.3, attack: 0.4, release: 0.03, cut: [[0, 600], [2.2, 700], [4.6, 1400], [5.35, 4200]] });
  k.bass(bass, 4572, 318, 33, { v: 0.32, bite: 0.1, sub: 0.9, soft: 0.02 });
  // Back over all of it. Every click goes by, and is heard.
  k.air(air, 4604, 40, { v: 0.9, tone: [[0, 700], [0.5, 5200], [1, 900]], swell: [[0, 0], [0.3, 1], [0.8, 0.8], [1, 0]], pan: [[0, 0.7], [1, -0.7]] });
  const was = new Map([[UI.dock, 78], [2340, 69], [2412, 74], [2448, 76], [2484, 78], [2520, 81]]);
  for (const [x, f, back] of passes(CLICKS.map((c) => c[0]))) {
    const pan = -0.7 + (1.4 * f) / FRAMES;
    const slow = (x > 4640 && x < 4698) || (x > 4710 && x < 4846);
    k.tap(touch, x, { v: slow ? 0.42 : 0.17, notes: [[2350, 0.7, 0.006], [3900, 0.5, 0.0035], [620, 0.5, 0.009]], tone: 3600, pan });
    if (slow && !back && was.has(f)) { k.pluck(pluck, x, was.get(f), { v: 0.36, long: 0.24, pan }); k.ep(keys, x, 20, was.get(f), { v: 0.14, hard: 0.5 }); }
  }
  k.air(air, 4694, 20, { v: 0.6, tone: [[0, 1200], [1, 4200]], swell: [[0, 0], [0.6, 1], [1, 0]], pan: [[0, -0.6], [1, 0]] });
  k.air(air, 4844, 24, { v: 0.6, tone: [[0, 1000], [1, 4600]], swell: [[0, 0], [0.7, 1], [1, 0]], pan: [[0, 0], [1, 0.7]] });
  into(4896, 1, { v: 0.8, notes: [57, 69] });

  // ---- The name, and the last piece of the logo ----
  const end = [4896, 4968, 5040, 5112];
  const big = [G, A, BM, D];
  end.slice(0, 3).forEach((f, i) => {
    hit(f, { v: 0.9, long: 0.15, tune: 52 }); hit(f + 45, { v: 0.6, long: 0.1 }); k.clap(clap, f + 36, { v: 0.36, long: 0.06, bright: 0.7 }); k.snap(clap, f + 36, { v: 0.36 });
    for (let j = 0; j < 8; j++) k.hat(hats, f + 9 * j, { v: [0.05, 0.035, 0.13, 0.04][j % 4], long: 0.02, pan: j % 2 ? 0.4 : -0.2, tone: 7800 });
    const [r, notes] = big[i];
    k.bass(bass, f, 60, r + (r < 33 ? 12 : 0), { v: 0.62, bite: 0.4, sub: 0.7 });
    k.chord(chord, f, 70, [notes[0], ...notes.slice(1), TUNE[i] + 12], { v: 0.5, attack: 0.01, release: 0.03, cut: k.path([[0, 4200], [0.4, 1500], [1.1, 2800]]) });
    play(f, 60, big[i], { v: 0.13, strum: 0.4, hard: 0.5 });
    k.pluck(pluck, f, TUNE[i], { v: 0.36, long: 0.3 }); k.bell(bell, f, TUNE[i] + 12, { v: 0.14, long: 0.5 });
  });
  k.boom(boom, 4896, { v: 0.8, to: 49, long: 0.4 }); k.crash(clap, 4896, { v: 0.26, long: 0.7 });
  wind(HIT.lens - 46, 48, { v: 0.9, from: 500, to: 3000, end: 1800, peak: 0.85, pan: [0.7, -0.4] });
  hit(HIT.lens, { v: 1, long: 0.2, tune: 52 }); k.boom(boom, HIT.lens, { v: 1, from: 150, to: 36.7, long: 0.7 }); k.crash(clap, HIT.lens, { v: 0.36, long: 1 });
  k.chord(chord, HIT.lens, 70, [38, 50, ...HOME], { v: 0.72, release: 0.4, cut: k.path([[0, 8000], [0.4, 2400], [1.3, 900]]) });
  HOME.forEach((m, i) => k.ep(keys, HIT.lens + i * 1.2, 130, m, { v: 0.13, hard: 0.35, pan: -0.4 + 0.13 * i, long: 1.6 }));
  k.upright(low, HIT.lens, 38, { v: 0.6, long: 1.1 }); k.drip(water, HIT.lens, 620, { v: 0.5, long: 0.07, rise: 0.6 });
  k.pluck(pluck, HIT.lens, 78, { v: 0.4, long: 0.4 });
  k.bell(bell, HIT.lens + 9, 81, { v: 0.32, long: 0.4, pan: -0.15 }); k.bell(bell, HIT.lens + 18, 86, { v: 0.42, long: 1, pan: 0.15 });
  // The logo blinks.
  k.tap(touch, HIT.blink - 2, { v: 0.16, notes: [[1180, 1, 0.012], [2360, 0.4, 0.006]], tone: 2600, pan: -0.45 }); k.drip(water, HIT.blink + 5, 760, { v: 0.2, long: 0.05, rise: 0.5, pan: -0.45 });

  const gap = { silence: [HIT.hide + 6, HIT.show] };
  const only = (desk) => finish({ ...band, desk }, { ...gap, fader: [[0, 0], [FRAMES - 66, 0], [FRAMES - 4, -26]] }).all;
  return { music: only(BAND), picture: only(PICTURE), wind: only(WIND), mix, desk: DESK };
}


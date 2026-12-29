// The pointer. Its path, its clicks and its keys are written by hand, here. Every zoom and every pan in the film comes out of
// them, by the app's own rules in director.js. Nothing in here draws, so the score can read it too.
import { AT, ANCHORS, COPY, DROP, NAME, RED, TERMINAL, icon, onCast, swatch } from './places.js';
import { brand } from './brand.js';
import { HIT, UI } from './timing.js';
import { clamp, span } from './engine/ease.js';

const START = [1500, 700];
const near = ([x, y], dx, dy) => [x + dx, y + dy];
/** [leaves, arrives, where to, how far it bows]. */
const TRIPS = [
  [-26, 62, near(icon('cast'), 4, 4), -110],
  [160, 196, near(icon('cast'), 58, -58), 12],
  [302, 356, [1392, 752], 70],
  [408, 440, [1424, 640], 16],
  [798, 854, onCast(AT.choose[0] + 6, AT.choose[1] + 3), -60],
  [904, 944, onCast(...AT.card), 30],
  [966, 1000, onCast(...AT.kinds[1]), -26],
  [1022, 1056, onCast(...AT.kinds[2]), 14],
  [1070, 1090, onCast(...AT.kinds[0]), -18],
  [1098, 1118, onCast(...AT.card), 12],
  [1124, 1151, onCast(...AT.add), 24],
  [1178, 1240, onCast(...AT.to[0]), -40],
  [1252, 1276, onCast(...AT.to[1]), 10],
  [1292, 1317, onCast(...AT.to[2]), 10],
  [1338, 1373, onCast(...AT.to[3]), 10],
  [1412, 1440, onCast(...AT.to[1]), -20],
  [1462, 1502, onCast(...AT.find), 24],
  [1520, 1557, near(COPY, 2, 4), -34],
  [1586, 1630, onCast(...AT.key), 40],
  [1664, 1696, onCast(...AT.save), 26],
  [1762, 1836, onCast(...AT.start), 40],
  // Posters: round the drop, anchor by anchor.
  [2232, 2330, ANCHORS[0], -120],
  [2362, 2405, ANCHORS[1], 34],
  [2417, 2443, ANCHORS[2], 26],
  [2453, 2479, ANCHORS[3], 26],
  [2489, 2515, ANCHORS[0], 34],
  [2752, 2804, [1722, 930], 90],
  [2872, 2908, swatch(RED), -14],
  [3096, 3150, [1010, 520], -70],
  [3168, 3204, [760, 700], 60],
  [3204, 3246, [1180, 600], 110],
  [3372, 3412, [1340, 420], 30],
  [3772, 3834, [DROP.x + 26, 660], 50],
  [3880, 3970, [DROP.x + 26 + DROP.moved, 660], -26],
  [4148, 4200, onCast(...AT.record), -50],
  [4236, 4258, icon('terminal'), 12],
  [4276, 4296, [TERMINAL.x + 168, TERMINAL.y + 262], -30],
  [4808, 4886, NAME, -70],
  [4926, 4984, [NAME[0] + 470, NAME[1] + 250], 40],
];
/** Where it is, in pixels of the desktop. */
export function pointer(f) {
  let [x, y] = START;
  for (const [a, b, [tx, ty], bow] of TRIPS) {
    const u = span(f, a, b);
    if (u <= 0) break;
    // A hand sets off faster than it arrives.
    const e = 1 - (1 - u) ** 3 * (1 + 3 * u + 6 * u * u);
    const w = e ** 0.9;
    const [dx, dy] = [tx - x, ty - y];
    const d = Math.hypot(dx, dy) || 1;
    const k = bow * Math.sin(Math.PI * w) * (1 - 0.3 * u);
    x += dx * w - (dy / d) * k;
    y += dy * w + (dx / d) * k;
  }
  return [x, y];
}

/** Every click: the frame, and what it is on. */
export const CLICKS = [
  [UI.dock, 'dock'], [UI.choose, 'button'], [UI.windows, 'tab'], [UI.apps, 'tab'], [UI.displays, 'tab'], [UI.card, 'card'], [UI.add, 'button'],
  [UI.youtube, 'tab'], [UI.twitch, 'tab'], [UI.custom, 'tab'], [UI.again, 'tab'], [UI.find, 'button'], [UI.copy, 'button'], [UI.key, 'field'], [UI.save, 'button'], [HIT.start, 'start'],
  [2340, 'anchor'], [2412, 'anchor'], [2448, 'anchor'], [2484, 'anchor'], [2520, 'anchor'], [2916, 'red'],
  [3852, 'grab'], [HIT.tape, 'record'], [4264, 'dock'], [4300, 'window'], [4896, 'name'],
];
export const PRESSES = CLICKS.map((c) => c[0]);
/** The button stays down here. */
export const DRAG = [3852, 3972];
export const dragged = (f) => (f <= DRAG[0] ? 0 : clamp((pointer(Math.min(f, DRAG[1]))[0] - pointer(DRAG[0])[0]) / DROP.moved));

// ---- Typing ----
const every = (from, n, each) => Array.from({ length: n }, (_, i) => Math.round(from + i * each));
export const TEXT = {
  clone: ['git clone ', 'https://github.com/manish-raana/blood-cast'],
  bundle: 'cd blood-cast && scripts/bundle.sh',
  run: 'open build/BloodCast.app',
};
/** What is typed: the frame of every letter. A single frame is a paste. */
export const TYPED = {
  key: [UI.paste],
  clone: [...every(4308, TEXT.clone[0].length, 2.6), 4342],
  clone_: [4352],
  bundle: every(4410, TEXT.bundle.length, 1.9),
  bundle_: [4478],
  run: every(4520, TEXT.run.length, 1.45),
  run_: [4560],
  name: every(4916, brand.name.length, 5),
  line: every(4990, brand.line.length, 2.75),
  url: [HIT.lens],
};
export const KEYS = Object.values(TYPED).flat().sort((a, b) => a - b);
/** A Mac hides the pointer from the first letter that is typed until it is moved again. */
const LETTERS = [TYPED.clone[0], TYPED.line[0]];
export const typing = (f) => { const from = LETTERS.filter((k) => f >= k).at(-1); return from !== undefined && !TRIPS.some(([a]) => a > from && a <= f) ? clamp((f - from) / 3) : 0; };

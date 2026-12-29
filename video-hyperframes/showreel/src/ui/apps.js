// What the other streams on the globe are showing: a game, a song and a drawing, each a window as large as
// Tea Timer's. All made up for this film.
import * as THREE from 'three';
import { Panel, dropShape } from '../engine/flat.js';
import { LENS } from '../engine/mark.js';
import { hash } from '../engine/ease.js';

export const APP = { w: 1520, h: 948 };

const LEVEL = [
  '................................',
  '....cc.................ccc......',
  '...cccc...............ccccc.....',
  '................................',
  '..............o.o.o.............',
  '................................',
  '.............bbbbbbb............',
  '......o.....................o...',
  '...........................o.o..',
  '.....bbb........D..............b',
  '...................o.....bbbbbbb',
  '.................o...o..........',
  '..o.o...........................',
  '................gggggg..........',
  'gggggggg....gggg######....ggggg.',
  '########gg..##########..gg#####g',
  '##########..##########..########',
  '##########ww##########ww########',
  '##########ww##########ww########',
  '##########ww##########ww########',
];
export function game() {
  const p = new Panel(APP.w, APP.h);
  p.box(0, 0, APP.w, APP.h, { fill: 0x7cc4f2, fill2: 0xd8efff, dir: [0, -1] });
  const u = APP.w / 32;
  p.disc(1180, 300, 150, { fill: 0xfff3c4, a: 0.9 });
  // Hills far away.
  [[200, 860, 360], [640, 900, 300], [1100, 880, 380], [1500, 900, 320]].forEach(([x, y, r], i) => p.disc(x, y, r, { fill: i % 2 ? 0xa5d8b4 : 0x8fcaa6 }));
  const color = { c: [0xffffff], b: [0xc56a4a, 0xb35c3e], g: [0x4fae5b, 0x5bbd66], '#': [0x8a5a44, 0x7e5040, 0x94624a], w: [0x3f8fe0, 0x4a99e8] };
  LEVEL.forEach((row, j) => [...row].forEach((ch, i) => {
    const [x, y] = [i * u, j * u];
    if (color[ch]) p.box(x, y, u + 0.6, u + 0.6, { fill: color[ch][Math.floor(hash(i * 7 + j * 31) * color[ch].length)] });
    if (ch === 'g') p.box(x, y, u + 0.6, u * 0.28, { fill: 0x86dd7c });
    if (ch === 'b') { p.box(x, y, u, 4, { fill: 0xe08a66 }); p.box(x, y + u - 4, u, 4, { fill: 0x8f4630 }); }
    if (ch === 'o') { p.disc(x + u / 2, y + u / 2, u * 0.34, { fill: 0xf6b93b }); p.disc(x + u / 2, y + u / 2, u * 0.2, { fill: 0xffd977 }); }
    if (ch === 'D') { const d = p.put(dropShape(u * 0.9, 0xff3b30), x + u / 2, y - u * 0.3); d.rotation.z = -0.25; p.disc(x + u / 2 + 3, y - u * 0.3, u * 0.9 * LENS, { fill: 0xffffff }); }
  }));
  p.disc(62, 58, 19, { fill: 0xf6b93b });
  p.disc(62, 58, 11, { fill: 0xffd977 });
  p.text('monob', '12', 40, 94, 58, 0xffffff, { n: 5 });
  p.text('monob', '1-3', 40, 1400, 58, 0xffffff, { n: 5 });
  return p;
}

export function song() {
  const p = new Panel(APP.w, APP.h);
  p.box(0, 0, APP.w, APP.h, { fill: 0x17181c });
  p.box(0, 0, APP.w, 74, { fill: 0x22242a });
  p.text('monob', '02:14.06', 30, 48, 37, 0xf5f5f7, { n: 5 });
  p.disc(700, 37, 15, { fill: 0xff5245 });
  p.box(760, 24, 26, 26, { r: 4, fill: 0x8a8d96 });
  p.text('uim', '144 bpm', 26, 850, 37, 0x9a9da6, { n: 5 });
  const rows = 24;
  const h = (APP.h - 74) / rows;
  const black = [1, 3, 6, 8, 10];
  for (let j = 0; j < rows; j++) {
    const dark = black.includes(j % 12);
    p.box(0, 74 + j * h, dark ? 78 : 120, h - 1.5, { fill: dark ? 0x0c0c0e : 0xe8e8ec });
    p.box(120, 74 + j * h, APP.w - 120, h, { fill: dark ? 0x1a1b20 : 0x1f2026 });
  }
  const beat = (APP.w - 120) / 16;
  for (let i = 0; i <= 16; i++) p.box(120 + i * beat, 74, i % 4 ? 1.5 : 3, APP.h - 74, { fill: i % 4 ? 0x2b2d34 : 0x3b3e47 });
  const tune = [[0, 17, 2], [2, 14, 1], [3, 12, 1], [4, 10, 3], [7, 12, 1], [8, 9, 2], [10, 7, 2], [12, 5, 3], [15, 7, 1]];
  tune.forEach(([a, r, n]) => p.box(120 + a * beat + 2, 74 + r * h + 2, n * beat - 5, h - 4, { r: 7, fill: 0xff5245 }));
  for (let i = 0; i < 8; i++) p.box(120 + i * 2 * beat + 2, 74 + [21, 21, 19, 19, 17, 17, 19, 22][i] * h + 2, beat * 1.6, h - 4, { r: 7, fill: 0x4aa3ff });
  for (let i = 0; i < 16; i++) p.box(120 + i * beat + beat / 2, 74 + [2, 4, 2, 1][i % 4] * h + 2, beat * 0.36, h - 4, { r: 7, fill: 0x5fd08a });
  p.box(120 + beat * 6.4, 74, 4, APP.h - 74, { fill: 0xffffff });
  return p;
}

export function drawing() {
  const p = new Panel(APP.w, APP.h);
  p.box(0, 0, APP.w, APP.h, { fill: 0xe9e6df });
  p.box(0, 0, 84, APP.h, { fill: 0xfaf8f4 });
  const view = p.panel(130, 60, 1040, 828);
  const edge = view.box(0, 0, 1040, 828, { r: 6, fill: 0xf7b58b, fill2: 0xf4e1c5, dir: [0, -1] });
  view.clipTo(edge, 1040, 828, 6);
  view.disc(690, 330, 150, { fill: 0xff5a3c });
  view.disc(200, 820, 420, { fill: 0xd97a5b });
  view.disc(860, 900, 460, { fill: 0xb8573f });
  view.disc(480, 1010, 480, { fill: 0x7c3440 });
  view.disc(80, 1040, 380, { fill: 0x552a3c });
  view.disc(980, 1080, 380, { fill: 0x552a3c });
  [[300, 200, 210], [380, 176, 120], [820, 130, 170]].forEach(([x, y, w]) => view.box(x, y, w, 26, { r: 13, fill: 0xfff2e0, a: 0.85 }));
  [0x1d1d1f, 0xff5a3c, 0xf7b58b, 0x7c3440, 0x4f7cac, 0x5fa777].forEach((c, i) => p.disc(42, 90 + i * 62, i === 1 ? 23 : 18, { fill: c }));
  p.box(1216, 60, 264, 828, { r: 14, fill: 0xfaf8f4 });
  p.text('uis', 'Layers', 26, 1240, 100, 0x1d1d1f, { n: 5 });
  ['Clouds', 'Sun', 'Hill 3', 'Hill 2', 'Hill 1', 'Sky'].forEach((s, i) => {
    if (i === 1) p.box(1228, 146 + i * 92, 240, 80, { r: 10, fill: 0xffe1d8 });
    p.box(1240, 156 + i * 92, 84, 60, { r: 6, fill: [0xfff2e0, 0xff5a3c, 0xb8573f, 0xd97a5b, 0x7c3440, 0xf7b58b][i] });
    p.text('uim', s, 24, 1342, 186 + i * 92, 0x3a3a3e, { n: 5 });
  });
  return p;
}

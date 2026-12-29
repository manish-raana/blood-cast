// The app that is being streamed: a drum machine, made up for this film. Four drums, sixteen steps, and nine clicks make a beat.
import * as THREE from 'three';
import { Panel } from '../engine/flat.js';
import { over } from '../engine/stage.js';
import { clamp, smooth, spring } from '../engine/ease.js';
import { BAR, FPS } from '../timing.js';
import { CLICKS } from '../moves.js';

export { CLICKS };

export const APP = { w: 1600, h: 900 };
const C = { page: 0xf6f1e7, ink: 0x1c1a19, dim: 0xa39a8b, off: 0xe3dbcb, off2: 0xd5cbb8, on: 0xff3b30, deep: 0xc62319 };
export const ROWS = ['Kick', 'Clap', 'Hat', 'Bell'];
const STEP = BAR / 16;
/** The middle of a cell, from the top left of the app. Steps are counted from 1. */
export const cell = (row, step) => [336 + (step - 1) * 76 + Math.floor((step - 1) / 4) * 14, 262 + row * 172];

/** Frames since a cell was last heard, or a large number. */
export function heard(x, at, step) {
  if (x < at) return 1e6;
  const due = (step - 1) * STEP;
  const last = Math.floor((x - due) / BAR) * BAR + due;
  return Math.min(x - at, last > at + 6 ? x - last : 1e6);
}

export class Drums extends Panel {
  constructor() {
    super(APP.w, APP.h);
    this.box(0, 0, APP.w, APP.h, { fill: C.page });
    this.text('bold', 'Drums', 58, 60, 84, C.ink, { track: -0.02, n: 8 });
    // Play, and how fast.
    this.disc(376, 84, 34, { fill: C.ink });
    this.box(361, 69, 10, 30, { r: 3, fill: C.page });
    this.box(380, 69, 10, 30, { r: 3, fill: C.page });
    this.text('uis', '120', 40, 434, 84, C.ink, { n: 8 });
    this.text('uim', 'bpm', 26, 520, 87, C.dim, { n: 6 });
    this.dots = [];
    for (let i = 1; i <= 16; i++) this.dots.push(this.disc(cell(0, i)[0], 166, 7, { fill: C.off2 }));
    this.head = this.disc(0, 166, 13, { fill: C.ink });
    this.cells = [];
    this.pads = ROWS.map((name, r) => {
      const y = cell(r, 1)[1];
      const pad = this.panel(60, y - 62, 124, 124);
      pad.box(0, 0, 124, 124, { r: 30, fill: C.ink });
      const p = pad.panel(0, 0, 124, 124);
      if (r === 0) { p.disc(62, 62, 41, { fill: C.page }); p.disc(62, 62, 29, { fill: C.ink }); p.disc(62, 62, 14, { fill: C.on }); }
      if (r === 1) for (const [a, b, k] of [[46, 66, -0.35], [78, 60, 0.35]]) { const m = p.box(a - 19, b - 33, 38, 66, { r: 19, fill: a < 60 ? C.page : C.on, rim: 4, edge: C.ink, edgeA: 1 }); m.rotation.z = -k; }
      if (r === 2) { const a = p.box(20, 38, 84, 17, { r: 8.5, fill: C.page }); a.rotation.z = 0.10; p.box(22, 64, 84, 17, { r: 8.5, fill: C.page }); p.box(59, 22, 7, 82, { r: 3, fill: C.on }); }
      if (r === 3) { p.disc(62, 60, 32, { fill: C.page }); p.box(30, 60, 64, 24, { fill: C.page }); p.box(22, 80, 80, 12, { r: 6, fill: C.page }); p.disc(62, 99, 9, { fill: C.on }); }
      this.text('uis', name, 27, 122, y + 84, C.ink, { align: 0.5, n: 6 });
      for (let i = 1; i <= 16; i++) {
        const [cx] = cell(r, i);
        const click = CLICKS.find((c) => c[1] === r && c[2] === i);
        const k = this.panel(cx - 34, y - 58, 68, 116);
        k.off = k.box(0, 0, 68, 116, { r: 17, fill: Math.floor((i - 1) / 4) % 2 ? C.off2 : C.off });
        if (click) { k.low = k.box(0, 5, 68, 116, { r: 17, fill: C.deep }); k.on = k.box(0, 0, 68, 116, { r: 17, fill: C.on }); this.cells.push({ k, at: click[0], step: i, row: r }); }
      }
      return p;
    });
  }
  /** The state at frame `x`. In a picture that stands still no cell is lit up by the beat: it would stay that way. */
  at(x, still = false) {
    const u = ((((x % BAR) + BAR) % BAR) / STEP);
    const i = Math.floor(u);
    const go = smooth(clamp((u - i) * 3 - 2));
    const [a, b] = [cell(0, i + 1)[0], cell(0, i < 15 ? i + 2 : 1)[0]];
    this.head.position.x = (i < 15 ? a + (b - a) * go : a) - APP.w / 2;
    const loud = [0, 0, 0, 0];
    for (const { k, at, step, row } of this.cells) {
      const t = heard(x, at, step);
      const hit = still ? 0 : Math.exp(-t / 5);
      loud[row] = Math.max(loud[row], hit * Math.cos(t * 0.32));
      const born = x < at ? 0 : spring((x - at) / FPS, 5, 0.42);
      k.on.visible = k.low.visible = x >= at;
      k.on.ink(over(0xffffff, C.on, still ? 0 : 0.85 * Math.exp(-t / 3.4)));
      k.scale.setScalar(x < at ? 1 : 0.8 + 0.2 * born + 0.13 * hit);
      k.renderOrder = 0;
    }
    this.pads.forEach((p, r) => { p.scale.setScalar(1 + 0.16 * loud[r]); });
    return this;
  }
}

// The other windows on this desktop: a browser with a stream key in it, a terminal, and a message nobody else should see.
import * as THREE from 'three';
import { Panel, box, disc, type } from '../engine/flat.js';
import { over } from '../engine/stage.js';
import { clamp, hash, outCubic, smooth, span, spring, step } from '../engine/ease.js';
import { BROWSER, COPY, TERMINAL, icon } from '../places.js';
import { TEXT, TYPED, pointer } from '../pointer.js';
import { FPS, HIT, UI, W, H } from '../timing.js';
import { pressed } from '../press.js';
import { ICONS } from './icons.js';
import { macWindow, spring_ } from './apps.js';

const centre = ([x, y]) => [x - W / 2, H / 2 - y];

/** Where Find My Key leads. A plain page with an address, two fields and a button: nobody's in particular. */
export class Browser extends Panel {
  constructor() {
    super(W, H);
    const { x, y, w, h } = BROWSER;
    const g = this.win = macWindow(this, x, y, w, h, { bar: 50 });
    const b = g.body;
    b.box(88, 10, w - 108, 30, { r: 15, fill: 0xffffff, rim: 1, edge: 0x000000, edgeA: 0.07 });
    b.icon(ICONS.lock, 12, 106, 25, 0x7a746c);
    b.text('uim', 'studio.youtube.com/channel/UC/livestreaming', 14, 120, 25.2, 0x3a3632, { n: 7 });
    b.text('bold', 'Go live', 30, 34, 100, 0x1b1917, { n: 12, track: -0.02 });
    b.text('ui', 'Use these in your streaming software.', 15, 34, 134, 0x77716a, { n: 7 });
    const field = (y, label) => { b.text('uim', label, 13.5, 34, y - 34, 0x4a4642, { n: 7 }); return b.box(34, y - 21, w - 68, 42, { r: 9, fill: 0xf5f2ed, rim: 1, edge: 0x000000, edgeA: 0.09 }); };
    field(202, 'Stream URL');
    b.text('ui', 'rtmps://a.rtmps.youtube.com/live2', 15, 50, 202.2, 0x2a2724, { n: 7 });
    const [cx, cy] = [COPY[0] - x, COPY[1] - y];
    this.field = field(cy + 26, 'Stream key');
    this.key = Array.from({ length: 20 }, (_, i) => b.disc(54 + 10.5 * i, cy + 26, 3.2, { fill: 0x2a2724 }));
    // The button lies in the field, at its end.
    this.copy = b.panel(cx - 41, cy + 26 - 15, 82, 30);
    this.copy.face = this.copy.box(0, 0, 82, 30, { r: 7, fill: 0x1f1d1b });
    this.word = this.copy.text('uis', 'Copy', 14, 41, 15.2, 0xffffff, { align: 0.5, n: 8 });
    this.done = this.copy.text('uis', 'Copied', 14, 41, 15.2, 0xffffff, { align: 0.5, n: 8 });
    b.text('ui', 'Anyone with this key can stream to your channel.', 13.5, 34, cy + 76, 0x77716a, { n: 7 });
  }
  set(t) {
    // The page comes to the front, and later, while nobody looks, it is closed.
    this.visible = t > HIT.browser && t < 2200;
    if (!this.visible) return;
    spring_(this.win, spring((t - HIT.browser) / FPS, 2.6, 0.78), [this.win.home.x, this.win.home.y - 90]);
    this.copy.scale.setScalar(1 - 0.06 * pressed(t, [UI.copy]));
    const k = step(t, UI.copy, UI.copy + 7);
    this.copy.face.ink(over(0x1d8f45, 0x1f1d1b, k));
    this.word.fade(1 - k);
    this.done.fade(k);
  }
}

const LINE = 31;
/** The way to an app that has no download yet. */
export class Terminal extends Panel {
  constructor() {
    super(W, H);
    const { x, y, w, h } = TERMINAL;
    const g = this.win = macWindow(this, x, y, w, h, { bar: 38, fill: 0x17171a, barFill: 0x232327, line: 0x0d0d0f, title: 'blood-cast', ink: 0x98989f, edgeA: 0.18 });
    const S = 18.5;
    const X = 28;
    const at = (i) => 38 + 38 + LINE * i;
    const word = (s, x, i, c) => g.body.text('mono', s, S, x, at(i), c, { n: 7 });
    this.one = word('0', 0, 0, 0).width;
    g.body.children.at(-1).visible = false;
    this.typed = [];
    const line = (i, parts, when) => {
      const prompt = word('$', X, i, 0xff6a5f);
      let k = 0;
      const ls = [];
      for (const [s, c] of parts) for (const ch of s) { if (ch !== ' ') { const m = word(ch, X + this.one * (2 + k), i, c); m.when = when[Math.min(k, when.length - 1)]; ls.push(m); } k++; }
      this.typed.push({ i, prompt, ls, when, n: k });
    };
    line(0, [[TEXT.clone[0], 0xf5f5f7], [TEXT.clone[1], 0x7fc4ff]], TYPED.clone);
    this.said = [[word("Cloning into 'blood-cast'...", X, 1, 0x98989f), 4358], [word('Built build/BloodCast.app (4.6M)', X, 3, 0x30d158), 4504]];
    line(2, [[TEXT.bundle, 0xf5f5f7]], TYPED.bundle);
    line(4, [[TEXT.run, 0xf5f5f7]], TYPED.run);
    this.typed[1].from = 4392;
    this.typed[2].from = 4508;
    this.typed[0].from = 0;
    this.caret = g.body.box(0, 0, this.one, S * 1.18, { fill: 0xf5f5f7, a: 0.85 });
    this.at = at;
    this.X = X;
  }
  set(t) {
    this.visible = t > 4272;
    if (!this.visible) return;
    spring_(this.win, spring((t - 4272) / FPS, 2.6, 0.78), centre(icon('terminal')));
    let on = this.typed[0];
    for (const l of this.typed) { l.prompt.visible = t >= l.from; if (t >= l.from) on = l; for (const m of l.ls) m.visible = t >= m.when; }
    for (const [m, f] of this.said) m.visible = t >= f;
    const n = on.when.filter((f) => t >= f).length;
    const k = n >= on.when.length && on === this.typed[0] ? on.n : n;
    const last = on.when.filter((f) => t >= f).at(-1) ?? on.from;
    const { w, h } = TERMINAL;
    this.caret.position.set(this.X + this.one * (2 + k) + this.one / 2 - w / 2, h / 2 - this.at(on.i), 0);
    this.caret.visible = t - last < 20 || (t - last) % 60 < 34;
  }
}

/** A message from Ana, and what it leads to. */
/** A message, in a panel of 448 by 96. */
export function message(b) {
  b.box(6, 16, 436, 90, { r: 26, blur: 34, fill: 0x2a1a12, a: 0.38 });
  b.box(0, 0, 448, 96, { r: 25, fill: 0xfdfaf7, a: 0.97, rim: 1, edge: 0xffffff, edgeA: 0.9 });
  b.disc(50, 48, 28, { fill: 0xffb36b, fill2: 0xf0637a, dir: [0, -1] });
  b.text('bold', 'A', 27, 50, 48.4, 0xffffff, { align: 0.5, n: 12 });
  b.text('uis', 'Ana', 18.5, 94, 32, 0x1b1917, { n: 9 });
  b.text('ui', 'now', 14.5, 424, 32, 0x8d867e, { align: 1, n: 7 });
  b.text('ui', 'Is Sam watching? I have news…', 18.5, 94, 62, 0x2a2724, { n: 9 });
}
export class Secret extends Panel {
  constructor() {
    super(W, H);
    const b = this.banner = this.panel(W - 472, 50, 448, 96);
    b.home = b.position.x;
    message(b);
    // The invitation.
    const [w, h] = [820, 520];
    const p = this.card = this.panel((W - w) / 2, 270, w, h);
    p.box(12, 34, w - 24, h, { r: 34, blur: 70, fill: 0x3a1a30, a: 0.55 });
    p.plate = p.box(0, 0, w, h, { r: 30, fill: 0xff9d5c, fill2: 0xe8467c, dir: [0.35, -0.95], rim: 1.5, edge: 0xffffff, edgeA: 0.5 });
    const inside = p.panel(0, 0, w, h);
    inside.clipTo(p.plate, w, h, 29);
    this.paper = Array.from({ length: 64 }, (_, i) => {
      const m = inside.box(hash(i) * w, hash(i + 90) * h, 9 + 9 * hash(i + 7), 5 + 4 * hash(i + 8), { r: 1.5, fill: [0xffe27a, 0xffffff, 0x7be0ff, 0xb78cff, 0xffd0dc][i % 5], a: 0.9 });
      m.home = [hash(i) * w - w / 2, hash(i + 90) * h];
      return m;
    });
    inside.text('bold', 'Surprise party', 84, w / 2, 176, 0xffffff, { align: 0.5, n: 18, track: -0.03 });
    inside.text('bold', 'for Sam', 84, w / 2, 268, 0xffffff, { align: 0.5, n: 18, track: -0.03 });
    inside.text('semi', 'Saturday, 7 pm', 34, w / 2, 356, 0xffffff, { align: 0.5, n: 12 });
    inside.box(w / 2 - 150, 402, 300, 58, { r: 29, fill: 0xffffff });
    inside.text('bold', 'Don’t tell Sam!', 27, w / 2, 431, 0xd63a6e, { align: 0.5, n: 12 });
  }
  set(t) {
    this.visible = t > HIT.ping - 2 && t < HIT.show;
    if (!this.visible) return;
    const u = spring((t - HIT.ping) / FPS, 2.5, 0.75) * (1 - smooth(span(t, HIT.photo, HIT.photo + 10)));
    this.banner.visible = u > 0.003;
    this.banner.position.x = this.banner.home + 520 * (1 - u);
    const v = spring((t - HIT.photo) / FPS, 2.5, 0.6);
    this.card.visible = v > 0.01;
    this.card.scale.setScalar(0.3 + 0.7 * v);
    this.card.veil = clamp(v * 2.5);
    this.card.rotation.z = -0.05 * (1 - v) - 0.012;
    this.paper.forEach((m, i) => {
      const s = t * (0.55 + 0.9 * hash(i + 31));
      m.position.set(m.home[0] + 10 * Math.sin(t * 0.05 + i), 260 - ((m.home[1] + s) % 540), 0);
      m.rotation.z = t * 0.05 * (i % 2 ? 1 : -1) + i;
      m.scale.y = Math.cos(t * 0.11 + i * 2);
    });
  }
}
export { THREE, box, disc, type, pointer, outCubic };

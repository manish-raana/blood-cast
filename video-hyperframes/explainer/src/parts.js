// Things the film puts on top of the picture to explain it.
import * as THREE from 'three';
import { Panel, box, disc, icon, photo, shape, type } from './engine/flat.js';
import { Picture } from './kit/picture.js';
import { layout, metrics } from './engine/type.js';
import { over } from './engine/stage.js';
import { clamp, hash, inCubic, inOutCubic, mix, outBack, smooth, span, spring, step } from './engine/ease.js';
import { FPS, FRAMES, H, W } from './timing.js';
import { PRESSES } from './pointer.js';
import { stream } from './stream.js';
import { brand } from './brand.js';
import { ICONS } from './ui/icons.js';
import { message } from './ui/windows.js';

const INK = 0x1b1917;
const at = (m, x, y) => { m.position.set(x - W / 2, H / 2 - y, 0); return m; };

/** A headline over a picture: words that come up as they are said. */
export class Title extends THREE.Group {
  constructor(words, size, x, y, { hot = -1, align = 0.5, face = 'bold' } = {}) {
    super();
    const gap = size * 0.25;
    const wide = words.reduce((s, { w }) => s + layout(face, w, -0.03).width * size, 0) + gap * (words.length - 1);
    let px = -wide * align;
    this.words = words.map(({ w, f }, i) => { const m = type(face, w, size, i === hot ? brand.main : INK, { track: -0.03, n: 14 }); m.home = px; m.f = f; px += m.width + gap; this.add(m); return m; });
    this.low = (metrics(face).cap * size) / 2;
    this.size = size;
    at(this, x, y);
  }
  set(x, out) {
    const gone = inCubic(span(x, out, out + 14));
    this.visible = x > this.words[0].f - 6 && gone < 1;
    if (this.visible) for (const m of this.words) { const u = (x - m.f + 4) / FPS; m.position.set(m.home, -this.low - this.size * 0.75 * (1 - spring(u, 3.2, 0.62)) + 40 * gone, 0); m.fade(clamp(u * 12) * (1 - gone)); }
  }
}

/** Two and a half seconds of rest, round the pointer. */
export class Rest extends THREE.Group {
  constructor() {
    super();
    this.add(disc(72, { hole: 23, fill: 0xffffff }), disc(66, { hole: 11, fill: INK, a: 0.13 }), this.arc = disc(66, { hole: 11, turn: 0, fill: brand.main }));
    const plate = box(176, 66, { r: 33, fill: INK });
    plate.position.x = 184;
    this.add(plate);
    this.nums = Array.from({ length: 26 }, (_, i) => { const m = type('monob', `${(i / 10).toFixed(1)} s`, 42, 0xffffff, { align: 0.5, n: 10 }); m.position.set(184, -(metrics('monob').cap * 42) / 2, 0); this.add(m); return m; });
  }
  /** `from` is when the pointer came to rest, `to` when the view goes back out. */
  set(x, from, to, show, [px, py]) {
    const u = outBack(span(x, show, show + 14)) * (1 - step(x, to + 2, to + 12));
    this.visible = u > 0.01;
    if (!this.visible) return;
    at(this, px, py);
    this.scale.setScalar(0.5 + 0.5 * u + 0.4 * step(x, to, to + 12));
    this.veil = clamp(u);
    this.arc.u.turn.value = clamp((x - from) / (to - from));
    const n = Math.round(clamp((x - from) / (to - from)) * 25);
    this.nums.forEach((m, i) => { m.visible = i === n; });
  }
}

/** A magnifying glass over a picture. What is in it is drawn again, larger, so it is as sharp as the rest. */
export class Loupe extends THREE.Group {
  constructor(r, k) {
    super();
    this.r = r;
    this.k = k;
    this.pic = new Picture(r * 2, r * 2, 1.2);
    this.shade = box(r * 2, r * 2, { r, blur: 46, fill: 0x2a0a06, a: 0.55 });
    this.shade.position.y = -16;
    this.add(this.shade, disc(r + 9, { fill: 0xffffff }), photo(this.pic.texture, r * 2, r * 2, { r }));
  }
  /** Looks at the point [px, py] of the desktop, in the picture `rect` at frame `t`. */
  look(stage, view, t, rect, [px, py]) {
    const w = rect.w * this.k;
    view.set(t, { x: 0, y: 0, w, r: 0 }, stage.renderer);
    const [a, b] = view.at(px, py);
    view.set(t, { x: W / 2 - a, y: H / 2 - b, w, r: 0 }, stage.renderer).into(stage, this.pic);
  }
}

/** The message that comes up, held closer so that it can be read: once on my screen, and once on theirs, for as long as they see it. */
export class Note extends THREE.Group {
  constructor(small, large, k) {
    super();
    Object.assign(this, { small, large, k });
    this.both = small.map(() => { const p = new Panel(448, 96); p.box(-2, 14, 452, 100, { r: 34, blur: 60, fill: 0x2a0a06, a: 0.5 }); p.box(-6, -6, 460, 108, { r: 31, fill: 0xffffff }); message(p); this.add(p); return p; });
  }
  /** It comes at `from`; the first one goes at `mine`, the second one is gone from `theirs`. */
  set(x, from, mine, theirs) {
    this.both.forEach((p, i) => {
      const u = spring((x - from) / FPS, 2.6, 0.7);
      const out = i ? 0 : inCubic(span(x, mine, mine + 9));
      p.visible = x > from && out < 1 && !(i && x >= theirs);
      if (!p.visible) return;
      const [[a, b], [c, d]] = [this.small[i], this.large[i]];
      at(p, mix(a, c, u), mix(b, d, u));
      p.scale.setScalar(mix(this.k[0], this.k[1], u) * (1 - 0.3 * out));
      p.veil = clamp(u * 5) * (1 - out);
    });
  }
}

/** Where the key goes: a padlock that shuts. */
export class Lock extends THREE.Group {
  constructor() {
    super();
    const p = this.tile = new Panel(216, 216);
    this.add(p);
    p.box(8, 26, 200, 200, { r: 50, blur: 46, fill: 0x2a1206, a: 0.5 });
    p.box(0, 0, 216, 216, { r: 52, fill: 0xffffff, fill2: 0xe9e3dc, dir: [0, -1], rim: 1.5, edge: 0xffffff, edgeA: 1 });
    this.bow = new Panel(216, 216);
    p.put(this.bow, 108, 108);
    // The bow: half a ring on two legs.
    const s = new THREE.Shape();
    const [r0, r1] = [27, 40];
    s.moveTo(-r1, -34); s.lineTo(-r1, 0); s.absarc(0, 0, r1, Math.PI, 0, true); s.lineTo(r1, -34); s.lineTo(r0, -34); s.lineTo(r0, 0); s.absarc(0, 0, r0, 0, Math.PI, false); s.lineTo(-r0, -34); s.closePath();
    this.bow.put(shape(new THREE.ShapeGeometry(s, 40), 0x8f8a84), 108, 78);
    this.body = new Panel(216, 216);
    p.put(this.body, 108, 108);
    this.body.box(48, 92, 120, 90, { r: 20, fill: 0x2b2927, fill2: 0x171615, dir: [0, -1] });
    this.hole = this.body.disc(108, 129, 10.5, { fill: brand.main });
    this.leg = this.body.box(104, 131, 8, 22, { r: 4, fill: brand.main });
    this.name = type('semi', 'Keychain', 25, INK, { align: 0.5, n: 12 });
    this.name.position.set(0, -148, 0);
    this.plate = box(154, 44, { r: 22, fill: 0xffffff, a: 0.92 });
    this.plate.position.set(0, -139, 0);
    this.plate.renderOrder = this.name.renderOrder - 0.5;
    this.add(this.plate, this.name);
    this.keys = Array.from({ length: 20 }, () => { const m = disc(5.2, { fill: 0xffffff, rim: 1.6, edge: 0x1b1917, edgeA: 1 }); return m; });
  }
  /** `field(i)` is where dot `i` of the key is, in pixels of the frame. */
  set(x, from, shut, to, spot, field) {
    const u = spring((x - from) / FPS, 2.6, 0.62) * (1 - inCubic(span(x, to, to + 12)));
    this.visible = u > 0.01;
    this.keys.forEach((m) => { m.visible = this.visible; });
    if (!this.visible) return;
    const k = x < shut ? 0 : spring((x - shut) / FPS, 6, 0.42);
    at(this, spot[0], spot[1] + 90 * (1 - u));
    this.scale.setScalar(Math.max(0.01, 0.4 + 0.6 * u) * (1 + 0.05 * Math.exp(-Math.max(0, x - shut) / 5) * (x >= shut ? 1 : 0)));
    this.veil = clamp(u * 2);
    this.bow.position.set(0, 24 * (1 - k), 0);
    this.bow.rotation.z = 0;
    const lit = step(x, shut - 1, shut + 3);
    this.hole.ink(over(0x30c258, brand.main, lit));
    this.leg.ink(over(0x30c258, brand.main, lit));
    this.keys.forEach((m, i) => {
      const v = span(x, from + 6 + i * 1.6, from + 34 + i * 1.6);
      const e = inOutCubic(v);
      const [a, b] = field(i);
      m.visible = v < 1;
      at(m, mix(a, spot[0], e), mix(b, spot[1] + 24, e) - 130 * Math.sin(Math.PI * e));
      m.scale.setScalar(1 + 0.9 * Math.sin(Math.PI * e));
    });
  }
}

/** Keys on a keyboard that are pressed one by one, and held. */
export class Keys extends THREE.Group {
  constructor(list, x, y) {
    super();
    const wide = list.reduce((s, k) => s + k.w, 0) + 22 * (list.length - 1);
    let px = x - wide / 2;
    this.caps = list.map((k) => {
      const g = new Panel(k.w, 112);
      at(g, px + k.w / 2, y);
      px += k.w + 22;
      this.add(g);
      g.shade = g.box(4, 14, k.w - 8, 112, { r: 22, blur: 24, fill: 0x2a1206, a: 0.4 });
      g.side = g.box(0, 9, k.w, 112, { r: 22, fill: 0xb9b0a6 });
      g.top = g.panel(0, 0, k.w, 112);
      g.face = g.top.box(0, 0, k.w, 112, { r: 22, fill: 0xffffff, rim: 1.5, edge: 0x000000, edgeA: 0.06 });
      g.on = g.top.box(0, 0, k.w, 112, { r: 22, fill: brand.main });
      g.words = k.icon ? [g.top.text('semi', k.t, 26, 20, 84, INK, { n: 12 }), g.top.icon(k.icon, 32, k.w - 36, 34, INK)] : [g.top.text('semi', k.t, 50, k.w / 2, 56, INK, { align: 0.5, n: 14 })];
      g.at_ = k.f;
      g.y0 = g.position.y;
      return g;
    });
  }
  set(x, from, up, to) {
    this.visible = x > from && x < to + 16;
    if (!this.visible) return;
    this.caps.forEach((g, i) => {
      const u = spring((x - from - i * 3) / FPS, 2.8, 0.68) * (1 - inCubic(span(x, to + i, to + 12 + i)));
      g.position.y = g.y0 - 260 * (1 - u);
      const down = step(x, g.at_ - 3, g.at_) * (1 - step(x, up, up + 6));
      g.top.position.y = -8 * down;
      g.on.fade(down);
      for (const m of g.words) m.ink(over(0xffffff, INK, down));
    });
  }
}

/** Sound, as a row of bars. `move(x)` says how alive it is, 0 to 1. */
export class Sound extends THREE.Group {
  constructor(n, pitch, tall) {
    super();
    this.tall = tall;
    const wide = (n - 1) * pitch;
    this.bars = Array.from({ length: n }, (_, i) => { const m = box(pitch * 0.5, 4, { r: pitch * 0.25, fill: INK }); m.position.x = i * pitch - wide / 2; this.add(m); return m; });
    this.mark = new THREE.Group();
    this.mark.position.x = -wide / 2 - 44;
    this.mark.add(this.on = new Panel(10, 10), this.off = new Panel(10, 10));
    this.on.icon(ICONS.sound, 40, 5, 5, INK);
    this.off.icon('<path d="M3 9.4v5.200h3.600L11.600 19V5L6.600 9.4z" fill="#000"/><path d="M15.500 9.500l5 5M20.500 9.500l-5 5" stroke-width="2.200"/>', 40, 5, 5, brand.main);
    this.add(this.mark);
  }
  set(x, move, hex = INK) {
    this.on.visible = move > 0.5;
    this.off.visible = !this.on.visible;
    const beat = (((x - 1980) % 36) + 36) % 36;
    this.bars.forEach((m, i) => {
      const a = 0.32 + 0.68 * Math.abs(Math.sin(i * 0.61 + x * 0.071) * Math.cos(i * 0.23 - x * 0.043));
      const b = 0.45 + 0.55 * hash(i * 3 + Math.floor(x / 5)) ;
      const c = 0.45 + 0.55 * hash(i * 3 + Math.floor(x / 5) + 1);
      const v = a * mix(b, c, smooth((x / 5) % 1)) * (0.7 + 0.5 * Math.exp(-beat / 9));
      m.size(m.u.size.value.x, 4 + this.tall * v * move);
      m.ink(hex);
    });
  }
}

/** What there is to know about it, on small tags. */
export class Tags extends THREE.Group {
  constructor(list, x, y) {
    super();
    const S = 33;
    const ws = list.map(([t]) => layout('semi', t).width * S + 58);
    let px = x - (ws.reduce((a, b) => a + b, 0) + 16 * (list.length - 1)) / 2;
    this.tags = list.map(([t, f, hot], i) => {
      const g = new Panel(ws[i], 66);
      at(g, px + ws[i] / 2, y);
      px += ws[i] + 16;
      g.box(0, 0, ws[i], 66, { r: 33, fill: hot ? brand.main : 0x303036, rim: 1.5, edgeA: 0.18 });
      g.text('semi', t, S, ws[i] / 2, 33.4, 0xffffff, { align: 0.5, n: 12 });
      g.f = f;
      this.add(g);
      return g;
    });
  }
  set(x, to) {
    this.visible = x > this.tags[0].f - 4 && x < to + 12;
    if (!this.visible) return;
    const gone = inCubic(span(x, to, to + 12));
    for (const g of this.tags) { const u = spring((x - g.f) / FPS, 3.4, 0.56); g.visible = u > 0.01; g.scale.setScalar(Math.max(0.01, 0.6 + 0.4 * u)); g.veil = clamp(u * 2) * (1 - gone); }
  }
}

const WIND = '<path stroke="none" fill="#000" d="M11.400 6.200V17.800Q11.400 19.400 10.130 18.420L3.070 12.980Q1.800 12 3.070 11.020L10.130 5.580Q11.400 4.600 11.400 6.200Z"/><path stroke="none" fill="#000" d="M20.800 6.200V17.800Q20.800 19.400 19.530 18.420L12.470 12.980Q11.200 12 12.470 11.020L19.530 5.580Q20.800 4.600 20.800 6.200Z"/>';
/** Winding back or on: the pictures go dark, the way they do in a player, and a sign says which way. It is also what keeps minutes of
 *  black and white windows, gone by in half a second, from flashing. */
export class Seek extends THREE.Group {
  constructor(rects) {
    super();
    this.plates = rects.map(({ x, y, w, r }) => { const h = (w * 9) / 16; const m = at(box(w + 1, h + 1, { r, fill: 0x0a0808 }), x + w / 2, y + h / 2); this.add(m); return m; });
    this.signs = rects.map(({ x, y, w }) => { const g = new THREE.Group(); g.add(icon(WIND, 190, 0xffffff)); at(g, x + w / 2, y + (w * 9) / 32); g.home = g.position.x; this.add(g); return g; });
  }
  /** `runs` is a list of [from, to, 1 for on or -1 for back]. */
  set(x, runs) {
    const run = runs.find(([a, b]) => x > a - 6 && x < b + 8);
    this.visible = !!run;
    if (!run) return;
    const [a, b, way] = run;
    const u = step(x, a - 5, a + 2) * (1 - step(x, b - 5, b + 3));
    for (const m of this.plates) m.fade(0.9 * u);
    for (const g of this.signs) { g.position.x = g.home + way * mix(-26, 26, span(x, a - 5, b)); g.scale.set(-way, 1, 1); g.children[0].fade(0.95 * u); }
  }
}

/** How close the camera was on every frame of this film, and every click under it. */
export class Strip extends THREE.Group {
  constructor(x0, x1, y0, y1) {
    super();
    Object.assign(this, { x0, x1, y0, y1 });
    const N = 1800;
    const px = (t) => x0 + ((x1 - x0) * t) / FRAMES;
    const py = (z) => y1 - ((y1 - y0) * (z - 1)) / 0.6;
    this.px = px;
    const pts = Array.from({ length: N + 1 }, (_, i) => { const t = (i / N) * (FRAMES - 1); return [px(t), py(stream(t).zoom)]; });
    const area = [];
    const line = [];
    const half = 2.4;
    const v = (l, a, b) => l.push(a - W / 2, H / 2 - b, 0);
    for (let i = 0; i < N; i++) {
      const [[a, b], [c, d]] = [pts[i], pts[i + 1]];
      v(area, a, b); v(area, a, y1); v(area, c, d); v(area, c, d); v(area, a, y1); v(area, c, y1);
      const l = Math.hypot(c - a, d - b);
      const [nx, ny] = [(-(d - b) / l) * half, ((c - a) / l) * half];
      v(line, a + nx, b + ny); v(line, a - nx, b - ny); v(line, c + nx, d + ny); v(line, c + nx, d + ny); v(line, a - nx, b - ny); v(line, c - nx, d - ny);
    }
    const geo = (l) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(l, 3)); return g; };
    this.N = N;
    this.area = shape(geo(area), brand.main, { a: 0.13 });
    this.line = shape(geo(line), INK);
    this.base = at(box(x1 - x0, 2, { fill: INK, a: 0.16 }), (x0 + x1) / 2, y1);
    this.add(this.base, this.area, this.line);
    this.ticks = PRESSES.map((f) => { const g = new THREE.Group(); const m = disc(7.5, { fill: brand.main }); const stem = box(2, y1 - y0 + 24, { fill: brand.main, a: 0.32 }); stem.position.y = (y1 - y0 + 24) / 2; g.add(stem, m); at(g, px(f), y1 + 24); g.f = f; this.add(g); return g; });
    this.head = new THREE.Group();
    this.head.add(box(4, y1 - y0 + 62, { r: 2, fill: INK }), (() => { const m = disc(10, { fill: INK }); m.position.y = (y1 - y0 + 62) / 2; return m; })());
    this.add(this.head);
    // What is what, where the line ends.
    const word = (s, y, hex) => { const m = type('semi', s, 29, hex, { n: 12 }); m.position.set(px(4606) + 30 - W / 2, H / 2 - y - (metrics('semi').cap * 29) / 2, 0); this.add(m); return m; };
    this.names = [word('The camera', y0 + 2, INK), word('My clicks', y1 + 24, brand.main)];
  }
  /** Drawn up to frame `to`, with the head on frame `on`; `u` is how far it is there. */
  set(x, to, on, u) {
    this.visible = u > 0.002;
    if (!this.visible) return;
    this.veil = u;
    this.position.y = -60 * (1 - u);
    const n = Math.max(0, Math.min(this.N, Math.round((to / FRAMES) * this.N)));
    this.line.geometry.setDrawRange(0, n * 6);
    this.area.geometry.setDrawRange(0, n * 6);
    for (const g of this.ticks) { const v = clamp((to - g.f) / 160); g.visible = v > 0; g.scale.setScalar(Math.max(0.01, outBack(v))); g.children[1].scale.setScalar(1 + 1.6 * Math.exp(-Math.abs(on - g.f) / 14) * (on >= g.f - 1 && on < g.f + 60 ? 1 : 0)); }
    this.names.forEach((m) => m.fade(clamp((to - 4400) / 200)));
    this.head.visible = on !== null;
    if (on !== null) at(this.head, this.px(on), (this.y0 + this.y1) / 2 + 6);
  }
}

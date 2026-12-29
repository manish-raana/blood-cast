// Posters, a small drawing app that fills the screen. What is drawn in it, click by click, is the last picture of this film.
import * as THREE from 'three';
import { Panel, box, disc, shape, type } from '../engine/flat.js';
import { layout, metrics } from '../engine/type.js';
import { clamp, mix, outBack, ring, smooth, span, spring, step } from '../engine/ease.js';
import { ANCHORS, BOARD, DROP, NAME, RED, SWATCH, onDrop, swatch } from '../places.js';
import { DRAG, TYPED, dragged, pointer } from '../pointer.js';
import { FPS, HIT, W, H } from '../timing.js';
import { brand } from '../brand.js';
import { ICONS } from './icons.js';

/** The clicks that make the drop, and the one that fills it. */
export const PEN = [2340, 2412, 2448, 2484, 2520];
export const FILL = 2916;
const NAMED = 4896;
const INK = 0x1b1917;
const SOFT = 0x8a837a;
export const COLOURS = [0x161617, 0xffffff, 0xff3b30, 0xff8a1f, 0xffd43a, 0x30c258, 0x1fb5a9, 0x3aa0f0, 0x3d5af1, 0x7a4de0, 0xc84fd0, 0xf2558a, 0x5a5550, 0x8f8982, 0xc4beb5, 0xe8e3db, 0xf6c9bd, 0xcfe0f3];

// The outline of the mark from its own path, in four pieces that start and end at the anchors.
const cubic = (p, n = 48) => Array.from({ length: n + 1 }, (_, i) => { const u = i / n; const w = 1 - u; return [0, 1].map((k) => w ** 3 * p[0][k] + 3 * w * w * u * p[1][k] + 3 * w * u * u * p[2][k] + u ** 3 * p[3][k]); });
const arc = (a, b, n = 48) => Array.from({ length: n + 1 }, (_, i) => { const t = ((a + ((b - a) * i) / n) * Math.PI) / 180; return [110 + 100 * Math.cos(t), 215 + 100 * Math.sin(t)]; });
const LOW = (Math.atan2(178.188 - 215, 92.978) * 180) / Math.PI;
export const PIECES = [
  cubic([[110, 10], [132, 53], [180.89, 122.401], [202.978, 178.188]]),
  arc(LOW, 90),
  arc(90, 180 - LOW),
  cubic([[17.022, 178.188], [39.11, 122.401], [88, 53], [110, 10]]),
].map((l) => l.map(([x, y]) => onDrop(x, y)));
// The handles a pen leaves at each anchor: which way the line runs there, and how far they reach.
const HANDLES = [[22, 43], [22.1, 55.8], [-55, 0], [-22.1, -55.8]];

/** A line as wide as `w` through points, its first point at the origin. */
function ribbon(points, w) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lay(points, w), 3)); return g; }
function lay(points, w) {
  const [ox, oy] = points[0];
  const pos = [];
  const side = points.map((p, i) => { const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]]; const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(-(b[1] - a[1]) / d) * (w / 2), ((b[0] - a[0]) / d) * (w / 2)]; });
  for (let i = 0; i < points.length - 1; i++) {
    const q = [i, i + 1].flatMap((k) => [1, -1].map((s) => [points[k][0] - ox + s * side[k][0], -(points[k][1] - oy + s * side[k][1])]));
    for (const k of [0, 1, 2, 2, 1, 3]) pos.push(q[k][0], q[k][1], 0);
  }
  return pos;
}
/** The drop filled, with this point of the desktop at its origin. */
export const dropShape = ([ox, oy] = [W / 2, H / 2]) => { const s = new THREE.Shape(); PIECES.flat().forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x - ox, oy - y)); return new THREE.ShapeGeometry(s); };

export class Posters extends Panel {
  constructor() {
    super(W, H);
    this.box(0, 0, W, H, { fill: 0xe7e2db });
    this.box(BOARD.x + 6, BOARD.y + 18, BOARD.w - 12, BOARD.h - 8, { r: 8, blur: 44, fill: 0x5a4030, a: 0.24 });
    this.box(BOARD.x, BOARD.y, BOARD.w, BOARD.h, { r: 3, fill: 0xfdfcfa });
    this.text('uim', 'Poster', 15, BOARD.x + 2, BOARD.y - 17, SOFT, { n: 7 });
    // Help lines, as one draws a mark: two circles, an axis, and the height of the shoulders.
    const art = this.art = new Panel(W, H);
    this.add(art);
    const guide = this.guide = new Panel(W, H);
    art.add(guide);
    const [cx, cy] = onDrop(110, 215);
    const G = { fill: 0x9db8dc, a: 0.75 };
    guide.disc(cx, cy, 100 * DROP.k, { hole: 1.3, ...G });
    guide.disc(cx, cy, 37.5 * DROP.k, { hole: 1.3, ...G });
    guide.box(cx - 0.65, 214, 1.3, 700, G);
    guide.box(cx - 330, onDrop(0, 178.188)[1] - 0.65, 660, 1.3, G);
    guide.box(cx - 330, DROP.y - 0.65, 660, 1.3, G);
    guide.box(cx - 330, onDrop(0, 315)[1] - 0.65, 660, 1.3, G);
    // The drop: its colour, which rises in it, and its line.
    this.level = new Panel(W, H);
    art.add(this.level);
    this.paint = shape(dropShape(), brand.main);
    this.level.add(this.paint);
    this.surface = new THREE.Object3D();
    art.add(this.surface);
    this.lens = art.disc(cx, cy, 37.5 * DROP.k, { fill: 0xffffff });
    this.pieces = PIECES.map((p) => { const m = art.put(shape(ribbon(p, 3.6), INK), ...p[0]); m.a = p[0]; m.b = p.at(-1); return m; });
    // The piece that is being pulled.
    this.pull = art.put(shape(ribbon(PIECES[0], 3.6), INK), 0, 0);
    // Anchors, and the handles of the one that was set last.
    this.anchors = ANCHORS.map(([x, y], i) => {
      const g = art.panel(x - 5, y - 5, 10, 10);
      const [hx, hy] = [HANDLES[i][0] * DROP.k, HANDLES[i][1] * DROP.k];
      const d = Math.hypot(hx, hy);
      const line = new THREE.Group();
      const bar = box(d * 2, 1.5, { fill: 0x2f7de1 });
      bar.rotation.z = Math.atan2(-hy, hx);
      line.add(bar);
      for (const s of [-1, 1]) { const e = disc(4.2, { fill: 0x2f7de1 }); e.position.set(s * hx, -s * hy, 0); line.add(e); }
      g.add(line);
      g.handles = line;
      g.box(-0.5, -0.5, 11, 11, { r: 1.5, fill: 0x2f7de1 });
      g.box(1.3, 1.3, 7.4, 7.4, { r: 0.6, fill: 0xffffff });
      return g;
    });
    // The frame round it while it is being moved.
    const [x0, y0, x1, y1] = [onDrop(10, 0)[0], DROP.y, onDrop(210, 0)[0], onDrop(0, 315)[1]];
    const f = this.frame = new Panel(W, H);
    art.add(f);
    f.box(x0 - 8, y0 - 8, x1 - x0 + 16, y1 - y0 + 16, { fill: 0xffffff, a: 0, rim: 2, edge: 0x2f7de1, edgeA: 1 });
    for (const x of [x0 - 8, (x0 + x1) / 2, x1 + 8]) for (const y of [y0 - 8, (y0 + y1) / 2, y1 + 8]) if (x !== (x0 + x1) / 2 || y !== (y0 + y1) / 2) { f.box(x - 6, y - 6, 12, 12, { r: 2, fill: 0x2f7de1 }); f.box(x - 4.2, y - 4.2, 8.4, 8.4, { r: 1, fill: 0xffffff }); }
    // The words that come last, all as wide as the name.
    const [nx, ny] = NAME;
    const letters = (face, s, size, y, hex, when, track = 0) => {
      const l = layout(face, s, track);
      const ls = l.glyphs.filter((g) => g.ch !== ' ').map((g) => { const m = type(face, g.ch, size, hex, { n: 14 }); m.when = when[Math.min(g.i, when.length - 1)]; m.width = g.w * size; return this.put(m, nx + g.x * size, y + (metrics(face).cap * size) / 2); });
      return { ls, wide: l.width * size, size, y };
    };
    const name = letters('bold', brand.name, 106, ny, INK, TYPED.name, -0.035);
    const fit = (face, s, track = 0) => name.wide / layout(face, s, track).width;
    this.lines = [name, letters('semi', brand.line, fit('semi', brand.line, -0.01), ny + 88, INK, TYPED.line, -0.01), letters('mono', brand.url, fit('mono', brand.url), ny + 140, SOFT, TYPED.url)];
    this.caret = this.box(0, 0, 4, 10, { fill: 0x2f7de1 });

    // The app around it. It stays where it is.
    this.box(0, 0, W, 62, { fill: 0xf8f5f1 });
    this.box(0, 62, W, 1, { fill: 0xd6cfc5 });
    [0xec6a5e, 0xf4bf4f, 0x61c554].forEach((c, i) => this.disc(26 + 22 * i, 31, 7, { fill: c }));
    this.text('uis', 'Posters', 17, 112, 31.4, INK, { n: 8 });
    this.text('uim', 'Poster', 16, W / 2, 31.4, 0x4a4540, { align: 0.5, n: 8 });
    this.text('uim', '100%', 15, 1668, 31.4, SOFT, { n: 7 });
    this.box(1770, 14, 120, 35, { r: 9, fill: INK });
    this.text('uis', 'Export', 15.5, 1830, 31.4, 0xffffff, { align: 0.5, n: 8 });
    // Tools.
    this.box(24, 128, 72, 366, { r: 20, blur: 22, fill: 0x5a4030, a: 0.2 });
    this.box(24, 122, 72, 366, { r: 19, fill: 0xfffefc, rim: 1, edge: 0xffffff, edgeA: 1 });
    const tools = ['<path d="M6 3.600l12.400 8.200-5.600 1.200-2.800 5z" fill="#000"/>', '<path d="M12 3.200l5 9.200-2.700 5.400H9.700L7 12.400z"/><path d="M12 3.200v8.400M8.600 20.800h6.800"/>', '<rect x="4.400" y="4.400" width="15.200" height="15.200" rx="2.400"/>', '<circle cx="12" cy="12" r="8"/>', '<path d="M5 7V4.800h14V7M12 4.800v14.600M9 19.400h6"/>', '<path d="M4 20l1-4L16.400 4.600a2 2 0 0 1 3 3L8 19z"/>'];
    this.tool = this.box(33, 0, 54, 50, { r: 13, fill: 0xff8a1f, a: 0.18 });
    this.tools = tools.map((s, i) => this.icon(s, 25, 60, 158 + 58 * i, 0x4a4540));
    // The panel on the right.
    this.box(1600, 63, 320, H - 63, { fill: 0xf8f5f1 });
    this.box(1599, 63, 1, H - 63, { fill: 0xd6cfc5 });
    const head = (s, y) => this.text('uis', s, 15.5, 1630, y, INK, { n: 8 });
    const rule = (y) => this.box(1600, y, 320, 1, { fill: 0xe3ddd4 });
    head('Layers', 98);
    const layer = (s, y, i) => { const g = this.panel(1614, y - 21, 292, 42); g.back = g.box(0, 0, 292, 42, { r: 9, fill: 0xff8a1f, a: 0.16 }); g.icon(i, 18, 24, 21, 0x5a5550); g.text('uim', s, 15.5, 46, 21.4, INK, { n: 8 }); g.icon(ICONS.eye, 17, 268, 21, SOFT); return g; };
    this.sheets = [layer('Name', 142, tools[4]), layer('Drop', 186, tools[1]), layer('Paper', 230, tools[2])];
    rule(268);
    head('Place', 300);
    this.fields = [['X', 1630, 342], ['Y', 1764, 342], ['W', 1630, 390], ['H', 1764, 390]].map(([s, x, y], i) => { this.box(x, y - 19, 124, 38, { r: 8, fill: 0xece7e0 }); this.text('uim', s, 14.5, x + 14, y + 0.3, SOFT, { n: 7 }); const all = i ? [this.text('uim', ['', '300', '340', '518'][i], 15, x + 110, y + 0.3, INK, { align: 1, n: 7 })] : Array.from({ length: 25 }, (_, k) => this.text('uim', String(680 - 10 * k), 15, x + 110, y + 0.3, INK, { align: 1, n: 5 })); return all; });
    rule(428);
    head('Line', 460);
    this.box(1630, 484, 258, 38, { r: 8, fill: 0xece7e0 });
    this.box(1644, 501, 170, 4, { r: 2, fill: INK });
    this.text('uim', '3.6', 15, 1874, 503.3, INK, { align: 1, n: 7 });
    rule(560);
    head('Fill', 836);
    COLOURS.forEach((c, i) => { const [x, y] = swatch(i); this.disc(x, y, SWATCH.r, { fill: c, rim: 1, edge: 0x000000, edgeA: 0.12 }); });
    const [rx, ry] = swatch(RED);
    this.picked = this.disc(rx, ry, SWATCH.r + 5, { hole: 2.6, fill: INK });
    // What the poster looks like so far.
    head('Preview', 592);
    this.box(1630, 616, 258, 158, { r: 8, fill: 0xfdfcfa, rim: 1, edge: 0x000000, edgeA: 0.1 });
    this.little = this.put(shape(dropShape([BOARD.x + BOARD.w / 2, BOARD.y + BOARD.h / 2]), brand.main), 1630 + 129, 616 + 79);
    this.little.scale.setScalar(0.179);
  }

  set(t) {
    const art = this.art;
    const off = DROP.moved * dragged(t);
    art.position.x = off;
    // Clicks so far, and the line that hangs from the last one to the pen.
    const n = PEN.filter((f) => t >= f).length;
    const [px, py] = pointer(t);
    const filled = t - FILL;
    this.pull.visible = false;
    this.pieces.forEach((m, i) => {
      m.fade(1 - step(filled, 12, 36));
      m.visible = n > i + 1 && filled < 36;
      if (n !== i + 1) return;
      const [ax, ay] = m.a;
      const [ux, uy] = [m.b[0] - ax, m.b[1] - ay];
      const [vx, vy] = [px - ax, py - ay];
      const l2 = ux * ux + uy * uy;
      // The same curve, turned and scaled so that it ends at the pen.
      const [c, d] = [(vx * ux + vy * uy) / l2, (vy * ux - vx * uy) / l2];
      if (Math.hypot(c, d) < 0.02) return;
      const at = this.pull.geometry.attributes.position;
      at.array.set(lay(PIECES[i].map(([x, y]) => [(x - ax) * c - (y - ay) * d, (x - ax) * d + (y - ay) * c]), 3.6));
      at.needsUpdate = true;
      this.pull.position.set(ax - W / 2, H / 2 - ay, 0);
      this.pull.visible = true;
    });
    this.anchors.forEach((g, i) => {
      const u = (t - PEN[i]) / FPS;
      g.visible = u >= 0 && filled < 30;
      g.scale.setScalar(u < 0 ? 1 : 0.4 + 0.6 * spring(u, 5, 0.45));
      g.veil = 1 - step(filled, 0, 20);
      const near = i === n - 1 || (n === 5 && i === 0) ? 1 : 0;
      const last = n === 5 ? step(t, PEN[4] + 60, PEN[4] + 90) : 0;
      g.handles.visible = near > 0 && last < 1;
      g.handles.scale.setScalar(clamp(outBack(span(u * FPS, 0, 12))) + 0.001);
      g.handles.veil = 1 - last;
    });
    this.guide.veil = step(t, 2180, 2236) * (1 - step(filled, -8, 24));
    this.guide.visible = this.guide.veil > 0.002;
    // The colour rises like a liquid, and comes to rest.
    const u = filled / FPS;
    this.paint.visible = filled > 0;
    if (filled > 0) {
      const up = clamp(spring(u, 1.5, 0.72), 0, 1.2);
      const top = mix(onDrop(0, 315)[1] + 8, DROP.y - 60, up);
      this.surface.position.set(DROP.x - W / 2, H / 2 - (top + 600), 0);
      this.surface.rotation.z = 0.16 * ring(u, 2.2, 3.4) * (1 - smooth(span(filled, 40, 70)));
      this.level.clip = filled < 70 ? { node: this.surface, w: 1400, h: 1200, r: 0 } : null;
      if (!this.level.clip) delete this.level.clip;
    }
    this.lens.visible = t >= HIT.lens;
    // The webcam lands with some weight. And it was an eye, after all.
    const heavy = t >= HIT.lens ? 0.045 * ring((t - HIT.lens) / FPS, 3.2, 6.5) : 0;
    art.scale.set(1 + heavy, 1 - heavy, 1);
    const [mx, my] = [this.lens.position.x, onDrop(0, 315)[1]];
    art.position.x = off - mx * heavy;
    art.position.y = (H / 2 - my) * heavy;
    this.lens.scale.y = 1 - 0.94 * (t < HIT.blink ? smooth(clamp(1 + (t - HIT.blink) / 4)) : 1 - smooth(clamp((t - HIT.blink - 1) / 7)));
    this.little.visible = filled > 6;
    this.little.position.x = 1630 + 129 - W / 2 + off * 0.179;
    const hold = step(t, DRAG[0] - 1, DRAG[0] + 4) * (1 - step(t, DRAG[1] + 30, DRAG[1] + 44));
    this.frame.visible = hold > 0.002;
    this.frame.veil = hold;
    // Tools and panels follow what is going on.
    const tool = t < FILL + 20 ? 1 : t < NAMED ? 0 : 4;
    this.tool.position.y = H / 2 - (158 + 58 * tool);
    this.tools.forEach((m, i) => m.ink(i === tool ? 0xe06a00 : 0x4a4540));
    this.sheets[0].visible = t >= NAMED + 6;
    this.sheets[1].visible = t >= PEN[4] + 2;
    this.sheets.forEach((g, i) => { g.back.visible = i === (t >= NAMED + 6 ? 0 : t >= PEN[4] + 2 ? 1 : 2); });
    const x = Math.round(-off / 10);
    this.fields.forEach((all, i) => all.forEach((m, k) => { m.visible = t >= PEN[4] && (i > 0 || k === x); }));
    this.picked.visible = filled >= 0;
    this.picked.scale.setScalar(0.6 + 0.4 * spring(u, 4, 0.5));
    // The words.
    let last = null;
    for (const l of this.lines) for (const m of l.ls) { m.visible = t >= m.when; if (m.visible) last = [l, m]; }
    this.caret.visible = t >= NAMED && t < HIT.lens && ((t - NAMED) % 60 < 36 || t > 4916);
    if (this.caret.visible) {
      const l = t < TYPED.line[0] - 10 ? this.lines[0] : this.lines[1];
      const at = last && last[0] === l ? last[1].position.x + last[1].width + l.size * 0.05 : NAME[0] - W / 2 + (last ? 0 : 2);
      this.caret.size(Math.max(2, l.size * 0.035), l.size * 1.02);
      this.caret.position.set(at, H / 2 - l.y, 0);
    }
  }
}

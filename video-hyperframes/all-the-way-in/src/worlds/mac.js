// Beats 7 to 30. A Mac. Start Streaming, and then nine clicks that make a beat: on the left your screen, on the right what
// viewers see, which the app's own director works out from the pointer.
import * as THREE from 'three';
import { Cam, full, lin, over } from '../engine/stage.js';
import { Panel, box, disc, photo, settle, type, wave } from '../engine/flat.js';
import { Picture } from '../kit/picture.js';
import { Click, Pointer } from '../kit/window.js';
import { row } from '../kit/words.js';
import { clamp, glide, inCubic, inOutCubic, inQuad, mix, outCubic, smooth, smoother, span, spring, step } from '../engine/ease.js';
import { Hand, dive, pressed, vec } from '../hand.js';
import { direct } from '../director.js';
import { brand } from '../brand.js';
import { FPS, HIT, S, W, H } from '../timing.js';
import { APP, CLICKS, Drums, cell } from '../ui/drums.js';
import { CastWindow, EFFECTS, Floating, GO, OCEAN, PREVIEW } from '../ui/cast.js';
import { mood } from '../ui/face.js';
import { leaving } from '../away.js';
import { REST } from './source.js';

const FOV = 28;
const PAPER = 0xece6db;
/** Where things are on the desktop, 1920 by 1080, from the top left. */
const CAST = { x: 70, y: 330, k: 1.25 };
const DRUMS = { x: 360, y: 142, w: 1480, h: 1480 * (9 / 16) };
const onCast = (p) => [CAST.x + p.x * CAST.k, CAST.y + p.y * CAST.k];
const onDrums = ([x, y]) => [DRUMS.x + ((x + 9) / APP.w) * DRUMS.w, DRUMS.y + ((y + 22) / APP.h) * DRUMS.h];
const START = onCast({ x: GO.x + GO.w / 2 + 8, y: GO.y + GO.h / 2 + 4 });
const FRONT = 762;
/** Where the pointer is when the next world begins. */
export const NEXT = [W / 2 + 20, H / 2 + 30];
const SEA = onCast(OCEAN);
const trips = (() => {
  const at = (i) => onDrums(cell(CLICKS[i][1], CLICKS[i][2]));
  return [[222, 288, ...START, 90], [322, 382, ...at(0), 60], [396, 416, ...at(1), 20], [426, 446, ...at(2), 20], [456, 476, ...at(3), 10], [484, 493, ...at(4), 0], [498, 508, ...at(5), -16], [513, 523, ...at(6), -16], [528, 538, ...at(7), -16], [546, 566, ...at(8), 20],
    [724, 755, 210, 610, -30], [767, 789, ...onCast(EFFECTS), 20], [802, 834, SEA[0] + 2, SEA[1] + 3, 30]];
})();
/** Where the pointer is on the desktop. */
export function pointer(x) {
  let [px, py] = [1210, 600];
  for (const [a, b, tx, ty, bow] of trips) { const e = inOutCubic(span(x, a, b)); px = mix(px, tx, e); py = mix(py, ty, e) + bow * Math.sin(Math.PI * e); }
  return [px, py];
}
const press = new Set(CLICKS.map((c) => c[0]));
/** How far it goes in. The app's own setting is 1.6. */
export const ZOOM = 1.7;
const PRESSES = [HIT.live, ...press, FRONT, HIT.effects, HIT.ocean];
export const WEBCAM = [1 - 0.1575 - 0.0197, 0.035, 0.1575, 0.28];
export const stream = direct(210, 1000, (f) => { const [x, y] = pointer(f); return { x: (x - DRUMS.x) / DRUMS.w, y: (y - DRUMS.y) / DRUMS.h, press: press.has(f) }; }, (f) => ({ zoom: ZOOM, padding: f >= HIT.ocean ? 0.06 : 0, cam: WEBCAM }));

const window_ = (p, x, y, w, h, bar, fill) => {
  const g = p.panel(x, y - bar, w, h + bar);
  g.box(8, 30, w - 16, h + bar - 6, { r: 20, blur: 50, fill: 0x1a0c18, a: 0.5 });
  g.plate = g.box(0, 0, w, h + bar, { r: 14, fill, rim: 1, edge: 0xffffff, edgeA: 0.35 });
  [0xec6a5e, 0xf4bf4f, 0x61c554].forEach((c, i) => g.disc(24 + 24 * i, bar / 2, 7.5, { fill: c }));
  g.body = g.panel(0, 0, w, h + bar);
  g.body.clipTo(g.plate, w, h + bar, 13);
  return g;
};

/** The picture that goes out, 1600 by 900. */
export class View extends Panel {
  constructor(webcam) {
    super(APP.w, APP.h);
    this.plate = this.box(0, 0, APP.w, APP.h, { r: 22, fill: 0x000000 });
    this.all = this.panel(0, 0, APP.w, APP.h);
    this.all.clipTo(this.plate, APP.w, APP.h, 22);
    this.sea = this.all.box(0, 0, APP.w, APP.h, { fill: 0x3e7cb1, fill2: 0x14233b, dir: [0.7, -0.7] });
    this.shade = this.all.box(0, 0, APP.w, APP.h, { r: 20, blur: 50, fill: 0, a: 0.5 });
    this.win = this.all.panel(0, 0, APP.w, APP.h);
    this.edge = this.win.box(0, 0, APP.w, APP.h, { fill: 0, a: 0 });
    this.win.clipTo(this.edge, APP.w, APP.h, 0);
    this.win.add(this.app = new Drums());
    this.rings = [0, 1, 2].map(() => { const c = new Click(96, brand.main); this.app.add(c); return c; });
    this.app.add(this.hand = new Pointer(4.3));
    this.face = this.all.panel(0, 0, 252, 252);
    this.ring = this.face.disc(126, 126, 126, { fill: 0xffffff });
    this.photo = this.face.photo(webcam.texture, 7, 7, 238, 238, { r: 119 });
  }
  /** `d` is what the director says, `x` the frame. */
  set(d, x, { point = true, face = true, radius = 0.018, still = false } = {}) {
    const [fx, fy, fw, fh] = [d.frame[0] * APP.w, d.frame[1] * APP.h, d.frame[2] * APP.w, d.frame[3] * APP.h];
    const open = 1 - d.frame[2];
    this.sea.visible = this.shade.visible = open > 0.0005;
    const put = (m, a, b, w, h) => m.position.set(a + w / 2 - APP.w / 2, APP.h / 2 - b - h / 2, m.position.z);
    this.edge.size(fw, fh);
    put(this.edge, fx, fy, fw, fh);
    this.shade.size(fw, fh);
    put(this.shade, fx, fy + 14, fw, fh);
    this.win.clip = { node: this.edge, w: fw, h: fh, r: radius * APP.h * clamp(open / 0.12) };
    const [w, h] = [fw * d.zoom, fh * d.zoom];
    this.app.scale.setScalar(w / APP.w);
    put(this.app, fx + d.left * fw, fy + d.top * fh, w, h);
    this.app.at(x, still);
    this.hand.visible = point;
    this.hand.scale.setScalar(4.3 * (1 - 0.16 * pressed(x, PRESSES.slice(1, 10))));
    this.hand.position.set(d.x * APP.w - APP.w / 2, APP.h / 2 - d.y * APP.h, 0);
    this.rings.forEach((c, i) => { const r = d.rings[i]; c.visible = !!r && x - r[0] < 30 && x >= r[0]; if (c.visible) { c.position.set(r[1] * APP.w - APP.w / 2, APP.h / 2 - r[2] * APP.h, 0); c.at(x - r[0]); } });
    this.face.visible = face && !!d.cam;
    if (d.cam) put(this.face, d.cam[0] * APP.w, d.cam[1] * APP.h, 252, 252);
    return this;
  }
}

/** Puts all of a thing's parts in front of what has a lower number, in the order they were made; `last` go on top. */
export function layer(root, base) {
  if (!root.parts) { root.parts = []; root.traverse((m) => { if (m.isMesh) { let top = 0; for (let p = m; p && p !== root; p = p.parent) if (p.last) top = 1e6; root.parts.push([m, m.renderOrder + top]); } }); root.parts.sort((a, b) => a[1] - b[1]); }
  if (root.base !== base) root.parts.forEach(([m], i) => { m.renderOrder = base + i; });
  root.base = base;
}

const LINES = [
  { words: ['It goes ', 'in', ' when you click.'], from: 352, to: 464 },
  { words: ['It ', 'stays', ' while you work.'], from: 468, to: 590 },
  { words: ['It goes back ', 'out', ' when you rest.'], from: 596, to: 748 },
];
const SLOT = { x: 482, y: 72, w: 880 };

export class Mac {
  constructor(webcam) {
    this.webcam = webcam;
    this.scene = new THREE.Scene();
    this.cam = new Cam({ fov: FOV, near: 2, far: 9000 });
    this.hand = new Hand();
    const under = () => { const m = box(W - 60, H - 40, { r: 40, blur: 120, fill: 0x3a2618, a: 0.42 }); this.scene.add(m); return m; };
    this.shadows = [under(), under()];
    const d = this.desk = new Panel(W, H);
    this.scene.add(d);
    d.plate = d.box(0, 0, W, H, { r: 0, fill: 0xffc79a, fill2: 0xe4707a, dir: [0, -1], fine: true });
    d.all = d.panel(0, 0, W, H);
    // Hills at sunset, cut from paper.
    d.all.disc(1330, 380, 150, { fill: 0xfff0cf });
    [[300, 1150, 900, 420, 0xd9606f], [1500, 1130, 1100, 400, 0xc04f68], [760, 1230, 1200, 420, 0x8f3a5e], [1700, 1290, 900, 430, 0x5f2a50], [200, 1330, 1000, 420, 0x3c1f42]].forEach(([x, y, w, h, c]) => { const m = d.all.disc(x, y, 1, { fill: c }); m.size(2, 2); m.scale.set(w, h, 1); });
    d.all.box(0, 0, W, 34, { fill: 0x2a1020, a: 0.32 });
    d.all.text('uis', 'Drums', 17, 28, 17.5, 0xffffff, { n: 6 });
    ['File', 'Edit', 'View', 'Window', 'Help'].forEach((t, i) => d.all.text('uim', t, 17, 104 + [0, 52, 106, 164, 250][i], 17.5, 0xffffff, { a: 0.92, n: 6 }));
    this.back = new THREE.Group();
    this.front = new THREE.Group();
    d.all.add(this.back, this.front);
    const drumWindow = () => { const g = window_(new Panel(W, H), DRUMS.x, DRUMS.y, DRUMS.w, DRUMS.h, 46, 0xe9e2d5); g.parent.remove(g); g.text('uis', 'Drums', 17, DRUMS.w / 2, 23.5, 0x5d564c, { align: 0.5, n: 6 }); g.app = new Drums(); g.app.scale.setScalar(DRUMS.w / APP.w); g.body.put(g.app, DRUMS.w / 2, 46 + DRUMS.h / 2); return g; };
    // Two of each, because either can be in front.
    this.drums = drumWindow();
    this.cast = new CastWindow({ n: 9 });
    this.cast.scale.setScalar(CAST.k);
    this.cast.position.set(CAST.x + 320 * CAST.k - W / 2, H / 2 - CAST.y - 260 * CAST.k, 0);
    d.all.add(this.drums, this.cast);
    this.float = new Floating();
    this.float.scale.setScalar(1.5);
    d.all.put(this.float, 1610, 66);
    // What goes out, and the small picture of it in the window.
    this.view = new View(webcam);
    this.scene.add(this.view);
    this.small = new Picture(APP.w, APP.h, 0.8);
    this.copy = new View(webcam);
    this.small.scene.add(this.copy);
    this.cast.picture.photo(this.small.texture, 0, 0, PREVIEW.w, PREVIEW.h);
    this.cast.menu.last = true;
    // The way through the swatch.
    this.hole = photo(null, 2, 2, { r: 1 });
    this.hole.scale.setScalar(OCEAN.r * CAST.k);
    d.all.put(this.hole, SEA[0], SEA[1]);
    // On the way out what is above and below the picture shows too, so the picture lies on a wider one.
    this.over = photo(null, OCEAN.r * CAST.k * 2 * 0.8716, OCEAN.r * CAST.k * 2 * 0.4903);
    d.all.put(this.over, SEA[0], SEA[1]);
    // Both are cut to the same round shape, which is as large as the swatch at first and then only what is inside its ring.
    this.rim = new THREE.Object3D();
    d.all.put(this.rim, SEA[0], SEA[1]);
    // Labels and lines.
    const top = SLOT.y + (SLOT.w * 9) / 32 + 30;
    const left = -SLOT.x - SLOT.w / 2 + 4;
    this.labels = [type('semi', 'Your screen', 38, brand.ink, { n: 10 }), type('semi', 'What viewers see', 38, brand.ink, { n: 10 })];
    this.labels[0].position.set(left, top, 0);
    this.labels[1].position.set(SLOT.x - SLOT.w / 2 + 4, top, 0);
    this.live = new THREE.Group();
    this.live.add(this.dot = disc(9, { fill: brand.main }));
    const t = type('semi', 'LIVE', 34, brand.main, { n: 10 });
    t.position.set(22, -12.4, 0);
    this.live.add(t);
    this.live.position.set(SLOT.x + SLOT.w / 2 - 112, top + 13, 0);
    this.scene.add(...this.labels, this.live);
    this.lines = LINES.map((l) => { const all = row('bold', l.words.join(''), 106, brand.ink, { y: -352, track: -0.025, n: 14 }); const [a, b] = [l.words[0].length, l.words[0].length + l.words[1].length]; for (const m of all) { m.hot = m.i >= a && m.i < b; if (m.hot) m.ink(brand.main); this.scene.add(m); } return { ...l, all }; });
    const z = Math.log;
    this.zoom = glide([[210, 0, 0.0012], [240, 0.02], [288, z(1.5)], [304, z(1.5)], [346, 0, 0], [560, z(1.02)], [722, z(1.0)], [748, z(1.02)], [792, z(3.0)], [838, z(3.25)]]);
    this.cx = glide([[210, 0], [240, 0], [288, -316], [304, -316], [346, 0], [722, 0], [748, -20], [792, -592], [838, -612]]);
    this.cy = glide([[210, 0], [240, 0], [288, -176], [304, -176], [346, 0], [722, 0], [748, 0], [792, 10], [838, -6]]);
  }
  /** The desktop, as large as the frame or in its place on the left. `apart` is how far the two pictures are apart. */
  place(x, apart) {
    const d = this.desk;
    const k = Math.exp(mix(0, Math.log(SLOT.w / W), apart));
    d.position.set(-SLOT.x * apart, SLOT.y * apart, 0);
    d.scale.setScalar(k);
    d.plate.u.r.value = 26 * apart;
    d.all.clipTo(d.plate, W, H, 26 * apart);
  }
  /** Everything on the desktop at frame `x`. */
  set(x, stage, { menu = 0, sea = x >= HIT.ocean, level = 0.45 } = {}) {
    const on = (x - HIT.live) / FPS;
    this.cast.set(x >= HIT.live ? on : -1, { menu, sea, press: pressed(x, [HIT.live]), level });
    this.float.set(on);
    this.float.visible = x >= HIT.live;
    this.drums.app.at(x, stage.bare);
    // The window that was clicked last is in front.
    const cast = x < HIT.live + 14 || x >= FRONT;
    const order = cast ? [this.drums, this.cast] : [this.cast, this.drums];
    order.forEach((g, i) => layer(g, 200000 + i * 5000));
    layer(this.float, 210000);
    this.hole.renderOrder = 220000;
    this.over.renderOrder = 220001;
    this.over.visible = false;
  }
  /** The way out: from the swatch to the whole desktop, which has been live all this time. */
  leave(s, stage, x) {
    const inside = stage.still(this.after, S.outMac);
    const round = stage.still(this.after, S.outMac, 64, false, 2.04);
    const d = stream(999);
    if (s.i === 0) { this.webcam.draw(stage, { ...mood(x), look: [0.1, 0.05] }); this.copy.set(d, x, { point: false, still: true }); this.small.draw(stage); }
    const gate = { at: vec(SEA[0] - W / 2, H / 2 - SEA[1], 0), out: vec(0, 0, 1), tall: OCEAN.r * CAST.k * 2 * 0.4903 };
    this.wayOut ??= leaving('mac', full(FOV), gate.tall / 2 / Math.tan((FOV * Math.PI) / 360), true);
    const u = this.wayOut(x);
    this.place(x, 0);
    this.set(x, stage, { menu: 1 - smooth(span(u, 0.34, 0.22)), level: 0.35 + 0.3 * Math.abs(Math.sin(x * 0.21)) });
    for (const m of [this.view, this.live, ...this.labels, ...this.shadows]) m.visible = false;
    for (const l of this.lines) for (const m of l.all) m.visible = false;
    this.hole.visible = this.over.visible = u > 0.45;
    const c = this.cam;
    c.lens = 0;
    dive(c, gate, { pos: vec(0, 0, full(FOV)), look: vec(0, 0, 0) }, u, smooth(clamp(u * 1.5)));
    // How large the swatch is on screen, from its middle to its edge: the ring closes around the sea, and only then does it turn blue.
    const R = (OCEAN.r * CAST.k * full(FOV)) / c.pos.z;
    const grip = mix(1, 0.815, smooth(span(R, 1090, 640)));
    this.hole.show(round);
    this.hole.scale.setScalar(OCEAN.r * CAST.k * grip);
    const [cw, ch] = [grip / 0.8716 / 2.04, grip / 0.4903 / 2.04];
    this.hole.u.crop.value.set(0.5 - cw / 2, 0.5 - ch / 2, cw, ch);
    this.hole.fade(step(u, 0.52, 0.76));
    // The picture itself is sharper, and is let go when the wide one has enough points for its size.
    this.over.show(inside);
    this.over.clip = { node: this.rim, w: OCEAN.r * CAST.k * 2 * grip, h: OCEAN.r * CAST.k * 2 * grip, r: OCEAN.r * CAST.k * grip };
    this.over.fade(step(R, 520, 700));
    const at = c.aim(s, stage);
    settle(this.scene);
    stage.clear(lin(PAPER));
    stage.renderer.setRenderTarget(stage.sample);
    stage.renderer.render(this.scene, at);
    this.hand.draw(s, stage, ...REST);
  }
  draw(s, stage) {
    const x = s.x;
    if (x >= S.outMac) { this.leave(s, stage, x); return; }
    for (const m of [this.view, this.live, ...this.labels, ...this.shadows]) m.visible = true;
    for (const l of this.lines) for (const m of l.all) m.visible = true;
    const inside = x > HIT.ocean - 2 ? stage.still(this.sea, S.sea) : null;
    const d = stream(x);
    const apart = smoother(span(x, 304, 346));
    if (s.i === 0) {
      const m = mood(x);
      const look = [clamp((d.x - 0.95) * 0.7, -0.45, 0.45), clamp((0.15 - d.y) * 0.6, -0.42, 0.35)];
      this.webcam.draw(stage, { ...m, look, turn: look[0] * 0.5 });
      this.copy.set(d, x, { still: stage.bare });
      this.small.draw(stage);
    }
    const menu = outCubic(span(x, HIT.effects, HIT.effects + 9)) * (1 - span(x, 1e5, 1e5 + 1));
    this.place(x, apart);
    this.set(x, stage, { menu, level: 0.35 + 0.3 * Math.abs(Math.sin(x * 0.21)) });
    // The picture that goes out comes out of the small one in the window.
    const [px, py] = onCast({ x: PREVIEW.x + PREVIEW.w / 2, y: PREVIEW.y + PREVIEW.h / 2 });
    const u = x < HIT.live ? 0 : smoother(span(x, HIT.live + 2, 344));
    const k0 = (PREVIEW.w * CAST.k * this.desk.scale.x) / APP.w;
    const from = [this.desk.position.x + (px - W / 2) * this.desk.scale.x, this.desk.position.y + (H / 2 - py) * this.desk.scale.x];
    const v = this.view;
    v.visible = x >= HIT.live;
    v.scale.setScalar(Math.exp(mix(Math.log(k0), Math.log(SLOT.w / APP.w), u)) * (1 + 0.16 * Math.sin(Math.PI * u)));
    v.position.set(mix(from[0], SLOT.x, u), mix(from[1], SLOT.y, u) + 60 * Math.sin(Math.PI * u), 0);
    v.rotation.z = -0.05 * Math.sin(Math.PI * u);
    v.set(d, x, { still: stage.bare });
    [this.desk, v].forEach((g, i) => { const m = this.shadows[i]; m.position.set(g.position.x, g.position.y - 26 * apart, 0); m.scale.setScalar(i ? (g.scale.x * APP.w) / W : g.scale.x); m.fade(i ? u : apart); });
    // Lines do what they say: they go in and out with the view.
    this.labels.forEach((m, i) => m.fade(step(x, 330 + 6 * i, 344 + 6 * i)));
    this.live.visible = x > 340;
    for (const m of this.live.children) m.fade?.(step(x, 340, 350));
    this.dot.scale.setScalar(0.9 + 0.22 * Math.exp(-((x - HIT.live) % 60) / 14));
    for (const l of this.lines) for (const m of l.all) {
      const t = (x - l.from - m.k * 0.62) / FPS;
      const gone = inQuad(span(x, l.to - 9 + m.k * 0.14, l.to + 1 + m.k * 0.14));
      const e = spring(t, 3.4, 0.62);
      const big = 1 + 0.15 * (d.zoom - 1);
      m.scale.setScalar(big * (m.hot ? 1 : 1));
      m.position.set(m.home[0] * big, -352 + (m.home[1] + 352) * big - 60 * (1 - e) - 40 * gone - 12 * (big - 1) * 10 * 0.3, 0);
      m.fade(clamp(t * 14) * (1 - gone));
    }
    // The camera.
    const c = this.cam;
    const z = Math.exp(this.zoom(x));
    c.look.set(this.cx(x), this.cy(x), 0);
    c.pos.set(this.cx(x), this.cy(x), full(FOV) / z);
    const q = inCubic(span(x, HIT.ocean + 6, S.sea));
    const ks = this.desk.scale.x;
    const gate = { at: vec(this.desk.position.x + (SEA[0] - W / 2) * ks, this.desk.position.y + (H / 2 - SEA[1]) * ks, 0), out: vec(0, 0, 1), tall: OCEAN.r * CAST.k * ks * 2 * 0.4903 };
    if (q > 0) dive(c, gate, { pos: c.pos.clone(), look: c.look.clone() }, q, smooth(clamp(q * 1.5)));
    c.lens = 0;
    // The swatch turns out to be a hole with the sea in it.
    this.hole.visible = x >= HIT.ocean;
    if (inside) { this.hole.show(inside); const cw = 1 / 0.8716; const ch = 1 / 0.4903; this.hole.u.crop.value.set(0.5 - cw / 2, 0.5 - ch / 2, cw, ch); this.hole.fade(step(x, HIT.ocean + 2, HIT.ocean + 22)); }
    const at = c.aim(s, stage);
    settle(this.scene);
    stage.clear(lin(PAPER));
    // The click that goes live is felt in every corner of the screen.
    const beat = x - HIT.live;
    if (beat >= 0 && beat < 50) { const [a, b] = START; wave.at.value.set(this.desk.position.x + (a - W / 2) * ks, this.desk.position.y + (H / 2 - b) * ks, 0, beat * 40 * ks); wave.how.value.set(-64 * Math.exp(-beat / 20) * ks, 150 * ks, 0.7, 0); }
    stage.renderer.setRenderTarget(stage.sample);
    stage.renderer.render(this.scene, at);
    wave.how.value.x = 0;
    // The pointer, always the same size, but a little smaller on a small screen.
    const [a, b] = pointer(x);
    const spot = c.spot(vec(this.desk.position.x + (a - W / 2) * ks, this.desk.position.y + (H / 2 - b) * ks, 0), stage);
    const hold = smooth(span(x, HIT.ocean + 8, S.sea - 10));
    const p = spot.map((v, i) => mix(v, NEXT[i], hold));
    const size = mix(1, 0.58, apart) + 0.42 * smooth(span(x, 748, 792)) * apart;
    const rings = [HIT.live, HIT.effects, HIT.ocean].filter((f) => x >= f && x < f + 30).map((f) => { const [i, j] = pointer(f); return [x - f, ...c.spot(vec(this.desk.position.x + (i - W / 2) * ks, this.desk.position.y + (H / 2 - j) * ks, 0), stage), 0xffffff, f === HIT.live ? 420 : 130]; });
    this.hand.draw(s, stage, p[0], p[1], { press: pressed(x, PRESSES), size, rings });
  }
}

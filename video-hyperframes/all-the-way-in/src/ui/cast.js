// The BloodCast window, 640 by 520 points, from app/view.blood, app/theme.blood and app/effects.blood.
import { Panel, mark } from '../engine/flat.js';
import { Digits } from '../kit/window.js';
import { ICONS } from './icons.js';

export const C = { back: 0x161617, surface: 0x212123, raised: 0x2a2a2d, ink: 0xf5f5f7, dim: 0x98989f, red: 0xff3b30, green: 0x30d158, orange: 0xff9f0a, well: 0x1c1c1e };
export const W = 640;
export const H = 520;
export const GO = { x: 476, y: 456, w: 148, h: 44 };
export const LIVE = { x: 520, y: 16.5 };
export const PREVIEW = { x: 16, y: 44, w: 608, h: 342 };

export class CastWindow extends Panel {
  constructor({ n = 6 } = {}) {
    super(W, H);
    this.shadow = this.box(6, 34, W - 12, H - 10, { r: 20, blur: 58, fill: 0, a: 0.75 });
    this.plate = this.box(0, 0, W, H, { r: 18, fill: C.back, rim: 1, edgeA: 0.13, fine: true });
    // Every control is its own panel, so it can move by itself. `bits` lists them.
    this.bits = [];
    const bit = (x, y, w, h) => { const p = this.panel(x, y, w, h, 0.01); p.home = p.position.clone(); this.bits.push(p); return p; };
    const key = (p, w, h, fill = C.surface) => p.box(0, 0, w, h, { r: 8, fill, rim: 1 });

    const head = bit(0, 0, 230, 40);
    [0xec6a5e, 0xf4bf4f, 0x61c554].forEach((c, i) => head.disc(16 + 23 * i, 16, 7, { fill: c }));
    head.put(mark(7.7), 89, 16.4);
    head.text('uis', 'BloodCast', 13, 105.5, 16.6, C.ink, { n });

    this.status = bit(500, 0, 100, 40);
    this.dot = this.status.disc(LIVE.x - 500, LIVE.y, 3.5, { fill: C.red });
    this.liveText = this.status.text('uis', 'LIVE', 12, 29.4, 16.6, C.red, { n: 8 });
    this.clocks = this.status.panel(58, 0, 42, 40);
    this.paused = bit(430, 0, 80, 40);
    this.paused.icon(ICONS.eyeOff, 14, 13, 16.6, C.orange);
    this.paused.text('uim', 'Paused', 12, 28, 16.6, C.orange, { n });
    const gear = bit(599, 1, 30, 32);
    gear.icon(ICONS.gear, 17, 15, 15.6, C.dim);

    this.well = this.box(PREVIEW.x, PREVIEW.y, PREVIEW.w, PREVIEW.h, { r: 12, fill: C.well, rim: 1, fine: true });
    this.picture = this.panel(PREVIEW.x, PREVIEW.y, PREVIEW.w, PREVIEW.h, 0.02);
    this.picture.clipTo(this.well, PREVIEW.w - 2, PREVIEW.h - 2, 11);

    const y = 404;
    const source = bit(16, y, 196, 38);
    key(source, 196, 38);
    source.icon(ICONS.window, 17, 20.5, 19, C.ink);
    source.text('uim', 'Drums', 13, 39, 19, C.ink, { n });
    source.icon(ICONS.pick, 11, 178, 19, C.dim);
    const cam = bit(220, y, 68, 38);
    key(cam, 68, 38);
    cam.icon(ICONS.camera, 17, 21, 19, C.ink);
    cam.icon(ICONS.down, 9, 53, 19, C.dim);
    const mic = bit(296, y, 112, 38);
    key(mic, 112, 38);
    mic.icon(ICONS.mic, 16, 20, 19, C.ink);
    this.level = [0, 1, 2, 3, 4].map((i) => [mic.box(41 + 5.5 * i, 16 - i, 3, 6 + 2 * i, { r: 1.5, fill: 0xffffff, a: 0.14 }), mic.box(41 + 5.5 * i, 16 - i, 3, 6 + 2 * i, { r: 1.5, fill: i === 4 ? C.orange : C.green })][1]);
    mic.icon(ICONS.down, 9, 97, 19, C.dim);
    const sound = bit(416, y, 38, 38);
    key(sound, 38, 38);
    sound.icon(ICONS.sound, 16.5, 19, 19, C.ink);
    const fx = bit(462, y, 98, 38);
    key(fx, 98, 38);
    fx.icon(ICONS.zoom, 16, 23, 19, C.ink);
    fx.text('uim', 'Effects', 13, 41, 19, C.ink, { n });
    const eye = bit(586, y, 38, 38);
    key(eye, 38, 38);
    this.eye = eye.icon(ICONS.eyeOff, 17, 19, 19, C.dim);
    this.eyeOn = eye.icon(ICONS.eyeOff, 17, 19, 19, C.orange).fade(0);

    const f = 456;
    // Before it is live: where to, and how good.
    this.idle = [];
    const dest = bit(16, f, 196, 44);
    key(dest, 196, 44);
    dest.text('uim', 'X, YouTube, Twit…', 13, 11, 22, C.ink, { n });
    dest.icon(ICONS.pick, 11, 178, 22, C.dim);
    const quality = bit(220, f, 112, 44);
    key(quality, 112, 44);
    quality.text('uim', '1080p30', 13, 11, 22, C.ink, { n });
    quality.icon(ICONS.pick, 11, 94, 22, C.dim);
    this.idle.push(dest, quality);
    this.live = [];
    const places = bit(16, f, 112, 44);
    key(places, 112, 44);
    places.text('uim', '4 of 4 live', 13, 11, 22, C.ink, { n });
    places.icon(ICONS.pick, 11, 94, 22, C.dim);
    this.live.push(places);
    [['9.0 Mbps', 'Sending', C.ink, 142, 72], ['Good', 'Health', C.green, 222, 40], ['0', 'Dropped', C.ink, 276, 48]].forEach(([a, b, c, x, w]) => {
      const p = bit(x, f, w, 44);
      p.text('uim', a, 13, 0, 15.6, c, { n });
      p.text('ui', b, 11, 0, 31, C.dim, { n });
      this.live.push(p);
    });
    const rec = this.rec = bit(340, f, 72, 44);
    key(rec, 72, 44);
    rec.icon(ICONS.record, 18.5, 22, 22, C.ink);
    rec.icon(ICONS.down, 9, 57, 22, C.dim);

    this.go = bit(GO.x, GO.y, GO.w, GO.h);
    this.goFace = this.go.box(0, 0, GO.w, GO.h, { r: 8, fill: C.red, fine: true });
    this.goText = this.go.text('uis', 'Start Streaming', 13, GO.w / 2, GO.h / 2, 0xffffff, { align: 0.5, n: 10 });
    this.stop = bit(GO.x, GO.y, GO.w, GO.h);
    key(this.stop, GO.w, GO.h);
    this.stop.icon(ICONS.stop, 13, 55, 22, C.red);
    this.stop.text('uis', 'Stop', 13, 71, 22, C.ink, { n });
    this.time = this.clocks.put(new Digits('uim', 12, C.ink, '0:00', { wrap: [10, 6, 10] }), 15, 16.6);
    this.menu = this.add(effects()) && this.children[this.children.length - 1];
    this.menu.position.set(304.5 + 162 - W / 2, H / 2 - 38 - 180, 0.05);
  }
  /** Live since `t` seconds, or not yet if that is below 0. `menu` is how far the Effects menu is open. */
  set(t, { menu = 0, sea = false, press = 0, level = 0.5 } = {}) {
    const on = t >= 0;
    this.status.visible = on;
    this.paused.visible = false;
    for (const m of this.idle) m.visible = !on;
    for (const m of this.live) m.visible = on;
    this.rec.visible = true;
    this.go.visible = !on;
    this.stop.visible = on;
    this.go.scale.setScalar(1 - 0.05 * press);
    if (on) { const k = Math.floor(t); this.time.set([Math.floor(k / 60), Math.floor((k % 60) / 10), k % 10]); this.dot.fade(0.55 + 0.45 * Math.cos(t * Math.PI * 2) ** 2); }
    this.hear(level);
    this.menu.visible = menu > 0;
    this.menu.scale.setScalar(0.96 + 0.04 * menu);
    this.menu.pick(sea);
  }

  /** `v` is 0 to 1, lighting the bars one by one. */
  hear(v) { this.level.forEach((m, i) => { m.visible = v >= ((i + 0.5) / 5) * 0.9; }); }
}

/** The Effects menu, 324 by 360 points, from app/effects.blood. */
function effects() {
  const m = new Panel(324, 360);
  const n = 8;
  m.box(4, 12, 316, 356, { r: 14, blur: 24, fill: 0, a: 0.45 });
  m.box(0, 0, 324, 360, { r: 12, fill: C.surface, rim: 1, edgeA: 0.16 });
  const toggle = (y, on) => { m.box(280, y - 9, 30, 18, { r: 9, fill: on ? C.green : 0x48484c }); m.disc(on ? 301 : 289, y, 7, { fill: 0xffffff }); };
  const words = (t, y) => m.text('ui', t, 13, 14, y, C.ink, { n });
  const pick = (list, on, x, y, w) => { const each = (w - 4 - 2 * (list.length - 1)) / list.length; m.box(x, y - 15, w, 30, { r: 8, fill: C.back }); list.forEach((t, i) => { const a = x + 2 + i * (each + 2); if (i === on) m.box(a, y - 13, each, 26, { r: 6, fill: 0x3a3a3e }); m.text('uim', t, 12.5, a + each / 2, y, i === on ? C.ink : C.dim, { align: 0.5, n }); }); };
  const rule = (y) => m.box(14, y, 296, 1, { fill: 0x38383b });
  words('Smart zoom', 22.5); toggle(22, true);
  pick(['Clicks', 'Cursor', 'Code'], 0, 15, 57, 294);
  words('Zoom', 92.5); m.box(129, 90.5, 130, 3, { r: 1.5, fill: 0x48484c }); m.box(129, 90.5, 36, 3, { r: 1.5, fill: C.ink }); m.disc(165, 92, 7, { fill: 0xffffff }); m.text('uim', '1.7×', 12, 309, 92.5, C.dim, { align: 1, n });
  rule(114);
  words('Cursor', 139); pick(['Native', 'Smooth', 'Large', 'Spotlight'], 0, 57.5, 139, 256);
  words('Show clicks', 174); toggle(174, true);
  words('Show keyboard shortcuts', 207); toggle(207, false);
  rule(229);
  words('Layout', 254.5);
  const page = (x, on, parts) => { if (on) m.box(x - 17, 240, 34, 28, { r: 6, fill: 0x3a3a3e }); const w = x > 290 ? 11 : 28; m.box(x - w / 2, 245.5, w, 17, { r: 2.5, fill: 0x55555a }); for (const [a, b, c, d, hex] of parts) m.box(x - w / 2 + a * w, 245.5 + b * 17, c * w, d * 17, { r: 1, fill: hex }); };
  page(126.5, true, [[0, 0, 1, 1, C.ink]]);
  page(160.5, false, [[0.12, 0.12, 0.76, 0.76, C.ink]]);
  page(194.5, false, [[0.03, 0.08, 0.81, 0.83, C.ink], [0.74, 0.62, 0.23, 0.35, C.red]]);
  page(228.5, false, [[0.03, 0.18, 0.63, 0.63, C.ink], [0.69, 0.18, 0.28, 0.63, C.red]]);
  page(262.5, false, [[0, 0, 1, 1, C.dim], [0.51, 0.47, 0.46, 0.46, C.ink]]);
  page(297.5, false, [[0.02, 0.09, 0.96, 0.36, C.ink], [0.02, 0.47, 0.96, 0.44, C.red]]);
  words('Background', 291.5);
  const dots = {};
  [['none', 118.5, 0x2a2a2d], ['graphite', 148.5, 0x3a3a40], ['ember', 178.5, 0xe2574c], ['ocean', 208.5, 0x3e7cb1], ['blur', 238.5, 0x2a2a2d], ['desktop', 268.5, 0x2a2a2d], ['picture', 298.5, 0x2a2a2d]].forEach(([k, x, hex]) => { const d = dots[k] = m.disc(x, 291, 10, { fill: hex, rim: 1, edge: 0xffffff, edgeA: 0.3 }); d.hex = hex; });
  m.icon('<circle cx="12" cy="12" r="8"/><path d="M6.500 17.500l11-11"/>', 13, 118.5, 291, C.ink);
  m.put(mark(5.6, { hex: C.ink }), 238.5, 291);
  m.icon('<rect x="4" y="5" width="16" height="11" rx="2" fill="#000"/><path d="M9 20h6"/>', 12, 268.5, 291, C.ink);
  m.icon('<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M5 17l5-5 4 4 2-2 3 3"/>', 12, 298.5, 291, C.ink);
  rule(315);
  words('More…', 338.5); m.icon('<path d="M9 5l7 7-7 7" stroke-width="2.4"/>', 11, 302, 338, C.dim);
  m.pick = (sea) => { const [a, b] = sea ? [dots.none, dots.ocean] : [dots.ocean, dots.none]; for (const [d, on] of [[a, false], [b, true]]) { d.u.rim.value = on ? 2 : 1; d.u.edge.value.w = on ? 1 : 0.3; } };
  m.pick(false);
  return m;
}
/** Where the swatch called Ocean is, from the top left of the window. */
export const OCEAN = { x: 304.5 + 208.5, y: 38 + 291, r: 10 };
export const EFFECTS = { x: 462 + 49, y: 404 + 19 };
/** The part of the title bar one can take hold of. */
export const EDGE = { x: 120, y: 300 };

/** The floating controls while live, 272 by 44 points, from draw_floating in app/view.blood. */
export class Floating extends Panel {
  constructor() {
    super(272, 44);
    this.box(2, 8, 268, 44, { r: 12, blur: 14, fill: 0, a: 0.4 });
    this.box(0, 0, 272, 44, { r: 12, fill: C.surface, rim: 1, edgeA: 0.16 });
    this.disc(15.5, 22, 3.5, { fill: C.red });
    this.time = this.put(new Digits('uim', 12, C.ink, '0:00', { wrap: [10, 6, 10] }), 40, 22);
    [[ICONS.mic, 13, C.ink], [ICONS.camera, 15, C.ink], ['<rect x="2.6" y="5" width="18.8" height="14" rx="2.6"/><circle cx="12" cy="10.600" r="2.200"/><path d="M8 17c.6-2.400 2-3.400 4-3.400s3.400 1 4 3.400"/>', 16, C.dim], [ICONS.eyeOff, 15, C.dim], [ICONS.stop, 12, C.red]].forEach(([i, size, c], k) => this.icon(i, size, 272 - 6 - 16 - 36 * (4 - k), 22, c));
  }
  set(t) { const k = Math.max(0, Math.floor(t)); this.time.set([Math.floor(k / 60), Math.floor((k % 60) / 10), k % 10]); }
}

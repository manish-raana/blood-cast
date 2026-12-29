// The BloodCast window, 640 by 520 points, from app/view.blood and app/theme.blood.
import * as THREE from 'three';
import { Panel, dropShape, LENS } from '../engine/flat.js';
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
    const logo = head.panel(82, 6, 14, 20);
    logo.put(dropShape(5.05, C.red), 7, 13.2);
    logo.disc(7, 13.2, 5.05 * LENS * 1.12, { fill: 0xffffff });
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
    source.text('uim', 'Tea Timer', 13, 39, 19, C.ink, { n });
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
    dest.text('uim', 'Local test', 13, 11, 22, C.ink, { n });
    dest.icon(ICONS.pick, 11, 178, 22, C.dim);
    const quality = bit(220, f, 112, 44);
    key(quality, 112, 44);
    quality.text('uim', '1080p30', 13, 11, 22, C.ink, { n });
    quality.icon(ICONS.pick, 11, 94, 22, C.dim);
    this.idle.push(dest, quality);
    this.live = [];
    [['9.0 Mbps', 'Sending', C.ink, 18, 72], ['Good', 'Health', C.green, 112, 40], ['0', 'Dropped frames', C.ink, 174, 100]].forEach(([a, b, c, x, w]) => {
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
    this.times = new Map();
  }

  /** The time next to LIVE. */
  clock(text) {
    for (const m of this.times.values()) m.visible = false;
    if (!this.times.has(text)) this.times.set(text, this.clocks.text('uim', text, 12, 2, 16.6, C.ink, { n: 6 }));
    this.times.get(text).visible = true;
  }
  /** `v` is 0 to 1, lighting the bars one by one. */
  hear(v) { this.level.forEach((m, i) => { m.visible = v >= ((i + 0.5) / 5) * 0.9; }); }
}

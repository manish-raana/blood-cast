// The BloodCast window, 640 by 520 points, from app/view.blood, app/panels.blood, app/theme.blood and app/effects.blood, in every
// state this film needs. Positions, sizes, colours and words are the app's own.
import { Panel, box, mark, photo } from '../engine/flat.js';
import { Digits } from '../kit/window.js';
import { over } from '../engine/stage.js';
import { clamp, mix, outCubic, smooth, span, step } from '../engine/ease.js';
import { FPS, HIT, LIVE, UI } from '../timing.js';
import { AT, CAST, FORM, PICKER } from '../places.js';
import { pointer } from '../pointer.js';
import { pressed } from '../press.js';
import { loud } from '../say.js';
import { NAMES, appIcon } from './apps.js';
import { ICONS } from './icons.js';

export const C = { back: 0x161617, surface: 0x212123, raised: 0x2a2a2d, chosen: 0x3a3a3e, ink: 0xf5f5f7, dim: 0x98989f, faint: 0x6e6e73, red: 0xff3b30, green: 0x30d158, orange: 0xff9f0a, well: 0x1c1c1e };
const [W, H] = [640, 520];
export const PREVIEW = { x: 16, y: 44, w: 608, h: 342 };
const N = 8;
const RECORD = HIT.tape;

/** Opens in 9 frames from `a`, closes in 6 from `b`. */
const shown = (t, a, b) => outCubic(span(t, a, a + 10)) * (1 - smooth(span(t, b, b + 7)));
/** Which of a list of [frame, value] holds at `t`, and how far it has come there in the app's 150 ms. */
const now = (t, list) => { let i = 0; while (i < list.length - 1 && t >= list[i + 1][0]) i++; return { v: list[i][1], was: list[Math.max(0, i - 1)][1], u: smooth(span(t, list[i][0], list[i][0] + 9)) }; };

/** A row of choices with one of them chosen. */
class Segments extends Panel {
  constructor(list, w) {
    super(w, 30);
    this.each = (w - 4 - 2 * (list.length - 1)) / list.length;
    this.box(0, 0, w, 30, { r: 8, fill: C.back });
    this.on = this.box(0, 2, this.each, 26, { r: 6, fill: C.chosen });
    this.list = list.map((s, i) => this.text('uim', s, 12.5, this.mid(i), 15.2, C.dim, { align: 0.5, n: N }));
  }
  mid(i) { return 2 + this.each / 2 + i * (this.each + 2); }
  /** `s` is what `now` gives. */
  pick({ v, was, u }) {
    this.on.position.x = mix(this.mid(was), this.mid(v), u) - this.w / 2;
    this.list.forEach((m, i) => m.ink(i === v ? over(C.ink, C.dim, u) : i === was ? over(C.dim, C.ink, u) : C.dim));
  }
}

/** A sheet over the window. */
class Sheet extends Panel {
  constructor(w, h) {
    super(w, h);
    this.shade = this.box(0, 8, w, h, { r: 14, blur: 24, fill: 0, a: 0.5 });
    this.card = this.box(0, 0, w, h, { r: 12, fill: C.surface, rim: 1, edgeA: 0.12 });
  }
  /** Its height may change; its top stays where it is. */
  tall(h) { for (const [m, y] of [[this.shade, 8], [this.card, 0]]) { m.size(this.w, h); m.position.y = this.h / 2 - y - h / 2; } }
}

export class CastWindow extends Panel {
  /** `shot` is a texture of what would go out. */
  constructor(shot) {
    super(W, H);
    this.box(6, 34, W - 12, H - 10, { r: 20, blur: 58, fill: 0x1a0d08, a: 0.55 });
    this.box(0, 5, W, H, { r: 18, blur: 10, fill: 0x1a0d08, a: 0.35 });
    this.plate = this.box(0, 0, W, H, { r: 18, fill: C.back, rim: 1, edgeA: 0.16 });
    this.buttons = [];
    const button = (on, x, y, w, h, { fill = C.surface, hot = C.raised, rim = 1, clicks = [], sheet = null, area = [x, y, w, h] } = {}) => {
      const p = on.panel(x, y, w, h);
      p.face = p.box(0, 0, w, h, { r: 8, fill, rim, edgeA: 0.08 });
      Object.assign(p, { fill, hot, clicks, sheet, area });
      this.buttons.push(p);
      return p;
    };
    const group = () => { const g = new Panel(W, H); this.add(g); return g; };

    // The top.
    [0xec6a5e, 0xf4bf4f, 0x61c554].forEach((c, i) => this.disc(16 + 23 * i, 16, 7, { fill: c }));
    this.put(mark(7.7), 89, 16.4);
    this.text('uis', 'BloodCast', 13, 105.5, 16.6, C.ink, { n: N });
    this.icon(ICONS.gear, 17, 614, 16.6, C.dim);
    this.calling = group();
    this.turning = this.calling.disc(520, 16.5, 5.6, { hole: 1.7, turn: 0.72, fill: C.dim });
    this.calling.text('uim', 'Connecting', 12, 532, 16.6, C.dim, { n: N });
    this.live = group();
    this.dot = this.live.disc(520, 16.5, 3.5, { fill: C.red });
    this.live.text('uis', 'LIVE', 12, 529.4, 16.6, C.red, { n: N });
    this.clock = this.live.put(new Digits('uim', 12, C.ink, '0:00', { wrap: [10, 6, 10] }), 573, 16.6);

    // The picture.
    this.well = this.box(PREVIEW.x, PREVIEW.y, PREVIEW.w, PREVIEW.h, { r: 12, fill: C.well, rim: 1 });
    this.nothing = group();
    this.nothing.icon(ICONS.display, 36, 320, 191, C.faint);
    const choose = button(this.nothing, 256, 222, 128, 34, { clicks: [UI.choose], fill: 0x29292c, hot: 0x3a3a3e });
    choose.text('uim', 'Choose a screen', 13, 64, 17.2, C.ink, { align: 0.5, n: N });
    this.picture = this.panel(PREVIEW.x, PREVIEW.y, PREVIEW.w, PREVIEW.h);
    this.picture.clipTo(this.well, PREVIEW.w - 2, PREVIEW.h - 2, 11);
    this.shot = this.picture.photo(shot, 0, 0, PREVIEW.w, PREVIEW.h);

    // What goes in.
    const y = 404;
    const source = button(this, 16, y, 196, 38);
    source.icon(ICONS.display, 17, 20.5, 19, C.ink);
    this.sourceNone = source.text('uim', 'Choose a screen', 13, 39, 19.2, C.ink, { n: N });
    this.sourceOn = source.text('uim', 'Built-in Display', 13, 39, 19.2, C.ink, { n: N });
    source.icon(ICONS.pick, 11, 178, 19, C.dim);
    const cam = button(this, 220, y, 68, 38);
    cam.icon(ICONS.camera, 17, 21, 19, C.ink);
    cam.icon(ICONS.down, 9, 53, 19, C.dim);
    const mic = button(this, 296, y, 112, 38);
    mic.icon(ICONS.mic, 16, 20, 19, C.ink);
    this.bars = [0, 1, 2, 3, 4].map((i) => [mic.box(41 + 5.5 * i, 16 - i, 3, 6 + 2 * i, { r: 1.5, fill: 0xffffff, a: 0.14 }), mic.box(41 + 5.5 * i, 16 - i, 3, 6 + 2 * i, { r: 1.5, fill: i === 4 ? C.orange : C.green })][1]);
    mic.icon(ICONS.down, 9, 97, 19, C.dim);
    button(this, 416, y, 38, 38).icon(ICONS.sound, 16.5, 19, 19, C.ink);
    const fx = button(this, 462, y, 98, 38);
    fx.icon(ICONS.zoom, 16, 23, 19, C.ink);
    fx.text('uim', 'Effects', 13, 41, 19.2, C.ink, { n: N });
    button(this, 586, y, 38, 38).icon(ICONS.eyeOff, 17, 19, 19, C.dim);

    // Where it goes.
    const f = 456;
    this.idle = group();
    const to = button(this.idle, 16, f, 196, 44, { clicks: [UI.add] });
    this.toNone = new Panel(196, 44);
    to.put(this.toNone, 98, 22);
    this.toNone.icon(ICONS.plus, 14, 20, 22, C.ink);
    this.toNone.text('uim', 'Add destination', 13, 36, 22.2, C.ink, { n: N });
    this.toOn = to.text('uim', 'YouTube', 13, 11, 22.2, C.ink, { n: N });
    this.toPick = to.icon(ICONS.pick, 11, 178, 22, C.dim);
    const quality = button(this.idle, 220, f, 112, 44);
    quality.text('uim', '1080p30', 13, 11, 22.2, C.ink, { n: N });
    quality.icon(ICONS.pick, 11, 94, 22, C.dim);
    this.rec = button(this, 340, f, 72, 44, { clicks: [RECORD] });
    this.rec.icon(ICONS.record, 18.5, 22, 22, C.ink);
    this.rec.icon(ICONS.down, 9, 57, 22, C.dim);
    this.start = button(this, 476, f, 148, 44, { fill: C.red, hot: 0xff5a4f, rim: 0, clicks: [HIT.start] });
    this.start.text('uis', 'Start Streaming', 13, 74, 22.2, 0xffffff, { align: 0.5, n: 10 });
    const pair = (on, a, b, c, x) => { on.text('uim', a, 13, x, f + 15.6, c, { n: N }); on.text('ui', b, 11, x, f + 31, C.dim, { n: N }); };
    this.wait = group();
    pair(this.wait, 'YouTube', 'Connecting to', C.ink, 18);
    button(this.wait, 476, f, 148, 44).text('uim', 'Cancel', 13, 74, 22.2, C.ink, { align: 0.5, n: N });
    this.sending = group();
    pair(this.sending, '9.0 Mbps', 'Sending', C.ink, 18);
    pair(this.sending, 'Good', 'Health', C.green, 112);
    pair(this.sending, '0', 'Dropped frames', C.ink, 174);
    const stop = button(this.sending, 476, f, 148, 44);
    stop.icon(ICONS.stop, 13, 55, 22, C.red);
    stop.text('uis', 'Stop', 13, 71, 22.2, C.ink, { n: N });
    this.taping = group();
    this.taping.text('ui', 'Recording. Nothing is being streamed.', 13, 18, f + 22.2, C.dim, { n: N });
    const tape = button(this.taping, 340, f, 86, 44);
    this.tapeDot = tape.icon(ICONS.stop, 13, 20, 22, C.red);
    this.tapeTime = tape.put(new Digits('uim', 13, C.ink, '0:00', { wrap: [10, 6, 10] }), 53, 22);

    // Over all of it.
    this.veiled = this.box(0, 0, W, H, { r: 18, fill: 0, a: 0.45 });
    this.sheets = [this.picker(button, shot), this.form(button)];
  }

  /** Displays, windows and apps. */
  picker(button, shot) {
    const s = this.add(new Sheet(PICKER.w, PICKER.h)).children.at(-1);
    s.position.set(0, H / 2 - PICKER.y - PICKER.h / 2, 0);
    s.kinds = s.put(new Segments(['Displays', 'Windows', 'Apps'], 270), 14 + 135, 26);
    s.icon(ICONS.close, 10, PICKER.w - 24, 26, C.dim);
    s.body = s.panel(6, 46, PICKER.w - 12, PICKER.h - 52);
    const card = (on, i, name, draw, { ring = false } = {}) => {
      const [x, y] = [8 + 190 * (i % 3), 6 + 142 * Math.floor(i / 3)];
      const p = button(on, x, y, 182, 134, { fill: C.surface, hot: C.raised, rim: 0, sheet: s, area: [PICKER.x + 6 + x, PICKER.y + 46 + y, 182, 134], clicks: ring ? [UI.card] : [] });
      const frame = p.box(2, 2, 178, 100, { r: 7, fill: C.back, rim: 1, edgeA: 0.08 });
      const inside = p.panel(2, 2, 178, 100);
      inside.clipTo(frame, 176, 98, 6);
      draw(inside);
      if (ring) p.ring = p.box(1, 1, 180, 102, { r: 8, hole: 2, fill: C.red });
      p.text('ui', name, 12, 91, 117.5, C.ink, { align: 0.5, n: N });
      return p;
    };
    const page = () => { const g = new Panel(s.body.w, s.body.h); s.body.add(g); return g; };
    const [a, b, c] = s.pages = [page(), page(), page()];
    s.display = card(a, 0, 'Built-in Display', (p) => p.photo(shot, 1.8, 1, 174.4, 98), { ring: true });
    s.other = card(a, 1, 'External Display', (p) => { s.wall = p.photo(null, 1.8, 1, 174.4, 98); });
    const mini = (fill, draw) => (p) => { p.box(21, 12, 136, 82, { r: 5, blur: 10, fill: 0, a: 0.5 }); p.box(19, 9, 140, 84, { r: 5, fill }); [0xec6a5e, 0xf4bf4f, 0x61c554].forEach((h, i) => p.disc(26 + 6 * i, 15, 1.8, { fill: h })); draw(p); };
    card(b, 0, 'Poster', mini(0xefece7, (p) => { p.box(33, 24, 112, 62, { r: 1.5, fill: 0xffffff }); p.put(mark(12, { inks: { dot: 0xffffff } }), 89, 62); }));
    card(b, 1, 'Ideas', mini(0xfffdf5, (p) => [28, 38, 48, 58, 68].forEach((y, i) => p.box(33, y, [70, 104, 92, 108, 48][i], 3, { r: 1.5, fill: i ? 0xd5cfc2 : 0x5a5448 }))));
    card(b, 2, 'blood-cast', mini(0x1a1a1d, (p) => [28, 37, 46, 55].forEach((y, i) => p.box(31, y, [84, 56, 100, 40][i], 3, { r: 1.5, fill: i % 2 ? 0x6e6e73 : 0xd8d8dc }))));
    card(b, 3, 'Downloads', mini(0xffffff, (p) => { p.box(19, 21, 34, 72, { fill: 0xeef1f5 }); for (let i = 0; i < 6; i++) p.box(62 + 30 * (i % 3), 30 + 28 * Math.floor(i / 3), 20, 16, { r: 3, fill: 0x62b4f4 }); }));
    card(b, 4, 'Mix', mini(0x2b2140, (p) => { for (let i = 0; i < 22; i++) { const h = 8 + 34 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6)); p.box(33 + 5.2 * i, 56 - h / 2, 3, h, { r: 1.5, fill: 0xb78cff }); } }));
    ['posters', 'globe', 'notes', 'music', 'folder', 'terminal'].forEach((k, i) => card(c, i, NAMES[k], (p) => p.put(appIcon(k, 56), 89, 50)));
    return s;
  }

  /** The form for a destination. */
  form(button) {
    const s = this.add(new Sheet(FORM.w, FORM.h)).children.at(-1);
    s.position.set(0, H / 2 - FORM.y - FORM.h / 2, 0);
    const [l, w] = [18, 364];
    s.text('uis', 'Add destination', 15, l, 25, C.ink, { n: 10 });
    s.kinds = s.put(new Segments(['X', 'YouTube', 'Twitch', 'Custom'], w), l + w / 2, 59);
    const field = (y, wide = w) => s.box(l, y, wide, 34, { r: 8, fill: C.back, rim: 1, edgeA: 0.08 });
    field(84);
    s.text('ui', 'Name (optional)', 13, l + 10, 101.2, C.faint, { n: N });
    field(128);
    s.servers = [['Server URL, rtmps://…', C.faint], ['rtmps://a.rtmps.youtube.com/live2', C.ink], ['rtmps://live.twitch.tv/app', C.ink], ['Server URL', C.faint]].map(([t, c]) => s.text('ui', t, 13, l + 10, 145.2, c, { n: N }));
    s.keyBox = field(172, 324);
    s.hint = s.text('ui', 'Stream key', 13, l + 10, 189.2, C.faint, { n: N });
    s.dots = Array.from({ length: 20 }, (_, i) => s.disc(l + 13 + 8 * i, 189, 2.3, { fill: C.ink }));
    s.caret = s.box(l + 10, 180.5, 1.4, 17, { fill: C.ink });
    s.icon(ICONS.eye, 16, l + 330 + 17, 189, C.dim);
    s.about = s.panel(0, 210, FORM.w, 40);
    s.about.text('ui', 'In X Live Studio, add an RTMP source and copy its URL', 12, l, 12, C.dim, { n: N });
    s.about.text('ui', 'and key. After you start here, press Go Live there.', 12, l, 27, C.dim, { n: N });
    s.foot = s.panel(0, 220, FORM.w, 32);
    const b = (x, w, t, o) => { const p = button(s.foot, x, 0, w, 32, { fill: C.surface, hot: C.raised, rim: 0, sheet: s, area: [FORM.x + x, FORM.y + 220, w, 32], ...o }); p.text('uim', t, 13, w / 2, 16.2, C.ink, { align: 0.5, n: N }); return p; };
    s.find = b(l - 8, 108, 'Find My Key', { clicks: [UI.find], hot: C.chosen });
    b(l + w - 72 - 8 - 66, 66, 'Cancel');
    b(l + w - 72, 72, 'Save', { fill: C.red, hot: 0xff5a4f, clicks: [UI.save] });
    return s;
  }

  /** The window on frame `t`. */
  set(t) {
    const [picker, form] = this.sheets;
    const open = [shown(t, UI.choose + 2, UI.card + 3), shown(t, UI.add + 2, UI.save + 3)];
    this.sheets.forEach((s, i) => { s.visible = open[i] > 0.01; s.veil = open[i]; s.scale.setScalar(0.95 + 0.05 * open[i]); });
    this.veiled.fade(Math.max(...open));
    const chosen = t >= UI.card + 3;
    const saved = t >= UI.save + 3;
    const calling = t >= HIT.start + 2 && t < LIVE;
    const live = t >= LIVE && t < 3000;
    const taping = t >= RECORD + 2;
    this.nothing.visible = this.sourceNone.visible = !chosen;
    this.sourceOn.visible = this.shot.visible = chosen;
    this.toNone.visible = !saved;
    this.toOn.visible = this.toPick.visible = saved;
    this.calling.visible = this.wait.visible = calling;
    this.live.visible = this.sending.visible = live;
    this.idle.visible = !calling && !live && !taping;
    this.start.visible = !calling && !live;
    this.rec.visible = !taping;
    this.taping.visible = taping;
    this.turning.rotation.z = -t * 0.17;
    const count = (d, s) => { const k = Math.max(0, Math.floor(s)); d.set([Math.floor(k / 60), Math.floor((k % 60) / 10), k % 10]); };
    if (live) { count(this.clock, (t - LIVE) / FPS); this.dot.fade(0.55 + 0.45 * Math.cos(((t - LIVE) / FPS) * Math.PI * 2) ** 2); }
    if (taping) { count(this.tapeTime, (t - RECORD) / FPS); }
    const hear = 0.12 + 0.95 * loud(t);
    this.bars.forEach((m, i) => { m.visible = hear >= (i + 0.6) / 5; });
    // Buttons know the pointer. It takes them a moment.
    const near = [0, 2, 4, 6, 8].map((k) => { const [x, y] = pointer(t - k); return [(x - CAST.x) / CAST.k, (y - CAST.y) / CAST.k, t - k]; });
    for (const p of this.buttons) {
      if (!p.clicks.length && !p.sheet) { const h = near.reduce((s, q) => s + inside(p.area, q), 0) / 5; p.face.ink(over(p.hot, p.fill, open[0] + open[1] > 0 ? 0 : h)); continue; }
      const h = near.reduce((s, q) => s + inside(p.area, q), 0) / 5;
      const mine = p.sheet ? p.sheet.visible : open[0] + open[1] < 0.02;
      p.face.ink(over(p.hot, p.fill, mine ? h : 0));
      if (p.clicks.length) p.scale.setScalar(1 - 0.045 * pressed(t, p.clicks));
    }
    if (picker.visible) {
      const k = now(t, [[0, 0], [UI.windows, 1], [UI.apps, 2], [UI.displays, 0]]);
      picker.kinds.pick(k);
      picker.pages.forEach((p, i) => { p.visible = i === k.v; p.veil = 0.25 + 0.75 * k.u; });
      picker.display.ring.fade(step(t, UI.card, UI.card + 2));
    }
    if (form.visible) {
      const k = now(t, [[0, 0], [UI.youtube, 1], [UI.twitch, 2], [UI.custom, 3], [UI.again, 1]]);
      form.kinds.pick(k);
      form.servers.forEach((m, i) => m.fade(i === k.v ? k.u : 0));
      // X explains itself, and needs more room for it.
      const x = k.v === 0 ? 1 : k.was === 0 ? 1 - k.u : 0;
      form.tall(FORM.h + 36 * x);
      form.foot.position.y = form.h / 2 - 236 - 36 * x;
      form.about.visible = x > 0.5;
      form.about.veil = clamp(2 * x - 1);
      form.find.visible = k.v !== 3;
      const at = t >= UI.key;
      form.keyBox.u.edge.value.w = at ? 0.34 : 0.08;
      form.hint.visible = t < UI.paste;
      form.caret.visible = at && ((t - UI.key) % 60) < 34;
      form.caret.position.x = 18 + 10 + (t >= UI.paste ? 8 * 20 + 2 : 0) - form.w / 2;
      form.dots.forEach((m, i) => { m.visible = t >= UI.paste + i * 0.2; });
    }
  }
}
const inside = ([x, y, w, h], [a, b]) => (a >= x && a <= x + w && b >= y && b <= y + h ? 1 : 0);

/** The Effects menu, 324 by 360 points, from app/effects.blood. */
export class Effects extends Panel {
  constructor() {
    super(324, 360);
    const n = 12;
    this.box(4, 12, 316, 356, { r: 14, blur: 34, fill: 0x2a1a12, a: 0.45 });
    this.box(0, 0, 324, 360, { r: 14, fill: C.surface, rim: 1, edgeA: 0.16 });
    const toggle = (y, on) => { this.box(280, y - 9, 30, 18, { r: 9, fill: on ? C.green : 0x48484c }); this.disc(on ? 301 : 289, y, 7, { fill: 0xffffff }); };
    // What is being talked about lights up.
    this.rows = [276.5, 239, 124].map((y) => this.box(6, y, 312, 30, { r: 9, fill: 0xffffff, a: 0.10 }));
    const words = (t, y) => this.text('ui', t, 13, 14, y, C.ink, { n });
    const rule = (y) => this.box(14, y, 296, 1, { fill: 0x38383b });
    words('Smart zoom', 22.5); toggle(22, true);
    const modes = this.put(new Segments(['Clicks', 'Cursor', 'Code'], 294), 15 + 147, 57);
    modes.pick({ v: 0, was: 0, u: 1 });
    words('Zoom', 92.5);
    this.box(129, 90.5, 130, 3, { r: 1.5, fill: 0x48484c });
    this.box(129, 90.5, 26, 3, { r: 1.5, fill: C.ink });
    this.disc(155, 92, 7, { fill: 0xffffff });
    this.text('uim', '1.6×', 12, 309, 92.5, C.dim, { align: 1, n });
    rule(114);
    words('Cursor', 139);
    this.cursor = this.put(new Segments(['Native', 'Smooth', 'Large', 'Spotlight'], 252), 58 + 126, 139);
    words('Show clicks', 174); toggle(174, false);
    words('Show keyboard shortcuts', 207); toggle(207, false);
    rule(229);
    words('Layout', 254.5);
    this.layout = this.box(0, 240, 34, 28, { r: 6, fill: C.chosen });
    const page = (x, parts) => { const w = x > 290 ? 11 : 28; this.box(x - w / 2, 245.5, w, 17, { r: 2.5, fill: 0x55555a }); for (const [a, b, c, d, hex] of parts) this.box(x - w / 2 + a * w, 245.5 + b * 17, c * w, d * 17, { r: 1, fill: hex }); };
    page(126.5, [[0, 0, 1, 1, C.ink]]);
    page(160.5, [[0.12, 0.12, 0.76, 0.76, C.ink]]);
    page(194.5, [[0.03, 0.08, 0.81, 0.83, C.ink], [0.74, 0.62, 0.23, 0.35, C.red]]);
    page(228.5, [[0.03, 0.18, 0.63, 0.63, C.ink], [0.69, 0.18, 0.28, 0.63, C.red]]);
    page(262.5, [[0, 0, 1, 1, C.dim], [0.51, 0.47, 0.46, 0.46, C.ink]]);
    page(297.5, [[0.02, 0.09, 0.96, 0.36, C.ink], [0.02, 0.47, 0.96, 0.44, C.red]]);
    words('Background', 291.5);
    this.dots = [[118.5, 0x2a2a2d], [148.5, 0x3a3a40], [178.5, 0xe2574c], [208.5, 0x3e7cb1], [238.5, 0x2a2a2d], [268.5, 0x2a2a2d], [298.5, 0x2a2a2d]].map(([x, hex]) => this.disc(x, 291, 10, { fill: hex, rim: 1, edge: 0xffffff, edgeA: 0.3 }));
    this.around = this.disc(118.5, 291, 12.6, { hole: 2, fill: 0xffffff });
    this.icon('<circle cx="12" cy="12" r="8"/><path d="M6.500 17.500l11-11"/>', 13, 118.5, 291, C.ink);
    this.put(mark(5.6, { hex: C.ink }), 238.5, 291);
    this.icon('<rect x="4" y="5" width="16" height="11" rx="2" fill="#000"/><path d="M9 20h6"/>', 12, 268.5, 291, C.ink);
    this.icon('<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M5 17l5-5 4 4 2-2 3 3"/>', 12, 298.5, 291, C.ink);
    rule(315);
    words('More…', 338.5); this.icon('<path d="M9 5l7 7-7 7" stroke-width="2.4"/>', 11, 302, 338, C.dim);
  }
  /** `on` is when each of the three is talked about: background, layout, cursor. */
  set(t) {
    const u = [HIT.ember, HIT.side, HIT.large].map((f) => smooth(span(t, f, f + 9)));
    const x = (m, a, b, k) => { m.position.x = mix(a, b, k) - this.w / 2; };
    x(this.around, 118.5, 178.5, u[0]);
    x(this.layout, 126.5, 228.5, u[1]);
    this.cursor.pick({ v: t >= HIT.large ? 2 : 0, was: 0, u: t >= HIT.large ? u[2] : 1 });
    const from = [HIT.ember - 38, HIT.side - 10, HIT.large - 10];
    this.rows.forEach((m, i) => m.fade(step(t, from[i], from[i] + 8) * (1 - step(t, (from[i + 1] ?? 1e5), (from[i + 1] ?? 1e5) + 8))));
  }
}
/** Where the three things are in the menu, for the ring a choice leaves. */
export const CHOICES = [[178.5, 291], [228.5, 254], [215.5, 139]];
export { box, photo, AT };

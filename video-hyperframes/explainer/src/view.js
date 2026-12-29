// One picture of that screen, anywhere in the frame: as the person sees it, or as viewers do. There is a single desktop, and it is
// drawn again for every picture that shows it.
import * as THREE from 'three';
import { Panel, box, disc, photo, settle, shape, wave } from './engine/flat.js';
import { clamp, inOutCubic, mix, smooth, span, step } from './engine/ease.js';
import { Picture } from './kit/picture.js';
import { Desk } from './desk.js';
import { DROP, onDrop } from './places.js';
import { dropShape } from './ui/posters.js';
import { stream } from './stream.js';
import { HIT, S, W, H } from './timing.js';
import { brand } from './brand.js';

export const FULL = { x: 0, y: 0, w: W, r: 0 };
/** Between two places. */
export const between = (a, b, u) => ({ x: mix(a.x, b.x, u), y: mix(a.y, b.y, u), w: mix(a.w, b.w, u), r: mix(a.r, b.r, u) });
const put = (m, x, y, w, h) => { m.position.set(x + w / 2 - W / 2, H / 2 - y - h / 2, 0); m.size?.(w, h); };
/** Nobody sees more than the message while this is on. */
export const hidden = (t) => t >= HIT.hide && t < HIT.show;
export const large = (t) => smooth(span(t, HIT.large, HIT.large + 9)) * (1 - span(t, S.private, S.private + 9));

/** What viewers see instead: from `privacyCard` in the app. */
export class Card extends Panel {
  constructor() {
    super(W, H);
    this.plate = this.box(0, 0, W, H, { fill: 0x161617 });
    const g = this.panel(0, 0, W, H);
    g.clipTo(this.plate, W, H, 0);
    g.disc(W / 2, H / 2, 560, { blur: 620, fill: 0x2f2f34, a: 0.95 });
    const d = g.put(shape(dropShape(onDrop(110, 162.5)), brand.main), W / 2, 463);
    d.scale.setScalar(66 / (305 * DROP.k));
    g.text('semi', 'Be right back.', 45, W / 2, 578, 0xf5f5f7, { align: 0.5, n: 16, track: -0.01 });
    this.inside = g;
  }
  round(r) { this.plate.u.r.value = r; this.inside.clip.r = r; }
}

export class View {
  constructor(webcam) {
    this.webcam = webcam;
    this.scene = new THREE.Scene();
    const add = (m) => { this.scene.add(m); return m; };
    this.under = add(box(1, 1, { blur: 90, fill: 0x4a3020, a: 0.36 }));
    this.contact = add(box(1, 1, { blur: 14, fill: 0x4a3020, a: 0.20 }));
    this.back = add(box(1, 1, { fill: 0xe2574c, fill2: 0x3b1220, dir: [0.7, -0.7] }));
    this.shade = add(box(1, 1, { blur: 50, fill: 0, a: 0.45 }));
    this.edge = add(new THREE.Object3D());
    this.slot = add(new THREE.Group());
    this.shot = new Picture(W, H, 0.7);
    this.desk = new Desk(this.shot.texture);
    this.slot.add(this.desk);
    // On my screen: the part of it that goes out.
    this.dim = add(new THREE.Group());
    this.dim.add(this.rest = box(1, 1, { hole: 2400, r: 2410, fill: 0x140a08, a: 0.34 }));
    this.seen = add(box(1, 1, { r: 12, fill: 0xffffff, a: 0, rim: 5, edge: brand.main, edgeA: 1 }));
    // The webcam.
    this.camShade = add(box(1, 1, { blur: 34, fill: 0, a: 0.4 }));
    this.face = add(photo(webcam.texture, 1, 1));
    this.white = add(box(1, 1, { fill: 0xffffff }));
    this.line = add(box(1, 1, { fill: 0xffffff, a: 0, rim: 2, edge: 0xffffff, edgeA: 0.24 }));
    this.card = add(new Card());
    this.now = null;
  }

  /**
   * Frame `t` in `rect` ({ x, y, w, r }, always 16:9). `mine` shows the screen itself: no zoom, no webcam, no message. `seen` draws what goes
   * out on it, `shadow` lays it on the page. `cast: false` leaves the app's window out.
   */
  set(t, rect, renderer, { mine = false, cast = true, seen = 0, shadow = 0, marks = true } = {}) {
    const { x, y, w, r } = rect;
    const h = (w * 9) / 16;
    const k = w / W;
    const d = stream(t);
    const big = mine ? 0 : large(t);
    const covered = !mine && hidden(t);
    const same = this.now && this.now.t === t && this.now.cast === cast && this.now.big === big && this.now.marks === marks;
    if (!covered && !same) { this.desk.set(t, renderer, { cast, large: big, marks }); this.now = { t, cast, big, marks }; }
    put(this.under, x + 20 * k, y + 50 * k, w - 40 * k, h - 10 * k);
    put(this.contact, x, y + 6, w, h);
    for (const [m, a] of [[this.under, 1], [this.contact, 1]]) { m.u.r.value = r; m.fade(a * shadow); }
    // The screen in the picture.
    const [fx, fy, fw, fh] = mine ? [x, y, w, h] : [x + d.frame[0] * w, y + d.frame[1] * h, d.frame[2] * w, d.frame[3] * h];
    const apart = mine ? 0 : clamp((1 - d.frame[2]) / 0.05);
    this.back.visible = apart > 0;
    put(this.back, x, y, w, h);
    this.back.u.r.value = r;
    const round = Math.max(r * (1 - apart), mine ? 0 : d.radius * h);
    this.shade.visible = apart > 0;
    put(this.shade, fx, fy + 0.012 * h, fw, fh);
    this.shade.u.r.value = round;
    this.shade.soft(0.045 * h);
    this.shade.fade(apart);
    const [zoom, left, top] = mine ? [1, 0, 0] : [d.zoom, d.left, d.top];
    this.slot.visible = !covered;
    const dk = (fw * zoom) / W;
    this.slot.scale.setScalar(dk);
    put(this.slot, fx + left * fw, fy + top * fh, W * dk, H * dk);
    put(this.edge, fx, fy, fw, fh);
    this.slot.clip = { node: this.edge, w: fw, h: fh, r: round };
    this.wave(t, dk);
    // What of it goes out.
    this.seen.visible = this.dim.visible = seen > 0.002;
    if (this.seen.visible) {
      const [a, b, c] = [-d.left / d.zoom, -d.top / d.zoom, 1 / d.zoom];
      const inset = 2.5;
      const box_ = [x + a * w + inset, y + b * h + inset, c * w - inset * 2, c * h - inset * 2];
      put(this.seen, ...box_);
      const rr = mix(12, Math.max(12, r - inset), clamp((c - 0.9) * 10));
      this.seen.u.r.value = rr;
      this.seen.fade(seen);
      const T = 2400;
      put(this.rest, box_[0] - T, box_[1] - T, box_[2] + 2 * T, box_[3] + 2 * T);
      this.rest.u.r.value = T + rr;
      this.rest.u.hole.value = T;
      this.rest.fade(seen);
      this.dim.clip = { node: this.edge, w: fw, h: fh, r: round };
    }
    // The webcam, and how it becomes the last piece of the logo.
    let [cx, cy, cw, ch] = [x + d.cam[0] * w, y + d.cam[1] * h, d.cam[2] * w, d.cam[3] * h];
    let cr = d.round * h;
    const land = mine ? 0 : inOutCubic(span(t, HIT.lens - 46, HIT.lens));
    if (land > 0) {
      const [lx, ly] = onDrop(110, 215);
      const R = 37.5 * DROP.k * dk;
      const to = [fx + left * fw + (lx + DROP.moved) * dk, fy + top * fh + ly * dk];
      const from = [cx + cw / 2, cy + ch / 2];
      cr = Math.exp(mix(Math.log(cr), Math.log(R), land));
      const [mx, my] = [mix(from[0], to[0], land), mix(from[1], to[1], land) + 90 * Math.sin(Math.PI * land)];
      [cx, cy, cw, ch] = [mx - cr, my - cr, cr * 2, cr * 2];
    }
    const cam = !mine && !covered && t < HIT.lens;
    for (const m of [this.camShade, this.face, this.line, this.white]) m.visible = cam;
    if (cam) {
      put(this.camShade, cx, cy + 0.008 * h, cw, ch);
      this.camShade.soft(0.03 * h);
      this.camShade.u.r.value = cr;
      this.camShade.fade(1 - land);
      put(this.face, cx, cy, cw, ch);
      this.face.u.size.value.set(cw, ch);
      this.face.u.r.value = cr;
      const a = Math.min(1, cw / ch);
      this.face.u.crop.value.set((1 - a) / 2, 0, a, 1);
      put(this.line, cx, cy, cw, ch);
      this.line.u.r.value = cr;
      this.line.u.rim.value = Math.max(1, 2.2 * k);
      put(this.white, cx, cy, cw, ch);
      this.white.u.r.value = cr;
      this.white.fade(smooth(span(land, 0.55, 1)));
    }
    this.card.visible = covered;
    if (covered) { this.card.scale.setScalar(k); put(this.card, x, y, w, h); this.card.round(r / k); }
    this.at = (px, py) => [fx + left * fw + px * dk, fy + top * fh + py * dk];
    this.k = dk;
    return this;
  }
  /** The clicks that matter are felt on the whole desktop. */
  wave(t, k) {
    let [on, at] = [null, 0];
    for (const [f, x, y, a] of WAVES) if (t >= f && t < f + 64) [on, at] = [[x, y, a], t - f];
    if (!on) { wave.how.value.x = 0; return; }
    const p = this.slot.position;
    wave.at.value.set(p.x + (on[0] - W / 2) * k, p.y + (H / 2 - on[1]) * k, 0, at * 34 * k);
    wave.how.value.set(-70 * on[2] * Math.exp(-at / 20) * k, 130 * k, 0.6, 0);
  }
  /** Draws it over what is there. */
  draw(stage, cam) {
    settle(this.scene);
    stage.renderer.setRenderTarget(stage.sample);
    stage.renderer.render(this.scene, cam);
    wave.how.value.x = 0;
  }
  /** Draws it into a texture. */
  into(stage, picture) {
    picture.draw(stage, this.scene);
    wave.how.value.x = 0;
    this.now = null;
  }
}
const [EX, EY] = onDrop(110, 215);
const WAVES = [[72, 964, 1028, 1], [HIT.start + 36, 1213, 948, 0.9], [HIT.lens, EX + DROP.moved, EY, 0.45]];
export { disc, step };

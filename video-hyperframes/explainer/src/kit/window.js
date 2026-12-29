// What interfaces are made of on screen: a window, a pointer that clicks, digits that roll. Rebuild the product's real
// screen from these, with the sizes, colours, words and icons from its own code. Everything is in the app's own
// units, from the top left, y down (see Panel in engine/flat.js). Give each control its own panel, so it can move.
import * as THREE from 'three';
import { Panel, box, disc, type, shape } from '../engine/flat.js';
import { metrics } from '../engine/type.js';
import { clamp, mix, outCubic, smooth, span, spring, step } from '../engine/ease.js';
import { FPS } from '../timing.js';

/** An empty window, `w` by `h`. Put things in `.body`, which is cut to its round corners. */
export class Window extends Panel {
  constructor(w, h, { r = 18, fill = 0x161617, edge = 0xffffff, edgeA = 0.13, bar = 0, barFill = null, dots = false, shadow = 0.6 } = {}) {
    super(w, h);
    if (shadow) { this.shadow = this.box(6, 34, w - 12, h - 10, { r: r + 2, blur: 58, fill: 0, a: shadow }); this.contact = this.box(0, 5, w, h, { r, blur: 12, fill: 0, a: shadow * 0.55 }); }
    this.plate = this.box(0, 0, w, h, { r, fill, rim: 1, edge, edgeA, fine: true });
    this.body = this.panel(0, 0, w, h, 0.02);
    this.body.clipTo(this.plate, w - 2, h - 2, r - 1);
    if (barFill !== null) this.body.box(0, 0, w, bar, { fill: barFill });
    if (dots) [0xff5f57, 0xf5bd4f, 0x34c14a].forEach((c, i) => this.body.disc(22 + 22 * i, bar / 2, 6.5, { fill: c }));
  }
}

let arrow;
/** The pointer: black with a white edge, its tip at its origin. */
export class Pointer extends THREE.Group {
  constructor(size = 1) {
    super();
    if (!arrow) {
      const pts = [[0, 0], [0, 17.2], [4.1, 13.4], [6.9, 19.9], [10.0, 18.5], [7.2, 12.2], [12.6, 12.0]].map(([x, y]) => new THREE.Vector2(x, -y));
      const n = pts.length;
      const fat = pts.map((b, i) => {
        const d1 = b.clone().sub(pts[(i + n - 1) % n]).normalize();
        const d2 = pts[(i + 1) % n].clone().sub(b).normalize();
        const nn = new THREE.Vector2(-(d1.y + d2.y), d1.x + d2.x).normalize();
        return b.clone().addScaledVector(nn, -1.35 * Math.min(2.3, 1 / Math.max(0.35, nn.dot(new THREE.Vector2(-d1.y, d1.x)))));
      });
      arrow = [new THREE.ShapeGeometry(new THREE.Shape(pts)), new THREE.ShapeGeometry(new THREE.Shape(fat))];
    }
    this.dark = box(15, 21, { r: 6, blur: 6, fill: 0, a: 0.35 });
    this.dark.position.set(6, -11.5, 0);
    this.add(this.dark, shape(arrow[1], 0xffffff), shape(arrow[0], 0x0b0b0c));
    this.size = size;
    this.scale.setScalar(size);
  }
  /** `trips` is [[from, to, x, y, bow], ...]: it leaves on one frame and is there on another, in a slight bow. `clicks` are frames. */
  go(x, start, trips, clicks = []) {
    let [px, py] = start;
    for (const [a, b, tx, ty, bow = 40] of trips) { const u = span(x, a, b); const e = u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2; px = mix(px, tx, e); py = mix(py, ty, e) + bow * Math.sin(Math.PI * e); }
    const at = clicks.reduce((m, c) => (Math.abs(c - x) < Math.abs(m - x) ? c : m), -1e6);
    const press = x < at ? step(x, at - 4, at) : 1 - spring((x - at) / FPS, 4.5, 0.6);
    this.position.set(px, py, this.position.z);
    this.scale.setScalar(this.size * (1 - 0.16 * press));
    return press;
  }
}

/** The ring a click leaves. Call `.at(frames since the click)`. */
export class Click extends THREE.Group {
  constructor(r = 60, hex = 0xffffff) { super(); this.r = r; this.add(this.ring = disc(1, { hole: 0.1, fill: hex })); }
  at(f, long = 30) {
    const u = clamp(f / long);
    const r = mix(6, this.r, outCubic(u));
    this.ring.size(r * 2, r * 2);
    this.ring.u.r.value = r;
    this.ring.u.hole.value = Math.max(0.6, this.r * 0.15 * (1 - u) ** 0.8);
    this.ring.fade(f >= 0 && u < 1 ? Math.min(1, 2.2 * (1 - u)) : 0);
  }
}

/**
 * A number whose digits roll, such as '0%' or '0:00'. `shape` is how it is written, a 0 for each digit; the rest stands
 * still. `.set([1, 2.5, 9])` gives each digit its place, and halves are half way. `.count(127.4)` rolls a whole number.
 */
export class Digits extends Panel {
  constructor(face, size, hex, form, { pitch = 1.2, wrap = [] } = {}) {
    const cap = metrics(face).cap * size;
    const wide = type(face, '0', size, hex).width;
    const parts = [...form].map((c) => ({ c, w: c === '0' ? wide : type(face, c, size, hex).width }));
    const w = parts.reduce((s, p) => s + p.w, 0);
    super(w, size * pitch);
    this.pitch = size * pitch;
    this.places = [];
    this.one = wide;
    this.clipTo(this, w + size * 0.2, cap * 1.42, 0);
    this.add(this.all = new THREE.Group());
    let x = -w / 2;
    for (const { c, w: cw } of parts) {
      if (c === '0') {
        const digits = Array.from({ length: 10 }, (_, d) => { const m = type(face, String(d), size, hex, { align: 0.5, n: 8 }); m.position.set(x + cw / 2, -cap / 2, 0); this.all.add(m); return m; });
        this.places.push({ digits, base: -cap / 2, many: wrap[this.places.length] ?? 10 });
      } else { const m = type(face, c, size, hex, { n: 8 }); m.position.set(x, -cap / 2, 0); this.all.add(m); }
      x += cw;
    }
  }
  set(v) {
    this.places.forEach((p, i) => p.digits.forEach((m, d) => {
      let k = d - v[i];
      k -= Math.round(k / p.many) * p.many;
      m.position.y = p.base - k * this.pitch;
      m.fade(d < p.many ? 1 - smooth(clamp((Math.abs(k) - 0.15) / 0.6)) : 0);
    }));
  }
  /** Each place turns only while the one to its right goes from 9 to 0. Empty places in front take no room: it stays centred. */
  count(n, { zeros = false } = {}) {
    const N = this.places.length;
    this.set(this.places.map((_, i) => { const unit = 10 ** (N - 1 - i); const low = n / unit; const whole = Math.floor(low + 1e-9); return i === N - 1 ? low % 10 : (whole + clamp((low - whole) * unit - (unit - 1))) % 10; }));
    if (zeros) return;
    let empty = 0;
    this.places.forEach((p, i) => { const gone = i < N - 1 ? clamp(10 ** (N - 1 - i) - n) : 0; if (gone > 0.5) p.digits.forEach((m) => m.fade(0)); empty += gone; });
    this.all.position.x = (-empty * this.one) / 2;
  }
}

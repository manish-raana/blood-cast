// Tea Timer, the small app in BloodCast's own README demo, laid out on a 1920 by 1080 canvas.
import * as THREE from 'three';
import { Panel, box, type, shape } from '../engine/flat.js';
import { metrics } from '../engine/type.js';
import { clamp, smooth } from '../engine/ease.js';

export const GRADIENTS = { Graphite: [0x3a3a40, 0x17171a], Ember: [0xe2574c, 0x3b1220], Ocean: [0x3e7cb1, 0x14233b], Stage: [0x161618, 0x040405] };
export const CORAL = 0xff5245;
const C = 0x7d7d83; // comments
const K = 0xff6156; // keywords
const T = 0x9fd0e0; // types
const N = 0xe8b567; // numbers and text
const P = 0x929298; // punctuation
const W = 0xececef;

export const CODE = [
  [['/// How long each tea likes to steep.', C]],
  [['namespace ', K], ['tea', W]],
  [],
  [['@derive', P], ['(', P], ['Copy', T], [', ', P], ['Eq', T], [', ', P], ['Show', T], [')', P]],
  [['pub enum ', K], ['Tea', T], [' { ', P], ['Green', T], [', ', P], ['Black', T], [', ', P], ['Herbal', T], [' }', P]],
  [],
  [['pub fn ', K], ['Tea', T], ['.', P], ['minutes', W], ['(', P], ['t', W], [': ', P], ['Tea', T], [') -> ', P], ['i32', T], [' {', P]],
  [['    match ', K], ['t', W], [' {', P]],
  [['        .', P], ['Green', T], [' => ', P], ['2', N, 'digit'], ['i32', N]],
  [['        .', P], ['Black', T], [' => ', P], ['3i32', N]],
  [['        .', P], ['Herbal', T], [' => ', P], ['5i32', N]],
  [['    }', P]],
  [['}', P]],
  [],
  [['/// What the timer shows, such as `4:05`.', C]],
  [['pub fn ', K], ['clock', W], ['(', P], ['seconds', W], [': ', P], ['i32', T], [') -> ', P], ['str', T], [' {', P]],
  [['    let ', K], ['rest', W], [' = ', P], ['seconds', W], [' % ', P], ['60i32', N]],
  [['    let ', K], ['zero', W], [' = ', P], ['if ', K], ['rest', W], [' < ', P], ['10i32', N], [' { ', P], ['"0"', N], [' } ', P], ['else', K], [' { ', P], ['""', N], [' }', P]],
  [['    "${seconds / 60i32}:$zero$rest"', N]],
  [['}', P]],
];

export const EM = 19.55;
export const ADV = EM * 0.6;
export const LINE = 36.8;
export const CODE_X = 502;
export const CODE_Y = 152;
/** The middle of a character in the code, on the canvas. */
export const codeAt = (row, col) => [CODE_X + (col + 0.5) * ADV, CODE_Y + (row - 1) * LINE];
export const FRAME = { x: 200, y: 66, w: 1520, h: 948, r: 19.4 };
export const TIMER = { x: 1523, y: 528, r: 131 };
export const START = { x: 1523, y: 710, w: 166, h: 52 };

/** The app's window, on its own: 1520 by 948, placed so canvas positions can be used as they are. */
export class Tea extends Panel {
  constructor({ n = 4, lift = 0 } = {}) {
    super(1920, 1080);
    const F = FRAME;
    this.shadow = this.box(F.x, F.y + 26, F.w, F.h, { r: F.r, blur: 46, fill: 0, a: 0.5 });
    this.contact = this.box(F.x, F.y + 5, F.w, F.h, { r: F.r, blur: 12, fill: 0, a: 0.35 });
    this.body = this.panel(0, 0, 1920, 1080);
    this.plate = this.body.box(F.x, F.y, F.w, F.h, { r: F.r, fill: 0x141415 });
    this.body.clipTo(this.plate, F.w, F.h, F.r);
    const b = this.inner = this.body.panel(0, 0, 1920, 1080);
    this.back = b.box(F.x, F.y, F.w, F.h, { fill: 0x141415 });
    b.box(F.x, F.y, 250, F.h, { fill: 0x1d1d1f });
    b.box(1326, F.y, 394, F.h, { fill: 0x1c1c1e });
    b.box(F.x + 249, F.y, 1.5, F.h, { fill: 0x2b2b2e });
    b.box(1325, F.y, 1.5, F.h, { fill: 0x2b2b2e });
    [0xff5f57, 0xf5bd4f, 0x34c14a].forEach((c, i) => b.disc(226 + 24 * i, 96, 7.4, { fill: c }));
    b.text('uis', 'Tea Timer', 17, 218, 149, 0xf5f5f7, { n });
    b.box(218, 214, 212, 35, { r: 8, fill: 0x2b2b2e });
    [['package.blood', 194], ['tea.blood', 232], ['tea_tests.blood', 272], ['view.blood', 311]].forEach(([s, y], i) => b.text(i === 1 ? 'uim' : 'ui', s, 17, 230, y, i === 1 ? 0xf5f5f7 : 0x9a9aa0, { n }));
    // Code. The line that gets edited can light up.
    this.row = b.box(450, CODE_Y + 8 * LINE - LINE / 2, 875, LINE, { fill: 0xffffff, a: 0.075, alpha: 0 });
    this.bar = b.box(450, CODE_Y + 8 * LINE - LINE / 2, 4, LINE, { fill: 0xff3b30, alpha: 0 });
    this.code = b.panel(0, 0, 1920, 1080, lift);
    const cap = metrics('mono').cap;
    CODE.forEach((parts, i) => {
      const y = CODE_Y + i * LINE;
      this.code.text('mono', String(i + 1), EM, CODE_X - 22, y, 0x5c5c62, { align: 1, n });
      let col = 0;
      for (const [s, color, name] of parts) {
        const lead = s.length - s.trimStart().length;
        const m = s.trim() && this.code.put(type('mono', s.trimStart(), EM, color, { n: name ? 14 : n }), CODE_X + (col + lead) * ADV, y + (cap * EM) / 2);
        if (name) { this.digit2 = m; this.digitAt = [CODE_X + col * ADV, y]; }
        col += s.length;
      }
    });
    this.digit3 = this.code.put(type('mono', '3', EM, N, { n: 14 }), this.digitAt[0], this.digitAt[1] + (cap * EM) / 2).fade(0);
    this.caret = this.code.put(box(2.2, EM * 1.34, { fill: 0xff3b30 }), this.digitAt[0] + ADV, this.digitAt[1]).fade(0);
    // The timer.
    b.text('ui', 'Green tea', 22, TIMER.x, 357, 0x9a9aa0, { align: 0.5, n });
    this.track = b.disc(TIMER.x, TIMER.y, TIMER.r, { hole: 12, fill: 0x3a3a3e });
    this.ring = b.disc(TIMER.x, TIMER.y, TIMER.r, { hole: 12, fill: CORAL });
    this.clock = b.panel(TIMER.x - 90, TIMER.y - 40, 180, 80);
    this.clock.clipTo(this.clock, 180, 74, 0);
    // Each place of the clock is a strip of digits that rolls.
    const size = 68;
    const w = (s) => type('semi', s, size, 0xf0f0f2, { align: 0.5, n: 8 });
    // Three digits and a colon, centred in the ring.
    const [wide, thin] = [43.4, 20.7];
    this.places = [-wide - thin / 2, thin / 2, wide + thin / 2].map((x, i) => {
      const strip = new THREE.Group();
      const digits = [];
      for (let d = 0; d < 10; d++) { const m = w(String(d)); m.position.set(0, -d * 80, 0); strip.add(m); digits.push(m); }
      strip.position.set(x, -(metrics('semi').cap * size) / 2, 0);
      this.clock.add(strip);
      return { strip, digits, y: strip.position.y };
    });
    const colon = w(':');
    colon.position.set(-wide / 2, -(metrics('semi').cap * size) / 2 + 4, 0);
    this.clock.add(colon);
    this.button = b.panel(START.x - START.w / 2, START.y - START.h / 2, START.w, START.h);
    this.start = this.button.box(0, 0, START.w, START.h, { r: 10, fill: CORAL });
    this.startText = this.button.text('uis', 'Start', 20, START.w / 2, START.h / 2, 0xffffff, { align: 0.5, n: 8 });
    this.pause = this.button.box(0, 0, START.w, START.h, { r: 10, fill: 0x303034 }).fade(0);
    this.pauseText = this.button.text('uis', 'Pause', 20, START.w / 2, START.h / 2, 0xffffff, { align: 0.5, n: 8 }).fade(0);
    this.set({});
  }

  /** `clock` is three rolling numbers; `left` is how much of the ring is left; `on` is 1 once it runs. */
  set({ digit = 2, caret = 0, row = 0, clock = [2, 0, 0], left = 1, on = 0, press = 0 }) {
    this.digit2.fade(digit === 2 ? 1 : 0);
    this.digit3.fade(digit === 3 ? 1 : 0);
    this.caret.fade(caret);
    this.caret.position.x = this.digitAt[0] + (digit ? ADV : 0) + 1 - 960;
    this.row.fade(row);
    this.bar.fade(row);
    this.places.forEach((p, i) => {
      const v = clock[i];
      // The strips are endless: 0 comes after 9, and after 5 where tens of seconds are.
      const many = i === 1 ? 6 : 10;
      p.digits.forEach((m, d) => {
        let k = d - v;
        k -= Math.round(k / many) * many;
        m.position.y = -k * 80;
        m.fade(d < many ? 1 - smooth(clamp((Math.abs(k) - 0.15) / 0.6)) : 0);
      });
    });
    this.ring.u.turn.value = left;
    this.start.fade(1 - on);
    this.startText.fade(1 - on);
    this.pause.fade(on);
    this.pauseText.fade(on);
    this.button.scale.setScalar(1 - 0.06 * press);
  }
}

let arrow;
/** The pointer: black with a white edge, its tip at its origin. */
export class Pointer extends Panel {
  constructor(size = 1) {
    super(0, 0);
    if (!arrow) {
      const pts = [[0, 0], [0, 17.2], [4.1, 13.4], [6.9, 19.9], [10.0, 18.5], [7.2, 12.2], [12.6, 12.0]].map(([x, y]) => new THREE.Vector2(x, -y));
      const s = new THREE.Shape(pts);
      const fat = [];
      const n = pts.length;
      for (let i = 0; i < n; i++) {
        const [a, b, c] = [pts[(i + n - 1) % n], pts[i], pts[(i + 1) % n]];
        const d1 = b.clone().sub(a).normalize();
        const d2 = c.clone().sub(b).normalize();
        const nn = new THREE.Vector2(-(d1.y + d2.y), d1.x + d2.x).normalize();
        const k = Math.min(2.3, 1 / Math.max(0.35, nn.dot(new THREE.Vector2(-d1.y, d1.x))));
        fat.push(b.clone().addScaledVector(nn, -1.35 * k));
      }
      arrow = [new THREE.ShapeGeometry(s), new THREE.ShapeGeometry(new THREE.Shape(fat))];
    }
    this.soft = new THREE.Group();
    this.dark = box(15, 21, { r: 6, blur: 6, fill: 0, a: 0.35 });
    this.dark.position.set(6, -11.5, 0);
    this.soft.add(this.dark);
    this.add(this.soft, shape(arrow[1], 0xffffff), shape(arrow[0], 0x0b0b0c));
    this.size = size;
    this.scale.setScalar(size);
  }
}

/** The background a stream is laid out on. */
export const backdrop = (name, w, h, o = {}) => { const [a, b] = GRADIENTS[name]; return box(w, h, { fill: a, fill2: b, dir: [0.5, -0.5], ...o }); };

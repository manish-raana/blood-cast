// Bar 10, the first beat. Three keys go down and stay down: control, option, P. That is what BloodCast
// listens for, and it stops the picture.
import * as THREE from 'three';
import { Cam } from '../engine/stage.js';
import { Lit } from '../engine/lit.js';
import { line, metrics } from '../engine/type.js';
import { icon } from '../engine/flat.js';
import { track, glide, outQuad, mix, clamp, ring, smooth, spring } from '../engine/ease.js';
import { S, FPS } from '../timing.js';

const RED = 0xff3b30;
const R = 0.34;
const HOP = 25 / 3;
const PITCH = 2.24;
const TALL = 0.86;
const DISH = 0.055;
const TOP = 0.80;
/** Where the ball is when the lights go out, and how big: the next shot starts with it there. */
export const LEFT = { x: 960, y: 436, r: 122 };

/** A key: straight sides that lean in, a soft edge, and a top that dips to hold a finger. */
function keycap() {
  const N = 14;
  const rings = [];
  const ring_ = (half, r, y) => {
    const p = [];
    for (let q = 0; q < 4; q++) for (let i = 0; i <= N; i++) {
      const a = ((q + i / N) * Math.PI) / 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const [sx, sz] = [q === 0 || q === 3 ? 1 : -1, q < 2 ? 1 : -1];
      p.push([sx * (half - r) + c * r, y, sz * (half - r) + s * r]);
      // Along the straight side, to the next corner.
      if (i === N) for (let k = 1; k < 12; k++) { const u = 1 - (2 * k) / 12; p.push(q === 0 ? [u * (half - r), y, half] : q === 1 ? [-half, y, u * (half - r)] : q === 2 ? [-u * (half - r), y, -half] : [half, y, -u * (half - r)]); }
    }
    rings.push(p);
  };
  for (let i = 0; i <= 8; i++) { const u = i / 8; ring_(mix(1.0, TOP + 0.085, u ** 0.86), mix(0.17, 0.30, u), -0.4 + (TALL + 0.4 - 0.1) * u); }
  for (let i = 1; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2) * 0.96; ring_(TOP + 0.085 * Math.cos(a), 0.30 - 0.04 * Math.sin(a), TALL - 0.1 + 0.1 * Math.sin(a)); }
  const edge = rings[rings.length - 1];
  for (let i = 1; i <= 14; i++) { const k = 1 - i / 14; rings.push(edge.map(([x, , z]) => [x * k, TALL - dip(x * k, z * k), z * k])); }
  const M = rings[0].length;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(rings.flat(2), 3));
  const idx = [];
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < M; i++) { const [a, b] = [j * M + i, j * M + ((i + 1) % M)]; idx.push(a, a + M, b, b, a + M, b + M); }
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const dip = (x, z) => DISH * Math.max(0, 1 - (x * x + z * z) / (TOP * TOP * 1.35)) * 1.0;

/** Flat artwork, laid on the dip of a key. `at` is where its middle goes, `size` how many units one of its own is. */
function lay(geo, size, x = 0, z = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const [a, b] = [x + p.getX(i) * size, z - p.getY(i) * size]; p.setXYZ(i, a, TALL - dip(a, b) + 0.005, b); }
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, () => [0, 1, 0]).flat(), 3));
  return g;
}

const SIGNS = [
  ['<path d="M4.6 14.6 12 7.2l7.4 7.4" stroke-width="2.5"/>', 'control'],
  ['<path d="M3 5.6h5.4l6.6 12.8H21M14.6 5.6H21" stroke-width="2.3"/>', 'option'],
  [null, null],
];

export class KeysShot {
  constructor() {
    this.cam = new Cam({ fov: 27, far: 200 });
    const lit = this.lit = new Lit();
    const cap = keycap();
    this.keys = SIGNS.map(([svg, word], i) => {
      const key = new THREE.Group();
      key.position.x = (i - 1) * PITCH;
      lit.root.add(key);
      key.add(lit.add(cap, 0xf6f6f8, { gloss: 0.7 }));
      const art = [];
      if (svg) {
        art.push(lit.add(lay(icon(svg, 1, 0).geometry, 0.98, 0, -0.14), 0x1c1c1e, { gloss: 0 }));
        art.push(lit.add(lay(line('semi', word, { size: 0.27, align: 0.5, n: 8 }), 1, 0, 0.52), 0x1c1c1e, { gloss: 0 }));
      } else {
        const m = metrics('semi');
        const size = 0.80 / m.cap;
        art.push(lit.add(lay(line('semi', 'P', { size, align: 0.5, n: 14 }), 1, 0, 0.40), 0x1c1c1e, { gloss: 0 }));
      }
      art.forEach((a) => key.add(a));
      key.art = art;
      return key;
    });
    this.ball = lit.add(new THREE.SphereGeometry(R, 64, 48), RED, { gloss: 1 });
    this.yaw = glide([[886, 0.62, 0], [900, 0.40], [912, 0.02], [925, -0.16, -0.004]]);
    this.far = glide([[886, 7.4, 0], [900, 7.4], [912, 8.5], [925, 8.95, 0.01]]);
    this.side = glide([[886, -1.4, 0], [900, -1.15], [912, -0.02], [925, 0.0, 0]]);
  }

  aim(x, s, stage) {
    const c = this.cam;
    const [yaw, d, el] = [this.yaw(x), this.far(x), track(x, [[886, 0.62], [900, 0.60], [925, 0.80, smooth]])];
    let knock = 0;
    for (let i = 0; i < 3; i++) knock += ring((x - S.keys - i * HOP) / FPS, 11, 17);
    c.look.set(this.side(x), 0.30 - 0.07 * knock, 0.05);
    c.pos.set(c.look.x + Math.sin(yaw) * Math.cos(el) * d, c.look.y + Math.sin(el) * d, Math.cos(yaw) * Math.cos(el) * d);
    c.roll = -0.10 * yaw + 0.012 * knock;
    c.focus = d;
    c.lens = 0.075;
    c.aim(s, stage);
    return c;
  }

  draw(s, stage) {
    const x = s.x;
    // Where the ball ends up is a place in the frame, as the camera sees it when the lights go out.
    if (!this.goal) {
      const c = this.aim(S.quiet, { lens: [0, 0], px: [0, 0] }, stage);
      const f = 540 / Math.tan((c.fov * Math.PI) / 360);
      const z = (R * f) / LEFT.r;
      this.goal = c.pos.clone().addScaledVector(c.front, z).addScaledVector(c.right, ((LEFT.x - 960) / f) * z).addScaledVector(c.top, ((540 - LEFT.y) / f) * z);
    }
    const c = this.aim(x, s, stage);

    this.keys.forEach((key, i) => {
      const u = (x - S.keys - i * HOP) / FPS;
      key.position.y = -0.34 * spring(u, 10, 0.34) - (u > 0 ? 0.16 * Math.exp(-u * 26) : 0);
      const on = clamp((u * FPS) / 2);
      for (const a of key.art) { a.c.color.value.setRGB(mix(0.0116, 1, on), mix(0.0116, 0.0437, on), mix(0.013, 0.0296, on)); a.c.glow.value = on; }
    });

    const top = (i) => TALL - DISH + this.keys[i].position.y + R;
    const b = this.ball.position;
    let sy = 1;
    const k = (x - S.keys) / HOP;
    if (k < 0) b.set(this.keys[0].position.x, TALL - DISH + R + 0.062 * (S.keys - x) ** 2, 0);
    else if (k < 2) {
      const i = Math.floor(k);
      const u = k - i;
      b.set(mix(this.keys[i].position.x, this.keys[i + 1].position.x, u), mix(top(i), TALL - DISH + R, u) + 4 * 1.05 * u * (1 - u), 0);
      sy = 1 - 0.34 * Math.exp(-Math.min(u, 1 - u) * HOP * 1.15);
    } else {
      const u = clamp((x - S.keys - 2 * HOP) / HOP);
      const from = this.keys[2].position.x;
      b.set(mix(from, this.goal.x, smooth(u) * 0.4 + u * 0.6), mix(top(2), this.goal.y, outQuad(u)), mix(0, this.goal.z, smooth(u) * 0.4 + u * 0.6));
      sy = 1 - 0.34 * Math.exp(-u * HOP * 1.15) + 0.10 * Math.sin(Math.PI * u);
    }
    b.y -= (1 - Math.min(sy, 1)) * R;
    this.ball.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
    this.lit.render(s, stage, c.c, new THREE.Vector3(0, 0.5, 0), 6.5);
  }
}

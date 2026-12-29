// Bar 10, the rest. Privacy: the screen is gone, the sound is gone, the stream is not. Then the drop takes a
// breath, and everything in the picture goes in with it.
import * as THREE from 'three';
import { Pass } from '../engine/stage.js';
import { type, icon, disc, shape, settle } from '../engine/flat.js';
import { layout, metrics } from '../engine/type.js';
import { outline } from '../engine/mark.js';
import { ICONS } from '../ui/icons.js';
import { LEFT } from './keys.js';
import { inCubic, inQuad, span, mix, clamp, smooth, spring, hash } from '../engine/ease.js';
import { S, FPS } from '../timing.js';

const RED = 0xff3b30;
const ORANGE = 0xff9f0a;
const INK = 0xf5f5f7;
const K = 1.95; // the app's picture, this much larger
const SIZE = 48 * K;
export const HOME = { x: 960, y: 436, r: 48 };

/** A ball that can grow a tip: at `m` = 0 it is round, at 1 it is the mark's outline. */
export class Bead {
  constructor(hex) {
    const o = outline(40);
    const A = Math.PI * 0.12;
    this.n = o.length;
    this.a = o.map(([x, y], i) => { if (i <= 39) { const u = i / 40; const t = Math.PI / 2 + (Math.PI / 2 - A) * u; return [Math.cos(t), Math.sin(t)]; } if (i > this.n - 40) { const u = (this.n - i) / 40; const t = Math.PI / 2 - (Math.PI / 2 - A) * u; return [Math.cos(t), Math.sin(t)]; } return [x, y]; });
    this.b = o;
    const g = this.geo = new THREE.BufferGeometry();
    this.p = new Float32Array((this.n + 1) * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    const idx = [];
    for (let i = 0; i < this.n; i++) idx.push(0, i + 1, ((i + 1) % this.n) + 1);
    g.setIndex(idx);
    this.mesh = shape(g, hex);
    this.tip(1);
  }
  tip(m) {
    for (let i = 0; i < this.n; i++) { this.p[(i + 1) * 3] = mix(this.a[i][0], this.b[i][0], m); this.p[(i + 1) * 3 + 1] = mix(this.a[i][1], this.b[i][1], m); }
    this.geo.attributes.position.needsUpdate = true;
  }
}

export class QuietShot {
  constructor() {
    this.scene = new THREE.Scene();
    this.cam = new THREE.OrthographicCamera(-960, 960, 540, -540, -10, 10);
    this.back = new Pass(/* glsl */ `uniform vec2 c; uniform float beat, front, k, out_;
      vec3 dec(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
      void main() {
        vec2 p = (vUv - 0.5) * vec2(1920.0, 1080.0);
        vec3 a = dec(mix(vec3(0.1725, 0.1725, 0.1882), vec3(0.0863, 0.0863, 0.0902), clamp(length(p) / 960.0, 0.0, 1.0)));
        float d = length(p - c);
        // Each beat lights the room a little, and the light runs outwards.
        float w = (d - front) / 90.0;
        a += vec3(1.0, 0.045, 0.030) * (beat * 0.10 * exp(-d / 210.0) + k * 0.085 * exp(-w * w));
        o = vec4(mix(a, vec3(1.0, 0.0437, 0.0296), out_), 1.0);
      }`, { c: { value: new THREE.Vector2(HOME.x - 960, 540 - HOME.y) }, beat: { value: 0 }, front: { value: 0 }, k: { value: 0 }, out_: { value: 0 } });
    this.bead = new Bead(RED);
    // The message, a letter at a time, so that each can go its own way at the end.
    const l = layout('bold', 'Be right back.', -0.012);
    this.letters = l.glyphs.filter((g) => g.ch !== ' ').map((g) => {
      const m = type('bold', g.ch, SIZE, INK, { n: 12, align: 0.5 });
      const mid = m.geometry;
      m.home = new THREE.Vector3((g.x + g.w / 2 - l.width / 2) * SIZE, -113, 0);
      this.scene.add(m);
      return m;
    });
    // What the app's window says at the same time.
    const row = this.row = new THREE.Group();
    const y = 540 - 78;
    const cap = metrics('uis').cap;
    const put = (m, x) => { m.position.set(x, y - (cap * 40) / 2, 0); row.add(m); return m; };
    this.clock = ['0:12', '0:13', '0:14'].map((t) => put(type('uis', t, 40, INK, { align: 1, n: 10 }), 960 - 84));
    const live = put(type('uis', 'LIVE', 40, RED, { align: 1, n: 10 }), 960 - 84 - 96);
    this.dot = disc(8.5, { fill: RED });
    this.dot.position.set(live.position.x - live.width - 24, y, 0);
    const paused = put(type('uis', 'Paused', 40, ORANGE, { align: 1, n: 10 }), this.dot.position.x - 62);
    const eye = icon(ICONS.eyeOff, 50, ORANGE);
    eye.position.set(paused.position.x - paused.width - 42, y, 0);
    row.add(this.dot, eye);
    this.scene.add(row, this.bead.mesh);
  }

  draw(s, stage) {
    const x = s.x;
    const t = (x - S.quiet) / FPS;
    // Two sounds to a heartbeat.
    const thump = (at) => { const u = x - at; return u < 0 ? 0 : (1 - Math.exp(-u / 0.8)) * Math.exp(-u / 5.5); };
    const beat = thump(950) + 0.62 * thump(959.5);
    const pull = span(x, 975, 1000);
    // In goes the breath.
    const held = 1 + 0.55 * smooth(span(x, 976, 995)) - 0.72 * inQuad(span(x, 994, 1000));
    const shake = 2.6 * pull * pull;
    const r = mix(LEFT.r, HOME.r, spring(t, 4.2, 0.62)) * (1 + 0.42 * beat) * held;
    const m = this.bead.mesh;
    this.bead.tip(spring((x - 926) / FPS, 4.6, 0.42) * (1 - 0.9 * smooth(span(x, 984, 997))));
    const [hx, hy] = [HOME.x - 960, 540 - HOME.y];
    m.position.set(hx + shake * Math.sin(x * 2.9), hy + shake * Math.cos(x * 3.7), 0);
    m.scale.set(r * (1 - 0.10 * beat), r * (1 + 0.06 * beat), 1);

    const c = m.position;
    const far = this.letters.map((q) => Math.hypot(q.home.x - hx, q.home.y - hy));
    this.letters.forEach((q, i) => {
      const on = spring((x - 928 - i * 0.55) / FPS, 4.4, 0.66);
      const u = inCubic(span(x, 977 + far[i] * 0.018, 989 + far[i] * 0.018));
      q.position.set(mix(q.home.x, c.x, u), mix(q.home.y - 34 * (1 - on), c.y, u), 0);
      q.rotation.z = (hash(i) - 0.5) * 3.4 * u;
      q.scale.setScalar(mix(1, 0.12, u));
      q.fade(clamp((x - 928 - i * 0.55) / 3) * (u >= 1 ? 0 : 1));
    });
    const u = inCubic(span(x, 976, 995));
    this.row.scale.setScalar(mix(1, 0.04, u));
    this.row.position.set(c.x * u, c.y * u, 0);
    this.row.rotation.z = -0.5 * u;
    this.row.visible = x > 929 && u < 1;
    const now = Math.floor((x - 150) / 60);
    this.clock.forEach((q, i) => { q.visible = now === 12 + i || (i === 0 && now < 12); });
    this.dot.fade(0.62 + 0.38 * Math.cos((x - 930) * 0.105));

    const b = this.back.u;
    b.beat.value = beat + 0.9 * smooth(span(x, 978, 996));
    b.front.value = (x - 950) * 34;
    b.k.value = x > 950 ? Math.exp(-(x - 950) / 13) : 0;
    this.cam.updateMatrixWorld();
    this.cam.updateProjectionMatrix();
    const e = this.cam.projectionMatrix.elements;
    e[12] = (2 * s.px[0] * 1.1) / stage.w;
    e[13] = (2 * s.px[1] * 1.1) / stage.h;
    settle(this.scene);
    this.back.draw(stage.renderer, stage.sample);
    stage.renderer.setRenderTarget(stage.sample);
    stage.renderer.render(this.scene, this.cam);
  }
}

// Bar 3. PAN and FOLLOW, as solid type in a white studio. A red ball does the work: the camera only ever
// goes where it goes.
import * as THREE from 'three';
import { Cam } from '../engine/stage.js';
import { Lit } from '../engine/lit.js';
import { solid, layout } from '../engine/type.js';
import { track, glide, outQuad, step, mix, clamp, ring, smooth, spring } from '../engine/ease.js';
import { S, FPS } from '../timing.js';

const EM = 1 / 0.7275; // capitals are one unit tall
const DEEP = 0.46;
const R = 0.27;
const BLACK = 0x0b0b0d;
const RED = 0xff3b30;
const HOP = 25 / 3;
const EXTRA = 9; // how many more letters A the pan leaves behind

export class StudioShot {
  constructor() {
    this.cam = new Cam({ fov: 26, far: 200 });
    const lit = this.lit = new Lit();
    const letter = (ch, x, w) => {
      const g = solid('black', ch, { size: EM, depth: DEEP, bevel: 0.016, n: 12 });
      g.translate(-w / 2, 0, DEEP / 2);
      const m = lit.add(g, BLACK, { side: RED, gloss: 0.8 });
      m.home = x + w / 2;
      m.wide = w;
      m.position.x = m.home;
      return m;
    };
    const word = (text, x0, track = 0.02) => layout('black', text, track).glyphs.map((g) => letter(g.ch, x0 + g.x * EM, g.w * EM));
    const w = layout('black', 'PAN', 0.02).width * EM;
    this.pan = word('PAN', -w / 2);
    this.step = this.pan[2].home - this.pan[1].home - (this.pan[2].wide - this.pan[1].wide) / 2 - 0.02;
    this.trail = Array.from({ length: EXTRA }, (_, i) => letter('A', this.pan[1].home + (i + 1) * this.step - this.pan[1].wide / 2, this.pan[1].wide));
    this.gone = EXTRA * this.step;
    this.x0 = this.pan[2].home + this.gone + 1.75;
    this.follow = word('FOLLOW', this.x0);
    this.ball = lit.add(new THREE.SphereGeometry(R, 64, 48), RED, { gloss: 1 });
    this.end = this.follow[5].home;
    // The ball's place along the floor, and then from letter to letter.
    const F = this.follow;
    this.roll = glide([[222, -7.5, 0.55], [231, this.pan[2].home - 0.55, 0.95], [241, this.pan[2].home + this.gone - 0.8, 0.62], [250, F[0].home, 0.18]]);
    this.hopX = (x) => { const k = clamp((x - S.follow) / HOP, 0, 5.999); const i = Math.floor(k); return i >= 5 ? F[5].home : mix(F[i].home, F[i + 1].home, k - i); };
    // How much of the way to the lens is left, in logs: it doubles in size every frame and a half.
    this.lunge = glide([[291.67, 0, 0], [294.2, -0.22], [299.4, Math.log(0.035), -0.5]]);
    this.camX = glide([[214, -0.05, 0], [229, 0.0, 0.03], [236, this.pan[2].home + this.gone * 0.42, 1.02], [246, this.x0 + 0.2, 0.42], [256, F[1].home + 0.35, 0.115], [275, F[3].home + 0.2, 0.10], [292, F[3].home + 0.35, 0.0]]);
  }

  draw(s, stage) {
    const x = s.x;
    const F = this.follow;

    // ---- PAN: the last letter is pulled along, and leaves a trail. ----
    const drag = track(x, [[231, 0], [246, this.gone, (u) => { const k = 1 - (1 - u) ** 2.4; return mix(k, smooth(u), 0.45); }]]);
    const speed = x > 231 && x < 246 ? (track(x + 0.5, [[231, 0], [246, 1, smooth]]) - track(x - 0.5, [[231, 0], [246, 1, smooth]])) : 0;
    this.pan[2].position.x = this.pan[2].home + drag;
    const lean = (m, k) => { m.matrixAutoUpdate = false; m.updateMatrix(); const e = m.matrix.elements; e[4] += k * e[5]; };
    this.pan.forEach((m, i) => { m.visible = x < 262; m.scale.y = 1; });
    lean(this.pan[2], -4.2 * speed + 0.22 * ring((x - 246) / FPS, 5, 9));
    this.trail.forEach((m, i) => {
      const there = this.pan[1].home + (i + 0.55) * this.step - this.pan[1].home;
      // Up it comes once the N has passed.
      let t = 231; while (t < 250 && track(t, [[231, 0], [246, this.gone, (u) => mix(1 - (1 - u) ** 2.4, smooth(u), 0.45)]]) < there) t += 0.25;
      const u = (x - t) / FPS;
      m.visible = u > 0 && x < 262;
      m.scale.y = Math.max(0.001, spring(u, 6.5, 0.4));
      lean(m, -0.35 * Math.exp(-u * 16));
    });

    // ---- FOLLOW: every letter gives when it is landed on, and stays lit. ----
    F.forEach((m, i) => {
      const u = (x - S.follow - i * HOP) / FPS;
      m.scale.y = 1 - (u > 0 ? 0.42 * Math.exp(-u * 11) * Math.cos(u * 34) : 0);
      m.scale.x = m.scale.z = 1 + (1 - m.scale.y) * 0.32;
      const on = clamp(u * FPS / 2.5);
      m.c.color.value.setRGB(mix(0.0033, 1, on), mix(0.0033, 0.0437, on), mix(0.004, 0.0296, on));
      m.c.side.value.setRGB(mix(1, 0.62, on), mix(0.0437, 0.018, on), mix(0.0296, 0.013, on));
      m.matrixAutoUpdate = false;
      m.updateMatrix();
    });

    // ---- The ball. ----
    const b = this.ball;
    let [bx, by, bz, sy] = [0, R, 0, 1];
    if (x < S.follow) {
      bx = this.roll(x);
      bz = mix(0.86, 0, step(x, 238, 247));
      // It hops off the floor and comes down on the F, on the beat.
      if (x > 239) { const u = (x - 239) / 11; by = R + 4 * 1.55 * u * (1 - u) + u; }
      const v = this.roll(x + 0.5) - this.roll(x - 0.5);
      sy = 1 / (1 + 0.16 * v);
    } else if (x < S.focus - HOP * 0) {
      const k = (x - S.follow) / HOP;
      const i = Math.min(5, Math.floor(k));
      const u = k - i;
      bx = this.hopX(x);
      const top = 1 + R;
      if (i < 5) by = top + 4 * (0.52 + 0.03 * i) * u * (1 - u);
      else {
        // The last one is the big one, straight at the lens.
        const c = this.lastEye;
        const e = 1 - Math.exp(this.lunge(x));
        const up = 0.62 * Math.sin(Math.PI * clamp(u * 1.25)) * (1 - e);
        bx = mix(F[5].home, c.x, e);
        by = mix(top, c.y, e) + up;
        bz = c.z * e;
      }
      const hit = Math.min(u, 1 - u) * HOP;
      const down = i === 0 && u < 0.5 ? u * HOP : hit;
      sy = 1 - 0.30 * Math.exp(-down * 1.1);
      const give = u < 0.5 ? F[i].scale.y - 1 : 0;
      by += give * Math.exp(-u * 14) - (1 - sy) * R;
    }
    b.position.set(bx, by, bz);
    b.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
    if (x < S.follow) { b.scale.set(1 / sy, sy ** 0.5, sy ** 0.5); }
    b.visible = x > 221;

    // ---- The camera. ----
    const c = this.cam;
    const cx = this.camX(x);
    const v = this.camX(x + 0.5) - this.camX(x - 0.5);
    const u = x - 213;
    const out = 1 + 6.46 * Math.exp(-0.172 * u - 0.026 * u * u); // still coming out of the zoom, small enough for the O
    const d = track(x, [[213, 6.4], [230, 6.1], [240, 8.6, smooth], [254, 7.4, smooth], [272, 8.2, smooth], [290, 10.6, smooth], [300, 10.9, outQuad]]) * out;
    const yaw = track(x, [[213, -0.34], [230, -0.26, smooth], [240, 0.30, smooth], [252, 0.42, smooth], [272, 0.12, smooth], [292, -0.20, smooth]]);
    const el = track(x, [[213, 0.10], [230, 0.12], [240, 0.10, smooth], [254, 0.15, smooth], [274, 0.26, smooth], [292, 0.30, smooth]]);
    // Until it is out of the O, the word sits where the O is.
    const aside = 0.110 * d * (1 - step(x, 219, 229));
    c.look.set(cx + v * 0.7 + aside, track(x, [[213, 0.52], [238, 0.56, smooth], [252, 0.95, smooth], [290, 0.86, smooth]]), 0);
    c.pos.set(cx + aside + Math.sin(yaw) * Math.cos(el) * d, c.look.y + Math.sin(el) * d, Math.cos(yaw) * Math.cos(el) * d);
    c.roll = -0.05 * v + track(x, [[213, 0.05], [230, 0.02], [252, -0.05, smooth], [292, 0.03, smooth]]);
    c.focus = d - 0.3;
    c.lens = 0.055;
    c.near = 0.05;
    if (!this.lastEye) this.lastEye = this.eyeAt(S.focus);
    c.aim(s, stage);
    this.lit.render(s, stage, c.c, new THREE.Vector3(cx + v, 0.6, 0), 9.5);
  }
  // Where the camera is when the ball reaches it.
  eyeAt() {
    const d = 10.9; const yaw = -0.20; const el = 0.30; const cx = this.camX(300);
    return new THREE.Vector3(cx + Math.sin(yaw) * Math.cos(el) * d, 0.86 + Math.sin(el) * d, Math.cos(yaw) * Math.cos(el) * d);
  }
}

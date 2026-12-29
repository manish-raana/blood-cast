// Beats 66 to 74. Everything so far, on film. It is pulled down on the beat, and then twice as fast, until there is a frame in the
// gate that hasn't happened yet.
import * as THREE from 'three';
import { Cam, lin } from '../engine/stage.js';
import { LAMP } from '../engine/glsl.js';
import { box, disc, photo, settle, type } from '../engine/flat.js';
import { Picture } from '../kit/picture.js';
import { rise, row } from '../kit/words.js';
import { clamp, hash, inOutCubic, mix, outCubic, smooth, span, spring, step } from '../engine/ease.js';
import { Hand, dive, pressed, vec } from '../hand.js';
import { leaving } from '../away.js';
import { REST } from './source.js';
import { brand } from '../brand.js';
import { FPS, HIT, S, W, H } from '../timing.js';
import { PULLS } from '../moves.js';

const FOV = 26;
/** A frame on the film, in units, from one to the next, and how wide the film is. */
const FW = 3.2;
const FH = FW * (9 / 16);
const STEP = FH + 0.12;
const WIDE = FW + 0.98;
const TILT = 0.085;
/** When it is pulled down, and for how long. */
const MOVE = 8;
const N = PULLS.length + 3;
const FUTURE = N - 2;
const X = 2.18;
/** How far away we stand. */
const PLACE = 9.9;
/** Where the pointer is when the next world begins. */
export const NEXT = [W / 2 + 70, H / 2 + 60];

/** Which frame is in the gate, with a fraction while it moves. */
export const gate = (x) => PULLS.reduce((n, f) => n + inOutCubic(span(x, f - 1, f - 1 + MOVE)), 1);

// The way the film takes: straight through the gate, over a loop at the top, and out towards us at the bottom.
function path() {
  const rows = [];
  const d = 0.04;
  const bend = (t) => (t > 1.55 ? 0.72 * Math.min(1, (t - 1.55) / 0.5) * (t < 6.4 ? 1 : -1) : t < -4.2 ? -0.6 : t < -1.2 ? 0.36 * Math.min(1, (-1.2 - t) / 0.6) : 0);
  for (const way of [1, -1]) {
    let [y, z, a] = [0, 0, 0];
    const half = [];
    for (let t = 0; t <= 9; t += d) {
      half.push([way * t, y, z, a]);
      a += way > 0 ? -bend(t) * d : bend(-t) * d;
      y += way * Math.cos(a) * d;
      z += Math.sin(a) * d;
    }
    rows.push(...(way > 0 ? half : half.slice(1)));
  }
  return rows.sort((p, q) => p[0] - q[0]);
}

function ribbon() {
  const rows = path();
  const cols = 8;
  const pos = []; const nor = []; const at = []; const index = [];
  rows.forEach(([t, y, z, a], j) => {
    const up = t < 0 ? -1 : 1;
    for (let i = 0; i <= cols; i++) {
      const c = (i / cols - 0.5) * WIDE;
      pos.push(c, y, z);
      nor.push(0, -Math.sin(a) * up, Math.cos(a));
      at.push(c, t);
      if (j && i) { const n = j * (cols + 1) + i; index.push(n, n - 1, n - cols - 1, n - 1, n - cols - 2, n - cols - 1); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('at', new THREE.Float32BufferAttribute(at, 2));
  g.setIndex(index);
  return g;
}

const VERT = /* glsl */ `
in vec2 at; out vec2 q; out vec3 vN, vW; uniform float shade, wall, pull, time; uniform vec3 sun;
void main() {
  q = at;
  vec3 p = position;
  // A film that is stopped sixty times a second shivers in its loops.
  float loose = smoothstep(1.5, 3.6, abs(at.y));
  p.z += loose * pull * 0.16 * sin(at.y * 2.6 - time * 41.0); p.x += loose * 0.05 * sin(at.y * 1.1 + time * 1.7);
  vec4 w = modelMatrix * vec4(p, 1.0);
  if (shade > 0.5) w.xyz += sun * ((wall - w.z) / sun.z);
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = /* glsl */ `
precision highp float; in vec2 q; in vec3 vN, vW; out vec4 o; ${LAMP}
uniform float shade, gate, open; uniform vec3 eye; uniform sampler2D roll, print, next;
const vec2 F = vec2(${(FW / 2).toFixed(4)}, ${(FH / 2).toFixed(4)}); const float STEP = ${STEP.toFixed(4)}; const float N = ${N}.0;
float round_(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
void main() {
  float b = q.y / STEP + gate; float k = floor(b + 0.5); vec2 p = vec2(q.x, (b - k) * STEP);
  // The holes, four to a frame.
  float pitch = STEP / 4.0; float hy = (fract(b * 4.0) - 0.5) * pitch;
  if (round_(vec2(abs(q.x) - (F.x + 0.225), hy), vec2(0.115, 0.095), 0.045) < 0.0) discard;
  if (shade > 0.5) { o = vec4(0.62, 0.20, 0.0, 1.0); return; }
  vec3 n = normalize(vN), v = normalize(eye - vW); bool back = dot(n, v) < 0.0; if (back) n = -n;
  float l = 0.42 + 0.58 * max(dot(n, normalize(vec3(-0.5, 0.65, 0.75))), 0.0);
  vec3 r = reflect(-v, n);
  float s = lamp(r, normalize(vec3(-0.35, 0.55, 0.75)), normalize(vec3(0.90, 0.0, 0.42)), vec2(0.50, 0.16), 0.08) + 0.4 * lamp(r, normalize(vec3(0.7, -0.5, 0.5)), normalize(vec3(0.58, 0.0, -0.81)), vec2(0.20, 0.5), 0.1);
  s = 0.012 + 0.55 * s; s += 0.5 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0);
  vec3 c = vec3(0.022, 0.012, 0.009) * (0.6 + l);
  float inside = round_(p, F, 0.07);
  vec2 gx = dFdx(q), gy = dFdy(q);
  if (inside < 0.0 && k > -0.5 && k < N - 0.5) {
    vec2 u = p / (2.0 * F) + 0.5; if (back) u.x = u.x; 
    vec2 cell = vec2(mod(k, 4.0), 3.0 - floor(k / 4.0)); vec2 half_ = vec2(0.5 / 960.0, 0.5 / 540.0);
    vec3 f = textureGrad(roll, (cell + clamp(u, half_ * 2.0, 1.0 - half_ * 2.0)) / 4.0, gx / (2.0 * F) / 4.0, gy / (2.0 * F) / 4.0).rgb;
    if (k == ${FUTURE}.0) f = textureGrad(next, u, gx / (2.0 * F), gy / (2.0 * F)).rgb;
    float lit = mix(0.30 + 0.75 * l, 1.0, open); if (back) lit *= 0.35;
    c = mix(c, f * lit, smoothstep(0.0, -0.012, inside)); s *= 1.0 - open;
  } else if (!back) {
    // What it says along the edges.
    vec2 e = vec2(p.y / STEP + 0.5, (abs(q.x) - (F.x + 0.35)) / 0.14); if (q.x > 0.0) e.x = 1.0 - e.x;
    if (e.y > 0.0 && e.y < 1.0 && k > -0.5 && k < N - 0.5) { float t = textureGrad(print, vec2((e.x + (q.x < 0.0 ? 0.0 : 1.0)) * 0.5, (N - 1.0 - k + e.y) / N), vec2(gx.y, gx.x) * vec2(0.5 / STEP, 1.0 / 0.14 / N), vec2(gy.y, gy.x) * vec2(0.5 / STEP, 1.0 / 0.14 / N)).r; c = mix(c, vec3(1.0, 0.42, 0.03), t); }
  }
  c += s * (inside < 0.0 ? 0.30 : 0.55) * (back ? 0.3 : 1.0);
  o = vec4(c, 1.0);
}`;
const WALL = /* glsl */ `precision highp float; in vec3 vW; out vec4 o; uniform vec3 color; uniform vec3 look;
void main() { float d = length((vW.xy - vec2(-2.4, 1.6)) / vec2(9.0, 7.0)); o = vec4(color * mix(1.06, 0.72, smoothstep(0.0, 1.3, d)), 1.0); }`;

/** Moments worth keeping: [which world, frame]. */
const KEPT = [null, ['city', 86], ['room', 176], ['mac', 303], ['mac', 520], ['mac', 872], ['sea', 957], ['sea', 1086], ['theatre', 1384], ['theatre', 1504], ['glass', 1741], ['strip', 2107], null, null];

export class Strip {
  constructor(worlds) {
    this.worlds = { ...worlds, strip: this };
    const v = (value) => ({ value });
    const g = ribbon();
    const make = (shade) => new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader: VERT, fragmentShader: FRAG,
      uniforms: { shade: v(shade), wall: v(-3.2), pull: v(0), time: v(0), sun: v(vec(0.3, -0.5, -1)), gate: v(0), open: v(0), eye: v(vec(0, 0, 1)), roll: v(null), print: v(null), next: v(null) } }));
    this.scene = new THREE.Scene();
    this.wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'out vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: WALL, uniforms: { color: v(lin(0xffb000)), look: v(vec(0, 0, 0)) } }));
    this.wall.position.z = -3.21;
    this.shadow = make(1);
    this.film = make(0);
    this.scene.add(this.wall, this.shadow, this.film);
    for (const m of [this.shadow, this.film]) { m.position.set(X, 0, 0); m.rotation.z = TILT; m.frustumCulled = false; }
    this.cam = new Cam({ fov: FOV, near: 0.05, far: 80 });
    this.hand = new Hand();
    this.back = leaving('film', PLACE, FH / 2 / Math.tan((FOV * Math.PI) / 360));
    this.sign = new THREE.Scene();
    // The words are where the film is: one of its pixels is one of ours when we are at our place.
    this.sign.scale.setScalar((2 * PLACE * Math.tan((FOV * Math.PI) / 360)) / H);
    this.words = [row('black', 'It', 208, brand.ink, { x: 96 - W / 2, y: H / 2 - 440, track: -0.035, align: 0, n: 16 }), row('black', 'records', 208, brand.ink, { x: 96 - W / 2, y: H / 2 - 648, track: -0.035, align: 0, n: 16 })];
    this.words.flat().forEach((m) => this.sign.add(m));
    // The full stop is the light that says it is recording.
    this.rec = [96 + this.words[1].width + 34, 648 - 26];
    this.note = row('bold', 'MP4 or MOV, on your Mac.', 46, brand.ink, { x: 106 - W / 2, y: H / 2 - 758, track: -0.012, align: 0, n: 12 });
    this.note.forEach((m) => this.sign.add(m));
    this.glow = disc(44, { fill: brand.main });
    this.dot = disc(27, { fill: brand.main });
    this.glow.renderOrder = -1;
    this.sign.add(this.glow, this.dot);
  }
  /** The film itself, developed once. */
  develop(stage) {
    this.print = new Picture(920, 36 * N, 1.5);
    for (let i = 0; i < N; i++) {
      const y = (36 * N) / 2 - 36 * i - 18 - 7;
      const put = (t, x, al) => { const m = type('monob', t, 21, 0xffffff, { align: al, n: 6 }); m.position.set(x, y, 0); this.print.scene.add(m); };
      put('BLOODCAST', -452, 0);
      put('60 FPS', -10, 1);
      put(KEPT[i] ? String(KEPT[i][1]).padStart(4, '0') : i === FUTURE ? String(S.source) : '0000', 8, 0);
      put(String(i) + 'A', 452, 1);
    }
    this.print.draw(stage, this.print.scene, 0x000000);
    // Itself comes last, with everything else already on it.
    this.atlas = new Picture(3840, 2160);
    for (const own of [false, true]) {
      const all = KEPT.map((k, i) => [k, i]).filter(([k]) => k && (k[0] === 'strip') === own);
      for (const [k, i] of all) {
        const m = photo(stage.still(this.worlds[k[0]], k[1], 48, true), 960, 540);
        m.position.set(-1440 + 960 * (i % 4), 810 - 540 * Math.floor(i / 4), 0);
        this.atlas.scene.add(m);
      }
      this.atlas.draw(stage, this.atlas.scene, 0x0c0705);
    }
    for (const k of KEPT) if (k) stage.forget(this.worlds[k[0]], k[1]);
  }
  draw(s, stage) {
    const x = s.x;
    if (!this.atlas) this.develop(stage);
    const next = this.next && x > PULLS.at(-2) - 2 ? (x >= S.outFilm ? stage.still(this.after, S.outFilm) : stage.still(this.next, S.source)) : null;
    const c = this.cam;
    const rec = this.rec;
    const n = gate(x);
    const last = x >= S.outFilm ? S.outFilm - 6 + Math.floor((x - S.outFilm + 6) / 30) * 30 : PULLS.findLast((f) => f <= x) ?? 0;
    const kick = Math.exp(-Math.max(0, x - last - 2) / 5);
    // In through the last frame, and later out of it again.
    const out = x >= S.outFilm;
    const k = out ? clamp(this.back(x)) : span(x, HIT.future + 2, S.source);
    const u = out ? this.back(x) : k ** 2.4;
    const d = PLACE - 0.45 * step(x, S.film, HIT.future);
    const far = { pos: vec(0.25 * Math.sin(x * 0.012), 0.12 * Math.sin(x * 0.017), d), look: vec(0, 0, 0) };
    dive(c, { at: vec(X, 0, 0), out: vec(0, 0, 1), tall: FH }, far, u, smooth(clamp(k * 1.7)));
    c.roll = TILT * smooth(clamp(k * 1.25));
    c.lens = 0.05 * (1 - clamp(u));
    c.focus = Math.max(0.1, c.pos.z);
    const at = c.aim(s, stage);
    for (const m of [this.shadow, this.film]) {
      const w = m.material.uniforms;
      w.gate.value = n;
      w.pull.value = kick;
      w.time.value = x / FPS;
      w.eye.value.copy(c.pos);
      w.roll.value = this.atlas.texture;
      w.print.value = this.print.texture;
      w.next.value = next ?? this.atlas.texture;
      w.open.value = out ? step(u, 0.35, 0.8) : step(x, HIT.future + 6, HIT.future + 18);
      if (out) w.pull.value = 0;
      w.sun.value.set(-0.20 + 0.16 * (s.light[0] - 0.5) * 2, -0.34 + 0.16 * (s.light[1] - 0.5) * 2, -1);
    }
    stage.clear(lin(0xffb000));
    stage.renderer.setRenderTarget(stage.sample);
    stage.renderer.render(this.scene, at);
    // The words.
    const away = out ? 0 : smooth(span(x, HIT.future - 2, HIT.future + 12));
    if (away < 1) {
      this.words.forEach((all, i) => { rise(all, x, S.film + 6 + i * 6, { each: 0.8, low: 120, hz: 3.0, damp: 0.58 }); for (const m of all) { m.fade(x < S.film + 6 + i * 6 + m.k * 0.8 ? 0 : 1 - away); m.position.x = m.home[0] - 260 * away; } });
      const from = HIT.record + 20;
      rise(this.note, x, from, { each: 0.35, low: 30 });
      for (const m of this.note) { m.fade((x < from + m.k * 0.35 ? 0 : 1) * (1 - away)); m.position.x = m.home[0] - 260 * away; }
      const born = spring((x - S.film - 18) / FPS, 3.2, 0.5);
      const on = x >= HIT.record ? 1 : 0;
      this.dot.position.set(rec[0] - W / 2 - 260 * away, H / 2 - rec[1], 0);
      this.glow.position.copy(this.dot.position);
      this.dot.scale.setScalar(Math.max(0.001, born * (1 + 0.42 * kick * on) * (1 - 0.18 * pressed(x, [HIT.record]) * (x < HIT.record + 20 ? 1 : 0))));
      this.dot.fade(1 - away);
      this.glow.scale.setScalar(1 + 1.1 * (1 - kick));
      this.glow.fade(on * 0.42 * kick * (1 - away));
      settle(this.sign);
      stage.renderer.render(this.sign, at);
    }
    if (out) { this.hand.draw(s, stage, ...REST); return; }
    // The pointer.
    const trips = [[S.film + 3, HIT.record - 5, rec[0] + 3, rec[1] + 3, 60], [HIT.record + 26, HIT.record + 74, 1560, 700, -40], [2150, 2182, NEXT[0] + 456, NEXT[1] - 6, 20], [HIT.future + 3, S.source - 1, ...NEXT, 0]];
    let [px, py] = [W / 2 + 7, 509];
    for (const [a, b, tx, ty, bow] of trips) { const e = inOutCubic(span(x, a, b)); px = mix(px, tx, e); py = mix(py, ty, e) + bow * Math.sin(Math.PI * e); }
    this.hand.draw(s, stage, px, py + 3 * Math.sin(x * 0.07), { press: pressed(x, [HIT.record, HIT.future]), rings: [[x - HIT.record, rec[0], rec[1], brand.main, 130], [x - HIT.future, px, py, 0xffffff, 130]] });
  }
}

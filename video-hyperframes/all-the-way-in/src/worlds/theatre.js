// Beats 42 to 54. The moon was a spotlight, on a red velvet curtain. The pointer lands on the stage, and wherever it goes the light
// comes after it, a little late, as somebody up there has to turn the lamp.
import * as THREE from 'three';
import { Cam, Page, Pass, lin } from '../engine/stage.js';
import { NOISE, RAY, setRay } from '../engine/glsl.js';
import { Lit } from '../engine/lit.js';
import { settle, shape } from '../engine/flat.js';
import { letters } from '../kit/solid.js';
import { slab } from '../kit/device.js';
import { outline, profile } from '../drop.js';
import { clamp, glide, hash, inCubic, inOutCubic, mix, outCubic, smooth, span, spring, step } from '../engine/ease.js';
import { Hand, SIZE, dive, vec } from '../hand.js';
import { leaving } from '../away.js';
import { REST } from './source.js';
import { FPS, HIT, S, W, H } from '../timing.js';
import { HOPS } from '../moves.js';

const WALL = -2.4;
export const FAR = { at: vec(0, 3.1, WALL - 0.75), out: vec(0, 0, 1), tall: 5.6 };
/** Where we stand when the curtain opens. */
const HERE = { pos: vec(0, 3.6, 14.1), look: vec(0, 1.9, WALL) };
/** Where the pointer is, in pixels, when we are through. */
export const NEXT = [W * 0.31, H * 0.66];

const PTS = [[0, 0], [0, 17.2], [4.1, 13.4], [6.9, 19.9], [10.0, 18.5], [7.2, 12.2], [12.6, 12.0]].map(([x, y]) => new THREE.Vector2(x, -y));
const LONG = Math.hypot(8.45, 19.2);
const LEAN = Math.atan2(8.45, 19.2);
const UNIT = 1.42 / LONG;
const fat = (by) => PTS.map((b, i) => {
  const n = PTS.length;
  const d1 = b.clone().sub(PTS[(i + n - 1) % n]).normalize();
  const d2 = PTS[(i + 1) % n].clone().sub(b).normalize();
  const nn = new THREE.Vector2(-(d1.y + d2.y), d1.x + d2.x).normalize();
  return b.clone().addScaledVector(nn, -by * Math.min(2.3, 1 / Math.max(0.35, nn.dot(new THREE.Vector2(-d1.y, d1.x)))));
});
/** The pointer as a solid thing, standing on its tail. */
function body(by, deep) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(fat(by)), { depth: deep, bevelEnabled: true, bevelThickness: 0.35, bevelSize: 0.35, bevelOffset: -0.35, bevelSegments: 4, steps: 1 });
  g.translate(-8.45, 19.2, -deep / 2).rotateZ(-LEAN).scale(UNIT, UNIT, UNIT);
  return g;
}

const WAIT = [0, 4, 9, 3, 3, 3, 3, 3, 3, 3, 5, 3, 12, 14];
/** Where it is, how squashed, how far it leans, how far it has turned over. */
function act(x) {
  if (x <= HOPS[0][0]) return { x: 0, y: 0, z: HOPS[0][3], sy: 1, lean: 0, spin: 0 };
  let i = 0;
  while (i < HOPS.length - 1 && x >= HOPS[i + 1][0]) i++;
  const [t0, x0, , z0] = HOPS[i];
  const land = (x - t0) / FPS;
  let sy = 1 - 0.34 * Math.exp(-land * 13) * Math.cos(land * 27);
  let lean = 0;
  if (i === HOPS.length - 1) return { x: x0, y: 0, z: z0, sy, lean, spin: 0 };
  const [t1, x1, high, z1] = HOPS[i + 1];
  const go = Math.min(t1 - 6, t0 + WAIT[i + 1]);
  const u = clamp((x - go) / (t1 - go));
  const crouch = x < go ? step(x, go - 7, go) : 0;
  sy *= 1 - 0.22 * crouch;
  if (u > 0) sy = 1 + 0.17 * Math.abs(1 - 2 * u) ** 1.5 * Math.min(1, u * 9) * Math.min(1, (1 - u) * 14);
  const way = Math.sign(x1 - x0);
  const far = Math.min(1, Math.abs(x1 - x0) / 2);
  lean = way * far * (0.20 * crouch * -1 + (u > 0 ? 0.34 * Math.cos(Math.PI * u) : 0));
  const spin = Math.abs(x1 - x0) > 3 && u > 0 ? way * Math.PI * 2 * smooth(clamp((u - 0.08) / 0.84)) : 0;
  return { x: mix(x0, x1, u), y: 4 * high * u * (1 - u), z: mix(z0, z1, u), sy, lean, spin };
}
// Somebody turns the lamp: it is late, and it overshoots.
const PULL = Array.from({ length: 64 }, (_, k) => Math.exp(-k * 0.105) * Math.sin((k + 0.5) * 0.150));
const ALL = PULL.reduce((a, b) => a + b, 0);
function lampAt(x) {
  let [a, b, c] = [0, 0, 0];
  for (let k = 0; k < PULL.length; k++) { const p = act(x - 1 - k); a += PULL[k] * p.x; b += PULL[k] * p.y; c += PULL[k] * p.z; }
  return [a / ALL, b / ALL, c / ALL];
}

const BEAM = /* glsl */ `${RAY}${NOISE}
uniform vec3 lamp, aim; uniform float wide, amount, time, seed, wall;
void main() {
  vec3 ro, rd; ray(ro, rd);
  vec3 A = aim - lamp; float D = length(A); A /= D; float k = wide / D, c2 = 1.0 / (1.0 + k * k);
  vec3 co = ro - lamp; float a = dot(rd, A), b0 = dot(co, A);
  float qa = a * a - c2, qb = 2.0 * (a * b0 - dot(rd, co) * c2), qc = b0 * b0 - dot(co, co) * c2;
  float h = qb * qb - 4.0 * qa * qc; if (h <= 0.0 || qa >= 0.0) discard;
  h = sqrt(h); float t0 = (-qb + h) / (2.0 * qa), t1 = (-qb - h) / (2.0 * qa);
  t0 = max(t0, 0.0); t1 = min(t1, (wall - ro.z) / min(rd.z, -1e-4)); if (rd.y < 0.0) t1 = min(t1, -ro.y / rd.y);
  if (t1 <= t0) discard;
  float sum = 0.0;
  for (int i = 0; i < 6; i++) { float t = mix(t0, t1, (float(i) + seed) / 6.0); vec3 p = ro + rd * t; float s = b0 + a * t; if (s <= 0.0) continue; float r = length(p - lamp - A * s) / (k * s); sum += (0.16 + 3.4 * pow(fbm(p * vec3(1.0, 0.7, 1.0) + vec3(time * 0.16, -time * 0.08, time * 0.05)), 2.6)) * (1.15 - 0.75 * r * r) * min(3.0, D / s); }
  float c = 1.0 - exp(-sum / 6.0 * (t1 - t0) * 0.040);
  // Dust that is only there where the light is.
  float dust = 0.0;
  for (int i = 0; i < 7; i++) { float z = 9.5 - float(i) * 1.7; float t = (z - ro.z) / min(rd.z, -1e-4); if (t < t0 || t > t1) continue; vec3 p = ro + rd * t; vec2 q = p.xy * 2.3 + float(i) * 7.7 + vec2(time * 0.16, -time * 0.10 + 0.2 * sin(time * 0.7 + float(i))); vec2 id = floor(q); float h1 = hash31(vec3(id, float(i))); float h2 = hash31(vec3(id.yx, float(i) + 9.0)); vec2 e = fract(q) - 0.2 - 0.6 * vec2(h1, h2); dust += step(0.45, h2) * smoothstep(0.030 + 0.022 * h1, 0.0, length(e)) * (0.4 + 0.6 * sin(time * (1.0 + 2.0 * h1) + h2 * 40.0)); }
  o = vec4((vec3(1.0, 0.83, 0.63) * c + vec3(1.0, 0.88, 0.72) * max(dust, 0.0) * 0.5) * amount, 1.0);
}`;

// The house, which we only see on the way out: rows of drops, seen from behind, the arch of the stage and its lamps.
const ROWS = 19;
const SEATS = 44;
const PIT = -1.25;
const house = () => {
  const u = { time: { value: 0 }, joy: { value: 0 }, white: { value: 0 }, spot: { value: 0 }, prof: { value: profile() } };
  const mat = (vertexShader, fragmentShader, o = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader, fragmentShader: `precision highp float; uniform float time, joy, white, spot; out vec4 o; const vec3 WARM = vec3(1.0, 0.44, 0.16);\n${fragmentShader}`, uniforms: u, ...o });
  const scene = new THREE.Scene();
  const add = (g, m) => { const k = new THREE.Mesh(g, m); k.frustumCulled = false; scene.add(k); return k; };
  const copies = (list, name, size, extra = []) => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1.2, -1.1, 0, 1.2, -1.1, 0, 1.2, 2.2, 0, -1.2, 2.2, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(list.flat()), size));
    for (const [k, l, n] of extra) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(l.flat()), n));
    g.instanceCount = list.length;
    return g;
  };
  // The arch: a wall with a hole in it, a gold band round the hole, and boxes with small lamps on both sides.
  const wall = new THREE.PlaneGeometry(90, 50).translate(0, 18, 0);
  add(wall, mat('out vec3 p; void main() { p = position; gl_Position = projectionMatrix * viewMatrix * vec4(position.xy, 3.4, 1.0); }', `in vec3 p;
    float hole(vec2 q) { q.y -= 3.6; vec2 d = abs(q) - vec2(10.4, 5.4) + 2.4; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 2.4; }
    void main() {
      float d = hole(p.xy); if (d < 0.0) discard;
      float near = exp(-d * 0.42);
      vec3 c = vec3(0.060, 0.008, 0.010) * (0.25 + 1.6 * near);
      float band = smoothstep(0.0, 0.03, d) * smoothstep(0.86, 0.83, d); float round = d / 0.85 * 2.0 - 1.0;
      c = mix(c, vec3(0.95, 0.52, 0.16) * (0.10 + 0.55 * sqrt(max(0.0, 1.0 - round * round)) * (0.5 + 0.5 * smoothstep(0.9, -0.6, round))) * (0.55 + 0.45 * white), band);
      float out_ = smoothstep(1.25, 1.28, d) * smoothstep(1.42, 1.39, d); c = mix(c, vec3(0.60, 0.32, 0.10) * 0.45, out_);
      // Boxes.
      float x = abs(p.x) - 13.0; if (x > 0.0) { float y = mod(p.y + 0.4, 3.3); float id = floor((p.y + 0.4) / 3.3); if (id >= 0.0 && id < 5.0) { float rail = smoothstep(0.80, 0.82, y) * smoothstep(1.62, 1.60, y); float sw = 0.5 + 0.5 * cos(x * 3.1);
        c = mix(c, vec3(0.34, 0.030, 0.034) * (0.25 + 0.5 * sw) * (0.6 + 0.5 * white), rail); c = mix(c, vec3(0.012, 0.004, 0.005), smoothstep(1.62, 1.66, y));
        c += WARM * 0.7 * smoothstep(1.56, 1.60, y) * smoothstep(1.68, 1.64, y);
        vec2 q = vec2(mod(x, 2.027) - 1.013, y - 1.22); float r = length(q); c += WARM * (smoothstep(0.13, 0.09, r) * 3.2 + 0.30 * exp(-r * 2.6)); } }
      o = vec4(c, 1.0);
    }`));
  // The front of the stage, and the floor of the house.
  add(new THREE.PlaneGeometry(60, 1.25).translate(0, PIT / 2, 0), mat('out vec3 p; void main() { p = position; gl_Position = projectionMatrix * viewMatrix * vec4(position.xy, 4.2, 1.0); }', 'in vec3 p; void main() { float g = fract(p.x / 1.5) - 0.5; o = vec4(vec3(0.10, 0.018, 0.012) * (0.55 + 0.45 * smoothstep(0.5, 0.44, abs(g))) + WARM * 0.65 * exp(p.y * 4.5) * exp(-g * g * 16.0) + WARM * 0.4 * smoothstep(-0.05, -0.02, p.y), 1.0); }'));
  add(new THREE.PlaneGeometry(90, 60), mat('void main() { vec3 p = vec3(position.x, 0.0, 4.2 + position.y + 30.0); p.y = -1.25 + 0.16 * (p.z - 4.2); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }', 'void main() { o = vec4(0.006, 0.0022, 0.0028, 1.0); }'));
  // The people.
  const seats = [];
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < SEATS; i++) {
    const k = i * 13.1 + j * 71.7;
    if (hash(k + 5) < 0.03) continue;
    const r = 0.42 * (0.88 + 0.26 * hash(k + 1));
    const z = 6.0 + j * 1.45;
    seats.push([(i - (SEATS - 1) / 2 + (j % 2) * 0.5) * 1.04 + 0.16 * (hash(k) - 0.5), PIT + 0.16 * (z - 4.2) + 0.55, z, r, hash(k + 2), hash(k + 3), 0, 0]);
  }
  const crowd = copies(seats.map((q) => q.slice(0, 4)), 'seat', 4, [['who', seats.map((q) => q.slice(4, 6)), 2]]);
  add(crowd, mat('in vec4 seat; in vec2 who; uniform float time, joy; out vec2 q; out vec3 w; void main() { q = position.xy; float hop = joy * abs(sin(time * (8.0 + 3.0 * who.x) + who.y * 6.28)) * 0.34; float lean = joy * 0.10 * sin(time * 7.0 + who.y * 9.0); w = vec3(seat.x + (q.x + lean * q.y) * seat.w, seat.y + hop + q.y * seat.w, seat.z); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }', `in vec2 q; in vec3 w; uniform sampler2D prof;
    void main() {
      vec4 t = texture(prof, vec2((q.y + 1.0) / 3.05, 0.5)); float d = q.y < -1.0 || q.y > 2.05 ? 1.0 : (abs(q.x) - t.x) / sqrt(1.0 + t.y * t.y); if (d > 0.0) discard;
      float far = clamp((w.z - 6.0) / 24.0, 0.0, 1.0);
      float rim = smoothstep(-0.13, 0.0, d) * smoothstep(-0.9, 0.7, q.y);
      float to = exp(-w.x * w.x / 160.0);
      vec3 light = mix(vec3(1.0, 0.16, 0.10) * (0.30 + 0.75 * spot * to), vec3(1.0, 0.96, 0.94) * 1.35, white) * mix(1.0, 0.42, far);
      o = vec4(vec3(0.0085, 0.0030, 0.0036) * (1.0 + 2.0 * (1.0 - far)) + light * rim, 1.0);
    }`));
  // The bulbs in the gold band, and the lamps along the front of the stage.
  const bulbs = [];
  const [hw, hh, r] = [10.4 + 0.42, 5.4 + 0.42, 2.4 + 0.42];
  const way = [];
  for (let y = -1.2; y < 3.6 + hh - r; y += 0.02) way.push([hw, y]);
  for (let a = 0; a < Math.PI / 2; a += 0.007) way.push([hw - r + r * Math.cos(a), 3.6 + hh - r + r * Math.sin(a)]);
  for (let x = hw - r; x > 0; x -= 0.02) way.push([x, 3.6 + hh]);
  // From the top in the middle down both sides, all as far apart as the next.
  way.reverse();
  let [long, next] = [0, 0];
  for (let i = 1; i < way.length; i++) { long += Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]); if (long >= next) { for (const k of next ? [1, -1] : [1]) bulbs.push([k * way[i][0], way[i][1], 3.44, 0.17]); next += 0.74; } }
  for (let i = 0; i < 17; i++) bulbs.push([(i - 8) * 1.5, 0.02, 4.24, 0.15]);
  add(copies(bulbs, 'at', 4), mat('in vec4 at; out vec2 q; out float n; void main() { q = position.xy; n = at.x * 1.7 + at.y * 2.3; vec4 c = viewMatrix * vec4(at.xyz, 1.0); c.xy += position.xy * at.w * 2.6; gl_Position = projectionMatrix * c; }', `in vec2 q; in float n;
    void main() { float d = length(q) * 2.6; if (d > 2.6) discard; float run = 0.75 + 0.25 * sin(n - time * 9.0); o = vec4((WARM * 0.75 * exp(-d * 1.7) + vec3(1.0, 0.80, 0.55) * 2.6 * smoothstep(1.0, 0.7, d)) * run, 1.0); }`, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }));
  return { scene, u };
};

export class Theatre {
  constructor() {
    const lit = this.lit = new Lit(1536);
    lit.mood({ haze: 0x070204, floor: 0x8a5232, light: 1, mirror: 0.55 });
    lit.soft = 0.018;
    // The curtain, in two halves that hang from the outside.
    const fold = (x, y) => { const k = 0.72 + 0.28 * (1 - y / 15); const q = x + 0.10 * Math.sin(y * 0.5 + x * 0.8); return k * (0.20 * Math.sin(q * 7.1) + 0.075 * Math.sin(q * 14.2 + 1.3) + 0.10 * Math.sin(q * 2.63 + 2) + 0.03 * Math.sin(q * 23.0 + y * 0.3)); };
    const half = (way) => {
      const g = new THREE.PlaneGeometry(15, 15, 900, 24).translate(7.5, 7.5, 0);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const [x, y] = [p.getX(i), p.getY(i)]; p.setXYZ(i, way * (15 - x), y, fold(way * (15 - x) + 40, y)); }
      g.computeVertexNormals();
      return lit.add(g.translate(way * -15, 0, 0), 0xc20f1c, { gloss: 0, paint: `
        vec3 nn = normalize(vN), vv = normalize(eye - vW); if (dot(nn, vv) < 0.0) nn = -nn;
        float rim = pow(1.0 - clamp(dot(nn, vv), 0.0, 1.0), 2.2); float nap = 0.90 + 0.16 * noise(vec3(p.x * 34.0, p.y * 2.2, 0.0));
        c *= nap * (0.62 + 1.15 * rim);
        float hem = smoothstep(0.62, 0.60, p.y) * smoothstep(0.12, 0.14, p.y); float strand = 0.60 + 0.40 * sin(p.x * 95.0);
        shine = 0.0; return mix(c, vec3(0.72, 0.36, 0.07) * strand * (0.55 + 0.6 * rim), hem);` });
    };
    this.halves = [half(-1), half(1)];
    this.halves.forEach((m, i) => m.position.set(i ? 15 : -15, 0.02, WALL));
    // What is behind it.
    this.beyond = lit.add(new THREE.PlaneGeometry(40, 22), 0xffffff, { gloss: 0, glow: 1, glsl: 'uniform sampler2D art; uniform vec2 pic; uniform float on;', uniforms: { art: { value: null }, pic: { value: new THREE.Vector2(FAR.tall * (W / H), FAR.tall) }, on: { value: 1 } }, paint: 'light = 1.0; vec2 q = p.xy / pic + 0.5; return texture(art, clamp(q, 0.004, 0.996)).rgb * on;' });
    this.beyond.position.copy(FAR.at);
    // The words stand on a platform.
    this.set = new THREE.Group();
    lit.root.add(this.set);
    const keep = (m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); this.set.add(m); return m; };
    keep(lit.add(slab(14.6, 0.40, 0.72, { r: 0.03, bevel: 0.02 }), 0x2b1013, { gloss: 0.6 }), 0, 0.20, -1.42);
    keep(lit.add(slab(14.6, 0.035, 0.02, { r: 0.008, bevel: 0.006 }), 0xe0a850, { gloss: 0.9 }), 0, 0.375, -1.05);
    this.words = letters(lit, 'black', 'It follows you.', { cap: 1.50, deep: 0.34, track: -0.012, ink: 0xfff0da, side: 0xb3141c, gloss: 0.5 });
    for (const m of this.words) { keep(m, m.home, 0.40, m.ch === 'y' ? -1.03 : -1.40); }
    // The actor.
    this.actor = new THREE.Group();
    lit.root.add(this.actor);
    this.white = lit.add(body(1.35, 3.4), 0xffffff, { gloss: 0.7, glow: 0.10 });
    this.black = lit.add(body(0, 4.6), 0x0b0b0c, { gloss: 0.3 });
    this.actor.add(this.white, this.black);
    lit.ghosts.push(this.beyond);
    this.beam = new Pass(BEAM, { invP: { value: new THREE.Matrix4() }, camW: { value: new THREE.Matrix4() }, lamp: { value: new THREE.Vector3() }, aim: { value: new THREE.Vector3() }, wide: { value: 1.7 }, amount: { value: 1 }, time: { value: 0 }, seed: { value: 0 }, wall: { value: WALL + 0.1 } }, { transparent: true, blending: THREE.AdditiveBlending });
    // The people in front of us.
    this.page = new Page();
    this.crowd = new THREE.Scene();
    const pts = outline(40).map(([x, y]) => new THREE.Vector2(x, y));
    const geo = new THREE.ShapeGeometry(new THREE.Shape(pts));
    this.heads = [];
    const seat = (x, y, r, back) => { const g = new THREE.Group(); const rim = shape(geo, 0xffffff); const dark = shape(geo, back ? 0x14070a : 0x060203); rim.scale.setScalar(r + 1.2); dark.scale.setScalar(r); dark.position.y = -2.0; g.add(rim, dark); g.home = [x, y]; g.r = r; g.rim = rim; this.crowd.add(g); this.heads.push(g); };
    for (let i = 0; i < 13; i++) seat(-960 + 160 * i + 22 * (hash(i + 3) - 0.5), -452 + 16 * (hash(i * 3.1) - 0.5), 52 + 9 * hash(i * 1.7), true);
    for (let i = 0; i < 9; i++) seat(-930 + 233 * i + 40 * (hash(i + 31) - 0.5), -560 + 22 * (hash(i * 5.3) - 0.5), 82 + 12 * hash(i * 2.9), false);
    this.cam = new Cam({ fov: 32, near: 0.05, far: 120 });
    const at = (k, list) => glide(list.map((p) => [p[0], p[k]]));
    const way = [[1260, 0, 7.4, 17], [1290, 0, 3.8, 16.4], [1312, -0.3, 3.75, 16.0], [1340, -1.7, 3.6, 15.3], [1440, 1.7, 3.6, 15.1], [1472, 1.8, 3.65, 15.0], [1515, 0, 3.8, 14.9], [1575, 0, 3.6, 14.3], [1590, 0, 3.6, 14.1]];
    const see = [[1260, 0, 7.4], [1290, 0, 2.25], [1312, -0.2, 1.95], [1340, -0.75, 1.62], [1440, 0.75, 1.62], [1472, 0.8, 1.66], [1515, 0, 1.85], [1575, 0, 1.62], [1590, 0, 1.9]];
    this.way = [1, 2, 3].map((k) => at(k, way));
    this.see = [1, 2].map((k) => at(k, see));
    this.m = new THREE.Matrix4();
    this.back = leaving('stage', FAR.at.distanceTo(HERE.pos), FAR.tall / 2 / Math.tan((16 * Math.PI) / 180));
  }
  /** The way out: backwards over everybody's heads, while the curtain closes and the lamp finds it. */
  leave(s, stage, x) {
    const art = stage.still(this.after, S.outStage);
    this.house ??= house();
    this.hand ??= new Hand();
    const c = this.cam;
    const u = this.back(x);
    c.fov = 32;
    c.focus = c.lens = 0;
    dive(c, FAR, HERE, u, smooth(clamp(u * 1.3)));
    c.pos.y += 3.4 * smooth(clamp(-u / 1.2));
    c.look.y += 0.9 * smooth(clamp(-u / 1.2));
    const at = c.aim(s, stage);
    const f = x - S.outStage;
    const open = 1 - inOutCubic(span(f, 3, 29));
    const ripple = f > 26 ? 0.010 * Math.exp(-(f - 26) / 8) * Math.sin((f - 26) * 0.55) : 0;
    this.halves.forEach((m, i) => { m.scale.x = 1 - 0.80 * open - ripple; m.position.x = (i ? 15 : -15) * (1 + 0.02 * open); });
    this.beyond.visible = open > 0.002;
    this.beyond.material.uniforms.on.value = 1;
    this.beyond.material.uniforms.art.value = art;
    this.set.visible = this.actor.visible = false;
    // The lamp is behind us now.
    const on = step(f, 27, 30);
    const lit = this.lit;
    const aim = vec(0, c.look.y + 0.1, WALL);
    lit.from.set(0.16, 0.30, 1).normalize();
    lit.u.pool.value.set(aim.x, aim.y, aim.z, -2.55);
    lit.u.keyC.value.copy(lin(0xffe9c8)).multiplyScalar(2.9 * on);
    lit.u.skyC.value.copy(lin(0x7a3550)).multiplyScalar(0.20).lerp(new THREE.Color(0.55, 0.56, 0.58), smooth(open) * 0.62);
    lit.u.floorC.value.copy(lin(0xb0202c)).multiplyScalar(0.060 * on);
    lit.render(s, stage, at, vec(0, 1.8, -0.6), 7.6);
    const h = this.house;
    h.u.time.value = x / FPS;
    h.u.joy.value = step(f, 2, 14);
    h.u.white.value = smooth(open);
    h.u.spot.value = on;
    stage.renderer.setRenderTarget(stage.sample);
    stage.renderer.clearDepth();
    stage.renderer.render(h.scene, at);
    if (on > 0) { const B = this.beam.u; B.aim.value.copy(aim); B.lamp.value.copy(aim).addScaledVector(lit.from, 48); B.wide.value = 2.55; B.amount.value = 0.30 * on; B.time.value = x / FPS; B.seed.value = s.seed; setRay(B, at); this.beam.draw(stage.renderer, stage.sample); }
    this.hand.draw(s, stage, ...REST);
  }
  /** A place in the room behind a pixel of the frame, `deep` in front of the camera. */
  behind(px, py, deep) { const h = deep * Math.tan((this.cam.fov * Math.PI) / 360); return this.cam.c.localToWorld(vec((px / (W / 2) - 1) * h * (W / H), (1 - py / (H / 2)) * h, -deep)); }
  /** The pointer: flat in the frame at first, then an actor, then flat again. */
  cast(x, stage) {
    const c = this.cam;
    const g = this.actor;
    g.visible = !stage.bare;
    const flat = (deep, px, py, roll) => { // where it stands if it is to look like the pointer on a screen
      const k = (SIZE * 2 * deep * Math.tan((c.fov * Math.PI) / 360)) / H / UNIT;
      const a = LEAN + roll;
      const tip = this.behind(px, py, deep);
      return { p: tip.add(vec(Math.sin(a) * LONG * UNIT * k, -Math.cos(a) * LONG * UNIT * k, 0)), k, a };
    };
    let glow = 0.10 + 0.90 * (1 - step(x, S.stage + 4, S.stage + 24));
    let flatly = glow;
    if (x < HOPS[0][0]) {
      const from = flat(18.1, W / 2 + 12, H / 2 + 18, 0);
      const u = span(x, S.stage + 1, HOPS[0][0]);
      const y = from.p.y + (0 - from.p.y) * (1.55 * u * u - 0.55 * u);
      const k = mix(from.k, 1, smooth(u));
      g.position.set(mix(from.p.x, 0, u), y, mix(from.p.z, HOPS[0][3], smooth(u)));
      g.scale.setScalar(k);
      g.rotation.set(0, 0, mix(from.a, -Math.PI * 2, smooth(u)));
    } else {
      const a = act(x);
      const wide = 1 / Math.sqrt(a.sy);
      g.scale.set(wide, a.sy, wide);
      // It looks round, and in the end it bows.
      const look = 0.75 * Math.sin((x - 1290) * 0.21) * (1 - step(x, 1308, 1316)) * step(x, 1290, 1294);
      const bow = step(x, 1527, 1540) * (1 - step(x, 1558, 1572));
      g.rotation.set(0.78 * bow, look + a.lean * 0.9 + 0.35 * bow, 0);
      // It turns over round its own middle.
      const mid = 0.62 * a.sy;
      const r = -a.spin - a.lean;
      g.rotation.z = r;
      g.position.set(a.x - Math.sin(-r) * mid * (a.spin ? 1 : 0), a.y + (a.spin ? mid * (1 - Math.cos(r)) : 0), a.z);
    }
    const out = step(x, HIT.curtain + 2, S.glass);
    if (out > 0) {
      const to = flat(4, ...NEXT, 0);
      const u = inOutCubic(span(x, HIT.curtain + 2, S.glass - 1));
      const eye = c.pos;
      const d0 = eye.distanceTo(g.position);
      const d1 = eye.distanceTo(to.p);
      const d = Math.exp(mix(Math.log(d0), Math.log(d1), u));
      const dir = g.position.clone().sub(eye).normalize().lerp(to.p.clone().sub(eye).normalize(), u).normalize();
      dir.y += 0.10 * Math.sin(Math.PI * u);
      g.position.copy(eye).addScaledVector(dir, d);
      g.scale.setScalar(Math.exp(mix(0, Math.log(to.k), u)));
      g.rotation.set(0, 0, mix(0, to.a, u));
      glow = mix(glow, 1, step(u, 0.5, 1));
      flatly = glow;
    }
    this.white.c.glow.value = glow;
    this.black.c.glow.value = flatly > 0.101 ? flatly : 0;
  }
  /** The lamp, and what it has switched on. `on` is how bright everything is. */
  light(x) {
    const lit = this.lit;
    const [lx, ly, lz] = lampAt(x);
    const u = smooth(span(x, S.stage, 1292));
    const fall = this.actor.position;
    // It is the moon until the pointer is down.
    const aim = vec(mix(fall.x, lx, u), x < 1290 ? mix(7.4, 0.9, inCubic(span(x, S.stage + 5, 1296))) : 0.9 + 0.75 * ly - 0.0, mix(WALL, lz - 1.35, u));
    if (x >= 1290) aim.y = mix(mix(7.4, 0.9, inCubic(span(x, S.stage + 5, 1296))), 0.9 + 0.75 * ly, step(x, 1290, 1300));
    const wide = Math.exp(mix(Math.log(11.6), Math.log(2.05), outCubic(span(x, S.stage, 1290))));
    const lamp = vec(mix(0, -6.4, u), mix(7.6, 6.9, u), mix(16, 14.4, u));
    lit.from.copy(lamp).sub(aim).normalize();
    // The show is over: out it goes.
    const on = 1 - step(x, 1574, 1579);
    lit.u.pool.value.set(aim.x, aim.y, aim.z, -wide);
    lit.u.keyC.value.copy(lin(0xffe9c8)).multiplyScalar(2.75 * on);
    const open = step(x, HIT.curtain, HIT.curtain + 22);
    lit.u.skyC.value.copy(lin(0x7a3550)).multiplyScalar(0.17).lerp(new THREE.Color(0.55, 0.56, 0.58), open * 0.62);
    lit.u.floorC.value.copy(lin(0xb0202c)).multiplyScalar(0.060 * on);
    const B = this.beam.u;
    B.lamp.value.copy(aim).addScaledVector(lit.from, 17);
    B.aim.value.copy(aim);
    B.wide.value = wide;
    B.amount.value = 0.44 * on * step(x, 1276, 1300);
    B.time.value = x / FPS;
    // Letters it has touched stay lit.
    this.when ??= this.words.map((m) => { let f = 1336; while (f < 1450 && lampAt(f)[0] + 1.55 < m.home) f++; return f; });
    this.words.forEach((m, i) => {
      const t = (x - this.when[i]) / FPS;
      const g = t <= 0 ? 0 : clamp(t * 14);
      m.c.glow.value = g * on * 0.97;
      m.c.color.value.copy(lin(0xfff0da)).multiplyScalar(mix(0.36, 1, g) + 1.1 * Math.exp(-Math.max(0, t) * 7) * g);
      const j = t > 0 ? 0.20 * Math.exp(-t * 7) * Math.sin(t * 26) : 0;
      m.scale.set(1 - j * 0.35, 1 + j, 1);
    });
    this.at = aim;
    return on;
  }
  people(s, stage, x, on, drop = 0, near = 1) {
    const b = this.cam.spot(this.at, stage)[0] - W / 2;
    const white = step(x, HIT.curtain, HIT.curtain + 16);
    const joy = step(x, 1528, 1534) * (1 - step(x, 1566, 1574));
    this.heads.forEach((g, i) => {
      const k = i * 7 % 5;
      const beat = (((x - k * 1.6) % 30) + 30) % 30;
      const bob = 7 * Math.exp(-beat / 6) * Math.sin(beat * 0.45);
      const up = joy * 26 * Math.abs(Math.sin((x - 1528 + k * 5) * 0.105 * 2));
      const [hx, hy] = g.home;
      const px = hx * near;
      g.position.set(px + s.lens[0] * (i > 12 ? 7 : 3), hy * near - (near - 1) * 420 - drop + bob + up + s.lens[1] * (i > 12 ? 7 : 3), 0);
      g.scale.setScalar(near);
      // They watch the light.
      g.rotation.z = clamp((px - b) / 9000, -0.10, 0.10) + 0.012 * Math.sin(x * 0.05 + i);
      const l = 0.030 + 0.42 * on * Math.exp(-(((px - b) / 380) ** 2));
      g.rim.u.fill.value.set(l + 0.75 * white, l * 0.42 + 0.72 * white, l * 0.30 + 0.70 * white, 1);
    });
    settle(this.crowd);
    stage.renderer.setRenderTarget(stage.sample);
    stage.renderer.render(this.crowd, this.page.aim(s, stage));
  }
  draw(s, stage) {
    const x = s.x;
    if (x >= S.outStage) { this.leave(s, stage, x); return; }
    const art = this.next && x > 1578 ? stage.still(this.next, S.glass) : null;
    const c = this.cam;
    c.fov = 32;
    c.pos.set(...this.way.map((f) => f(Math.min(x, HIT.curtain))));
    c.look.set(this.see[0](Math.min(x, HIT.curtain)), this.see[1](Math.min(x, HIT.curtain)), WALL);
    // The landing shakes the house a little.
    const thud = (x - 1290) / FPS;
    if (thud > 0) c.pos.y += 0.05 * Math.exp(-thud * 9) * Math.sin(thud * 60);
    const u = inCubic(span(x, HIT.curtain + 3, S.glass));
    if (u > 0) dive(c, { ...FAR, at: FAR.at }, { pos: c.pos.clone(), look: c.look.clone() }, u, smooth(clamp(u * 1.3)));
    c.focus = 0;
    const at = c.aim(s, stage);
    this.cast(x, stage);
    const on = this.light(x);
    // The curtain.
    const open = track2(x);
    this.halves.forEach((m, i) => { m.scale.x = 1 - 0.80 * open; m.position.x = (i ? 15 : -15) * (1 + 0.02 * open); });
    this.beyond.visible = x > 1579;
    // First there is light under the curtain.
    this.beyond.material.uniforms.on.value = step(x, 1579, HIT.curtain) ** 2;
    this.beyond.material.uniforms.art.value = art;
    this.set.position.y = -2.6 * Math.max(smooth(span(x, 1577, 1592)), 1 - outCubic(span(x, 1311, 1340)));
    this.set.visible = x > 1311 && x < 1580;
    this.lit.render(s, stage, at, vec(this.at.x * 0.55, 1.8, -0.6), 7.6);
    if (this.beam.u.amount.value > 0.001) { setRay(this.beam.u, at); this.beam.u.seed.value = s.seed; this.beam.draw(stage.renderer, stage.sample); }
    const near = 1 + 2.2 * u;
    this.people(s, stage, x, on, 420 * (1 - step(x, S.stage + 6, 1298)) + 260 * u, near);
  }
}
const track2 = (x) => { const u = span(x, HIT.curtain, HIT.curtain + 27); return 1 - (1 - u) ** 2.4; };

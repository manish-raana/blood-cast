// Bar 9. Through the eye and along the bloodstream, behind the pearl. It becomes four, and each one takes
// the stream somewhere else.
import * as THREE from 'three';
import { Cam, Pass, lin } from '../engine/stage.js';
import { line, metrics } from '../engine/type.js';
import { type, settle } from '../engine/flat.js';
import { track, glide, outCubic, step, span, mix, clamp, smooth, hash, outBack } from '../engine/ease.js';
import { S } from '../timing.js';

// Which way the vessel runs.
const PATH = /* glsl */ `
vec2 path(float z) { return vec2(sin(z * 0.105) * 2.3 + sin(z * 0.043 + 1.0) * 2.6, cos(z * 0.083) * 1.5 + sin(z * 0.057) * 1.7); }`;
const path = (z) => [Math.sin(z * 0.105) * 2.3 + Math.sin(z * 0.043 + 1) * 2.6, Math.cos(z * 0.083) * 1.5 + Math.sin(z * 0.057) * 1.7];

const FLESH = /* glsl */ `
uniform vec3 eye, ground; uniform vec4 lamp[4]; uniform float power, ahead;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.545); }
// Noise that meets itself again after going once round the vessel, \`n\` cells wide.
float noise(vec2 a, float n, float tall) {
  vec2 p = vec2((a.x / 6.2831853 + 0.5) * n, a.y * tall); vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float l = mod(i.x, n), r = mod(i.x + 1.0, n);
  return mix(mix(h2(vec2(l, i.y)), h2(vec2(r, i.y)), f.x), mix(h2(vec2(l, i.y + 1.0)), h2(vec2(r, i.y + 1.0)), f.x), f.y);
}
// Wet, and light goes into it.
vec3 flesh(vec3 p, vec3 n, vec3 base, float thin, float wet) {
  vec3 v = normalize(eye - p); float nv = clamp(dot(n, v), 0.0, 1.0);
  float e = 0.20 * power * (0.35 + 0.65 * nv), s = 0.10 * power * pow(nv, 80.0);
  for (int i = 0; i < 4; i++) {
    if (lamp[i].w <= 0.0) continue;
    vec3 l = lamp[i].xyz - p; float d2 = dot(l, l); l /= sqrt(d2);
    float a = lamp[i].w / (1.0 + d2 * 0.26);
    float k = dot(n, l);
    e += a * (max(k, 0.0) * 0.95 + pow(clamp(0.5 + 0.5 * k, 0.0, 1.0), 2.0) * 0.40 + thin * pow(clamp(dot(-l, v), 0.0, 1.0), 4.0) * 1.1);
    s += a * pow(max(dot(n, normalize(l + v)), 0.0), 130.0) * 0.42;
  }
  // Each colour has its own shoulder, so bright flesh stays red.
  vec3 c = 1.0 - exp(-base * e * 1.75);
  c += vec3(1.0, 0.74, 0.68) * s * wet + vec3(1.0, 0.10, 0.06) * pow(1.0 - nv, 4.0) * 0.16 * power * wet;
  // Far away it all glows.
  float d = distance(eye, p);
  return mix(c, vec3(0.52, 0.014, 0.010) * ahead, 1.0 - exp(-max(d - 7.0, 0.0) * 0.045)) + ground;
}`;

const WALL_V = /* glsl */ `
in vec2 at; out vec3 vP; out vec2 vA; uniform float from, swell; ${PATH}
void main() { float z = from + at.y; vec2 m = path(z); vP = vec3(m + vec2(cos(at.x), sin(at.x)) * 2.75 * swell, z); vA = vec2(at.x, z); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`;
const WALL_F = /* glsl */ `
precision highp float; in vec3 vP; in vec2 vA; out vec4 o; ${FLESH}
// Folds across it, and smaller ones along it. Up close the folds go by faster than a shutter can catch,
// and would only flicker, so there they are smeared out.
float bump(vec2 a, float keep) {
  float w = noise(a, 8.0, 0.35) * 2.4;
  float y = keep * (0.20 * sin(a.y * 2.1 + w + 0.6 * sin(a.x * 2.0)) + 0.06 * sin(a.y * 5.3 + w * 2.0 + a.x * 3.0));
  y += 0.045 * sin(a.x * 7.0 + 2.2 * sin(a.y * 0.7 + 1.5 * sin(a.x)));
  return y + 0.042 * noise(a, 57.0, 3.2) + 0.012 * noise(a, 150.0, 9.0);
}
void main() {
  float e = 0.008;
  float keep = mix(0.10, 1.0, smoothstep(3.0, 11.0, distance(eye, vP)));
  float h = bump(vA, keep); vec2 g = vec2(bump(vA + vec2(e, 0), keep) - h, bump(vA + vec2(0, e), keep) - h) / e;
  vec3 out_ = vec3(cos(vA.x), sin(vA.x), 0.0), along = vec3(-sin(vA.x), cos(vA.x), 0.0);
  vec3 n = normalize(-out_ + along * g.x / 2.75 + vec3(0, 0, 1) * g.y);
  // Thin veins in the wall.
  float vein = smoothstep(0.045, 0.0, abs(noise(vA, 19.0, 0.55) - 0.5)) * 0.6;
  vec3 base = mix(vec3(0.62, 0.020, 0.017), vec3(0.20, 0.004, 0.014), vein) * (0.34 + 2.3 * clamp(h + 0.12, 0.0, 0.42));
  o = vec4(flesh(vP, n, base, 0.0, 0.55), 1.0);
}`;
const CELL_V = /* glsl */ `
in vec4 a; in vec4 b; out vec3 vP, vN; uniform float from, len, drift, spin; ${PATH}
mat3 turn(vec3 k, float t) { float c = cos(t), s = sin(t), d = 1.0 - c; return mat3(c + k.x * k.x * d, k.y * k.x * d + k.z * s, k.z * k.x * d - k.y * s, k.x * k.y * d - k.z * s, c + k.y * k.y * d, k.z * k.y * d + k.x * s, k.x * k.z * d + k.y * s, k.y * k.z * d - k.x * s, c + k.z * k.z * d); }
void main() {
  float z = from + mod(a.z * len + drift * (0.75 + 0.5 * b.w) - from, len);
  vec3 c = vec3(path(z) + vec2(cos(a.x), sin(a.x)) * a.y, z);
  mat3 m = turn(normalize(b.xyz - 0.5), a.w * 6.28 + spin * (0.5 + b.w));
  vP = c + m * position * 0.52; vN = m * normal; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`;
const CELL_F = /* glsl */ `
precision highp float; in vec3 vP, vN; out vec4 o; ${FLESH}
void main() { vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; float nv = abs(dot(n, normalize(eye - vP))); o = vec4(flesh(vP, n, vec3(0.95, 0.034, 0.026) * mix(1.2, 0.8, nv), 1.0, 1.0), 1.0); }`;

const ROW_V = 'out vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const ROW_F = /* glsl */ `
precision highp float; in vec2 p; out vec4 o; uniform float front, t, seed, show;
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + seed) * 43758.545); }
// The stream goes on inside the letters.
vec3 stream(vec2 q) {
  vec3 c = vec3(1.0, 0.0437, 0.0296);
  for (int l = 0; l < 3; l++) {
    float f = float(l); float g = 92.0 - 14.0 * f;
    vec2 u = vec2(q.x - t * (13.0 + 6.0 * f), q.y + f * 37.0) / g; vec2 id = floor(u);
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
      vec2 k = id + vec2(i, j); float r = h1(k + f * 19.0); if (r > 0.62) continue;
      vec2 m = k + 0.5 + 0.55 * (vec2(h1(k + 3.1), h1(k + 7.7)) - 0.5);
      vec2 d = (u - m) * g; float a = h1(k + 5.0) * 3.14; d = mat2(cos(a), sin(a), -sin(a), cos(a)) * d; d.y /= mix(0.45, 1.0, h1(k + 9.0));
      float R = g * mix(0.26, 0.40, h1(k + 1.0)); float e = length(d) / R;
      float in_ = smoothstep(1.02, 0.97, e);
      float shade = mix(0.60, 1.12, smoothstep(0.15, 0.85, e)) - 0.42 * smoothstep(0.86, 1.0, e);
      c = mix(c, vec3(1.0, 0.0437, 0.0296) * mix(1.0, shade, 0.62), in_);
    }
  }
  return c;
}
void main() {
  float edge = front + 16.0 * sin(p.y * 0.034 + t * 0.7 + seed) + 9.0 * sin(p.y * 0.081 - t * 1.1);
  vec3 c = p.x < edge ? stream(p) : vec3(0.0125, 0.0120, 0.0140);
  o = vec4(c, show);
}`;

const ROWS = [['X', S.places], ['YouTube', S.places + 25 / 3], ['Twitch', S.places + 50 / 3], ['Custom RTMP', S.places + 25]];
const CAP = 168;
const HOME = 100; // where the four wait
const LEFT = 178;
const DOT = 38;
const rowY = (i) => 1080 - (270 * i + 135); // from the bottom

export class StreamShot {
  constructor() {
    this.cam = new Cam({ fov: 74, near: 0.03, far: 90 });
    this.scene = new THREE.Scene();
    const u = this.u = { eye: { value: new THREE.Vector3() }, lamp: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, power: { value: 1 }, ahead: { value: 1 }, ground: { value: lin(0x09090b) }, swell: { value: 1 }, from: { value: 0 }, len: { value: 56 }, drift: { value: 0 }, spin: { value: 0 } };
    const [A, Z] = [72, 260];
    const at = [];
    const idx = [];
    for (let j = 0; j <= Z; j++) for (let i = 0; i <= A; i++) at.push((i / A) * Math.PI * 2 - Math.PI, (j / Z) * 60);
    for (let j = 0; j < Z; j++) for (let i = 0; i < A; i++) { const k = j * (A + 1) + i; idx.push(k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('at', new THREE.Float32BufferAttribute(at, 2));
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((at.length / 2) * 3), 3));
    g.setIndex(idx);
    const add = (geo, vertexShader, fragmentShader) => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms: u, side: THREE.DoubleSide })); m.frustumCulled = false; this.scene.add(m); return m; };
    add(g, WALL_V, WALL_F);
    // A red blood cell, by the measurements of Evans and Fung.
    const half = (r) => (0.5 * Math.sqrt(Math.max(0, 1 - r * r)) * (0.81 + 7.83 * r * r - 4.39 * r ** 4)) / 3.91;
    const pts = [];
    for (let i = 0; i <= 26; i++) { const r = Math.sin((i / 26) * Math.PI / 2); pts.push(new THREE.Vector2(r, half(r))); }
    for (let i = 25; i >= 0; i--) { const r = Math.sin((i / 26) * Math.PI / 2); pts.push(new THREE.Vector2(r, -half(r))); }
    const cell = new THREE.InstancedBufferGeometry().copy(new THREE.LatheGeometry(pts, 40));
    const n = 210;
    const [a, b] = [[], []];
    for (let i = 0; i < n; i++) {
      a.push(hash(i) * 6.283, 1.0 + 1.35 * Math.sqrt(hash(i + 300)), (i + hash(i + 600)) / n, hash(i + 900));
      b.push(hash(i + 1200), hash(i + 1500), hash(i + 1800), hash(i + 2100));
    }
    cell.setAttribute('a', new THREE.InstancedBufferAttribute(new Float32Array(a), 4));
    cell.setAttribute('b', new THREE.InstancedBufferAttribute(new Float32Array(b), 4));
    cell.instanceCount = n;
    add(cell, CELL_V, CELL_F);
    this.pearls = [0, 1, 2, 3].map(() => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { glow: { value: 1 } }, vertexShader: 'out vec3 n; void main() { n = normalize(mat3(viewMatrix) * mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'precision highp float; in vec3 n; out vec4 o; uniform float glow; void main() { vec3 m = normalize(n); float l = clamp(0.5 + 0.5 * dot(m, normalize(vec3(-0.55, 0.7, 0.52))), 0.0, 1.0); vec3 c = mix(vec3(0.80, 0.52, 0.48), vec3(1.25, 1.21, 1.18), smoothstep(0.05, 0.8, l)); o = vec4(mix(c, vec3(1.0), glow), 1.0); }' }));
      m.frustumCulled = false;
      this.scene.add(m);
      return m;
    });
    this.along = glide([[798, 0, 0.7], [812, 11, 0.85], [835, 32, 0.95], [850, 43, 0.5]]);

    // ---- The four places. ----
    const cap = metrics('black').cap;
    this.flat = new THREE.OrthographicCamera(0, 1920, 1080, 0, -10, 10);
    this.list = new THREE.Scene();
    this.rows = ROWS.map(([t, f], i) => {
      const size = CAP / cap;
      const geo = line('black', t, { size, n: 16, x: LEFT, track: -0.012 });
      geo.computeBoundingBox();
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: ROW_V, fragmentShader: ROW_F, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, uniforms: { front: { value: -99 }, t: { value: 0 }, seed: { value: i * 2.3 }, show: { value: 1 } } }));
      m.position.y = rowY(i) - CAP / 2;
      m.renderOrder = i;
      m.frustumCulled = false;
      m.at = f;
      m.stop = geo.boundingBox.max.x + 34 + DOT;
      this.list.add(m);
      const dot = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false, depthWrite: false }));
      dot.renderOrder = 10 + i;
      this.list.add(dot);
      return { m, dot };
    });
    this.counts = [0, 1, 2, 3, 4].map((k) => { const m = type('semi', `${k} of 4 live`, 104, 0xf5f5f7, { align: 1, n: 10, track: -0.02 }); m.position.set(1920 - 92, rowY(0) - 38, 0); m.renderOrder = 20; this.list.add(m); return m; });
  }

  draw(s, stage) { if (s.whole < S.places) this.fly(s, stage); else this.land(s, stage); }

  fly(s, stage) {
    const x = s.x;
    const c = this.cam;
    const z = this.along(x);
    const [a, b] = [path(z), path(z + 5)];
    const wob = [0.22 * Math.sin(x * 0.13), 0.16 * Math.sin(x * 0.17 + 1)];
    const settle_ = step(x, 838, 850);
    c.pos.set(a[0] + wob[0], a[1] + wob[1], z);
    c.look.set(b[0], b[1], z + 5);
    const bend = (path(z + 8)[0] - 2 * path(z + 4)[0] + path(z)[0]) * 0.16;
    c.roll = (bend + 0.5 * Math.sin((x - 800) * 0.045)) * (1 - settle_) + 0.5 * Math.exp(-(x - 800) / 5);
    c.fov = mix(74, 50, settle_);
    c.lens = 0.018;
    c.focus = 5;
    c.aim(s, stage);
    const u = this.u;
    u.eye.value.copy(c.pos);
    u.from.value = z - 1.5;
    u.drift.value = x * 0.52;
    u.spin.value = x * 0.045;
    const dim = 1 - step(x, 837, 848);
    const up = step(x, 799, 807);
    const beat = ((x % 25) + 25) % 25;
    u.swell.value = 1 + 0.10 * Math.exp(-beat / 6) * up;
    u.ground.value.copy(lin(0x09090b)).multiplyScalar(1 - dim);
    u.power.value = up * dim;
    u.ahead.value = up * dim * dim * (0.75 + 0.25 * Math.exp(-(((x % 25) + 25) % 25) / 6));

    // The pearl comes from behind, leads the way, and is four when it gets there.
    const lead = track(x, [[800, 0.2], [811, 5.2, outCubic], [828, 4.6, smooth], [838, 5.4, smooth], [850, 6.0]]);
    const pz = z + lead;
    const q = path(pz);
    const swing = 0.55 * (1 - step(x, 830, 839));
    const mid = new THREE.Vector3(q[0] + swing * Math.sin(x * 0.21), q[1] + swing * 0.8 * Math.cos(x * 0.17) - 0.9 * Math.exp(-(x - 800) / 3), pz);
    const part = outBack(clamp((x - 838) / 10.5), 1.1);
    const y = Math.tan((c.fov * Math.PI) / 360);
    this.pearls.forEach((m, i) => {
      // Where a spot in the frame is, six units ahead.
      const sx = (HOME / 1920 - 0.5) * 2 * y * (16 / 9) * 6;
      const sy = ((rowY(i) / 1080) - 0.5) * 2 * y * 6;
      const goal = c.pos.clone().addScaledVector(c.front, 6).addScaledVector(c.right, sx).addScaledVector(c.top, sy);
      m.position.copy(mid).lerp(goal, x < 838 ? 0 : part);
      const small = (DOT / 540) * y * 6;
      m.scale.setScalar(mix(0.36 * (1 + 0.10 * Math.exp(-(((x % 25) + 25) % 25) / 5)), small, step(x, 838, 846)));
      m.visible = x >= 838 || i === 0;
      m.material.depthTest = x < 838;
      m.renderOrder = x < 838 ? 0 : 5;
      m.material.uniforms.glow.value = 0.35 + 0.65 * step(x, 840, 850);
      u.lamp.value[i].set(m.position.x, m.position.y, m.position.z, m.visible ? (x < 838 ? 1.9 * up * (1 + 0.5 * Math.exp(-beat / 5)) : 0.55 * dim) : 0);
    });
    stage.clear(new THREE.Color(0, 0, 0));
    stage.renderer.setRenderTarget(stage.sample);
    stage.renderer.render(this.scene, c.c);
    // The names are there in the dark before anything reaches them.
    if (x > 842) this.names(s, stage, step(x, 842, 850));
  }

  /** The four names and their pearls. Before the pearls set off, `show` is how much of the names there is. */
  names(s, stage, show = 1) {
    const x = s.x;
    const c = this.flat;
    c.updateMatrixWorld();
    c.updateProjectionMatrix();
    const e = c.projectionMatrix.elements;
    // Each arrival knocks the picture a little.
    let kick = 0;
    ROWS.forEach(([, f]) => { const k = x - f; if (k > 0) kick += Math.exp(-k / 3) * Math.sin(k * 1.4); });
    e[12] = -1 - (2 * s.px[0] * 1.1) / stage.w + kick * 0.008;
    e[13] = -1 - (2 * s.px[1] * 1.1) / stage.h;
    let n = 0;
    this.rows.forEach(({ m, dot }, i) => {
      const k = clamp((x - m.at) / (i === 3 ? 11 : 9));
      const go = 1 - (1 - k) ** 3.2;
      const px = mix(HOME, m.stop, go);
      const v = k > 0 && k < 1 ? 3.2 * (1 - k) ** 2.2 * (m.stop - HOME) / 9 : 0;
      m.material.uniforms.front.value = k <= 0 ? -99 : px + (k >= 1 ? 400 : 0);
      m.material.uniforms.t.value = x;
      m.material.uniforms.show.value = show;
      dot.visible = x >= S.places;
      const long = 1 + Math.min(1.3, v / 160);
      const wait = k <= 0 ? 1 + 0.10 * Math.sin((x - 850) * 0.5 + i) : 1;
      const pop = x > m.at + 9 ? 1 + 0.35 * Math.exp(-(x - m.at - 9) / 3) : 1;
      dot.position.set(px, rowY(i), 0);
      dot.scale.set(DOT * long * wait * pop, (DOT / Math.sqrt(long)) * wait * pop, 1);
      if (x >= m.at + 2) n = i + 1;
    });
    this.counts.forEach((m, k) => { m.visible = k === n; const u = n ? x - ROWS[n - 1][1] - 2 : 9; m.scale.setScalar(1 + 0.12 * Math.exp(-u / 2.5)); });
    if (n === 0) this.counts[0].fade(show);
    settle(this.list);
    stage.renderer.setRenderTarget(this.to ?? stage.sample);
    stage.renderer.render(this.list, c);
  }

  land(s, stage) { stage.clear(lin(0x09090b)); this.names(s, stage); }

  /** The pearls grow until they are one, and the white of them is the next room, already drawn. */
  leave(s, stage) {
    const x = s.x;
    this.gate ??= new Pass(/* glsl */ `uniform sampler2D a; uniform vec2 c[4]; uniform float r, k, show;
      float join(float a, float b) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
      void main() { vec2 p = vUv * vec2(1920.0, 1080.0); float d = 1e6; for (int i = 0; i < 4; i++) d = join(d, length(p - c[i]) - r); o = d > 0.0 ? vec4(texture(a, vUv).rgb, 1.0) : vec4(vec3(1.0), 1.0 - show); }`,
    { a: { value: stage.extra.texture }, c: { value: this.rows.map(({ m }, i) => new THREE.Vector2(m.stop, rowY(i))) }, r: { value: DOT }, k: { value: 1 }, show: { value: 0 } }, { transparent: true });
    const u = span(x, 888, 899.4);
    const r = DOT * (1 - 0.16 * Math.sin(Math.PI * span(x, 886.5, 890.5))) * Math.exp(Math.log(1010 / DOT) * (0.35 * u + 0.65 * u * u));
    this.gate.u.r.value = r;
    this.gate.u.k.value = 0.9 * r + 1;
    this.gate.u.show.value = step(r, 60, 330);
    stage.clear(lin(0x09090b), stage.extra);
    this.to = stage.extra;
    this.names(s, stage);
    this.to = null;
    this.gate.draw(stage.renderer, stage.sample);
  }
}

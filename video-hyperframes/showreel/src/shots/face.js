// Bar 8, and every webcam before it. The drop is on camera: one eye, a pair of headphones, a room.
import * as THREE from 'three';
import { Pass, Cam, lin } from '../engine/stage.js';
import { RAY, SMIN, DROP, LAMP, setRay } from '../engine/glsl.js';
import { profile } from '../engine/mark.js';
import { Panel, box, disc, type, settle } from '../engine/flat.js';
import { layout, metrics } from '../engine/type.js';
import { track, inQuad, outBack, step, span, mix, clamp, smooth, hash } from '../engine/ease.js';
import { S } from '../timing.js';
import { LIGHTS_FRAG } from './words.js';

const FRAG = /* glsl */ `
${RAY}${SMIN}${DROP}${LAMP}
uniform vec4 pose;   // lean, turn, squash, how far up
uniform vec4 eye;    // where it looks, how far the lids are closed, size of the pupil
uniform vec3 keyL, keyC, rimC, amb, fillC; uniform vec2 jit;
uniform float gleam;
const vec3 RED = vec3(1.0, 0.0437, 0.0296);
const vec3 EYE = vec3(0.0, 0.03, 0.655);
const float ER = 0.50;

vec3 local(vec3 p) {
  p.y -= pose.w - 1.0;
  float a = pose.x, b = pose.y;
  p.xy = vec2(cos(a) * p.x + sin(a) * p.y, -sin(a) * p.x + cos(a) * p.y);
  p.xz = vec2(cos(b) * p.x - sin(b) * p.z, sin(b) * p.x + cos(b) * p.z);
  float w = 1.0 / sqrt(pose.z);
  return vec3(p.x / w, p.y / pose.z - 1.0, p.z / w);
}
float seg(vec3 p, vec3 a, vec3 b) { vec3 q = p - a, v = b - a; return length(q - v * clamp(dot(q, v) / dot(v, v), 0.0, 1.0)); }
float puck(vec3 p, float r, float h, float e) { vec2 d = vec2(length(p.yz) - r + e, abs(p.x) - h + e); return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - e; }

// x: distance, y: what it is. 1 the drop, 2 its eye, 3 dark plastic, 4 cushion, 5 foam, 6 red trim.
vec2 map(vec3 p) {
  vec3 q = local(p);
  float b = drop(q);
  vec3 e = q - EYE;
  float lid = length(e) - ER - 0.022;
  float top = mix(0.80, -0.10, eye.z) * ER, low = mix(-0.93, -0.12, eye.z) * ER;
  float slant = e.y - 0.10 * e.x * (1.0 - eye.z);
  float lids = min(max(lid, top - slant), max(lid, e.y - low));
  b = smin(b, lids, 0.05);
  vec2 r = vec2(b, 1.0);
  float ball = length(e) - ER;
  if (ball < r.x) r = vec2(ball, 2.0);
  // Headphones.
  vec3 h = q - vec3(0.0, 0.20, -0.04);
  float ax = abs(h.x);
  vec2 bd = vec2(length(h.xy) - 1.19, h.z);
  float band = h.y > 0.0 ? length(max(abs(bd) - vec2(0.012, 0.085), 0.0)) - 0.034 : length(vec3(ax - 1.19, h.y, h.z)) - 0.045;
  band = min(band, max(abs(length(h.xy) - 1.135) - 0.035, max(abs(h.z) - 0.10, 0.80 - h.y)) - 0.02);
  float cup = puck(vec3(ax - 1.13, h.y + 0.05, h.z), 0.41, 0.115, 0.06);
  if (min(band, cup) < r.x) r = vec2(min(band, cup), 3.0);
  float trim = length(vec2(length(vec2(h.y + 0.05, h.z)) - 0.285, ax - 1.245)) - 0.020;
  if (trim < r.x) r = vec2(trim, 6.0);
  float pad = length(vec2(length(vec2(h.y + 0.05, h.z)) - 0.31, ax - 0.98)) - 0.105;
  if (pad < r.x) r = vec2(pad, 4.0);
  // The microphone on its arm.
  float arm = smin(seg(q, vec3(-1.20, 0.05, 0.10), vec3(-1.10, -0.52, 0.66)), seg(q, vec3(-1.10, -0.52, 0.66), vec3(-0.60, -0.70, 1.06)), 0.12) - 0.030;
  if (arm < r.x) r = vec2(arm, 3.0);
  vec3 f = q - vec3(-0.52, -0.71, 1.10); f.xy = mat2(0.96, 0.28, -0.28, 0.96) * f.xy;
  float foam = length(f / vec3(1.25, 1.0, 1.0)) - 0.135;
  if (foam < r.x) r = vec2(foam, 5.0);
  r.x *= 0.88 * min(pose.z, 1.0);
  return r;
}
vec3 normal(vec3 p) { vec2 k = vec2(1, -1); float e = 0.0015; return normalize(k.xyy * map(p + k.xyy * e).x + k.yyx * map(p + k.yyx * e).x + k.yxy * map(p + k.yxy * e).x + k.xxx * map(p + k.xxx * e).x); }

// What it mirrors: a wide lamp, a strip on the other side, and the screen it is looking at.
vec3 room(vec3 d) {
  vec3 c = amb * (0.35 + 0.5 * smoothstep(-0.6, 0.9, d.y));
  c += keyC * 1.9 * lamp(d, normalize(vec3(-0.62, 0.58, 0.60)), normalize(vec3(0.70, 0.0, 0.72)), vec2(0.34, 0.50), 0.08);
  c += rimC * 1.6 * lamp(d, normalize(vec3(0.94, 0.22, -0.02)), normalize(vec3(0.02, 0.0, 1.0)), vec2(0.13, 0.95), 0.07);
  c += fillC * 0.9 * lamp(d, normalize(vec3(0.25, -0.28, 0.95)), normalize(vec3(0.95, 0.0, -0.25)), vec2(0.34, 0.20), 0.06);
  return c;
}
float shade_(vec3 p, vec3 n, vec3 l) {
  float t = 0.03; float r = 1.0;
  for (int i = 0; i < 22; i++) { float d = map(p + n * 0.012 + l * t).x; if (d < 0.0015) return 0.0; r = min(r, 9.0 * d / t); t += clamp(d, 0.02, 0.22); if (t > 2.8) break; }
  return clamp(r, 0.0, 1.0);
}
float open_(vec3 p, vec3 n) { float a = 0.0, k = 1.0; for (int i = 1; i <= 4; i++) { float h = 0.05 * float(i) * float(i) * 0.6; a += (h - map(p + n * h).x) * k; k *= 0.62; } return clamp(1.0 - 1.9 * a, 0.0, 1.0); }

void main() {
  vec3 ro, rd; ray(ro, rd);
  // Nothing of it is outside this ball.
  vec3 oc = ro - vec3(0.0, 0.45, 0.0); float B = dot(oc, rd); float K = B * B - dot(oc, oc) + 2.2 * 2.2;
  if (K < 0.0) discard;
  float t = max(-B - sqrt(K), 0.0); float far = -B + sqrt(K); float id = 0.0; float near = 1e3;
  for (int i = 0; i < 90; i++) { vec2 m = map(ro + rd * t); if (m.x < 0.0008 * (0.3 + t * 0.2)) { id = m.y; break; } t += m.x; if (t > far) break; }
  if (id < 0.5) discard;
  vec3 p = ro + rd * t; vec3 n = normal(p); vec3 v = -rd;
  vec3 l = normalize(keyL + vec3(jit * 0.16, 0.0));
  float sh = shade_(p, n, l); float ao = open_(p, n);
  float kd = max(dot(n, l), 0.0); float wrap = pow(clamp(0.5 + 0.5 * dot(n, l), 0.0, 1.0), 2.2);
  float rim = pow(clamp(dot(n, normalize(vec3(0.86, 0.30, -0.42))), 0.0, 1.0), 1.4);
  float fill = clamp(0.55 + 0.45 * dot(n, normalize(vec3(0.30, -0.25, 0.92))), 0.0, 1.0);
  float nv = clamp(dot(n, v), 0.0, 1.0);
  float fres = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
  vec3 light = keyC * mix(kd, wrap, 0.45) * mix(0.18, 1.0, sh) + rimC * rim * 0.9 + fillC * fill * 0.36 * ao + amb * ao * (0.55 + 0.45 * n.y);
  vec3 c;
  vec3 rl = reflect(rd, n);
  if (id < 1.5) {
    // Light goes a little way in, so its shadows stay red, and it never burns out.
    vec3 e = light + (keyC * wrap * 0.16 + rimC * pow(1.0 - nv, 2.0) * 0.35) * ao;
    c = RED * (1.0 - exp(-e * 0.92));
    c += room(rl) * fres * gleam * 0.62 * mix(0.4, 1.0, ao) + keyC * pow(max(dot(rl, l), 0.0), 70.0) * 0.16 * sh;
  } else if (id < 2.5) {
    vec3 e = normalize(local(p) - EYE);
    vec3 at = normalize(vec3(eye.x, eye.y, sqrt(max(1.0 - eye.x * eye.x - eye.y * eye.y, 0.05))));
    float a = acos(clamp(dot(e, at), -1.0, 1.0));
    vec3 white = vec3(0.93, 0.92, 0.91);
    float iris = smoothstep(eye.w + 0.012, eye.w - 0.012, a);
    c = mix(white, vec3(0.006), iris);
    c = mix(c, vec3(0.055, 0.010, 0.010), smoothstep(eye.w * 0.84, eye.w * 0.80, a) * smoothstep(eye.w * 0.52, eye.w * 0.56, a) * 0.8);
    c *= (1.0 - exp(-light * 1.5)) * mix(0.55, 1.0, ao);
    c += room(rl) * (0.05 + 0.5 * fres) * gleam;
    c += vec3(1.0, 0.98, 0.96) * max(keyC.g, 0.35) * smoothstep(0.125, 0.10, length(e.xy - at.xy * 0.72 - vec2(-0.16, 0.20))) * 0.95;
  } else if (id < 3.5) c = vec3(0.020, 0.020, 0.023) * light * 1.4 + room(rl) * (fres * 0.9 + 0.012) * gleam * ao;
  else if (id < 4.5) c = vec3(0.036, 0.034, 0.037) * light + room(rl) * fres * 0.12 * ao;
  else if (id < 5.5) c = vec3(0.022) * light + room(rl) * fres * 0.05;
  else c = RED * (light * 0.8 + 0.25) + room(rl) * fres * gleam;
  o = vec4(max(c, 0.0), 1.0);
}`;

const BULB = /* glsl */ `
in vec3 at; in vec4 look; out vec2 q; out vec4 vC; out float vR; uniform vec2 res; uniform float open_, gain, scale;
void main() {
  vec4 c = projectionMatrix * viewMatrix * vec4(at, 1.0);
  float mine = 5.0 * scale; float r = mix(mine, look.w * scale, open_);
  vR = r; q = position.xy * 2.0; gl_Position = c; gl_Position.xy += q * (r + 1.5) * 2.0 / res * c.w; q *= (r + 1.5) / r;
  float k = mine / r;
  vC = vec4(look.rgb * mix(4.5, 0.95, smoothstep(0.0, 0.5, open_)) * gain, 1.0);
}`;

const HIGH = 3.8; // how many units tall the picture is, where the drop sits
const FOV = 26;
export const AWAY = HIGH / 2 / Math.tan((FOV / 2) * (Math.PI / 180));
const MID = 0.98;

/** The room behind it, on three depths. */
class Room {
  constructor() {
    this.scene = new THREE.Scene();
    const g = this.group = new Panel(0, 0);
    this.scene.add(g);
    this.parts = [];
    const add = (m, x, y, z, k = 1) => { m.position.set(x, y, z); g.add(m); this.parts.push([m, k]); return m; };
    const rect = (x, y, w, h, fill, z = -7, o = {}) => add(box(w, h, { fill, ...o }), x, y, z, o.k ?? 1);
    // The wall, and the lamp's light on it.
    rect(0, 1, 40, 24, 0x4a3038, -9, { fill2: 0x1f1720, dir: [0.9, -0.3], k: 0 });
    this.warm = [add(disc(5.5, { fill: 0xffa35c, a: 0.42, blur: 5.5 }), 5.2, 2.7, -8.9, 0), add(disc(2.2, { fill: 0xffc98a, a: 0.55, blur: 2.4 }), 5.2, 2.5, -8.8, 0)];
    // A window with the evening in it.
    rect(-6.1, 2.35, 4.5, 5.3, 0x15121c, -8.5, { r: 0.08 });
    rect(-6.1, 2.35, 4.2, 5.0, 0x2c3e78, -8.4, { fill2: 0xe9825a, dir: [0, -1] });
    [[-7.6, 0.35, 0.8, 1.3], [-6.8, 0.6, 0.7, 1.8], [-6.05, 0.2, 0.75, 1.0], [-5.35, 0.5, 0.6, 1.6], [-4.6, 0.28, 0.8, 1.15]].forEach(([x, y, w, h]) => rect(x, y, w, h, 0x231d33, -8.35));
    [[-7.0, 0.9], [-6.7, 0.5], [-5.4, 0.9], [-5.2, 0.4], [-7.7, 0.5]].forEach(([x, y]) => rect(x, y, 0.13, 0.17, 0xffd58a, -8.3));
    rect(-6.1, 2.35, 0.12, 5.0, 0x15121c, -8.2);
    rect(-6.1, 2.9, 4.2, 0.12, 0x15121c, -8.2);
    // Two shelves of books.
    let x = 1.0;
    const colors = [0xd9573f, 0xe8b04b, 0x3f7f8c, 0xefe3cf, 0x8f3b4a, 0x5a8f63, 0xc9c2b8, 0x35506e, 0xe07b4f];
    [[3.3, 0.9], [0.9, 1.05]].forEach(([y, a], j) => {
      rect(4.55, y - 0.09, 8.0, 0.18, 0x6b4433, -7.4);
      x = 0.75;
      for (let i = 0; x < 8.2; i++) {
        const w = 0.20 + 0.22 * hash(i + j * 50 + 3);
        const h = 1.05 + 0.65 * hash(i * 3 + j * 71);
        if (hash(i * 5 + j * 13 + 1) < 0.14 || (j === 0 && x > 4.0 && x < 6.3)) { x += 0.35; continue; }
        const m = rect(x + w / 2, y + h / 2, w, h, colors[Math.floor(hash(i * 7 + j * 29) * colors.length)], -7.3, { r: 0.02 });
        if (hash(i + j * 17) > 0.6) rect(x + w / 2, y + h * 0.78, w, 0.07, 0xf3e6cf, -7.28);
        x += w + 0.02;
      }
    });
    // A lamp on the upper shelf.
    rect(5.2, 3.42, 0.62, 0.22, 0x3a2a26, -7.2, { r: 0.08 });
    rect(5.2, 3.8, 0.12, 0.7, 0x3a2a26, -7.2);
    this.shade = rect(5.2, 4.45, 1.7, 1.05, 0xffdca3, -7.1, { r: 0.24 });
    // A plant on the floor.
    [[-3.15, 0.35, 0.55, 0.9], [-2.85, 1.05, 0.2, -0.1], [-3.45, 1.0, -0.25, 0.35], [-2.6, 0.6, 0.8, -0.8], [-3.7, 0.5, -0.8, 1.0], [-3.1, 1.5, 0.05, 0.12]].forEach(([a, b, , r], i) => { const m = add(disc(0.62, { fill: i % 2 ? 0x3f7a52 : 0x2f6243 }), a, b, -6.4 + i * 0.01); m.scale.set(0.42, 1.25, 1); m.rotation.z = r; });
    rect(-3.1, -0.75, 1.1, 1.1, 0xc9604a, -6.3, { r: 0.12 });
    // Fairy lights across the top, and a few more things that shine.
    const at = [];
    const look = [];
    const put = (a, b, z, hex, r) => { const c = lin(hex); at.push(a, b, z); look.push(c.r, c.g, c.b, r); };
    for (let i = 0; i < 17; i++) { const u = i / 16; const sag = Math.abs(Math.sin(u * Math.PI * 3)); put(-8.4 + 16.8 * u, 5.05 - 0.75 * sag, -6.6, i % 4 === 1 ? 0xff5a48 : i % 4 === 3 ? 0xffb35c : 0xffe3b8, 78 + 46 * hash(i + 2)); }
    for (let i = 0; i < 17; i++) { const u = i / 16; const sag = Math.abs(Math.sin(u * Math.PI * 2.5 + 0.7)); put(-8.6 + 17.2 * u, 3.1 - 0.9 * sag, -5.6, i % 3 === 1 ? 0xff6a50 : i % 3 === 2 ? 0x7fb6ff : 0xffd9a0, 62 + 60 * hash(i + 22)); }
    for (let i = 0; i < 26; i++) put(-7.4 + 14.8 * ((i * 0.618034) % 1), -1.4 + 5.6 * hash(i + 71), -5.0, [0xff5a48, 0xffc27a, 0x86a8ff, 0xff8a5c][i % 4], 50 + 80 * hash(i + 81));
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(at), 3));
    geo.setAttribute('look', new THREE.InstancedBufferAttribute(new Float32Array(look), 4));
    geo.instanceCount = 17;
    this.geo = geo;
    this.count = at.length / 3;
    this.u = { res: { value: new THREE.Vector2(1920, 1080) }, open_: { value: 0 }, gain: { value: 1 }, scale: { value: 1 }, blades: { value: 0 } };
    this.bulbs = new THREE.Mesh(geo, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: BULB, fragmentShader: LIGHTS_FRAG, uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }));
    this.bulbs.frustumCulled = false;
    this.bulbs.renderOrder = 1e5 + 1;
    this.scene.add(this.bulbs);
    // The light in the room can be turned down.
    this.dark = box(60, 40, { fill: 0x000000, alpha: 0 });
    this.dark.position.set(0, 0, -6.45);
    this.dark.renderOrder = 1e5;
    this.scene.add(this.dark);
  }
  /** `blur` is how far out of focus it is, `dim` how dark, `bokeh` how much its lights spread. */
  set({ blur = 0, dim = 0, bokeh = 0, many = 0, gain = 1 }, stage) {
    for (const [m, k] of this.parts) if (k) m.soft(blur * k);
    this.dark.fade(dim);
    this.u.res.value.set(stage.w, stage.h);
    this.u.scale.value = stage.h / 1080;
    this.u.open_.value = bokeh;
    this.u.gain.value = gain;
    this.geo.instanceCount = many > 0 ? this.count : 17;
    this.bulbs.visible = gain > 0.002;
  }
}

const EVENING = { key: [1.55, 1.42, 1.32], rim: [0.95, 0.48, 0.24], fill: [0.42, 0.50, 0.66], amb: [0.16, 0.12, 0.14] };
const STUDIO = { key: [2.5, 2.4, 2.35], rim: [0.9, 0.9, 1.0], fill: [0.62, 0.62, 0.66], amb: [0.10, 0.10, 0.11] };
const STAGE = { key: [2.2, 2.1, 2.05], rim: [1.35, 1.3, 1.3], fill: [0.10, 0.10, 0.11], amb: [0.014, 0.014, 0.015] };
const blend = (a, b, u) => Object.fromEntries(Object.keys(a).map((k) => [k, a[k].map((v, i) => mix(v, b[k][i], u))]));

/** Where it looks and how it moves, for every frame it is on camera. */
export function acting(x) {
  const b = ((x % 25) + 25) % 25;
  const nod = Math.exp(-b / 5) * Math.cos(b * 0.42);
  const side = Math.floor(x / 25) % 2 ? 1 : -1;
  // It mostly watches its screen, and looks up at you now and then.
  const look = track(x, [[540, [0.05, 0.05]], [560, [0.02, 0.02]], [566, [-0.42, 0.0]], [590, [-0.40, -0.06]], [596, [0.05, 0.02]], [612, [-0.05, 0.02]], [618, [0.40, 0.04]], [634, [0.36, -0.05]], [640, [-0.3, 0.1]], [660, [-0.3, 0.05]], [668, [0.0, 0.03]],
    [704, [0.0, 0.02]], [708, [-0.34, 0.10]], [716, [-0.34, 0.12]], [721, [0.02, 0.02]], [727, [0.02, 0.04]], [731, [0.16, 0.44]], [742, [-0.22, 0.42]], [748, [0.0, 0.05]], [776, [0.0, 0.03]], [779, [0.32, 0.04]], [784, [0.32, 0.04]], [787, [0, 0]]]);
  let lid = 0.0;
  // Every camera mode starts with a blink, like a shutter.
  for (const f of [556, 603, 645, 674, 700, 725, 750, 775, 787.5]) { const u = x - f; if (u > -3 && u < 6) lid = Math.max(lid, u < 0 ? smooth(1 + u / 3) : 1 - smooth(u / 6)); }
  // Bright light makes it squint.
  lid = Math.max(lid, 0.52 * step(x, 751, 753) * (1 - step(x, 762, 770)));
  return { look, lid, nod, side, lean: 0.035 * side * (1 - Math.exp(-b / 4)) * Math.exp(-b / 30), turn: track(x, [[550, 0.05], [566, -0.22], [590, -0.20], [598, 0.0], [618, 0.18], [640, -0.12], [668, 0.0], [704, 0], [710, -0.16], [721, 0.05], [742, -0.08], [752, 0.0], [780, 0.14], [788, 0]]) };
}

export class Face {
  constructor() {
    const v = (n) => ({ value: n });
    const v3 = (...a) => v(new THREE.Vector3(...a));
    this.pass = new Pass(FRAG, { invP: v(new THREE.Matrix4()), camW: v(new THREE.Matrix4()), prof: v(profile()), pose: v(new THREE.Vector4()), eye: v(new THREE.Vector4()), keyL: v3(-0.55, 0.66, 0.62), keyC: v3(), rimC: v3(), amb: v3(), fillC: v3(), jit: v(new THREE.Vector2()), gleam: v(1) },
      { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.room = new Room();
    this.cam = new Cam({ fov: FOV });
    // The names of the modes, as wide as the picture.
    this.words = new THREE.Scene();
    const cap = metrics('black').cap;
    this.names = [['PORTRAIT', S.modes], ['BOKEH', S.modes + 25], ['STUDIO', S.modes + 50], ['STAGE', S.modes + 75], ['MONO', S.modes + 87.5]].map(([t, f]) => {
      const l = layout('black', t, -0.02);
      const size = 5.72 / l.width;
      const m = type('black', t, size, 0xffffff, { align: 0.5, track: -0.02, n: 14 });
      m.at = f;
      m.cap = cap * size;
      this.words.add(m);
      return m;
    });
  }
  /** Everything but the camera, for a frame. `mode` is null for the plain webcam. */
  look(x) {
    if (x < S.modes) return { light: EVENING, room: {}, mono: 0 };
    const on = (f, n = 5) => step(x, f, f + n);
    const [p, b, s, g] = [on(700, 6), on(725, 8), on(750, 2), on(775, 2)];
    let light = blend(EVENING, STUDIO, s);
    light = blend(light, STAGE, g);
    return { light, room: { blur: 0.62 * p + 0.25 * b, bokeh: 0.10 * p + 0.9 * b * outBack(clamp((x - 725) / 9), 1.2) ** 1, many: b, dim: mix(mix(0.12 * p, 0.42, b), 0.86, s) * (1 - g) + g, gain: (1 - g) * mix(1, 0.10, s) * mix(1, 0.75, b) }, mono: x >= 787.5 ? 1 : 0 };
  }
  draw(s, stage, away = 1, words = true, dive = 0) {
    const x = s.x;
    const c = this.cam;
    const a = acting(x);
    const L = this.look(x);
    const d = AWAY * away;
    const y = mix(MID, 0.70, step(x, 700, 712));
    c.pos.set(0, y, d);
    c.look.set(0, y, 0);
    if (dive) dive(c, d);
    c.lens = 0;
    c.near = 0.01;
    c.aim({ ...s, lens: [0, 0] }, stage);
    this.room.set(L.room, stage);
    settle(this.room.scene);
    stage.clear(new THREE.Color(0, 0, 0));
    stage.renderer.setRenderTarget(stage.sample);
    if (L.room.dim !== 1) stage.renderer.render(this.room.scene, c.c);
    if (words && x >= S.modes) {
      // In from below, out at the top, always behind. The last one is there in the blink of the eye.
      this.names.forEach((m, i) => {
        const end = this.names[i + 1]?.at ?? 900;
        const [snap, cut] = [i === 4, i === 3];
        const u = x - m.at;
        m.visible = u >= 0 && x < (cut ? end : end + 5);
        const come = snap ? 1 : 1 - Math.exp(-u / 2.3) * Math.cos(u * 0.16);
        const go = cut ? 0 : inQuad(span(x, end - 1, end + 5));
        const z = -1.6;
        const k = (AWAY - z) / AWAY;
        m.scale.setScalar(k * (1 + 0.0012 * u));
        m.position.set(0, 2.42 - m.cap * k - 3.9 * (1 - come) + 4.2 * go, z);
      });
      settle(this.words);
      stage.renderer.render(this.words, c.c);
    }
    const u = this.pass.u;
    setRay(u, c.c);
    u.pose.value.set(a.lean, a.turn, 1 + 0.045 * a.nod, 0);
    u.eye.value.set(a.look[0], a.look[1], a.lid, 0.47 + 0.05 * Math.sin(x * 0.05) - 0.10 * step(x, 750, 753) * (1 - step(x, 774, 780)) + 0.10 * step(x, 788, 796));
    u.keyC.value.set(...L.light.key);
    u.rimC.value.set(...L.light.rim);
    u.fillC.value.set(...L.light.fill);
    u.amb.value.set(...L.light.amb);
    u.jit.value.set(s.light[0] - 0.5, s.light[1] - 0.5);
    u.gleam.value = 1 - step(x, 794, 799);
    this.pass.draw(stage.renderer, stage.sample);
    return L;
  }
}

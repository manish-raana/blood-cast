// Somebody, on camera: the mark with one eye and a pair of headphones. The same one that sits in the room. The webcam picture
// is drawn once a frame into a texture of its own.
import * as THREE from 'three';
import { Pass, Cam } from '../engine/stage.js';
import { RAY, SMIN, LAMP, setRay } from '../engine/glsl.js';
import { DROP, profile } from '../drop.js';
import { smooth } from '../engine/ease.js';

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

// A warm room, far out of focus.
const BACK = /* glsl */ `
uniform float x;
float soft(vec2 p, float r, float e) { return smoothstep(r + e, r - e, length(p)); }
void main() {
  vec2 p = (vUv - 0.5) * 2.0; vec3 c = mix(vec3(0.050, 0.012, 0.016), vec3(0.17, 0.040, 0.032), smoothstep(-1.0, 1.1, p.y + 0.3 * p.x));
  c += vec3(1.0, 0.10, 0.06) * 0.55 * exp(-pow(abs(p.y - 0.55) * 2.6, 2.0));
  c += vec3(1.0, 0.62, 0.30) * 0.75 * soft(p - vec2(0.72, 0.18), 0.17, 0.06);
  for (int i = 0; i < 7; i++) { float k = float(i); vec2 q = vec2(sin(k * 2.4) * 0.95, -0.15 + 0.75 * fract(k * 0.618)); c += mix(vec3(1.0, 0.5, 0.25), vec3(0.45, 0.6, 1.0), step(0.6, fract(k * 0.41))) * 0.16 * soft(p - q, 0.10 + 0.07 * fract(k * 0.77), 0.03); }
  o = vec4(c, 1.0);
}`;

const LIGHT = { key: [1.75, 1.60, 1.50], rim: [1.25, 0.42, 0.26], fill: [0.42, 0.50, 0.66], amb: [0.17, 0.12, 0.14] };
const HIGH = 3.9;
const FOV = 26;

export class Webcam {
  constructor(size = 900) {
    const v = (n) => ({ value: n });
    const v3 = (...a) => v(new THREE.Vector3(...a));
    this.pass = new Pass(FRAG, { invP: v(new THREE.Matrix4()), camW: v(new THREE.Matrix4()), prof: v(profile()), pose: v(new THREE.Vector4()), eye: v(new THREE.Vector4()), keyL: v3(-0.55, 0.66, 0.62), keyC: v3(...LIGHT.key), rimC: v3(...LIGHT.rim), amb: v3(...LIGHT.amb), fillC: v3(...LIGHT.fill), jit: v(new THREE.Vector2()), gleam: v(1) },
      { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.back = new Pass(BACK, { x: v(0) });
    this.cam = new Cam({ fov: FOV });
    this.size = size;
    this.to = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false, colorSpace: THREE.NoColorSpace });
    this.to.texture.anisotropy = 8;
  }
  get texture() { return this.to.texture; }
  /** `look` is where the eye looks, `lid` how far it is closed, `wide` the size of the pupil. */
  draw(stage, { look = [0, 0], lid = 0, nod = 0, lean = 0, turn = 0, wide = 0.47, up = 0 } = {}) {
    const c = this.cam;
    c.pos.set(0, 0.92, HIGH / 2 / Math.tan((FOV / 2) * (Math.PI / 180)));
    c.look.set(0, 0.92, 0);
    const square = { width: this.size, height: this.size, w: this.size, h: this.size };
    c.aim({ lens: [0, 0], px: [0, 0] }, square);
    this.back.draw(stage.renderer, this.to);
    const u = this.pass.u;
    setRay(u, c.c);
    u.pose.value.set(lean, turn, 1 + 0.045 * nod, up);
    u.eye.value.set(look[0], look[1], lid, wide);
    this.pass.draw(stage.renderer, this.to);
    return this;
  }
}
/** How it moves on a beat of 30 frames when nothing else is going on. */
export function mood(x) {
  const b = ((x % 30) + 30) % 30;
  const side = Math.floor(x / 60) % 2 ? 1 : -1;
  let lid = 0;
  for (const f of [96, 212, 330]) { const u = (((x - f) % 360) + 360) % 360; const d = u > 180 ? u - 360 : u; if (d > -4 && d < 7) lid = Math.max(lid, d < 0 ? smooth(1 + d / 4) : 1 - smooth(d / 7)); }
  return { lid, nod: Math.exp(-b / 6) * Math.cos(b * 0.38), lean: 0.04 * side * (1 - Math.exp(-b / 5)) * Math.exp(-b / 36) };
}

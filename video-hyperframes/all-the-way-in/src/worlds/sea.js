// Beats 30 to 42. The background called Ocean is one. The pointer comes up from the deep like something in a film about a shark,
// the webcam is a buoy that gets out of its way, and the moon can be clicked.
import * as THREE from 'three';
import { Cam, Pass, lin } from '../engine/stage.js';
import { RAY, NOISE, setRay } from '../engine/glsl.js';
import { solid, layout, metrics } from '../engine/type.js';
import { clamp, glide, hash, inCubic, inOutCubic, inQuad, mix, outCubic, outQuad, smooth, smoother, span, spring, step, track } from '../engine/ease.js';
import { Hand, SIZE, dive, vec } from '../hand.js';
import { Picture } from '../kit/picture.js';
import { slab } from '../kit/device.js';
import { APP, Drums } from '../ui/drums.js';
import { mood } from '../ui/face.js';
import { NEXT } from './mac.js';
import { leaving } from '../away.js';
import { REST } from './source.js';
import { COARSE, WATER, height } from './water.js';
import { FPS, HIT, S, W, H } from '../timing.js';

const FOV = 34;
export const MOON = { at: vec(15.4, 10.4, -60), out: vec(0, 0, 1), r: 6.0 };
const HOME = [4.15, -2.6];
const AWAY = [-5.15, -2.6];
const RING = 1.0;
const TYPE_Z = 1.15;

const AIR = /* glsl */ `
uniform vec3 eye, moonAt; uniform float moonR, red, split, flip, under, dark, first; uniform vec2 res; ${NOISE}${WATER}
const vec3 RED = vec3(1.0, 0.0437, 0.0296);
vec3 moonHue() { return mix(vec3(1.0, 0.95, 0.86), RED * 1.25, red); }
vec3 skyAt(vec3 d) {
  float y = max(d.y, 0.0);
  vec3 c = mix(vec3(0.056, 0.168, 0.345), vec3(0.0055, 0.0165, 0.0480), smoothstep(0.0, 0.40, y));
  c = mix(c, vec3(0.120, 0.265, 0.450), exp(-y * 18.0) * 0.55);
  vec3 m = normalize(moonAt - eye); float a = acos(clamp(dot(d, m), -1.0, 1.0)); float r = moonR / distance(moonAt, eye);
  c += moonHue() * (0.17 * exp(-max(a - r, 0.0) * 9.0) + 0.050 * exp(-max(a - r, 0.0) * 2.2));
  // A few long clouds, lit from behind.
  vec2 q = d.xz / (0.10 + y); float s = fbm(vec3(q.x * 0.55 + sea * 0.006, q.y * 1.6, 1.7)); float bank = smoothstep(0.50, 0.78, s) * smoothstep(0.015, 0.10, y) * smoothstep(0.60, 0.22, y);
  c = mix(c, mix(vec3(0.045, 0.105, 0.200), moonHue() * 0.55, 0.75 * exp(-max(a - r, 0.0) * 3.4)), bank * 0.66);
  return c * mix(vec3(1.0), vec3(0.42, 0.22, 0.26), red * 0.8) * dark;
}
// Which side of the water the lens is on, along this line of sight.
float line(vec3 q) { return tall(q.xz, ${COARSE}) + 0.0045 * sin(q.x * 34.0 + sea * 7.0) + 0.0030 * sin(q.x * 67.0 - sea * 9.0); }
float lens(vec3 w) { vec3 q = eye + normalize(w - eye) * 0.45; return q.y - line(q); }
vec3 swatch(vec2 w) { return mix(vec3(0.0481, 0.2016, 0.4397), vec3(0.0070, 0.0168, 0.0437), clamp(0.7 * (w.x - 0.5) - 0.7 * (w.y - 0.5) + 0.5, 0.0, 1.0)); }
vec3 deep(vec3 c, float d) { return mix(vec3(0.007, 0.040, 0.100), c * mix(vec3(1.0), vec3(0.55, 0.85, 1.0), min(1.0, d * 0.10)), exp(-d * 0.15)); }
`;

const SIDE = /* glsl */ `void side(vec3 w) { if (split > 0.5 && flip > 0.0) { float l = lens(w); if (under > 0.5 ? l > 0.0 : l <= 0.0) discard; } }`;

const VERT = /* glsl */ `
uniform float flip; out vec3 vW, vN, vP; out vec2 vT;
void main() {
  mat4 m = modelMatrix;
#ifdef USE_INSTANCING
  m = m * instanceMatrix;
#endif
  vec4 w = m * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(m) * normal); vP = position; vT = uv;
  if (flip < 0.0) w.y = -w.y;
  gl_Position = projectionMatrix * viewMatrix * w; }`;
const THING = /* glsl */ `precision highp float; precision highp int; in vec3 vW, vN, vP; in vec2 vT; out vec4 o; uniform vec4 ink; uniform float glow, gloss, murk; uniform sampler2D map; uniform float pic; ${AIR}${SIDE}
void main() {
  if (flip < 0.0 && vW.y < -0.02) discard;
  side(vW);
  vec3 v = normalize(eye - vW), n = normalize(vN); if (dot(n, v) < 0.0) n = -n;
  vec3 l = normalize(moonAt - vW);
  vec3 base = ink.rgb;
  if (pic > 0.5) { vec2 u = vT; if (pic > 1.5 && length(u - 0.5) > 0.5) discard; base = texture(map, u).rgb; }
  vec3 e = mix(vec3(0.05, 0.14, 0.26), vec3(0.24, 0.36, 0.54), n.y * 0.5 + 0.5) + vec3(0.62, 0.66, 0.72) * max(dot(n, normalize(vec3(-0.35, 0.55, 0.75))), 0.0) + moonHue() * max(dot(n, l), 0.0) * 1.1;
  vec3 c = mix(base * e, base, glow);
  float f = 0.04 + 0.96 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0);
  c = mix(c, skyAt(reflect(-v, n)), f * gloss) + moonHue() * pow(max(dot(reflect(-v, n), l), 0.0), 60.0) * gloss * 1.4;
  if (under > 0.5) { c = deep(c * mix(1.0, 0.75, murk), distance(vW, eye) * murk); c = mix(c, swatch(gl_FragCoord.xy / res), first * step(0.2, murk)); }
  o = vec4(c * mix(1.0, dark, 1.0 - glow * 0.6), 1.0);
}`;
const DOME = /* glsl */ `precision highp float; precision highp int; in vec3 vW, vN, vP; in vec2 vT; out vec4 o; ${AIR}${SIDE}
void main() { side(vW); vec3 d = normalize(vW - eye); d.y = abs(d.y); vec3 c = skyAt(d); vec3 g = floor(d * 150.0); float s = hash31(g); if (s > 0.9972 && d.y > 0.12) { vec3 e = fract(d * 150.0) - 0.5; c += vec3(0.9, 0.95, 1.0) * exp(-dot(e, e) * 30.0) * (s - 0.9972) * 300.0; } o = vec4(c, 1.0); }`;
const MOONS = /* glsl */ `precision highp float; precision highp int; in vec3 vW, vN, vP; in vec2 vT; out vec4 o; uniform sampler2D next, round; uniform vec4 crop, tap; uniform float open, wide; ${AIR}${SIDE}
void main() {
  side(vW); vec2 p = (vT - 0.5) * 2.0; float r = length(p); if (r > 1.0) discard;
  vec3 q = vec3(p, sqrt(max(1.0 - r * r, 0.0))); float m = smoothstep(0.38, 0.66, fbm(q * 2.1 + 4.0)); float k = smoothstep(0.45, 0.62, noise(q * 7.0 + 2.0));
  vec3 c = vec3(1.0, 0.955, 0.87) * (0.98 - 0.36 * m - 0.09 * k) * (0.80 + 0.20 * q.z);
  // It turns red from where it was touched.
  float on = smoothstep(tap.z + 0.06, tap.z - 0.06, distance(p, tap.xy));
  vec2 at = crop.xy + vT * crop.zw; vec3 pic = texture(next, at).rgb; vec3 more = texture(round, (at - 0.5) / max(wide, 1.0) + 0.5).rgb;
  if (wide > 0.0 && max(abs(at.x - 0.5), abs(at.y - 0.5)) > 0.498) pic = more;
  vec3 blood = mix(RED * (1.05 - 0.55 * m) * (0.55 + 0.45 * q.z), pic, open);
  o = vec4(mix(c, blood, on), 1.0); }`;

// A fan of water in front of the camera, fine where it is near.
const SURF = /* glsl */ `precision highp int; uniform float yaw; uniform mat4 cam; out vec3 vW; out float vD; out vec4 vQ; ${AIR}
void main() { float r = 0.22 * pow(3200.0, position.y); float a = yaw + position.x * 1.05; vec2 p = eye.xz + r * vec2(sin(a), -cos(a));
  float y = tall(p, ${COARSE}) * exp(-r * 0.010); vW = vec3(p.x, y, p.y); vD = r; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); vQ = gl_Position; }`;
const SEA = /* glsl */ `precision highp float; precision highp int; in vec3 vW; in float vD; in vec4 vQ; out vec4 o; uniform sampler2D mirror; uniform mat4 seen; uniform vec4 fin; uniform vec2 head; uniform vec4 feet[3]; ${AIR}${SIDE}
void main() {
  side(vW);
  vec3 v = normalize(eye - vW); float d = distance(eye, vW);
  vec3 n = lean(vW.xz, 0.012 + 0.0035 * d, 26); n = normalize(mix(n, vec3(0.0, 1.0, 0.0), 0.72 * min(1.0, sqrt(d * 0.010))));
  if (dot(n, v) < 0.0) n = normalize(n - 1.02 * dot(n, v) * v);
  float f = 0.03 + 0.97 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0);
  // What it mirrors has been drawn upside down. The leaning surface shows another bit of it.
  vec3 r = reflect(-v, n); r.y = abs(r.y);
  vec4 q = seen * vec4(eye + vec3(r.x, -r.y, r.z) * 40.0, 1.0); vec2 at = vQ.xy / vQ.w * 0.5 + 0.5; vec2 to = q.xy / q.w * 0.5 + 0.5; to = mix(at, to, 0.62);
  float ok = smoothstep(0.0, 0.03, to.x) * smoothstep(1.0, 0.97, to.x) * smoothstep(0.0, 0.03, to.y) * step(0.0, q.w);
  vec3 sky = mix(skyAt(r), textureLod(mirror, clamp(to, 0.002, 0.998), 0.0).rgb, ok);
  vec3 l = normalize(moonAt - vW); vec3 hue = moonHue();
  float glint = (pow(max(dot(r, l), 0.0), 900.0) * 7.0 + pow(max(dot(r, l), 0.0), 90.0) * 0.30) * smoothstep(10.5, 19.0, d);
  float crest = clamp((vW.y + 0.20) * 1.9, 0.0, 1.3);
  vec3 body = mix(vec3(0.0035, 0.020, 0.050), vec3(0.016, 0.120, 0.215), crest * (0.45 + 0.55 * pow(max(dot(-v, normalize(vec3(l.x, 0.0, l.z))), 0.0), 2.0)));
  body *= mix(vec3(1.0), vec3(0.8, 0.3, 0.35), red * 0.7);
  vec3 c = mix(body, sky, f) + hue * glint;
  // Foam: behind the fin, round what stands in the water, and where something fell in.
  float foam = 0.0; float grain = fbm(vec3(vW.xz * 5.5, sea * 0.5));
  if (fin.w > 0.0) { vec2 p = vW.xz - fin.xy; float back = -dot(p, head), off = abs(dot(p, vec2(-head.y, head.x)));
    if (back > -0.25) { float arm = exp(-pow((off - 0.05 - 0.30 * max(back, 0.0)) / (0.035 + 0.055 * max(back, 0.0)), 2.0)) * exp(-back * 0.42); float mid = exp(-pow(off / (0.10 + 0.12 * max(back, 0.0)), 2.0)) * exp(-max(back, 0.0) * 0.9); foam += fin.w * (arm * 1.05 + mid * 0.85); } }
  for (int i = 0; i < 3; i++) if (feet[i].w > 0.0) { vec2 p = abs(vW.xz - feet[i].xy) - vec2(feet[i].z, 0.06); float k = length(max(p, 0.0)); foam += feet[i].w * exp(-k * 9.0) * 0.8; }
  for (int i = 0; i < 4; i++) if (hits[i].z > 0.0 && hits[i].z < 3.0) { float k = distance(vW.xz, hits[i].xy), a = hits[i].z; foam += min(hits[i].w * 3.2, 1.6) * exp(-a * 1.7) * (exp(-pow((k - 0.25 - 1.5 * a) / (0.22 + 0.25 * a), 2.0)) + 0.8 * smoothstep(0.5 + 1.3 * a, 0.2, k)); }
  float froth = smoothstep(1.02, 0.55, grain + 0.62 - foam * 0.62) * clamp(foam * 1.5, 0.0, 1.0);
  c = mix(c, vec3(0.62, 0.74, 0.86) * mix(vec3(1.0), vec3(0.9, 0.45, 0.45), red * 0.6), clamp(froth, 0.0, 1.0) * 0.9);
  float g = 1.0 - exp(-max(d - 14.0, 0.0) * 0.0075); vec3 flatD = normalize(vec3(-v.x, 0.012, -v.z));
  c = mix(c, skyAt(flatD), g * 0.85);
  o = vec4(c * mix(1.0, dark, 0.5), 1.0);
}`;

// From below: a bright window overhead, a mirror all round it, and light that comes down in shafts.
const BELOW = /* glsl */ `${RAY}${AIR}
uniform float seed;
float shaft(vec2 p) { float a = waves(p * vec2(1.9, 1.1) + 7.0, 6); return smoothstep(0.02, 0.17, a); }
void main() {
  vec3 ro, rd; ray(ro, rd);
  vec3 q = ro + rd * 0.45; float l = q.y - line(q); if (l > 0.0) discard;
  vec3 sun = normalize(vec3(moonAt.x * 0.9, 34.0, moonAt.z * 0.45));
  float up = rd.y * 0.5 + 0.5;
  vec3 c = mix(vec3(0.0016, 0.0085, 0.026), vec3(0.020, 0.105, 0.235), smoothstep(0.24, 0.92, up));
  if (rd.y > 0.005) {
    float t = -ro.y / rd.y; vec2 p = ro.xz + rd.xz * t; vec3 n = lean(p, 0.02 + 0.004 * t, 20); n = normalize(mix(n, vec3(0.0, 1.0, 0.0), 0.35 + 0.4 * min(1.0, t * 0.03)));
    vec3 out_ = refract(rd, -n, 1.33); vec3 s;
    float k = max(dot(rd, n), 0.0); float fr = out_ == vec3(0.0) ? 1.0 : 0.04 + 0.96 * pow(1.0 - k, 4.0);
    vec3 sky = out_ == vec3(0.0) ? vec3(0.0) : mix(vec3(0.20, 0.50, 0.78), vec3(0.92, 0.98, 1.0), pow(max(dot(normalize(out_), sun), 0.0), 4.0));
    vec3 back = mix(vec3(0.006, 0.036, 0.090), vec3(0.055, 0.225, 0.410), smoothstep(0.90, 0.995, n.y));
    s = mix(sky, back, fr);
    c = mix(c, s, exp(-t * 0.10));
  }
  // The shafts, taken at a few depths along the line of sight.
  float light = 0.0;
  for (int i = 0; i < 10; i++) { float t = 0.4 + (float(i) + seed) * 0.95; vec3 p = ro + rd * t; if (p.y > 0.0) break; vec2 on = p.xz - sun.xz / sun.y * p.y; light += shaft(on) * exp(p.y * 0.16) * exp(-t * 0.16); }
  c += vec3(0.15, 0.50, 0.80) * light * light * 0.050 * (0.25 + 0.75 * smoothstep(-0.45, 0.6, rd.y));
  // Dust in the water.
  vec3 g = rd * 26.0; vec3 id = floor(g); float h = hash31(id); if (h > 0.985) { vec3 e = fract(g) - 0.5 - 0.25 * vec3(sin(sea + h * 60.0), cos(sea * 0.8 + h * 90.0), 0.0); c += vec3(0.35, 0.60, 0.75) * smoothstep(0.07, 0.0, length(e)) * 0.7; }
  // It begins as the swatch in the menu did.
  c = mix(c, swatch(vUv), first);
  c = mix(c, vec3(0.55, 0.82, 0.95), smoothstep(-0.010, 0.0, l) * 0.60 * (1.0 - first));
  o = vec4(c, 1.0);
}`;

/** The fin's way over the water, x and z: it circles first. */
const swimX = glide([[940, 1.5], [956, 0.75], [976, -1.3], [996, -3.9], [1012, -4.95], [1026, -4.1], [1040, -2.45], [1070, 2.60], [1084, 4.05], [1110, 4.7], [1140, 3.4], [1168, 1.9], [1192, 2.0], [1204, 2.15]]);
const swimZ = glide([[940, 4.6], [956, 4.5], [976, 4.1], [996, 3.1], [1012, 2.1], [1026, 1.5], [1040, TYPE_Z + 0.10], [1058, TYPE_Z + 0.05], [1084, -1.55], [1110, -2.2], [1140, -0.8], [1168, 0.4], [1204, 0.6]]);
/** Where the webcam is: it hops over everything when the pointer gets to it. */
const JUMP = [HIT.dodge, HIT.dodge + 30];
export const buoy = (x) => { const u = span(x, ...JUMP); return { x: mix(HOME[0], AWAY[0], u), z: HOME[1], up: 10.4 * u * (1 - u), u }; };

const LINE = 'It moves out of your way.';
const GATE = { at: MOON.at, out: MOON.out, tall: MOON.r * 2 * 0.4903 };
/** Where we are on the way out, when the moon is in its place again. */
const HERE = { pos: vec(-0.9, 2.5, 13.4), look: vec(0.9, 2.55, -1) };

export class Sea {
  constructor(webcam) {
    this.webcam = webcam;
    const v = (value) => ({ value });
    this.u = { eye: v(new THREE.Vector3()), moonAt: v(MOON.at.clone()), moonR: v(MOON.r), red: v(0), split: v(0), flip: v(1), under: v(0), dark: v(1), first: v(0), res: v(new THREE.Vector2(1, 1)), sea: v(0), hits: v([0, 1, 2, 3].map(() => new THREE.Vector4())) };
    const mat = (vertexShader, fragmentShader, uniforms = {}, o = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, side: THREE.DoubleSide, uniforms: { ...this.u, ...uniforms }, ...o });
    const thing = (hex, { glow = 0, gloss = 0.5, map = null, pic = 0, murk = 1 } = {}) => { const c = lin(hex); return mat(VERT, THING, { ink: v(new THREE.Vector4(c.r, c.g, c.b, 1)), glow: v(glow), gloss: v(gloss), map: v(map), pic: v(pic), murk: v(murk) }); };
    const mesh = (g, m, to) => { const k = new THREE.Mesh(g, m); k.frustumCulled = false; to.add(k); return k; };
    this.far = new THREE.Scene();
    this.dome = mesh(new THREE.SphereGeometry(420, 48, 24), mat(VERT, DOME, {}, { depthTest: false, depthWrite: false }), this.far);
    this.dome.renderOrder = -10;
    this.things = new THREE.Scene();
    // The moon.
    this.moon = mesh(new THREE.PlaneGeometry(MOON.r * 2, MOON.r * 2), mat(VERT, MOONS, { next: v(null), round: v(null), wide: v(0), crop: v(new THREE.Vector4(0.5 - 0.5737, 0.5 - 1.0198, 1.1473, 2.0396)), tap: v(new THREE.Vector4()), open: v(0) }), this.things);
    this.moon.position.copy(MOON.at);
    // The stream stands in the water.
    this.screen = new Picture(APP.w, APP.h, 0.9);
    this.screen.scene.add(this.app = new Drums());
    this.stand = new THREE.Group();
    const [w, h] = [9.0, 9.0 * (9 / 16)];
    mesh(slab(w + 0.10, h + 0.10, 0.22, { r: 0.22, bevel: 0.04 }), thing(0xf3eee4, { gloss: 0.4 }), this.stand).position.z = -0.12;
    this.face = mesh(new THREE.PlaneGeometry(w, h), thing(0xffffff, { glow: 1, gloss: 0.12, map: this.screen.texture, pic: 1, murk: 0.9 }), this.stand);
    this.stand.position.set(-2.35, 2.05, -9.5);
    this.stand.rotation.y = 0.10;
    this.things.add(this.stand);
    // The webcam, in its white ring.
    this.buoy = new THREE.Group();
    mesh(new THREE.TorusGeometry(RING, 0.085, 28, 120), thing(0xffffff, { gloss: 0.8, glow: 0.25, murk: 0.45 }), this.buoy);
    mesh(new THREE.CylinderGeometry(RING, RING, 0.07, 96).rotateX(Math.PI / 2), thing(0xdfe6ee, { gloss: 0.4 }), this.buoy).position.z = -0.045;
    mesh(new THREE.PlaneGeometry(RING * 2, RING * 2), thing(0xffffff, { glow: 0.9, gloss: 0.10, map: webcam.texture, pic: 2, murk: 0.32 }), this.buoy).position.z = 0.02;
    this.things.add(this.buoy);
    // The words.
    const em = 0.50 / metrics('bold').cap;
    const l = layout('bold', LINE, -0.012);
    this.letters = l.glyphs.filter((g) => g.ch !== ' ').map((g, k) => {
      const geo = solid('bold', g.ch, { size: em, depth: 0.13, bevel: 0.012, n: 10 });
      geo.translate((-g.w * em) / 2, 0, 0.065);
      const m = mesh(geo, thing(0xffffff, { glow: 0.62, gloss: 0.25 }), this.things);
      m.home = (g.x + g.w / 2 - l.width / 2) * em;
      m.k = k;
      return m;
    });
    // The fin is the pointer itself.
    this.fin = new THREE.Group();
    this.arrow = new Hand().arrow;
    const parts = this.arrow.children.filter((m) => m.geometry.type === 'ShapeGeometry').map((m) => m.geometry);
    mesh(parts[0], thing(0xffffff, { glow: 1, gloss: 0, murk: 0.12 }), this.fin);
    mesh(parts[1], thing(0x0b0b0c, { glow: 1, gloss: 0, murk: 0.12 }), this.fin).position.z = 0.02;
    this.things.add(this.fin);
    // Drops.
    this.drops = [];
    const throw_ = (f, x, z, n, up, wide) => { for (let i = 0; i < n; i++) { const k = this.drops.length * 7.31; const a = hash(k + 1) * 6.2832; const r = wide * (0.25 + 0.75 * hash(k + 2)); this.drops.push([f + hash(k + 5) * 5, x + Math.cos(a) * 0.22, z + Math.sin(a) * 0.16, Math.cos(a) * r, up * (0.25 + 0.75 * hash(k + 3)), Math.sin(a) * r * 0.7, 0.011 + 0.030 * hash(k + 4) ** 3]); } };
    throw_(HIT.dodge, HOME[0], HOME[1], 320, 5.4, 1.7);
    throw_(JUMP[1], AWAY[0], AWAY[1], 460, 6.2, 2.3);
    throw_(HIT.leap, swimX(HIT.leap), swimZ(HIT.leap), 380, 7.4, 1.3);
    throw_(958, 0.7, 4.5, 40, 1.6, 0.5);
    this.spray = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), thing(0xe6f3ff, { glow: 0.45, gloss: 1 }), this.drops.length);
    this.spray.frustumCulled = false;
    this.things.add(this.spray);
    // The water.
    const fan = new THREE.PlaneGeometry(2, 1, 280, 300).translate(0, 0.5, 0);
    this.mirror = null;
    this.water = new THREE.Scene();
    this.surf = mesh(fan, mat(SURF, SEA, { yaw: v(0), cam: v(new THREE.Matrix4()), mirror: v(null), seen: v(new THREE.Matrix4()), fin: v(new THREE.Vector4()), head: v(new THREE.Vector2(1, 0)), feet: v([0, 1, 2].map(() => new THREE.Vector4())) }), this.water);
    this.below = new Pass(BELOW, { ...this.u, invP: v(new THREE.Matrix4()), camW: v(new THREE.Matrix4()), seed: v(0) });
    this.cam = new Cam({ fov: FOV, near: 0.06, far: 900 });
    this.hand = new Hand();
    // The second number is how far the lens is above the water it is in. It takes its time to come through.
    const way = [[900, 2.5, -5.4, 4.6], [922, 2.3, -4.0, 5.3], [940, 1.9, -0.95, 7.2], [950, 1.55, -0.15, 8.1], [961, 1.2, -0.02, 8.7], [972, 0.85, 0.13, 9.2], [984, 0.5, 0.75, 9.7], [1004, 0.12, 1.85, 10.2], [1100, -0.15, 2.05, 10.1], [1200, -0.25, 2.15, 9.9], [1230, -0.2, 2.2, 9.8]];
    const see = [[900, 2.75, -0.55, -1.5], [922, 2.6, -0.85, -1.2], [940, 2.05, 0.12, -0.5], [950, 1.75, 0.42, 0], [961, 1.35, 0.42, 0], [972, 0.95, 0.60, 0], [984, 0.55, 1.05, 0], [1004, 0.12, 1.50, 0], [1100, 0.0, 1.55, 0], [1200, 0.05, 1.75, 0], [1230, 0.3, 2.0, 0]];
    const three = (list) => [1, 2, 3].map((k) => glide(list.map((p) => [p[0], p[k]])));
    this.way = three(way);
    this.see = three(see);
    this.m4 = new THREE.Matrix4();
  }
  /** Puts everything where it is at frame `x`. */
  set(x, stage) {
    const t = x / FPS;
    const u = this.u;
    u.sea.value = t;
    const hit = [[HIT.dodge, ...HOME, 0.36], [JUMP[1], ...AWAY, 0.62], [HIT.leap, swimX(HIT.leap), swimZ(HIT.leap), 0.42], [958, 0.7, 4.5, 0.05]];
    hit.forEach(([f, a, b, k], i) => u.hits.value[i].set(a, b, (x - f) / FPS, k));
    // Things that float, float.
    const b = buoy(x);
    const y = height(b.x, b.z, t);
    const wet = b.u > 0 && b.u < 1 ? 0 : 1;
    const land = Math.max(0, x - JUMP[1]) / FPS;
    const sink = b.u >= 1 ? -0.55 * Math.exp(-land * 4.2) * Math.cos(land * 9) : 0;
    this.buoy.position.set(b.x, 0.84 + (wet ? y : mix(height(HOME[0], HOME[1], t), y, b.u)) + b.up + sink, b.z);
    const slope = (height(b.x + 0.4, b.z, t) - height(b.x - 0.4, b.z, t)) / 0.8;
    this.buoy.rotation.set(0.06 * Math.sin(t * 1.7) - 0.05 + 0.62 * (1 - step(x, 928, 962)), 0.06 * Math.sin(t * 1.1), slope * 0.7 * wet + (b.u > 0 && b.u < 1 ? Math.PI * 2 * smooth(b.u) : 0) + (b.u >= 1 ? 0.25 * Math.exp(-land * 3) * Math.sin(land * 8) : 0));
    this.stand.position.y = 2.05 + 0.5 * height(-2.35, -9.5, t);
    this.stand.rotation.z = 0.010 * Math.sin(t * 1.3);
    // The letters bob, and hop as the fin comes through.
    const fx = swimX(x);
    const fz = swimZ(x);
    for (const m of this.letters) {
      const a = spring((x - 978 - m.k * 0.8) / FPS, 2.2, 0.42);
      const near = this.passed ??= this.letters.map((q) => { let f = 1014; while (f < 1084 && swimX(f) + 0.12 < q.home) f++; return f; });
      const since = (x - near[m.k] + 7) / FPS;
      const hop = since > 0 && since < 0.62 ? 4 * 0.62 * (since / 0.62) * (1 - since / 0.62) : 0;
      const after = since >= 0.62 ? -0.13 * Math.exp(-(since - 0.62) * 5) * Math.cos((since - 0.62) * 13) : 0;
      const gone = inCubic(span(x, 1206 + m.k * 0.35, 1226 + m.k * 0.35));
      const w = height(m.home, TYPE_Z, t);
      m.visible = x > 974;
      m.position.set(m.home, 0.13 + w * 0.7 - 1.05 * (1 - a) + hop + after - 1.1 * gone, TYPE_Z + 0.02 * Math.sin(m.k * 2.1));
      m.rotation.set(0.05 * Math.sin(t * 1.9 + m.k * 0.7), 0, (height(m.home + 0.2, TYPE_Z, t) - height(m.home - 0.2, TYPE_Z, t)) * 1.0 + (since > 0 && since < 0.62 ? -0.55 * Math.sin((since / 0.62) * Math.PI * 2) : 0));
    }
    // The fin.
    const speed = Math.hypot(swimX(x + 1) - fx, swimZ(x + 1) - fz);
    const h = [swimX(x + 1) - fx, swimZ(x + 1) - fz].map((q) => q / (speed || 1));
    this.at = { x: fx, z: fz, speed, vx: swimX(x + 1) - fx };
    const up = step(x, 938, 958) * (1 - step(x, 1150, 1172));
    const s = this.surf.material.uniforms;
    s.fin.value.set(fx, fz, 0, up * clamp(speed * 26, 0.15, 1));
    s.head.value.set(...h);
    s.feet.value[0].set(this.buoy.position.x, HOME[1], RING * 0.50, wet);
    s.feet.value[1].set(-2.35, -9.5, 4.5, 0.8);
    s.feet.value[2].set(0, TYPE_Z, 0, 0);
    this.up = up;
    // Drops fly.
    const m4 = this.m4;
    this.drops.forEach(([f, x0, z0, vx, vy, vz, r], i) => {
      const a = (x - f) / FPS;
      const yy = vy * a - 4.9 * a * a;
      const on = a > 0 && yy > -0.2;
      const k = on ? r : 0;
      const long = 1 + 0.05 * Math.abs(vy - 9.8 * a);
      m4.makeScale(k, k * long, k).setPosition(x0 + vx * a, yy, z0 + vz * a);
      this.spray.setMatrixAt(i, m4);
    });
    this.spray.instanceMatrix.needsUpdate = true;
  }
  /** Draws it all with `cam` as it has been aimed. */
  world(s, stage, x, { first = 0 } = {}) {
    const r = stage.renderer;
    const c = this.cam;
    const at = c.c;
    const u = this.u;
    if (s.i === 0) {
      this.app.at(x, stage.bare);
      this.screen.draw(stage);
      const m = mood(x);
      const p = [this.at?.x ?? 0, this.at?.z ?? 0];
      const b = buoy(x);
      const near = clamp(1 - Math.abs(p[0] - b.x) / 5);
      this.webcam.draw(stage, { ...m, look: [clamp((p[0] - b.x) * 0.16, -0.45, 0.45), x < 965 ? -0.42 : -0.24], turn: clamp((p[0] - b.x) * 0.08, -0.25, 0.25), wide: 0.47 - 0.14 * near, lid: m.lid * (1 - near) });
    }
    this.set(x, stage);
    u.first.value = first;
    u.res.value.set(stage.w, stage.h);
    u.eye.value.setFromMatrixPosition(at.matrixWorld);
    const e = u.eye.value;
    this.dome.position.copy(e);
    this.moon.quaternion.identity();
    this.arrowAt(x, stage);
    this.mirror ??= new THREE.WebGLRenderTarget(Math.round(stage.w * 0.6), Math.round(stage.h * 0.6), { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, generateMipmaps: false, colorSpace: THREE.NoColorSpace });
    const wave = height(e.x, e.z, x / FPS);
    const above = e.y > wave - 0.45;
    const under = e.y < wave + 0.45;
    u.split.value = above && under ? 1 : 0;
    stage.clear(new THREE.Color(0, 0, 0));
    if (above) {
      u.under.value = 0;
      u.flip.value = -1;
      r.setRenderTarget(this.mirror);
      r.setClearColor(0x000000, 1);
      r.clear(true, true, false);
      r.render(this.far, at);
      r.render(this.things, at);
      u.flip.value = 1;
      r.setRenderTarget(stage.sample);
      r.render(this.far, at);
      r.render(this.things, at);
      const w = this.surf.material.uniforms;
      w.mirror.value = this.mirror.texture;
      w.seen.value.multiplyMatrices(at.projectionMatrix, at.matrixWorldInverse);
      w.yaw.value = Math.atan2(c.front.x, -c.front.z);
      r.render(this.water, at);
    }
    if (under) {
      u.under.value = 1;
      setRay(this.below.u, at);
      this.below.u.seed.value = s.seed;
      this.below.draw(r, stage.sample);
      // Only what is in the water is seen from in there.
      r.clearDepth();
      this.moon.visible = false;
      r.render(this.things, at);
      this.moon.visible = true;
      u.under.value = 0;
    }
  }
  /** The pointer: it hangs in the deep in front of us, and then it is a fin. */
  arrowAt(x, stage) {
    const { x: fx, z: fz, speed, vx } = this.at;
    const c = this.cam;
    const free = step(x, 936, 956);
    const p = vec(fx, height(fx, fz, x / FPS), fz);
    if (free < 1) p.lerp(this.deepAt(x, stage), 1 - free);
    const px = 1 / c.size(1, p, stage);
    const k = SIZE * px * mix(1, 1.45, step(x, 944, 975));
    this.fin.visible = !stage.bare && x < 1175 && this.up > -0.5 && (x < 940 || this.up > 0.01);
    this.fin.scale.setScalar(k);
    this.fin.quaternion.setFromRotationMatrix(c.c.matrixWorld);
    // It leans back, away from where it is going.
    const way = smooth(clamp(0.5 + vx * 9));
    this.fin.rotateZ(mix(-0.40 * smooth(span(x, 902, 930)), mix(-0.74, -0.06, way) - speed * 0.5, step(x, 940, 962)));
    const out = mix(1, mix(-6, 14.5, this.up), free);
    this.fin.position.set(p.x - 5 * k * free, p.y + out * k * free, p.z);
  }
  /** Where a pixel of the frame is, five units into the water. */
  deepAt(x, stage) {
    const c = this.cam;
    const sx = mix(NEXT[0], W * 0.47, step(x, 900, 938)) + 12 * Math.sin(x * 0.16) * step(x, 905, 930);
    const sy = track(x, [[900, NEXT[1]], [926, H * 0.70, smooth], [956, H * 0.52, smooth]]);
    const h = 5 * Math.tan((c.fov * Math.PI) / 360);
    void stage;
    return c.c.localToWorld(vec((sx / (W / 2) - 1) * h * (W / H), (1 - sy / (H / 2)) * h, -5));
  }
  aim(x) {
    const c = this.cam;
    c.fov = FOV;
    c.pos.set(...this.way.map((f) => f(x)));
    c.look.set(...this.see.map((f) => f(x)));
    // Near the surface it floats too.
    const ride = step(x, 925, 944) * (1 - step(x, 972, 1000));
    if (ride > 0) { const h = height(c.pos.x, c.pos.z - 0.45, x / FPS) * ride; c.pos.y += h; c.look.y += h; }
    c.roll = 0.035 * Math.sin(x * 0.021) * step(x, 900, 940);
    return c;
  }
  /** The way out: the moon lets go of us, and is red. */
  leave(s, stage, x) {
    const next = stage.still(this.after, S.outSea);
    const round = stage.still(this.after, S.outSea, 64, false, 2.04);
    const c = this.cam;
    this.back ??= leaving('sea', MOON.at.distanceTo(HERE.pos), GATE.tall / 2 / Math.tan((FOV * Math.PI) / 360));
    const u = this.back(x);
    c.fov = FOV;
    c.roll = 0.05 * Math.sin(Math.PI * clamp(u));
    dive(c, GATE, HERE, u, smooth(clamp(u * 1.4)));
    // Over the waves, not through them.
    c.pos.y += 1.1 * Math.sin(Math.PI * clamp(1 - u)) ** 2;
    c.aim(s, stage);
    const m = this.moon.material.uniforms;
    m.tap.value.set(0, 0, 9, 0);
    m.next.value = next;
    m.round.value = round;
    m.wide.value = 2.04;
    m.open.value = step(u, 0.30, 0.72);
    this.u.red.value = 1;
    this.world(s, stage, x);
    this.hand.draw(s, stage, ...REST);
  }
  draw(s, stage) {
    const x = s.x;
    if (x >= S.outSea) { this.leave(s, stage, x); return; }
    const next = this.next && x > HIT.moon - 1 ? stage.still(this.next, S.stage) : null;
    const c = this.aim(x);
    const u = inCubic(span(x, HIT.moon + 3, S.stage));
    if (u > 0) dive(c, { at: MOON.at, out: MOON.out, tall: MOON.r * 2 * 0.4903 }, { pos: c.pos.clone(), look: c.look.clone() }, u, smooth(clamp(u * 1.4)));
    const at = c.aim(s, stage);
    const moon = c.spot(MOON.at, stage);
    // One click, and it is a blood moon.
    const m = this.moon.material.uniforms;
    const f = x - HIT.moon;
    m.tap.value.set(0.05, -0.08, f < 0 ? -1 : 2.4 * outQuad(span(f, 0, 16)), 0);
    m.next.value = next ?? this.webcam.texture;
    m.open.value = next ? step(f, 6, 24) : 0;
    this.u.red.value = f < 0 ? 0 : step(f, 0, 14);
    this.world(s, stage, x, { first: 1 - step(x, 900, 926) });
    void at;
    // In the air it is the pointer we know.
    const jump = span(x, HIT.leap - 2, HIT.moon - 1);
    if (jump > 0) {
      const from = c.spot(vec(swimX(HIT.leap), 0.2, swimZ(HIT.leap)), stage);
      const e = 1 - (1 - jump) ** 1.9;
      const lx = mix(from[0], moon[0] + 12, e);
      const ly = mix(from[1], moon[1] + 18, e) - 90 * Math.sin(Math.PI * e) * (1 - 0.4 * e);
      const press = f < 0 ? step(f, -4, 0) : 1 - spring(f / FPS, 4.5, 0.6);
      this.hand.draw(s, stage, lx, ly, { roll: -0.5 * (1 - smoother(jump)) * step(jump, 0, 0.1), press, rings: [[f, moon[0], moon[1], 0xffffff, 260]] });
    }
  }
}

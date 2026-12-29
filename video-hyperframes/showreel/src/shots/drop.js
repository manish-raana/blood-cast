// Bar 1, and the first beat of bar 2. The drop falls through rings of light, lands, and throws its pearl
// up at the lens.
import * as THREE from 'three';
import { Pass, Cam } from '../engine/stage.js';
import { RAY, SMIN, DROP, LAMP, setRay } from '../engine/glsl.js';
import { profile } from '../engine/mark.js';
import { track, glide, inQuad, inOutCubic, outCubic, step, span, mix, clamp } from '../engine/ease.js';
import { S } from '../timing.js';

// The rings a landing sends out. The button in the next shot carries them on, so both use this.
export const RIPPLE = /* glsl */ `
float ripple(float r, float t) {
  if (t <= 0.0) return 0.0;
  float c = 0.55 + t * 0.30;
  float a = 0.17 * exp(-t * 0.040);
  float e = (r - c) / 0.75;
  float y = a * exp(-e * e) * cos((r - c) * 5.4);
  float c2 = c * 0.58; float e2 = (r - c2) / 0.62;
  y += a * 0.72 * exp(-e2 * e2) * cos((r - c2) * 6.6);
  float c3 = c * 0.28; float e3 = (r - c3) / 0.5;
  y += a * 0.55 * exp(-e3 * e3) * cos((r - c3) * 7.4);
  return y;
}
// Flat red with light running over it, for looking straight down.
vec3 gloss(vec3 n) {
  vec3 red = vec3(1.0, 0.0437, 0.0296);
  float k = dot(n, normalize(vec3(-0.55, 0.72, 0.42))) - 0.42 / length(vec3(-0.55, 0.72, 0.42));
  vec3 c = red * clamp(1.0 + k * 1.5, 0.22, 1.0);
  return c + vec3(1.0, 0.9, 0.88) * pow(max(k, 0.0) * 1.7, 2.0);
}`;

const FRAG = /* glsl */ `
${RAY}${SMIN}${DROP}${LAMP}${RIPPLE}
uniform vec3 at;        // the drop's middle
uniform vec4 shape;     // stretch, wobble, its phase, how much of the drop is left
uniform vec4 pearl;     // its middle and size
uniform float ground;   // height of the surface
uniform vec4 splash;    // frames since it landed, crown radius, crown height, hollow
uniform vec4 jet;       // height, width, bead height, bead size
uniform vec4 rings;     // spacing, offset, radius, brightness
uniform vec2 faint;     // number of the ring in the first cell, and how bright the faint ones are
uniform float glow, dust, rush, dive, above;

const vec3 RED = vec3(1.0, 0.0437, 0.0296);
const vec3 SOAK = vec3(0.20, 2.3, 2.7);

float h1(float n) { return fract(sin(n * 91.345) * 47453.545); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.545); }

float body(vec3 p) {
  p = (p - at) / shape.w;
  // A falling drop breathes: long, then wide, and the tip is always late.
  float s = shape.x * (1.0 + shape.y * sin(shape.z - max(p.y, 0.0) * 1.1));
  float w = 1.0 / sqrt(s);
  return drop(vec3(p.x / w, p.y / s, p.z / w)) * min(w, s) * shape.w;
}

float water(vec3 p) {
  float r = length(p.xz);
  float y = ground;
  if (splash.x > 0.0) y += ripple(r, splash.x) - splash.w * exp(-r * r / (0.35 + splash.y * splash.y * 0.34));
  y += 0.010 * sin(p.x * 1.3 + dive) * sin(p.z * 1.1 - dive * 0.7);
  return (p.y - y) * 0.80;
}

float crown(vec3 p) {
  float r = length(p.xz);
  float f = atan(p.z, p.x);
  float y = p.y - ground;
  float H = splash.z;
  if (H < 0.02) return 1e3;
  const float N = 17.0;
  float id = floor(f / 6.2831853 * N + 0.5);
  float rnd = h1(id + 3.0);
  float fr = f - id * 6.2831853 / N;
  float tall = H * (0.80 + 0.36 * cos(fr * N) * (0.45 + 0.85 * rnd));
  float u = clamp(y / max(H, 0.1), 0.0, 1.7);
  float R = splash.y + 0.50 * u * u * H;
  float th = mix(0.13, 0.026, clamp(u, 0.0, 1.0));
  vec2 q = vec2(abs(r - R) - th, y - tall);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.024;
  // A bead at the end of every arm, one that has already left, and one that left before it.
  float len = H * (1.10 + 0.46 * rnd);
  float R2 = splash.y + 0.50 * (len / H) * (len / H) * H;
  d = smin(d, length(vec3(r - R2, y - len, R2 * fr)) - (0.062 + 0.05 * rnd), 0.19);
  float len3 = H * (1.55 + 0.9 * h1(id + 17.0)) + 0.06 * splash.x * h1(id + 51.0);
  float R3 = splash.y + 0.62 * len3;
  float s3 = 0.030 + 0.045 * h1(id + 31.0);
  d = min(d, length(vec3(r - R3, y - len3, R3 * fr)) - s3);
  float len4 = H * (1.9 + 1.1 * h1(id + 77.0)) + 0.10 * splash.x * h1(id + 13.0);
  float R4 = splash.y + 0.80 * len4;
  return min(d, length(vec3(r - R4, y - len4, R4 * (fr + 0.12 * (rnd - 0.5)))) - s3 * 0.62) * 0.74;
}

float column(vec3 p) {
  float y = p.y - ground;
  float r = length(p.xz);
  float u = clamp(y / max(jet.x, 0.01), 0.0, 1.0);
  float w = jet.y * mix(1.25, 0.42, smoothstep(0.0, 0.85, u));
  vec2 q = vec2(r - w, y - jet.x);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.05;
  if (jet.w > 0.0) d = smin(d, length(vec3(p.x, y - jet.z, p.z)) - jet.w, 0.16);
  return d * 0.8;
}

float liquid(vec3 p) {
  float g = water(p);
  float d = g;
  if (shape.w > 0.02) { float b = body(p); d = smin(b, g, splash.x > 0.0 ? 0.5 : 0.05 + 0.3 * smoothstep(0.14, 0.0, at.y - 1.0 - ground)); }
  if (splash.x > 0.0) {
    d = smin(d, crown(p), 0.34);
    if (jet.x > 0.01) d = smin(d, column(p), 0.5);
  }
  return d;
}

// The bright rings go by on the beats. The two between each pair are only hinted at: seven bright ones in a second
// would be a strobe.
bool hint(float y) {
  float n = floor((y - rings.y) / rings.x) + faint.x;
  return n < -2.5 && n > -7.5 && abs(n + 5.0) > 0.5;
}

float hoops(vec3 p) {
  if (rings.w <= 0.0) return 1e3;
  float y = mod(p.y - rings.y, rings.x) - rings.x * 0.5;
  return length(vec2(length(p.xz) - rings.z, y)) - (hint(p.y) ? 0.011 : 0.022);
}

vec3 normal(vec3 p, float e) {
  vec2 k = vec2(1, -1);
  return normalize(k.xyy * liquid(p + k.xyy * e) + k.yyx * liquid(p + k.yyx * e) + k.yxy * liquid(p + k.yxy * e) + k.xxx * liquid(p + k.xxx * e));
}

// The studio: one large soft lamp, a thin one, one above, and a warm glow behind.
vec3 studio(vec3 d) {
  vec3 c = mix(vec3(0.003, 0.003, 0.004), vec3(0.020, 0.018, 0.021), smoothstep(-0.3, 0.9, d.y));
  float k = lamp(d, normalize(vec3(-0.80, 0.46, 0.40)), normalize(vec3(0.447, 0.0, 0.894)), vec2(0.23, 0.70), 0.10);
  c += vec3(1.0, 0.97, 0.95) * 6.0 * k * (0.55 + 0.45 * d.y);
  c += vec3(1.0, 0.90, 0.88) * 5.0 * lamp(d, normalize(vec3(0.93, 0.16, -0.10)), normalize(vec3(0.107, 0.0, 0.994)), vec2(0.075, 1.3), 0.05);
  c += vec3(1.0, 0.96, 0.96) * 2.4 * lamp(d, normalize(vec3(0.12, 1.0, -0.22)), vec3(1, 0, 0), vec2(0.42, 0.20), 0.12);
  vec2 g = d.xy - vec2(0.10, 0.06);
  c += vec3(1.0, 0.09, 0.05) * glow * exp(-4.2 * dot(g, g)) * smoothstep(0.1, -0.7, d.z);
  return c;
}

// What a mirror ray sees: the rings, then the studio, then the red floor.
vec3 seen(vec3 ro, vec3 rd) {
  vec3 c = studio(rd);
  if (rings.w > 0.0) {
    float t = 0.05;
    for (int i = 0; i < 22; i++) { float d = hoops(ro + rd * t); if (d < 0.02) { c += vec3(1.0, 0.80, 0.75) * (hint(ro.y + rd.y * t) ? faint.y : rings.w) * 0.8; break; } t += d; if (t > 12.0) break; }
  }
  if (rd.y < -0.02) { float t = (ground - ro.y) / rd.y; if (t > 0.0) c = mix(c, RED * 0.20, exp(-t * 0.10)); }
  return c;
}

vec3 pearly(vec3 m, vec3 rd) {
  float l = clamp(0.5 + 0.5 * dot(m, normalize(vec3(-0.55, 0.70, 0.52))), 0.0, 1.0);
  float edge = pow(1.0 - clamp(-dot(m, rd), 0.0, 1.0), 2.2);
  vec3 c = mix(vec3(0.62, 0.40, 0.38), vec3(1.22, 1.19, 1.16), smoothstep(0.10, 0.80, l));
  return mix(c, vec3(1.0, 0.30, 0.25), edge * 0.35 * (1.0 - l)) + studio(reflect(rd, m)) * 0.05;
}

vec3 shade(vec3 p, vec3 rd) {
  vec3 n = normal(p, 0.0016);
  float nv = clamp(-dot(n, rd), 0.0, 1.0);
  float fres = 0.030 + 0.97 * pow(1.0 - nv, 5.0);
  vec3 rl = reflect(rd, n);
  float b = shape.w > 0.02 ? max(body(p), 0.0) : 1e3;
  float sea = smoothstep(0.02, 0.5, b) * smoothstep(0.5, 0.05, p.y - ground - 0.35);
  vec3 up = seen(p + n * 0.01, rl);
  // The drop mirrored in the surface, and the surface in the crown.
  { float t = 0.05; bool hit = false; for (int i = 0; i < 28; i++) { float d = liquid(p + n * 0.02 + rl * t); if (d < 0.004) { hit = true; break; } t += d; if (t > 7.0) break; }
    if (hit) { vec3 q = p + rl * t; vec3 m = normal(q, 0.004); up = RED * (0.06 + 0.60 * pow(clamp(0.5 + 0.5 * dot(m, normalize(vec3(-0.66, 0.62, 0.42))), 0.0, 1.0), 2.0)) + studio(reflect(rl, m)) * 0.16; } }
  // Into the liquid.
  vec3 rf = refract(rd, n, 1.0 / 1.35);
  float t = 0.03; vec3 q = p;
  for (int i = 0; i < 32; i++) { q = p + rf * t; float d = -liquid(q); if (d < 0.003) break; t += max(d, 0.012); if (t > 4.0) break; }
  vec3 out_ = rf;
  if (t < 4.0) { vec3 m = -normal(q, 0.003); vec3 e = refract(rf, m, 1.35); out_ = dot(e, e) > 0.0 ? e : reflect(rf, m); }
  vec3 through = seen(q + out_ * 0.03, out_) * exp(-SOAK * t);
  // Light that has scattered on the way: from the key lamp, from behind, and from the pearl.
  float key = 0.5 + 0.5 * dot(n, normalize(vec3(-0.62, 0.66, 0.42)));
  float back = pow(clamp(dot(rf, normalize(vec3(0.12, 0.05, -1.0))), 0.0, 1.0), 2.5);
  float inside = 1.0 - exp(-t * 1.2);
  float lamp_ = 0.0;
  vec3 o_ = p - pearl.xyz;
  float along = dot(o_, rf);
  if (pearl.w > 0.0) lamp_ = 0.85 * exp(-max(length(o_ - rf * along) - pearl.w, 0.0) * 3.0) * step(along, 0.0) * (1.0 - sea);
  vec3 cloud = RED * ((0.035 + 0.50 * key * key * key + 0.22 * back * glow) * inside + lamp_ * 0.55);
  vec3 c = through * 0.85 + cloud;
  c = (1.0 - exp(-c * 1.5)) * 1.02;
  // Deep and still, the pool only shows its surface.
  c = mix(c, RED * (0.10 + 0.34 * key * key), sea);
  if (pearl.w > 0.0) {
    float k = along * along - dot(o_, o_) + pearl.w * pearl.w;
    if (k > 0.0) { float s = -along - sqrt(k); if (s > 0.0 && s < t + 0.05) { vec3 m = normalize(o_ + rf * s); c = pearly(m, rf) * exp(-SOAK * s * 0.05); } }
  }
  c = mix(c, up, fres);
  // From straight above it is the red of the button it turns out to be.
  return mix(c, gloss(normalize(vec3(n.x, -n.z, n.y))), above * sea);
}

// Dust in the light. It streaks as fast as the drop falls, and hangs still when time slows.
vec3 motes(vec3 ro, vec3 rd) {
  float c = 0.0;
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float z = 2.6 - fi * 1.9;
    float t = (z - ro.z) / rd.z; if (t < 0.0) continue;
    vec2 q = (ro + rd * t).xy;
    q.y -= dust * (0.8 + 0.1 * fi);
    vec2 cell = vec2(0.80, 3.1);
    q.y += h1(floor(q.x / cell.x) + fi * 7.0) * cell.y;
    vec2 id = floor(q / cell);
    float rn = h2(id + fi * 13.7);
    if (rn > 0.36) continue;
    vec2 f = (fract(q / cell) - 0.5) * cell;
    f.x -= (h2(id * 1.7 + fi) - 0.5) * 0.5;
    f.y -= (h2(id * 2.3 + fi) - 0.5) * 1.2;
    float len = min(rush, 1.1);
    f.y -= clamp(f.y, -len, len);
    float r = 0.006 + 0.010 * h2(id + 5.0);
    c += smoothstep(r * 2.2, 0.0, length(f)) * (0.35 + rn) / (1.0 + len * 5.0);
  }
  return vec3(1.0, 0.72, 0.66) * c;
}

void main() {
  vec3 ro, rd; ray(ro, rd);
  // Behind everything: near black, and a red haze where the drop is.
  vec3 back = mix(vec3(0.0030, 0.0028, 0.0034), vec3(0.0085, 0.0072, 0.0085), smoothstep(-0.5, 0.6, rd.y));
  vec3 toward = normalize(at + vec3(0.2, 0.5, -3) - ro);
  back += vec3(0.115, 0.0040, 0.0026) * glow * pow(max(dot(rd, toward), 0.0), 26.0);
  float t = 0.0; int hit = 0;
  for (int i = 0; i < 140; i++) {
    vec3 p = ro + rd * t;
    float a = liquid(p); float b = hoops(p); float c = pearl.w > 0.0 ? length(p - pearl.xyz) - pearl.w : 1e3;
    float d = min(a, min(b, c));
    if (d < 0.0007 * (1.0 + t)) { hit = d == a ? 1 : d == b ? 2 : 3; break; }
    t += d * 0.9;
    if (t > 60.0) break;
  }
  vec3 c = back;
  vec3 p = ro + rd * t;
  if (hit == 1) c = mix(back, shade(p, rd), exp(-max(t - 9.0, 0.0) * 0.050 * (1.0 - above)));
  else if (hit == 2) c = vec3(1.0, 0.86, 0.82) * (hint(p.y) ? faint.y : rings.w);
  else if (hit == 3) c = pearly(normalize(p - pearl.xyz), rd);
  if (dust > 0.0) c += motes(ro, rd) * (hit > 0 ? 0.25 : 1.0);
  o = vec4(c, 1.0);
}`;

// How high the drop is over the surface. Time runs normally, slows as it gets there, and lets go on the beat.
const KEYS = [[56, 44], [82, 1.9, (u) => 1 - (1 - u) ** 2.6], [95, 1.05, (u) => u], [100, 0, inQuad]];
export const height = (x) => track(x, KEYS);
// How far it has fallen, for the things it passes.
// By the time the surface is in reach it is going as fast as the surface comes.
const drops = (x) => 1.75 * x - 0.35 * x * Math.exp(-x / 14) + 0.0559 * Math.max(0, x - 34) ** 2;
export const fallen = (x) => (x < 56 ? drops(x) : drops(56) + (44 - height(x)));

export class DropShot {
  constructor() {
    this.cam = new Cam({ near: 0.02 });
    const v = (n) => ({ value: n });
    const v4 = (...a) => v(new THREE.Vector4(...a));
    this.pass = new Pass(FRAG, { invP: v(new THREE.Matrix4()), camW: v(new THREE.Matrix4()), prof: v(profile()), at: v(new THREE.Vector3()), shape: v4(1, 0, 0, 1), pearl: v4(0, 0, 0, 0.3), ground: v(-1), splash: v4(), jet: v4(), rings: v4(6, 0, 3.1, 0), faint: v(new THREE.Vector2()), glow: v(1), dust: v(0), rush: v(0), dive: v(0), above: v(0) });
    this.dist = glide([[0, 2.0, 0.004], [10, 2.3], [38, 8.9], [70, 9.8], [90, 9.0], [100, 8.6]]);
  }

  draw(s, stage) {
    if (s.x < S.hit) this.fall(s, stage);
    else this.land(s, stage);
    setRay(this.pass.u, this.cam.c);
    this.pass.draw(stage.renderer, stage.sample);
  }

  fall(s, stage) {
    const x = s.x;
    const u = this.pass.u;
    const c = this.cam;
    const h = height(x);
    const v = Math.max(0, h - height(x + 1));
    const slow = step(x, 74, 88);
    u.at.value.set(0, 0, 0);
    u.ground.value = -1 - h;
    u.shape.value.set(1.0 + 0.11 * step(x, 6, 40) * (1 - slow * 0.6), 0.055 * (1 - 0.4 * slow), x * 0.21, 1);
    u.pearl.value.set(0, 0, 0, 0.30);
    u.splash.value.set(0, 0, 0, 0);
    u.jet.value.set(0, 0, 0, 0);
    const far = fallen(x);
    const by = far * 0.4 - 1.2;
    const on = step(x, 5, 20) * (1 - step(x, 66, 80));
    u.rings.value.set(8.75, by - Math.floor(by / 8.75) * 8.75, 3.3, 5.0 * on);
    // The faster a ring goes, the thinner the shutter spreads it.
    u.faint.value.set(-Math.floor(by / 8.75), 1.05 * on * (fallen(x + 0.5) - fallen(x - 0.5)) * 0.4);
    u.glow.value = mix(1.0, 0.85, step(x, 20, 70));
    u.dust.value = far * 0.9 + 0.01;
    u.rush.value = x < 56 ? mix(0.15, 1.1, step(x, 4, 30)) : Math.min(1.1, v * 0.55);
    u.dive.value = x * 0.05;
    u.above.value = 0;
    const d = this.dist(x);
    const low = step(x, 66, 96);
    const a = mix(-0.34, 0.10, inOutCubic(span(x, 8, 80)));
    // Close on the pearl, then the whole drop, then down to the surface to meet it.
    const near = 1 - inOutCubic(span(x, 0, 34));
    c.look.set(mix(0, 0.30, near), mix(mix(0.42, 0.02, near), -0.42, low), 0);
    c.pos.set(Math.sin(a) * d, mix(mix(0.30, -0.10, near), -0.62 - Math.min(h, 1.0) * 0.55, low), Math.cos(a) * d);
    if (c.pos.y < -1 - h + 0.32) c.pos.y = -1 - h + 0.32;
    c.fov = mix(32, 36, near);
    c.roll = -0.10 * near;
    c.lens = mix(0.045, 0.05, near);
    c.focus = mix(d - 0.35, d - 0.80, near);
    c.aim(s, stage);
  }

  land(s, stage) {
    const t = s.x - S.hit;
    const u = this.pass.u;
    const c = this.cam;
    u.ground.value = -1;
    // The drop is gone in five frames.
    const left = clamp(1 - t / 6);
    u.at.value.set(0, -1.0 - t * 0.16, 0);
    u.shape.value.set(1.05 - 0.1 * t, 0.05, 21 + t * 0.21, left > 0.05 ? 0.35 + 0.65 * left : 0);
    const H = 1.75 * outCubic(clamp(t / 9)) * (1 - clamp((t - 9) / 15) ** 2);
    u.splash.value.set(t + 0.001, 0.62 + 1.75 * (1 - Math.exp(-t / 9)), Math.max(H, 0), 0.72 * step(t, 0, 5) * (1 - step(t, 8, 20)));
    // The surface springs back up in the middle, and throws the pearl.
    const up = track(t, [[0, -1.0], [5, -1.25, outCubic], [25, 3.55, (k) => 1 - (1 - k) ** 1.9]]);
    const J = Math.max(0, track(t, [[6, 0], [17, 1.9, outCubic], [26, 0.9, (k) => k * k]]));
    u.jet.value.set(J, 0.30, J + 0.05, J > 0.3 ? 0.17 : 0);
    u.pearl.value.set(0, up, 0, 0.30);
    u.rings.value.w = 0;
    u.glow.value = 0.85 * (1 - step(t, 4, 18));
    u.dust.value = 0;
    u.rush.value = 0;
    u.dive.value = 5 + t * 0.05;
    u.above.value = step(t, 9, 21);
    // Up and over, to look straight down.
    const over = inOutCubic(span(t, 1, 23));
    const el = mix(0.045, Math.PI / 2 - 0.0005, over);
    const az = 0.10 * (1 - over);
    const d = track(t, [[0, 8.6], [6, 8.0], [19, 7.4, inOutCubic], [25, 9.4, inQuad]]);
    c.look.set(0, mix(-0.42, -1, over), 0);
    c.pos.set(Math.sin(az) * Math.cos(el) * d, c.look.y + Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d);
    if (c.pos.y < -0.68) c.pos.y = -0.68;
    const jolt = Math.exp(-t / 5) * 0.09;
    c.pos.x += Math.sin(t * 2.4) * jolt;
    c.pos.y += Math.abs(Math.cos(t * 2.1)) * jolt;
    c.fov = 32;
    c.roll = 0;
    c.lens = 0.045;
    c.focus = d - 0.5 - Math.max(0, up) * over * 0.4;
    c.aim(s, stage);
  }
}

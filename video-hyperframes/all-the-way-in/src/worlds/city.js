// The city. It is the first thing in the film, and the last: an island in the shape of the logo. At the bottom of the film
// it is there again, with the characters of the app's own code for windows.
import * as THREE from 'three';
import { lin } from '../engine/stage.js';
import { hash, smooth } from '../engine/ease.js';
import { contains, outline, LENS } from '../drop.js';

/** How large the island is: the radius of the drop's round part. */
export const R = 34;
const PITCH = 1.7;
const BLOCK = 6; // every sixth row is an avenue
/** The window that is lit in red, in the middle of a face that looks south. 16 by 9. */
export const HOME = { at: new THREE.Vector3(7.65, 6.3, 27.86), out: new THREE.Vector3(0, 0, 1), tall: 0.42 };

/** The tower of director.blood, in the middle of the lens: its front, and its size. */
export const TOWER = { z: -7, w: 3.6, d: 1.5, h: 26.6 };

const noise2 = (x, y) => { const [i, j] = [Math.floor(x), Math.floor(y)]; const [u, v] = [smooth(x - i), smooth(y - j)]; const h = (a, b) => hash(a * 57 + b * 131 + 9); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };

/** Every building: x, z, width, depth, foot, height, seed. */
function plots(code) {
  const out = [];
  const n = Math.ceil((R * 2.1) / PITCH);
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    if (i % BLOCK === 0 || j % BLOCK === 0) continue;
    const [x, z] = [i * PITCH, j * PITCH];
    if (!contains((x * 1.035) / R, (-z * 1.035) / R)) continue;
    const middle = Math.hypot(x, z) / R;
    if (middle < LENS + 0.03) continue;
    const seed = hash(i * 31 + j * 17 + 5);
    const [a, b] = [hash(i * 7 + j * 91), hash(i * 53 + j * 3)];
    const town = Math.max(0, noise2(i * 0.17 + 4, j * 0.17 + 8) - 0.42) * 2.4;
    const ring = Math.exp(-(((middle - 0.52) / 0.1) ** 2));
    let h = 0.9 + 1.9 * a + (town * 9 + ring * 5) * b ** 1.6;
    // Nothing tall stands between the sea and the red window.
    if (z > 26 && Math.abs(x - HOME.at.x) < 7) h = Math.min(h, 1.7 + a);
    const w = PITCH * (0.62 + 0.24 * hash(i + j * 77));
    const d = PITCH * (0.62 + 0.24 * hash(i * 13 + j));
    out.push([x, z, w, d, 0, h, seed]);
    if (h > 5) { out.push([x, z, w * 0.66, d * 0.66, h, h * 0.22, seed + 0.31]); if (b > 0.7) out.push([x, z, 0.06, 0.06, h * 1.22, 1.6, seed]); }
  }
  // In the code there is one tower that all the others look up to.
  if (code) return [...out, [0, TOWER.z - TOWER.d / 2, TOWER.w, TOWER.d, 0, TOWER.h, 0.137]];
  // The tower it is in.
  const home = out.filter((p) => !(Math.abs(p[0] - HOME.at.x) < 1.9 && Math.abs(p[1] - (HOME.at.z - 1.0)) < 1.9));
  home.push([HOME.at.x, HOME.at.z - 1.02, 2.7, 2.0, 0, 9.4, 0.37], [HOME.at.x, HOME.at.z - 1.1, 1.7, 1.2, 9.4, 1.1, 0.61]);
  return home;
}

const AIR = /* glsl */ `
uniform vec3 eye; uniform float thick, day, red, redR, code, dim, pure; uniform vec4 home;
const vec3 NIGHT = vec3(0.00335, 0.00368, 0.00518);
const vec3 RED = vec3(1.0, 0.0437, 0.0296);
float h1(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
vec3 skyAt(vec3 d) {
  float y = max(d.y, 0.0);
  vec3 night = mix(vec3(0.010, 0.027, 0.072), vec3(0.0014, 0.0042, 0.016), pow(y, 0.45));
  night += vec3(0.060, 0.030, 0.030) * exp(-y * 42.0);
  vec3 deep = mix(vec3(0.0085, 0.0075, 0.0160), vec3(0.0010, 0.0010, 0.0024), pow(y, 0.4)) + vec3(0.060, 0.008, 0.007) * exp(-y * 9.0);
  return mix(night, deep, code) * (1.0 - 0.9 * day);
}
// How much of the red has come this far. It leaves from the window as a ring.
float reach(vec3 w) { float soft = min(0.06 + 0.10 * redR, 0.6); return red * smoothstep(redR + soft, redR - soft, distance(w, home.xyz)); }
float edge(vec3 w) { float d = distance(w, home.xyz) - redR; float wide = min(0.10 + 0.085 * redR, 1.5); return red * exp(-d * d / (wide * wide)); }
vec3 air(vec3 c, vec3 w) {
  vec3 v = w - eye; float d = length(v);
  float g = 1.0 - exp(-d * thick);
  return mix(c, skyAt(vec3(v.x, abs(v.y) * 0.9, v.z) / d) * mix(1.0, 0.45, clamp(-v.y / d * 1.6, 0.0, 1.0)), g);
}`;

const VERT = /* glsl */ `
in vec4 lot; in vec4 tall; uniform float flip, pure; uniform vec2 rough; uniform float sink;
out vec3 vW, vN; out vec2 vF; out vec4 vS;
void main() {
  vec3 p = position * vec3(lot.z, tall.y, lot.w) + vec3(lot.x, tall.x, lot.y);
  p.y *= 1.0 - pure;
  vN = normal; vW = p;
  bool side = abs(normal.x) > 0.5;
  vF = vec2(side ? -position.z * lot.w * sign(normal.x) : position.x * lot.z * sign(normal.z), p.y);
  vS = vec4(tall.z, side ? lot.w : lot.z, tall.x + tall.y, tall.y);
  if (flip < 0.0) { p.xz += rough * p.y; p.y = -p.y - sink; }
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const WALLS = /* glsl */ `
precision highp float; precision highp int;
in vec3 vW, vN; in vec2 vF; in vec4 vS; out vec4 o; uniform float flip; uniform sampler2D letters, text; uniform vec2 lines;
${AIR}
void main() {
  vec3 n = vN; float seed = vS.x; vec3 c = vec3(0.0);
  float r = reach(vW);
  vec3 wall = mix(vec3(0.10, 0.11, 0.14), vec3(0.17, 0.13, 0.12), step(0.5, fract(seed * 7.7))) * (0.6 + 0.6 * fract(seed * 31.0));
  if (n.y > 0.5) {
    c = wall * vec3(0.035, 0.045, 0.085);
    // Something on every roof.
    vec2 q = fract(vW.xz * 1.9 + seed * 9.0) - 0.5; c *= 0.6 + 0.8 * step(max(abs(q.x), abs(q.y)), 0.22);
    c += RED * r * (0.46 + 0.3 * h1(vec3(floor(vW.xz * 1.9), seed))) * (1.0 - 0.72 * code);
  } else if (code > 0.5) {
    // Characters for windows: the real lines of a real file, from the top down.
    vec2 cell = vec2(0.058, 0.118); float left = vF.x + vS.y * 0.5 - 0.09; float row = floor((vS.z - 0.10 - vF.y) / cell.y); float col = floor(left / cell.x);
    vec2 u = vec2(left / cell.x - col, 1.0 - fract((vS.z - 0.10 - vF.y) / cell.y));
    float a = 0.0; float kind = 0.0;
    if (col >= 0.0 && left < vS.y - 0.16 && row >= 0.0) {
      float at = mod(floor(seed * 7919.0) * 13.0 + row, lines.y);
      vec4 t = texelFetch(text, ivec2(int(col), int(at)), 0); float ch = floor(t.r * 255.0 + 0.5);
      if (ch > 0.5) { vec2 g = vec2(mod(ch, 16.0), floor(ch / 16.0)); a = textureGrad(letters, (g + vec2(u.x, 1.0 - u.y)) / vec2(16.0, 6.0) * vec2(1.0, -1.0) + vec2(0.0, 1.0), dFdx(vF) * 1.0, dFdy(vF) * 1.0).r; }
      kind = floor(t.g * 255.0 / 40.0 + 0.5);
    }
    float d = distance(vW, eye); float far = 1.0 / (1.0 + d * 0.05);
    vec3 ink = kind < 0.5 ? vec3(0.84, 0.80, 0.75) : kind < 1.5 ? vec3(0.16, 0.20, 0.34) : kind < 2.5 ? vec3(0.70, 0.52, 0.25) : kind < 3.5 ? vec3(1.0, 0.17, 0.12) : kind < 4.5 ? vec3(1.0, 0.45, 0.10) : RED * 2.4;
    c = wall * vec3(0.05) + ink * a * (0.7 + 1.5 * h1(vec3(row, floor(seed * 99.0), 3.0)) * far) * dim;
  } else {
    vec2 size = vec2(0.20 + 0.10 * fract(seed * 13.0), 0.30);
    vec2 g = vec2(vF.x / size.x + 60.0, vF.y / size.y); vec2 id = floor(g); vec2 u = fract(g);
    float k = h1(vec3(id, seed * 91.0)); float alive = 0.20 + 0.42 * fract(seed * 5.3);
    vec2 e = smoothstep(vec2(0.10, 0.16), vec2(0.13, 0.18), u) * smoothstep(vec2(0.90, 0.88), vec2(0.87, 0.86), u);
    float pane = e.x * e.y * (abs(u.x - 0.5) < 0.012 ? 0.3 : 1.0) * step(id.y * size.y + size.y, vS.z);
    vec3 warm = mix(vec3(1.0, 0.56, 0.22), vec3(1.0, 0.76, 0.46), h1(vec3(id.yx, seed)));
    vec3 tone = mix(warm, vec3(0.62, 0.80, 1.0), step(0.86, h1(vec3(id, seed + 4.0))));
    tone = mix(tone, RED * 1.5, r);
    float on = step(k, alive + 0.35 * r) * (0.35 + 1.5 * pow(h1(vec3(id, seed + 2.0)), 2.0));
    // A room behind the glass: walls, a ceiling with its lamp, and curtains in some.
    vec3 v = vW - eye; vec3 t = abs(n.x) > 0.5 ? vec3(-v.z * sign(n.x), v.y, abs(v.x)) : vec3(v.x * sign(n.z), v.y, abs(v.z));
    vec3 ray = vec3(t.xy / size, t.z / 0.42); vec3 at = vec3(u, 0.0);
    vec3 wallsAt = (step(0.0, ray) - at) / (ray + 1e-5); float hit = min(wallsAt.x, min(wallsAt.y, wallsAt.z)); vec3 q = at + ray * hit;
    float shade = hit == wallsAt.z ? 0.72 : hit == wallsAt.y ? (ray.y > 0.0 ? 1.25 : 0.35) : 0.52;
    shade += 1.2 * exp(-24.0 * dot(q - vec3(0.5, 0.95, 0.5), q - vec3(0.5, 0.95, 0.5)));
    float veil = step(0.55, h1(vec3(id, seed + 7.0))); shade = mix(shade, 0.8 - 0.25 * abs(sin(u.x * 40.0)), veil);
    c = wall * vec3(0.050, 0.058, 0.095) * (0.55 + 0.45 * n.z);
    c = mix(c, vec3(0.012, 0.016, 0.028), pane);
    // Nobody lives behind the red window but the one we visit. It has a frame.
    if (home.w > 0.0 && n.z > 0.5 && abs(vW.z - home.z) < 0.4) {
      vec2 q = abs(vW.xy - home.xy) - vec2(0.3733, 0.21); float m = max(q.x, q.y);
      vec2 w = abs(vW.xy + (0.5 - u) * size - home.xy) - vec2(0.3733, 0.21) - size * 0.5;
      if (max(w.x, w.y) < 0.0 || m < 0.035) { on = 0.0; pane = 0.0; c = wall * vec3(0.050, 0.058, 0.095) + (m < 0.035 ? vec3(0.028, 0.012, 0.012) : vec3(0.0)); }
    }
    c += tone * on * shade * pane * 1.15;
    // Streets light the walls from below.
    c += wall * mix(vec3(1.0, 0.52, 0.22), RED * 2.0, r) * exp(-vW.y * 1.0) * 0.62;
  }
  if (home.w > 0.0) { vec3 v = vW - home.xyz; c += (wall * 1.3 + 0.01) * RED * exp(-dot(v, v) * 7.0) * home.w * max(n.z, 0.1) * 0.55; }
  c += mix(RED, vec3(1.0, 0.8, 0.7), 0.22) * edge(vW) * 0.95;
  o = vec4(mix(air(c, vW), RED, pure), 1.0);
}`;

const GROUND = /* glsl */ `
precision highp float; in vec3 vW; out vec4 o; uniform float time, size, pitch, mirror; uniform sampler2D shape; ${AIR}
float land(vec2 p) { return texture(shape, p / size / 4.4 + 0.5).r; } // more than 0.5 is on the island
float spot(vec2 p, vec2 r) { p /= r; return exp(-dot(p, p)); }
vec3 street(vec2 p, float along, float n) {
  // One avenue: lamps on both sides, and cars.
  float x = p.x; vec3 c = vec3(0.0);
  if (abs(x) > 1.1) return c;
  float z = mod(p.y, 1.7) - 0.85;
  c += vec3(1.0, 0.55, 0.22) * (spot(vec2(abs(x) - 0.62, z), vec2(0.30, 0.42)) * 0.62 + spot(vec2(abs(x) - 0.62, z), vec2(0.05, 0.05)) * 5.0);
  float side = x > 0.0 ? 1.0 : -1.0; float y = p.y * side - time * (0.034 + 0.012 * n) ; float id = floor(y / 1.15);
  float there = step(0.42, h1(vec3(id, n * 7.0, side + 3.0)));
  vec2 q = vec2(abs(x) - 0.26, (fract(y / 1.15) - 0.5) * 1.15);
  c += vec3(1.0, 0.93, 0.80) * there * (spot(q, vec2(0.075, 0.10)) * 5.5 + spot(q - vec2(0.0, 0.18), vec2(0.13, 0.34)) * 0.5);
  return c;
}
void main() {
  vec2 p = vW.xz; float s = land(p); float on = smoothstep(0.492, 0.508, s); float r = reach(vW);
  float big = pitch * 6.0; vec2 k = floor(p / big + 0.5);
  vec3 c = vec3(0.020, 0.014, 0.012) + vec3(0.16, 0.075, 0.030) * (1.0 - 0.6 * code);
  c += street(vec2(p.x - k.x * big, p.y), 0.0, k.x) + street(vec2(p.y - k.y * big, p.x), 1.0, k.y + 9.0);
  c = mix(c, RED * (0.62 + 0.8 * dot(c, vec3(0.3))), r);
  if (code > 0.5) c = vec3(0.0022, 0.0020, 0.0032);
  // The lens in the middle is all light.
  float d = length(p) / size; float lens = smoothstep(0.375, 0.371, d);
  vec3 white = vec3(0.95, 0.97, 1.0) * (0.55 + 0.35 * smoothstep(0.30, 0.0, d)); white *= 0.9 + 0.1 * smoothstep(0.02, 0.0, abs(fract(d * 16.0) - 0.5) - 0.44);
  c = mix(c, white * (1.0 - 0.992 * code), lens);
  c += edge(vW) * mix(RED, vec3(1.0, 0.8, 0.7), 0.4) * 1.6;
  // Water: what it mirrors has been drawn already, and shows through.
  vec3 v = normalize(eye - vW); float f = 0.04 + 0.96 * pow(1.0 - clamp(v.y, 0.0, 1.0), 4.0);
  vec3 sea = mix(vec3(0.0030, 0.0055, 0.0125), skyAt(vec3(-v.x, v.y, -v.z)), f * 0.8) * (1.0 - 0.7 * code);
  float a = mix(1.0 - mirror * (0.35 + 0.55 * f), 1.0, on);
  c = mix(sea, c, on);
  float g = 1.0 - exp(-distance(eye, vW) * thick);
  c = air(c, vW);
  c = mix(c, mix(NIGHT, mix(RED, vec3(1.0), lens), on), pure);
  o = vec4(c, max(max(a, g), pure));
}`;
const PLAIN = 'out vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';

const BULB = /* glsl */ `
in vec4 bulb; uniform float flip, lamp; uniform vec2 rough; out vec2 q; out vec3 vW; out float k;
void main() { q = position.xy; vec3 p = bulb.xyz; k = bulb.w; vW = p; if (flip < 0.0) { p.xz += rough * p.y; p.y = -p.y - 0.4; }
  vec4 c = viewMatrix * vec4(p, 1.0); c.xy += position.xy * lamp * bulb.w; gl_Position = projectionMatrix * c; }`;
const GLOW = /* glsl */ `precision highp float; in vec2 q; in vec3 vW; in float k; out vec4 o; ${AIR}
void main() { float d = dot(q, q); if (d > 1.0 || pure > 0.98) discard; vec3 c = mix(vec3(1.0, 0.72, 0.42), RED * 1.2, reach(vW)) * 3.2 * (1.0 - 0.8 * code); o = vec4(air(c, vW), 1.0); }`;

const SKY = /* glsl */ `precision highp float; in vec3 vW; out vec4 o; ${AIR}
void main() { vec3 d = normalize(vW - eye); vec3 c = skyAt(d);
  vec3 g = floor(d * 190.0); float s = h1(g); if (s > 0.9975 && d.y > 0.06) { vec3 e = fract(d * 190.0) - 0.5; c += vec3(0.8, 0.88, 1.0) * exp(-dot(e, e) * 26.0) * (s - 0.9975) * 260.0 * (1.0 - code); }
  o = vec4(c, 1.0); }`;

/** How far a place on the ground is inside the island, as a texture: a half is the shore. */
function chart(n = 512) {
  const line = outline(64);
  const d = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const [x, y] = [((i + 0.5) / n - 0.5) * 4.4, -((j + 0.5) / n - 0.5) * 4.4];
    let m = 1e9;
    for (let k = 0; k < line.length; k++) { const [a, b] = [line[k], line[(k + 1) % line.length]]; const [ex, ey] = [b[0] - a[0], b[1] - a[1]]; const u = Math.min(1, Math.max(0, ((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey))); m = Math.min(m, Math.hypot(x - a[0] - ex * u, y - a[1] - ey * u)); }
    d[j * n + i] = 0.5 + (contains(x, y) ? m : -m) * 1.2;
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export class City {
  constructor({ code = null } = {}) {
    const v = (value) => ({ value });
    const all = plots(!!code);
    this.u = { eye: v(new THREE.Vector3()), thick: v(0.0044), day: v(0), red: v(0), redR: v(0), code: v(code ? 1 : 0), dim: v(1), pure: v(0), home: v(new THREE.Vector4(HOME.at.x, HOME.at.y, HOME.at.z, 1)), flip: v(1), rough: v(new THREE.Vector2()), sink: v(0.4), lamp: v(0.075),
      time: v(0), size: v(R), pitch: v(PITCH), mirror: v(0.75), shape: v(chart()), letters: v(code?.letters ?? null), text: v(code?.text ?? null), lines: v(new THREE.Vector2(128, code?.lines ?? 1)) };
    const mat = (vertexShader, fragmentShader, o = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms: this.u, side: THREE.DoubleSide, ...o });
    const block = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', block.attributes.position);
    geo.setAttribute('normal', block.attributes.normal);
    geo.setIndex(block.index);
    geo.setAttribute('lot', new THREE.InstancedBufferAttribute(new Float32Array(all.flatMap(([x, z, w, d]) => [x, z, w, d])), 4));
    geo.setAttribute('tall', new THREE.InstancedBufferAttribute(new Float32Array(all.flatMap(([, , , , y, h, s]) => [y, h, s, 0])), 4));
    geo.instanceCount = all.length;
    this.many = all.length;
    const add = (scene, g, m) => { const k = new THREE.Mesh(g, m); k.frustumCulled = false; scene.add(k); return k; };
    this.town = new THREE.Scene();
    add(this.town, geo, mat(VERT, WALLS));
    // Lamps along the shore and round the lens, and here and there on roofs.
    const lamps = [];
    const shore = outline(150);
    for (let i = 0; i < shore.length; i++) { const [a, b] = [shore[i], shore[(i + 1) % shore.length]]; const long = Math.hypot(b[0] - a[0], b[1] - a[1]) * R; for (let k = 0; k < Math.max(1, Math.round(long / 0.85)); k++) { const u = k / Math.max(1, Math.round(long / 0.85)); lamps.push((a[0] + (b[0] - a[0]) * u) * R * 0.992, 0.22, -(a[1] + (b[1] - a[1]) * u) * R * 0.992, 1); } }
    for (let i = 0; i < 110; i++) { const a = (i / 110) * Math.PI * 2; lamps.push(Math.cos(a) * R * LENS * 1.02, 0.5, Math.sin(a) * R * LENS * 1.02, 1.3); }
    const dot = new THREE.InstancedBufferGeometry();
    dot.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    dot.setIndex([0, 1, 2, 0, 2, 3]);
    dot.setAttribute('bulb', new THREE.InstancedBufferAttribute(new Float32Array(lamps), 4));
    dot.instanceCount = lamps.length / 4;
    if (!code) add(this.town, dot, mat(BULB, GLOW));
    this.land = new THREE.Scene();
    this.ground = add(this.land, new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), mat(PLAIN, GROUND, { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    this.ground.position.y = -0.2;
    this.sky = new THREE.Scene();
    this.dome = add(this.sky, new THREE.SphereGeometry(300, 32, 16), mat(PLAIN, SKY, { depthTest: false, depthWrite: false }));
  }
  /** `cam` has been aimed. */
  draw(s, stage, cam, { time = s.x, red = 0, redR = 0, glow = 1, thick = 0.0044, dim = 1, pure = 0, before = null } = {}) {
    const r = stage.renderer;
    const u = this.u;
    u.eye.value.copy(cam.pos);
    u.time.value = time;
    u.red.value = red;
    u.redR.value = redR;
    u.home.value.w = glow;
    u.thick.value = thick;
    u.dim.value = dim;
    u.pure.value = pure;
    this.dome.position.copy(cam.pos);
    stage.clear(new THREE.Color(0, 0, 0));
    r.setRenderTarget(stage.sample);
    r.render(this.sky, cam.c);
    if (u.code.value < 0.5) {
      u.flip.value = -1;
      u.rough.value.set(s.lens[0] * 0.10, s.lens[1] * 0.16);
      r.render(this.town, cam.c);
      u.flip.value = 1;
      r.clearDepth();
    }
    r.render(this.land, cam.c);
    before?.();
    r.render(this.town, cam.c);
  }
}

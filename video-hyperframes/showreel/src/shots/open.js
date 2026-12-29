// Bars 11 and 12. The drop bursts, and what comes out of it is what the app is made of: its own source code,
// every character a tile. Two words are picked out in it. Then it all runs back together, into the mark.
import * as THREE from 'three';
import { Cam, Pass, lin } from '../engine/stage.js';
import { type, disc, dropShape, shape, settle } from '../engine/flat.js';
import { layout, line, polygons, metrics } from '../engine/type.js';
import { contains, TIP, LENS } from '../engine/mark.js';
import { track, outCubic, outExpo, step, span, mix, clamp, smooth, spring, hash, ring } from '../engine/ease.js';
import { HOME } from './quiet.js';
import { FPS } from '../timing.js';
import source from '../data/source.txt';

const RED = 0xff3b30;
const [CW, CH] = [10.8, 21];
const [COLS, ROWS] = [236, 72];
const FOV = 30;
const FAR = 540 / Math.tan((FOV * Math.PI) / 360);
const inside = (p, l) => { let r = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > p[1]) !== (l[j][1] > p[1]) && p[0] < ((l[j][0] - l[i][0]) * (p[1] - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) r = !r; return r; };

// The two words, as wide as the frame, one on the other.
const WIDE = 1752;
const words = [['OPEN', 0], ['SOURCE', 1]].map(([t, i]) => { const l = layout('black', t, 0.004); const size = WIDE / l.width; return { l, size, cap: metrics('black').cap * size, i }; });
const BETWEEN = 58;
const block = words[0].cap + BETWEEN + words[1].cap;
words[0].y = block / 2 - words[0].cap;
words[1].y = -block / 2;
/** Which word a place on the wall belongs to: 0, 1 or neither (-1). */
function word(x, y) {
  for (const w of words) {
    if (y < w.y - 12 || y > w.y + w.cap + 12) continue;
    const [a, b] = [(x + WIDE / 2) / w.size, (y - w.y) / w.size];
    for (const g of w.l.glyphs) if (a > g.x - 0.02 && a < g.x + g.w + 0.02) for (const { line: l, holes } of polygons('black', g.ch, 10)) if (inside([a - g.x, b], l) && !holes.some((h) => inside([a - g.x, b], h))) return w.i;
  }
  return -1;
}

const BEATS = [[1150, 1], [1159.5, 0.62]]; // the heart at the end: when, and how hard
const SPEED = 52; // how far its rings travel in a frame
const BIG = 176; // the mark's round part, when it has just come together
const MARK = { r: 82 };
export const TITLE = 214;

const VERT = /* glsl */ `
in vec4 a, b; uniform float t; uniform vec2 from; uniform vec3 mark;
out vec2 q; out vec3 wP; flat out float ch, dim; out float white, light;
float sat(float x) { return clamp(x, 0.0, 1.0); }
float sm(float x) { x = sat(x); return x * x * (3.0 - 2.0 * x); }
mat3 turn(vec3 k, float w) { float c = cos(w), s = sin(w), d = 1.0 - c; return mat3(c + k.x * k.x * d, k.y * k.x * d + k.z * s, k.z * k.x * d - k.y * s, k.x * k.y * d - k.z * s, c + k.y * k.y * d, k.z * k.y * d + k.x * s, k.x * k.z * d + k.y * s, k.y * k.z * d - k.x * s, c + k.z * k.z * d); }
void main() {
  vec2 home = a.xy; float rnd = a.w; ch = a.z; dim = b.w;
  float r2 = fract(rnd * 57.31), r3 = fract(rnd * 191.7);
  q = position.xy + 0.5;
  vec3 v = vec3(position.xy * vec2(${CW.toFixed(1)}, ${CH.toFixed(1)}), 0.0);
  vec3 axis = normalize(vec3(rnd, r2, r3) - 0.5);

  // Out of the drop.
  float away = length(home - from);
  float u0 = sat((t - 1000.0 - away * 0.0034 - rnd * 1.6) / 11.0);
  float e0 = 1.0 - pow(1.0 - u0, 3.2);
  vec3 p = vec3(mix(from, home, e0), sin(3.14159 * pow(u0, 0.8)) * (120.0 + 760.0 * r2 * r2) * (1.0 - u0 * u0));
  float size = mix(0.25, 1.0, e0);
  v = turn(axis, (1.0 - e0) * (5.0 + 9.0 * r3)) * v;
  white = b.z == 0.0 ? 1.0 : 0.0;

  // It is still liquid.
  float calm = sm((t - 1004.0) / 14.0);
  float w1 = home.x * 0.0052 + home.y * 0.0021 - t * 0.115, w2 = home.y * 0.0080 - home.x * 0.0017 + t * 0.083;
  p.z += calm * (20.0 * sin(w1) + 13.0 * sin(w2));
  light = calm * (0.20 * cos(w1) + 0.12 * cos(w2));
  // The burst runs on through the tiles.
  float g = (away - (t - 1000.0) * 74.0) / 150.0; float hit = exp(-g * g) * step(1000.0, t);
  g = (length(home - vec2(0.0, -200.0)) - (t - 1025.0) * 66.0) / 130.0; hit += 0.8 * exp(-g * g) * step(1025.0, t);
  p.z += 90.0 * hit * u0; light += 0.6 * hit;

  // The second word turns over, from left to right.
  float f = sat((t - 1025.0 - (home.x / 1920.0 + 0.5) * 7.0 - rnd * 1.8) / 6.0);
  if (b.z == 1.0) { float w = f * f * (3.0 - 2.0 * f) * 3.14159; if (f > 0.5) { white = 1.0; w -= 3.14159; } v = turn(vec3(1.0, 0.0, 0.0), w) * v; p.z += 90.0 * sin(3.14159 * f); }
  if (white > 0.5) p.z += 16.0 * u0;

  // And in again, the edges first and the words last.
  float order = b.z < 0.0 ? 0.55 * (1.0 - sat(away / 1300.0)) + 0.18 * r3 : 0.34 + 0.52 * r2 + 0.14 * sat(1.0 - away / 1000.0);
  float u = sat((t - 1045.0 - order * 19.0) / 24.0);
  float e = u * u * u * (4.0 - 3.0 * u);
  vec2 goal = mark.xy + b.xy * mark.z;
  float th = 2.7 * u * u * (0.55 + 0.45 * r3); float c = cos(th), s = sin(th);
  p.xy = mix(p.xy, goal + mat2(c, s, -s, c) * (p.xy - goal) * (1.0 - e), step(1e-5, u));
  p.z = p.z * (1.0 - e) + sin(3.14159 * u) * (70.0 + 640.0 * r2 * r2);
  size *= mix(1.0, 0.45, e) * (u >= 1.0 ? 0.0 : 1.0);
  v = turn(axis, u * u * (7.0 + 8.0 * r3)) * v;
  white = max(white, sm(u * 3.2));
  light *= 1.0 - sm(u * 2.0);

  wP = p + v * size;
  gl_Position = projectionMatrix * viewMatrix * vec4(wP, 1.0);
}`;
const FRAG = /* glsl */ `
precision highp float; in vec2 q; in vec3 wP; flat in float ch, dim; in float white, light; out vec4 o;
uniform sampler2D atlas; uniform vec3 red, ink;
void main() {
  vec2 cell = vec2(mod(ch, 16.0), floor(ch / 16.0));
  vec2 uv = (cell + clamp(q, 0.02, 0.98)) / vec2(16.0, 8.0);
  float g = textureGrad(atlas, uv, dFdx(q) / vec2(16.0, 8.0), dFdy(q) / vec2(16.0, 8.0)).r;
  vec3 code = mix(ink, vec3(1.0, 0.62, 0.55), clamp(light * 1.1, 0.0, 1.0));
  vec3 tile = mix(vec3(1.0), red, g * 0.86) * (1.0 + 0.10 * min(light, 0.0));
  o = mix(vec4(code, g * dim * (1.0 + 0.5 * light)), vec4(tile, 1.0), white);
}`;

export class OpenShot {
  constructor() {
    this.cam = new Cam({ fov: FOV, near: 60, far: 9000 });
    // ---- Tiles. ----
    const chars = [...new Set(source)].sort();
    this.chars = chars;
    const [A, B] = [[], []];
    let n = 0;
    let k = 0;
    const comment = new Uint8Array(source.length);
    for (let i = 0, on = false; i < source.length; i++) { if (source.startsWith('///', i)) on = true; else if (on && /^(namespace|const|pub|fn|struct|enum|@|\})/.test(source.slice(i, i + 9)) && source[i - 1] === ' ') on = false; comment[i] = on ? 1 : 0; }
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      const at = k++ % source.length;
      const [x, y] = [(i - (COLS - 1) / 2) * CW, ((ROWS - 1) / 2 - j) * CH];
      const w = word(x, y);
      const c = source[at] === ' ' ? '·' : source[at];
      // Somewhere in the mark for it to end up.
      let [u, v] = [0, 0];
      for (let q = 0; q < 40; q++) { u = 2 * hash(n * 3.1 + q * 7.7) - 1; v = -1 + (TIP + 1) * hash(n * 5.3 + q * 3.9); if (contains(u, v)) break; }
      A.push(x, y, chars.indexOf(c === '·' && !chars.includes('·') ? ' ' : c), hash(n + 0.7));
      B.push(u * 0.9, v * 0.9, w, comment[at] ? 0.60 : 1);
      n++;
    }
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.setAttribute('a', new THREE.InstancedBufferAttribute(new Float32Array(A), 4));
    geo.setAttribute('b', new THREE.InstancedBufferAttribute(new Float32Array(B), 4));
    geo.instanceCount = n;
    this.u = { t: { value: 0 }, from: { value: new THREE.Vector2(HOME.x - 960, 540 - HOME.y) }, mark: { value: new THREE.Vector3() }, atlas: { value: null }, red: { value: lin(RED) }, ink: { value: lin(0x9c1710) } };
    this.tiles = new THREE.Mesh(geo, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
    this.tiles.frustumCulled = false;
    this.wall = new THREE.Scene();
    this.wall.add(this.tiles);
    this.back = new Pass(/* glsl */ `uniform vec3 red, was; uniform vec2 c, m; uniform float r, t; uniform vec4 rings;
      // How steep the surface is, going outwards, where a ring of this size and height is passing.
      float slope(float d, float at, float high) { float q = (d - at) / 44.0; return high * exp(-0.32 * q * q) * sin(1.9 * q); }
      void main() { vec2 p = (vUv - 0.5) * vec2(1920.0, 1080.0); float d = length(p - c); float a = atan(p.y - c.y, p.x - c.x);
        float e = r * (1.0 + 0.07 * sin(a * 5.0 + 1.0) + 0.045 * sin(a * 9.0 + t) + 0.03 * sin(a * 14.0 - t));
        vec3 k = red;
        if (rings.y + rings.w > 0.0) {
          vec2 v = p - m; float l = length(v); float g = slope(l, rings.x, rings.y) + slope(l, rings.z, rings.w);
          g *= 0.75 + 0.25 * dot(v / max(l, 1.0), vec2(-0.6, 0.8));
          k = red * (1.0 + min(g, 0.0)) + vec3(1.0, 0.72, 0.68) * max(g, 0.0) * 0.55;
        }
        o = vec4(d < e ? k : was, 1.0); }`, { red: { value: lin(RED) }, was: { value: lin(0x1b1b1d) }, c: { value: this.u.from.value }, m: { value: new THREE.Vector2() }, rings: { value: new THREE.Vector4() }, r: { value: 0 }, t: { value: 0 } });

    // ---- The mark and the name. ----
    const s = this.flat = new THREE.Scene();
    const cap = metrics('bold').cap * TITLE;
    const name = layout('bold', 'BloodCast', -0.022);
    const wide = name.width * TITLE;
    const gap = 62;
    const all = MARK.r * 2 + gap + wide;
    const x0 = -all / 2;
    const base = 34; // the baseline of the name, above the middle
    // The mark stands on the name's baseline.
    this.home = { x: x0 + MARK.r, y: base + MARK.r - 4 };
    this.letters = name.glyphs.map((g, i) => { const m = type('bold', g.ch, TITLE, 0xffffff, { n: 18, align: 0.5 }); m.home = [x0 + MARK.r * 2 + gap + (g.x + g.w / 2) * TITLE, base]; s.add(m); return m; });
    this.mark = dropShape(1, 0xffffff);
    this.hole = disc(1, { fill: RED });
    s.add(this.mark, this.hole);
    const row = (face, text, size, y, track_) => { const l = layout(face, text, track_); return l.glyphs.filter((g) => g.ch !== ' ').map((g, i) => { const m = type(face, g.ch, size, 0xffffff, { n: 10, align: 0.5 }); m.home = [(g.x + g.w / 2 - l.width / 2) * size, y]; m.i = i; s.add(m); return m; }); };
    this.line = row('semi', 'Open source. MIT license.', 66, -120, -0.014);
    this.url = row('mono', 'github.com/manish-raana/blood-cast', 52, -244, 0);
    this.caret = shape(new THREE.PlaneGeometry(27, 60), 0xffffff);
    s.add(this.caret);
  }

  /** Every character there is, large and once. */
  atlas(stage) {
    const [w, h] = [96, Math.round((96 * CH) / CW)];
    const t = new THREE.WebGLRenderTarget(w * 16, h * 8, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false, samples: 4, colorSpace: THREE.NoColorSpace });
    t.texture.anisotropy = 8;
    const scene = new THREE.Scene();
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, depthTest: false });
    const size = w / 0.6;
    this.chars.forEach((c, i) => { if (c === ' ') return; const m = new THREE.Mesh(line('monob', c, { size, n: 10 }), mat); m.position.set((i % 16) * w, Math.floor(i / 16) * h + h * 0.29, 0); m.frustumCulled = false; scene.add(m); });
    const cam = new THREE.OrthographicCamera(0, w * 16, h * 8, 0, -1, 1);
    stage.renderer.setRenderTarget(t);
    stage.renderer.setClearColor(0x000000, 1);
    stage.renderer.clear();
    stage.renderer.render(scene, cam);
    this.u.atlas.value = t.texture;
  }

  draw(s, stage) {
    const x = s.x;
    const r = stage.renderer;
    if (!this.u.atlas.value) this.atlas(stage);
    const c = this.cam;
    const kick = ring((x - 1000) / FPS, 7, 9) + 0.7 * ring((x - 1025) / FPS, 7, 10);
    const still = 1 - step(x, 1058, 1086);
    const yaw = still * track(x, [[1000, 0], [1013, -0.17, smooth], [1027, -0.05, smooth], [1060, 0.20, smooth]]);
    const el = still * track(x, [[1000, 0], [1012, 0.10, smooth], [1027, 0.02, smooth], [1060, -0.09, smooth]]);
    const away = FAR * (1 + still * (track(x, [[1000, -0.30], [1016, -0.02, outCubic], [1045, 0.03, smooth], [1060, 0.16, smooth]]) - 0.05 * kick));
    // Once the name is there, it comes a little closer.
    const d = away * (1 - 0.00022 * Math.max(0, x - 1100));
    c.look.set(0, 0, 0);
    c.pos.set(Math.sin(yaw) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(yaw) * Math.cos(el) * d);
    c.roll = still * (track(x, [[1000, 0], [1012, 0.05, smooth], [1026, -0.02, smooth], [1060, 0.05, smooth]]) + 0.012 * kick);
    c.focus = d;
    c.lens = 24 * still;
    c.aim(s, stage);

    const b = this.back.u;
    b.r.value = 40 + 1500 * outExpo(clamp((x - 1000) / 9)) ** 1.6;
    b.t.value = x * 0.4;
    b.m.value.set(this.home.x, this.home.y).multiplyScalar(FAR / d);
    b.rings.value.set(0, 0, 0, 0);
    BEATS.forEach(([at, high], i) => { const u = x - at; if (u > 0) b.rings.value.setComponent(i * 2, MARK.r + u * SPEED).setComponent(i * 2 + 1, 0.30 * high * clamp(u / 3) * Math.exp(-u / 26)); });
    this.back.draw(r, stage.sample);
    r.setRenderTarget(stage.sample);

    // The mark fills up as the tiles reach it.
    const full = smooth(span(x, 1058, 1087));
    const low = -((TIP - 1) / 2) * BIG;
    const big = BIG * (0.22 + 0.78 * full) * (1 + 0.02 * Math.sin(x * 1.7) * (1 - step(x, 1080, 1088)));
    this.u.t.value = x;
    this.u.mark.value.set(0, low * (big / BIG), big);
    const off = Math.max(0, x - 1090);
    if (x < 1091) r.render(this.wall, c.c);
    if (x < 1052) return;

    // ---- The mark lands, looks, and lets the name out. ----
    const go = spring((x - 1094) / FPS, 2.7, 0.66);
    const squash = x > 1088 ? 0.13 * Math.exp(-(x - 1088) / 4) * Math.cos((x - 1088) * 0.62) : 0;
    const grow = clamp((x - 1052) / 9);
    const beat = (at) => { const u = x - at; return u < 0 ? 0 : (1 - Math.exp(-u / 0.8)) * Math.exp(-u / 5.0); };
    const heart = beat(1150) + 0.6 * beat(1159.5);
    const mr = mix(big * outCubic(grow), MARK.r, go) * (1 + 0.09 * heart);
    const [mx, my] = [mix(0, this.home.x, go), mix(low * (big / BIG), this.home.y, go)];
    // Each beat sends a ring through the red, and what it passes bobs up.
    const bob = (m, high) => {
      const d = Math.hypot(m.home[0] - this.home.x, m.home[1] - this.home.y);
      let up = 0;
      for (const [at, hard] of BEATS) { const u = (x - at - (d - MARK.r) / SPEED) / 3.2; if (u > 0) up += hard * u * Math.exp(1 - u - d / 2600); }
      m.position.y += high * up;
      return up;
    };
    this.mark.position.set(mx, my, 0);
    this.mark.scale.set(mr * (1 + squash), mr * (1 - squash), 1);
    this.mark.renderOrder = 900;
    this.hole.renderOrder = 901;
    const eye = spring((x - 1088) / FPS, 5.2, 0.38) * (1 + 0.16 * heart);
    this.hole.position.copy(this.mark.position);
    this.hole.scale.set(mr * LENS * eye * (1 + squash), mr * LENS * eye * (1 - squash), 1);
    this.hole.visible = x > 1088;
    const n = this.letters.length;
    this.letters.forEach((m, i) => {
      const u = (x - 1094.5 - (n - 1 - i) * 1.05) / FPS;
      const e = spring(u, 3.1, 0.68);
      m.visible = u > 0;
      m.position.set(mix(mx, m.home[0], e), mix(my - 0.2 * mr, m.home[1], clamp(e * 1.25)), 0);
      m.scale.setScalar(clamp(mix(0.15, 1, e * 1.1), 0, 1.0) * (1 + 0.03 * bob(m, 17)));
    });
    this.line.forEach((m) => {
      const u = (x - 1108 - m.i * 0.42) / FPS;
      const e = spring(u, 3.6, 0.62);
      m.position.set(m.home[0], m.home[1] - 46 * (1 - e), 0);
      bob(m, 11);
      m.fade(clamp(u * 20));
    });
    const typed = (x - 1116) / 0.62;
    this.url.forEach((m) => { m.position.set(m.home[0], m.home[1], 0); bob(m, 9); m.visible = typed > m.i + 1; });
    const last = clamp(Math.floor(typed), 0, this.url.length);
    const cw = 52 * 0.6;
    this.caret.home = [this.url[0].home[0] + last * cw + 2, -244 + 18];
    this.caret.position.set(...this.caret.home, 0);
    bob(this.caret, 9);
    // It goes on blinking, on the beat: your turn.
    this.caret.fade(x > 1112 && !(x >= 1150 && x < 1175) ? 1 : 0);
    settle(this.flat);
    r.render(this.flat, c.c);
  }
}

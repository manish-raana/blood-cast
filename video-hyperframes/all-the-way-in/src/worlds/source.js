// Beats 74 to 95. The city again, and what it is made of: every line of the app. Its letters come off the walls and say what it is,
// the word "open" opens, and behind it stands the file that has been moving this film's camera. And then, one line of it.
import * as THREE from 'three';
import { Cam, lin } from '../engine/stage.js';
import { box, disc, settle, type } from '../engine/flat.js';
import { layout, line, metrics, polygons } from '../engine/type.js';
import { clamp, glide, hash, inCubic, inOutCubic, mix, outCubic, smooth, smoother, span, spring, step, track } from '../engine/ease.js';
import { Hand, pressed, vec } from '../hand.js';
import { brand } from '../brand.js';
import { FPS, HIT, S, W, H } from '../timing.js';
import { City, TOWER } from './city.js';
import { NEXT as FROM } from './strip.js';
import { away } from '../away.js';
import { allLines, file, letterSheet, printed } from '../ui/code.js';

const FOV = 40;
const HALF = Math.tan((FOV * Math.PI) / 360);
/** The type on the tower: its size, a column, and from line to line. */
const EM = 0.05;
const COL = EM * 0.6;
const LINE = 0.079;
const LEFT = -TOWER.w / 2 + 0.30;
const TOP = 24.6;
const FRONT = TOWER.z + 0.004;
/** Where column c of line n is, both from 1. */
export const place = (n, c) => [LEFT + (c - 1) * COL, TOP - (n - 1) * LINE + EM * 0.26];
export const LAST = 200;
/** Where the pointer rests on the way out. */
export const REST = [W / 2 + 6, H / 2 + 10];

// The words, and their letters' letters.
const BIG = 1.46 / metrics('black').cap;
const SAY = [['It’s open', 2.62], ['source.', 0.42]];
const OPEN = 4; // the o of open
const CELL = [0.052, 0.092];

function cloud(code) {
  const from = []; const to = []; const info = []; const more = [];
  let k = 0; let opened = null;
  const glyphs = [];
  for (const [text, y] of SAY) {
    const l = layout('black', text, -0.028);
    for (const g of l.glyphs) {
      if (g.ch === ' ') continue;
      const x0 = (g.x - l.width / 2) * BIG;
      const shapes = polygons('black', g.ch, 8).map((p) => [p.line, ...p.holes].map((r) => r.map(([a, b]) => [x0 + a * BIG, y + b * BIG])));
      const all = shapes.flatMap((p) => p[0]);
      const box = [Math.min(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1]))];
      const mid = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
      if (k === OPEN) opened = mid;
      glyphs.push({ ch: g.ch, x: x0, y, mid, k });
      const within = (x, z) => shapes.some((rings) => { let r = false; for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if ((ring[i][1] > z) !== (ring[j][1] > z) && x < ((ring[j][0] - ring[i][0]) * (z - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) r = !r; return r; });
      for (let b = box[1] + CELL[1] / 2; b < box[3]; b += CELL[1]) for (let a = box[0] + CELL[0] / 2; a < box[2]; a += CELL[0]) {
        if (!within(a, b)) continue;
        for (const deep of [0, 1]) {
          const n = to.length / 3;
          const r = (i) => hash(n * 1.37 + i * 17.7);
          to.push(a, b, -0.02 - deep * 0.16 + 0.05 * r(1));
          // Off a wall of the avenue, the first ones from the far end.
          const u = clamp((k + 1.6 * (r(2) - 0.3)) / 15);
          if (r(3) < 0.66) from.push((r(4) < 0.5 ? -1 : 1) * 1.22, 0.2 + 3.4 * r(5) ** 1.3, mix(33.5, 13, u));
          else { const w = (r(4) - 0.5) * 2 * 1.9; from.push(12.95 * Math.sin(w), 0.2 + 4.5 * r(5), 12.95 * Math.cos(w)); }
          const c = code[Math.floor(r(6) * code.length)] ?? 59;
          info.push(c, k, r(7), r(8));
          more.push(2250 + u * 42 + 14 * r(9), 36 + 12 * r(10), mid[0], mid[1]);
        }
      }
      k++;
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, list, size] of [['a', from, 3], ['b', to, 3], ['info', info, 4], ['more', more, 4]]) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(list), size));
  g.instanceCount = to.length / 3;
  return { g, opened, glyphs };
}

const SWARM = /* glsl */ `
in vec3 a, b; in vec4 info, more; uniform float x, open, flip, burst; out vec2 vU; out float vK; flat out float vC, vR;
void main() {
  float t = clamp((x - more.x) / more.y, 0.0, 1.0); float e = t * t * (3.0 - 2.0 * t);
  // Down the middle of the avenue, and then up into the words.
  vec3 m = vec3((info.z - 0.5) * 0.9, 1.1 + 2.2 * info.w, mix(a.z, b.z, 0.42)); vec3 n = vec3(b.x * 0.42 + (info.w - 0.5) * 2.0, b.y + 0.7 * sin(info.z * 9.0), mix(a.z, b.z, 0.80));
  vec3 p = mix(mix(mix(a, m, e), mix(m, n, e), e), mix(mix(m, n, e), mix(n, b, e), e), e);
  float turn = (1.0 - e) * (info.z - 0.5) * 9.0 * min(1.0, t * 8.0);
  // The o lets us through.
  if (abs(info.y - ${OPEN}.0) < 0.5) { vec2 d = p.xy - more.zw; p.xy = more.zw + d * (1.0 + open * (1.7 + 0.9 * info.z)); p.z += open * (info.w - 0.3) * 1.6; turn += open * (info.z - 0.5) * 5.0; }
  p.xy += (p.xy - more.zw * 0.0) * 0.0; p.z += burst * (info.z - 0.2) * 3.0; p.y += burst * (info.w - 0.4) * 1.5;
  vec2 q = position.xy * vec2(${(CELL[0] * 1.18).toFixed(4)}, ${(CELL[1] * 1.12).toFixed(4)}) * mix(1.25, 1.0, e);
  float s = sin(turn), c = cos(turn); vec3 off = vec3(q.x * c, q.y, q.x * s); if (abs(a.x) < 1.3 && t <= 0.0) off = vec3(0.0, q.y, -q.x * sign(a.x));
  p += off; if (flip < 0.0) p.y = -p.y - 0.4;
  vU = position.xy + 0.5; vC = info.x; vR = info.w; vK = e;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const INK = /* glsl */ `
precision highp float; precision highp int; in vec2 vU; in float vK; flat in float vC, vR; out vec4 o; uniform sampler2D letters; uniform float flip, seed, bright; uniform vec3 red;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 g = vec2(mod(vC, 16.0), 5.0 - floor(vC / 16.0));
  float a = texture(letters, (g + vU) / vec2(16.0, 6.0)).r;
  if (a <= h(gl_FragCoord.xy * 0.37 + seed * 91.7)) discard;
  vec3 c = mix(vec3(1.0, 0.93, 0.86), red * 1.5, step(0.93, vR) * (1.0 - vK)) * (0.75 + 0.6 * fract(vR * 7.3)) * bright;
  o = vec4(c * (flip < 0.0 ? 0.16 : 1.0), 1.0);
}`;

export class Source {
  constructor() {
    this.cam = new Cam({ fov: FOV, near: 0.03, far: 900 });
    this.back_ = away('source');
    this.probe = new Cam({ fov: FOV, near: 0.02, far: 100 });
    this.hand = new Hand();
    const t = file('motion/director.blood');
    const letters = [...t.join('').replace(/\s/g, '')].map((c) => c.charCodeAt(0) - 32).filter((c) => c > 0 && c < 95);
    const { g, opened, glyphs } = cloud(letters);
    this.o = vec(opened[0], opened[1], 0);
    const v = (value) => ({ value });
    this.swarm = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader: SWARM, fragmentShader: INK, uniforms: { x: v(0), open: v(0), burst: v(0), flip: v(1), seed: v(0), bright: v(1), letters: v(null), red: v(lin(brand.main)) } }));
    this.swarm.frustumCulled = false;
    this.air = new THREE.Scene();
    this.air.add(this.swarm);
    this.flat = new THREE.Scene();
    // A little light behind the letters, so that they are words from far away as well.
    this.back = glyphs.map((k) => { const m = type('black', k.ch, BIG, 0xd8cfc6, { depth: true, n: 12 }); m.position.set(k.x, k.y, -0.2); m.k = k; this.flat.add(m); return m; });
    // The tower's front.
    this.tower = new THREE.Scene();
    const face = new THREE.Mesh(new THREE.PlaneGeometry(TOWER.w, TOWER.h), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.0030, 0.0028, 0.0036) }));
    face.position.set(0, TOWER.h / 2, TOWER.z + 0.002);
    this.code = printed(t, EM, LINE, { cols: 114, fine: (j) => j < 9 || (j > 188 && j < 212) });
    this.code.position.set(LEFT, TOP, FRONT);
    const count = [];
    for (let i = 1; i <= t.length; i++) count.push(String(i).padStart(3, ' '));
    this.count = printed(count, EM, LINE, { fine: (j) => j > 188 && j < 212, one: 0x8e8c97 });
    this.count.position.set(LEFT - 0.17, TOP, FRONT);
    this.tower.add(face, this.code, this.count);
    // What lights up in it: [line, column, words, from].
    this.hot = [[3, 45, 'It goes in', 2430], [3, 83, 'stays', 2460], [4, 25, 'follows them', 2490], [4, 58, 'goes back out', 2520], [5, 32, '*not*', 2565]].map(([n, c, words, at]) => {
      const m = type('mono', words, EM, brand.main, { depth: true, n: 8 });
      m.u.fill.value.set(...lin(brand.main).multiplyScalar(1.35).toArray(), 1);
      m.position.set(LEFT + (c - 1) * COL, TOP - (n - 1) * LINE, FRONT + 0.0006);
      m.at = at; m.n = n; m.c = c; m.long = words.length;
      this.flat.add(m);
      return m;
    });
    // Its name, and the line that counts.
    this.name = type('monob', 'motion/director.blood', EM * 1.25, 0xffffff, { depth: true, n: 8 });
    this.name.position.set(LEFT, TOP + 0.150, FRONT);
    this.flat.add(this.name);
    const [lx, ly] = [LEFT, TOP - (LAST - 1) * LINE];
    const cols = (a) => lx + (a - 1) * COL;
    const flat = (m, x, y, z = 0.0008) => { m.position.set(x, y, FRONT + z); this.flat.add(m); return m; };
    // `d.time - d.active` is what grows, `stay` what it has to reach.
    this.rail = flat(box(17 * COL, 0.0034, { fill: 0xffffff, a: 0.16, depth: true }), cols(12) + 8.5 * COL, ly - 0.0195);
    this.bar = flat(box(1, 0.0052, { fill: brand.main, depth: true }), 0, ly - 0.0195, 0.0010);
    this.tip = flat(disc(0.0062, { fill: brand.main, depth: true }), 0, ly - 0.0195, 0.0012);
    this.digits = [0, 1, 2, 3].map((k) => Array.from(k === 1 ? '.' : '0123456789').map((ch) => { const m = flat(type('monob', ch, EM * 1.0, brand.main, { depth: true, n: 8 }), cols(12) + k * EM * 0.6, ly - 0.0720); m.u.fill.value.set(...lin(brand.main).multiplyScalar(1.25).toArray(), 1); return m; }));
    this.goal = flat(type('monob', '2.50', EM * 1.0, 0xf5f5f7, { depth: true, n: 8 }), cols(33), ly - 0.0720);
    this.out = flat(type('mono', 'go_out(mut d, c)', EM, brand.main, { depth: true, n: 8 }), cols(40), ly, 0.0006);
    // The way: [frame, position, what it looks at].
    const o = this.o;
    const at = (n, c, wide) => { const [x, y] = place(n, c); const d = (wide * COL) / (2 * HALF * (W / H)); return [[x, y, FRONT + d], [x, y, FRONT]]; };
    this.top = at;
    const way = [
      [2212, [-8.4, 9.4, 53.0], [0.5, 4.6, 20]],
      [2248, [-3.4, 5.6, 42.0], [0.3, 3.0, 18]],
      [2276, [-0.1, 2.0, 32.0], [0, 1.9, 14]],
      [2306, [0.0, 1.55, 21.5], [0, 2.0, 4]],
      [2334, [0.0, 1.9, 13.6], [0, 2.1, 0]],
      [2366, [o.x * 0.42, 2.25, 9.6], [o.x * 0.36, 2.2, 0]],
      [2386, [o.x * 0.86, 2.85, 6.4], [o.x * 0.86, 2.9, 0]],
      [2400, [o.x, o.y, 1.5], [o.x * 0.9, o.y + 0.3, -3]],
      [2410, [o.x * 0.70, 6.2, -2.3], [0, 11.0, TOWER.z]],
      [2420, [0.1, 17.5, -3.3], [0, 20.0, TOWER.z]],
    ];
    this.way = [0, 1, 2].map((k) => glide(way.map((p) => [p[0], p[1][k]])));
    this.see = [0, 1, 2].map((k) => glide(way.map((p) => [p[0], p[2][k]])));
    this.end = way.at(-1);
  }
  /** Where it is while it reads: [column, line, how many columns wide]. */
  read(x) {
    const go = (keys) => track(x, keys);
    const col = go([[2430, 56], [2446, 70, smooth], [2487, 70], [2516, 48, inOutCubic], [2546, 50.2, inOutCubic], [2608, 50.2, smooth], [2668, 35, inOutCubic], [2702, 35], [2850, 33.6, smooth]]);
    const wide = go([[2430, 84], [2446, 57, outCubic], [2516, 57], [2546, 116, inOutCubic], [2612, 112, smooth], [2640, 92, smooth], [2690, 58, smooth], [2702, 58], [2850, 51, (u) => u ** 1.5]]);
    const ln = go([[2430, 4.0], [2446, 3.7, smooth], [2546, 4.4, inOutCubic], [2612, 4.3, smooth]]);
    const fall = inOutCubic(span(x, 2612, 2662));
    const land = x > 2656 ? 1.6 * Math.exp(-(x - 2656) / 7) * Math.sin((x - 2656) * 0.33) : 0;
    return [col, mix(ln, LAST, fall) + land * fall, wide];
  }
  aim(x) {
    const c = this.cam;
    if (x > HIT.out) {
      // Straight back out: past the words, down the avenue, and up over the roofs.
      const [col, , wide] = this.read(2849);
      const [a, b] = this.top(LAST, col, wide);
      const d = (a[2] - b[2]) * Math.exp(this.back_(x));
      const far = smooth(span(d, 26, 62));
      const up = smooth(span(d, 6, 40));
      c.pos.set(mix(b[0], 0, smooth(span(d, 2, 12))) - 6.5 * far, b[1] + 1.4 * up + 6.0 * far, b[2] + d);
      c.look.set(mix(b[0], 0, smooth(span(d, 2, 12))), mix(b[1], 6.6, up), b[2]);
      c.roll = 0.05 * Math.sin(Math.PI * span(x, HIT.out, S.outFilm));
      c.lens = 0; c.focus = 10; c.near = Math.min(0.5, d * 0.05);
      return c;
    }
    c.roll = 0; c.lens = 0; c.focus = 10;
    const u = smoother(span(x, 2404, 2432));
    const p = this.way.map((f) => f(Math.min(x, 2420)));
    const q = this.see.map((f) => f(Math.min(x, 2420)));
    const [col, ln, wide] = this.read(Math.max(2430, x));
    const [a, b] = this.top(ln, col, wide);
    c.pos.set(...p.map((k, i) => mix(k, a[i], u)));
    c.look.set(...q.map((k, i) => mix(k, b[i], u)));
    c.roll = 0.10 * Math.sin(Math.PI * span(x, 2232, 2290)) - 0.16 * Math.sin(Math.PI * span(x, 2396, 2430));
    c.near = x > 2412 ? 0.02 : 0.05;
    return c;
  }
  draw(s, stage) {
    const x = s.x;
    if (!this.city) {
      this.letters = letterSheet(stage);
      this.city = new City({ code: { letters: this.letters, ...allLines() } });
      this.city.u.home.value.set(0, 9, TOWER.z, 0);
    }
    const r = stage.renderer;
    const c = this.aim(x);
    const at = c.aim(s, stage);
    const u = this.swarm.material.uniforms;
    // On the way out everything is as it was, and all of it is lit.
    const out = x > HIT.out;
    const f = x - HIT.out;
    const open = out ? 0 : inOutCubic(span(x, 2378, 2402));
    u.x.value = x;
    u.open.value = open;
    u.burst.value = 0;
    u.letters.value = this.letters;
    u.seed.value = s.i + 0.5;
    u.bright.value = 1;
    const there = (x > 2236 && x < 2412) || f > 6;
    const behind = x < 2400;
    this.city.draw(s, stage, c, { glow: 0, thick: 0.010, dim: out ? 1.15 : mix(1, 0.55, step(x, 2330, 2360)) * mix(1, 0.6, step(x, 2425, 2435)), red: out ? 0.55 : 0, redR: out ? 1.4 * f ** 1.12 : 0, before: () => { if (there) { u.flip.value = -1; r.clearDepth(); r.render(this.air, at); r.clearDepth(); r.setRenderTarget(stage.sample); } } });
    // The tower waits in the dark until we are through.
    this.code.u.seen.value = behind ? mix(0.30, 1, step(x, 2384, 2400)) : 1;
    this.count.u.seen.value = 0.5 * this.code.u.seen.value;
    const only = step(x, 2676, 2700);
    // First the words that say what it does, and then the line that does it. The longer we wait, the darker it gets.
    const told = step(x, 2424, 2440) * (1 - step(x, 2610, 2630));
    const wait = span(x, HIT.line, HIT.out);
    if (out) this.code.u.only.value.set(LAST - 1, LAST - 1, mix(0.10, 1.25, step(f, 0, 7)));
    else this.code.u.only.value.set(...(x < 2640 ? [2, 4, mix(1, 0.30, told)] : [LAST - 1, LAST - 1, mix(1, 0.24 - 0.14 * wait, only)]));
    this.count.u.only.value.set(LAST - 1, LAST - 1, out ? 1 : mix(1, 0.4, only));
    r.render(this.tower, at);
    if (there) { u.flip.value = 1; r.render(this.air, at); }
    for (const m of this.back) {
      const on = step(x, 2292 + m.k.k * 3, 2318 + m.k.k * 3) * 0.55;
      m.visible = there && on > 0;
      const g = m.k.k === OPEN ? 1 + open * 2.1 : 1;
      m.fade(on * (m.k.k === OPEN ? 1 - clamp(open * 3) : 1));
      m.scale.setScalar(g);
      m.position.set(m.k.mid[0] + (m.k.x - m.k.mid[0]) * g, m.k.mid[1] + (m.k.y - m.k.mid[1]) * g, -0.2);
    }
    for (const m of this.hot) { const e = step(x, m.at - 2, m.at + 3) * (1 - step(x, 2640, 2660)); m.visible = e > 0; m.fade(e); }
    this.wait(x);
    settle(this.flat);
    r.render(this.flat, at);
    // The pointer leads.
    const [px, py] = this.point(x, stage, s);
    // It rests. All the way out it stays where it is, in the middle of everything.
    const still = out ? smoother(span(x, HIT.out, HIT.out + 30)) : 0;
    this.hand.draw(s, stage, mix(px, REST[0], still), mix(py, REST[1], still), { press: pressed(x, [2430, HIT.line]), rings: [[x - 2430, px, py, brand.main, 130], [x - HIT.line, px, py, brand.main, 150]] });
  }
  /** Two and a half seconds in which a number runs, and we come a little closer. */
  wait(x) {
    this.name.visible = x > 2400 && x < HIT.out + 12;
    const on = step(x, HIT.line - 1, HIT.line + 4);
    const all = [this.rail, this.bar, this.tip, this.goal, ...this.digits.flat()];
    const gone = 1 - step(x, HIT.out + 5, HIT.out + 12);
    for (const m of all) m.fade(on * gone);
    this.out.fade(x >= HIT.out - 0.5 ? gone : 0);
    if (!on || !gone) return;
    const t = clamp((x - HIT.line) / FPS, 0, 2.5);
    const u = t / 2.5;
    const long = Math.max(1e-4, 17 * COL * u);
    // Every half second can be seen as well as heard.
    const tick = Math.exp(-(((x - HIT.line) % 30) / 6));
    this.bar.scale.set(long, 1 + 1.3 * tick, 1);
    this.tip.position.x = LEFT + 11 * COL + long;
    this.tip.scale.setScalar(0.8 + 1.1 * tick);
    this.bar.position.x = LEFT + 11 * COL + long / 2;
    // Whole frames: a number is not blurred, it changes.
    const n = Math.floor(Math.min(2.5, (Math.floor(x + 1e-4) - HIT.line) / FPS) * 100 + 1e-6);
    const show = [Math.floor(n / 100), 0, Math.floor(n / 10) % 10, n % 10];
    this.digits.forEach((row, k) => row.forEach((m, d) => m.fade(k === 1 || d === show[k] ? on * gone : 0)));
    this.goal.fade(on * 0.9 * gone);
  }
  /** Where the pointer is, in pixels. */
  point(x, stage, s) {
    let c = this.cam;
    // On the way out it doesn't follow the line, it stays where the line was.
    if (x > HIT.out) { x = HIT.out; c = this.probe; const [col, ln, wide] = this.read(x); const [a, b] = this.top(ln, col, wide); c.pos.set(...a); c.look.set(...b); c.aim(s, stage); }
    const on = (n, col, dx = 0, dy = 0) => { const [a, b] = place(n, col); const p = c.spot(vec(a, b, FRONT), stage); return [p[0] + dx, p[1] + dy]; };
    const keys = [[2220, FROM], [2262, [W / 2 + 10, H / 2 + 20]], [2330, [W / 2 + 120, H / 2 + 150]], [2374, c.spot(this.o, stage)], [2400, [W / 2, H / 2]], [2426, on(3, 52, 0, 26)], [2452, on(3, 52, 0, 26)], [2458, on(3, 87, 0, 26)], [2484, on(3, 87, 0, 26)], [2490, on(4, 29, 0, 26)], [2512, on(4, 36, 0, 26)], [2519, on(4, 64, 0, 26)], [2550, on(4, 70, 0, 30)], [2564, on(5, 36, 0, 26)], [2612, on(5, 40, 0, 30)], [2622, [W / 2 + 150, H / 2 + 40]], [2660, [W / 2 + 230, H / 2 + 90]], [2690, on(LAST, 26.6, 0, 16)], [2850, on(LAST, 26.6, 0, 16)]];
    let p = keys[0][1];
    for (let i = 1; i < keys.length; i++) { const [a, b] = [keys[i - 1], keys[i]]; if (x >= a[0]) { const e = smooth(span(x, a[0], b[0])); p = [mix(a[1][0], b[1][0], e), mix(a[1][1], b[1][1], e)]; } }
    return p;
  }
}

// Beats 54 to 66. A drop of glass in a white studio. One beam goes in and fills it until it is the mark, and four come out of its
// dot. One of them breaks. The others don't notice, and it comes back by itself.
import * as THREE from 'three';
import { Cam, Pass } from '../engine/stage.js';
import { LAMP, NOISE, RAY, setRay } from '../engine/glsl.js';
import { Panel, settle } from '../engine/flat.js';
import { Picture } from '../kit/picture.js';
import { rise, row } from '../kit/words.js';
import { clamp, hash, inCubic, inOutCubic, mix, outCubic, smooth, span, spring, step, track } from '../engine/ease.js';
import { DROP, LENS, profile } from '../drop.js';
import { Hand, pressed, vec } from '../hand.js';
import { brand } from '../brand.js';
import { APP } from '../ui/drums.js';
import { View, stream } from './mac.js';
import { NEXT as FROM } from './theatre.js';
import { leaving } from '../away.js';
import { REST } from './source.js';
import { FPS, HIT, S, W, H } from '../timing.js';

const FOV = 30;
const FAR = 11;
/** Pixels to a unit, in the plane the drop is in. */
const PX = H / (2 * FAR * Math.tan((FOV * Math.PI) / 360));
const MID = 500;
const CY = (MID - H / 2) / PX;
const CARD = { w: 452, h: 254 };
const NAMES = ['X', 'YouTube', 'Twitch', 'Custom RTMP'];
const PLACES = [[322, 236], [1598, 236], [322, 640], [1598, 640]];
const BROKEN = 3;

const FRAG = /* glsl */ `${RAY}${NOISE}${LAMP}${DROP}
uniform float ior, fill, open, time, seed, lit; uniform vec3 to[5]; uniform vec2 reach[5]; uniform float power[5]; uniform sampler2D next, round; uniform float wide; uniform vec4 crop;
const vec3 RED = vec3(1.0, 0.0437, 0.0296);
const float PEARL = ${LENS.toFixed(4)};
const float FLOOR = -1.52;
// How much beam there is along a piece of a line of sight: its core, and the glow round it.
vec2 beams(vec3 ro, vec3 rd, float far) {
  vec2 k = vec2(0.0);
  for (int i = 0; i < 5; i++) {
    if (power[i] <= 0.0) continue;
    vec3 a = to[i] * reach[i].x, u = to[i] * reach[i].y - a; float L = length(u); if (L < 1e-3) continue; u /= L;
    vec3 w = ro - a; float B = dot(rd, u), t = clamp((B * dot(u, w) - dot(rd, w)) / max(1.0 - B * B, 1e-4), 0.0, far);
    float s = clamp(dot(w + rd * t, u), 0.0, L); t = clamp(dot(a + u * s - ro, rd), 0.0, far);
    float d = distance(ro + rd * t, a + u * s);
    // What is sent goes along it in beats.
    float at = length(to[i]) * reach[i].x + s; float go = i == 0 ? 1.0 : -1.0; float pulse = pow(0.5 + 0.5 * cos(6.2832 * (at * 0.55 + go * time * 2.0)), 8.0);
    float r = 0.024 + 0.026 * pulse;
    k += power[i] * vec2(smoothstep(r * 1.2, r * 0.8, d), (0.35 + 0.5 * pulse) * exp(-d * d / 0.010));
  }
  return min(k, 1.0);
}
vec3 laser(vec3 c, vec2 k) { return mix(c * mix(vec3(1.0), vec3(1.0, 0.52, 0.48), k.y), RED * 1.08, k.x); }
// The room: white, with black cards just out of the picture, which is how glass gets its edges.
vec3 env(vec3 d) {
  vec3 c = mix(vec3(0.80, 0.815, 0.84), vec3(1.0), smoothstep(-0.7, 0.5, d.y));
  c *= 1.0 - 0.93 * smoothstep(0.66, 0.90, abs(d.x)) * smoothstep(1.02, 0.80, abs(d.y)) - 0.55 * smoothstep(0.80, 0.98, abs(d.y));
  if (d.z > 0.0) { c *= 0.40; c += 3.0 * lamp(d, normalize(vec3(0.80, 0.10, 0.45)), normalize(vec3(-0.49, 0.0, 0.87)), vec2(0.05, 0.42), 0.02); }
  c += 8.0 * lamp(d, normalize(vec3(-0.78, 0.60, 0.06)), normalize(vec3(0.60, 0.78, 0.0)), vec2(0.15, 0.34), 0.02);
  return c;
}
vec3 normal(vec3 p) { vec2 e = vec2(0.0025, 0.0); return normalize(vec3(drop(p + e.xyy) - drop(p - e.xyy), drop(p + e.yxy) - drop(p - e.yxy), drop(p + e.yyx) - drop(p - e.yyx))); }
float full(vec3 p) { float edge = mix(2.45, -1.25, fill) + 0.05 * sin(p.x * 6.0 + time * 9.0) + 0.04 * sin(p.z * 7.0 - time * 7.0); return smoothstep(edge - 0.10, edge + 0.10, p.y); }
vec3 pearl(vec3 n, vec3 d, vec2 screen) {
  float l = 0.5 + 0.5 * dot(n, normalize(vec3(-0.5, 0.75, 0.45)));
  vec3 c = mix(vec3(0.70, 0.71, 0.74), vec3(1.0), smoothstep(0.05, 0.75, l)); c = mix(c, vec3(1.06), 0.75 * lit);
  vec3 f = textureLod(next, clamp(screen, 0.002, 0.998), 0.0).rgb;
  if (wide > 0.0 && max(abs(screen.x - 0.5), abs(screen.y - 0.5)) > 0.498) f = textureLod(round, clamp((screen - 0.5) / wide + 0.5, 0.002, 0.998), 0.0).rgb;
  return mix(c, f, open);
}
vec3 inside(vec3 p, vec3 d, mat3 cam, float flat_, vec2 uv) {
  vec3 tint = vec3(1.0), add = vec3(0.0);
  for (int k = 0; k < 3; k++) {
    float b = dot(p, d), q = b * b - dot(p, p) + PEARL * PEARL; float tp = q > 0.0 ? -b - sqrt(q) : -1.0;
    float t = 0.01; for (int i = 0; i < 56; i++) { float h = -drop(p + d * t); if (h < 0.0006) break; t += max(h * 0.96, 0.0015); if (t > 5.0) break; }
    bool hit = tp > 0.0 && tp < t; float L = hit ? tp : t;
    float red = 0.0; for (int i = 0; i < 5; i++) red += full(p + d * L * (float(i) + 0.5) / 5.0); red /= 5.0;
    tint *= exp(-vec3(0.045, 1.75, 1.95) * L * red) * exp(-vec3(0.030, 0.012, 0.018) * L * (1.0 - red));
    vec2 k2 = beams(p, d, L);
    add += tint * (vec3(1.0, 0.30, 0.24) * k2.x * 1.1 + RED * k2.y * 0.5) * mix(0.25, 1.0, red);
    tint = mix(tint, RED, k2.x * 0.85 * (1.0 - red));
    if (hit) { vec3 n = (p + d * tp) / PEARL; vec3 v = n * cam; return add * 0.6 + pearl(n, d, mix(crop.xy + v.xy * crop.zw, uv, flat_)); }
    vec3 e = p + d * t, n = normal(e); vec3 r = refract(d, -n, ior);
    if (dot(r, r) > 0.0) { float f = 0.04 + 0.96 * pow(1.0 - clamp(dot(r, n), 0.0, 1.0), 5.0); return add + tint * (1.0 - f) * laser(env(r), beams(e + r * 0.01, r, 20.0)) + tint * f * 0.35; }
    d = reflect(d, n); p = e - n * 0.004;
  }
  return add + tint * 0.30;
}
uniform float flatK;
void main() {
  vec3 ro, rd; ray(ro, rd);
  mat3 cam = mat3(camW);
  float bend = 1.0 + (ior - 1.0) * (0.965 + 0.07 * seed);
  vec3 hue = vec3(4.0 * max(0.0, 1.0 - 2.0 * seed), 2.0 * (1.0 - abs(2.0 * seed - 1.0)), 4.0 * max(0.0, 2.0 * seed - 1.0)); hue = mix(hue, vec3(1.0), smoothstep(1.2, 1.02, ior));
  vec3 c = vec3(0.905, 0.910, 0.920);
  if (rd.y < -0.001 && ro.y > FLOOR) {
    float t = (FLOOR - ro.y) / rd.y; vec3 p = ro + rd * t; float r2 = dot(p.xz, p.xz);
    float f = smoothstep(26.0, 9.0, t);
    vec3 tone = mix(vec3(0.60, 0.62, 0.66), vec3(0.93, 0.26, 0.21), fill);
    c *= mix(vec3(1.0), tone, 0.72 * exp(-r2 / 0.75) * f);
    c += mix(vec3(0.20), vec3(0.34, 0.05, 0.03), fill) * exp(-pow((sqrt(r2) - 0.30) / 0.14, 2.0)) * f;
  }
  float d0 = drop(ro);
  if (d0 < 0.0) { o = vec4(inside(ro, rd, cam, flatK, vUv), 1.0); return; }
  // Only where it can be.
  vec3 m = ro - vec3(0.0, 0.52, 0.0); float b = dot(m, rd), q = b * b - dot(m, m) + 2.42;
  float t = -1.0;
  if (q > 0.0) { t = max(-b - sqrt(q), 0.0); float end = -b + sqrt(q); for (int i = 0; i < 72; i++) { float h = drop(ro + rd * t); if (h < 0.0006) break; t += h * 0.97; if (t > end) { t = -1.0; break; } } }
  if (t < 0.0) { o = vec4(laser(c, beams(ro, rd, 60.0)), 1.0); return; }
  vec3 p = ro + rd * t, n = normal(p);
  float f = 0.04 + 0.96 * pow(1.0 - clamp(-dot(n, rd), 0.0, 1.0), 5.0); f *= smoothstep(1.0, 1.25, ior);
  vec3 g = inside(p - n * 0.004, refract(rd, n, 1.0 / bend), cam, flatK, vUv) * hue;
  c = mix(g, env(reflect(rd, n)), f);
  o = vec4(laser(c, beams(ro, rd, t)), 1.0);
}`;

const LINES = [['It goes to ', 'four places', ' at once.'], ['It ', 'keeps going', '.']];

export class Glass {
  constructor(webcam) {
    this.webcam = webcam;
    const v = (value) => ({ value });
    const to = PLACES.map(([x, y]) => vec((x - W / 2) / PX, (MID - y) / PX, 0));
    // A beam ends at the edge of its card.
    this.ends = to.map((p) => Math.min(1, 1 - (CARD.w / 2 - 6) / PX / Math.abs(p.x)));
    this.pass = new Pass(FRAG, { invP: v(new THREE.Matrix4()), camW: v(new THREE.Matrix4()), prof: v(profile()), ior: v(1.47), fill: v(0), open: v(0), lit: v(0), time: v(0), seed: v(0), flatK: v(0), next: v(null), round: v(null), wide: v(0), crop: v(new THREE.Vector4(0.5, 0.5, 0.5737, 1.0198)), to: v([vec(0, 4.6, 0), ...to]), reach: v([0, 1, 2, 3, 4].map(() => new THREE.Vector2())), power: v([0, 0, 0, 0, 0]) });
    this.view = new View(webcam);
    this.art = new Picture(APP.w, APP.h, 0.5);
    this.art.scene.add(this.view);
    this.frozen = new Picture(APP.w, APP.h, 0.5);
    this.scene = new THREE.Scene();
    this.board = new THREE.Group();
    this.board.scale.setScalar(1 / PX);
    // The middle of the drop is a little above the middle of the picture.
    this.board.position.set(0, (H / 2 - MID) / -PX, 0);
    this.scene.add(this.board);
    this.cards = PLACES.map(([x, y], i) => {
      const g = new Panel(CARD.w, CARD.h);
      g.home = [x - W / 2, H / 2 - y];
      g.box(10, 26, CARD.w - 20, CARD.h - 4, { r: 24, blur: 44, fill: 0x1a2030, a: 0.30 });
      g.pic = g.photo(null, 0, 0, CARD.w, CARD.h, { r: 18 });
      g.off = g.box(0, 0, CARD.w, CARD.h, { r: 18, fill: 0x202227, a: 0.90 });
      g.rim = g.box(0, 0, CARD.w, CARD.h, { r: 18, fill: 0, a: 0, rim: 1.5, edge: 0x000000, edgeA: 0.10 });
      g.text('uis', NAMES[i], 34, 2, CARD.h + 34, brand.ink, { n: 10 });
      g.live = g.panel(CARD.w - 92, CARD.h + 17, 92, 34);
      g.live.box(0, 0, 92, 34, { r: 17, fill: brand.main });
      g.live.disc(20, 17, 5, { fill: 0xffffff });
      g.live.text('uis', 'LIVE', 19, 33, 17, 0xffffff, { n: 8 });
      if (i === BROKEN) {
        g.tries = [1, 2].map((k) => g.text('uis', `Reconnecting, try ${k} of 10`, 29, CARD.w / 2, CARD.h / 2, 0xff9f0a, { align: 0.5, n: 10 }));
      }
      this.board.add(g);
      return g;
    });
    this.lines = LINES.map((l) => { const all = row('bold', l.join(''), 96, brand.ink, { y: H / 2 - 1008, track: -0.022, n: 14 }); const [a, b] = [l[0].length, l[0].length + l[1].length]; for (const m of all) { m.hot = m.i >= a && m.i < b; if (m.hot) m.ink(brand.main); this.board.add(m); } return all; });
    this.cam = new Cam({ fov: FOV, near: 0.02, far: 100 });
    this.back = leaving('glass', FAR, 0.72);
    this.hand = new Hand();
  }
  /** Which beams there are, and how far they have come. */
  state(x) {
    const u = this.pass.u;
    const R = u.reach.value;
    const P = u.power.value;
    const come = span(x, HIT.tapGlass - 8, HIT.tapGlass + 6);
    R[0].set(1 - come, 1);
    P[0] = come > 0 ? 1 : 0;
    u.fill.value = smooth(span(x, HIT.tapGlass - 1, HIT.split - 1));
    for (let i = 0; i < 4; i++) {
      let far = this.ends[i] * outCubic(span(x, HIT.split - 1, HIT.split + 9));
      let on = 1;
      if (i === BROKEN) {
        // It breaks, tries, tries again, and is back.
        const cut = track(x, [[HIT.broken, 1], [HIT.broken + 6, 0.34, outCubic], [HIT.broken + 30, 0.34], [HIT.broken + 40, 0.78, outCubic], [HIT.broken + 46, 0.30, inCubic], [HIT.broken + 62, 0.30], [HIT.broken + 73, 0.90, outCubic], [HIT.broken + 79, 0.30, inCubic], [HIT.back - 8, 0.30], [HIT.back, 1, inCubic]]);
        far *= cut;
        const bad = x >= HIT.broken && x < HIT.back;
        if (bad) on = 0.45 + 0.55 * (hash(Math.floor(x / 3)) > 0.35 ? 1 : 0);
      }
      R[i + 1].set(0, far);
      P[i + 1] = far > 0.002 ? on : 0;
    }
    u.lit.value = step(x, HIT.tapGlass + 4, HIT.split);
    u.time.value = x / FPS;
  }
  board_(s, stage, x) {
    if (s.i === 0) {
      const d = stream(996);
      this.view.set(d, x, { point: false });
      this.art.draw(stage);
      if (!this.kept) { this.webcam.draw(stage, { look: [0.1, -0.1], lid: 0, nod: 0, lean: 0 }); this.view.set(d, HIT.broken, { point: false }); this.frozen.draw(stage, this.art.scene); this.kept = true; }
    }
    this.cards.forEach((g, i) => {
      const from = HIT.split + 5 + [0, 2, 4, 6][i];
      const t = (x - from) / FPS;
      const k = spring(t, 3.2, 0.52);
      const bad = i === BROKEN ? step(x, HIT.broken, HIT.broken + 5) * (1 - step(x, HIT.back, HIT.back + 5)) : 0;
      g.visible = t > 0;
      g.scale.setScalar(Math.max(0.001, k) * (1 + (i === BROKEN && x >= HIT.back ? 0.07 * Math.exp(-(x - HIT.back) / 9) * Math.cos((x - HIT.back) * 0.35) : 0)));
      const shake = i === BROKEN && x >= HIT.broken ? 13 * Math.exp(-(x - HIT.broken) / 7) * Math.sin((x - HIT.broken) * 1.5) : 0;
      // They come out of the beam's end, not out of nowhere.
      const out = clamp(k);
      g.position.set(mix(g.home[0] * 0.62, g.home[0], out) + shake, mix(g.home[1] - (H / 2 - MID), g.home[1] - (H / 2 - MID), out) * mix(0.62, 1, out) + (H / 2 - MID) + 5 * Math.sin(x * 0.045 + i * 1.7) * out, 0);
      g.rotation.z = (1 - out) * (i % 2 ? 0.25 : -0.25) + 0.006 * Math.sin(x * 0.037 + i * 2.1);
      g.pic.show(bad > 0 ? this.frozen.texture : this.art.texture);
      g.off.fade(bad);
      g.live.scale.setScalar(Math.max(0.001, 1 - bad));
      if (g.tries) g.tries.forEach((m, j) => { const [a, b] = [[HIT.broken + 5, HIT.broken + 48], [HIT.broken + 48, HIT.back]][j]; m.fade(x >= a && x < b ? (j ? 1 : step(x, a, a + 5)) : 0); });
    });
    const [a, b] = this.lines;
    if (x >= S.outGlass) { for (const m of a) m.fade(0); for (const m of b) { m.position.set(...m.home, 0); m.fade(1); } return; }
    const move = (all, from, to) => { rise(all, x, from, { each: 0.55, low: 70, hz: 3.2, damp: 0.6 }); for (const m of all) { const u = inCubic(span(x, to + m.k * 0.25, to + 10 + m.k * 0.25)); if (u > 0) { m.position.y = m.home[1] - 150 * u; m.fade(1 - u); } if (x < from) m.fade(0); } };
    move(a, HIT.split + 18, HIT.broken - 2);
    move(b, HIT.broken + 20, HIT.dot - 14);
  }
  draw(s, stage) {
    const x = s.x;
    const out = x >= S.outGlass;
    const next = this.next && x > HIT.dot - 1 ? (out ? stage.still(this.after, S.outGlass) : stage.still(this.next, S.film)) : null;
    const round = out ? stage.still(this.after, S.outGlass, 64, false, 2.04) : null;
    const u = this.pass.u;
    const c = this.cam;
    const w = out ? this.back(x) : span(x, HIT.dot + 2, S.film) ** 2.6;
    const k = Math.max(0, w) ** (1 / 2.6);
    const z = Math.exp(mix(Math.log(FAR - (out ? 0 : 0.35 * step(x, S.glass, HIT.dot))), Math.log(0.72), w));
    const y = CY * -1 * (1 - smooth(clamp(k * 1.5)));
    c.pos.set(0, -y, z);
    c.look.set(0, -y, 0);
    const at = c.aim(s, stage);
    this.state(x);
    setRay(u, at);
    u.seed.value = s.seed;
    // As we go in the glass turns to air, so that nothing jumps when we get through it.
    u.ior.value = mix(1.47, 1.0001, smooth(span(z, 3.4, 1.25)));
    u.next.value = next ?? this.webcam.texture;
    u.round.value = round ?? this.webcam.texture;
    u.wide.value = round ? 2.04 : 0;
    u.open.value = next ? (out ? step(k, 0.35, 0.75) : step(x, HIT.dot + 3, HIT.dot + 13)) : 0;
    u.flatK.value = out ? smooth(span(k, 0.90, 0.995)) : smooth(span(x, S.film - 7, S.film - 1.5));
    if (s.i === 0 && x > HIT.split) this.webcam.draw(stage, { look: [0.1, -0.1], lid: 0, nod: 0, lean: 0 });
    this.board_(s, stage, x);
    this.pass.draw(stage.renderer, stage.sample);
    settle(this.scene);
    stage.renderer.setRenderTarget(stage.sample);
    if (k < 0.93) stage.renderer.render(this.scene, at);
    if (out) { this.hand.draw(s, stage, ...REST); return; }
    // The pointer.
    const trips = [[S.glass + 2, HIT.tapGlass - 3, W / 2 + 46, MID + 66], [HIT.split + 6, HIT.split + 44, 1246, 850], [HIT.broken + 10, HIT.broken + 34, 1652, 794], [HIT.back + 14, HIT.dot - 6, W / 2 + 7, MID + 9]];
    let [px, py] = FROM;
    for (const [a, b, tx, ty] of trips) { const e = inOutCubic(span(x, a, b)); px = mix(px, tx, e); py = mix(py, ty, e) - 46 * Math.sin(Math.PI * e); }
    const back = x > HIT.back ? 26 * Math.exp(-(x - HIT.back) / 8) * Math.sin((x - HIT.back) * 0.35) : 0;
    this.hand.draw(s, stage, px - back, py + 4 * Math.sin(x * 0.07), { press: pressed(x, [HIT.tapGlass, HIT.dot]), rings: [[x - HIT.tapGlass, W / 2 + 46, MID + 66, brand.main, 150], [x - HIT.dot, W / 2 + 7, MID + 9, brand.main, 120]] });
  }
}

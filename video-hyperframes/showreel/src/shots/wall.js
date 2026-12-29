// Bars 6 and 7. One stream gets a webcam and goes through its layouts. Then the camera pulls back, and it
// was one of hundreds, all round a globe with a red heart. Then into one of them.
import * as THREE from 'three';
import { Cam, Pass, lin } from '../engine/stage.js';
import { settle, disc, wave } from '../engine/flat.js';
import { Tea, Pointer, GRADIENTS, FRAME } from '../ui/tea.js';
import { game, song, drawing } from '../ui/apps.js';
import { FOV, FULL, teaAt } from './demo.js';
import { track, glide, spring, outCubic, inOutCubic, step, span, mix, clamp, smooth, hash, halton } from '../engine/ease.js';
import { FPS } from '../timing.js';

// ---- The app's six layouts, from motion/layout.blood, for a canvas 1920 by 1080 and a window 1520 by 948.
// Boxes are [x, y, w, h] from the top left.
const LAYOUTS = {
  full: { size: [1920, 1080], screen: [0, 0, 1920, 1080], sr: 0, shade: 0, cam: [1610, 770, 260, 260], cr: 130, top: 0 },
  floating: { size: [1920, 1080], screen: [198, 65, 1524, 950], sr: 19.4, shade: 0.5, cam: [1604, 764, 262, 262], cr: 131, top: 0 },
  facecam: { size: [1920, 1080], screen: [65, 69, 1511, 942], sr: 19.4, shade: 0.5, cam: [1417, 667, 451, 361], cr: 32.4, top: 0 },
  side: { size: [1920, 1080], screen: [65, 163, 1208, 754], sr: 19.4, shade: 0.5, cam: [1338, 163, 517, 754], cr: 19.4, top: 0 },
  presenter: { size: [1920, 1080], screen: [1080, 540, 797, 497], sr: 19.4, shade: 0.6, cam: [0, 0, 1920, 1080], cr: 0, top: 1 },
  vertical: { size: [607.5, 1080], screen: [19.4, 104.6, 568.6, 354.6], sr: 11, shade: 0, cam: [19.4, 478.6, 568.6, 496.8], cr: 11, top: 0 },
  only: { size: [1920, 1080], screen: [1220, 1180, 797, 497], sr: 19.4, shade: 0, cam: [0, 0, 1920, 1080], cr: 0, top: 1 },
};
/** As numbers that can be mixed: sizes, then boxes as a middle and half a size, y up from the middle. */
const flat = ({ size: [w, h], screen, sr, shade, cam, cr }) => {
  const b = ([x, y, bw, bh]) => [x + bw / 2 - w / 2, h / 2 - y - bh / 2, bw / 2, bh / 2];
  return [w / 2, h / 2, ...b(screen), ...b(cam), sr, cr, shade];
};
const L = Object.fromEntries(Object.entries(LAYOUTS).map(([k, v]) => [k, flat(v)]));
const NAMES = ['floating', 'facecam', 'side', 'presenter', 'floating', 'full', 'facecam', 'side'];
const GROUNDS = ['Ember', 'Ocean', 'Graphite', 'Ember', 'Ocean', 'Meadow', 'Sun', 'Violet'];
const COLORS = { ...GRADIENTS, Meadow: [0x5fae6e, 0x12352c], Sun: [0xf0a04b, 0x5a1f2c], Violet: [0x8468c9, 0x1f1838] };
const TINTS = [0xff3b30, 0xff3b30, 0x2f8bff, 0x35c46a, 0xffb020, 0xa566ff, 0xff5fa2];
const GAP = [120, 118];

const VERT = /* glsl */ `
uniform sampler2D data; out vec2 p; out vec3 wN, wP;
flat out vec4 C, SB, CB, Q, G1, G2, T;
void main() {
  int i = gl_InstanceID;
  vec4 a = texelFetch(data, ivec2(0, i), 0), b = texelFetch(data, ivec2(1, i), 0), n = texelFetch(data, ivec2(2, i), 0);
  C = texelFetch(data, ivec2(3, i), 0); SB = texelFetch(data, ivec2(4, i), 0); CB = texelFetch(data, ivec2(5, i), 0); Q = texelFetch(data, ivec2(6, i), 0);
  G1 = texelFetch(data, ivec2(7, i), 0); G2 = texelFetch(data, ivec2(8, i), 0); T = texelFetch(data, ivec2(9, i), 0);
  p = position.xy * 2.0 * C.xy;
  vec3 w = vec3(a.w, b.w, n.w) + a.xyz * p.x + b.xyz * p.y;
  wN = n.xyz; wP = w;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const FRAG = /* glsl */ `
precision highp float; in vec2 p; in vec3 wN, wP; flat in vec4 C, SB, CB, Q, G1, G2, T; out vec4 o;
uniform sampler2D cam, win0, win1, win2, win3; uniform vec3 eye; uniform float far_, lamp_;
float sd(vec2 q, vec2 b, float r) { q = abs(q) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float erf(float x) { float a = abs(x); float t = 1.0 / (1.0 + 0.47047 * a); float y = 1.0 - t * (0.3480242 + t * (-0.0958798 + t * 0.7478556)) * exp(-a * a); return sign(x) * y; }
vec3 enc(vec3 c) { return mix(12.92 * c, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
vec3 dec(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
// A picture of shape \`a0\` that covers a box.
vec2 cover(vec2 q, vec2 b, float a0) { float a = b.x / max(b.y, 1.0); vec2 u = q / max(b, vec2(1.0)) * 0.5; if (a > a0) u.y *= a0 / a; else u.x *= a / a0; return u + 0.5; }
float shadow(vec2 q, vec4 b, float r, float y, float s) { return 0.5 - 0.5 * erf(sd(q - b.xy - vec2(0.0, -y), b.zw, r) / s * 1.1); }
void main() {
  float d = sd(p, C.xy, C.z);
  if (d > 0.0) discard;
  vec2 su = cover(p - SB.xy, SB.zw, 1520.0 / 948.0), cu = cover(p - CB.xy, CB.zw, 16.0 / 9.0);
  vec2 sx = dFdx(su), sy = dFdy(su), cx = dFdx(cu), cy = dFdy(cu);
  vec3 v = normalize(eye - wP); vec3 n = normalize(wN);
  float face = dot(n, v);
  if (face < 0.0) { o = vec4(vec3(0.012, 0.010, 0.012) + vec3(0.10, 0.006, 0.004) * smoothstep(-60.0, 0.0, d), 1.0); return; }
  float k = clamp(dot(p / (2.0 * C.xy), vec2(0.5, -0.5)) + 0.5, 0.0, 1.0);
  vec3 c = dec(mix(enc(G1.rgb), enc(G2.rgb), k));
  float ds = sd(p - SB.xy, SB.zw, Q.x), dc = sd(p - CB.xy, CB.zw, Q.y);
  bool top = T.w > 0.5;
  vec3 w = Q.z < 0.5 ? textureGrad(win0, su, sx, sy).rgb : Q.z < 1.5 ? textureGrad(win1, su, sx, sy).rgb : Q.z < 2.5 ? textureGrad(win2, su, sx, sy).rgb : textureGrad(win3, su, sx, sy).rgb;
  vec3 f = textureGrad(cam, cu, cx, cy).rgb;
  // The drop comes in other colours too.
  float white = max(f.g, f.b); float red = max(f.r - white, 0.0); f = vec3(min(f.r, white), f.gb) + T.rgb * red;
  for (int i = 0; i < 2; i++) {
    bool cam_ = top ? i == 0 : i == 1;
    if (cam_) { if (CB.z > 1.0) { c *= 1.0 - 0.45 * shadow(p, CB, Q.y, 12.0, 34.0) * (dc > 0.0 ? 1.0 : 0.0) * step(CB.z, 900.0); if (dc <= 0.0) c = f; } }
    else { if (Q.w > 0.0 && ds > 0.0) c *= 1.0 - Q.w * shadow(p, SB, Q.x, 26.0, 46.0) - 0.35 * shadow(p, SB, Q.x, 5.0, 12.0) * step(0.01, Q.w) * (1.0 - Q.w * shadow(p, SB, Q.x, 26.0, 46.0)); if (ds <= 0.0) c = w; }
  }
  // Light from above catches a card as it turns.
  vec3 r = reflect(-v, n);
  float g = pow(max(dot(r, normalize(vec3(-0.35, 0.62, 0.70))), 0.0), 26.0);
  c += vec3(1.0, 0.93, 0.90) * g * 0.75 * G1.w;
  c *= mix(1.0, 0.22 + 0.78 * smoothstep(0.05, 0.75, face), far_);
  o = vec4(c, 1.0);
}`;

const HEART = /* glsl */ `
precision highp float; in vec3 vN, vP; out vec4 o; uniform vec3 eye, hero; uniform float beat, front, on, wide;
void main() {
  vec3 n = normalize(vN); vec3 v = normalize(eye - vP);
  float f = max(dot(n, v), 0.0);
  float a = acos(clamp(dot(n, hero), -1.0, 1.0));
  // It beats, and every beat runs round the globe.
  float w = exp(-pow((a - front) / 0.16, 2.0));
  vec3 c = vec3(1.0, 0.045, 0.022) * (0.16 + 0.34 * beat * wide + mix(0.12, 1.7, wide) * w) * (0.35 + 0.65 * f);
  o = vec4(c * on, 1.0);
}`;

/** Which layout a card shows after `n` changes. */
const pick = (seed, n) => {
  const h = (k) => hash(seed * 3.7 + n * 17.3 + k);
  const [a, b] = COLORS[GROUNDS[Math.floor(h(1) * GROUNDS.length)]];
  return { name: NAMES[Math.floor(h(2) * NAMES.length)], a, b, win: Math.floor(h(3) * 4), tint: TINTS[Math.floor(h(4) * TINTS.length)] };
};

export class WallShot {
  constructor(face) {
    this.face = face;
    this.cam = new Cam({ fov: FOV });
    const N = 24;
    const R = this.R = (N * (1920 + GAP[0])) / (2 * Math.PI);
    this.cards = [];
    const rows = Math.floor((Math.PI / 2 - 0.30) / ((1080 + GAP[1]) / R));
    for (let j = -rows; j <= rows; j++) {
      const lat = (j * (1080 + GAP[1])) / R;
      const n = Math.max(3, Math.floor(N * Math.cos(lat) + 0.02));
      for (let i = 0; i < n; i++) {
        const lon = ((i + (j === 0 ? 0 : hash(j + 40))) / n) * 2 * Math.PI;
        const seed = i + j * 41 + 700;
        const hero = j === 0 && i === 0;
        // Some streams are vertical, and three of those take the room of one that isn't.
        if (hero || hash(seed + 0.3) < 0.17) for (let k = -1; k <= 1; k++) this.cards.push({ lat, lon, seed: seed + k * 0.31, off: k * (607.5 + 48.75), hero: hero && k === 0, side: hero && k !== 0, tall: true });
        else this.cards.push({ lat, lon, seed, off: 0, tall: false });
      }
    }
    // The one the film goes into next: on another row, a good way round.
    const want = [1.62, (2 * (1080 + GAP[1])) / R];
    const near = (c) => Math.hypot(((c.lon - want[0] + 9.42478) % 6.28319) - 3.14159, (c.lat - want[1]) * 9);
    this.goal = this.cards.filter((c) => !c.tall).sort((a, b) => near(a) - near(b))[0];
    this.goal.goal = true;
    for (const c of this.cards) {
      const [sa, ca, so, co] = [Math.sin(c.lat), Math.cos(c.lat), Math.sin(c.lon), Math.cos(c.lon)];
      c.n = [so * ca, sa, co * ca];
      c.e = [co, 0, -so];
      c.u = [-so * sa, ca, -co * sa];
      c.far = Math.acos(clamp(c.n[2], -1, 1));
      c.wait = hash(c.seed + 5) * 2.2;
      c.toGoal = Math.acos(clamp(this.goal ? 0 : 1, -1, 1));
    }
    const g = this.goal;
    for (const c of this.cards) c.toGoal = Math.acos(clamp(c.n[0] * g.n[0] + c.n[1] * g.n[1] + c.n[2] * g.n[2], -1, 1));
    const W = 10;
    this.data = new Float32Array(this.cards.length * W * 4);
    this.tex = new THREE.DataTexture(this.data, W, this.cards.length, THREE.RGBAFormat, THREE.FloatType);
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.instanceCount = this.cards.length;
    this.u = { data: { value: this.tex }, cam: { value: null }, win0: { value: null }, win1: { value: null }, win2: { value: null }, win3: { value: null }, eye: { value: new THREE.Vector3() }, far_: { value: 0 }, lamp_: { value: 0 } };
    this.scene = new THREE.Scene();
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, side: THREE.DoubleSide }));
    m.frustumCulled = false;
    this.heart = new THREE.Mesh(new THREE.SphereGeometry(R - 300, 128, 96), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, fragmentShader: HEART, vertexShader: 'out vec3 vN, vP; void main() { vN = normal; vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }', uniforms: { eye: this.u.eye, hero: { value: new THREE.Vector3(0, 0, 1) }, beat: { value: 0 }, front: { value: 0 }, on: { value: 1 }, wide: { value: 0 } } }));
    this.heart.position.z = -R;
    this.scene.add(this.heart, m);
    // The windows' pictures.
    this.tea = new Tea({ n: 6 });
    this.teaScene = new THREE.Scene();
    this.teaScene.add(this.tea);
    this.tea.shadow.visible = this.tea.contact.visible = false;
    this.over = new THREE.Scene();
    this.pointer = new Pointer(2.3);
    this.click = disc(1, { hole: 0.1, fill: 0xffffff });
    this.over.add(this.click, this.pointer);
    // Behind it all.
    this.sky = new Pass(/* glsl */ `uniform vec2 c; uniform float r, k; void main() { vec2 p = (vUv - 0.5) * vec2(1.7778, 1.0) - c; float d = length(p); vec3 a = mix(vec3(0.010, 0.0075, 0.010), vec3(0.0026, 0.0022, 0.0030), smoothstep(0.0, 1.0, d)); a += vec3(0.42, 0.020, 0.012) * k * exp(-max(d - r, 0.0) * 6.5) * 0.6; o = vec4(a, 1.0); }`, { c: { value: new THREE.Vector2() }, r: { value: 0.4 }, k: { value: 1 } });
  }

  target(stage, w, h, samples = 0) {
    const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false, samples, colorSpace: THREE.NoColorSpace });
    t.texture.anisotropy = 8;
    return t;
  }

  /** The pictures that go on the cards, once for every frame. */
  prepare(s, stage) {
    const r = stage.renderer;
    if (!this.pic) {
      const big = Math.min(2, 1 + stage.scale * 0.7);
      this.pic = this.target(stage, 1520 * big, 948 * big, 4);
      this.flat = new THREE.OrthographicCamera(-760, 760, 474, -474, -100, 100);
      [game(), song(), drawing()].forEach((p, i) => {
        const t = this.target(stage, 1520, 948, 4);
        const sc = new THREE.Scene();
        sc.add(p);
        settle(sc);
        r.setRenderTarget(t);
        r.setClearColor(0x000000, 1);
        r.clear();
        r.render(sc, this.flat);
        this.u[`win${i + 1}`].value = t.texture;
      });
      this.u.win0.value = this.pic.texture;
      // Somewhere to take the webcam's picture.
      const [w, h] = [stage.w, stage.h];
      const plain = (depth) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: depth });
      this.mini = { renderer: r, width: 1920, height: 1080, w, h, scale: stage.scale, sample: plain(true), clear(color) { r.setRenderTarget(this.sample); r.setClearColor(color, 1); r.clear(true, true, false); } };
      this.sum = this.target(stage, w, h);
      this.addUp = new Pass('uniform sampler2D a; uniform float k; void main() { o = texelFetch(a, ivec2(gl_FragCoord.xy), 0) * k; }', { a: { value: this.mini.sample.texture }, k: { value: 1 } }, { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
      this.u.cam.value = this.sum.texture;
    }
    wave.how.value.x = 0;
    this.tea.set(teaAt(Math.max(s.whole, 540)));
    settle(this.teaScene);
    r.setRenderTarget(this.pic);
    r.setClearColor(0x141415, 1);
    r.clear();
    r.render(this.teaScene, this.flat);
    const n = 12;
    this.addUp.u.k.value = 1 / n;
    r.setRenderTarget(this.sum);
    r.setClearColor(0x000000, 0);
    r.clear();
    for (let i = 0; i < n; i++) {
      const q = { ...s, i, n, x: s.whole + 0.5 * ((i + 0.5) / n), px: [halton(i + 1, 5) - 0.5, halton(i + 1, 7) - 0.5], light: [halton(i + 1, 11), halton(i + 1, 13)] };
      this.face.draw(q, this.mini, 1, false);
      this.addUp.draw(r, this.sum);
    }
  }

  /** The first stream's layouts follow one another on every half beat, each move a spring. */
  hero(x) {
    const k = FULL / (FULL - 46);
    const first = [...L.floating];
    const f = [FRAME.x + FRAME.w / 2 - 960, 540 - FRAME.y - FRAME.h / 2, FRAME.w / 2, FRAME.h / 2].map((v) => v * k);
    first.splice(2, 4, ...f);
    const at = this.home;
    first.splice(6, 4, at[0], at[1], 0, 0);
    first[11] = 0;
    const steps = [[550, first, L.floating], [562.5, L.floating, L.facecam], [575, L.facecam, L.side], [587.5, L.side, L.presenter], [600, L.presenter, L.vertical]];
    const out = [...first];
    steps.forEach(([t, a, b], i) => { const u = spring((x - t) / FPS, i === 0 ? 4.0 : i === 4 ? 2.7 : 3.3, i === 0 ? 0.52 : 0.68); for (let j = 0; j < out.length; j++) out[j] += (b[j] - a[j]) * u; });
    out[11] = Math.max(0, Math.min(out[11], out[8], out[9]));
    return { v: out, top: x >= 587.5 ? 1 : 0 };
  }

  draw(s, stage) {
    const x = s.x;
    const r = stage.renderer;
    const L1 = LAYOUTS.floating.cam;
    this.home = [L1[0] + L1[2] / 2 - 960, 540 - L1[1] - L1[3] / 2];
    if (s.i === 0) this.prepare(s, stage);
    const { R, goal: G, cam: c } = this;

    // ---- The camera: straight above a place on the globe, and always the right way up. ----
    this.up ??= glide([[600, Math.log(FULL), 0], [612, Math.log(FULL * 1.9)], [640, Math.log(FULL * 15.2)], [662, Math.log(FULL * 15.6), -0.006], [688, Math.log(FULL * 2.1)], [700, Math.log(FULL), -0.024]]);
    const h = x < 600 ? FULL : Math.exp(this.up(x));
    const go = track(x, [[604, 0], [697, 1, (u) => { const k = u * u * u * (u * (6 * u - 15) + 10); return mix(k, smooth(u), 0.25); }]]);
    const lon = G.lon * go;
    const lat = G.lat * smooth(go) + 0.40 * Math.sin(Math.PI * go) ** 1.3;
    const dir = new THREE.Vector3(Math.sin(lon) * Math.cos(lat), Math.sin(lat), Math.cos(lon) * Math.cos(lat));
    const mid = new THREE.Vector3(0, 0, -R);
    c.look.copy(dir).multiplyScalar(R).add(mid);
    c.pos.copy(dir).multiplyScalar(R + h).add(mid);
    c.roll = 0.16 * Math.sin(Math.PI * go) + 0.10 * Math.sin(2 * Math.PI * go);
    c.focus = h;
    c.lens = h * 0.004 * step(x, 606, 625) * (1 - step(x, 684, 698));
    c.near = Math.max(h * 0.05, 20);
    c.far = h + 3 * R;
    c.aim(s, stage);
    this.u.eye.value.setFromMatrixPosition(c.c.matrixWorld);
    this.u.far_.value = step(h, FULL * 1.3, FULL * 5);

    // ---- Every card. ----
    const d = this.data;
    const hero = this.hero(x);
    const waves = [[604, 'far', 26], [625, 'far', 15], [650, 'toGoal', 13]];
    this.cards.forEach((q, i) => {
      let n = 0;
      let turn = 0;
      for (const [t0, key, speed] of waves) {
        const t = t0 + q[key] * speed + q.wait;
        const u = clamp((x - t) / 17);
        if (u > 0 && !q.hero && !q.side) { if (u >= 0.5) n++; if (u < 1) turn = u; }
      }
      let v; let top; let look;
      let [grow, angle, lift] = [1, 0, 0];
      if (q.hero || q.side) {
        const late = q.off < 0 ? 607 : 610.5;
        look = q.hero ? { a: GRADIENTS.Ember[0], b: GRADIENTS.Ember[1], win: 0, tint: 0xff3b30 } : q.off < 0 ? { a: GRADIENTS.Ocean[0], b: GRADIENTS.Ocean[1], win: 1, tint: 0x2f8bff } : { a: COLORS.Sun[0], b: COLORS.Sun[1], win: 3, tint: 0x35c46a };
        v = q.hero ? hero.v : L.vertical;
        top = q.hero ? hero.top : 0;
        if (q.side) grow = spring((x - late) / FPS, 3.2, 0.5);
      } else {
        look = pick(q.seed, n);
        if (q.goal && n >= 2) look = { ...look, name: 'only', tint: 0xff3b30 };
        const name = q.tall ? 'vertical' : look.name;
        v = L[name];
        top = LAYOUTS[name].top;
        if (turn > 0) { const e = inOutCubic(turn); angle = e * Math.PI; if (turn >= 0.5) angle -= Math.PI; lift = Math.sin(Math.PI * turn) * 330; }
      }
      const [ca, sa] = [Math.cos(angle) * grow, Math.sin(angle)];
      const o = i * 40;
      const [e, u, n_] = [q.e, q.u, q.n];
      for (let k = 0; k < 3; k++) {
        d[o + k] = e[k] * ca - n_[k] * sa;
        d[o + 4 + k] = u[k] * grow;
        d[o + 8 + k] = n_[k] * Math.cos(angle) + e[k] * sa;
        d[o + 3 + k * 4] = n_[k] * (R + lift) + e[k] * q.off + (k === 2 ? -R : 0);
      }
      const alone = q.hero ? step(x, 598, 607) : 1;
      d.set([v[0], v[1], (q.goal ? 1 - step(x, 690, 699) : alone) * 26, 0], o + 12);
      d.set([v[2], v[3], v[4], v[5]], o + 16);
      d.set([v[6], v[7], v[8], v[9]], o + 20);
      d.set([v[10], v[11], look.win, v[12]], o + 24);
      const [g1, g2, t] = [lin(look.a), lin(look.b), lin(look.tint)];
      d.set([g1.r, g1.g, g1.b, this.u.far_.value], o + 28);
      d.set([g2.r, g2.g, g2.b, 0], o + 32);
      d.set([t.r, t.g, t.b, top], o + 36);
    });
    this.tex.needsUpdate = true;
    const beat = ((x % 25) + 25) % 25;
    const H = this.heart.material.uniforms;
    H.beat.value = Math.exp(-beat / 6);
    H.wide.value = this.u.far_.value;
    H.front.value = x < 650 ? (x < 625 ? (x - 603) / 26 : (x - 625) / 15) : (x - 650) / 13;
    H.hero.value.set(...(x < 650 ? [0, 0, 1] : G.n));

    // ---- The picture. ----
    const size = Math.asin(Math.min(1, R / (R + h)));
    this.sky.u.r.value = Math.tan(size) / Math.tan((FOV * Math.PI) / 360) * 0.5;
    this.sky.u.k.value = (0.5 + 0.5 * H.beat.value) * this.u.far_.value;
    stage.clear(new THREE.Color(0, 0, 0));
    this.sky.draw(r, stage.sample);
    r.setRenderTarget(stage.sample);
    r.render(this.scene, c.c);

    // The pointer's last click is where the webcam comes from.
    if (x < 563) {
      const u = span(x, 550, 564);
      const [px, py] = this.home;
      this.pointer.position.set(px, py, 0);
      this.pointer.scale.setScalar(2.3 * (1 - 0.16 * Math.exp(-(x - 550) / 4)));
      this.pointer.visible = false;
      this.click.position.set(px, py, 0);
      const cr = mix(40, 330, outCubic(u));
      this.click.size(cr * 2, cr * 2);
      this.click.u.r.value = cr;
      this.click.u.hole.value = 10 * (1 - u) + 0.5;
      this.click.fade(0.9 * (1 - u));
      settle(this.over);
      r.render(this.over, c.c);
    }
  }
}

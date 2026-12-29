// Bar 4. FOCUS is lights at different distances that only line up into a word once the lens finds them.
// DONE FOR YOU. is the one time the camera has nothing to do.
import * as THREE from 'three';
import { Cam, lin } from '../engine/stage.js';
import { polygons, layout, line, metrics } from '../engine/type.js';
import { track, outCubic, inOutCubic, inCubic, step, span, mix, smooth, hash, spring, ring } from '../engine/ease.js';
import { FPS } from '../timing.js';

const inside = (p, l) => { let r = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > p[1]) !== (l[j][1] > p[1]) && p[0] < ((l[j][0] - l[i][0]) * (p[1] - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) r = !r; return r; };

/** Points on an even grid inside a line of type, centred, in ems. */
export function fill(face, text, gap, track_ = 0) {
  const l = layout(face, text, track_);
  const cap = metrics(face).cap;
  const out = [];
  for (const g of l.glyphs) {
    if (g.ch === ' ') continue;
    const shapes = polygons(face, g.ch, 10);
    const rows = Math.ceil(1.1 / (gap * 0.866));
    for (let j = -2; j < rows; j++) for (let i = -1; i < g.w / gap + 1; i++) {
      const p = [(i + (j & 1) * 0.5) * gap + gap * 0.25, j * gap * 0.866 + gap * 0.42];
      if (shapes.some((s) => inside(p, s.line) && !s.holes.some((h) => inside(p, h)))) out.push([p[0] + g.x - l.width / 2, p[1] - cap / 2, g.i]);
    }
  }
  return { points: out, layout: l, cap };
}

const LIGHTS_VERT = /* glsl */ `
in vec3 at; in vec4 look; out vec2 q; out vec4 vC; out float vR;
uniform vec2 res; uniform float open_, focus, time, small;
void main() {
  vec4 c = viewMatrix * vec4(at, 1.0);
  float d = max(-c.z, 0.05);
  float r = open_ * abs(1.0 / focus - 1.0 / d) * 10.0;
  float mine = small * look.w * (1.0 + 0.25 * sin(time * 0.35 + look.w * 90.0));
  r = sqrt(r * r + mine * mine);
  vR = r;
  gl_Position = projectionMatrix * c;
  q = position.xy * 2.0;
  gl_Position.xy += q * (r + 1.5) * 2.0 / res * gl_Position.w;
  q *= (r + 1.5) / r;
  // The same light, spread over a larger disc. A few are bright enough to be seen as discs.
  float k = mine / r;
  float hero = step(0.945, fract(look.w * 137.31));
  vC = vec4(look.rgb * (2.6 * k * k + hero * 0.20 * smoothstep(9.0, 40.0, r)), 1.0);
}`;
export const LIGHTS_FRAG = /* glsl */ `
precision highp float; in vec2 q; in vec4 vC; in float vR; out vec4 o; uniform float blades;
void main() {
  // Seven rounded blades, or none and an even disc, which is what the app draws.
  float a = atan(q.y, q.x) + 0.3; float s = 6.2831853 / 7.0;
  float m = cos(mod(a, s) - s * 0.5);
  float d = length(q) * mix(1.0, m / cos(s * 0.5), 0.55 * blades * smoothstep(8.0, 40.0, vR));
  float e = 1.6 / vR;
  float body = smoothstep(1.0 + e * 0.5, 1.0 - e, d);
  float rim = smoothstep(0.72, 0.97, d) * smoothstep(12.0, 60.0, vR);
  o = vec4(vC.rgb * body * (0.80 + mix(0.22, 0.55, blades) * rim), 1.0);
}`;

export class FocusShot {
  constructor() {
    this.cam = new Cam({ fov: 30, near: 0.05, far: 100 });
    const D = 10;
    const wide = 2 * D * Math.tan((15 * Math.PI) / 180) * (16 / 9);
    const { points, layout: l } = fill('black', 'FOCUS', 0.0545);
    const em = (wide * 0.80) / l.width;
    const at = [];
    const look = [];
    const put = (x, y, z, c, size) => { at.push(x, y, z); look.push(c.r, c.g, c.b, size); };
    const white = new THREE.Color(1.0, 0.90, 0.84);
    const red = lin(0xff3b30);
    const warm = new THREE.Color(1.0, 0.42, 0.22);
    points.forEach(([x, y], i) => {
      // From the last place of the camera, (0, 0, D), all of them are on the word.
      const k = 0.52 + 1.25 * hash(i * 1.37 + 2);
      const h = hash(i + 0.5);
      put(x * em * k, y * em * k, D - D * k, h < 0.80 ? white : h < 0.95 ? red : warm, 0.92 + 0.16 * hash(i + 7));
    });
    // Others that belong to nothing.
    for (let i = 0; i < 70; i++) { const k = 0.5 + 2.6 * hash(i + 300); put((hash(i + 400) - 0.5) * 13 * k, (hash(i + 500) - 0.5) * 7.6 * k, D - D * k, hash(i + 600) < 0.5 ? red : white, 0.62); }
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(at), 3));
    geo.setAttribute('look', new THREE.InstancedBufferAttribute(new Float32Array(look), 4));
    geo.instanceCount = at.length / 3;
    const u = this.u = { res: { value: new THREE.Vector2(1920, 1080) }, open_: { value: 1 }, focus: { value: 5 }, time: { value: 0 }, small: { value: 5.6 }, blades: { value: 1 } };
    const ADD = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
    this.lights = new THREE.Mesh(geo, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: LIGHTS_VERT, fragmentShader: LIGHTS_FRAG, uniforms: u, ...ADD }));
    this.lights.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.lights);
    // The ball: it fills the frame at the start and at the end, and sits in the O in between.
    const o = l.glyphs[1];
    this.home = [(o.x + o.w / 2 - l.width / 2) * em, 0];
    this.red = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { c: { value: new THREE.Vector2() }, r: { value: 1 }, a: { value: 1 }, k: { value: lin(0xff3b30) } },
      vertexShader: 'out vec2 p; void main() { p = position.xy * vec2(960.0, 540.0); gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'precision highp float; in vec2 p; out vec4 o; uniform vec2 c; uniform float r, a; uniform vec3 k; void main() { float d = length(p - c); float e = smoothstep(r + 0.8, r - 0.8, d); float rim = smoothstep(r * 0.75, r * 0.97, d) * smoothstep(20.0, 80.0, r) * (1.0 - a); o = vec4(k * e * mix(0.55 + 0.5 * rim, 1.0, a), e * mix(0.35, 1.0, a)); }' }));
    this.red.frustumCulled = false;
    this.red.renderOrder = 10;
    this.scene.add(this.red);
  }
  draw(s, stage) {
    const x = s.x;
    const c = this.cam;
    const u = this.u;
    const come = outCubic(span(x, 300, 327));
    const push = track(x, [[327, 0], [350, 0.75, (k) => k * k]]);
    const away = 1 - come;
    c.pos.set(-3.4 * away, 1.3 * away, 10 + 2.6 * away - push);
    c.look.set(-0.7 * away, 0.2 * away, 0);
    c.roll = 0.16 * away;
    c.lens = 0;
    c.aim({ ...s, lens: [0, 0] }, stage);
    u.time.value = x;
    // The pull: past it, back, and there, on the beat.
    u.focus.value = track(x, [[300, 3.2], [313, 17, smooth], [322, 8.4, smooth], [327, 10, smooth]]) - push;
    u.open_.value = track(x, [[300, 70], [313, 210, smooth], [320, 190], [326, 7, inOutCubic], [340, 0, outCubic]]);
    u.small.value = 7.0 * (1 + 0.55 * Math.exp(-Math.max(0, x - 325) / 4) * (x > 325 ? 1 : 0));
    // The ball.
    const o = new THREE.Vector3(this.home[0], this.home[1], 0);
    const [px, py] = c.spot(o, stage);
    const small = 46 * (1 + 0.5 * ring((x - 325) / FPS, 4, 8));
    const m = this.red.material.uniforms;
    m.r.value = x < 326 ? track(x, [[300, 2100], [309, 330, (k) => 1 - (1 - k) ** 3], [326, small, inOutCubic]]) : x < 341 ? small : small + (1500 - small) * inCubic(span(x, 341, 349.3));
    const t = span(x, 300, 312);
    m.c.value.set(mix(0, px - 960, smooth(t)), mix(0, 540 - py, smooth(t)));
    m.a.value = Math.max(1 - span(x, 301, 306), step(x, 316, 326));
    stage.clear(new THREE.Color(0.0042, 0.0032, 0.0042));
    stage.renderer.setRenderTarget(stage.sample);
    stage.renderer.render(this.scene, c.c);
  }
}

const M = 64; // margin
const G = 30; // between the lines

export class DoneShot {
  constructor() {
    this.cam = new THREE.OrthographicCamera(0, 1920, 1080, 0, -10, 10);
    this.scene = new THREE.Scene();
    const cap = metrics('black').cap;
    const ink = () => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
    this.rows = ['DONE', 'FOR', 'YOU'].map((t) => {
      const l = layout('black', t);
      // Edge to edge: from the ink of the first letter to the ink of the last.
      const geo = line('black', t, { size: 1 / cap, n: 24 });
      geo.computeBoundingBox();
      const b = geo.boundingBox;
      geo.translate(-b.min.x, -Math.min(0, b.min.y), 0);
      const m = new THREE.Mesh(geo, ink());
      m.wide = b.max.x - b.min.x;
      m.tall = b.max.y - Math.min(0, b.min.y);
      m.frustumCulled = false;
      this.scene.add(m);
      return m;
    });
    // A red edge keeps the ball in front of the letters.
    this.edge = new THREE.Mesh(new THREE.CircleGeometry(1.24, 96), new THREE.MeshBasicMaterial({ color: lin(0xff3b30), transparent: true, depthTest: false, depthWrite: false }));
    this.dot = new THREE.Mesh(new THREE.CircleGeometry(1, 96), ink());
    this.edge.renderOrder = 5;
    this.dot.renderOrder = 6;
    this.scene.add(this.edge, this.dot);
  }
  /** Where the full stop ends up, in pixels from the top left. */
  static stop = { x: 1920 - M - 56, y: 1080 - M - 56, r: 56 };
  draw(s, stage) {
    const x = s.x;
    const c = this.cam;
    c.updateMatrixWorld();
    c.updateProjectionMatrix();
    const e = c.projectionMatrix.elements;
    e[12] = -1 - (2 * s.px[0] * 1.1) / stage.w;
    e[13] = -1 - (2 * s.px[1] * 1.1) / stage.h;
    const all = 1080 - 2 * M;
    const go = (f) => { const u = (x - f) / FPS; return u <= 0 ? 0 : spring(u, 3.7, 0.72); };
    // Each new line takes its share from the ones above it.
    const a = go(350) ; const b = go(362.5); const d = go(375);
    const h3 = Math.max(0, d * (all - 2 * G) / 3);
    const h2 = Math.max(0, b * mix((all - G) / 2, (all - 2 * G) / 3, d));
    const h1 = Math.max(0, a * (all - h2 - h3 - G * Math.min(1, b) - G * Math.min(1, d)));
    const stop = DoneShot.stop;
    const wide = 1920 - 2 * M;
    const put = (m, y, h, w) => { m.visible = h > 0.5; m.position.set(M, y, 0); m.scale.set(w / m.wide, h / m.tall, 1); };
    put(this.rows[0], 1080 - M - h1, h1, wide);
    put(this.rows[1], M + h3 + G * Math.min(1, d), h2, wide);
    put(this.rows[2], M, h3, wide - stop.r * 2 - 34);
    // The ball falls, bounces once, and is the full stop.
    const t = x - 387.5;
    let y = stop.r;
    if (t < 0) y += Math.max(0, 1250 * (1 - (1 + t / 12.5) ** 2));
    else { const u = t / 7.2; if (u < 1) y += 62 * 4 * u * (1 - u); }
    const near = t < 0 ? 0 : Math.exp(-t * 0.75) + (t > 7.2 ? 0.45 * Math.exp(-(t - 7.2) * 0.8) : 0);
    const sq = 1 - 0.34 * near + (t < 0 && t > -9 ? 0.16 : 0);
    const press = 1 - 0.24 * inOutCubic(span(x, 395, 399));
    this.dot.visible = x > 375;
    this.dot.scale.set((stop.r / Math.sqrt(sq)) * press, stop.r * sq * press, 1);
    this.dot.position.set(stop.x, 1080 - stop.y - stop.r + y - stop.r * (1 - sq), 1);
    this.edge.visible = this.dot.visible;
    this.edge.position.copy(this.dot.position);
    this.edge.scale.copy(this.dot.scale);
    stage.clear(lin(0xff3b30));
    stage.renderer.setRenderTarget(stage.sample);
    stage.renderer.render(this.scene, c);
  }
}

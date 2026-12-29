// Bars 2 and 3. The red surface was a button. The pearl flies over the window and becomes the live light, and
// the camera dives into it, and into the word that is written there.
import * as THREE from 'three';
import { Cam, lin } from '../engine/stage.js';
import { Panel, box, ball, wave, settle } from '../engine/flat.js';
import { polygons, layout, line as typeLine } from '../engine/type.js';
import { CastWindow, GO, LIVE, PREVIEW, C } from '../ui/window.js';
import { Tea, backdrop } from '../ui/tea.js';
import { RIPPLE } from './drop.js';
import { glide, outCubic, outExpo, inOutCubic, outQuad, outBack, step, span, mix, clamp, spring, ring, smooth, hash } from '../engine/ease.js';
import { S, FPS } from '../timing.js';

const PRE = { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const PER = 3; // points to one unit of the liquid
const DEEP = 0.24; // how thick the first word is

// The button while it is still liquid.
const wet = () => {
  const u = { size: { value: new THREE.Vector2(GO.w, GO.h) }, t: { value: 25 }, k: { value: 1 }, alpha: { value: 1 } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, depthTest: false, depthWrite: false, ...PRE,
    vertexShader: 'uniform vec2 size; out vec2 p; void main() { p = position.xy * size; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 0.0, 1.0); }',
    fragmentShader: `precision highp float; in vec2 p; out vec4 o; uniform vec2 size; uniform float t, k, alpha; ${RIPPLE}
      void main() {
        vec2 q = abs(p) - size * 0.5 + 8.0; if (length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) > 8.0) discard;
        vec2 v = p / ${PER.toFixed(1)}; float r = max(length(v), 1e-3); float e = 0.01;
        float h = (ripple(r + e, t) - ripple(max(r - e, 0.0), t)) / (2.0 * e) * k;
        o = vec4(gloss(normalize(vec3(-h * v / r, 1.0))) * alpha, alpha);
      }` }));
  m.u = u;
  m.frustumCulled = false;
  return m;
};

// A word whose first O is a way through. Its O is centred on the origin.
class Way extends THREE.Group {
  constructor(word, em, ground, ink, deep) {
    super();
    const l = layout('black', word);
    const o = l.glyphs[1];
    const [{ line, holes }] = polygons('black', 'O', 24);
    const hole = holes[0];
    const mid = [0, 1].map((k) => (Math.min(...hole.map((p) => p[k])) + Math.max(...hole.map((p) => p[k]))) / 2);
    const inner = hole.map((p) => new THREE.Vector2((p[0] - mid[0]) * em, (p[1] - mid[1]) * em));
    this.gap = (Math.max(...hole.map((p) => p[0])) - Math.min(...hole.map((p) => p[0]))) * em;
    this.wide = l.width * em;
    this.shift = (l.width / 2 - o.x - mid[0]) * em; // from the way through to the middle of the word
    this.deep = deep;
    const flat = (geo, hex) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: lin(hex), transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide })); m.frustumCulled = false; return m; };
    // The wall of the O, running back to the next thing.
    const pos = [];
    const at = [];
    inner.forEach((a, i) => {
      const b = inner[(i + 1) % inner.length];
      const n = [b.y - a.y, a.x - b.x];
      const k = Math.hypot(...n);
      const v = (p, z) => { pos.push(p.x, p.y, z * -deep); at.push(n[0] / k, n[1] / k, z); };
      v(a, 0); v(b, 0); v(b, 1); v(a, 0); v(b, 1); v(a, 1);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('at', new THREE.Float32BufferAttribute(at, 3));
    this.wall = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { ink: { value: lin(ink) } },
      vertexShader: 'in vec3 at; out vec3 v; void main() { v = at; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'precision highp float; in vec3 v; out vec4 o; uniform vec3 ink; void main() { float l = 0.5 + 0.5 * dot(normalize(v.xy), normalize(vec2(0.4, -0.9))); o = vec4(ink * mix(0.42, 0.98, l) * mix(1.0, 0.35, v.z), 1.0); }' }));
    this.wall.frustumCulled = false;
    if (ground !== null) {
      const s = new THREE.Shape([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new THREE.Vector2(x * em * 40, y * em * 40)));
      s.holes.push(new THREE.Path(inner));
      this.ground = flat(new THREE.ShapeGeometry(s, 1), ground);
    }
    this.word = flat(typeLine('black', word, { size: em, n: 16, x: -(o.x + mid[0]) * em, y: -mid[1] * em }), ink);
    this.add(this.wall, ...(this.ground ? [this.ground] : []), this.word);
  }
  order(k) { this.wall.renderOrder = k; if (this.ground) this.ground.renderOrder = k + 1; this.word.renderOrder = k + 2; }
}

export class LiveShot {
  constructor() {
    this.cam = new Cam({ fov: 32 });
    this.scene = new THREE.Scene();
    // The live light is the middle of this world, so there is precision to spare next to it.
    const home = this.home = new THREE.Vector3(LIVE.x - 320, 260 - LIVE.y, 0);
    this.haze = [[-640, -330, 520, 0.34], [330, 260, 300, 0.12]].map(([a, b, r, k]) => { const m = box(r * 2, r * 1.5, { r: r * 0.75, blur: r * 0.95, fill: 0xff3b30, a: k }); m.position.set(a, b, -260); this.scene.add(m); return m; });
    this.win = new CastWindow({ n: 8 });
    this.win.position.copy(home).negate();
    this.scene.add(this.win);
    const w = this.win;
    w.picture.put(backdrop('Ember', PREVIEW.w, PREVIEW.h), PREVIEW.w / 2, PREVIEW.h / 2);
    this.tea = new Tea({ n: 4 });
    this.tea.scale.setScalar(PREVIEW.w / 1920);
    w.picture.put(this.tea, PREVIEW.w / 2, PREVIEW.h / 2, 0.05);
    this.face = wet();
    this.face.renderOrder = w.goFace.renderOrder + 0.5;
    w.go.put(this.face, GO.w / 2, GO.h / 2);
    this.mask = new THREE.Group();
    w.go.put(this.mask, GO.w / 2, GO.h / 2);
    w.go.remove(w.goText);
    this.label = new Panel(GO.w, GO.h);
    this.label.add(w.goText);
    w.go.add(this.label);
    // The pearl and its shadow.
    this.under = box(10, 10, { r: 5, blur: 4, fill: 0, a: 0.6 });
    this.pearl = ball(1);
    this.scene.add(this.under, this.pearl);
    this.pulse = box(2, 2, { r: 1, hole: 0.06, fill: 0xff3b30 });
    this.scene.add(this.pulse);
    // What the splash threw up, still in the air.
    this.beads = Array.from({ length: 24 }, (_, i) => {
      const m = ball(1.6 + 5.5 * hash(i + 9) ** 2, { mix: 1 });
      const a = hash(i) * Math.PI * 2;
      const v = 12 + 16 * hash(i + 40);
      m.v = [Math.cos(a) * v - 5, Math.sin(a) * v * 0.7 + 9, 5 + 12 * hash(i + 80)];
      this.scene.add(m);
      return m;
    });
    // The word in the light, and the same word in its O.
    this.one = new Way('ZOOM', 1.066, null, 0xffffff, DEEP);
    this.two = new Way('ZOOM', 1.066 * 0.0585, 0x0c0c0e, C.red, 0.016);
    // Each word sits in the middle of what it is seen through: the light, then the O.
    this.two.position.set(-this.two.shift, 0, -DEEP);
    this.two.order(1e6);
    this.one.order(1e6 + 10);
    this.words = new THREE.Group();
    this.words.add(this.two, this.one);
    this.words.position.x = -this.one.shift;
    this.scene.add(this.words);
    // A disc of red round the first word, with the O cut out.
    const r = 3.5;
    const s = new THREE.Shape().absarc(this.one.shift, 0, r, 0, Math.PI * 2);
    const hole = polygons('black', 'O', 24)[0].holes[0];
    const mid = [0, 1].map((k) => (Math.min(...hole.map((p) => p[k])) + Math.max(...hole.map((p) => p[k]))) / 2);
    s.holes.push(new THREE.Path(hole.map((p) => new THREE.Vector2((p[0] - mid[0]) * 1.066, (p[1] - mid[1]) * 1.066))));
    this.light = new THREE.Mesh(new THREE.ShapeGeometry(s, 96), new THREE.MeshBasicMaterial({ color: lin(C.red), transparent: true, depthTest: false, depthWrite: false }));
    this.light.renderOrder = 1e6 + 11;
    this.words.add(this.light);
    this.one.word.renderOrder = 1e6 + 12;
    // How far the camera is from the last O, in logs, so that speed on screen is even.
    const ln = Math.log;
    this.far = glide([[125, ln(28.2), 0.072], [132, ln(150)], [147, ln(965), 0.004], [166, ln(1025), 0.0018], [173, ln(1010)], [200, ln(4.45), -0.222], [212.5, ln(0.262), -0.222], [221, ln(0.040), -0.2], [226, ln(0.015), -0.2]]);
  }

  /** `over` leaves what is already in the picture, to be seen through the last O. */
  draw(s, stage, over = false) {
    const x = s.x;
    const w = this.win;
    const c = this.cam;
    const E = Math.exp(this.far(x));
    const go = new THREE.Vector3(GO.x + GO.w / 2 - LIVE.x, LIVE.y - GO.y - GO.h / 2, 0);

    // ---- The camera: straight over the button, back and round, then into the light. ----
    const back = step(x, 128, 150);
    const dive = span(x, 172, 199);
    const into = inOutCubic(dive);
    const mid = new THREE.Vector3(320 - LIVE.x + 4, LIVE.y - 236, 0);
    const f = span(x, 125, 150);
    const pearl = go.clone().lerp(new THREE.Vector3(0, 0, 0), smooth(f));
    const look = go.clone().lerp(pearl, 0.8 * step(x, 126, 132)).lerp(mid, step(x, 133, 149)).lerp(new THREE.Vector3(0, 0, 0), step(x, 171, 188));
    const drift = (x - 150) / 22;
    const yaw = back * (0.35 - 0.10 * drift) * (1 - into);
    const pitch = back * (-0.115 + 0.02 * drift) * (1 - into);
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    // Near the end the way through sits left of the middle, so the word around it is centred.
    const side = 0.125 * step(x, 186, 200);
    const bottom = (DEEP + 0.017) * step(x, 186, 199);
    // The way through is not in the middle of a word, so the camera slides over to it on the way in.
    const slip = this.one.shift * smooth(span(x, 184, 200)) + this.two.shift * smooth(span(x, 200, 212));
    c.pos.copy(look).addScaledVector(dir, E);
    c.look.copy(look);
    if (x > 172) { c.pos.x += side * E; c.look.x += side * E; c.pos.z -= bottom; c.look.z -= bottom; c.look.x = mix(c.look.x, c.pos.x, step(x, 186, 200)); c.look.z = Math.min(c.look.z, c.pos.z - E * 0.5); c.pos.x -= slip; c.look.x -= slip; }
    c.roll = back * -0.055 * (1 - into) + 0.34 * Math.sin(Math.PI * clamp(span(x, 173, 206))) ** 2 * (x < 206 ? 1 : 0);
    const gap = c.pos.distanceTo(look);
    c.focus = gap;
    c.lens = E * mix(0.004, 0.010, back) * (x > 190 ? mix(1, 0.2, step(x, 190, 200)) : 1);
    c.near = Math.max(E * 0.02, 1e-4);
    c.far = Math.max(E * 6, 20);
    c.aim(s, stage);

    // ---- The button. ----
    const t = x - S.hit;
    this.face.u.t.value = t;
    this.face.u.k.value = 1 - step(x, 128, 150);
    this.face.visible = x < 150;
    const ringR = 0.01 + 9.5 * Math.max(0, x - 125.6) + 0.55 * Math.max(0, x - 127) ** 2;
    this.mask.scale.setScalar(1);
    this.label.clipTo(this.mask, ringR * 2, ringR * 2, ringR);
    const press = x < 126 ? 1 : 1 - spring((x - 126) / FPS, 4.2, 0.42);
    w.go.scale.setScalar(1 - 0.07 * press);

    // ---- The wave it sends through the window, and one more from the light when it comes on. ----
    const first = x < S.live + 25;
    const r = first ? 30 * (x - 126) + 6 : 26 * (x - 150);
    wave.at.value.set(first ? go.x : 0, first ? go.y : 0, 0, r);
    // It starts flat, under the camera's nose, and stands up as it leaves the button.
    const up = first ? smooth(span(r, 30, 260)) : 1;
    wave.how.value.set(x < 126 || x > 178 ? 0 : first ? 30 * up * Math.exp(-r / 420) : 9 * Math.exp(-r / 260), first ? mix(46, 105, span(r, 0, 600)) : 58, first ? 1.5 : 1.2, 1);
    for (const p of w.bits) {
      const d = Math.hypot(p.home.x - this.home.x - go.x, p.home.y - this.home.y - go.y);
      const at = (x - 127 - d / 30) / FPS;
      const hop = at > 0 ? ring(at, 2.6, 7) : 0;
      p.position.z = p.home.z + 26 * hop;
      if (p !== w.go && p !== w.stop) p.scale.setScalar(1 + 0.05 * hop);
    }

    // ---- Going live, on the beat: the cards turn over. ----
    const on = x >= 150;
    const flip = (k) => { const u = clamp((x - 150 - k) / 11); return u <= 0 ? 0 : u >= 1 ? 1 : outBack(u, 1.4); };
    const turn = (front, behind, k) => {
      const a = flip(k) * Math.PI;
      front.visible = a < Math.PI / 2;
      behind.visible = a >= Math.PI / 2;
      front.rotation.x = -a;
      behind.rotation.x = Math.PI - a;
      const lift = Math.sin(clamp(a, 0, Math.PI)) * 22;
      front.position.z = front.home.z + lift + (front.position.z - front.home.z);
      behind.position.z = behind.home.z + lift;
    };
    turn(w.go, w.stop, 0);
    turn(w.idle[0], w.live[0], 2);
    turn(w.idle[1], w.live[1], 4);
    w.live[2].visible = w.live[1].visible;
    w.live[2].rotation.x = w.live[1].rotation.x;
    w.live[2].position.z = w.live[1].position.z;
    const slide = outExpo(span(x, 151, 162));
    w.dot.fade(on ? 1 : 0);
    w.liveText.fade(slide);
    w.liveText.position.x = 29.4 - 50 - 9 * (1 - slide);
    w.clocks.visible = x > 153;
    w.clock('0:00');
    w.paused.visible = false;
    w.hear(0.55 + 0.45 * Math.abs(Math.sin((x - 100) * Math.PI / 12.5)) * (0.6 + 0.4 * Math.sin(x * 0.9)));
    this.tea.set({});

    // ---- The pearl. ----
    const h = mix(13.65, 0, f) + 4 * 150 * f * (1 - f) * mix(0.35, 1, f);
    const p = pearl;
    const R = mix(0.9, 3.5, outQuad(f)) * mix(1, 2.6, Math.sin(Math.PI * f));
    this.pearl.position.set(p.x, p.y, h + R * 0.6);
    this.pearl.radius(R);
    this.under.position.set(p.x + h * 0.16, p.y - h * 0.20, 0.5);
    this.under.scale.setScalar(R * 0.23 + h * 0.012);
    this.under.fade(on ? 0 : 0.75 / (1 + h * 0.022));
    this.pearl.visible = !on;
    w.dot.scale.setScalar(on ? 1 + 1.6 * Math.exp(-(x - 150) / 3.2) : 1);
    const go2 = outCubic(span(x, 150, 168));
    this.pulse.scale.setScalar(4 + 74 * go2);
    this.pulse.position.z = 1;
    this.pulse.fade(on ? 0.9 * (1 - go2) : 0);
    this.beads.forEach((m, i) => { const k = x - 124; const q = 1 - Math.exp(-k / 22); m.position.set(go.x + m.v[0] * 22 * q, go.y + m.v[1] * 22 * q - 0.010 * k * k, m.v[2] * 22 * q + 6); m.visible = x > 127 && x < 190; m.scale.setScalar(step(x, 127, 136)); });

    this.words.visible = x > 184;
    this.haze.forEach((m) => { m.visible = x < 200; });
    this.win.visible = x < 203;
    settle(this.scene);
    if (!over) stage.clear(lin(0x08080a));
    stage.renderer.setRenderTarget(stage.sample);
    stage.renderer.render(this.scene, c.c);
    wave.how.value.x = 0;
  }
}

// The camera and the film stock. Every frame is the average of many complete pictures, each taken at a
// slightly different time, through a different point of the lens, with the lights moved a little. That
// one trick gives motion blur, depth of field, soft shadows and smooth edges, all of them real.
import * as THREE from 'three';
import { FPS, W, H } from '../timing.js';
import { halton } from './ease.js';

export const VERT = /* glsl */ `
out vec2 vUv;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
tri.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);

/** A shader that covers the whole frame. */
export class Pass {
  constructor(frag, uniforms = {}, options = {}) {
    this.u = uniforms;
    this.material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: `precision highp float; precision highp int; in vec2 vUv; out vec4 o;\n${frag}`, uniforms, depthTest: false, depthWrite: false, ...options });
    this.mesh = new THREE.Mesh(tri, this.material);
    this.mesh.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.mesh);
    this.cam = new THREE.Camera();
  }
  draw(renderer, target) {
    renderer.setRenderTarget(target);
    renderer.render(this.scene, this.cam);
  }
}

const target = (w, h, type, filter = THREE.LinearFilter, depth = false) => new THREE.WebGLRenderTarget(w, h, { type, format: THREE.RGBAFormat, minFilter: filter, magFilter: filter, depthBuffer: depth, stencilBuffer: false, generateMipmaps: false, colorSpace: THREE.NoColorSpace });

const ADD = { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor };

const LEVELS = 6;

export class Stage {
  constructor(canvas, width, height, scale = 1) {
    this.width = width;
    this.height = height;
    this.scale = scale;
    this.w = Math.round(width * scale);
    this.h = Math.round(height * scale);
    const r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    r.setPixelRatio(1);
    r.setSize(this.w, this.h, false);
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping;
    r.autoClear = false;
    r.info.autoReset = true;
    this.renderer = r;
    this.stills = new Map();
    this.wide = 1;
    this.sample = target(this.w, this.h, THREE.HalfFloatType, THREE.NearestFilter, true);
    this.extra = target(this.w, this.h, THREE.HalfFloatType, THREE.LinearFilter, true);
    this.sum = target(this.w, this.h, THREE.FloatType, THREE.NearestFilter);
    this.glow = [];
    this.glowUp = [];
    for (let i = 0; i < LEVELS; i++) {
      const w = Math.max(2, Math.round(this.width / 2 ** (i + 1)));
      const h = Math.max(2, Math.round(this.height / 2 ** (i + 1)));
      this.glow.push(target(w, h, THREE.HalfFloatType));
      this.glowUp.push(target(w, h, THREE.HalfFloatType));
    }
    this.add = new Pass('uniform sampler2D a; uniform float k; void main() { o = min(max(texelFetch(a, ivec2(gl_FragCoord.xy), 0), 0.0), 60.0) * k; }', { a: { value: this.sample.texture }, k: { value: 1 } }, ADD);
    this.copy = new Pass('uniform sampler2D a; uniform float k; void main() { o = vec4(texture(a, vUv).rgb * k, 1.0); }', { a: { value: null }, k: { value: 1 } });
    this.down = new Pass(/* glsl */ `
      uniform sampler2D a; uniform vec2 px; uniform float first; uniform float knee;
      vec3 t(vec2 d) { vec3 c = textureLod(a, vUv + d * px, 0.0).rgb; if (first > 0.5) { float m = max(c.r, max(c.g, c.b)); c *= max(m - knee, 0.0) / max(m, 1e-4); c = min(c, 12.0); } return c; }
      void main() {
        vec3 c = t(vec2(0)) * 0.125;
        c += (t(vec2(-1,-1)) + t(vec2(1,-1)) + t(vec2(-1,1)) + t(vec2(1,1))) * 0.125;
        c += (t(vec2(-2,0)) + t(vec2(2,0)) + t(vec2(0,-2)) + t(vec2(0,2))) * 0.0625;
        c += (t(vec2(-2,-2)) + t(vec2(2,-2)) + t(vec2(-2,2)) + t(vec2(2,2))) * 0.03125;
        o = vec4(c, 1.0);
      }`, { a: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 }, knee: { value: 1 } });
    this.up = new Pass(/* glsl */ `
      uniform sampler2D a, b; uniform vec2 px; uniform float mixIn;
      vec3 t(vec2 d) { return textureLod(a, vUv + d * px, 0.0).rgb; }
      void main() {
        vec3 c = t(vec2(0)) * 4.0 + (t(vec2(-1,0)) + t(vec2(1,0)) + t(vec2(0,-1)) + t(vec2(0,1))) * 2.0 + t(vec2(-1,-1)) + t(vec2(1,-1)) + t(vec2(-1,1)) + t(vec2(1,1));
        o = vec4(c / 16.0 * mixIn + textureLod(b, vUv, 0.0).rgb, 1.0);
      }`, { a: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, mixIn: { value: 1 } });
    this.print = new Pass(/* glsl */ `
      uniform sampler2D a, g; uniform vec2 res; uniform float frame, bloom, grain, vig, fringe, fade, scale; uniform vec3 fadeTo;
      float h(vec3 p) { p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
      vec3 enc(vec3 c) { return mix(12.92 * c, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
      vec3 at(vec2 uv) { return texture(a, uv).rgb; }
      void main() {
        vec2 c = vUv - 0.5; c.x *= res.x / res.y;
        float r2 = dot(c, c);
        vec3 col = at(vUv);
        if (fringe > 0.0) { vec2 d = (vUv - 0.5) * r2 * fringe; col.r = at(vUv + d).r; col.b = at(vUv - d).b; }
        col += texture(g, vUv).rgb * bloom;
        col *= 1.0 - vig * smoothstep(0.15, 1.25, r2);
        // Light that is too bright for the screen turns white, as it does on film, instead of clipping.
        float over = max(max(col.r, max(col.g, col.b)) - 1.0, 0.0);
        col = min(col + over * 0.35, 1.0);
        col = mix(col, fadeTo, fade);
        vec3 s = enc(col);
        vec2 q = floor(gl_FragCoord.xy / scale);
        float n = h(vec3(q, frame)) + h(vec3(q + 71.3, frame)) - 1.0;
        float l = dot(s, vec3(0.3, 0.59, 0.11));
        s += n * grain * mix(1.0, 0.35, l);
        s += (h(vec3(gl_FragCoord.xy, frame + 9.0)) + h(vec3(gl_FragCoord.yx + 31.7, frame)) - 1.0) / 255.0;
        o = vec4(s, 1.0);
      }`, { a: { value: this.sum.texture }, g: { value: null }, res: { value: new THREE.Vector2(this.w, this.h) }, frame: { value: 0 }, bloom: { value: 0.1 }, grain: { value: 0.02 }, vig: { value: 0.2 }, fringe: { value: 0 }, fade: { value: 0 }, fadeTo: { value: new THREE.Color(0, 0, 0) }, scale: { value: scale } });
    this.sum.texture.minFilter = this.sum.texture.magFilter = THREE.LinearFilter;
  }

  /** Draws the frame at `t` seconds. `quality` scales the number of pictures it is made of. */
  frame(t, film, quality = 1) {
    const r = this.renderer;
    const whole = Math.floor(t * FPS + 1e-6);
    const n = Math.max(1, Math.round(film.samples(whole) * quality));
    r.setRenderTarget(this.sum);
    r.setClearColor(0x000000, 0);
    r.clear(true, false, false);
    this.add.u.k.value = 1 / n;
    const shutter = film.shutter ? film.shutter(whole) : 0.55;
    for (let i = 0; i < n; i++) {
      film.draw(picture(i, n, whole, shutter), this);
      // A shot that asked for a still of another one has used this for it.
      this.add.u.k.value = 1 / n;
      this.add.draw(r, this.sum);
    }
    const p = film.print(whole);
    this.bloom(p.knee ?? 1);
    const u = this.print.u;
    u.g.value = this.glowUp[0].texture;
    u.frame.value = whole;
    u.bloom.value = p.bloom ?? 0.1;
    u.grain.value = p.grain ?? 0.018;
    u.vig.value = p.vig ?? 0.15;
    u.fringe.value = p.fringe ?? 0;
    u.fade.value = p.fade ?? 0;
    this.print.draw(r, null);
    return n;
  }

  /**
   * Frame `f` of a shot as a texture, in light, before grain and glow, so that it can be a thing in another shot: a card, a page, the
   * screen of a phone. Made of `n` pictures the first time and then kept. Ask for it before you draw anything else in `draw`.
   * There is no pointer in it, unless `hand` is true. `wide` shows that many times more of the shot's world on every side: for a
   * picture in a round hole, what is above and below the frame.
   */
  still(shot, f, n = 96, hand = false, wide = 1) {
    const all = this.stills.get(shot) ?? this.stills.set(shot, new Map()).get(shot);
    const key = wide === 1 ? f : `${f}, ${wide} times as wide`;
    if (!all.has(key)) {
      const r = this.renderer;
      const was = this.bare;
      const wideWas = this.wide;
      this.bare = !hand;
      this.wide = wide;
      const sum = target(this.w, this.h, THREE.FloatType, THREE.NearestFilter);
      const to = new THREE.WebGLRenderTarget(this.w, this.h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false, colorSpace: THREE.NoColorSpace });
      to.texture.anisotropy = 8;
      r.setRenderTarget(sum);
      r.setClearColor(0x000000, 0);
      r.clear(true, false, false);
      for (let i = 0; i < n; i++) {
        shot.draw(picture(i, n, f, 0), this);
        this.add.u.k.value = 1 / n;
        this.add.draw(r, sum);
      }
      this.copy.u.a.value = sum.texture;
      this.copy.u.k.value = 1;
      this.copy.draw(r, to);
      sum.dispose();
      this.bare = was;
      this.wide = wideWas;
      all.set(key, to);
    }
    return all.get(key).texture;
  }
  /** Lets go of a still that has been copied somewhere else. */
  forget(shot, f) { const all = this.stills.get(shot); all?.get(f)?.dispose(); all?.delete(f); }

  bloom(knee) {
    const r = this.renderer;
    let src = this.sum;
    for (let i = 0; i < LEVELS; i++) {
      this.down.u.a.value = src.texture;
      this.down.u.px.value.set(1 / this.glow[i].width / 2, 1 / this.glow[i].height / 2);
      this.down.u.first.value = i === 0 ? 1 : 0;
      this.down.u.knee.value = knee;
      this.down.draw(r, this.glow[i]);
      src = this.glow[i];
    }
    let last = this.glow[LEVELS - 1];
    for (let i = LEVELS - 2; i >= 0; i--) {
      this.up.u.a.value = last.texture;
      this.up.u.b.value = this.glow[i].texture;
      this.up.u.px.value.set(1 / last.width, 1 / last.height);
      this.up.u.mixIn.value = 0.9;
      this.up.draw(r, this.glowUp[i]);
      last = this.glowUp[i];
    }
  }

  /** Clears the picture being taken to a linear colour. */
  clear(color, to = this.sample) {
    this.renderer.setRenderTarget(to);
    this.renderer.setClearColor(color, 1);
    this.renderer.clear(true, true, false);
  }
}

// Picture `i` of the `n` that make a frame.
const picture = (i, n, whole, shutter) => ({
  i, n, whole,
  // The shutter opens on the frame, so nothing from before a cut gets in.
  x: whole + shutter * ((i + 0.5) / n),
  px: [halton(i + 1, 5) - 0.5, halton(i + 1, 7) - 0.5],
  lens: disk(halton(i + 1, 2), halton(i + 1, 3)),
  light: [halton(i + 1, 11), halton(i + 1, 13)],
  sky: [halton(i + 1, 17), halton(i + 1, 3)],
  seed: halton(i + 1, 2),
});

// Even spread over a disc (Shirley and Chiu).
function disk(u, v) {
  const a = 2 * u - 1;
  const b = 2 * v - 1;
  if (a === 0 && b === 0) return [0, 0];
  const [r, th] = Math.abs(a) > Math.abs(b) ? [a, (Math.PI / 4) * (b / a)] : [b, Math.PI / 2 - (Math.PI / 4) * (a / b)];
  return [r * Math.cos(th), r * Math.sin(th)];
}

const V = THREE.Vector3;

/** A camera with a lens: `focus` is how far away things are sharp, `lens` how wide it is open. */
export class Cam {
  constructor(o = {}) {
    this.pos = new V(0, 0, 10);
    this.look = new V(0, 0, 0);
    this.up = new V(0, 1, 0);
    this.roll = 0;
    this.fov = 35;
    this.focus = 0;
    this.lens = 0;
    this.near = 0.05;
    this.far = 400;
    this.c = new THREE.PerspectiveCamera();
    this.right = new V();
    this.top = new V();
    this.front = new V();
    Object.assign(this, o);
  }
  /** Looks at a point from `d` away: `yaw` goes round it, `el` goes up. In radians. */
  orbit(x, y, z, d, yaw = 0, el = 0) {
    this.look.set(x, y, z);
    this.pos.set(x + Math.sin(yaw) * Math.cos(el) * d, y + Math.sin(el) * d, z + Math.cos(yaw) * Math.cos(el) * d);
    this.focus = d;
    return this;
  }
  /** Sets it up for one sample. */
  aim(s, stage) {
    const c = this.c;
    this.front.copy(this.look).sub(this.pos);
    const dist = this.front.length();
    this.front.normalize();
    this.right.crossVectors(this.front, this.up).normalize();
    this.top.crossVectors(this.right, this.front);
    if (this.roll) {
      const [a, b] = [Math.cos(this.roll), Math.sin(this.roll)];
      const r = this.right.clone();
      this.right.multiplyScalar(a).addScaledVector(this.top, b);
      this.top.multiplyScalar(a).addScaledVector(r, -b);
    }
    const f = this.focus || dist;
    const [lx, ly] = [s.lens[0] * this.lens, s.lens[1] * this.lens];
    const e = c.matrixWorld;
    e.makeBasis(this.right, this.top, this.front.clone().negate());
    const p = this.pos.clone().addScaledVector(this.right, lx).addScaledVector(this.top, ly);
    e.setPosition(p);
    c.matrixWorldInverse.copy(e).invert();
    c.matrixAutoUpdate = false;
    c.matrixWorldAutoUpdate = false;
    const y = 1 / Math.tan((this.fov * Math.PI) / 360) / (stage.wide ?? 1);
    const x = y / (stage.width / stage.height);
    const { near, far } = this;
    const m = c.projectionMatrix.elements;
    m.fill(0);
    m[0] = x;
    m[5] = y;
    // The lens moves, and what is in focus stays put. The pixel offset smooths the edges.
    m[8] = -(x * lx) / f + (2 * s.px[0] * 1.15) / stage.w;
    m[9] = -(y * ly) / f + (2 * s.px[1] * 1.15) / stage.h;
    m[10] = -(far + near) / (far - near);
    m[11] = -1;
    m[14] = (-2 * far * near) / (far - near);
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    return c;
  }
  /** Where a point lands in the frame, in pixels from the top left. */
  spot(v, stage) {
    const d = v.clone().sub(this.pos);
    const y = 1 / Math.tan((this.fov * Math.PI) / 360) / (stage.wide ?? 1);
    const z = d.dot(this.front);
    return [((d.dot(this.right) * y) / z / (stage.width / stage.height) * 0.5 + 0.5) * stage.width, (0.5 - (d.dot(this.top) * y) / z * 0.5) * stage.height];
  }
  /** How many pixels something of size `r` is when it is at `v`. */
  size(r, v, stage) { return (r * stage.height) / 2 / (stage.wide ?? 1) / Math.tan((this.fov * Math.PI) / 360) / Math.max(1e-3, v.clone().sub(this.pos).dot(this.front)); }
}

/** How far away a camera with this `fov` sees one unit as one pixel. Flat artwork in a 3D world stands here. */
export const full = (fov, h = H) => h / 2 / Math.tan((fov * Math.PI) / 360);

/** A camera for flat pictures. One unit is one pixel, the middle of the frame is 0, 0 and y goes up. */
export class Page {
  constructor() { this.c = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, -1000, 1000); this.x = 0; this.y = 0; this.zoom = 1; this.roll = 0; }
  aim(s, stage) {
    const c = this.c;
    c.position.set(this.x, this.y, 0);
    c.rotation.z = this.roll;
    c.zoom = this.zoom / (stage.wide ?? 1);
    c.updateMatrixWorld();
    c.updateProjectionMatrix();
    // The pixel offset smooths the edges.
    const e = c.projectionMatrix.elements;
    e[12] += (2 * s.px[0] * 1.1) / stage.w;
    e[13] += (2 * s.px[1] * 1.1) / stage.h;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    return c;
  }
}

/** A colour as a number, from 0x2563eb or '#2563eb'. */
const num = (hex) => {
  const n = typeof hex === 'string' ? parseInt(hex.replace('#', ''), 16) : hex;
  if (!(n >= 0)) throw new Error('A colour is missing here. Colours are numbers like 0x2563eb: is there a typo in the name of one?');
  return n;
};
/** Linear light from an sRGB hex. */
export const lin = (hex) => {
  const h = num(hex);
  const c = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return new THREE.Color().setRGB(c((h >> 16) & 255), c((h >> 8) & 255), c(h & 255), THREE.LinearSRGBColorSpace);
};
/** `a` over `b` by `k`, mixed the way design tools do, as a hex. */
export const over = (a, b, k) => {
  const [p, q] = [num(a), num(b)];
  const m = (s) => Math.round(((q >> s) & 255) + (((p >> s) & 255) - ((q >> s) & 255)) * k);
  return (m(16) << 16) | (m(8) << 8) | m(0);
};

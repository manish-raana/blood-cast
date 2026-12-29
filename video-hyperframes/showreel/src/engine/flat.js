// Flat things in space: rounded boxes, rings, soft shadows, icons, balls and type, all unlit. This is what
// windows are made of. Positions are given the way the app lays things out: from the top left, y downwards.
import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { lin } from './stage.js';
import { line as typeLine, metrics } from './type.js';
import { outline, LENS } from './mark.js';

const PRE = { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };

/** A wave that passes over everything made here: its middle and radius, then height, width and light. */
export const wave = { at: { value: new THREE.Vector4() }, how: { value: new THREE.Vector4(0, 1, 1, 0) } };

const CLIP = /* glsl */ `
uniform mat4 clipM[3]; uniform vec4 clipB[3]; // half width, half height, radius, on
uniform vec4 waveAt, waveHow;
in vec3 vW;
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void clip() { for (int i = 0; i < 3; i++) if (clipB[i].w > 0.5) { vec2 c = (clipM[i] * vec4(vW, 1.0)).xy; if (box(c, clipB[i].xy, clipB[i].z) > 0.0) discard; } }
// The light catches the front of the wave.
vec3 lit(vec3 c) {
  if (waveHow.x == 0.0) return c;
  vec2 v = vW.xy - waveAt.xy; float r = length(v); float d = (r - waveAt.w) / waveHow.y;
  float slope = -exp(-d * d) * (2.0 * d * cos(d * 1.4) + 1.4 * sin(d * 1.4)) * waveHow.x / waveHow.y;
  float k = slope * dot(v / max(r, 1e-3), vec2(-0.6, 0.8)) * waveHow.z;
  return max(c * (1.0 + k) + vec3(1.0, 0.95, 0.94) * max(k, 0.0) * 0.05, 0.0);
}`;

const WAVE = /* glsl */ `
uniform vec4 waveAt, waveHow;
vec3 swell(vec3 w) {
  if (waveHow.x == 0.0) return w;
  float d = (distance(w.xy, waveAt.xy) - waveAt.w) / waveHow.y;
  w.z += waveHow.x * exp(-d * d) * cos(d * 1.4);
  return w;
}`;

const boxVert = /* glsl */ `
uniform vec2 size; uniform float grow; out vec2 p; out vec3 vW;
${WAVE}
void main() { p = position.xy * (size + 2.0 * grow); vec4 w = modelMatrix * vec4(p, 0.0, 1.0); w.xyz = swell(w.xyz); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

const boxFrag = /* glsl */ `
precision highp float;
uniform vec2 size; uniform float r, rim, blur, alpha, turn, hole; uniform vec4 fill, fill2, edge; uniform vec2 dir;
in vec2 p; out vec4 o;
${CLIP}
float erf(float x) { float a = abs(x); float t = 1.0 / (1.0 + 0.47047 * a); float y = 1.0 - t * (0.3480242 + t * (-0.0958798 + t * 0.7478556)) * exp(-a * a); return sign(x) * y; }
vec3 enc(vec3 c) { return mix(12.92 * c, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
vec3 dec(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
void main() {
  clip();
  float d = box(p, size * 0.5, r);
  vec4 c = fill;
  if (dir != vec2(0.0)) { float k = clamp(dot(p / size, dir) + 0.5, 0.0, 1.0); c = vec4(dec(mix(enc(fill.rgb), enc(fill2.rgb), k)), mix(fill.a, fill2.a, k)); }
  if (blur > 0.0) c.a *= 0.5 - 0.5 * erf(d / blur * 1.1);
  else {
    if (d > 0.0) discard;
    if (hole > 0.0 && d < -hole) discard;
    // A ring that is only drawn part of the way round, from the top, clockwise.
    if (turn < 1.0) { float a = atan(p.x, p.y) / 6.2831853; if (a < 0.0) a += 1.0; float mid = min(size.x, size.y) * 0.5 - hole * 0.5; vec2 e = mid * vec2(sin(turn * 6.2831853), cos(turn * 6.2831853)); if (turn <= 0.0 || (a > turn && length(p - e) > hole * 0.5 && length(p - vec2(0.0, mid)) > hole * 0.5)) discard; }
    if (d > -rim) c = vec4(mix(c.rgb, edge.rgb, edge.a), max(c.a, edge.a));
  }
  c.a *= alpha;
  o = vec4(lit(c.rgb) * c.a, c.a);
}`;

const typeVert = /* glsl */ `
out vec3 vW; ${WAVE}
void main() { vec4 w = modelMatrix * vec4(position, 1.0); w.xyz = swell(w.xyz); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const typeFrag = /* glsl */ `
precision highp float; uniform vec4 fill; uniform float alpha; out vec4 o;
${CLIP}
void main() { clip(); float a = fill.a * alpha; o = vec4(lit(fill.rgb) * a, a); }`;

const unit = new THREE.PlaneGeometry(1, 1);
const fine = new THREE.PlaneGeometry(1, 1, 40, 32);
const v4 = (hex, a = 1) => { const c = lin(hex); return new THREE.Vector4(c.r, c.g, c.b, a); };

let order = 0;
const shared = () => ({ clipM: { value: [0, 1, 2].map(() => new THREE.Matrix4()) }, clipB: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, waveAt: wave.at, waveHow: wave.how });

function mesh(geo, vertexShader, fragmentShader, u, o) {
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms: u, depthTest: o.depth ?? false, depthWrite: o.depth ?? false, side: THREE.DoubleSide, ...PRE }));
  m.renderOrder = order++;
  m.frustumCulled = false;
  m.u = u;
  m.fade = (a) => { u.alpha.value = a; m.visible = a > 0.002; return m; };
  return m;
}

/** A rounded box centred on its own origin. */
export function box(w, h, o = {}) {
  const u = {
    ...shared(),
    size: { value: new THREE.Vector2(w, h) }, r: { value: o.r ?? 0 }, rim: { value: o.rim ?? 0 }, blur: { value: o.blur ?? 0 }, grow: { value: (o.blur ?? 0) * 1.6 },
    alpha: { value: o.alpha ?? 1 }, turn: { value: o.turn ?? 1 }, hole: { value: o.hole ?? 0 },
    fill: { value: v4(o.fill ?? 0xffffff, o.a ?? 1) }, fill2: { value: v4(o.fill2 ?? o.fill ?? 0xffffff, o.a2 ?? o.a ?? 1) }, edge: { value: v4(o.edge ?? 0xffffff, o.edgeA ?? 0.08) },
    dir: { value: new THREE.Vector2(...(o.dir ?? [0, 0])) },
  };
  const m = mesh(o.fine ? fine : unit, boxVert, boxFrag, u, o);
  m.size = (a, b) => { u.size.value.set(a, b); return m; };
  m.soft = (b) => { u.blur.value = b; u.grow.value = b * 1.6; return m; };
  return m;
}
/** A disc, or a ring when `hole` (its thickness) is given. */
export const disc = (r, o = {}) => box(r * 2, r * 2, { r, ...o });

/** A line of type; its origin is the start of the baseline (or the middle or end, by `align`). */
export function type(face, text, size, hex, o = {}) {
  const geo = o.geo ?? typeLine(face, text, { size, align: o.align ?? 0, track: o.track ?? 0, n: o.n ?? 4 });
  const m = mesh(geo, typeVert, typeFrag, { ...shared(), fill: { value: v4(hex, o.a ?? 1) }, alpha: { value: o.alpha ?? 1 } }, o);
  m.width = geo.userData.width;
  return m;
}

/** Any flat geometry in one colour. */
export const shape = (geo, hex, o = {}) => type('', '', 1, hex, { ...o, geo });

const poly = (pts) => { const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1]))); return new THREE.ShapeGeometry(s, 1); };
let dropGeo;
/** The mark, `r` being the radius of its round part. */
export const dropShape = (r, hex, o = {}) => { dropGeo ??= poly(outline(40)); const m = shape(dropGeo, hex, o); m.scale.setScalar(r); return m; };
export { LENS };

const loader = new SVGLoader();
const drawn = new Map();
/** An icon from svg markup on a 24 by 24 grid, its middle at the origin. */
export function icon(svg, size, hex, o = {}) {
  if (!drawn.has(svg)) {
    const pos = [];
    for (const path of loader.parse(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${svg}</svg>`).paths) {
      const st = path.userData.style;
      const add = (g) => { if (!g) return; const q = g.index ? g.toNonIndexed() : g; const a = q.attributes.position; for (let i = 0; i < a.count; i++) pos.push((a.getX(i) - 12) / 24, (12 - a.getY(i)) / 24, 0); };
      if (st.fill && st.fill !== 'none') for (const s of path.toShapes()) add(new THREE.ShapeGeometry(s, 12));
      if (st.stroke && st.stroke !== 'none') for (const sub of path.subPaths) add(SVGLoader.pointsToStroke(sub.getPoints(12), st, 8));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    drawn.set(svg, g);
  }
  const m = shape(drawn.get(svg), hex, o);
  m.scale.setScalar(size);
  return m;
}

/** A pearl: a ball that is always lit from the top left. */
export function ball(r, o = {}) {
  const u = { ...shared(), R: { value: r }, alpha: { value: 1 }, tint: { value: v4(o.tint ?? 0xff3b30, o.mix ?? 0) }, flat_: { value: o.flat ?? 0 }, squash: { value: new THREE.Vector2(1, 1) } };
  const m = mesh(unit, /* glsl */ `uniform float R; uniform vec2 squash; out vec2 q; out vec3 vW; ${WAVE}
    void main() { q = position.xy * 2.0; vec4 c = viewMatrix * modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); vW = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; c.xy += q * R * length(modelMatrix[0].xyz) * squash; gl_Position = projectionMatrix * c; }`, /* glsl */ `
    precision highp float; in vec2 q; out vec4 o; uniform float alpha, flat_; uniform vec4 tint; ${CLIP}
    void main() {
      clip(); float d = dot(q, q); if (d > 1.0) discard;
      vec3 n = vec3(q, sqrt(1.0 - d));
      float l = clamp(0.5 + 0.5 * dot(n, normalize(vec3(-0.55, 0.70, 0.52))), 0.0, 1.0);
      float edge = pow(clamp(1.0 - n.z, 0.0, 1.0), 2.2);
      vec3 c = mix(vec3(0.62, 0.40, 0.38), vec3(1.22, 1.19, 1.16), smoothstep(0.10, 0.80, l));
      c = mix(c, vec3(1.0, 0.30, 0.25), edge * 0.35 * (1.0 - l));
      vec3 h = normalize(vec3(-0.5, 0.72, 0.48)); float s = pow(max(dot(n, h), 0.0), 60.0);
      vec3 red = tint.rgb * mix(0.34, 1.06, smoothstep(0.05, 0.80, l)) + vec3(1.0, 0.85, 0.82) * s * 0.7;
      c = mix(c, red, tint.a);
      c = mix(c, mix(vec3(1.0), tint.rgb, tint.a), flat_);
      o = vec4(c * alpha, alpha);
    }`, u, o);
  m.radius = (v) => { u.R.value = v; return m; };
  return m;
}

/** An area `w` by `h`, centred on its origin, that things are placed in from the top left. */
export class Panel extends THREE.Group {
  constructor(w, h) { super(); this.w = w; this.h = h; }
  put(m, x, y, z = 0) { m.position.set(x - this.w / 2, this.h / 2 - y, z); this.add(m); return m; }
  at(x, y, z = 0) { return new THREE.Vector3(x - this.w / 2, this.h / 2 - y, z); }
  box(x, y, w, h, o = {}) { return this.put(box(w, h, o), x + w / 2, y + h / 2, o.z ?? 0); }
  disc(x, y, r, o = {}) { return this.put(disc(r, o), x, y, o.z ?? 0); }
  /** `y` is the middle of the line, as the app centres its text. */
  text(face, s, size, x, y, hex, o = {}) { const m = metrics(face); return this.put(type(face, s, size, hex, o), x, y + (m.cap * size) / 2, o.z ?? 0); }
  icon(svg, size, x, y, hex, o = {}) { return this.put(icon(svg, size, hex, o), x, y, o.z ?? 0); }
  panel(x, y, w, h, z = 0) { return this.put(new Panel(w, h), x + w / 2, y + h / 2, z); }
  /** Everything inside is cut to a rounded box around `node`. */
  clipTo(node, w, h, r) { this.clip = { node, w, h, r }; return this; }
}

const inv = new THREE.Matrix4();
/** Places everything, and hands each clipped group's box to what is inside it. Call after moving things. */
export function settle(root) {
  root.updateMatrixWorld(true);
  // Up to three boxes can be inside one another.
  const walk = (n, list) => {
    if (n.clip) { inv.copy(n.clip.node.matrixWorld).invert(); list = [...list.slice(-2), { m: inv.clone(), b: [n.clip.w / 2, n.clip.h / 2, n.clip.r, 1] }]; }
    if (n.u?.clipB) for (let i = 0; i < 3; i++) { const c = list[i]; if (c) { n.u.clipM.value[i].copy(c.m); n.u.clipB.value[i].set(...c.b); } else n.u.clipB.value[i].w = 0; }
    for (const k of n.children) walk(k, list);
  };
  walk(root, []);
}

// Solid things in a photo studio. For every sample the key lamp is somewhere else on its own area, and the
// sky is two other directions, each with a real shadow. Together they are soft light.
import * as THREE from 'three';
import { lin } from './stage.js';
import { NOISE } from './glsl.js';

const depthMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide,
  vertexShader: `void main() { mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = m * instanceMatrix;
  #endif
  gl_Position = projectionMatrix * viewMatrix * m * vec4(position, 1.0); }`,
  fragmentShader: 'precision highp float; out vec4 o; void main() { o = vec4(gl_FragCoord.z, 0.0, 0.0, 1.0); }' });

const VERT = /* glsl */ `
uniform float flip; uniform vec2 rough; out vec3 vN, vW, vP, vO, vC; out vec2 vT; out mat3 vM;
void main() {
  mat4 m = modelMatrix;
  vC = vec3(1.0); vP = position; vO = normal; vT = uv;
  #ifdef USE_INSTANCING
  m = m * instanceMatrix;
  #endif
  #ifdef USE_INSTANCING_COLOR
  vC = instanceColor;
  #endif
  vec4 w = m * vec4(position, 1.0);
  vM = transpose(inverse(mat3(m)));
  vN = normalize(vM * normal);
  vW = w.xyz;
  // The floor's mirror image, a little out of true for every sample, so it is soft.
  if (flip < 0.0) { w.xz += rough * w.y; w.y = -w.y; }
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// How much of the key lamp gets here, if it lights only the space round one point. With a reach below zero it is a follow spot:
// a beam with a crisp edge, that wide where it hits the point, from a lamp 17 away.
const POOL = `float near() { vec3 d = vW - pool.xyz; if (pool.w >= 0.0) return pool.w > 0.0 ? exp(-dot(d, d) / (pool.w * pool.w)) : 1.0;
  float a = dot(d, keyL), r = length(d - a * keyL), w = -pool.w * max(0.1, 1.0 - a / 17.0); return smoothstep(w * 1.025, w * 0.965, r) * (0.80 + 0.20 * smoothstep(w * 0.98, w * 0.60, r)); }`;

const FRAG = ({ paint, glsl = '' }) => /* glsl */ `
precision highp float;
in vec3 vN, vW, vP, vO, vC; in vec2 vT; in mat3 vM; out vec4 o;
uniform vec3 color, side; uniform float gloss, glow, flip, sided;
uniform vec3 keyL, keyC, skyC, floorC, eye, haze; uniform vec3 skyL[2]; uniform mat4 mat[3]; uniform sampler2D map[3]; uniform float texel, fogAt; uniform vec4 pool;
${POOL}
float shadow(sampler2D m, mat4 k, vec3 n, vec3 l) {
  vec4 q = k * vec4(vW + n * 0.012 + l * 0.006, 1.0);
  vec3 c = q.xyz * 0.5 + 0.5;
  if (any(lessThan(c, vec3(0.0))) || any(greaterThan(c, vec3(1.0)))) return 1.0;
  return texture(m, c.xy).r < c.z - 0.0006 ? 0.0 : 1.0;
}
${paint ? NOISE : ''} ${glsl}
float shine, light; vec3 tilt; vec4 mist;
vec3 paint(vec3 c, vec3 p, vec3 n, vec2 uv) { ${paint ?? 'return c;'} }
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(eye - vW);
  bool back = dot(n, v) < 0.0 && flip > 0.0;
  shine = gloss; light = glow; tilt = vec3(0.0); mist = vec4(0.0, 0.0, 0.0, 1.0);
  vec3 base = paint(mix(color, side, sided * smoothstep(0.9, 0.6, abs(normalize(vO).z))) * vC, vP, normalize(vO), vT);
  if (tilt != vec3(0.0)) n = normalize(vM * (normalize(vO) + tilt));
  if (back) n = -n;
  float k = clamp(dot(n, keyL), 0.0, 1.0); if (k > 0.0) k *= shadow(map[0], mat[0], n, keyL) * near();
  float s = 0.0;
  float a = max(dot(n, skyL[0]), 0.0); if (a > 0.0) s += a * shadow(map[1], mat[1], n, skyL[0]);
  float b = max(dot(n, skyL[1]), 0.0); if (b > 0.0) s += b * shadow(map[2], mat[2], n, skyL[1]);
  vec3 e = keyC * k + skyC * s + floorC * (0.5 - 0.5 * n.y) * mix(0.55, 1.0, clamp(vW.y * 0.7, 0.0, 1.0));
  vec3 c = base * e;
  // A clear coat that mirrors the white room.
  float f = 0.035 + 0.965 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0);
  vec3 r = reflect(-v, n);
  float room = 0.28 + 0.72 * smoothstep(-0.2, 0.9, r.y);
  c = mix(c, haze * room, f * shine) + keyC * pow(clamp(dot(r, keyL), 0.0, 1.0), 90.0) * shine * 1.5 * near();
  c = mix(c, base, light);
  o = vec4(c * mist.a + mist.rgb, 1.0);
}`;

const FLOOR = /* glsl */ `
precision highp float;
in vec3 vN, vW; out vec4 o;
uniform vec3 color, keyL, keyC, skyC, eye, haze; uniform vec3 skyL[2]; uniform mat4 mat[3]; uniform sampler2D map[3]; uniform float fogAt, mirror; uniform vec4 pool;
${POOL}
float shadow(sampler2D m, mat4 k) { vec4 q = k * vec4(vW, 1.0); vec3 c = q.xyz * 0.5 + 0.5; if (any(lessThan(c, vec3(0.0))) || any(greaterThan(c, vec3(1.0)))) return 1.0; return texture(m, c.xy).r < c.z - 0.0009 ? 0.0 : 1.0; }
void main() {
  vec3 e = keyC * max(keyL.y, 0.0) * shadow(map[0], mat[0]) * near() + skyC * (max(skyL[0].y, 0.0) * shadow(map[1], mat[1]) + max(skyL[1].y, 0.0) * shadow(map[2], mat[2]));
  float d = distance(eye.xz, vW.xz);
  vec3 c = mix(color * e, haze, smoothstep(fogAt * 0.35, fogAt, d));
  float f = 0.05 + 0.95 * pow(1.0 - clamp(normalize(eye - vW).y, 0.0, 1.0), 5.0);
  o = vec4(c, 1.0 - mirror * f * (1.0 - smoothstep(fogAt * 0.35, fogAt, d)));
}`;

export class Lit {
  constructor(size = 1536) {
    this.ghosts = [];
    this.scene = new THREE.Scene();
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.maps = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(size, size, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true, generateMipmaps: false }));
    this.eyes = [0, 1, 2].map(() => new THREE.OrthographicCamera());
    this.u = {
      keyL: { value: new THREE.Vector3(0, 1, 0) }, keyC: { value: new THREE.Color(0.5, 0.5, 0.5) }, skyC: { value: new THREE.Color(0.46, 0.46, 0.47) }, floorC: { value: new THREE.Color(0.40, 0.40, 0.41) },
      skyL: { value: [new THREE.Vector3(), new THREE.Vector3()] }, mat: { value: [0, 1, 2].map(() => new THREE.Matrix4()) }, map: { value: this.maps.map((m) => m.texture) },
      eye: { value: new THREE.Vector3() }, haze: { value: new THREE.Color(0.93, 0.93, 0.94) }, fogAt: { value: 46 }, flip: { value: 1 }, rough: { value: new THREE.Vector2() }, mirror: { value: 0.75 }, texel: { value: 1 / size }, pool: { value: new THREE.Vector4(0, 0, 0, 0) },
    };
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FLOOR, transparent: true, uniforms: { ...this.u, flip: { value: 1 }, color: { value: new THREE.Color(0.97, 0.97, 0.975) } }, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    this.floor.renderOrder = 10;
    this.ground = new THREE.Scene();
    this.ground.add(this.floor);
    this.from = new THREE.Vector3(-0.52, 0.80, 0.55).normalize();
    this.soft = 0.16;
  }
  /**
   * Another room: `haze` is what is behind everything, `floor` the ground, `light` how bright it is (1), `mirror` how polished (0.75).
   * For a dark room with one lamp: `key` is the lamp's colour, `sky` the colour of the light from everywhere else, and
   * `pool: [x, y, z, reach]` lets the lamp light only the space round a point. A reach below zero makes it a follow spot.
   */
  mood({ haze, floor, light, mirror, key, sky, pool } = {}) {
    if (haze !== undefined) this.u.haze.value.copy(lin(haze));
    if (floor !== undefined) this.floor.material.uniforms.color.value.copy(lin(floor));
    if (light !== undefined) { this.u.keyC.value.setScalar(0.5 * light); this.u.skyC.value.setScalar(0.46 * light); this.u.floorC.value.setScalar(0.40 * light); }
    if (key !== undefined) this.u.keyC.value.copy(lin(key)).multiplyScalar(0.5 * (light ?? 1));
    if (sky !== undefined) { this.u.skyC.value.copy(lin(sky)).multiplyScalar(0.46 * (light ?? 1)); this.u.floorC.value.copy(lin(sky)).multiplyScalar(0.40 * (light ?? 1)); }
    if (pool !== undefined) this.u.pool.value.set(...(pool || [0, 0, 0, 0]));
    if (mirror !== undefined) this.u.mirror.value = mirror;
    return this;
  }
  /**
   * How a thing looks. `side` is another colour for what doesn't face front or back. `gloss` is its clear coat: 0 is chalk, 0.25 (if you
   * say nothing) paper or bare wood, 0.5 satin paint, 1 lacquer or glass. `glow` makes it shine by itself. `paint` gives it a surface of its own, wood, paper, print: the body of a shader function that gets its colour
   * `c`, the place `p` and the direction `n` on the thing itself, in its own units, and `uv`, and returns a colour. In it you can
   * also set `shine` (its gloss there), `light` (its glow there) and `tilt` (which way the surface leans there: grain, weave,
   * scratches), and `mist`, what lies between it and the camera: vec4(light that is added, how much of the thing is left). `vW` is its
   * place in the room and `eye` the camera. noise() and fbm() are there. `glsl` goes in front of it and `uniforms` with it, for a
   * texture for instance.
   */
  material(hex, o = {}) {
    return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG(o), side: THREE.DoubleSide, uniforms: { ...this.u, ...o.uniforms, color: { value: lin(hex) }, side: { value: lin(o.side ?? hex) }, sided: { value: o.side === undefined ? 0 : 1 }, gloss: { value: o.gloss ?? 0.25 }, glow: { value: o.glow ?? 0 } } });
  }
  add(geo, hex, o) { const m = new THREE.Mesh(geo, this.material(hex, o)); m.frustumCulled = false; m.c = m.material.uniforms; this.root.add(m); return m; }
  /** `n` copies of one shape, drawn at once: `.setMatrixAt(i, matrix)` and `.setColorAt(i, color)`, then `.moved()`. */
  many(geo, hex, n, o) { const m = new THREE.InstancedMesh(geo, this.material(hex, o), n); m.frustumCulled = false; m.c = m.material.uniforms; m.moved = () => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; return m; }; this.root.add(m); return m; }

  /** Draws everything for one sample, lit around `middle` within `reach`. `back` may draw something behind it all. */
  render(s, stage, cam, middle, reach, back) {
    const r = stage.renderer;
    const U = this.u;
    this.root.updateMatrixWorld(true);
    // This sample's lamp, and its two bits of sky.
    const l = U.keyL.value.copy(this.from);
    const a = new THREE.Vector3(0, 1, 0).cross(l).normalize();
    const b = new THREE.Vector3().crossVectors(l, a);
    const [u, v] = s.light;
    const rr = Math.sqrt(u) * this.soft;
    l.addScaledVector(a, rr * Math.cos(6.2832 * v)).addScaledVector(b, rr * Math.sin(6.2832 * v)).normalize();
    const dome = (p, q, to) => { const y = 0.04 + 0.96 * p; const k = Math.sqrt(1 - y * y); to.set(k * Math.cos(6.2832 * q), y, k * Math.sin(6.2832 * q)); };
    dome((s.i + 0.5) / s.n, s.sky[0], U.skyL.value[0]);
    dome((s.i * 0.618034 + 0.37) % 1, s.sky[1], U.skyL.value[1]);
    // What glows, and what the lamp stands behind, throws no shadow.
    const ghosts = this.ghosts.filter((m) => m.visible);
    for (const m of ghosts) m.visible = false;
    this.scene.overrideMaterial = depthMat;
    [l, U.skyL.value[0], U.skyL.value[1]].forEach((d, i) => {
      const c = this.eyes[i];
      c.left = c.bottom = -reach;
      c.right = c.top = reach;
      c.near = 0;
      c.far = reach * 4;
      c.up.set(0, Math.abs(d.y) > 0.98 ? 0 : 1, Math.abs(d.y) > 0.98 ? 1 : 0);
      c.position.copy(middle).addScaledVector(d, reach * 2);
      c.lookAt(middle);
      c.updateMatrixWorld(true);
      c.updateProjectionMatrix();
      U.mat.value[i].multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
      r.setRenderTarget(this.maps[i]);
      r.setClearColor(0xffffff, 1);
      r.clear(true, true, false);
      r.render(this.scene, c);
    });
    this.scene.overrideMaterial = null;
    for (const m of ghosts) m.visible = true;
    U.eye.value.setFromMatrixPosition(cam.matrixWorld);
    stage.clear(U.haze.value);
    back?.();
    // The mirror image first, then the floor over it, then the things themselves.
    if (U.mirror.value > 0) {
      U.flip.value = -1;
      U.rough.value.set((s.lens[0]) * 0.16, (s.lens[1]) * 0.16);
      r.setRenderTarget(stage.sample);
      r.render(this.scene, cam);
      U.flip.value = 1;
    }
    r.setRenderTarget(stage.sample);
    r.clearDepth();
    r.render(this.ground, cam);
    r.render(this.scene, cam);
  }
  /** Draws only these things once more, lit as they are, in front of whatever has been drawn since `render`. */
  again(stage, cam, things) {
    const r = stage.renderer;
    const was = this.root.children.map((m) => m.visible);
    for (const m of this.root.children) m.visible = m.visible && things.includes(m);
    r.setRenderTarget(stage.sample);
    r.clearDepth();
    r.render(this.scene, cam);
    this.root.children.forEach((m, i) => { m.visible = was[i]; });
  }
}

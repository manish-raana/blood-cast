// Pieces of shader that several shots share. Each may be put into a shader more than once.
const once = (name, code) => `\n#ifndef ${name}\n#define ${name}${code}\n#endif\n`;

export const RAY = once('RAY', /* glsl */ `
uniform mat4 invP, camW;
void ray(out vec3 ro, out vec3 rd) {
  vec4 q = invP * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  ro = camW[3].xyz;
  rd = normalize((camW * vec4(q.xyz / q.w, 0.0)).xyz);
}`);

/** Fills RAY's uniforms from a camera that has been aimed. */
export const setRay = (u, c) => { u.invP.value.copy(c.projectionMatrixInverse); u.camW.value.copy(c.matrixWorld); };

export const SMIN = once('SMIN', /* glsl */ `
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * h * k / 6.0; }`);

/** A lamp with a soft edge, seen in direction `d`. `l` points at it, `u` is its width axis. */
export const LAMP = once('LAMP', /* glsl */ `
float lamp(vec3 d, vec3 l, vec3 u, vec2 half_, float soft) {
  float k = dot(d, l); if (k <= 0.0) return 0.0;
  vec3 v = cross(l, u);
  vec2 q = abs(vec2(dot(d, u), dot(d, v)) / k);
  vec2 e = smoothstep(half_ + soft, half_ - soft, q);
  return e.x * e.y;
}`);

/** noise(p) from 0 to 1 at a place in space, and fbm(p), the same with finer and finer detail in it. */
export const NOISE = once('NOISE', /* glsl */ `
float hash31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash31(i), hash31(i + vec3(1,0,0)), f.x), mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x), mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }`);

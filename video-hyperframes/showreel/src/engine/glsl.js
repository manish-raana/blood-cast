// Pieces of shader that several shots share.
export const RAY = /* glsl */ `
uniform mat4 invP, camW;
void ray(out vec3 ro, out vec3 rd) {
  vec4 q = invP * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  ro = camW[3].xyz;
  rd = normalize((camW * vec4(q.xyz / q.w, 0.0)).xyz);
}`;

/** Fills RAY's uniforms from a camera that has been aimed. */
export const setRay = (u, c) => { u.invP.value.copy(c.projectionMatrixInverse); u.camW.value.copy(c.matrixWorld); };

export const SMIN = /* glsl */ `
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * h * k / 6.0; }`;

/** The mark as a solid of revolution. */
export const DROP = /* glsl */ `
uniform sampler2D prof;
float drop(vec3 p) {
  float q = length(p.xz);
  if (p.y < 0.3681) return length(p) - 1.0;
  if (p.y > 2.05) return length(vec2(q, p.y - 2.05));
  vec2 t = textureLod(prof, vec2((p.y + 1.0) / 3.05 * 511.0 / 512.0 + 0.5 / 512.0, 0.5), 0.0).xy;
  return (q - t.x) / sqrt(1.0 + t.y * t.y);
}`;

/** A lamp with a soft edge, seen in direction `d`. `l` points at it, `u` is its width axis. */
export const LAMP = /* glsl */ `
float lamp(vec3 d, vec3 l, vec3 u, vec2 half_, float soft) {
  float k = dot(d, l); if (k <= 0.0) return 0.0;
  vec3 v = cross(l, u);
  vec2 q = abs(vec2(dot(d, u), dot(d, v)) / k);
  vec2 e = smoothstep(half_ + soft, half_ - soft, q);
  return e.x * e.y;
}`;

// The surface of the sea: the same height in the shaders and out here, so that things can float on it.
const N = 26;
const DIR = Array.from({ length: N }, (_, i) => { const a = i * 1232.399963; return [Math.sin(a), Math.cos(a)]; });
const DRAG = 0.38;
/** How many of the waves are shape. The finer ones are only light. */
export const COARSE = 11;
const SCALE = 0.62;
const TALL = 0.95;
const MEAN = 0.44;

/** The height at a place, `t` in seconds. */
export function height(x, z, t) {
  let [px, pz] = [x * SCALE, z * SCALE];
  const far = Math.hypot(px, pz) * 0.1;
  let [f, speed, w, sum, all] = [1, 1.5, 1, 0, 0];
  for (let i = 0; i < COARSE; i++) {
    const [dx, dz] = DIR[i];
    const a = (dx * px + dz * pz) * f + t * speed + far;
    const e = Math.exp(Math.sin(a) - 1);
    const s = -e * Math.cos(a);
    px += dx * s * w * DRAG;
    pz += dz * s * w * DRAG;
    sum += e * w;
    all += w;
    w *= 0.8;
    f *= 1.18;
    speed *= 1.07;
  }
  return (sum / all - MEAN) * TALL;
}

export const WATER = /* glsl */ `
uniform float sea;       // seconds
uniform vec4 hits[4];    // where something fell in: x, z, seconds ago, how hard
const vec2 DIR[${N}] = vec2[](${DIR.map(([a, b]) => `vec2(${a.toFixed(6)}, ${b.toFixed(6)})`).join(', ')});
float rings(vec2 p) {
  float h = 0.0;
  for (int i = 0; i < 4; i++) if (hits[i].z > 0.0 && hits[i].z < 3.0) {
    float d = distance(p, hits[i].xy), a = hits[i].z, r = 0.25 + 2.6 * a;
    float k = (d - r) / (0.35 + 0.35 * a);
    h += hits[i].w * exp(-k * k) * cos(k * 2.6) * exp(-a * 1.5) / (1.0 + 0.4 * d);
  }
  return h;
}
float waves(vec2 at, int n) {
  vec2 p = at * ${SCALE.toFixed(3)}; float far = length(p) * 0.1;
  float f = 1.0, speed = 1.5, w = 1.0, sum = 0.0, all = 0.0;
  for (int i = 0; i < n; i++) {
    vec2 d = DIR[i]; float a = dot(d, p) * f + sea * speed + far;
    float e = exp(sin(a) - 1.0); float s = -e * cos(a);
    p += d * s * w * ${DRAG}; sum += e * w; all += w; w *= 0.8; f *= 1.18; speed *= 1.07;
  }
  return (sum / all - ${MEAN}) * ${TALL};
}
float tall(vec2 p, int n) { return waves(p, n) + rings(p); }
vec3 lean(vec2 p, float e, int n) { float h = tall(p, n); return normalize(vec3(h - tall(p + vec2(e, 0.0), n), e, h - tall(p + vec2(0.0, e), n))); }
`;

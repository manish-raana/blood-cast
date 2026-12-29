// Curves. All take and return plain numbers.
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, u) => a + (b - a) * u;
/** How far `x` is between `a` and `b`, 0 to 1. */
export const span = (x, a, b) => clamp((x - a) / (b - a));
export const smooth = (u) => u * u * (3 - 2 * u);
export const smoother = (u) => u * u * u * (u * (6 * u - 15) + 10);
export const step = (x, a, b) => smooth(span(x, a, b));

export const inQuad = (u) => u * u;
export const outQuad = (u) => 1 - (1 - u) ** 2;
export const inCubic = (u) => u ** 3;
export const outCubic = (u) => 1 - (1 - u) ** 3;
export const inQuart = (u) => u ** 4;
export const outQuart = (u) => 1 - (1 - u) ** 4;
export const outQuint = (u) => 1 - (1 - u) ** 5;
export const inOutCubic = (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2);
export const inOutQuint = (u) => (u < 0.5 ? 16 * u ** 5 : 1 - (-2 * u + 2) ** 5 / 2);
export const inExpo = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : (2 ** (10 * u) - 1) / 1023);
export const outExpo = (u) => 1 - inExpo(1 - u);
export const inOutExpo = (u) => (u < 0.5 ? inExpo(2 * u) / 2 : 1 - inExpo(2 - 2 * u) / 2);
export const outBack = (u, s = 1.70158) => 1 + (s + 1) * (u - 1) ** 3 + s * (u - 1) ** 2;
export const inBack = (u, s = 1.70158) => (s + 1) * u ** 3 - s * u ** 2;

/** A damped spring from 0 to 1, `t` seconds after it starts. */
export const spring = (t, hz = 3, damp = 0.35) => {
  if (t <= 0) return 0;
  const w = hz * 2 * Math.PI;
  const d = w * Math.sqrt(1 - damp * damp);
  return 1 - Math.exp(-damp * w * t) * (Math.cos(d * t) + ((damp * w) / d) * Math.sin(d * t));
};
/** A wobble that starts at 0, swings, and dies away. */
export const ring = (t, hz = 3, decay = 5) => (t <= 0 ? 0 : Math.sin(t * hz * 2 * Math.PI) * Math.exp(-decay * t));

// ---- BloodCast's own motion, from motion/math.blood. The demo's zooms move with these. ----

const SETTLE = 5.834;
/** `ease`: a cubic from rest to rest. `u` is 0 to 1 of the time it takes. */
export const castEase = (u) => { u = clamp(u); return 3 * u * u - 2 * u * u * u; };
/** `chase`: a critically damped spring that arrives within 2% after `seconds`. From rest, 0 to 1. */
export const castChase = (t, seconds) => {
  if (t <= 0) return 0;
  const w = SETTLE / seconds;
  return 1 - (1 + w * t) * Math.exp(-w * t);
};

/** Keyframes: `keys` is [[frame, value, ease], ...]; the ease shapes the way *to* its key. */
export const track = (x, keys) => {
  if (x <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [b, vb, e] = keys[i];
    if (x < b) {
      const [a, va] = keys[i - 1];
      const u = (e || smooth)((x - a) / (b - a));
      return Array.isArray(vb) ? vb.map((v, k) => va[k] + (v - va[k]) * u) : va + (vb - va) * u;
    }
  }
  return keys[keys.length - 1][1];
};

/** A smooth path through keys whose speed never breaks: monotone cubic (Fritsch-Carlson). */
export const glide = (keys) => {
  const n = keys.length;
  const x = keys.map((k) => k[0]);
  const y = keys.map((k) => k[1]);
  const d = [];
  const m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i]));
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (3 * (x[i + 1] - x[i - 1])) / ((2 * x[i + 1] - x[i] - x[i - 1]) / d[i - 1] + (x[i + 1] + x[i] - 2 * x[i - 1]) / d[i]);
  // An optional third entry sets the speed at a key, in units a frame.
  keys.forEach((k, i) => { if (k[2] !== undefined) m[i] = k[2]; });
  return (t) => {
    if (t <= x[0]) return y[0] + m[0] * (t - x[0]);
    if (t >= x[n - 1]) return y[n - 1] + m[n - 1] * (t - x[n - 1]);
    let i = 0;
    while (t > x[i + 1]) i++;
    const h = x[i + 1] - x[i];
    const u = (t - x[i]) / h;
    const u2 = u * u;
    const u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * y[i] + (u3 - 2 * u2 + u) * h * m[i] + (3 * u2 - 2 * u3) * y[i + 1] + (u3 - u2) * h * m[i + 1];
  };
};

/** Repeatable randomness. */
export const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123; return s - Math.floor(s); };
export const halton = (i, b) => { let f = 1; let r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

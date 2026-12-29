// The BloodCast mark from scripts/make-icon.swift, as numbers: a circle of radius 1 around the origin whose sides leave it
// along the tangent and meet in a point at 2.05. The white dot in the middle is the lens.
import * as THREE from 'three';

export const TIP = 2.05;
export const LENS = 66 / 176;
const A = Math.PI * 0.12;
const K = 0.6;
const SIDE = [[0, TIP], [0.22, 1.62], [Math.cos(A) - K * Math.sin(A), Math.sin(A) + K * Math.cos(A)], [Math.cos(A), Math.sin(A)]];
const cubic = (u) => { const w = 1 - u; const f = (i) => w ** 3 * SIDE[0][i] + 3 * w * w * u * SIDE[1][i] + 3 * w * u * u * SIDE[2][i] + u ** 3 * SIDE[3][i]; return [f(0), f(1)]; };

/** Half its width at height `y`. */
export function width(y) {
  if (y <= -1 || y >= TIP) return 0;
  if (y < Math.sin(A)) return Math.sqrt(1 - y * y);
  let [a, b] = [0, 1];
  for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (cubic(m)[1] > y) a = m; else b = m; }
  return cubic((a + b) / 2)[0];
}
export const contains = (x, y) => Math.abs(x) < width(y);

/** The outline, anticlockwise from the tip. */
export function outline(n = 48) {
  const out = [];
  for (let i = 0; i < n; i++) { const [x, y] = cubic(i / n); out.push([-x, y]); }
  for (let i = 0; i <= n * 2; i++) { const a = Math.PI - A + ((Math.PI + 2 * A) * i) / (n * 2); out.push([Math.cos(a), Math.sin(a)]); }
  for (let i = n - 1; i > 0; i--) out.push(cubic(i / n));
  return out;
}

/** The drop as a solid of revolution. */
export function solidDrop(n = 96, round = 96) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + (Math.PI / 2 + A) * (i / n); pts.push(new THREE.Vector2(Math.max(1e-4, Math.cos(a)), Math.sin(a))); }
  for (let i = n - 1; i >= 0; i--) { const [x, y] = cubic(i / n); pts.push(new THREE.Vector2(Math.max(1e-4, x), y)); }
  return new THREE.LatheGeometry(pts, round);
}

/** Half its width and the slope of its side by height, for shaders: drop(p) is the distance to it. */
export function profile(n = 512) {
  const d = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const y = -1 + ((TIP + 1) * i) / (n - 1);
    const e = 0.002;
    d[i * 4] = width(y);
    d[i * 4 + 1] = y > -0.95 ? (width(Math.min(y + e, TIP)) - width(y - e)) / (Math.min(y + e, TIP) - y + e) : 0;
  }
  const t = new THREE.DataTexture(d, n, 1, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}
export const DROP = /* glsl */ `
uniform sampler2D prof;
float drop(vec3 p) {
  float q = length(p.xz);
  if (p.y < 0.3681) return length(p) - 1.0;
  if (p.y > 2.05) return length(vec2(q, p.y - 2.05));
  vec2 t = textureLod(prof, vec2((p.y + 1.0) / 3.05 * 511.0 / 512.0 + 0.5 / 512.0, 0.5), 0.0).xy;
  return (q - t.x) / sqrt(1.0 + t.y * t.y);
}`;

// The BloodCast mark, from scripts/make-icon.swift: a circle whose sides leave it along the tangent and
// meet in a point. The radius of the circle is 1, its middle is the origin, and the tip is at 2.05.
import * as THREE from 'three';

export const TIP = 2.05;
export const LENS = 66 / 176; // the dot, as a share of the circle's radius
const A = Math.PI * 0.12;
const K = 0.6;
const SIDE = [[0, TIP], [0.22, 1.62], [Math.cos(A) - K * Math.sin(A), Math.sin(A) + K * Math.cos(A)], [Math.cos(A), Math.sin(A)]];
const cubic = (u) => { const w = 1 - u; const f = (i) => w ** 3 * SIDE[0][i] + 3 * w * w * u * SIDE[1][i] + 3 * w * u * u * SIDE[2][i] + u ** 3 * SIDE[3][i]; return [f(0), f(1)]; };

/** The outline, anticlockwise from the tip, as [x, y] pairs. */
export function outline(n = 48) {
  const out = [];
  for (let i = 0; i < n; i++) { const [x, y] = cubic(i / n); out.push([-x, y]); }
  for (let i = 0; i <= n * 2; i++) { const a = Math.PI - A + ((Math.PI + 2 * A) * i) / (n * 2); out.push([Math.cos(a), Math.sin(a)]); }
  for (let i = n - 1; i > 0; i--) out.push(cubic(i / n));
  return out;
}

/** How wide the mark is at height `y`. */
export function width(y) {
  if (y <= -1 || y >= TIP) return 0;
  if (y < Math.sin(A)) return Math.sqrt(1 - y * y);
  let [a, b] = [0, 1];
  for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (cubic(m)[1] > y) a = m; else b = m; }
  return cubic((a + b) / 2)[0];
}
export const contains = (x, y) => Math.abs(x) < width(y);

/** The width and its slope by height, for shaders that turn the mark into a solid. */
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

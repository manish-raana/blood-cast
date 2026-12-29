// Type as geometry. Outlines come from src/data/glyphs.json (Inter and JetBrains Mono, OFL).
import * as THREE from 'three';
import faces from '../data/glyphs.json';

const cache = new Map();
const named = (face) => { if (!faces[face]) throw new Error(`There is no typeface ${JSON.stringify(face)}. fonts.config.mjs has: ${Object.keys(faces).join(' ')}`); return faces[face]; };

/** One glyph as polygons, in ems: [{ line, holes }]. `n` is how finely its curves are cut. */
export function polygons(face, ch, n = 6) {
  const key = `${face}|${ch}|${n}`;
  if (cache.has(key)) return cache.get(key);
  const F = named(face);
  const raw = F.g[ch];
  if (!raw) throw new Error(`No glyph for ${JSON.stringify(ch)} in ${face}. Add it to extra in fonts.config.mjs, then npm run fonts.`);
  const k = 1 / F.upm;
  const loops = [];
  let cur = null;
  let [px, py] = [0, 0];
  for (const m of raw[1].matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
    const v = m[2].trim() ? m[2].trim().split(/\s+/).map((s) => Number(s) * k) : [];
    if (m[1] === 'M') { cur = [[v[0], v[1]]]; loops.push(cur); [px, py] = v; }
    else if (m[1] === 'L') { cur.push([v[0], v[1]]); [px, py] = v; }
    else if (m[1] === 'Q') {
      const [cx, cy, x, y] = v;
      for (let i = 1; i <= n; i++) { const u = i / n; const w = 1 - u; cur.push([w * w * px + 2 * w * u * cx + u * u * x, w * w * py + 2 * w * u * cy + u * u * y]); }
      [px, py] = [x, y];
    } else if (m[1] === 'C') {
      const [ax, ay, bx, by, x, y] = v;
      for (let i = 1; i <= n; i++) { const u = i / n; const w = 1 - u; cur.push([w ** 3 * px + 3 * w * w * u * ax + 3 * w * u * u * bx + u ** 3 * x, w ** 3 * py + 3 * w * w * u * ay + 3 * w * u * u * by + u ** 3 * y]); }
      [px, py] = [x, y];
    }
  }
  const clean = loops.map((l) => l.filter((p, i) => { const q = l[(i + l.length - 1) % l.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; })).filter((l) => l.length > 2);
  const area = (l) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  const inside = (p, l) => { let r = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { if ((l[i][1] > p[1]) !== (l[j][1] > p[1]) && p[0] < ((l[j][0] - l[i][0]) * (p[1] - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) r = !r; } return r; };
  const all = clean.map((line) => ({ line, a: area(line) })).sort((a, b) => Math.abs(b.a) - Math.abs(a.a));
  const out = [];
  if (all.length) {
    const sign = Math.sign(all[0].a);
    for (const l of all) if (Math.sign(l.a) === sign) out.push({ line: sign > 0 ? l.line : [...l.line].reverse(), holes: [], a: Math.abs(l.a) });
    for (const l of all) if (Math.sign(l.a) !== sign) { const home = out.filter((o) => inside(l.line[0], o.line)).sort((a, b) => a.a - b.a)[0]; if (home) home.holes.push(sign > 0 ? l.line : [...l.line].reverse()); }
  }
  cache.set(key, out);
  return out;
}

export const metrics = (face) => { const F = named(face); return { cap: F.cap / F.upm, xh: F.xh / F.upm, asc: F.asc / F.upm, desc: F.desc / F.upm }; };

/** Where each glyph of a line goes, in ems. */
export function layout(face, text, track = 0) {
  const F = named(face);
  const k = 1 / F.upm;
  const glyphs = [];
  let x = 0;
  const cs = [...text];
  cs.forEach((ch, i) => {
    const g = F.g[ch];
    if (!g) throw new Error(`No glyph for ${JSON.stringify(ch)} in ${face}. Add it to extra in fonts.config.mjs, then npm run fonts.`);
    const w = g[0] * k;
    glyphs.push({ ch, x, w, i });
    x += w + track + ((F.k[ch + cs[i + 1]] || 0) * k);
  });
  return { glyphs, width: x - track };
}

const flat = new Map();
function triangles(face, ch, n) {
  const key = `${face}|${ch}|${n}`;
  if (flat.has(key)) return flat.get(key);
  const pos = [];
  for (const { line, holes } of polygons(face, ch, n)) {
    const v2 = (l) => l.map((p) => new THREE.Vector2(p[0], p[1]));
    const [a, b] = [v2(line), holes.map(v2)];
    const pts = [a, ...b].flat();
    for (const t of THREE.ShapeUtils.triangulateShape(a, b)) for (const i of t) pos.push(pts[i].x, pts[i].y);
  }
  flat.set(key, pos);
  return pos;
}

const ENDS = { left: 0, center: 0.5, right: 1 };
/** What part of a line sits on its x: 0 its left end, 0.5 its middle, 1 its right end. The three words work too. */
export function part(align) {
  const k = ENDS[align] ?? align;
  if (!Number.isFinite(k)) throw new Error(`align is 0 (left), 0.5 (center) or 1 (right), not ${JSON.stringify(align)}`);
  return k;
}

/**
 * A line of flat type. `size` is the em size. Every vertex carries `g`: its glyph's number and middle,
 * so a shader can move letters one by one.
 */
export function line(face, text, { size = 1, align = 0, track = 0, n = 6, x = 0, y = 0 } = {}) {
  const l = layout(face, text, track);
  const dx = x - l.width * size * part(align);
  const pos = [];
  const g = [];
  for (const gl of l.glyphs) {
    if (gl.ch === ' ') continue;
    const t = triangles(face, gl.ch, n);
    for (let i = 0; i < t.length; i += 2) { pos.push(dx + (gl.x + t[i]) * size, y + t[i + 1] * size, 0); g.push(gl.i, dx + (gl.x + gl.w / 2) * size, y); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('g', new THREE.Float32BufferAttribute(g, 3));
  geo.userData = { width: l.width * size, layout: l };
  return geo;
}

/** One solid letter, its front at z = 0 and its back at -depth, with a bevel that catches the light. */
export function solid(face, ch, { size = 1, depth = 0.3, bevel = 0.012, n = 10, seg = 3 } = {}) {
  const shapes = polygons(face, ch, n).map(({ line, holes }) => {
    const s = new THREE.Shape(line.map((p) => new THREE.Vector2(p[0] * size, p[1] * size)));
    s.holes = holes.map((h) => new THREE.Path(h.map((p) => new THREE.Vector2(p[0] * size, p[1] * size))));
    return s;
  });
  const geo = new THREE.ExtrudeGeometry(shapes, { depth: depth - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: seg, curveSegments: 1, steps: 1 });
  geo.translate(0, 0, -depth + bevel);
  return smoothSides(geo);
}

// Curved sides are cut into flat strips. Averaging the normals of neighbours that nearly agree makes
// them look round again, and leaves real corners sharp.
export function smoothSides(geo) {
  const p = geo.attributes.position;
  const nor = geo.attributes.normal;
  const map = new Map();
  const key = (i) => `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i); if (!map.has(k)) map.set(k, []); map.get(k).push(i); }
  const out = new Float32Array(p.count * 3);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const s = new THREE.Vector3();
  for (const ids of map.values()) for (const i of ids) {
    a.fromBufferAttribute(nor, i);
    s.set(0, 0, 0);
    for (const j of ids) { b.fromBufferAttribute(nor, j); if (a.dot(b) > 0.72) s.add(b); }
    s.normalize();
    out[i * 3] = s.x; out[i * 3 + 1] = s.y; out[i * 3 + 2] = s.z;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  return geo;
}

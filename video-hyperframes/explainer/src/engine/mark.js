// The product's mark, from assets/mark.svg, in every form a film needs: flat shapes, a solid, a distance field for
// shaders, and "is this point inside it". It is centred on 0, 0, y goes up, and its longer side runs from -1 to 1.
// Give the parts of the svg an id, and they can be found by it: MARK.part.dot.mid is where the dot is.
import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import svg from '../../assets/mark.svg';
import { smoothSides } from './type.js';
import { hash } from './ease.js';

const warn = (text) => console.warn(`assets/mark.svg: ${text}`);
const loader = new SVGLoader();
const read = loader.parse(svg);
const lost = [...new Set([...read.xml.querySelectorAll('text, image, foreignObject')].map((n) => `<${n.nodeName}>`))];
if (lost.length) warn(`${lost.join(' and ')} can't be read, so it is not in the mark. Turn words into outlines and pictures into shapes.`);
if (read.xml.querySelector('[filter]')) warn('its filter (a shadow or a blur) is left out. Let the film light it.');

/** A colour, in any way it can be written, or a gradient with a colour to stand in for it. */
function paint(css, path) {
  if (!/^\s*url\(/.test(css)) {
    const g = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#000';
    g.fillStyle = /^\s*currentcolor/i.test(css) ? path.userData.style.color ?? '#000' : css;
    g.fillRect(0, 0, 1, 1);
    const [r, y, b, a] = g.getImageData(0, 0, 1, 1).data;
    return { hex: (r << 16) | (y << 8) | b, a: a / 255 };
  }
  const { map } = SVGLoader.createFillMaterial(Object.create(path, { userData: { value: { ...path.userData, style: { ...path.userData.style, fill: css } } } }));
  if (!map) { warn(`${css} is neither a colour nor a gradient, so that part is grey.`); return { hex: 0x808080, a: 1 }; }
  // In a box that isn't square, a slanted gradient leans with it. three.js keeps it upright.
  const { gradients, transform } = path.userData;
  const g = gradients[/#([^"')\s]+)/.exec(css)[1]];
  if (g.type === 'linearGradient') {
    const to = transform.clone();
    if (g.gradientUnits === 'objectBoundingBox') {
      const back = transform.clone().invert();
      const b = new THREE.Box2().setFromPoints(path.subPaths.flatMap((q) => q.getPoints(48)).map((v) => v.clone().applyMatrix3(back)));
      const z = b.getSize(new THREE.Vector2());
      to.multiply(new THREE.Matrix3().set(z.x, 0, b.min.x, 0, z.y, b.min.y, 0, 0, 1));
    }
    if (g.gradientTransform) to.multiply(g.gradientTransform);
    const [dx, dy] = [g.x2 - g.x1, g.y2 - g.y1];
    const l = dx * dx + dy * dy || 1e-9;
    if (to.determinant()) map.matrix.set(dx / l, dy / l, -(g.x1 * dx + g.y1 * dy) / l, 0, 0, 0.5, 0, 0, 1).multiply(to.invert());
  }
  const px = map.image.getContext('2d').getImageData(0, 0, map.image.width, map.image.height).data;
  const mean = (k) => { let t = 0; for (let i = k; i < px.length; i += 4) t += px[i]; return Math.round((t * 4) / px.length); };
  return { hex: (mean(0) << 16) | (mean(1) << 8) | mean(2), a: 1, map };
}

/** What `draw` paints inside `box`, as filled outlines: painted large by the browser, and then traced. */
function traced(box, draw) {
  const size = box.getSize(new THREE.Vector2());
  const k = 1400 / Math.max(size.x, size.y);
  const [w, h] = [Math.ceil(size.x * k), Math.ceil(size.y * k)];
  const sheet = () => { const g = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true }); g.setTransform(k, 0, 0, k, -box.min.x * k, -box.min.y * k); return g; };
  const a = draw(sheet).getImageData(0, 0, w, h).data;
  const loops = trace((i, j) => (i < 0 || j < 0 || i >= w || j >= h ? 0 : a[(j * w + i) * 4 + 3] / 255), w, h).map((l) => thin(l, 0.12).map(([x, y]) => new THREE.Vector2(x / k + box.min.x, y / k + box.min.y))).filter((l) => l.length > 3);
  return nest(loops);
}
const linesOf = (subPaths) => subPaths.map((s) => ({ pts: s.getPoints(48), closed: s.autoClose || (s.curves.length && s.getPoint(0).distanceTo(s.getPoint(1)) < 1e-6) }));
const lay = (g, lines) => { g.beginPath(); for (const l of lines) { l.pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p.x, p.y)); if (l.closed) g.closePath(); } };
const nib = (g, st) => Object.assign(g, { lineWidth: st.strokeWidth, lineCap: st.strokeLineCap || 'butt', lineJoin: st.strokeLineJoin || 'miter', miterLimit: st.strokeMiterLimit || 4 });
const around = (lines) => new THREE.Box2().setFromPoints(lines.flatMap((l) => l.pts));

/** A stroke as filled outlines, caps and corners and all. */
function outlined(subPaths, st) {
  const lines = linesOf(subPaths);
  return traced(around(lines).expandByScalar(st.strokeWidth * 2), (sheet) => { const g = nib(sheet(), st); lay(g, lines); g.stroke(); return g; });
}

/** What the clips and masks around it leave of a shape. */
function cut(shapes, node) {
  const lines = shapes.flatMap((s) => { const { shape, holes } = s.extractPoints(40); return [shape, ...holes]; }).map((pts) => ({ pts, closed: true }));
  const box = around(lines);
  const cuts = cutters(node).filter((c) => !c.covers(box));
  if (!cuts.length) return shapes;
  return traced(box.expandByScalar(box.getSize(new THREE.Vector2()).length() * 0.01), (sheet) => {
    const g = sheet();
    lay(g, lines);
    g.fill('evenodd');
    for (const c of cuts) {
      const m = sheet();
      for (const { subPaths, userData: { style: st, node: n } } of c.paths) {
        lay(m, linesOf(subPaths));
        if (c.clip) { m.fill(n.getAttribute('clip-rule') || 'nonzero'); continue; }
        const own = (css, much) => { m.fillStyle = m.strokeStyle = /url\(/.test(css) ? '#fff' : css; m.globalAlpha = (much ?? 1) * (st.opacity ?? 1); };
        if (st.fill && st.fill !== 'none') { own(st.fill, st.fillOpacity); m.fill(st.fillRule || 'nonzero'); }
        if (st.stroke && st.stroke !== 'none') { own(st.stroke, st.strokeOpacity); nib(m, st).stroke(); }
      }
      // A mask lets through what is bright in it.
      if (!c.clip && !c.alpha) { const p = m.getImageData(0, 0, m.canvas.width, m.canvas.height); const d = p.data; for (let i = 0; i < d.length; i += 4) d[i + 3] *= (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255; m.putImageData(p, 0, 0); }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'destination-in';
      g.drawImage(m.canvas, 0, 0);
    }
    return g;
  });
}
/** The clips and masks on a node and on everything it is in, with their shapes where they are used. */
function cutters(node) {
  const out = [];
  for (let n = node; n?.getAttribute; n = n.parentNode) for (const kind of ['clip-path', 'mask']) {
    const id = /url\(\s*["']?#([^"')]+)/.exec(n.getAttribute(kind) || n.style?.getPropertyValue(kind) || '')?.[1];
    const by = id && [...read.xml.querySelectorAll('[id]')].find((n) => n.id === id);
    if (!by) continue;
    if (/objectBoundingBox/.test(`${by.getAttribute('clipPathUnits')}${by.getAttribute('maskContentUnits')}`)) { warn(`the ${by.nodeName} #${id} is given in shares of its box, which is not read. Compare the mark with the original.`); continue; }
    const at = [by.getAttribute('transform')];
    for (let p = n; p?.getAttribute; p = p.parentNode) at.unshift(p.getAttribute('transform'));
    const { paths } = loader.parse(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">${at.map((t) => `<g transform="${t ?? ''}">`).join('')}${by.innerHTML}${'</g>'.repeat(at.length)}</svg>`);
    const clip = kind === 'clip-path';
    const alpha = /alpha/.test(`${by.getAttribute('mask-type')}${by.getAttribute('style')}`);
    // Design tools put a plain rectangle round everything. That cuts nothing.
    const covers = (box) => {
      if (paths.length !== 1) return false;
      const { style: st } = paths[0].userData;
      if (!clip && (paint(st.fill ?? '#000', paths[0]).a * (st.fillOpacity ?? 1) * (st.opacity ?? 1) < 1 || (!alpha && paint(st.fill ?? '#000', paths[0]).hex !== 0xffffff))) return false;
      const lines = linesOf(paths[0].subPaths);
      if (lines.length !== 1) return false;
      const b = around(lines);
      const z = b.getSize(new THREE.Vector2());
      return Math.abs(Math.abs(THREE.ShapeUtils.area(lines[0].pts)) - z.x * z.y) < z.x * z.y * 1e-3 && b.expandByScalar(z.length() * 1e-3).containsBox(box);
    };
    out.push({ clip, alpha, paths, covers });
  }
  return out;
}

/** The lines along which a picture of 0 to 1 is one half. Marching squares. */
function trace(at, w, h) {
  const next = new Map();
  const cut = (a, b) => (0.5 - a) / (b - a);
  for (let j = -1; j < h; j++) for (let i = -1; i < w; i++) {
    const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
    const n = (a > 0.5 ? 1 : 0) | (b > 0.5 ? 2 : 0) | (c > 0.5 ? 4 : 0) | (d > 0.5 ? 8 : 0);
    if (n === 0 || n === 15) continue;
    const e = [() => [i + cut(a, b), j], () => [i + 1, j + cut(b, c)], () => [i + cut(d, c), j + 1], () => [i, j + cut(a, d)]];
    const id = [`${i},${j},h`, `${i + 1},${j},v`, `${i},${j + 1},h`, `${i},${j},v`];
    const go = { 1: [[3, 0]], 2: [[0, 1]], 3: [[3, 1]], 4: [[1, 2]], 5: [[3, 0], [1, 2]], 6: [[0, 2]], 7: [[3, 2]], 8: [[2, 3]], 9: [[2, 0]], 10: [[0, 1], [2, 3]], 11: [[2, 1]], 12: [[1, 3]], 13: [[1, 0]], 14: [[0, 3]] }[n];
    for (const [p, q] of go) next.set(id[p], [id[q], e[p]()]);
  }
  const out = [];
  while (next.size) {
    const loop = [];
    let k = next.keys().next().value;
    while (next.has(k)) { const [to, p] = next.get(k); next.delete(k); loop.push([p[0] + 0.5, p[1] + 0.5]); k = to; }
    if (loop.length > 8) out.push(loop);
  }
  return out;
}

/** Leaves out points that hardly bend the line (Douglas and Peucker). */
function thin(l, e) {
  const keep = new Uint8Array(l.length);
  const far = Math.floor(l.length / 2);
  const run = (a, b) => {
    const [p, q] = [l[a], l[b % l.length]];
    const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
    const n = Math.hypot(dx, dy) || 1;
    let [m, at] = [e, -1];
    for (let i = a + 1; i < b; i++) { const d = Math.abs((l[i][0] - p[0]) * dy - (l[i][1] - p[1]) * dx) / n; if (d > m) { m = d; at = i; } }
    if (at > 0) { keep[at] = 1; run(a, at); run(at, b); }
  };
  keep[0] = keep[far] = 1;
  run(0, far);
  run(far, l.length);
  return l.filter((_, i) => keep[i]);
}

const inLoop = (x, y, l) => { let r = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i].y > y !== l[j].y > y && x < ((l[j].x - l[i].x) * (y - l[i].y)) / (l[j].y - l[i].y) + l[i].x) r = !r; return r; };
/** Sorts closed lines into shapes and the holes in them. */
function nest(loops) {
  const depth = loops.map((l, i) => loops.filter((m, j) => j !== i && inLoop(l[0].x, l[0].y, m)).length);
  return loops.flatMap((l, i) => {
    if (depth[i] % 2) return [];
    const s = new THREE.Shape(l);
    s.holes = loops.filter((m, j) => depth[j] === depth[i] + 1 && inLoop(m[0].x, m[0].y, l)).map((m) => new THREE.Path(m));
    return [s];
  });
}

// ---- Read it. ----
const raw = read.paths.flatMap((path) => {
  const { style: st, node } = path.userData;
  if (st.display === 'none' || st.visibility === 'hidden') return [];
  // Design tools often put the id on the group around a shape.
  const near = node?.closest?.('[id]');
  const id = near && near !== read.xml ? near.id : '';
  const out = [];
  const add = (css, much, name, shapes) => { const c = paint(css, path); out.push({ ...c, id: name, a: c.a * much * (st.opacity ?? 1), shapes: cut(shapes, node) }); };
  if (st.fill && st.fill !== 'none') add(st.fill, st.fillOpacity ?? 1, id, path.toShapes());
  if (st.stroke && st.stroke !== 'none' && st.strokeWidth > 0) add(st.stroke, st.strokeOpacity ?? 1, out.length && id ? `${id}-line` : id, outlined(path.subPaths, st));
  return out;
}).filter((p) => p.shapes.length && p.a > 0.004);
if (!raw.length) throw new Error('assets/mark.svg has nothing in it that can be drawn: it needs paths or shapes with a fill or a stroke.');
// Two with the same id are id and id-2.
raw.forEach((p, i) => { const n = raw.slice(0, i).filter((q) => q.was === p.id).length; p.was = p.id; if (p.id && n) p.id += `-${n + 1}`; });

// ---- Centre it, and turn it the right way up. ----
const FINE = 40;
const cutUp = (s) => { const { shape, holes } = s.extractPoints(FINE); return [shape, ...holes]; };
const drawn = raw.map((p) => ({ ...p, loops: p.shapes.map(cutUp) }));
const box = new THREE.Box2().setFromPoints(drawn.flatMap((p) => p.loops.flat(2)));
const mid = box.getCenter(new THREE.Vector2());
const size = box.getSize(new THREE.Vector2());
const K = 2 / Math.max(size.x, size.y);

const parts = drawn.map((p) => {
  const shapes = p.loops.map((loops) => {
    const l = loops.map((q) => q.map((v) => new THREE.Vector2((v.x - mid.x) * K, (mid.y - v.y) * K)));
    if (THREE.ShapeUtils.area(l[0]) < 0) l[0].reverse();
    const s = new THREE.Shape(l[0]);
    s.holes = l.slice(1).map((h) => new THREE.Path(THREE.ShapeUtils.area(h) > 0 ? h.reverse() : h));
    return s;
  });
  const b = new THREE.Box2().setFromPoints(shapes.flatMap((s) => s.getPoints()));
  const m = b.getCenter(new THREE.Vector2());
  const z = b.getSize(new THREE.Vector2());
  const polys = shapes.map((q) => ({ line: q.getPoints(), holes: q.holes.map((h) => h.getPoints()) }));
  // A gradient, and where in it a point of the mark is. `coat` is the same for things in the studio: lit.add(geometry, p.hex, p.coat).
  const grad = p.map && { map: p.map, at: p.map.matrix.clone().multiply(new THREE.Matrix3().set(1 / K, 0, mid.x, 0, -1 / K, mid.y, 0, 0, 1)) };
  const coat = grad && { glsl: 'uniform sampler2D grad; uniform mat3 gradAt;', uniforms: { grad: { value: grad.map }, gradAt: { value: grad.at } }, paint: 'return texture(grad, (gradAt * vec3(p.xy, 1.0)).xy).rgb;' };
  return { id: p.id, hex: p.hex, a: p.a, grad, coat, shapes, polys, flat: new THREE.ShapeGeometry(shapes, 1), mid: [m.x, m.y], r: Math.max(z.x, z.y) / 2, box: b };
});

/** Is a point inside the mark? */
const contains = (x, y) => parts.some((p) => p.polys.some((s) => inLoop(x, y, s.line) && !s.holes.some((h) => inLoop(x, y, h))));

/** A solid mark, `depth` thick with its middle at z = 0, for the studio. Leave `part` out for all of it. */
function solid({ depth = 0.5, bevel = 0.03, part, seg = 4 } = {}) {
  const g = new THREE.ExtrudeGeometry(part !== undefined ? find(part).shapes : parts.flatMap((p) => p.shapes), { depth: depth - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: seg, curveSegments: 1, steps: 1 });
  g.translate(0, 0, -depth / 2 + bevel);
  return smoothSides(g);
}
const find = (id) => { const p = parts.find((q, i) => q.id === id || i === id); if (!p) throw new Error(`The mark has no part ${JSON.stringify(id)}. It has: ${parts.map((q, i) => q.id || i).join(', ')}`); return p; };

/** The `i`th of as many points as you like, spread evenly inside the mark. Always the same ones. */
function inside(i) {
  for (let q = 0; q < 200; q++) { const [x, y] = [2 * hash(i * 3.1 + q * 7.7) - 1, 2 * hash(i * 5.3 + q * 3.9 + 0.7) - 1]; if (contains(x, y)) return [x, y]; }
  return parts[0].mid;
}

/** How far every point is from the edge of the mark, minus inside it, as a texture over -SIDE to SIDE. For MARK_FIELD. */
export const SIDE = 1.4;
let made;
function field(n = 256) {
  if (made) return made;
  const segs = parts.flatMap((p) => p.polys.flatMap((s) => [s.line, ...s.holes].flatMap((l) => l.map((a, i) => { const b = l[(i + 1) % l.length]; return [a.x, a.y, b.x - a.x, b.y - a.y]; })))).filter((s) => s[2] || s[3]);
  const d = new Float32Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const [x, y] = [((i + 0.5) / n) * 2 * SIDE - SIDE, ((j + 0.5) / n) * 2 * SIDE - SIDE];
    let m = 1e9;
    for (const [ax, ay, ex, ey] of segs) { const [px, py] = [x - ax, y - ay]; const t = Math.min(1, Math.max(0, (px * ex + py * ey) / (ex * ex + ey * ey))); const q = (px - ex * t) ** 2 + (py - ey * t) ** 2; if (q < m) m = q; }
    d[(j * n + i) * 4] = Math.sqrt(m) * (contains(x, y) ? -1 : 1);
  }
  made = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.FloatType);
  made.minFilter = made.magFilter = THREE.LinearFilter;
  made.needsUpdate = true;
  return made;
}

/** The field in a shader. `mark2` is quick, for marching. `markSoft` bends smoothly, for normals. */
export const MARK_FIELD = /* glsl */ `
uniform sampler2D field;
const float SIDE = ${SIDE.toFixed(2)};
float mark2(vec2 p) { vec2 q = clamp(p, -SIDE + 0.01, SIDE - 0.01); return textureLod(field, q / (2.0 * SIDE) + 0.5, 0.0).r + length(p - q); }
float markSoft(vec2 p) {
  vec2 q = clamp(p, -SIDE + 0.03, SIDE - 0.03);
  float N = float(textureSize(field, 0).x);
  vec2 x = (q / (2.0 * SIDE) + 0.5) * N - 0.5; vec2 i = floor(x), f = x - i, g = 1.0 - f;
  vec2 w0 = g * g * g / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, w2 = (4.0 - 6.0 * g * g + 3.0 * g * g * g) / 6.0, w3 = f * f * f / 6.0;
  vec2 s0 = w0 + w1, s1 = w2 + w3; vec2 a = (i - 0.5 + w1 / s0) / N, b = (i + 1.5 + w3 / s1) / N;
  float t = s0.y * (s0.x * textureLod(field, a, 0.0).r + s1.x * textureLod(field, vec2(b.x, a.y), 0.0).r) + s1.y * (s0.x * textureLod(field, vec2(a.x, b.y), 0.0).r + s1.x * textureLod(field, b, 0.0).r);
  return t + length(p - q);
}`;

export const MARK = {
  parts,
  part: Object.fromEntries(parts.filter((p) => p.id).map((p) => [p.id, p])),
  w: (size.x * K) / 2, // half its width and half its height
  h: (size.y * K) / 2,
  contains, solid, inside, field,
};

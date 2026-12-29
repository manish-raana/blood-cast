// BloodCast's own source, as things: a texture of every line of it, the letters it is written in, and one file as real type.
import * as THREE from 'three';
import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';
import source from '../data/source.json';
import { type } from '../engine/flat.js';
import { line } from '../engine/type.js';
import { Picture } from '../kit/picture.js';
import { lin } from '../engine/stage.js';

const text = new TextDecoder().decode(unzlibSync(Uint8Array.from(atob(source.z), (c) => c.charCodeAt(0)))).split('\n');
export const files = (() => { let at = 0; return source.files.map(([name, n]) => { const f = { name, at, lines: text.slice(at, at + n) }; at += n; return f; }); })();
export const file = (name) => files.find((f) => f.name === name).lines;

const COLS = 128;
/** All of it, 128 columns wide: which character, and what kind of thing it is part of (0 to 4 as in KINDS, 5 if it is about zooming or clicking). */
export function allLines() {
  const d = new Uint8Array(COLS * text.length * 4);
  text.forEach((t, j) => {
    const kind = new Uint8Array(COLS);
    for (const [from, to, k] of kinds(t)) kind.fill(k, Math.min(COLS, from), Math.min(COLS, to));
    if (!/^\s*\/\//.test(t)) for (const m of t.matchAll(/\b\w*(zoom|click|go_in|go_out|follow|camera|record|live)\w*\b/gi)) kind.fill(5, Math.min(COLS, m.index), Math.min(COLS, m.index + m[0].length));
    for (let i = 0; i < Math.min(COLS, t.length); i++) { const c = t.charCodeAt(i) - 32; if (c > 0 && c < 95) { d[(j * COLS + i) * 4] = c; d[(j * COLS + i) * 4 + 1] = kind[i] * 40; } }
  });
  const map = new THREE.DataTexture(d, COLS, text.length, THREE.RGBAFormat, THREE.UnsignedByteType);
  map.minFilter = map.magFilter = THREE.NearestFilter;
  map.needsUpdate = true;
  return { text: map, lines: text.length };
}

/** The letters, 16 by 6, from the space on. */
export function letterSheet(stage) {
  const p = new Picture(512, 384, 2.5);
  for (let i = 1; i < 95; i++) { const m = type('monob', String.fromCharCode(32 + i), 50, 0xffffff, { align: 0.5, n: 5 }); m.position.set(-256 + 32 * (i % 16) + 16, 192 - 64 * Math.floor(i / 16) - 46, 0); p.scene.add(m); }
  p.draw(stage, p.scene, 0x000000);
  return p.texture;
}

const WORD = /(\/\/.*$)|("(?:[^"\\]|\\.)*")|\b(fn|let|mut|if|else|return|struct|const|priv|for|in|while|match|true|false|namespace|import|enum)\b|\b(\d[\w.]*)\b/g;
export const KINDS = [0xece7e1, 0x8e8c97, 0xd9c08a, 0xff7566, 0xffb45c]; // plain, a comment, text, a keyword, a number
/** The parts of a line that are not plain: [from, to, kind]. */
function kinds(t) {
  if (/^\s*\/\//.test(t)) return [[0, t.length, 1]];
  return [...t.matchAll(WORD)].map((m) => [m.index, m.index + m[0].length, m[1] ? 1 : m[2] ? 2 : m[3] ? 3 : 4]);
}
/** A file as real type in one mesh: `em` is its size, `pitch` the distance between lines; the first baseline is at y 0. `fine` lines get rounder letters. */
export function printed(lines, em, pitch, { cols = 112, fine = () => false, one = null } = {}) {
  const pos = []; const ink = [];
  const put = (t, i, j, hex) => {
    if (!t.trim()) return;
    const g = line('mono', t, { size: em, n: fine(j) ? 6 : 2, x: i * em * 0.6, y: -j * pitch });
    const c = lin(hex);
    const a = g.attributes.position.array;
    for (let k = 0; k < a.length; k += 3) { pos.push(a[k], a[k + 1], j); ink.push(c.r, c.g, c.b); }
  };
  lines.forEach((full, j) => {
    const t = [...full.slice(0, cols)].map((c) => (c.charCodeAt(0) < 127 ? c : '.')).join('');
    if (one !== null) { put(t, 0, j, one); return; }
    let at = 0;
    for (const [from, to, k] of kinds(t)) { put(t.slice(at, from), at, j, KINDS[0]); put(t.slice(from, to), from, j, KINDS[k]); at = to; }
    put(t.slice(at), at, j, KINDS[0]);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(ink, 3));
  // `only`: the lines to keep, from and to, and how much of the others is left. `seen`: how much of everything.
  const u = { seen: { value: 1 }, only: { value: new THREE.Vector3(0, 0, 1) } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: u,
    vertexShader: 'in vec3 color; out vec3 vC; uniform vec3 only; void main() { float keep = mix(only.z, 1.0, step(only.x - 0.5, position.z) * step(position.z, only.y + 0.5)); vC = color * keep; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'precision highp float; in vec3 vC; out vec4 o; uniform float seen; void main() { o = vec4(vC * seen, 1.0); }' }));
  m.frustumCulled = false;
  m.u = u;
  return m;
}

// Turns fonts into outlines the film can draw as geometry, so type stays sharp at any zoom.   node scripts/bake-fonts.mjs
// Which fonts is in fonts.config.mjs. Writes src/data/glyphs.json, and src/data/flex.json for the letters that change.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as fontkit from 'fontkit';
import * as config from '../fonts.config.mjs';

const { faces, extra, flex = {} } = config;
const require = createRequire(import.meta.url);
const Paths = await require('pathkit-wasm/bin/pathkit.js')({ wasmBinary: readFileSync(require.resolve('pathkit-wasm/bin/pathkit.wasm')) });
const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i));
const CHARS = [...new Set([...ASCII, ...'…•·×—’“”©', ...(extra ?? '')])];
const PLAIN = { kern: true, liga: false, calt: false, ccmp: false, clig: false };
const n = (v) => +v.toFixed(1);
const stop = (text) => { console.error(text); process.exit(1); };

/** The font at one setting, and what it is asked to do. */
function open(name, { file, axes, features = [] }) {
  if (!existsSync(file)) stop(`${name}: there is no ${file}. Install it, or correct the path in fonts.config.mjs.`);
  let font = fontkit.create(readFileSync(file));
  if (axes) {
    const has = Object.keys(font.variationAxes ?? {});
    for (const a of Object.keys(axes)) if (!has.includes(a)) stop(`${name}: ${file} has no axis ${a}. It has: ${has.join(', ') || 'none, it is a static font'}`);
    font = font.getVariation(axes);
  }
  const lost = features.filter((f) => !font.availableFeatures.includes(f));
  if (lost.length) stop(`${name}: ${file} has no feature ${lost.join(' and no ')}. It has: ${font.availableFeatures.join(' ')}`);
  const as = { ...PLAIN, ...Object.fromEntries(features.map((f) => [f, true])) };
  const glyph = (ch) => (!font.hasGlyphForCodePoint(ch.codePointAt(0)) ? null : features.length ? font.layout(ch, as).glyphs[0] : font.glyphForCodePoint(ch.codePointAt(0)));
  const has = CHARS.filter((c) => glyph(c));
  // How much closer or further each pair stands than its widths say.
  const pairs = () => {
    const k = {};
    const adv = (s) => font.layout(s, as).positions[0].xAdvance;
    const have = ASCII.filter((c) => has.includes(c));
    for (const a of have) { const alone = adv(a); for (const b of have) { const v = n(adv(a + b) - alone); if (v) k[a + b] = v; } }
    return k;
  };
  const size = { upm: font.unitsPerEm, cap: font.capHeight || n(font.glyphForCodePoint(72).bbox.maxY), xh: font.xHeight || n(font.glyphForCodePoint(120).bbox.maxY), asc: font.ascent, desc: font.descent };
  return { font, glyph, has, pairs, size };
}
const missing = (has) => { const no = CHARS.filter((c) => !has.includes(c)); return no.length ? `. Not in the font: ${no.join(' ')}` : ''; };

const out = {};
for (const [name, o] of Object.entries(faces)) {
  const { font, glyph, has, pairs, size } = open(name, o);
  const g = {};
  for (const ch of has) {
    const gl = glyph(ch);
    // Variable fonts draw letters as overlapping pieces. Joined up, they can be cut into triangles.
    const p = Paths.NewPath();
    for (const { command: c, args: a } of gl.path.commands) c === 'moveTo' ? p.moveTo(...a) : c === 'lineTo' ? p.lineTo(...a) : c === 'quadraticCurveTo' ? p.quadraticCurveTo(...a) : c === 'bezierCurveTo' ? p.bezierCurveTo(...a) : p.closePath();
    p.simplify();
    const d = p.toCmds().map(([v, ...a]) => 'MLQ?CZ'[v] + (v === 3 ? '' : a.map(n).join(' '))).join('');
    p.delete();
    if (d.includes('?')) stop(`${name}: ${ch} came out with a curve the film cannot read`);
    g[ch] = [n(gl.advanceWidth), d];
  }
  const k = o.kern === false ? {} : pairs();
  out[name] = { ...size, g, k };
  console.log(`${name.padEnd(6)} ${font.fullName || o.file}${o.axes ? ` ${JSON.stringify(o.axes)}` : ''}${o.features ? ` ${o.features.join(' ')}` : ''}: ${has.length} letters, ${Object.keys(k).length} pairs${missing(has)}`);
}
writeFileSync('src/data/glyphs.json', JSON.stringify(out));

// Letters that change: the same outlines at every stop, point for point, so that anything between two stops is a letter too.
const bends = {};
for (const [name, { stops, ...o }] of Object.entries(flex)) {
  if (!(stops?.length > 1)) stop(`flex ${name} needs two stops or more, such as [{ wght: 100 }, { wght: 900 }]`);
  const at = stops.map((axes) => open(name, { ...o, axes }));
  const g = {};
  for (const ch of at[0].has) {
    const all = at.map((f) => f.glyph(ch));
    const [c, ...rest] = all.map((gl) => gl.path.commands.map((q) => ({ moveTo: 'M', lineTo: 'L', quadraticCurveTo: 'Q', bezierCurveTo: 'C', closePath: 'Z' })[q.command]).join(''));
    if (rest.some((r) => r !== c)) { console.log(`flex ${name}: ${ch} isn't drawn the same way at every stop, so it is left out`); continue; }
    g[ch] = { w: all.map((gl) => n(gl.advanceWidth)), c, p: all.map((gl) => gl.path.commands.flatMap((q) => q.args.map(n))) };
  }
  bends[name] = { ...at[0].size, cap: at.map((f) => f.size.cap), g, k: o.kern === false ? stops.map(() => ({})) : at.map((f) => f.pairs()) };
  console.log(`${name.padEnd(6)} ${at[0].font.fullName || o.file} from ${stops.map((q) => JSON.stringify(q)).join(' to ')}: ${Object.keys(g).length} letters that change${missing(at[0].has)}`);
}
writeFileSync('src/data/flex.json', JSON.stringify(bends));

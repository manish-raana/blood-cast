// Bundles src/ into film.js and parts.js, which index.html loads, and keeps index.html in step.   node scripts/build.mjs [--dev]
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { relative } from 'node:path';
import { deflateSync } from 'node:zlib';
import { build } from 'esbuild';
import { FPS, LENGTH, W, H } from '../src/timing.js';
import { brand } from '../src/brand.js';

// Two files. film.js is the film's own code and nothing else. parts.js is three.js, and the data: letters, texts, pictures.
// HyperFrames' linter reads film.js to the last line, because it stays small: a file over a million bytes it would skip without a word.
// It leaves parts.js alone, because that one has the licence and the wrapper by which it knows a library. (There are clocks and random
// ids in three.js. No frame here depends on them.)

// `import home from '../../assets/home.png'` gives something for photo() in engine/flat.js. Pictures are unpacked here, so
// that the film never has to wait for one. The longest side is at most 2560.
const picture = (path) => {
  const px = execFileSync('ffmpeg', ['-v', 'error', '-i', path, '-frames:v', '1', '-vf', "scale='min(iw,2560)':'min(ih,2560)':force_original_aspect_ratio=decrease", '-f', 'image2pipe', '-c:v', 'pam', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1 << 28 });
  const head = px.subarray(0, 200).toString('latin1');
  const [w, h] = [/WIDTH (\d+)/, /HEIGHT (\d+)/].map((r) => Number(head.match(r)[1]));
  return { w, h, px: deflateSync(px.subarray(head.indexOf('ENDHDR') + 7)).toString('base64') };
};
const kept = {};
const data = { name: 'data', setup(b) { b.onLoad({ filter: /\.(json|txt|png|jpe?g|webp)$/i }, ({ path }) => {
  const name = relative('.', path);
  const text = () => readFileSync(path, 'utf8');
  try { kept[name] = JSON.stringify(/\.json$/i.test(path) ? JSON.parse(text()) : /\.txt$/i.test(path) ? text() : picture(path)); }
  catch (e) { return { errors: [{ text: `${name} can't be read: ${e.message.split('\n')[0]}` }] }; }
  return { contents: `export default window.DATA[${JSON.stringify(name)}];` };
}); } };

const dev = process.argv.includes('--dev');
const make = async (o) => Object.fromEntries((await build({ bundle: true, write: false, outfile: 'film.js', minify: !dev, logLevel: 'warning', legalComments: 'none', target: 'chrome120', ...o }).catch(() => process.exit(1))).outputFiles.map((f) => [f.path.split('.').pop(), f.text])); // esbuild has said what is wrong

// Of three.js only the names that src/ uses.
const known = await import('three');
const used = new Map([['three', new Set()]]);
for (const f of readdirSync('src', { recursive: true }).filter((f) => f.endsWith('.js'))) {
  const code = readFileSync(`src/${f}`, 'utf8');
  for (const [, name] of code.matchAll(/\bTHREE\.([A-Za-z_]\w*)/g)) if (name in known) used.get('three').add(name);
  for (const [, names, from] of code.matchAll(/import\s*\{([^}]+)\}\s*from\s*['"](three(?:\/[^'"]+)?)['"]/g)) for (const n of names.split(',').map((n) => n.trim().split(/\s+as\s+/)[0]).filter(Boolean)) (used.get(from) ?? used.set(from, new Set()).get(from)).add(n);
}
const list = (from) => [...used.get(from) ?? []].sort().join(', ');
const library = await make({ stdin: { contents: [...used.keys()].map((from) => `export { ${list(from)} } from '${from}';`).join('\n'), resolveDir: '.' }, format: 'cjs' });
const outside = { name: 'outside', setup(b) {
  b.onResolve({ filter: /^three(\/|$)/ }, ({ path }) => ({ path, namespace: 'three' }));
  b.onLoad({ filter: /.*/, namespace: 'three' }, ({ path }) => ({ contents: `export const { ${list(path)} } = window.THREE;` }));
} };
const film = await make({ entryPoints: ['src/main.js'], format: 'iife', sourcemap: dev && 'external', sourcesContent: false, loader: { '.svg': 'text' }, plugins: [data, outside], logOverride: { 'import-is-undefined': 'error' } });
writeFileSync('film.js', film.js);
if (dev) writeFileSync('node_modules/.film.map', film.map); // for tools/page.mjs, which says where a mistake is
writeFileSync('parts.js', `"use strict";
/**
 * @license
 * Copyright 2010-2026 Three.js Authors
 * SPDX-License-Identifier: MIT
 */
(function (root, factory) {
  if (typeof define === 'function' && define.amd) define(['module'], factory);
  else { const module = { exports: {} }; factory(module); root.THREE = module.exports; root.DATA = module.data; }
})(this, function (module) {
${library.js}
module.data = {${Object.keys(kept).sort().map((name) => `\n${JSON.stringify(name)}: ${kept[name]},`).join('')}
};
});
`);
writeFileSync('parts.js.LEGAL.txt', `parts.js contains three.js, under this licence:\n\n${readFileSync('node_modules/three/LICENSE', 'utf8')}`);

// One place for lengths and sizes: src/timing.js.
const text = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const was = readFileSync('index.html', 'utf8');
const now = was
  .replace(/<title>.*?<\/title>/s, `<title>${text(brand.name)}: a film</title>`)
  .replace(/aria-label=".*?"/s, `aria-label="${text(brand.about)}"`)
  .replace(/data-duration="[\d.]+"/g, `data-duration="${+LENGTH.toFixed(4)}"`)
  .replace(/data-fps="\d+"/, `data-fps="${FPS}"`)
  .replace(/data-width="\d+"/, `data-width="${W}"`).replace(/data-height="\d+"/, `data-height="${H}"`)
  .replace(/content="width=\d+, height=\d+"/, `content="width=${W}, height=${H}"`)
  .replace(/width: \d+px; height: \d+px;/g, `width: ${W}px; height: ${H}px;`)
  .replace(/data-resolution="[\w-]+"/, `data-resolution="${W > H ? 'landscape' : W < H ? 'portrait' : 'square'}"`);
if (now !== was) writeFileSync('index.html', now);
if (!dev) console.log(`film.js is built. ${W} x ${H}, ${LENGTH.toFixed(2)} s at ${FPS} fps.${existsSync('assets/mix.wav') ? '' : ' There is no assets/mix.wav yet: npm run score.'}`);
if (film.js.length > 1e6) console.log(`film.js is ${(film.js.length / 1e6).toFixed(1)} MB. HyperFrames' check skips scripts over 1 MB, so move what is not code into a .json or a .txt.`);

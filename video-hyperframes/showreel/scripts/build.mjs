// Bundles src/ into film.js, which index.html loads.   node scripts/build.mjs [--watch]
import { readFileSync, writeFileSync } from 'node:fs';
import { build, context } from 'esbuild';
const options = { entryPoints: ['src/main.js'], bundle: true, format: 'iife', outfile: 'film.js', minify: !process.argv.includes('--dev'), loader: { '.json': 'json', '.txt': 'text', '.blood': 'text' }, logLevel: 'info', legalComments: 'linked', target: 'chrome120' };
if (process.argv.includes('--watch')) await (await context(options)).watch();
else {
  await build(options);
  // three.js is inside film.js, so its licence goes along, in full.
  writeFileSync('film.js.LEGAL.txt', `film.js contains three.js, under this licence:\n\n${readFileSync('node_modules/three/LICENSE', 'utf8')}`);
}

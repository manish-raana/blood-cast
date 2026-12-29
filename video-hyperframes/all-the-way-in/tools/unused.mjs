// What the film doesn't use any more: shots and parts of the starter, data, assets and fonts.   node tools/unused.mjs [--delete]
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

process.chdir(path.resolve(import.meta.dirname, '..'));
const all = (dir) => (existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && !e.name.startsWith('.')).map((e) => path.join(e.parentPath, e.name)) : []);
const blank = Object.fromEntries(['.png', '.jpg', '.jpeg', '.webp', '.svg', '.txt'].map((e) => [e, 'text']));
const { metafile } = await build({ entryPoints: ['src/main.js', 'src/score/score.js'], bundle: true, write: false, metafile: true, outdir: 'x', platform: 'neutral', external: ['three', 'three/*', 'node:*'], loader: { '.json': 'json', ...blank }, logLevel: 'error' });
const used = new Set(Object.keys(metafile.inputs).map((f) => path.normalize(f)));
// The engine stays whole, and these are read by the scripts.
const kept = (f) => used.has(f) || f.startsWith('src/engine/') || f === path.normalize('assets/mix.wav') || f.startsWith('assets/fonts/');
const left = [...all('src'), ...all('assets')].filter((f) => !kept(f));
const fonts = readFileSync('fonts.config.mjs', 'utf8').replace(/^\s*\/\/.*$/gm, '');
const packages = Object.keys(JSON.parse(readFileSync('package.json', 'utf8')).devDependencies).filter((p) => p.startsWith('@fontsource') && !fonts.includes(p));
if (!left.length && !packages.length) console.log('Everything here is used.');
for (const f of left) console.log(process.argv.includes('--delete') ? 'deleted  ' : 'not used  ', f);
if (process.argv.includes('--delete')) for (const f of left) rmSync(f);
if (packages.length) console.log(`fonts.config.mjs doesn't use ${packages.join(' or ')}: npm uninstall ${packages.join(' ')}, and remove the licence from assets/fonts.`);

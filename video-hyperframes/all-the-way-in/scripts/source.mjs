// Packs BloodCast's own source, every line of it, for the city at the bottom of the film.   node scripts/source.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const root = '../..';
const files = execFileSync('git', ['-C', root, 'ls-files', 'app', 'core', 'motion', 'native'], { encoding: 'utf8' }).split('\n').filter((f) => /\.(blood|swift|m|h|c)$/.test(f)).sort();
const list = [];
const all = [];
for (const f of files) {
  const lines = readFileSync(`${root}/${f}`, 'utf8').replace(/\n$/, '').split('\n');
  list.push([f, lines.length]);
  all.push(...lines);
}
const z = deflateSync(Buffer.from(all.join('\n')), { level: 9 }).toString('base64');
writeFileSync('src/data/source.json', JSON.stringify({ files: list, z }));
console.log(`${files.length} files, ${all.length} lines, ${Math.round(z.length / 1024)} KB packed`);

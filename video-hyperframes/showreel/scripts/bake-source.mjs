// Writes src/data/source.txt: BloodCast's own source, as the one long line that bar 11 is papered with.
// node scripts/bake-source.mjs
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '../../..');
const files = ['motion/layout.blood', 'core/stream.blood', 'core/broadcast.blood', 'motion/director.blood', 'core/destination.blood', 'core/effects.blood', 'motion/math.blood', 'core/settings.blood'];
const glyphs = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../src/data/glyphs.json'), 'utf8')).monob.g;
const text = files.filter((f) => fs.existsSync(path.join(root, f))).map((f) => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
// Runs of space become one, and any letter the font here doesn't have is left out.
const out = [...text.replace(/\s+/g, ' ')].filter((c) => glyphs[c]).join('').slice(0, 20000);
fs.writeFileSync(path.resolve(import.meta.dirname, '../src/data/source.txt'), out);
console.log(`${out.length} characters from ${files.filter((f) => fs.existsSync(path.join(root, f))).join(', ')}`);

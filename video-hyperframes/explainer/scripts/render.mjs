// Renders the film with HyperFrames.   node scripts/render.mjs [--output renders/film.mp4] [any flag of `hyperframes render`]
// For 4K: npm run render -- --resolution landscape-4k --workers 4 --output renders/film-4k.mp4
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync } from 'node:fs';
import { brand } from '../src/brand.js';
import { FPS } from '../src/timing.js';

const args = process.argv.slice(2);
const at = args.indexOf('--output');
const out = at < 0 ? 'renders/film.mp4' : args.splice(at, 2)[1];
const version = readFileSync('package.json', 'utf8').match(/hyperframes@[\d.]+/)[0];
const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit' });
mkdirSync('renders', { recursive: true });
// What is rendered is what is in src/ now.
run('node', ['scripts/build.mjs']);
if (!existsSync('assets/mix.wav')) run('node', ['scripts/score.mjs']);
else if ([...readdirSync('src/score').map((f) => `src/score/${f}`), 'src/timing.js'].some((f) => statSync(f).mtimeMs > statSync('assets/mix.wav').mtimeMs)) console.log('Note: src/score or src/timing.js is newer than assets/mix.wav. If the score should have changed, stop this and run: npm run score');
if (brand.name === 'Sample') console.log('Note: src/brand.js still has the starter\'s name and address in it.');
run('npx', ['--yes', version, 'render', '--fps', String(FPS), '--quality', 'high', '--browser-gpu', '--output', out, ...args]);
// The renderer turns the sound down a little and limits it again. The score is mastered already, so it goes back in as it
// was made. The picture is copied, not encoded twice.
const tmp = out.replace(/\.mp4$/, '.tmp.mp4');
run('ffmpeg', ['-v', 'error', '-y', '-i', out, '-i', 'assets/mix.wav', '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-shortest', '-movflags', '+faststart', tmp]);
renameSync(tmp, out);
console.log(`${out} is ready. Next: npm run verify -- ${out}`);

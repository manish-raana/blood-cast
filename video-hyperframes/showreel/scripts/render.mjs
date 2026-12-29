// Renders the film into renders/one-drop.mp4.   node scripts/render.mjs [any flag of `hyperframes render`]
import { execFileSync } from 'node:child_process';
import { mkdirSync, renameSync } from 'node:fs';
const args = process.argv.slice(2);
const at = args.indexOf('--output');
const out = at < 0 ? 'renders/one-drop.mp4' : args.splice(at, 2)[1];
const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit' });
mkdirSync('renders', { recursive: true });
run('npx', ['--yes', 'hyperframes@0.10.80', 'render', '--fps', '60', '--quality', 'high', '--browser-gpu', '--output', out, ...args]);
// The renderer turns the sound down a little and limits it again. The score is mastered already, so it goes back in
// as it was made. The picture is copied, not encoded twice.
const tmp = out.replace(/\.mp4$/, '.tmp.mp4');
run('ffmpeg', ['-v', 'error', '-y', '-i', out, '-i', 'assets/mix.wav', '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-shortest', '-movflags', '+faststart', tmp]);
renameSync(tmp, out);

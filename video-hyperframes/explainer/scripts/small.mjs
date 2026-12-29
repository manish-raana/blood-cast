// A smaller copy of a film, under a given size.   node scripts/small.mjs renders/film.mp4 [--mb 9.5] [--height 720]
import { execFileSync } from 'node:child_process';
import { statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i < 0 ? def : Number(args.splice(i, 2)[1]); };
const [mb, height] = [opt('mb', 9.5), opt('height', 720)];
const film = args[0] ?? 'renders/film.mp4';
const out = film.replace(/\.mp4$/, '-small.mp4');
const [w, h, s] = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height:format=duration', '-of', 'default=nw=1:nk=1', film], { encoding: 'utf8' }).trim().split('\n').map(Number);
const size = w >= h ? `-2:${height}` : `${height}:-2`; // `height` is the shorter side
const video = Math.floor((mb * 8e6 * 0.97) / s - 160e3);
const pass = (n, rest) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', film, '-vf', `scale=${size}:flags=lanczos`, '-c:v', 'libx264', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-b:v', String(video), '-pass', String(n), '-passlogfile', path.join(os.tmpdir(), `small-${process.pid}`), ...rest], { stdio: 'inherit' });
pass(1, ['-an', '-f', 'null', '-']);
pass(2, ['-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out]);
console.log(`${out}  ${(statSync(out).size / 1e6).toFixed(1)} MB`);

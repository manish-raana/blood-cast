// The whole film, small and rough, with its sound, in about a minute. For judging pace and cuts, not looks.
//   node tools/draft.mjs [--from 0] [--to 1200] [--scale 0.5] [--q 0.15] [--out renders/draft.mp4]
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { arg, open } from './page.mjs';

const { page, info, close } = await open({ scale: Number(arg('scale', 0.5)) });
const [from, to] = [Number(arg('from', 0)), Math.min(info.FRAMES, Number(arg('to', info.FRAMES)))];
const out = String(arg('out', 'renders/draft.mp4'));
mkdirSync(path.dirname(out), { recursive: true });
const sound = existsSync('assets/mix.wav') ? ['-ss', String(from / info.FPS), '-i', 'assets/mix.wav', '-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-shortest'] : [];
const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(info.FPS), '-i', '-', ...sound, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
const t0 = Date.now();
for (let f = from; f < to; f += 8) {
  const list = await page.evaluate((a, b, q) => { const r = []; for (let f = a; f < b; f++) { window.film.frame(f / window.film.FPS, q); r.push(document.getElementById('film').toDataURL('image/jpeg', 0.93).split(',')[1]); } return r; }, f, Math.min(f + 8, to), Number(arg('q', 0.15)));
  for (const j of list) if (!ff.stdin.write(Buffer.from(j, 'base64'))) await new Promise((ok) => ff.stdin.once('drain', ok));
}
ff.stdin.end();
await new Promise((ok) => ff.on('close', ok));
await close();
console.log(`${path.resolve(out)}  frames ${from} to ${to}, ${((Date.now() - t0) / 1000).toFixed(0)} s to make`);
process.exit(0);

// Stills of the film on one sheet, each with its frame number. Look at these all the time.
//   node tools/shoot.mjs --f 0,10,20-40:5     these frames
//   node tools/shoot.mjs --shot studio        one shot, 12 stills spread over it (--n 24 for more)
//   node tools/shoot.mjs --cuts               the frames on either side of every cut
//   node tools/shoot.mjs --sheet              the whole film, 40 stills
// Add --from renders/film.mp4 to any of them, and the stills come out of the finished file.
// Also: --out stills/name.png, --w 640 (width of a still on the sheet), --cols 4, --q 0.3 (fewer pictures a frame: faster, rougher),
// --scale 2 (draw it twice as large: with --w 3840 that is a real 4K still), --zoom x,y,w,h (only this part, in pixels of the frame),
// --each folder (also save each one full size).
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { arg, open } from './page.mjs';

const { page, info, close, errors } = await open({ scale: Number(arg('scale', 1)), build: !arg('nobuild', false) });
const { FRAMES, shots, cuts, W, H } = info;
const spread = (a, b, n) => Array.from({ length: n }, (_, i) => Math.round(a + ((b - 1 - a) * i) / Math.max(1, n - 1)));
let frames; let name = 'stills';
if (arg('f')) frames = String(arg('f')).split(',').flatMap((s) => { const m = s.match(/^(\d+)-(\d+)(?::(\d+))?$/); if (!m) return [Number(s)]; const r = []; for (let i = +m[1]; i <= +m[2]; i += +(m[3] || 1)) r.push(i); return r; });
else if (arg('shot')) {
  const names = Object.keys(shots);
  const i = names.indexOf(arg('shot'));
  if (i < 0) { console.log(`There is no shot "${arg('shot')}". There are: ${names.join(', ')}`); await close(); process.exit(1); }
  frames = spread(shots[names[i]], shots[names[i + 1]] ?? FRAMES, Number(arg('n', 12)));
  name = names[i];
} else if (arg('cuts')) { frames = cuts.slice(1).flatMap((c) => [-3, -2, -1, 0, 1, 2].map((d) => c + d)); name = 'cuts'; }
else { frames = spread(0, FRAMES, Number(arg('n', 40))); name = 'sheet'; }
frames = frames.filter((f) => f >= 0 && f < FRAMES);
const cols = Number(arg('cols', arg('cuts') ? 6 : Math.min(frames.length > 16 ? 5 : 4, frames.length)));
const w = Number(arg('w', frames.length > 1 ? (arg('cuts') || frames.length > 16 ? 480 : 640) : W));
const zoom = arg('zoom') ? String(arg('zoom')).split(',').map(Number) : [0, 0, W, H];
const each = arg('each');
const out = String(arg('out', `stills/${name}.png`));
mkdirSync(path.dirname(out), { recursive: true });
if (each) mkdirSync(String(each), { recursive: true });

// From the finished file: ffmpeg takes the frames out of it, in order. They are marked as sRGB, or the browser would make them darker.
const from = arg('from');
const taken = from && mkdtempSync(path.join(os.tmpdir(), 'stills-'));
if (from) {
  frames = [...new Set(frames)].sort((a, b) => a - b);
  execFileSync('ffmpeg', ['-v', 'error', '-i', String(from), '-vf', `select='${frames.map((f) => `eq(n,${f})`).join('+')}',setparams=color_primaries=bt709:color_trc=iec61966-2-1`, '-fps_mode', 'passthrough', path.join(taken, '%05d.png')]);
}

await page.evaluate((n, cols, w, h) => {
  const c = window.sheet = Object.assign(document.createElement('canvas'), { width: cols * (w + 6) - 6, height: Math.ceil(n / cols) * (h + 6) - 6 });
  const g = window.pen = c.getContext('2d');
  g.fillStyle = '#444'; g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high';
}, frames.length, cols, w, Math.round((w * zoom[3]) / zoom[2]));
let slow = [0, 0]; let all = 0;
for (const [i, f] of frames.entries()) {
  const file = from ? readFileSync(path.join(taken, `${String(i + 1).padStart(5, '0')}.png`)).toString('base64') : '';
  const r = await page.evaluate(async (f, q, i, cols, w, [zx, zy, zw, zh], full, file) => {
    const t0 = performance.now();
    let film = document.getElementById('film');
    if (file) { film = new Image(); film.src = `data:image/png;base64,${file}`; await film.decode(); }
    else { window.film.frame(f / window.film.FPS, q); const gl = window.film.stage.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); }
    const ms = performance.now() - t0;
    const k = film.width / window.film.W; const h = Math.round((w * zh) / zw);
    const [x, y] = [(i % cols) * (w + 6), Math.floor(i / cols) * (h + 6)];
    window.pen.drawImage(film, zx * k, zy * k, zw * k, zh * k, x, y, w, h);
    window.pen.font = '600 15px monospace'; const tag = String(f); const tw = window.pen.measureText(tag).width;
    window.pen.fillStyle = 'rgba(0,0,0,0.72)'; window.pen.fillRect(x, y, tw + 12, 22);
    window.pen.fillStyle = '#fff'; window.pen.fillText(tag, x + 6, y + 16);
    return { ms, png: file || (full ? film.toDataURL('image/png').split(',')[1] : '') };
  }, f, Number(arg('q', 1)), i, cols, w, zoom, !!each, file);
  all += r.ms;
  if (r.ms > slow[1]) slow = [f, r.ms];
  if (each) writeFileSync(path.join(String(each), `${String(f).padStart(5, '0')}.png`), Buffer.from(r.png, 'base64'));
}
writeFileSync(out, Buffer.from((await page.evaluate(() => window.sheet.toDataURL('image/png'))).split(',')[1], 'base64'));
await close();
if (from) rmSync(taken, { recursive: true });
console.log(`${path.resolve(out)}  ${frames.length} stills, ${(all / frames.length).toFixed(0)} ms each, slowest ${slow[0]} (${slow[1].toFixed(0)} ms)${errors() ? `. ${errors()} ERRORS, see above` : ''}`);
process.exit(errors() ? 1 : 0);

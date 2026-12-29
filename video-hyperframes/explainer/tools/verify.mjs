// Measures a finished film. Run it on the very file that is handed over.   node tools/verify.mjs renders/film.mp4 [--match]
//   size, length and sound; black or frozen stretches; how much of it moves; frames that jump; flashes as WCAG 2.3.1
//   counts them; and that the sound is the score, in time. --match also compares frames with the page itself.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { Bus, SR, loudness, peak } from '../src/score/dsp.js';
import { FPS, FRAMES, H as FH, S, W as FW } from '../src/timing.js';
import { brand } from '../src/brand.js';

const film = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'renders/film.mp4';
if (!existsSync(film)) { console.log(`There is no ${film}.`); process.exit(1); }
const todo = [];
const say = (ok, text) => { console.log(`${ok === null ? '      ' : ok ? ' ok   ' : ' LOOK '} ${text}`); if (ok === false) todo.push(text); };
const shotAt = (f) => Object.entries(S).filter(([, a]) => f >= a).pop()?.[0] ?? '';

// ---- The file. ----
const info = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', film], { encoding: 'utf8' }));
const v = info.streams.find((s) => s.codec_type === 'video');
const a = info.streams.find((s) => s.codec_type === 'audio');
const [p, q] = v.r_frame_rate.split('/').map(Number);
console.log(film);
say(Math.abs(v.width / v.height - FW / FH) < 0.01 && p / q === FPS, `${v.width} x ${v.height}, ${p / q} fps, ${v.codec_name} ${v.pix_fmt}, ${(info.format.size / 1e6).toFixed(1)} MB`);
if (brand.name === 'Sample' || /replace-me/.test(brand.url)) say(false, 'the name or the address is still the one from the starter (src/brand.js)');
say(!!a, a ? `sound: ${a.codec_name}, ${a.sample_rate} Hz, ${a.channels} channels` : 'there is no sound');

// ---- The picture. Read once, kept small. ----
const [W, H] = FW >= FH ? [480, Math.round((480 * FH) / FW / 6) * 6] : [Math.round((480 * FW) / FH / 6) * 6, 480];
const [w, h] = [W / 3, H / 3];
const toLin = Float32Array.from({ length: 256 }, (_, i) => { const s = i / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
const lum = []; const red = []; const moved = [0]; const slow = []; const much = [0]; const mean = [];
await new Promise((done, bad) => {
  const ff = spawn('ffmpeg', ['-v', 'error', '-i', film, '-vf', `scale=${W}:${H}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { stdio: ['ignore', 'pipe', 'inherit'] });
  const size = W * H * 3; let buf = Buffer.alloc(size); let at = 0; let last = null; const past = [];
  const take = (F) => {
    const [L, R] = [new Float32Array(w * h), new Float32Array(w * h)];
    let sum = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3; const [r, g, b] = [toLin[F[i]], toLin[F[i + 1]], toLin[F[i + 2]]];
      const j = Math.floor(y / 3) * w + Math.floor(x / 3);
      L[j] += (0.2126 * r + 0.7152 * g + 0.0722 * b) / 9;
      if (r / Math.max(r + g + b, 1e-5) >= 0.8) R[j] += Math.max(r - g - b, 0) / 9;
      sum += F[i] + F[i + 1] + F[i + 2];
    }
    if (last) { let [n, d] = [0, 0]; for (let i = 0; i < size; i += 3) { const [x, y, z] = [Math.abs(F[i] - last[i]), Math.abs(F[i + 1] - last[i + 1]), Math.abs(F[i + 2] - last[i + 2])]; if (Math.max(x, y, z) > 10) n++; d += x + y + z; } moved.push(n / (W * H)); much.push(d / size); }
    // The same against a quarter of a second ago, which also sees a slow push in.
    const old = past.length >= FPS / 4 ? past.shift() : null;
    if (old) { let n = 0; for (let i = 0; i < size; i += 3) if (Math.abs(F[i] - old[i]) > 10 || Math.abs(F[i + 1] - old[i + 1]) > 10 || Math.abs(F[i + 2] - old[i + 2]) > 10) n++; slow.push(n / (W * H)); } else slow.push(1);
    past.push(F);
    lum.push(L); red.push(R); mean.push(sum / size); last = F;
  };
  ff.stdout.on('data', (c) => { let o = 0; while (o < c.length) { const n = Math.min(size - at, c.length - o); c.copy(buf, at, o, o + n); at += n; o += n; if (at === size) { take(buf); buf = Buffer.alloc(size); at = 0; } } });
  ff.on('close', (c) => (c ? bad(new Error('ffmpeg could not read the film')) : done()));
});
const N = lum.length;
say(N === FRAMES, `${N} frames, ${(N / FPS).toFixed(2)} s${N === FRAMES ? '' : ` (the film has ${FRAMES})`}`);
const stretches = (test, least) => { const out = []; let s = null; for (let i = 0; i <= N; i++) { const on = i < N && test(i); if (on && s === null) s = i; if (!on && s !== null) { if (i - s >= least) out.push([s, i - 1]); s = null; } } return out; };
const show = (l) => l.map(([x, y]) => `${x}-${y} (${((y - x + 1) / FPS).toFixed(2)} s, ${shotAt(x)})`).join(', ');
const black = stretches((i) => mean[i] < 3, 3);
say(!black.length, black.length ? `black at ${show(black)}` : 'no black stretches');
const still = stretches((i) => moved[i] < 0.004 && slow[i] < 0.004, Math.round(FPS * 0.2));
say(!still.length, still.length ? `nothing moves at ${show(still)}. Fine if it is meant: let one thing breathe` : 'nothing stands quite still for longer than half a second');
say(null, `visible motion in ${Math.round((100 * moved.filter((m) => m > 0.01).length) / N)}% of frames`);
const jumps = [];
for (let i = 1; i < N; i++) { const near = [...much.slice(Math.max(1, i - 4), i), ...much.slice(i + 1, i + 5)].sort((x, y) => x - y); const r = much[i] / ((near[Math.floor(near.length / 2)] ?? 0) + 0.6); if (r > 2.6 && much[i] > 4) jumps.push([i, r]); }
const cuts = new Set(Object.values(S));
const odd = jumps.filter(([f]) => !cuts.has(f));
say(null, `hard changes on a cut: ${jumps.filter(([f]) => cuts.has(f)).map(([f]) => `${f} (${shotAt(f)})`).join(', ') || 'none'}`);
say(odd.length ? null : true, odd.length ? `hard changes inside a shot, look at each: ${odd.map(([f, r]) => `${f} (${shotAt(f)}, x${r.toFixed(1)})`).join(', ')}` : 'no hard changes inside a shot');

// ---- Flashes. From one turn of an area's brightness to the next, the pixels that changed by a tenth of full brightness
// or more, less those that went the other way (that is movement, not a flash). A quarter of the area is a change, two
// opposite ones a flash, and more than three in a second is too many. ----
function turns(m, big) {
  const pts = [0]; let [way, hi, lo] = [0, 0, 0];
  for (let i = 1; i < m.length; i++) {
    if (m[i] > m[hi]) hi = i;
    if (m[i] < m[lo]) lo = i;
    if (way >= 0 && m[hi] - m[i] >= big && hi >= pts.at(-1)) { if (way === 1 || m[hi] - m[pts.at(-1)] >= big) pts.push(hi); way = -1; lo = hi = i; } else if (way <= 0 && m[i] - m[lo] >= big && lo >= pts.at(-1)) { if (way === -1 || m[pts.at(-1)] - m[lo] >= big) pts.push(lo); way = 1; hi = lo = i; }
  }
  pts.push(m.length - 1);
  return pts;
}
function changes(x, big, dark, [x0, y0, ww, hh]) {
  const m = x.map((f) => { let s = 0; for (let j = y0; j < y0 + hh; j++) for (let i = x0; i < x0 + ww; i++) s += f[j * w + i]; return s / (ww * hh); });
  const t = turns(m, big * 0.12); const out = [];
  for (let k = 0; k + 1 < t.length; k++) {
    const [A, B] = [x[t[k]], x[t[k + 1]]]; let n = 0;
    for (let j = y0; j < y0 + hh; j++) for (let i = x0; i < x0 + ww; i++) { const d = B[j * w + i] - A[j * w + i]; if (d >= big && A[j * w + i] < dark) n++; else if (d <= -big && B[j * w + i] < dark) n--; }
    const net = n / (ww * hh);
    if (Math.abs(net) >= 0.25) { const s = Math.sign(net); if (out.length && out.at(-1)[1] === s) out.at(-1)[0] = t[k + 1]; else out.push([t[k + 1], s]); }
  }
  return out.map((e) => e[0]);
}
const most = (ev) => ev.reduce((m, f) => { const n = ev.filter((g) => g >= f && g < f + FPS).length; return n > m[0] ? [n, f] : m; }, [0, 0]);
for (const [name, x, big, dark] of [['brightness', lum, 0.10, 0.80], ['red', red, 20 / 320, 1e9]]) {
  const [n, f] = most(changes(x, big, dark, [0, 0, w, h]));
  say(n / 2 <= 3, `flashes in ${name}, whole picture: ${(n / 2).toFixed(1)} in the worst second (the limit is 3)${n ? `, from frame ${f}, ${shotAt(f)}` : ''}`);
  const [ww, hh] = [Math.floor(w / 3), Math.floor(h / 3)]; const over = []; let worst = [0, 0]; let all = 0;
  for (let y = 0; y <= h - hh; y += Math.floor(hh / 3)) for (let xx = 0; xx <= w - ww; xx += Math.floor(ww / 3)) { all++; const m = most(changes(x, big, dark, [xx, y, ww, hh])); if (m[0] > worst[0]) worst = m; if (m[0] / 2 > 3.5) over.push(m); }
  say(over.length ? null : true, `flashes in ${name}, any ninth of the picture: ${(worst[0] / 2).toFixed(1)} at worst${worst[0] ? `, from frame ${worst[1]}, ${shotAt(worst[1])}` : ''}${over.length ? `. ${over.length} of ${all} areas go over, look at frames ${[...new Set(over.map((o) => o[1]))].sort((i, j) => i - j).slice(0, 8).join(', ')}` : ''}`);
}

// ---- The sound. ----
if (a) {
  const pcm = (f) => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-ac', '2', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 }); const x = new Float32Array(b.buffer, b.byteOffset, Math.floor(b.length / 4)); const o = new Bus(x.length >> 1); for (let i = 0; i < o.n; i++) { o.l[i] = x[i * 2]; o.r[i] = x[i * 2 + 1]; } return o; };
  const mine = pcm(film);
  const [L, P] = [loudness(mine), peak(mine)];
  say(L > -16 && L < -12.5 && P <= -0.8, `sound: ${L.toFixed(1)} LUFS, peaks at ${P.toFixed(1)} dBTP. Measured, not listened to`);
  if (existsSync('assets/mix.wav')) {
    const mix = pcm('assets/mix.wav');
    // Find the shift that fits best, near the loudest second.
    let [i0, e0] = [0, 0]; for (let i = 0; i + SR < mix.n - 4000; i += SR / 4) { let e = 0; for (let j = i; j < i + SR; j += 7) e += mix.l[j] ** 2; if (e > e0) [e0, i0] = [e, i]; }
    let best = [0, -Infinity]; for (let s = -3000; s <= 3000; s++) { let c = 0; for (let j = i0; j < i0 + SR; j += 3) c += mix.l[j] * (mine.l[j + s] || 0); if (c > best[1]) best = [s, c]; }
    const ms = (best[0] / SR) * 1000;
    say(Math.abs(ms) < 25, `the sound is ${Math.abs(ms).toFixed(1)} ms ${ms < 0 ? 'early' : 'late'} against the score`);
  }
}

// ---- Is every frame the one it should be? ----
if (process.argv.includes('--match')) {
  const { open } = await import('./page.mjs');
  const { page, close } = await open({ scale: 0.25, build: false });
  const pick = Array.from({ length: 24 }, (_, i) => Math.round(((i + 0.5) / 24) * FRAMES));
  const [mw, mh] = [Math.round(FW / 4), Math.round(FH / 4)]; let wrong = [];
  for (const f of pick) {
    const png = Buffer.from(await page.evaluate((t) => { window.film.frame(t, 1); return document.getElementById('film').toDataURL('image/png').split(',')[1]; }, f / FPS), 'base64');
    const raw = (args, input) => execFileSync('ffmpeg', ['-v', 'error', ...args, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { input, maxBuffer: 1 << 28 });
    const own = raw(['-f', 'image2pipe', '-i', '-', '-vf', `scale=${mw}:${mh}`], png);
    const first = Math.max(0, f - 2);
    const got = raw(['-ss', String(Math.max(0, (first - 0.5) / FPS)), '-i', film, '-frames:v', '5', '-vf', `scale=${mw}:${mh}:flags=area`, '-fps_mode', 'passthrough']); // or ffmpeg repeats the first one
    const e = Array.from({ length: Math.floor(got.length / own.length) }, (_, k) => { let s = 0; const o = k * own.length; for (let i = 0; i < own.length; i++) s += (got[o + i] - own[i]) ** 2; return s / own.length; });
    const right = f - first; const low = Math.min(...e);
    if (e[right] - low > 1.2) wrong.push(f);
  }
  await close();
  say(!wrong.length, wrong.length ? `frames that do not match the page: ${wrong.join(', ')}` : `${pick.length} frames compared with the page: all are the right ones`);
}
console.log(todo.length ? `\n${todo.length} to look at.` : '\nNothing to look at.');
process.exit(0);

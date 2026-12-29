// Plays src/score, puts the voice in, and masters it into assets/mix.wav.   node scripts/score.mjs [--stems folder]
//
// The voice is one take, cut into its lines, and each line is laid on its own frame. Under it the band goes down: most of all in the
// middle, where words are, less at the bottom and at the top, so the groove stays. What the picture does stays almost as loud.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { compose } from '../src/score/score.js';
import { SR, Bus, compress, db, filter, limit, loudness, peak, wav } from '../src/score/dsp.js';
import { FPS, FRAMES, SAID } from '../src/timing.js';

const LUFS = -14;
const CEILING = -2.4; // dBTP. AAC adds up to 1.1 dB.
// How far things go down while somebody talks, in dB.
const DOWN = { low: -7, mid: -13, high: -10, wind: -10, picture: -5 };
const at = (frame) => Math.round((frame / FPS) * SR);
const n = at(FRAMES);

// ---- The voice ----
const TAKE = 'voice/take-1.mp3';
const spoken = existsSync(TAKE);
const raw = spoken && execFileSync('ffmpeg', ['-v', 'error', '-i', TAKE, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
const take = spoken ? new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4) : new Float32Array(1);
const voice = new Bus(n);
const loud = (x) => { const b = new Bus(Math.max(x.length, SR / 2)); b.l.set(x); b.r.set(x); return loudness(b, { window: 0.2, hop: 0.05 }); };
const lines = !spoken ? [] : SAID.map((l, i) => {
  // A little air on both sides, but never a piece of the next line.
  const before = Math.min(0.05, (l.from - (SAID[i - 1]?.to ?? -1)) / 2), after = Math.min(0.12, ((SAID[i + 1]?.from ?? 1e9) - l.to) / 2);
  const a = Math.max(0, Math.round((l.from - before) * SR)), b = Math.round((l.to + after) * SR);
  return { ...l, x: take.slice(a, b), at: at(l.f) - (Math.round(l.from * SR) - a), before, after };
});
const usual = lines.map((l) => loud(l.x)).sort((p, q) => p - q)[Math.floor(lines.length / 2)];
for (const l of lines) {
  // Quiet lines come up and loud ones go down, two thirds of the way.
  const g = db(Math.max(-4, Math.min(4, (usual - loud(l.x)) * 0.66)));
  const [up, off] = [l.before * SR, l.after * SR];
  l.x.forEach((v, i) => { const j = l.at + i; if (j < 0 || j >= n) return; const y = v * g * Math.min(1, i / up) * Math.min(1, (l.x.length - i) / off); voice.l[j] += y; voice.r[j] += y; });
}
const set = (bus, lufs) => bus.ride(((g) => () => g)(db(lufs - loudness(bus))));
let held = 0;
if (spoken) {
  filter(voice, 'hp', 82, 0.7);
  voice.add(filter(new Bus(n).add(voice), 'hp', 3000, 0.6), 0.22);
  set(voice, -17);
  held = compress(voice, { over: -21, ratio: 2.4, attack: 0.006, release: 0.12, knee: 8 });
  set(voice, -16);
}

// ---- How much somebody is talking, 0 to 1: down before the first word, up again after the last one, and not in between. ----
const talk = new Float32Array(n);
if (spoken) {
  const spans = [];
  for (const l of SAID) { const [a, b] = [at(l.f), at(l.end)]; if (spans.length && a - spans.at(-1)[1] < 0.62 * SR) spans.at(-1)[1] = b; else spans.push([a, b]); }
  const [down, up] = [0.2 * SR, 0.4 * SR];
  for (const [a, b] of spans) for (let i = Math.max(0, a - down); i < Math.min(n, b + up); i++) { const u = i < a ? (i - a + down) / down : i > b ? 1 - (i - b) / up : 1; talk[i] = Math.max(talk[i], u * u * (3 - 2 * u)); }
}

// ---- The band, and the room it makes ----
const { music, picture, wind, mix } = compose();
for (const b of [music, picture, wind]) filter(b, 'hp', 28, 0.7);
music.add(filter(new Bus(n).add(music), 'hp', 3400, 0.6), 0.3);
set(music, -18);
const glue = compress(music, { over: -19, ratio: 2, attack: 0.02, release: 0.16 });
const low = filter(new Bus(n).add(music), 'lp', 230, 0.6), high = filter(new Bus(n).add(music), 'hp', 5200, 0.6);
const mid = new Bus(n).add(music).add(low, -1).add(high, -1);
const ducked = new Bus(n);
for (const [b, down] of [[low, DOWN.low], [mid, DOWN.mid], [high, DOWN.high]]) ducked.add(b.ride((i) => db(down * talk[i])));
picture.ride(((g) => (i) => g * db(DOWN.picture * talk[i]))(db(-26.5 - loudness(picture))));
wind.ride(((g) => (i) => g * db(DOWN.wind * talk[i]))(db(-29 - loudness(wind))));
const under = new Bus(n).add(ducked).add(picture).add(wind);

// ---- Is the voice on top of it? Line by line, as loud as ears find them. ----
const part = (b, a, z) => { const p = new Bus(z - a); p.l.set(b.l.subarray(a, z)); p.r.set(b.r.subarray(a, z)); return loudness(p, { window: Math.min(0.3, (z - a) / SR - 0.001), hop: 0.05 }); };
const over = SAID.map((l) => [l.id, part(voice, at(l.f), at(l.end)), part(under, at(l.f), at(l.end))]);
if (spoken && process.argv.includes('--lines')) for (const [id, v, u] of over) console.log(id.padEnd(8), v.toFixed(1).padStart(6), u.toFixed(1).padStart(7), (v - u).toFixed(1).padStart(6));
const least = over.reduce((a, b) => (b[1] - b[2] < a[1] - a[2] ? b : a));

// ---- The master ----
const all = new Bus(n).add(under).add(voice);
const top = 0.72;
for (const x of [all.l, all.r]) for (let i = 0; i < n; i++) { const a = Math.abs(x[i]); if (a > top) x[i] = Math.sign(x[i]) * (top + (1 - top) * Math.tanh((a - top) / (1 - top))); }
// Loudness and limiting pull on each other, so go round a few times.
let gain = db(LUFS - loudness(all)), most = 0, out;
for (let k = 0; k < 4; k++) {
  out = new Bus(n).add(all, gain);
  most = limit(out, CEILING);
  gain *= db(LUFS - loudness(out));
}
const last = SR * 0.25;
out.ride((i) => (n - i < last ? ((n - i) / last) ** 1.5 : 1));
mkdirSync('assets', { recursive: true });
writeFileSync('assets/mix.wav', wav(out));
console.log(`assets/mix.wav  ${(n / SR).toFixed(2)} s  ${loudness(out).toFixed(1)} LUFS  ${peak(out).toFixed(1)} dBTP  limiter ${most.toFixed(1)} dB at most, glue ${glue.toFixed(1)}, voice ${held.toFixed(1)}`);
console.log(spoken ? `the voice is ${(least[1] - least[2]).toFixed(1)} dB over everything else where it is least ("${least[0]}")` : `${TAKE} is missing, so this is the music and the clicks, without a voice. README.md says how to add one.`);

const i = process.argv.indexOf('--stems');
if (i > 0) {
  const dir = process.argv[i + 1];
  mkdirSync(dir, { recursive: true });
  for (const [name, b] of Object.entries({ ...mix, voice, ducked, picture, wind, under })) writeFileSync(`${dir}/${name}.wav`, wav(b));
}

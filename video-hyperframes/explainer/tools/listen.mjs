// The score as numbers and bars, because nobody here can hear it.
//   node tools/listen.mjs            how loud every half beat is, and what comes right after a cut: hits should stand out, hushes should dip
//   node tools/listen.mjs --stems    how loud each instrument is in each shot, after its fader
//   node tools/listen.mjs --bands    where the energy is in each shot, from the lowest to the highest: mud and holes show here
import { readFileSync } from 'node:fs';
import { compose } from '../src/score/score.js';
import { Bus, SR, Svf, loudness, peak } from '../src/score/dsp.js';
import { BEAT, FPS, FRAMES, S, on } from '../src/timing.js';

const names = Object.entries(S).filter(([, f]) => f < FRAMES);
const heads = () => console.log(''.padEnd(9) + names.map(([n]) => n.slice(0, 7).padStart(8)).join(''));
/** One row: how loud a sound is in each shot. */
const row = (name, b, gain = 0) => console.log(name.padEnd(9) + names.map(([, at], i) => {
  const [a, n] = [at, (names[i + 1]?.[1] ?? FRAMES) - at].map((f) => Math.round((f / FPS) * SR));
  let sum = 0;
  for (let j = a; j < Math.min(a + n, b.l.length); j++) sum += b.l[j] ** 2 + b.r[j] ** 2;
  const v = 10 * Math.log10(sum / n + 1e-12) + gain;
  return v < -60 ? '       .' : v.toFixed(0).padStart(8);
}).join(''));
const mix = () => {
  const b = readFileSync('assets/mix.wav');
  const x = new Bus((b.length - 44) / 4);
  for (let i = 0; i < x.l.length; i++) { x.l[i] = b.readInt16LE(44 + i * 4) / 32768; x.r[i] = b.readInt16LE(46 + i * 4) / 32768; }
  return x;
};

if (process.argv.includes('--stems')) {
  const { mix, desk } = compose();
  heads();
  for (const [name, b] of Object.entries(mix)) row(name, b, desk[name].gain);
} else if (process.argv.includes('--bands')) {
  const x = mix();
  heads();
  for (const [name, low, high] of [['sub', 0, 60], ['low', 60, 200], ['low mid', 200, 500], ['mid', 500, 2000], ['high', 2000, 6000], ['air', 6000, 0]]) {
    // Twice over, so that what is outside the band is really gone.
    const only = (ch) => { let y = ch; for (const [f, kind] of [[low, 'hp'], [low, 'hp'], [high, 'lp'], [high, 'lp']]) if (f) { const s = new Svf(f, 0.7); y = y.map((v) => s.run(v)[kind]); } return y; };
    row(name, { l: only(x.l), r: only(x.r) });
  }
  row('all', x);
} else {
  const x = mix();
  // From half beat to half beat, and from each cut: one that isn't on a half beat would be mixed with the hush before it.
  const marks = [...new Set([...Array.from({ length: Math.ceil((FRAMES / BEAT) * 2) }, (_, i) => (i * BEAT) / 2), ...names.map(([, f]) => f)])].filter((f) => f < FRAMES).sort((a, b) => a - b);
  marks.forEach((f, i) => {
    const n = Math.round((((marks[i + 1] ?? FRAMES) - f) / FPS) * SR);
    const a = Math.round((f / FPS) * SR);
    const part = new Bus(n);
    part.l.set(x.l.subarray(a, a + n)); part.r.set(x.r.subarray(a, a + n));
    const v = loudness(part, { window: n / SR - 1e-3, hop: 99, list: true })[0];
    const beat = (f - on(1)) / BEAT;
    const at = names.find(([, s]) => s === f);
    console.log(String(f).padStart(6), `bar ${Math.floor(beat / 4) + 1}.${+((((beat % 4) + 4) % 4) + 1).toFixed(2)}`.padEnd(10), v.toFixed(1).padStart(6), '#'.repeat(Math.max(0, Math.round((v + 40) * 1.6))), at ? `<- ${at[0]}` : '');
  });
  console.log(`whole: ${loudness(x).toFixed(1)} LUFS, ${peak(x).toFixed(1)} dBTP, ${(x.l.length / SR).toFixed(2)} s`);
}

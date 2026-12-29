// Plays src/score into assets/mix.wav, mastered to -14 LUFS.   node scripts/score.mjs [--stems folder]
import { mkdirSync, writeFileSync } from 'node:fs';
import { compose } from '../src/score/score.js';
import { SR, Bus, compress, db, filter, limit, loudness, peak, wav } from '../src/score/dsp.js';

const LUFS = -14;
const CEILING = -2.4; // dBTP. AAC adds up to 1.1 dB to this score.

const { all, mix } = compose();
filter(all, 'hp', 28, 0.7);
// A little more light on top.
all.add(filter(new Bus(all.n).add(all), 'hp', 3400, 0.6), 0.36);
// Bring it to a known level first, so the compressor always does the same thing.
all.ride(((g) => () => g)(db(-15 - loudness(all))));
const glue = compress(all, { over: -15, ratio: 1.8, attack: 0.02, release: 0.16 });
// Round the tallest peaks before the limiter has to.
const top = 0.72;
for (const x of [all.l, all.r]) for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > top) x[i] = Math.sign(x[i]) * (top + (1 - top) * Math.tanh((a - top) / (1 - top))); }
// Loudness and limiting pull on each other, so go round a few times.
let gain = db(LUFS - loudness(all)), held = 0, out;
for (let k = 0; k < 4; k++) {
  out = { ...all, l: all.l.map((v) => v * gain), r: all.r.map((v) => v * gain) };
  Object.setPrototypeOf(out, Object.getPrototypeOf(all));
  held = limit(out, CEILING);
  gain *= db(LUFS - loudness(out));
}
const last = SR * 0.25;
out.ride((i) => (out.n - i < last ? ((out.n - i) / last) ** 1.5 : 1));
mkdirSync('assets', { recursive: true });
writeFileSync('assets/mix.wav', wav(out));
console.log(`assets/mix.wav  ${(out.n / SR).toFixed(2)} s  ${loudness(out).toFixed(1)} LUFS  ${peak(out).toFixed(1)} dBTP  glue ${glue.toFixed(1)} dB  limiter ${held.toFixed(1)} dB at most`);

const i = process.argv.indexOf('--stems');
if (i > 0) { const dir = process.argv[i + 1]; mkdirSync(dir, { recursive: true }); for (const [name, b] of Object.entries(mix)) writeFileSync(`${dir}/${name}.wav`, wav(b)); }

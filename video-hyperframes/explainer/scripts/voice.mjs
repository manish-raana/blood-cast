// Finds out when each word is said, and how loud the voice is at every moment.   node scripts/voice.mjs
// Reads voice/take-1.mp3 and the lines in src/timing.js, writes src/data/voice.json. Run it again when a line changes.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { FPS, SAID } from '../src/timing.js';

const SR = 48000;
const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', 'voice/take-1.mp3', '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
const x = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
const HOP = 0.01;
const db = (t, w) => { let e = 0; const [a, b] = [Math.round((t - w / 2) * SR), Math.round((t + w / 2) * SR)]; for (let i = a; i < b; i++) e += (x[i] || 0) ** 2; return 10 * Math.log10(e / (b - a) + 1e-12); };
const loud = Array.from({ length: Math.ceil(x.length / SR / HOP) }, (_, i) => Math.min(1, Math.max(0, (db(i * HOP, 0.03) + 55) / 40)));

// Words have a length one can guess from their letters, and between two of them the voice is usually lower. The boundaries that
// fit both best are found one after another.
const long = (w) => { const s = w.toLowerCase().replace(/[^a-z]/g, ''); const vowels = (s.match(/[aeiouy]+/g) ?? ['']).length; return 0.05 + 0.075 * Math.max(1, vowels) + 0.032 * s.length; };
const words = {};
for (const l of SAID) {
  const list = l.text.split(/\s+/).filter((w) => w !== '|');
  const pins = new Map(l.at ?? []);
  const n = Math.round((l.to - l.from) / HOP);
  const [a, b] = [l.from + 0.03, l.to - 0.04];
  const guess = list.map(long);
  const k = (b - a) / guess.reduce((s, v) => s + v, 0);
  // cost[j][i]: the best way to have the first j words end at step i.
  let cost = Array.from({ length: n + 1 }, (_, i) => (Math.abs(l.from + i * HOP - a) < HOP / 2 ? 0 : Infinity));
  const back = [];
  list.forEach((w, j) => {
    const want = guess[j] * k;
    const next = new Array(n + 1).fill(Infinity);
    const from = new Array(n + 1).fill(0);
    for (let i = 0; i <= n; i++) {
      const t = l.from + i * HOP;
      const last = j === list.length - 1;
      if (last && Math.abs(t - b) > HOP / 2) continue;
      if (!last && pins.has(j + 1) && Math.abs(t - pins.get(j + 1)) > HOP / 2) continue;
      for (let h = 0; h < i; h++) {
        if (cost[h] === Infinity) continue;
        const d = (i - h) * HOP;
        const c = cost[h] + ((d - want) / want) ** 2 + (last ? 0 : 0.55 * loud[Math.round(t / HOP)]);
        if (c < next[i]) { next[i] = c; from[i] = h; }
      }
    }
    back.push(from);
    cost = next;
  });
  let i = cost.indexOf(Math.min(...cost));
  if (!Number.isFinite(cost[i])) throw new Error(`The words of "${l.id}" don't fit: check its \`at\`.`);
  const starts = [];
  for (let j = list.length - 1; j >= 0; j--) { i = back[j][i]; starts.unshift(+(l.from + i * HOP).toFixed(2)); }
  words[l.id] = starts;
  console.log(l.id.padEnd(8), list.map((w, j) => `${starts[j].toFixed(2)} ${w}`).join('  '));
}
// How loud, 0 to 1, for every frame of the take: quick to rise and slower to fall, the way a mouth is.
let now = 0;
const level = Array.from({ length: Math.ceil((x.length / SR) * FPS) }, (_, f) => { const v = loud[Math.round(f / FPS / HOP)] ?? 0; now = v > now ? now + (v - now) * 0.7 : now + (v - now) * 0.22; return +now.toFixed(3); });
writeFileSync('src/data/voice.json', JSON.stringify({ words, level }));
console.log(`src/data/voice.json  ${Object.values(words).flat().length} words, ${level.length} frames`);

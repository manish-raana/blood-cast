// Writes captions.srt from the lines in src/timing.js, for places that take subtitles as a file of their own.   node scripts/subs.mjs
import { writeFileSync } from 'node:fs';
import { FPS, SAID } from '../src/timing.js';

const WIDE = 42; // characters in a line. Two lines at most.
const plain = (l) => l.text.replace(/ \| /g, ' ').replace('...', '…');
const cues = [];
for (const l of SAID) {
  const c = cues.at(-1);
  const text = c ? `${c.text} ${plain(l)}` : '';
  // Short lines share a caption with what follows, as long as the voice hardly stops and two lines are enough.
  if (c && l.f - c.end < 0.75 * FPS && text.length <= WIDE * 1.7 && l.end - c.from < 5.5 * FPS && !(/[.?]$/.test(c.text) && c.text.length > 24)) Object.assign(c, { text, end: l.end });
  else cues.push({ from: l.f, end: l.end, text: plain(l) });
}
// Stay a moment after the last word, but not into the next caption, and never less than a second.
cues.forEach((c, i) => { const next = cues[i + 1]?.from ?? Infinity; c.end = Math.min(next - 2, Math.max(c.end + 0.35 * FPS, c.from + FPS)); });
const time = (f) => { const ms = Math.round((f / FPS) * 1000); const p = (v, n = 2) => String(Math.floor(v)).padStart(n, '0'); return `${p(ms / 3600000)}:${p((ms / 60000) % 60)}:${p((ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
const fold = (t) => {
  if (t.length <= WIDE) return t;
  const words = t.split(' ');
  let best = null;
  for (let i = 1; i < words.length; i++) {
    const [a, b] = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const cost = Math.abs(a.length - b.length) + (a.length > WIDE || b.length > WIDE ? 100 : 0) - (/[.?…]$/.test(a) ? 34 : /[,:]$/.test(a) ? 26 : 0);
    if (!best || cost < best.cost) best = { cost, t: `${a}\n${b}` };
  }
  return best.t;
};
writeFileSync('captions.srt', cues.map((c, i) => `${i + 1}\n${time(c.from)} --> ${time(c.end)}\n${fold(c.text)}\n`).join('\n'));
console.log(`captions.srt  ${cues.length} captions`);

// Flat words: lines that fill the frame from edge to edge, lines whose letters move one by one, and typing.
import * as THREE from 'three';
import { type, box } from '../engine/flat.js';
import { layout, line, metrics, part } from '../engine/type.js';
import { clamp, spring } from '../engine/ease.js';
import { FPS } from '../timing.js';

/**
 * A word that is stretched to a box, however tall or wide: set it with `.fit(x, y, w, h)`, x and y being its bottom
 * left corner. It runs from the ink of its first letter to the ink of its last, so lines end flush.
 */
export function filling(face, text, hex, o = {}) {
  const cap = metrics(face).cap;
  const geo = line(face, text, { size: 1 / cap, n: o.n ?? 24, track: o.track ?? 0 });
  geo.computeBoundingBox();
  const b = geo.boundingBox;
  const low = Math.min(0, b.min.y);
  geo.translate(-b.min.x, -low, 0);
  const m = type('', '', 1, hex, { ...o, geo });
  const [w0, h0] = [b.max.x - b.min.x, b.max.y - low];
  m.ratio = w0 / h0; // its natural shape
  m.fit = (x, y, w, h) => { m.visible = h > 0.5 && w > 0.5; m.position.set(x, y, 0); m.scale.set(w / w0, h / h0, 1); return m; };
  return m;
}

/**
 * A line as single letters. Each has `.home` (x, y), `.i` and `.ch`, and sits there until you move it. `align` 0 starts
 * at x, 0.5 is centred on it. `y` is the baseline.
 */
export function row(face, text, size, hex, { x = 0, y = 0, align = 0.5, track = 0, n = 12, ...o } = {}) {
  const l = layout(face, text, track);
  const x0 = x - l.width * size * part(align);
  const all = l.glyphs.filter((g) => g.ch !== ' ').map((g, k) => {
    const m = type(face, g.ch, size, hex, { n, align: 0.5, ...o });
    m.home = [x0 + (g.x + g.w / 2) * size, y];
    m.wide = g.w * size;
    m.i = g.i;
    m.k = k;
    m.ch = g.ch;
    m.position.set(...m.home, 0);
    return m;
  });
  all.width = l.width * size;
  all.x0 = x0;
  return all;
}

/** Brings a row up letter by letter from frame `from`: `each` frames apart, from `rise` below. */
export function rise(letters, x, from, { each = 0.45, low = 46, hz = 3.6, damp = 0.62 } = {}) {
  for (const m of letters) {
    const u = (x - from - m.k * each) / FPS;
    m.position.set(m.home[0], m.home[1] - low * (1 - spring(u, hz, damp)), 0);
    m.fade(clamp(u * 20));
  }
}

/** Types a row (use 'mono'): shows what has been typed by frame `x` and says how many letters that is. `each` may be a list of frames. */
export function typed(letters, x, from, each = 1.6) {
  const when = (k) => (Array.isArray(each) ? each[k] ?? each[each.length - 1] : from + k * each);
  let n = 0;
  for (const m of letters) { m.visible = x >= when(m.k); if (m.visible) n = m.k + 1; }
  return n;
}
/** A caret for a row, `tall` pixels high. Put it after letter `n` with `.after(n)`, blink it with `.fade()`. */
export function caret(letters, size, hex, { wide = 0.06, tall = 1.15, rise: up = 0.34 } = {}) {
  const m = box(size * wide, size * tall, { fill: hex });
  m.after = (n) => { const l = letters[Math.min(n, letters.length) - 1]; m.position.set(l ? l.home[0] + l.wide / 2 + size * wide : letters.x0, letters[0].home[1] + size * up, 0); return m; };
  return m.after(0);
}

// The cutting room: which shot is on, how its frames are finished, and what HyperFrames and the tools ask for.
import { Stage } from './stage.js';
import { smoother, span } from './ease.js';
import { FPS, FRAMES, LENGTH, W, H, S } from '../timing.js';

/** How a frame is finished. Mix your own: { ...LOOKS.lens, grain: 0.04 }. */
export const LOOKS = {
  // Filmed through a lens: a little glow, grain, darker corners, colours that part towards the edge.
  lens: { bloom: 0.10, knee: 1, grain: 0.02, vig: 0.2, fringe: 0.006 },
  // The same with small text in it, which would come apart in its colours.
  text: { bloom: 0.10, knee: 1, grain: 0.02, vig: 0.2, fringe: 0.002 },
  // Flat artwork stays flat: there is no lens in front of it.
  flat: { bloom: 0, knee: 1, grain: 0.012, vig: 0, fringe: 0 },
  // Black and white has no colour anywhere, the lens included.
  mono: { bloom: 0.10, knee: 1, grain: 0.03, vig: 0.25, fringe: 0 },
};
const named = (l) => (typeof l === 'string' ? LOOKS[l] : l);
/** One look turning into another between two frames, for when a shot opens inside the one before: no jump at the cut. */
export const turn = (from, to, a, b) => (f) => { const u = Math.min(1, Math.max(0, (f - a) / (b - a))); const [x, y] = [named(from), named(to)]; return Object.fromEntries(Object.keys(y).map((k) => [k, x[k] + (y[k] - x[k]) * u])); };

/**
 * A film is a list of cuts, in order: { at, shot, look, pictures, shutter }.
 * `at` is the frame it starts on, and `shot.draw(s, stage)` draws one picture of it. `look` names one of LOOKS, or is one.
 * `pictures` is how many of them make a frame (64). Give fast frames more, or the blur falls apart into copies.
 * `look` and `pictures` may be functions of the frame.
 */
export class Film {
  constructor(cuts, { near = () => 1 } = {}) { this.cuts = cuts; this.near = near; cuts.forEach((c, i) => { if (i && c.at <= cuts[i - 1].at) throw new Error(`Cut ${i} is at frame ${c.at}, which is not after the one before it.`); }); }
  on(f) { let on = this.cuts[0]; for (const c of this.cuts) if (f >= c.at) on = c; return on; }
  samples(f) { const n = this.on(f).pictures ?? 64; return typeof n === 'function' ? n(f) : n; }
  shutter(f) { return this.on(f).shutter ?? 0.55; }
  print(f) { const l = this.on(f).look ?? 'lens'; return named(typeof l === 'function' ? l(f) : l); }
  draw(s, stage) { stage.wide = 1 / this.near(s.x); this.on(s.whole).shot.draw(s, stage); stage.wide = 1; }
}
/**
 * A camera that has come flying into a shot can't stop at once: it goes on a little, and comes back so slowly that nobody sees it.
 * [[frame it arrives on, how much closer it gets], ...]. Goes in as `near`, for all shots, whatever they are drawn with.
 */
export const landing = (list) => (x) => { let k = 1; for (const [f, a] of list) if (x > f && x < f + 90) k += a * (1 - Math.exp((f - x) / 3)) * (1 - smoother(span(x, f + 9, f + 90))); return k; };
/** For `pictures`: more in these stretches. busy([[0, 12, 128], [40, 60, 200]]) */
export const busy = (list, usual = 64) => (f) => { for (const [a, b, n] of list) if (f >= a && f < b) return n; return usual; };

/** Puts the film on the canvas, and draws whatever moment HyperFrames asks for. */
export function run(film) {
  const scale = Number(new URLSearchParams(location.search).get('scale')) || window.devicePixelRatio || 1;
  const stage = new Stage(document.getElementById('film'), W, H, scale);
  const frame = (t, q = 1) => stage.frame(Math.min(Math.max(t, 0), LENGTH - 1 / FPS), film, q);
  window.film = { stage, film, frame, FPS, FRAMES, W, H, shots: S };
  // Renders and stills get every picture. When it is being played in the Studio, frame after frame, a few will do.
  let last = -1;
  window.addEventListener('hf-seek', (e) => {
    const t = e.detail.time;
    const playing = !window.__HF_RENDER_CAPTURE_MODE && t > last && t - last < 0.12;
    last = t;
    frame(t, playing ? 0.15 : 1);
  });
  if (document.querySelector('[data-composition-id]')) frame(0, 0.2);
}

// The instruments. Each one adds itself to a bus at a frame of the film. `v` is roughly its peak.
import { SR, TAU, Svf, dice, hz, pink, saw, white } from './dsp.js';
import { FPS } from '../timing.js';

export const sec = (frame) => frame / FPS;
const lerp = (a, b, k) => a + (b - a) * k;
let seed = 100;
const next = () => (seed += 1);
/** Starts the random numbers again, so the same score always gives the same file. */
export const reset = () => { seed = 100; };

/** Runs a voice from a frame for some seconds. It gives one number, or fills `o` for left and right. */
function put(bus, frame, seconds, fn, pan = 0) {
  const i0 = Math.round(sec(frame) * SR), n = Math.round(seconds * SR), out = Math.min(n, 0.004 * SR);
  const gl = Math.min(1, 1 - pan) , gr = Math.min(1, 1 + pan);
  const o = [0, 0];
  for (let i = 0; i < n; i++) {
    const j = i0 + i;
    if (j >= bus.n) break;
    const y = fn(i / SR, o, i);
    if (j < 0) continue;
    const end = n - i < out ? (n - i) / out : 1;
    if (y === undefined) { bus.l[j] += o[0] * end; bus.r[j] += o[1] * end; } else { bus.l[j] += y * gl * end; bus.r[j] += y * gr * end; }
  }
}
/** A straight or curved path through [seconds, value] points. */
export const path = (p, bend = (u) => u) => (t) => {
  if (t <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) if (t < p[i][0]) return lerp(p[i - 1][1], p[i][1], (p[i][2] || bend)((t - p[i - 1][0]) / (p[i][0] - p[i - 1][0])));
  return p[p.length - 1][1];
};

// ---- Drums ----
export function kick(bus, f, { v = 0.9, tune = 49, long = 0.075, click = 0.55, drive = 1.7 } = {}) {
  let p = 0;
  const n = white(next()), h = new Svf(2400);
  put(bus, f, 0.55, (t) => {
    p += (tune + 175 * Math.exp(-t / 0.02) + 700 * Math.exp(-t / 0.003)) / SR;
    const e = Math.min(1, t / 0.0005) * Math.exp(-Math.max(0, t - 0.022) / long);
    return v * (Math.tanh(Math.sin(TAU * p) * e * drive) / Math.tanh(drive) + click * h.run(n()).hp * Math.exp(-t / 0.0022));
  });
}

export function clap(bus, f, { v = 0.6, long = 0.085, body = 0.5, wide = 0.35, bright = 1 } = {}) {
  const hits = [0, 0.0095, 0.0205, 0.029];
  const side = [0, 1].map(() => ({ n: white(next()), b: new Svf(1350, 1.1), c: new Svf(2600, 0.8), h: new Svf(620) }));
  const mid = white(next()), mh = new Svf(900), mb = new Svf(1700, 0.9);
  let p = 0, q = 0;
  put(bus, f, 0.6, (t, o) => {
    let e = 0;
    hits.forEach((d, i) => { if (t >= d) e = Math.max(e, i < 3 ? 0.85 * Math.exp(-(t - d) / 0.0048) : Math.exp(-(t - d) / long)); });
    p += (182 + 90 * Math.exp(-t / 0.012)) / SR; q += (331 + 60 * Math.exp(-t / 0.01)) / SR;
    const thump = body * (Math.sin(TAU * p) * Math.exp(-t / 0.055) + 0.5 * Math.sin(TAU * q) * Math.exp(-t / 0.032));
    const m = mid(), c = mb.run(mh.run(m).hp);
    const both = (c.bp * 1.5 + c.hp * 0.32 * bright) * e;
    side.forEach((s, i) => { const x = s.h.run(s.n()).hp; const w = (s.b.run(x).bp * 1.3 + s.c.run(x).hp * 0.35 * bright) * e; o[i] = v * (thump + both * (1 - wide) + w * wide * 1.6); });
  });
}

const METAL = [205.3, 304.4, 369.6, 522.7, 540, 800].map((x) => x * 1.62);
export function hat(bus, f, { v = 0.12, long = 0.03, pan = 0, tone = 7200 } = {}) {
  const n = white(next()), h = new Svf(tone, 0.9), g = new Svf(tone, 0.8);
  const p = METAL.map((_, i) => i * 0.17);
  put(bus, f, Math.max(0.05, long * 6), (t) => {
    let m = 0;
    for (let i = 0; i < 6; i++) { p[i] = (p[i] + METAL[i] / SR) % 1; m += p[i] < 0.5 ? 1 : -1; }
    return v * 1.7 * g.run(h.run(m * 0.16 + n() * 0.62).hp).hp * Math.min(1, t / 0.0004) * Math.exp(-t / long);
  }, pan);
}

export function crash(bus, f, { v = 0.3, long = 0.7, tone = 3200, attack = 0.001 } = {}) {
  const s = [0, 1].map((k) => ({ n: white(next()), h: new Svf(tone, 0.6), p: METAL.map((_, i) => i * 0.13 + k * 0.4) }));
  put(bus, f, long * 5, (t, o) => {
    s.forEach((c, k) => {
      let m = 0;
      for (let i = 0; i < 6; i++) { c.p[i] = (c.p[i] + (METAL[i] * (1.9 + k * 0.013)) / SR) % 1; m += c.p[i] < 0.5 ? 1 : -1; }
      o[k] = v * c.h.run(c.n() * 0.8 + m * 0.05).hp * Math.min(1, t / attack) * (0.35 * Math.exp(-t / (long * 0.12)) + 0.65 * Math.exp(-t / long));
    });
  });
}

/** Low end for the big moments: a falling sine with some dirt on it, so small speakers have something to play. */
export function boom(bus, f, { v = 0.9, from = 130, to = 43.65, long = 0.55, drive = 1.8, slide = 0.05 } = {}) {
  let p = 0;
  put(bus, f, long * 5, (t) => {
    p += (to + (from - to) * Math.exp(-t / slide)) / SR;
    const e = Math.min(1, t / 0.002) * Math.exp(-t / long);
    return v * (Math.tanh(Math.sin(TAU * p) * e * drive + 0.12 * e * e) - Math.tanh(0.12 * e * e)) / Math.tanh(drive);
  });
}

// ---- Notes ----
export function bass(bus, f, frames, note, { v = 0.7, bite = 1, sub = 0.6, open = 0, from = null, soft = 0.012 } = {}) {
  const T = sec(frames), base = hz(note), lp = new Svf(200, 1.5), l2 = new Svf(200, 0.7);
  let a = 0, b = 0.37, s = 0;
  put(bus, f, T + soft * 5, (t, _, i) => {
    const w = from === null ? base : base * (hz(from) / base) ** Math.exp(-t / 0.028);
    a = (a + w / SR) % 1; b = (b + (w * 1.0045) / SR) % 1; s += w / SR;
    if (i % 8 === 0) { const c = 95 + base * 2.2 + (bite * 2300 + open) * Math.exp(-t / (0.055 + open / 24000)); lp.set(c); l2.set(c * 1.6); }
    const e = Math.min(1, t / 0.0015) * (t < T ? 0.62 + 0.38 * Math.exp(-t / 0.09) : 0.62 * Math.exp(-(t - T) / soft));
    const x = l2.run(lp.run((saw(a, w / SR) + saw(b, w / SR)) * 0.55).lp).lp;
    return v * (Math.tanh(x * 2.6 * e) * 0.72 + Math.sin(TAU * s) * e * sub * 0.72);
  });
}

const FAN = [[-0.17, -0.85, 0.62], [-0.10, 0.6, 0.78], [-0.045, -0.35, 0.9], [0, 0, 1], [0.05, 0.4, 0.9], [0.105, -0.65, 0.78], [0.18, 0.88, 0.62]];
/** Seven saws a note, fanned out across the picture. `cut` is where the filter is, in Hz, at each second. */
export function chord(bus, f, frames, notes, { v = 0.4, attack = 0.004, release = 0.16, cut = () => 4000, q = 0.75, level = () => 1, fan = 1, thin = 170 } = {}) {
  const T = sec(frames), d = dice(next()), n = [white(next()), white(next())];
  const os = notes.flatMap((m, k) => FAN.map(([c, pan, g]) => ({ p: d(), w: hz(m + c * fan) / SR, l: g * Math.min(1, 1 - pan), r: g * Math.min(1, 1 + pan), k })));
  const fl = [0, 1].map(() => [new Svf(4000, q), new Svf(4000, 0.6), new Svf(thin)]);
  const g = v / (2.1 * Math.sqrt(notes.length));
  put(bus, f, T + release * 6, (t, o, i) => {
    let l = 0, r = 0;
    for (const s of os) { s.p += s.w; if (s.p >= 1) s.p -= 1; const x = saw(s.p, s.w); l += x * s.l; r += x * s.r; }
    if (i % 16 === 0) { const c = cut(t); for (const [a, b] of fl) { a.set(c); b.set(c * 1.25); } }
    const e = g * level(t) * (t < attack ? t / attack : 1) * (t < T ? 1 : Math.exp(-(t - T) / release));
    o[0] = fl[0][2].run(fl[0][1].run(fl[0][0].run(l + n[0]() * 0.12).lp).lp).hp * e;
    o[1] = fl[1][2].run(fl[1][1].run(fl[1][0].run(r + n[1]() * 0.12).lp).lp).hp * e;
  });
}

/** A small wooden, watery note. */
export function pluck(bus, f, note, { v = 0.25, long = 0.16, pan = 0, bright = 1 } = {}) {
  const w = hz(note);
  let p = 0, m = 0;
  put(bus, f, long * 7, (t) => {
    const k = w * (1 - 0.07 * Math.exp(-t / 0.007));
    p += k / SR; m += (k * 3) / SR;
    const e = Math.min(1, t / 0.0012);
    return v * e * (Math.sin(TAU * p + bright * 1.5 * Math.exp(-t / 0.022) * Math.sin(TAU * m)) * Math.exp(-t / long) + 0.22 * Math.sin(TAU * p * 2) * Math.exp(-t / (long * 0.45)));
  }, pan);
}

export function bell(bus, f, note, { v = 0.25, long = 0.55, pan = 0, soft = 0.0015 } = {}) {
  const w = hz(note);
  const parts = [[1, 1, 1], [2.002, 0.42, 0.62], [3.011, 0.2, 0.36], [4.17, 0.11, 0.2], [5.43, 0.08, 0.12]];
  const p = parts.map(() => 0);
  put(bus, f, long * 6, (t) => {
    let y = 0;
    parts.forEach(([k, g, d], i) => { p[i] += (w * k) / SR; y += g * Math.sin(TAU * p[i]) * Math.exp(-t / (long * d)); });
    return v * 0.62 * y * Math.min(1, t / soft);
  }, pan);
}

// ---- Water ----
/** One bubble. A bubble's note rises as it closes, and that is all that makes it sound wet. */
export function drip(bus, f, w, { v = 0.3, long = 0.045, rise = 0.5, pan = 0, tick = 0.25 } = {}) {
  let p = 0;
  const n = white(next()), b = new Svf(3400, 1.2);
  put(bus, f, long * 7, (t) => {
    p += (w * (1 + rise * (1 - Math.exp(-t / long)))) / SR;
    return v * (Math.sin(TAU * p) * Math.min(1, t / 0.0015) * Math.exp(-t / long) + tick * b.run(n()).bp * Math.exp(-t / 0.003));
  }, pan);
}
export function splash(bus, f, { v = 0.5, count = 34, over = 24, low = 650, high = 2900 } = {}) {
  const d = dice(next());
  const s = [0, 1].map(() => ({ n: white(next()), b: new Svf(2600, 0.6), g: 0, to: 0 }));
  put(bus, f, 0.95, (t, o, i) => {
    s.forEach((c, k) => {
      if (i % 40 === 0) c.to = 0.35 + 0.65 * d() ** 2;
      c.g += (c.to - c.g) * 0.02;
      if (i % 16 === 0) c.b.set(1500 + 4200 * Math.exp(-t / 0.09));
      const x = c.b.run(c.n());
      o[k] = v * (x.bp * 1.2 + x.hp * 0.25) * Math.min(1, t / 0.002) * (0.75 * Math.exp(-t / 0.045) + 0.4 * c.g * Math.exp(-t / 0.2));
    });
  });
  for (let i = 0; i < count; i++) { const u = d(); drip(bus, f + 1.5 + over * u ** 1.4, low * (high / low) ** d(), { v: v * (0.07 + 0.2 * d()) * (1 - 0.6 * u), long: 0.012 + 0.03 * d(), rise: 0.3 + 0.7 * d(), pan: d() * 1.6 - 0.8, tick: 0.1 }); }
}

// ---- Air ----
/** Wind past the lens: how bright, how loud and where it is, each over 0 to 1. */
export function air(bus, f, frames, { v = 0.4, tone = [[0, 400], [0.6, 3000], [1, 700]], swell = [[0, 0], [0.6, 1, (u) => u * u], [1, 0]], pan = [[0, 0], [1, 0]], q = 0.75, body = 0.35 } = {}) {
  const T = sec(frames), c = path(tone.map(([a, b, k]) => [a, Math.log(b), k])), e = path(swell), w = path(pan);
  const s = [0, 1].map(() => ({ n: pink(next()), b: new Svf(500, q), l: new Svf(200, 0.7) }));
  let k = 0, x = 0;
  put(bus, f, T, (t, o, i) => {
    const u = t / T;
    if (i % 16 === 0) { const h = Math.exp(c(u)); s[0].b.set(h); s[1].b.set(h * 1.06); s[0].l.set(h * 0.4); s[1].l.set(h * 0.4); k = e(u); x = w(u); }
    s.forEach((a, j) => { const y = a.n(); o[j] = v * 2.4 * k * (a.b.run(y).bp + body * a.l.run(y).lp) * Math.min(1, j ? 1 + x : 1 - x); });
  });
}
/** A rising note under the wind, that stops dead. */
export function riser(bus, f, frames, { v = 0.2, from = 41, to = 65, q = 1.2, shake = 0 } = {}) {
  const T = sec(frames), l = new Svf(300, q), r = new Svf(300, q);
  const p = [0.1, 0.4, 0.7, 0.9];
  put(bus, f, T, (t, o, i) => {
    const u = t / T, w = hz(from + (to - from) * u ** 1.6);
    if (i % 16 === 0) { l.set(180 + 5200 * u ** 2.4); r.set(190 + 5600 * u ** 2.4); }
    let a = 0, b = 0;
    p.forEach((_, k) => { const d = (w * [0.994, 1.006, 1.5 * 0.997, 1.5 * 1.004][k]) / SR; p[k] = (p[k] + d) % 1; const y = saw(p[k], d); if (k % 2) b += y; else a += y; });
    const e = v * u ** 2 * (1 - shake * (0.5 + 0.5 * Math.cos(TAU * (6 * t + (18 * t * t) / T))));
    o[0] = l.run(a * 0.6 + b * 0.2).lp * e; o[1] = r.run(b * 0.6 + a * 0.2).lp * e;
  });
}

// ---- Things that touch ----
/** A struck object: a few notes that die at once, and the scrape of the hit. */
export function tap(bus, f, { v = 0.3, notes = [[2800, 1, 0.005], [4700, 0.6, 0.003]], scrape = 0.6, tone = 3200, pan = 0, len = 0.09, fade = 0.0016 } = {}) {
  const n = white(next()), b = new Svf(tone, 0.8), p = notes.map(() => 0);
  put(bus, f, len, (t) => {
    let y = scrape * b.run(n()).bp * 1.6 * Math.exp(-t / fade);
    notes.forEach(([w, g, d], i) => { p[i] += w / SR; y += g * Math.sin(TAU * p[i]) * Math.exp(-t / d); });
    return v * y * Math.min(1, t / 0.0002);
  }, pan);
}
export function click(bus, f, { v = 0.4, up = 4.2, pan = 0 } = {}) {
  tap(bus, f, { v, pan, notes: [[2350, 0.7, 0.006], [3900, 0.5, 0.0035], [620, 0.5, 0.009]], tone: 3600 });
  if (up) tap(bus, f + up, { v: v * 0.55, pan, notes: [[2900, 0.7, 0.005], [4600, 0.45, 0.003]], tone: 4600 });
}
export function key(bus, f, { v = 0.3, size = 0, pan = 0 } = {}) {
  const d = dice(next()), k = (1 - 0.45 * size) * (0.94 + 0.12 * d());
  tap(bus, f, { v, pan, notes: [[1750 * k, 0.7, 0.007 + 0.006 * size], [920 * k, 0.55 + 0.3 * size, 0.010 + 0.012 * size], [240 * k, 0.5 + 0.8 * size, 0.014 + 0.03 * size]], tone: 2900 * k, scrape: 0.8, fade: 0.0022 + 0.003 * size, len: 0.14 + 0.1 * size });
}
export function shutter(bus, f, { v = 0.4, gap = 2.6, deep = 1, pan = 0 } = {}) {
  const leaf = (at, g, k) => tap(bus, f + at, { v: v * g, pan, notes: [[1480 * k, 0.5, 0.008], [2650 * k, 0.45, 0.005], [150, 0.9 * deep, 0.02]], tone: 4200 * k, scrape: 1.15, fade: 0.0065, len: 0.13 });
  leaf(0, 1, 1); leaf(gap, 0.75, 1.16);
}
/** Lub. Dub. */
export function beat(bus, f, { v = 0.8, gap = 9.5, knock = 0.35, second = 0.72 } = {}) {
  const one = (at, g, w, long) => {
    let p = 0;
    const n = pink(next()), l = new Svf(210, 0.8);
    put(bus, f + at, long * 7, (t) => {
      p += (w * (1 + 0.75 * Math.exp(-t / 0.018))) / SR;
      const e = Math.min(1, t / 0.004) * Math.exp(-t / long);
      return v * g * (Math.tanh(Math.sin(TAU * p) * e * 1.9) * 0.95 + knock * l.run(n()).lp * 3 * Math.exp(-t / 0.024));
    });
  };
  one(0, 1, 49, 0.085);
  one(gap, second, 62, 0.06);
}

// ---- This film's own ----
/** A finger snap: two flicks a moment apart, and the hollow of the hand. */
export function snap(bus, f, { v = 0.4, pan = 0 } = {}) {
  const n = white(next()), a = new Svf(1850, 3), b = new Svf(3050, 2.2), c = new Svf(880, 1.6);
  put(bus, f, 0.16, (t) => {
    const e = t < 0.0065 ? 0.4 * Math.exp(-t / 0.0022) : Math.exp(-(t - 0.0065) / 0.0095);
    const x = n();
    return v * 2.6 * (a.run(x).bp + b.run(x).bp * 0.55 + c.run(x).bp * 0.45) * e * Math.min(1, t / 0.0004);
  }, pan);
}
/** A double bass, plucked. What makes it wood is that the overtones open a moment after the finger lets go. */
export function upright(bus, f, note, { v = 0.6, long = 0.6, pan = 0 } = {}) {
  const w = hz(note), N = 13, p = new Float64Array(N);
  const g = Array.from({ length: N }, (_, i) => Math.abs(Math.sin(Math.PI * (i + 1) * 0.19)) / (i + 1) ** 0.85);
  const n = white(next()), body = new Svf(230, 1.1), nail = new Svf(1150, 0.9);
  put(bus, f, long * 3.6, (t) => {
    let y = 0;
    const bend = 1 + 0.007 * Math.exp(-t / 0.05);
    for (let i = 0; i < N; i++) {
      p[i] += (w * (i + 1) * (1 + 0.00012 * (i + 1) ** 2) * bend) / SR;
      y += g[i] * (i ? 1 - 0.55 * Math.exp(-t / 0.045) : 1) * Math.sin(TAU * p[i]) * Math.exp((-t * (1 + 0.42 * i)) / long);
    }
    const x = n();
    const hand = body.run(x).lp * 1.1 * Math.exp(-t / 0.012) + nail.run(x).bp * 0.4 * Math.exp(-t / 0.005);
    return v * Math.tanh((y * 0.85 + hand) * 1.3) * Math.min(1, t / 0.0015);
  }, pan);
}
/** A vibraphone, with its motor on. */
export function vibes(bus, f, note, { v = 0.25, long = 0.8, pan = 0, hard = 0.4 } = {}) {
  const w = hz(note), n = white(next()), h = new Svf(2400, 0.8);
  const parts = [[1, 1, 1], [4, 0.2 + 0.2 * hard, 0.22], [10.1, 0.04 + 0.1 * hard, 0.06]], p = parts.map(() => 0);
  put(bus, f, long * 5, (t, o) => {
    let y = 0.3 * hard * h.run(n()).bp * Math.exp(-t / 0.003);
    parts.forEach(([q, g, d], i) => { p[i] += (w * q) / SR; y += g * Math.sin(TAU * p[i]) * Math.exp(-t / (long * d)); });
    const a = v * 0.85 * y * (1 - 0.3 * (0.5 - 0.5 * Math.cos(TAU * 5.2 * t)) * Math.min(1, t / 0.25)) * Math.min(1, t / 0.0008);
    const s = pan + 0.14 * Math.sin(TAU * 2.6 * t);
    o[0] = a * Math.min(1, 1 - s); o[1] = a * Math.min(1, 1 + s);
  });
}
/** An electric piano: a soft hammer on a tine. `hard` is how much bark it has. */
export function ep(bus, f, frames, note, { v = 0.2, pan = 0, hard = 0.4, long = 1.1, release = 0.09 } = {}) {
  const T = sec(frames), w = hz(note), key = Math.max(0.25, 1.2 - (note - 48) / 55);
  let p = 0, q = 0;
  put(bus, f, T + release * 6, (t, o) => {
    p += w / SR; q += (w * 14) / SR;
    const e = Math.min(1, t / 0.0018) * Math.exp(-t / long) * (t < T ? 1 : Math.exp(-(t - T) / release));
    const y = Math.sin(TAU * p + (0.3 + 1.5 * hard) * key * Math.exp(-t / 0.3) * Math.sin(TAU * p) + 0.5 * hard * key * Math.exp(-t / 0.04) * Math.sin(TAU * q));
    const s = pan + 0.2 * Math.sin(TAU * (2.8 * t + f * 0.013)), a = v * y * e;
    o[0] = a * Math.min(1, 1 - s); o[1] = a * Math.min(1, 1 + s);
  });
}
/** Crystal, touched. Two notes a hair apart, and overtones where a wine glass has them. */
export function glass(bus, f, note, { v = 0.2, long = 0.45, pan = 0, hard = 0.5 } = {}) {
  const w = hz(note), n = white(next()), b = new Svf(6500, 1);
  const parts = [[1, 1, 1], [1.0032, 0.5, 0.9], [2.32, 0.32, 0.5], [4.25, 0.2 * (0.4 + hard), 0.26], [6.63, 0.13 * (0.4 + hard), 0.14]].filter(([q]) => w * q < 19000);
  const p = parts.map(() => 0);
  put(bus, f, long * 5.5, (t) => {
    let y = 0.35 * hard * b.run(n()).bp * Math.exp(-t / 0.0016);
    parts.forEach(([q, g, d], i) => { p[i] += (w * q) / SR; y += g * Math.sin(TAU * p[i]) * Math.exp(-t / (long * d)); });
    return v * 0.6 * y * Math.min(1, t / 0.0012);
  }, pan);
}
/** People who sing "ah", a long way off. */
export function choir(bus, f, frames, notes, { v = 0.3, attack = 0.25, release = 0.35, bright = 1 } = {}) {
  const T = sec(frames), d = dice(next());
  const os = notes.flatMap((m, j) => [-0.09, 0.01, 0.08].map((c, i) => ({ p: d(), w: hz(m + c), v: 4.7 + 1.1 * d(), q: d(), pan: (i - 1) * 0.7 + (j % 2 ? 0.15 : -0.15) })));
  const F = [[730, 4.5, 1], [1170, 6, 0.6], [2700, 7, 0.34 * bright], [3500, 8, 0.2 * bright]];
  const fl = [0, 1].map(() => F.map(([w, q]) => new Svf(w, q))), low = [0, 1].map(() => new Svf(260, 0.7)), n = [pink(next()), pink(next())];
  const g = (v * 0.95) / Math.sqrt(notes.length);
  put(bus, f, T + release * 6, (t, o) => {
    let l = 0, r = 0;
    for (const s of os) {
      const w = (s.w * (1 + 0.0055 * Math.sin(TAU * (s.v * t + s.q)) * Math.min(1, t / 0.4))) / SR;
      s.p += w; if (s.p >= 1) s.p -= 1;
      const y = saw(s.p, w); l += y * Math.min(1, 1 - s.pan); r += y * Math.min(1, 1 + s.pan);
    }
    const e = g * (t < attack ? (t / attack) ** 1.4 : 1) * (t < T ? 1 : Math.exp(-(t - T) / release));
    [l, r].forEach((x, j) => { let y = 0.16 * low[j].run(x).lp; const z = x + n[j]() * 0.3; F.forEach(([, , a], h) => { y += fl[j][h].run(z).bp * a; }); o[j] = y * e; });
  });
}
/** A note that rises and never gets anywhere: `turns` octaves of it. */
export function endless(bus, f, frames, note, { v = 0.3, turns = 2, swell = [[0, 0], [1, 1]] } = {}) {
  const T = sec(frames), e = path(swell), N = 7, base = hz(note);
  const os = [0, 7 / 12].flatMap((off, j) => Array.from({ length: N }, (_, i) => ({ k: i + off, p: 0.137 * i + 0.3 * j, pan: (i % 2 ? 0.45 : -0.45) * (j ? -1 : 1) })));
  put(bus, f, T, (t, o) => {
    const u = t / T, up = turns * (0.35 * u + 0.65 * u * u);
    let l = 0, r = 0;
    for (const s of os) {
      const h = (s.k + up) % N;
      s.p += (base * 2 ** h) / SR;
      const a = Math.exp(-((h - 3) ** 2) / 3.4) * Math.sin((Math.PI * h) / N);
      const y = a * (Math.sin(TAU * s.p) + 0.4 * Math.sin(TAU * 2 * s.p) + 0.2 * Math.sin(TAU * 3 * s.p));
      l += y * (1 - s.pan); r += y * (1 + s.pan);
    }
    const g = v * 0.19 * e(u);
    o[0] = l * g; o[1] = r * g;
  });
}
export function snare(bus, f, { v = 0.3, long = 0.05, pan = 0 } = {}) {
  const n = white(next()), h = new Svf(1500, 0.7), b = new Svf(3600, 0.8);
  let p = 0, q = 0;
  put(bus, f, long * 6, (t) => {
    p += (184 + 60 * Math.exp(-t / 0.008)) / SR; q += 331 / SR;
    const x = n();
    return v * ((h.run(x).hp * 0.5 + b.run(x).bp * 0.7) * Math.exp(-t / long) + 0.55 * (Math.sin(TAU * p) + 0.5 * Math.sin(TAU * q)) * Math.exp(-t / 0.028)) * Math.min(1, t / 0.0004);
  }, pan);
}
/** A gong. The high notes come a moment after the blow. */
export function gong(bus, f, note, { v = 0.5, long = 1.4 } = {}) {
  const w = hz(note), parts = [[0.5, 0.55, 1.2], [1, 1, 1], [1.483, 0.62, 0.8], [1.932, 0.5, 0.7], [2.546, 0.46, 0.6], [2.63, 0.4, 0.55], [3.35, 0.36, 0.45], [4.18, 0.3, 0.35], [5.42, 0.26, 0.28], [6.79, 0.2, 0.2]];
  const p = parts.map(() => 0);
  put(bus, f, long * 4, (t, o) => {
    let l = 0, r = 0;
    parts.forEach(([q, g, d], i) => { p[i] += (w * q) / SR; const y = g * Math.sin(TAU * p[i]) * (1 - Math.exp(-t / (0.003 + 0.011 * i))) * Math.exp(-t / (long * d)); if (i % 2) { l += y; r += y * 0.45; } else { r += y; l += y * 0.45; } });
    o[0] = v * 0.42 * l; o[1] = v * 0.42 * r;
  });
}
/** A house full of hands. */
export function crowd(bus, f, frames, { v = 0.3, many = 170, swell = [[0, 0], [0.25, 1], [0.7, 0.8], [1, 0]] } = {}) {
  const d = dice(next()), e = path(swell), n = Math.round(many * sec(frames));
  for (let i = 0; i < n; i++) {
    const u = d(), g = e(u) * (0.3 + 0.7 * d() ** 2), long = 0.004 + 0.007 * d(), r = white(next()), b = new Svf(700 * 3.4 ** d(), 1 + 1.6 * d());
    const pan = d() * 1.8 - 0.9;
    if (g > 0.02) put(bus, f + u * frames, 0.055, (t) => v * g * 1.7 * b.run(r()).bp * Math.min(1, t / 0.0006) * Math.exp(-t / long), pan);
  }
  air(bus, f, frames, { v: v * 0.42, tone: [[0, 1500], [1, 1300]], swell, q: 0.6, body: 0.1 });
}
/** Something on a wire that breaks. */
export function fault(bus, f, { v = 0.25, from = 1500, to = 160, frames = 10, pan = 0 } = {}) {
  const T = sec(frames), n = white(next());
  let p = 0, y = 0;
  put(bus, f, T, (t, _, i) => {
    const u = t / T;
    p += (from * (to / from) ** u) / SR;
    if (i % Math.round(5 + 30 * u) === 0) y = (p % 1 < 0.5 ? 0.6 : -0.6) + n() * 0.4;
    return v * y * (1 - u) * (Math.sin(TAU * 34 * t) > -0.2 ? 1 : 0.12);
  }, pan);
}
/** A projector: two claws that take turns, and a motor. `speed` goes from 0 to 1 over its length. */
export function projector(bus, f, frames, { v = 0.12, rate = 22, speed = [[0, 1], [1, 1]], swell = [[0, 1], [1, 1]], pan = 0.25 } = {}) {
  const s = path(speed), e = path(swell), d = dice(next());
  for (let x = 0, p = 0, i = 0; x < frames; x += 0.1) {
    p += (rate / FPS) * 0.1 * s(x / frames);
    if (p >= 1) { p -= 1; const c = i++ % 2; tap(bus, f + x, { v: v * e(x / frames) * (c ? 0.8 : 1) * (0.85 + 0.3 * d()), pan: pan + (c ? 0.12 : -0.12), notes: [[c ? 1130 : 860, 0.5, 0.006], [2350, 0.25, 0.003], [265, 0.55, 0.01]], tone: c ? 3400 : 2600, scrape: 1.1, fade: 0.0035, len: 0.06 }); }
  }
  let a = 0;
  const T = sec(frames), n = pink(next()), b = new Svf(2100, 0.8);
  put(bus, f, T, (t) => { const u = t / T, g = s(u); a += (50 + 50 * g) / SR; return v * 0.3 * e(u) * g * (0.35 * Math.sin(TAU * a) + 0.2 * Math.sin(TAU * a * 2) + 0.4 * b.run(n()).bp); }, pan);
}
/** Seconds, going by. */
export function tick(bus, f, { v = 0.2, low = false, pan = 0 } = {}) {
  const q = low ? 0.72 : 1;
  tap(bus, f, { v, pan, notes: [[2480 * q, 1, 0.0055], [4130 * q, 0.55, 0.003], [610 * q, 0.35, 0.012]], tone: 3900 * q, scrape: 0.7, fade: 0.0012, len: 0.09 });
}

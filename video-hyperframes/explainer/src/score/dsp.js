// A small audio toolkit: buffers, noise, filters, rooms, and what a master needs. No dependencies.
export const SR = 48000;
export const TAU = Math.PI * 2;
export const db = (x) => 10 ** (x / 20);
export const hz = (note) => 440 * 2 ** ((note - 69) / 12);

export class Bus {
  constructor(n) { this.n = n; this.l = new Float32Array(n); this.r = new Float32Array(n); }
  add(b, g = 1) { for (let i = 0; i < this.n; i++) { this.l[i] += b.l[i] * g; this.r[i] += b.r[i] * g; } return this; }
  /** Multiplies by a gain that depends on the sample. */
  ride(fn) { for (let i = 0; i < this.n; i++) { const g = fn(i); this.l[i] *= g; this.r[i] *= g; } return this; }
}

// ---- Noise. Always from a seed, so every run makes the same file. ----
export function dice(seed) {
  let a = (seed * 0x9e3779b1) >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const white = (seed) => { const d = dice(seed); return () => d() * 2 - 1; };
export function pink(seed) {
  const w = white(seed);
  let a = 0, b = 0, c = 0;
  return () => { const x = w(); a = 0.99765 * a + x * 0.099046; b = 0.963 * b + x * 0.2965164; c = 0.57 * c + x * 1.0526913; return (a + b + c + x * 0.1848) * 0.32; };
}

// ---- Filters. A state-variable filter that stays put when its cutoff moves fast. ----
export class Svf {
  constructor(f = 1000, q = 0.707) { this.a = 0; this.b = 0; this.lp = 0; this.bp = 0; this.hp = 0; this.set(f, q); }
  set(f, q = this.q) {
    this.q = q;
    const g = Math.tan(Math.PI * Math.min(Math.max(f, 10), SR * 0.46) / SR);
    this.k = 1 / q;
    this.c1 = 1 / (1 + g * (g + this.k));
    this.c2 = g * this.c1;
    this.c3 = g * this.c2;
    return this;
  }
  run(x) {
    const v3 = x - this.b;
    const v1 = this.c1 * this.a + this.c2 * v3;
    const v2 = this.b + this.c2 * this.a + this.c3 * v3;
    this.a = 2 * v1 - this.a;
    this.b = 2 * v2 - this.b;
    this.lp = v2; this.bp = v1 * this.k; this.hp = x - this.k * v1 - v2;
    return this;
  }
}

/** Filters a whole bus in place, with a cutoff that may move. `kind` is lp, bp or hp. */
export function filter(bus, kind, freq, q = 0.707, times = 1) {
  const moving = typeof freq === 'function';
  for (const x of [bus.l, bus.r]) for (let k = 0; k < times; k++) {
    const s = new Svf(moving ? freq(0) : freq, q);
    for (let i = 0; i < x.length; i++) { if (moving && i % 16 === 0) s.set(freq(i / SR), q); x[i] = s.run(x[i])[kind]; }
  }
  return bus;
}

/** A sawtooth without the harsh mirror tones of a plain ramp. */
export function saw(p, d) {
  let v = 2 * p - 1;
  if (p < d) { const t = p / d; v -= t + t - t * t - 1; } else if (p > 1 - d) { const t = (p - 1) / d; v -= t * t + t + t + 1; }
  return v;
}

// ---- Rooms. A tail of noise in which the top dies away first, laid over the sound with an FFT. ----
function fft(re, im, back) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const step = ((back ? 1 : -1) * TAU) / size;
    const cs = new Float64Array(half), sn = new Float64Array(half);
    for (let k = 0; k < half; k++) { cs[k] = Math.cos(step * k); sn[k] = Math.sin(step * k); }
    for (let i = 0; i < n; i += size) for (let k = 0; k < half; k++) {
      const a = i + k, b = a + half;
      const x = re[b] * cs[k] - im[b] * sn[k], y = re[b] * sn[k] + im[b] * cs[k];
      re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
    }
  }
  if (back) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}

export function convolve(x, ir) {
  let n = 1;
  while (n < x.length + ir.length) n <<= 1;
  // Both are real, so one transform can carry the two of them.
  const re = new Float64Array(n), im = new Float64Array(n);
  re.set(x); im.set(ir);
  fft(re, im, false);
  const yr = new Float64Array(n), yi = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const m = (n - k) & (n - 1);
    const ar = (re[k] + re[m]) / 2, ai = (im[k] - im[m]) / 2, br = (im[k] + im[m]) / 2, bi = (re[m] - re[k]) / 2;
    yr[k] = ar * br - ai * bi; yi[k] = ar * bi + ai * br;
  }
  fft(yr, yi, true);
  return Float32Array.from(yr.subarray(0, x.length));
}

/** One side of a room: a few early echoes, and a tail with its own length in each band. */
export function impulse({ seconds, pre = 0.01, early = 0.4, top = 0.35, low = 0.9, seed = 1, grow = 0.012 }) {
  const n = Math.round((pre + seconds * 1.25) * SR);
  const out = new Float32Array(n);
  const at = Math.round(pre * SR);
  const bands = [[0, 220, low], [220, 800, 1], [800, 2600, 0.86], [2600, 7000, 0.6], [7000, 20000, top]];
  bands.forEach(([lo, hi, len], b) => {
    const w = white(seed * 31 + b * 7);
    const h1 = new Svf(Math.max(lo, 10)), h2 = new Svf(Math.max(lo, 10)), l1 = new Svf(hi), l2 = new Svf(hi);
    const tau = (seconds * len) / 6.91;
    for (let i = at; i < n; i++) {
      const t = (i - at) / SR;
      let x = w();
      if (lo) x = h2.run(h1.run(x).hp).hp;
      if (hi < 20000) x = l2.run(l1.run(x).lp).lp;
      out[i] += x * Math.exp(-t / tau) * (1 - Math.exp(-t / grow));
    }
  });
  const d = dice(seed + 99);
  for (let k = 0; k < 14; k++) { const t = 0.004 + 0.075 * d() ** 1.3; out[at + Math.round(t * SR)] += (d() < 0.5 ? -1 : 1) * early * 6 * Math.exp(-t / 0.035); }
  let e = 0;
  for (const v of out) e += v * v;
  const g = 1 / Math.sqrt(e);
  for (let i = 0; i < n; i++) out[i] *= g;
  return out;
}

export function reverb(bus, room) {
  const out = new Bus(bus.n);
  out.l = convolve(bus.l, impulse({ ...room, seed: room.seed * 2 + 1 }));
  out.r = convolve(bus.r, impulse({ ...room, seed: room.seed * 2 + 2 }));
  return out;
}

/** Echoes that cross from side to side, a little duller each time. */
export function echo(bus, seconds, { back = 0.42, dull = 3200, thin = 320 } = {}) {
  const out = new Bus(bus.n);
  const d = Math.round(seconds * SR);
  const f = [new Svf(dull), new Svf(dull)], h = [new Svf(thin), new Svf(thin)];
  for (let i = d; i < bus.n; i++) {
    const inn = (bus.l[i - d] + bus.r[i - d]) * 0.5;
    out.l[i] = h[0].run(f[0].run(inn + out.r[i - d] * back).lp).hp;
    out.r[i] = h[1].run(f[1].run(out.l[i - d]).lp).hp * 0.92;
  }
  return out;
}

// ---- The master ----
export function compress(bus, { over = -20, ratio = 2, attack = 0.012, release = 0.14, knee = 8 } = {}) {
  const ca = Math.exp(-1 / (attack * SR)), cr = Math.exp(-1 / (release * SR));
  let e = 0, most = 0;
  for (let i = 0; i < bus.n; i++) {
    const p = (bus.l[i] ** 2 + bus.r[i] ** 2) / 2;
    e = p > e ? ca * e + (1 - ca) * p : cr * e + (1 - cr) * p;
    const x = 10 * Math.log10(e + 1e-12) - over;
    const g = x > knee / 2 ? x * (1 - 1 / ratio) : x > -knee / 2 ? ((x + knee / 2) ** 2 / (2 * knee)) * (1 - 1 / ratio) : 0;
    if (g > most) most = g;
    const m = db(-g);
    bus.l[i] *= m; bus.r[i] *= m;
  }
  return most;
}

// Three points between every two samples, for peaks that fall there.
const TAPS = 12;
const SINC = [1, 2, 3].map((p) => Float64Array.from({ length: TAPS * 2 }, (_, k) => { const x = k - TAPS + 1 - p / 4; return (Math.sin(Math.PI * x) / (Math.PI * x)) * (0.5 + 0.5 * Math.cos((Math.PI * x) / (TAPS + 0.5))); }));
export function peaks(bus) {
  const env = new Float32Array(bus.n);
  for (const x of [bus.l, bus.r]) for (let i = 0; i < bus.n; i++) {
    let m = Math.abs(x[i]);
    if (m > 0.2) for (const h of SINC) { let s = 0; for (let k = 0; k < TAPS * 2; k++) s += (x[i + k - TAPS + 1] || 0) * h[k]; s = Math.abs(s); if (s > m) m = s; }
    if (m > env[i]) env[i] = m;
  }
  return env;
}
export const peak = (bus) => 20 * Math.log10(peaks(bus).reduce((a, b) => Math.max(a, b), 1e-9));

/** Holds true peaks under a ceiling. It sees them coming, so it never has to cut one off. */
export function limit(bus, ceiling, { ahead = 0.002, release = 0.07 } = {}) {
  const top = db(ceiling), env = peaks(bus), n = bus.n, L = Math.round(ahead * SR);
  const need = new Float32Array(n).fill(1);
  const q = new Int32Array(n);
  let a = 0, b = 0;
  for (let j = n - 1; j >= 0; j--) {
    const g = env[j] > top ? top / env[j] : 1;
    env[j] = g;
    while (b > a && env[q[b - 1]] >= g) b--;
    q[b++] = j;
    while (q[a] > j + L) a++;
    need[j] = env[q[a]];
  }
  const rc = Math.exp(-1 / (release * SR));
  let sum = (L + 1) * need[0], g = need[0], least = 1;
  for (let i = 0; i < n; i++) {
    sum += need[i] - (i > L ? need[i - L - 1] : need[0]);
    const want = Math.min(1, sum / (L + 1));
    g = want < g ? want : 1 - (1 - g) * rc;
    if (want < g) g = want;
    if (g < least) least = g;
    bus.l[i] *= g; bus.r[i] *= g;
  }
  return -20 * Math.log10(least);
}

/** Loudness in LUFS, as ITU-R BS.1770 measures it. With a window it returns one number for each step instead. */
export function loudness(bus, { window = 0.4, hop = 0.1, list = false } = {}) {
  const run = (x, [b0, b1, b2, a1, a2]) => { const y = new Float64Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
  const k = [bus.l, bus.r].map((x) => run(run(x, [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585]), [1, -2, 1, -1.99004745483398, 0.99007225036621]));
  const w = Math.round(window * SR), h = Math.round(hop * SR), p = [];
  for (let i = 0; i + w <= bus.n; i += h) { let s = 0; for (const x of k) for (let j = i; j < i + w; j++) s += x[j] * x[j]; p.push(s / w); }
  const lufs = (v) => -0.691 + 10 * Math.log10(v + 1e-15);
  if (list) return p.map(lufs);
  const mean = (a) => a.reduce((s, v) => s + v, 0) / Math.max(a.length, 1);
  const loud = p.filter((v) => lufs(v) > -70);
  const gate = lufs(mean(loud)) - 10;
  return lufs(mean(loud.filter((v) => lufs(v) > gate)));
}

/** 16 bit stereo WAV, dithered. */
export function wav(bus) {
  const b = Buffer.alloc(44 + bus.n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + bus.n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(bus.n * 4, 40);
  const d = dice(7);
  for (let i = 0; i < bus.n; i++) for (const [c, x] of [bus.l, bus.r].entries()) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767 + (x[i] ? d() - d() : 0)))), 44 + i * 4 + c * 2);
  return b;
}

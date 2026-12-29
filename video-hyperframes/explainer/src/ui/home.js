// The desktop: a calm sheet of something like milk with rings on it, a menu bar, and a Dock. The rings lead to one icon.
import * as THREE from 'three';
import { Pass } from '../engine/stage.js';
import { Panel, box, photo, type } from '../engine/flat.js';
import { layout, metrics } from '../engine/type.js';
import { clamp, outCubic, smooth, span, spring, step } from '../engine/ease.js';
import { DOCK, icon } from '../places.js';
import { FPS, HIT, W, H } from '../timing.js';
import { said } from '../say.js';
import { NAMES, appIcon } from './apps.js';
import { brand } from '../brand.js';
import { mark } from '../engine/flat.js';

const WALL = /* glsl */ `
void main() {
  vec2 p = vec2(vUv.x * 16.0 / 9.0, vUv.y);
  vec2 v = p - vec2(8.0 / 9.0, 0.052);
  float a = atan(v.x, v.y);
  float r = length(v) * (1.0 + 0.016 * sin(a * 2.0 + 0.6) + 0.007 * sin(a * 5.0));
  // Rings that get wider and lower the further they have come.
  float k = 15.5 * pow(r, 0.74);
  float amp = 0.95 * exp(-r * 0.62) + 0.12;
  // Crests are narrower than the valleys between them, as on water.
  float w = cos(k) + 0.28 * cos(2.0 * k + 0.5);
  float slope = w * amp * 0.62;
  vec3 n = normalize(vec3(-normalize(v) * slope, 1.0));
  vec3 L = normalize(vec3(-0.55, 0.66, 0.52));
  float l = dot(n, L);
  float s = smoothstep(-0.05, 0.96, l);
  vec3 warm = mix(vec3(0.760, 0.400, 0.330), vec3(1.000, 0.880, 0.790), s);
  vec3 cool = mix(vec3(0.330, 0.420, 0.660), vec3(0.930, 0.940, 1.000), s);
  float side = smoothstep(-0.85, 0.95, v.x * 0.95 - v.y * 0.30 + 0.12 * sin(k * 0.5));
  vec3 c = mix(warm, cool, side);
  c = mix(c, vec3(1.0, 0.975, 0.950), 0.30 + 0.34 * smoothstep(0.2, 1.2, r));
  // A gleam on the crests, and light that comes from the icon.
  vec3 h = normalize(L + vec3(0.0, 0.0, 1.0));
  c += vec3(1.0, 0.97, 0.94) * 0.22 * pow(max(dot(n, h), 0.0), 60.0) * exp(-r * 0.7);
  c = mix(c, vec3(1.0, 0.95, 0.90), 0.55 * exp(-r * r * 34.0));
  o = vec4(min(c, 1.0), 1.0);
}`;
let wall;
/** The wallpaper, drawn once. */
export function wallpaper(renderer) {
  if (!wall) {
    wall = new THREE.WebGLRenderTarget(2560, 1440, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false, colorSpace: THREE.NoColorSpace });
    wall.texture.anisotropy = 8;
    new Pass(WALL).draw(renderer, wall);
  }
  return wall.texture;
}

/** Lines set word by word, each on its own frame. `lines` is a list of [id, which part, y of the baseline]. */
class Big extends THREE.Group {
  constructor(rows, size, face = 'bold') {
    super();
    this.words = [];
    for (const [words, y] of rows) {
      const gap = size * 0.245;
      const ms = words.map(({ w, f, hot }) => { const m = type(face, w, size, hot ? brand.main : brand.ink, { track: -0.032, n: 16 }); m.f = f; return m; });
      const wide = ms.reduce((s, m) => s + m.width, 0) + gap * (ms.length - 1);
      let x = -wide / 2;
      for (const m of ms) { m.position.set(x, H / 2 - y, 0); m.home = [x, H / 2 - y]; x += m.width + gap; this.add(m); this.words.push(m); }
      this.wide = Math.max(this.wide ?? 0, wide);
    }
  }
  /** Words wait, pale, from frame `from` and turn dark when they are said. They are gone after `to`. */
  at(t, from, to, pale = 0.2) {
    const here = step(t, from, from + 14) * (1 - step(t, to - 12, to));
    this.visible = here > 0.002;
    if (!this.visible) return;
    this.words.forEach((m) => {
      const u = clamp((t - m.f + 3) / 6);
      const pop = t > m.f - 3 ? 1 - spring((t - m.f + 3) / FPS, 4, 0.5) : 0;
      m.fade((pale + (1 - pale) * u) * here);
      m.position.y = m.home[1] - 10 * pop * u;
    });
  }
}

const [hook] = said('watch');
const [does] = said('does');
const [steps] = said('steps');

export class Home extends Panel {
  constructor() {
    super(W, H);
    this.wall = this.photo(null, 0, 0, W, H);
    this.hook = this.add(new Big([[hook.slice(0, 3), 246], [hook.slice(3).map((w, i) => ({ ...w, hot: i === 2 })), 386]], 132)).children.at(-1);
    this.does = this.add(new Big([[does.slice(0, 4), 182], [does.slice(4), 304]], 112)).children.at(-1);
    this.steps = this.add(new Big([[steps.slice(0, 3), 160], [steps.slice(3), 280]], 112)).children.at(-1);
    // One, two, three.
    this.dots = [0, 1, 2].map((i) => {
      const g = this.panel(0, 0, 60, 60);
      g.disc(30, 32, 25, { blur: 12, fill: 0x5a1a10, a: 0.35 });
      g.disc(30, 30, 26, { fill: brand.main });
      g.text('bold', String(i + 1), 31, 30, 30.4, 0xffffff, { align: 0.5, n: 14 });
      g.position.set((i - 1) * 78, H / 2 - 350, 0);
      return g;
    });
    // The menu bar.
    this.box(0, 0, W, 32, { fill: 0xffffff, a: 0.42 });
    this.names = Object.fromEntries(['Files', 'BloodCast', 'Browser', 'Terminal'].map((t) => [t, this.text('uis', t, 15, 26, 16.5, 0x2a2622, { n: 6 })]));
    this.menus = ['File', 'Edit', 'View', 'Window', 'Help'].map((t, i) => { const m = this.text('uim', t, 15, 0, 16.5, 0x2a2622, { a: 0.86, n: 6 }); m.off = [0, 42, 88, 138, 210][i]; return m; });
    this.text('uim', 'Tue 10:24', 15, W - 26, 16.5, 0x2a2622, { align: 1, n: 6 });
    this.item = this.put(mark(6.6, { hex: 0x2a2622 }), W - 124, 15.4);
    // The Dock.
    const n = DOCK.icons.length;
    const w = n * DOCK.pitch + 18;
    this.box(W / 2 - w / 2, DOCK.y - 40, w, 88, { r: 26, blur: 26, fill: 0x5a3a2a, a: 0.20 });
    this.box(W / 2 - w / 2, DOCK.y - 44, w, 88, { r: 25, fill: 0xfffaf5, a: 0.55, rim: 1, edge: 0xffffff, edgeA: 0.7 });
    this.icons = {};
    this.lights = {};
    for (const name of DOCK.icons) {
      const [x, y] = icon(name);
      this.icons[name] = this.put(appIcon(name, DOCK.size), x, y - 3);
      this.icons[name].y0 = this.icons[name].position.y;
      this.lights[name] = this.disc(x, DOCK.y + 38, 2.2, { fill: 0x2a2622, a: 0.75 });
    }
    // Its name, while the pointer is on it.
    const label = (t, x) => { const g = this.panel(0, 0, 10, 10); const wide = layout('uim', t).width * 17 + 30; g.add(box(wide, 34, { r: 10, blur: 14, fill: 0x2a1a12, a: 0.3 }), box(wide, 34, { r: 10, fill: 0xfffdfa, rim: 1, edge: 0xffffff, edgeA: 0.8 })); const m = type('uim', t, 17, 0x2a2622, { align: 0.5, n: 8 }); m.position.y = -(metrics('uim').cap * 17) / 2; g.add(m); g.position.set(x - W / 2, H / 2 - (DOCK.y - 74), 0); g.y0 = g.position.y; return g; };
    this.labels = [[label(NAMES.cast, icon('cast')[0]), 44, 78], [label(NAMES.terminal, icon('terminal')[0]), 4248, 4270]];
  }
  /** What is on it by itself at frame `t`. */
  set(t, renderer) {
    if (!this.papered) { this.wall.show(wallpaper(renderer)); this.papered = true; }
    this.hook.at(t, -20, 330);
    this.does.at(t, 575, 698);
    this.steps.at(t, 700, 862);
    this.dots.forEach((g, i) => {
      const u = spring((t - (steps[3].f + 2 + i * 9)) / FPS, 3.4, 0.5);
      g.visible = u > 0.01 && t < 862;
      g.scale.setScalar(Math.max(0.01, u));
      g.veil = 1 - step(t, 850, 862);
    });
    // An app that is being opened hops, once a beat.
    const hop = (from, n) => { const u = (t - from) / 36; return u < 0 || u >= n ? 0 : 4 * (u % 1) * (1 - (u % 1)); };
    for (const name of DOCK.icons) this.icons[name].position.y = this.icons[name].y0;
    this.icons.cast.position.y += 30 * hop(78, 7);
    this.icons.terminal.position.y += 22 * hop(4268, 1);
    for (const name of DOCK.icons) this.lights[name].visible = name === 'folder' || name === 'posters' || (name === 'cast' && t > 78) || (name === 'globe' && t > HIT.browser) || (name === 'terminal' && t > 4268);
    for (const [g, a, b] of this.labels) { const u = outCubic(span(t, a, a + 8)) * (1 - span(t, b, b + 5)); g.visible = u > 0.01; g.veil = u; g.position.y = g.y0 - 8 * (1 - u); }
    const front = t < HIT.open ? 'Files' : t < HIT.browser ? 'BloodCast' : t < 1636 ? 'Browser' : t < 4272 ? 'BloodCast' : 'Terminal';
    for (const [k, m] of Object.entries(this.names)) m.visible = k === front;
    const x = 26 + this.names[front].width + 24;
    for (const m of this.menus) m.position.x = x + m.off - W / 2;
    this.item.visible = t > HIT.open;
  }
}

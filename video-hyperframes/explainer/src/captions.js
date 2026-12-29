// What is being said, at the foot of the frame. One dark pill that is as wide as its words; each word lights up as it is spoken.
import * as THREE from 'three';
import { Panel, box, type } from './engine/flat.js';
import { layout, metrics } from './engine/type.js';
import { clamp, mix, outCubic, span, spring, step } from './engine/ease.js';
import { FPS, LIVE, SAID, H } from './timing.js';
import { said } from './say.js';
import { brand } from './brand.js';

const Y = 1000;
const TALL = 78;
const SIZE = 39;
/** Lines that are one caption. Those with a number belong to the three steps. What the picture itself says is not here. */
const LINES = [
  { on: ['this'] }, { on: ['small'] },
  { step: 1, on: ['one'], mute: true }, { step: 1, on: ['share'] }, { step: 1, on: ['screen', 'window', 'app'] },
  { step: 2, on: ['two'], mute: true }, { step: 2, on: ['add'] }, { step: 2, on: ['places'] }, { step: 2, on: ['find'] }, { step: 2, on: ['paste'] },
  { step: 3, on: ['three'], mute: true }, { step: 3, on: ['press'] }, { live: true, from: LIVE, to: LIVE + 62 },
  ...['forget', 'in', 'stays', 'rest', 'out', 'aside'].map((id) => ({ on: [id] })), { on: ['back', 'layout', 'cursor'] },
  ...['comes', 'keys', 'saw', 'heard', 'four', 'drops', 'not', 'just', 'open', 'early', 'oh', 'nobody', 'clicks'].map((id) => ({ on: [id] })),
];

export class Captions extends THREE.Group {
  constructor() {
    super();
    this.position.set(0, H / 2 - Y, 0);
    this.all = new THREE.Group();
    this.add(this.all);
    this.shade = box(10, TALL, { r: TALL / 2, blur: 34, fill: 0x1a0d08, a: 0.42 });
    this.shade.position.y = -12;
    this.pill = box(10, TALL, { r: TALL / 2, fill: 0x19191b, rim: 1.5, edgeA: 0.16 });
    this.hot = box(10, TALL, { r: TALL / 2, fill: brand.main });
    this.all.add(this.shade, this.pill, this.hot);
    this.inside = new THREE.Group();
    this.all.add(this.inside);
    const gap = SIZE * 0.27;
    const low = -(metrics('semi').cap * SIZE) / 2;
    this.lines = LINES.map((l) => {
      const words = l.live ? [{ w: 'LIVE', f: -1 }] : l.mute ? [] : l.on.flatMap((id) => said(id).flat());
      const g = new THREE.Group();
      const wide = words.reduce((s, { w }) => s + layout('semi', w, -0.01).width * SIZE, 0) + gap * Math.max(0, words.length - 1);
      const badge = l.step ? 54 : l.live ? 30 : 0;
      let x = -(wide + (words.length ? badge + (badge ? 16 : 0) : badge)) / 2;
      const full = Math.max(TALL, wide + (words.length ? 72 + badge + (badge ? 0 : 0) : 0));
      g.words = [];
      if (l.step) { g.dot = new Panel(54, 54); g.dot.disc(27, 27, 27, { fill: brand.main }); g.dot.text('bold', String(l.step), 32, 27, 27.4, 0xffffff, { align: 0.5, n: 16 }); g.dot.position.x = x + 27 - (words.length ? 9 : 0); g.add(g.dot); x += 54 + 10; }
      if (l.live) { g.dot = new Panel(22, 22); g.dot.disc(11, 11, 11, { fill: 0xffffff }); g.dot.position.x = x + 11; g.add(g.dot); x += 22 + 18; }
      for (const { w, f } of words) { const m = type(l.live ? 'bold' : 'semi', w, SIZE, 0xffffff, { track: -0.01, n: 12 }); m.position.set(x, low, 0); m.f = f; x += m.width + gap; g.words.push(m); g.add(m); }
      const first = l.from ?? SAID.find((k) => k.id === l.on[0]).f;
      const last = l.to ?? SAID.find((k) => k.id === l.on.at(-1)).end;
      this.inside.add(g);
      return { ...l, g, wide: full, from: l.live ? first : first - 5, to: last };
    });
    // A line stays until the next one when that comes soon.
    this.lines.forEach((l, i) => { const n = this.lines[i + 1]; l.out = n && n.from - l.to < 46 ? n.from : l.to + 16; l.joined = n && l.out === n.from; });
  }
  set(x) {
    let i = -1;
    while (i < this.lines.length - 1 && x >= this.lines[i + 1].from) i++;
    const l = this.lines[i];
    this.visible = !!l && x < l.out + 9;
    if (!this.visible) return;
    const was = i > 0 && this.lines[i - 1].joined ? this.lines[i - 1] : null;
    const u = (x - l.from) / FPS;
    const w = was ? mix(was.wide, l.wide, spring(u, 3.2, 0.78)) : l.wide;
    const pop = was ? 1 : spring(u, 3.4, 0.62);
    const gone = l.joined ? 0 : span(x, l.out, l.out + 9);
    for (const m of [this.shade, this.pill, this.hot]) m.size(Math.max(TALL, w), TALL);
    // Going live is the one thing here that is more than a caption.
    const big = l.live ? spring((x - LIVE) / FPS, 3, 0.5) : was?.live ? 1 - spring(u, 3.2, 0.9) : 0;
    this.all.scale.setScalar((0.7 + 0.3 * pop) * (1 - 0.12 * gone) * (1 + 0.95 * big));
    this.all.position.y = 58 * big;
    this.all.veil = clamp(was ? 1 : u * 9) * (1 - gone);
    const hot = l.live ? step(x, l.from, l.from + 4) : was?.live ? 1 - step(x, l.from, l.from + 8) : 0;
    this.hot.fade(hot);
    this.inside.clip = { node: this.pill, w: Math.max(TALL, w), h: TALL, r: TALL / 2 };
    const same = was && was.step && was.step === l.step;
    for (const k of this.lines) k.g.visible = k === l || (k === was && u < 0.2);
    const come = was ? outCubic(clamp(u / 0.2)) : 1;
    l.g.position.y = 58 * (1 - come);
    if (was) was.g.position.y = -58 * come;
    // The number stays where it is from one line of its step to the next.
    if (l.g.dot) { l.g.dot.position.y = same ? -l.g.position.y : 0; l.g.dot.home ??= l.g.dot.position.x; l.g.dot.position.x = same ? mix(was.g.dot.home ?? was.g.dot.position.x, l.g.dot.home, spring(u, 3.2, 0.78)) : l.g.dot.home; l.g.dot.scale.setScalar(l.mute ? 0.4 + 0.6 * pop : 1); }
    if (was?.g.dot && same) was.g.dot.visible = false; else if (was?.g.dot) was.g.dot.visible = true;
    if (l.live) l.g.dot.scale.setScalar(0.86 + 0.16 * Math.cos(((x - l.from) / 36) * Math.PI * 2));
    for (const m of l.g.words) m.fade(l.live ? 1 : 0.38 + 0.62 * clamp((x - m.f + 2) / 5));
    if (was) for (const m of was.g.words) m.fade(1);
  }
}

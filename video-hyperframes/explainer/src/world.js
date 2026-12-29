// The film, from its first frame to its last. Nearly all of it is one picture, the stream, which fills the frame. Now and then it
// steps back, so that what the person sees can stand beside it.
import * as THREE from 'three';
import { Page, lin, over as mixInk } from './engine/stage.js';
import { settle } from './engine/flat.js';
import { clamp, inCubic, inOutCubic, mix, outCubic, smooth, span, spring, step } from './engine/ease.js';
import { Click } from './kit/window.js';
import { FULL, View, between } from './view.js';
import { Four, APART, TOGETHER } from './four.js';
import { Captions } from './captions.js';
import { Keys, Lock, Loupe, Note, Rest, Seek, Sound, Strip, Tags, Title } from './parts.js';
import { CHOICES, Effects } from './ui/cast.js';
import { Webcam } from './ui/face.js';
import { FORM, WEBCAM, onCast } from './places.js';
import { pointer } from './pointer.js';
import { SEEKS, moment } from './moment.js';
import { loud, said } from './say.js';
import { FPS, HIT, UI, W, H } from './timing.js';
import { brand } from './brand.js';

export const PAGE = 0xf6f1ec;
const [HALF, R] = [880, 28];
const slot = (side, y) => ({ x: side ? 990 : 50, y, w: HALF, r: R });
const away = (s) => ({ ...s, x: -HALF - 80 });
/** The three times two pictures are side by side: what the person sees on the left, what goes out on the right. */
const Y = { hook: 292, private: 186, camera: 142 };
const MENU = { x: 96, y: 116, k: 1.9 };
const BESIDE = { x: 768, y: 146, w: 1102, r: R };

/** Which pictures are on at `x`, from the back to the front: [rect, options, moment]. */
export function pictures(x) {
  if (x >= 140 && x < 324) {
    const u = inOutCubic(span(x, 140, 172)) * (1 - inOutCubic(span(x, 290, 322)));
    const l = spring((x - 204) / FPS, 2.2, 0.8);
    const s = slot(0, Y.hook);
    return [[between(away(s), s, l), { mine: true, shadow: 1, seen: step(x, 232, 246) }], [between(FULL, slot(1, Y.hook), u), { shadow: u }]];
  }
  if (x >= 2970 && x < 3258) return [[between(FULL, BESIDE, inOutCubic(span(x, 2970, 3006))), { shadow: step(x, 2970, 3000) }]];
  if (x >= 3258 && x < 3646) {
    const l = spring((x - 3266) / FPS, 2.2, 0.8);
    const s = slot(0, Y.private);
    const big = inOutCubic(span(x, 3612, 3645));
    const pop = 0.025 * Math.sin(Math.PI * span(x, 3566, 3590));
    const right = between(between(BESIDE, slot(1, Y.private), inOutCubic(span(x, 3258, 3290))), FULL, big);
    const w = right.w * (1 + pop);
    return [[between(away(s), s, l), { mine: true, shadow: 1 }], [{ ...right, x: right.x - (w - right.w) / 2, y: right.y - ((w - right.w) * 9) / 32, w }, { shadow: 1 - big }]];
  }
  if (x >= 4572 && x < 4892) {
    const u = inOutCubic(span(x, 4572, 4604)) * (1 - inOutCubic(span(x, 4866, 4892)));
    const l = spring((x - 4580) / FPS, 2.2, 0.8);
    const s = slot(0, Y.camera);
    const t = moment(x);
    return [[between(away(s), s, l), { mine: true, shadow: 1, seen: step(x, 4590, 4604) }, t], [between(FULL, slot(1, Y.camera), u), { shadow: u }, t]];
  }
  return [[FULL, {}]];
}
export const four = (x) => x >= APART[0] && x < TOGETHER[1];

const BLINKS = [40, 188, 268, 402, 566, 690, 856, 1012, 1150, 1330, 1476, 1610, 1790, 1930, 2060, 2204, 2330, 2476, 2612, 2760, 2900, 3050, 3180, 3296, 3420, 3770, 3900, 4050, 4180, 4330, 4470, 4590, 4740, 4880, 4990, 5080];
/** Whoever is on camera, as they talk: they nod with their own voice, and their eye is on the pointer. */
function person(x, [px, py]) {
  let v = 0;
  for (let k = -4; k <= 4; k++) v += loud(x + k * 1.6) * (1 - Math.abs(k) / 5);
  v /= 5;
  let slow = 0;
  for (let k = -5; k <= 5; k++) slow += loud(x + k * 9);
  slow /= 11;
  let lid = 0;
  for (const f of BLINKS) { const d = x - f; if (d > -4 && d < 7) lid = Math.max(lid, d < 0 ? smooth(1 + d / 4) : 1 - smooth(d / 7)); }
  const [cx, cy] = [(WEBCAM[0] + WEBCAM[2] / 2) * W, (WEBCAM[1] + WEBCAM[3] / 2) * H];
  const [dx, dy] = [(px - cx) / W, (py - cy) / H];
  return {
    look: [clamp(dx * 0.62, -0.42, 0.3), clamp(-dy * 0.42, -0.2, 0.34)],
    lid, nod: 1.5 * (v - slow * 0.8), lean: 0.045 * Math.sin(x * 0.021) + 0.03 * Math.sin(x * 0.047 + 1), turn: 0.10 * Math.sin(x * 0.013 + 2) + 0.10 * clamp(dx, -1, 1), wide: 0.47 + 0.05 * slow,
  };
}

export class World {
  constructor() {
    this.webcam = new Webcam();
    this.page = new Page();
    this.view = new View(this.webcam);
    this.four = new Four();
    const plain = (words, from, each = 5) => words.split(' ').map((w, i) => ({ w, f: from + i * each }));
    // Under the pictures' own scene, and over it.
    const top = this.top = new THREE.Scene();
    const add = (m) => { top.add(m); return m; };
    this.titles = [
      [add(new Title(said('there')[0], 150, 960, 420, { hot: 0 })), 138],
      [add(new Title(said('moved')[0], 78, 1430, 196, { hot: 2 })), 284],
      [add(new Title(said('didnt')[0], 78, 490, 196)), 284],
      [add(new Title(plain('My screen', 3282), 52, 490, 116)), 3604],
      [add(new Title(plain('What they see', 3288), 52, 1430, 116, { hot: 1 })), 3604],
      [add(new Title(plain('My clicks', 4590), 52, 490, 82, { hot: 1 })), 4856],
      [add(new Title(plain('The camera', 4594), 52, 1430, 82)), 4856],
    ];
    this.lock = add(new Lock());
    this.rest = add(new Rest());
    this.menu = add(new Effects());
    this.picks = CHOICES.map(() => add(new Click(46, brand.main)));
    this.loupe = add(new Loupe(168, 2.7));
    this.keys = add(new Keys([
      { t: 'control', w: 212, f: HIT.control, icon: '<path d="M5 15l7-7 7 7" stroke-width="2.400"/>' },
      { t: 'option', w: 196, f: HIT.option, icon: '<path d="M3 6.500h5.400l7.200 11h5.400M14.400 6.500H21" stroke-width="2.400"/>' },
      { t: 'P', w: 124, f: HIT.hide },
    ], 960, 856));
    const k = HALF / W;
    this.note = add(new Note([50, 990].map((x) => [x + (W - 248) * k, Y.private + 98 * k]), [50, 990].map((x) => [x + HALF + 10 - 224 * 1.28, Y.private + 8 + 48 * 1.28]), [k, 1.28]));
    this.sounds = [0, 1].map(() => add(new Sound(44, 14, 34)));
    this.tags = add(new Tags([['MIT license', 4336], ['Version 0.5.0', 4420], ['macOS 15 or later', 4500], ['Apple silicon', 4512]], 1018, 668));
    this.seek = add(new Seek([slot(0, Y.camera), slot(1, Y.camera)]));
    this.strip = add(new Strip(56, 1864, 742, 892));
    this.captions = add(new Captions());
  }
  /** What lies on top at `x`. The view has been set to the picture that goes out. */
  over(x) {
    for (const [t, out] of this.titles) t.set(x, out);
    const [ox, oy] = [FORM.x + 31, FORM.y + 189];
    this.lock.set(x, UI.save + 1, 1777, 1872, [1746, 430], (i) => this.view.at(...onCast(ox + 8 * i, oy)));
    this.rest.set(x, 2520, 2670, 2534, this.view.at(...pointer(Math.min(x, 2670))));
    // Effects.
    const m = spring((x - 2978) / FPS, 2.2, 0.8) * (1 - inCubic(span(x, 3250, 3268)));
    this.menu.visible = m > 0.004 && x < 3268;
    if (this.menu.visible) {
      this.menu.scale.setScalar(MENU.k);
      const [mx, my] = [mix(-700, MENU.x, m), MENU.y];
      this.menu.position.set(mx + (324 * MENU.k) / 2 - W / 2, H / 2 - my - (360 * MENU.k) / 2, 0);
      this.menu.set(x);
    }
    this.picks.forEach((c, i) => {
      const f = x - [HIT.ember, HIT.side, HIT.large][i];
      c.visible = f >= 0 && f < 30;
      if (c.visible) { const [a, b] = CHOICES[i]; c.position.set(MENU.x + a * MENU.k - W / 2, H / 2 - MENU.y - b * MENU.k, 0); c.at(f); }
    });
    // A closer look at the pointer.
    const z = spring((x - 3184) / FPS, 2.8, 0.66) * (1 - inCubic(span(x, 3244, 3256)));
    this.loupe.visible = z > 0.01 && x < 3256;
    if (this.loupe.visible) { const [a, b] = this.view.at(...pointer(x)); this.loupe.position.set(a - W / 2, H / 2 - b, 0); this.loupe.scale.setScalar(z); }
    // The thing with the keys, and what is heard on either side.
    this.note.set(x, HIT.ping + 9, HIT.photo - 6, HIT.hide);
    this.keys.set(x, 3388, HIT.hide + 26, 3580);
    const s = step(x, 3296, 3312);
    const gone = step(x, 3722, 3740);
    const quiet = x < HIT.hide ? 1 : 1 - step(x, HIT.hide, HIT.hide + 5);
    const [a, b] = this.sounds;
    a.visible = x > 3296 && x < 3612;
    b.visible = x > 3296 && x < 3740;
    if (a.visible) { a.veil = s * (1 - step(x, 3596, 3612)); a.position.set(490 + 22 - W / 2, H / 2 - 744, 0); a.set(x, 1); }
    if (b.visible) {
      const u = inOutCubic(span(x, 3612, 3645));
      b.veil = s * (1 - gone);
      b.position.set(mix(1430 + 22, 960 + 26, u) - W / 2, H / 2 - mix(744, 742, u), 0);
      b.scale.setScalar(1 + 0.25 * u);
      b.set(x, quiet, mixInk(0xa1a1a8, 0x1b1917, u));
    }
    this.tags.set(x, 4560);
    this.seek.set(x, SEEKS);
    const t = moment(x);
    const st = outCubic(span(x, 4586, 4604)) * (1 - inCubic(span(x, 4852, 4868)));
    this.strip.set(x, mix(0, 4606, inOutCubic(span(x, 4584, 4606))), x < 4600 ? null : t, st);
    this.captions.set(x);
  }
  draw(s, stage) {
    const { x } = s;
    const r = stage.renderer;
    const list = pictures(x);
    const t = list.at(-1)[2] ?? x;
    if (s.i === 0) {
      this.view.set(t, FULL, r, { cast: false, marks: false });
      this.webcam.draw(stage, person(t, this.view.at(...pointer(t))));
      // What is in the app's own window: the picture that would go out, without the window. Nothing is chosen before this frame.
      if (t > UI.choose) this.view.set(t, FULL, r, { cast: false, marks: false, mine: t < UI.card + 3 }).into(stage, this.view.shot);
    }
    const cam = this.page.aim(s, stage);
    if (four(x)) {
      this.four.prepare(x, this.view, stage);
      stage.clear(lin(PAGE));
      this.four.set(x);
      settle(this.four);
      r.setRenderTarget(stage.sample);
      r.render(this.four, cam);
      this.view.set(x, FULL, r);
    } else {
      if (x > 3183 && x < 3256) this.loupe.look(stage, this.view, x, BESIDE, pointer(x));
      if (list.length > 1 || list[0][0] !== FULL) stage.clear(lin(PAGE));
      for (const [rect, o, at] of list) this.view.set(at ?? x, rect, r, o).draw(stage, cam);
    }
    this.over(x);
    settle(this.top);
    r.setRenderTarget(stage.sample);
    r.render(this.top, cam);
  }
}


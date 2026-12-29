// Bars 5 and 6. The full stop was a click. This is BloodCast's README demo the way its viewers see it: the
// moves are the app's own zoom and pan curves, only taken further.
import * as THREE from 'three';
import { Cam, lin } from '../engine/stage.js';
import { Panel, box, disc, settle, wave } from '../engine/flat.js';
import { Tea, Pointer, backdrop, TIMER, START, codeAt } from '../ui/tea.js';
import { DoneShot } from './words.js';
import { track, castChase, castEase, outCubic, inOutCubic, step, span, mix, clamp, smooth, spring } from '../engine/ease.js';
import { FPS } from '../timing.js';

export const FOV = 26;
/** How far away a canvas 1080 tall fills the frame. */
export const FULL = 540 / Math.tan((FOV / 2) * (Math.PI / 180));
const p3 = (x, y, z = 0) => new THREE.Vector3(x - 960, 540 - y, z);

/** The state of the little app at a frame. */
export function teaAt(x) {
  const digit = x < 449 ? 2 : x < 454 ? null : 3;
  const roll = (f, n = 24) => { const u = (x - f) / FPS; return u <= 0 ? 0 : spring(u, 2.6, 0.62); };
  // Once it runs, time is in a hurry. Then it ticks as a clock should, once a second.
  const ticks = Math.floor((x - 575) / FPS);
  const run = x < 575 ? track(x, [[503, 0], [512, 1, smooth], [552, 64, (u) => u ** 1.7]]) : 64 + ticks + step(x - 575 - ticks * FPS, 0, 9);
  const left = 180 - run;
  const clock = x < 503 ? [2 + roll(474), 0, 0] : [Math.floor(left / 60) + clamp((left % 60) - 59), Math.floor((left % 60) / 10) + clamp((left % 10) - 9), left % 10];
  return {
    digit, caret: x > 431 && x < 505 ? (x < 458 || Math.floor((x - 458) / 16) % 2 === 1 ? 1 : 0) : 0, row: step(x, 427, 432) * (1 - step(x, 476, 490)),
    clock, left: left / 180, on: step(x, 501.5, 504), press: x < 497 ? 0 : x < 500 ? step(x, 497, 500) : 1 - spring((x - 500) / FPS, 5, 0.5),
  };
}

export class Demo {
  constructor() {
    this.group = new Panel(1920, 1080);
    const g = this.group;
    // The background runs on past the picture, so a camera that turns never sees its edge.
    this.card = g.put(backdrop('Ember', 1920, 1080), 960, 540);
    this.beyond = g.put(box(3400, 2400, { fill: 0x3b1220 }), 960, 540, -0.5);
    this.beyond.renderOrder = this.card.renderOrder - 0.5;
    this.tea = new Tea({ n: 10, lift: 5 });
    this.tea.position.z = 46;
    g.add(this.tea);
    this.rings = [0, 1].map(() => { const m = disc(1, { hole: 0.1, fill: 0xffffff }); g.add(m); return m; });
    this.pointer = new Pointer(2.3);
    this.pointer.position.z = 64;
    g.add(this.pointer);
    // Where the pointer is.
    const a = codeAt(9, 19);
    this.to = [a[0] + 13, a[1] + 9];
  }
  set(x) {
    this.tea.set(teaAt(x));
    const stop = DoneShot.stop;
    // Three trips: from the full stop to the line, across to Start, and out of the way.
    const u1 = inOutCubic(span(x, 402, 421));
    const u2 = inOutCubic(span(x, 463, 491));
    const u3 = inOutCubic(span(x, 512, 545));
    let [px, py] = [mix(stop.x, this.to[0], u1), mix(stop.y, this.to[1], u1) - 90 * Math.sin(Math.PI * u1)];
    px = mix(px, START.x + 18, u2);
    py = mix(py, START.y + 12, u2) + 46 * Math.sin(Math.PI * u2);
    px = mix(px, 1735, u3);
    py = mix(py, 895, u3);
    const press = (f) => (x < f ? step(x, f - 4, f) : 1 - spring((x - f) / FPS, 4.5, 0.6));
    const k = x < 412 ? press(400) : x < 470 ? press(425) : x < 530 ? press(500) : press(550);
    this.pointer.scale.setScalar(2.3 * (1 - 0.16 * k));
    this.pointer.position.set(px - 960, 540 - py, 64 - 6 * k);
    // The app's click ring lasts half a second.
    [[425, codeAt(9, 19)], [500, [START.x + 18, START.y + 12]]].forEach(([f, [rx, ry]], i) => {
      const u = span(x, f, f + 30);
      const m = this.rings[i];
      m.position.set(rx - 960, 540 - ry, 56);
      const r = mix(6, i ? 74 : 40, outCubic(u));
      m.size(r * 2, r * 2);
      m.u.r.value = r;
      m.u.hole.value = Math.max(0.6, (i ? 7 : 4) * (1 - u));
      m.fade(x >= f && u < 1 ? 0.85 * (1 - u) : 0);
    });
  }
}

export class DemoShot {
  constructor(done) {
    this.done = done;
    this.cam = new Cam({ fov: FOV });
    this.scene = new THREE.Scene();
    this.demo = new Demo();
    this.scene.add(this.demo.group);
  }
  draw(s, stage) {
    const x = s.x;
    const c = this.cam;
    this.demo.set(x);

    // ---- The camera. In on the line with the app's zoom, across with its pan, and back. ----
    const digit = codeAt(9, 18);
    const zoom = x < 425 ? 0 : castChase((x - 425) / FPS, 0.42);
    const pan = x < 463 ? 0 : castEase((x - 463) / FPS / 0.52);
    const out = x < 512 ? 0 : castEase((x - 512) / FPS / 0.625);
    const at = p3(960, 540).lerp(p3(digit[0] + 22, digit[1], 50), zoom).lerp(p3(TIMER.x - 14, 556, 46), pan).lerp(p3(960, 540), out);
    let d = Math.exp(mix(mix(mix(Math.log(FULL), Math.log(FULL * 0.185), zoom), Math.log(FULL * 0.43), pan), Math.log(FULL), out));
    d *= 1 + 0.34 * Math.sin(Math.PI * pan) - 0.035 * step(x, 440, 464);
    const drift = (x - 425) / 100;
    const yaw = mix(mix(0.42 * zoom, -0.40, pan), 0, out) + (x > 425 ? 0.09 * drift * (1 - out) : 0);
    const pitch = mix(mix(-0.26 * zoom, 0.13, pan), 0, out);
    c.look.copy(at);
    c.pos.set(at.x + Math.sin(yaw) * Math.cos(pitch) * d, at.y + Math.sin(pitch) * d, at.z + Math.cos(yaw) * Math.cos(pitch) * d);
    c.roll = mix(mix(-0.10 * zoom, 0.07, pan), 0, out);
    c.focus = d;
    c.lens = d * 0.013 * Math.max(zoom * (1 - out), 0);
    c.near = d * 0.05;
    c.far = 12000;
    c.aim(s, stage);

    // Until the click has spread, what it opens is still inside the full stop.
    const stop = DoneShot.stop;
    const open = track(x, [[400, 40], [417, 2150, (u) => mix(u * u, 1 - (1 - u) ** 2, 0.62)]]);
    const g = this.demo.group;
    if (x < 417) {
      this.hole ??= new THREE.Object3D();
      this.hole.position.copy(p3(stop.x, stop.y));
      g.add(this.hole);
      g.clipTo(this.hole, open * 2, open * 2, open);
      this.done.draw(s, stage);
    } else { g.clip = null; stage.clear(lin(0x0a0a0c)); }
    wave.how.value.x = 0;
    if (x < 417) {
      // The edge of the click: white, and thinner as it goes.
      this.edge ??= (() => { const m = disc(1, { hole: 0.1, fill: 0xffffff }); const sc = new THREE.Scene(); sc.add(m); return { m, sc }; })();
      const w = open + mix(16, 4, span(x, 400, 416));
      const m = this.edge.m;
      m.position.copy(p3(stop.x, stop.y));
      m.size(w * 2, w * 2);
      m.u.r.value = w;
      m.u.hole.value = w - open + 1;
      settle(this.edge.sc);
      stage.renderer.setRenderTarget(stage.sample);
      stage.renderer.render(this.edge.sc, c.c);
    }
    settle(this.scene);
    stage.renderer.setRenderTarget(stage.sample);
    stage.renderer.render(this.scene, c.c);
  }
}

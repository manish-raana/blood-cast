// Beats 4 to 7. Behind the red window somebody is at work, headphones on, and doesn't notice us.
import * as THREE from 'three';
import { Cam, lin } from '../engine/stage.js';
import { photo, settle } from '../engine/flat.js';
import { Lit } from '../engine/lit.js';
import { slab } from '../kit/device.js';
import { clamp, inOutCubic, mix, smooth, span, step, track } from '../engine/ease.js';
import { Hand, dive, vec } from '../hand.js';
import { solidDrop } from '../drop.js';
import { leaving } from '../away.js';
import { REST } from './source.js';
import { S, W, H } from '../timing.js';

const TALL = 2.1;
/** The picture on the monitor. */
/** The window of the room, seen from outside. On the way out it is the one that is red. */
const PANE = { x: 0.62, y: 2.15, z: 7.6, tall: 3.7 };
export const GLASS = { at: vec(0.62, 2.08, -1.55), out: vec(0, 0, 1), tall: TALL };

export class Room {
  constructor() {
    const lit = this.lit = new Lit(1536);
    lit.mood({ haze: 0x0d0507, floor: 0x1a0d0e, light: 1, key: 0xbfd0ff, sky: 0x8a1f24, mirror: 0.5 });
    lit.from.set(0.30, 0.50, -0.81).normalize();
    lit.soft = 0.30;
    const add = (g, hex, o, x = 0, y = 0, z = 0) => { const m = lit.add(g, hex, o); m.position.set(x, y, z); return m; };
    const wood = { gloss: 0.5, paint: 'float r = 0.5 + 0.5 * sin(50.0 * fbm(vec3(p.x * 0.5, p.yz * 6.0))); shine = 0.3 + 0.4 * r; return c * mix(0.6, 1.1, r);' };
    // The wall, with a strip of red light behind the desk.
    this.wall = add(new THREE.PlaneGeometry(26, 14), 0x57474a, { gloss: 0, glsl: 'uniform float on;', uniforms: { on: { value: 1 } }, paint: `
      float y = p.y + 2.2; float a = exp(-abs(y) * 1.05) * exp(-pow(abs(p.x - 0.6) / 5.4, 4.0)); light = clamp(a * 1.3, 0.0, 1.0);
      float brick = smoothstep(0.0, 0.05, abs(fract(p.y * 1.9 + 0.5) - 0.5)) * smoothstep(0.0, 0.03, abs(fract(p.x * 0.8 + 0.5 * floor(p.y * 1.9)) - 0.5));
      return mix(c * (0.7 + 0.3 * brick), vec3(1.0, 0.085, 0.05) * (0.95 * a) * (0.72 + 0.28 * brick) * on + c * 0.05, light);` }, 0, 5, -3.6);
    // The desk and what is on it.
    add(slab(7.6, 0.14, 2.3, { r: 0.05, bevel: 0.03 }), 0x6a4632, wood, 0.5, 0.62, -1.15);
    for (const [x, z] of [[-3.0, -0.3], [4.0, -0.3], [-3.0, -2.0], [4.0, -2.0]]) add(new THREE.CylinderGeometry(0.05, 0.035, 0.6, 20), 0x1c1c1e, { gloss: 0.6 }, x, 0.28, z);
    const wide = TALL * (16 / 9);
    this.back = add(slab(wide + 0.12, TALL + 0.12, 0.12, { r: 0.08, bevel: 0.03 }), 0x17181b, { gloss: 0.9 }, GLASS.at.x, GLASS.at.y, GLASS.at.z - 0.067);
    add(new THREE.CylinderGeometry(0.09, 0.11, 0.5, 24), 0x26272b, { gloss: 0.8 }, GLASS.at.x, 0.9, GLASS.at.z - 0.1);
    add(slab(1.1, 0.05, 0.7, { r: 0.02, bevel: 0.015 }), 0x26272b, { gloss: 0.8 }, GLASS.at.x, 0.72, GLASS.at.z - 0.1);
    // A second light on the desk: a lamp with a shade.
    this.shade = add(new THREE.CylinderGeometry(0.26, 0.42, 0.44, 40, 1, true), 0xffc27a, { gloss: 0, glow: 1 }, 3.35, 1.72, -1.5);
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 16), 0x2a2020, { gloss: 0.8 }, 3.35, 1.12, -1.5);
    add(new THREE.CylinderGeometry(0.24, 0.26, 0.05, 32), 0x2a2020, { gloss: 0.8 }, 3.35, 0.72, -1.5);
    // Two speakers, a keyboard, a mug with something hot in it, a plant.
    this.cones = [];
    for (const x of [-1.95, 3.0 - 0.38 + 0.1]) { if (x > 0) continue; add(slab(0.72, 1.12, 0.62, { r: 0.05, bevel: 0.02 }), 0x1b1b1e, { gloss: 0.5 }, x, 1.27, -1.6); this.cones.push(add(new THREE.SphereGeometry(0.24, 32, 16, 0, 6.2832, 0, 1.1), 0x55565c, { gloss: 0.6 }, x, 1.12, -1.42)); add(new THREE.SphereGeometry(0.1, 24, 12, 0, 6.2832, 0, 1.2), 0x55565c, { gloss: 0.7 }, x, 1.60, -1.34); }
    for (const m of this.cones) m.rotation.x = Math.PI / 2;
    add(slab(1.75, 0.07, 0.62, { r: 0.03, bevel: 0.02 }), 0x2b2b30, { gloss: 0.5 }, 0.5, 0.74, -0.52);
    const keys = lit.many(slab(0.098, 0.05, 0.098, { r: 0.02, bevel: 0.012 }), 0xd8d5cf, 64, { gloss: 0.5 });
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 64; i++) keys.setMatrixAt(i, m4.makeTranslation(0.5 - 0.80 + (i % 16) * 0.107, 0.795, -0.72 + Math.floor(i / 16) * 0.125));
    keys.moved();
    add(new THREE.CylinderGeometry(0.15, 0.13, 0.32, 40), 0xf3ede2, { gloss: 0.9 }, 2.05, 0.85, -0.62);
    const ear = add(new THREE.TorusGeometry(0.09, 0.024, 14, 28), 0xf3ede2, { gloss: 0.9 }, 2.22, 0.86, -0.62); ear.rotation.y = 0.3;
    // Somebody. It is the mark, from behind.
    this.who = new THREE.Group();
    lit.root.add(this.who);
    const part = (g, hex, o) => { const k = lit.add(g, hex, o); this.who.add(k); return k; };
    this.body = part(solidDrop(), 0xff2f24, { gloss: 1, paint: `
      vec3 nn = normalize(vN), vv = normalize(eye - vW); if (dot(nn, vv) < 0.0) nn = -nn; vec3 r = reflect(-vv, nn);
      float f = 0.05 + 0.95 * pow(1.0 - clamp(dot(nn, vv), 0.0, 1.0), 4.0); vec3 add = vec3(0.0);
      if (r.z < -0.01) { float k = (-1.50 - vW.z) / r.z; vec2 q = (vW + r * k).xy - vec2(0.62, 2.08); vec2 e = smoothstep(vec2(1.95, 1.13), vec2(1.80, 0.98), abs(q)); add += mix(vec3(0.55, 0.20, 0.30), vec3(1.25, 1.10, 0.95), smoothstep(-1.0, 0.2, q.y)) * e.x * e.y;
        float w = (-3.60 - vW.z) / r.z; vec3 h = vW + r * w; add += vec3(1.1, 0.10, 0.06) * exp(-abs(h.y - 2.8) * 1.1) * exp(-pow(abs(h.x - 0.6) / 5.4, 4.0)) * (1.0 - e.x * e.y); }
      else { float k = (8.6 - vW.z) / r.z; vec2 q = (vW + r * k).xy - vec2(-0.9, 5.4); vec2 e = smoothstep(vec2(2.1, 2.4), vec2(1.9, 2.2), abs(q)); float bar = smoothstep(0.0, 0.10, abs(q.x)) * smoothstep(0.0, 0.10, abs(q.y - 0.3)); add += vec3(0.34, 0.52, 0.95) * 2.3 * e.x * e.y * bar; }
      mist = vec4(add * f, 1.0 - 0.6 * f); shine = 0.25; return c;` });
    this.phones = new THREE.Group();
    this.who.add(this.phones);
    const on = (g, hex, o, x, y, z) => { const k = lit.add(g, hex, o); k.position.set(x, y, z); this.phones.add(k); return k; };
    on(new THREE.TorusGeometry(1.10, 0.055, 20, 80, Math.PI), 0x232327, { gloss: 1 }, 0, 0.22, 0);
    on(new THREE.TorusGeometry(1.05, 0.085, 16, 60, Math.PI * 0.6), 0x39393f, { gloss: 0.2 }, 0, 0.22, 0).rotation.z = Math.PI * 0.2;
    for (const k of [-1, 1]) {
      on(new THREE.CylinderGeometry(0.40, 0.40, 0.20, 48), 0x232327, { gloss: 1 }, k * 1.13, 0.16, 0).rotation.z = Math.PI / 2;
      on(new THREE.TorusGeometry(0.31, 0.095, 18, 48), 0x4a474c, { gloss: 0.2 }, k * 1.0, 0.16, 0).rotation.y = Math.PI / 2;
      on(new THREE.TorusGeometry(0.27, 0.018, 12, 48), 0xff3b30, { gloss: 1, glow: 0.7 }, k * 1.235, 0.16, 0).rotation.y = Math.PI / 2;
    }
    this.stool = add(new THREE.CylinderGeometry(0.62, 0.58, 0.18, 48), 0x2b2022, { gloss: 0.5 });
    add(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 20), 0x202024, { gloss: 0.9 });
    lit.ghosts.push(this.wall, this.back, this.shade);
    lit.u.keyC.value.copy(lin(0xcfdcff)).multiplyScalar(1.9);
    lit.u.skyC.value.copy(lin(0x9a2a26)).multiplyScalar(0.62);
    lit.u.floorC.value.copy(lin(0x6a1c1c)).multiplyScalar(0.4);
    // Walls and a ceiling, for when we look in from outside. The light behind the desk runs along them.
    const plain = { gloss: 0, paint: 'float near = exp(-(vW.z + 3.6) * 0.34); float strip = exp(-abs(vW.y - 2.8) * 1.05); light = 0.55; return c * (0.34 + 0.5 * near) + vec3(1.0, 0.085, 0.05) * 0.50 * strip * near;' };
    this.box = [[-5.6, Math.PI / 2], [6.84, -Math.PI / 2]].map(([x, turn]) => { const m = add(new THREE.PlaneGeometry(12, 5.2), 0x4a3034, plain, x, 2.5, 2.2); m.rotation.y = turn; return m; });
    const top = add(new THREE.PlaneGeometry(13, 12), 0x3a2529, { gloss: 0, paint: 'float near = exp(-(vW.z + 3.6) * 0.30); light = 0.6; return c * (0.25 + 0.5 * near) + vec3(1.0, 0.085, 0.05) * 0.10 * near;' }, 0.62, 5.1, 2.2);
    top.rotation.x = Math.PI / 2;
    // Two shelves with records in them, and a poster.
    const spines = 'float at = floor(p.x * 22.0); float h1 = fract(sin(at * 127.1 + floor(vW.y * 1.1) * 31.7) * 43758.5); float gap = smoothstep(0.02, 0.10, abs(fract(p.x * 22.0) - 0.5) * -1.0 + 0.5); vec3 q = h1 < 0.33 ? vec3(0.62, 0.10, 0.08) : h1 < 0.6 ? vec3(0.62, 0.52, 0.40) : h1 < 0.8 ? vec3(0.09, 0.12, 0.20) : vec3(0.24, 0.20, 0.20); light = 0.25; return q * gap * (0.8 + 0.4 * h1);';
    const shelf = [1.05, 1.95, 2.85].map((y) => { const m = add(slab(2.0, 0.62, 0.36, { r: 0.02, bevel: 0.01 }), 0xffffff, { gloss: 0.2, paint: spines }, -4.35, y, -3.2); return m; });
    const boards = [0.68, 1.58, 2.48].map((y) => add(slab(2.2, 0.06, 0.46, { r: 0.01, bevel: 0.01 }), 0x3a2418, { gloss: 0.4 }, -4.35, y, -3.2));
    this.box.push(top, ...shelf, ...boards);
    lit.ghosts.push(...this.box);
    this.flat = new THREE.Scene();
    this.pane = photo(null, wide, TALL, { r: 0.03, depth: true });
    this.pane.position.copy(GLASS.at);
    this.flat.add(this.pane);
    this.cam = new Cam({ fov: 34, near: 0.03, far: 80 });
    this.hand = new Hand();
  }
  /** Somebody nods to the beat, whatever we do. */
  sit(x, y = 0) {
    const b = ((x % 30) + 30) % 30;
    const nod = Math.exp(-b / 7) * Math.sin(b * 0.32);
    const side = Math.floor(x / 60) % 2 ? 1 : -1;
    const lean = 0.05 * side * smooth(clamp(((x % 60) + 60) % 60 / 14));
    this.who.position.set(-0.86, 0.62 + y, 0.98);
    this.who.scale.set(0.62 * (1 + 0.012 * nod), 0.62 * (1 - 0.03 * nod), 0.62 * (1 + 0.012 * nod));
    this.who.rotation.set(-0.05 + 0.045 * nod, 0.16, lean - 0.04);
    this.stool.position.set(-0.86, -0.02 + y, 0.98);
    for (const m of this.cones) m.position.z = -1.42 + 0.035 * Math.exp(-b / 4) * Math.cos(b * 0.8);
  }
  /** Draws it all with the camera where it is. `art` is what is on the monitor. */
  picture(s, stage, art) {
    const c = this.cam;
    const at = c.aim(s, stage);
    this.lit.render(s, stage, at, vec(0.4, 1.2, -0.6), 4.6);
    this.pane.show(art);
    settle(this.flat);
    stage.renderer.render(this.flat, at);
  }
  /** The way out: past the shoulder again, and out through the window. */
  leave(s, stage, x) {
    const art = stage.still(this.after, S.outRoom);
    this.sit(x);
    const c = this.cam;
    c.fov = 34;
    const k = Math.tan((17 * Math.PI) / 180);
    const far = { pos: vec(PANE.x, PANE.y, PANE.z + PANE.tall / 2 / k), look: vec(PANE.x, PANE.y, GLASS.at.z) };
    this.wayOut ??= leaving('room', GLASS.at.distanceTo(far.pos), TALL / 2 / k, true);
    const u = this.wayOut(x);
    for (const m of this.box) m.visible = true;
    dive(c, GLASS, far, u, smooth(clamp(u * 1.25)));
    c.pos.x += 0.7 * Math.sin(Math.PI * clamp(1 - u)) ** 2;
    c.focus = c.lens = 0;
    this.picture(s, stage, art);
    this.hand.draw(s, stage, ...REST);
  }
  draw(s, stage) {
    const x = s.x;
    if (x >= S.outRoom) { this.leave(s, stage, x); return; }
    for (const m of this.box) m.visible = false;
    const art = stage.still(this.mac, S.mac);
    this.sit(x);
    const t = x - S.room;
    // In through the window, past a shoulder, into the screen.
    const u = track(x, [[S.room, 0], [S.room + 52, 0.20, smooth], [S.mac, 1, (k) => k ** 2.3]]);
    const far = { pos: vec(mix(0.95, 1.15, smooth(span(t, 0, 60))), 2.35, 6.9), look: vec(0.28, 1.62, -0.6) };
    const c = this.cam;
    dive(c, GLASS, far, u, smooth(clamp(u * 1.25)));
    c.focus = c.pos.distanceTo(GLASS.at);
    c.lens = 0.05 * (1 - step(x, S.room + 50, S.mac - 6));
    // Still a little of the push that brought us here.
    c.fov = 34 + 7 * Math.exp(-t / 7);
    this.picture(s, stage, art);
    const home = c.spot(GLASS.at, stage);
    const k = inOutCubic(span(t, 6, 58));
    const [ax, ay] = [W / 2 + 60, H / 2 + 50];
    this.hand.draw(s, stage, mix(ax, home[0] + 250, k) - 330 * Math.sin(Math.PI * k) * (1 - k) * 0.4, mix(ay, home[1] + 40, k) - 260 * Math.sin(Math.PI * k), { roll: 0.24 * Math.sin(Math.PI * k) });
  }
}

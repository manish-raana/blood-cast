// The pointer, and the ways it gets us into things. It is drawn last, over any world, and it is always the same size,
// however deep we are, as a pointer is.
import * as THREE from 'three';
import { Page } from './engine/stage.js';
import { settle } from './engine/flat.js';
import { clamp, mix, spring, step } from './engine/ease.js';
import { Pointer, Click } from './kit/window.js';
import { FPS, W, H } from './timing.js';

export const SIZE = 3.4;

export class Hand {
  constructor() {
    this.page = new Page();
    this.scene = new THREE.Scene();
    this.rings = [0, 1].map(() => { const c = new Click(120, 0xffffff); this.scene.add(c); return c; });
    this.body = new THREE.Group();
    this.body.add(this.arrow = new Pointer(SIZE));
    this.scene.add(this.body);
  }
  /**
   * Draws it with its tip at x, y, in pixels from the top left. `press` is how far down it is, `roll` how far it leans,
   * `rings` a list of [frames since the click, x, y, hex, radius].
   */
  draw(s, stage, x, y, { press = 0, roll = 0, size = 1, rings = [], show = true } = {}) {
    if (stage.bare) return;
    this.body.visible = show;
    this.body.position.set(x - W / 2, H / 2 - y, 0);
    this.body.rotation.z = roll;
    this.arrow.scale.setScalar(SIZE * size * (1 - 0.16 * press));
    this.rings.forEach((c, i) => {
      const r = rings[i];
      c.visible = !!r && r[0] >= 0 && r[0] < 30;
      if (!c.visible) return;
      c.position.set(r[1] - W / 2, H / 2 - r[2], 0);
      c.ring.ink(r[3] ?? 0xffffff);
      c.r = r[4] ?? 120;
      c.at(r[0]);
    });
    settle(this.scene);
    stage.renderer.setRenderTarget(stage.sample);
    stage.renderer.render(this.scene, this.page.aim(s, { w: stage.w, h: stage.h }));
  }
}

/** How far down a pointer is that clicks on these frames. */
export function pressed(x, clicks) {
  const at = clicks.reduce((m, c) => (Math.abs(c - x) < Math.abs(m - x) ? c : m), -1e6);
  return x < at ? step(x, at - 4, at) : 1 - spring((x - at) / FPS, 4.5, 0.6);
}

const V = THREE.Vector3;
/**
 * A camera on its way to a picture that hangs in the world. `gate` is { at, out, tall }: its middle, the way it faces and its
 * height. With `u` at 1 the picture fills the frame, at 0 the camera is at `far`: { pos, look }. The distance goes in logs.
 * `turn` says how far it has turned to face the picture, if that is not u.
 */
export function dive(cam, gate, far, u, turn = u) {
  const near = gate.tall / 2 / Math.tan((cam.fov * Math.PI) / 360);
  const away = far.pos.clone().sub(gate.at);
  const d0 = away.length();
  const d = Math.exp(mix(Math.log(d0), Math.log(near), u));
  const k = clamp(turn);
  const dir = away.normalize().multiplyScalar(1 - k).addScaledVector(gate.out, k).normalize();
  cam.pos.copy(gate.at).addScaledVector(dir, d);
  // What it looks at slides from where it looked to the middle of the picture, and never lags behind the zoom.
  const off = far.look.clone().sub(gate.at).multiplyScalar((1 - k) * Math.min(1, d / d0) ** 0.9);
  cam.look.copy(gate.at).add(off);
  return cam;
}
export const vec = (x, y, z) => new V(x, y, z);

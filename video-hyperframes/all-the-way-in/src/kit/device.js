// A phone, a tablet or a monitor as a real thing in the studio (engine/lit.js), with the product running on it.
import * as THREE from 'three';
import { Panel } from '../engine/flat.js';
import { smoothSides } from '../engine/type.js';
import { Picture } from './picture.js';

const rounded = (w, h, r) => {
  const [x, y, s] = [w / 2, h / 2, new THREE.Shape()];
  [[x - r, -y + r, -0.5], [x - r, y - r, 0], [-x + r, y - r, 0.5], [-x + r, -y + r, 1]].forEach(([cx, cy, a]) => s.absarc(cx, cy, r, a * Math.PI, (a + 0.5) * Math.PI, false));
  return s;
};
/** A slab with round corners, its middle at the origin: a phone, a card, a key, a tile. Give it to `lit.add`. */
export function slab(w, h, deep, { r = 0.1, bevel = 0.02 } = {}) {
  const geo = new THREE.ExtrudeGeometry(rounded(w, h, r), { depth: deep - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 5, curveSegments: 20, steps: 1 });
  geo.translate(0, 0, -deep / 2 + bevel);
  return smoothSides(geo);
}

/**
 * A screen of `w` by `h` points on a body that is `tall` units high, its middle at the origin. Lay out the interface on `.app`, a
 * Panel, and call `.draw(stage)` once a frame (`if (s.i === 0)`) before the studio is rendered. Move and turn it like any mesh.
 *   rim, r   the frame around the screen and the radius of its corners, in points
 *   deep     how thick it is, in units
 *   back     the colour behind the app
 */
export class Device extends THREE.Group {
  constructor(lit, { w = 390, h = 844, tall = 3, rim = 11, r = 54, deep = 0.24, body = 0x17181b, gloss = 1, sharp = 3, back = 0xffffff } = {}) {
    super();
    const k = tall / (h + 2 * rim);
    Object.assign(this, { w, h, k, deep, back });
    this.pic = new Picture(w, h, sharp);
    this.app = new Panel(w, h);
    this.pic.scene.add(this.app);
    this.body = new THREE.Mesh(slab((w + 2 * rim) * k, tall, deep, { r: (r + rim) * k, bevel: Math.min(0.035, deep * 0.3) }), lit.material(body, { gloss }));
    // A screen shines by itself, so its colours stay what they are.
    this.glass = new THREE.Mesh(new THREE.ShapeGeometry(rounded(w * k, h * k, r * k), 24), lit.material(0xffffff, {
      gloss: 1, glow: 0.94, glsl: 'uniform sampler2D art;', uniforms: { art: { value: this.pic.texture } }, paint: `return texture(art, p.xy / vec2(${(w * k).toFixed(5)}, ${(h * k).toFixed(5)}) + 0.5).rgb;`,
    }));
    this.glass.position.z = deep / 2 + 0.003;
    for (const m of [this.body, this.glass]) { m.frustumCulled = false; m.c = m.material.uniforms; this.add(m); }
    lit.root.add(this);
  }
  draw(stage) { this.pic.draw(stage, this.pic.scene, this.back); return this; }
  /** Where a point of the screen is in the room, `out` units in front of it: for a camera to look at, or a finger to touch. */
  at(x, y, out = 0) { this.updateWorldMatrix(true, false); return this.localToWorld(new THREE.Vector3((x - this.w / 2) * this.k, (this.h / 2 - y) * this.k, this.deep / 2 + out)); }
}

// Anything flat as a texture, so that a card, a screen or a board can show the real interface or have words printed on it.
import * as THREE from 'three';
import { lin } from '../engine/stage.js';
import { settle } from '../engine/flat.js';
import { W, H } from '../timing.js';

/** A texture of something flat, `w` by `h` units, its middle at the origin. Draw it once a frame (`if (s.i === 0)`), or only once. */
export class Picture {
  constructor(w = W, h = H, sharp = 1) {
    this.cam = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, -2000, 2000);
    this.to = new THREE.WebGLRenderTarget(Math.round(w * sharp), Math.round(h * sharp), { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false, samples: 4, colorSpace: THREE.NoColorSpace });
    this.to.texture.anisotropy = 8;
    this.scene = new THREE.Scene();
  }
  get texture() { return this.to.texture; }
  /** Draws `root`, or whatever was added to `.scene`. With `null` for `back` it is see-through where nothing is. */
  draw(stage, root = this.scene, back = 0x000000) {
    const r = stage.renderer;
    settle(root);
    r.setRenderTarget(this.to);
    r.setClearColor(lin(back ?? 0), back === null ? 0 : 1);
    r.clear();
    r.render(root, this.cam);
    return this;
  }
}

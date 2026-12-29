// Bar 8 on its own: the webcam, full screen, in all five modes, and then into the eye.
import * as THREE from 'three';
import { Pass } from '../engine/stage.js';
import { span, mix } from '../engine/ease.js';

export class ModesShot {
  constructor(face) {
    this.face = face;
    this.gray = new Pass('uniform sampler2D a; uniform float light; void main() { vec3 c = texelFetch(a, ivec2(gl_FragCoord.xy), 0).rgb; float l = dot(c, vec3(0.42, 0.48, 0.10)); o = vec4(vec3(pow(l, 1.12) * 1.35 * light), 1.0); }', { a: { value: null }, light: { value: 1 } });
    this.copy = new Pass('uniform sampler2D a; void main() { o = texelFetch(a, ivec2(gl_FragCoord.xy), 0); }', { a: { value: null } });
  }
  draw(s, stage) {
    const x = s.x;
    // It arrives fast and settles, then leaves through the eye.
    const push = 0.88 + 0.12 * Math.exp(-(x - 700) / 5) - 0.0006 * (x - 700);
    const u = span(x, 789.5, 800);
    const dive = u > 0 ? (c, d) => {
      const k = Math.exp(-5.4 * u ** 2.1);
      const e = [0, 0.03, 1.16];
      const w = 1 - (1 - Math.min(1, u * 1.6)) ** 2;
      c.pos.set(0, mix(c.pos.y, e[1], w), e[2] + (d - e[2]) * k);
      c.look.set(0, mix(c.look.y, e[1], w), 0);
      c.roll = 0.5 * u * u;
    } : 0;
    if (!dive) this.face.cam.roll = 0;
    const L = this.face.draw(s, stage, push, true, dive);
    if (L.mono) {
      this.gray.u.a.value = stage.sample.texture;
      // It gets darker on the way in. White, black and white again in a few frames would be a strobe.
      this.gray.u.light.value = (1 - span(x, 791, 798.5)) ** 1.6;
      this.gray.draw(stage.renderer, stage.extra);
      this.copy.u.a.value = stage.extra.texture;
      this.copy.draw(stage.renderer, stage.sample);
    }
  }
}

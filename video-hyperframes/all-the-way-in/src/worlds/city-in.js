// Beats 0 to 4. A pointer hangs over a city at night, dives, and taps on the one red window.
import * as THREE from 'three';
import { Cam } from '../engine/stage.js';
import { disc, photo, settle } from '../engine/flat.js';
import { glide, inCubic, inOutCubic, mix, smooth, span, spring, step, track } from '../engine/ease.js';
import { Hand, dive, pressed, vec } from '../hand.js';
import { FPS, HIT, S, W, H } from '../timing.js';
import { City, HOME } from './city.js';

export class CityIn {
  constructor(room) {
    this.room = room;
    this.city = new City();
    this.cam = new Cam({ fov: 34, near: 0.03, far: 900 });
    this.hand = new Hand();
    this.flat = new THREE.Scene();
    this.pane = photo(null, HOME.tall * (16 / 9), HOME.tall, { depth: true });
    this.pane.position.copy(HOME.at);
    this.pane.position.z += 0.022;
    // From far away it is a light in the dark, and the only red one.
    this.beacon = disc(1, { fill: 0xff2a1c, depth: true });
    this.halo = disc(1, { fill: 0xff2a1c, blur: 1, depth: false });
    this.flat.add(this.pane, this.beacon, this.halo);
    // Down and forward, and then level in front of the tower.
    const t = [0, 30, 62, 84, 98, 106];
    const way = [[-7.5, 15.4, 50], [-6.6, 15.0, 48], [1.6, 10.6, 42], [6.8, 6.9, 34.6], [7.5, 6.36, 31.0], [7.62, 6.31, 30.0]];
    const see = [[0.5, 7.4, 16], [1.0, 7.1, 16], [6.0, 5.6, 24], [7.6, 6.2, 26], [7.65, 6.3, 27.5], [7.65, 6.3, 27.86]];
    const three = (list) => [0, 1, 2].map((k) => glide(list.map((p, i) => [t[i], p[k]])));
    this.way = three(way);
    this.see = three(see);
  }
  aim(x) {
    const c = this.cam;
    c.pos.set(...this.way.map((f) => f(x)));
    c.look.set(...this.see.map((f) => f(x)));
    c.roll = 0.20 * Math.sin(Math.PI * span(x, 26, 92)) * (1 - span(x, 60, 98) * 0.6);
    // Through the glass, faster and faster.
    const u = inCubic(span(x, HIT.tap - 2, S.room));
    if (u > 0) dive(c, HOME, { pos: c.pos.clone(), look: c.look.clone() }, u, smooth(Math.min(1, u * 1.6)));
    c.focus = c.pos.distanceTo(x < 60 ? vec(3, 2, 30) : HOME.at);
    c.lens = mix(0.30, 0.004, step(x, 30, 90));
    return c;
  }
  draw(s, stage) {
    const x = s.x;
    const inside = stage.still(this.room, S.room);
    const c = this.aim(x);
    const at = c.aim(s, stage);
    this.city.draw(s, stage, c, { glow: 1.0 });
    this.pane.show(inside);
    const px = 1 / c.size(1, HOME.at, stage);
    const far = 1 - step(x, 66, 96);
    for (const [m, r, a] of [[this.beacon, 6, far], [this.halo, 26, 0.5 * far * (0.9 + 0.1 * Math.sin(x * 0.4))]]) { m.position.copy(HOME.at); m.position.z += 0.03; m.quaternion.setFromRotationMatrix(at.matrixWorld); m.scale.setScalar(px * r); m.fade(a); }
    settle(this.flat);
    stage.renderer.render(this.flat, at);
    // The pointer hangs in the air, leans into the dive and arrives a little before we do.
    const home = c.spot(HOME.at, stage);
    const u = inOutCubic(span(x, 24, HIT.tap - 5));
    const drift = [W * 0.47 + 26 * Math.sin(x * 0.05), H * 0.36 + 16 * Math.sin(x * 0.075 + 1)];
    const hx = mix(drift[0], home[0], u) + 210 * Math.sin(Math.PI * u) * (1 - u);
    const hy = mix(drift[1], home[1], u) - 120 * Math.sin(Math.PI * u);
    const roll = track(x, [[0, 0.10], [22, -0.04], [48, 0.46], [76, 0.20], [94, 0.0]]);
    const f = x - HIT.tap;
    const lift = spring((x - HIT.tap - 6) / FPS, 3, 0.9);
    this.hand.draw(s, stage, hx + 60 * lift, hy + 50 * lift, { roll, press: pressed(x, [HIT.tap]), rings: [[f, home[0], home[1], 0xffffff, 190]] });
  }
}

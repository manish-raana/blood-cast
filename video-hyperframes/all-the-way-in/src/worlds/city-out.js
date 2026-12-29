// Beats 105 to 120. Out of the red window and up. The city turns red from the window outwards, and from high enough it is the logo.
// One zoom goes on all the time, until the name is in the picture too. Then there is one more click.
import * as THREE from 'three';
import { Cam, Page, lin } from '../engine/stage.js';
import { disc, photo, settle, shape } from '../engine/flat.js';
import { inOutCubic, mix, outCubic, smooth, smoother, span, spring } from '../engine/ease.js';
import { caret, row } from '../kit/words.js';
import { Hand, pressed, vec } from '../hand.js';
import { speedAt } from '../away.js';
import { brand } from '../brand.js';
import { LENS, TIP, outline } from '../drop.js';
import { FPS, FRAMES, HIT, S, W, H } from '../timing.js';
import { HOME, R } from './city.js';
import { REST } from './source.js';

const FOV = 34;
const K = Math.tan((FOV * Math.PI) / 360);
const NIGHT = 0x0b0c10;
/** The last picture: the logo's round part is this large, and stands here, from the middle of the frame. */
const MARK = { r: 72, x: -597, y: 142 };
const URL = -262;
/** When the city is the logo, when the camera goes on, and when everything has its place. */
const LOGO = 3300;
const ON = 3300;
const STILL = 3360;
// How far out we are, in logs. It starts as fast as the room ended, gets slower and slower, and stands still over the logo.
const NEAR = HOME.tall / 2 / K;
const OVER = 292;
const LAST = (R * H) / (2 * K * MARK.r);
const speed = (speedAt('room') * (LOGO - S.outCity)) / Math.log(OVER / NEAR);
/** How far away the city is at frame `x`. */
const far = (x) => {
  const u = span(x, S.outCity, LOGO);
  const one = u * u * (3 - 2 * u) + speed * u * (1 - u) * (1 - u);
  return Math.exp(mix(Math.log(NEAR), Math.log(OVER), one) + Math.log(LAST / OVER) * inOutCubic(span(x, ON, STILL)));
};
/** The middle of the drop, from its round part, in its own size. */
const MID = (TIP - 1) / 2;

export class CityOut {
  constructor(room, city) {
    this.room = room;
    this.city = city;
    this.cam = new Cam({ fov: FOV, near: 0.03, far: 4000 });
    this.hand = new Hand();
    this.flat = new THREE.Scene();
    this.pane = photo(null, HOME.tall * (16 / 9), HOME.tall, { depth: true });
    this.pane.position.copy(HOME.at);
    this.pane.position.z += 0.022;
    this.flat.add(this.pane);
    // The last picture. One unit is a pixel when it stands still.
    this.page = new Page();
    this.card = new THREE.Scene();
    this.mark = new THREE.Group();
    const pts = outline(72).map(([x, y]) => new THREE.Vector2(x * MARK.r, y * MARK.r));
    this.mark.add(shape(new THREE.ShapeGeometry(new THREE.Shape(pts)), brand.main), disc(MARK.r * LENS, { fill: 0xffffff }));
    this.mark.position.set(MARK.x, MARK.y, 0);
    this.card.add(this.mark);
    const x = MARK.x + MARK.r + 46;
    this.name = row('bold', brand.name, 250, 0xffffff, { align: 0, x, y: MARK.y - MARK.r + 6, track: -0.035, n: 20 });
    this.line = row('semi', brand.line, 58, 0xf5f5f7, { align: 0, x: x + 12, y: MARK.y - MARK.r - 112, track: -0.012, n: 14 });
    this.url = row('mono', brand.url, 52, 0xffffff, { align: 0.5, x: 0, y: URL, n: 14 });
    this.caret = caret(this.url, 52, brand.main, { wide: 0.09, tall: 1.12 });
    this.card.add(...this.name, ...this.line, ...this.url, this.caret);
    this.halo = disc(1, { fill: 0xff2a1c, blur: 1, depth: false });
    this.flat.add(this.halo);
  }
  draw(s, stage) {
    const x = s.x;
    const inside = stage.still(this.room, S.outCity);
    const d = far(x);
    const c = this.cam;
    // The last click goes in, as the app does, but not so far that the name leaves the picture. That is how the film ends.
    const click = x < HIT.address ? 0 : 0.23 * spring((x - HIT.address) / FPS, 2.6, 0.66) + 0.02 * span(x, HIT.address, FRAMES);
    // Where the middle of the frame is in the last picture. One of its pixels is this much of the city.
    const p = this.page;
    const k = inOutCubic(span(x, ON, STILL));
    p.x = mix(MARK.x, 0, k);
    p.y = mix(MARK.y + MID * MARK.r, 0, k);
    // It never stands quite still.
    const slow = 0.022 * span(x, STILL, HIT.address) ** 1.6;
    p.zoom = (LAST / d) * (1 + slow) * (1 + click);
    const px = R / MARK.r;
    // Straight back at first, then up, and at last we look straight down.
    const l = Math.log(d);
    const up = (Math.PI / 2) * smoother(span(l, Math.log(4), Math.log(230)));
    const go = smooth(span(l, Math.log(5), Math.log(200)));
    const to = vec(mix(HOME.at.x, 0, go) + (p.x - MARK.x) * px, mix(HOME.at.y, 0, go), mix(HOME.at.z, -MID * R, go) - (p.y - MARK.y - MID * MARK.r) * px);
    c.up.set(0, Math.cos(up), -Math.sin(up));
    c.look.copy(to);
    c.pos.copy(to).addScaledVector(vec(0, Math.sin(up), Math.cos(up)), d);
    c.near = Math.min(1, d * 0.05);
    c.roll = 0.10 * Math.sin(Math.PI * span(x, S.outCity + 10, 3252));
    const pure = smooth(span(x, 3262, 3300));
    const at = c.aim(s, stage);
    if (pure < 1) {
      // The red leaves the window with the beat.
      const f = x - HIT.wave;
      const wave = f < 0 ? 0 : 0.25 + 0.36 * d * outCubic(span(f, 0, 26)) + 98 * smooth(span(f, 8, 80));
      this.city.draw(s, stage, c, { glow: 1, thick: 0.0044 * Math.min(1, 26 / d), red: f < 0 ? 0 : 1, redR: wave, pure });
      this.pane.show(inside);
      this.halo.position.copy(HOME.at);
      this.halo.position.z += 0.05;
      this.halo.quaternion.setFromRotationMatrix(at.matrixWorld);
      this.halo.scale.setScalar(0.42 + 1.1 * outCubic(span(f, 0, 30)));
      this.halo.fade(f < 0 ? 0.45 * smooth(span(x, 3160, HIT.wave)) : 0.45 * (1 - span(f, 0, 30)) ** 2);
      settle(this.flat);
      stage.renderer.render(this.flat, at);
    } else stage.clear(lin(NIGHT));
    // What is flat: the same zoom goes on.
    this.mark.visible = pure >= 1;
    const clicked = x >= HIT.address;
    for (const m of this.name) {
      const e = spring((x - ON - 12 - m.k * 2.1) / FPS, 1.9, 0.78);
      m.position.set(m.home[0] + 1500 * (1 - e), m.home[1], 0);
      m.fade(x > ON + 8 ? 1 : 0);
    }
    for (const m of this.line) {
      const e = outCubic(span(x, ON + 40 + m.k * 0.55, ON + 58 + m.k * 0.55));
      m.position.set(m.home[0], m.home[1] - 26 * (1 - e), 0);
      m.fade(e);
    }
    const typed = Math.floor((x - 3366) / 1.0);
    for (const m of this.url) { m.fade(m.i <= typed ? 1 : 0); m.ink(clicked ? brand.main : 0xffffff); }
    // The caret blinks with the beat until something is clicked.
    this.caret.after(Math.max(0, Math.min(this.url.length, typed + 1)));
    this.caret.fade(typed < 0 || clicked ? 0 : typed < this.url.length ? 1 : (x % 30) < 16 ? 1 : 0);
    if (x > ON) {
      settle(this.card);
      stage.renderer.setRenderTarget(stage.sample);
      stage.renderer.render(this.card, p.aim(s, stage));
    }
    // The pointer has had its rest. It makes room for the name, and then it has something left to do.
    const a = smoother(span(x, 3306, 3352));
    const b = smoother(span(x, 3488, HIT.address - 9));
    const off = [W / 2 + 560, H - 150 + 5 * Math.sin((x - 3352) * 0.05)];
    const on = [W / 2 + 390, H / 2 - URL - 11]; // under the last hyphen, where it hides no letter
    const q = [0, 1].map((i) => mix(mix(REST[i], off[i], a), on[i], b));
    q[1] += 90 * Math.sin(Math.PI * a) - 60 * Math.sin(Math.PI * b);
    // Going in moves what it stands on, and it goes along.
    const z = 1 + click;
    q[0] = W / 2 + (q[0] - W / 2) * z;
    if (click > 0) q[1] = H / 2 - (H / 2 - q[1] - p.y) * z;
    this.hand.draw(s, stage, q[0], q[1], { press: pressed(x, [HIT.address]), rings: [[x - HIT.address, q[0], q[1], brand.main, 170]] });
  }
}

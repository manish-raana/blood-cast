// The whole screen of the person who streams, at any moment: two desktops side by side, the windows on them, and the pointer.
import * as THREE from 'three';
import { Panel, disc } from './engine/flat.js';
import { smoother, span, spring, step } from './engine/ease.js';
import { Click, Pointer } from './kit/window.js';
import { CAST, icon } from './places.js';
import { PRESSES, pointer, typing } from './pointer.js';
import { pressed } from './press.js';
import { FPS, HIT, W, H } from './timing.js';
import { brand } from './brand.js';
import { Home, wallpaper } from './ui/home.js';
import { CastWindow } from './ui/cast.js';
import { Browser, Secret, Terminal } from './ui/windows.js';
import { Posters } from './ui/posters.js';

const GAP = 80;
const SIZE = 1.75;
/** Which desktop is on: 0 the first, 1 Posters, and everything between while it is being swiped. */
export const space = (t) => smoother(span(t, ...HIT.swipe)) - smoother(span(t, ...HIT.home)) + smoother(span(t, ...HIT.again));

export class Desk extends Panel {
  constructor(shot) {
    super(W, H);
    this.dark = this.box(-W, -H, W * 3, H * 3, { fill: 0x0c0c0d });
    this.first = new THREE.Group();
    this.home = new Home();
    this.browser = new Browser();
    this.cast = new CastWindow(shot);
    this.cast.home = [CAST.x + 320 * CAST.k - W / 2, H / 2 - CAST.y - 260 * CAST.k];
    this.terminal = new Terminal();
    this.first.add(this.home, this.browser, this.cast, this.terminal);
    this.posters = new Posters();
    this.secret = new Secret();
    this.rings = [0, 1].map(() => new Click(58, brand.main));
    this.hand = new THREE.Group();
    this.hand.add(this.halo = disc(47, { fill: 0xffffff, a: 0.34, rim: 1.2, edge: 0x000000, edgeA: 0.10 }), this.arrow = new Pointer(SIZE));
    this.add(this.first, this.posters, this.secret, ...this.rings, this.hand);
  }
  /** Everything as it is on frame `t`. `cast: false` leaves the app's own window out, `large` is how far its Large cursor is on. */
  set(t, renderer, { cast = true, large = 0, marks = true } = {}) {
    const s = space(t);
    this.dark.visible = s > 0 && s < 1;
    this.first.visible = s < 1;
    this.first.position.x = -s * (W + GAP);
    this.posters.visible = s > 0;
    this.posters.position.x = (1 - s) * (W + GAP);
    if (this.first.visible) {
      this.home.set(t, renderer);
      this.browser.set(t);
      this.terminal.set(t);
      this.cast.visible = cast && t > HIT.open;
      if (this.cast.visible) {
        if (!this.hung) { this.cast.sheets[0].wall.show(wallpaper(renderer)); this.hung = true; }
        const u = spring((t - HIT.open) / FPS, 2.4, 0.74);
        const [x, y] = icon('cast');
        this.cast.scale.setScalar(CAST.k * (0.06 + 0.94 * u));
        this.cast.position.set(x - W / 2 + (this.cast.home[0] - x + W / 2) * u, H / 2 - y + (this.cast.home[1] - H / 2 + y) * u, 0);
        this.cast.veil = Math.min(1, u * 3.2);
        this.cast.set(t);
      }
    }
    if (this.posters.visible) this.posters.set(t);
    this.secret.set(t);
    const [x, y] = pointer(t);
    this.hand.position.set(x - W / 2, H / 2 - y, 0);
    this.arrow.scale.setScalar(SIZE * (1 + 0.8 * large) * (1 - 0.16 * pressed(t, PRESSES)));
    this.hand.veil = 1 - typing(t);
    this.hand.visible = this.hand.veil > 0.002;
    this.halo.fade(large);
    this.halo.scale.setScalar(0.5 + 0.5 * large);
    const on = PRESSES.filter((f) => t >= f && t < f + 30);
    this.rings.forEach((c, i) => { const f = on[i]; c.visible = marks && f !== undefined; if (c.visible) { const [a, b] = pointer(f); c.position.set(a - W / 2, H / 2 - b, 0); c.at(t - f); } });
  }
}

